// Server side of a raid, shared by the Supabase edge functions and the tests.
// The client asks for a raid (start), plays it, and sends its inputs back
// (finish). The server replays the inputs on the same castle snapshot and
// seed with the same deterministic simulation; only that result counts.

import { aiCastleFromKey } from '../core/ai/generator';
import { castleProblems, makeValidation, validationState } from '../core/building';
import { migrateCastle } from '../core/castleMap';
import { RULES, TICK_RATE, aiMonsterLevel } from '../core/rules';
import { decodeInputs, NO_INPUT, type TickInput } from '../core/sim/input';
import { RaidSim, type RaidOutcome } from '../core/sim/raidSim';
import { memberSeed } from '../core/rng';
import { DIFFICULTIES, DIFFICULTY, dungeonById, dungeonCastle, dungeonKey, dungeonMonsterLevel, previousDifficulty, weekKey, weeklyAffixes, type Difficulty } from '../core/dungeons';
import { toClassId, type Castle, type ClassId, type ProfileType, type Validation } from '../core/types';
import { lockedInCastle } from '../core/economy';
import { defaultLoadout, heroProblems, levelForXp, migrateHero, raidLoadouts, raidXp, type HeroData, type Loadout } from '../core/hero/hero';
import { settleRaid, type RaidSettlement } from './economy';
import type { TownDb } from './town';
import type { PartyDb } from './party';
import { rollWeaponDrops } from '../core/hero/weapons';
import { rollDrops } from '../core/hero/hero';
import type { Item } from '../core/hero/items';

export interface PlayerRow {
  id: string;
  accountId: string;
  name: string;
  profileType: ProfileType;
  classId: ClassId;
}

export interface CastleRow {
  playerId: string;
  data: Castle;
  version: number;
  validation: Validation | null;
}

export type RaidMode = 'raid' | 'validate';

export interface RaidRow {
  id: string;
  attackerId: string;
  ownerId: string | null;
  aiKey: string | null;
  mode: RaidMode;
  castleSnapshot: Castle;
  seed: number;
  profileType: ProfileType;
  classId: ClassId;
  status: 'started' | 'finished' | 'abandoned' | 'rejected';
  startedAt: number;
  /** The hero as the server built it (null on raids from before heroes). */
  loadouts: Loadout[] | null;
  /** The rest of the group (heroes 1..4), as the server built them. */
  party?: PartyEntry[] | null;
}

export interface PartyEntry {
  playerId: string;
  name: string;
  loadouts: Loadout[];
}

/** What the server needs from the database. */
export interface RaidDb {
  player(id: string): Promise<PlayerRow | null>;
  castle(playerId: string): Promise<CastleRow | null>;
  /** Friends, or two players on the same account. */
  mayRaid(attackerId: string, ownerId: string): Promise<boolean>;
  insertRaid(row: Omit<RaidRow, 'id' | 'status' | 'startedAt'>): Promise<RaidRow>;
  raid(id: string): Promise<RaidRow | null>;
  /** Raids started by this player since a time (for cooldowns). */
  raidsSince(attackerId: string, ownerId: string | null, aiKey: string | null, since: number): Promise<number>;
  finishRaid(id: string, patch: { status: RaidRow['status']; outcome: RaidOutcome | null; stars: number | null; gold: number; finishedAt: number }): Promise<void>;
  setValidation(playerId: string, version: number, validation: Validation): Promise<boolean>;
  setRaidGold(id: string, gold: number): Promise<void>;
}

export type GameDb = RaidDb & TownDb & Partial<Pick<PartyDb, 'partyOf' | 'members'>>;

export class RaidError extends Error {
  constructor(
    public code: 'not-found' | 'forbidden' | 'not-live' | 'invalid' | 'too-many' | 'bad-replay' | 'shielded',
    message: string,
  ) {
    super(message);
  }
}

