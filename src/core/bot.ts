// A simple autopilot: walks the shortest path to the vault and fights
// whatever attacks it. Used in tests to prove a castle can be completed,
// and later (v2) to measure target times for AI castles.

import { floodDistances, Tile } from './castleMap';
import { HERO, MONSTERS } from './content';
import { hasLineOfSight } from './sim/geometry';
import { makeInput, NO_INPUT, type TickInput } from './sim/input';
import type { RaidSim } from './sim/raidSim';

export class Bot {
  private toVault: Int32Array;

  constructor(private sim: RaidSim) {
    const { map } = sim;
    // Distances to the vault: flood from the vault tile, treating it as walkable.
    const tiles = map.tiles.slice();
    const vx = Math.floor(map.vault.x);
    const vy = Math.floor(map.vault.y);
    tiles[vy * map.width + vx] = Tile.Floor;
    this.toVault = floodDistances(tiles, map.width, map.height, vx, vy);
  }

  input(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (h.dead || sim.status !== 'running') return NO_INPUT;

    // Fight the nearest awake monster that is close.
    let target: { x: number; y: number; dist: number; reach: number } | null = null;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || !m.aware) continue;
      const dx = m.x - h.x;
      const dy = m.y - h.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 3.5 || !hasLineOfSight(sim.map, h.x, h.y, m.x, m.y)) continue;
      if (!target || dist < target.dist) target = { x: m.x, y: m.y, dist, reach: HERO.sword.range + MONSTERS[m.type].radius };
    }
    if (target) {
      const ax = target.x - h.x;
      const ay = target.y - h.y;
      const inReach = target.dist <= target.reach * 0.9;
      return makeInput(inReach ? 0 : ax, inReach ? 0 : ay, ax, ay, inReach, false);
    }

    // Walk towards the vault along the distance field.
    const w = sim.map.width;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    const here = this.toVault[cy * w + cx] ?? -1;
    let bx = sim.map.vault.x;
    let by = sim.map.vault.y;
    let best = here;
    for (const [nx, ny] of [
      [cx, cy - 1],
      [cx + 1, cy],
      [cx, cy + 1],
      [cx - 1, cy],
    ] as const) {
      const d = this.toVault[ny * w + nx] ?? -1;
      if (d >= 0 && d < best) {
        best = d;
        bx = nx + 0.5;
        by = ny + 0.5;
      }
    }
    return makeInput(bx - h.x, by - h.y, 0, 0, false, false);
  }
}
