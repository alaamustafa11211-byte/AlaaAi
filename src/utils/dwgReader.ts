import { DxfEntity, nextCadId, parseDxfBuffer } from './dxfParser';
import {
  bulgeArcPoints,
  CadPoint2D,
  cleanMText,
  decodeDxfUnicode,
  evaluateBSpline,
  evaluateFitSpline,
  resolveEntityColor,
  sampleEllipsePoints,
  trueColorToHex,
  aciToHex,
} from './aciColors';

export interface ParsedDwgResult {
  entities: DxfEntity[];
  layers: string[];
  layerColors: Record<string, string>;
  hiddenLayers: string[];
  layerLinetypes: Record<string, string>;
  layerLineweights: Record<string, number>;
  version: string;
  pdmode?: number;
  pdsize?: number;
  insunits?: number;
  insbase?: { x: number; y: number };
  ltscale?: number;
  modelCount: number;
  paperCount: number;
  blockCount: number;
  expandedInserts: number;
  warnings: string[];
}

interface LayerMeta {
  color?: string;
  hidden: boolean;
  linetype?: string;
  lineweight?: number;
}

interface Transform2D {
  tx: number;
  ty: number;
  a: number;
  b: number;
  c: number;
  d: number;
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
  rotRad: number,
  baseX: number,
  baseY: number,
  layer: string,
  blockColor?: string,
  blockLinetype?: string,
  blockLineweight?: number,
  isPaperSpace?: boolean
): Transform2D {
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const la = cos * sx;
  const lb = sin * sx;
  const lc = -sin * sy;
  const ld = cos * sy;
  const ltx = insX - (la * baseX + lc * baseY);
  const lty = insY - (lb * baseX + ld * baseY);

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

function toDeg(val: number): number {
  return (val * 180) / Math.PI;
}

function isRadLikely(a: number, b: number): boolean {
  return Math.abs(a) <= Math.PI * 2.05 && Math.abs(b) <= Math.PI * 2.05;
}

function resolveRotationDeg(raw: Record<string, unknown>): number {
  const r = Number(raw.rotation);
  if (!Number.isFinite(r) || r === 0) return 0;
  // LibreDWG returns entity rotations in radians
  return Math.abs(r) <= Math.PI * 2.05 ? toDeg(r) : r;
}

function getPt(obj: unknown): CadPoint2D | null {
  if (!obj || typeof obj !== 'object') return null;
  const o = obj as { x?: unknown; y?: unknown };
  const x = Number(o.x);
  const y = Number(o.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function parseDwgColor(raw: {
  color?: unknown;
  colorIndex?: unknown;
  rgb?: unknown;
  layerColor?: string;
  blockColor?: string;
}): string | undefined {
  const rgbNum =
    typeof raw.rgb === 'number'
      ? raw.rgb
      : typeof raw.color === 'number' && raw.color > 256
        ? raw.color
        : undefined;
  const aciNum =
    typeof raw.colorIndex === 'number'
      ? raw.colorIndex
      : typeof raw.color === 'number' && raw.color >= 0 && raw.color <= 256
        ? raw.color
        : undefined;
  return resolveEntityColor({
    trueColor: rgbNum !== undefined && rgbNum >= 0 ? rgbNum : undefined,
    aci: aciNum,
    layerColor: raw.layerColor,
    blockColor: raw.blockColor,
  });
}

function mapLineweight(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  if (raw < 0) return undefined; // ByLayer (-1), ByBlock (-2), Default (-3)
  return Math.round(raw);
}

// Singleton WASM loader so opening multiple DWG files is instant after the first load
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let libredwgPromise: Promise<any> | null = null;

async function getLibreDwg() {
  if (!libredwgPromise) {
    libredwgPromise = (async () => {
      const mod = await import('@mlightcad/libredwg-web');
      const instance = await mod.LibreDwg.create('/wasm/');
      return { instance, Dwg_File_Type: mod.Dwg_File_Type };
    })();
  }
  try {
    return await libredwgPromise;
  } catch (err) {
    libredwgPromise = null;
    throw err;
  }
}

export async function parseDwgBuffer(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ParsedDwgResult> {
  const version =
    new TextDecoder().decode(buffer.slice(0, 6)).replace(/[^\x20-\x7E]/g, '') || 'DWG';
  const warnings: string[] = [];

  const { instance: libredwg, Dwg_File_Type } = await getLibreDwg();
  let ptr: number | undefined;

  try {
    ptr = libredwg.dwg_read_data(buffer.slice(0), Dwg_File_Type.DWG);
    if (ptr) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db: any = libredwg.convert(ptr);
      const layerMap = new Map<string, LayerMeta>();
      layerMap.set('0', { color: '#ffffff', hidden: false });

      // 1. Parse authentic LAYER table (color, true color, off/frozen flags, lineType, lineweight)
      const tblLayers = db?.tables?.LAYER?.entries;
      if (Array.isArray(tblLayers)) {
        for (const l of tblLayers) {
          if (!l?.name) continue;
          const name = String(l.name);
          const colorIdx = typeof l.colorIndex === 'number' ? l.colorIndex : undefined;
          const off = l.off === true || (typeof colorIdx === 'number' && colorIdx < 0);
          const frozen = l.frozen === true;
          const color =
            (typeof l.color === 'number' && l.color > 256 ? trueColorToHex(l.color) : undefined) ||
            (typeof colorIdx === 'number' && colorIdx !== 0 ? aciToHex(Math.abs(colorIdx)) : undefined) ||
            (typeof l.color === 'number' && l.color > 0 && l.color < 256 ? aciToHex(l.color) : undefined);
          const lt = l.lineType && String(l.lineType).toUpperCase() !== 'CONTINUOUS' ? String(l.lineType) : undefined;
          const lw = mapLineweight(l.lineweight);
          layerMap.set(name, { color, hidden: off || frozen, linetype: lt, lineweight: lw });
        }
      }

      // 2. Index BLOCK_RECORD definitions for recursive INSERT & DIMENSION expansion
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const blockMap = new Map<string, { baseX: number; baseY: number; entities: any[] }>();
      const tblBlocks = db?.tables?.BLOCK_RECORD?.entries;
      if (Array.isArray(tblBlocks)) {
        for (const br of tblBlocks) {
          if (!br?.name) continue;
          const name = String(br.name);
          const bp = getPt(br.basePoint) || { x: 0, y: 0 };
          const ents = Array.isArray(br.entities) ? br.entities : [];
          blockMap.set(name.toUpperCase(), { baseX: bp.x, baseY: bp.y, entities: ents });
        }
      }
      if (db?.blocks && typeof db.blocks === 'object') {
        for (const [k, blk] of Object.entries(db.blocks)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const b = blk as any;
          if (!b || !Array.isArray(b.entities)) continue;
          const key = String(b.name || k).toUpperCase();
          if (!blockMap.has(key)) {
            const bp = getPt(b.basePoint) || { x: 0, y: 0 };
            blockMap.set(key, { baseX: bp.x, baseY: bp.y, entities: b.entities });
          }
        }
      }

      // Detect paper space layout handles when present
      const paperOwners = new Set<string>();
      if (Array.isArray(tblBlocks)) {
        for (const br of tblBlocks) {
          const n = String(br?.name || '').toUpperCase();
          if (n.startsWith('*PAPER_SPACE') && br?.handle !== undefined) {
            paperOwners.add(String(br.handle));
          }
        }
      }

      const entities: DxfEntity[] = [];
      let modelCount = 0;
      let paperCount = 0;
      let expandedInserts = 0;
      let hitLimit = false;

      const ensureLayer = (name: string): LayerMeta => {
        let m = layerMap.get(name);
        if (!m) {
          m = { hidden: false };
          layerMap.set(name, m);
        }
        return m;
      };

      const pushEntity = (e: DxfEntity) => {
        if (entities.length >= MAX_EXPANDED_ENTITIES) {
          if (!hitLimit) {
            hitLimit = true;
            warnings.push(
              `لوحة DWG ضخمة جداً (${MAX_EXPANDED_ENTITIES.toLocaleString()}+ عنصر) — تم عرض أول ${MAX_EXPANDED_ENTITIES.toLocaleString()} عنصر للحفاظ على سرعة الجهاز.`
            );
          }
          return;
        }
        if (e.isPaperSpace) paperCount++;
        else modelCount++;
        entities.push(e);
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const emitEntity = (raw: any, tf: Transform2D, depth: number, visited: Set<string>) => {
        if (!raw || typeof raw !== 'object' || hitLimit) return;
        if (raw.isVisible === false) return;

        const rawLayer = (raw.layer && String(raw.layer)) || '0';
        const layer = depth > 0 && rawLayer === '0' ? tf.layer : rawLayer;
        const layerMeta = ensureLayer(layer);

        const isPaperSpace =
          raw.paperSpace === true ||
          raw.space === 1 ||
          (raw.ownerHandle !== undefined && paperOwners.has(String(raw.ownerHandle))) ||
          tf.isPaperSpace ||
          false;

        const color = parseDwgColor({
          color: raw.color,
          colorIndex: raw.colorIndex,
          rgb: raw.rgb,
          layerColor: layerMeta.color,
          blockColor: tf.blockColor,
        });

        const rawLt = raw.lineType ? String(raw.lineType).trim() : '';
        const ltUpper = rawLt.toUpperCase();
        const linetype =
          !rawLt || ltUpper === 'BYLAYER'
            ? layerMeta.linetype
            : ltUpper === 'BYBLOCK'
              ? tf.blockLinetype || layerMeta.linetype
              : rawLt;

        const rawLw = mapLineweight(raw.lineweight);
        const lineweight = rawLw !== undefined ? rawLw : layerMeta.lineweight;

        const commonBase = {
          layer,
          color,
          linetype: linetype && linetype.toUpperCase() !== 'CONTINUOUS' ? linetype : undefined,
          lineweight,
          isPaperSpace: isPaperSpace || undefined,
        };

        const t = String(raw.type || '').toUpperCase();

        // ---- INSERT (recursive block expansion + MINSERT + ATTRIBs) ----
        if (t === 'INSERT' && depth < MAX_INSERT_DEPTH) {
          const blkName = String(raw.name || '');
          const blk = blkName ? blockMap.get(blkName.toUpperCase()) : undefined;
          const ins = getPt(raw.insertionPoint) || { x: 0, y: 0 };
          const sx = Number(raw.xScale ?? raw.scaleFactor?.x ?? 1) || 1;
          const sy = Number(raw.yScale ?? raw.scaleFactor?.y ?? 1) || 1;
          const rotRaw = Number(raw.rotation) || 0;
          const rotRad = Math.abs(rotRaw) <= Math.PI * 2.05 ? rotRaw : (rotRaw * Math.PI) / 180;
          const cols = Math.max(1, Math.min(500, Math.round(Number(raw.columnCount) || 1)));
          const rows = Math.max(1, Math.min(500, Math.round(Number(raw.rowCount) || 1)));
          const colSp = Number(raw.columnSpacing) || 0;
          const rowSp = Number(raw.rowSpacing) || 0;

          if (blk && !visited.has(blkName.toUpperCase())) {
            expandedInserts++;
            const nextVisited = new Set(visited);
            nextVisited.add(blkName.toUpperCase());
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const ox = ins.x + c * colSp * Math.cos(rotRad) - r * rowSp * Math.sin(rotRad);
                const oy = ins.y + c * colSp * Math.sin(rotRad) + r * rowSp * Math.cos(rotRad);
                const childTf = composeTransform(
                  tf,
                  ox,
                  oy,
                  sx,
                  sy,
                  rotRad,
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
                  emitEntity(blk.entities[k], childTf, depth + 1, nextVisited);
                }
              }
            }
          }

          if (Array.isArray(raw.attribs)) {
            for (const att of raw.attribs) emitEntity(att, tf, depth, visited);
          }
          return;
        }

        // ---- DIMENSION (anonymous *D block preferred) ----
        if (t === 'DIMENSION' || t.startsWith('DIMENSION')) {
          const blkName = String(raw.name || '');
          const blk = blkName ? blockMap.get(blkName.toUpperCase()) : undefined;
          if (blk && depth < MAX_INSERT_DEPTH && !visited.has(blkName.toUpperCase())) {
            const nextVisited = new Set(visited);
            nextVisited.add(blkName.toUpperCase());
            for (let k = 0; k < blk.entities.length; k++) {
              emitEntity(blk.entities[k], tf, depth + 1, nextVisited);
            }
            return;
          }
          const p1 = getPt(raw.subDefinitionPoint1 || raw.defPoint2);
          const p2 = getPt(raw.subDefinitionPoint2 || raw.defPoint3);
          const pTxt = getPt(raw.textPoint);
          if (p1 && p2) {
            const a = applyTx(tf, p1.x, p1.y);
            const b = applyTx(tf, p2.x, p2.y);
            pushEntity({ id: nextCadId('dwg_dm'), type: 'LINE', ...commonBase, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
            const lbl = raw.text ? cleanMText(String(raw.text)) : '';
            const meas = typeof raw.measurement === 'number' ? raw.measurement : Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const textStr = lbl && lbl !== '<>' ? lbl : meas.toFixed(2);
            const tp = pTxt ? applyTx(tf, pTxt.x, pTxt.y) : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            pushEntity({
              id: nextCadId('dwg_dt'),
              type: 'TEXT',
              ...commonBase,
              x: tp.x,
              y: tp.y,
              h: Math.max(Math.hypot(b.x - a.x, b.y - a.y) * 0.06, 0.05),
              text: textStr,
              hAlign: 'center',
              vAlign: 'middle',
            });
          }
          return;
        }

        if (t === 'LINE' && raw.startPoint && raw.endPoint) {
          const p1 = applyTx(tf, Number(raw.startPoint.x) || 0, Number(raw.startPoint.y) || 0);
          const p2 = applyTx(tf, Number(raw.endPoint.x) || 0, Number(raw.endPoint.y) || 0);
          pushEntity({ id: nextCadId('dwg_l'), type: 'LINE', ...commonBase, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
          return;
        }

        if (t === 'CIRCLE' && raw.center) {
          const cx0 = Number(raw.center.x) || 0;
          const cy0 = Number(raw.center.y) || 0;
          const r = Math.abs(Number(raw.radius) || 0);
          if (r <= 1e-10) return;
          if (Math.abs(tf.sx - tf.sy) < 1e-4 * Math.max(1, tf.sx)) {
            const c = applyTx(tf, cx0, cy0);
            pushEntity({ id: nextCadId('dwg_c'), type: 'CIRCLE', ...commonBase, cx: c.x, cy: c.y, r: r * tf.sx });
          } else {
            const pts: CadPoint2D[] = [];
            for (let k = 0; k < 48; k++) {
              const ang = (k / 48) * Math.PI * 2;
              pts.push(applyTx(tf, cx0 + r * Math.cos(ang), cy0 + r * Math.sin(ang)));
            }
            pushEntity({ id: nextCadId('dwg_ce'), type: 'POLYLINE', ...commonBase, closed: true, points: pts });
          }
          return;
        }

        if (t === 'ARC' && raw.center) {
          const cx0 = Number(raw.center.x) || 0;
          const cy0 = Number(raw.center.y) || 0;
          const r = Math.abs(Number(raw.radius) || 0);
          if (r <= 1e-10) return;
          const sa = Number(raw.startAngle) || 0;
          const ea = Number(raw.endAngle) || Math.PI / 2;
          const startDeg = isRadLikely(sa, ea) ? toDeg(sa) : sa;
          const endDeg = isRadLikely(sa, ea) ? toDeg(ea) : ea;
          if (tf.det > 0 && Math.abs(tf.sx - tf.sy) < 1e-4 * Math.max(1, tf.sx)) {
            const c = applyTx(tf, cx0, cy0);
            pushEntity({
              id: nextCadId('dwg_a'),
              type: 'ARC',
              ...commonBase,
              cx: c.x,
              cy: c.y,
              r: r * tf.sx,
              startAngle: startDeg + tf.rotDeg,
              endAngle: endDeg + tf.rotDeg,
            });
          } else {
            let sRad = (startDeg * Math.PI) / 180;
            let eRad = (endDeg * Math.PI) / 180;
            let sweep = eRad - sRad;
            if (sweep <= 1e-6) sweep += Math.PI * 2;
            const steps = Math.max(8, Math.min(48, Math.ceil((sweep / (Math.PI * 2)) * 48)));
            const pts: CadPoint2D[] = [];
            for (let k = 0; k <= steps; k++) {
              const ang = sRad + (sweep * k) / steps;
              pts.push(applyTx(tf, cx0 + r * Math.cos(ang), cy0 + r * Math.sin(ang)));
            }
            pushEntity({ id: nextCadId('dwg_ap'), type: 'POLYLINE', ...commonBase, closed: false, points: pts });
          }
          return;
        }

        if (t === 'LWPOLYLINE' && Array.isArray(raw.vertices) && raw.vertices.length >= 2) {
          const closed = (Number(raw.flag) & 1) === 1;
          const pts: CadPoint2D[] = [];
          const verts = raw.vertices;
          const detSign = tf.det < 0 ? -1 : 1;
          for (let i = 0; i < verts.length; i++) {
            const p1 = applyTx(tf, Number(verts[i].x) || 0, Number(verts[i].y) || 0);
            if (i === 0) pts.push(p1);
            const nextIdx = i + 1 < verts.length ? i + 1 : closed ? 0 : -1;
            if (nextIdx >= 0) {
              const p2 = applyTx(tf, Number(verts[nextIdx].x) || 0, Number(verts[nextIdx].y) || 0);
              const seg = bulgeArcPoints(p1, p2, (Number(verts[i].bulge) || 0) * detSign);
              for (let s = 0; s < seg.length; s++) {
                if (!(closed && nextIdx === 0 && s === seg.length - 1)) pts.push(seg[s]);
              }
            }
          }
          if (pts.length >= 2) {
            pushEntity({ id: nextCadId('dwg_pl'), type: 'POLYLINE', ...commonBase, closed, points: pts });
          }
          return;
        }

        if ((t === 'POLYLINE2D' || t === 'POLYLINE3D') && Array.isArray(raw.vertices) && raw.vertices.length >= 2) {
          const closed = (Number(raw.flag) & 1) === 1;
          const verts = raw.vertices;
          const detSign = tf.det < 0 ? -1 : 1;
          const pts: CadPoint2D[] = [];
          for (let i = 0; i < verts.length; i++) {
            const vx = Number(verts[i]?.location?.x ?? verts[i]?.x) || 0;
            const vy = Number(verts[i]?.location?.y ?? verts[i]?.y) || 0;
            const p1 = applyTx(tf, vx, vy);
            if (i === 0) pts.push(p1);
            const nextIdx = i + 1 < verts.length ? i + 1 : closed ? 0 : -1;
            if (nextIdx >= 0) {
              const nx = Number(verts[nextIdx]?.location?.x ?? verts[nextIdx]?.x) || 0;
              const ny = Number(verts[nextIdx]?.location?.y ?? verts[nextIdx]?.y) || 0;
              const p2 = applyTx(tf, nx, ny);
              const seg = bulgeArcPoints(p1, p2, (Number(verts[i]?.bulge) || 0) * detSign);
              for (let s = 0; s < seg.length; s++) {
                if (!(closed && nextIdx === 0 && s === seg.length - 1)) pts.push(seg[s]);
              }
            }
          }
          if (pts.length >= 2) {
            pushEntity({ id: nextCadId('dwg_p2'), type: 'POLYLINE', ...commonBase, closed, points: pts });
          }
          return;
        }

        if ((t === 'SOLID' || t === 'TRACE' || t === '3DFACE') && (raw.corner1 || raw.points)) {
          const c1 = getPt(raw.corner1);
          const c2 = getPt(raw.corner2);
          const c3 = getPt(raw.corner3);
          const c4 = getPt(raw.corner4) || c3;
          if (c1 && c2 && c3 && c4) {
            const ordered = t === '3DFACE' ? [c1, c2, c3, c4] : [c1, c2, c4, c3];
            pushEntity({
              id: nextCadId('dwg_so'),
              type: 'POLYLINE',
              ...commonBase,
              closed: true,
              points: ordered.map((p) => applyTx(tf, p.x, p.y)),
              fillColor: t === '3DFACE' ? undefined : color || layerMeta.color,
              fillOpacity: t === '3DFACE' ? undefined : 0.92,
              stroke: t === '3DFACE',
            });
          }
          return;
        }

        if (t === 'HATCH' && Array.isArray(raw.boundaryPaths) && raw.boundaryPaths.length > 0) {
          const isSolid = Boolean(raw.solidFill);
          const loops: CadPoint2D[][] = [];
          for (const bp of raw.boundaryPaths) {
            const pts: CadPoint2D[] = [];
            if (Array.isArray(bp?.vertices) && bp.vertices.length >= 3) {
              const vs = bp.vertices;
              for (let i = 0; i < vs.length; i++) {
                const p1 = applyTx(tf, Number(vs[i].x) || 0, Number(vs[i].y) || 0);
                if (i === 0) pts.push(p1);
                const ni = (i + 1) % vs.length;
                const p2 = applyTx(tf, Number(vs[ni].x) || 0, Number(vs[ni].y) || 0);
                const seg = bulgeArcPoints(p1, p2, Number(vs[i].bulge) || 0);
                for (let s = 0; s < seg.length; s++) {
                  if (!(ni === 0 && s === seg.length - 1)) pts.push(seg[s]);
                }
              }
            } else if (Array.isArray(bp?.edges)) {
              for (const ed of bp.edges) {
                const et = Number(ed?.type);
                if (et === 1 && ed.start && ed.end) {
                  const a = applyTx(tf, Number(ed.start.x) || 0, Number(ed.start.y) || 0);
                  const b = applyTx(tf, Number(ed.end.x) || 0, Number(ed.end.y) || 0);
                  if (pts.length === 0) pts.push(a);
                  pts.push(b);
                } else if (et === 2 && ed.center) {
                  const cx = Number(ed.center.x) || 0;
                  const cy = Number(ed.center.y) || 0;
                  const r = Number(ed.radius) || 0;
                  const sa = Number(ed.startAngle) || 0;
                  const ea = Number(ed.endAngle) || Math.PI * 2;
                  const sRad = isRadLikely(sa, ea) ? sa : (sa * Math.PI) / 180;
                  const eRad = isRadLikely(sa, ea) ? ea : (ea * Math.PI) / 180;
                  let sweep = eRad - sRad;
                  if (sweep <= 1e-4) sweep += Math.PI * 2;
                  const steps = Math.max(8, Math.min(36, Math.ceil((sweep / (Math.PI * 2)) * 36)));
                  for (let k = pts.length === 0 ? 0 : 1; k <= steps; k++) {
                    const ang = sRad + (sweep * k) / steps;
                    pts.push(applyTx(tf, cx + r * Math.cos(ang), cy + r * Math.sin(ang)));
                  }
                }
              }
            }
            if (pts.length >= 3) loops.push(pts);
          }
          if (loops.length > 0) {
            const areaOf = (p: CadPoint2D[]) => {
              let s = 0;
              for (let k = 0; k < p.length; k++) {
                const a = p[k];
                const b = p[(k + 1) % p.length];
                s += a.x * b.y - b.x * a.y;
              }
              return Math.abs(s) * 0.5;
            };
            loops.sort((a, b) => areaOf(b) - areaOf(a));
            pushEntity({
              id: nextCadId('dwg_ht'),
              type: 'POLYLINE',
              ...commonBase,
              closed: true,
              points: loops[0],
              holes: loops.length > 1 ? loops.slice(1) : undefined,
              fillColor: color || layerMeta.color || '#94a3b8',
              fillOpacity: isSolid ? 0.85 : 0.16,
              stroke: !isSolid,
            });
          }
          return;
        }

        if (t === 'POINT' && raw.position) {
          const p = applyTx(tf, Number(raw.position.x) || 0, Number(raw.position.y) || 0);
          pushEntity({
            id: nextCadId('dwg_pt'),
            type: 'POINT',
            ...commonBase,
            x: p.x,
            y: p.y,
            z: Number(raw.position.z) || 0,
          });
          return;
        }

        if ((t === 'TEXT' || t === 'ATTRIB') && raw.text) {
          if (t === 'ATTRIB' && (Number(raw.flags) & 1) === 1) return;
          const pos = getPt(raw.endPoint) && (Number(raw.halign) > 0 || Number(raw.valign) > 0)
            ? getPt(raw.endPoint)!
            : getPt(raw.startPoint);
          if (!pos) return;
          const mapped = applyTx(tf, pos.x, pos.y);
          const rot = resolveRotationDeg(raw) + tf.rotDeg;
          const rawH = Math.abs(Number(raw.textHeight) || 0.5) || 0.5;
          const ha = Number(raw.halign) || 0;
          const va = Number(raw.valign) || 0;
          pushEntity({
            id: nextCadId('dwg_t'),
            type: 'TEXT',
            ...commonBase,
            x: mapped.x,
            y: mapped.y,
            h: rawH * Math.max(1e-9, tf.sy),
            text: decodeDxfUnicode(String(raw.text)),
            rotation: Math.abs(rot) > 0.05 ? rot : undefined,
            hAlign: ha === 1 || ha === 4 ? 'center' : ha === 2 ? 'right' : 'left',
            vAlign: va === 1 ? 'bottom' : va === 2 ? 'middle' : va === 3 ? 'top' : 'baseline',
          });
          return;
        }

        if (t === 'MTEXT' && raw.insertionPoint && raw.text) {
          const cleaned = cleanMText(String(raw.text));
          if (!cleaned) return;
          const mapped = applyTx(tf, Number(raw.insertionPoint.x) || 0, Number(raw.insertionPoint.y) || 0);
          const dir = getPt(raw.direction);
          let rot = 0;
          if (dir && Math.hypot(dir.x, dir.y) > 1e-6) rot = toDeg(Math.atan2(dir.y, dir.x));
          else rot = resolveRotationDeg(raw);
          rot += tf.rotDeg;
          const att = Number(raw.attachmentPoint) || 1;
          const hAlign: 'left' | 'center' | 'right' = att % 3 === 2 ? 'center' : att % 3 === 0 ? 'right' : 'left';
          const vAlign: 'top' | 'middle' | 'bottom' = att <= 3 ? 'top' : att <= 6 ? 'middle' : 'bottom';
          const rawH = Math.abs(Number(raw.textHeight) || 0.5) || 0.5;
          pushEntity({
            id: nextCadId('dwg_mt'),
            type: 'TEXT',
            ...commonBase,
            x: mapped.x,
            y: mapped.y,
            h: rawH * Math.max(1e-9, tf.sy),
            text: cleaned,
            rotation: Math.abs(rot) > 0.05 ? rot : undefined,
            hAlign,
            vAlign,
          });
          return;
        }

        if (t === 'ELLIPSE' && raw.center && raw.majorAxisEndPoint) {
          const cx = Number(raw.center.x) || 0;
          const cy = Number(raw.center.y) || 0;
          const mx = Number(raw.majorAxisEndPoint.x) || 1;
          const my = Number(raw.majorAxisEndPoint.y) || 0;
          const ratio = Number(raw.axisRatio) || 0.5;
          const sa = Number(raw.startAngle) || 0;
          const ea = typeof raw.endAngle === 'number' ? raw.endAngle : Math.PI * 2;
          const res = sampleEllipsePoints(cx, cy, mx, my, ratio, sa, ea, 64);
          pushEntity({
            id: nextCadId('dwg_el'),
            type: 'POLYLINE',
            ...commonBase,
            closed: res.closed,
            points: res.points.map((p) => applyTx(tf, p.x, p.y)),
          });
          return;
        }

        if (t === 'SPLINE') {
          const ctrl = Array.isArray(raw.controlPoints)
            ? raw.controlPoints.map((p: { x: number; y: number }) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
            : [];
          const fit = Array.isArray(raw.fitPoints)
            ? raw.fitPoints.map((p: { x: number; y: number }) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
            : [];
          const degree = Number(raw.degree) || 3;
          const closed = Boolean(raw.closed);
          const knots = Array.isArray(raw.knots) ? raw.knots.map(Number) : undefined;
          const weights = Array.isArray(raw.weights) ? raw.weights.map(Number) : undefined;
          const evalPts =
            ctrl.length >= 2
              ? evaluateBSpline(ctrl, degree, knots, weights, closed, 10)
              : fit.length >= 2
                ? evaluateFitSpline(fit, closed, 10)
                : [];
          if (evalPts.length >= 2) {
            pushEntity({
              id: nextCadId('dwg_sp'),
              type: 'POLYLINE',
              ...commonBase,
              closed,
              points: evalPts.map((p) => applyTx(tf, p.x, p.y)),
            });
          }
          return;
        }

        if (t === 'LEADER' && Array.isArray(raw.vertices) && raw.vertices.length >= 2) {
          const pts = raw.vertices.map((p: { x: number; y: number }) => applyTx(tf, Number(p.x) || 0, Number(p.y) || 0));
          pushEntity({ id: nextCadId('dwg_ld'), type: 'POLYLINE', ...commonBase, closed: false, points: pts });
          return;
        }

        if ((t === 'RAY' || t === 'XLINE') && raw.firstPoint && raw.unitDirection) {
          const bx = Number(raw.firstPoint.x) || 0;
          const by = Number(raw.firstPoint.y) || 0;
          const dx = Number(raw.unitDirection.x) || 1;
          const dy = Number(raw.unitDirection.y) || 0;
          const len = Math.hypot(dx, dy) || 1;
          const reach = 1000;
          const p1 = t === 'RAY' ? applyTx(tf, bx, by) : applyTx(tf, bx - (dx / len) * reach, by - (dy / len) * reach);
          const p2 = applyTx(tf, bx + (dx / len) * reach, by + (dy / len) * reach);
          pushEntity({ id: nextCadId('dwg_ry'), type: 'LINE', ...commonBase, isConstruction: true, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        }
      };

      const rawEntities = Array.isArray(db?.entities) ? db.entities : [];
      const emptyVisited = new Set<string>();
      for (let i = 0; i < rawEntities.length; i++) {
        if (hitLimit) break;
        emitEntity(rawEntities[i], IDENTITY_TX, 0, emptyVisited);
      }

      if (entities.length > 0) {
        const header = db?.header as Record<string, unknown> | undefined;
        const layers: string[] = [];
        const layerColors: Record<string, string> = {};
        const hiddenLayers: string[] = [];
        const layerLinetypes: Record<string, string> = {};
        const layerLineweights: Record<string, number> = {};
        layerMap.forEach((m, name) => {
          layers.push(name);
          if (m.color) layerColors[name] = m.color;
          if (m.hidden) hiddenLayers.push(name);
          if (m.linetype) layerLinetypes[name] = m.linetype;
          if (m.lineweight !== undefined) layerLineweights[name] = m.lineweight;
        });

        return {
          entities,
          layers,
          layerColors,
          hiddenLayers,
          layerLinetypes,
          layerLineweights,
          version,
          pdmode: typeof header?.PDMODE === 'number' ? header.PDMODE : undefined,
          pdsize: typeof header?.PDSIZE === 'number' ? header.PDSIZE : undefined,
          insunits: typeof header?.INSUNITS === 'number' ? header.INSUNITS : undefined,
          insbase: (() => {
            const b = header?.INSBASE as { x?: number; y?: number } | undefined;
            return b && typeof b.x === 'number' && typeof b.y === 'number' ? { x: b.x, y: b.y } : undefined;
          })(),
          ltscale: typeof header?.LTSCALE === 'number' ? header.LTSCALE : undefined,
          modelCount,
          paperCount,
          blockCount: blockMap.size,
          expandedInserts,
          warnings,
        };
      }
      warnings.push('تحويل مباشر لم يستخرج عناصر، جارٍ تجربة مسار DXF البديل...');
    }
  } catch (err) {
    warnings.push(err instanceof Error ? err.message : 'تحذير أثناء قراءة DWG');
  } finally {
    if (ptr) {
      try {
        libredwg.dwg_free(ptr);
      } catch {
        /* ignore */
      }
    }
  }

  // Fallback: convert DWG binary -> DXF via LibreDWG WASM and decode with Arabic/UTF-8 auto-detection
  try {
    const dxfBytes: Uint8Array | null = libredwg.dwg_write_dxf(buffer.slice(0));
    if (dxfBytes && dxfBytes.length > 0) {
      const ab = new Uint8Array(dxfBytes).slice().buffer;
      const parsed = parseDxfBuffer(ab);
      if (parsed.entities.length > 0) {
        return {
          entities: parsed.entities,
          layers: parsed.layers,
          layerColors: parsed.layerColors,
          hiddenLayers: parsed.hiddenLayers,
          layerLinetypes: parsed.layerLinetypes,
          layerLineweights: parsed.layerLineweights,
          version,
          pdmode: parsed.pdmode,
          pdsize: parsed.pdsize,
          insunits: parsed.insunits,
          insbase: parsed.insbase,
          ltscale: parsed.ltscale,
          modelCount: parsed.modelCount,
          paperCount: parsed.paperCount,
          blockCount: parsed.blockCount,
          expandedInserts: parsed.expandedInserts,
          warnings: [...warnings, ...parsed.warnings],
        };
      }
    }
  } catch (err) {
    warnings.push(err instanceof Error ? err.message : 'فشل التحويل الاحتياطي إلى DXF');
  }

  throw new Error(
    `تعذر استخراج عناصر من ملف ${fileName} (${version}). تأكد أن الملف غير تالف أو جرّب حفظه بصيغة DXF من AutoCAD.`
  );
}
