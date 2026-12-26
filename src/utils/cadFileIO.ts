import { jsPDF } from 'jspdf';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { DxfEntity, nextCadId } from './dxfParser';
import {
  adaptInkForBackground,
  lineweightToPx,
  resolveLineDash,
} from './aciColors';
import {
  cadPointToSvg,
  computePointRadiusPx,
  DEFAULT_POINT_STYLE,
  drawCadPointOnCanvas,
  PointStyleConfig,
} from './cadPointStyle';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface UnderlaySheet {
  dataUrl: string;
  name: string;
  sourceType: 'image' | 'pdf';
  pixelWidth: number;
  pixelHeight: number;
  worldWidth: number;
  worldHeight: number;
  x: number; // world center X
  y: number; // world center Y
  opacity: number;
  visible: boolean;
  page?: number;
  numPages?: number;
}

export interface CadProjectPayload {
  format: 'ALAA_AI_CAD_PROJECT_V1';
  fileName: string;
  savedAt: string;
  layers: string[];
  layerColors: Record<string, string>;
  entities: DxfEntity[];
  customBlocks?: Record<string, DxfEntity[]>;
  underlay?: Omit<UnderlaySheet, 'page' | 'numPages'> | null;
}

export type ExportFormat =
  | 'dxf'
  | 'svg'
  | 'pdf'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'json'
  | 'csv'
  | 'txt';

export interface CadBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computeFullBounds(
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  underlay: UnderlaySheet | null,
  includePaperSpace = false
): CadBounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const push = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  if (underlay && underlay.visible) {
    push(underlay.x - underlay.worldWidth / 2, underlay.y - underlay.worldHeight / 2);
    push(underlay.x + underlay.worldWidth / 2, underlay.y + underlay.worldHeight / 2);
  }

  let hasModel = false;
  if (!includePaperSpace) {
    for (const e of entities) {
      if (!e.isPaperSpace && !e.isConstruction && !hiddenLayers.has(e.layer)) {
        hasModel = true;
        break;
      }
    }
  }

  for (const e of entities) {
    if (e.isConstruction) continue;
    if (hiddenLayers.has(e.layer)) continue;
    if (hasModel && e.isPaperSpace) continue;
    if (e.type === 'LINE') {
      push(e.x1, e.y1);
      push(e.x2, e.y2);
    } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
      push(e.cx - e.r, e.cy - e.r);
      push(e.cx + e.r, e.cy + e.r);
    } else if (e.type === 'POLYLINE') {
      for (const p of e.points) push(p.x, p.y);
    } else if (e.type === 'POINT' || e.type === 'TEXT') {
      push(e.x, e.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: -10, minY: -7, maxX: 10, maxY: 7 };
  }
  const rawW = maxX - minX;
  const rawH = maxY - minY;
  const span = Math.max(rawW, rawH);
  const pad = span > 0 ? span * 0.06 : Math.max(1, Math.abs(minX) * 0.01);
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export async function renderPdfPageToUnderlay(
  pdfBytes: ArrayBuffer,
  name: string,
  pageNumber = 1,
  targetWorldWidth = 30
): Promise<{ sheet: UnderlaySheet; numPages: number }> {
  const copy = pdfBytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;
  const clampedPage = Math.max(1, Math.min(pdf.numPages, pageNumber));
  const page = await pdf.getPage(clampedPage);
  const baseViewport = page.getViewport({ scale: 1 });
  const maxDim = 2200;
  const scale = Math.min(2.4, Math.max(1.0, maxDim / Math.max(baseViewport.width, baseViewport.height)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر تهيئة مساحة عرض PDF');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  const dataUrl = canvas.toDataURL('image/png');
  const ratio = canvas.height / Math.max(1, canvas.width);

  return {
    numPages: pdf.numPages,
    sheet: {
      dataUrl,
      name,
      sourceType: 'pdf',
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      worldWidth: targetWorldWidth,
      worldHeight: targetWorldWidth * ratio,
      x: targetWorldWidth / 2,
      y: (targetWorldWidth * ratio) / 2,
      opacity: 0.88,
      visible: true,
      page: clampedPage,
      numPages: pdf.numPages,
    },
  };
}

export async function loadImageToUnderlay(
  file: File,
  targetWorldWidth = 24
): Promise<UnderlaySheet> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('صيغة الصورة غير صالحة'));
    el.src = rawUrl;
  });

  // Downscale excessively large mobile camera photos to keep canvas snappy
  const maxDim = 2200;
  let w = img.naturalWidth || 1000;
  let h = img.naturalHeight || 700;
  let finalUrl = rawUrl;
  if (Math.max(w, h) > maxDim) {
    const r = maxDim / Math.max(w, h);
    w = Math.round(w * r);
    h = Math.round(h * r);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, w, h);
      finalUrl = c.toDataURL('image/jpeg', 0.9);
    }
  }

  const ratio = h / Math.max(1, w);
  return {
    dataUrl: finalUrl,
    name: file.name,
    sourceType: 'image',
    pixelWidth: w,
    pixelHeight: h,
    worldWidth: targetWorldWidth,
    worldHeight: targetWorldWidth * ratio,
    x: targetWorldWidth / 2,
    y: (targetWorldWidth * ratio) / 2,
    opacity: 0.85,
    visible: true,
  };
}

