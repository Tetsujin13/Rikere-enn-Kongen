// Hero abilities in the simulation: one place per effect kind, all driven by
// the resolved numbers in the loadout. Plus Kraft, buffs, meteors and the
// dual-spec swap.

import { FAN_30, FAN_60, HERO_RADIUS, MONSTERS } from '../content';
import type { ResolvedActive } from '../hero/hero';
import { TICK_SECONDS, ticks } from '../rules';
import { circleHitsWall, moveBody } from './geometry';
import type { RaidSim } from './raidSim';
import type { MonsterState, SimEvent } from './state';

/** Seconds without taking damage or a monster on you before a swap is allowed. */
export const SWAP = { castSeconds: 3, calmSeconds: 3, threatRange: 7 };

export function stepHeroResources(sim: RaidSim, events: SimEvent[]): void {
  const h = sim.hero;
  const st = sim.loadout.stats;
  for (let i = 0; i < h.abilityCooldowns.length; i++) if ((h.abilityCooldowns[i] ?? 0) > 0) h.abilityCooldowns[i]!--;
  if (h.kraft < st.kraftMax) h.kraft = Math.min(st.kraftMax, h.kraft + st.kraftRegen * TICK_SECONDS);
  if (h.buffs.length > 0) {
    for (const b of h.buffs) b.ticks--;
    h.buffs = h.buffs.filter((b) => b.ticks > 0);
  }
  if (h.swapTicks > 0 && --h.swapTicks === 0) finishSwap(sim, events);
}

function forEachMonsterIn(sim: RaidSim, x: number, y: number, radius: number, fn: (m: MonsterState) => void): void {
  for (const m of sim.monsters) {
    if (m.mode === 'dead') continue;
    const r = radius + MONSTERS[m.type].radius;
    if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) fn(m);
  }
}

function hitTrapsIn(sim: RaidSim, x: number, y: number, radius: number, damage: number, events: SimEvent[]): void {
  for (const t of sim.traps) {
    if (t.mode === 'gone') continue;
    if ((t.tx + 0.5 - x) ** 2 + (t.ty + 0.5 - y) ** 2 <= (radius + 0.45) ** 2) sim.damageTrap(t, damage, events);
  }
}

/** Area damage centred on (x, y). */
function areaHit(sim: RaidSim, x: number, y: number, radius: number, base: number, spell: boolean, events: SimEvent[], extra?: (m: MonsterState) => void): void {
  forEachMonsterIn(sim, x, y, radius, (m) => {
    const p = sim.heroPower(base, spell);
    sim.heroDamageMonster(m, p.amount, x, y, events, p.crit, true);
    if (m.mode !== 'dead' && extra) extra(m);
  });
  hitTrapsIn(sim, x, y, radius, base, events);
}

