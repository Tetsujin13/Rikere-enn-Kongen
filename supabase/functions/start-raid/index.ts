// POST { playerId, ownerId? | aiKey? | validate? } → { raidId, seed, castle, mode, timeLimitSeconds }
import { startRaid } from '../_shared/game.js';
import { accountFromRequest, serviceClient, SupabaseRaidDb } from '../_shared/db.ts';
import { cors, errorResponse, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = serviceClient();
    const accountId = await accountFromRequest(sb, req);
    const body = await req.json();
    const seed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
    return json(await startRaid(new SupabaseRaidDb(sb), accountId, body, Date.now(), seed));
  } catch (e) {
    return errorResponse(e);
  }
});
