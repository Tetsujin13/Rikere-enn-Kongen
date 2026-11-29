// CORS and JSON helpers for the edge functions.

export const cors: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

const STATUS: Record<string, number> = { 'not-found': 404, forbidden: 403, 'not-live': 409, invalid: 400, 'too-many': 429, 'bad-replay': 422, shielded: 423, 'not-enough': 402 };

export function errorResponse(e: unknown): Response {
  const err = e as { code?: string; message?: string };
  if (err && typeof err.code === 'string' && err.code in STATUS) return json({ error: err.code, message: err.message }, STATUS[err.code]);
  console.error(e);
  return json({ error: 'server', message: 'Noe gikk galt på serveren.' }, 500);
}
