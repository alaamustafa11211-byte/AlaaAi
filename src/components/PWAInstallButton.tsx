import React, { useEffect, useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isPreviewHost, setIsPreviewHost] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsInAppBrowser(/fban|fbav|instagram|whatsapp|telegram|line\/|wv\)|; wv/.test(ua));
    const host = window.location.hostname.toLowerCase();
    setIsPreviewHost(host.startsWith('ais-dev-') || host.startsWith('ais-pre-'));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<'installed' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return 'installed';
    }
    return 'dismissed';
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, isInAppBrowser, isPreviewHost, install };
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4 left-4 right-4 sm:right-auto max-w-[calc(100vw-2rem)] z-50 flex items-center gap-2 rounded-xl bg-[#2a1f0a]/95 border border-[#e2b859]/50 px-3 py-2 text-[11px] font-display font-bold text-[#fae8b2] shadow-xl pointer-events-none leading-snug"
      role="status"
      aria-live="polite"
    >
      <span className="h-2 w-2 rounded-full bg-[#e2b859] shrink-0" />
      <span>وضع أوفلاين — كل الأدوات والمساحة والكاد شغالة عادي (الذكاء الاصطناعي والـ OCR بس محتاجين نت)</span>
    </div>
  );
}

export function PWAInstallButton({
  variant = 'icon',
  onToast,
}: {
  variant?: 'icon' | 'button' | 'card';
  onToast?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, isPreviewHost, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const res = await install();
      if (res === 'installed') onToast?.('تم تثبيت التطبيق على الهاتف بنجاح!', 'success');
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'icon' && (
        <button
          type="button"
          onClick={handleClick}
          className="min-w-[42px] min-h-[42px] rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/45 text-[#fae8b2] flex items-center justify-center hover:bg-[#e2b859]/25 cursor-pointer shrink-0 transition-colors"
          title="تثبيت التطبيق على الهاتف"
          aria-label="تثبيت التطبيق على الهاتف"
        >
          <Smartphone className="w-5 h-5" />
        </button>
      )}

      {variant === 'button' && (
        <button
          type="button"
          onClick={handleClick}
          className="gold-outline-btn w-full min-h-[42px] rounded-xl px-3.5 text-xs font-display font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <Smartphone className="w-4 h-4" />
          <span>تثبيت التطبيق على الهاتف</span>
        </button>
      )}

      {variant === 'card' && (
        <button
          type="button"
          onClick={handleClick}
          className="gold-card gold-card-interactive w-full rounded-2xl p-3.5 sm:p-4 border-[#e2b859]/45 flex items-center justify-between gap-3 text-right cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#e2b859]/15 border border-[#e2b859]/40 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#fae8b2]" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-[#fae8b2] truncate">
                تثبيت التطبيق على الهاتف
              </p>
              <p className="text-[11px] text-[#cbb88c] truncate">
                أضف أيقونة «علاء AI» على شاشتك الرئيسية ويعمل بدون إنترنت
              </p>
            </div>
          </div>
          <span className="gold-btn px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 shrink-0">
            <Download className="w-3.5 h-3.5" />
            <span>تثبيت</span>
          </span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4" dir="rtl">
          <div className="w-full max-w-sm rounded-2xl bg-[#12100c] border border-[#e2b859]/50 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/pwa-192x192.png" alt="علاء AI" className="w-10 h-10 rounded-xl border border-[#e2b859]/50" />
                <div>
                  <h3 className="font-display font-extrabold text-base text-[#fae8b2]">
                    تثبيت التطبيق على الهاتف
                  </h3>
                  <p className="text-[11px] text-[#cbb88c]">العبقري العربي - علاء AI</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 rounded-lg bg-white/5 text-[#cbb88c] flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(isInAppBrowser || isPreviewHost) && (
              <div className="rounded-xl bg-[#2a1d08] border border-[#e2b859]/45 p-3 text-[11px] text-[#fae8b2] leading-relaxed">
                {isInAppBrowser
                  ? 'أنت تفتح التطبيق داخل متصفح مدمج قد يمنع ملفات تعريف الارتباط والتثبيت. اضغط ⋮ واختر «فتح في Chrome» أولاً.'
                  : 'هذا رابط معاينة محمي بملف تعريف ارتباط أمني من منصة الاستضافة. لتثبيت التطبيق بسلاسة دون رسالة حظر الكوكيز، استخدم الرابط المنشور (Publish) وافتحه مباشرة في Chrome.'}
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-3 text-xs text-[#f5ecd7] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#e2b859] shrink-0 mt-0.5" />
                  <span>اضغط على زر <strong>مشاركة (Share)</strong> أسفل متصفح Safari.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#e2b859] shrink-0 mt-0.5" />
                  <span>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                  <span>اضغط <strong>إضافة (Add)</strong> لتظهر أيقونة التطبيق مباشرة على هاتفك.</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs text-[#f5ecd7] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#e2b859] shrink-0 mt-0.5" />
                  <span>افتح الرابط مباشرة في متصفح <strong>Chrome</strong> ثم اضغط النقاط الثلاث <strong>⋮</strong> أعلى الشاشة.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-[#e2b859] shrink-0 mt-0.5" />
                  <span>اضغط على <strong>تثبيت التطبيق (Install App)</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                  <span>تأكد من السماح بملفات تعريف الارتباط في Chrome ليعمل التطبيق بملء الشاشة ويدعم العمل بدون إنترنت.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="gold-btn w-full min-h-[42px] rounded-xl text-xs font-display font-bold cursor-pointer"
            >
              حسناً، فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
}
