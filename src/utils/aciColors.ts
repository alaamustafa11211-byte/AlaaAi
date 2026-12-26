/**
 * Shared AutoCAD fidelity utilities:
 * - Full 256-color ACI palette (AutoCAD Color Index 1..255) + 24-bit True Color
 * - DXF/DWG encoding detection (UTF-8, UTF-16, Windows-1256 Arabic ANSI_1256)
 * - DXF Unicode (\U+XXXX), special symbols (%%c, %%d, %%p), & multiline MTEXT decoder
 * - Exact bulge arc tessellation, elliptical arc sampling, and De Boor B-spline evaluation
 * - Standard AutoCAD linetype dash patterns & lineweight mapping
 */

export interface CadPoint2D {
  x: number;
  y: number;
}

// AutoCAD Color Index 1..9 (standard) + 250..255 (grayscale)
const ACI_SPECIAL: Record<number, string> = {
  1: '#ff0000',
  2: '#ffff00',
  3: '#00ff00',
  4: '#00ffff',
  5: '#0000ff',
  6: '#ff00ff',
  7: '#ffffff',
  8: '#808080',
  9: '#c0c0c0',
  250: '#333333',
  251: '#505050',
  252: '#696969',
  253: '#828282',
  254: '#bebebe',
  255: '#ffffff',
};

// AutoCAD hue wheel base RGBs for indices 10..249 (24 hues × 10 shades)
// Official AutoCAD luminance/saturation table per hue step (even = full, odd = lighter)
const HUE_BASE_RGB: Array<[number, number, number]> = [
  [255, 0, 0],     // 10 Red
  [255, 63, 0],    // 20
  [255, 127, 0],   // 30 Orange
  [255, 191, 0],   // 40
  [255, 255, 0],   // 50 Yellow
  [191, 255, 0],   // 60
  [127, 255, 0],   // 70
  [63, 255, 0],    // 80
  [0, 255, 0],     // 90 Green
  [0, 255, 63],    // 100
  [0, 255, 127],   // 110
  [0, 255, 191],   // 120
  [0, 255, 255],   // 130 Cyan
  [0, 191, 255],   // 140
  [0, 127, 255],   // 150
  [0, 63, 255],    // 160
  [0, 0, 255],     // 170 Blue
  [63, 0, 255],    // 180
  [127, 0, 255],   // 190
  [191, 0, 255],   // 200
  [255, 0, 255],   // 210 Magenta
  [255, 0, 191],   // 220
  [255, 0, 127],   // 230
  [255, 0, 63],    // 240
];

// Scale & tint multipliers for the 5 brightness rows in AutoCAD's ACI table
const SHADE_FACTORS = [1.0, 0.8, 0.6, 0.5, 0.3];

const ACI_CACHE: string[] = new Array(256);

function buildAciPalette(): void {
  ACI_CACHE[0] = '#ffffff'; // ByBlock sentinel (resolved during block expansion)
  for (let i = 1; i < 256; i++) {
    if (ACI_SPECIAL[i]) {
      ACI_CACHE[i] = ACI_SPECIAL[i];
      continue;
    }
    if (i >= 10 && i <= 249) {
      const hueIdx = Math.floor((i - 10) / 10);
      const sub = (i - 10) % 10;
      const row = Math.floor(sub / 2);
      const isLight = sub % 2 === 1;
      const [br, bg, bb] = HUE_BASE_RGB[hueIdx];
      const f = SHADE_FACTORS[row];
      let r = br * f;
      let g = bg * f;
      let b = bb * f;
      if (isLight) {
        // Blend 50% toward scaled white (matches AutoCAD odd ACI indices)
        const target = 255 * f;
        r = r + (target - r) * 0.5;
        g = g + (target - g) * 0.5;
        b = b + (target - b) * 0.5;
      }
      const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
      ACI_CACHE[i] = `#${hex(r)}${hex(g)}${hex(b)}`;
    } else {
      ACI_CACHE[i] = '#ffffff';
    }
  }
}

buildAciPalette();

/** Convert an AutoCAD Color Index (1..255) to exact RGB hex string */
export function aciToHex(aci: number | undefined | null): string | undefined {
  if (typeof aci !== 'number' || !Number.isFinite(aci)) return undefined;
  const idx = Math.round(Math.abs(aci));
  if (idx >= 1 && idx <= 255) return ACI_CACHE[idx];
  return undefined;
}

