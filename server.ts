import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('لم يتم إعداد مفتاح GEMINI_API_KEY في الخادم.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getErrorStatus(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) return 503;
  if (msg.includes('API_KEY_INVALID') || msg.includes('400')) return 400;
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) return 403;
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) return 429;
  if (msg.includes('NOT_FOUND') || msg.includes('404')) return 404;
  return 500;
}

function formatArabicError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return 'مفتاح الذكاء الاصطناعي غير متوفر حالياً. يمكنك التحقق منه في لوحة Settings > Secrets.';
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return 'مفتاح API غير صالح أو لا يملك الصلاحية. يرجى مراجعته في لوحة Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'تم تجاوز حد الطلبات المؤقت. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  return `تعذر إكمال الطلب: ${msg}`;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/chat', async (req: Request, res: Response) => {
  try {
    const { message, history } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; text: string }>;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'يرجى كتابة السؤال أولاً.' });
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction =
      'أنت "العبقري العربي - علاء AI"، مساعد هندسي وذكي متخصص في الهندسة المدنية، المساحة، الطرق، الشبكات، حصر الكميات، قراءة المخططات الهندسية AutoCAD، وإدارة مشاريع المقاولات. أجب باللغة العربية الفصحى السلسة والواضحة وبأسلوب عملي ومنظم باستخدام نقاط وخطوات حسابية واضحة عند الحاجة.';

    const safeHistory = Array.isArray(history) ? history.slice(-12) : [];
    const inputBlocks: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const turn of safeHistory) {
      if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
      inputBlocks.push({
        type: turn.role === 'model' ? 'model_output' : 'user_input',
        content: [{ type: 'text', text: turn.text.trim() }],
      });
    }
    inputBlocks.push({
      type: 'user_input',
      content: [{ type: 'text', text: message.trim() }],
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputBlocks,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    res.json({ text: interaction.output_text ?? 'لم يتم استلام نص من النموذج.' });
  } catch (err) {
    console.error('AI chat error:', err);
    res.status(getErrorStatus(err)).json({ error: formatArabicError(err) });
  }
});

app.post('/api/ai/vision', async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, prompt, mode } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      prompt?: string;
      mode?: 'camera' | 'ocr';
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'يرجى التقاط أو رفع صورة أولاً.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    const ai = getGeminiClient();
    const isOcr = mode === 'ocr';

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
          text: prompt && prompt.trim() ? prompt.trim() : defaultPrompt,
        },
      ],
      system_instruction: isOcr
        ? 'أنت محرك OCR دقيق للغاية للغة العربية والإنجليزية والمستندات الهندسية. حافظ على تنسيق الأسطر والأرقام والوحدات كما هي في الصورة.'
        : 'أنت مهندس خبير في الفحص البصري للمواقع الإنشائية، المخططات الهندسية، الأدوات المساحية، والمواد. أجب بعربية واضحة ومنظمة.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    res.json({ text: interaction.output_text ?? 'لم يتم العثور على نتيجة تحليل.' });
  } catch (err) {
    console.error('AI vision error:', err);
    res.status(getErrorStatus(err)).json({ error: formatArabicError(err) });
  }
});

// Download standalone single-file HTML
app.get('/api/download-standalone', (_req: Request, res: Response) => {
  const candidates = [
    path.resolve(__dirname, 'public', 'alaa-ai-single-file.html'),
    path.resolve(__dirname, '..', 'public', 'alaa-ai-single-file.html'),
    path.resolve(process.cwd(), 'public', 'alaa-ai-single-file.html'),
    path.resolve(__dirname, 'alaa-ai-single-file.html'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).send('Standalone HTML file not found.');
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="alaa-ai-arabic-genius.html"');
  res.sendFile(filePath);
});

// Download standalone AutoCAD Studio single-file HTML
app.get('/api/download-autocad', (_req: Request, res: Response) => {
  const candidates = [
    path.resolve(__dirname, 'public', 'autocad-studio-standalone.html'),
    path.resolve(__dirname, '..', 'public', 'autocad-studio-standalone.html'),
    path.resolve(process.cwd(), 'public', 'autocad-studio-standalone.html'),
    path.resolve(__dirname, 'autocad-studio-standalone.html'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).send('Standalone AutoCAD HTML file not found.');
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="AutoCAD-Studio-Alaa-AI.html"');
  res.sendFile(filePath);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    const clientDir = fs.existsSync(path.join(distDir, 'index.html'))
      ? distDir
      : path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(clientDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
