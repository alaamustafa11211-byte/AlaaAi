export interface PointStyleConfig {
  pdmode: number;
  pdsize: number;
  relative: boolean; // true = % of screen height, false = absolute world units (m)
}

export const DEFAULT_POINT_STYLE: PointStyleConfig = {
  pdmode: 3, // AutoCAD Cross (×) default for crisp survey visibility
  pdsize: 3, // 3% relative to screen height
  relative: true,
};

export interface PtypeOption {
  pdmode: number;
  label: string;
}

export const PTYPE_OPTIONS: PtypeOption[] = [
  { pdmode: 0, label: 'نقطة (Dot)' },
  { pdmode: 1, label: 'مخفي (None)' },
  { pdmode: 2, label: 'زائد (+)' },
  { pdmode: 3, label: 'ضرب (×)' },
  { pdmode: 4, label: 'شرطة (|)' },
  { pdmode: 32, label: 'دائرة (○)' },
  { pdmode: 34, label: 'دائرة + زائد (⊕)' },
  { pdmode: 35, label: 'دائرة + ضرب (⊗)' },
  { pdmode: 64, label: 'مربع (□)' },
  { pdmode: 66, label: 'مربع + زائد' },
  { pdmode: 67, label: 'مربع + ضرب' },
  { pdmode: 96, label: 'دائرة + مربع' },
  { pdmode: 98, label: 'دائرة + مربع + زائد' },
  { pdmode: 99, label: 'دائرة + مربع + ضرب' },
];

export function computePointRadiusPx(
  style: PointStyleConfig,
  viewportHeightPx: number,
  viewScale: number
): number {
  const safeSize = Math.max(0.05, Math.abs(style.pdsize || 2));
  if (style.relative) {
    return Math.max(3, Math.min(48, (viewportHeightPx * safeSize) / 200));
  }
  return Math.max(2, Math.min(80, (safeSize * viewScale) / 2));
}

export function drawCadPointOnCanvas(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  r: number,
  pdmode: number
): void {
  const base = pdmode & 0x0f; // 0 dot, 1 none, 2 plus, 3 cross, 4 tick
  const hasCircle = (pdmode & 32) !== 0;
  const hasSquare = (pdmode & 64) !== 0;

  if (base === 1 && !hasCircle && !hasSquare) return;

  ctx.beginPath();
  if (hasCircle) {
    ctx.moveTo(px + r, py);
    ctx.arc(px, py, r, 0, Math.PI * 2);
  }
  if (hasSquare) {
    ctx.rect(px - r, py - r, r * 2, r * 2);
  }

  const arm = r * (hasCircle || hasSquare ? 1.35 : 1);
  if (base === 2) {
    ctx.moveTo(px - arm, py);
    ctx.lineTo(px + arm, py);
    ctx.moveTo(px, py - arm);
    ctx.lineTo(px, py + arm);
  } else if (base === 3) {
    const d = arm * 0.72;
    ctx.moveTo(px - d, py - d);
    ctx.lineTo(px + d, py + d);
    ctx.moveTo(px + d, py - d);
    ctx.lineTo(px - d, py + d);
  } else if (base === 4) {
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - arm);
  }
  ctx.stroke();

  if (base === 0) {
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.8, Math.min(4, r * 0.28)), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function cadPointToSvg(
  px: number,
  py: number,
  r: number,
  pdmode: number,
  color: string
): string {
  const base = pdmode & 0x0f;
  const hasCircle = (pdmode & 32) !== 0;
  const hasSquare = (pdmode & 64) !== 0;
  if (base === 1 && !hasCircle && !hasSquare) return '';
  const parts: string[] = [];
  const f = (n: number) => n.toFixed(2);
  if (hasCircle) {
    parts.push(`<circle cx="${f(px)}" cy="${f(py)}" r="${f(r)}" fill="none" stroke="${color}" stroke-width="1.2"/>`);
  }
  if (hasSquare) {
    parts.push(`<rect x="${f(px - r)}" y="${f(py - r)}" width="${f(r * 2)}" height="${f(r * 2)}" fill="none" stroke="${color}" stroke-width="1.2"/>`);
  }
  const arm = r * (hasCircle || hasSquare ? 1.35 : 1);
  if (base === 2) {
    parts.push(`<line x1="${f(px - arm)}" y1="${f(py)}" x2="${f(px + arm)}" y2="${f(py)}" stroke="${color}" stroke-width="1.2"/>`);
    parts.push(`<line x1="${f(px)}" y1="${f(py - arm)}" x2="${f(px)}" y2="${f(py + arm)}" stroke="${color}" stroke-width="1.2"/>`);
  } else if (base === 3) {
    const d = arm * 0.72;
    parts.push(`<line x1="${f(px - d)}" y1="${f(py - d)}" x2="${f(px + d)}" y2="${f(py + d)}" stroke="${color}" stroke-width="1.2"/>`);
    parts.push(`<line x1="${f(px + d)}" y1="${f(py - d)}" x2="${f(px - d)}" y2="${f(py + d)}" stroke="${color}" stroke-width="1.2"/>`);
  } else if (base === 4) {
    parts.push(`<line x1="${f(px)}" y1="${f(py)}" x2="${f(px)}" y2="${f(py - arm)}" stroke="${color}" stroke-width="1.2"/>`);
  } else if (base === 0) {
    parts.push(`<circle cx="${f(px)}" cy="${f(py)}" r="${f(Math.max(1.8, r * 0.25))}" fill="${color}"/>`);
  }
  return parts.join('');
}