function parseSvgPath(d: string): Array<Array<{ x: number; y: number }>> {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];
  const subpaths: Array<Array<{ x: number; y: number }>> = [];
  let cur: Array<{ x: number; y: number }> = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const num = () => {
    const v = parseFloat(tokens[i++] || '0');
    return Number.isFinite(v) ? v : 0;
  };
  const isCmd = (t: string | undefined) => !!t && /^[a-zA-Z]$/.test(t);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    if (!cmd) break;
    if (cmd === 'M' || cmd === 'm') {
      if (cur.length >= 2) subpaths.push(cur);
      const x = num();
      const y = num();
      cx = cmd === 'm' ? cx + x : x;
      cy = cmd === 'm' ? cy + y : y;
      sx = cx;
      sy = cy;
      cur = [{ x: cx, y: cy }];
      cmd = cmd === 'm' ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const x = num();
      const y = num();
      cx = cmd === 'l' ? cx + x : x;
      cy = cmd === 'l' ? cy + y : y;
      cur.push({ x: cx, y: cy });
    } else if (cmd === 'H' || cmd === 'h') {
      const x = num();
      cx = cmd === 'h' ? cx + x : x;
      cur.push({ x: cx, y: cy });
    } else if (cmd === 'V' || cmd === 'v') {
      const y = num();
      cy = cmd === 'v' ? cy + y : y;
      cur.push({ x: cx, y: cy });
    } else if (cmd === 'C' || cmd === 'c') {
      const rel = cmd === 'c';
      const x1 = (rel ? cx : 0) + num();
      const y1 = (rel ? cy : 0) + num();
      const x2 = (rel ? cx : 0) + num();
      const y2 = (rel ? cy : 0) + num();
      const x = (rel ? cx : 0) + num();
      const y = (rel ? cy : 0) + num();
      for (let s = 1; s <= 8; s++) {
        const t = s / 8;
        const mt = 1 - t;
        cur.push({
          x: mt * mt * mt * cx + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x,
          y: mt * mt * mt * cy + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y,
        });
      }
      cx = x;
      cy = y;
    } else if (cmd === 'Q' || cmd === 'q') {
      const rel = cmd === 'q';
      const x1 = (rel ? cx : 0) + num();
      const y1 = (rel ? cy : 0) + num();
      const x = (rel ? cx : 0) + num();
      const y = (rel ? cy : 0) + num();
      for (let s = 1; s <= 6; s++) {
        const t = s / 6;
        const mt = 1 - t;
        cur.push({
          x: mt * mt * cx + 2 * mt * t * x1 + t * t * x,
          y: mt * mt * cy + 2 * mt * t * y1 + t * t * y,
        });
      }
      cx = x;
      cy = y;
    } else if (cmd === 'Z' || cmd === 'z') {
      cur.push({ x: sx, y: sy });
      if (cur.length >= 2) subpaths.push(cur);
      cur = [];
      cx = sx;
      cy = sy;
      cmd = '';
    } else {
      i++;
    }
  }
  if (cur.length >= 2) subpaths.push(cur);
  return subpaths;
}

