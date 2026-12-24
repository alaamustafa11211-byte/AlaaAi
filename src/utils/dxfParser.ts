export type DxfEntity =
  | { id: string; type: 'LINE'; layer: string; color?: string; x1: number; y1: number; x2: number; y2: number }
  | { id: string; type: 'CIRCLE'; layer: string; color?: string; cx: number; cy: number; r: number }
  | { id: string; type: 'ARC'; layer: string; color?: string; cx: number; cy: number; r: number; startAngle: number; endAngle: number }
  | { id: string; type: 'POLYLINE'; layer: string; color?: string; closed: boolean; points: Array<{ x: number; y: number }> }
  | { id: string; type: 'POINT'; layer: string; color?: string; x: number; y: number; z?: number }
  | { id: string; type: 'TEXT'; layer: string; color?: string; x: number; y: number; h: number; text: string };

export interface ParsedDxf {
  entities: DxfEntity[];
  layers: string[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  warnings: string[];
}

const ACI_COLORS: Record<number, string> = {
  1: '#ef4444',
  2: '#facc15',
  3: '#4ade80',
  4: '#22d3ee',
  5: '#60a5fa',
  6: '#e879f9',
  7: '#f5ecd7',
  8: '#9ca3af',
  9: '#d1d5db',
  30: '#fb923c',
  40: '#f59e0b',
};

let seqCounter = 1;
export function nextCadId(prefix = 'ent'): string {
  return `${prefix}_${Date.now()}_${seqCounter++}`;
}

export function parseAsciiDxf(content: string): ParsedDxf {
  const warnings: string[] = [];
  const entities: DxfEntity[] = [];
  const layerSet = new Set<string>();

  try {
    const clean = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = clean.split('\n');
    const pairs: Array<[number, string]> = [];

    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = parseInt(lines[i].trim(), 10);
      const val = lines[i + 1].trim();
      if (!Number.isNaN(code)) pairs.push([code, val]);
    }

    let inEntities = false;
    let activePolyline: { layer: string; color?: string; closed: boolean; points: Array<{ x: number; y: number }> } | null = null;
    let i = 0;

    while (i < pairs.length) {
      const [code, val] = pairs[i];
      if (code === 2 && val.toUpperCase() === 'ENTITIES') {
        inEntities = true;
        i++;
        continue;
      }
      if (inEntities && code === 0 && val.toUpperCase() === 'ENDSEC') {
        break;
      }
      if (!inEntities) {
        i++;
        continue;
      }

      if (code === 0) {
        const entityType = val.toUpperCase();
        const props: Array<[number, string]> = [];
        i++;
        while (i < pairs.length && pairs[i][0] !== 0) {
          props.push(pairs[i]);
          i++;
        }

        const getNum = (c: number, d = 0) => {
          const f = props.find((p) => p[0] === c);
          const parsed = f ? parseFloat(f[1]) : NaN;
          return Number.isFinite(parsed) ? parsed : d;
        };
        const getStr = (c: number, d = '') => {
          const f = props.find((p) => p[0] === c);
          return f ? f[1] : d;
        };

        const layer = getStr(8, '0') || '0';
        const aci = Math.round(getNum(62, -1));
        const color = aci > 0 ? ACI_COLORS[aci] : undefined;

        if (entityType === 'POLYLINE') {
          activePolyline = {
            layer,
            color,
            closed: (Math.round(getNum(70, 0)) & 1) === 1,
            points: [],
          };
          layerSet.add(layer);
          continue;
        }
        if (entityType === 'VERTEX' && activePolyline) {
          activePolyline.points.push({ x: getNum(10), y: getNum(20) });
          continue;
        }
        if (entityType === 'SEQEND' && activePolyline) {
          if (activePolyline.points.length >= 2) {
            entities.push({ id: nextCadId('pl'), type: 'POLYLINE', ...activePolyline });
          }
          activePolyline = null;
          continue;
        }

        layerSet.add(layer);

        if (entityType === 'LINE') {
          entities.push({
            id: nextCadId('ln'),
            type: 'LINE',
            layer,
            color,
            x1: getNum(10),
            y1: getNum(20),
            x2: getNum(11),
            y2: getNum(21),
          });
        } else if (entityType === 'CIRCLE') {
          entities.push({
            id: nextCadId('ci'),
            type: 'CIRCLE',
            layer,
            color,
            cx: getNum(10),
            cy: getNum(20),
            r: Math.max(0.01, Math.abs(getNum(40, 1))),
          });
        } else if (entityType === 'ARC') {
          entities.push({
            id: nextCadId('ar'),
            type: 'ARC',
            layer,
            color,
            cx: getNum(10),
            cy: getNum(20),
            r: Math.max(0.01, Math.abs(getNum(40, 1))),
            startAngle: getNum(50, 0),
            endAngle: getNum(51, 90),
          });
        } else if (entityType === 'ELLIPSE') {
          const cx = getNum(10);
          const cy = getNum(20);
          const mx = getNum(11, 1);
          const my = getNum(21, 0);
          const ratio = Math.max(0.1, getNum(40, 0.5));
          const major = Math.hypot(mx, my);
          const minor = major * ratio;
          const rot = Math.atan2(my, mx);
          const pts: Array<{ x: number; y: number }> = [];
          for (let a = 0; a < 36; a++) {
            const t = (a / 36) * Math.PI * 2;
            const ex = Math.cos(t) * major;
            const ey = Math.sin(t) * minor;
            pts.push({
              x: cx + ex * Math.cos(rot) - ey * Math.sin(rot),
              y: cy + ex * Math.sin(rot) + ey * Math.cos(rot),
            });
          }
          entities.push({ id: nextCadId('el'), type: 'POLYLINE', layer, color, closed: true, points: pts });
        } else if (entityType === 'LWPOLYLINE') {
          const points: Array<{ x: number; y: number }> = [];
          let currentX: number | null = null;
          let closed = false;
          for (const [pc, pv] of props) {
            if (pc === 70) closed = (parseInt(pv, 10) & 1) === 1;
            if (pc === 10) currentX = parseFloat(pv) || 0;
            if (pc === 20 && currentX !== null) {
              points.push({ x: currentX, y: parseFloat(pv) || 0 });
              currentX = null;
            }
          }
          if (points.length >= 2) {
            entities.push({ id: nextCadId('lw'), type: 'POLYLINE', layer, color, closed, points });
          }
        } else if (entityType === 'SOLID' || entityType === '3DFACE') {
          const pts = [
            { x: getNum(10), y: getNum(20) },
            { x: getNum(11), y: getNum(21) },
            { x: getNum(13, getNum(12)), y: getNum(23, getNum(22)) },
            { x: getNum(12), y: getNum(22) },
          ];
          entities.push({ id: nextCadId('so'), type: 'POLYLINE', layer, color, closed: true, points: pts });
        } else if (entityType === 'SPLINE') {
          const pts: Array<{ x: number; y: number }> = [];
          let cx: number | null = null;
          for (const [pc, pv] of props) {
            if (pc === 10 || pc === 11) cx = parseFloat(pv) || 0;
            if ((pc === 20 || pc === 21) && cx !== null) {
              pts.push({ x: cx, y: parseFloat(pv) || 0 });
              cx = null;
            }
          }
          if (pts.length >= 2) {
            entities.push({ id: nextCadId('sp'), type: 'POLYLINE', layer, color, closed: false, points: pts });
          }
        } else if (entityType === 'POINT') {
          entities.push({
            id: nextCadId('pt'),
            type: 'POINT',
            layer,
            color,
            x: getNum(10),
            y: getNum(20),
            z: getNum(30, 0),
          });
        } else if (entityType === 'TEXT' || entityType === 'MTEXT') {
          const rawText = getStr(1, '').replace(/\\P/g, ' ').replace(/\{|\}/g, '').replace(/\\[A-Za-z][^;]*;/g, '');
          entities.push({
            id: nextCadId('tx'),
            type: 'TEXT',
            layer,
            color,
            x: getNum(10),
            y: getNum(20),
            h: Math.max(0.15, getNum(40, 0.5)),
            text: rawText,
          });
        }
        continue;
      }
      i++;
    }
  } catch (err) {
    warnings.push(`تحذير أثناء قراءة الملف: ${err instanceof Error ? err.message : 'صيغة غير قياسية'}`);
  }

