// Complete Sokkia SDR33 / SDR20 Survey Converter + High-Precision WGS84 <-> UTM math

export interface SurveyPoint {
  id: string;
  n: number; // Northing (Y)
  e: number; // Easting (X)
  z: number; // Elevation
  code: string;
}

export interface UtmCoord {
  easting: number;
  northing: number;
  zone: number;
  hemisphere: 'N' | 'S';
}

// WGS84 ellipsoid constants
const WGS_A = 6378137.0;
const WGS_F = 1 / 298.257223563;
const WGS_E2 = 2 * WGS_F - WGS_F * WGS_F;
const WGS_EP2 = WGS_E2 / (1 - WGS_E2);
const K0 = 0.9996;

export function wgs84ToUtm(latDeg: number, lonDeg: number): UtmCoord {
  const zone = Math.floor((lonDeg + 180) / 6) + 1;
  const lon0 = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;

  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const tanLat = Math.tan(lat);

  const N = WGS_A / Math.sqrt(1 - WGS_E2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = WGS_EP2 * cosLat * cosLat;
  const A = cosLat * (lon - lon0);

  const M =
    WGS_A *
    ((1 - WGS_E2 / 4 - (3 * WGS_E2 * WGS_E2) / 64 - (5 * Math.pow(WGS_E2, 3)) / 256) * lat -
      ((3 * WGS_E2) / 8 + (3 * WGS_E2 * WGS_E2) / 32 + (45 * Math.pow(WGS_E2, 3)) / 1024) * Math.sin(2 * lat) +
      ((15 * WGS_E2 * WGS_E2) / 256 + (45 * Math.pow(WGS_E2, 3)) / 1024) * Math.sin(4 * lat) -
      ((35 * Math.pow(WGS_E2, 3)) / 3072) * Math.sin(6 * lat));

  const easting =
    K0 * N * (A + ((1 - T + C) * Math.pow(A, 3)) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * WGS_EP2) * Math.pow(A, 5)) / 120) +
    500000.0;

  let northing =
    K0 *
    (M +
      N *
        tanLat *
        ((A * A) / 2 +
          ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * WGS_EP2) * Math.pow(A, 6)) / 720));

  const hemisphere: 'N' | 'S' = latDeg >= 0 ? 'N' : 'S';
  if (latDeg < 0) northing += 10000000.0;

  return { easting, northing, zone, hemisphere };
}

export function utmToWgs84(
  easting: number,
  northing: number,
  zone: number,
  hemisphere: 'N' | 'S' = 'N'
): { lat: number; lng: number } {
  const x = easting - 500000.0;
  const y = hemisphere === 'S' ? northing - 10000000.0 : northing;
  const lon0 = (zone - 1) * 6 - 180 + 3;

  const M = y / K0;
  const mu =
    M /
    (WGS_A *
      (1 - WGS_E2 / 4 - (3 * WGS_E2 * WGS_E2) / 64 - (5 * Math.pow(WGS_E2, 3)) / 256));

  const e1 = (1 - Math.sqrt(1 - WGS_E2)) / (1 + Math.sqrt(1 - WGS_E2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

  const sinP = Math.sin(phi1);
  const cosP = Math.cos(phi1);
  const tanP = Math.tan(phi1);
  const N1 = WGS_A / Math.sqrt(1 - WGS_E2 * sinP * sinP);
  const T1 = tanP * tanP;
  const C1 = WGS_EP2 * cosP * cosP;
  const R1 = (WGS_A * (1 - WGS_E2)) / Math.pow(1 - WGS_E2 * sinP * sinP, 1.5);
  const D = x / (N1 * K0);

  const latRad =
    phi1 -
    ((N1 * tanP) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * WGS_EP2) * Math.pow(D, 4)) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * WGS_EP2 - 3 * C1 * C1) * Math.pow(D, 6)) / 720);

  const lonRad =
    (D -
      ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * WGS_EP2 + 24 * T1 * T1) * Math.pow(D, 5)) / 120) /
    cosP;

  return {
    lat: (latRad * 180) / Math.PI,
    lng: lon0 + (lonRad * 180) / Math.PI,
  };
}

export function haversineDistanceAndBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): { distanceM: number; bearingDeg: number } {
  const R = 6371008.8;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const bearingDeg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  return { distanceM: R * c, bearingDeg };
}