export interface StartRaidRequest {
  playerId: string;
  /** Raid another player's castle… */
  ownerId?: string;
  /** …or one of the day's AI castles… */
  aiKey?: string;
  /** …or a dungeon at a difficulty… */
  dungeon?: { id: string; difficulty: Difficulty };
  /** …or validate your own. */
  validate?: boolean;
  /** The hero (equipment, talents, abilities). XP and dual spec come from the server. */
  hero?: HeroData;
  /** Raid with your group (you must lead it): everyone who has joined comes along. */
  partyId?: string;
}

export interface StartRaidResponse {
  raidId: string;
  seed: number;
  castle: Castle;
  mode: RaidMode;
  timeLimitSeconds: number | null;
  loadouts: Loadout[];
  /** The rest of the group, in hero order (1..4). */
  party?: PartyEntry[];
}

/** Checks a hero sent by a client and builds its loadouts; XP and dual spec are the server's. */
async function trustedLoadouts(db: GameDb, playerId: string, sent: HeroData, who: string): Promise<Loadout[]> {
  const eco = await db.economy(playerId);
  const migrated = migrateHero(sent);
  const hero: HeroData = { ...migrated, xp: eco?.xp ?? 0, dualSpec: !!migrated.dualSpec && !!eco?.dualSpec };
  if (!hero.dualSpec) hero.activeSpec = 0;
  const problems = heroProblems(hero, levelForXp(hero.xp));
  if (problems.length > 0) throw new RaidError('invalid', `${who} ser ikke riktig ut: ${problems[0]}`);
  return raidLoadouts(hero);
}

