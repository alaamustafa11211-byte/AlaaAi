import React, { useMemo, useState } from 'react';
import {
  Search,
  BookOpen,
  Radio,
  Ruler,
  Crosshair,
  Plane,
  AlertTriangle,
  CheckCircle2,
  Calculator,
  ChevronDown,
  ChevronUp,
  Layers,
  Wrench,
  Lightbulb,
  Sparkles,
  ArrowDownLeft,
  ScanLine,
  MonitorSmartphone,
  Award,
  MessageSquare,
  ClipboardCheck,
  Target,
} from 'lucide-react';
import { ScreenHeader } from './UiPrimitives';
import {
  DEVICE_CATEGORIES,
  DeviceCategoryId,
  JOB_MATCHER,
  SIMPLE_DEVICE_GUIDES,
  SimpleDeviceGuide,
} from '../data/simpleSurveyGuide';
import { DEVICE_FIELD_LESSONS } from '../data/surveyDeviceLessons';

type InnerTab = 'brands' | 'pages' | 'howto';

function getCategoryIcon(cat: DeviceCategoryId): React.ReactNode {
  switch (cat) {
    case 'total':
      return <Crosshair className="w-3.5 h-3.5" />;
    case 'gps':
      return <Radio className="w-3.5 h-3.5" />;
    case 'level':
      return <Ruler className="w-3.5 h-3.5" />;
    case 'scanstation':
      return <ScanLine className="w-3.5 h-3.5" />;
    case 'laser':
      return <Layers className="w-3.5 h-3.5" />;
    case 'drone':
      return <Plane className="w-3.5 h-3.5" />;
    case 'tools':
      return <Wrench className="w-3.5 h-3.5" />;
    case 'math':
      return <Calculator className="w-3.5 h-3.5" />;
    default:
      return <BookOpen className="w-3.5 h-3.5" />;
  }
}

function getDeviceAccent(cat: SimpleDeviceGuide['cat']): string {
  switch (cat) {
    case 'total':
      return 'bg-[#e2b859]/15 border-[#e2b859]/40 text-[#fae8b2]';
    case 'gps':
      return 'bg-[#22c55e]/15 border-[#22c55e]/35 text-[#86efac]';
    case 'level':
      return 'bg-[#38bdf8]/15 border-[#38bdf8]/35 text-[#7dd3fc]';
    case 'scanstation':
      return 'bg-[#14b8a6]/15 border-[#14b8a6]/35 text-[#99f6e4]';
    case 'laser':
      return 'bg-[#f43f5e]/15 border-[#f43f5e]/35 text-[#fecdd3]';
    case 'drone':
      return 'bg-[#06b6d4]/15 border-[#06b6d4]/35 text-[#a5f3fc]';
    case 'tools':
      return 'bg-[#f59e0b]/15 border-[#f59e0b]/35 text-[#fde68a]';
    case 'math':
      return 'bg-[#818cf8]/15 border-[#818cf8]/35 text-[#c7d2fe]';
  }
}

