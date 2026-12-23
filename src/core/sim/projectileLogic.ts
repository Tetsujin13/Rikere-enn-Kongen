// Arrows, bolts and fireballs. Projectiles fly over pits and tables, stop at
// walls and pillars, and hit the first thing in their way.

import { HERO_RADIUS } from '../content';
import { TICK_SECONDS } from '../rules';
import { landMissile, targetSpot } from './combat';
import { transparent } from './geometry';
import type { RaidSim } from './raidSim';
import type { Projectile, SimEvent } from './state';

const PROJECTILE_RADIUS = 0.12;

export function stepProjectiles(sim: RaidSim, events: SimEvent[]): void {
  const keep: Projectile[] = [];
  for (const p of sim.projectiles) {
    // Hero shots act for the hero who fired them (threat, crits, lifesteal).
    const alive = p.fromHero ? sim.withHero(p.owner, () => fly(sim, p, events)) : fly(sim, p, events);
    if (alive) keep.push(p);
  }
  sim.projectiles = keep;
}

/** Moves one projectile; returns false when it is used up. */
function fly(sim: RaidSim, p: Projectile, events: SimEvent[]): boolean {
  if (p.homing) return home(sim, p, events);
  const sx = p.vx * TICK_SECONDS;
  const sy = p.vy * TICK_SECONDS;
  const len = Math.sqrt(sx * sx + sy * sy);
  const steps = Math.max(1, Math.ceil(len / 0.2));

  for (let i = 0; i < steps; i++) {
    p.x += sx / steps;
    p.y += sy / steps;
    const tx = Math.floor(p.x);
    const ty = Math.floor(p.y);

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
      return false;
    }
    if (!transparent(sim.grid, tx, ty)) {
      if (p.kind === 'fireball') sim.explode(p.x - sx / steps, p.y - sy / steps, p.blastRadius, p.damage, events);
      return false;
    }

    if (!p.fromHero) {
      if (p.kind !== 'fireball') {
        const r = HERO_RADIUS + PROJECTILE_RADIUS;
        const h = sim.heroes.find((x) => !x.dead && x.dashTicks === 0 && (x.x - p.x) ** 2 + (x.y - p.y) ** 2 <= r * r);
        if (h) {
          sim.withHero(h.id, () => {
            if (sim.damageHero(p.damage, p.kind === 'trap_arrow' ? 'trap' : 'monster', events) && p.slowTicks > 0) h.slowTicks = Math.max(h.slowTicks, p.slowTicks);
          }, events);
          return false;
        }
      }
      // Trap arrows don't care whose side you are on.
      if (p.kind === 'trap_arrow') {
        for (const m of sim.monsters) {
          if (m.mode === 'dead' || m.mode === 'dormant') continue;
          const r = sim.defs[m.type].radius + PROJECTILE_RADIUS;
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
    return false;
  }
  return true;
}

/** Hero missiles home in on their target (line of sight was checked at cast) and land there. */
function home(sim: RaidSim, p: Projectile, events: SimEvent[]): boolean {
  const spot = targetSpot(sim, p.homing ?? null);
  if (!spot) return false;
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  const dx = spot.x - p.x;
  const dy = spot.y - p.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const step = speed * TICK_SECONDS;
  if (d <= step + spot.r * 0.5 || --p.ticksLeft <= 0) {
    p.x = spot.x;
    p.y = spot.y;
    landMissile(sim, p, events);
    return false;
  }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  if (sim.grid.world) sim.smash(p.x, p.y, 0.35, sim.hero.z, events);
  return true;
}
