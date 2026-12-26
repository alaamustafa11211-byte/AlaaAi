import React from 'react';
import {
  Camera,
  ScanText,
  MapPin,
  HardHat,
  Compass,
  FolderOpen,
  Settings,
  Bot,
  Code2,
  ArrowLeftRight,
  Ruler,
  Layers,
  TrendingUp,
  FileText,
  Briefcase,
  FileCode2,
  CheckCircle2,
  Star,
  Share2,
  Mail,
  Sparkles,
  BookOpen,
  BookOpenCheck,
  Route,
} from 'lucide-react';
import { AppSettings, ScreenId } from '../types';
import { AiHexBadge, AutoCadEmblem, PortraitAvatar, ScreenHeader } from './UiPrimitives';
import { PWAInstallButton } from './PWAInstallButton';
import { APP_GUIDE_LIST, hasUnseenGuideUpdates } from '../data/appGuideRegistry';
import { shareOrCopy } from '../utils/storage';

interface ToolCardItem {
  id: ScreenId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}

export function HomeDashboard({
  savedCount,
  gpsCount,
  projectsCount,
  onNavigate,
  onToast,
}: {
  settings: AppSettings;
  savedCount: number;
  gpsCount: number;
  projectsCount: number;
  onNavigate: (s: ScreenId) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const mainGrid: ToolCardItem[] = [
    {
      id: 'gps',
      title: 'GPS',
      subtitle: 'الموقع وتحويل النقط',
      icon: <MapPin className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'ocr',
      title: 'استخراج النصوص',
      subtitle: 'صورة لكلام مكتوب',
      icon: <ScanText className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'camera',
      title: 'الكاميرا الذكية',
      subtitle: 'تصوير وشرح فوري',
      icon: <Camera className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'civil',
      title: 'Civil',
      subtitle: 'الطرق والميول والمدني',
      icon: <Compass className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'autocad',
      title: 'AutoCAD',
      subtitle: 'رسم وفتح اللوحات',
      icon: <AutoCadEmblem size={38} />,
    },
    {
      id: 'engineering',
      title: 'قسم الهندسة',
      subtitle: 'أدوات هندسية',
      icon: <HardHat className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'ai',
      title: 'الذكاء الاصطناعي',
      subtitle: 'مساعد ذكي',
      icon: <Bot className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'settings',
      title: 'الإعدادات',
      subtitle: 'الضبط والتخصيص',
      icon: <Settings className="w-8 h-8 text-[#e2b859]" />,
    },
    {
      id: 'files',
      title: 'ملفاتي',
      subtitle: 'المشاريع والملفات',
      icon: <FolderOpen className="w-8 h-8 text-[#e2b859]" />,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 animate-panel max-w-2xl lg:max-w-4xl mx-auto">
      {/* Welcome Banner — matching mockup */}
      <section className="gold-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3.5 border-[#e2b859]/40">
        <div className="flex items-center gap-3.5 min-w-0">
          <PortraitAvatar size={62} rounded="2xl" className="hidden sm:block border-[#e2b859]" />
          <PortraitAvatar size={52} rounded="xl" className="sm:hidden border-[#e2b859]" />
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-xl sm:text-2xl gold-text-gradient leading-tight">
              مرحباً بك يا علاء
            </h1>
            <p className="text-xs sm:text-sm text-[#e8d9b5] mt-0.5">
              ماذا تريد أن نفعل اليوم؟
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#bfb191] mt-1.5 tabular-nums">
              <span>{savedCount} محفوظ</span>
              <span aria-hidden="true">·</span>
              <span>{gpsCount} نقطة</span>
              <span aria-hidden="true">·</span>
              <span>{projectsCount} مشروع</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#e2b859]">شغال أوفلاين</span>
            </div>
          </div>
        </div>
        <AiHexBadge size={58} />
      </section>

      {/* Main 3x3 Tool Grid — exact order & style matching mockup */}
      <section aria-label="الأدوات الرئيسية">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {mainGrid.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="gold-card gold-card-interactive rounded-2xl p-3 sm:p-5 flex flex-col items-center justify-center text-center min-h-[118px] sm:min-h-[144px] cursor-pointer border-[#e2b859]/35"
            >
              <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl bg-[#090806] border border-[#e2b859]/25 flex items-center justify-center mb-2.5">
                {item.icon}
              </div>
              <span className="font-display font-bold text-xs sm:text-base text-[#faf4e6] leading-snug">
                {item.title}
              </span>
              <span className="text-[10px] sm:text-xs text-[#cbb88c] mt-0.5 leading-tight line-clamp-1">
                {item.subtitle}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Survey Works Shortcut ("أعمال مساحة") — single unique shortcut */}
      <section aria-label="أعمال مساحة" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('surveyworks')}
          className="gold-card gold-card-interactive w-full rounded-2xl p-4 flex items-center justify-between gap-3 border-[#e2b859]/45 cursor-pointer text-right bg-gradient-to-l from-[#1a1409] to-[#0b0906]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/45 flex items-center justify-center shrink-0">
              <Route className="w-6 h-6 text-[#fae8b2]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base text-[#fae8b2]">أعمال مساحة</h2>
              <p className="text-xs text-[#cbb88c] truncate">
                الصرف · الطرق · الإنشاءات · الكباري · الستيل
              </p>
            </div>
          </div>
          <span className="text-xs font-display font-bold text-[#e2b859] shrink-0">افتح</span>
        </button>

        {/* Auto-synced App Guide & How-To-Use Card */}
        <button
          type="button"
          onClick={() => onNavigate('guide')}
          className="gold-card gold-card-interactive w-full rounded-2xl p-4 flex items-center justify-between gap-3 border-[#e2b859]/45 cursor-pointer text-right bg-gradient-to-l from-[#16130b] to-[#0b0906]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/45 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-6 h-6 text-[#fae8b2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-extrabold text-base text-[#fae8b2]">دليل التطبيق</h2>
                {hasUnseenGuideUpdates() && (
                  <span className="text-[10px] font-display font-bold px-2 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-400/50 text-emerald-200">
                    جديد
                  </span>
                )}
              </div>
              <p className="text-xs text-[#cbb88c] truncate">
                شرح وطريقة تشغيل كل أداة ({APP_GUIDE_LIST.length} أداة) · يتحدث تلقائياً
              </p>
            </div>
          </div>
          <span className="text-xs font-display font-bold text-[#e2b859] shrink-0">افتح</span>
        </button>
      </section>

      {/* Install App on Phone (PWA) */}
      <section aria-label="تثبيت التطبيق على الهاتف">
        <PWAInstallButton variant="card" onToast={onToast} />
      </section>

      {/* Fixed Developer Bar — matching mockup footer */}
      <section>
        <button
          type="button"
          onClick={() => onNavigate('about')}
          className="gold-btn w-full min-h-[48px] rounded-xl px-5 flex items-center justify-between text-sm sm:text-base font-extrabold cursor-pointer"
        >
          <span>المطور / علاء</span>
          <Code2 className="w-5 h-5" />
        </button>
      </section>
    </div>
  );
}

export function EngineeringDepartment({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const tools: ToolCardItem[] = [
    {
      id: 'units',
      title: 'تحويل وحدات',
      subtitle: 'الطول - المساحة - الوزن - الحجم',
      icon: <ArrowLeftRight className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'area',
      title: 'حساب مساحة',
      subtitle: 'الأراضي والمسطحات والأشكال',
      icon: <Ruler className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'boq',
      title: 'حصر كميات',
      subtitle: 'خرسانة - حديد - ستيل - تشطيبات - حفر وردم',
      icon: <Layers className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'levels',
      title: 'مناسيب',
      subtitle: 'فرق المناسيب وميزان القامة',
      icon: <TrendingUp className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'pdf',
      title: 'تقارير PDF',
      subtitle: 'إنشاء وتصدير التقارير الهندسية',
      icon: <FileText className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'gps',
      title: 'رفع نقاط GPS',
      subtitle: 'تسجيل النقاط المساحية وتصديرها',
      icon: <MapPin className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'projects',
      title: 'مقاولاتي',
      subtitle: 'إدارة المشاريع والتكاليف والنسب',
      icon: <Briefcase className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'autocad',
      title: 'مخططات',
      subtitle: 'صور - PDF - DXF - DWG',
      icon: <FileCode2 className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'surveylib',
      title: 'تعليم المساحة',
      subtitle: 'شرح كل أجهزة المساحة والقوانين',
      icon: <BookOpen className="w-7 h-7 text-[#e2b859]" />,
    },
    {
      id: 'lisp',
      title: 'مكتبة الليسبات',
      subtitle: 'تحميل ليسبات .lsp للأوتوكاد',
      icon: <Code2 className="w-7 h-7 text-[#38bdf8]" />,
    },
  ];

  return (
    <div className="animate-panel">
      <ScreenHeader
        title="قسم الهندسة"
        subtitle="أدوات المساحة، الحصر، المناسيب وإدارة المشاريع"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#15120c] border border-[#e2b859]/30 text-[#e2b859] flex items-center justify-center hover:bg-[#e2b859]/12 cursor-pointer"
            aria-label="الإعدادات"
          >
            <Settings className="w-5 h-5" />
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onNavigate(t.id)}
            className="gold-card gold-card-interactive rounded-2xl p-4 sm:p-5 flex flex-col items-center text-center min-h-[148px] justify-center cursor-pointer"
          >
            <div className="w-14 h-14 rounded-2xl bg-[#0b0a07] border border-[#e2b859]/25 flex items-center justify-center mb-3">
              {t.icon}
            </div>
            <h2 className="font-display font-bold text-base text-[#faf4e6]">{t.title}</h2>
            <p className="text-xs text-[#bfb191] mt-1 leading-relaxed">{t.subtitle}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AboutScreen({
  settings,
  onUpdateRating,
  onBack,
  onNavigate,
  onToast,
}: {
  settings: AppSettings;
  onUpdateRating: (rating: number) => void;
  onBack: () => void;
  onNavigate: (s: ScreenId) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const handleShare = async () => {
    const res = await shareOrCopy(
      'العبقري العربي - علاء AI',
      'تطبيق العبقري العربي - علاء AI: أدوات الهندسة والمساحة والذكاء الاصطناعي في مكان واحد.'
    );
    if (res === 'shared') onToast('تم فتح قائمة المشاركة.', 'success');
    else if (res === 'copied') onToast('تم نسخ رابط التطبيق إلى الحافظة.', 'success');
  };

  return (
    <div className="animate-panel max-w-xl mx-auto">
      <ScreenHeader title="حول التطبيق" onBack={onBack} />

      <div className="gold-card rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center">
        <div className="p-1.5 rounded-full bg-gradient-to-br from-[#fae8b2] via-[#d4a64a] to-[#6f4e16] mb-5">
          <PortraitAvatar size={116} rounded="full" className="border-0" />
        </div>

        <h2 className="font-display font-extrabold text-2xl sm:text-3xl gold-text-gradient">
          العبقري العربي - علاء AI
        </h2>
        <p className="font-mono text-sm text-[#e2b859] mt-1.5 tabular-nums">نسخة 1.0.0</p>
        <p className="text-sm text-[#bfb191] mt-2 max-w-sm leading-relaxed">
          ذكاء اصطناعي يخدم الهندسة والمساحة والأعمال المدنية بأسلوب عربي عصري متكامل.
        </p>

        <div className="w-full mt-7 space-y-2.5 text-right">
          <a
            href="mailto:alaamustafa11211@gmail.com"
            onClick={() => onToast('البريد الإلكتروني للمطور: alaamustafa11211@gmail.com', 'info')}
            className="w-full min-h-[52px] rounded-xl bg-[#0e0c08] border border-[#e2b859]/25 px-4 flex items-center justify-between text-[#faf4e6] hover:border-[#e2b859]/60 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Mail className="w-5 h-5 text-[#e2b859]" />
              <span className="font-display font-semibold text-sm">تواصل مع المطور</span>
            </div>
            <span className="text-xs text-[#bfb191] font-mono hidden sm:inline" dir="ltr">
              alaamustafa11211@gmail.com
            </span>
          </a>

          <div className="w-full rounded-xl bg-[#0e0c08] border border-[#e2b859]/25 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Star className="w-5 h-5 text-[#e2b859]" />
              <span className="font-display font-semibold text-sm text-[#faf4e6]">قيّم التطبيق</span>
            </div>
            <div className="flex items-center gap-1" dir="ltr">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    onUpdateRating(n);
                    onToast(`شكراً لتقييمك (${n} من 5)!`, 'success');
                  }}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center cursor-pointer"
                  aria-label={`تقييم ${n} من 5`}
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      n <= settings.appRating
                        ? 'text-[#f3d78a] fill-[#e2b859]'
                        : 'text-[#6e6450]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="w-full min-h-[52px] rounded-xl bg-[#0e0c08] border border-[#e2b859]/25 px-4 flex items-center justify-between text-[#faf4e6] hover:border-[#e2b859]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <Share2 className="w-5 h-5 text-[#e2b859]" />
              <span className="font-display font-semibold text-sm">شارك التطبيق</span>
            </div>
            <span className="text-xs text-[#bfb191]">مشاركة / نسخ</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('features')}
            className="w-full min-h-[52px] rounded-xl bg-[#0e0c08] border border-[#e2b859]/25 px-4 flex items-center justify-between text-[#faf4e6] hover:border-[#e2b859]/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-[#e2b859]" />
              <span className="font-display font-semibold text-sm">مميزات التطبيق</span>
            </div>
            <span className="text-xs text-[#bfb191]">عرض القائمة</span>
          </button>
        </div>

        <p className="text-xs text-[#96896d] mt-6">
          جميع الحقوق محفوظة © 2026 العبقري العربي - علاء AI
        </p>
      </div>
    </div>
  );
}

export function FeaturesScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (s: ScreenId) => void;
}) {
  const features = [
    'كاميرا ذكية + OCR لاستخراج النصوص العربية والإنجليزية بالذكاء الاصطناعي',
    'تحديد الموقع المباشر GPS وحفظ النقاط المساحية وتصديرها CSV / JSON',
    'أدوات هندسية متكاملة: مساحات، مناسيب، حصر كميات، ومقاولات',
    'مستعرض مخططات AutoCAD (DXF) تفاعلي مع التكبير والطبقات ودعم PDF',
    'أدوات الهندسة المدنية Civil Tools (حفر وردم، شبكات، طرق، مقاطع طولية)',
    'حساب المساحات والأطوال والأراضي مع رسم مخطط هندسي ديناميكي فوري',
    'تحويل الوحدات الهندسية (الطول، المساحة، الوزن، الحجم، الزوايا)',
    'حفظ المشاريع والنتائج محلياً وإنشاء وتصدير تقارير PDF جاهزة للطباعة',
    'واجهة عربية عصرية فخمة متجاوبة تماماً مع الهواتف الذكية وأجهزة الحاسوب',
  ];

  return (
    <div className="animate-panel max-w-2xl mx-auto">
      <ScreenHeader
        title="مميزات التطبيق"
        subtitle="منظومة متكاملة للمهندس والمساح العربي"
        onBack={onBack}
      />

      <div className="gold-card rounded-2xl p-6 sm:p-7">
        <ul className="divide-y divide-[#e2b859]/15">
          {features.map((f, i) => (
            <li key={i} className="py-3.5 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#e2b859] shrink-0 mt-0.5" />
              <span className="text-sm sm:text-base text-[#f5ecd7] leading-relaxed">{f}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="gold-btn mt-6 w-full min-h-[48px] rounded-xl px-5 text-sm sm:text-base cursor-pointer"
        >
          كل الأدوات التي تحتاجها في تطبيق واحد — ابدأ الآن
        </button>
      </div>
    </div>
  );
}
