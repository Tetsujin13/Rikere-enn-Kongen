// Server side of a raid, shared by the Supabase edge functions and the tests.
// The client asks for a raid (start), plays it, and sends its inputs back
// (finish). The server replays the inputs on the same castle snapshot and
// seed with the same deterministic simulation; only that result counts.

import { aiCastleFromKey } from '../core/ai/generator';
import { castleProblems, makeValidation, validationState } from '../core/building';
import { migrateCastle } from '../core/castleMap';
import { RULES, TICK_RATE, aiMonsterLevel } from '../core/rules';
import { decodeInputs } from '../core/sim/input';
import { RaidSim, type RaidOutcome } from '../core/sim/raidSim';
import { toClassId, type Castle, type ClassId, type ProfileType, type Validation } from '../core/types';
import { lockedInCastle } from '../core/economy';
import { defaultLoadout, heroProblems, levelForXp, migrateHero, raidLoadouts, raidXp, type HeroData, type Loadout } from '../core/hero/hero';
import { settleRaid, type RaidSettlement } from './economy';
import type { TownDb } from './town';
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

export type GameDb = RaidDb & TownDb;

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
  /** …or validate your own. */
  validate?: boolean;
  /** The hero (equipment, talents, abilities). XP and dual spec come from the server. */
  hero?: HeroData;
}

export interface StartRaidResponse {
  raidId: string;
  seed: number;
  castle: Castle;
  mode: RaidMode;
  timeLimitSeconds: number | null;
  loadouts: Loadout[];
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
  if (req.hero) {
    const eco = await db.economy(me.id);
    // Old clients send heroes from before ten classes: bring them up to date first.
    const sent = migrateHero(req.hero);
    const hero: HeroData = { ...sent, xp: eco?.xp ?? 0, dualSpec: !!sent.dualSpec && !!eco?.dualSpec };
    if (!hero.dualSpec) hero.activeSpec = 0;
    const problems = heroProblems(hero, levelForXp(hero.xp));
    if (problems.length > 0) throw new RaidError('invalid', `Helten ser ikke riktig ut: ${problems[0]}`);
    loadouts = raidLoadouts(hero);
  }

  const seed = randomSeed() >>> 0;
  const classId = loadouts[0]!.classId;
  const row = await db.insertRaid({ attackerId: me.id, ownerId, aiKey, mode, castleSnapshot: castle, seed, profileType: me.profileType, classId, loadouts });
  return { raidId: row.id, seed, castle, mode, timeLimitSeconds: mode === 'validate' ? RULES.validationTimeLimitSeconds : null, loadouts };
}

export interface FinishRaidRequest {
  raidId: string;
  /** encodeInputs() of every tick played. */
  inputs: string;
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
}

/** Replays a raid. Exported for tests and for the client to double-check itself. */
export function replay(raid: Pick<RaidRow, 'castleSnapshot' | 'seed' | 'profileType' | 'classId' | 'mode'> & { loadouts?: Loadout[] | null }, inputs: string): RaidSim {
  const decoded = decodeInputs(inputs);
  // Raids started before the combat rework have loadouts without an action bar: replay those plainly.
  const loadouts = (raid.loadouts ?? []).filter((l) => Array.isArray((l as Partial<Loadout>).bar));
  const sim = new RaidSim(raid.castleSnapshot, {
    seed: raid.seed,
    profile: raid.profileType,
    classId: toClassId(raid.classId),
    ...(loadouts.length > 0 ? { loadouts } : {}),
    ...(raid.mode === 'validate' ? { timeLimitSeconds: RULES.validationTimeLimitSeconds } : {}),
  });
  if (decoded.length > sim.timeLimitTicks + 1) throw new RaidError('bad-replay', 'Opptaket er lengre enn tidsgrensen.');
  for (const input of decoded) {
    if (sim.status !== 'running') break;
    sim.step(input);
  }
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
    sim = replay(raid, req.inputs);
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
  if (raid.mode === 'raid') {
    // Loot first, at the level the hero had going in.
    const eco = await db.economy(raid.attackerId);
    const town = await db.town(raid.attackerId);
    const level = levelForXp(eco?.xp ?? 0);
    const armour = rollDrops(raid.seed, outcome, level);
    const wd = rollWeaponDrops(raid.seed, outcome, level, town?.plans ?? []);
    const items = [...armour, ...wd.weapons];
    if (items.length > 0) await db.ledgerAdd(raid.attackerId, items);
    if (Object.keys(wd.materials).length > 0) await db.applyTown(raid.attackerId, { materialsDelta: wd.materials });
    for (const plan of wd.plans) await db.applyTown(raid.attackerId, { addPlan: plan });
    loot = { items, materials: wd.materials, plans: wd.plans };
    const practice = settlement.practice || (!raid.aiKey && !raid.ownerId);
    xp = raidXp(outcome, raid.loadouts?.[0]?.stats.xpBonus ?? 1, practice);
    if (xp > 0) await db.applyEconomy(raid.attackerId, { xpDelta: xp });
  }
  return { outcome, status: 'finished', gold: settlement.gold, validation, settlement, xp, loot };
}
