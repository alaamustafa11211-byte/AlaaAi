import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  Download,
  ArrowLeft,
  CheckCircle2,
  ListOrdered,
  RefreshCw,
  BookOpenCheck,
  History,
  FolderOpen,
  X,
} from 'lucide-react';
import {
  APP_CHANGELOG,
  APP_GUIDE_LIST,
  APP_GUIDE_VERSION,
  buildGuideManualText,
  GUIDE_CATEGORIES,
  GuideCategory,
  markGuideVersionSeen,
} from '../data/appGuideRegistry';
import { CRS_CATALOG } from '../utils/coordSystems';
import { EXTRA_LISPS } from '../data/extraLisps';
import { SABER_SURVEY_LISPS, YQARCH_LISPS } from '../data/proSuitesLisps';
import { ScreenId } from '../types';
import { downloadTextFile } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

export function AppGuideScreen({
  savedCount,
  gpsCount,
  projectsCount,
  cadCount,
  onNavigate,
  onBack,
  onToast,
}: {
  savedCount: number;
  gpsCount: number;
  projectsCount: number;
  cadCount: number;
  onNavigate: (s: ScreenId) => void;
  onBack: () => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [tab, setTab] = useState<'tools' | 'updates'>('tools');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'الكل' | 'تحديثات جديدة' | GuideCategory>('الكل');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleDetails = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    markGuideVersionSeen();
  }, []);

  const totalLisps = EXTRA_LISPS.length + SABER_SURVEY_LISPS.length + YQARCH_LISPS.length;

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return APP_GUIDE_LIST.filter((tool) => {
      if (category === 'تحديثات جديدة' && !tool.status) return false;
      if (category !== 'الكل' && category !== 'تحديثات جديدة' && tool.category !== category) return false;
      if (!q) return true;
      const hay = [
        tool.title,
        tool.subtitle,
        tool.description,
        tool.category,
        tool.updateNote ?? '',
        ...tool.features,
        ...tool.howToUse,
        ...tool.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, category]);

  const handleDownloadManual = () => {
    const content = buildGuideManualText();
    downloadTextFile(`alaa-ai-guide-${APP_GUIDE_VERSION}.txt`, content, 'text/plain;charset=utf-8');
    onToast('تم تنزيل دليل التطبيق وطريقة التشغيل كاملاً بدون إنترنت.', 'success');
  };

  return (
    <div className="animate-panel max-w-4xl mx-auto space-y-5">
      <ScreenHeader
        title="دليل التطبيق وطريقة التشغيل"
        subtitle="شرح كل أداة وخطوات تشغيلها — يتحدث تلقائياً مع كل ميزة أو إضافة جديدة"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={handleDownloadManual}
            className="gold-outline-btn min-h-[40px] px-3 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">تحميل الدليل</span>
          </button>
        }
      />

      {/* Live Auto-Sync Summary */}
      <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3 border-[#e2b859]/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-display font-bold text-[#fae8b2]">
            <RefreshCw className="w-4 h-4 text-[#e2b859]" />
            <span>متزامن تلقائياً مع إصدار التطبيق الحالي</span>
          </div>
          <span className="font-mono text-[11px] text-[#7dd3fc] bg-[#141821] px-2.5 py-0.5 rounded-lg" dir="ltr">
            {APP_GUIDE_VERSION}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-2.5">
            <p className="font-mono font-bold text-lg text-[#fae8b2] tabular-nums">{APP_GUIDE_LIST.length}</p>
            <p className="text-[10px] text-[#bfb191]">أداة مشروحة</p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-2.5">
            <p className="font-mono font-bold text-lg text-[#fae8b2] tabular-nums">{APP_CHANGELOG.length}</p>
            <p className="text-[10px] text-[#bfb191]">تحديث مسجل</p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-2.5">
            <p className="font-mono font-bold text-lg text-[#e2b859] tabular-nums">{CRS_CATALOG.length}</p>
            <p className="text-[10px] text-[#bfb191]">نظام إحداثيات</p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-2.5">
            <p className="font-mono font-bold text-lg text-[#38bdf8] tabular-nums">{totalLisps}</p>
            <p className="text-[10px] text-[#bfb191]">ليسب جاهز</p>
          </div>
          <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-2.5 col-span-2 sm:col-span-1">
            <p className="font-mono font-bold text-lg text-[#faf4e6] tabular-nums">
              {gpsCount + projectsCount + savedCount + cadCount}
            </p>
            <p className="text-[10px] text-[#bfb191]">إضافاتك المحفوظة</p>
          </div>
        </div>
      </div>

      {/* Main Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('tools')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'tools' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <BookOpenCheck className="w-4 h-4" />
          <span>شرح الأدوات وطريقة التشغيل</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('updates')}
          className={`min-h-[46px] rounded-xl text-xs sm:text-sm font-display font-bold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'updates' ? 'gold-btn' : 'gold-outline-btn'
          }`}
        >
          <History className="w-4 h-4" />
          <span>أحدث التحديثات ({APP_CHANGELOG.length})</span>
        </button>
      </div>

      {tab === 'tools' && (
        <div className="space-y-4">
          {/* Search & Category Filters */}
          <div className="gold-card rounded-2xl p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#e2b859] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن أداة أو ميزة (مثال: عين العبد، SDR، حذف، Undo، ليسب، حصر)..."
                className="surface-input w-full min-h-[44px] rounded-xl pr-10 pl-10 text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#96896d] hover:text-[#fae8b2] cursor-pointer"
                  aria-label="مسح البحث"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {GUIDE_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-8 px-3 rounded-lg text-xs font-display font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#e2b859] text-[#140f05]'
                        : 'bg-[#120f0a] border border-[#e2b859]/25 text-[#e8d9b5] hover:border-[#e2b859]/60'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredTools.length === 0 ? (
            <div className="gold-card rounded-2xl p-8 text-center text-sm text-[#bfb191]">
              لا توجد أداة مطابقة لـ «{query}». جرّب كلمة بحث أخرى.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTools.map((tool) => (
                <article
                  key={tool.id}
                  className="gold-card rounded-2xl p-5 space-y-4 border-[#e2b859]/30"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display font-extrabold text-lg text-[#fae8b2]">
                          {tool.title}
                        </h2>
                        <span className="text-[10px] font-display font-bold px-2 py-0.5 rounded-md bg-[#16120b] border border-[#e2b859]/30 text-[#e2b859]">
                          {tool.category}
                        </span>
                        {tool.status && (
                          <span
                            className={`text-[10px] font-display font-bold px-2 py-0.5 rounded-md ${
                              tool.status === 'جديد'
                                ? 'bg-emerald-950/60 border border-emerald-400/50 text-emerald-200'
                                : 'bg-[#e2b859]/20 border border-[#e2b859]/50 text-[#fae8b2]'
                            }`}
                          >
                            {tool.status}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#cbb88c]">{tool.subtitle}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate(tool.id)}
                      className="gold-btn min-h-[38px] px-4 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <span>{tool.openLabel ?? 'افتح الأداة'}</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* What it does */}
                  <div className="space-y-1">
                    <p className="text-[11px] font-display font-bold text-[#e2b859]">بتعمل إيه؟</p>
                    <p className="text-sm text-[#f5ecd7] leading-relaxed">{tool.description}</p>
                  </div>

                  {/* How To Use — ALWAYS visible, super simple numbered steps */}
                  <div className="rounded-xl bg-[#0a0805] border border-[#e2b859]/25 p-3.5 space-y-2">
                    <h3 className="text-xs font-display font-bold text-[#e2b859] flex items-center gap-1.5">
                      <ListOrdered className="w-4 h-4" />
                      <span>تشغلها إزاي؟</span>
                    </h3>
                    <ol className="space-y-1.5">
                      {tool.howToUse.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#f5ecd7] leading-relaxed">
                          <span className="w-5 h-5 rounded-full bg-[#e2b859] text-[#140f05] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Collapsible extra features & update note */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleDetails(tool.id)}
                      className="text-xs font-display font-bold text-[#cbb88c] hover:text-[#fae8b2] cursor-pointer underline underline-offset-4"
                    >
                      {expandedIds[tool.id] ? 'إخفاء التفاصيل الإضافية' : 'شوف المميزات والتفاصيل'}
                    </button>

                    {expandedIds[tool.id] && (
                      <div className="mt-3 space-y-3">
                        {tool.updateNote && (
                          <div className="rounded-xl bg-[#1a1409] border border-[#e2b859]/35 p-3 text-xs text-[#fae8b2] flex items-start gap-2">
                            <Sparkles className="w-4 h-4 text-[#e2b859] shrink-0 mt-0.5" />
                            <div>
                              <span className="font-display font-bold">آخر تحديث{tool.lastUpdated ? ` (${tool.lastUpdated})` : ''}: </span>
                              <span className="text-[#e8d9b5]">{tool.updateNote}</span>
                            </div>
                          </div>
                        )}
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {tool.features.map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs text-[#e8d9b5] leading-relaxed">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#e2b859] shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'updates' && (
        <div className="space-y-4">
          {/* User's live saved items auto-summary */}
          <div className="gold-card rounded-2xl p-4 sm:p-5 space-y-3 border-[#e2b859]/30">
            <h2 className="font-display font-bold text-sm text-[#fae8b2] flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#e2b859]" />
              <span>ملخص ملفاتك وإضافاتك المحفوظة حالياً على الجهاز</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('gps')}
                className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3 text-right hover:border-[#e2b859]/50 cursor-pointer"
              >
                <p className="font-mono font-bold text-base text-[#fae8b2]">{gpsCount}</p>
                <p className="text-[#bfb191]">نقاط GPS محفوظة</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('autocad')}
                className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3 text-right hover:border-[#e2b859]/50 cursor-pointer"
              >
                <p className="font-mono font-bold text-base text-[#fae8b2]">{cadCount}</p>
                <p className="text-[#bfb191]">مخططات CAD/DXF</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3 text-right hover:border-[#e2b859]/50 cursor-pointer"
              >
                <p className="font-mono font-bold text-base text-[#fae8b2]">{projectsCount}</p>
                <p className="text-[#bfb191]">مشاريع مقاولات</p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('files')}
                className="rounded-xl bg-[#0a0805] border border-[#e2b859]/20 p-3 text-right hover:border-[#e2b859]/50 cursor-pointer"
              >
                <p className="font-mono font-bold text-base text-[#fae8b2]">{savedCount}</p>
                <p className="text-[#bfb191]">سجلات وتقارير</p>
              </button>
            </div>
          </div>

          {/* Changelog Timeline */}
          <div className="space-y-3">
            {APP_CHANGELOG.map((upd) => (
              <div key={upd.id} className="gold-card rounded-2xl p-5 space-y-3 border-[#e2b859]/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-display font-bold px-2 py-0.5 rounded-md ${
                        upd.badge === 'جديد'
                          ? 'bg-emerald-950/60 border border-emerald-400/50 text-emerald-200'
                          : 'bg-[#e2b859]/20 border border-[#e2b859]/50 text-[#fae8b2]'
                      }`}
                    >
                      {upd.badge}
                    </span>
                    <h3 className="font-display font-extrabold text-base text-[#fae8b2]">{upd.title}</h3>
                  </div>
                  <span className="font-mono text-[11px] text-[#96896d]" dir="ltr">
                    {upd.date} · {upd.version}
                  </span>
                </div>

                <p className="text-sm text-[#e8d9b5] leading-relaxed">{upd.summary}</p>

                <ul className="space-y-1.5">
                  {upd.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#f5ecd7]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#e2b859] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate(upd.screenId)}
                    className="gold-outline-btn h-9 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>افتح الأداة المحدّثة</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