export function parseSvgToEntities(svgText: string): {
  entities: DxfEntity[];
  layers: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) throw new Error('ملف SVG غير صالح');

  const raw: DxfEntity[] = [];
  const layerSet = new Set<string>(['SVG_IMPORT']);

  const readColor = (el: Element): string | undefined => {
    const s = el.getAttribute('stroke');
    if (s && s !== 'none' && s !== 'transparent') return s;
    const style = el.getAttribute('style') || '';
    const m = style.match(/stroke\s*:\s*([^;]+)/i);
    if (m && m[1].trim() !== 'none') return m[1].trim();
    return undefined;
  };
  const readAttr = (el: Element, key: string, fallback = 0) => {
    const v = parseFloat(el.getAttribute(key) || '');
    return Number.isFinite(v) ? v : fallback;
  };
  const layerFor = (el: Element) => {
    const g = el.closest('g[id]');
    const l = g?.getAttribute('id')?.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') || 'SVG_IMPORT';
    layerSet.add(l);
    return l;
  };

  svgEl.querySelectorAll('line').forEach((el) => {
    raw.push({
      id: nextCadId('svg_l'),
      type: 'LINE',
      layer: layerFor(el),
      color: readColor(el),
      x1: readAttr(el, 'x1'),
      y1: -readAttr(el, 'y1'),
      x2: readAttr(el, 'x2'),
      y2: -readAttr(el, 'y2'),
    });
  });

  svgEl.querySelectorAll('rect').forEach((el) => {
    const x = readAttr(el, 'x');
    const y = -readAttr(el, 'y');
    const w = readAttr(el, 'width');
    const h = readAttr(el, 'height');
    if (w > 0 && h > 0) {
      raw.push({
        id: nextCadId('svg_r'),
        type: 'POLYLINE',
        layer: layerFor(el),
        color: readColor(el),
        closed: true,
        points: [
          { x, y },
          { x: x + w, y },
          { x: x + w, y: y - h },
          { x, y: y - h },
        ],
      });
    }
  });

  svgEl.querySelectorAll('circle').forEach((el) => {
    const r = Math.abs(readAttr(el, 'r'));
    if (r > 0) {
      raw.push({
        id: nextCadId('svg_c'),
        type: 'CIRCLE',
        layer: layerFor(el),
        color: readColor(el),
        cx: readAttr(el, 'cx'),
        cy: -readAttr(el, 'cy'),
        r,
      });
    }
  });

  svgEl.querySelectorAll('ellipse').forEach((el) => {
    const cx = readAttr(el, 'cx');
    const cy = -readAttr(el, 'cy');
    const rx = Math.abs(readAttr(el, 'rx'));
    const ry = Math.abs(readAttr(el, 'ry'));
    if (rx > 0 && ry > 0) {
      const pts: Array<{ x: number; y: number }> = [];
      for (let k = 0; k < 32; k++) {
        const a = (k / 32) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
      }
      raw.push({
        id: nextCadId('svg_e'),
        type: 'POLYLINE',
        layer: layerFor(el),
        color: readColor(el),
        closed: true,
        points: pts,
      });
    }
  });

  svgEl.querySelectorAll('polyline, polygon').forEach((el) => {
    const nums = (el.getAttribute('points') || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push({ x: parseFloat(nums[i]), y: -parseFloat(nums[i + 1]) });
    }
    if (pts.length >= 2) {
      raw.push({
        id: nextCadId('svg_pl'),
        type: 'POLYLINE',
        layer: layerFor(el),
        color: readColor(el),
        closed: el.tagName.toLowerCase() === 'polygon',
        points: pts,
      });
    }
  });

  svgEl.querySelectorAll('path').forEach((el) => {
    const d = el.getAttribute('d') || '';
    const subpaths = parseSvgPath(d);
    const layer = layerFor(el);
    const color = readColor(el);
    subpaths.forEach((sp) => {
      raw.push({
        id: nextCadId('svg_p'),
        type: 'POLYLINE',
        layer,
        color,
        closed: false,
        points: sp.map((p) => ({ x: p.x, y: -p.y })),
      });
    });
  });

  svgEl.querySelectorAll('text').forEach((el) => {
    const txt = el.textContent?.trim();
    if (!txt) return;
    raw.push({
      id: nextCadId('svg_t'),
      type: 'TEXT',
      layer: layerFor(el),
      color: el.getAttribute('fill') && el.getAttribute('fill') !== 'none' ? el.getAttribute('fill')! : undefined,
      x: readAttr(el, 'x'),
      y: -readAttr(el, 'y'),
      h: Math.max(2, readAttr(el, 'font-size', 12)),
      text: txt,
    });
  });

  // Normalize SVG pixel dimensions down to comfortable CAD meters (~30m max span)
  const b = computeFullBounds(raw, new Set(), null);
  const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const factor = span > 80 ? 30 / span : 1;
  const entities: DxfEntity[] =
    factor === 1
      ? raw
      : raw.map((e) => {
          if (e.type === 'LINE') return { ...e, x1: (e.x1 - b.minX) * factor, y1: (e.y1 - b.minY) * factor, x2: (e.x2 - b.minX) * factor, y2: (e.y2 - b.minY) * factor };
          if (e.type === 'CIRCLE') return { ...e, cx: (e.cx - b.minX) * factor, cy: (e.cy - b.minY) * factor, r: e.r * factor };
          if (e.type === 'ARC') return { ...e, cx: (e.cx - b.minX) * factor, cy: (e.cy - b.minY) * factor, r: e.r * factor };
          if (e.type === 'POLYLINE') return { ...e, points: e.points.map((p) => ({ x: (p.x - b.minX) * factor, y: (p.y - b.minY) * factor })) };
          if (e.type === 'POINT') return { ...e, x: (e.x - b.minX) * factor, y: (e.y - b.minY) * factor };
          return { ...e, x: (e.x - b.minX) * factor, y: (e.y - b.minY) * factor, h: Math.max(0.25, e.h * factor) };
        });

  return { entities, layers: Array.from(layerSet) };
}

