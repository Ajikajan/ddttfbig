export default async function handler(): Promise<Response> {
  return new Response(
    JSON.stringify({
      ok: true,
      mode: 'netlify',
      rapidApiConfigured: Boolean(process.env.RAPIDAPI_KEY?.trim()),
      cobaltConfigured: Boolean(process.env.COBALT_API_URL?.trim()),
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      },
    }
  );
}
