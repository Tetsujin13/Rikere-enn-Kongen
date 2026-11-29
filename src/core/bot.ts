// A simple autopilot: walks the shortest path to the vault, fights what
// attacks it, breaks barricades in its way, uses its skill and potions.
// Used in tests to prove a castle can be completed, as a demo mode, and later
// (v2) to measure target times for AI castles.

import { floodDistances, Tile, walkMask } from './castleMap';
import { CLASSES, MONSTERS } from './content';
import { hasLineOfSight } from './sim/geometry';
import { makeInput, NO_INPUT, type TickInput } from './sim/input';
import type { RaidSim } from './sim/raidSim';

export class Bot {
  private toVault: Int32Array;

  constructor(private sim: RaidSim) {
    const { map } = sim;
    // Distances to the vault over the castle's static floor (barricades are breakable).
    const tiles = map.tiles.slice();
    const vx = Math.floor(map.vault.x);
    const vy = Math.floor(map.vault.y);
    tiles[vy * map.width + vx] = Tile.Floor;
    this.toVault = floodDistances(walkMask(tiles), map.width, map.height, vx, vy);
  }

  input(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (h.dead || sim.status !== 'running') return NO_INPUT;
    const cls = CLASSES[h.classId];
    const ranged = cls.attack.kind === 'shot';
    const potion = h.hp < h.maxHp * 0.35 && h.potions > 0;

    // Fight the nearest awake monster that is close enough to matter.
    let target: { x: number; y: number; dist: number; reach: number } | null = null;
    let near = 0;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.mode === 'dormant' || !m.aware) continue;
      const dx = m.x - h.x;
      const dy = m.y - h.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 2.2) near++;
      const lookout = ranged ? 7 : 4;
      if (dist > lookout || !hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
      const reach = ranged ? 7 : (cls.attack.kind === 'melee' ? cls.attack.range : 1) + MONSTERS[m.type].radius;
      if (!target || dist < target.dist) target = { x: m.x, y: m.y, dist, reach };
    }
    if (target) {
      const ax = target.x - h.x;
      const ay = target.y - h.y;
      const inReach = target.dist <= target.reach * 0.9;
      const skill = cls.skill.kind === 'whirl' ? near >= 2 : inReach;
      // Hunters back off when monsters get close; knights close in.
      const tooClose = ranged && target.dist < 2.5;
      const mx = tooClose ? -ax : inReach ? 0 : ax;
      const my = tooClose ? -ay : inReach ? 0 : ay;
      return makeInput(mx, my, ax, ay, { attack: inReach, skill, potion });
    }

    // Walk towards the vault along the distance field.
    const w = sim.map.width;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    const here = this.toVault[cy * w + cx] ?? -1;
    let bx = sim.map.vault.x;
    let by = sim.map.vault.y;
    let best = here;
    let nextTile: { x: number; y: number } | null = null;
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
        nextTile = { x: nx, y: ny };
      }
    }
    // A barricade or barrel in the way: break it from a distance if possible.
    if (nextTile) {
      for (let k = 0; k < 3; k++) {
        const blocker = sim.blockerTrap(cx + (nextTile.x - cx) * (k + 1), cy + (nextTile.y - cy) * (k + 1));
        if (blocker && (blocker.type === 'barricade' || blocker.type === 'powder_barrel')) {
          const ax = blocker.tx + 0.5 - h.x;
          const ay = blocker.ty + 0.5 - h.y;
          const backOff = blocker.type === 'powder_barrel' && !ranged;
          return makeInput(backOff ? -ax : 0, backOff ? -ay : 0, ax, ay, { attack: !backOff || Math.sqrt(ax * ax + ay * ay) < 1.6, potion });
        }
      }
    }
    return makeInput(bx - h.x, by - h.y, 0, 0, { potion });
  }
}
