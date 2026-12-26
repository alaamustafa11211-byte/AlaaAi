import {
  aciToHex,
  bulgeArcPoints,
  CadPoint2D,
  cleanMText,
  decodeDxfBuffer,
  decodeDxfUnicode,
  evaluateBSpline,
  evaluateFitSpline,
  resolveEntityColor,
  sampleEllipsePoints,
  trueColorToHex,
} from './aciColors';

export interface DxfCommon {
  id: string;
  layer: string;
  color?: string;
  linetype?: string;
  lineweight?: number; // AutoCAD hundredths of mm (e.g. 25 = 0.25mm)
  isPaperSpace?: boolean;
  isConstruction?: boolean; // RAY/XLINE: excluded from bounds zoom-fit
}

export type DxfEntity =
  | (DxfCommon & { type: 'LINE'; x1: number; y1: number; x2: number; y2: number })
  | (DxfCommon & { type: 'CIRCLE'; cx: number; cy: number; r: number })
  | (DxfCommon & { type: 'ARC'; cx: number; cy: number; r: number; startAngle: number; endAngle: number })
  | (DxfCommon & {
      type: 'POLYLINE';
      closed: boolean;
      points: Array<{ x: number; y: number }>;
      fillColor?: string;
      fillOpacity?: number;
      holes?: Array<Array<{ x: number; y: number }>>;
      stroke?: boolean; // false = pure solid/hatch fill without extra outline
    })
  | (DxfCommon & { type: 'POINT'; x: number; y: number; z?: number })
  | (DxfCommon & {
      type: 'TEXT';
      x: number;
      y: number;
      h: number;
      text: string;
      rotation?: number; // degrees CCW
      hAlign?: 'left' | 'center' | 'right';
      vAlign?: 'baseline' | 'bottom' | 'middle' | 'top';
      width?: number;
    });

export interface ParsedDxf {
  entities: DxfEntity[];
  layers: string[];
  layerColors: Record<string, string>;
  hiddenLayers: string[];
  layerLinetypes: Record<string, string>;
  layerLineweights: Record<string, number>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  warnings: string[];
  pdmode?: number;
  pdsize?: number;
  insunits?: number;
  insbase?: { x: number; y: number };
  ltscale?: number;
  modelCount: number;
  paperCount: number;
  blockCount: number;
  expandedInserts: number;
}

interface RawPair {
  code: number;
  val: string;
}

interface RawEntity {
  type: string;
  props: RawPair[];
  attribs?: RawEntity[];
}

interface BlockDef {
  name: string;
  baseX: number;
  baseY: number;
  entities: RawEntity[];
}

interface LayerDef {
  name: string;
  color?: string;
  hidden: boolean;
  linetype?: string;
  lineweight?: number;
}

interface Transform2D {
  tx: number;
  ty: number;
  a: number; // cos*sx
  b: number; // sin*sx
  c: number; // -sin*sy
  d: number; // cos*sy
  sx: number;
  sy: number;
  rotDeg: number;
  det: number;
  layer: string;
  blockColor?: string;
  blockLinetype?: string;
  blockLineweight?: number;
  isPaperSpace?: boolean;
}

const IDENTITY_TX: Transform2D = {
  tx: 0,
  ty: 0,
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  sx: 1,
  sy: 1,
  rotDeg: 0,
  det: 1,
  layer: '0',
};

const MAX_EXPANDED_ENTITIES = 250000;
const MAX_INSERT_DEPTH = 12;

let seqCounter = 1;
export function nextCadId(prefix = 'ent'): string {
  return `${prefix}_${Date.now()}_${seqCounter++}`;
}

function applyTx(tf: Transform2D, x: number, y: number): CadPoint2D {
  return {
    x: tf.tx + tf.a * x + tf.c * y,
    y: tf.ty + tf.b * x + tf.d * y,
  };
}

function composeTransform(
  parent: Transform2D,
  insX: number,
  insY: number,
  sx: number,
  sy: number,
  rotDeg: number,
  baseX: number,
  baseY: number,
  layer: string,
  blockColor?: string,
  blockLinetype?: string,
  blockLineweight?: number,
  isPaperSpace?: boolean
): Transform2D {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Local linear matrix M_local = R(rotDeg) * S(sx, sy)
  const la = cos * sx;
  const lb = sin * sx;
  const lc = -sin * sy;
  const ld = cos * sy;
  // Base-point translation inside block
  const ltx = insX - (la * baseX + lc * baseY);
  const lty = insY - (lb * baseX + ld * baseY);

  // Compose with parent: P * L
  const a = parent.a * la + parent.c * lb;
  const b = parent.b * la + parent.d * lb;
  const c = parent.a * lc + parent.c * ld;
  const d = parent.b * lc + parent.d * ld;
  const tx = parent.tx + parent.a * ltx + parent.c * lty;
  const ty = parent.ty + parent.b * ltx + parent.d * lty;

  return {
    tx,
    ty,
    a,
    b,
    c,
    d,
    sx: Math.hypot(a, b),
    sy: Math.hypot(c, d),
    rotDeg: (Math.atan2(b, a) * 180) / Math.PI,
    det: a * d - b * c,
    layer,
    blockColor,
    blockLinetype,
    blockLineweight,
    isPaperSpace: isPaperSpace ?? parent.isPaperSpace,
  };
}

function isIdentityMatrix(tf: Transform2D): boolean {
  return (
    tf.tx === 0 &&
    tf.ty === 0 &&
    tf.a === 1 &&
    tf.b === 0 &&
    tf.c === 0 &&
    tf.d === 1
  );
}

function isUniformScale(tf: Transform2D): boolean {
  return tf.det > 0 && Math.abs(tf.sx - tf.sy) < 1e-4 * Math.max(1, tf.sx);
}

function getFirstNum(props: RawPair[], code: number, def = 0): number {
  for (let i = 0; i < props.length; i++) {
    if (props[i].code === code) {
      const n = parseFloat(props[i].val);
      return Number.isFinite(n) ? n : def;
    }
  }
  return def;
}

function getFirstStr(props: RawPair[], code: number, def = ''): string {
  for (let i = 0; i < props.length; i++) {
    if (props[i].code === code) return props[i].val;
  }
  return def;
}

function hasCode(props: RawPair[], code: number): boolean {
  for (let i = 0; i < props.length; i++) {
    if (props[i].code === code) return true;
  }
  return false;
}

function getAllStr(props: RawPair[], code: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < props.length; i++) {
    if (props[i].code === code) out.push(props[i].val);
  }
  return out;
}

