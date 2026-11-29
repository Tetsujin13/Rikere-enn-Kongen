// Arrows, bolts and fireballs. Projectiles fly over pits and tables, stop at
// walls and pillars, and hit the first thing in their way.

import { HERO_RADIUS, MONSTERS } from '../content';
import { TICK_SECONDS } from '../rules';
import { transparent } from './geometry';
import type { RaidSim } from './raidSim';
import type { Projectile, SimEvent } from './state';

const PROJECTILE_RADIUS = 0.12;

export function stepProjectiles(sim: RaidSim, events: SimEvent[]): void {
  const keep: Projectile[] = [];
  for (const p of sim.projectiles) {
    if (fly(sim, p, events)) keep.push(p);
  }
  sim.projectiles = keep;
}

/** Moves one projectile; returns false when it is used up. */
function fly(sim: RaidSim, p: Projectile, events: SimEvent[]): boolean {
  const h = sim.hero;
  const sx = p.vx * TICK_SECONDS;
  const sy = p.vy * TICK_SECONDS;
  const len = Math.sqrt(sx * sx + sy * sy);
  const steps = Math.max(1, Math.ceil(len / 0.2));

  for (let i = 0; i < steps; i++) {
    p.x += sx / steps;
    p.y += sy / steps;
    const tx = Math.floor(p.x);
    const ty = Math.floor(p.y);

    // Hero bolts with a blast burst on whatever they hit.
    const heroBlast = p.fromHero && p.blastRadius > 0;
    // Fireballs burst on arrival at their target point.
    if (p.kind === 'fireball' && (p.x - p.tx) * p.vx + (p.y - p.ty) * p.vy >= 0) {
      sim.explode(p.tx, p.ty, p.blastRadius, p.damage, events);
      return false;
    }

    // Blocking traps: hero shots break barricades and set off barrels; everything stops there.
    const blocker = sim.blockerTrap(tx, ty);
    if (blocker) {
      if (p.kind === 'fireball') sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
      else sim.damageTrap(blocker, p.damage, events);
      if (heroBlast) heroBurst(sim, p, p.x - sx / steps, p.y - sy / steps, -1, events);
      return false;
    }
    if (!transparent(sim.grid, tx, ty)) {
      if (p.kind === 'fireball') sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
      if (heroBlast) heroBurst(sim, p, p.x - sx / steps, p.y - sy / steps, -1, events);
      return false;
    }

    if (p.fromHero) {
      for (const m of sim.monsters) {
        if (m.mode === 'dead') continue;
        const r = MONSTERS[m.type].radius + PROJECTILE_RADIUS;
        if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= r * r) {
          if (p.pierce) {
            if (p.pierce.includes(m.id)) continue;
            p.pierce.push(m.id);
          }
          sim.heroDamageMonster(m, p.damage, p.x - p.vx * 0.05, p.y - p.vy * 0.05, events);
          if (p.rootTicks && m.hp > 0 && !m.boss) m.rootTicks = Math.max(m.rootTicks, p.rootTicks);
          if (heroBlast) {
            heroBurst(sim, p, p.x, p.y, m.id, events);
            return false;
          }
          if (!p.pierce) return false;
        }
      }
    } else {
      if (p.kind !== 'fireball' && !h.dead && h.dashTicks === 0) {
        const r = HERO_RADIUS + PROJECTILE_RADIUS;
        if ((h.x - p.x) ** 2 + (h.y - p.y) ** 2 <= r * r) {
          if (sim.damageHero(p.damage, p.kind === 'trap_arrow' ? 'trap' : 'monster', events) && p.slowTicks > 0) h.slowTicks = Math.max(h.slowTicks, p.slowTicks);
          return false;
        }
      }
      // Trap arrows don't care whose side you are on.
      if (p.kind === 'trap_arrow') {
        for (const m of sim.monsters) {
          if (m.mode === 'dead' || m.mode === 'dormant') continue;
          const r = MONSTERS[m.type].radius + PROJECTILE_RADIUS;
          if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= r * r) {
            sim.damageMonster(m, p.damage, p.x - p.vx * 0.05, p.y - p.vy * 0.05, events);
            return false;
          }
        }
      }
    }
  }

  if (--p.ticksLeft <= 0) {
    if (p.kind === 'fireball') sim.explode(p.x, p.y, p.blastRadius, p.damage, events);
    if (p.fromHero && p.blastRadius > 0) heroBurst(sim, p, p.x, p.y, -1, events);
    return false;
  }
  return true;
}

/** A hero bolt bursting: half damage to everything else nearby (never the hero). */
function heroBurst(sim: RaidSim, p: Projectile, x: number, y: number, skipId: number, events: SimEvent[]): void {
  events.push({ type: 'explosion', x, y, radius: p.blastRadius });
  for (const m of sim.monsters) {
    if (m.mode === 'dead' || m.id === skipId) continue;
    const r = p.blastRadius + MONSTERS[m.type].radius;
    if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) sim.heroDamageMonster(m, p.damage * 0.5, x, y, events, false, true);
  }
}
