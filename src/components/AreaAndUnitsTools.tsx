import React, { useMemo, useState } from 'react';
import { Save, Share2, Pencil, ArrowLeftRight, Copy, Plus, Trash2 } from 'lucide-react';
import { SavedRecord } from '../types';
import { formatNumber, shareOrCopy } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

type AreaShape = 'rect' | 'triangle' | 'trapezoid' | 'circle' | 'polygon';

export function AreaCalculatorScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [shape, setShape] = useState<AreaShape>('rect');
  const [length, setLength] = useState('10');
  const [width, setWidth] = useState('5');
  const [base, setBase] = useState('12');
  const [height, setHeight] = useState('8');
  const [topBase, setTopBase] = useState('6');
  const [radius, setRadius] = useState('4');
  const [polyPoints, setPolyPoints] = useState([
    { x: '0', y: '0' },
    { x: '12', y: '0' },
    { x: '14', y: '8' },
    { x: '2', y: '9' },
  ]);

  const result = useMemo(() => {
    const n = (v: string) => Math.max(0, parseFloat(v) || 0);
    if (shape === 'rect') {
      const L = n(length);
      const W = n(width);
      return { area: L * W, perimeter: 2 * (L + W), label: `مستطيل (${L} × ${W} م)` };
    }
    if (shape === 'triangle') {
      const B = n(base);
      const H = n(height);
      const hyp = Math.hypot(B / 2, H);
      return { area: 0.5 * B * H, perimeter: B + 2 * hyp, label: `مثلث (قاعدة ${B} × ارتفاع ${H} م)` };
    }
    if (shape === 'trapezoid') {
      const B1 = n(base);
      const B2 = n(topBase);
      const H = n(height);
      const side = Math.hypot((B1 - B2) / 2, H);
      return {
        area: ((B1 + B2) / 2) * H,
        perimeter: B1 + B2 + 2 * side,
        label: `شبه منحرف (${B1} / ${B2} × ${H} م)`,
      };
    }
    if (shape === 'circle') {
      const R = n(radius);
      return { area: Math.PI * R * R, perimeter: 2 * Math.PI * R, label: `دائرة (نصف القطر ${R} م)` };
    }
    // Shoelace formula
    const pts = polyPoints.map((p) => ({ x: parseFloat(p.x) || 0, y: parseFloat(p.y) || 0 }));
    if (pts.length < 3) return { area: 0, perimeter: 0, label: 'مضلع غير مكتمل' };
    let sum = 0;
    let perim = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      sum += a.x * b.y - b.x * a.y;
      perim += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return { area: Math.abs(sum) / 2, perimeter: perim, label: `مضلع (${pts.length} نقاط)` };
  }, [shape, length, width, base, height, topBase, radius, polyPoints]);

  // Arab land surveying conversions: 1 Feddan = 4200.83 m², 1 Qirat = 175.03 m², 1 Sahm = 7.29 m²
  const feddanTotal = result.area / 4200.833;
  const feddan = Math.floor(feddanTotal);
  const qiratTotal = (feddanTotal - feddan) * 24;
  const qirat = Math.floor(qiratTotal);
  const sahm = (qiratTotal - qirat) * 24;

  const handleSave = () => {
    onSaveRecord({
      type: 'area',
      title: `حساب مساحة - ${result.label}`,
      summary: `${formatNumber(result.area)} م²`,
      details: `المحيط: ${formatNumber(result.perimeter)} م | ${feddan} فدان · ${qirat} قيراط · ${formatNumber(sahm, 1)} سهم`,
      data: { area: Number(result.area.toFixed(2)), perimeter: Number(result.perimeter.toFixed(2)) },
    });
    onToast('تم حفظ نتيجة المساحة في ملفاتي.', 'success');
  };

  const handleShare = async () => {
    const text = `تقرير حساب مساحة - العبقري العربي علاء AI\nالشكل: ${result.label}\nالمساحة: ${formatNumber(result.area)} م²\nالمحيط: ${formatNumber(result.perimeter)} م\nبالوحدات الزراعية: ${feddan} فدان - ${qirat} قيراط - ${formatNumber(sahm, 1)} سهم`;
    const r = await shareOrCopy('حساب مساحة', text);
    if (r === 'copied') onToast('تم نسخ نتيجة المساحة إلى الحافظة.', 'success');
    else if (r === 'shared') onToast('تمت المشاركة بنجاح.', 'success');
  };

  const shapeTabs: Array<{ id: AreaShape; label: string }> = [
    { id: 'rect', label: 'مستطيل' },
    { id: 'triangle', label: 'مثلث' },
    { id: 'trapezoid', label: 'شبه منحرف' },
    { id: 'circle', label: 'دائرة' },
    { id: 'polygon', label: 'مضلع' },
  ];

  // Dynamic blueprint SVG diagram
  const renderBlueprint = () => {
    const L = Math.max(0.1, parseFloat(length) || 10);
    const W = Math.max(0.1, parseFloat(width) || 5);
    const B = Math.max(0.1, parseFloat(base) || 12);
    const B2 = Math.max(0.1, parseFloat(topBase) || 6);
    const H = Math.max(0.1, parseFloat(height) || 8);
    const R = Math.max(0.1, parseFloat(radius) || 4);

    if (shape === 'rect') {
      return (
        <svg viewBox="0 0 380 190" className="w-full h-44 sm:h-52">
          <defs>
            <pattern id="gridGold" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(226,184,89,0.08)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="380" height="190" fill="url(#gridGold)" rx="12" />
          {/* Top dimension line */}
          <line x1="90" y1="30" x2="290" y2="30" stroke="#e2b859" strokeWidth="1.3" />
          <line x1="90" y1="22" x2="90" y2="48" stroke="#e2b859" strokeWidth="1.1" />
          <line x1="290" y1="22" x2="290" y2="48" stroke="#e2b859" strokeWidth="1.1" />
          <text x="190" y="21" textAnchor="middle" fill="#bfb191" fontSize="11" fontFamily="Tajawal">
            الطول (م)
          </text>
          <text x="190" y="45" textAnchor="middle" fill="#fae8b2" fontSize="13" fontFamily="IBM Plex Mono" fontWeight="600">
            {formatNumber(L)}
          </text>
          {/* Left dimension line */}
          <line x1="65" y1="54" x2="65" y2="156" stroke="#e2b859" strokeWidth="1.3" />
          <line x1="57" y1="54" x2="84" y2="54" stroke="#e2b859" strokeWidth="1.1" />
          <line x1="57" y1="156" x2="84" y2="156" stroke="#e2b859" strokeWidth="1.1" />
          <text x="34" y="100" textAnchor="middle" fill="#bfb191" fontSize="10" fontFamily="Tajawal">
            العرض (م)
          </text>
          <text x="34" y="117" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="600">
            {formatNumber(W)}
          </text>
          {/* Main shape */}
          <rect
            x="90"
            y="54"
            width="200"
            height="102"
            fill="rgba(226,184,89,0.08)"
            stroke="#e2b859"
            strokeWidth="2.5"
          />
          <text x="190" y="110" textAnchor="middle" fill="#f3d78a" fontSize="16" fontFamily="IBM Plex Mono" fontWeight="600">
            {formatNumber(result.area)} m²
          </text>
        </svg>
      );
    }

    if (shape === 'triangle') {
      return (
        <svg viewBox="0 0 380 190" className="w-full h-44 sm:h-52">
          <polygon points="190,34 80,154 300,154" fill="rgba(226,184,89,0.08)" stroke="#e2b859" strokeWidth="2.5" />
          <line x1="190" y1="34" x2="190" y2="154" stroke="#f3d78a" strokeWidth="1.3" strokeDasharray="5 4" />
          <text x="206" y="98" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
            H = {formatNumber(H)}
          </text>
          <text x="190" y="176" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
            B = {formatNumber(B)} م
          </text>
        </svg>
      );
    }

    if (shape === 'trapezoid') {
      return (
        <svg viewBox="0 0 380 190" className="w-full h-44 sm:h-52">
          <polygon points="120,42 260,42 310,150 70,150" fill="rgba(226,184,89,0.08)" stroke="#e2b859" strokeWidth="2.5" />
          <line x1="190" y1="42" x2="190" y2="150" stroke="#f3d78a" strokeWidth="1.3" strokeDasharray="5 4" />
          <text x="190" y="30" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
            B2 = {formatNumber(B2)} م
          </text>
          <text x="190" y="172" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
            B1 = {formatNumber(B)} م
          </text>
          <text x="202" y="100" fill="#f3d78a" fontSize="12" fontFamily="IBM Plex Mono">
            H = {formatNumber(H)}
          </text>
        </svg>
      );
    }

    if (shape === 'circle') {
      return (
        <svg viewBox="0 0 380 190" className="w-full h-44 sm:h-52">
          <circle cx="190" cy="96" r="64" fill="rgba(226,184,89,0.08)" stroke="#e2b859" strokeWidth="2.5" />
          <line x1="190" y1="96" x2="254" y2="96" stroke="#fae8b2" strokeWidth="2" />
          <circle cx="190" cy="96" r="3.5" fill="#fae8b2" />
          <text x="222" y="88" textAnchor="middle" fill="#fae8b2" fontSize="12" fontFamily="IBM Plex Mono">
            r = {formatNumber(R)}
          </text>
        </svg>
      );
    }

    const pts = polyPoints.map((p) => ({ x: parseFloat(p.x) || 0, y: parseFloat(p.y) || 0 }));
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scale = Math.min(250 / spanX, 118 / spanY);
    const mapX = (x: number) => 65 + (x - minX) * scale + (250 - spanX * scale) / 2;
    const mapY = (y: number) => 154 - (y - minY) * scale - (118 - spanY * scale) / 2;
    const screenPts = pts.map((p) => ({ sx: mapX(p.x), sy: mapY(p.y) }));
    const cx = screenPts.reduce((s, p) => s + p.sx, 0) / Math.max(1, screenPts.length);
    const cy = screenPts.reduce((s, p) => s + p.sy, 0) / Math.max(1, screenPts.length);
    const str = screenPts.map((p) => `${p.sx},${p.sy}`).join(' ');

    return (
      <svg viewBox="0 0 380 190" className="w-full h-44 sm:h-52">
        <polygon points={str} fill="rgba(226,184,89,0.12)" stroke="#e2b859" strokeWidth="2.4" strokeLinejoin="round" />
        {screenPts.map((p, i) => {
          const dx = p.sx - cx;
          const dy = p.sy - cy;
          const len = Math.hypot(dx, dy) || 1;
          const lx = Math.max(18, Math.min(362, p.sx + (dx / len) * 14));
          const ly = Math.max(16, Math.min(180, p.sy + (dy / len) * 14));
          return (
            <g key={i}>
              <circle cx={p.sx} cy={p.sy} r="4" fill="#fae8b2" stroke="#120f09" strokeWidth="1" />
              <text
                x={lx}
                y={ly + 3.5}
                textAnchor="middle"
                fill="#f3d78a"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="IBM Plex Mono"
              >
                P{i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title="حساب مساحة"
        subtitle="حساب مساحات الأراضي والمسطحات مع رسم هندسي تفاعلي"
        onBack={onBack}
        action={
          <div className="w-11 h-11 rounded-xl bg-[#15120c] border border-[#e2b859]/30 flex items-center justify-center text-[#e2b859]">
            <Pencil className="w-5 h-5" />
          </div>
        }
      />

      {/* Shape selector segmented bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {shapeTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setShape(t.id)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-display font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              shape === t.id
                ? 'gold-btn'
                : 'bg-[#120f09] border border-[#e2b859]/25 text-[#ece1c6] hover:border-[#e2b859]/55'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Live SVG Blueprint */}
      <div className="gold-card rounded-2xl p-3 sm:p-4">{renderBlueprint()}</div>

      {/* Inputs */}
      <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-4">
        <p className="text-xs text-[#cbb88c] leading-relaxed">
          {shape === 'polygon'
            ? 'اكتب إحداثيات كل ركن بالترتيب حوالين الأرض — المساحة والرسمة هيتحسبوا لوحدهم تحت.'
            : 'اكتب الأرقام والنتيجة هتطلعلك فوراً تحت بالمتر المربع والفدان والقيراط والسهم.'}
        </p>
        {shape === 'rect' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">الطول (م)</span>
              <input
                type="number"
                step="any"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">العرض (م)</span>
              <input
                type="number"
                step="any"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
          </div>
        )}

        {shape === 'triangle' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">طول القاعدة (م)</span>
              <input
                type="number"
                step="any"
                value={base}
                onChange={(e) => setBase(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">الارتفاع (م)</span>
              <input
                type="number"
                step="any"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
          </div>
        )}

        {shape === 'trapezoid' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">القاعدة السفلية (م)</span>
              <input
                type="number"
                step="any"
                value={base}
                onChange={(e) => setBase(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">القاعدة العلوية (م)</span>
              <input
                type="number"
                step="any"
                value={topBase}
                onChange={(e) => setTopBase(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">الارتفاع (م)</span>
              <input
                type="number"
                step="any"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
              />
            </label>
          </div>
        )}

        {shape === 'circle' && (
          <label className="block">
            <span className="text-sm text-[#bfb191] block mb-1.5">نصف القطر (م)</span>
            <input
              type="number"
              step="any"
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              dir="ltr"
              className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono text-lg tabular-nums"
            />
          </label>
        )}

        {shape === 'polygon' && (
          <div className="space-y-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm text-[#bfb191]">إحداثيات النقاط (X, Y بالمتر)</span>
              <button
                type="button"
                onClick={() => setPolyPoints((p) => [...p, { x: '0', y: '0' }])}
                className="gold-outline-btn min-h-[38px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة نقطة</span>
              </button>
            </div>
            <div className="grid grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)_40px] gap-2 items-center text-[11px] font-display font-semibold text-[#cbb88c] px-0.5">
              <span className="text-center">#</span>
              <span className="text-center">الشرق X</span>
              <span className="text-center">الشمال Y</span>
              <span />
            </div>
            {polyPoints.map((pt, idx) => (
              <div key={idx} className="grid grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)_40px] gap-2 items-center w-full min-w-0">
                <span className="text-xs font-mono text-[#e2b859] text-center font-semibold">P{idx + 1}</span>
                <input
                  type="number"
                  step="any"
                  value={pt.x}
                  placeholder="X"
                  dir="ltr"
                  onChange={(e) =>
                    setPolyPoints((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, x: e.target.value } : item))
                    )
                  }
                  className="surface-input w-full min-w-0 min-h-[42px] rounded-lg px-2.5 font-mono text-sm tabular-nums"
                />
                <input
                  type="number"
                  step="any"
                  value={pt.y}
                  placeholder="Y"
                  dir="ltr"
                  onChange={(e) =>
                    setPolyPoints((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, y: e.target.value } : item))
                    )
                  }
                  className="surface-input w-full min-w-0 min-h-[42px] rounded-lg px-2.5 font-mono text-sm tabular-nums"
                />
                <button
                  type="button"
                  disabled={polyPoints.length <= 3}
                  onClick={() => setPolyPoints((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-full min-h-[42px] rounded-lg border border-[#e2b859]/20 text-[#bfb191] hover:text-red-400 hover:border-red-400/40 disabled:opacity-30 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="حذف نقطة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Result panel */}
      <div className="gold-card rounded-2xl p-6 text-center space-y-4">
        <p className="font-display font-semibold text-sm text-[#e2b859]">النتيجة</p>
        <div className="inline-block px-8 py-4 rounded-2xl bg-[#090805] border border-[#e2b859]/45">
          <div className="font-mono font-bold text-3xl sm:text-4xl text-[#faf4e6] tabular-nums" dir="ltr">
            {formatNumber(result.area)} <span className="text-xl text-[#e2b859]">م²</span>
          </div>
          <p className="text-xs text-[#bfb191] mt-1">متر مربع</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e2b859]/15 text-center">
          <div>
            <p className="text-xs text-[#96896d]">المحيط</p>
            <p className="font-mono font-semibold text-base text-[#f3d78a] tabular-nums">
              {formatNumber(result.perimeter)} م
            </p>
          </div>
          <div>
            <p className="text-xs text-[#96896d]">فدان</p>
            <p className="font-mono font-semibold text-base text-[#faf4e6] tabular-nums">{feddan}</p>
          </div>
          <div>
            <p className="text-xs text-[#96896d]">قيراط</p>
            <p className="font-mono font-semibold text-base text-[#faf4e6] tabular-nums">{qirat}</p>
          </div>
          <div>
            <p className="text-xs text-[#96896d]">سهم</p>
            <p className="font-mono font-semibold text-base text-[#faf4e6] tabular-nums">
              {formatNumber(sahm, 1)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={handleShare}
            className="gold-outline-btn min-h-[48px] rounded-xl px-4 flex items-center justify-center gap-2 text-sm font-display font-semibold cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>مشاركة</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="gold-btn min-h-[48px] rounded-xl px-4 flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ النتيجة</span>
          </button>
        </div>
      </div>
    </div>
  );
}

type UnitCat = 'length' | 'area' | 'weight' | 'volume' | 'angle';

const UNIT_DEFS: Record<
  UnitCat,
  { label: string; units: Array<{ id: string; name: string; factor: number }> }
> = {
  length: {
    label: 'الطول',
    units: [
      { id: 'm', name: 'متر (m)', factor: 1 },
      { id: 'cm', name: 'سنتيمتر (cm)', factor: 0.01 },
      { id: 'mm', name: 'مليمتر (mm)', factor: 0.001 },
      { id: 'km', name: 'كيلومتر (km)', factor: 1000 },
      { id: 'ft', name: 'قدم (ft)', factor: 0.3048 },
      { id: 'in', name: 'بوصة (in)', factor: 0.0254 },
      { id: 'yd', name: 'ياردة (yd)', factor: 0.9144 },
    ],
  },
  area: {
    label: 'المساحة',
    units: [
      { id: 'm2', name: 'متر مربع (m²)', factor: 1 },
      { id: 'cm2', name: 'سنتيمتر مربع (cm²)', factor: 0.0001 },
      { id: 'km2', name: 'كيلومتر مربع (km²)', factor: 1000000 },
      { id: 'ha', name: 'هكتار (ha)', factor: 10000 },
      { id: 'feddan', name: 'فدان مصري', factor: 4200.833 },
      { id: 'qirat', name: 'قيراط', factor: 175.035 },
      { id: 'dunum', name: 'دونم (1000 م²)', factor: 1000 },
      { id: 'ft2', name: 'قدم مربع (ft²)', factor: 0.092903 },
    ],
  },
  weight: {
    label: 'الوزن',
    units: [
      { id: 'kg', name: 'كيلوجرام (kg)', factor: 1 },
      { id: 'g', name: 'جرام (g)', factor: 0.001 },
      { id: 'ton', name: 'طن متري (t)', factor: 1000 },
      { id: 'lb', name: 'رطل (lb)', factor: 0.453592 },
      { id: 'bag50', name: 'شيكارة أسمنت (50 كجم)', factor: 50 },
    ],
  },
  volume: {
    label: 'الحجم',
    units: [
      { id: 'm3', name: 'متر مكعب (m³)', factor: 1 },
      { id: 'l', name: 'لتر (L)', factor: 0.001 },
      { id: 'ml', name: 'ملليلتر (mL)', factor: 0.000001 },
      { id: 'ft3', name: 'قدم مكعب (ft³)', factor: 0.028317 },
      { id: 'gal', name: 'جالون أمريكي (gal)', factor: 0.003785 },
    ],
  },
  angle: {
    label: 'الزوايا',
    units: [
      { id: 'deg', name: 'درجة (°)', factor: 1 },
      { id: 'grad', name: 'جراد (gon)', factor: 0.9 },
      { id: 'rad', name: 'راديان (rad)', factor: 57.2957795 },
    ],
  },
};

export function UnitConverterScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [cat, setCat] = useState<UnitCat>('length');
  const [value, setValue] = useState('10');
  const [fromUnit, setFromUnit] = useState('m');
  const [toUnit, setToUnit] = useState('ft');

  const currentUnits = UNIT_DEFS[cat].units;
  const fromDef = currentUnits.find((u) => u.id === fromUnit) ?? currentUnits[0];
  const toDef = currentUnits.find((u) => u.id === toUnit) ?? currentUnits[1] ?? currentUnits[0];

  const baseVal = (parseFloat(value) || 0) * fromDef.factor;
  const converted = baseVal / toDef.factor;

  const switchCategory = (next: UnitCat) => {
    setCat(next);
    setFromUnit(UNIT_DEFS[next].units[0].id);
    setToUnit(UNIT_DEFS[next].units[1]?.id ?? UNIT_DEFS[next].units[0].id);
  };

  const swap = () => {
    const f = fromDef.id;
    setFromUnit(toDef.id);
    setToUnit(f);
  };

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title="تحويل وحدات"
        subtitle="الطول، المساحة، الوزن، الحجم والزوايا الهندسية"
        onBack={onBack}
      />

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(Object.keys(UNIT_DEFS) as UnitCat[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => switchCategory(k)}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-display font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              cat === k
                ? 'gold-btn'
                : 'bg-[#120f09] border border-[#e2b859]/25 text-[#ece1c6] hover:border-[#e2b859]/55'
            }`}
          >
            {UNIT_DEFS[k].label}
          </button>
        ))}
      </div>

      <div className="gold-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <label className="block">
            <span className="text-sm text-[#bfb191] block mb-1.5">من وحدة</span>
            <select
              value={fromDef.id}
              onChange={(e) => setFromUnit(e.target.value)}
              className="surface-input w-full min-h-[48px] rounded-xl px-3 text-sm"
            >
              {currentUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={swap}
            aria-label="تبديل الوحدات"
            className="gold-outline-btn min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center cursor-pointer mx-auto"
          >
            <ArrowLeftRight className="w-5 h-5" />
          </button>

          <label className="block">
            <span className="text-sm text-[#bfb191] block mb-1.5">إلى وحدة</span>
            <select
              value={toDef.id}
              onChange={(e) => setToUnit(e.target.value)}
              className="surface-input w-full min-h-[48px] rounded-xl px-3 text-sm"
            >
              {currentUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-sm text-[#bfb191] block mb-1.5">القيمة المطلوب تحويلها</span>
          <input
            type="number"
            step="any"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            dir="ltr"
            className="surface-input w-full min-h-[52px] rounded-xl px-4 font-mono text-2xl tabular-nums"
          />
        </label>

        <div className="rounded-2xl bg-[#090805] border border-[#e2b859]/40 p-5 text-center">
          <p className="text-xs text-[#bfb191] mb-1">القيمة المحولة</p>
          <p className="font-mono font-bold text-3xl text-[#fae8b2] tabular-nums" dir="ltr">
            {formatNumber(converted, converted < 1 ? 5 : 3)}
          </p>
          <p className="text-sm text-[#e2b859] mt-1">{toDef.name}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={async () => {
              await shareOrCopy(
                'تحويل وحدة',
                `${value} ${fromDef.name} = ${formatNumber(converted, 4)} ${toDef.name}`
              );
              onToast('تم نسخ النتيجة.', 'success');
            }}
            className="gold-outline-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            <span>نسخ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveRecord({
                type: 'unit',
                title: `تحويل ${UNIT_DEFS[cat].label}`,
                summary: `${value} ${fromDef.id} = ${formatNumber(converted, 3)} ${toDef.id}`,
                details: `من ${fromDef.name} إلى ${toDef.name}`,
              });
              onToast('تم حفظ التحويل في ملفاتي.', 'success');
            }}
            className="gold-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ</span>
          </button>
        </div>
      </div>

      {/* All equivalents table */}
      <div className="gold-card rounded-2xl p-5">
        <h2 className="font-display font-bold text-base text-[#f3d78a] mb-3">
          جدول التحويلات المكافئة
        </h2>
        <div className="divide-y divide-[#e2b859]/12">
          {currentUnits.map((u) => {
            const v = baseVal / u.factor;
            return (
              <div key={u.id} className="py-2.5 flex items-center justify-between text-sm">
                <span className="text-[#ece1c6]">{u.name}</span>
                <span className="font-mono text-[#fae8b2] tabular-nums" dir="ltr">
                  {formatNumber(v, v < 0.1 && v > 0 ? 5 : 3)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