export function parseSurveyTextToEntities(text: string): {
  entities: DxfEntity[];
  layers: string[];
  pointCount: number;
  shiftedNote: string;
} {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const parsed: Array<{ name: string; x: number; y: number; z?: number }> = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const cols = line.split(/[,\t;]+/).map((c) => c.trim()).filter(Boolean);
    if (cols.length < 2) continue;

    const firstNum = parseFloat(cols[0]);
    const secondNum = parseFloat(cols[1]);
    const thirdNum = parseFloat(cols[2] ?? '');

    if (!Number.isFinite(firstNum) && Number.isFinite(secondNum) && Number.isFinite(thirdNum)) {
      const z = cols[3] !== undefined && Number.isFinite(parseFloat(cols[3])) ? parseFloat(cols[3]) : undefined;
      parsed.push({ name: cols[0], x: secondNum, y: thirdNum, z });
    } else if (Number.isFinite(firstNum) && Number.isFinite(secondNum)) {
      // Detect PNEZ (integer ID, E, N, Z) vs E, N, Z
      if (cols.length >= 3 && Number.isFinite(thirdNum) && Math.abs(firstNum) < 10000 && (Math.abs(secondNum) > 10000 || Math.abs(thirdNum) > 10000)) {
        const z = cols[3] !== undefined && Number.isFinite(parseFloat(cols[3])) ? parseFloat(cols[3]) : undefined;
        parsed.push({ name: cols[0], x: secondNum, y: thirdNum, z });
      } else {
        const z = Number.isFinite(thirdNum) ? thirdNum : undefined;
        parsed.push({ name: `P${parsed.length + 1}`, x: firstNum, y: secondNum, z });
      }
    }
  }

  if (parsed.length === 0) throw new Error('لم يتم العثور على نقاط إحداثيات صالحة في الملف');

  const avgX = parsed.reduce((s, p) => s + p.x, 0) / parsed.length;
  const avgY = parsed.reduce((s, p) => s + p.y, 0) / parsed.length;
  const needShift = Math.abs(avgX) > 2000 || Math.abs(avgY) > 2000;
  const sx = needShift ? avgX : 0;
  const sy = needShift ? avgY : 0;

  const entities: DxfEntity[] = [];
  for (const p of parsed) {
    const px = p.x - sx;
    const py = p.y - sy;
    entities.push({ id: nextCadId('sp'), type: 'POINT', layer: 'SURVEY_PTS', x: px, y: py, z: p.z });
    const lbl = p.z !== undefined ? `${p.name} (${p.z.toFixed(2)})` : p.name;
    entities.push({ id: nextCadId('st'), type: 'TEXT', layer: 'SURVEY_LBL', x: px + 0.35, y: py + 0.35, h: 0.45, text: lbl });
  }

  return {
    entities,
    layers: ['SURVEY_PTS', 'SURVEY_LBL'],
    pointCount: parsed.length,
    shiftedNote: needShift ? ` (تم ترحيل الأصل من ${avgX.toFixed(0)}, ${avgY.toFixed(0)})` : '',
  };
}

