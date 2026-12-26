import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Save,
  ListChecks,
  Paintbrush,
  Grid,
  Layers,
  ShieldCheck,
  Sparkles,
  Hammer,
} from 'lucide-react';
import { SavedRecord } from '../types';
import { downloadTextFile, formatNumber } from '../utils/storage';

type FinishCategory = 'plaster' | 'paint' | 'tiles' | 'gypsum' | 'insulation' | 'flooring';

const FINISH_JOB_KEY = 'alaa_ai_finishing_takeoff_job_v1';

interface FinishJobItem {
  id: string;
  cat: FinishCategory;
  catName: string;
  label: string;
  areaM2: number;
  summary: string;
  cost: number;
  createdAt: string;
}

interface FinishJobState {
  projectName: string;
  items: FinishJobItem[];
}

function loadFinishJob(): FinishJobState {
  try {
    const raw = localStorage.getItem(FINISH_JOB_KEY);
    if (!raw) return { projectName: 'تشطيبات شقة / مشروع', items: [] };
    const p = JSON.parse(raw) as FinishJobState;
    return {
      projectName: typeof p.projectName === 'string' && p.projectName.trim() ? p.projectName : 'تشطيبات شقة / مشروع',
      items: Array.isArray(p.items) ? p.items : [],
    };
  } catch {
    return { projectName: 'تشطيبات شقة / مشروع', items: [] };
  }
}

const CAT_META: Array<{ id: FinishCategory; label: string; icon: React.ReactNode }> = [
  { id: 'plaster', label: 'محارة / لياسة', icon: <Hammer className="w-4 h-4" /> },
  { id: 'paint', label: 'دهانات ومعجون', icon: <Paintbrush className="w-4 h-4" /> },
  { id: 'tiles', label: 'سيراميك ورخام', icon: <Grid className="w-4 h-4" /> },
  { id: 'gypsum', label: 'جبس بورد', icon: <Layers className="w-4 h-4" /> },
  { id: 'insulation', label: 'عزل مائي/حراري', icon: <ShieldCheck className="w-4 h-4" /> },
  { id: 'flooring', label: 'سكريد / باركيه', icon: <Sparkles className="w-4 h-4" /> },
];

