import { describe, expect, it } from 'vitest';
import { Bot } from '../src/core/bot';
import { generateAiCastle } from '../src/core/ai/generator';
import { DEMO_CASTLE, demoCastleWithBoss } from '../src/core/castles/demo';
import { defaultLoadout } from '../src/core/hero/hero';
import { LeaderSync, LoopbackHub, MemberSync } from '../src/core/net/lockstep';
import { NO_INPUT, type TickInput } from '../src/core/sim/input';
import { MAX_PARTY, RaidSim } from '../src/core/sim/raidSim';
import type { ClassId } from '../src/core/types';

const party = (...classes: ClassId[]) => classes.map((c) => [defaultLoadout(c, 10)]);

/** The leader and every companion played by bots. */
function playGroup(sim: RaidSim, maxTicks = 20 * 60 * 12): void {
  const bots = sim.heroes.map((_, i) => new Bot(sim, i, i === 0 ? null : 0));
  for (let t = 0; t < maxTicks && sim.status === 'running'; t++) sim.step(bots.map((b) => b.input()));
}

describe('groups', () => {
  it('puts the whole group at the start, up to five heroes', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard', loadouts: [defaultLoadout('warrior', 10)], party: party('priest', 'mage', 'hunter', 'rogue', 'druid') });
    expect(sim.heroes.length).toBe(MAX_PARTY);
    expect(sim.heroes.map((h) => h.id)).toEqual([0, 1, 2, 3, 4]);
    for (const h of sim.heroes) expect(sim.grid.walk[Math.floor(h.y) * sim.map.width + Math.floor(h.x)]).toBe(1);
  });

  it('is deterministic with one input per hero', () => {
    const run = () => {
      const sim = new RaidSim(DEMO_CASTLE, { seed: 7, profile: 'standard', loadouts: [defaultLoadout('paladin', 10)], party: party('priest', 'mage') });
      playGroup(sim, 20 * 40);
      return sim.stateHash();
    };
    expect(run()).toBe(run());
  });

  it('a lone hero plays exactly as before (single input or a list of one)', () => {
    const a = new RaidSim(DEMO_CASTLE, { seed: 3, profile: 'standard', classId: 'rogue' });
    const b = new RaidSim(DEMO_CASTLE, { seed: 3, profile: 'standard', classId: 'rogue' });
    const botA = new Bot(a);
    const botB = new Bot(b);
    for (let t = 0; t < 20 * 30; t++) {
      a.step(botA.input());
      b.step([botB.input()]);
    }
    expect(a.stateHash()).toBe(b.stateHash());
  });

  it('a shield-bearing tank holds the threat of what it fights', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 5, profile: 'standard', loadouts: [defaultLoadout('paladin', 10)], party: party('mage') });
    playGroup(sim, 20 * 45);
    const fought = sim.monsters.filter((m) => m.threat.some((t) => t > 0));
    expect(fought.length).toBeGreaterThan(0);
  });

  it('heals land on the most hurt group member', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 1, profile: 'standard', loadouts: [defaultLoadout('priest', 10)], party: party('warrior') });
    const tank = sim.heroes[1]!;
    tank.x = sim.heroes[0]!.x + 1;
    tank.y = sim.heroes[0]!.y;
    tank.hp = tank.maxHp * 0.3;
    expect(sim.withHero(0, () => sim.healTarget())).toBe(tank);
  });

  it('dead heroes come back while the group fights on; a wipe needs everyone in the boss room down', () => {
    const sim = new RaidSim(DEMO_CASTLE, { seed: 2, profile: 'standard', loadouts: [defaultLoadout('warrior', 10)], party: party('mage') });
    const mage = sim.heroes[1]!;
    sim.withHero(1, () => sim.damageHero(99999, 'trap', []));
    expect(mage.dead).toBe(true);
    const idle: TickInput[] = [NO_INPUT, NO_INPUT];
    for (let t = 0; t < 20 * 10 && mage.dead; t++) sim.step(idle);
    expect(mage.dead).toBe(false);
    expect(sim.status).toBe('running');
  });

  for (const [name, classes] of [
    ['tank, healer and damage', ['warrior', 'priest', 'mage'] as ClassId[]],
    ['a full group of five', ['paladin', 'druid', 'hunter', 'warlock', 'rogue'] as ClassId[]],
  ] as const) {
    it(`bots win the boss castle as ${name}`, () => {
      const [lead, ...rest] = classes;
      const sim = new RaidSim(demoCastleWithBoss('troll_chieftain'), { seed: 4, profile: 'standard', loadouts: [defaultLoadout(lead!, 10)], party: party(...rest) });
      playGroup(sim);
      const o = sim.outcome();
      console.log(`Group (${classes.join('+')}): ${sim.status} in ${(o.timeMs / 1000).toFixed(1)} s, ${o.deaths} deaths`);
      expect(sim.status).toBe('won');
      expect(o.partySize).toBe(classes.length);
    });
  }

  it('bots win a level 6 AI castle as a group of three', () => {
    const ai = generateAiCastle({ level: 6, seed: 11 });
    const sim = new RaidSim(ai.castle, { seed: 1, profile: 'standard', loadouts: [defaultLoadout('deathknight', 20)], party: party('shaman', 'hunter').map((l) => [defaultLoadout(l[0]!.classId, 20)]) });
    playGroup(sim);
    expect(sim.status).toBe('won');
  });
});

