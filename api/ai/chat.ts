import { GoogleGenAI } from '@google/genai';

type VercelReq = { method?: string; body?: unknown };
type VercelRes = {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  json: (body: Record<string, unknown>) => void;
};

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
    return 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مُضاف بعد في إعدادات الموقع. أضفه في Environment Variables ثم اضغط Redeploy.';
  }
  if (combined.toLowerCase().includes('location is not supported')) {
    return 'خدمة Gemini غير متاحة في منطقة الخادم الحالية.';
  }
  if (
    combined.includes('PERMISSION_DENIED') ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('403') ||
    combined.includes('401')
  ) {
    return 'تم رفض مفتاح الذكاء الاصطناعي (403) من Google. تأكد من لصق مفتاح يبدأ بـ AIza... من aistudio.google.com/apikey.';
  }
  if (combined.includes('RESOURCE_EXHAUSTED') || combined.includes('429')) {
    return 'تم تجاوز حد الطلبات المؤقت (429). يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  return `تعذر إكمال الطلب: ${msg}`;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'طريقة الطلب غير مدعومة.' });
    return;
  }

  let payload: { message?: unknown; history?: unknown } = {};
  if (typeof req.body === 'string') {
    try {
      payload = JSON.parse(req.body) as typeof payload;
    } catch {
      res.status(400).json({ error: 'بيانات الطلب غير صالحة.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    payload = req.body as typeof payload;
  }

  const message = typeof payload?.message === 'string' ? payload.message.trim() : '';
  if (!message) {
    res.status(400).json({ error: 'يرجى كتابة السؤال أولاً.' });
    return;
  }
  if (message.length > 8000) {
    res.status(400).json({ error: 'الرسالة طويلة جداً، يرجى اختصارها.' });
    return;
  }

  const apiKey = getCleanApiKey();
  if (!apiKey) {
    res.status(503).json({ error: formatArabicError(new Error('GEMINI_API_KEY missing')) });
    return;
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

    res.status(200).json({ text: interaction.output_text ?? 'لم يتم استلام نص من النموذج.' });
  } catch (err) {
    console.error('Vercel AI chat error:', err);
    res.status(getErrorStatus(err)).json({ error: formatArabicError(err) });
  }
}