function parseDxfHatchLoops(
  props: RawPair[],
  tf: Transform2D
): { loops: Array<{ pts: CadPoint2D[]; isOuter: boolean }>; isSolid: boolean } {
  const isSolid = Math.round(getFirstNum(props, 70, 0)) === 1;
  const loops: Array<{ pts: CadPoint2D[]; isOuter: boolean }> = [];
  let i = 0;
  const n = props.length;

  // Seek to num boundary paths (group 91)
  while (i < n && props[i].code !== 91) i++;
  if (i >= n) return { loops, isSolid };
  const numLoops = Math.max(0, Math.min(2000, parseInt(props[i].val, 10) || 0));
  i++;

  for (let L = 0; L < numLoops && i < n; L++) {
    while (i < n && props[i].code !== 92) i++;
    if (i >= n) break;
    const loopFlag = parseInt(props[i].val, 10) || 0;
    const isPolyline = (loopFlag & 2) !== 0;
    const isOuter = (loopFlag & 1) !== 0 || (loopFlag & 16) !== 0;
    i++;

    const pts: CadPoint2D[] = [];

    if (isPolyline) {
      let hasBulge = false;
      let isClosed = true;
      let vCount = 0;
      while (i < n) {
        const c = props[i].code;
        if (c === 72) {
          hasBulge = parseInt(props[i].val, 10) === 1;
          i++;
        } else if (c === 73) {
          isClosed = parseInt(props[i].val, 10) !== 0;
          i++;
        } else if (c === 93) {
          vCount = parseInt(props[i].val, 10) || 0;
          i++;
          break;
        } else if (c === 92 || c === 97 || c === 75 || c === 76 || c === 98) {
          break;
        } else {
          i++;
        }
      }

      const rawVerts: Array<{ x: number; y: number; bulge: number }> = [];
      let cur: { x: number; y: number; bulge: number } | null = null;
      while (i < n && rawVerts.length <= vCount + 1) {
        const c = props[i].code;
        if (c === 10) {
          if (cur) rawVerts.push(cur);
          if (rawVerts.length >= vCount && vCount > 0) break;
          cur = { x: parseFloat(props[i].val) || 0, y: 0, bulge: 0 };
          i++;
        } else if (c === 20 && cur) {
          cur.y = parseFloat(props[i].val) || 0;
          i++;
        } else if (c === 42 && cur && hasBulge) {
          cur.bulge = parseFloat(props[i].val) || 0;
          i++;
        } else if (c === 97 || c === 92 || c === 75 || c === 76 || c === 98) {
          break;
        } else {
          i++;
        }
      }
      if (cur && (vCount === 0 || rawVerts.length < vCount)) rawVerts.push(cur);

      for (let v = 0; v < rawVerts.length; v++) {
        const p1 = applyTx(tf, rawVerts[v].x, rawVerts[v].y);
        if (v === 0) pts.push(p1);
        const nxtIdx = v + 1 < rawVerts.length ? v + 1 : isClosed ? 0 : -1;
        if (nxtIdx >= 0) {
          const p2 = applyTx(tf, rawVerts[nxtIdx].x, rawVerts[nxtIdx].y);
          const bulge = rawVerts[v].bulge * (tf.det < 0 ? -1 : 1);
          const seg = bulgeArcPoints(p1, p2, bulge);
          for (let s = 0; s < seg.length; s++) {
            if (!(isClosed && nxtIdx === 0 && s === seg.length - 1)) pts.push(seg[s]);
          }
        }
      }
    } else {
      // Edge-based boundary loop
      let edgeCount = 0;
      while (i < n && props[i].code !== 93 && props[i].code !== 92 && props[i].code !== 75) i++;
      if (i < n && props[i].code === 93) {
        edgeCount = Math.max(0, Math.min(2000, parseInt(props[i].val, 10) || 0));
        i++;
      }

      for (let eIdx = 0; eIdx < edgeCount && i < n; eIdx++) {
        while (i < n && props[i].code !== 72 && props[i].code !== 97 && props[i].code !== 92) i++;
        if (i >= n || props[i].code !== 72) break;
        const edgeType = parseInt(props[i].val, 10) || 0;
        i++;

        if (edgeType === 1) {
          // Line edge
          let x1 = 0, y1 = 0, x2 = 0, y2 = 0;
          while (i < n) {
            const c = props[i].code;
            if (c === 10) { x1 = parseFloat(props[i].val) || 0; i++; }
            else if (c === 20) { y1 = parseFloat(props[i].val) || 0; i++; }
            else if (c === 11) { x2 = parseFloat(props[i].val) || 0; i++; }
            else if (c === 21) { y2 = parseFloat(props[i].val) || 0; i++; break; }
            else if (c === 72 || c === 97 || c === 92) break;
            else i++;
          }
          const a = applyTx(tf, x1, y1);
          const b = applyTx(tf, x2, y2);
          if (pts.length === 0) pts.push(a);
          pts.push(b);
        } else if (edgeType === 2) {
          // Circular arc edge
          let cx = 0, cy = 0, r = 0, sa = 0, ea = 360, ccw = 1;
          while (i < n) {
            const c = props[i].code;
            if (c === 10) { cx = parseFloat(props[i].val) || 0; i++; }
            else if (c === 20) { cy = parseFloat(props[i].val) || 0; i++; }
            else if (c === 40) { r = parseFloat(props[i].val) || 0; i++; }
            else if (c === 50) { sa = parseFloat(props[i].val) || 0; i++; }
            else if (c === 51) { ea = parseFloat(props[i].val) || 0; i++; }
            else if (c === 73) { ccw = parseInt(props[i].val, 10) || 0; i++; break; }
            else if (c === 72 || c === 97 || c === 92) break;
            else i++;
          }
          if (r > 0) {
            let startRad = (sa * Math.PI) / 180;
            let endRad = (ea * Math.PI) / 180;
            if (ccw === 0) {
              startRad = Math.PI * 2 - startRad;
              endRad = Math.PI * 2 - endRad;
              const tmp = startRad;
              startRad = endRad;
              endRad = tmp;
            }
            let sweep = endRad - startRad;
            if (sweep <= 1e-4) sweep += Math.PI * 2;
            const steps = Math.max(8, Math.min(36, Math.ceil((sweep / (Math.PI * 2)) * 36)));
            for (let k = pts.length === 0 ? 0 : 1; k <= steps; k++) {
              const ang = startRad + (sweep * k) / steps;
              pts.push(applyTx(tf, cx + r * Math.cos(ang), cy + r * Math.sin(ang)));
            }
          }
        } else if (edgeType === 3) {
          // Elliptic arc edge
          let cx = 0, cy = 0, mx = 1, my = 0, ratio = 0.5, sa = 0, ea = 360, ccw = 1;
          while (i < n) {
            const c = props[i].code;
            if (c === 10) { cx = parseFloat(props[i].val) || 0; i++; }
            else if (c === 20) { cy = parseFloat(props[i].val) || 0; i++; }
            else if (c === 11) { mx = parseFloat(props[i].val) || 0; i++; }
            else if (c === 21) { my = parseFloat(props[i].val) || 0; i++; }
            else if (c === 40) { ratio = parseFloat(props[i].val) || 0.5; i++; }
            else if (c === 50) { sa = parseFloat(props[i].val) || 0; i++; }
            else if (c === 51) { ea = parseFloat(props[i].val) || 0; i++; }
            else if (c === 73) { ccw = parseInt(props[i].val, 10) || 0; i++; break; }
            else if (c === 72 || c === 97 || c === 92) break;
            else i++;
          }
          const startParam = (sa * Math.PI) / 180;
          const endParam = (ea * Math.PI) / 180;
          const el = sampleEllipsePoints(
            cx,
            cy,
            mx,
            my,
            ratio,
            ccw ? startParam : endParam,
            ccw ? endParam : startParam,
            32
          );
          const mapped = el.points.map((p) => applyTx(tf, p.x, p.y));
          for (let k = pts.length === 0 ? 0 : 1; k < mapped.length; k++) pts.push(mapped[k]);
        } else if (edgeType === 4) {
          // Spline edge
          let degree = 3;
          const knots: number[] = [];
          const ctrl: CadPoint2D[] = [];
          const fit: CadPoint2D[] = [];
          let curX: number | null = null;
          let curFitX: number | null = null;
          while (i < n) {
            const c = props[i].code;
            if (c === 94) { degree = parseInt(props[i].val, 10) || 3; i++; }
            else if (c === 40) { knots.push(parseFloat(props[i].val) || 0); i++; }
            else if (c === 10) { curX = parseFloat(props[i].val) || 0; i++; }
            else if (c === 20 && curX !== null) { ctrl.push({ x: curX, y: parseFloat(props[i].val) || 0 }); curX = null; i++; }
            else if (c === 11) { curFitX = parseFloat(props[i].val) || 0; i++; }
            else if (c === 21 && curFitX !== null) { fit.push({ x: curFitX, y: parseFloat(props[i].val) || 0 }); curFitX = null; i++; }
            else if (c === 72 || c === 97 || c === 92 || c === 75 || c === 76 || c === 98) break;
            else i++;
          }
          const evalPts =
            ctrl.length >= 2
              ? evaluateBSpline(ctrl, degree, knots, undefined, false, 8)
              : fit.length >= 2
                ? evaluateFitSpline(fit, false, 8)
                : [];
          const mapped = evalPts.map((p) => applyTx(tf, p.x, p.y));
          for (let k = pts.length === 0 ? 0 : 1; k < mapped.length; k++) pts.push(mapped[k]);
        }
      }
    }

    if (pts.length >= 3) {
      loops.push({ pts, isOuter });
    }

    // Advance past source boundary object references (group 97 / 330)
    while (i < n && props[i].code !== 92 && props[i].code !== 75 && props[i].code !== 76 && props[i].code !== 98) i++;
  }

  return { loops, isSolid };
}

