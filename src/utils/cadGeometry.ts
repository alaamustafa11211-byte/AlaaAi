import { DxfEntity, nextCadId } from './dxfParser';

export interface Pt {
  x: number;
  y: number;
}

export type OsnapKind = 'end' | 'mid' | 'ctr' | 'qua' | 'int';

export interface OsnapHit {
  x: number;
  y: number;
  kind: OsnapKind;
}

export interface Seg2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function extractSegments(e: DxfEntity): Seg2D[] {
  if (e.type === 'LINE') return [{ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }];
  if (e.type === 'POLYLINE' && e.points.length >= 2) {
    const segs: Seg2D[] = [];
    for (let i = 0; i < e.points.length - 1; i++) {
      segs.push({
        x1: e.points[i].x,
        y1: e.points[i].y,
        x2: e.points[i + 1].x,
        y2: e.points[i + 1].y,
      });
    }
    if (e.closed && e.points.length > 2) {
      const a = e.points[e.points.length - 1];
      const b = e.points[0];
      segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return segs;
  }
  return [];
}

/** Intersection of two infinite lines; returns parametric t along a and u along b */
export function intersectInfiniteLines(
  a: Seg2D,
  b: Seg2D
): { x: number; y: number; t: number; u: number } | null {
  const x1 = a.x1, y1 = a.y1, x2 = a.x2, y2 = a.y2;
  const x3 = b.x1, y3 = b.y1, x4 = b.x2, y4 = b.y2;
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
  return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1), t, u };
}

/** Intersection of two finite line segments */
export function intersectSegments(a: Seg2D, b: Seg2D): Pt | null {
  const hit = intersectInfiniteLines(a, b);
  if (!hit) return null;
  if (hit.t >= -1e-6 && hit.t <= 1 + 1e-6 && hit.u >= -1e-6 && hit.u <= 1 + 1e-6) {
    return { x: hit.x, y: hit.y };
  }
  return null;
}

/** Intersection of infinite line a with a circle; returns parameter t along line a */
export function intersectLineCircle(a: Seg2D, cx: number, cy: number, r: number): Array<{ x: number; y: number; t: number }> {
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const fx = a.x1 - cx;
  const fy = a.y1 - cy;
  const A = dx * dx + dy * dy;
  if (A < 1e-12) return [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return [];
  const sq = Math.sqrt(disc);
  const t1 = (-B - sq) / (2 * A);
  const t2 = (-B + sq) / (2 * A);
  const out = [{ x: a.x1 + t1 * dx, y: a.y1 + t1 * dy, t: t1 }];
  if (Math.abs(t2 - t1) > 1e-7) {
    out.push({ x: a.x1 + t2 * dx, y: a.y1 + t2 * dy, t: t2 });
  }
  return out;
}

/** Parameter t of closest point on segment (x1,y1)-(x2,y2) to (px,py) */
export function projectParamOnLine(seg: Seg2D, px: number, py: number): number {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return 0;
  return ((px - seg.x1) * dx + (py - seg.y1) * dy) / lenSq;
}

/** True AutoCAD TRIM on a LINE entity at click point (px, py) against all other visible entities */
export function computeTrimLine(
  target: Extract<DxfEntity, { type: 'LINE' }>,
  px: number,
  py: number,
  all: DxfEntity[],
  hiddenLayers: Set<string>
): DxfEntity[] | null {
  const seg: Seg2D = { x1: target.x1, y1: target.y1, x2: target.x2, y2: target.y2 };
  const tClick = Math.max(0, Math.min(1, projectParamOnLine(seg, px, py)));
  const ts: number[] = [0, 1];

  for (const e of all) {
    if (e.id === target.id || hiddenLayers.has(e.layer)) continue;
    if (e.type === 'LINE' || e.type === 'POLYLINE') {
      for (const s2 of extractSegments(e)) {
        const hit = intersectInfiniteLines(seg, s2);
        if (hit && hit.t > 1e-4 && hit.t < 1 - 1e-4 && hit.u >= -1e-4 && hit.u <= 1 + 1e-4) {
          ts.push(hit.t);
        }
      }
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      for (const hit of intersectLineCircle(seg, e.cx, e.cy, e.r)) {
        if (hit.t > 1e-4 && hit.t < 1 - 1e-4) ts.push(hit.t);
      }
    }
  }

  ts.sort((a, b) => a - b);
  // Deduplicate close parameters
  const uniq: number[] = [ts[0]];
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - uniq[uniq.length - 1] > 1e-4) uniq.push(ts[i]);
  }
  if (uniq.length <= 2) return null; // No intersections -> nothing to trim

  let segIdx = 0;
  for (let i = 0; i < uniq.length - 1; i++) {
    if (tClick >= uniq[i] && tClick <= uniq[i + 1]) {
      segIdx = i;
      break;
    }
  }

  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const mk = (t0: number, t1: number): DxfEntity => ({
    ...target,
    id: nextCadId('ln'),
    x1: seg.x1 + dx * t0,
    y1: seg.y1 + dy * t0,
    x2: seg.x1 + dx * t1,
    y2: seg.y1 + dy * t1,
  });

  const out: DxfEntity[] = [];
  if (segIdx > 0) out.push(mk(0, uniq[segIdx]));
  if (segIdx < uniq.length - 2) out.push(mk(uniq[segIdx + 1], 1));
  return out;
}

