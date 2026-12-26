import { DxfEntity, nextCadId } from './dxfParser';
import {
  computeEntityArea,
  computeEntityLength,
  intersectInfiniteLines,
  projectParamOnLine,
  Pt,
} from './cadGeometry';

/** Clone an entity with a brand-new ID and optional delta translation */
export function cloneEntityWithId(e: DxfEntity, dx = 0, dy = 0, prefix = 'cp'): DxfEntity {
  const id = nextCadId(prefix);
  if (e.type === 'LINE') return { ...e, id, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy };
  if (e.type === 'CIRCLE' || e.type === 'ARC') return { ...e, id, cx: e.cx + dx, cy: e.cy + dy };
  if (e.type === 'POINT' || e.type === 'TEXT') return { ...e, id, x: e.x + dx, y: e.y + dy };
  return {
    ...e,
    id,
    points: e.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    holes: e.holes ? e.holes.map((h) => h.map((p) => ({ x: p.x + dx, y: p.y + dy }))) : undefined,
  };
}

/** Rotate an entity around an arbitrary pivot point (cx, cy) */
export function rotateAround(e: DxfEntity, cx: number, cy: number, angleDeg: number): DxfEntity {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (x: number, y: number): Pt => ({
    x: cx + (x - cx) * cos - (y - cy) * sin,
    y: cy + (x - cx) * sin + (y - cy) * cos,
  });
  const id = nextCadId('ar');
  if (e.type === 'LINE') {
    const a = rot(e.x1, e.y1);
    const b = rot(e.x2, e.y2);
    return { ...e, id, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }
  if (e.type === 'CIRCLE') {
    const c = rot(e.cx, e.cy);
    return { ...e, id, cx: c.x, cy: c.y };
  }
  if (e.type === 'ARC') {
    const c = rot(e.cx, e.cy);
    return { ...e, id, cx: c.x, cy: c.y, startAngle: e.startAngle + angleDeg, endAngle: e.endAngle + angleDeg };
  }
  if (e.type === 'POINT' || e.type === 'TEXT') {
    const p = rot(e.x, e.y);
    return { ...e, id, x: p.x, y: p.y };
  }
  return { ...e, id, points: e.points.map((p) => rot(p.x, p.y)) };
}

/** Smooth Catmull-Rom spline interpolation through picked control points */
export function makeSplinePoints(ctrl: Pt[], samplesPerSeg = 12): Pt[] {
  if (ctrl.length < 3) return ctrl;
  const out: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/** Revision cloud polyline made of scalloped arcs around a rectangle */
export function makeRevCloudPoints(p1: Pt, p2: Pt, arcLen = 0.65): Pt[] {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  const corners: Pt[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const pts: Pt[] = [];
  for (let side = 0; side < 4; side++) {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const n = Math.max(2, Math.round(len / Math.max(0.25, arcLen)));
    const nx = dy / len;
    const ny = -dx / len;
    const bulge = Math.min(0.45, (len / n) * 0.42);
    for (let i = 0; i < n; i++) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const mx = a.x + dx * ((t0 + t1) / 2);
      const my = a.y + dy * ((t0 + t1) / 2);
      pts.push({ x: a.x + dx * t0, y: a.y + dy * t0 });
      pts.push({ x: mx + nx * bulge * 0.72, y: my + ny * bulge * 0.72 });
      pts.push({ x: mx + nx * bulge, y: my + ny * bulge });
      pts.push({ x: mx + nx * bulge * 0.72 + (dx / n) * 0.18, y: my + ny * bulge * 0.72 + (dy / n) * 0.18 });
    }
  }
  return pts;
}

/** Donut (two concentric circles + radial hatch lines) */
export function makeDonutEntities(cx: number, cy: number, rIn: number, rOut: number, layer: string): DxfEntity[] {
  const inner = Math.max(0.05, Math.min(rIn, rOut));
  const outer = Math.max(inner + 0.08, Math.max(rIn, rOut));
  const out: DxfEntity[] = [
    { id: nextCadId('dn'), type: 'CIRCLE', layer, cx, cy, r: inner },
    { id: nextCadId('dn'), type: 'CIRCLE', layer, cx, cy, r: outer },
  ];
  const spokes = 16;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    out.push({
      id: nextCadId('dn'),
      type: 'LINE',
      layer,
      x1: cx + Math.cos(a) * inner,
      y1: cy + Math.sin(a) * inner,
      x2: cx + Math.cos(a) * outer,
      y2: cy + Math.sin(a) * outer,
    });
  }
  return out;
}

/** Infinite construction line (XLINE) rendered as long +/-500m segment */
export function makeXline(a: Pt, b: Pt, layer: string, rayOnly = false): Extract<DxfEntity, { type: 'LINE' }> | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const reach = 250;
  return {
    id: nextCadId(rayOnly ? 'ry' : 'xl'),
    type: 'LINE',
    layer,
    color: '#64748b',
    x1: rayOnly ? a.x : a.x - ux * reach,
    y1: rayOnly ? a.y : a.y - uy * reach,
    x2: a.x + ux * reach,
    y2: a.y + uy * reach,
  };
}