describe('lockstep over the network', () => {
  for (const [label, delay, loss, drop] of [
    ['a quick line', 2, 0, false],
    ['a slow line that loses messages', 6, 7, false],
    ['a line that drops frames too', 4, 5, true],
  ] as const) {
    it(`keeps every screen in step on ${label}`, () => {
      const hub = new LoopbackHub(delay, loss, drop);
      const opts = (local: number) => ({ seed: 9, profile: 'standard' as const, loadouts: [defaultLoadout('warrior', 10)], party: party('priest', 'mage'), localHero: local });
      const sims = [0, 1, 2].map((i) => new RaidSim(DEMO_CASTLE, opts(i)));
      const bots = sims.map((s, i) => new Bot(s, i, i === 0 ? null : 0));
      const leader = new LeaderSync(hub.wire(), 3);
      const members = [1, 2].map((i) => new MemberSync(hub.wire(), i));
      for (let t = 0; t < 20 * 90 && sims[0]!.status === 'running'; t++) {
        const inputs = leader.gather(bots[0]!.input());
        sims[0]!.step(inputs);
        leader.stepped(sims[0]!.tick, inputs, () => sims[0]!.stateHash());
        members.forEach((m, k) => {
          const sim = sims[k + 1]!;
          m.pushLocal(bots[k + 1]!.input());
          const f = m.take();
          if (f) {
            sim.step(f);
            m.check(sim.tick, () => sim.stateHash());
          }
        });
        hub.tick();
      }
      leader.flush(sims[0]!.tick);
      // Let the members catch up with the last frames (asking for any that went missing).
      for (let t = 0; t < 200; t++) {
        if (t % 10 === 0) members.forEach((m) => m.askFromStart());
        hub.tick();
        members.forEach((m, k) => {
          for (let f = m.take(); f; f = m.take()) sims[k + 1]!.step(f);
        });
      }
      expect(members.some((m) => m.desync)).toBe(false);
      for (const s of sims.slice(1)) {
        expect(s.tick).toBe(sims[0]!.tick);
        expect(s.stateHash()).toBe(sims[0]!.stateHash());
      }
      // The leader's recording replays to the same raid (what the server does).
      const replay = new RaidSim(DEMO_CASTLE, opts(0));
      const rec = leader.recording;
      for (let t = 0; t < rec[0]!.length; t++) replay.step(rec.map((r) => r[t]!));
      expect(replay.stateHash()).toBe(sims[0]!.stateHash());
    });
  }
});
