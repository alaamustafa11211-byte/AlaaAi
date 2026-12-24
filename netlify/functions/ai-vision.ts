import { GoogleGenAI } from '@google/genai';

export const config = {
  path: '/api/ai/vision',
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BASE64_LENGTH = 5_500_000;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function getCleanApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!key || key === 'MY_GEMINI_API_KEY' || key.startsWith('YOUR_')) return null;
  return key;
}

function getErrorStatus(err: unknown): number {
  const status = (err as { statusCode?: number; status?: number })?.statusCode ?? (err as { status?: number })?.status;
  if (typeof status === 'number' && status >= 400 && status < 600) return status;
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) return 503;
  if (msg.includes('API_KEY_INVALID') || msg.includes('400')) return 400;
  if (msg.includes('401')) return 401;
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) return 403;
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) return 429;
  if (msg.includes('NOT_FOUND') || msg.includes('404')) return 404;
  return 500;
}

function formatArabicError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const body = (err as { body?: string })?.body || '';
  const combined = `${msg} ${typeof body === 'string' ? body : ''}`;

  if (combined.includes('GEMINI_API_KEY')) {
    return 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مُضاف بعد في Netlify. أضفه في Environment variables ثم اضغط Redeploy.';
  }
  if (combined.toLowerCase().includes('location is not supported')) {
    return 'خدمة Gemini غير متاحة في منطقة الخادم الحالية. جرّب تغيير منطقة النشر أو التحقق من إعدادات حساب Google AI Studio.';
  }
  if (
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('403') ||
    combined.includes('401')
  ) {
    return 'تم رفض مفتاح الذكاء الاصطناعي (403) من Google. تأكد من نسخ مفتاح GEMINI_API_KEY صحيح وفعّال من aistudio.google.com/apikey (بدون مسافات أو قيود) ثم أعد النشر على Netlify.';
  }
  if (combined.includes('RESOURCE_EXHAUSTED') || combined.includes('429')) {
    return 'تم تجاوز حد الطلبات المؤقت (429). يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  if (combined.includes('NOT_FOUND') || combined.includes('404')) {
    return 'النموذج المطلوب غير متاح بهذا المفتاح حالياً (404).';
  }
  return `تعذر إكمال التحليل: ${msg}`;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'طريقة الطلب غير مدعومة.' }, 405);
  }

  let payload: {
    imageBase64?: unknown;
    mimeType?: unknown;
    prompt?: unknown;
    mode?: unknown;
  };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return jsonResponse({ error: 'بيانات الصورة غير صالحة أو كبيرة جداً.' }, 400);
  }

  if (typeof payload?.imageBase64 !== 'string' || !payload.imageBase64.trim()) {
    return jsonResponse({ error: 'يرجى التقاط أو رفع صورة أولاً.' }, 400);
  }

  const cleanBase64 = payload.imageBase64.includes(',')
    ? payload.imageBase64.split(',')[1]
    : payload.imageBase64;

  if (cleanBase64.length > MAX_BASE64_LENGTH) {
    return jsonResponse({ error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر أو التقاطها بالكاميرا داخل التطبيق.' }, 413);
  }

  const rawMime = typeof payload.mimeType === 'string' ? payload.mimeType.toLowerCase() : 'image/jpeg';
  const safeMime = ALLOWED_IMAGE_MIMES.has(rawMime) ? rawMime : 'image/jpeg';
  const isOcr = payload.mode === 'ocr';
  const userPrompt = typeof payload.prompt === 'string' ? payload.prompt.trim().slice(0, 2000) : '';

  const apiKey = getCleanApiKey();
  if (!apiKey) {
    return jsonResponse({ error: formatArabicError(new Error('GEMINI_API_KEY missing')) }, 503);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const defaultPrompt = isOcr
      ? 'استخرج جميع النصوص والأرقام الموجودة في هذه الصورة بدقة تامة مع الحفاظ على الترتيب والفقرات (العربية والإنجليزية والأرقام والرموز الهندسية). أخرج النص المستخرج فقط بدون مقدمات.'
      : 'حلل هذه الصورة بشكل هندسي وتقني احترافي باللغة العربية. صف العناصر الظاهرة، والمواد أو المخططات أو التشققات أو العوائق المحتملة، وقدم توصيات عملية واضحة.';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: safeMime,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: userPrompt || defaultPrompt,
        },
      ],
      system_instruction: isOcr
        ? 'أنت محرك OCR دقيق للغاية للغة العربية والإنجليزية والمستندات الهندسية. حافظ على تنسيق الأسطر والأرقام والوحدات كما هي في الصورة.'
        : 'أنت مهندس خبير في الفحص البصري للمواقع الإنشائية، المخططات الهندسية، الأدوات المساحية، والمواد. أجب بعربية واضحة ومنظمة.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    return jsonResponse({ text: interaction.output_text ?? 'لم يتم العثور على نتيجة تحليل.' }, 200);
  } catch (err) {
    console.error('Netlify AI vision error:', err);
    return jsonResponse({ error: formatArabicError(err) }, getErrorStatus(err));
  }
}