/** Uses the ability in a slot if it's ready and paid for. */
export function useAbility(sim: RaidSim, slot: number, events: SimEvent[]): void {
  const h = sim.hero;
  const a: ResolvedActive | undefined = sim.loadout.actives[slot];
  if (!a || (h.abilityCooldowns[slot] ?? 0) > 0 || h.dashTicks > 0 || h.charge || h.swapTicks > 0) return;
  if (h.kraft < a.cost) {
    events.push({ type: 'noKraft' });
    return;
  }
  h.kraft -= a.cost;
  h.abilityCooldowns[slot] = ticks(a.cooldown);
  events.push({ type: 'skill' });
  events.push({ type: 'ability', id: a.id, slot });
  const spell = a.kind === 'spell';
  const e = a.effect;

  switch (e.kind) {
    case 'whirl':
      h.whirl = { total: ticks(e.duration), hits: e.hits, damage: e.damage, radius: e.radius, moveFactor: e.moveFactor };
      h.whirlTicks = ticks(e.duration);
      h.whirlHitsDone = 0;
      break;
    case 'fan': {
      const fan = e.fan === 5 ? FAN_60 : FAN_30;
      for (const [c, s] of fan) {
        const dx = h.fx * c - h.fy * s;
        const dy = h.fx * s + h.fy * c;
        const p = sim.heroPower(e.damage, spell);
        sim.spawnProjectile({
          kind: e.projectile,
          fromHero: true,
          x: h.x + dx * 0.4,
          y: h.y + dy * 0.4,
          vx: dx * e.speed,
          vy: dy * e.speed,
          damage: p.amount,
          ticksLeft: ticks(e.range / e.speed),
          tx: 0,
          ty: 0,
          blastRadius: 0,
        });
      }
      h.swingTicks = ticks(0.2);
      events.push({ type: 'shot', from: 'hero', id: -1 });
      break;
    }
    case 'pierce':
    case 'rootShot':
    case 'bolt': {
      const p = sim.heroPower(e.damage, spell);
      sim.spawnProjectile({
        kind: e.kind === 'bolt' ? 'bolt' : 'arrow',
        fromHero: true,
        x: h.x + h.fx * 0.4,
        y: h.y + h.fy * 0.4,
        vx: h.fx * e.speed,
        vy: h.fy * e.speed,
        damage: p.amount,
        ticksLeft: ticks(e.range / e.speed),
        tx: 0,
        ty: 0,
        blastRadius: e.kind === 'bolt' ? e.blast : 0,
        ...(e.kind === 'pierce' ? { pierce: [] } : {}),
        ...(e.kind === 'rootShot' ? { rootTicks: ticks(e.rootSeconds) } : {}),
      });
      h.swingTicks = ticks(0.2);
      events.push({ type: 'shot', from: 'hero', id: -1 });
      break;
    }
    case 'nova':
      events.push({ type: 'nova', x: h.x, y: h.y, radius: e.radius, frost: e.slowSeconds > 0 && e.knockback === 0 });
      areaHit(sim, h.x, h.y, e.radius, e.damage, spell, events, (m) => {
        if (e.slowSeconds > 0) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? e.slowSeconds / 2 : e.slowSeconds));
        if (e.rootSeconds > 0 && !m.boss) m.rootTicks = Math.max(m.rootTicks, ticks(e.rootSeconds));
        if (e.knockback > 0 && !m.boss && m.mode !== 'dormant' && MONSTERS[m.type].behaviour.kind !== 'guard') {
          const dx = m.x - h.x;
          const dy = m.y - h.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > 1e-4) sim.moveMonster(m, (dx / d) * e.knockback, (dy / d) * e.knockback);
        }
      });
      h.swingTicks = ticks(0.3);
      break;
    case 'charge': {
      const n = Math.max(1, ticks(e.seconds));
      h.charge = { ticks: n, stepX: (h.fx * e.distance) / n, stepY: (h.fy * e.distance) / n, damage: e.damage, radius: e.radius };
      h.invulnerableTicks = Math.max(h.invulnerableTicks, n);
      h.whirlTicks = 0;
      h.whirl = null;
      break;
    }
    case 'blink': {
      const fromX = h.x;
      const fromY = h.y;
      // Step forward in small pieces and stop at the last free spot.
      const n = Math.ceil(e.distance / 0.25);
      for (let i = 0; i < n; i++) {
        const nx = h.x + (h.fx * e.distance) / n;
        const ny = h.y + (h.fy * e.distance) / n;
        if (circleHitsWall(sim.grid, nx, ny, HERO_RADIUS)) break;
        h.x = nx;
        h.y = ny;
      }
      h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(0.2));
      events.push({ type: 'heroBlink', fromX, fromY });
      break;
    }
    case 'meteor': {
      // Lands up to `range` ahead, or short of the first wall.
      let tx = h.x;
      let ty = h.y;
      const n = Math.ceil(e.range / 0.25);
      for (let i = 0; i < n; i++) {
        const nx = tx + (h.fx * e.range) / n;
        const ny = ty + (h.fy * e.range) / n;
        if (circleHitsWall(sim.grid, nx, ny, 0.1)) break;
        tx = nx;
        ty = ny;
      }
      const p = sim.heroPower(e.damage, spell);
      const total = ticks(e.delay);
      sim.strikes.push({ x: tx, y: ty, radius: e.radius, damage: p.amount, ticks: total, total });
      events.push({ type: 'strikeIncoming', x: tx, y: ty, radius: e.radius, delay: e.delay });
      break;
    }
    case 'heal': {
      const amount = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * e.fraction));
      h.hp += amount;
      events.push({ type: 'heroHeal', amount });
      break;
    }
    case 'buff':
      h.buffs = h.buffs.filter((b) => b.id !== a.id);
      h.buffs.push({ id: a.id, ticks: ticks(e.seconds), mods: e.mods });
      break;
  }
}

