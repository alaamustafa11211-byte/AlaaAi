import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Send,
  Copy,
  Save,
  Download,
  Loader2,
  Trash2,
  StopCircle,
  ScanText,
  Bot,
} from 'lucide-react';
import { SavedRecord } from '../types';
import { downloadTextFile, shareOrCopy } from '../utils/storage';
import { ScreenHeader } from './UiPrimitives';

function compressImageDataUrl(dataUrl: string, maxDim = 1600, quality = 0.82): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(w, h, 1));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, tw, th);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function postAiRequest(
  primaryUrl: string,
  netlifyFallbackUrl: string,
  body: Record<string, unknown>
): Promise<{ res: Response; data: { text?: string; error?: string } }> {
  const send = (url: string) =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  let res = await send(primaryUrl);
  let ct = res.headers.get('content-type') || '';

  if (!ct.includes('application/json') && (res.status === 404 || res.status === 405 || res.ok)) {
    try {
      const retry = await send(netlifyFallbackUrl);
      const retryCt = retry.headers.get('content-type') || '';
      if (retryCt.includes('application/json')) {
        res = retry;
        ct = retryCt;
      }
    } catch {
      /* keep original response error handling */
    }
  }

  if (!ct.includes('application/json')) {
    throw new Error(
      'تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً. تأكد من اتصالك بالإنترنت وأن التحديث الأخير مرفوع على Netlify.'
    );
  }
  const data = (await res.json()) as { text?: string; error?: string };
  return { res, data };
}

