// Groups (parties) on the server: the leader invites friends, they accept,
// each member hands in their hero, and the leader starts a raid for everyone.
// Shared by the `party` edge function and the tests.

import { MAX_PARTY } from '../core/sim/raidSim';
import { migrateHero, specClass, type HeroData } from '../core/hero/hero';
import type { ClassId } from '../core/types';
import type { PlayerRow } from './raids';

export interface PartyRow {
  id: string;
  leaderId: string;
  status: 'open' | 'closed';
  createdAt: number;
}

export interface PartyMemberRow {
  partyId: string;
  playerId: string;
  status: 'invited' | 'joined';
  /** 0 = leader; the hero's index in the raid. */
  slot: number;
  hero: HeroData | null;
}

export interface PartyDb {
  player(id: string): Promise<PlayerRow | null>;
  mayRaid(attackerId: string, ownerId: string): Promise<boolean>;
  party(id: string): Promise<PartyRow | null>;
  /** The open party this player has joined (as leader or member), if any. */
  partyOf(playerId: string): Promise<PartyRow | null>;
  members(partyId: string): Promise<PartyMemberRow[]>;
  /** Open parties that have invited this player. */
  invitesFor(playerId: string): Promise<PartyRow[]>;
  createParty(leaderId: string): Promise<PartyRow>;
  closeParty(id: string): Promise<void>;
  putMember(row: PartyMemberRow): Promise<void>;
  removeMember(partyId: string, playerId: string): Promise<void>;
}

export class PartyError extends Error {
  constructor(
    public code: 'forbidden' | 'invalid' | 'not-found' | 'full',
    message: string,
  ) {
    super(message);
  }
}

export type PartyRequest =
  | { playerId: string; action: 'state' }
  | { playerId: string; action: 'create' }
  | { playerId: string; action: 'invite'; friendId: string }
  | { playerId: string; action: 'accept'; partyId: string }
  | { playerId: string; action: 'decline'; partyId: string }
  | { playerId: string; action: 'leave' }
  | { playerId: string; action: 'kick'; memberId: string }
  | { playerId: string; action: 'hero'; hero: HeroData };

export interface PartyMemberView {
  playerId: string;
  name: string;
  classId: ClassId;
  status: 'invited' | 'joined';
  slot: number;
  ready: boolean;
}

export interface PartyState {
  party: { id: string; leaderId: string; members: PartyMemberView[] } | null;
  invites: { partyId: string; leaderName: string }[];
}

async function view(db: PartyDb, party: PartyRow | null): Promise<PartyState['party']> {
  if (!party) return null;
  const rows = await db.members(party.id);
  const members: PartyMemberView[] = [];
  for (const r of rows.sort((a, b) => a.slot - b.slot)) {
    const p = await db.player(r.playerId);
    if (!p) continue;
    let classId = p.classId as ClassId;
    if (r.hero) {
      try {
        const h = migrateHero(r.hero);
        const spec = h.specs[h.activeSpec] ?? h.specs[0];
        if (spec) classId = specClass(h, spec);
      } catch {
        // A broken hero is caught when the raid starts.
      }
    }
    members.push({ playerId: r.playerId, name: p.name, classId, status: r.status, slot: r.slot, ready: r.status === 'joined' && !!r.hero });
  }
  return { id: party.id, leaderId: party.leaderId, members };
}

async function state(db: PartyDb, playerId: string): Promise<PartyState> {
  const party = await view(db, await db.partyOf(playerId));
  const invites: PartyState['invites'] = [];
  for (const p of await db.invitesFor(playerId)) {
    const leader = await db.player(p.leaderId);
    invites.push({ partyId: p.id, leaderName: leader?.name ?? '?' });
  }
  return { party, invites };
}

function freeSlot(rows: PartyMemberRow[]): number {
  for (let s = 1; s < MAX_PARTY; s++) if (!rows.some((r) => r.slot === s)) return s;
  return -1;
}

export async function partyAction(db: PartyDb, accountId: string, req: PartyRequest): Promise<PartyState> {
  const me = await db.player(req.playerId);
  if (!me || me.accountId !== accountId) throw new PartyError('forbidden', 'Ikke din spiller.');
  const mine = await db.partyOf(me.id);

  switch (req.action) {
    case 'state':
      break;

    case 'create': {
      if (mine) throw new PartyError('invalid', 'Du er allerede i en gruppe.');
      const party = await db.createParty(me.id);
      await db.putMember({ partyId: party.id, playerId: me.id, status: 'joined', slot: 0, hero: null });
      break;
    }

    case 'invite': {
      if (!mine || mine.leaderId !== me.id) throw new PartyError('forbidden', 'Bare gruppelederen kan invitere.');
      if (req.friendId === me.id) throw new PartyError('invalid', 'Du er allerede med.');
      if (!(await db.mayRaid(me.id, req.friendId))) throw new PartyError('forbidden', 'Dere er ikke venner.');
      const rows = await db.members(mine.id);
      if (rows.some((r) => r.playerId === req.friendId)) break;
      const slot = freeSlot(rows);
      if (slot < 0) throw new PartyError('full', `En gruppe har plass til ${MAX_PARTY}.`);
      await db.putMember({ partyId: mine.id, playerId: req.friendId, status: 'invited', slot, hero: null });
      break;
    }

    case 'accept': {
      if (mine && mine.id !== req.partyId) throw new PartyError('invalid', 'Forlat gruppen du er i først.');
      const party = await db.party(req.partyId);
      if (!party || party.status !== 'open') throw new PartyError('not-found', 'Gruppen finnes ikke lenger.');
      const row = (await db.members(party.id)).find((r) => r.playerId === me.id);
      if (!row) throw new PartyError('forbidden', 'Du er ikke invitert.');
      await db.putMember({ ...row, status: 'joined' });
      break;
    }

    case 'decline':
      await db.removeMember(req.partyId, me.id);
      break;

    case 'leave':
      if (!mine) break;
      if (mine.leaderId === me.id) await db.closeParty(mine.id);
      else await db.removeMember(mine.id, me.id);
      break;

    case 'kick': {
      if (!mine || mine.leaderId !== me.id) throw new PartyError('forbidden', 'Bare gruppelederen kan fjerne noen.');
      if (req.memberId !== me.id) await db.removeMember(mine.id, req.memberId);
      break;
    }

    case 'hero': {
      if (!mine) throw new PartyError('invalid', 'Du er ikke i en gruppe.');
      const row = (await db.members(mine.id)).find((r) => r.playerId === me.id);
      if (!row || row.status !== 'joined') throw new PartyError('invalid', 'Du er ikke med i gruppen.');
      // Checked properly (level, items) when the leader starts the raid.
      await db.putMember({ ...row, hero: req.hero });
      break;
    }
  }
  return state(db, me.id);
}
