type VercelReq = { method?: string };
type VercelRes = {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  json: (body: Record<string, unknown>) => void;
};

export default function handler(req: VercelReq, res: VercelRes): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const isPlaceholder =
    !rawKey || rawKey === 'MY_GEMINI_API_KEY' || rawKey.startsWith('YOUR_');

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    hasKey: !isPlaceholder,
    keyFormatOk: !isPlaceholder && rawKey.length >= 20,
  });
}
