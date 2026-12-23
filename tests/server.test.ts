import { describe, expect, it } from 'vitest';
import { aiKey } from '../src/core/ai/generator';
import { starterCastle } from '../src/core/building';
import { Bot } from '../src/core/bot';
import { KiteBot } from '../src/core/kiteBot';
import { encodeInputs, decodeInputs, type TickInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import { TICK_RATE } from '../src/core/rules';
import type { Validation } from '../src/core/types';
import { finishRaid, RaidError, startRaid, type CastleRow, type GameDb, type PlayerRow, type RaidRow } from '../src/server/raids';
import { economyAction, type EconomyPatch, type EconomyRow } from '../src/server/economy';
import { townAction, type TownPatch, type TownRow } from '../src/server/town';
import type { Item } from '../src/core/hero/items';
import { merchantStock, shopStock, WEAPON_NODES } from '../src/core/hero/weapons';
import { dailyQuests, STORY } from '../src/core/quests';
import { STARTER_UNLOCKS } from '../src/core/economy';
import { newHero, raidLoadouts, type HeroData, xpForLevel } from '../src/core/hero/hero';
import type { Loadout } from '../src/core/hero/hero';
import { partyAction, type PartyDb, type PartyMemberRow, type PartyRow } from '../src/server/party';
import { memberSeed } from '../src/server/raids';

class MemoryDb implements GameDb, PartyDb {
  parties = new Map<string, PartyRow>();
  partyMembers: PartyMemberRow[] = [];
  async party(id: string) {
    return this.parties.get(id) ?? null;
  }
  async partyOf(playerId: string) {
    const row = this.partyMembers.find((m) => m.playerId === playerId && m.status === 'joined' && this.parties.get(m.partyId)?.status === 'open');
    return row ? (this.parties.get(row.partyId) ?? null) : null;
  }
  async members(partyId: string) {
    return this.partyMembers.filter((m) => m.partyId === partyId);
  }
  async invitesFor(playerId: string) {
    return this.partyMembers.filter((m) => m.playerId === playerId && m.status === 'invited').map((m) => this.parties.get(m.partyId)!).filter((p) => p.status === 'open');
  }
  async createParty(leaderId: string) {
    const p: PartyRow = { id: `party${this.parties.size + 1}`, leaderId, status: 'open', createdAt: this.clock };
    this.parties.set(p.id, p);
    return p;
  }
  async closeParty(id: string) {
    this.parties.set(id, { ...this.parties.get(id)!, status: 'closed' });
    this.partyMembers = this.partyMembers.filter((m) => m.partyId !== id);
  }
  async putMember(row: PartyMemberRow) {
    this.partyMembers = [...this.partyMembers.filter((m) => !(m.partyId === row.partyId && m.playerId === row.playerId)), row];
  }
  async removeMember(partyId: string, playerId: string) {
    this.partyMembers = this.partyMembers.filter((m) => !(m.partyId === partyId && m.playerId === playerId));
  }
  eco = new Map<string, EconomyRow>();
  towns = new Map<string, TownRow>();
  ledger = new Map<string, Map<string, Item>>();
  bought = new Map<string, string[]>();
  claims = new Map<string, string[]>();
  async questClaims(id: string) {
    return this.claims.get(id) ?? [];
  }
  async claimQuest(id: string, key: string) {
    const list = this.claims.get(id) ?? [];
    if (list.includes(key)) return false;
    this.claims.set(id, [...list, key]);
    return true;
  }
  async town(id: string) {
    return this.towns.get(id) ?? null;
  }
  async applyTown(id: string, p: TownPatch) {
    const t = this.towns.get(id)!;
    const e = this.eco.get(id)!;
    const materials = { ...t.materials };
    for (const [k, v] of Object.entries(p.materialsDelta ?? {})) materials[k] = (materials[k] ?? 0) + v;
    if (Object.values(materials).some((v) => v < 0) || e.gold + (p.goldDelta ?? 0) < 0) throw new Error('negative');
    this.eco.set(id, { ...e, gold: e.gold + (p.goldDelta ?? 0) });
    const next: TownRow = {
      materials,
      plans: p.addPlan && !t.plans.includes(p.addPlan) ? [...t.plans, p.addPlan] : t.plans,
      smithyLevel: p.smithyLevel ?? t.smithyLevel,
      forgeCounter: t.forgeCounter + (p.bumpForge ? 1 : 0),
    };
    this.towns.set(id, next);
    return next;
  }
  async ledgerItem(id: string, uid: string) {
    return this.ledger.get(id)?.get(uid) ?? null;
  }
  async ledgerAdd(id: string, items: Item[]) {
    const m = this.ledger.get(id) ?? new Map<string, Item>();
    for (const it of items) m.set(it.uid, it);
    this.ledger.set(id, m);
  }
  async ledgerRemove(id: string, uid: string) {
    return this.ledger.get(id)?.delete(uid) ?? false;
  }
  async merchantRaid(raidId: string) {
    const r = this.raids.get(raidId) as (RaidRow & { outcome?: { merchantMet: boolean } }) | undefined;
    return r ? { attackerId: r.attackerId, seed: r.seed, met: !!r.outcome?.merchantMet, bought: this.bought.get(raidId) ?? [] } : null;
  }
  async markMerchantBought(raidId: string, offerId: string) {
    const list = this.bought.get(raidId) ?? [];
    if (list.includes(offerId)) return false;
    this.bought.set(raidId, [...list, offerId]);
    return true;
  }
  players = new Map<string, PlayerRow>();
  castles = new Map<string, CastleRow>();
  friends = new Set<string>();
  raids = new Map<string, RaidRow & { finishedAt?: number; gold?: number }>();
  clock = 1_000_000;
  private n = 0;

  async player(id: string) {
    return this.players.get(id) ?? null;
  }
  async castle(id: string) {
    return this.castles.get(id) ?? null;
  }
  async mayRaid(a: string, b: string) {
    return this.friends.has(`${a}|${b}`) || this.players.get(a)?.accountId === this.players.get(b)?.accountId;
  }
  async insertRaid(row: Omit<RaidRow, 'id' | 'status' | 'startedAt'>) {
    const r: RaidRow = { ...row, id: `raid${++this.n}`, status: 'started', startedAt: this.clock };
    this.raids.set(r.id, r);
    return r;
  }
  async raid(id: string) {
    return this.raids.get(id) ?? null;
  }
  async raidsSince(attackerId: string, ownerId: string | null, _ai: string | null, since: number) {
    return [...this.raids.values()].filter((r) => r.attackerId === attackerId && r.ownerId === ownerId && r.startedAt >= since).length;
  }
  async finishRaid(id: string, patch: { status: RaidRow['status']; gold: number; finishedAt: number; stars: number | null; outcome: unknown }) {
    const r = this.raids.get(id)!;
    this.raids.set(id, { ...r, status: patch.status, gold: patch.gold, finishedAt: patch.finishedAt, stars: patch.stars ?? 0, outcome: patch.outcome } as typeof r);
  }
  async setRaidGold(id: string, gold: number) {
    this.raids.set(id, { ...this.raids.get(id)!, gold });
  }
  async economy(id: string) {
    return this.eco.get(id) ?? null;
  }
  async applyEconomy(id: string, p: EconomyPatch) {
    const e = this.eco.get(id)!;
    const gold = e.gold + (p.goldDelta ?? 0);
    if (gold < 0) throw new Error('gold < 0');
    const next: EconomyRow = {
      gold,
      crowns: Math.max(0, e.crowns + (p.crownsDelta ?? 0)),
      heartLevel: p.heartLevel ?? e.heartLevel,
      unlocks: p.addUnlock && !e.unlocks.includes(p.addUnlock) ? [...e.unlocks, p.addUnlock] : e.unlocks,
      mineCollectedAt: p.mineCollectedAt ?? e.mineCollectedAt,
      shieldUntil: p.shieldUntil ?? e.shieldUntil,
      imported: p.imported ?? e.imported,
      xp: e.xp + Math.max(0, p.xpDelta ?? 0),
      dualSpec: p.dualSpec ?? e.dualSpec,
    };
    this.eco.set(id, next);
    return next;
  }
  async aiHistory(attackerId: string, aiKey: string, exclude: string) {
    const rs = [...this.raids.values()].filter((r) => r.attackerId === attackerId && r.aiKey === aiKey && r.id !== exclude && r.status === 'finished');
    return { tries: rs.length, bestStars: Math.max(0, ...rs.map((r) => (r as unknown as { stars?: number }).stars ?? 0)) };
  }
  async playerAccount(id: string) {
    return this.players.get(id)?.accountId ?? null;
  }
  async setValidation(playerId: string, version: number, validation: Validation) {
    const c = this.castles.get(playerId);
    if (!c || c.version !== version) return false;
    this.castles.set(playerId, { ...c, validation });
    return true;
  }
}

function setup() {
  const db = new MemoryDb();
  db.players.set('anna', { id: 'anna', accountId: 'acc1', name: 'Anna', profileType: 'standard', classId: 'warrior' });
  db.players.set('bo', { id: 'bo', accountId: 'acc2', name: 'Bo', profileType: 'junior', classId: 'hunter' });
  db.players.set('cy', { id: 'cy', accountId: 'acc3', name: 'Cy', profileType: 'standard', classId: 'warrior' });
  for (const id of ['anna', 'bo', 'cy']) db.eco.set(id, { gold: 1000, crowns: 0, heartLevel: 1, unlocks: [...STARTER_UNLOCKS], mineCollectedAt: db.clock, shieldUntil: null, imported: false, xp: 0, dualSpec: false });
  for (const id of ['anna', 'bo', 'cy']) db.towns.set(id, { materials: {}, plans: [], smithyLevel: 1, forgeCounter: 0 });
  for (const id of ['anna', 'bo', 'cy']) db.castles.set(id, { playerId: id, data: starterCastle(id, `${id}borg`), version: 1, validation: null });
  db.friends.add('bo|anna');
  db.friends.add('anna|bo');
  return db;
}

/** Plays like a client: the bot drives the sim, inputs are recorded. */
function play(castle: RaidSim['castle'], seed: number, profile: 'junior' | 'standard', classId: 'warrior' | 'hunter' | 'shaman' | 'mage', timeLimitSeconds?: number, loadouts?: Loadout[]) {
  const sim = new RaidSim(castle, { seed, profile, classId, ...(timeLimitSeconds ? { timeLimitSeconds } : {}), ...(loadouts ? { loadouts } : {}) });
  const bot = sim.wow ? new KiteBot(sim) : new Bot(sim);
  const inputs: TickInput[] = [];
  while (sim.status === 'running') {
    const i = bot.input();
    inputs.push(i);
    sim.step(i);
  }
  return { sim, inputs };
}

describe('server raids', () => {
  it('round-trips recorded inputs', () => {
    const { inputs } = play(starterCastle('x', 'x'), 3, 'standard', 'warrior', 300);
    expect(decodeInputs(encodeInputs(inputs))).toEqual(inputs);
  });

  it('validates a castle by replaying the owner run, then lets a friend raid it', async () => {
    const db = setup();
    const v = await startRaid(db, 'acc1', { playerId: 'anna', validate: true }, db.clock, () => 42);
    expect(v.mode).toBe('validate');
    const run = play(v.castle, v.seed, 'standard', 'warrior', v.timeLimitSeconds!);
    db.clock += (run.sim.tick * 1000) / TICK_RATE;
    const done = await finishRaid(db, 'acc1', { raidId: v.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
    expect(done.status).toBe('finished');
    expect(done.validation?.targetTimeMs).toBe(run.sim.outcome().timeMs);
    expect(db.castles.get('anna')!.validation).not.toBeNull();

    // Bo (a friend) raids it; the server gets the same result as the client.
    const r = await startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 7);
    const raid = play(r.castle, r.seed, 'junior', 'hunter');
    db.clock += (raid.sim.tick * 1000) / TICK_RATE;
    const res = await finishRaid(db, 'acc2', { raidId: r.raidId, inputs: encodeInputs(raid.inputs) }, db.clock);
    expect(res.outcome).toEqual(raid.sim.outcome());
  });

  it('refuses strangers, castles that are not live, and other accounts', async () => {
    const db = setup();
    await expect(startRaid(db, 'acc3', { playerId: 'cy', ownerId: 'anna' }, db.clock, () => 1)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 1)).rejects.toMatchObject({ code: 'not-live' });
    await expect(startRaid(db, 'acc1', { playerId: 'bo', aiKey: aiKey('2026-11-29', 1, 0) }, db.clock, () => 1)).rejects.toBeInstanceOf(RaidError);
  });

  it('limits raids on the same castle per cooldown window', async () => {
    const db = setup();
    db.castles.set('anna', { ...db.castles.get('anna')!, validation: { castleVersion: 1, structureHash: '', bpAtValidation: 99, targetTimeMs: 60_000, sleepingPlacementIds: [] } });
    // structureHash must match to be live: compute via a real validation instead.
    const v = await startRaid(db, 'acc1', { playerId: 'anna', validate: true }, db.clock, () => 5);
    const run = play(v.castle, v.seed, 'standard', 'warrior', 300);
    db.clock += 200_000;
    await finishRaid(db, 'acc1', { raidId: v.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
    for (let i = 0; i < 3; i++) await startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => i);
    await expect(startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 9)).rejects.toMatchObject({ code: 'too-many' });
  });

  it('marks cut-short replays as abandoned and too-fast ones as rejected', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const a = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0) }, db.clock, () => 3);
    const run = play(a.castle, a.seed, 'standard', 'warrior');
    const half = encodeInputs(run.inputs.slice(0, 100));
    db.clock += 60_000;
    expect((await finishRaid(db, 'acc1', { raidId: a.raidId, inputs: half }, db.clock)).status).toBe('abandoned');

    const b = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0) }, db.clock, () => 3);
    const fast = play(b.castle, b.seed, 'standard', 'warrior');
    await expect(finishRaid(db, 'acc1', { raidId: b.raidId, inputs: encodeInputs(fast.inputs) }, db.clock + 1000)).rejects.toMatchObject({ code: 'bad-replay' });
    expect(db.raids.get(b.raidId)!.status).toBe('rejected');
  });

  it('pays plunder: the owner loses half, gets a shield, and the raider gets crowns', async () => {
    const db = setup();
    const v = await startRaid(db, 'acc1', { playerId: 'anna', validate: true }, db.clock, () => 5);
    const run = play(v.castle, v.seed, 'standard', 'warrior', 300);
    db.clock += 200_000;
    await finishRaid(db, 'acc1', { raidId: v.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
    expect(db.eco.get('anna')!.gold).toBe(1000); // validation pays nothing

    const r = await startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 7);
    const raid = play(r.castle, r.seed, 'junior', 'hunter');
    db.clock += 200_000;
    const res = await finishRaid(db, 'acc2', { raidId: r.raidId, inputs: encodeInputs(raid.inputs) }, db.clock);
    const stars = res.outcome!.stars;
    expect(stars).toBeGreaterThan(0);
    const plunder = res.settlement!.plunder;
    expect(plunder).toBe(Math.floor(700 * [0, 0.08, 0.12, 0.16][stars]!));
    expect(db.eco.get('bo')!.gold).toBe(1000 + res.outcome!.roomGold + plunder);
    expect(db.eco.get('anna')!.gold).toBe(1000 - Math.ceil(plunder / 2));
    expect(db.eco.get('bo')!.crowns).toBeGreaterThan(0);
    expect(db.raids.get(r.raidId)!.gold).toBe(res.gold);
    // Shielded now.
    await expect(startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 8)).rejects.toMatchObject({ code: 'shielded' });
  });

  it('pays AI castles only for improvements, and only the first tries', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const key = aiKey(day, 1, 0);
    const golds: number[] = [];
    for (let i = 0; i < 4; i++) {
      const a = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: key }, db.clock, () => 3);
      const run = play(a.castle, a.seed, 'standard', 'warrior');
      db.clock += 200_000;
      const res = await finishRaid(db, 'acc1', { raidId: a.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
      golds.push(res.gold - (i < 3 ? res.outcome!.roomGold : 0));
    }
    expect(golds[0]).toBeGreaterThan(0); // vault share for the first clear
    expect(golds[1]).toBe(0); // same stars again: rooms only
    expect(golds[3]).toBe(0); // fourth try: practice
  });

  it('runs the mine, heart upgrades and unlocks', async () => {
    const db = setup();
    db.clock += 2 * 3600_000;
    const after = await economyAction(db, 'acc1', { playerId: 'anna', action: 'collect' }, db.clock);
    expect(after.gold).toBe(1000 + 60);
    await expect(economyAction(db, 'acc1', { playerId: 'anna', action: 'unlock', id: 'troll' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    const up = await economyAction(db, 'acc1', { playerId: 'anna', action: 'upgrade-heart' }, db.clock);
    expect(up.heartLevel).toBe(2);
    expect(up.gold).toBe(1060 - 400);
    const un = await economyAction(db, 'acc1', { playerId: 'anna', action: 'unlock', id: 'troll' }, db.clock);
    expect(un.unlocks).toContain('troll');
    expect(un.gold).toBe(660 - 400);
    await expect(economyAction(db, 'acc1', { playerId: 'anna', action: 'upgrade-heart' }, db.clock)).rejects.toMatchObject({ code: 'not-enough' });
    await expect(economyAction(db, 'acc2', { playerId: 'anna', action: 'collect' }, db.clock)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('only grows the heart past level 3 with a strong enough hero', async () => {
    const db = setup();
    db.eco.set('anna', { ...db.eco.get('anna')!, gold: 99999, heartLevel: 4, xp: 0 });
    await expect(economyAction(db, 'acc1', { playerId: 'anna', action: 'upgrade-heart' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    db.eco.set('anna', { ...db.eco.get('anna')!, xp: xpForLevel(10) });
    expect((await economyAction(db, 'acc1', { playerId: 'anna', action: 'upgrade-heart' }, db.clock)).heartLevel).toBe(5);
  });

  it('imports offline progress once, within limits', async () => {
    const db = setup();
    const castle = starterCastle('cy', 'x');
    const a = await economyAction(db, 'acc3', { playerId: 'cy', action: 'import', gold: 99999, heartLevel: 5, castle }, db.clock);
    expect(a.gold).toBe(1000 + 5000);
    expect(a.heartLevel).toBe(3);
    const b = await economyAction(db, 'acc3', { playerId: 'cy', action: 'import', gold: 5000, heartLevel: 3, castle }, db.clock);
    expect(b.gold).toBe(6000);
  });

  it('builds the hero on the server, replays with it and pays XP', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const hero: HeroData = newHero('mage');
    hero.xp = 99999; // ignored: the server's XP counts
    const a = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0), hero }, db.clock, () => 3);
    expect(a.loadouts[0]!.classId).toBe('mage');
    expect(a.loadouts[0]!.stats.maxHp).toBe(raidLoadouts({ ...hero, xp: 0 })[0]!.stats.maxHp);
    const run = play(a.castle, a.seed, 'standard', 'mage', undefined, a.loadouts);
    db.clock += 300_000;
    const res = await finishRaid(db, 'acc1', { raidId: a.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
    expect(res.outcome).toEqual(run.sim.outcome());
    expect(res.xp).toBeGreaterThan(0);
    expect(db.eco.get('anna')!.xp).toBe(res.xp);
  });

  it('rejects forged heroes and unpaid dual spec', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const forged = newHero('warrior');
    forged.items.push({ uid: 'x1', base: 'ring', name: 'Juksering', slot: 'ring', level: 1, rarity: 'common', mods: { damage: 5 }, teaches: [] });
    await expect(startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0), hero: forged }, db.clock, () => 3)).rejects.toMatchObject({ code: 'invalid' });
    const dual = newHero('warrior');
    dual.dualSpec = true;
    dual.specs.push({ equipment: { weapon: 'w-hunter' }, abilities: { skill: [], trait: [] }, talents: {}, bars: {} });
    const t = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0), hero: dual }, db.clock, () => 3);
    expect(t.loadouts).toHaveLength(1); // not paid for
    await economyAction(db, 'acc1', { playerId: 'anna', action: 'buy-dual-spec' }, db.clock);
    const t2 = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0), hero: dual }, db.clock, () => 3);
    expect(t2.loadouts.map((l) => l.classId)).toEqual(['warrior', 'hunter']);
  });

  it('forges, sells only ledger items, and sells shop stock', async () => {
    const db = setup();
    const node = WEAPON_NODES.k_iron!;
    db.eco.set('anna', { ...db.eco.get('anna')!, xp: xpForLevel(10) });
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'forge', nodeId: 'k_iron', fromUid: 'w-warrior' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    db.towns.set('anna', { ...db.towns.get('anna')!, materials: { ...node.materials } });
    const forged = await townAction(db, 'acc1', { playerId: 'anna', action: 'forge', nodeId: 'k_iron', fromUid: 'w-warrior' }, db.clock);
    expect(forged.item?.base).toBe('k_iron');
    expect(forged.economy.gold).toBe(1000 - node.gold);
    expect(forged.town.materials.scrap).toBe(0);
    // Tier 1 variants are smithed from scratch.
    const short = WEAPON_NODES.sw_short!;
    db.towns.set('anna', { ...db.towns.get('anna')!, materials: { ...short.materials } });
    const scratch = await townAction(db, 'acc1', { playerId: 'anna', action: 'forge', nodeId: 'sw_short', fromUid: '' }, db.clock);
    expect(scratch.item?.base).toBe('sw_short');
    expect(scratch.removed).toBeUndefined();
    const sold = await townAction(db, 'acc1', { playerId: 'anna', action: 'sell', uid: forged.item!.uid }, db.clock);
    expect(sold.economy.gold).toBeGreaterThan(1000 - node.gold - short.gold);
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'sell', uid: forged.item!.uid }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'sell', uid: 'made-up' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });

    const day = new Date(db.clock).toISOString().slice(0, 10);
    const mat = shopStock(day, 1).find((o) => o.kind === 'material');
    if (mat) {
      const r = await townAction(db, 'acc1', { playerId: 'anna', action: 'buy', day, offerId: mat.id }, db.clock);
      expect(r.town.materials[mat.material!.id]).toBe(mat.material!.count);
    }
  });

  it('sets the monster level: the owner\'s hero for friends, the raider\'s for AI castles', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    db.eco.set('anna', { ...db.eco.get('anna')!, xp: xpForLevel(30) });
    db.eco.set('bo', { ...db.eco.get('bo')!, xp: xpForLevel(12) });
    const ai = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 3) }, db.clock, () => 3);
    expect(ai.castle.monsterLevel).toBe(33);
    const ai0 = await startRaid(db, 'acc2', { playerId: 'bo', aiKey: aiKey(day, 1, 0) }, db.clock, () => 3);
    expect(ai0.castle.monsterLevel).toBe(11);
    // The server replays with the level it chose.
    const raid = play(ai0.castle, ai0.seed, 'junior', 'hunter');
    db.clock += (raid.sim.tick * 1000) / TICK_RATE;
    const res = await finishRaid(db, 'acc2', { raidId: ai0.raidId, inputs: encodeInputs(raid.inputs) }, db.clock);
    expect(res.outcome).toEqual(raid.sim.outcome());
    expect(res.outcome?.monsterLevel).toBe(11);
  });

  it('only sells merchant wares to someone who met him', async () => {
    const db = setup();
    db.eco.set('anna', { ...db.eco.get('anna')!, gold: 100000 });
    const day = new Date(db.clock).toISOString().slice(0, 10);
    // Find a seed where the merchant shows up and the bot walks into him is luck; fake the outcome instead.
    const a = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0) }, db.clock, () => 77);
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'buy-merchant', raidId: a.raidId, offerId: 'mat' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    const r = db.raids.get(a.raidId)!;
    db.raids.set(a.raidId, { ...r, outcome: { merchantMet: true } } as typeof r);
    const offer = merchantStock(77, 1, []).find((o) => o.id === 'mat')!;
    const res = await townAction(db, 'acc1', { playerId: 'anna', action: 'buy-merchant', raidId: a.raidId, offerId: 'mat' }, db.clock);
    expect(res.town.materials[offer.material!.id]).toBe(1);
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'buy-merchant', raidId: a.raidId, offerId: 'mat' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
  });

  it('pays quest rewards once, only for active quests, story in order', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const q = dailyQuests(day)[0]!;
    const before = db.eco.get('anna')!.gold;
    const r = await townAction(db, 'acc1', { playerId: 'anna', action: 'claim-quest', key: q.key, classId: 'warrior' }, db.clock);
    expect(r.economy.gold).toBe(before + (q.def.reward.gold ?? 0));
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'claim-quest', key: q.key, classId: 'warrior' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'claim-quest', key: 'd:1999-01-01:d_wins', classId: 'warrior' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    // Story: chapter 4 can't be claimed before 1–3.
    await expect(townAction(db, 'acc1', { playerId: 'anna', action: 'claim-quest', key: `s:${STORY[3]!.id}`, classId: 'warrior' }, db.clock)).rejects.toMatchObject({ code: 'invalid' });
    for (const ch of STORY.slice(0, 4)) await townAction(db, 'acc1', { playerId: 'anna', action: 'claim-quest', key: `s:${ch.id}`, classId: 'warrior' }, db.clock);
    // Chapter 4 gives a tier 2 weapon, in the ledger.
    const w = [...db.ledger.get('anna')!.values()].find((i) => i.slot === 'weapon');
    expect(w?.classId).toBe('warrior');
  });
});