/** Real AutoCAD CHAMFER between two LINE entities with distance d */
export function computeChamferLines(
  a: Extract<DxfEntity, { type: 'LINE' }>,
  b: Extract<DxfEntity, { type: 'LINE' }>,
  dist: number
): { lineA: Extract<DxfEntity, { type: 'LINE' }>; lineB: Extract<DxfEntity, { type: 'LINE' }>; bevel: Extract<DxfEntity, { type: 'LINE' }> | null } | null {
  const hit = intersectInfiniteLines(
    { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 },
    { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }
  );
  if (!hit) return null;
  const ip = { x: hit.x, y: hit.y };

  const pickFar = (l: Extract<DxfEntity, { type: 'LINE' }>) => {
    const d1 = Math.hypot(l.x1 - ip.x, l.y1 - ip.y);
    const d2 = Math.hypot(l.x2 - ip.x, l.y2 - ip.y);
    return d1 >= d2 ? { x: l.x1, y: l.y1 } : { x: l.x2, y: l.y2 };
  };
  const fa = pickFar(a);
  const fb = pickFar(b);
  const la = Math.hypot(fa.x - ip.x, fa.y - ip.y);
  const lb = Math.hypot(fb.x - ip.x, fb.y - ip.y);
  if (la < 1e-4 || lb < 1e-4) return null;

  const d = Math.max(0, Math.min(dist, la * 0.9, lb * 0.9));
  const ta = { x: ip.x + ((fa.x - ip.x) / la) * d, y: ip.y + ((fa.y - ip.y) / la) * d };
  const tb = { x: ip.x + ((fb.x - ip.x) / lb) * d, y: ip.y + ((fb.y - ip.y) / lb) * d };

  return {
    lineA: { ...a, x1: fa.x, y1: fa.y, x2: ta.x, y2: ta.y },
    lineB: { ...b, x1: fb.x, y1: fb.y, x2: tb.x, y2: tb.y },
    bevel:
      d > 0.01
        ? { id: nextCadId('ch'), type: 'LINE', layer: a.layer, x1: ta.x, y1: ta.y, x2: tb.x, y2: tb.y }
        : null,
  };
}

/** Real AutoCAD BREAK at point (splits a line into two separate lines) */
export function computeBreakLine(
  line: Extract<DxfEntity, { type: 'LINE' }>,
  px: number,
  py: number,
  gap = 0
): [Extract<DxfEntity, { type: 'LINE' }>, Extract<DxfEntity, { type: 'LINE' }>] | null {
  const seg = { x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2 };
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return null;
  const t = Math.max(0.05, Math.min(0.95, projectParamOnLine(seg, px, py)));
  const half = Math.min(gap / 2, len * 0.2) / len;
  const t1 = Math.max(0.01, t - half);
  const t2 = Math.min(0.99, t + half);
  return [
    { ...line, id: nextCadId('ln'), x2: line.x1 + dx * t1, y2: line.y1 + dy * t1 },
    { ...line, id: nextCadId('ln'), x1: line.x1 + dx * t2, y1: line.y1 + dy * t2 },
  ];
}

