import React, { useMemo, useState } from 'react';
import { Save, Plus, Trash2, Download } from 'lucide-react';
import { SavedRecord } from '../types';
import { downloadTextFile, formatNumber } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

type BoqTab = 'concrete' | 'rebar' | 'masonry';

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
    } else {
      onSaveRecord({
        type: 'boq',
        title: `حصر مباني (${formatNumber(masonryRes.netArea)} م²)`,
        summary: `${masonryRes.blocks} طوبة / بلوك`,
        details: `مونة: ${formatNumber(masonryRes.mortarM3)} م³ · أسمنت: ${masonryRes.cementBags} شيكارة`,
      });
    }
    onToast('تم حفظ الحصر في ملفاتي.', 'success');
  };

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title="حصر كميات"
        subtitle="حساب مواد الخرسانة، حديد التسليح، والمباني بدقة"
        onBack={onBack}
      />

      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'concrete' as const, label: 'خرسانة' },
          { id: 'rebar' as const, label: 'حديد تسليح' },
          { id: 'masonry' as const, label: 'مباني وطوب' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] rounded-xl text-sm font-display font-semibold cursor-pointer ${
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
        <div className="gold-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">حجم الخرسانة (م³)</span>
              <input
                type="number"
                value={concVol}
                onChange={(e) => setConcVol(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">شكائر الأسمنت / م³</span>
              <select
                value={cementPerM3}
                onChange={(e) => setCementPerM3(e.target.value)}
                className="surface-input w-full min-h-[48px] rounded-xl px-3 text-sm"
              >
                <option value="5">5 شكائر (250 كجم/م³)</option>
                <option value="6">6 شكائر (300 كجم/م³)</option>
                <option value="7">7 شكائر (350 كجم/م³)</option>
                <option value="8">8 شكائر (400 كجم/م³)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">نسبة الهالك (%)</span>
              <input
                type="number"
                value={wastePct}
                onChange={(e) => setWastePct(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'أسمنت (50 كجم)', val: `${concreteRes.bags} شيكارة` },
              { label: 'رمل نظيف', val: `${formatNumber(concreteRes.sand)} م³` },
              { label: 'زلط / سن', val: `${formatNumber(concreteRes.gravel)} م³` },
              { label: 'ماء خلط', val: `${formatNumber(concreteRes.water, 0)} لتر` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3.5 text-center">
                <p className="text-xs text-[#bfb191]">{item.label}</p>
                <p className="font-mono font-bold text-lg text-[#fae8b2] mt-1 tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'rebar' && (
        <div className="gold-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">قطر السيخ (مم)</span>
              <select
                value={barDia}
                onChange={(e) => setBarDia(e.target.value)}
                className="surface-input w-full min-h-[48px] rounded-xl px-3 font-mono text-sm"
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
              <span className="text-sm text-[#bfb191] block mb-1.5">طول السيخ (م)</span>
              <input
                type="number"
                value={barLen}
                onChange={(e) => setBarLen(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">عدد الأسياخ</span>
              <input
                type="number"
                value={barCount}
                onChange={(e) => setBarCount(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[48px] rounded-xl px-4 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'وزن المتر الطولي', val: `${formatNumber(rebarRes.unitWeight, 3)} كجم` },
              { label: 'الطول الإجمالي', val: `${formatNumber(rebarRes.totalLen, 1)} م` },
              { label: 'الوزن بالكيلو', val: `${formatNumber(rebarRes.totalKg)} كجم` },
              { label: 'الوزن بالطن', val: `${formatNumber(rebarRes.totalTon, 3)} طن` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3.5 text-center">
                <p className="text-xs text-[#bfb191]">{item.label}</p>
                <p className="font-mono font-bold text-lg text-[#fae8b2] mt-1 tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#96896d] text-center">المعادلة القياسية المعتمدة: وزن المتر = (D²) / 162 كجم/م</p>
        </div>
      )}

      {tab === 'masonry' && (
        <div className="gold-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">طول الجدار (م)</span>
              <input
                type="number"
                value={wallLen}
                onChange={(e) => setWallLen(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">ارتفاع الجدار (م)</span>
              <input
                type="number"
                value={wallH}
                onChange={(e) => setWallH(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">فتحات (م²)</span>
              <input
                type="number"
                value={openArea}
                onChange={(e) => setOpenArea(e.target.value)}
                dir="ltr"
                className="surface-input w-full min-h-[46px] rounded-xl px-3 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-sm text-[#bfb191] block mb-1.5">نوع البلوك</span>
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'صافي المساحة', val: `${formatNumber(masonryRes.netArea)} م²` },
              { label: 'عدد الطوب (+5%)', val: `${masonryRes.blocks}` },
              { label: 'حجم المونة', val: `${formatNumber(masonryRes.mortarM3)} م³` },
              { label: 'أسمنت المونة', val: `${masonryRes.cementBags} شيكارة` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3.5 text-center">
                <p className="text-xs text-[#bfb191]">{item.label}</p>
                <p className="font-mono font-bold text-lg text-[#fae8b2] mt-1 tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={saveCurrent}
        className="gold-btn w-full min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
      >
        <Save className="w-4 h-4" />
        <span>حفظ نتيجة الحصر في ملفاتي</span>
      </button>
    </div>
  );
}

interface LevelRow {
  id: string;
  station: string;
  bs: string;
  fs: string;
}

export function LevelsSurveyScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [bmRl, setBmRl] = useState('100.00');
  const [rows, setRows] = useState<LevelRow[]>([
    { id: '1', station: 'BM-1', bs: '1.425', fs: '' },
    { id: '2', station: 'PT-1', bs: '', fs: '1.850' },
    { id: '3', station: 'PT-2', bs: '1.610', fs: '1.210' },
    { id: '4', station: 'PT-3', bs: '', fs: '2.040' },
  ]);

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

  const exportCsv = () => {
    const header = 'Station,BS,HI,FS,RL\n';
    const body = computed.out
      .map((r) => `${r.station},${r.bs ?? ''},${r.hi !== null ? r.hi.toFixed(3) : ''},${r.fs ?? ''},${r.rl.toFixed(3)}`)
      .join('\n');
    downloadTextFile('levels-survey.csv', header + body, 'text/csv;charset=utf-8');
    onToast('تم تصدير جدول المناسيب بصيغة CSV.', 'success');
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="مناسيب"
        subtitle="حساب فروق المناسيب وميزان القامة بطريقة سطح الميزان (HI)"
        onBack={onBack}
      />

      <div className="gold-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <label className="block w-full sm:w-60">
          <span className="text-sm text-[#bfb191] block mb-1.5">منسوب الروبير المرجعي (BM RL)</span>
          <input
            type="number"
            step="0.001"
            value={bmRl}
            onChange={(e) => setBmRl(e.target.value)}
            dir="ltr"
            className="surface-input w-full min-h-[46px] rounded-xl px-4 font-mono text-lg tabular-nums"
          />
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                { id: String(Date.now()), station: `PT-${prev.length}`, bs: '', fs: '1.500' },
              ])
            }
            className="gold-outline-btn min-h-[46px] px-4 rounded-xl text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة نقطة</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="gold-outline-btn min-h-[46px] px-4 rounded-xl text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Table */}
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

      {/* Verification summary */}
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
    </div>
  );
}