/** Whirl hits and charges, every tick. */
export function stepAbilityMotion(sim: RaidSim, events: SimEvent[]): void {
  const h = sim.hero;
  if (h.charge) {
    const c = h.charge;
    moveBody(sim.grid, h, c.stepX, c.stepY, HERO_RADIUS);
    if (--c.ticks <= 0) {
      h.charge = null;
      events.push({ type: 'slam', x: h.x, y: h.y, radius: c.radius });
      areaHit(sim, h.x, h.y, c.radius, c.damage, false, events);
      h.swingTicks = ticks(0.2);
    }
  }
  if (h.whirlTicks > 0 && h.whirl) {
    const w = h.whirl;
    h.whirlTicks--;
    const elapsed = w.total - h.whirlTicks;
    const due = Math.min(w.hits, Math.floor((elapsed * w.hits) / w.total));
    while (h.whirlHitsDone < due) {
      h.whirlHitsDone++;
      for (const m of sim.monsters) {
        if (m.mode === 'dead') continue;
        const r = w.radius + MONSTERS[m.type].radius;
        if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= r * r) {
          const p = sim.heroPower(w.damage, false);
          sim.heroDamageMonster(m, p.amount, h.x, h.y, events, p.crit);
        }
      }
      hitTrapsIn(sim, h.x, h.y, w.radius, w.damage, events);
    }
    if (h.whirlTicks === 0) h.whirl = null;
  }
}

/** Meteors falling. */
export function stepStrikes(sim: RaidSim, events: SimEvent[]): void {
  if (sim.strikes.length === 0) return;
  const keep = [];
  for (const s of sim.strikes) {
    if (--s.ticks > 0) {
      keep.push(s);
      continue;
    }
    events.push({ type: 'explosion', x: s.x, y: s.y, radius: s.radius });
    forEachMonsterIn(sim, s.x, s.y, s.radius, (m) => sim.heroDamageMonster(m, s.damage, s.x, s.y, events, false, true));
    hitTrapsIn(sim, s.x, s.y, s.radius, s.damage, events);
  }
  sim.strikes = keep;
}

// ------------------------------------------------------------ dual spec

/** Why the hero can't swap right now, or null. */
export function swapBlocked(sim: RaidSim): string | null {
  const h = sim.hero;
  if (h.loadouts.length < 2) return 'Ingen ekstra spesialisering.';
  if (h.dead || h.swapTicks > 0) return 'Ikke nå.';
  if (sim.tick - h.lastHurtTick < ticks(SWAP.calmSeconds)) return 'Du er i kamp.';
  for (const m of sim.monsters) {
    if (m.mode === 'dead' || m.mode === 'dormant' || !m.aware) continue;
    if ((m.x - h.x) ** 2 + (m.y - h.y) ** 2 <= SWAP.threatRange * SWAP.threatRange) return 'Du er i kamp.';
  }
  return null;
}

export function startSwap(sim: RaidSim, events: SimEvent[]): void {
  if (swapBlocked(sim)) return;
  const h = sim.hero;
  h.swapTicks = ticks(SWAP.castSeconds);
  h.whirlTicks = 0;
  h.whirl = null;
  events.push({ type: 'swapStarted' });
}

function finishSwap(sim: RaidSim, events: SimEvent[]): void {
  const h = sim.hero;
  const frac = h.maxHp > 0 ? h.hp / h.maxHp : 1;
  h.spec = h.spec === 0 ? 1 : 0;
  sim.markSpecUsed(h.spec);
  const lo = sim.loadout;
  h.classId = lo.classId;
  h.maxHp = lo.stats.maxHp;
  h.hp = Math.max(1, Math.round(h.maxHp * frac));
  h.kraft = Math.min(h.kraft, lo.stats.kraftMax);
  h.abilityCooldowns = lo.actives.map(() => 0);
  h.attackCooldown = 0;
  h.buffs = [];
  events.push({ type: 'swapped', classId: lo.classId });
}