/** Convert 24-bit AutoCAD True Color integer (DXF group 420 / DWG color RGB) to hex */
export function trueColorToHex(rgb: number | undefined | null): string | undefined {
  if (typeof rgb !== 'number' || !Number.isFinite(rgb)) return undefined;
  const n = Math.trunc(rgb);
  if (n < 0) return undefined;
  // AutoCAD packs 24-bit RGB as 0x00RRGGBB; guard against 0 when unset by caller
  return `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Resolve final display color: True Color > explicit ACI > ByBlock > ByLayer */
export function resolveEntityColor(opts: {
  trueColor?: number;
  aci?: number;
  layerColor?: string;
  blockColor?: string;
}): string | undefined {
  if (typeof opts.trueColor === 'number' && Number.isFinite(opts.trueColor) && opts.trueColor >= 0) {
    return trueColorToHex(opts.trueColor);
  }
  const aci = typeof opts.aci === 'number' ? Math.round(opts.aci) : undefined;
  if (aci === 0) return opts.blockColor || opts.layerColor; // ByBlock
  if (aci !== undefined && aci !== 256 && aci > 0 && aci < 256) return aciToHex(aci);
  return opts.layerColor; // ByLayer (256 or omitted)
}

/** Adapt pure white/black ACI-7 ink when switching between dark CAD and white paper background */
export function adaptInkForBackground(color: string | undefined, darkBg: boolean): string {
  const c = (color || '#ffffff').trim().toLowerCase();
  if (!darkBg) {
    if (c === '#ffffff' || c === '#fff' || c === '#f5ecd7' || c === '#fefefe') return '#0f172a';
    // Bright yellow/cyan remain readable on white paper when darkened slightly only if near-white
    if (c === '#ffff00') return '#b45309';
    return color || '#0f172a';
  }
  if (c === '#000000' || c === '#000' || c === '#010101' || c === '#0a0a0a') return '#f1f5f9';
  return color || '#f8fafc';
}

/** Decode DXF/DWG binary buffer with automatic UTF-16 / UTF-8 / Windows-1256 (Arabic) detection */
export function decodeDxfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be', { fatal: false }).decode(bytes.subarray(2));
  }

  // Peek header bytes (ASCII-safe) for $DWGCODEPAGE hint
  const headLen = Math.min(bytes.length, 32768);
  let headAscii = '';
  for (let i = 0; i < headLen; i++) {
    headAscii += bytes[i] < 128 ? String.fromCharCode(bytes[i]) : ' ';
  }
  const cpMatch = headAscii.match(/\$DWGCODEPAGE[\s\r\n]+3[\s\r\n]+([^\r\n]+)/i);
  const codepage = cpMatch ? cpMatch[1].trim().toUpperCase() : '';

  const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const hasReplacement = utf8Text.includes('\uFFFD');

  if (
    hasReplacement &&
    (codepage.includes('1256') || codepage.includes('864') || codepage.includes('ARABIC') || !codepage)
  ) {
    try {
      const win1256 = new TextDecoder('windows-1256', { fatal: false }).decode(bytes);
      const arabicCount = (win1256.match(/[\u0600-\u06FF]/g) || []).length;
      if (arabicCount > 0 || codepage.includes('1256') || codepage.includes('864')) {
        return win1256;
      }
    } catch {
      /* windows-1256 unsupported in runtime — keep UTF-8 */
    }
  }

  if (hasReplacement && codepage.includes('1252')) {
    try {
      return new TextDecoder('windows-1252', { fatal: false }).decode(bytes);
    } catch { /* ignore */ }
  }

  return utf8Text;
}

/** Decode DXF escape sequences (\U+XXXX, %%d, %%p, %%c, %%u, etc.) */
export function decodeDxfUnicode(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\U\+([0-9a-fA-F]{4})/g, (_, hex: string) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/\\M\+[0-9]([0-9a-fA-F]{4})/g, (_, hex: string) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/%%d/gi, '°')
    .replace(/%%p/gi, '±')
    .replace(/%%c/gi, 'Ø')
    .replace(/%%[uok]/gi, '')
    .replace(/%%%/g, '%');
}

/** Clean AutoCAD MTEXT while faithfully preserving paragraph line breaks (\P -> \n) */
export function cleanMText(raw: string): string {
  if (!raw) return '';
  const decoded = decodeDxfUnicode(raw);
  return decoded
    .replace(/\\S([^;^#]*)[\\^#/]([^;]*);/g, '$1/$2') // Stacked fractions
    .replace(/\\P/gi, '\n')
    .replace(/\\~/g, ' ')
    .replace(/\\[LlOoKk]/g, '')
    .replace(/\\[ACFHQTWpfhwqt][^;]*;/g, '')
    .replace(/\\[A-Za-z][^;\\{}]*;/g, '')
    .replace(/\\([\\{}])/g, '$1')
    .replace(/[{}]/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .trim();
}

/** Exact circular arc tessellation between p1 and p2 given DXF bulge value tan(theta/4) */
export function bulgeArcPoints(
  p1: CadPoint2D,
  p2: CadPoint2D,
  bulge: number
): CadPoint2D[] {
  if (!bulge || !Number.isFinite(bulge) || Math.abs(bulge) < 1e-6) return [p2];
  const theta = 4 * Math.atan(bulge);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-9) return [p2];
  const sinHalf = Math.sin(Math.abs(theta) / 2);
  if (sinHalf < 1e-7) return [p2];
  const r = chord / (2 * sinHalf);
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  const distSq = r * r - (chord * chord) / 4;
  const distToCenter = Math.sqrt(distSq > 0 ? distSq : 0);
  const nx = -dy / chord;
  const ny = dx / chord;
  const sign = Math.abs(theta) > Math.PI ? -Math.sign(bulge) : Math.sign(bulge);
  const cx = midX + nx * distToCenter * sign;
  const cy = midY + ny * distToCenter * sign;
  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const steps = Math.max(6, Math.min(48, Math.ceil(Math.abs(theta) / (Math.PI / 18))));
  const out: CadPoint2D[] = [];
  for (let i = 1; i <= steps; i++) {
    if (i === steps) {
      out.push(p2);
    } else {
      const a = a1 + (theta * i) / steps;
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  }
  return out;
}

/** Faithful sampling of full or partial AutoCAD ELLIPSE given major axis vector, ratio, and radians start/end params */
export function sampleEllipsePoints(
  cx: number,
  cy: number,
  mx: number,
  my: number,
  ratio: number,
  startParam = 0,
  endParam = Math.PI * 2,
  maxSegs = 64
): { points: CadPoint2D[]; closed: boolean } {
  const safeRatio = Math.max(1e-4, Math.abs(Number.isFinite(ratio) ? ratio : 0.5));
  const major = Math.hypot(mx, my);
  if (major < 1e-12) return { points: [{ x: cx, y: cy }], closed: false };
  const minor = major * safeRatio;
  const rot = Math.atan2(my, mx);
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);

  let s = Number.isFinite(startParam) ? startParam : 0;
  let e = Number.isFinite(endParam) ? endParam : Math.PI * 2;
  let sweep = e - s;
  if (sweep <= 1e-6) sweep += Math.PI * 2;
  const isFull = Math.abs(sweep - Math.PI * 2) < 1e-3 || sweep >= Math.PI * 2 - 1e-3;
  if (isFull) {
    s = 0;
    sweep = Math.PI * 2;
  }
  const steps = Math.max(12, Math.min(maxSegs, Math.ceil((sweep / (Math.PI * 2)) * maxSegs)));
  const count = isFull ? steps : steps + 1;
  const pts: CadPoint2D[] = [];
  for (let i = 0; i < count; i++) {
    const t = s + (sweep * i) / steps;
    const lx = major * Math.cos(t);
    const ly = minor * Math.sin(t);
    pts.push({
      x: cx + lx * cosR - ly * sinR,
      y: cy + lx * sinR + ly * cosR,
    });
  }
  return { points: pts, closed: isFull };
}

/** Exact De Boor evaluation for rational/non-rational AutoCAD SPLINE curves */
export function evaluateBSpline(
  controlPoints: CadPoint2D[],
  degree = 3,
  knots?: number[],
  weights?: number[],
  closed = false,
  samplesPerSpan = 10
): CadPoint2D[] {
  const n = controlPoints.length;
  if (n < 2) return controlPoints;
  const p = Math.max(1, Math.min(degree, n - 1));

  // Build valid knot vector if missing or mismatched
  let U: number[];
  if (knots && knots.length === n + p + 1) {
    U = knots;
  } else {
    U = [];
    const internal = n - p - 1;
    for (let i = 0; i <= p; i++) U.push(0);
    for (let i = 1; i <= internal; i++) U.push(i / (internal + 1));
    for (let i = 0; i <= p; i++) U.push(1);
  }

  const tMin = U[p];
  const tMax = U[n];
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMax <= tMin) {
    return controlPoints;
  }

  const hasWeights = weights && weights.length === n && weights.some((w) => Math.abs(w - 1) > 1e-6);
  const totalSamples = Math.max(16, Math.min(240, (n - p + 1) * samplesPerSpan));
  const out: CadPoint2D[] = [];

  for (let s = 0; s <= totalSamples; s++) {
    const t = s === totalSamples ? tMax - 1e-9 : tMin + ((tMax - tMin) * s) / totalSamples;
    // Find knot span k such that U[k] <= t < U[k+1]
    let k = p;
    for (let j = p; j < n; j++) {
      if (t >= U[j] && t < U[j + 1]) {
        k = j;
        break;
      }
      if (j === n - 1) k = j;
    }

    // De Boor recursion in homogeneous coordinates when weights exist
    const d: Array<{ x: number; y: number; w: number }> = [];
    for (let j = 0; j <= p; j++) {
      const idx = Math.max(0, Math.min(n - 1, j + k - p));
      const cp = controlPoints[idx];
      const w = hasWeights ? (weights![idx] || 1) : 1;
      d.push({ x: cp.x * w, y: cp.y * w, w });
    }

    for (let r = 1; r <= p; r++) {
      for (let j = p; j >= r; j--) {
        const left = U[j + k - p];
        const right = U[j + 1 + k - r];
        const denom = right - left;
        const alpha = Math.abs(denom) < 1e-12 ? 0 : (t - left) / denom;
        d[j] = {
          x: (1 - alpha) * d[j - 1].x + alpha * d[j].x,
          y: (1 - alpha) * d[j - 1].y + alpha * d[j].y,
          w: (1 - alpha) * d[j - 1].w + alpha * d[j].w,
        };
      }
    }

    const res = d[p];
    const iw = Math.abs(res.w) > 1e-12 ? 1 / res.w : 1;
    out.push({ x: res.x * iw, y: res.y * iw });
  }

  if (closed && out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) {
      out.pop();
    }
  }
  return out;
}

/** Smooth Catmull-Rom curve passing directly through AutoCAD fit points */
export function evaluateFitSpline(fitPoints: CadPoint2D[], closed = false, samplesPerSeg = 10): CadPoint2D[] {
  const n = fitPoints.length;
  if (n < 3) return fitPoints;
  const out: CadPoint2D[] = [];
  const segCount = closed ? n : n - 1;
  const sps = Math.max(4, Math.min(20, samplesPerSeg));
  for (let i = 0; i < segCount; i++) {
    const p0 = fitPoints[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = fitPoints[i];
    const p2 = fitPoints[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const p3 = fitPoints[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    for (let s = 0; s < sps; s++) {
      const t = s / sps;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  if (!closed) out.push(fitPoints[n - 1]);
  return out;
}

/** Map AutoCAD linetype names to crisp Canvas2D / SVG dash arrays (in pixels) */
export function resolveLineDash(linetype: string | undefined, scale = 1): number[] {
  if (!linetype) return [];
  const lt = linetype.trim().toUpperCase();
  if (!lt || lt === 'CONTINUOUS' || lt === 'SOLID' || lt === 'BYLAYER' || lt === 'BYBLOCK') return [];
  const s = Math.max(0.5, Math.min(3, scale));
  if (lt.includes('HIDDEN')) return [6 * s, 4 * s];
  if (lt.includes('DASHED')) return [10 * s, 5 * s];
  if (lt.includes('CENTER')) return [14 * s, 4 * s, 3 * s, 4 * s];
  if (lt.includes('PHANTOM')) return [14 * s, 3.5 * s, 3 * s, 3.5 * s, 3 * s, 3.5 * s];
  if (lt.includes('DASHDOT')) return [10 * s, 4 * s, 2 * s, 4 * s];
  if (lt.includes('DIVIDE')) return [10 * s, 3.5 * s, 2 * s, 3.5 * s, 2 * s, 3.5 * s];
  if (lt.includes('DOT')) return [2 * s, 4 * s];
  if (lt.includes('BORDER')) return [10 * s, 3.5 * s, 10 * s, 3.5 * s, 2 * s, 3.5 * s];
  if (lt.includes('DASH')) return [8 * s, 4 * s];
  return [];
}

/** Convert AutoCAD DXF lineweight enum (hundredths of mm, e.g. 25 = 0.25mm) into display pixels */
export function lineweightToPx(lw: number | undefined): number | undefined {
  if (typeof lw !== 'number' || !Number.isFinite(lw) || lw < 0) return undefined;
  if (lw === 0) return 0.75; // Hairline
  // Convert hundredths of mm -> crisp display width preserving hierarchy (0.05..2.11mm -> 0.8..4.5px)
  const mm = lw / 100;
  return Math.max(0.8, Math.min(4.8, 0.7 + mm * 2.1));
}
