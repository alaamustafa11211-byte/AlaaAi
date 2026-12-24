import { GoogleGenAI } from '@google/genai';

export const config = {
  path: '/api/ai/chat',
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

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
  return `تعذر إكمال الطلب: ${msg}`;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'طريقة الطلب غير مدعومة.' }, 405);
  }

  let payload: {
    message?: unknown;
    history?: unknown;
  };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return jsonResponse({ error: 'بيانات الطلب غير صالحة.' }, 400);
  }

  const message = typeof payload?.message === 'string' ? payload.message.trim() : '';
  if (!message) {
    return jsonResponse({ error: 'يرجى كتابة السؤال أولاً.' }, 400);
  }
  if (message.length > 8000) {
    return jsonResponse({ error: 'الرسالة طويلة جداً، يرجى اختصارها.' }, 400);
  }

  const apiKey = getCleanApiKey();
  if (!apiKey) {
    return jsonResponse({ error: formatArabicError(new Error('GEMINI_API_KEY missing')) }, 503);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction =
      'أنت "العبقري العربي - علاء AI"، مساعد هندسي وذكي متخصص في الهندسة المدنية، المساحة، الطرق، الشبكات، حصر الكميات، قراءة المخططات الهندسية AutoCAD، وإدارة مشاريع المقاولات. أجب باللغة العربية الفصحى السلسة والواضحة وبأسلوب عملي ومنظم باستخدام نقاط وخطوات حسابية واضحة عند الحاجة.';

    const safeHistory = Array.isArray(payload.history) ? payload.history.slice(-12) : [];
    const inputBlocks: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const turn of safeHistory) {
      if (!turn || typeof turn !== 'object') continue;
      const t = turn as { role?: unknown; text?: unknown };
      if (typeof t.text !== 'string' || !t.text.trim()) continue;
      inputBlocks.push({
        type: t.role === 'model' ? 'model_output' : 'user_input',
        content: [{ type: 'text', text: t.text.trim().slice(0, 4000) }],
      });
    }
    inputBlocks.push({
      type: 'user_input',
      content: [{ type: 'text', text: message }],
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    return jsonResponse({ text: interaction.output_text ?? 'لم يتم استلام نص من النموذج.' }, 200);
  } catch (err) {
    console.error('Netlify AI chat error:', err);
    return jsonResponse({ error: formatArabicError(err) }, getErrorStatus(err));
  }
}