export function parseProjectJson(text: string): CadProjectPayload {
  const data = JSON.parse(text) as Partial<CadProjectPayload>;
  if (!Array.isArray(data.entities)) {
    throw new Error('ملف المشروع JSON لا يحتوي على عناصر رسم صالحة');
  }
  return {
    format: 'ALAA_AI_CAD_PROJECT_V1',
    fileName: data.fileName || 'project.dxf',
    savedAt: data.savedAt || new Date().toISOString(),
    layers: Array.isArray(data.layers) && data.layers.length > 0 ? data.layers : ['0', 'WALLS'],
    layerColors: data.layerColors || {},
    entities: data.entities,
    customBlocks: data.customBlocks || {},
    underlay: data.underlay ?? null,
  };
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportEntitiesToSvg(
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  layerColors: Record<string, string>,
  underlay: UnderlaySheet | null,
  darkBg = false,
  pointStyle: PointStyleConfig = DEFAULT_POINT_STYLE
): string {
  const b = computeFullBounds(entities, hiddenLayers, underlay);
  const wWorld = Math.max(1e-9, b.maxX - b.minX);
  const hWorld = Math.max(1e-9, b.maxY - b.minY);
  const scale = 1400 / Math.max(wWorld, hWorld);
  const svgW = Math.max(200, Math.round(wWorld * scale));
  const svgH = Math.max(200, Math.round(hWorld * scale));
  const sx = (x: number) => ((x - b.minX) * scale).toFixed(2);
  const sy = (y: number) => ((b.maxY - y) * scale).toFixed(2);

  const hasModel = entities.some((e) => !e.isPaperSpace && !e.isConstruction && !hiddenLayers.has(e.layer));
  const bg = darkBg ? '#10141c' : '#ffffff';
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">`,
    `<rect width="100%" height="100%" fill="${bg}"/>`,
  ];

  if (underlay && underlay.visible) {
    const ux = (underlay.x - underlay.worldWidth / 2 - b.minX) * scale;
    const uy = (b.maxY - (underlay.y + underlay.worldHeight / 2)) * scale;
    const uw = underlay.worldWidth * scale;
    const uh = underlay.worldHeight * scale;
    parts.push(
      `<image href="${underlay.dataUrl}" x="${ux.toFixed(2)}" y="${uy.toFixed(2)}" width="${uw.toFixed(2)}" height="${uh.toFixed(2)}" opacity="${underlay.opacity.toFixed(2)}"/>`
    );
  }

  for (const e of entities) {
    if (hiddenLayers.has(e.layer)) continue;
    if (hasModel && e.isPaperSpace) continue;
    const rawColor = e.color || layerColors[e.layer] || '#ffffff';
    const color = adaptInkForBackground(rawColor, darkBg);
    const lwPx = lineweightToPx(e.lineweight);
    const sw = (lwPx ?? 1.1).toFixed(2);
    const dash = resolveLineDash(e.linetype, 1);
    const dashAttr = dash.length > 0 ? ` stroke-dasharray="${dash.join(' ')}"` : '';

    if (e.type === 'LINE') {
      parts.push(`<line x1="${sx(e.x1)}" y1="${sy(e.y1)}" x2="${sx(e.x2)}" y2="${sy(e.y2)}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}/>`);
    } else if (e.type === 'CIRCLE') {
      parts.push(`<circle cx="${sx(e.cx)}" cy="${sy(e.cy)}" r="${Math.max(0.2, e.r * scale).toFixed(2)}" fill="none" stroke="${color}" stroke-width="${sw}"${dashAttr}/>`);
    } else if (e.type === 'ARC') {
      const a1 = (e.startAngle * Math.PI) / 180;
      const a2 = (e.endAngle * Math.PI) / 180;
      const x1 = sx(e.cx + Math.cos(a1) * e.r);
      const y1 = sy(e.cy + Math.sin(a1) * e.r);
      const x2 = sx(e.cx + Math.cos(a2) * e.r);
      const y2 = sy(e.cy + Math.sin(a2) * e.r);
      const sweep = ((e.endAngle - e.startAngle) % 360 + 360) % 360 > 180 ? 1 : 0;
      const rPx = Math.max(0.2, e.r * scale).toFixed(2);
      parts.push(`<path d="M ${x1} ${y1} A ${rPx} ${rPx} 0 ${sweep} 0 ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${sw}"${dashAttr}/>`);
    } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
      const hasFill = Boolean(e.fillColor);
      const fillHex = hasFill ? adaptInkForBackground(e.fillColor, darkBg) : 'none';
      const fillOp = hasFill ? ` fill-opacity="${(e.fillOpacity ?? 0.85).toFixed(2)}"` : '';
      const strokeAttr = e.stroke === false ? 'stroke="none"' : `stroke="${color}" stroke-width="${sw}"${dashAttr}`;
      if (e.holes && e.holes.length > 0) {
        const sub = [e.points, ...e.holes].map((loop) =>
          `M ${loop.map((p) => `${sx(p.x)} ${sy(p.y)}`).join(' L ')} Z`
        ).join(' ');
        parts.push(`<path d="${sub}" fill="${fillHex}" fill-rule="evenodd"${fillOp} ${strokeAttr}/>`);
      } else {
        const ptsStr = e.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
        const tag = e.closed ? 'polygon' : 'polyline';
        parts.push(`<${tag} points="${ptsStr}" fill="${fillHex}"${fillOp} ${strokeAttr}/>`);
      }
    } else if (e.type === 'POINT') {
      const px = parseFloat(sx(e.x));
      const py = parseFloat(sy(e.y));
      const rPx = computePointRadiusPx(pointStyle, svgH, scale);
      const ptSvg = cadPointToSvg(px, py, rPx, pointStyle.pdmode, color);
      if (ptSvg) parts.push(ptSvg);
    } else if (e.type === 'TEXT' && e.text) {
      const fs = Math.max(2, e.h * scale);
      const tx0 = sx(e.x);
      const ty0 = sy(e.y);
      const anchor = e.hAlign === 'center' ? 'middle' : e.hAlign === 'right' ? 'end' : 'start';
      const base = e.vAlign === 'middle' ? 'central' : e.vAlign === 'top' ? 'hanging' : 'alphabetic';
      const rotAttr = e.rotation ? ` transform="rotate(${(-e.rotation).toFixed(2)} ${tx0} ${ty0})"` : '';
      const lines = e.text.split('\n');
      if (lines.length === 1) {
        parts.push(`<text x="${tx0}" y="${ty0}" fill="${color}" font-family="Cairo, IBM Plex Mono, sans-serif" font-size="${fs.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="${base}"${rotAttr}>${escapeXml(lines[0])}</text>`);
      } else {
        const lh = (fs * 1.25).toFixed(2);
        const tspans = lines.map((ln, idx) => `<tspan x="${tx0}" dy="${idx === 0 ? '0' : lh}">${escapeXml(ln)}</tspan>`).join('');
        parts.push(`<text x="${tx0}" y="${ty0}" fill="${color}" font-family="Cairo, IBM Plex Mono, sans-serif" font-size="${fs.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="${base}"${rotAttr}>${tspans}</text>`);
      }
    }
  }

  parts.push(`</svg>`);
  return parts.join('\n');
}