export function SurveyingLibraryScreen({ onBack }: { onBack: () => void }) {
  const [cat, setCat] = useState<DeviceCategoryId>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>('total');
  const [innerTabs, setInnerTabs] = useState<Record<string, InnerTab>>({});
  const [openLessons, setOpenLessons] = useState<Record<string, boolean>>({});
  const [showMatcher, setShowMatcher] = useState(true);
  const [pickedJobId, setPickedJobId] = useState<string>(JOB_MATCHER[0].id);

  const isLessonOpen = (guideId: string, idx: number) => {
    const key = `${guideId}-${idx}`;
    return key in openLessons ? openLessons[key] : idx === 0;
  };

  const toggleLesson = (guideId: string, idx: number) => {
    const key = `${guideId}-${idx}`;
    setOpenLessons((prev) => ({ ...prev, [key]: !isLessonOpen(guideId, idx) }));
  };

  const pickedJob = useMemo(
    () => JOB_MATCHER.find((j) => j.id === pickedJobId) ?? JOB_MATCHER[0],
    [pickedJobId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SIMPLE_DEVICE_GUIDES.filter((g) => {
      if (cat !== 'all' && g.cat !== cat) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.englishName.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.chatIntro.some((c) => c.text.toLowerCase().includes(q)) ||
        g.brands.some(
          (b) =>
            b.brand.toLowerCase().includes(q) ||
            b.talk.toLowerCase().includes(q) ||
            b.famousModels.toLowerCase().includes(q)
        ) ||
        g.pages.some(
          (p) =>
            p.pageName.toLowerCase().includes(q) ||
            p.whatItDoes.toLowerCase().includes(q) ||
            (p.otherNames?.toLowerCase().includes(q) ?? false)
        ) ||
        g.howToSteps.some(
          (s) => s.title.toLowerCase().includes(q) || s.talk.toLowerCase().includes(q)
        )
      );
    });
  }, [cat, query]);

  const activeTabFor = (id: string): InnerTab => innerTabs[id] ?? 'brands';

  const setTabFor = (id: string, tab: InnerTab) => {
    setInnerTabs((prev) => ({ ...prev, [id]: tab }));
  };

  const jumpToGuide = (guideId: string) => {
    setCat('all');
    setQuery('');
    setOpenId(guideId);
    setTabFor(guideId, 'brands');
    setTimeout(() => {
      document.getElementById(`guide-card-${guideId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  return (
    <div className="animate-panel space-y-5 max-w-4xl mx-auto">
      <ScreenHeader
        title="تعليم المساحة — قعدة صحاب"
        subtitle="كل جهاز بماركاته (سوكيا، لايكا، توبكون، تريمبل، نيكون...) وكل صفحة جوه شاشته بالبلدي"
        onBack={onBack}
      />

      {/* Quick Job Matcher */}
      <section className="gold-card rounded-2xl p-4 sm:p-5 border-[#e2b859]/40 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/35 text-[#fae8b2] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-extrabold text-sm sm:text-base text-[#fae8b2]">
                معاك شغلانة ومحتار تجيب أنهي جهاز؟
              </h2>
              <p className="text-xs text-[#cbb88c] leading-relaxed">
                اضغط على نوع الشغلانة وهقولك الجهاز والماركات اللي تمشيك صح.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowMatcher((v) => !v)}
            className="h-8 px-2.5 rounded-lg bg-[#14110b] border border-[#e2b859]/25 text-[#e2b859] text-[11px] font-display font-bold shrink-0 cursor-pointer flex items-center gap-1"
          >
            <span>{showMatcher ? 'إخفاء' : 'افتح'}</span>
            {showMatcher ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {showMatcher && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {JOB_MATCHER.map((item) => {
                const active = item.id === pickedJobId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPickedJobId(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-display font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#e2b859] text-[#140f05]'
                        : 'bg-[#120f09] border border-[#e2b859]/25 text-[#e8d9b5] hover:border-[#e2b859]/60'
                    }`}
                  >
                    {item.job}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#0c0a06] border border-[#e2b859]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs text-[#a89a7a]">اللي يمشّيك زي الفل:</p>
                <p className="font-display font-extrabold text-sm sm:text-base text-[#faf4e6]">
                  {pickedJob.recommendedDevice}
                </p>
                <p className="text-xs font-display text-[#e2b859]">{pickedJob.recommendedBrands}</p>
                <p className="text-xs text-[#d6c7a1] leading-relaxed">{pickedJob.why}</p>
              </div>
              <button
                type="button"
                onClick={() => jumpToGuide(pickedJob.targetGuideId)}
                className="h-9 px-3.5 rounded-xl bg-[#e2b859]/18 hover:bg-[#e2b859]/28 border border-[#e2b859]/45 text-[#fae8b2] text-xs font-display font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span>احكيلي عنه</span>
                <ArrowDownLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Search & Category Chips */}
      <div className="gold-card rounded-2xl p-4 space-y-3 border-[#e2b859]/30">
        <div className="relative">
          <Search className="w-4 h-4 text-[#e2b859] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="دور على ماركة أو صفحة (مثلاً: سوكيا، لايكا، تريمبل، نيكون، Resection، سكان ستيشن)..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-[#0d0b08] border border-[#e2b859]/30 text-sm text-[#faf4e6] placeholder:text-[#8f8266] focus:border-[#e2b859] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DEVICE_CATEGORIES.map((c) => {
            const active = cat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCat(c.id)}
                className={`h-9 px-3 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#e2b859] text-[#140f05]'
                    : 'bg-[#15120c] border border-[#e2b859]/25 text-[#e8d9b5] hover:border-[#e2b859]/60'
                }`}
              >
                {getCategoryIcon(c.id)}
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Hint */}
      <div className="flex items-center justify-between text-xs text-[#bfb191] px-1">
        <span>
          المعروض: <strong className="text-[#fae8b2]">{filtered.length}</strong> أجهزة وموضوعات
        </span>
        <span>اضغط على الجهاز عشان تشوف الماركات وصفحاته</span>
      </div>

      {/* Device Cards */}
      <div className="space-y-3.5">
        {filtered.map((g) => {
          const isOpen = openId === g.id;
          const activeTab = activeTabFor(g.id);

          return (
            <article
              key={g.id}
              id={`guide-card-${g.id}`}
              className={`gold-card rounded-2xl overflow-hidden transition-colors scroll-mt-20 ${
                isOpen ? 'border-[#e2b859]/55' : 'border-[#e2b859]/25'
              }`}
            >
              {/* Card Header */}
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : g.id)}
                className="w-full p-4 sm:p-5 flex items-start justify-between gap-3 text-right cursor-pointer hover:bg-[#17130c]/60 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${getDeviceAccent(
                      g.cat
                    )}`}
                  >
                    {getCategoryIcon(g.cat)}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-extrabold text-base sm:text-lg text-[#faf4e6]">
                        {g.name}
                      </h2>
                      <span
                        className="text-[11px] font-mono text-[#a79a7d] bg-[#0c0a06] border border-[#e2b859]/20 px-2 py-0.5 rounded-md"
                        dir="ltr"
                      >
                        {g.englishName}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#e2b859] font-display font-semibold">
                      {g.tagline}
                    </p>
                    <p className="text-[11px] text-[#bfb191]">
                      {g.brands.length} {g.cat === 'math' ? 'قواعد' : 'ماركات وأنواع'} · {g.pages.length} {g.cat === 'tools' ? 'تفاصيل مهمة' : 'صفحات جوه الجهاز'} · حكاية من الموقع
                    </p>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#0d0b08] border border-[#e2b859]/25 text-[#e2b859] flex items-center justify-center shrink-0 mt-0.5">
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>

              {isOpen && (
                <div className="px-4 sm:px-5 pb-5 border-t border-[#e2b859]/15 space-y-4">
                  {/* Two-Person Friendly Chat Intro */}
                  <div className="mt-4 space-y-2.5">
                    {g.chatIntro.map((line, idx) => {
                      const isFriend = line.speaker === 'زميلك المسّاح';
                      return (
                        <div
                          key={idx}
                          className={`rounded-2xl p-3 sm:p-3.5 flex items-start gap-2.5 border ${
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
                          <div className="space-y-0.5 min-w-0">
                            <p
                              className={`text-[11px] font-display font-bold ${
                                isFriend ? 'text-[#fae8b2]' : 'text-[#7dd3fc]'
                              }`}
                            >
                              {line.speaker}:
                            </p>
                            <p className="text-xs sm:text-sm text-[#f3ead6] leading-relaxed">
                              {line.text}
                            </p>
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
                          id: 'brands',
                          label: g.cat === 'math' ? 'القواعد' : 'الماركات والأنواع',
                          icon: <Award className="w-3.5 h-3.5 hidden sm:inline" />,
                        },
                        {
                          id: 'pages',
                          label: g.cat === 'tools' ? 'أسرار القطع' : 'صفحات الجهاز',
                          icon: <MonitorSmartphone className="w-3.5 h-3.5 hidden sm:inline" />,
                        },
                        {
                          id: 'howto',
                          label: 'حكاية الشغل',
                          icon: <Lightbulb className="w-3.5 h-3.5 hidden sm:inline" />,
                        },
                      ] as Array<{ id: InnerTab; label: string; icon: React.ReactNode }>
                    ).map((t) => {
                      const selected = activeTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTabFor(g.id, t.id)}
                          className={`h-9 rounded-lg text-[11px] sm:text-xs font-display font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                            selected
                              ? 'bg-[#e2b859] text-[#140f05]'
                              : 'text-[#cbb88c] hover:text-[#faf4e6]'
                          }`}
                        >
                          {t.icon}
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* TAB 1: Brands & Used For */}
                  {activeTab === 'brands' && (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <p className="text-xs font-display font-bold text-[#cbb88c]">
                          بيعمل إيه في الموقع؟
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {g.usedFor.map((use, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-2 rounded-lg bg-[#0d0b08] border border-white/5 px-3 py-2 text-xs text-[#efe5cf]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0 mt-0.5" />
                              <span>{use}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="font-display font-bold text-sm text-[#fae8b2]">
                          {g.brandsTitle}:
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {g.brands.map((b, idx) => (
                            <div
                              key={idx}
                              className="rounded-xl bg-[#0d0b08] border border-[#e2b859]/25 p-3.5 space-y-2"
                            >
                              <div className="space-y-0.5">
                                <h4 className="font-display font-extrabold text-sm text-[#fae8b2]">
                                  {b.brand}
                                </h4>
                                <p className="text-[11px] text-[#e2b859]/90 font-display">
                                  {b.originAndRep}
                                </p>
                              </div>
                              <p className="text-xs text-[#f3ead6] leading-relaxed">{b.talk}</p>
                              <div className="rounded-lg bg-[#14110b] border border-white/5 px-2.5 py-2 space-y-1">
                                <p className="text-[11px] text-[#86efac]">
                                  <strong className="font-display">أحسن لـ:</strong> {b.bestFor}
                                </p>
                                <p className="text-[11px] font-mono text-[#7dd3fc]" dir="ltr">
                                  {b.famousModels}
                                </p>
                              </div>
                              {b.watchOut && (
                                <p className="text-[11px] text-[#fca5a5] leading-relaxed">
                                  خلي بالك: {b.watchOut}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: Internal Device Pages / Menus */}
                  {activeTab === 'pages' && (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <h3 className="font-display font-bold text-sm text-[#fae8b2]">
                          {g.pagesTitle}:
                        </h3>
                        <p className="text-xs text-[#cbb88c] leading-relaxed">{g.pagesNote}</p>
                      </div>

                      <div className="space-y-2.5">
                        {g.pages.map((p, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-[#0d0b08] border border-[#e2b859]/22 p-3.5 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-display font-extrabold text-sm text-[#fae8b2] flex items-center gap-2">
                                <span className="w-6 h-6 rounded-lg bg-[#e2b859]/20 border border-[#e2b859]/40 text-[#fae8b2] font-mono text-xs flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <span>{p.pageName}</span>
                              </h4>
                            </div>
                            {p.otherNames && (
                              <p
                                className="text-[11px] font-mono text-[#7dd3fc] bg-[#101622] border border-[#38bdf8]/20 rounded-lg px-2.5 py-1 inline-block"
                                dir="ltr"
                              >
                                {p.otherNames}
                              </p>
                            )}
                            <p className="text-xs sm:text-sm text-[#efe5cf] leading-relaxed">
                              {p.whatItDoes}
                            </p>
                            <p className="text-[11px] sm:text-xs text-[#86efac] leading-relaxed pt-0.5">
                              نصيحة صاحبي: {p.tip}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* TAB 3: Full Field Lessons, Real Story, Tips & Mistakes */}
                  {activeTab === 'howto' && (
                    <div className="space-y-4">
                      {/* Full Non-Abbreviated Field Lessons per Device */}
                      {(DEVICE_FIELD_LESSONS[g.id] ?? []).length > 0 && (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs px-0.5">
                            <span className="font-display font-bold text-[#fae8b2]">
                              كل شغلانة بتعملها بالجهاز ده بالتفصيل ({DEVICE_FIELD_LESSONS[g.id].length}):
                            </span>
                            <span className="text-[#bfb191]">افتح أي درس</span>
                          </div>
                          {DEVICE_FIELD_LESSONS[g.id].map((lesson, lIdx) => {
                            const lessonOpen = isLessonOpen(g.id, lIdx);
                            return (
                              <div
                                key={lesson.title}
                                className={`rounded-2xl overflow-hidden border transition-colors ${
                                  lessonOpen
                                    ? 'bg-[#0e0c08] border-[#e2b859]/45'
                                    : 'bg-[#0b0906] border-[#e2b859]/20'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleLesson(g.id, lIdx)}
                                  className="w-full p-3.5 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-[#16120b]/70 transition-colors"
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="w-7 h-7 rounded-xl bg-[#e2b859]/20 border border-[#e2b859]/45 text-[#fae8b2] font-mono font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                      {lIdx + 1}
                                    </span>
                                    <div className="min-w-0 space-y-0.5">
                                      <h4 className="font-display font-extrabold text-sm text-[#fae8b2]">
                                        {lesson.title}
                                      </h4>
                                      <p className="text-[11px] text-[#cbb88c] leading-relaxed">
                                        {lesson.goal}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="w-8 h-8 rounded-lg bg-[#14110b] border border-[#e2b859]/25 text-[#e2b859] flex items-center justify-center shrink-0">
                                    {lessonOpen ? (
                                      <ChevronUp className="w-4 h-4" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4" />
                                    )}
                                  </span>
                                </button>

                                {lessonOpen && (
                                  <div className="px-3.5 pb-4 pt-2 border-t border-[#e2b859]/15 space-y-3">
                                    <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#e2b859]">
                                      <Target className="w-3.5 h-3.5" />
                                      <span>الخطوات خطوة بخطوة:</span>
                                    </div>
                                    <ol className="space-y-2">
                                      {lesson.steps.map((stepText, sIdx) => (
                                        <li
                                          key={sIdx}
                                          className="flex items-start gap-2.5 text-xs sm:text-sm text-[#f3ead6] leading-relaxed"
                                        >
                                          <span className="w-5 h-5 rounded-full bg-[#1a150b] border border-[#e2b859]/35 text-[#e2b859] font-mono font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                            {sIdx + 1}
                                          </span>
                                          <span>{stepText}</span>
                                        </li>
                                      ))}
                                    </ol>
                                    <div className="rounded-xl bg-[#0d1a12] border border-[#22c55e]/35 p-3 flex items-start gap-2">
                                      <ClipboardCheck className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                                      <p className="text-xs sm:text-sm text-[#dcfce7] leading-relaxed">
                                        <strong className="font-display text-[#86efac]">
                                          تشييك سريع قبل ما تمشي:{' '}
                                        </strong>
                                        {lesson.check}
                                      </p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {g.formulas && g.formulas.length > 0 && (
                        <div className="rounded-xl bg-[#0b0d14] border border-[#38bdf8]/30 p-3.5 space-y-2">
                          <h3 className="font-display font-bold text-xs text-[#7dd3fc] flex items-center gap-1.5">
                            <Calculator className="w-3.5 h-3.5" />
                            حسبتها ببساطة:
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {g.formulas.map((f, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg bg-[#131824] border border-white/10 p-2.5 space-y-1"
                              >
                                <p className="text-xs font-display font-bold text-[#faf4e6]">
                                  {f.title}
                                </p>
                                <p className="text-[11px] text-[#d6c7a1]">{f.plainRule}</p>
                                <p className="text-[11px] text-[#86efac]">مثال: {f.example}</p>
                                {f.eq && (
                                  <p className="font-mono text-[10px] text-[#7dd3fc]" dir="ltr">
                                    {f.eq}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl bg-[#0f131b] border border-[#38bdf8]/35 p-3.5 sm:p-4 space-y-2.5">
                        <h3 className="font-display font-extrabold text-sm text-[#7dd3fc] flex items-center gap-1.5">
                          <Lightbulb className="w-4 h-4 shrink-0" />
                          <span>{g.example.title}</span>
                        </h3>
                        <p className="text-xs sm:text-sm text-[#e6eefc] leading-relaxed">
                          {g.example.story}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {g.example.numbers.map((n, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg bg-[#090d14] border border-white/10 px-3 py-2"
                            >
                              <p className="text-[10px] text-[#9fb2d1]">{n.label}</p>
                              <p className="text-xs font-bold text-[#bae6fd] mt-0.5">{n.value}</p>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-lg bg-[#0d1e14] border border-[#22c55e]/35 px-3 py-2 text-xs sm:text-sm text-[#dcfce7] leading-relaxed">
                          <strong className="font-display text-[#86efac]">الخلاصة: </strong>
                          {g.example.result}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0d1710] border border-[#22c55e]/30 p-3.5 space-y-1.5">
                        <h3 className="font-display font-bold text-xs text-[#86efac] flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          نصايح من واقع الموقع:
                        </h3>
                        {g.goldenTips.map((t, idx) => (
                          <p key={idx} className="text-xs sm:text-sm text-[#dcfce7] leading-relaxed">
                            • {t}
                          </p>
                        ))}
                      </div>

                      <div className="rounded-xl bg-[#1a0e0e] border border-[#ef4444]/35 p-3.5 space-y-1.5">
                        <h3 className="font-display font-bold text-xs text-[#fca5a5] flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          خلي بالك من الغلطات دي:
                        </h3>
                        {g.commonMistakes.map((err, idx) => (
                          <p key={idx} className="text-xs sm:text-sm text-[#fee2e2] leading-relaxed">
                            • {err}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="gold-card rounded-2xl p-8 text-center text-sm text-[#bfb191]">
            ملقيتش حاجة بالاسم ده. جرّب: سوكيا، لايكا، توبكون، تريمبل، نيكون، سكان ستيشن، أو Resection.
          </div>
        )}
      </div>
    </div>
  );
}
