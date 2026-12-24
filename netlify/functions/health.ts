export const config = {
  path: '/api/health',
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const rawKey = (process.env.GEMINI_API_KEY || '').trim();
  const isPlaceholder =
    !rawKey || rawKey === 'MY_GEMINI_API_KEY' || rawKey.startsWith('YOUR_');

  return new Response(
    JSON.stringify({
      ok: true,
      hasKey: !isPlaceholder,
      keyFormatOk: !isPlaceholder && rawKey.length >= 20,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}
