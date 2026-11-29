// RaidDb on top of Postgres via the service-role client (bypasses RLS:
// every check that matters is done in game.js before writing).

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

/** The account (auth user id) behind the request's JWT. */
export async function accountFromRequest(sb: SupabaseClient, req: Request): Promise<string> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) throw Object.assign(new Error('Ikke logget inn.'), { code: 'forbidden' });
  return data.user.id;
}

const player = (r: Row) => ({ id: r.id, accountId: r.account_id, name: r.name, profileType: r.profile_type, classId: r.class_id });
const raid = (r: Row) => ({
  id: r.id,
  attackerId: r.attacker_id,
  ownerId: r.owner_id,
  aiKey: r.ai_key,
  mode: r.mode,
  castleSnapshot: r.castle_snapshot,
  seed: Number(r.seed),
  profileType: r.profile_type,
  classId: r.class_id,
  status: r.status,
  startedAt: Date.parse(r.started_at),
  loadouts: r.loadouts ?? null,
});

const eco = (r: Row) => ({
  gold: Number(r.gold),
  crowns: r.crowns,
  heartLevel: r.heart_level,
  unlocks: r.unlocks ?? [],
  mineCollectedAt: Date.parse(r.mine_collected_at),
  shieldUntil: r.shield_until ? Date.parse(r.shield_until) : null,
  imported: r.imported,
  xp: Number(r.xp ?? 0),
  dualSpec: !!r.dual_spec,
});

export class SupabaseRaidDb {
  constructor(private sb: SupabaseClient) {}

  async player(id: string) {
    const { data } = await this.sb.from('players').select('*').eq('id', id).maybeSingle();
    return data ? player(data) : null;
  }

  async castle(playerId: string) {
    const { data } = await this.sb.from('castles').select('*').eq('player_id', playerId).maybeSingle();
    return data ? { playerId: data.player_id, data: data.data, version: data.version, validation: data.validation } : null;
  }

  async mayRaid(attackerId: string, ownerId: string) {
    const { data: f } = await this.sb.from('friendships').select('player_id').eq('player_id', attackerId).eq('friend_id', ownerId).maybeSingle();
    if (f) return true;
    const [a, b] = await Promise.all([this.player(attackerId), this.player(ownerId)]);
    return !!a && !!b && a.accountId === b.accountId;
  }

  async insertRaid(row: Row) {
    const { data, error } = await this.sb
      .from('raids')
      .insert({
        attacker_id: row.attackerId,
        owner_id: row.ownerId,
        ai_key: row.aiKey,
        mode: row.mode,
        castle_snapshot: row.castleSnapshot,
        seed: row.seed,
        profile_type: row.profileType,
        class_id: row.classId,
        loadouts: row.loadouts ?? null,
      })
      .select('*')
      .single();
    if (error) throw error;
    return raid(data);
  }

  async raid(id: string) {
    const { data } = await this.sb.from('raids').select('*').eq('id', id).maybeSingle();
    return data ? raid(data) : null;
  }

  async raidsSince(attackerId: string, ownerId: string | null, aiKey: string | null, since: number) {
    let q = this.sb.from('raids').select('id', { count: 'exact', head: true }).eq('attacker_id', attackerId).neq('status', 'rejected').gte('started_at', new Date(since).toISOString());
    q = ownerId ? q.eq('owner_id', ownerId) : q.is('owner_id', null);
    if (aiKey) q = q.eq('ai_key', aiKey);
    const { count } = await q;
    return count ?? 0;
  }

  async finishRaid(id: string, patch: Row) {
    const { error } = await this.sb
      .from('raids')
      .update({ status: patch.status, outcome: patch.outcome, stars: patch.stars, gold: patch.gold, finished_at: new Date(patch.finishedAt).toISOString() })
      .eq('id', id)
      .eq('status', 'started');
    if (error) throw error;
  }

  async setRaidGold(id: string, gold: number) {
    const { error } = await this.sb.from('raids').update({ gold }).eq('id', id);
    if (error) throw error;
  }

  async economy(playerId: string) {
    const { data } = await this.sb.from('players').select('*').eq('id', playerId).maybeSingle();
    return data ? eco(data) : null;
  }

  async playerAccount(playerId: string) {
    const { data } = await this.sb.from('players').select('account_id').eq('id', playerId).maybeSingle();
    return (data?.account_id as string | undefined) ?? null;
  }