export type SdrVersion = 'SDR33' | 'SDR20';
export type SdrRecordType = '08KI' | '08TP';
export type SdrAlign = 'left' | 'right';

export interface SdrExportOptions {
  version?: SdrVersion;
  recordType?: SdrRecordType;
  decimals?: 3 | 4;
  coordAlign?: SdrAlign;
  includeScale?: boolean;
  includeInstrument?: boolean;
  autoIndexNumeric?: boolean;
}

export interface SdrExportReport {
  content: string;
  inputCount: number;
  exportedCount: number;
  skippedCount: number;
  dedupedIdsCount: number;
  sanitizedIdsCount: number;
  truncatedDecimalsCount: number;
  roundTripCount: number;
  roundTripOk: boolean;
  maxDeltaM: number;
  warnings: string[];
}

export interface ParseSurveyResult {
  points: SurveyPoint[];
  detectedFormat: string;
  warnings: string[];
  skippedLines: number;
  autoDetectedOrder?: 'PNEZD' | 'PENZD' | 'NEZ';
}

export const DEFAULT_SDR_EXPORT_OPTIONS: Required<SdrExportOptions> = {
  version: 'SDR33',
  recordType: '08KI',
  decimals: 3,
  coordAlign: 'left',
  includeScale: true,
  includeInstrument: true,
  autoIndexNumeric: false,
};

/**
 * Smart file decoder: prefers UTF-8 and falls back to Windows-1256 (Arabic ANSI)
 * when exported from desktop Excel or older surveying software.
 */
export async function readFileSmartText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('windows-1256').decode(buf);
  } catch {
    return utf8;
  }
}

/**
 * Strips non-ASCII / Arabic / control characters so Total Stations
 * (Sokkia SET / CX / FX / IM) never reject the exported .sdr file.
 */
