// Plays every dungeon with every class on autopilot and prints how it went.
//   npx vite-node scripts/playtest.ts [dungeon,…] [class,…]
import { SAMPLES } from '../src/core/dungeon/samples';
import { dungeonProblems, toCastle } from '../src/core/dungeon/dungeon';
import { KiteBot } from '../src/core/kiteBot';
import { practiceLoadout } from '../src/core/practice';
import { RaidSim } from '../src/core/sim/raidSim';
import type { ClassId } from '../src/core/types';

const CLASSES: ClassId[] = ['warrior', 'paladin', 'deathknight', 'shaman', 'hunter', 'rogue', 'druid', 'priest', 'mage', 'warlock'];
const only = (process.argv[2] ?? '').split(',').filter(Boolean);
const classes = (process.argv[3] ?? '').split(',').filter(Boolean) as ClassId[];
for (const d of SAMPLES) {
  if (only.length && !only.includes(d.id)) continue;
  const problems = dungeonProblems(d);
  if (problems.length) console.log(d.id, 'PROBLEMS', problems);
  console.log(`# ${d.id}: ${d.mobs.length} mobs, ${d.traps.length} traps, ${d.decor.length} props, ${d.rooms.length} rooms`);
  for (const c of classes.length ? classes : CLASSES) {
    const sim = new RaidSim(toCastle(d), { seed: 7, loadouts: [practiceLoadout(c)], monsterLevel: 30, timeLimitSeconds: 1200 });
    const bot = new KiteBot(sim);
    const t0 = performance.now();
    while (sim.status === 'running') sim.step(bot.input());
    const r = sim.hero.run;
    const left = sim.monsters.filter((m) => m.mode !== 'dead' && !m.reserve);
    console.log(`${d.id.padEnd(15)} ${c.padEnd(12)} ${sim.status.padEnd(5)} ${sim.endReason.padEnd(9)} ${Math.round(sim.elapsedMs / 1000)}s  deaths ${sim.deaths}  level ${r.level}  left ${left.length}  ${((performance.now() - t0) / sim.tick).toFixed(2)}ms/tick  ${process.argv[4] ? Object.entries(r.cards).map(([k, v]) => k + v).join(' ') : ''}`);
  }
}
