// Online play through Supabase: anonymous accounts, friends by code,
// castles shared with friends, and raids checked by the server.
// Everything still works offline; this only adds to it.

import type { NetMsg, Wire } from '../core/net/lockstep';
import type { PartyMemberView, PartyRequest, PartyState } from '../server/party';
import { migrateCastle } from '../core/castleMap';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RaidOutcome } from '../core/sim/raidSim';
import type { Castle, Validation } from '../core/types';
import type { EconomyRow, RaidSettlement } from '../server/economy';
import type { TownRequest, TownResult } from '../server/town';
import type { Item } from '../core/hero/items';
import type { UnlockId } from '../core/economy';
import type { HeroData, Loadout } from '../core/hero/hero';
import { store, type Profile } from '../meta/store';

export interface OnlineConfig {
  url: string;
  anonKey: string;
}

const CONFIG_KEY = 'rek-online';

export function loadConfig(): OnlineConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return JSON.parse(raw) as OnlineConfig;
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && anonKey ? { url, anonKey } : null;
}

function saveConfig(c: OnlineConfig | null): void {
  try {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
    else localStorage.removeItem(CONFIG_KEY);
  } catch {
    /* ignore */
  }
}

export interface FriendTarget {
  playerId: string;
  name: string;
  castle: Castle;
  family: boolean;
}

export interface Friend {
  id: string;
  name: string;
  friendCode: string;
}

export interface LogEntry {
  id: string;
  mine: boolean; // true = I raided someone, false = someone raided me
  otherName: string;
  castleName: string;
  stars: number;
  timeMs: number;
  gold: number;
  at: string;
  reactions: { emoji: string; phrase: number | null; fromMe: boolean }[];
}

export type { PartyMemberView, PartyState };
/** A party action without the player (added by the caller). */
export type PartyCall = PartyRequest extends infer R ? (R extends { playerId: string } ? Omit<R, 'playerId'> : never) : never;

export interface Ticket {
  raidId: string;
  seed: number;
  castle: Castle;
  timeLimitSeconds: number | null;
  /** The server's build of your hero for this raid (it replays with these). */
  loadouts?: Loadout[];
  /** A group raid: the others, in hero order (1..4). */
  party?: { playerId: string; name: string; loadouts: Loadout[] }[];
}

export interface FinishResult {
  outcome: RaidOutcome | null;
  status: string;
  gold: number;
  validation: Validation | null;
  settlement: RaidSettlement | null;
  xp?: number;
  loot?: { items: Item[]; materials: Record<string, number>; plans: string[] } | null;
  party?: { playerId: string; gold: number; xp: number; items: number }[];
}

export interface LeaderRow {
  playerId: string;
  name: string;
  crowns: number;
  heartLevel: number;
  isMe: boolean;
}

export type EconomyCall = { action: 'state' } | { action: 'collect' } | { action: 'upgrade-heart' } | { action: 'unlock'; id: UnlockId } | { action: 'buy-dual-spec' } | { action: 'reset-talents' };