  return {
    entities,
    layers: layerSet.size > 0 ? Array.from(layerSet) : ['0'],
    bounds: computeBounds(entities),
    warnings,
  };
}

export function computeBounds(entities: DxfEntity[]): { minX: number; minY: number; maxX: number; maxY: number } {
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

  for (const e of entities) {
    if (e.type === 'LINE') {
      grow(e.x1, e.y1);
      grow(e.x2, e.y2);
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      grow(e.cx - e.r, e.cy - e.r);
      grow(e.cx + e.r, e.cy + e.r);
    } else if (e.type === 'POLYLINE') {
      e.points.forEach((p) => grow(p.x, p.y));
    } else if (e.type === 'POINT' || e.type === 'TEXT') {
      grow(e.x, e.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 20, maxY: 14 };
  }
  if (minX === maxX) { minX -= 5; maxX += 5; }
  if (minY === maxY) { minY -= 5; maxY += 5; }
  return { minX, minY, maxX, maxY };
}

export function exportEntitiesToDxf(entities: DxfEntity[], layers?: string[]): string {
  const layerNames = Array.from(
    new Set([...(layers ?? []), ...entities.map((e) => e.layer || '0'), '0'])
  );
  const out: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS', '70', '6', // Meters
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', String(layerNames.length),
  ];

  layerNames.forEach((ln, idx) => {
    out.push('0', 'LAYER', '2', ln, '70', '0', '62', String((idx % 6) + 1), '6', 'CONTINUOUS');
  });

  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');

  for (const e of entities) {
    const layer = e.layer || '0';
    if (e.type === 'LINE') {
      out.push(
        '0', 'LINE',
        '8', layer,
        '10', e.x1.toFixed(4), '20', e.y1.toFixed(4), '30', '0.0',
        '11', e.x2.toFixed(4), '21', e.y2.toFixed(4), '31', '0.0'
      );
    } else if (e.type === 'CIRCLE') {
      out.push(
        '0', 'CIRCLE',
        '8', layer,
        '10', e.cx.toFixed(4), '20', e.cy.toFixed(4), '30', '0.0',
        '40', e.r.toFixed(4)
      );
    } else if (e.type === 'ARC') {
      out.push(
        '0', 'ARC',
        '8', layer,
        '10', e.cx.toFixed(4), '20', e.cy.toFixed(4), '30', '0.0',
        '40', e.r.toFixed(4),
        '50', e.startAngle.toFixed(3),
        '51', e.endAngle.toFixed(3)
      );
    } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
      out.push(
        '0', 'LWPOLYLINE',
        '8', layer,
        '90', String(e.points.length),
        '70', e.closed ? '1' : '0'
      );
      for (const p of e.points) {
        out.push('10', p.x.toFixed(4), '20', p.y.toFixed(4));
      }
    } else if (e.type === 'POINT') {
      out.push(
        '0', 'POINT',
        '8', layer,
        '10', e.x.toFixed(4), '20', e.y.toFixed(4), '30', (e.z ?? 0).toFixed(4)
      );
    } else if (e.type === 'TEXT') {
      out.push(
        '0', 'TEXT',
        '8', layer,
        '10', e.x.toFixed(4), '20', e.y.toFixed(4), '30', '0.0',
        '40', e.h.toFixed(3),
        '1', e.text
      );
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