describe('group raids', () => {
  it('invites, accepts, raids an AI castle together and pays everyone', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    // Anna leads, Bo (a friend) joins. Cy is a stranger and can't be invited.
    let st = await partyAction(db, 'acc1', { playerId: 'anna', action: 'create' });
    const partyId = st.party!.id;
    await partyAction(db, 'acc1', { playerId: 'anna', action: 'invite', friendId: 'bo' });
    await expect(partyAction(db, 'acc1', { playerId: 'anna', action: 'invite', friendId: 'cy' })).rejects.toMatchObject({ code: 'forbidden' });
    st = await partyAction(db, 'acc2', { playerId: 'bo', action: 'state' });
    expect(st.invites).toEqual([{ partyId, leaderName: 'Anna' }]);
    await partyAction(db, 'acc2', { playerId: 'bo', action: 'accept', partyId });
    // Not ready until Bo hands in his hero.
    await expect(startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 2, 0), partyId }, db.clock, () => 11)).rejects.toMatchObject({ code: 'invalid' });
    await partyAction(db, 'acc2', { playerId: 'bo', action: 'hero', hero: newHero('mage') });
    st = await partyAction(db, 'acc1', { playerId: 'anna', action: 'state' });
    expect(st.party!.members.map((m) => [m.name, m.slot, m.ready])).toEqual([
      ['Anna', 0, false],
      ['Bo', 1, true],
    ]);
    // Bo can't start: only the leader.
    await expect(startRaid(db, 'acc2', { playerId: 'bo', aiKey: aiKey(day, 2, 0), partyId }, db.clock, () => 11)).rejects.toMatchObject({ code: 'forbidden' });

    const t = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 2, 0), partyId, hero: newHero('warrior') }, db.clock, () => 11);
    expect(t.party?.map((p) => p.name)).toEqual(['Bo']);
    // Both screens play; the leader records everyone's inputs.
    const sim = new RaidSim(t.castle, { seed: t.seed, profile: 'standard', loadouts: t.loadouts, party: t.party!.map((p) => p.loadouts) });
    const bots = [new Bot(sim, 0), new Bot(sim, 1, 0)];
    const rec: TickInput[][] = [[], []];
    while (sim.status === 'running') {
      const ins = bots.map((b) => b.input());
      ins.forEach((x, i) => rec[i]!.push(x));
      sim.step(ins);
    }
    expect(sim.status).toBe('won');
    db.clock += (sim.tick * 1000) / TICK_RATE;
    const goldBefore = db.eco.get('bo')!.gold;
    const res = await finishRaid(db, 'acc1', { raidId: t.raidId, inputs: encodeInputs(rec[0]!), partyInputs: rec.map((r) => encodeInputs(r)) }, db.clock);
    expect(res.outcome).toEqual(sim.outcome());
    expect(res.outcome!.partySize).toBe(2);
    expect(res.party).toHaveLength(1);
    expect(res.party![0]!.xp).toBeGreaterThan(0);
    expect(db.eco.get('bo')!.xp).toBe(res.party![0]!.xp);
    expect(db.eco.get('bo')!.gold - goldBefore).toBe(res.gold);
    expect(memberSeed(5, 0)).toBe(5);
    expect(memberSeed(5, 1)).not.toBe(5);
  });

  it('a leader leaving closes the group', async () => {
    const db = setup();
    const st = await partyAction(db, 'acc1', { playerId: 'anna', action: 'create' });
    await partyAction(db, 'acc1', { playerId: 'anna', action: 'invite', friendId: 'bo' });
    await partyAction(db, 'acc2', { playerId: 'bo', action: 'accept', partyId: st.party!.id });
    await partyAction(db, 'acc1', { playerId: 'anna', action: 'leave' });
    expect((await partyAction(db, 'acc2', { playerId: 'bo', action: 'state' })).party).toBeNull();
  });
});

describe('dungeons on the server', () => {
  it('opens Elite only after Normal is cleared, and pays more for it', async () => {
    const db = setup();
    await expect(startRaid(db, 'acc1', { playerId: 'anna', dungeon: { id: 'taakeskogen', difficulty: 'elite' } }, db.clock, () => 1)).rejects.toMatchObject({ code: 'forbidden' });
    const paid: number[] = [];
    for (const difficulty of ['normal', 'elite'] as const) {
      const t = await startRaid(db, 'acc1', { playerId: 'anna', dungeon: { id: 'taakeskogen', difficulty } }, db.clock, () => 21);
      expect(t.castle.difficulty).toBe(difficulty);
      const { sim, inputs } = play(t.castle, t.seed, 'standard', 'warrior');
      expect(sim.status).toBe('won');
      db.clock += (sim.tick * 1000) / TICK_RATE + 1000;
      const res = await finishRaid(db, 'acc1', { raidId: t.raidId, inputs: encodeInputs(inputs) }, db.clock);
      expect(res.outcome?.difficulty).toBe(difficulty);
      paid.push(res.gold);
    }
    expect(paid[1]!).toBeGreaterThan(paid[0]!);
  });
});