  async applyEconomy(playerId: string, p: Row) {
    const { data, error } = await this.sb.rpc('apply_economy', {
      p: playerId,
      gold_delta: p.goldDelta ?? 0,
      crowns_delta: p.crownsDelta ?? 0,
      new_heart: p.heartLevel ?? null,
      add_unlock: p.addUnlock ?? null,
      mine_at: p.mineCollectedAt ? new Date(p.mineCollectedAt).toISOString() : null,
      shield: p.shieldUntil ? new Date(p.shieldUntil).toISOString() : null,
      mark_imported: p.imported ?? null,
      xp_delta: p.xpDelta ?? 0,
      set_dual_spec: p.dualSpec ?? null,
    });
    if (error) throw Object.assign(new Error('Ikke nok gull.'), { code: 'not-enough' });
    return eco(data as Row);
  }

  async aiHistory(attackerId: string, aiKey: string, excludeRaidId: string) {
    const { data } = await this.sb.from('raids').select('stars').eq('attacker_id', attackerId).eq('ai_key', aiKey).eq('status', 'finished').neq('id', excludeRaidId);
    const rows = data ?? [];
    return { tries: rows.length, bestStars: rows.reduce((m: number, r: Row) => Math.max(m, r.stars ?? 0), 0) };
  }

  // ---------------------------------------------------------- town

  async town(playerId: string) {
    const { data } = await this.sb.from('players').select('materials, plans, smithy_level, forge_counter').eq('id', playerId).maybeSingle();
    return data ? { materials: data.materials ?? {}, plans: data.plans ?? [], smithyLevel: data.smithy_level, forgeCounter: data.forge_counter } : null;
  }

  async applyTown(playerId: string, p: Row) {
    const { data, error } = await this.sb.rpc('apply_town', {
      p: playerId,
      gold_delta: p.goldDelta ?? 0,
      materials_delta: p.materialsDelta ?? {},
      add_plan: p.addPlan ?? null,
      new_smithy: p.smithyLevel ?? null,
      bump_forge: !!p.bumpForge,
    });
    if (error) throw Object.assign(new Error('Ikke nok gull eller materialer.'), { code: 'not-enough' });
    const r = data as Row;
    return { materials: r.materials ?? {}, plans: r.plans ?? [], smithyLevel: r.smithy_level, forgeCounter: r.forge_counter };
  }

  async ledgerItem(playerId: string, uid: string) {
    const { data } = await this.sb.from('player_items').select('item').eq('player_id', playerId).eq('uid', uid).maybeSingle();
    return data ? (data.item as Row as never) : null;
  }

  async ledgerAdd(playerId: string, items: Row[]) {
    if (items.length === 0) return;
    const { error } = await this.sb.from('player_items').upsert(items.map((item) => ({ player_id: playerId, uid: item.uid, item })));
    if (error) throw error;
  }

  async ledgerRemove(playerId: string, uid: string) {
    const { data, error } = await this.sb.from('player_items').delete().eq('player_id', playerId).eq('uid', uid).select('uid');
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  async merchantRaid(raidId: string) {
    const { data } = await this.sb.from('raids').select('attacker_id, seed, outcome, merchant_bought').eq('id', raidId).maybeSingle();
    return data ? { attackerId: data.attacker_id, seed: Number(data.seed), met: !!data.outcome?.merchantMet, bought: data.merchant_bought ?? [] } : null;
  }

  async markMerchantBought(raidId: string, offerId: string) {
    const { data, error } = await this.sb.rpc('mark_merchant_bought', { raid: raidId, offer: offerId });
    if (error) throw error;
    return !!data;
  }

  async questClaims(playerId: string) {
    const { data } = await this.sb.from('players').select('quest_claims').eq('id', playerId).maybeSingle();
    return (data?.quest_claims as string[] | undefined) ?? [];
  }

  async claimQuest(playerId: string, key: string) {
    const { data, error } = await this.sb.rpc('claim_quest', { p: playerId, quest: key });
    if (error) throw error;
    return !!data;
  }

  async setValidation(playerId: string, version: number, validation: unknown) {
    const { data, error } = await this.sb.from('castles').update({ validation }).eq('player_id', playerId).eq('version', version).select('player_id');
    if (error) throw error;
    return (data ?? []).length > 0;
  }
}