/** Copies the server's wallet into the local save. */
export function mirrorEconomy(profileId: string, row: EconomyRow): void {
  store.update(profileId, (p) => ({
    ...p,
    gold: row.gold,
    crowns: row.crowns,
    unlocks: row.unlocks,
    mineCollectedAt: row.mineCollectedAt,
    shieldUntil: row.shieldUntil,
    castle: { ...p.castle, heartLevel: row.heartLevel },
    // The server keeps the real XP.
    hero: { ...p.hero, xp: Math.max(p.hero.xp, row.xp ?? 0) },
  }));
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type Status = { kind: 'off' } | { kind: 'connecting' } | { kind: 'on'; userId: string; email: string | null } | { kind: 'error'; message: string };

class Online {
  private sb: SupabaseClient | null = null;
  status: Status = { kind: 'off' };
  private listeners = new Set<() => void>();

  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private set(s: Status): void {
    this.status = s;
    for (const l of this.listeners) l();
  }

  get on(): boolean {
    return this.status.kind === 'on';
  }

  /** Connect with saved settings, if any. */
  async autoConnect(): Promise<void> {
    const cfg = loadConfig();
    if (cfg) await this.connect(cfg).catch(() => undefined);
  }

  async connect(cfg: OnlineConfig): Promise<void> {
    this.set({ kind: 'connecting' });
    try {
      const sb = createClient(cfg.url.trim(), cfg.anonKey.trim(), { auth: { persistSession: true, storageKey: 'rek-auth', autoRefreshToken: true } });
      let { data } = await sb.auth.getSession();
      if (!data.session) {
        const res = await sb.auth.signInAnonymously();
        if (res.error) throw res.error;
        data = { session: res.data.session };
      }
      const user = data.session?.user;
      if (!user) throw new Error('Fikk ikke logget inn.');
      this.sb = sb;
      saveConfig(cfg);
      this.set({ kind: 'on', userId: user.id, email: user.email ?? null });
    } catch (e) {
      this.sb = null;
      const raw = e instanceof Error ? e.message : String(e);
      const message = /fetch|network|invalid url/i.test(raw)
        ? 'Fant ikke serveren. Sjekk adressen og at du er på nett.'
        : /anonymous/i.test(raw)
          ? 'Anonym innlogging er slått av i Supabase-prosjektet (se docs/SUPABASE.md).'
          : raw;
      this.set({ kind: 'error', message });
      throw new Error(message);
    }
  }

  async disconnect(): Promise<void> {
    await this.sb?.auth.signOut().catch(() => undefined);
    this.sb = null;
    saveConfig(null);
    for (const p of store.snapshot.profiles) store.update(p.id, (q) => ({ ...q, remoteId: undefined, friendCode: undefined }));
    this.set({ kind: 'off' });
  }

  /** Keeps the account across devices: sends a sign-in link to an e-mail. */
  async linkEmail(email: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.auth.updateUser({ email });
    if (error) throw error;
  }

  private client(): SupabaseClient {
    if (!this.sb) throw new Error('Ikke på nett.');
    return this.sb;
  }

  // ------------------------------------------------------------ players

  private ensuring = new Map<string, Promise<string>>();

  /** Creates the player and castle rows the first time, then keeps them in sync. */
  ensurePlayer(profile: Profile): Promise<string> {
    const running = this.ensuring.get(profile.id);
    if (running) return running;
    // Always work from the latest saved copy (it may have a remote id by now).
    const latest = store.snapshot.profiles.find((p) => p.id === profile.id) ?? profile;
    const job = this.doEnsurePlayer({ ...latest, classId: profile.classId, castle: profile.castle }).finally(() => this.ensuring.delete(profile.id));
    this.ensuring.set(profile.id, job);
    return job;
  }

  private async doEnsurePlayer(profile: Profile): Promise<string> {
    const sb = this.client();
    if (profile.remoteId) {
      const { data } = await sb.from('players').select('id, friend_code').eq('id', profile.remoteId).maybeSingle();
      if (data) {
        await sb.from('players').update({ name: profile.name, class_id: profile.classId, profile_type: profile.type }).eq('id', data.id);
        if (data.friend_code !== profile.friendCode) store.update(profile.id, (p) => ({ ...p, friendCode: data.friend_code }));
        return data.id as string;
      }
    }
    const { data, error } = await sb.from('players').insert({ name: profile.name, profile_type: profile.type, class_id: profile.classId }).select('id, friend_code').single();
    if (error) throw error;
    store.update(profile.id, (p) => ({ ...p, remoteId: data.id, friendCode: data.friend_code }));
    await this.pushCastle({ ...profile, remoteId: data.id });
    // Bring offline progress along (once, capped by the server).
    const row = await this.invoke<EconomyRow>('economy', { playerId: data.id, action: 'import', gold: profile.gold, heartLevel: profile.castle.heartLevel, castle: profile.castle, xp: profile.hero.xp });
    mirrorEconomy(profile.id, row);
    return data.id as string;
  }

  async pushCastle(profile: Profile): Promise<void> {
    const remoteId = profile.remoteId ?? store.snapshot.profiles.find((p) => p.id === profile.id)?.remoteId;
    if (!remoteId) return;
    profile = { ...profile, remoteId };
    const sb = this.client();
    const { validation: _ignored, ...data } = profile.castle;
    const { error } = await sb.from('castles').upsert({ player_id: profile.remoteId, data: { ...data, validation: null }, version: profile.castle.version, updated_at: new Date().toISOString() });
    if (error) throw error;
  }

  // ------------------------------------------------------------ friends

  async friends(profile: Profile): Promise<Friend[]> {
    if (!profile.remoteId) return [];
    const { data, error } = await this.client().from('friendships').select('friend:players!friendships_friend_id_fkey(id, name, friend_code)').eq('player_id', profile.remoteId);
    if (error) throw error;
    return (data ?? [])
      .map((r) => r.friend as unknown as { id: string; name: string; friend_code: string } | null)
      .filter((f): f is { id: string; name: string; friend_code: string } => !!f)
      .map((f) => ({ id: f.id, name: f.name, friendCode: f.friend_code }));
  }

  async addFriend(profile: Profile, code: string): Promise<string> {
    const id = await this.ensurePlayer(profile);
    const { data, error } = await this.client().rpc('add_friend', { my_player: id, code });
    if (error) throw new Error(error.message.includes('unknown code') ? 'Fant ingen med den koden.' : error.message.includes('that is you') ? 'Det er din egen kode.' : error.message);
    const row = (data as { id: string; name: string }[])[0];
    return row?.name ?? '';
  }

  async removeFriend(profile: Profile, friendId: string): Promise<void> {
    if (!profile.remoteId) return;
    const { error } = await this.client().rpc('remove_friend', { my_player: profile.remoteId, friend: friendId });
    if (error) throw error;
  }

  async targets(profile: Profile): Promise<FriendTarget[]> {
    if (!profile.remoteId) return [];
    const { data, error } = await this.client().rpc('list_targets', { my_player: profile.remoteId });
    if (error) throw error;
    return ((data ?? []) as { player_id: string; name: string; data: Castle; version: number; validation: Validation | null; family: boolean }[]).map((r) => ({
      playerId: r.player_id,
      name: r.name,
      castle: migrateCastle({ ...r.data, version: r.version, validation: r.validation }),
      family: r.family,
    }));
  }

  // ------------------------------------------------------------ raids

  private async invoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client().functions.invoke(fn, { body });
    if (error) {
      // The function's own message is in the response body.
      const ctx = (error as { context?: Response }).context;
      let message = error.message;
      try {
        const j = ctx ? ((await ctx.json()) as { message?: string }) : null;
        if (j?.message) message = j.message;
      } catch {
        /* keep the generic message */
      }
      throw new Error(message);
    }
    return data as T;
  }

  startRaid(body: { playerId: string; ownerId?: string; aiKey?: string; validate?: boolean; hero?: HeroData; partyId?: string; dungeon?: { id: string; difficulty: 'normal' | 'elite' | 'heroic' | 'mythic' } }): Promise<Ticket> {
    return this.invoke<Ticket>('start-raid', body);
  }

  finishRaid(raidId: string, inputs: string, partyInputs?: string[]): Promise<FinishResult> {
    return this.invoke<FinishResult>('finish-raid', { raidId, inputs, ...(partyInputs ? { partyInputs } : {}) });
  }

  // ------------------------------------------------------------ groups

  party(body: PartyCall & { playerId: string }): Promise<PartyState> {
    return this.invoke<PartyState>('party', body as Record<string, unknown>);
  }

  /** The group's live channel: lockstep frames during a raid, start and "something changed" pings in the lobby. */
  partyWire(partyId: string): Wire {
    const sb = this.client();
    const channel = sb.channel(`party:${partyId}`, { config: { broadcast: { self: false, ack: false } } });
    const handlers: ((m: NetMsg) => void)[] = [];
    const queue: NetMsg[] = [];
    let ready = false;
    channel.on('broadcast', { event: 'm' }, ({ payload }) => {
      for (const fn of handlers) fn(payload as NetMsg);
    });
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      ready = true;
      for (const m of queue.splice(0)) void channel.send({ type: 'broadcast', event: 'm', payload: m });
    });
    return {
      send: (m) => {
        if (!ready) queue.push(m);
        else void channel.send({ type: 'broadcast', event: 'm', payload: m });
      },
      onMessage: (fn) => handlers.push(fn),
      close: () => {
        handlers.length = 0;
        void sb.removeChannel(channel);
      },
    };
  }

  // ------------------------------------------------------------ economy

  async economy(profile: Profile, call: EconomyCall): Promise<EconomyRow> {
    const playerId = await this.ensurePlayer(profile);
    const row = await this.invoke<EconomyRow>('economy', { playerId, ...call });
    mirrorEconomy(profile.id, row);
    return row;
  }

  async town(profile: Profile, call: DistributiveOmit<TownRequest, 'playerId'>): Promise<TownResult> {
    const playerId = await this.ensurePlayer(profile);
    const res = await this.invoke<TownResult>('town', { playerId, ...call });
    mirrorEconomy(profile.id, res.economy);
    store.update(profile.id, (p) => {
      let items = p.hero.items;
      if (res.removed) items = items.filter((i) => i.uid !== res.removed);
      if (res.item && !items.some((i) => i.uid === res.item!.uid)) items = [...items, res.item];
      for (const it of res.items ?? []) if (!items.some((i) => i.uid === it.uid)) items = [...items, it];
      return { ...p, materials: res.town.materials, plans: res.town.plans, smithyLevel: res.town.smithyLevel, forgeCounter: res.town.forgeCounter, hero: { ...p.hero, items } };
    });
    return res;
  }

  async leaderboard(profile: Profile): Promise<LeaderRow[]> {
    const playerId = await this.ensurePlayer(profile);
    const { data, error } = await this.client().rpc('leaderboard', { my_player: playerId });
    if (error) throw error;
    return ((data ?? []) as { player_id: string; name: string; crowns: number; heart_level: number; is_me: boolean }[]).map((r) => ({
      playerId: r.player_id,
      name: r.name,
      crowns: r.crowns,
      heartLevel: r.heart_level,
      isMe: r.is_me,
    }));
  }

  // ------------------------------------------------------------ raid log

  async raidLog(profile: Profile): Promise<LogEntry[]> {
    if (!profile.remoteId) return [];
    const me = profile.remoteId;
    const { data, error } = await this.client()
      .from('raids')
      .select('id, attacker_id, owner_id, stars, gold, outcome, started_at, castle_snapshot->name, attacker:players!raids_attacker_id_fkey(name), owner:players!raids_owner_id_fkey(name), reactions(emoji, phrase, from_player)')
      .or(`attacker_id.eq.${me},owner_id.eq.${me}`)
      .eq('status', 'finished')
      .eq('mode', 'raid')
      .not('owner_id', 'is', null)
      .order('started_at', { ascending: false })
      .limit(30);
    if (error) throw error;
    type Row = {
      id: string;
      attacker_id: string;
      owner_id: string;
      stars: number | null;
      gold: number;
      outcome: RaidOutcome | null;
      started_at: string;
      name: string;
      attacker: { name: string } | null;
      owner: { name: string } | null;
      reactions: { emoji: string; phrase: number | null; from_player: string }[];
    };
    return ((data ?? []) as unknown as Row[])
      .filter((r) => r.attacker_id !== r.owner_id)
      .map((r) => {
        const mine = r.attacker_id === me;
        return {
          id: r.id,
          mine,
          otherName: (mine ? r.owner?.name : r.attacker?.name) ?? 'Ukjent',
          castleName: r.name,
          stars: r.stars ?? 0,
          timeMs: r.outcome?.timeMs ?? 0,
          gold: r.gold,
          at: r.started_at,
          reactions: r.reactions.map((x) => ({ emoji: x.emoji, phrase: x.phrase, fromMe: x.from_player === me })),
        };
      });
  }

  async react(profile: Profile, raidId: string, emoji: string, phrase: number | null): Promise<void> {
    if (!profile.remoteId) return;
    const { error } = await this.client().from('reactions').insert({ raid_id: raidId, from_player: profile.remoteId, emoji, phrase });
    if (error) throw new Error(error.code === '23505' ? 'Du har allerede reagert.' : error.message);
  }
}

export const online = new Online();