export function sanitizeSdrText(raw: string, fallback = 'PT', maxLen = 16): string {
  const cleaned = String(raw ?? '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^[-_.\s]+|[-_.\s]+$/g, '');
  const safe = cleaned || fallback;
  return safe.slice(0, maxLen);
}

const SDR_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatSdrTimestamp(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = SDR_MONTHS[date.getMonth()] || 'Jan';
  const yy = String(date.getFullYear()).slice(-2);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${dd}-${mmm}-${yy} ${hh}:${mm}`;
}

function cleanCell(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseStrictNumber(raw: string): number {
  const cleaned = cleanCell(raw);
  if (!cleaned) return NaN;
  // Support European decimal comma only when no dot is present (e.g. "24,850")
  const normalized = cleaned.includes('.') ? cleaned.replace(/,/g, '') : cleaned.replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function parseGsiWordValue(word: string): number {
  // GSI word format: e.g. 81..00+0000335412110 -> word index 0..1, unit digit at 5, sign at 6
  const signIdx = Math.max(word.indexOf('+'), word.indexOf('-'));
  if (signIdx < 6) return NaN;
  const sign = word[signIdx] === '-' ? -1 : 1;
  const unitChar = word[signIdx - 1];
  const digits = word.slice(signIdx + 1).replace(/[^0-9]/g, '');
  if (!digits) return NaN;
  const rawInt = Number(digits);
  if (!Number.isFinite(rawInt)) return NaN;
  // Leica GSI unit codes: 0 = 1mm, 1 = 1/1000ft, 6 = 0.1mm, 8 = 0.01mm (sometimes 0.1mm in GSI-16)
  let scale = 1000;
  if (unitChar === '6') scale = 10000;
  else if (unitChar === '8') scale = word.length > 16 ? 10000 : 10000;
  else if (unitChar === '1') scale = 1000;
  return (sign * rawInt) / scale;
}

function parseLeicaGsi(lines: string[]): SurveyPoint[] {
  const points: SurveyPoint[] = [];
  for (const line of lines) {
    if (!/^(\*)?11/.test(line.trim())) continue;
    const words = line.replace(/^\*/, '').trim().split(/\s+/);
    let id = '';
    let e = NaN;
    let n = NaN;
    let z = 0;
    let hasZ = false;
    let code = 'PT';
    for (const w of words) {
      if (w.startsWith('11')) {
        const signIdx = Math.max(w.indexOf('+'), w.indexOf('-'));
        if (signIdx > 0) id = w.slice(signIdx + 1).replace(/^0+/, '') || '0';
      } else if (w.startsWith('81')) {
        e = parseGsiWordValue(w);
      } else if (w.startsWith('82')) {
        n = parseGsiWordValue(w);
      } else if (w.startsWith('83')) {
        const zv = parseGsiWordValue(w);
        if (Number.isFinite(zv)) {
          z = zv;
          hasZ = true;
        }
      } else if (w.startsWith('71')) {
        const signIdx = Math.max(w.indexOf('+'), w.indexOf('-'));
        if (signIdx > 0) {
          const c = w.slice(signIdx + 1).trim();
          if (c) code = c;
        }
      }
    }
    if (Number.isFinite(e) && Number.isFinite(n)) {
      points.push({
        id: id || `P${points.length + 1}`,
        n,
        e,
        z: hasZ ? z : 0,
        code,
      });
    }
  }
  return points;
}

function parseDxfPoints(lines: string[]): SurveyPoint[] {
  const points: SurveyPoint[] = [];
  let inEntities = false;
  let entityType = '';
  let layer = 'PT';
  let x = NaN;
  let y = NaN;
  let z = 0;
  let textVal = '';
  let polyVerts: Array<{ x: number; y: number; z: number; layer: string }> = [];
  let curV: { x?: number; y?: number; z?: number } | null = null;

  const flushEntity = () => {
    if (entityType === 'POINT' || entityType === 'CIRCLE' || entityType === 'INSERT') {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        points.push({
          id: `P${points.length + 1}`,
          e: x,
          n: y,
          z: Number.isFinite(z) ? z : 0,
          code: layer || entityType,
        });
      }
    } else if (entityType === 'LWPOLYLINE') {
      if (curV && Number.isFinite(curV.x) && Number.isFinite(curV.y)) {
        polyVerts.push({ x: curV.x!, y: curV.y!, z: Number.isFinite(z) ? z : 0, layer });
      }
      polyVerts.forEach((v, idx) => {
        points.push({
          id: `PL${idx + 1}`,
          e: v.x,
          n: v.y,
          z: v.z,
          code: v.layer || 'POLY',
        });
      });
    } else if ((entityType === 'TEXT' || entityType === 'MTEXT') && Number.isFinite(x) && Number.isFinite(y)) {
      const cleaned = textVal.replace(/\\P/g, ' ').replace(/\{|\}/g, '').trim();
      const numVal = Number(cleaned);
      if (Number.isFinite(numVal) && cleaned !== '' && Math.abs(numVal) < 20000) {
        points.push({
          id: `T${points.length + 1}`,
          e: x,
          n: y,
          z: numVal,
          code: layer || 'LVL',
        });
      }
    }
    entityType = '';
    layer = 'PT';
    x = NaN;
    y = NaN;
    z = 0;
    textVal = '';
    polyVerts = [];
    curV = null;
  };

  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();
    if (code === '2' && val.toUpperCase() === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (!inEntities) continue;
    if (code === '0') {
      flushEntity();
      if (val.toUpperCase() === 'ENDSEC' || val.toUpperCase() === 'EOF') {
        inEntities = false;
        continue;
      }
      entityType = val.toUpperCase();
      continue;
    }
    if (!entityType) continue;
    if (code === '8') layer = val || 'PT';
    else if (code === '1') textVal += val;
    else if (code === '30') z = Number(val) || 0;
    else if (code === '38' && entityType === 'LWPOLYLINE') z = Number(val) || 0;
    else if (entityType === 'LWPOLYLINE') {
      if (code === '10') {
        if (curV && Number.isFinite(curV.x) && Number.isFinite(curV.y)) {
          polyVerts.push({ x: curV.x!, y: curV.y!, z: Number.isFinite(z) ? z : 0, layer });
        }
        curV = { x: Number(val) };
      } else if (code === '20' && curV) {
        curV.y = Number(val);
      }
    } else {
      if (code === '10') x = Number(val);
      else if (code === '20') y = Number(val);
    }
  }
  if (inEntities) flushEntity();
  return points;
}

/**
 * Parses Sokkia SDR33/SDR20 (ALL 08/02 coordinate record types), Leica GSI-8/16,
 * AutoCAD DXF (POINT/CIRCLE/INSERT/LWPOLYLINE/LEVEL TEXT), and CSV/TXT (with quotes,
 * headers, auto-detected E/N order, or no-ID numeric coordinate rows).
 */
export function parseSurveyFile(rawText: string): ParseSurveyResult {
  const rawLines = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const lines = rawLines
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim().length > 0);

  const warnings: string[] = [];
  let skippedLines = 0;

  // 1) AutoCAD DXF check
  if (rawText.includes('ENTITIES') && rawText.includes('SECTION')) {
    const dxfPts = parseDxfPoints(rawLines);
    if (dxfPts.length > 0) {
      return {
        points: dxfPts,
        detectedFormat: 'AutoCAD DXF (Points / Polylines / Levels)',
        warnings: ['تأكد من ترتيب الإحداثيات (E = X, N = Y) وتفعيل/إلغاء تبديل E ↔ N عند الحاجة.'],
        skippedLines: 0,
        autoDetectedOrder: 'PENZD',
      };
    }
  }

  // 2) Leica GSI check (handles both 810000+ and 81..00+ styles)
  if (lines.some((l) => /^(\*)?11[\d.]{4}[+-]/.test(l.trim()) && /81[\d.]{4}[+-]/.test(l))) {
    const gsiPts = parseLeicaGsi(lines);
    if (gsiPts.length > 0) {
      return {
        points: gsiPts,
        detectedFormat: 'Leica GSI-8 / GSI-16',
        warnings,
        skippedLines: Math.max(0, lines.filter((l) => /^(\*)?11/.test(l.trim())).length - gsiPts.length),
        autoDetectedOrder: 'PENZD',
      };
    }
  }

  // 3) Sokkia SDR33 / SDR20 check — accepts ALL real coordinate record codes!
  const sdrPoints: SurveyPoint[] = [];
  let isSdr = false;
  let detectedSdr20 = false;
  const SDR_COORD_RE = /^(08|02)(KI|TP|MC|OC|BS|SS|CP|ST|RE|SO|UP|NM|KD|FC)/i;

  for (const line of lines) {
    if (/^00NMSDR20/i.test(line)) {
      isSdr = true;
      detectedSdr20 = true;
      continue;
    }
    if (/^00NMSDR33/i.test(line)) {
      isSdr = true;
      continue;
    }
    // Skip non-coordinate metadata records silently
    if (/^(00|01|03|04|05|06|07|09|10|11|12|13)/.test(line)) {
      if (/^(00NM|10NM|06NM|01NM)/i.test(line)) isSdr = true;
      continue;
    }

    if (SDR_COORD_RE.test(line)) {
      isSdr = true;

      // 3a) Fixed-width SDR33 (4 + 16 ID + 16 N + 16 E + 16 Z + optional 16 Code)
      if (!detectedSdr20 && line.length >= 52) {
        const id = line.slice(4, 20).trim();
        const nStr = line.slice(20, 36).trim();
        const eStr = line.slice(36, 52).trim();
        const zStr = line.length >= 68 ? line.slice(52, 68).trim() : line.slice(52).trim();
        const n = parseStrictNumber(nStr);
        const e = parseStrictNumber(eStr);
        const z = zStr ? parseStrictNumber(zStr) : 0;
        const code = line.length >= 68 ? line.slice(68, 84).trim() || line.slice(68).trim() || 'PT' : 'PT';
        if (id && nStr !== '' && eStr !== '' && Number.isFinite(n) && Number.isFinite(e)) {
          sdrPoints.push({ id, n, e, z: Number.isFinite(z) ? z : 0, code });
          continue;
        }
      }

      // 3b) Fixed-width SDR20 (4 + 4 ID + 10 N + 10 E + 10 Z + optional 16 Code)
      if (line.length >= 28 && (detectedSdr20 || line.length < 68)) {
        const id = line.slice(4, 8).trim();
        const nStr = line.slice(8, 18).trim();
        const eStr = line.slice(18, 28).trim();
        const zStr = line.length >= 38 ? line.slice(28, 38).trim() : line.slice(28).trim();
        const n = parseStrictNumber(nStr);
        const e = parseStrictNumber(eStr);
        const z = zStr ? parseStrictNumber(zStr) : 0;
        const code = line.length >= 38 ? line.slice(38, 54).trim() || line.slice(38).trim() || 'PT' : 'PT';
        if (id && nStr !== '' && eStr !== '' && Number.isFinite(n) && Number.isFinite(e)) {
          sdrPoints.push({ id, n, e, z: Number.isFinite(z) ? z : 0, code });
          continue;
        }
      }

      // 3c) Whitespace-delimited SDR fallback
      const tail = line.slice(4).trim();
      const tokens = tail.split(/\s+/);
      if (tokens.length >= 3) {
        const n = parseStrictNumber(tokens[1]);
        const e = parseStrictNumber(tokens[2]);
        const z = tokens.length >= 4 ? parseStrictNumber(tokens[3]) : 0;
        if (Number.isFinite(n) && Number.isFinite(e)) {
          sdrPoints.push({
            id: tokens[0],
            n,
            e,
            z: Number.isFinite(z) ? z : 0,
            code: tokens.slice(4).join(' ') || 'PT',
          });
          continue;
        }
      }

      skippedLines++;
    }
  }

  if (isSdr && sdrPoints.length > 0) {
    if (skippedLines > 0) {
      warnings.push(`تم تخطي ${skippedLines} سجل SDR غير مكتمل الإحداثيات.`);
    }
    return {
      points: sdrPoints,
      detectedFormat: detectedSdr20 ? 'Sokkia SDR20' : 'Sokkia SDR33',
      warnings,
      skippedLines,
      autoDetectedOrder: 'PNEZD',
    };
  }

  // 4) Delimited CSV / TXT / PTS / DAT
  const csvPoints: SurveyPoint[] = [];
  let detectedOrder: 'PNEZD' | 'PENZD' | 'NEZ' = 'PNEZD';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;

    // Detect header row & column order (E before N vs N before E) — handles quoted headers too!
    const lower = trimmed.toLowerCase().replace(/["']/g, ' ');
    if (/(^|[,\t;\s])(point|pt|name|id|station|north|northing|east|easting|elev|elevation|code)([,\t;\s]|$)/i.test(lower) && !/\d{4,}/.test(lower)) {
      const eIdx = lower.search(/\b(east|easting|e|x)\b/);
      const nIdx = lower.search(/\b(north|northing|n|y)\b/);
      if (eIdx >= 0 && nIdx >= 0 && eIdx < nIdx) {
        detectedOrder = 'PENZD';
      }
      continue;
    }

    const hasDelim = /[,\t;]/.test(trimmed);
    const parts = (hasDelim ? trimmed.split(/[,\t;]+/) : trimmed.split(/\s+/))
      .map(cleanCell);

    // Strip trailing empty columns
    while (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();

    if (parts.length < 2) {
      skippedLines++;
      continue;
    }

    // Check if row has NO Point ID (first 2 or 3 columns are ALL numeric coordinates!)
    const p0 = parseStrictNumber(parts[0]);
    const p1 = parseStrictNumber(parts[1]);
    const p2 = parts.length >= 3 ? parseStrictNumber(parts[2]) : NaN;
    const p3 = parts.length >= 4 ? parseStrictNumber(parts[3]) : NaN;

    const looksLikeNoId =
      Number.isFinite(p0) &&
      Number.isFinite(p1) &&
      (Math.abs(p0) > 10000 || Math.abs(p1) > 10000) &&
      (parts.length === 2 || (parts.length === 3 && Number.isFinite(p2)) || (parts.length === 4 && Number.isFinite(p2) && !Number.isFinite(p3)));

    if (looksLikeNoId) {
      detectedOrder = 'NEZ';
      csvPoints.push({
        id: `P${csvPoints.length + 1}`,
        n: p0,
        e: p1,
        z: Number.isFinite(p2) ? p2 : 0,
        code: parts.length >= 4 ? parts.slice(3).join(' ') || 'PT' : 'PT',
      });
      continue;
    }

    if (parts.length < 3 || !Number.isFinite(p1) || !Number.isFinite(p2)) {
      skippedLines++;
      continue;
    }

    const firstCoord = p1;
    const secondCoord = p2;
    const n = detectedOrder === 'PENZD' ? secondCoord : firstCoord;
    const e = detectedOrder === 'PENZD' ? firstCoord : secondCoord;
    const z = Number.isFinite(p3) ? p3 : 0;
    const code = parts.slice(4).join(' ').trim() || 'PT';

    csvPoints.push({
      id: parts[0] || `P${csvPoints.length + 1}`,
      n,
      e,
      z,
      code,
    });
  }

  if (skippedLines > 0 && csvPoints.length > 0) {
    warnings.push(`تم تجاهل ${skippedLines} سطر غير رقمي أو ناقص.`);
  }
  if (detectedOrder === 'PENZD') {
    warnings.push('تم اكتشاف ترتيب الأعمدة تلقائياً: E ثم N (PENZD).');
  } else if (detectedOrder === 'NEZ') {
    warnings.push('الملف بدون عمود رقم نقطة — تم توليد ترقيم تلقائي P1, P2... بدون فقدان أي نقطة.');
  }

  return {
    points: csvPoints,
    detectedFormat:
      csvPoints.length > 0
        ? `CSV / TXT (${detectedOrder})`
        : 'غير معروف',
    warnings,
    skippedLines,
    autoDetectedOrder: detectedOrder,
  };
}

function padField(s: string, len: number, align: SdrAlign = 'left'): string {
  const clean = s.slice(0, len);
  const gap = Math.max(0, len - clean.length);
  return align === 'right' ? ' '.repeat(gap) + clean : clean + ' '.repeat(gap);
}

function formatCoordField(
  val: number,
  len: number,
  decimals: 3 | 4,
  align: SdrAlign
): { field: string; truncated: boolean } {
  let safeVal = Number.isFinite(val) ? val : 0;
  if (Math.abs(safeVal) < 1e-9) safeVal = 0; // avoid "-0.000"
  let str = safeVal.toFixed(decimals);
  let truncated = false;
  if (str.length > len) {
    truncated = true;
    for (let d = decimals - 1; d >= 0 && str.length > len; d--) {
      str = safeVal.toFixed(d);
    }
  }
  return { field: padField(str, len, align), truncated };
}

function makeUniqueSdrId(
  baseId: string,
  maxLen: number,
  usedIds: Set<string>
): { id: string; wasDeduped: boolean } {
  const trimmed = baseId.slice(0, maxLen) || '1';
  if (!usedIds.has(trimmed)) {
    usedIds.add(trimmed);
    return { id: trimmed, wasDeduped: false };
  }
  let counter = 2;
  while (counter < 99999) {
    const suffix = `_${counter}`;
    const candidate = `${trimmed.slice(0, Math.max(1, maxLen - suffix.length))}${suffix}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return { id: candidate, wasDeduped: true };
    }
    counter++;
  }
  usedIds.add(trimmed);
  return { id: trimmed, wasDeduped: true };
}