export async function startRaid(db: GameDb, accountId: string, req: StartRaidRequest, now: number, randomSeed: () => number): Promise<StartRaidResponse> {
  const me = await db.player(req.playerId);
  if (!me || me.accountId !== accountId) throw new RaidError('forbidden', 'Ikke din spiller.');

  let castle: Castle;
  let mode: RaidMode = 'raid';
  let ownerId: string | null = null;
  let aiKey: string | null = null;

  if (req.validate) {
    const own = await db.castle(me.id);
    if (!own) throw new RaidError('not-found', 'Du har ikke noe slott ennå.');
    const eco = await db.economy(me.id);
    const myLevel = levelForXp(eco?.xp ?? 0);
    if (castleProblems(own.data, myLevel).length > 0) throw new RaidError('invalid', 'Slottet har problemer som må rettes først.');
    castle = migrateCastle({ ...own.data, version: own.version, validation: null, heartLevel: eco?.heartLevel ?? 1 });
    if (castleProblems(castle, myLevel).length > 0) throw new RaidError('invalid', 'Slottet bruker mer enn hjertenivået tillater.');
    const locked = lockedInCastle(castle, eco?.unlocks ?? []);
    if (locked.length > 0) throw new RaidError('invalid', `Slottet bruker ting du ikke har låst opp: ${locked.join(', ')}.`);
    mode = 'validate';
    ownerId = me.id;
    castle.monsterLevel = myLevel;
  } else if (req.ownerId) {
    if (req.ownerId === me.id) throw new RaidError('invalid', 'Bruk validering for ditt eget slott.');
    if (!(await db.mayRaid(me.id, req.ownerId))) throw new RaidError('forbidden', 'Dere er ikke venner.');
    const target = await db.castle(req.ownerId);
    if (!target) throw new RaidError('not-found', 'Slottet finnes ikke.');
    const ownerEco = await db.economy(req.ownerId);
    // Monsters are as strong as the owner's hero.
    castle = migrateCastle({ ...target.data, version: target.version, validation: target.validation, heartLevel: ownerEco?.heartLevel ?? 1, monsterLevel: levelForXp(ownerEco?.xp ?? 0) });
    if (validationState(castle).kind === 'needs-validation' || castleProblems(castle, castle.monsterLevel).length > 0 || lockedInCastle(castle, ownerEco?.unlocks ?? []).length > 0)
      throw new RaidError('not-live', 'Slottet er ikke live.');
    if (ownerEco?.shieldUntil && ownerEco.shieldUntil > now) throw new RaidError('shielded', 'Slottet har skjold etter et raid. Prøv igjen senere.');
    ownerId = req.ownerId;
    const recent = await db.raidsSince(me.id, ownerId, null, now - RULES.raidCooldownHours * 3600_000);
    if (recent >= RULES.raidsPerCooldown) throw new RaidError('too-many', `Du har raidet dette slottet ${RULES.raidsPerCooldown} ganger nylig. Prøv igjen senere.`);
  } else if (req.dungeon) {
    const dungeon = dungeonById(req.dungeon.id);
    const difficulty = req.dungeon.difficulty;
    if (!dungeon || !DIFFICULTIES.includes(difficulty)) throw new RaidError('not-found', 'Ukjent fangehull.');
    // Elite, Heroisk and Mytisk open when you've cleared the one before.
    const prev = previousDifficulty(difficulty);
    if (prev) {
      const hist = await db.aiHistory(me.id, dungeonKey(dungeon.id, prev), '');
      if (hist.bestStars <= 0) throw new RaidError('forbidden', `Klar ${DIFFICULTY[prev].name} først.`);
    }
    const myEco = await db.economy(me.id);
    castle = {
      ...dungeonCastle(dungeon, difficulty),
      monsterLevel: dungeonMonsterLevel(dungeon, difficulty, levelForXp(myEco?.xp ?? 0)),
      difficulty,
      ...(difficulty === 'mythic' ? { affixes: weeklyAffixes(weekKey(new Date(now))) } : {}),
    };
    aiKey = dungeonKey(dungeon.id, difficulty);
  } else if (req.aiKey) {
    const day = req.aiKey.slice(3, 13);
    const age = now - Date.parse(`${day}T12:00:00Z`);
    // Today's castles in any time zone (±1.5 days around noon UTC).
    if (!(age > -36 * 3600_000 && age < 36 * 3600_000)) throw new RaidError('invalid', 'Det AI-slottet er ikke tilgjengelig lenger.');
    const ai = aiCastleFromKey(req.aiKey);
    if (!ai) throw new RaidError('not-found', 'Ukjent AI-slott.');
    // AI castles follow the raider's level.
    const myEco = await db.economy(me.id);
    castle = { ...ai.castle, monsterLevel: aiMonsterLevel(levelForXp(myEco?.xp ?? 0), Number(req.aiKey.split(':')[3] ?? 0)) };
    aiKey = req.aiKey;
  } else {
    throw new RaidError('invalid', 'Mangler mål for raidet.');
  }

  // The hero: trust the equipment within reason, but XP and dual spec are ours.
  let loadouts: Loadout[] = [defaultLoadout(toClassId(me.classId))];
  if (req.hero) loadouts = await trustedLoadouts(db, me.id, req.hero, 'Helten');

  // The group: everyone who has joined and handed in a hero.
  let party: PartyEntry[] | null = null;
  if (req.partyId) {
    if (mode !== 'raid') throw new RaidError('invalid', 'Grupper kan ikke validere slott.');
    if (!db.partyOf || !db.members) throw new RaidError('invalid', 'Grupper er ikke tilgjengelig.');
    const p = await db.partyOf(me.id);
    if (!p || p.id !== req.partyId || p.leaderId !== me.id) throw new RaidError('forbidden', 'Bare gruppelederen kan starte.');
    const rows = (await db.members(p.id)).filter((r) => r.status === 'joined' && r.playerId !== me.id).sort((a, b) => a.slot - b.slot);
    party = [];
    for (const r of rows) {
      const member = await db.player(r.playerId);
      if (!member || !r.hero) throw new RaidError('invalid', `${member?.name ?? 'En i gruppen'} er ikke klar.`);
      party.push({ playerId: r.playerId, name: member.name, loadouts: await trustedLoadouts(db, r.playerId, r.hero, member.name) });
    }
    if (party.length === 0) party = null;
  }

  const seed = randomSeed() >>> 0;
  const classId = loadouts[0]!.classId;
  const row = await db.insertRaid({ attackerId: me.id, ownerId, aiKey, mode, castleSnapshot: castle, seed, profileType: me.profileType, classId, loadouts, ...(party ? { party } : {}) });
  return { raidId: row.id, seed, castle, mode, timeLimitSeconds: mode === 'validate' ? RULES.validationTimeLimitSeconds : null, loadouts, ...(party ? { party } : {}) };
}

