import React, { useId, useState } from 'react';
import { ArrowRight, CheckCircle2, AlertCircle, Info } from 'lucide-react';

export function PortraitAvatar({
  size = 56,
  className = '',
  rounded = 'full',
}: {
  size?: number;
  className?: string;
  rounded?: 'full' | 'xl' | '2xl';
}) {
  const [failed, setFailed] = useState(false);
  const radiusClass = rounded === 'full' ? 'rounded-full' : rounded === 'xl' ? 'rounded-xl' : 'rounded-2xl';

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`${radiusClass} border-2 border-[#e2b859]/70 bg-gradient-to-br from-[#2a2110] to-[#0f0c06] flex items-center justify-center shrink-0 font-display font-bold text-[#f3d78a] ${className}`}
        aria-label="صورة علاء"
      >
        <span style={{ fontSize: Math.max(16, Math.round(size * 0.36)) }}>ع</span>
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`${radiusClass} relative overflow-hidden border-2 border-[#e2b859]/80 bg-[#0d0a06] shrink-0 shadow-[0_0_0_1px_rgba(226,184,89,0.18)] ${className}`}
    >
      <img
        src="/assets/aistudio/IMG_20261104_124119_d64a7eb4.jpg"
        alt="علاء - العبقري العربي AI"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover scale-[2.35] object-[66%_37%] origin-[66%_37%] brightness-[0.95] contrast-[1.07] saturate-[0.92] sepia-[0.06]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 56%, rgba(8,6,3,0.48) 100%)',
        }}
      />
    </div>
  );
}

export function AiHexBadge({ size = 56 }: { size?: number }) {
  const gradId = `aiGoldGrad-${useId().replace(/:/g, '')}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="40" cy="40" r="34" stroke="#d4a64a" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.65" />
      <polygon
        points="40,10 66,25 66,55 40,70 14,55 14,25"
        fill="#14110b"
        stroke={`url(#${gradId})`}
        strokeWidth="2.4"
      />
      <polygon
        points="40,16 60,28 60,52 40,64 20,52 20,28"
        stroke="#e2b859"
        strokeWidth="0.9"
        opacity="0.45"
      />
      <text
        x="40"
        y="46"
        textAnchor="middle"
        fill={`url(#${gradId})`}
        fontFamily="Cairo, sans-serif"
        fontWeight="800"
        fontSize="21"
      >
        AI
      </text>
      <defs>
        <linearGradient id={gradId} x1="14" y1="10" x2="66" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fae8b2" />
          <stop offset="50%" stopColor="#e2b859" />
          <stop offset="100%" stopColor="#a77824" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function AutoCadEmblem({ size = 44 }: { size?: number }) {
  const gradId = `cadRedA-${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M32 6L12 56L22 52L32 24L42 52L52 56L32 6Z" fill={`url(#${gradId})`} />
      <path d="M23 40L32 36L41 40L39 46L32 43L25 46L23 40Z" fill="#991b1b" />
      <path d="M12 56L22 52L25 46L17 48L12 56Z" fill="#b91c1c" />
      <path d="M52 56L42 52L39 46L47 48L52 56Z" fill="#ef4444" />
      <defs>
        <linearGradient id={gradId} x1="12" y1="6" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f87171" />
          <stop offset="45%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  action,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[#e2b859]/20">
      <div className="flex items-center gap-3 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#15120c] border border-[#e2b859]/30 text-[#f3d78a] flex items-center justify-center hover:bg-[#e2b859]/12 transition-colors shrink-0 cursor-pointer"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="font-display font-bold text-xl sm:text-2xl gold-text-gradient truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#bfb191] truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export function ToastBanner({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  if (!toast) return null;
  const Icon =
    toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info;
  const toneClasses =
    toast.tone === 'success'
      ? 'border-[#d4a64a]/60 bg-[#1a150b]/95 text-[#f6e3ad]'
      : toast.tone === 'error'
      ? 'border-red-500/60 bg-[#230e0e]/95 text-red-100'
      : 'border-[#bfb191]/40 bg-[#161411]/95 text-[#f5ecd7]';

  return (
    <div
      className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={onDismiss}
        className={`pointer-events-auto w-full flex items-center gap-3 px-4 py-3 rounded-xl border shadow-2xl text-sm font-medium cursor-pointer ${toneClasses}`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        <span className="text-right leading-snug">{toast.text}</span>
      </button>
    </div>
  );
}
