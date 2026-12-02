// POST { playerId, action: 'state' | 'create' | 'invite' | 'accept' | 'decline' | 'leave' | 'kick' | 'hero', ... }
// → { party, invites }. Groups for raiding together (see src/server/party.ts).
import { partyAction } from '../_shared/game.js';
import { accountFromRequest, serviceClient, SupabaseRaidDb } from '../_shared/db.ts';
import { cors, errorResponse, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const sb = serviceClient();
    const accountId = await accountFromRequest(sb, req);
    const body = await req.json();
    return json(await partyAction(new SupabaseRaidDb(sb), accountId, body));
  } catch (e) {
    return errorResponse(e);
  }
});