/** True AutoCAD EXTEND on a LINE entity from the end closest to click point (px, py) */
export function computeExtendLine(
  target: Extract<DxfEntity, { type: 'LINE' }>,
  px: number,
  py: number,
  all: DxfEntity[],
  hiddenLayers: Set<string>
): Extract<DxfEntity, { type: 'LINE' }> | null {
  const seg: Seg2D = { x1: target.x1, y1: target.y1, x2: target.x2, y2: target.y2 };
  const d1 = Math.hypot(px - target.x1, py - target.y1);
  const d2 = Math.hypot(px - target.x2, py - target.y2);
  const extendEnd2 = d2 <= d1;

  let bestT = extendEnd2 ? Infinity : -Infinity;
  let found = false;

  const consider = (t: number) => {
    if (extendEnd2 && t > 1 + 1e-4 && t < bestT) {
      bestT = t;
      found = true;
    } else if (!extendEnd2 && t < -1e-4 && t > bestT) {
      bestT = t;
      found = true;
    }
  };

  for (const e of all) {
    if (e.id === target.id || hiddenLayers.has(e.layer)) continue;
    if (e.type === 'LINE' || e.type === 'POLYLINE') {
      for (const s2 of extractSegments(e)) {
        const hit = intersectInfiniteLines(seg, s2);
        if (hit && hit.u >= -1e-4 && hit.u <= 1 + 1e-4) {
          consider(hit.t);
        }
      }
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      for (const hit of intersectLineCircle(seg, e.cx, e.cy, e.r)) {
        consider(hit.t);
      }
    }
  }

  if (!found) return null;
  const nx = target.x1 + bestT * (target.x2 - target.x1);
  const ny = target.y1 + bestT * (target.y2 - target.y1);
  return extendEnd2
    ? { ...target, x2: nx, y2: ny }
    : { ...target, x1: nx, y1: ny };
}

