import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Route,
  Building2,
  Landmark,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  Calculator,
  Ruler,
  MessageSquare,
  ListOrdered,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Target,
  ClipboardCheck,
} from 'lucide-react';
import { ScreenHeader } from './UiPrimitives';
import { FULL_SURVEY_WORKS, WorkId } from '../data/surveyWorksFull';

type InnerTab = 'stages' | 'limits' | 'tips';

function getWorkIcon(id: WorkId): React.ReactNode {
  switch (id) {
    case 'sewage':
      return <Droplets className="w-5 h-5" />;
    case 'roads':
      return <Route className="w-5 h-5" />;
    case 'construction':
      return <Building2 className="w-5 h-5" />;
    case 'bridges':
      return <Landmark className="w-5 h-5" />;
    case 'steel':
      return <Wrench className="w-5 h-5" />;
  }
}

export function SurveyWorksScreen({ onBack }: { onBack: () => void }) {
  const [activeId, setActiveId] = useState<WorkId>('sewage');
  const [innerTab, setInnerTab] = useState<InnerTab>('stages');
  const [openStages, setOpenStages] = useState<Record<number, boolean>>({ 0: true });

  const activeWork = useMemo(
    () => FULL_SURVEY_WORKS.find((w) => w.id === activeId) ?? FULL_SURVEY_WORKS[0],
    [activeId]
  );

  const allOpen = useMemo(
    () => activeWork.stages.every((_, i) => Boolean(openStages[i])),
    [activeWork.stages, openStages]
  );

  const toggleStage = (idx: number) => {
    setOpenStages((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleAllStages = () => {
    if (allOpen) {
      setOpenStages({ 0: true });
    } else {
      const next: Record<number, boolean> = {};
      activeWork.stages.forEach((_, i) => {
        next[i] = true;
      });
      setOpenStages(next);
    }
  };

  const switchWork = (id: WorkId) => {
    setActiveId(id);
    setInnerTab('stages');
    setOpenStages({ 0: true });
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="أعمال مساحة — بالتفصيل وببساطة"
        subtitle="كل شغلانة كاملة من أول يوم لحد التسليم بكلام سهل ومن واقع الموقع"
        onBack={onBack}
      />

      {/* 5 Discipline Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {FULL_SURVEY_WORKS.map((w) => {
          const isActive = w.id === activeId;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => switchWork(w.id)}
              className={`min-h-[46px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-display font-bold cursor-pointer transition-all ${
                isActive ? 'gold-btn' : 'gold-outline-btn'
              }`}
            >
              {getWorkIcon(w.id)}
              <span>{w.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Main Card */}
      <section className="gold-card rounded-2xl p-4 sm:p-5 space-y-4 border-[#e2b859]/40">
        {/* Title + Instruments */}
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#e2b859]/15 border border-[#e2b859]/40 flex items-center justify-center text-[#fae8b2] shrink-0">
            {getWorkIcon(activeWork.id)}
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display font-extrabold text-lg sm:text-xl gold-text-gradient">
              {activeWork.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#e2b859] font-display font-semibold">
              {activeWork.tagline}
            </p>
            <p className="text-[11px] text-[#bfb191]">
              {activeWork.stages.length} مراحل كاملة من البداية للتسليم
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-[#cbb88c] font-display font-bold ml-1 flex items-center gap-1">
            <Ruler className="w-3.5 h-3.5 text-[#e2b859]" />
            هتحتاج إيه معاك؟
          </span>
          {activeWork.instruments.map((inst) => (
            <span
              key={inst}
              className="px-2.5 py-0.5 rounded-md bg-[#120f0a] border border-[#e2b859]/25 text-[#fae8b2]"
            >
              {inst}
            </span>
          ))}
        </div>

        {/* Two-Person Friendly Chat Intro */}
        <div className="space-y-2 pt-1">
          {activeWork.chat.map((line, idx) => {
            const isFriend = line.speaker === 'زميلك المسّاح';
            return (
              <div
                key={idx}
                className={`rounded-2xl p-3 flex items-start gap-2.5 border ${
                  isFriend
                    ? 'bg-[#141009] border-[#e2b859]/35 mr-3 sm:mr-6'
                    : 'bg-[#0e131b] border-[#38bdf8]/25 ml-3 sm:ml-6'
                }`}
              >
                <MessageSquare
                  className={`w-4 h-4 shrink-0 mt-1 ${
                    isFriend ? 'text-[#e2b859]' : 'text-[#7dd3fc]'
                  }`}
                />
                <div className="space-y-0.5">
                  <p
                    className={`text-[11px] font-display font-bold ${
                      isFriend ? 'text-[#fae8b2]' : 'text-[#7dd3fc]'
                    }`}
                  >
                    {line.speaker}:
                  </p>
                  <p className="text-xs sm:text-sm text-[#f3ead6] leading-relaxed">{line.text}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean 3-Tab Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#0a0805] p-1 rounded-xl border border-[#e2b859]/20">
          {(
            [
              {
                id: 'stages',
                label: 'كل المراحل بالتفصيل',
                icon: <ListOrdered className="w-3.5 h-3.5 hidden sm:inline" />,
              },
              {
                id: 'limits',
                label: 'المسموح والحسبة',
                icon: <ShieldCheck className="w-3.5 h-3.5 hidden sm:inline" />,
              },
              {
                id: 'tips',
                label: 'أغلاط ونصايح',
                icon: <AlertTriangle className="w-3.5 h-3.5 hidden sm:inline" />,
              },
            ] as Array<{ id: InnerTab; label: string; icon: React.ReactNode }>
          ).map((t) => {
            const active = innerTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInnerTab(t.id)}
                className={`h-9 rounded-lg text-[11px] sm:text-xs font-display font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                  active ? 'bg-[#e2b859] text-[#140f05]' : 'text-[#cbb88c] hover:text-[#faf4e6]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Full Detailed Collapsible Stages */}
        {innerTab === 'stages' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs px-0.5">
              <span className="text-[#bfb191]">
                افتح أي مرحلة واقرأها خطوة بخطوة براحتك
              </span>
              <button
                type="button"
                onClick={toggleAllStages}
                className="text-[#e2b859] hover:text-[#fae8b2] font-display font-bold underline underline-offset-4 cursor-pointer"
              >
                {allOpen ? 'اقفل الباقي' : 'افتح كل المراحل'}
              </button>
            </div>

            <div className="space-y-2.5">
              {activeWork.stages.map((st, idx) => {
                const isOpen = Boolean(openStages[idx]);
                return (
                  <article
                    key={st.title}
                    className={`rounded-2xl overflow-hidden border transition-colors ${
                      isOpen
                        ? 'bg-[#0e0c08] border-[#e2b859]/45'
                        : 'bg-[#0b0906] border-[#e2b859]/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleStage(idx)}
                      className="w-full p-3.5 sm:p-4 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-[#16120b]/70 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-xl bg-[#e2b859]/20 border border-[#e2b859]/45 text-[#fae8b2] font-mono font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-display font-extrabold text-sm sm:text-base text-[#fae8b2]">
                            {st.title}
                          </h3>
                          <p className="text-[11px] sm:text-xs text-[#cbb88c] leading-relaxed">
                            {st.goal}
                          </p>
                        </div>
                      </div>
                      <span className="w-8 h-8 rounded-lg bg-[#14110b] border border-[#e2b859]/25 text-[#e2b859] flex items-center justify-center shrink-0">
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-3.5 sm:px-4 pb-4 pt-2 border-t border-[#e2b859]/15 space-y-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#e2b859]">
                          <Target className="w-3.5 h-3.5" />
                          <span>بتعمل إيه بالظبط؟</span>
                        </div>

                        <ol className="space-y-2">
                          {st.steps.map((line, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2.5 text-xs sm:text-sm text-[#f3ead6] leading-relaxed"
                            >
                              <span className="w-5 h-5 rounded-full bg-[#1a150b] border border-[#e2b859]/35 text-[#e2b859] font-mono font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                {i + 1}
                              </span>
                              <span>{line}</span>
                            </li>
                          ))}
                        </ol>

                        <div className="rounded-xl bg-[#0d1a12] border border-[#22c55e]/35 p-3 flex items-start gap-2">
                          <ClipboardCheck className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                          <p className="text-xs sm:text-sm text-[#dcfce7] leading-relaxed">
                            <strong className="font-display text-[#86efac]">
                              تشييك سريع قبل ما تمشي:{' '}
                            </strong>
                            {st.checkBeforeLeaving}
                          </p>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Simple Tolerances + Plain Math */}
        {innerTab === 'limits' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#0d0b08] border border-[#e2b859]/25 overflow-hidden">
              <div className="p-3 border-b border-[#e2b859]/15">
                <h3 className="font-display font-bold text-sm text-[#fae8b2]">
                  مسموحلك فرق كام؟ (السماحيات)
                </h3>
              </div>
              <div className="divide-y divide-[#e2b859]/10 text-xs sm:text-sm">
                {activeWork.tolerances.map((t) => (
                  <div
                    key={t.item}
                    className="p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-[#ece1c6] font-display">{t.item}</span>
                    <span className="font-mono font-bold text-[#86efac] bg-emerald-950/40 border border-emerald-500/25 px-2.5 py-0.5 rounded-md">
                      {t.limit}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display font-bold text-sm text-[#7dd3fc] flex items-center gap-1.5">
                <Calculator className="w-4 h-4" />
                <span>الحسبات البسيطة اللي بتحتاجها</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeWork.formulas.map((f) => (
                  <div
                    key={f.label}
                    className="rounded-xl bg-[#0b0d14] border border-[#38bdf8]/25 p-3 space-y-1.5"
                  >
                    <p className="font-display font-bold text-xs text-[#faf4e6]">{f.label}</p>
                    <p className="text-xs text-[#d6c7a1]">{f.plain}</p>
                    <p className="text-[11px] text-[#86efac]">مثال: {f.example}</p>
                    <p className="font-mono text-[10px] text-[#7dd3fc] pt-0.5" dir="ltr">
                      {f.eq}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Mistakes & Tips */}
        {innerTab === 'tips' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#1a0e0e] border border-[#ef4444]/35 p-3.5 space-y-2">
              <h3 className="font-display font-bold text-sm text-[#fca5a5] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>خلي بالك من الغلطات دي</span>
              </h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-[#fee2e2] leading-relaxed">
                {activeWork.mistakes.map((m, i) => (
                  <li key={i}>• {m}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-[#0d1710] border border-[#22c55e]/30 p-3.5 space-y-2">
              <h3 className="font-display font-bold text-sm text-[#86efac] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>نصايح تريّحك في الموقع</span>
              </h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-[#dcfce7] leading-relaxed">
                {activeWork.tips.map((t, i) => (
                  <li key={i}>• {t}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
