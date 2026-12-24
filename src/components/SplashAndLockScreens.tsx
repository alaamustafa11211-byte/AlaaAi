import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AiHexBadge } from './UiPrimitives';

export function SplashScreen({ onEnter }: { onEnter: () => void }) {
  const [progress, setProgress] = useState(18);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setProgress(58), 180);
    const t2 = window.setTimeout(() => setProgress(100), 650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10 bg-[#060605] relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(212,166,74,0.18), transparent 55%)',
        }}
      />

      <div className="relative z-10 w-full max-w-sm flex flex-col items-center text-center animate-panel">
        <div className="relative mb-6 w-60 sm:w-64 rounded-2xl overflow-hidden border-2 border-[#e2b859]/65 shadow-[0_24px_60px_rgba(0,0,0,0.85)] bg-[#100d08]">
          {!imgFailed ? (
            <div className="relative w-full aspect-[3/4]">
              <img
                src="/assets/aistudio/IMG_20261104_124119_d64a7eb4.jpg"
                alt="العبقري العربي - علاء AI"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-[50%_40%] brightness-[0.94] contrast-[1.06] saturate-[0.92] sepia-[0.06]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(6,6,5,0.28) 0%, transparent 26%, transparent 68%, rgba(6,6,5,0.62) 100%)',
                }}
              />
            </div>
          ) : (
            <div className="w-full aspect-[3/4] flex flex-col items-center justify-center gap-4 p-6">
              <AiHexBadge size={96} />
              <span className="font-display font-bold text-xl gold-text-gradient">علاء AI</span>
            </div>
          )}
        </div>

        <h1 className="font-display font-extrabold text-3xl sm:text-4xl gold-text-gradient leading-tight">
          العبقري العربي
        </h1>
        <p className="font-display font-bold text-2xl sm:text-3xl text-[#e2b859] mt-1 tracking-wide" dir="ltr">
          علاء AI
        </p>
        <p className="text-sm sm:text-base text-[#bfb191] mt-3">
          ذكاء اصطناعي... لخدمة العرب
        </p>

        <div className="w-48 h-1.5 rounded-full bg-[#1f1a11] overflow-hidden mt-7 border border-[#e2b859]/20">
          <div
            className="h-full bg-gradient-to-l from-[#fae8b2] via-[#e2b859] to-[#a77824] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <button
          type="button"
          onClick={onEnter}
          className="gold-btn mt-7 w-full max-w-[220px] min-h-[48px] rounded-xl px-6 flex items-center justify-center gap-2 text-base cursor-pointer"
        >
          <span>دخول إلى التطبيق</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