/** True AutoCAD FILLET between two LINE entities with optional radius */
export function computeFilletLines(
  a: Extract<DxfEntity, { type: 'LINE' }>,
  b: Extract<DxfEntity, { type: 'LINE' }>,
  radius: number
): { lineA: DxfEntity; lineB: DxfEntity; arc?: DxfEntity } | null {
  const hit = intersectInfiniteLines(
    { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 },
    { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }
  );
  if (!hit) return null;

  const ip = { x: hit.x, y: hit.y };
  // Determine which end of each line is further from the corner (kept end)
  const aFar = Math.hypot(a.x1 - ip.x, a.y1 - ip.y) >= Math.hypot(a.x2 - ip.x, a.y2 - ip.y)
    ? { x: a.x1, y: a.y1 }
    : { x: a.x2, y: a.y2 };
  const bFar = Math.hypot(b.x1 - ip.x, b.y1 - ip.y) >= Math.hypot(b.x2 - ip.x, b.y2 - ip.y)
    ? { x: b.x1, y: b.y1 }
    : { x: b.x2, y: b.y2 };

  if (radius <= 1e-4) {
    return {
      lineA: { ...a, x1: aFar.x, y1: aFar.y, x2: ip.x, y2: ip.y },
      lineB: { ...b, x1: bFar.x, y1: bFar.y, x2: ip.x, y2: ip.y },
    };
  }

  const lenA = Math.hypot(aFar.x - ip.x, aFar.y - ip.y);
  const lenB = Math.hypot(bFar.x - ip.x, bFar.y - ip.y);
  if (lenA < 1e-5 || lenB < 1e-5) return null;
  const ua = { x: (aFar.x - ip.x) / lenA, y: (aFar.y - ip.y) / lenA };
  const ub = { x: (bFar.x - ip.x) / lenB, y: (bFar.y - ip.y) / lenB };

  const dot = Math.max(-0.9999, Math.min(0.9999, ua.x * ub.x + ua.y * ub.y));
  const theta = Math.acos(dot);
  const tanHalf = Math.tan(theta / 2);
  if (tanHalf < 1e-4) return null;
  const distFromCorner = radius / tanHalf;
  if (distFromCorner > lenA * 0.98 || distFromCorner > lenB * 0.98) {
    // Fallback to sharp corner if radius is too large for the segments
    return {
      lineA: { ...a, x1: aFar.x, y1: aFar.y, x2: ip.x, y2: ip.y },
      lineB: { ...b, x1: bFar.x, y1: bFar.y, x2: ip.x, y2: ip.y },
    };
  }

  const tA = { x: ip.x + ua.x * distFromCorner, y: ip.y + ua.y * distFromCorner };
  const tB = { x: ip.x + ub.x * distFromCorner, y: ip.y + ub.y * distFromCorner };

  const bis = { x: ua.x + ub.x, y: ua.y + ub.y };
  const bisLen = Math.hypot(bis.x, bis.y);
  if (bisLen < 1e-5) return null;
  const cDist = radius / Math.sin(theta / 2);
  const cx = ip.x + (bis.x / bisLen) * cDist;
  const cy = ip.y + (bis.y / bisLen) * cDist;

  let a1 = (Math.atan2(tA.y - cy, tA.x - cx) * 180) / Math.PI;
  let a2 = (Math.atan2(tB.y - cy, tB.x - cx) * 180) / Math.PI;
  a1 = (a1 + 360) % 360;
  a2 = (a2 + 360) % 360;
  const diff = (a2 - a1 + 360) % 360;
  const startAngle = diff <= 180 ? a1 : a2;
  const endAngle = diff <= 180 ? a2 : a1;

  return {
    lineA: { ...a, x1: aFar.x, y1: aFar.y, x2: tA.x, y2: tA.y },
    lineB: { ...b, x1: bFar.x, y1: bFar.y, x2: tB.x, y2: tB.y },
    arc: { id: nextCadId('fl'), type: 'ARC', layer: a.layer, cx, cy, r: radius, startAngle, endAngle },
  };
}

/** True AutoCAD EXPLODE: breaks a POLYLINE into individual LINE segments */
export function explodeEntityToLines(e: DxfEntity): DxfEntity[] | null {
  if (e.type !== 'POLYLINE' || e.points.length < 2) return null;
  return extractSegments(e).map((s) => ({
    id: nextCadId('ln'),
    type: 'LINE',
    layer: e.layer,
    color: e.color,
    x1: s.x1,
    y1: s.y1,
    x2: s.x2,
    y2: s.y2,
  }));
}