export async function renderDrawingToCanvas(
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  layerColors: Record<string, string>,
  underlay: UnderlaySheet | null,
  opts: { darkBg?: boolean; maxWidth?: number; title?: string; pointStyle?: PointStyleConfig } = {}
): Promise<HTMLCanvasElement> {
  const darkBg = opts.darkBg ?? true;
  const maxW = opts.maxWidth ?? 2200;
  const pointStyle = opts.pointStyle ?? DEFAULT_POINT_STYLE;
  const b = computeFullBounds(entities, hiddenLayers, underlay);
  const wWorld = Math.max(1e-9, b.maxX - b.minX);
  const hWorld = Math.max(1e-9, b.maxY - b.minY);
  const scale = maxW / Math.max(wWorld, hWorld);
  const cw = Math.max(600, Math.round(wWorld * scale));
  const ch = Math.max(450, Math.round(hWorld * scale));

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر إنشاء صورة التصدير');

  ctx.fillStyle = darkBg ? '#10141c' : '#ffffff';
  ctx.fillRect(0, 0, cw, ch);

  const tx = (x: number) => (x - b.minX) * (cw / wWorld);
  const ty = (y: number) => (b.maxY - y) * (ch / hWorld);
  const sPx = cw / wWorld;
  const hasModel = entities.some((e) => !e.isPaperSpace && !e.isConstruction && !hiddenLayers.has(e.layer));

  if (underlay && underlay.visible) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = underlay.dataUrl;
      });
      ctx.save();
      ctx.globalAlpha = underlay.opacity;
      const ux = tx(underlay.x - underlay.worldWidth / 2);
      const uy = ty(underlay.y + underlay.worldHeight / 2);
      ctx.drawImage(img, ux, uy, underlay.worldWidth * sPx, underlay.worldHeight * sPx);
      ctx.restore();
    } catch {
      /* ignore underlay draw error */
    }
  }

  for (const e of entities) {
    if (hiddenLayers.has(e.layer)) continue;
    if (hasModel && e.isPaperSpace) continue;
    const rawColor = e.color || layerColors[e.layer] || '#ffffff';
    const color = adaptInkForBackground(rawColor, darkBg);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineweightToPx(e.lineweight) ?? 1.25;
    ctx.setLineDash(resolveLineDash(e.linetype, 1.2));

    if (e.type === 'LINE') {
      ctx.beginPath();
      ctx.moveTo(tx(e.x1), ty(e.y1));
      ctx.lineTo(tx(e.x2), ty(e.y2));
      ctx.stroke();
    } else if (e.type === 'CIRCLE') {
      ctx.beginPath();
      ctx.arc(tx(e.cx), ty(e.cy), Math.max(0.25, e.r * sPx), 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.type === 'ARC') {
      ctx.beginPath();
      ctx.arc(
        tx(e.cx),
        ty(e.cy),
        Math.max(0.25, e.r * sPx),
        (-e.endAngle * Math.PI) / 180,
        (-e.startAngle * Math.PI) / 180
      );
      ctx.stroke();
    } else if (e.type === 'POLYLINE' && e.points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(tx(e.points[0].x), ty(e.points[0].y));
      for (let i = 1; i < e.points.length; i++) ctx.lineTo(tx(e.points[i].x), ty(e.points[i].y));
      if (e.closed) ctx.closePath();
      if (e.holes && e.holes.length > 0) {
        for (const hole of e.holes) {
          if (hole.length < 3) continue;
          ctx.moveTo(tx(hole[0].x), ty(hole[0].y));
          for (let i = 1; i < hole.length; i++) ctx.lineTo(tx(hole[i].x), ty(hole[i].y));
          ctx.closePath();
        }
      }
      if (e.fillColor) {
        ctx.save();
        ctx.globalAlpha = e.fillOpacity ?? 0.85;
        ctx.fillStyle = adaptInkForBackground(e.fillColor, darkBg);
        ctx.fill(e.holes && e.holes.length > 0 ? 'evenodd' : 'nonzero');
        ctx.restore();
      }
      if (e.stroke !== false) ctx.stroke();
    } else if (e.type === 'POINT') {
      ctx.setLineDash([]);
      const rPx = computePointRadiusPx(pointStyle, ch, sPx);
      drawCadPointOnCanvas(ctx, tx(e.x), ty(e.y), rPx, pointStyle.pdmode);
    } else if (e.type === 'TEXT' && e.text) {
      const fs = e.h * sPx;
      if (fs >= 1.5) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.translate(tx(e.x), ty(e.y));
        if (e.rotation) ctx.rotate((-e.rotation * Math.PI) / 180);
        ctx.font = `600 ${Math.min(180, fs)}px "Cairo", "IBM Plex Mono", sans-serif`;
        ctx.textAlign = e.hAlign === 'center' ? 'center' : e.hAlign === 'right' ? 'right' : 'left';
        ctx.textBaseline = e.vAlign === 'middle' ? 'middle' : e.vAlign === 'top' ? 'top' : e.vAlign === 'bottom' ? 'bottom' : 'alphabetic';
        const lines = e.text.split('\n');
        const lh = fs * 1.25;
        for (let i = 0; i < lines.length; i++) {
          ctx.fillText(lines[i], 0, i * lh);
        }
        ctx.restore();
      }
    }
  }
  ctx.setLineDash([]);

  // Subtle CAD border & footer stamp when requested
  if (opts.title) {
    ctx.strokeStyle = darkBg ? 'rgba(226,184,89,0.55)' : '#111827';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, cw - 24, ch - 24);
    ctx.fillStyle = darkBg ? 'rgba(12,15,22,0.82)' : 'rgba(248,250,252,0.92)';
    ctx.fillRect(cw - 310, ch - 52, 294, 36);
    ctx.strokeRect(cw - 310, ch - 52, 294, 36);
    ctx.fillStyle = darkBg ? '#f3d78a' : '#111827';
    ctx.font = '700 13px "IBM Plex Mono", "Cairo", sans-serif';
    ctx.fillText(`${opts.title.slice(0, 22)}  |  ${new Date().toISOString().slice(0, 10)}`, cw - 298, ch - 29);
  }

  return canvas;
}

