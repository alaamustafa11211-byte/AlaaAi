import { DxfEntity, nextCadId, parseAsciiDxf } from './dxfParser';

export interface ParsedDwgResult {
  entities: DxfEntity[];
  layers: string[];
  version: string;
  pdmode?: number;
  pdsize?: number;
  warnings: string[];
}

const ACI_MAP: Record<number, string> = {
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

function rgbIntToHex(rgb: number | undefined): string | undefined {
  if (typeof rgb !== 'number' || !Number.isFinite(rgb) || rgb <= 0) return undefined;
  const hex = (rgb & 0xffffff).toString(16).padStart(6, '0');
  return `#${hex}`;
}

function cleanMText(raw: string): string {
  return raw
    .replace(/\\P/gi, ' ')
    .replace(/\\[A-Za-z][^;]*;/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

function bulgeArcPoints(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  bulge: number
): Array<{ x: number; y: number }> {
  if (!bulge || Math.abs(bulge) < 1e-4) return [p2];
  const theta = 4 * Math.atan(bulge);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-6) return [p2];
  const sinHalf = Math.sin(Math.abs(theta) / 2);
  if (sinHalf < 1e-6) return [p2];
  const r = chord / (2 * sinHalf);
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;
  const distToCenter = Math.sqrt(Math.max(0, r * r - (chord * chord) / 4));
  const nx = -dy / chord;
  const ny = dx / chord;
  const sign = Math.abs(theta) > Math.PI ? -Math.sign(bulge) : Math.sign(bulge);
  const cx = midX + nx * distToCenter * sign;
  const cy = midY + ny * distToCenter * sign;
  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const steps = Math.max(4, Math.min(16, Math.ceil(Math.abs(theta) / (Math.PI / 10))));
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= steps; i++) {
    const a = a1 + (theta * i) / steps;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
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
  const version = new TextDecoder().decode(buffer.slice(0, 6)).replace(/[^\x20-\x7E]/g, '') || 'DWG';
  const warnings: string[] = [];

  const { instance: libredwg, Dwg_File_Type } = await getLibreDwg();
  let ptr: number | undefined;

  try {
    ptr = libredwg.dwg_read_data(buffer.slice(0), Dwg_File_Type.DWG);
    if (ptr) {
      const db = libredwg.convert(ptr);
      const layerSet = new Set<string>(['0']);
      const entities: DxfEntity[] = [];

      // Layer table names
      const tblLayers = db?.tables?.LAYER?.entries;
      if (Array.isArray(tblLayers)) {
        for (const l of tblLayers) {
          if (l?.name) layerSet.add(String(l.name));
        }
      }

      const rawEntities = Array.isArray(db?.entities) ? db.entities : [];
      for (const raw of rawEntities) {
        if (!raw || typeof raw !== 'object') continue;
        // Skip hidden entities or entities strictly marked paper space if model exists
        const layer = (raw.layer && String(raw.layer)) || '0';
        layerSet.add(layer);
        const color =
          rgbIntToHex(raw.color) ||
          (typeof raw.colorIndex === 'number' && raw.colorIndex > 0 && raw.colorIndex < 256
            ? ACI_MAP[raw.colorIndex]
            : undefined);

        const t = String(raw.type || '').toUpperCase();
        if (t === 'LINE' && raw.startPoint && raw.endPoint) {
          entities.push({
            id: nextCadId('dwg_l'),
            type: 'LINE',
            layer,
            color,
            x1: Number(raw.startPoint.x) || 0,
            y1: Number(raw.startPoint.y) || 0,
            x2: Number(raw.endPoint.x) || 0,
            y2: Number(raw.endPoint.y) || 0,
          });
        } else if (t === 'CIRCLE' && raw.center) {
          entities.push({
            id: nextCadId('dwg_c'),
            type: 'CIRCLE',
            layer,
            color,
            cx: Number(raw.center.x) || 0,
            cy: Number(raw.center.y) || 0,
            r: Math.max(0.001, Math.abs(Number(raw.radius) || 1)),
          });
        } else if (t === 'ARC' && raw.center) {
          const sa = Number(raw.startAngle) || 0;
          const ea = Number(raw.endAngle) || Math.PI / 2;
          // LibreDWG returns angles in radians
          const startDeg = Math.abs(sa) <= Math.PI * 2.05 && Math.abs(ea) <= Math.PI * 2.05
            ? (sa * 180) / Math.PI
            : sa;
          const endDeg = Math.abs(sa) <= Math.PI * 2.05 && Math.abs(ea) <= Math.PI * 2.05
            ? (ea * 180) / Math.PI
            : ea;
          entities.push({
            id: nextCadId('dwg_a'),
            type: 'ARC',
            layer,
            color,
            cx: Number(raw.center.x) || 0,
            cy: Number(raw.center.y) || 0,
            r: Math.max(0.001, Math.abs(Number(raw.radius) || 1)),
            startAngle: startDeg,
            endAngle: endDeg,
          });
        } else if (t === 'LWPOLYLINE' && Array.isArray(raw.vertices) && raw.vertices.length >= 2) {
          const closed = (Number(raw.flag) & 1) === 1;
          const pts: Array<{ x: number; y: number }> = [];
          const verts = raw.vertices;
          for (let i = 0; i < verts.length; i++) {
            const p = { x: Number(verts[i].x) || 0, y: Number(verts[i].y) || 0 };
            if (i === 0) pts.push(p);
            const nextIdx = i + 1 < verts.length ? i + 1 : closed ? 0 : -1;
            if (nextIdx >= 0) {
              const p2 = { x: Number(verts[nextIdx].x) || 0, y: Number(verts[nextIdx].y) || 0 };
              const seg = bulgeArcPoints(p, p2, Number(verts[i].bulge) || 0);
              for (const sp of seg) {
                if (!(closed && nextIdx === 0 && sp === p2)) pts.push(sp);
              }
            }
          }
          if (pts.length >= 2) {
            entities.push({ id: nextCadId('dwg_pl'), type: 'POLYLINE', layer, color, closed, points: pts });
          }
        } else if ((t === 'POLYLINE2D' || t === 'POLYLINE3D') && Array.isArray(raw.vertices) && raw.vertices.length >= 2) {
          const closed = (Number(raw.flag) & 1) === 1;
          const pts = raw.vertices
            .map((v: { location?: { x: number; y: number }; x?: number; y?: number }) => ({
              x: Number(v?.location?.x ?? v?.x) || 0,
              y: Number(v?.location?.y ?? v?.y) || 0,
            }));
          entities.push({ id: nextCadId('dwg_p2'), type: 'POLYLINE', layer, color, closed, points: pts });
        } else if (t === 'POINT' && raw.position) {
          entities.push({
            id: nextCadId('dwg_pt'),
            type: 'POINT',
            layer,
            color,
            x: Number(raw.position.x) || 0,
            y: Number(raw.position.y) || 0,
            z: Number(raw.position.z) || 0,
          });
        } else if (t === 'TEXT' && raw.startPoint && raw.text) {
          entities.push({
            id: nextCadId('dwg_t'),
            type: 'TEXT',
            layer,
            color,
            x: Number(raw.startPoint.x) || 0,
            y: Number(raw.startPoint.y) || 0,
            h: Math.max(0.1, Number(raw.textHeight) || 0.5),
            text: String(raw.text),
          });
        } else if (t === 'MTEXT' && raw.insertionPoint && raw.text) {
          const cleaned = cleanMText(String(raw.text));
          if (cleaned) {
            entities.push({
              id: nextCadId('dwg_mt'),
              type: 'TEXT',
              layer,
              color,
              x: Number(raw.insertionPoint.x) || 0,
              y: Number(raw.insertionPoint.y) || 0,
              h: Math.max(0.1, Number(raw.textHeight) || 0.5),
              text: cleaned,
            });
          }
        } else if (t === 'ELLIPSE' && raw.center && raw.majorAxisEndPoint) {
          const cx = Number(raw.center.x) || 0;
          const cy = Number(raw.center.y) || 0;
          const mx = Number(raw.majorAxisEndPoint.x) || 1;
          const my = Number(raw.majorAxisEndPoint.y) || 0;
          const ratio = Math.max(0.05, Number(raw.axisRatio) || 0.5);
          const major = Math.hypot(mx, my);
          const minor = major * ratio;
          const rot = Math.atan2(my, mx);
          const pts: Array<{ x: number; y: number }> = [];
          for (let k = 0; k < 36; k++) {
            const a = (k / 36) * Math.PI * 2;
            const lx = major * Math.cos(a);
            const ly = minor * Math.sin(a);
            pts.push({
              x: cx + lx * Math.cos(rot) - ly * Math.sin(rot),
              y: cy + lx * Math.sin(rot) + ly * Math.cos(rot),
            });
          }
          entities.push({ id: nextCadId('dwg_el'), type: 'POLYLINE', layer, color, closed: true, points: pts });
        } else if (t === 'SPLINE') {
          const src = Array.isArray(raw.fitPoints) && raw.fitPoints.length >= 2
            ? raw.fitPoints
            : Array.isArray(raw.controlPoints) ? raw.controlPoints : [];
          if (src.length >= 2) {
            entities.push({
              id: nextCadId('dwg_sp'),
              type: 'POLYLINE',
              layer,
              color,
              closed: false,
              points: src.map((p: { x: number; y: number }) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 })),
            });
          }
        }
      }

      if (entities.length > 0) {
        const header = db?.header as Record<string, unknown> | undefined;
        const pdmode = typeof header?.PDMODE === 'number' ? header.PDMODE : undefined;
        const pdsize = typeof header?.PDSIZE === 'number' ? header.PDSIZE : undefined;
        return {
          entities,
          layers: Array.from(layerSet),
          version,
          pdmode,
          pdsize,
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
      } catch { /* ignore */ }
    }
  }

  // Fallback: convert DWG binary -> ASCII DXF via LibreDWG WASM and parse
  try {
    const dxfBytes: Uint8Array | null = libredwg.dwg_write_dxf(buffer.slice(0));
    if (dxfBytes && dxfBytes.length > 0) {
      const dxfText = new TextDecoder('utf-8', { fatal: false }).decode(dxfBytes);
      const parsed = parseAsciiDxf(dxfText);
      if (parsed.entities.length > 0) {
        return {
          entities: parsed.entities,
          layers: parsed.layers,
          version,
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