export function CameraOcrScreen({
  mode,
  onBack,
  onSaveRecord,
  onToast,
}: {
  mode: 'camera' | 'ocr';
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const isOcr = mode === 'ocr';
  const [imageData, setImageData] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [prompt, setPrompt] = useState(
    isOcr
      ? 'استخرج جميع النصوص والأرقام بدقة مع الحفاظ على الترتيب والوحدات.'
      : 'حلل هذه الصورة من الناحية الهندسية والفنية وقدم ملاحظات عملية واضحة.'
  );
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraFileRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFileRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      cameraFileRef.current?.click();
      setError('إذا لم تفتح الكاميرا المباشرة، تأكد من السماح بصلاحية الكاميرا للمتصفح أو التقط الصورة من الخيار الذي فتح لك.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = Math.min(1, 1600 / Math.max(vw, vh, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    setImageData(dataUrl);
    setMimeType('image/jpeg');
    setResult('');
    setError('');
    stopCamera();
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed = await compressImageDataUrl(reader.result, 1600, 0.82);
        setImageData(compressed);
        setMimeType('image/jpeg');
        setResult('');
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const analyze = async () => {
    if (!imageData) {
      onToast('يرجى التقاط أو اختيار صورة أولاً.', 'error');
      return;
    }
    setLoading(true);
    setError('');
    setResult('');
    try {
      const { res, data } = await postAiRequest('/api/ai/vision', '/.netlify/functions/ai-vision', {
        imageBase64: imageData,
        mimeType,
        prompt,
        mode,
      });
      if (!res.ok) {
        throw new Error(data.error || 'فشل تحليل الصورة.');
      }
      setResult(data.text || '');
      onToast(isOcr ? 'تم استخراج النص بنجاح.' : 'تم تحليل الصورة بنجاح.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالذكاء الاصطناعي.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-panel max-w-3xl mx-auto space-y-5">
      <ScreenHeader
        title={isOcr ? 'استخراج النصوص (OCR)' : 'الكاميرا الذكية'}
        subtitle={
          isOcr
            ? 'تحويل الصور والمستندات والمخططات إلى نص عربي وإنجليزي قابل للنسخ'
            : 'تصوير وتحليل المواقع الهندسية والمواد والمخططات بالذكاء الاصطناعي'
        }
        onBack={onBack}
      />

      <input
        ref={cameraFileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="gold-card rounded-2xl p-5 space-y-4">
        {/* Preview or camera */}
        <div className="rounded-xl bg-[#090805] border border-[#e2b859]/25 overflow-hidden min-h-[240px] flex items-center justify-center relative">
          {cameraActive ? (
            <video ref={videoRef} playsInline muted className="w-full max-h-[380px] object-cover" />
          ) : imageData ? (
            <img src={imageData} alt="الصورة المحددة" className="w-full max-h-[380px] object-contain" />
          ) : (
            <div className="text-center p-8 space-y-2">
              {isOcr ? (
                <ScanText className="w-12 h-12 text-[#e2b859]/60 mx-auto" />
              ) : (
                <Camera className="w-12 h-12 text-[#e2b859]/60 mx-auto" />
              )}
              <p className="text-sm text-[#bfb191]">
                {isOcr
                  ? 'التقط صورة لمستند أو اختر صورة من الهاتف لاستخراج النص'
                  : 'افتح الكاميرا أو ارفع صورة لتحليلها هندسياً'}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="gold-outline-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>فتح الكاميرا</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={capturePhoto}
              className="gold-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>التقاط الصورة</span>
            </button>
          )}

          {cameraActive ? (
            <button
              type="button"
              onClick={stopCamera}
              className="gold-outline-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <StopCircle className="w-4 h-4" />
              <span>إيقاف</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="gold-outline-btn min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>اختيار صورة</span>
            </button>
          )}

          <button
            type="button"
            disabled={loading || !imageData}
            onClick={analyze}
            className="gold-btn col-span-2 sm:col-span-1 min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-45"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : isOcr ? <ScanText className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            <span>{loading ? 'جاري التحليل...' : isOcr ? 'استخراج النص' : 'تحليل الآن'}</span>
          </button>
        </div>

        <label className="block">
          <span className="text-xs text-[#bfb191] block mb-1.5">
            {isOcr ? 'تعليمات الاستخراج (اختياري)' : 'سؤال التحليل الهندسي'}
          </span>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="surface-input w-full min-h-[44px] rounded-xl px-4 text-sm"
          />
        </label>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-3.5 text-sm text-red-200" role="alert">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="gold-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-[#f3d78a]">
            {isOcr ? 'النص المستخرج' : 'تقرير التحليل الذكي'}
          </h2>
          <pre className="whitespace-pre-wrap font-body text-sm sm:text-base text-[#faf4e6] leading-relaxed bg-[#090805] border border-[#e2b859]/20 rounded-xl p-4 max-h-96 overflow-y-auto">
            {result}
          </pre>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await shareOrCopy(isOcr ? 'نص OCR' : 'تحليل الكاميرا الذكية', result);
                onToast('تم النسخ إلى الحافظة.', 'success');
              }}
              className="gold-outline-btn min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              <span>نسخ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile(isOcr ? 'ocr-text.txt' : 'smart-analysis.txt', result);
                onToast('تم حفظ الملف النصي على جهازك.', 'success');
              }}
              className="gold-outline-btn min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تنزيل TXT</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveRecord({
                  type: isOcr ? 'ocr' : 'camera',
                  title: isOcr ? 'استخراج نص OCR' : 'تحليل الكاميرا الذكية',
                  summary: result.slice(0, 70) + (result.length > 70 ? '...' : ''),
                  details: result,
                });
                onToast('تم حفظ النتيجة في ملفاتي.', 'success');
              }}
              className="gold-btn min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ChatMsg {
  role: 'user' | 'model';
  text: string;
}

