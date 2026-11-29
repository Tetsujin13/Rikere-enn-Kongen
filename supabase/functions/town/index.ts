// POST { playerId, action: 'state' | 'upgrade-smithy' | 'forge' | 'buy' | 'buy-merchant' | 'sell', ... } → { economy, town, item?, removed?, plan? }
import { townAction } from '../_shared/game.js';
import { accountFromRequest, serviceClient, SupabaseRaidDb } from '../_shared/db.ts';
import { cors, errorResponse, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = serviceClient();
    const accountId = await accountFromRequest(sb, req);
    const body = await req.json();
    return json(await townAction(new SupabaseRaidDb(sb), accountId, body, Date.now()));
  } catch (e) {
    return errorResponse(e);
  }
});
