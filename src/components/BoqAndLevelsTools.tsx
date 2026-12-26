import React, { useMemo, useState } from 'react';
import { Save, Plus, Trash2, Download, Grid3x3, Scale, RotateCcw } from 'lucide-react';
import { SavedRecord } from '../types';
import { downloadTextFile, formatNumber } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';
import { SteelTakeoffPanel } from './SteelTakeoffPanel';
import { FinishingTakeoffPanel } from './FinishingTakeoffPanel';

type BoqTab = 'concrete' | 'rebar' | 'masonry' | 'earthwork' | 'steel' | 'finishing';
type EarthworkMode = 'box' | 'area' | 'trench';

export function BoqCalculatorScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [tab, setTab] = useState<BoqTab>('concrete');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Concrete state
  const [concVol, setConcVol] = useState('25');
  const [cementPerM3, setCementPerM3] = useState('7'); // bags (350 kg)
  const [wastePct, setWastePct] = useState('5');

  // Rebar state
  const [barDia, setBarDia] = useState('16');
  const [barLen, setBarLen] = useState('12');
  const [barCount, setBarCount] = useState('120');

  // Masonry state
  const [wallLen, setWallLen] = useState('15');
  const [wallH, setWallH] = useState('3');
  const [openArea, setOpenArea] = useState('4');
  const [blockType, setBlockType] = useState('12.5'); // blocks per m² (20x40cm = 12.5)

  // Earthwork (Cut & Fill) state
  const [ewMode, setEwMode] = useState<EarthworkMode>('box');
  const [ewLen, setEwLen] = useState('20');
  const [ewWidth, setEwWidth] = useState('15');
  const [ewDepth, setEwDepth] = useState('2.5');
  const [ewSlope, setEwSlope] = useState('0'); // horizontal per 1 vertical (0 = vertical wall)
  const [ewArea, setEwArea] = useState('300');
  const [ewNgl, setEwNgl] = useState('101.40');
  const [ewFgl, setEwFgl] = useState('100.00');
  const [trLen, setTrLen] = useState('50');
  const [trBottom, setTrBottom] = useState('1.0');
  const [trH1, setTrH1] = useState('1.5');
  const [trH2, setTrH2] = useState('2.2');
  const [trSlope, setTrSlope] = useState('0.25');
  const [trPipeMm, setTrPipeMm] = useState('315'); // outer diameter deducted from backfill
  const [swellPct, setSwellPct] = useState('20'); // excavation bulking %
  const [compactPct, setCompactPct] = useState('15'); // fill shrinkage/compaction %
  const [truckCap, setTruckCap] = useState('16'); // m³ per dump truck

  const concreteRes = useMemo(() => {
    const vol = (parseFloat(concVol) || 0) * (1 + (parseFloat(wastePct) || 0) / 100);
    const bags = vol * (parseFloat(cementPerM3) || 7);
    const sand = vol * 0.4;
    const gravel = vol * 0.8;
    const water = bags * 25;
    return { vol, bags: Math.ceil(bags), sand, gravel, water };
  }, [concVol, cementPerM3, wastePct]);

  const rebarRes = useMemo(() => {
    const d = parseFloat(barDia) || 0;
    const len = parseFloat(barLen) || 0;
    const count = parseFloat(barCount) || 0;
    const unitWeight = (d * d) / 162; // kg/m standard formula
    const totalLen = len * count;
    const totalKg = unitWeight * totalLen;
    return { unitWeight, totalLen, totalKg, totalTon: totalKg / 1000 };
  }, [barDia, barLen, barCount]);

  const masonryRes = useMemo(() => {
    const netArea = Math.max(0, (parseFloat(wallLen) || 0) * (parseFloat(wallH) || 0) - (parseFloat(openArea) || 0));
    const blocks = Math.ceil(netArea * (parseFloat(blockType) || 12.5) * 1.05);
    const mortarM3 = netArea * 0.03;
    const cementBags = Math.ceil(mortarM3 * 6);
    return { netArea, blocks, mortarM3, cementBags };
  }, [wallLen, wallH, openArea, blockType]);

  const earthworkRes = useMemo(() => {
    const swell = Math.max(0, parseFloat(swellPct) || 0) / 100;
    const compact = Math.max(0, parseFloat(compactPct) || 0) / 100;
    const truck = Math.max(1, parseFloat(truckCap) || 16);

    if (ewMode === 'box') {
      const L = Math.max(0, parseFloat(ewLen) || 0);
      const W = Math.max(0, parseFloat(ewWidth) || 0);
      const H = Math.max(0, parseFloat(ewDepth) || 0);
      const m = Math.max(0, parseFloat(ewSlope) || 0);
      const Ab = L * W;
      const Lt = L + 2 * m * H;
      const Wt = W + 2 * m * H;
      const At = Lt * Wt;
      const Am = (L + m * H) * (W + m * H);
      // Exact prismoidal formula for truncated pyramid (equals L*W*H when m=0)
      const bankVol = (H / 6) * (Ab + 4 * Am + At);
      const looseVol = bankVol * (1 + swell);
      const trucks = Math.ceil(looseVol / truck);
      return {
        kind: 'cut' as const,
        bankVol,
        adjVol: looseVol,
        trucks,
        extraLabel: `مساحة القاع: ${formatNumber(Ab)} م² · السطح: ${formatNumber(At)} م² (${formatNumber(Lt, 1)}×${formatNumber(Wt, 1)} م)`,
        pipeVol: 0,
        backfillNet: 0,
      };
    }

    if (ewMode === 'area') {
      const A = Math.max(0, parseFloat(ewArea) || 0);
      const ngl = parseFloat(ewNgl) || 0;
      const fgl = parseFloat(ewFgl) || 0;
      const delta = ngl - fgl; // positive = cut, negative = fill
      const bankVol = A * Math.abs(delta);
      const isCut = delta >= 0;
      const safeCompact = Math.min(0.5, compact);
      const adjVol = isCut ? bankVol * (1 + swell) : bankVol / (1 - safeCompact);
      const trucks = Math.ceil(adjVol / truck);
      return {
        kind: isCut ? ('cut' as const) : ('fill' as const),
        bankVol,
        adjVol,
        trucks,
        extraLabel: `فرق المنسوب: ${delta >= 0 ? '+' : ''}${delta.toFixed(3)} م (${isCut ? 'حفر — معامل الانتفاش ×' + (1 + swell).toFixed(2) : 'ردم — معامل التوريد ÷(1-' + safeCompact.toFixed(2) + ')'})`,
        pipeVol: 0,
        backfillNet: isCut ? 0 : bankVol,
      };
    }

    // Trench mode (trapezoidal prismoidal formula)
    const L = Math.max(0, parseFloat(trLen) || 0);
    const B = Math.max(0, parseFloat(trBottom) || 0);
    const h1 = Math.max(0, parseFloat(trH1) || 0);
    const h2 = Math.max(0, parseFloat(trH2) || 0);
    const m = Math.max(0, parseFloat(trSlope) || 0);
    const pipeD = Math.max(0, parseFloat(trPipeMm) || 0) / 1000;
    const hMid = (h1 + h2) / 2;
    const a1 = h1 * (B + m * h1);
    const a2 = h2 * (B + m * h2);
    const aMid = hMid * (B + m * hMid);
    const bankVol = (L / 6) * (a1 + 4 * aMid + a2);
    const looseVol = bankVol * (1 + swell);
    const pipeVol = L * (Math.PI * pipeD * pipeD) / 4;
    const backfillNet = Math.max(0, bankVol - pipeVol);
    const trucks = Math.ceil(looseVol / truck);
    return {
      kind: 'cut' as const,
      bankVol,
      adjVol: looseVol,
      trucks,
      extraLabel: `متوسط العمق: ${hMid.toFixed(2)} م · حجم الماسورة المخصوم: ${formatNumber(pipeVol, 2)} م³`,
      pipeVol,
      backfillNet,
    };
  }, [ewMode, ewLen, ewWidth, ewDepth, ewSlope, ewArea, ewNgl, ewFgl, trLen, trBottom, trH1, trH2, trSlope, trPipeMm, swellPct, compactPct, truckCap]);

  const saveCurrent = () => {
    if (tab === 'concrete') {
      onSaveRecord({
        type: 'boq',
        title: `حصر خرسانة (${concVol} م³)`,
        summary: `${concreteRes.bags} شيكارة أسمنت`,
        details: `رمل: ${formatNumber(concreteRes.sand)} م³ · زلط: ${formatNumber(concreteRes.gravel)} م³ · ماء: ${formatNumber(concreteRes.water, 0)} لتر`,
      });
    } else if (tab === 'rebar') {
      onSaveRecord({
        type: 'boq',
        title: `حصر حديد تسليح (Ø${barDia} مم)`,
        summary: `${formatNumber(rebarRes.totalKg)} كجم (${formatNumber(rebarRes.totalTon, 3)} طن)`,
        details: `عدد الأسياخ: ${barCount} × ${barLen} م | وزن المتر: ${formatNumber(rebarRes.unitWeight, 3)} كجم/م`,
      });
    } else if (tab === 'masonry') {
      onSaveRecord({
        type: 'boq',
        title: `حصر مباني (${formatNumber(masonryRes.netArea)} م²)`,
        summary: `${masonryRes.blocks} طوبة / بلوك`,
        details: `مونة: ${formatNumber(masonryRes.mortarM3)} م³ · أسمنت: ${masonryRes.cementBags} شيكارة`,
      });
    } else {
      const modeName = ewMode === 'box' ? 'حفر قاعدة/بدروم' : ewMode === 'area' ? (earthworkRes.kind === 'cut' ? 'حفر بمساحة ومناسيب' : 'ردم بمساحة ومناسيب') : 'حفر وردم خندق/صرف';
      onSaveRecord({
        type: 'boq',
        title: `حصر ${modeName}`,
        summary: `${formatNumber(earthworkRes.bankVol)} م³ صافي (${earthworkRes.trucks} قلّاب)`,
        details: `${earthworkRes.kind === 'cut' ? 'حجم منفوش للنقل' : 'حجم التوريد قبل الدمك'}: ${formatNumber(earthworkRes.adjVol)} م³${ewMode === 'trench' ? ` · صافي الردم بعد خصم الماسورة: ${formatNumber(earthworkRes.backfillNet)} م³` : ''}`,
      });
    }
    onToast('تم حفظ الحصر في ملفاتي.', 'success');
  };

  return (
    <div className={`animate-panel mx-auto space-y-5 ${tab === 'steel' || tab === 'finishing' ? 'max-w-4xl' : 'max-w-3xl'}`}>
      <ScreenHeader
        title="حصر كميات"
        subtitle="خرسانة، حديد، مباني، حفر وردم، ستيل (20 شكل + جداول عالمية)، وتشطيبات"
        onBack={onBack}
      />

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {[
          { id: 'concrete' as const, label: 'خرسانة' },
          { id: 'rebar' as const, label: 'حديد تسليح' },
          { id: 'masonry' as const, label: 'مباني وطوب' },
          { id: 'earthwork' as const, label: 'حفر وردم' },
          { id: 'steel' as const, label: 'حصر ستيل' },
          { id: 'finishing' as const, label: 'تشطيبات' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-display font-semibold cursor-pointer ${
              tab === t.id
                ? 'gold-btn'
                : 'bg-[#120f09] border border-[#e2b859]/25 text-[#ece1c6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'concrete' && (
        <div className="gold-card rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">1. حجم الخرسانة (م³)</span>
              <input
                type="number"
                value={concVol}
                onChange={(e) => setConcVol(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-4 font-mono text-base tabular-nums text-center"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">2. نوع الخلطة (محتوى الأسمنت)</span>
              <select
                value={cementPerM3}
                onChange={(e) => setCementPerM3(e.target.value)}
                className="surface-input w-full min-h-[46px] rounded-xl px-3 text-sm"
              >
                <option value="5">عادية — 5 شكائر / م³ (250 كجم)</option>
                <option value="6">متوسطة — 6 شكائر / م³ (300 كجم)</option>
                <option value="7">مسلحة — 7 شكائر / م³ (350 كجم)</option>
                <option value="8">قوية — 8 شكائر / م³ (400 كجم)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs text-[#cbb88c] hover:text-[#fae8b2] cursor-pointer"
          >
            {showAdvanced ? '▲ إخفاء نسبة الهالك' : `▼ خيارات إضافية (الهالك: ${wastePct}%)`}
          </button>

          {showAdvanced && (
            <label className="block max-w-xs">
              <span className="text-[11px] text-[#bfb191] block mb-1">نسبة الهالك (%)</span>
              <input
                type="number"
                value={wastePct}
                onChange={(e) => setWastePct(e.target.value)}
                dir="ltr"
                className="surface-input w-full h-10 rounded-xl px-3 font-mono text-sm text-center"
              />
            </label>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'أسمنت (50 كجم)', val: `${concreteRes.bags} شيكارة` },
              { label: 'رمل نظيف', val: `${formatNumber(concreteRes.sand)} م³` },
              { label: 'زلط / سن', val: `${formatNumber(concreteRes.gravel)} م³` },
              { label: 'ماء خلط', val: `${formatNumber(concreteRes.water, 0)} لتر` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3 text-center">
                <p className="text-[11px] text-[#bfb191]">{item.label}</p>
                <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] mt-1 tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#cbb88c] text-center">
            شرح مبسط: لحساب الحجم اضرب الطول × العرض × السمك (بالمتر). الحساب يضيف نسبة الهالك تلقائياً.
          </p>
        </div>
      )}

      {tab === 'rebar' && (
        <div className="gold-card rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">1. قطر السيخ (مم)</span>
              <select
                value={barDia}
                onChange={(e) => setBarDia(e.target.value)}
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono text-sm text-center"
                dir="ltr"
              >
                {['6', '8', '10', '12', '14', '16', '18', '20', '22', '25', '32'].map((d) => (
                  <option key={d} value={d}>
                    Ø {d} mm
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">2. طول السيخ (م)</span>
              <input
                type="number"
                value={barLen}
                onChange={(e) => setBarLen(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums text-center"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">3. عدد الأسياخ</span>
              <input
                type="number"
                value={barCount}
                onChange={(e) => setBarCount(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums text-center"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3.5 text-center">
              <p className="text-xs text-[#bfb191]">الوزن الكلي</p>
              <p className="font-mono font-bold text-xl text-[#fae8b2] mt-1 tabular-nums">{formatNumber(rebarRes.totalKg)} كجم</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3.5 text-center">
              <p className="text-xs text-[#bfb191]">الوزن بالطن</p>
              <p className="font-mono font-bold text-xl text-[#e2b859] mt-1 tabular-nums">{formatNumber(rebarRes.totalTon, 3)} طن</p>
            </div>
          </div>
          <p className="text-[11px] text-[#cbb88c] text-center">
            وزن المتر: <span className="font-mono text-[#fae8b2]">{formatNumber(rebarRes.unitWeight, 3)}</span> كجم/م · إجمالي الأطوال: <span className="font-mono text-[#fae8b2]">{formatNumber(rebarRes.totalLen, 1)}</span> م · المعادلة: (القطر²) ÷ 162
          </p>
        </div>
      )}

      {tab === 'masonry' && (
        <div className="gold-card rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">1. طول الجدار (م)</span>
              <input
                type="number"
                value={wallLen}
                onChange={(e) => setWallLen(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums text-center"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">2. ارتفاع الجدار (م)</span>
              <input
                type="number"
                value={wallH}
                onChange={(e) => setWallH(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums text-center"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#bfb191] block mb-1.5">3. نوع الطوب / البلوك</span>
              <select
                value={blockType}
                onChange={(e) => setBlockType(e.target.value)}
                className="surface-input w-full min-h-[46px] rounded-xl px-2 text-xs"
              >
                <option value="12.5">بلوك 20×40 (12.5/م²)</option>
                <option value="55">طوب أحمر 25×12×6 (55/م²)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs text-[#cbb88c] hover:text-[#fae8b2] cursor-pointer"
          >
            {showAdvanced ? '▲ إخفاء خصم الفتحات' : `▼ خيارات إضافية (خصم فتحات: ${openArea} م²)`}
          </button>

          {showAdvanced && (
            <label className="block max-w-xs">
              <span className="text-[11px] text-[#bfb191] block mb-1">مساحة الأبواب والشبابيك (م²)</span>
              <input
                type="number"
                value={openArea}
                onChange={(e) => setOpenArea(e.target.value)}
                dir="ltr"
                className="surface-input w-full h-10 rounded-xl px-3 font-mono text-sm text-center"
              />
            </label>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3 text-center">
              <p className="text-[11px] text-[#bfb191]">صافي المساحة</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] mt-1 tabular-nums">{formatNumber(masonryRes.netArea)} م²</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3 text-center">
              <p className="text-[11px] text-[#bfb191]">العدد (+5% كسر)</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#e2b859] mt-1 tabular-nums">{masonryRes.blocks}</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3 text-center">
              <p className="text-[11px] text-[#bfb191]">أسمنت المونة</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] mt-1 tabular-nums">{masonryRes.cementBags} شيكارة</p>
            </div>
          </div>
          <p className="text-[11px] text-[#cbb88c] text-center">
            شرح مبسط: أدخل طول وارتفاع الجدار (واخصم الفتحات إن وجدت) لتحصل على عدد الطوب والأسمنت جاهزاً.
          </p>
        </div>
      )}

      {tab === 'earthwork' && (
        <div className="gold-card rounded-2xl p-4 sm:p-6 space-y-4">
          {/* Sub-mode switcher */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'box' as const, label: 'قاعدة / بدروم' },
              { id: 'area' as const, label: 'مناسيب (حفر/ردم)' },
              { id: 'trench' as const, label: 'خندق / صرف' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setEwMode(m.id)}
                className={`min-h-[40px] rounded-xl text-xs font-display font-bold cursor-pointer border ${
                  ewMode === m.id
                    ? 'bg-[#e2b859]/20 border-[#e2b859] text-[#fae8b2]'
                    : 'bg-[#0c0a07] border-[#e2b859]/20 text-[#bfb191]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {ewMode === 'box' && (
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">الطول (م)</span>
                <input type="number" step="0.01" value={ewLen} onChange={(e) => setEwLen(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">العرض (م)</span>
                <input type="number" step="0.01" value={ewWidth} onChange={(e) => setEwWidth(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">العمق (م)</span>
                <input type="number" step="0.01" value={ewDepth} onChange={(e) => setEwDepth(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
            </div>
          )}

          {ewMode === 'area' && (
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">المساحة (م²)</span>
                <input type="number" step="0.1" value={ewArea} onChange={(e) => setEwArea(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">الأرض الطبيعية</span>
                <input type="number" step="0.001" value={ewNgl} onChange={(e) => setEwNgl(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-sm text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">التصميم</span>
                <input type="number" step="0.001" value={ewFgl} onChange={(e) => setEwFgl(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-sm text-center tabular-nums" />
              </label>
            </div>
          )}

          {ewMode === 'trench' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">الطول (م)</span>
                <input type="number" step="0.1" value={trLen} onChange={(e) => setTrLen(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">عرض القاع (م)</span>
                <input type="number" step="0.05" value={trBottom} onChange={(e) => setTrBottom(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">عمق البداية (م)</span>
                <input type="number" step="0.01" value={trH1} onChange={(e) => setTrH1(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
              <label className="block">
                <span className="text-xs text-[#bfb191] block mb-1.5">عمق النهاية (م)</span>
                <input type="number" step="0.01" value={trH2} onChange={(e) => setTrH2(e.target.value)} dir="ltr" className="surface-input w-full min-h-[46px] rounded-xl px-2 font-mono text-base text-center tabular-nums" />
              </label>
            </div>
          )}

          {/* Collapsible advanced earthwork factors */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs text-[#cbb88c] hover:text-[#fae8b2] cursor-pointer"
          >
            {showAdvanced ? '▲ إخفاء الخيارات المتقدمة' : `▼ خيارات متقدمة (انتفاش ${swellPct}% · دمك ${compactPct}% · قلّاب ${truckCap} م³${ewMode !== 'area' ? ' · ميول' : ''})`}
          </button>

          {showAdvanced && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e2b859]/12">
              {ewMode === 'box' && (
                <label className="block">
                  <span className="text-[11px] text-[#bfb191] block mb-1">ميل الجانب (1 : m)</span>
                  <input type="number" step="0.05" value={ewSlope} onChange={(e) => setEwSlope(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
                </label>
              )}
              {ewMode === 'trench' && (
                <>
                  <label className="block">
                    <span className="text-[11px] text-[#bfb191] block mb-1">ميل الجانب (1 : m)</span>
                    <input type="number" step="0.05" value={trSlope} onChange={(e) => setTrSlope(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#bfb191] block mb-1">قطر الماسورة (مم)</span>
                    <input type="number" step="10" value={trPipeMm} onChange={(e) => setTrPipeMm(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
                  </label>
                </>
              )}
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">الانتفاش (%)</span>
                <input type="number" value={swellPct} onChange={(e) => setSwellPct(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">الدمك (%)</span>
                <input type="number" value={compactPct} onChange={(e) => setCompactPct(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">سعة القلّاب (م³)</span>
                <input type="number" value={truckCap} onChange={(e) => setTruckCap(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
              </label>
            </div>
          )}

          {/* Simple 3-card results */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className={`rounded-xl border p-3 text-center ${earthworkRes.kind === 'cut' ? 'bg-red-950/25 border-red-400/35' : 'bg-emerald-950/25 border-emerald-400/35'}`}>
              <p className="text-[11px] text-[#bfb191]">{earthworkRes.kind === 'cut' ? 'الحفر الصافي' : 'الردم الصافي'}</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] mt-1 tabular-nums">{formatNumber(earthworkRes.bankVol)} م³</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3 text-center">
              <p className="text-[11px] text-[#bfb191]">{earthworkRes.kind === 'cut' ? 'منفوش للنقل' : 'مطلوب توريده'}</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#fae8b2] mt-1 tabular-nums">{formatNumber(earthworkRes.adjVol)} م³</p>
            </div>
            <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3 text-center">
              <p className="text-[11px] text-[#bfb191]">القلّابات</p>
              <p className="font-mono font-bold text-base sm:text-lg text-[#e2b859] mt-1 tabular-nums">{earthworkRes.trucks} نقلة</p>
            </div>
          </div>

          {ewMode === 'trench' && (
            <p className="text-xs text-emerald-200 text-center">
              صافي الردم حول الماسورة (بعد خصم حجمها): <strong className="font-mono">{formatNumber(earthworkRes.backfillNet)} م³</strong>
            </p>
          )}
          <p className="text-[11px] text-[#cbb88c] text-center">{earthworkRes.extraLabel}</p>
        </div>
      )}

      {tab === 'steel' && (
        <SteelTakeoffPanel onSaveRecord={onSaveRecord} onToast={onToast} />
      )}

      {tab === 'finishing' && (
        <FinishingTakeoffPanel onSaveRecord={onSaveRecord} onToast={onToast} />
      )}

      {tab !== 'steel' && tab !== 'finishing' && (
        <button
          type="button"
          onClick={saveCurrent}
          className="gold-btn w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>حفظ نتيجة الحصر في ملفاتي</span>
        </button>
      )}
    </div>
  );
}

interface LevelRow {
  id: string;
  station: string;
  bs: string;
  fs: string;
}

/**
 * Exact closed-form Cut/Fill volume for one right triangle of area `area`
 * with corner signed heights d1, d2, d3 (positive = cut, negative = fill).
 */
function triangleCutFill(area: number, d1: number, d2: number, d3: number): { cut: number; fill: number } {
  const vals = [d1, d2, d3];
  const pos = vals.filter((v) => v > 0);
  const neg = vals.filter((v) => v < 0);

  if (pos.length === 3 || (neg.length === 0 && pos.length > 0)) {
    return { cut: area * ((d1 + d2 + d3) / 3), fill: 0 };
  }
  if (neg.length === 3 || (pos.length === 0 && neg.length > 0)) {
    return { cut: 0, fill: area * (Math.abs(d1 + d2 + d3) / 3) };
  }
  if (pos.length === 0 && neg.length === 0) {
    return { cut: 0, fill: 0 };
  }

  // Mixed triangle: split along zero contour line (exact pyramid volume)
  const sorted = [...vals].sort((a, b) => a - b); // s0 <= s1 <= s2
  const [s0, s1, s2] = sorted;
  if (pos.length === 1) {
    // Only s2 > 0; small pyramid above plane has base ratio (s2/(s2-s0))*(s2/(s2-s1))
    const cutVol = (area * s2 * s2 * s2) / (3 * (s2 - s0) * (s2 - s1));
    const netVol = area * ((d1 + d2 + d3) / 3);
    return { cut: cutVol, fill: Math.max(0, cutVol - netVol) };
  }
  // Only s0 < 0; small pyramid below plane
  const abs0 = Math.abs(s0);
  const fillVol = (area * abs0 * abs0 * abs0) / (3 * (s1 - s0) * (s2 - s0));
  const netVol = area * ((d1 + d2 + d3) / 3);
  return { cut: Math.max(0, fillVol + netVol), fill: fillVol };
}

function makeDefaultGrid(rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (100 + 0.22 * r + 0.14 * (c - 1.5)).toFixed(3))
  );
}

const COL_LABELS = 'ABCDEFGHIJKL';

export function LevelsSurveyScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [mode, setMode] = useState<'traverse' | 'grid'>('traverse');

  // Traverse (HI) state
  const [bmRl, setBmRl] = useState('100.00');
  const [rows, setRows] = useState<LevelRow[]>([
    { id: '1', station: 'BM-1', bs: '1.425', fs: '' },
    { id: '2', station: 'PT-1', bs: '', fs: '1.850' },
    { id: '3', station: 'PT-2', bs: '1.610', fs: '1.210' },
    { id: '4', station: 'PT-3', bs: '', fs: '2.040' },
  ]);

  // Grid Leveling state
  const [gRows, setGRows] = useState(4);
  const [gCols, setGCols] = useState(4);
  const [gDx, setGDx] = useState('10');
  const [gDy, setGDy] = useState('10');
  const [gInputType, setGInputType] = useState<'rl' | 'staff'>('rl');
  const [gBmRl, setGBmRl] = useState('100.000');
  const [gBmBs, setGBmBs] = useState('1.850');
  const [gHi, setGHi] = useState('101.850');
  const [gDesignRl, setGDesignRl] = useState('100.250');
  const [gSwell, setGSwell] = useState('20');
  const [gCompact, setGCompact] = useState('15');
  const [gridData, setGridData] = useState<string[][]>(() => makeDefaultGrid(4, 4));

  const resizeGrid = (nextR: number, nextC: number) => {
    const r = Math.max(2, Math.min(12, nextR));
    const c = Math.max(2, Math.min(12, nextC));
    setGRows(r);
    setGCols(c);
    setGridData((prev) =>
      Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => prev[ri]?.[ci] ?? (gInputType === 'rl' ? gDesignRl : '1.500'))
      )
    );
  };

  const updateCell = (ri: number, ci: number, val: string) => {
    setGridData((prev) => prev.map((row, r) => (r === ri ? row.map((cell, c) => (c === ci ? val : cell)) : row)));
  };

  const computed = useMemo(() => {
    let hi = (parseFloat(bmRl) || 0) + (parseFloat(rows[0]?.bs) || 0);
    let sumBs = 0;
    let sumFs = 0;
    const out = rows.map((r, i) => {
      const bs = r.bs !== '' ? parseFloat(r.bs) || 0 : null;
      const fs = r.fs !== '' ? parseFloat(r.fs) || 0 : null;
      if (bs !== null) sumBs += bs;
      if (fs !== null) sumFs += fs;

      let rl = parseFloat(bmRl) || 0;
      if (i === 0) {
        rl = parseFloat(bmRl) || 0;
        hi = rl + (bs ?? 0);
      } else {
        rl = fs !== null ? hi - fs : hi;
        if (bs !== null) hi = rl + bs;
      }
      return { ...r, bs, fs, rl, hi: bs !== null ? hi : null };
    });

    const firstRl = out[0]?.rl ?? 0;
    const lastRl = out[out.length - 1]?.rl ?? 0;
    const check = Math.abs((sumBs - sumFs) - (lastRl - firstRl));
    return { out, sumBs, sumFs, diff: sumBs - sumFs, check };
  }, [bmRl, rows]);

  const gridComputed = useMemo(() => {
    const dx = Math.max(0.5, parseFloat(gDx) || 10);
    const dy = Math.max(0.5, parseFloat(gDy) || 10);
    const hi = parseFloat(gHi) || 0;
    const design = parseFloat(gDesignRl) || 0;
    const swell = Math.max(0, parseFloat(gSwell) || 0) / 100;
    const compact = Math.max(0, parseFloat(gCompact) || 0) / 100;

    const rls: number[][] = [];
    let minRl = Infinity;
    let maxRl = -Infinity;
    let weightedSum = 0;
    let weightTotal = 0;

    for (let r = 0; r < gRows; r++) {
      const rowArr: number[] = [];
      for (let c = 0; c < gCols; c++) {
        const raw = parseFloat(gridData[r]?.[c] ?? '');
        const val = Number.isFinite(raw) ? raw : design;
        const rl = gInputType === 'rl' ? val : hi - val;
        rowArr.push(rl);
        if (rl < minRl) minRl = rl;
        if (rl > maxRl) maxRl = rl;

        const rEdge = r === 0 || r === gRows - 1;
        const cEdge = c === 0 || c === gCols - 1;
        const w = rEdge && cEdge ? 1 : rEdge || cEdge ? 2 : 4;
        weightedSum += rl * w;
        weightTotal += w;
      }
      rls.push(rowArr);
    }

    const triArea = (dx * dy) / 2;
    let totalCut = 0;
    let totalFill = 0;

    for (let r = 0; r < gRows - 1; r++) {
      for (let c = 0; c < gCols - 1; c++) {
        const d00 = rls[r][c] - design;
        const d01 = rls[r][c + 1] - design;
        const d10 = rls[r + 1][c] - design;
        const d11 = rls[r + 1][c + 1] - design;
        // Average both diagonals for orientation-independent exact Cut/Fill split
        const t1a = triangleCutFill(triArea, d00, d01, d11);
        const t2a = triangleCutFill(triArea, d00, d11, d10);
        const t1b = triangleCutFill(triArea, d00, d01, d10);
        const t2b = triangleCutFill(triArea, d01, d11, d10);
        totalCut += 0.5 * (t1a.cut + t2a.cut + t1b.cut + t2b.cut);
        totalFill += 0.5 * (t1a.fill + t2a.fill + t1b.fill + t2b.fill);
      }
    }

    const totalArea = (gRows - 1) * dy * (gCols - 1) * dx;
    const balanceRl = weightTotal > 0 ? weightedSum / weightTotal : design;
    const safeCompact = Math.min(0.5, compact);
    return {
      rls,
      totalArea,
      totalCut,
      totalFill,
      cutLoose: totalCut * (1 + swell),
      fillBorrow: totalFill / (1 - safeCompact),
      net: totalCut - totalFill,
      minRl: Number.isFinite(minRl) ? minRl : 0,
      maxRl: Number.isFinite(maxRl) ? maxRl : 0,
      balanceRl,
      design,
    };
  }, [gridData, gRows, gCols, gDx, gDy, gInputType, gHi, gDesignRl, gSwell, gCompact]);

  const exportCsv = () => {
    const header = 'Station,BS,HI,FS,RL\n';
    const body = computed.out
      .map((r) => `${r.station},${r.bs ?? ''},${r.hi !== null ? r.hi.toFixed(3) : ''},${r.fs ?? ''},${r.rl.toFixed(3)}`)
      .join('\n');
    downloadTextFile('levels-survey.csv', header + body, 'text/csv;charset=utf-8');
    onToast('تم تصدير جدول المناسيب بصيغة CSV.', 'success');
  };

  const exportGridCsv = () => {
    const dx = parseFloat(gDx) || 10;
    const dy = parseFloat(gDy) || 10;
    const lines = ['Point,X_m,Y_m,RL_m,Design_RL_m,Delta_CutFill_m,Type'];
    for (let r = 0; r < gRows; r++) {
      for (let c = 0; c < gCols; c++) {
        const pt = `${COL_LABELS[c] || `C${c + 1}`}${r + 1}`;
        const rl = gridComputed.rls[r][c];
        const d = rl - gridComputed.design;
        const t = d > 0.0005 ? 'CUT' : d < -0.0005 ? 'FILL' : 'ZERO';
        lines.push(`${pt},${(c * dx).toFixed(2)},${(r * dy).toFixed(2)},${rl.toFixed(3)},${gridComputed.design.toFixed(3)},${d.toFixed(3)},${t}`);
      }
    }
    downloadTextFile(`grid-leveling-${gRows}x${gCols}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    onToast('تم تصدير الميزانية الشبكية بصيغة CSV.', 'success');
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="مناسيب وشبكية"
        subtitle="ميزان القامة (سطح الميزان HI) والميزانية الشبكية لحساب الحفر والردم"
        onBack={onBack}
      />

      {/* Mode tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMode('traverse')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold cursor-pointer ${
            mode === 'traverse' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          ميزانية طولية (BS / HI / FS)
        </button>
        <button
          type="button"
          onClick={() => setMode('grid')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            mode === 'grid' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <Grid3x3 className="w-4 h-4" />
          <span>ميزانية شبكية (Grid)</span>
        </button>
      </div>

      {mode === 'traverse' && (
        <>
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <p className="text-xs text-[#cbb88c] leading-relaxed">
              اكتب منسوب الروبير وقراءة القامة اللي قريتها عليه — سطح الميزان (HI) هيتحسب لوحده، وبعدين كمّل قرايات باقي النقط في الجدول.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="block min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1.5">منسوب الروبير (BM)</span>
                <input
                  type="number"
                  step="0.001"
                  value={bmRl}
                  onChange={(e) => setBmRl(e.target.value)}
                  dir="ltr"
                  className="surface-input w-full min-w-0 min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums"
                />
              </label>
              <label className="block min-w-0">
                <span className="text-xs text-[#e2b859] font-display font-bold block mb-1.5">قراءة القامة على الروبير (BS)</span>
                <input
                  type="number"
                  step="0.001"
                  value={rows[0]?.bs ?? ''}
                  placeholder="مثال: 1.425"
                  onChange={(e) => {
                    const v = e.target.value;
                    setRows((prev) =>
                      prev.map((item, i) => (i === 0 ? { ...item, bs: v } : item))
                    );
                  }}
                  dir="ltr"
                  className="surface-input w-full min-w-0 min-h-[46px] rounded-xl px-3 font-mono text-base tabular-nums border-[#e2b859]/50"
                />
              </label>
              <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 px-3 min-h-[46px] flex flex-col justify-center text-center">
                <span className="text-[10px] text-[#cbb88c]">سطح الميزان (HI = BM + BS)</span>
                <span className="font-mono font-bold text-base text-[#fae8b2] tabular-nums" dir="ltr">
                  {((parseFloat(bmRl) || 0) + (parseFloat(rows[0]?.bs ?? '') || 0)).toFixed(3)} م
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    { id: String(Date.now()), station: `PT-${prev.length}`, bs: '', fs: '1.500' },
                  ])
                }
                className="gold-outline-btn min-h-[42px] px-4 rounded-xl text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة نقطة</span>
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="gold-outline-btn min-h-[42px] px-4 rounded-xl text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>تصدير CSV</span>
              </button>
            </div>
          </div>

          <div className="gold-card rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-right min-w-[540px]">
              <thead className="border-b border-[#e2b859]/25 text-[#e2b859] font-display">
                <tr>
                  <th className="p-3">النقطة</th>
                  <th className="p-3">مؤخرة BS (م)</th>
                  <th className="p-3">سطح الميزان HI</th>
                  <th className="p-3">مقدمة FS (م)</th>
                  <th className="p-3">المنسوب RL (م)</th>
                  <th className="p-3 w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2b859]/12 font-mono tabular-nums">
                {computed.out.map((r, idx) => (
                  <tr key={r.id}>
                    <td className="p-2.5">
                      <input
                        value={r.station}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, station: e.target.value } : item))
                          )
                        }
                        className="surface-input w-24 min-h-[38px] rounded-lg px-2 text-xs"
                        dir="ltr"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        step="0.001"
                        value={rows[idx].bs}
                        placeholder="-"
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, bs: e.target.value } : item))
                          )
                        }
                        className="surface-input w-24 min-h-[38px] rounded-lg px-2 text-xs"
                        dir="ltr"
                      />
                    </td>
                    <td className="p-2.5 text-[#bfb191]" dir="ltr">
                      {r.hi !== null ? r.hi.toFixed(3) : '-'}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        step="0.001"
                        value={rows[idx].fs}
                        placeholder="-"
                        disabled={idx === 0}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, fs: e.target.value } : item))
                          )
                        }
                        className="surface-input w-24 min-h-[38px] rounded-lg px-2 text-xs disabled:opacity-35"
                        dir="ltr"
                      />
                    </td>
                    <td className="p-2.5 font-bold text-[#fae8b2]" dir="ltr">
                      {r.rl.toFixed(3)}
                    </td>
                    <td className="p-2.5">
                      <button
                        type="button"
                        disabled={rows.length <= 2}
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[#96896d] hover:text-red-400 disabled:opacity-25 p-2 cursor-pointer"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="gold-card rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div>
              <p className="text-xs text-[#bfb191]">مجموع BS</p>
              <p className="font-mono font-bold text-lg text-[#faf4e6] tabular-nums" dir="ltr">
                {computed.sumBs.toFixed(3)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#bfb191]">مجموع FS</p>
              <p className="font-mono font-bold text-lg text-[#faf4e6] tabular-nums" dir="ltr">
                {computed.sumFs.toFixed(3)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#bfb191]">فرق المناسيب</p>
              <p className="font-mono font-bold text-lg text-[#e2b859] tabular-nums" dir="ltr">
                {computed.diff.toFixed(3)} م
              </p>
            </div>
            <div>
              <p className="text-xs text-[#bfb191]">التحقق الحسابي</p>
              <p className="font-display font-bold text-base text-[#fae8b2]">
                {computed.check < 0.001 ? 'مطابق تماماً' : `فرق ${computed.check.toFixed(3)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onSaveRecord({
                type: 'level',
                title: `ميزانية مناسيب (${rows.length} نقاط)`,
                summary: `فرق المنسوب: ${computed.diff.toFixed(3)} م`,
                details: `BM: ${bmRl} | ∑BS: ${computed.sumBs.toFixed(3)} | ∑FS: ${computed.sumFs.toFixed(3)}`,
              });
              onToast('تم حفظ جدول المناسيب في ملفاتي.', 'success');
            }}
            className="gold-btn w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ الجدول في ملفاتي</span>
          </button>
        </>
      )}

      {mode === 'grid' && (
        <SimpleGridSection
          gRows={gRows}
          gCols={gCols}
          gDx={gDx}
          gDy={gDy}
          gInputType={gInputType}
          gBmRl={gBmRl}
          gBmBs={gBmBs}
          gHi={gHi}
          gDesignRl={gDesignRl}
          gSwell={gSwell}
          gCompact={gCompact}
          gridData={gridData}
          gridComputed={gridComputed}
          onResizeGrid={resizeGrid}
          onSetGDx={setGDx}
          onSetGDy={setGDy}
          onSetGInputType={setGInputType}
          onSetGBmRl={(v) => {
            setGBmRl(v);
            const nextHi = (parseFloat(v) || 0) + (parseFloat(gBmBs) || 0);
            setGHi(nextHi.toFixed(3));
          }}
          onSetGBmBs={(v) => {
            setGBmBs(v);
            const nextHi = (parseFloat(gBmRl) || 0) + (parseFloat(v) || 0);
            setGHi(nextHi.toFixed(3));
          }}
          onSetGHi={setGHi}
          onSetGDesignRl={setGDesignRl}
          onSetGSwell={setGSwell}
          onSetGCompact={setGCompact}
          onUpdateCell={updateCell}
          onReset={() => {
            setGRows(4);
            setGCols(4);
            setGInputType('rl');
            setGBmRl('100.000');
            setGBmBs('1.850');
            setGHi('101.850');
            setGDx('10');
            setGDy('10');
            setGridData(makeDefaultGrid(4, 4));
            onToast('تم تحميل نموذج شبكية 4×4.', 'info');
          }}
          onExportCsv={exportGridCsv}
          onSave={() => {
            onSaveRecord({
              type: 'level',
              title: `ميزانية شبكية (${gRows}×${gCols} · ${formatNumber(gridComputed.totalArea, 0)} م²)`,
              summary: `حفر: ${formatNumber(gridComputed.totalCut)} م³ | ردم: ${formatNumber(gridComputed.totalFill)} م³`,
              details: `منسوب التصميم: ${gDesignRl} | منسوب الاتزان: ${gridComputed.balanceRl.toFixed(3)} | الصافي: ${formatNumber(gridComputed.net)} م³`,
            });
            onToast('تم حفظ الميزانية الشبكية في ملفاتي.', 'success');
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}

function SimpleGridSection({
  gRows,
  gCols,
  gDx,
  gDy,
  gInputType,
  gBmRl,
  gBmBs,
  gHi,
  gDesignRl,
  gSwell,
  gCompact,
  gridData,
  gridComputed,
  onResizeGrid,
  onSetGDx,
  onSetGDy,
  onSetGInputType,
  onSetGBmRl,
  onSetGBmBs,
  onSetGHi,
  onSetGDesignRl,
  onSetGSwell,
  onSetGCompact,
  onUpdateCell,
  onReset,
  onExportCsv,
  onSave,
  onToast,
}: {
  gRows: number;
  gCols: number;
  gDx: string;
  gDy: string;
  gInputType: 'rl' | 'staff';
  gBmRl: string;
  gBmBs: string;
  gHi: string;
  gDesignRl: string;
  gSwell: string;
  gCompact: string;
  gridData: string[][];
  gridComputed: {
    rls: number[][];
    totalArea: number;
    totalCut: number;
    totalFill: number;
    cutLoose: number;
    fillBorrow: number;
    net: number;
    minRl: number;
    maxRl: number;
    balanceRl: number;
    design: number;
  };
  onResizeGrid: (r: number, c: number) => void;
  onSetGDx: (v: string) => void;
  onSetGDy: (v: string) => void;
  onSetGInputType: (v: 'rl' | 'staff') => void;
  onSetGBmRl: (v: string) => void;
  onSetGBmBs: (v: string) => void;
  onSetGHi: (v: string) => void;
  onSetGDesignRl: (v: string) => void;
  onSetGSwell: (v: string) => void;
  onSetGCompact: (v: string) => void;
  onUpdateCell: (ri: number, ci: number, val: string) => void;
  onReset: () => void;
  onExportCsv: () => void;
  onSave: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="space-y-4">
      {/* Simple 3-step setup card */}
      <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-4">
        {/* Direct input mode toggle: Ready RL vs Staff reading with Benchmark */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSetGInputType('rl')}
            className={`flex-1 min-w-[130px] min-h-[40px] px-3 rounded-xl text-xs font-display font-bold cursor-pointer border ${
              gInputType === 'rl'
                ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
            }`}
          >
            مناسيب جاهزة (RL)
          </button>
          <button
            type="button"
            onClick={() => onSetGInputType('staff')}
            className={`flex-1 min-w-[130px] min-h-[40px] px-3 rounded-xl text-xs font-display font-bold cursor-pointer border ${
              gInputType === 'staff'
                ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
            }`}
          >
            قراءات قامة + روبير
          </button>
        </div>

        {/* Benchmark & Staff reading row (always visible in staff mode!) */}
        {gInputType === 'staff' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end rounded-xl bg-[#0d0a06] border border-[#e2b859]/30 p-3">
            <label className="block min-w-0">
              <span className="text-[11px] text-[#bfb191] block mb-1">منسوب الروبير (BM)</span>
              <input
                type="number"
                step="0.001"
                value={gBmRl}
                onChange={(e) => onSetGBmRl(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm text-center"
              />
            </label>
            <label className="block min-w-0">
              <span className="text-[11px] text-[#e2b859] font-display font-bold block mb-1">قراءة القامة على الروبير (BS)</span>
              <input
                type="number"
                step="0.001"
                value={gBmBs}
                onChange={(e) => onSetGBmBs(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm text-center border-[#e2b859]/50"
              />
            </label>
            <div className="h-10 rounded-xl bg-[#15120c] border border-[#e2b859]/35 px-3 flex flex-col justify-center text-center">
              <span className="text-[10px] text-[#cbb88c] leading-none">سطح الميزان (HI)</span>
              <span className="font-mono font-bold text-sm text-[#fae8b2] leading-tight tabular-nums" dir="ltr">
                {gHi}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
          {/* 1) Quick Grid Size */}
          <div>
            <span className="text-xs text-[#bfb191] block mb-1.5">1. حجم الشبكية</span>
            <div className="flex items-center gap-1.5">
              {[3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onResizeGrid(n, n)}
                  className={`flex-1 h-10 rounded-xl font-mono text-xs font-bold cursor-pointer border ${
                    gRows === n && gCols === n
                      ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                      : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
                  }`}
                >
                  {n}×{n}
                </button>
              ))}
            </div>
          </div>

          {/* 2) Single square spacing */}
          <label className="block">
            <span className="text-xs text-[#bfb191] block mb-1.5">2. المسافة بين النقاط (م)</span>
            <input
              type="number"
              step="0.5"
              value={gDx}
              onChange={(e) => {
                onSetGDx(e.target.value);
                if (!showMore) onSetGDy(e.target.value);
              }}
              dir="ltr"
              className="surface-input w-full h-10 rounded-xl px-3 font-mono text-sm text-center"
            />
          </label>

          {/* 3) Design RL + Balance button */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-[#e2b859] font-display font-bold">3. منسوب التسوية</span>
              <button
                type="button"
                onClick={() => {
                  onSetGDesignRl(gridComputed.balanceRl.toFixed(3));
                  onToast(`تم ضبط منسوب الاتزان: ${gridComputed.balanceRl.toFixed(3)} م`, 'success');
                }}
                className="text-[11px] text-[#7dd3fc] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Scale className="w-3 h-3" />
                <span>اتزان تلقائي</span>
              </button>
            </div>
            <input
              type="number"
              step="0.001"
              value={gDesignRl}
              onChange={(e) => onSetGDesignRl(e.target.value)}
              dir="ltr"
              className="surface-input w-full h-10 rounded-xl px-3 font-mono text-sm font-bold text-center"
            />
          </div>
        </div>

        {/* Toggle for optional advanced settings */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e2b859]/12">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="text-xs text-[#cbb88c] hover:text-[#fae8b2] cursor-pointer"
          >
            {showMore ? '▲ إخفاء الخيارات المتقدمة' : '▼ خيارات متقدمة (انتفاش / دمك / مقاس مخصص / HI يدوي)'}
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onReset} className="text-xs text-[#96896d] hover:text-[#fae8b2] flex items-center gap-1 cursor-pointer">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>نموذج</span>
            </button>
            <button type="button" onClick={onExportCsv} className="text-xs text-[#e2b859] hover:text-[#fae8b2] flex items-center gap-1 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {showMore && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e2b859]/12">
            <label className="block">
              <span className="text-[11px] text-[#bfb191] block mb-1">صفوف × أعمدة</span>
              <div className="flex gap-1.5">
                <input type="number" min={2} max={12} value={gRows} onChange={(e) => onResizeGrid(Number(e.target.value) || 2, gCols)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
                <input type="number" min={2} max={12} value={gCols} onChange={(e) => onResizeGrid(gRows, Number(e.target.value) || 2)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
              </div>
            </label>
            <label className="block">
              <span className="text-[11px] text-[#bfb191] block mb-1">المسافة dy (م)</span>
              <input type="number" step="0.5" value={gDy} onChange={(e) => onSetGDy(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#bfb191] block mb-1">سطح الميزان HI يدوي</span>
              <input type="number" step="0.001" value={gHi} onChange={(e) => onSetGHi(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-2 font-mono text-xs text-center" />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">انتفاش%</span>
                <input type="number" value={gSwell} onChange={(e) => onSetGSwell(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-1.5 font-mono text-xs text-center" />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#bfb191] block mb-1">دمك%</span>
                <input type="number" value={gCompact} onChange={(e) => onSetGCompact(e.target.value)} dir="ltr" className="surface-input w-full h-9 rounded-lg px-1.5 font-mono text-xs text-center" />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Clean editable grid */}
      <div className="gold-card rounded-2xl p-3 sm:p-4 space-y-2.5 overflow-x-auto">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-display font-bold text-[#fae8b2]">
            اكتب {gInputType === 'rl' ? 'المناسيب' : 'قراءات القامة'} داخل المربعات:
          </span>
          <div className="flex items-center gap-2.5">
            <span className="text-red-300">● حفر</span>
            <span className="text-emerald-300">● ردم</span>
          </div>
        </div>

        <table className="w-full border-collapse min-w-[320px]">
          <thead>
            <tr>
              <th className="w-6"></th>
              {Array.from({ length: gCols }, (_, c) => (
                <th key={c} className="pb-1 text-[11px] font-mono text-[#e2b859] text-center">
                  {COL_LABELS[c] || `C${c + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: gRows }, (_, r) => (
              <tr key={r}>
                <td className="text-[11px] font-mono text-[#e2b859] font-bold text-center">{r + 1}</td>
                {Array.from({ length: gCols }, (_, c) => {
                  const rl = gridComputed.rls[r][c];
                  const delta = rl - gridComputed.design;
                  const cellStyle =
                    delta > 0.005
                      ? 'bg-red-950/35 border-red-400/40'
                      : delta < -0.005
                        ? 'bg-emerald-950/35 border-emerald-400/40'
                        : 'bg-[#1a1409] border-[#e2b859]/40';
                  return (
                    <td key={c} className="p-1">
                      <div className={`rounded-xl border p-1.5 text-center ${cellStyle}`}>
                        <input
                          type="number"
                          step="0.01"
                          value={gridData[r]?.[c] ?? ''}
                          onChange={(e) => onUpdateCell(r, c, e.target.value)}
                          dir="ltr"
                          className="w-full bg-black/35 rounded-lg py-1 font-mono text-xs sm:text-sm text-center text-[#faf4e6] outline-none"
                        />
                        {gInputType === 'staff' && (
                          <span className="block mt-0.5 font-mono text-[9px] text-[#e8d9b5]" dir="ltr">
                            RL {rl.toFixed(2)}
                          </span>
                        )}
                        <span
                          className={`block mt-0.5 font-mono text-[10px] ${
                            delta > 0.005 ? 'text-red-300' : delta < -0.005 ? 'text-emerald-300' : 'text-[#fae8b2]'
                          }`}
                        >
                          {delta > 0.005 ? `حفر ${delta.toFixed(2)}` : delta < -0.005 ? `ردم ${Math.abs(delta).toFixed(2)}` : 'صفر'}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Simple 3-card result summary */}
      <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-red-950/25 border border-red-400/35 p-3">
            <p className="text-[11px] text-[#bfb191]">الحفر</p>
            <p className="font-mono font-bold text-base sm:text-xl text-red-200 tabular-nums mt-0.5" dir="ltr">
              {formatNumber(gridComputed.totalCut)} م³
            </p>
          </div>
          <div className="rounded-xl bg-emerald-950/25 border border-emerald-400/35 p-3">
            <p className="text-[11px] text-[#bfb191]">الردم</p>
            <p className="font-mono font-bold text-base sm:text-xl text-emerald-200 tabular-nums mt-0.5" dir="ltr">
              {formatNumber(gridComputed.totalFill)} م³
            </p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/30 p-3">
            <p className="text-[11px] text-[#bfb191]">{gridComputed.net >= 0 ? 'فائض حفر' : 'مطلوب ردم'}</p>
            <p className="font-mono font-bold text-base sm:text-xl text-[#fae8b2] tabular-nums mt-0.5" dir="ltr">
              {formatNumber(Math.abs(gridComputed.net))} م³
            </p>
          </div>
        </div>
        <p className="text-[11px] text-[#cbb88c] text-center">
          المساحة: {formatNumber(gridComputed.totalArea, 0)} م² · منسوب الاتزان: <span className="font-mono text-[#fae8b2]" dir="ltr">{gridComputed.balanceRl.toFixed(3)}</span> · الحفر المنفوش: {formatNumber(gridComputed.cutLoose)} م³ · توريد الردم: {formatNumber(gridComputed.fillBorrow)} م³
        </p>
      </div>

      <button
        type="button"
        onClick={onSave}
        className="gold-btn w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
      >
        <Save className="w-4 h-4" />
        <span>حفظ الميزانية الشبكية في ملفاتي</span>
      </button>
    </div>
  );
}
