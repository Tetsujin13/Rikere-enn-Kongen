// How the dungeons treat heroes of different levels: npx vite-node scripts/balance.ts <levels> <difficulty> [classes] [dungeons]
import { DUNGEONS, dungeonCastle, dungeonMonsterLevel, type Difficulty } from '../src/core/dungeons';
import { defaultLoadout } from '../src/core/hero/hero';
import { KiteBot } from '../src/core/kiteBot';
import { RaidSim } from '../src/core/sim/raidSim';
import { CLASS_IDS, type ClassId } from '../src/core/types';
const levels = (process.argv[2] ?? '1').split(',').map(Number), diff = (process.argv[3] ?? 'normal') as Difficulty, classes = (process.argv[4] ? process.argv[4].split(',') : CLASS_IDS) as ClassId[], only = process.argv[5]?.split(',');
for (const level of levels) for (const dg of DUNGEONS) {
  if (only && !only.includes(dg.id)) continue;
  const out: string[] = [];
  for (const c of classes) {
    const sim = new RaidSim({ ...dungeonCastle(dg, diff), monsterLevel: dungeonMonsterLevel(dg, diff, level), difficulty: diff }, { seed: 3, profile: 'standard', loadouts: [defaultLoadout(c, level)] });
    const bot = new KiteBot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    out.push(`${c.slice(0, 5)}:${sim.status === 'won' ? '' : sim.endReason.toUpperCase()}${Math.round(sim.elapsedMs / 1000)}s/${sim.deaths}d`);
  }
  console.log(level, dg.id.padEnd(15), out.join('  '));
}