/**
 * Exports survey points in strict Lazy Converter / Sokkia SDR33 or SDR20 format
 * WITH full integrity verification: unique ASCII IDs, zero dropped valid points,
 * CRLF endings, and automatic round-trip parse verification.
 */
export function exportPointsToSdr33WithReport(
  points: SurveyPoint[],
  jobName = 'ALAA_SITE',
  options?: SdrExportOptions
): SdrExportReport {
  const opts = { ...DEFAULT_SDR_EXPORT_OPTIONS, ...options };
  const safeJob = sanitizeSdrText(jobName, 'ALAA_SITE', 16).toUpperCase();
  const stamp = formatSdrTimestamp(new Date());
  const versionTag = opts.version === 'SDR20' ? 'SDR20' : 'SDR33';

  const out: string[] = [
    `00NM${versionTag} V04-04.02  0000${stamp} 111111`,
    `10NM${padField(safeJob, 16, 'left')}121111`,
  ];

  if (opts.includeScale) {
    out.push('06NM1.00000000');
  }
  if (opts.includeInstrument) {
    out.push('01NM:SOKKIA SET    000000  0.000');
  }

  const usedIds = new Set<string>();
  const exportedSource: SurveyPoint[] = [];
  let skippedCount = 0;
  let dedupedIdsCount = 0;
  let sanitizedIdsCount = 0;
  let truncatedDecimalsCount = 0;

  points.forEach((p, idx) => {
    if (!Number.isFinite(p.n) || !Number.isFinite(p.e)) {
      skippedCount++;
      return;
    }

    const fallbackId = String(idx + 1);
    const rawCode = sanitizeSdrText(p.code || 'PT', 'PT', 16);
    const zVal = Number.isFinite(p.z) ? p.z : 0;

    if (opts.version === 'SDR20') {
      const cleanedDigits = String(p.id ?? '').replace(/\D/g, '');
      const baseNum =
        opts.autoIndexNumeric || !cleanedDigits
          ? String(idx + 1).slice(-4)
          : cleanedDigits.slice(-4);
      if (baseNum !== String(p.id ?? '').trim()) sanitizedIdsCount++;
      let idVal = baseNum;
      if (usedIds.has(idVal)) {
        let k = idx + 1;
        while (usedIds.has(String(k).slice(-4))) k++;
        idVal = String(k).slice(-4);
        dedupedIdsCount++;
      }
      usedIds.add(idVal);

      const idField = padField(idVal, 4, 'right');
      const nf = formatCoordField(p.n, 10, opts.decimals, opts.coordAlign);
      const ef = formatCoordField(p.e, 10, opts.decimals, opts.coordAlign);
      const zf = formatCoordField(zVal, 10, opts.decimals, opts.coordAlign);
      if (nf.truncated || ef.truncated || zf.truncated) truncatedDecimalsCount++;
      const codeField = padField(rawCode, 16, 'left');
      out.push(`${opts.recordType}${idField}${nf.field}${ef.field}${zf.field}${codeField}`);
    } else {
      const baseId = opts.autoIndexNumeric
        ? fallbackId
        : sanitizeSdrText(p.id, fallbackId, 16);
      if (baseId !== String(p.id ?? '').trim()) sanitizedIdsCount++;
      const unique = makeUniqueSdrId(baseId, 16, usedIds);
      if (unique.wasDeduped) dedupedIdsCount++;

      const idField = padField(unique.id, 16, 'left');
      const nf = formatCoordField(p.n, 16, opts.decimals, opts.coordAlign);
      const ef = formatCoordField(p.e, 16, opts.decimals, opts.coordAlign);
      const zf = formatCoordField(zVal, 16, opts.decimals, opts.coordAlign);
      if (nf.truncated || ef.truncated || zf.truncated) truncatedDecimalsCount++;
      const codeField = padField(rawCode, 16, 'left');
      out.push(`${opts.recordType}${idField}${nf.field}${ef.field}${zf.field}${codeField}`);
    }

    exportedSource.push({ id: p.id, n: p.n, e: p.e, z: zVal, code: rawCode });
  });

  const content = out.join('\r\n') + '\r\n';

  // Live automatic round-trip verification against our own parser!
  const verify = parseSurveyFile(content);
  let maxDeltaM = 0;
  const compareLen = Math.min(exportedSource.length, verify.points.length);
  for (let i = 0; i < compareLen; i++) {
    const a = exportedSource[i];
    const b = verify.points[i];
    const d = Math.max(Math.abs(a.n - b.n), Math.abs(a.e - b.e), Math.abs(a.z - b.z));
    if (d > maxDeltaM) maxDeltaM = d;
  }

  const warnings: string[] = [];
  if (skippedCount > 0) warnings.push(`تم استبعاد ${skippedCount} نقطة بإحداثيات غير صالحة (NaN).`);
  if (dedupedIdsCount > 0) warnings.push(`تم منع تكرار ${dedupedIdsCount} اسم نقطة تلقائياً حتى لا يمسحها التوتال ستيشن.`);
  if (sanitizedIdsCount > 0) warnings.push(`تم تحويل ${sanitizedIdsCount} اسم نقطة إلى ASCII مقبول على أجهزة Sokkia.`);
  if (truncatedDecimalsCount > 0 && opts.version === 'SDR20') {
    warnings.push(`إصدار SDR20 قلّص خانات ${truncatedDecimalsCount} إحداثي بسبب عرض الحقل (10 خانات). ننصح باستخدام SDR33 للدقة الكاملة!`);
  }

  const tolerance = opts.version === 'SDR20' ? 0.5 : 0.002;
  const roundTripOk =
    verify.points.length === exportedSource.length && maxDeltaM <= tolerance;

  return {
    content,
    inputCount: points.length,
    exportedCount: exportedSource.length,
    skippedCount,
    dedupedIdsCount,
    sanitizedIdsCount,
    truncatedDecimalsCount,
    roundTripCount: verify.points.length,
    roundTripOk,
    maxDeltaM,
    warnings,
  };
}