export interface FinishRaidRequest {
  raidId: string;
  /** encodeInputs() of every tick played. */
  inputs: string;
  /** A group raid: encodeInputs() per hero (index 0 = the leader, same as `inputs`). */
  partyInputs?: string[];
}

export interface FinishRaidResponse {
  outcome: RaidOutcome | null;
  status: RaidRow['status'];
  gold: number;
  validation: Validation | null;
  settlement: RaidSettlement | null;
  xp: number;
  /** What the server put in your bags (the app rolls the same from the seed). */
  loot: { items: Item[]; materials: Record<string, number>; plans: string[] } | null;
  /** A group raid: what each of the others got. */
  party?: { playerId: string; gold: number; xp: number; items: number }[];
}

export { memberSeed };

/** Replays a raid. Exported for tests and for the client to double-check itself. */
export function replay(
  raid: Pick<RaidRow, 'castleSnapshot' | 'seed' | 'profileType' | 'classId' | 'mode'> & { loadouts?: Loadout[] | null; party?: PartyEntry[] | null },
  inputs: string,
  partyInputs?: readonly string[],
): RaidSim {
  // Raids started before the combat rework have loadouts without an action bar: replay those plainly.
  const loadouts = (raid.loadouts ?? []).filter((l) => Array.isArray((l as Partial<Loadout>).bar));
  const party = raid.party && raid.party.length > 0 ? raid.party : null;
  const sim = new RaidSim(raid.castleSnapshot, {
    seed: raid.seed,
    profile: raid.profileType,
    classId: toClassId(raid.classId),
    ...(loadouts.length > 0 ? { loadouts } : {}),
    ...(party ? { party: party.map((p) => p.loadouts) } : {}),
    ...(raid.mode === 'validate' ? { timeLimitSeconds: RULES.validationTimeLimitSeconds } : {}),
  });
  if (!party) {
    const decoded = decodeInputs(inputs);
    if (decoded.length > sim.timeLimitTicks + 1) throw new RaidError('bad-replay', 'Opptaket er lengre enn tidsgrensen.');
    for (const input of decoded) {
      if (sim.status !== 'running') break;
      sim.step(input);
    }
    return sim;
  }
  // A group: one recording per hero, stepped together.
  const per = sim.heroes.map((_, i) => decodeInputs((i === 0 ? partyInputs?.[0] ?? inputs : partyInputs?.[i]) ?? ''));
  const ticksPlayed = Math.max(...per.map((p) => p.length));
  if (ticksPlayed > sim.timeLimitTicks + sim.overtimeTicks + 1) throw new RaidError('bad-replay', 'Opptaket er lengre enn tidsgrensen.');
  for (let t = 0; t < ticksPlayed && sim.status === 'running'; t++) sim.step(per.map((p): TickInput => p[t] ?? NO_INPUT));
  return sim;
}