/** Generates ANSI31-style 45° hatch lines clipped inside a closed POLYLINE or CIRCLE */
export function makeHatchLines(target: DxfEntity, spacing = 0.5, angleDeg = 45, layer = 'HATCH'): DxfEntity[] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const nx = -sin;
  const ny = cos;
  const step = Math.max(0.15, spacing);
  const lines: DxfEntity[] = [];

  if (target.type === 'CIRCLE') {
    for (let d = -target.r + step * 0.5; d < target.r; d += step) {
      const half = Math.sqrt(Math.max(0, target.r * target.r - d * d));
      if (half < 0.05) continue;
      const ox = target.cx + nx * d;
      const oy = target.cy + ny * d;
      lines.push({
        id: nextCadId('ht'),
        type: 'LINE',
        layer,
        color: target.color,
        x1: ox - cos * half,
        y1: oy - sin * half,
        x2: ox + cos * half,
        y2: oy + sin * half,
      });
    }
    return lines;
  }

  if (target.type === 'POLYLINE' && target.points.length >= 3) {
    const segs = extractSegments({ ...target, closed: true });
    let minD = Infinity;
    let maxD = -Infinity;
    let minU = Infinity;
    let maxU = -Infinity;
    for (const p of target.points) {
      const d = p.x * nx + p.y * ny;
      const u = p.x * cos + p.y * sin;
      if (d < minD) minD = d;
      if (d > maxD) maxD = d;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
    }
    const pad = maxU - minU + 2;
    for (let d = minD + step * 0.5; d < maxD; d += step) {
      const ox = nx * d;
      const oy = ny * d;
      const scan: Seg2D = {
        x1: ox + cos * (minU - pad),
        y1: oy + sin * (minU - pad),
        x2: ox + cos * (maxU + pad),
        y2: oy + sin * (maxU + pad),
      };
      const hits: number[] = [];
      for (const s of segs) {
        const h = intersectInfiniteLines(scan, s);
        if (h && h.u >= -1e-5 && h.u <= 1 + 1e-5) {
          hits.push(h.x * cos + h.y * sin);
        }
      }
      hits.sort((a, b) => a - b);
      // Dedup near-coincident vertex hits
      const uniq: number[] = [];
      for (const v of hits) {
        if (uniq.length === 0 || v - uniq[uniq.length - 1] > 1e-4) uniq.push(v);
      }
      for (let i = 0; i + 1 < uniq.length; i += 2) {
        if (uniq[i + 1] - uniq[i] < 0.05) continue;
        lines.push({
          id: nextCadId('ht'),
          type: 'LINE',
          layer,
          color: target.color,
          x1: ox + cos * uniq[i],
          y1: oy + sin * uniq[i],
          x2: ox + cos * uniq[i + 1],
          y2: oy + sin * uniq[i + 1],
        });
      }
    }
  }
  return lines;
}