function resolveAlignment(hCode: number, vCode: number): {
  hAlign?: 'left' | 'center' | 'right';
  vAlign?: 'baseline' | 'bottom' | 'middle' | 'top';
} {
  let hAlign: 'left' | 'center' | 'right' | undefined;
  let vAlign: 'baseline' | 'bottom' | 'middle' | 'top' | undefined;
  if (hCode === 1 || hCode === 4) hAlign = 'center';
  else if (hCode === 2) hAlign = 'right';
  else if (hCode === 0) hAlign = 'left';

  if (vCode === 1) vAlign = 'bottom';
  else if (vCode === 2) vAlign = 'middle';
  else if (vCode === 3) vAlign = 'top';
  else if (vCode === 0 && hCode === 4) vAlign = 'middle';
  return { hAlign, vAlign };
}

function resolveMTextAttachment(att: number): {
  hAlign: 'left' | 'center' | 'right';
  vAlign: 'top' | 'middle' | 'bottom';
} {
  switch (att) {
    case 1: return { hAlign: 'left', vAlign: 'top' };
    case 2: return { hAlign: 'center', vAlign: 'top' };
    case 3: return { hAlign: 'right', vAlign: 'top' };
    case 4: return { hAlign: 'left', vAlign: 'middle' };
    case 5: return { hAlign: 'center', vAlign: 'middle' };
    case 6: return { hAlign: 'right', vAlign: 'middle' };
    case 7: return { hAlign: 'left', vAlign: 'bottom' };
    case 8: return { hAlign: 'center', vAlign: 'bottom' };
    case 9: return { hAlign: 'right', vAlign: 'bottom' };
    default: return { hAlign: 'left', vAlign: 'top' };
  }
}

export function parseDxfBuffer(buffer: ArrayBuffer): ParsedDxf {
  const text = decodeDxfBuffer(buffer);
  return parseAsciiDxf(text);
}