export async function renderDrawingToBlob(
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  layerColors: Record<string, string>,
  underlay: UnderlaySheet | null,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  opts: { darkBg?: boolean; title?: string; pointStyle?: PointStyleConfig } = {}
): Promise<Blob> {
  const canvas = await renderDrawingToCanvas(entities, hiddenLayers, layerColors, underlay, {
    darkBg: opts.darkBg ?? (mime === 'image/png'),
    maxWidth: 2200,
    title: opts.title,
    pointStyle: opts.pointStyle,
  });
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('تعذر توليد ملف الصورة'))),
      mime,
      mime === 'image/png' ? undefined : 0.92
    );
  });
}

export async function exportDrawingToPdfBlob(
  entities: DxfEntity[],
  hiddenLayers: Set<string>,
  layerColors: Record<string, string>,
  underlay: UnderlaySheet | null,
  fileName: string,
  darkBg = false,
  pointStyle: PointStyleConfig = DEFAULT_POINT_STYLE
): Promise<Blob> {
  const canvas = await renderDrawingToCanvas(entities, hiddenLayers, layerColors, underlay, {
    darkBg,
    maxWidth: 2400,
    title: fileName,
    pointStyle,
  });
  const isLandscape = canvas.width >= canvas.height;
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 8;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2 - 12;
  const ratio = Math.min(availW / canvas.width, availH / canvas.height);
  const drawW = canvas.width * ratio;
  const drawH = canvas.height * ratio;
  const offsetX = (pageW - drawW) / 2;
  const offsetY = margin;

  doc.setDrawColor(160, 125, 45);
  doc.setLineWidth(0.5);
  doc.rect(margin - 2, margin - 2, pageW - (margin - 2) * 2, pageH - (margin - 2) * 2);

  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  doc.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH);

  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.text(
    `Alaa AI AutoCAD Studio  |  File: ${fileName}  |  Objects: ${entities.length}  |  Date: ${new Date().toISOString().slice(0, 10)}`,
    margin,
    pageH - margin - 2
  );

  return doc.output('blob');
}