/** Real AutoCAD LENGTHEN by delta from the end closest to click point */
export function computeLengthenLine(
  line: Extract<DxfEntity, { type: 'LINE' }>,
  px: number,
  py: number,
  delta: number
): Extract<DxfEntity, { type: 'LINE' }> | null {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;
  const ux = dx / len;
  const uy = dy / len;
  const d1 = Math.hypot(px - line.x1, py - line.y1);
  const d2 = Math.hypot(px - line.x2, py - line.y2);
  if (len + delta < 0.05) return null;
  if (d1 < d2) {
    return { ...line, x1: line.x1 - ux * delta, y1: line.y1 - uy * delta };
  }
  return { ...line, x2: line.x2 + ux * delta, y2: line.y2 + uy * delta };
}

/** Real AutoCAD JOIN two lines or polylines into one connected polyline */
export function computeJoinEntities(a: DxfEntity, b: DxfEntity): Extract<DxfEntity, { type: 'POLYLINE' }> | null {
  const toPts = (e: DxfEntity): Pt[] | null => {
    if (e.type === 'LINE') return [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
    if (e.type === 'POLYLINE' && e.points.length >= 2) return [...e.points];
    return null;
  };
  const pa = toPts(a);
  const pb = toPts(b);
  if (!pa || !pb) return null;

  const d = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
  const a0 = pa[0], a1 = pa[pa.length - 1];
  const b0 = pb[0], b1 = pb[pb.length - 1];
  const opts = [
    { dist: d(a1, b0), pts: [...pa, ...pb.slice(d(a1, b0) < 0.25 ? 1 : 0)] },
    { dist: d(a1, b1), pts: [...pa, ...[...pb].reverse().slice(d(a1, b1) < 0.25 ? 1 : 0)] },
    { dist: d(a0, b1), pts: [...pb, ...pa.slice(d(a0, b1) < 0.25 ? 1 : 0)] },
    { dist: d(a0, b0), pts: [...[...pb].reverse(), ...pa.slice(d(a0, b0) < 0.25 ? 1 : 0)] },
  ];
  opts.sort((x, y) => x.dist - y.dist);
  return { id: nextCadId('pl'), type: 'POLYLINE', layer: a.layer, closed: false, points: opts[0].pts };
}

/** Real AutoCAD DIVIDE (N equal segments) or MEASURE (fixed step spacing) */
export function computeDivideOrMeasure(
  e: DxfEntity,
  mode: 'divide' | 'measure',
  val: number,
  layer: string
): Extract<DxfEntity, { type: 'POINT' }>[] {
  const pts: Extract<DxfEntity, { type: 'POINT' }>[] = [];
  if (e.type === 'LINE') {
    const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
    if (len < 0.05) return [];
    const n = mode === 'divide' ? Math.max(2, Math.round(val)) : Math.max(1, Math.floor(len / Math.max(0.1, val)));
    const count = mode === 'divide' ? n - 1 : n;
    for (let i = 1; i <= count; i++) {
      const t = mode === 'divide' ? i / n : (i * Math.max(0.1, val)) / len;
      if (t >= 0.999) break;
      pts.push({ id: nextCadId('pt'), type: 'POINT', layer, x: e.x1 + (e.x2 - e.x1) * t, y: e.y1 + (e.y2 - e.y1) * t });
    }
  } else if (e.type === 'CIRCLE') {
    const circ = 2 * Math.PI * e.r;
    const n = mode === 'divide' ? Math.max(3, Math.round(val)) : Math.max(2, Math.floor(circ / Math.max(0.1, val)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ id: nextCadId('pt'), type: 'POINT', layer, x: e.cx + Math.cos(a) * e.r, y: e.cy + Math.sin(a) * e.r });
    }
  } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
    const total = computeEntityLength(e);
    const step = mode === 'divide' ? total / Math.max(2, Math.round(val)) : Math.max(0.1, val);
    let nextDist = step;
    let walked = 0;
    const segs = e.closed ? [...e.points, e.points[0]] : e.points;
    for (let i = 0; i < segs.length - 1; i++) {
      const a = segs[i];
      const b = segs[i + 1];
      const sLen = Math.hypot(b.x - a.x, b.y - a.y);
      while (walked + sLen >= nextDist && nextDist < total - 1e-3) {
        const t = (nextDist - walked) / Math.max(1e-6, sLen);
        pts.push({ id: nextCadId('pt'), type: 'POINT', layer, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        nextDist += step;
      }
      walked += sLen;
    }
  }
  return pts;
}

/** Rectangular Array */
export function computeRectArray(sources: DxfEntity[], rows: number, cols: number, dx: number, dy: number): DxfEntity[] {
  const rCount = Math.max(1, Math.min(20, Math.round(rows)));
  const cCount = Math.max(1, Math.min(20, Math.round(cols)));
  const out: DxfEntity[] = [];
  for (let r = 0; r < rCount; r++) {
    for (let c = 0; c < cCount; c++) {
      if (r === 0 && c === 0) continue;
      for (const s of sources) out.push(cloneEntityWithId(s, c * dx, r * dy, 'ar'));
    }
  }
  return out;
}

/** Polar Array around pivot (cx, cy) */
export function computePolarArray(sources: DxfEntity[], cx: number, cy: number, count: number): DxfEntity[] {
  const n = Math.max(2, Math.min(36, Math.round(count)));
  const out: DxfEntity[] = [];
  for (let i = 1; i < n; i++) {
    const ang = (360 / n) * i;
    for (const s of sources) out.push(rotateAround(s, cx, cy, ang));
  }
  return out;
}

/** Remove duplicate overlapping LINE/POINT/CIRCLE entities (AutoCAD OVERKILL) */
export function computeOverkill(entities: DxfEntity[]): { kept: DxfEntity[]; removed: number } {
  const seen = new Set<string>();
  const kept: DxfEntity[] = [];
  const k = (v: number) => v.toFixed(2);
  for (const e of entities) {
    let key = e.id;
    if (e.type === 'LINE') {
      const a = `${k(e.x1)},${k(e.y1)}`;
      const b = `${k(e.x2)},${k(e.y2)}`;
      key = a < b ? `L:${a}:${b}` : `L:${b}:${a}`;
    } else if (e.type === 'POINT') {
      key = `P:${k(e.x)},${k(e.y)}`;
    } else if (e.type === 'CIRCLE') {
      key = `C:${k(e.cx)},${k(e.cy)}:${k(e.r)}`;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(e);
  }
  return { kept, removed: entities.length - kept.length };
}

/** Angular Dimension between two LINE entities */
export function makeAngularDimEntities(
  a: Extract<DxfEntity, { type: 'LINE' }>,
  b: Extract<DxfEntity, { type: 'LINE' }>,
  layer = 'DIMENSIONS'
): DxfEntity[] | null {
  const hit = intersectInfiniteLines(
    { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 },
    { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }
  );
  if (!hit) return null;
  const pickFar = (l: Extract<DxfEntity, { type: 'LINE' }>) =>
    Math.hypot(l.x1 - hit.x, l.y1 - hit.y) >= Math.hypot(l.x2 - hit.x, l.y2 - hit.y)
      ? { x: l.x1, y: l.y1 }
      : { x: l.x2, y: l.y2 };
  const fa = pickFar(a);
  const fb = pickFar(b);
  let ang1 = (Math.atan2(fa.y - hit.y, fa.x - hit.x) * 180) / Math.PI;
  let ang2 = (Math.atan2(fb.y - hit.y, fb.x - hit.x) * 180) / Math.PI;
  if (ang1 < 0) ang1 += 360;
  if (ang2 < 0) ang2 += 360;
  let diff = ang2 - ang1;
  if (diff < 0) diff += 360;
  let start = ang1;
  let end = ang2;
  let sweep = diff;
  if (diff > 180) {
    start = ang2;
    end = ang1;
    sweep = 360 - diff;
  }
  const r = Math.max(0.8, Math.min(2.2, Math.min(Math.hypot(fa.x - hit.x, fa.y - hit.y), Math.hypot(fb.x - hit.x, fb.y - hit.y)) * 0.45));
  const midRad = ((start + sweep / 2) * Math.PI) / 180;
  return [
    { id: nextCadId('da'), type: 'ARC', layer, cx: hit.x, cy: hit.y, r, startAngle: start, endAngle: start + sweep },
    { id: nextCadId('dt'), type: 'TEXT', layer, x: hit.x + Math.cos(midRad) * (r + 0.35), y: hit.y + Math.sin(midRad) * (r + 0.35), h: 0.42, text: `${sweep.toFixed(1)}°` },
  ];
}

/** Orthogonal Linear Dimension (pure Horizontal or pure Vertical) */
export function makeLinearOrthoDim(p1: Pt, p2: Pt, layer = 'DIMENSIONS'): { ents: DxfEntity[]; dist: number; axis: 'H' | 'V' } {
  const dx = Math.abs(p2.x - p1.x);
  const dy = Math.abs(p2.y - p1.y);
  const horiz = dx >= dy;
  const off = 0.7;
  const tk = 0.16;
  if (horiz) {
    const y = Math.max(p1.y, p2.y) + off;
    return {
      axis: 'H',
      dist: dx,
      ents: [
        { id: nextCadId('de'), type: 'LINE', layer, x1: p1.x, y1: p1.y, x2: p1.x, y2: y + 0.15 },
        { id: nextCadId('de'), type: 'LINE', layer, x1: p2.x, y1: p2.y, x2: p2.x, y2: y + 0.15 },
        { id: nextCadId('dm'), type: 'LINE', layer, x1: p1.x, y1: y, x2: p2.x, y2: y },
        { id: nextCadId('dk'), type: 'LINE', layer, x1: p1.x - tk, y1: y - tk, x2: p1.x + tk, y2: y + tk },
        { id: nextCadId('dk'), type: 'LINE', layer, x1: p2.x - tk, y1: y - tk, x2: p2.x + tk, y2: y + tk },
        { id: nextCadId('dt'), type: 'TEXT', layer, x: (p1.x + p2.x) / 2 - 0.55, y: y + 0.18, h: 0.42, text: `${dx.toFixed(2)} m` },
      ],
    };
  }
  const x = Math.max(p1.x, p2.x) + off;
  return {
    axis: 'V',
    dist: dy,
    ents: [
      { id: nextCadId('de'), type: 'LINE', layer, x1: p1.x, y1: p1.y, x2: x + 0.15, y2: p1.y },
      { id: nextCadId('de'), type: 'LINE', layer, x1: p2.x, y1: p2.y, x2: x + 0.15, y2: p2.y },
      { id: nextCadId('dm'), type: 'LINE', layer, x1: x, y1: p1.y, x2: x, y2: p2.y },
      { id: nextCadId('dk'), type: 'LINE', layer, x1: x - tk, y1: p1.y - tk, x2: x + tk, y2: p1.y + tk },
      { id: nextCadId('dk'), type: 'LINE', layer, x1: x - tk, y1: p2.y - tk, x2: x + tk, y2: p2.y + tk },
      { id: nextCadId('dt'), type: 'TEXT', layer, x: x + 0.22, y: (p1.y + p2.y) / 2 - 0.12, h: 0.42, text: `${dy.toFixed(2)} m` },
    ],
  };
}

/** Leader / MLeader callout with arrowhead, angled stem, shelf, and label */
export function makeLeaderEntities(tip: Pt, tail: Pt, text: string, h = 0.42, layer = 'DIMENSIONS'): DxfEntity[] {
  const dx = tail.x - tip.x;
  const dy = tail.y - tip.y;
  const len = Math.max(0.01, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const aLen = 0.35;
  const aWid = 0.14;
  const shelfDir = dx >= 0 ? 1 : -1;
  const shelfEnd = { x: tail.x + shelfDir * 1.6, y: tail.y };
  return [
    { id: nextCadId('ld'), type: 'LINE', layer, x1: tip.x, y1: tip.y, x2: tail.x, y2: tail.y },
    { id: nextCadId('ld'), type: 'LINE', layer, x1: tip.x, y1: tip.y, x2: tip.x + ux * aLen - uy * aWid, y2: tip.y + uy * aLen + ux * aWid },
    { id: nextCadId('ld'), type: 'LINE', layer, x1: tip.x, y1: tip.y, x2: tip.x + ux * aLen + uy * aWid, y2: tip.y + uy * aLen - ux * aWid },
    { id: nextCadId('ld'), type: 'LINE', layer, x1: tail.x, y1: tail.y, x2: shelfEnd.x, y2: shelfEnd.y },
    { id: nextCadId('lt'), type: 'TEXT', layer, x: shelfDir > 0 ? tail.x + 0.12 : shelfEnd.x + 0.1, y: tail.y + 0.15, h, text },
  ];
}

/** Engineering Coordinate / Schedule Table drawn directly into CAD */
export function makeCoordTableEntities(origin: Pt, entities: DxfEntity[], layer = 'DIMENSIONS'): DxfEntity[] {
  const pts: Pt[] = [];
  entities.forEach((e) => {
    if (e.type === 'POINT') pts.push({ x: e.x, y: e.y });
  });
  const rows: string[][] = [['PT', 'EASTING (X)', 'NORTHING (Y)']];
  if (pts.length > 0) {
    pts.slice(0, 12).forEach((p, i) => rows.push([`P${i + 1}`, p.x.toFixed(2), p.y.toFixed(2)]));
  } else {
    rows.push(['ENTITIES', String(entities.length), 'OBJECTS']);
    const totalLen = entities.reduce((s, e) => s + computeEntityLength(e), 0);
    const totalArea = entities.reduce((s, e) => s + computeEntityArea(e), 0);
    rows.push(['LEN (m)', totalLen.toFixed(2), 'TOTAL']);
    rows.push(['AREA (m2)', totalArea.toFixed(2), 'CLOSED']);
  }
  const colW = [1.8, 2.8, 2.8];
  const totalW = colW.reduce((s, w) => s + w, 0);
  const rowH = 0.72;
  const totalH = rows.length * rowH;
  const out: DxfEntity[] = [];

  for (let r = 0; r <= rows.length; r++) {
    const y = origin.y - r * rowH;
    out.push({ id: nextCadId('tb'), type: 'LINE', layer, x1: origin.x, y1: y, x2: origin.x + totalW, y2: y });
  }
  let x = origin.x;
  for (let c = 0; c <= colW.length; c++) {
    out.push({ id: nextCadId('tb'), type: 'LINE', layer, x1: x, y1: origin.y, x2: x, y2: origin.y - totalH });
    if (c < colW.length) x += colW[c];
  }
  rows.forEach((row, rIdx) => {
    let cx = origin.x;
    row.forEach((cell, cIdx) => {
      out.push({
        id: nextCadId('tt'),
        type: 'TEXT',
        layer,
        x: cx + 0.16,
        y: origin.y - (rIdx + 0.68) * rowH,
        h: rIdx === 0 ? 0.34 : 0.3,
        text: cell,
      });
      cx += colW[cIdx];
    });
  });
  return out;
}

export type BuiltInBlockId = 'DOOR' | 'WINDOW' | 'COLUMN' | 'NORTH' | 'TREE' | 'BM' | 'CAR' | 'DESK';

export const BUILT_IN_BLOCKS: Array<{ id: BuiltInBlockId; label: string }> = [
  { id: 'DOOR', label: 'باب' },
  { id: 'WINDOW', label: 'شباك' },
  { id: 'COLUMN', label: 'عمود' },
  { id: 'NORTH', label: 'شمال' },
  { id: 'TREE', label: 'شجرة' },
  { id: 'BM', label: 'روبير BM' },
  { id: 'CAR', label: 'سيارة' },
  { id: 'DESK', label: 'مكتب' },
];

/** Stamp a built-in architectural/surveying CAD block at (x, y) */
export function makeBlockEntities(id: BuiltInBlockId, x: number, y: number, scale = 1, layer?: string): DxfEntity[] {
  const s = Math.max(0.2, scale);
  const lay = layer || (id === 'COLUMN' ? 'COLUMNS' : id === 'DOOR' || id === 'WINDOW' ? 'DOORS' : id === 'NORTH' || id === 'BM' ? 'DIMENSIONS' : 'FURNITURE');
  const p = (dx: number, dy: number) => ({ x: x + dx * s, y: y + dy * s });

  if (id === 'DOOR') {
    return [
      { id: nextCadId('bk'), type: 'LINE', layer: lay, x1: x, y1: y, x2: x, y2: y + 0.95 * s },
      { id: nextCadId('bk'), type: 'ARC', layer: lay, cx: x, cy: y, r: 0.95 * s, startAngle: 0, endAngle: 90 },
    ];
  }
  if (id === 'WINDOW') {
    return [
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(-0.6, -0.1), p(0.6, -0.1), p(0.6, 0.1), p(-0.6, 0.1)] },
      { id: nextCadId('bk'), type: 'LINE', layer: lay, x1: x - 0.6 * s, y1: y, x2: x + 0.6 * s, y2: y },
    ];
  }
  if (id === 'COLUMN') {
    return [
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(-0.2, -0.2), p(0.2, -0.2), p(0.2, 0.2), p(-0.2, 0.2)] },
      { id: nextCadId('bk'), type: 'LINE', layer: lay, x1: x - 0.2 * s, y1: y - 0.2 * s, x2: x + 0.2 * s, y2: y + 0.2 * s },
      { id: nextCadId('bk'), type: 'LINE', layer: lay, x1: x + 0.2 * s, y1: y - 0.2 * s, x2: x - 0.2 * s, y2: y + 0.2 * s },
    ];
  }
  if (id === 'NORTH') {
    return [
      { id: nextCadId('bk'), type: 'CIRCLE', layer: lay, cx: x, cy: y, r: 0.65 * s },
      { id: nextCadId('bk'), type: 'LINE', layer: lay, x1: x, y1: y - 0.65 * s, x2: x, y2: y + 0.95 * s },
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(0, 0.95), p(-0.22, 0.35), p(0.22, 0.35)] },
      { id: nextCadId('bk'), type: 'TEXT', layer: lay, x: x - 0.14 * s, y: y + 1.12 * s, h: 0.42 * s, text: 'N' },
    ];
  }
  if (id === 'TREE') {
    return [
      { id: nextCadId('bk'), type: 'CIRCLE', layer: lay, cx: x, cy: y, r: 0.85 * s },
      { id: nextCadId('bk'), type: 'CIRCLE', layer: lay, cx: x, cy: y, r: 0.12 * s },
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return {
          id: nextCadId('bk'),
          type: 'LINE' as const,
          layer: lay,
          x1: x + Math.cos(a) * 0.25 * s,
          y1: y + Math.sin(a) * 0.25 * s,
          x2: x + Math.cos(a) * 0.85 * s,
          y2: y + Math.sin(a) * 0.85 * s,
        };
      }),
    ];
  }
  if (id === 'BM') {
    return [
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(0, 0.35), p(-0.32, -0.22), p(0.32, -0.22)] },
      { id: nextCadId('bk'), type: 'POINT', layer: lay, x, y },
      { id: nextCadId('bk'), type: 'TEXT', layer: lay, x: x + 0.38 * s, y: y + 0.05 * s, h: 0.35 * s, text: 'BM' },
    ];
  }
  if (id === 'CAR') {
    return [
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(-0.9, -2.1), p(0.9, -2.1), p(0.9, 2.1), p(-0.9, 2.1)] },
      { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(-0.72, -0.85), p(0.72, -0.85), p(0.72, 0.9), p(-0.72, 0.9)] },
    ];
  }
  return [
    { id: nextCadId('bk'), type: 'POLYLINE', layer: lay, closed: true, points: [p(-0.75, -0.4), p(0.75, -0.4), p(0.75, 0.4), p(-0.75, 0.4)] },
    { id: nextCadId('bk'), type: 'CIRCLE', layer: lay, cx: x, cy: y - 0.65 * s, r: 0.22 * s },
  ];
}
