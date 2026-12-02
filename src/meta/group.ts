// Your group for the next raid.
//
// Offline (and on this device): bot companions — a class of your choice, or
// another family profile's own hero — played by the autopilot next to you.
// Online: a real group of friends (see src/server/party.ts), kept in sync
// over a Supabase Realtime channel.

import { CLASSES } from '../core/content';
import { defaultLoadout, heroLevel, raidLoadouts, type Loadout } from '../core/hero/hero';
import type { NetMsg, Wire } from '../core/net/lockstep';
import { MAX_PARTY } from '../core/sim/raidSim';
import type { ClassId } from '../core/types';
import { online, type PartyCall, type PartyState } from '../net/online';
import { store, type Profile } from './store';

export type Companion = { kind: 'class'; classId: ClassId } | { kind: 'profile'; profileId: string };

export interface StartMsg {
  ticket: unknown;
  names: string[];
  title: string;
  recordKey?: string;
}

type Listener = () => void;
const KEY = 'rek.group';

function loadCompanions(): Record<string, Companion[]> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, Companion[]>) : {};
  } catch {
    return {};
  }
}

class GroupStore {
  private companions = loadCompanions();
  private listeners = new Set<Listener>();
  /** The online group for the active profile, as the server last told us. */
  party: PartyState | null = null;
  partyError: string | null = null;
  private partyFor: string | null = null;
  private wire: Wire | null = null;
  private wireFor: string | null = null;
  private startListeners = new Set<(m: StartMsg) => void>();
  private version = 0;

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** Changes whenever anything here changes (for useSyncExternalStore). */
  get snapshot(): number {
    return this.version;
  }

  private emit(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  // ------------------------------------------------------------ companions

  companionsOf(profileId: string): Companion[] {
    return this.companions[profileId] ?? [];
  }

  setCompanions(profileId: string, list: Companion[]): void {
    this.companions = { ...this.companions, [profileId]: list.slice(0, MAX_PARTY - 1) };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.companions));
    } catch {
      // Private mode: the group lasts until the page closes.
    }
    this.emit();
  }

  addCompanion(profileId: string, c: Companion): void {
    const list = this.companionsOf(profileId);
    if (list.length >= MAX_PARTY - 1) return;
    if (c.kind === 'profile' && list.some((x) => x.kind === 'profile' && x.profileId === c.profileId)) return;
    this.setCompanions(profileId, [...list, c]);
  }

  removeCompanion(profileId: string, index: number): void {
    this.setCompanions(
      profileId,
      this.companionsOf(profileId).filter((_, i) => i !== index),
    );
  }

  /** Name and loadouts for each companion; companions follow your level. */
  companionHeroes(profile: Profile): { name: string; loadouts: Loadout[] }[] {
    const level = heroLevel(profile.hero);
    const out: { name: string; loadouts: Loadout[] }[] = [];
    for (const c of this.companionsOf(profile.id)) {
      if (c.kind === 'class') out.push({ name: `${CLASSES[c.classId].name} (bot)`, loadouts: [defaultLoadout(c.classId, level)] });
      else {
        const p = store.snapshot.profiles.find((x) => x.id === c.profileId);
        if (p) out.push({ name: p.name, loadouts: raidLoadouts(p.hero).slice(0, 1) });
      }
    }
    return out;
  }

  // ------------------------------------------------------------ online group

  /** Is the active profile in an online group with at least one other member? */
  partyActive(profile: Profile): boolean {
    const p = this.partyFor === profile.id ? this.party?.party : null;
    return !!p && p.members.filter((m) => m.status === 'joined').length > 1;
  }

  isLeader(profile: Profile): boolean {
    const p = this.partyFor === profile.id ? this.party?.party : null;
    return !!p && !!profile.remoteId && p.leaderId === profile.remoteId;
  }

  async refresh(profile: Profile): Promise<void> {
    await this.call(profile, { action: 'state' });
  }

  async call(profile: Profile, call: PartyCall): Promise<void> {
    if (!online.on) return;
    try {
      const playerId = await online.ensurePlayer(profile);
      const before = this.party?.party?.members.find((m) => m.playerId === playerId)?.status;
      const st = await online.party({ ...call, playerId });
      this.party = st;
      this.partyFor = profile.id;
      this.partyError = null;
      this.connect(st);
      // Hand our hero in as soon as we've joined (and when asked to refresh).
      const meNow = st.party?.members.find((m) => m.playerId === playerId);
      if (meNow?.status === 'joined' && (before !== 'joined' || !meNow.ready) && call.action !== 'hero') {
        const latest = store.snapshot.profiles.find((p) => p.id === profile.id) ?? profile;
        this.party = await online.party({ action: 'hero', hero: latest.hero, playerId });
      }
      if (call.action !== 'state') this.wire?.send({ k: 'changed' });
    } catch (e) {
      this.partyError = e instanceof Error ? e.message : String(e);
    }
    this.emit();
  }

  /** Keeps one channel open for the group we're in. */
  private connect(st: PartyState): void {
    const id = st.party?.id ?? null;
    if (id === this.wireFor) return;
    this.wire?.close();
    this.wire = null;
    this.wireFor = id;
    if (!id) return;
    const wire = online.partyWire(id);
    wire.onMessage((m: NetMsg) => {
      if (m.k === 'changed') {
        const p = store.snapshot.profiles.find((x) => x.id === this.partyFor);
        if (p) void this.refresh(p);
      }
      if (m.k === 'start') for (const l of this.startListeners) l(m);
    });
    this.wire = wire;
  }

  /** The leader tells everyone the raid has started. */
  announceStart(m: StartMsg): void {
    this.wire?.send({ k: 'start', ...m });
  }

  onStart(l: (m: StartMsg) => void): () => void {
    this.startListeners.add(l);
    return () => this.startListeners.delete(l);
  }

  /** A fresh channel to the group for one raid's lockstep (the lobby channel stays for the lobby). */
  raidWire(): Wire | null {
    return this.wireFor ? online.partyWire(`${this.wireFor}:raid`) : null;
  }

  get partyId(): string | null {
    return this.wireFor;
  }
}

export const group = new GroupStore();