export function parseAsciiDxf(content: string): ParsedDxf {
  const warnings: string[] = [];
  const entities: DxfEntity[] = [];
  const layerMap = new Map<string, LayerDef>();
  const blocks = new Map<string, BlockDef>();

  let pdmode: number | undefined;
  let pdsize: number | undefined;
  let insunits: number | undefined;
  let insbaseX: number | undefined;
  let insbaseY: number | undefined;
  let ltscale: number | undefined;
  let modelCount = 0;
  let paperCount = 0;
  let expandedInserts = 0;
  let hitLimit = false;

  try {
    // High-speed zero-copy line cursor over DXF string (handles 50MB+ files without massive pair arrays)
    const len = content.length;
    let pos = content.charCodeAt(0) === 0xfeff ? 1 : 0;

    const readLine = (): string | null => {
      if (pos >= len) return null;
      let end = content.indexOf('\n', pos);
      if (end === -1) end = len;
      let lineEnd = end;
      if (lineEnd > pos && content.charCodeAt(lineEnd - 1) === 13) lineEnd--;
      const s = content.slice(pos, lineEnd);
      pos = end < len ? end + 1 : len;
      return s;
    };

    const readPair = (): RawPair | null => {
      while (true) {
        const cLine = readLine();
        if (cLine === null) return null;
        const vLine = readLine();
        if (vLine === null) return null;
        const code = parseInt(cLine.trim(), 10);
        if (!Number.isNaN(code)) {
          return { code, val: vLine.trim() };
        }
      }
    };

    let currentSection = '';
    let inTable = '';
    let activeVar = '';
    let activeLayer: LayerDef | null = null;
    let activeBlock: BlockDef | null = null;
    let activeEntity: RawEntity | null = null;
    let activePoly: {
      layer: string;
      color?: string;
      aci?: number;
      trueColor?: number;
      linetype?: string;
      lineweight?: number;
      isPaperSpace?: boolean;
      closed: boolean;
      flags: number;
      vertices: Array<{ x: number; y: number; bulge: number; vFlag: number }>;
    } | null = null;
    let pendingInsertForAttribs: RawEntity | null = null;

    const entityList: RawEntity[] = [];

    const flushActivePoly = (target: RawEntity[]) => {
      if (!activePoly) return;
      // Convert accumulated polyline + vertex bulges into synthetic LWPOLYLINE RawEntity
      const props: RawPair[] = [
        { code: 8, val: activePoly.layer },
        { code: 70, val: String(activePoly.closed ? 1 : 0) },
      ];
      if (activePoly.aci !== undefined) props.push({ code: 62, val: String(activePoly.aci) });
      if (activePoly.trueColor !== undefined) props.push({ code: 420, val: String(activePoly.trueColor) });
      if (activePoly.linetype) props.push({ code: 6, val: activePoly.linetype });
      if (activePoly.lineweight !== undefined) props.push({ code: 370, val: String(activePoly.lineweight) });
      if (activePoly.isPaperSpace) props.push({ code: 67, val: '1' });

      const usable = activePoly.vertices.filter((v) => (v.vFlag & 16) === 0 && (v.vFlag & 128) === 0);
      for (const v of usable) {
        props.push({ code: 10, val: String(v.x) });
        props.push({ code: 20, val: String(v.y) });
        if (Math.abs(v.bulge) > 1e-7) props.push({ code: 42, val: String(v.bulge) });
      }
      if (usable.length >= 2) {
        target.push({ type: 'LWPOLYLINE', props });
      }
      activePoly = null;
    };

    const flushEntity = () => {
      if (!activeEntity) return;
      const e = activeEntity;
      activeEntity = null;
      const target = activeBlock ? activeBlock.entities : entityList;

      if (e.type === 'POLYLINE') {
        const flags = Math.round(getFirstNum(e.props, 70, 0));
        // Ignore pure polyface mesh (64) or 3D polygon mesh (16) only if empty vertices later
        const aciVal = hasCode(e.props, 62) ? Math.round(getFirstNum(e.props, 62, 256)) : undefined;
        const tcVal = hasCode(e.props, 420) ? Math.trunc(getFirstNum(e.props, 420, -1)) : undefined;
        activePoly = {
          layer: getFirstStr(e.props, 8, '0') || '0',
          aci: aciVal,
          trueColor: tcVal !== undefined && tcVal >= 0 ? tcVal : undefined,
          linetype: getFirstStr(e.props, 6, '') || undefined,
          lineweight: hasCode(e.props, 370) ? Math.round(getFirstNum(e.props, 370, -1)) : undefined,
          isPaperSpace: Math.round(getFirstNum(e.props, 67, 0)) === 1,
          closed: (flags & 1) === 1,
          flags,
          vertices: [],
        };
        return;
      }

      if (e.type === 'VERTEX' && activePoly) {
        activePoly.vertices.push({
          x: getFirstNum(e.props, 10, 0),
          y: getFirstNum(e.props, 20, 0),
          bulge: getFirstNum(e.props, 42, 0),
          vFlag: Math.round(getFirstNum(e.props, 70, 0)),
        });
        return;
      }

      if (e.type === 'SEQEND') {
        if (activePoly) {
          flushActivePoly(target);
        }
        pendingInsertForAttribs = null;
        return;
      }

      if (e.type === 'ATTRIB' && pendingInsertForAttribs) {
        if (!pendingInsertForAttribs.attribs) pendingInsertForAttribs.attribs = [];
        pendingInsertForAttribs.attribs.push(e);
        return;
      }

      if (e.type === 'INSERT') {
        const hasAttribs = Math.round(getFirstNum(e.props, 66, 0)) === 1;
        target.push(e);
        pendingInsertForAttribs = hasAttribs ? e : null;
        return;
      }

      target.push(e);
    };

    const flushLayer = () => {
      if (activeLayer && activeLayer.name) {
        layerMap.set(activeLayer.name, activeLayer);
      }
      activeLayer = null;
    };

    // Single-pass parse of HEADER, TABLES, BLOCKS, ENTITIES
    let pair: RawPair | null;
    while ((pair = readPair()) !== null) {
      const { code, val } = pair;

      if (code === 0) {
        const upper = val.toUpperCase();
        if (upper === 'SECTION') {
          flushEntity();
          flushLayer();
          currentSection = '';
          inTable = '';
          continue;
        }
        if (upper === 'ENDSEC') {
          flushEntity();
          flushLayer();
          if (activePoly) {
            flushActivePoly(activeBlock ? activeBlock.entities : entityList);
          }
          if (activeBlock) {
            blocks.set(activeBlock.name.toUpperCase(), activeBlock);
            activeBlock = null;
          }
          currentSection = '';
          inTable = '';
          continue;
        }
        if (upper === 'EOF') {
          flushEntity();
          flushLayer();
          if (activePoly) flushActivePoly(activeBlock ? activeBlock.entities : entityList);
          break;
        }

        if (currentSection === 'TABLES') {
          if (upper === 'TABLE') {
            flushLayer();
            inTable = '';
          } else if (upper === 'ENDTAB') {
            flushLayer();
            inTable = '';
          } else if (upper === 'LAYER' && inTable === 'LAYER') {
            flushLayer();
            activeLayer = { name: '', hidden: false };
          }
          continue;
        }

        if (currentSection === 'BLOCKS') {
          if (upper === 'BLOCK') {
            flushEntity();
            if (activePoly && activeBlock) flushActivePoly(activeBlock.entities);
            activeBlock = { name: '', baseX: 0, baseY: 0, entities: [] };
            pendingInsertForAttribs = null;
          } else if (upper === 'ENDBLK') {
            flushEntity();
            if (activePoly && activeBlock) flushActivePoly(activeBlock.entities);
            if (activeBlock && activeBlock.name) {
              blocks.set(activeBlock.name.toUpperCase(), activeBlock);
            }
            activeBlock = null;
            pendingInsertForAttribs = null;
          } else if (activeBlock) {
            flushEntity();
            activeEntity = { type: upper, props: [] };
          }
          continue;
        }

        if (currentSection === 'ENTITIES') {
          flushEntity();
          activeEntity = { type: upper, props: [] };
          continue;
        }
        continue;
      }

      if (code === 2 && !currentSection) {
        currentSection = val.toUpperCase();
        continue;
      }

      if (currentSection === 'HEADER') {
        if (code === 9) {
          activeVar = val.toUpperCase();
        } else if (activeVar === '$PDMODE' && code === 70) {
          const n = parseInt(val, 10);
          if (Number.isFinite(n)) pdmode = n;
        } else if (activeVar === '$PDSIZE' && code === 40) {
          const n = parseFloat(val);
          if (Number.isFinite(n)) pdsize = n;
        } else if (activeVar === '$INSUNITS' && code === 70) {
          const n = parseInt(val, 10);
          if (Number.isFinite(n)) insunits = n;
        } else if (activeVar === '$INSBASE' && code === 10) {
          const n = parseFloat(val);
          if (Number.isFinite(n)) insbaseX = n;
        } else if (activeVar === '$INSBASE' && code === 20) {
          const n = parseFloat(val);
          if (Number.isFinite(n)) insbaseY = n;
        } else if (activeVar === '$LTSCALE' && code === 40) {
          const n = parseFloat(val);
          if (Number.isFinite(n) && n > 0) ltscale = n;
        }
        continue;
      }

      if (currentSection === 'TABLES') {
        if (code === 2 && !inTable) {
          inTable = val.toUpperCase();
          continue;
        }
        if (activeLayer) {
          if (code === 2) activeLayer.name = val;
          else if (code === 62) {
            const aci = parseInt(val, 10);
            if (Number.isFinite(aci)) {
              if (aci < 0) activeLayer.hidden = true; // Negative ACI = layer OFF in AutoCAD
              const hex = aciToHex(Math.abs(aci));
              if (hex) activeLayer.color = hex;
            }
          } else if (code === 420) {
            const rgb = parseInt(val, 10);
            if (Number.isFinite(rgb) && rgb >= 0) activeLayer.color = trueColorToHex(rgb);
          } else if (code === 70) {
            const fl = parseInt(val, 10) || 0;
            if ((fl & 1) === 1) activeLayer.hidden = true; // Bit 1 = frozen layer
          } else if (code === 6) {
            activeLayer.linetype = val;
          } else if (code === 370) {
            const lw = parseInt(val, 10);
            if (Number.isFinite(lw) && lw >= 0) activeLayer.lineweight = lw;
          }
        }
        continue;
      }

      if (currentSection === 'BLOCKS' && activeBlock && !activeEntity) {
        if (code === 2 || code === 3) {
          if (!activeBlock.name) activeBlock.name = val;
        } else if (code === 10) {
          activeBlock.baseX = parseFloat(val) || 0;
        } else if (code === 20) {
          activeBlock.baseY = parseFloat(val) || 0;
        }
        continue;
      }

      if (activeEntity) {
        activeEntity.props.push({ code, val });
      }
    }

    // Ensure layer '0' exists
    if (!layerMap.has('0')) {
      layerMap.set('0', { name: '0', color: '#ffffff', hidden: false });
    }

    const ensureLayer = (name: string) => {
      if (!layerMap.has(name)) {
        layerMap.set(name, { name, hidden: false });
      }
      return layerMap.get(name)!;
    };

    const pushEntity = (ent: DxfEntity) => {
      if (entities.length >= MAX_EXPANDED_ENTITIES) {
        if (!hitLimit) {
          hitLimit = true;
          warnings.push(`اللوحة ضخمة جداً (${MAX_EXPANDED_ENTITIES.toLocaleString()}+ عنصر) — تم عرض أول ${MAX_EXPANDED_ENTITIES.toLocaleString()} عنصر للحفاظ على سرعة الجهاز.`);
        }
        return;
      }
      if (ent.isPaperSpace) paperCount++;
      else modelCount++;
      entities.push(ent);
    };

    const emitRawEntity = (raw: RawEntity, tf: Transform2D, depth: number, visitedBlocks: Set<string>) => {
      if (hitLimit) return;
      const t = raw.type;
      const props = raw.props;

      // AutoCAD layer rule: entities on layer '0' inside a block inherit the INSERT's layer
      const rawLayer = getFirstStr(props, 8, '0') || '0';
      const layer = depth > 0 && rawLayer === '0' ? tf.layer : rawLayer;
      const layerDef = ensureLayer(layer);

      const rawPaper = hasCode(props, 67) ? Math.round(getFirstNum(props, 67, 0)) === 1 : undefined;
      const isPaperSpace = rawPaper ?? tf.isPaperSpace ?? false;

      // Skip invisible entities (group 60 === 1)
      if (Math.round(getFirstNum(props, 60, 0)) === 1) return;

      const rawAci = hasCode(props, 62) ? Math.round(getFirstNum(props, 62, 256)) : undefined;
      const rawTrue = hasCode(props, 420) ? Math.trunc(getFirstNum(props, 420, -1)) : undefined;
      const color = resolveEntityColor({
        trueColor: rawTrue !== undefined && rawTrue >= 0 ? rawTrue : undefined,
        aci: rawAci,
        layerColor: layerDef.color,
        blockColor: tf.blockColor,
      });

      const rawLt = getFirstStr(props, 6, '').trim();
      const ltUpper = rawLt.toUpperCase();
      const linetype =
        !rawLt || ltUpper === 'BYLAYER'
          ? layerDef.linetype
          : ltUpper === 'BYBLOCK'
            ? tf.blockLinetype || layerDef.linetype
            : rawLt;

      const rawLw = hasCode(props, 370) ? Math.round(getFirstNum(props, 370, -1)) : -1;
      const lineweight =
        rawLw >= 0
          ? rawLw
          : rawLw === -2
            ? tf.blockLineweight ?? layerDef.lineweight
            : layerDef.lineweight;

      const commonBase = {
        layer,
        color,
        linetype: linetype && linetype.toUpperCase() !== 'CONTINUOUS' ? linetype : undefined,
        lineweight,
        isPaperSpace: isPaperSpace || undefined,
      };

      // ---- BLOCK INSERT (with nested recursion, MINSERT array, & ATTRIBs!) ----
      if (t === 'INSERT' && depth < MAX_INSERT_DEPTH) {
        const blkName = getFirstStr(props, 2, '');
        const blk = blocks.get(blkName.toUpperCase());
        const insX = getFirstNum(props, 10, 0);
        const insY = getFirstNum(props, 20, 0);
        const sx = hasCode(props, 41) ? getFirstNum(props, 41, 1) : 1;
        const sy = hasCode(props, 42) ? getFirstNum(props, 42, 1) : 1;
        const rot = getFirstNum(props, 50, 0);
        const cols = Math.max(1, Math.min(500, Math.round(getFirstNum(props, 70, 1))));
        const rows = Math.max(1, Math.min(500, Math.round(getFirstNum(props, 71, 1))));
        const colSp = getFirstNum(props, 44, 0);
        const rowSp = getFirstNum(props, 45, 0);

        if (blk && !visitedBlocks.has(blkName.toUpperCase())) {
          expandedInserts++;
          const rad = (rot * Math.PI) / 180;
          const nextVisited = new Set(visitedBlocks);
          nextVisited.add(blkName.toUpperCase());
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const ox = insX + c * colSp * Math.cos(rad) - r * rowSp * Math.sin(rad);
              const oy = insY + c * colSp * Math.sin(rad) + r * rowSp * Math.cos(rad);
              const childTf = composeTransform(
                tf,
                ox,
                oy,
                sx,
                sy,
                rot,
                blk.baseX,
                blk.baseY,
                layer,
                color,
                linetype,
                lineweight,
                isPaperSpace
              );
              for (let k = 0; k < blk.entities.length; k++) {
                if (hitLimit) break;
                emitRawEntity(blk.entities[k], childTf, depth + 1, nextVisited);
              }
            }
          }
        }

        // Emit attached ATTRIB values (title blocks, survey codes, manhole labels)
        if (raw.attribs && raw.attribs.length > 0) {
          for (const att of raw.attribs) {
            emitRawEntity({ type: 'ATTRIB', props: att.props }, tf, depth, visitedBlocks);
          }
        }
        return;
      }

      // ---- DIMENSION (prefer anonymous *D block for 100% authentic AutoCAD look!) ----
      if (t === 'DIMENSION') {
        const blkName = getFirstStr(props, 2, '');
        const blk = blkName ? blocks.get(blkName.toUpperCase()) : undefined;
        if (blk && depth < MAX_INSERT_DEPTH && !visitedBlocks.has(blkName.toUpperCase())) {
          const nextVisited = new Set(visitedBlocks);
          nextVisited.add(blkName.toUpperCase());
          for (let k = 0; k < blk.entities.length; k++) {
            emitRawEntity(blk.entities[k], tf, depth + 1, nextVisited);
          }
          return;
        }
        // Geometry fallback if anonymous block missing
        const pDef = applyTx(tf, getFirstNum(props, 10, 0), getFirstNum(props, 20, 0));
        const p1 = hasCode(props, 13) ? applyTx(tf, getFirstNum(props, 13, 0), getFirstNum(props, 23, 0)) : null;
        const p2 = hasCode(props, 14) ? applyTx(tf, getFirstNum(props, 14, 0), getFirstNum(props, 24, 0)) : null;
        const pTxt = hasCode(props, 11) ? applyTx(tf, getFirstNum(props, 11, 0), getFirstNum(props, 21, 0)) : pDef;
        if (p1 && p2) {
          const dimLineY = pDef.y;
          const dx1 = Math.abs(p2.x - p1.x);
          const dy1 = Math.abs(p2.y - p1.y);
          if (Math.abs(pDef.y - p1.y) > 1e-4 && dx1 >= dy1) {
            pushEntity({ id: nextCadId('d'), type: 'LINE', ...commonBase, x1: p1.x, y1: p1.y, x2: p1.x, y2: dimLineY });
            pushEntity({ id: nextCadId('d'), type: 'LINE', ...commonBase, x1: p2.x, y1: p2.y, x2: p2.x, y2: dimLineY });
            pushEntity({ id: nextCadId('d'), type: 'LINE', ...commonBase, x1: p1.x, y1: dimLineY, x2: p2.x, y2: dimLineY });
          } else {
            pushEntity({ id: nextCadId('d'), type: 'LINE', ...commonBase, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
          }
          const rawLbl = getFirstStr(props, 1, '');
          const meas = getFirstNum(props, 42, Math.hypot(p2.x - p1.x, p2.y - p1.y));
          const lbl = rawLbl && rawLbl !== '<>' ? cleanMText(rawLbl) : meas.toFixed(2);
          if (lbl) {
            const estH = Math.max(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.06, 0.05);
            pushEntity({ id: nextCadId('dt'), type: 'TEXT', ...commonBase, x: pTxt.x, y: pTxt.y, h: estH, text: lbl, hAlign: 'center', vAlign: 'middle' });
          }
        }
        return;
      }

      if (t === 'LINE') {
        const p1 = applyTx(tf, getFirstNum(props, 10, 0), getFirstNum(props, 20, 0));
        const p2 = applyTx(tf, getFirstNum(props, 11, 0), getFirstNum(props, 21, 0));
        pushEntity({ id: nextCadId('ln'), type: 'LINE', ...commonBase, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        return;
      }

      if (t === 'CIRCLE') {
        const cx0 = getFirstNum(props, 10, 0);
        const cy0 = getFirstNum(props, 20, 0);
        const r = Math.abs(getFirstNum(props, 40, 0));
        if (r <= 1e-10) return;
        if (isIdentityMatrix(tf)) {
          pushEntity({ id: nextCadId('ci'), type: 'CIRCLE', ...commonBase, cx: cx0, cy: cy0, r });
        } else if (isUniformScale(tf)) {
          const c = applyTx(tf, cx0, cy0);
          pushEntity({ id: nextCadId('ci'), type: 'CIRCLE', ...commonBase, cx: c.x, cy: c.y, r: r * tf.sx });
        } else {
          // Non-uniformly scaled circle inside block becomes an exact ellipse polyline
          const pts: CadPoint2D[] = [];
          for (let k = 0; k < 48; k++) {
            const ang = (k / 48) * Math.PI * 2;
            pts.push(applyTx(tf, cx0 + r * Math.cos(ang), cy0 + r * Math.sin(ang)));
          }
          pushEntity({ id: nextCadId('ce'), type: 'POLYLINE', ...commonBase, closed: true, points: pts });
        }
        return;
      }

      if (t === 'ARC') {
        const cx0 = getFirstNum(props, 10, 0);
        const cy0 = getFirstNum(props, 20, 0);
        const r = Math.abs(getFirstNum(props, 40, 0));
        const sa = getFirstNum(props, 50, 0);
        const ea = getFirstNum(props, 51, 90);
        if (r <= 1e-10) return;
        if (isIdentityMatrix(tf)) {
          pushEntity({ id: nextCadId('ar'), type: 'ARC', ...commonBase, cx: cx0, cy: cy0, r, startAngle: sa, endAngle: ea });
        } else if (isUniformScale(tf)) {
          const c = applyTx(tf, cx0, cy0);
          pushEntity({
            id: nextCadId('ar'),
            type: 'ARC',
            ...commonBase,
            cx: c.x,
            cy: c.y,
            r: r * tf.sx,
            startAngle: sa + tf.rotDeg,
            endAngle: ea + tf.rotDeg,
          });
        } else {
          // Mirrored or non-uniformly scaled arc: sample points directly through transform matrix
          let sRad = (sa * Math.PI) / 180;
          let eRad = (ea * Math.PI) / 180;
          let sweep = eRad - sRad;
          if (sweep <= 1e-6) sweep += Math.PI * 2;
          const steps = Math.max(8, Math.min(48, Math.ceil((sweep / (Math.PI * 2)) * 48)));
          const pts: CadPoint2D[] = [];
          for (let k = 0; k <= steps; k++) {
            const ang = sRad + (sweep * k) / steps;
            pts.push(applyTx(tf, cx0 + r * Math.cos(ang), cy0 + r * Math.sin(ang)));
          }
          pushEntity({ id: nextCadId('ap'), type: 'POLYLINE', ...commonBase, closed: false, points: pts });
        }
        return;
      }

      if (t === 'ELLIPSE') {
        const cx = getFirstNum(props, 10, 0);
        const cy = getFirstNum(props, 20, 0);
        const mx = getFirstNum(props, 11, 1);
        const my = getFirstNum(props, 21, 0);
        const ratio = getFirstNum(props, 40, 0.5);
        const startParam = hasCode(props, 41) ? getFirstNum(props, 41, 0) : 0;
        const endParam = hasCode(props, 42) ? getFirstNum(props, 42, Math.PI * 2) : Math.PI * 2;
        const res = sampleEllipsePoints(cx, cy, mx, my, ratio, startParam, endParam, 64);
        const pts = res.points.map((p) => applyTx(tf, p.x, p.y));
        if (pts.length >= 2) {
          pushEntity({ id: nextCadId('el'), type: 'POLYLINE', ...commonBase, closed: res.closed, points: pts });
        }
        return;
      }

      if (t === 'LWPOLYLINE') {
        const closed = (Math.round(getFirstNum(props, 70, 0)) & 1) === 1;
        const rawVerts: Array<{ x: number; y: number; bulge: number }> = [];
        let cur: { x: number; y: number; bulge: number } | null = null;
        for (let i = 0; i < props.length; i++) {
          const { code, val } = props[i];
          if (code === 10) {
            if (cur) rawVerts.push(cur);
            cur = { x: parseFloat(val) || 0, y: 0, bulge: 0 };
          } else if (code === 20 && cur) {
            cur.y = parseFloat(val) || 0;
          } else if (code === 42 && cur) {
            cur.bulge = parseFloat(val) || 0;
          }
        }
        if (cur) rawVerts.push(cur);
        if (rawVerts.length < 2) return;

        const pts: CadPoint2D[] = [];
        const hasBulge = rawVerts.some((v) => Math.abs(v.bulge) > 1e-6);
        if (!hasBulge) {
          for (let i = 0; i < rawVerts.length; i++) {
            pts.push(applyTx(tf, rawVerts[i].x, rawVerts[i].y));
          }
        } else {
          const detSign = tf.det < 0 ? -1 : 1;
          for (let i = 0; i < rawVerts.length; i++) {
            const p1 = applyTx(tf, rawVerts[i].x, rawVerts[i].y);
            if (i === 0) pts.push(p1);
            const nextIdx = i + 1 < rawVerts.length ? i + 1 : closed ? 0 : -1;
            if (nextIdx >= 0) {
              const p2 = applyTx(tf, rawVerts[nextIdx].x, rawVerts[nextIdx].y);
              const seg = bulgeArcPoints(p1, p2, rawVerts[i].bulge * detSign);
              for (let s = 0; s < seg.length; s++) {
                if (!(closed && nextIdx === 0 && s === seg.length - 1)) pts.push(seg[s]);
              }
            }
          }
        }
        if (pts.length >= 2) {
          pushEntity({ id: nextCadId('lw'), type: 'POLYLINE', ...commonBase, closed, points: pts });
        }
        return;
      }

      if (t === 'SOLID' || t === 'TRACE' || t === '3DFACE') {
        const p0 = applyTx(tf, getFirstNum(props, 10, 0), getFirstNum(props, 20, 0));
        const p1 = applyTx(tf, getFirstNum(props, 11, 0), getFirstNum(props, 21, 0));
        const p2 = applyTx(tf, getFirstNum(props, 12, 0), getFirstNum(props, 22, 0));
        const hasP3 = hasCode(props, 13) || hasCode(props, 23);
        const p3 = hasP3 ? applyTx(tf, getFirstNum(props, 13, 0), getFirstNum(props, 23, 0)) : p2;
        // AutoCAD SOLID/TRACE order is bow-tie: 0 -> 1 -> 3 -> 2
        const pts = t === '3DFACE' ? [p0, p1, p2, p3] : [p0, p1, p3, p2];
        pushEntity({
          id: nextCadId('so'),
          type: 'POLYLINE',
          ...commonBase,
          closed: true,
          points: pts,
          fillColor: t === '3DFACE' ? undefined : color || layerDef.color,
          fillOpacity: t === '3DFACE' ? undefined : 0.92,
          stroke: t === '3DFACE',
        });
        return;
      }

      if (t === 'WIPEOUT') {
        const rawPts: CadPoint2D[] = [];
        let cx: number | null = null;
        for (let i = 0; i < props.length; i++) {
          if (props[i].code === 14) cx = parseFloat(props[i].val) || 0;
          else if (props[i].code === 24 && cx !== null) {
            rawPts.push(applyTx(tf, cx, parseFloat(props[i].val) || 0));
            cx = null;
          }
        }
        if (rawPts.length >= 3) {
          pushEntity({
            id: nextCadId('wo'),
            type: 'POLYLINE',
            ...commonBase,
            closed: true,
            points: rawPts,
          });
        }
        return;
      }

      if (t === 'HATCH') {
        const { loops, isSolid } = parseDxfHatchLoops(props, tf);
        if (loops.length === 0) return;
        const hatchColor = color || layerDef.color || '#94a3b8';
        // Group outer loop(s) with inner island holes cleanly using evenodd fill
        if (loops.length === 1) {
          pushEntity({
            id: nextCadId('ht'),
            type: 'POLYLINE',
            ...commonBase,
            closed: true,
            points: loops[0].pts,
            fillColor: hatchColor,
            fillOpacity: isSolid ? 0.85 : 0.16,
            stroke: !isSolid,
          });
        } else {
          // Put first/largest loop as base and all remaining loops as evenodd sub-paths
          const areaOf = (pts: CadPoint2D[]) => {
            let s = 0;
            for (let k = 0; k < pts.length; k++) {
              const a = pts[k];
              const b = pts[(k + 1) % pts.length];
              s += a.x * b.y - b.x * a.y;
            }
            return Math.abs(s) * 0.5;
          };
          const sorted = loops.slice().sort((a, b) => areaOf(b.pts) - areaOf(a.pts));
          pushEntity({
            id: nextCadId('ht'),
            type: 'POLYLINE',
            ...commonBase,
            closed: true,
            points: sorted[0].pts,
            holes: sorted.slice(1).map((l) => l.pts),
            fillColor: hatchColor,
            fillOpacity: isSolid ? 0.85 : 0.16,
            stroke: !isSolid,
          });
        }
        return;
      }

      if (t === 'SPLINE') {
        const flags = Math.round(getFirstNum(props, 70, 0));
        const closed = (flags & 1) === 1;
        const degree = Math.round(getFirstNum(props, 71, 3));
        const knots: number[] = [];
        const weights: number[] = [];
        const ctrl: CadPoint2D[] = [];
        const fit: CadPoint2D[] = [];
        let curCx: number | null = null;
        let curFx: number | null = null;
        for (let i = 0; i < props.length; i++) {
          const { code, val } = props[i];
          if (code === 40) knots.push(parseFloat(val) || 0);
          else if (code === 41) weights.push(parseFloat(val) || 1);
          else if (code === 10) curCx = parseFloat(val) || 0;
          else if (code === 20 && curCx !== null) { ctrl.push({ x: curCx, y: parseFloat(val) || 0 }); curCx = null; }
          else if (code === 11) curFx = parseFloat(val) || 0;
          else if (code === 21 && curFx !== null) { fit.push({ x: curFx, y: parseFloat(val) || 0 }); curFx = null; }
        }
        const evalPts =
          ctrl.length >= 2
            ? evaluateBSpline(ctrl, degree, knots, weights.length === ctrl.length ? weights : undefined, closed, 10)
            : fit.length >= 2
              ? evaluateFitSpline(fit, closed, 10)
              : [];
        if (evalPts.length >= 2) {
          pushEntity({
            id: nextCadId('sp'),
            type: 'POLYLINE',
            ...commonBase,
            closed,
            points: evalPts.map((p) => applyTx(tf, p.x, p.y)),
          });
        }
        return;
      }

      if (t === 'LEADER') {
        const pts: CadPoint2D[] = [];
        let cx: number | null = null;
        for (let i = 0; i < props.length; i++) {
          if (props[i].code === 10) cx = parseFloat(props[i].val) || 0;
          else if (props[i].code === 20 && cx !== null) {
            pts.push(applyTx(tf, cx, parseFloat(props[i].val) || 0));
            cx = null;
          }
        }
        if (pts.length >= 2) {
          pushEntity({ id: nextCadId('ld'), type: 'POLYLINE', ...commonBase, closed: false, points: pts });
        }
        return;
      }

      if (t === 'MULTILEADER' || t === 'MLEADER') {
        // Extract leader vertices and text label if present
        const pts: CadPoint2D[] = [];
        let cx: number | null = null;
        let label = '';
        let txtX = 0;
        let txtY = 0;
        let txtH = 0;
        let hasTxtPos = false;
        for (let i = 0; i < props.length; i++) {
          const { code, val } = props[i];
          if (code === 10) cx = parseFloat(val) || 0;
          else if (code === 20 && cx !== null) { pts.push(applyTx(tf, cx, parseFloat(val) || 0)); cx = null; }
          else if (code === 304 && val) label = cleanMText(val);
          else if (code === 12) { txtX = parseFloat(val) || 0; hasTxtPos = true; }
          else if (code === 22) txtY = parseFloat(val) || 0;
          else if (code === 40 && txtH === 0) txtH = parseFloat(val) || 0;
        }
        if (pts.length >= 2) {
          pushEntity({ id: nextCadId('ml'), type: 'POLYLINE', ...commonBase, closed: false, points: pts.slice(0, 6) });
        }
        if (label && (hasTxtPos || pts.length > 0)) {
          const p = hasTxtPos ? applyTx(tf, txtX, txtY) : pts[pts.length - 1];
          pushEntity({ id: nextCadId('mt'), type: 'TEXT', ...commonBase, x: p.x, y: p.y, h: txtH > 0 ? txtH * Math.abs(tf.sy) : 0.4, text: label });
        }
        return;
      }

      if (t === 'RAY' || t === 'XLINE') {
        const bx = getFirstNum(props, 10, 0);
        const by = getFirstNum(props, 20, 0);
        const dx = getFirstNum(props, 11, 1);
        const dy = getFirstNum(props, 21, 0);
        const dLen = Math.hypot(dx, dy) || 1;
        const ux = dx / dLen;
        const uy = dy / dLen;
        const reach = 1000;
        const p1 = t === 'RAY' ? applyTx(tf, bx, by) : applyTx(tf, bx - ux * reach, by - uy * reach);
        const p2 = applyTx(tf, bx + ux * reach, by + uy * reach);
        pushEntity({ id: nextCadId('ry'), type: 'LINE', ...commonBase, isConstruction: true, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        return;
      }

      if (t === 'POINT') {
        const p = applyTx(tf, getFirstNum(props, 10, 0), getFirstNum(props, 20, 0));
        pushEntity({ id: nextCadId('pt'), type: 'POINT', ...commonBase, x: p.x, y: p.y, z: getFirstNum(props, 30, 0) });
        return;
      }

      if (t === 'TEXT' || t === 'ATTRIB') {
        // Skip invisible attribute flag (bit 1)
        if (t === 'ATTRIB' && (Math.round(getFirstNum(props, 70, 0)) & 1) === 1) return;
        const rawText = decodeDxfUnicode(getFirstStr(props, 1, ''));
        if (!rawText.trim()) return;
        const hCode = Math.round(getFirstNum(props, 72, 0));
        const vCode = Math.round(getFirstNum(props, 73, 0));
        const useSecondPt = (hCode !== 0 || vCode !== 0) && hasCode(props, 11);
        const px = useSecondPt ? getFirstNum(props, 11, getFirstNum(props, 10, 0)) : getFirstNum(props, 10, 0);
        const py = useSecondPt ? getFirstNum(props, 21, getFirstNum(props, 20, 0)) : getFirstNum(props, 20, 0);
        const p = applyTx(tf, px, py);
        const rawH = Math.abs(getFirstNum(props, 40, 0.5)) || 0.5;
        const rot = getFirstNum(props, 50, 0) + tf.rotDeg;
        const align = resolveAlignment(hCode, vCode);
        pushEntity({
          id: nextCadId('tx'),
          type: 'TEXT',
          ...commonBase,
          x: p.x,
          y: p.y,
          h: rawH * Math.max(1e-9, tf.sy),
          text: rawText,
          rotation: Math.abs(rot) > 0.05 ? rot : undefined,
          hAlign: align.hAlign,
          vAlign: align.vAlign,
        });
        return;
      }

      if (t === 'MTEXT') {
        const chunks = [...getAllStr(props, 3), getFirstStr(props, 1, '')];
        const cleaned = cleanMText(chunks.join(''));
        if (!cleaned) return;
        const p = applyTx(tf, getFirstNum(props, 10, 0), getFirstNum(props, 20, 0));
        const rawH = Math.abs(getFirstNum(props, 40, 0.5)) || 0.5;
        let rot = 0;
        if (hasCode(props, 11) || hasCode(props, 21)) {
          rot = (Math.atan2(getFirstNum(props, 21, 0), getFirstNum(props, 11, 1)) * 180) / Math.PI;
        } else if (hasCode(props, 50)) {
          const v = getFirstNum(props, 50, 0);
          rot = v;
        }
        rot += tf.rotDeg;
        const att = resolveMTextAttachment(Math.round(getFirstNum(props, 71, 1)));
        const width = getFirstNum(props, 41, 0);
        pushEntity({
          id: nextCadId('mt'),
          type: 'TEXT',
          ...commonBase,
          x: p.x,
          y: p.y,
          h: rawH * Math.max(1e-9, tf.sy),
          text: cleaned,
          rotation: Math.abs(rot) > 0.05 ? rot : undefined,
          hAlign: att.hAlign,
          vAlign: att.vAlign,
          width: width > 0 ? width * Math.max(1e-9, tf.sx) : undefined,
        });
        return;
      }
    };

    const emptyVisited = new Set<string>();
    for (let k = 0; k < entityList.length; k++) {
      if (hitLimit) break;
      emitRawEntity(entityList[k], IDENTITY_TX, 0, emptyVisited);
    }
  } catch (err) {
    warnings.push(`تحذير أثناء قراءة الملف: ${err instanceof Error ? err.message : 'صيغة غير قياسية'}`);
  }

  const layers: string[] = [];
  const layerColors: Record<string, string> = {};
  const hiddenLayers: string[] = [];
  const layerLinetypes: Record<string, string> = {};
  const layerLineweights: Record<string, number> = {};

  layerMap.forEach((def, name) => {
    layers.push(name);
    if (def.color) layerColors[name] = def.color;
    if (def.hidden) hiddenLayers.push(name);
    if (def.linetype) layerLinetypes[name] = def.linetype;
    if (def.lineweight !== undefined) layerLineweights[name] = def.lineweight;
  });

  if (layers.length === 0) layers.push('0');

  return {
    entities,
    layers,
    layerColors,
    hiddenLayers,
    layerLinetypes,
    layerLineweights,
    bounds: computeBounds(entities),
    warnings,
    pdmode,
    pdsize,
    insunits,
    insbase:
      insbaseX !== undefined || insbaseY !== undefined
        ? { x: insbaseX ?? 0, y: insbaseY ?? 0 }
        : undefined,
    ltscale,
    modelCount,
    paperCount,
    blockCount: blocks.size,
    expandedInserts,
  };
}

export function computeBounds(
  entities: DxfEntity[],
  opts?: { includePaperSpace?: boolean; hiddenLayers?: Set<string> }
): { minX: number; minY: number; maxX: number; maxY: number } {
  const hidden = opts?.hiddenLayers;
  const includePaper = opts?.includePaperSpace ?? false;

  // Prefer Model Space entities for accurate zoom-fit unless drawing is paper-space-only
  let hasModel = false;
  if (!includePaper) {
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e.isPaperSpace && !e.isConstruction && !(hidden && hidden.has(e.layer))) {
        hasModel = true;
        break;
      }
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const grow = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (e.isConstruction) continue;
    if (hidden && hidden.has(e.layer)) continue;
    if (hasModel && e.isPaperSpace) continue;

    if (e.type === 'LINE') {
      grow(e.x1, e.y1);
      grow(e.x2, e.y2);
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      grow(e.cx - e.r, e.cy - e.r);
      grow(e.cx + e.r, e.cy + e.r);
    } else if (e.type === 'POLYLINE') {
      for (let j = 0; j < e.points.length; j++) {
        grow(e.points[j].x, e.points[j].y);
      }
    } else if (e.type === 'POINT' || e.type === 'TEXT') {
      grow(e.x, e.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 20, maxY: 14 };
  }
  if (minX === maxX) {
    const pad = Math.abs(minX) > 1000 ? 5 : 1;
    minX -= pad;
    maxX += pad;
  }
  if (minY === maxY) {
    const pad = Math.abs(minY) > 1000 ? 5 : 1;
    minY -= pad;
    maxY += pad;
  }
  return { minX, minY, maxX, maxY };
}

export function exportEntitiesToDxf(
  entities: DxfEntity[],
  layers?: string[],
  layerColors?: Record<string, string>
): string {
  const layerNames = Array.from(
    new Set([...(layers ?? []), ...entities.map((e) => e.layer || '0'), '0'])
  );
  const out: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS', '70', '6', // Meters
    '9', '$DWGCODEPAGE', '3', 'ANSI_1256',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', String(layerNames.length),
  ];

  const hexTo24Bit = (hex?: string): number | null => {
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
    return parseInt(hex.slice(1), 16);
  };

  layerNames.forEach((ln, idx) => {
    const rgb = hexTo24Bit(layerColors?.[ln]);
    out.push('0', 'LAYER', '2', ln, '70', '0', '62', String((idx % 6) + 1));
    if (rgb !== null) out.push('420', String(rgb));
    out.push('6', 'CONTINUOUS');
  });

  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');

  const pushColorProps = (e: DxfEntity) => {
    const rgb = hexTo24Bit(e.color);
    if (rgb !== null) out.push('420', String(rgb));
    if (e.linetype) out.push('6', e.linetype);
    if (e.lineweight !== undefined && e.lineweight >= 0) out.push('370', String(e.lineweight));
    if (e.isPaperSpace) out.push('67', '1');
  };

  for (const e of entities) {
    const layer = e.layer || '0';
    if (e.type === 'LINE') {
      out.push(
        '0', 'LINE',
        '8', layer,
        '10', e.x1.toFixed(6), '20', e.y1.toFixed(6), '30', '0.0',
        '11', e.x2.toFixed(6), '21', e.y2.toFixed(6), '31', '0.0'
      );
      pushColorProps(e);
    } else if (e.type === 'CIRCLE') {
      out.push(
        '0', 'CIRCLE',
        '8', layer,
        '10', e.cx.toFixed(6), '20', e.cy.toFixed(6), '30', '0.0',
        '40', e.r.toFixed(6)
      );
      pushColorProps(e);
    } else if (e.type === 'ARC') {
      out.push(
        '0', 'ARC',
        '8', layer,
        '10', e.cx.toFixed(6), '20', e.cy.toFixed(6), '30', '0.0',
        '40', e.r.toFixed(6),
        '50', e.startAngle.toFixed(4),
        '51', e.endAngle.toFixed(4)
      );
      pushColorProps(e);
    } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
      out.push(
        '0', 'LWPOLYLINE',
        '8', layer,
        '90', String(e.points.length),
        '70', e.closed ? '1' : '0'
      );
      pushColorProps(e);
      for (const p of e.points) {
        out.push('10', p.x.toFixed(6), '20', p.y.toFixed(6));
      }
    } else if (e.type === 'POINT') {
      out.push(
        '0', 'POINT',
        '8', layer,
        '10', e.x.toFixed(6), '20', e.y.toFixed(6), '30', (e.z ?? 0).toFixed(6)
      );
      pushColorProps(e);
    } else if (e.type === 'TEXT') {
      if (e.text.includes('\n')) {
        out.push(
          '0', 'MTEXT',
          '8', layer,
          '10', e.x.toFixed(6), '20', e.y.toFixed(6), '30', '0.0',
          '40', e.h.toFixed(5),
          '50', (e.rotation ?? 0).toFixed(3),
          '1', e.text.replace(/\n/g, '\\P')
        );
      } else {
        out.push(
          '0', 'TEXT',
          '8', layer,
          '10', e.x.toFixed(6), '20', e.y.toFixed(6), '30', '0.0',
          '40', e.h.toFixed(5),
          '50', (e.rotation ?? 0).toFixed(3),
          '1', e.text
        );
      }
      pushColorProps(e);
    }
  }

  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

export const SAMPLE_FLOORPLAN_DXF = `0
SECTION
2
ENTITIES
0
LWPOLYLINE
8
WALLS
70
1
10
0
20
0
10
16
20
0
10
16
20
11
10
0
20
11
0
LWPOLYLINE
8
WALLS
70
1
10
0.3
20
0.3
10
15.7
20
0.3
10
15.7
20
10.7
10
0.3
20
10.7
0
LINE
8
WALLS
10
6.2
20
0.3
10
6.2
20
6.5
0
LINE
8
WALLS
10
11.0
20
0.3
10
11.0
20
10.7
0
LINE
8
WALLS
10
0.3
20
6.5
10
11.0
20
6.5
0
LINE
8
WALLS
10
11.0
20
5.2
10
15.7
20
5.2
0
CIRCLE
8
COLUMNS
10
0.3
20
0.3
40
0.22
0
CIRCLE
8
COLUMNS
10
6.2
20
0.3
40
0.22
0
CIRCLE
8
COLUMNS
10
11.0
20
0.3
40
0.22
0
CIRCLE
8
COLUMNS
10
15.7
20
0.3
40
0.22
0
CIRCLE
8
COLUMNS
10
0.3
20
6.5
40
0.22
0
CIRCLE
8
COLUMNS
10
6.2
20
6.5
40
0.22
0
CIRCLE
8
COLUMNS
10
11.0
20
6.5
40
0.22
0
CIRCLE
8
COLUMNS
10
15.7
20
5.2
40
0.22
0
CIRCLE
8
COLUMNS
10
0.3
20
10.7
40
0.22
0
CIRCLE
8
COLUMNS
10
11.0
20
10.7
40
0.22
0
CIRCLE
8
COLUMNS
10
15.7
20
10.7
40
0.22
0
ARC
8
DOORS
10
6.2
20
6.5
40
1.1
50
0
51
90
0
ARC
8
DOORS
10
11.0
20
3.2
40
1.0
50
270
51
360
0
ARC
8
DOORS
10
12.8
20
5.2
40
1.0
50
0
51
90
0
CIRCLE
8
FURNITURE
10
3.2
20
3.3
40
1.2
0
LWPOLYLINE
8
DIMENSIONS
70
0
10
0
20
-0.9
10
16
20
-0.9
0
LINE
8
DIMENSIONS
10
0
20
-0.4
10
0
20
-1.2
0
LINE
8
DIMENSIONS
10
16
20
-0.4
10
16
20
-1.2
0
TEXT
8
LABELS
10
7.2
20
-1.5
40
0.55
1
16.00 m
0
TEXT
8
LABELS
10
1.8
20
3.1
40
0.5
1
MAJLIS 6.0x6.2
0
TEXT
8
LABELS
10
7.1
20
3.2
40
0.5
1
LIVING 4.8x6.2
0
TEXT
8
LABELS
10
4.2
20
8.4
40
0.5
1
CORRIDOR / HALL
0
TEXT
8
LABELS
10
11.9
20
2.7
40
0.5
1
MASTER BED
0
TEXT
8
LABELS
10
12.0
20
7.9
40
0.5
1
KITCHEN
0
LINE
8
DIMENSIONS
10
16.8
20
0
10
16.8
20
11
0
TEXT
8
LABELS
10
17.1
20
5.4
40
0.5
1
11.00 m
0
ENDSEC
0
EOF`;