export async function finishRaid(db: GameDb, accountId: string, req: FinishRaidRequest, now: number): Promise<FinishRaidResponse> {
  const raid = await db.raid(req.raidId);
  if (!raid) throw new RaidError('not-found', 'Raidet finnes ikke.');
  const me = await db.player(raid.attackerId);
  if (!me || me.accountId !== accountId) throw new RaidError('forbidden', 'Ikke ditt raid.');
  if (raid.status !== 'started') throw new RaidError('invalid', 'Raidet er allerede avsluttet.');

  let sim: RaidSim;
  try {
    sim = replay(raid, req.inputs, req.partyInputs);
  } catch (e) {
    await db.finishRaid(raid.id, { status: 'rejected', outcome: null, stars: null, gold: 0, finishedAt: now });
    throw e instanceof RaidError ? e : new RaidError('bad-replay', 'Opptaket kunne ikke spilles av.');
  }

  // Plausibility: a raid can't be finished faster than it takes to play.
  const playedMs = (sim.tick * 1000) / TICK_RATE;
  const wallMs = now - raid.startedAt;
  if (sim.status !== 'running' && wallMs < playedMs * 0.8 - 2000) {
    await db.finishRaid(raid.id, { status: 'rejected', outcome: null, stars: null, gold: 0, finishedAt: now });
    throw new RaidError('bad-replay', 'Raidet ble levert for fort.');
  }

  if (sim.status === 'running') {
    // Gave up (or the app closed): no result.
    await db.finishRaid(raid.id, { status: 'abandoned', outcome: null, stars: null, gold: 0, finishedAt: now });
    return { outcome: null, status: 'abandoned', gold: 0, validation: null, settlement: null, xp: 0, loot: null };
  }

  const outcome = sim.outcome();
  let validation: Validation | null = null;
  if (raid.mode === 'validate' && outcome.reachedTreasure) {
    const killed = new Set(sim.monsters.filter((m) => m.mode === 'dead' && !m.reserve).map((m) => m.placementId));
    validation = makeValidation(raid.castleSnapshot, outcome.timeMs, killed);
    const ok = await db.setValidation(raid.attackerId, raid.castleSnapshot.version, validation);
    if (!ok) validation = null;
  }
  // Mark finished first so a retried request can't be paid twice.
  await db.finishRaid(raid.id, { status: 'finished', outcome, stars: outcome.stars, gold: 0, finishedAt: now });
  const settlement = await settleRaid(db, raid, outcome, now);
  if (settlement.gold) await db.setRaidGold(raid.id, settlement.gold);
  // Experience (the client works out the same; the server's number is the real one).
  let xp = 0;
  let loot: FinishRaidResponse['loot'] = null;
  let partyRewards: FinishRaidResponse['party'];
  if (raid.mode === 'raid') {
    // Loot first, at the level the hero had going in.
    const reward = async (playerId: string, slot: number, xpBonus: number) => {
      const eco = await db.economy(playerId);
      const town = await db.town(playerId);
      const level = levelForXp(eco?.xp ?? 0);
      const s = memberSeed(raid.seed, slot);
      const armour = rollDrops(s, outcome, level);
      const wd = rollWeaponDrops(s, outcome, level, town?.plans ?? []);
      const items = [...armour, ...wd.weapons];
      if (items.length > 0) await db.ledgerAdd(playerId, items);
      if (Object.keys(wd.materials).length > 0) await db.applyTown(playerId, { materialsDelta: wd.materials });
      for (const plan of wd.plans) await db.applyTown(playerId, { addPlan: plan });
      const practice = settlement.practice || (!raid.aiKey && !raid.ownerId);
      const gained = raidXp(outcome, xpBonus, practice);
      if (gained > 0) await db.applyEconomy(playerId, { xpDelta: gained });
      return { items, materials: wd.materials, plans: wd.plans, xp: gained };
    };
    const mine = await reward(raid.attackerId, 0, raid.loadouts?.[0]?.stats.xpBonus ?? 1);
    loot = { items: mine.items, materials: mine.materials, plans: mine.plans };
    xp = mine.xp;
    if (raid.party && raid.party.length > 0) {
      // Gold: AI castles pay everyone; a friend's plunder is shared out evenly.
      const n = raid.party.length + 1;
      const share = raid.ownerId ? Math.floor(settlement.gold / n) : settlement.gold;
      if (raid.ownerId && share > 0) await db.applyEconomy(raid.attackerId, { goldDelta: -share * (n - 1) });
      partyRewards = [];
      for (let i = 0; i < raid.party.length; i++) {
        const m = raid.party[i] as PartyEntry;
        const r = await reward(m.playerId, i + 1, m.loadouts[0]?.stats.xpBonus ?? 1);
        if (share > 0) await db.applyEconomy(m.playerId, { goldDelta: share, ...(raid.ownerId ? {} : { crownsDelta: settlement.crowns }) });
        partyRewards.push({ playerId: m.playerId, gold: share, xp: r.xp, items: r.items.length });
      }
      if (raid.ownerId) settlement.gold -= share * (n - 1);
    }
  }
  return { outcome, status: 'finished', gold: settlement.gold, validation, settlement, xp, loot, ...(partyRewards ? { party: partyRewards } : {}) };
}