export function AiAssistantScreen({
  onBack,
  onSaveRecord,
  onToast,
}: {
  onBack: () => void;
  onSaveRecord: (r: Omit<SavedRecord, 'id' | 'createdAt'>) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'model',
      text: 'أهلاً بك يا هندسة في مساعد "العبقري العربي - علاء AI". اسألني عن الخرسانة، حديد التسليح، المساحة، الطرق، شبكات الصرف، أو قراءة مخططات AutoCAD وسأساعدك فوراً.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const q = (textOverride ?? input).trim();
    if (!q || loading) return;
    setError('');
    setInput('');
    const nextMessages: ChatMsg[] = [...messages, { role: 'user', text: q }];
    setMessages(nextMessages);
    setLoading(true);
    try {
      const { res, data } = await postAiRequest('/api/ai/chat', '/.netlify/functions/ai-chat', {
        message: q,
        history: messages,
      });
      if (!res.ok) throw new Error(data.error || 'تعذر الحصول على رد.');
      setMessages((prev) => [...prev, { role: 'model', text: data.text || '' }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'احسب كمية الأسمنت والرمل والزلط لـ 15 م³ خرسانة عيار 350',
    'ما هو الميل التصميمي المناسب لمواسير الصرف قطر 300 مم؟',
    'كيف أُجهّز ملف DWG للتصدير إلى DXF بدون فقد الطبقات؟',
  ];

  return (
    <div className="animate-panel max-w-3xl mx-auto flex flex-col gap-4 min-h-[72vh]">
      <ScreenHeader
        title="الذكاء الاصطناعي"
        subtitle="المساعد الهندسي الذكي - علاء AI"
        onBack={onBack}
        action={
          <button
            type="button"
            onClick={() =>
              setMessages([
                {
                  role: 'model',
                  text: 'تم بدء محادثة جديدة. كيف أساعدك هندسياً الآن؟',
                },
              ])
            }
            className="min-h-[40px] px-3 rounded-xl bg-[#15120c] border border-[#e2b859]/25 text-[#bfb191] hover:text-[#fae8b2] flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>جديد</span>
          </button>
        }
      />

      {/* Quick prompts */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {quickPrompts.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendMessage(qp)}
            className="px-3.5 py-2 rounded-xl bg-[#120f09] border border-[#e2b859]/25 text-xs text-[#ece1c6] whitespace-nowrap shrink-0 hover:border-[#e2b859]/60 cursor-pointer"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Messages area */}
      <div className="gold-card rounded-2xl p-4 sm:p-5 flex-1 space-y-4 overflow-y-auto max-h-[54vh]">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm sm:text-base leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-gradient-to-l from-[#d4a64a] to-[#b5842a] text-[#140f05] font-medium'
                  : 'bg-[#0b0a07] border border-[#e2b859]/25 text-[#faf4e6]'
              }`}
            >
              {m.role === 'model' && (
                <div className="flex items-center gap-1.5 text-xs text-[#e2b859] font-display font-bold mb-1">
                  <Bot className="w-3.5 h-3.5" />
                  <span>علاء AI</span>
                </div>
              )}
              {m.text}
            </div>
            {m.role === 'model' && i > 0 && (
              <div className="flex items-center gap-2 mt-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await shareOrCopy('إجابة علاء AI', m.text);
                    onToast('تم النسخ.', 'success');
                  }}
                  className="text-[11px] text-[#96896d] hover:text-[#fae8b2] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  نسخ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveRecord({
                      type: 'civil',
                      title: 'إجابة المساعد الذكي',
                      summary: m.text.slice(0, 65) + '...',
                      details: m.text,
                    });
                    onToast('تم الحفظ في ملفاتي.', 'success');
                  }}
                  className="text-[11px] text-[#96896d] hover:text-[#fae8b2] flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3 h-3" />
                  حفظ
                </button>
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center justify-end gap-2 text-sm text-[#e2b859]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>جاري صياغة الإجابة الهندسية...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200" role="alert">
          {error}
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اكتب سؤالك الهندسي أو المساحي هنا..."
          className="surface-input flex-1 min-h-[50px] rounded-xl px-4 text-sm sm:text-base"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="gold-btn min-h-[50px] min-w-[54px] rounded-xl px-4 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          aria-label="إرسال"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