export function exportPointsToSdr33(
  points: SurveyPoint[],
  jobName = 'ALAA_SITE',
  options?: SdrExportOptions
): string {
  return exportPointsToSdr33WithReport(points, jobName, options).content;
}

export function exportPointsToCsv(points: SurveyPoint[], order: 'PNEZD' | 'PENZD' = 'PNEZD', sep = ','): string {
  const head = order === 'PNEZD' ? ['Pt', 'Northing', 'Easting', 'Elevation', 'Code'] : ['Pt', 'Easting', 'Northing', 'Elevation', 'Code'];
  const rows = points.map((p) =>
    order === 'PNEZD'
      ? [p.id, p.n.toFixed(3), p.e.toFixed(3), p.z.toFixed(3), p.code].join(sep)
      : [p.id, p.e.toFixed(3), p.n.toFixed(3), p.z.toFixed(3), p.code].join(sep)
  );
  return [head.join(sep), ...rows].join('\n');
}

export function exportPointsToDxf(points: SurveyPoint[]): string {
  const out: string[] = [
    '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', '4',
    '0', 'LAYER', '2', 'POINTS', '70', '0', '62', '1', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'PT_ID', '70', '0', '62', '2', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'ELEV', '70', '0', '62', '3', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'CODES', '70', '0', '62', '4', '6', 'CONTINUOUS',
    '0', 'ENDTAB', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
  ];

  for (const p of points) {
    out.push('0', 'POINT', '8', 'POINTS', '10', p.e.toFixed(3), '20', p.n.toFixed(3), '30', p.z.toFixed(3));
    out.push('0', 'TEXT', '8', 'PT_ID', '10', (p.e + 0.35).toFixed(3), '20', (p.n + 0.25).toFixed(3), '30', p.z.toFixed(3), '40', '0.45', '1', p.id);
    out.push('0', 'TEXT', '8', 'ELEV', '10', (p.e + 0.35).toFixed(3), '20', (p.n - 0.35).toFixed(3), '30', p.z.toFixed(3), '40', '0.35', '1', p.z.toFixed(3));
    if (p.code) {
      out.push('0', 'TEXT', '8', 'CODES', '10', (p.e - 0.2).toFixed(3), '20', (p.n - 0.75).toFixed(3), '30', p.z.toFixed(3), '40', '0.3', '1', p.code);
    }
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export function exportPointsToKml(points: SurveyPoint[], zone = 36, hemisphere: 'N' | 'S' = 'N'): string {
  const placemarks = points
    .map((p) => {
      const { lat, lng } = utmToWgs84(p.e, p.n, zone, hemisphere);
      return `    <Placemark>
      <name>${p.id}</name>
      <description>Code: ${p.code} | Z: ${p.z.toFixed(3)} m | E: ${p.e.toFixed(3)} | N: ${p.n.toFixed(3)}</description>
      <Point>
        <coordinates>${lng.toFixed(7)},${lat.toFixed(7)},${p.z.toFixed(3)}</coordinates>
      </Point>
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>العبقري العربي - علاء AI (SDR to KML)</name>
${placemarks}
  </Document>
</kml>`;
}

export function exportPointsToGeoJson(points: SurveyPoint[], zone = 36, hemisphere: 'N' | 'S' = 'N'): string {
  const features = points.map((p) => {
    const { lat, lng } = utmToWgs84(p.e, p.n, zone, hemisphere);
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [Number(lng.toFixed(7)), Number(lat.toFixed(7)), Number(p.z.toFixed(3))] },
      properties: { id: p.id, code: p.code, easting: p.e, northing: p.n, elevation: p.z, utmZone: `${zone}${hemisphere}` },
    };
  });
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 2);
}

export const SAMPLE_SDR33 = `00NMSDR33 V04-04.02  000024-Dec-26 10:30 111111
10NMALAA_SITE       121111
06NM1.00000000
01NM:SOKKIA SET    000000  0.000
08KIBM-1            3324150.245     335412.110      24.850          BM              
08KIPT-1            3324162.800     335425.430      24.620          CORNER          
08KIPT-2            3324162.550     335444.910      24.510          CORNER          
08KIPT-3            3324148.120     335444.680      24.740          CORNER          
08KIPT-4            3324148.410     335425.200      24.820          CORNER          
08KIRD-1            3324170.000     335430.000      24.150          ROAD            
08KIRD-2            3324170.200     335448.000      24.120          ROAD            
08KIMH-1            3324169.850     335439.250      23.980          MANHOLE         `;
