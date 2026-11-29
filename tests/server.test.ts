import { describe, expect, it } from 'vitest';
import { aiKey } from '../src/core/ai/generator';
import { starterCastle } from '../src/core/building';
import { Bot } from '../src/core/bot';
import { encodeInputs, decodeInputs, type TickInput } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import { TICK_RATE } from '../src/core/rules';
import type { Validation } from '../src/core/types';
import { finishRaid, RaidError, startRaid, type CastleRow, type PlayerRow, type RaidDb, type RaidRow } from '../src/server/raids';

class MemoryDb implements RaidDb {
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
  async finishRaid(id: string, patch: { status: RaidRow['status']; gold: number; finishedAt: number }) {
    const r = this.raids.get(id)!;
    this.raids.set(id, { ...r, status: patch.status, gold: patch.gold, finishedAt: patch.finishedAt });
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
  db.players.set('anna', { id: 'anna', accountId: 'acc1', name: 'Anna', profileType: 'standard', classId: 'knight' });
  db.players.set('bo', { id: 'bo', accountId: 'acc2', name: 'Bo', profileType: 'junior', classId: 'hunter' });
  db.players.set('cy', { id: 'cy', accountId: 'acc3', name: 'Cy', profileType: 'standard', classId: 'knight' });
  for (const id of ['anna', 'bo', 'cy']) db.castles.set(id, { playerId: id, data: starterCastle(id, `${id}borg`), version: 1, validation: null });
  db.friends.add('bo|anna');
  db.friends.add('anna|bo');
  return db;
}

/** Plays like a client: the bot drives the sim, inputs are recorded. */
function play(castle: RaidSim['castle'], seed: number, profile: 'junior' | 'standard', classId: 'knight' | 'hunter', timeLimitSeconds?: number) {
  const sim = new RaidSim(castle, { seed, profile, classId, ...(timeLimitSeconds ? { timeLimitSeconds } : {}) });
  const bot = new Bot(sim);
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
    const { inputs } = play(starterCastle('x', 'x'), 3, 'standard', 'knight', 300);
    expect(decodeInputs(encodeInputs(inputs))).toEqual(inputs);
  });

  it('validates a castle by replaying the owner run, then lets a friend raid it', async () => {
    const db = setup();
    const v = await startRaid(db, 'acc1', { playerId: 'anna', validate: true }, db.clock, () => 42);
    expect(v.mode).toBe('validate');
    const run = play(v.castle, v.seed, 'standard', 'knight', v.timeLimitSeconds!);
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
    const run = play(v.castle, v.seed, 'standard', 'knight', 300);
    db.clock += 200_000;
    await finishRaid(db, 'acc1', { raidId: v.raidId, inputs: encodeInputs(run.inputs) }, db.clock);
    for (let i = 0; i < 3; i++) await startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => i);
    await expect(startRaid(db, 'acc2', { playerId: 'bo', ownerId: 'anna' }, db.clock, () => 9)).rejects.toMatchObject({ code: 'too-many' });
  });

  it('marks cut-short replays as abandoned and too-fast ones as rejected', async () => {
    const db = setup();
    const day = new Date(db.clock).toISOString().slice(0, 10);
    const a = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0) }, db.clock, () => 3);
    const run = play(a.castle, a.seed, 'standard', 'knight');
    const half = encodeInputs(run.inputs.slice(0, 100));
    db.clock += 60_000;
    expect((await finishRaid(db, 'acc1', { raidId: a.raidId, inputs: half }, db.clock)).status).toBe('abandoned');

    const b = await startRaid(db, 'acc1', { playerId: 'anna', aiKey: aiKey(day, 1, 0) }, db.clock, () => 3);
    const fast = play(b.castle, b.seed, 'standard', 'knight');
    await expect(finishRaid(db, 'acc1', { raidId: b.raidId, inputs: encodeInputs(fast.inputs) }, db.clock + 1000)).rejects.toMatchObject({ code: 'bad-replay' });
    expect(db.raids.get(b.raidId)!.status).toBe('rejected');
  });
});