export function FinishingTakeoffPanel({
  onSaveRecord,
  onToast,
}: {
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [view, setView] = useState<'calc' | 'job'>('calc');
  const [cat, setCat] = useState<FinishCategory>('plaster');
  const [itemLabel, setItemLabel] = useState('');

  // Shared geometry helpers (optional quick room calculator)
  const [grossArea, setGrossArea] = useState('100');
  const [openingsArea, setOpeningsArea] = useState('12');
  const [wastePct, setWastePct] = useState('5');
  const [unitPrice, setUnitPrice] = useState('0'); // price per m² (optional)

  // Plaster state
  const [plasterThickCm, setPlasterThickCm] = useState('2');
  const [plasterCementMix, setPlasterCementMix] = useState('350'); // kg cement / m³ mortar (7 bags)

  // Painting state
  const [puttyCoats, setPuttyCoats] = useState('2');
  const [paintCoats, setPaintCoats] = useState('2');
  const [paintCoverage, setPaintCoverage] = useState('10'); // m² per liter per coat

  // Tiles / Marble state
  const [tileWcm, setTileWcm] = useState('60');
  const [tileHcm, setTileHcm] = useState('60');
  const [tilesPerBox, setTilesPerBox] = useState('4');
  const [skirtingM, setSkirtingM] = useState('36');
  const [tileMethod, setTileMethod] = useState<'mortar' | 'adhesive'>('adhesive');

  // Gypsum board state
  const [gypsumBoardArea, setGypsumBoardArea] = useState('2.88'); // 1.2 × 2.4 m

  // Insulation state
  const [insulType, setInsulType] = useState<'roll' | 'liquid' | 'board'>('roll');
  const [insulOverlap, setInsulOverlap] = useState('10'); // %

  // Screed / Parquet state
  const [floorType, setFloorType] = useState<'screed' | 'hdf'>('screed');
  const [screedCm, setScreedCm] = useState('5');
  const [hdfBoxM2, setHdfBoxM2] = useState('2.13');

  // Persistent project list
  const [job, setJob] = useState<FinishJobState>(() => loadFinishJob());

  useEffect(() => {
    try {
      localStorage.setItem(FINISH_JOB_KEY, JSON.stringify(job));
    } catch {
      // ignore storage quota errors
    }
  }, [job]);

  const netArea = useMemo(() => {
    const g = Math.max(0, parseFloat(grossArea) || 0);
    const o = Math.max(0, parseFloat(openingsArea) || 0);
    return Math.max(0, g - o);
  }, [grossArea, openingsArea]);

  const effArea = useMemo(() => netArea * (1 + Math.max(0, parseFloat(wastePct) || 0) / 100), [netArea, wastePct]);
  const estCost = useMemo(() => netArea * Math.max(0, parseFloat(unitPrice) || 0), [netArea, unitPrice]);

  const plasterRes = useMemo(() => {
    const tM = Math.max(0.005, (parseFloat(plasterThickCm) || 2) / 100);
    const mortarM3 = effArea * tM;
    const bags = Math.ceil((mortarM3 * (parseFloat(plasterCementMix) || 350)) / 50);
    const sandM3 = mortarM3 * 1.1; // slight compaction allowance
    return { mortarM3, bags, sandM3, waterL: bags * 25 };
  }, [effArea, plasterThickCm, plasterCementMix]);

  const paintRes = useMemo(() => {
    const pCoats = Math.max(0, parseInt(puttyCoats, 10) || 0);
    const fCoats = Math.max(1, parseInt(paintCoats, 10) || 1);
    const cov = Math.max(2, parseFloat(paintCoverage) || 10);
    const primerL = Math.ceil(effArea / 12);
    const puttyKg = Math.ceil(effArea * 0.45 * pCoats);
    const puttyBuckets = Math.ceil(puttyKg / 15);
    const paintL = Math.ceil((effArea * fCoats) / cov);
    const paintBuckets18 = Math.ceil(paintL / 18); // بستلة 18 لتر
    const paintGallons = Math.ceil(paintL / 3.78);
    return { primerL, puttyKg, puttyBuckets, paintL, paintBuckets18, paintGallons };
  }, [effArea, puttyCoats, paintCoats, paintCoverage]);

  const tileRes = useMemo(() => {
    const tw = Math.max(10, parseFloat(tileWcm) || 60) / 100;
    const th = Math.max(10, parseFloat(tileHcm) || 60) / 100;
    const perBox = Math.max(1, parseInt(tilesPerBox, 10) || 4);
    const tileArea = tw * th;
    const tilesCount = Math.ceil(effArea / tileArea);
    const boxes = Math.ceil(tilesCount / perBox);
    const adhesiveBags = tileMethod === 'adhesive' ? Math.ceil(netArea / 4.5) : 0; // 20kg bag ≈ 4-5 m²
    const mortarM3 = tileMethod === 'mortar' ? netArea * 0.03 : 0;
    const cementBags = tileMethod === 'mortar' ? Math.ceil(mortarM3 * 6) : 0;
    const sandM3 = tileMethod === 'mortar' ? mortarM3 * 1.1 : 0;
    const groutKg = Math.ceil(netArea * 0.45);
    const skirtM = Math.max(0, parseFloat(skirtingM) || 0);
    return { tilesCount, boxes, adhesiveBags, cementBags, sandM3, groutKg, skirtM };
  }, [effArea, netArea, tileWcm, tileHcm, tilesPerBox, tileMethod, skirtingM]);

  const gypsumRes = useMemo(() => {
    const boardM2 = Math.max(1, parseFloat(gypsumBoardArea) || 2.88);
    const boards = Math.ceil(effArea / boardM2);
    const furringM = Math.ceil(netArea * 2.1); // Omega ~0.5m spacing
    const mainChannelM = Math.ceil(netArea * 1.1);
    const angleM = Math.ceil(Math.sqrt(Math.max(1, netArea)) * 4 * 1.05);
    const hangers = Math.ceil(netArea * 1.1);
    const screws = Math.ceil(netArea * 22);
    const jointKg = Math.ceil(netArea * 0.4);
    const tapeRolls = Math.ceil(netArea / 30);
    return { boards, furringM, mainChannelM, angleM, hangers, screws, jointKg, tapeRolls };
  }, [effArea, netArea, gypsumBoardArea]);

  const insulRes = useMemo(() => {
    const ov = Math.max(0, parseFloat(insulOverlap) || 10) / 100;
    const adj = netArea * (1 + ov);
    if (insulType === 'roll') {
      const rolls = Math.ceil(adj / 10); // standard 1×10m bitumen roll
      const primerL = Math.ceil(netArea * 0.35);
      return { primaryLabel: 'عدد اللفات (1×10 م)', primaryVal: `${rolls} لفة`, secLabel: 'برايمر بيتومين', secVal: `${primerL} لتر` };
    }
    if (insulType === 'liquid') {
      const kg = Math.ceil(adj * 2.2); // 2 coats liquid membrane
      const pails = Math.ceil(kg / 20);
      return { primaryLabel: 'وزن المادة العازلة', primaryVal: `${kg} كجم`, secLabel: 'عدد البستلات (20 كجم)', secVal: `${pails} بستلة` };
    }
    const boards = Math.ceil(effArea / 0.72); // 60×120 cm = 0.72 m²
    return { primaryLabel: 'ألواح فوم/صوف (60×120)', primaryVal: `${boards} لوح`, secLabel: 'المساحة بالهالك', secVal: `${formatNumber(effArea, 1)} م²` };
  }, [insulType, insulOverlap, netArea, effArea]);

  const floorRes = useMemo(() => {
    if (floorType === 'screed') {
      const vol = effArea * (Math.max(1, parseFloat(screedCm) || 5) / 100);
      const bags = Math.ceil(vol * 6); // 300 kg/m³
      const sand = vol * 1.1;
      return { vol, bags, sand, boxes: 0, foamM2: 0, skirt: 0 };
    }
    const bArea = Math.max(0.5, parseFloat(hdfBoxM2) || 2.13);
    const boxes = Math.ceil(effArea / bArea);
    const skirt = Math.max(0, parseFloat(skirtingM) || 0);
    return { vol: 0, bags: 0, sand: 0, boxes, foamM2: Math.ceil(effArea), skirt };
  }, [floorType, effArea, screedCm, hdfBoxM2, skirtingM]);

  const currentSummaryText = useMemo(() => {
    if (cat === 'plaster') return `أسمنت: ${plasterRes.bags} شيكارة · رمل: ${formatNumber(plasterRes.sandM3, 2)} م³ · مونة: ${formatNumber(plasterRes.mortarM3, 2)} م³`;
    if (cat === 'paint') return `سيلر: ${paintRes.primerL} لتر · معجون: ${paintRes.puttyKg} كجم (${paintRes.puttyBuckets} بستلة) · دهان: ${paintRes.paintL} لتر (${paintRes.paintBuckets18} بستلة 18ل)`;
    if (cat === 'tiles') {
      const base = `${tileRes.boxes} كرتونة (${tileRes.tilesCount} بلاطة) · جراوت: ${tileRes.groutKg} كجم`;
      return tileMethod === 'adhesive'
        ? `${base} · لاصق: ${tileRes.adhesiveBags} شيكارة`
        : `${base} · أسمنت: ${tileRes.cementBags} شيكارة · رمل: ${formatNumber(tileRes.sandM3, 2)} م³`;
    }
    if (cat === 'gypsum') return `${gypsumRes.boards} لوح · أوميجا: ${gypsumRes.furringM} م · شانيل: ${gypsumRes.mainChannelM} م · معجون: ${gypsumRes.jointKg} كجم`;
    if (cat === 'insulation') return `${insulRes.primaryLabel}: ${insulRes.primaryVal} · ${insulRes.secLabel}: ${insulRes.secVal}`;
    return floorType === 'screed'
      ? `حجم: ${formatNumber(floorRes.vol, 2)} م³ · أسمنت: ${floorRes.bags} شيكارة · رمل: ${formatNumber(floorRes.sand, 2)} م³`
      : `باركيه HDF: ${floorRes.boxes} علبة · فوم: ${floorRes.foamM2} م² · نعلات: ${floorRes.skirt} م.ط`;
  }, [cat, plasterRes, paintRes, tileRes, tileMethod, gypsumRes, insulRes, floorType, floorRes]);

  const catName = CAT_META.find((c) => c.id === cat)?.label || 'تشطيبات';

  const jobTotals = useMemo(() => {
    let totalCost = 0;
    let totalArea = 0;
    for (const it of job.items) {
      totalCost += it.cost;
      totalArea += it.areaM2;
    }
    return { totalCost, totalArea };
  }, [job.items]);

  const addToJob = () => {
    const item: FinishJobItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cat,
      catName,
      label: itemLabel.trim() || `${catName} (${formatNumber(netArea, 1)} م²)`,
      areaM2: netArea,
      summary: currentSummaryText,
      cost: estCost,
      createdAt: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    };
    setJob((prev) => ({ ...prev, items: [item, ...prev.items] }));
    setItemLabel('');
    onToast(`تمت إضافة «${item.label}» لقائمة حصر التشطيبات.`, 'success');
  };

  const exportCsv = () => {
    if (job.items.length === 0) {
      onToast('أضف بنداً واحداً على الأقل للقائمة أولاً.', 'info');
      return;
    }
    const header = 'Category,Item,Net_Area_M2,Materials_Summary,Cost\n';
    const body = job.items
      .map((it) => [it.catName, `"${it.label}"`, it.areaM2.toFixed(2), `"${it.summary}"`, it.cost.toFixed(2)].join(','))
      .join('\n');
    const footer = `\nTOTAL,,${jobTotals.totalArea.toFixed(2)},,${jobTotals.totalCost.toFixed(2)}`;
    downloadTextFile(`finishing-takeoff-${job.projectName.replace(/\s+/g, '_')}.csv`, header + body + footer, 'text/csv;charset=utf-8');
    onToast('تم تصدير قائمة حصر التشطيبات بصيغة CSV.', 'success');
  };

  const saveToFiles = () => {
    if (job.items.length === 0) {
      onSaveRecord({
        type: 'boq',
        title: `حصر تشطيبات - ${catName} (${formatNumber(netArea, 1)} م²)`,
        summary: currentSummaryText.split('·')[0].trim(),
        details: `${currentSummaryText}${estCost > 0 ? ` | التكلفة: ${formatNumber(estCost)}` : ''}`,
      });
      onToast('تم حفظ حصر التشطيبات في ملفاتي.', 'success');
      return;
    }
    onSaveRecord({
      type: 'boq',
      title: `حصر تشطيبات - ${job.projectName} (${job.items.length} بند)`,
      summary: jobTotals.totalCost > 0 ? `الإجمالي: ${formatNumber(jobTotals.totalCost)}` : `${job.items.length} بند تشطيبات`,
      details: `إجمالي المساحات: ${formatNumber(jobTotals.totalArea, 1)} م²`,
    });
    onToast('تم حفظ قائمة حصر التشطيبات في ملفاتي.', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setView('calc')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-display font-bold cursor-pointer ${
            view === 'calc' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          حاسبة التشطيبات
        </button>
        <button
          type="button"
          onClick={() => setView('job')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
            view === 'job' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <ListChecks className="w-4 h-4 shrink-0" />
          <span>قائمة المشروع ({job.items.length})</span>
        </button>
      </div>

      {view === 'calc' && (
        <div className="space-y-4">
          {/* Category selector */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CAT_META.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCat(c.id);
                  if (c.id === 'tiles') setWastePct('10');
                  else if (c.id === 'gypsum') setWastePct('8');
                  else if (c.id === 'plaster' || c.id === 'paint') setWastePct('5');
                }}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                  cat === c.id
                    ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859]'
                    : 'bg-[#120f09] text-[#ece1c6] border-[#e2b859]/25 hover:border-[#e2b859]/50'
                }`}
              >
                {c.icon}
                <span>{c.label}</span>
              </button>
            ))}
          </div>

          {/* Inputs card */}
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-4">
            <p className="text-xs text-[#cbb88c] leading-relaxed">
              اكتب المساحة الكلية وخصم الفتحات (أبواب وشبابيك) — هيحسبلك كمية الخامات والهالك والتكلفة فوراً.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block sm:col-span-2 min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1">اسم البند (اختياري — مثال: محارة الصالة)</span>
                <input
                  value={itemLabel}
                  onChange={(e) => setItemLabel(e.target.value)}
                  placeholder={`مثال: ${catName} الدور الأرضي`}
                  className="surface-input w-full min-w-0 h-10 rounded-xl px-3 text-sm"
                />
              </label>

              <label className="block min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1">المساحة الإجمالية (م²)</span>
                <input type="number" step="any" value={grossArea} onChange={(e) => setGrossArea(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
              </label>
              <label className="block min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1">خصم فتحات أبواب/شبابيك (م²)</span>
                <input type="number" step="any" value={openingsArea} onChange={(e) => setOpeningsArea(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
              </label>

              <label className="block min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1">نسبة الهالك (%)</span>
                <input type="number" step="1" value={wastePct} onChange={(e) => setWastePct(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
              </label>
              <label className="block min-w-0">
                <span className="text-xs text-[#bfb191] block mb-1">سعر المتر² (اختياري)</span>
                <input type="number" step="any" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
              </label>
            </div>

            {/* Category-specific fields */}
            <div className="pt-3 border-t border-[#e2b859]/15 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {cat === 'plaster' && (
                <>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">سُمك المحارة (سم)</span>
                    <input type="number" step="0.5" value={plasterThickCm} onChange={(e) => setPlasterThickCm(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                  <label className="block min-w-0 sm:col-span-2">
                    <span className="text-xs text-[#bfb191] block mb-1">محتوى الأسمنت للمتر المكعب مونة</span>
                    <select value={plasterCementMix} onChange={(e) => setPlasterCementMix(e.target.value)} className="surface-input w-full h-10 rounded-xl px-3 text-xs">
                      <option value="300">داخلي (300 كجم = 6 شكاير/م³)</option>
                      <option value="350">خارجي / قياسي (350 كجم = 7 شكاير/م³)</option>
                      <option value="400">واجهات قوية / طرطشة (400 كجم = 8 شكاير/م³)</option>
                    </select>
                  </label>
                </>
              )}

              {cat === 'paint' && (
                <>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">أوجه المعجون</span>
                    <input type="number" min={0} max={5} value={puttyCoats} onChange={(e) => setPuttyCoats(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">أوجه الدهان</span>
                    <input type="number" min={1} max={5} value={paintCoats} onChange={(e) => setPaintCoats(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">معدل الفرد (م² / لتر)</span>
                    <input type="number" step="1" value={paintCoverage} onChange={(e) => setPaintCoverage(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                </>
              )}

              {cat === 'tiles' && (
                <>
                  <div className="sm:col-span-3 flex flex-wrap gap-1.5">
                    {[
                      [30, 30, 11],
                      [40, 40, 6],
                      [50, 50, 4],
                      [60, 60, 4],
                      [60, 120, 2],
                    ].map(([w, h, b]) => (
                      <button
                        key={`${w}x${h}`}
                        type="button"
                        onClick={() => {
                          setTileWcm(String(w));
                          setTileHcm(String(h));
                          setTilesPerBox(String(b));
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border cursor-pointer ${
                          Number(tileWcm) === w && Number(tileHcm) === h
                            ? 'bg-[#e2b859] text-[#140f05] border-[#e2b859] font-bold'
                            : 'bg-[#0e0b07] text-[#e8d9b5] border-[#e2b859]/25'
                        }`}
                      >
                        {w}×{h} سم
                      </button>
                    ))}
                  </div>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">طول × عرض البلاطة (سم)</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input type="number" value={tileWcm} onChange={(e) => setTileWcm(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-2 font-mono text-xs text-center" />
                      <input type="number" value={tileHcm} onChange={(e) => setTileHcm(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-2 font-mono text-xs text-center" />
                    </div>
                  </label>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">بلاطات الكرتونة</span>
                    <input type="number" min={1} value={tilesPerBox} onChange={(e) => setTilesPerBox(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">طريقة التثبيت</span>
                    <select value={tileMethod} onChange={(e) => setTileMethod(e.target.value as 'mortar' | 'adhesive')} className="surface-input w-full h-10 rounded-xl px-2.5 text-xs">
                      <option value="adhesive">مادة لاصقة (شيكارة 20 كجم)</option>
                      <option value="mortar">مونة (أسمنت + رمل)</option>
                    </select>
                  </label>
                  <label className="block min-w-0 sm:col-span-3">
                    <span className="text-xs text-[#bfb191] block mb-1">طول الوزرة / النعلات (م.ط — اختياري)</span>
                    <input type="number" step="0.5" value={skirtingM} onChange={(e) => setSkirtingM(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                </>
              )}

              {cat === 'gypsum' && (
                <label className="block min-w-0 sm:col-span-3">
                  <span className="text-xs text-[#bfb191] block mb-1">مساحة اللوح الواحد (القياسي 1.2×2.4 = 2.88 م²)</span>
                  <input type="number" step="0.01" value={gypsumBoardArea} onChange={(e) => setGypsumBoardArea(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                </label>
              )}

              {cat === 'insulation' && (
                <>
                  <label className="block min-w-0 sm:col-span-2">
                    <span className="text-xs text-[#bfb191] block mb-1">نوع العزل</span>
                    <select value={insulType} onChange={(e) => setInsulType(e.target.value as 'roll' | 'liquid' | 'board')} className="surface-input w-full h-10 rounded-xl px-3 text-xs">
                      <option value="roll">لفات بيتومين / ممبرين (1×10 م)</option>
                      <option value="liquid">عزل سائل / دهان مائي (بستلة 20 كجم)</option>
                      <option value="board">ألواح فوم / صوف صخري (60×120 سم)</option>
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">نسبة الركوب (%)</span>
                    <input type="number" value={insulOverlap} onChange={(e) => setInsulOverlap(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                  </label>
                </>
              )}

              {cat === 'flooring' && (
                <>
                  <label className="block min-w-0">
                    <span className="text-xs text-[#bfb191] block mb-1">النوع</span>
                    <select value={floorType} onChange={(e) => setFloorType(e.target.value as 'screed' | 'hdf')} className="surface-input w-full h-10 rounded-xl px-2.5 text-xs">
                      <option value="screed">سكريد / لياسة أرضيات</option>
                      <option value="hdf">باركيه HDF</option>
                    </select>
                  </label>
                  {floorType === 'screed' ? (
                    <label className="block min-w-0 sm:col-span-2">
                      <span className="text-xs text-[#bfb191] block mb-1">سُمك السكريد (سم)</span>
                      <input type="number" step="0.5" value={screedCm} onChange={(e) => setScreedCm(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                    </label>
                  ) : (
                    <>
                      <label className="block min-w-0">
                        <span className="text-xs text-[#bfb191] block mb-1">مساحة العلبة (م²)</span>
                        <input type="number" step="0.01" value={hdfBoxM2} onChange={(e) => setHdfBoxM2(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                      </label>
                      <label className="block min-w-0">
                        <span className="text-xs text-[#bfb191] block mb-1">طول النعلات (م.ط)</span>
                        <input type="number" step="0.5" value={skirtingM} onChange={(e) => setSkirtingM(e.target.value)} dir="ltr" className="surface-input w-full min-w-0 h-10 rounded-xl px-3 font-mono text-sm" />
                      </label>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Instant Result Panel */}
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between text-xs text-[#cbb88c] border-b border-[#e2b859]/15 pb-2">
              <span>الصافي: <strong className="text-[#fae8b2] font-mono">{formatNumber(netArea, 1)} م²</strong></span>
              <span>مع الهالك: <strong className="text-[#e2b859] font-mono">{formatNumber(effArea, 1)} م²</strong></span>
            </div>

            {cat === 'plaster' && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                  <p className="text-[11px] text-[#bfb191]">أسمنت</p>
                  <p className="font-mono font-bold text-lg text-[#fae8b2]">{plasterRes.bags} شيكارة</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">رمل</p>
                  <p className="font-mono font-bold text-lg text-[#faf4e6]">{formatNumber(plasterRes.sandM3, 2)} م³</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">مياه</p>
                  <p className="font-mono font-bold text-lg text-[#7dd3fc]">{plasterRes.waterL} لتر</p>
                </div>
              </div>
            )}

            {cat === 'paint' && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">سيلر / أساس</p>
                  <p className="font-mono font-bold text-base text-[#faf4e6]">{paintRes.primerL} لتر</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">معجون</p>
                  <p className="font-mono font-bold text-base text-[#fae8b2]">{paintRes.puttyKg} كجم</p>
                  <p className="text-[10px] text-[#96896d]">{paintRes.puttyBuckets} بستلة 15ك</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                  <p className="text-[11px] text-[#bfb191]">دهان</p>
                  <p className="font-mono font-bold text-base text-[#e2b859]">{paintRes.paintL} لتر</p>
                  <p className="text-[10px] text-[#96896d]">{paintRes.paintBuckets18} بستلة 18ل</p>
                </div>
              </div>
            )}

            {cat === 'tiles' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                  <p className="text-[11px] text-[#bfb191]">عدد الكراتين</p>
                  <p className="font-mono font-bold text-lg text-[#fae8b2]">{tileRes.boxes}</p>
                  <p className="text-[10px] text-[#96896d]">{tileRes.tilesCount} بلاطة</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">{tileMethod === 'adhesive' ? 'لاصق 20ك' : 'أسمنت'}</p>
                  <p className="font-mono font-bold text-lg text-[#faf4e6]">
                    {tileMethod === 'adhesive' ? tileRes.adhesiveBags : tileRes.cementBags} شيكارة
                  </p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">جراوت / سقية</p>
                  <p className="font-mono font-bold text-lg text-[#7dd3fc]">{tileRes.groutKg} كجم</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">{tileMethod === 'mortar' ? 'رمل' : 'نعلات'}</p>
                  <p className="font-mono font-bold text-lg text-[#faf4e6]">
                    {tileMethod === 'mortar' ? `${formatNumber(tileRes.sandM3, 2)} م³` : `${tileRes.skirtM} م`}
                  </p>
                </div>
              </div>
            )}

            {cat === 'gypsum' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                  <p className="text-[11px] text-[#bfb191]">ألواح جبس</p>
                  <p className="font-mono font-bold text-lg text-[#fae8b2]">{gypsumRes.boards} لوح</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">أوميجا / شانيل</p>
                  <p className="font-mono font-bold text-sm text-[#faf4e6]">{gypsumRes.furringM} / {gypsumRes.mainChannelM} م</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">زوايا / تيش</p>
                  <p className="font-mono font-bold text-sm text-[#faf4e6]">{gypsumRes.angleM} م / {gypsumRes.hangers}</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">معجون / مسامير</p>
                  <p className="font-mono font-bold text-sm text-[#7dd3fc]">{gypsumRes.jointKg} كجم / {gypsumRes.screws}</p>
                </div>
              </div>
            )}

            {cat === 'insulation' && (
              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                  <p className="text-[11px] text-[#bfb191]">{insulRes.primaryLabel}</p>
                  <p className="font-mono font-bold text-lg text-[#fae8b2]">{insulRes.primaryVal}</p>
                </div>
                <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                  <p className="text-[11px] text-[#bfb191]">{insulRes.secLabel}</p>
                  <p className="font-mono font-bold text-lg text-[#7dd3fc]">{insulRes.secVal}</p>
                </div>
              </div>
            )}

            {cat === 'flooring' && (
              <div className="grid grid-cols-3 gap-2.5 text-center">
                {floorType === 'screed' ? (
                  <>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                      <p className="text-[11px] text-[#bfb191]">الحجم</p>
                      <p className="font-mono font-bold text-lg text-[#fae8b2]">{formatNumber(floorRes.vol, 2)} م³</p>
                    </div>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                      <p className="text-[11px] text-[#bfb191]">أسمنت</p>
                      <p className="font-mono font-bold text-lg text-[#faf4e6]">{floorRes.bags} شيكارة</p>
                    </div>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                      <p className="text-[11px] text-[#bfb191]">رمل</p>
                      <p className="font-mono font-bold text-lg text-[#7dd3fc]">{formatNumber(floorRes.sand, 2)} م³</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/35 p-3">
                      <p className="text-[11px] text-[#bfb191]">علب HDF</p>
                      <p className="font-mono font-bold text-lg text-[#fae8b2]">{floorRes.boxes} علبة</p>
                    </div>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                      <p className="text-[11px] text-[#bfb191]">فوم عازل</p>
                      <p className="font-mono font-bold text-lg text-[#faf4e6]">{floorRes.foamM2} م²</p>
                    </div>
                    <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3">
                      <p className="text-[11px] text-[#bfb191]">نعلات</p>
                      <p className="font-mono font-bold text-lg text-[#7dd3fc]">{floorRes.skirt} م.ط</p>
                    </div>
                  </>
                )}
              </div>
            )}

            {estCost > 0 && (
              <p className="text-center text-sm font-display font-bold text-emerald-300 bg-emerald-950/25 border border-emerald-500/30 rounded-xl py-2">
                التكلفة التقديرية للبند: <span className="font-mono">{formatNumber(estCost, 2)}</span>
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={addToJob}
                className="gold-btn min-h-[46px] rounded-xl text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة لقائمة المشروع ({job.items.length})</span>
              </button>
              <button
                type="button"
                onClick={saveToFiles}
                className="gold-outline-btn min-h-[46px] rounded-xl text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ في ملفاتي</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Project List */}
      {view === 'job' && (
        <div className="space-y-4">
          <div className="gold-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={job.projectName}
                onChange={(e) => setJob((prev) => ({ ...prev, projectName: e.target.value }))}
                placeholder="اسم المشروع"
                className="surface-input flex-1 min-w-[160px] h-10 rounded-xl px-3 text-sm font-display font-bold"
              />
              <button
                type="button"
                onClick={exportCsv}
                className="gold-outline-btn h-10 px-3 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>

            {job.items.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#bfb191] space-y-2">
                <p>القائمة فاضية — احسب أي بند تشطيبات واضغط «إضافة لقائمة المشروع» عشان تجمع إجمالي الشقة أو المشروع كله.</p>
                <button type="button" onClick={() => setView('calc')} className="gold-btn px-4 h-9 rounded-xl text-xs cursor-pointer">
                  افتح الحاسبة
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {job.items.map((it) => (
                  <div key={it.id} className="rounded-xl bg-[#0b0906] border border-[#e2b859]/20 p-3 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-[#fae8b2] truncate">{it.label}</span>
                        <span className="text-[10px] text-[#96896d] shrink-0">{it.catName}</span>
                      </div>
                      <p className="text-[11px] text-[#cbb88c] mt-1 leading-relaxed">{it.summary}</p>
                      <div className="flex flex-wrap gap-x-3 text-[11px] font-mono mt-1">
                        <span className="text-[#faf4e6]">المساحة: {formatNumber(it.areaM2, 1)} م²</span>
                        {it.cost > 0 && <span className="text-emerald-300">التكلفة: {formatNumber(it.cost, 2)}</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setJob((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== it.id) }))}
                      className="text-[#96896d] hover:text-red-400 p-2 cursor-pointer shrink-0"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {job.items.length > 0 && (
            <div className="gold-card rounded-2xl p-4 space-y-3 border-[#e2b859]/50">
              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div>
                  <p className="text-[11px] text-[#bfb191]">إجمالي المساحات</p>
                  <p className="font-mono font-bold text-lg text-[#fae8b2]">{formatNumber(jobTotals.totalArea, 1)} م²</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#bfb191]">إجمالي التكلفة</p>
                  <p className="font-mono font-bold text-lg text-emerald-300">
                    {jobTotals.totalCost > 0 ? formatNumber(jobTotals.totalCost, 2) : '—'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={saveToFiles}
                  className="gold-btn min-h-[44px] rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ الإجمالي</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJob((prev) => ({ ...prev, items: [] }));
                    onToast('تم مسح القائمة.', 'info');
                  }}
                  className="min-h-[44px] rounded-xl border border-red-500/40 text-red-300 text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-red-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>مسح الكل</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