export function exportCoordsTable(entities: DxfEntity[], sep = ','): string {
  const rows = [`Name${sep}Easting_X${sep}Northing_Y${sep}Z${sep}Layer`];
  let idx = 1;
  for (const e of entities) {
    if (e.type === 'POINT') {
      rows.push(`P${idx++}${sep}${e.x.toFixed(3)}${sep}${e.y.toFixed(3)}${sep}${(e.z ?? 0).toFixed(3)}${sep}${e.layer}`);
    } else if (e.type === 'LINE') {
      rows.push(`L${idx}A${sep}${e.x1.toFixed(3)}${sep}${e.y1.toFixed(3)}${sep}0.000${sep}${e.layer}`);
      rows.push(`L${idx++}B${sep}${e.x2.toFixed(3)}${sep}${e.y2.toFixed(3)}${sep}0.000${sep}${e.layer}`);
    } else if (e.type === 'POLYLINE') {
      e.points.forEach((p, k) => {
        rows.push(`PL${idx}_${k + 1}${sep}${p.x.toFixed(3)}${sep}${p.y.toFixed(3)}${sep}0.000${sep}${e.layer}`);
      });
      idx++;
    }
  }
  return rows.join('\n');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function shareBlobOnPhone(
  blob: Blob,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title, files: [file] });
      return 'shared';
    }
  } catch {
    /* user cancelled or unsupported — fall back to download */
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