export function getEntityBounds(e: DxfEntity): { minX: number; minY: number; maxX: number; maxY: number } {
  if (e.type === 'LINE') {
    return {
      minX: Math.min(e.x1, e.x2),
      maxX: Math.max(e.x1, e.x2),
      minY: Math.min(e.y1, e.y2),
      maxY: Math.max(e.y1, e.y2),
    };
  }
  if (e.type === 'CIRCLE' || e.type === 'ARC') {
    return { minX: e.cx - e.r, maxX: e.cx + e.r, minY: e.cy - e.r, maxY: e.cy + e.r };
  }
  if (e.type === 'POINT') {
    return { minX: e.x, maxX: e.x, minY: e.y, maxY: e.y };
  }
  if (e.type === 'TEXT') {
    const estW = Math.max(e.h * 1.4, (e.text?.length || 2) * e.h * 0.62);
    return { minX: e.x, maxX: e.x + estW, minY: e.y - e.h * 0.2, maxY: e.y + e.h * 1.05 };
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of e.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

/**
 * True AutoCAD Window vs Crossing selection test:
 * - Blue window (left-to-right): entity must be COMPLETELY inside box
 * - Green crossing (right-to-left): entity is selected if ANY part touches/crosses box
 */
export function entityMatchesBox(
  e: DxfEntity,
  box: { minX: number; minY: number; maxX: number; maxY: number },
  crossing: boolean
): boolean {
  const b = getEntityBounds(e);
  if (!crossing) {
    return b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY;
  }
  // Quick reject
  if (b.maxX < box.minX || b.minX > box.maxX || b.maxY < box.minY || b.minY > box.maxY) return false;
  // Inside test
  if (b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY) return true;
  // Edge intersection test for segments
  const segs = extractSegments(e);
  if (segs.length > 0) {
    const edges: Seg2D[] = [
      { x1: box.minX, y1: box.minY, x2: box.maxX, y2: box.minY },
      { x1: box.maxX, y1: box.minY, x2: box.maxX, y2: box.maxY },
      { x1: box.maxX, y1: box.maxY, x2: box.minX, y2: box.maxY },
      { x1: box.minX, y1: box.maxY, x2: box.minX, y2: box.minY },
    ];
    for (const s of segs) {
      if (s.x1 >= box.minX && s.x1 <= box.maxX && s.y1 >= box.minY && s.y1 <= box.maxY) return true;
      if (s.x2 >= box.minX && s.x2 <= box.maxX && s.y2 >= box.minY && s.y2 <= box.maxY) return true;
      for (const ed of edges) {
        if (intersectSegments(s, ed)) return true;
      }
    }
    return false;
  }
  return true;
}

export function computeEntityLength(e: DxfEntity): number {
  if (e.type === 'LINE') return Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
  if (e.type === 'CIRCLE') return 2 * Math.PI * e.r;
  if (e.type === 'ARC') {
    const span = ((e.endAngle - e.startAngle) % 360 + 360) % 360;
    return (span * Math.PI * e.r) / 180;
  }
  if (e.type === 'POLYLINE') {
    return extractSegments(e).reduce((sum, s) => sum + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);
  }
  return 0;
}

export function computeEntityArea(e: DxfEntity): number {
  if (e.type === 'CIRCLE') return Math.PI * e.r * e.r;
  if (e.type === 'POLYLINE' && e.closed && e.points.length >= 3) {
    let sum = 0;
    for (let i = 0; i < e.points.length; i++) {
      const a = e.points[i];
      const b = e.points[(i + 1) % e.points.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) / 2;
  }
  return 0;
}

/** True AutoCAD coordinate parser supporting: x,y | @dx,dy | @len<ang | direct distance len */
export function parseCadCoordinate(
  token: string,
  base: Pt | null,
  cursor: Pt
): Pt | null {
  const s = token.trim();
  if (!s) return null;

  // Relative Polar: @len<angle
  if (s.startsWith('@') && s.includes('<')) {
    const [lenS, angS] = s.slice(1).split('<');
    const len = parseFloat(lenS);
    const ang = parseFloat(angS);
    if (!Number.isFinite(len) || !Number.isFinite(ang)) return null;
    const o = base || { x: 0, y: 0 };
    const rad = (ang * Math.PI) / 180;
    return { x: o.x + len * Math.cos(rad), y: o.y + len * Math.sin(rad) };
  }

  // Relative Cartesian: @dx,dy
  if (s.startsWith('@') && s.includes(',')) {
    const [dxS, dyS] = s.slice(1).split(',');
    const dx = parseFloat(dxS);
    const dy = parseFloat(dyS);
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const o = base || { x: 0, y: 0 };
    return { x: o.x + dx, y: o.y + dy };
  }

  // Absolute Polar: len<angle
  if (s.includes('<')) {
    const [lenS, angS] = s.split('<');
    const len = parseFloat(lenS);
    const ang = parseFloat(angS);
    if (!Number.isFinite(len) || !Number.isFinite(ang)) return null;
    const o = base || { x: 0, y: 0 };
    const rad = (ang * Math.PI) / 180;
    return { x: o.x + len * Math.cos(rad), y: o.y + len * Math.sin(rad) };
  }

  // Absolute Cartesian: x,y
  if (s.includes(',')) {
    const [xS, yS] = s.split(',');
    const x = parseFloat(xS);
    const y = parseFloat(yS);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  // Direct Distance Entry: single number while drawing from a base point!
  if (base && /^[+-]?\d+(\.\d+)?$/.test(s)) {
    const dist = parseFloat(s);
    if (Number.isFinite(dist) && dist > 0) {
      const dx = cursor.x - base.x;
      const dy = cursor.y - base.y;
      const curLen = Math.hypot(dx, dy);
      const ang = curLen > 1e-4 ? Math.atan2(dy, dx) : 0;
      return { x: base.x + dist * Math.cos(ang), y: base.y + dist * Math.sin(ang) };
    }
  }
  return null;
}

/** Real AutoCAD Polar Tracking (snaps near 0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°) */
export function applyPolarTracking(
  base: Pt,
  wx: number,
  wy: number,
  stepDeg = 45,
  tolDeg = 5
): { x: number; y: number; angleDeg: number } | null {
  const dx = wx - base.x;
  const dy = wy - base.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;
  const rawDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  const nearest = Math.round(rawDeg / stepDeg) * stepDeg;
  const diff = Math.abs(((rawDeg - nearest + 540) % 360) - 180);
  if (diff <= tolDeg) {
    const rad = (nearest * Math.PI) / 180;
    return {
      x: base.x + len * Math.cos(rad),
      y: base.y + len * Math.sin(rad),
      angleDeg: ((nearest % 360) + 360) % 360,
    };
  }
  return null;
}

/** Find OSNAP including END, MID, CTR, QUA (circle quadrants), and INT (real intersections) */
export function findNearestOsnap(
  rx: number,
  ry: number,
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  tolWorld: number
): OsnapHit | null {
  let best: OsnapHit | null = null;
  let bestD = tolWorld;

  const check = (x: number, y: number, kind: OsnapKind) => {
    const d = Math.hypot(rx - x, ry - y);
    if (d < bestD) {
      bestD = d;
      best = { x, y, kind };
    }
  };

  const nearSegs: Seg2D[] = [];
  const bboxPad = tolWorld * 3;

  for (const e of entities) {
    if (hiddenLayers.has(e.layer)) continue;
    if (e.type === 'LINE') {
      check(e.x1, e.y1, 'end');
      check(e.x2, e.y2, 'end');
      check((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, 'mid');
      const minX = Math.min(e.x1, e.x2) - bboxPad;
      const maxX = Math.max(e.x1, e.x2) + bboxPad;
      const minY = Math.min(e.y1, e.y2) - bboxPad;
      const maxY = Math.max(e.y1, e.y2) + bboxPad;
      if (rx >= minX && rx <= maxX && ry >= minY && ry <= maxY && nearSegs.length < 40) {
        nearSegs.push({ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 });
      }
    } else if (e.type === 'CIRCLE') {
      check(e.cx, e.cy, 'ctr');
      check(e.cx + e.r, e.cy, 'qua');
      check(e.cx - e.r, e.cy, 'qua');
      check(e.cx, e.cy + e.r, 'qua');
      check(e.cx, e.cy - e.r, 'qua');
    } else if (e.type === 'ARC') {
      check(e.cx, e.cy, 'ctr');
      const r1 = (e.startAngle * Math.PI) / 180;
      const r2 = (e.endAngle * Math.PI) / 180;
      check(e.cx + e.r * Math.cos(r1), e.cy + e.r * Math.sin(r1), 'end');
      check(e.cx + e.r * Math.cos(r2), e.cy + e.r * Math.sin(r2), 'end');
    } else if (e.type === 'POINT') {
      check(e.x, e.y, 'end');
    } else if (e.type === 'POLYLINE') {
      for (const p of e.points) check(p.x, p.y, 'end');
      for (const s of extractSegments(e)) {
        check((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, 'mid');
        if (nearSegs.length < 40) {
          const minX = Math.min(s.x1, s.x2) - bboxPad;
          const maxX = Math.max(s.x1, s.x2) + bboxPad;
          const minY = Math.min(s.y1, s.y2) - bboxPad;
          const maxY = Math.max(s.y1, s.y2) + bboxPad;
          if (rx >= minX && rx <= maxX && ry >= minY && ry <= maxY) nearSegs.push(s);
        }
      }
    }
  }

  // Real INT (Intersection) snap among nearby segments
  for (let i = 0; i < nearSegs.length; i++) {
    for (let j = i + 1; j < nearSegs.length; j++) {
      const hit = intersectSegments(nearSegs[i], nearSegs[j]);
      if (hit) check(hit.x, hit.y, 'int');
    }
  }

  return best;
}
