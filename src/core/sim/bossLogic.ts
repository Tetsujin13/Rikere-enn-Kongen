// Final bosses. Each boss has a short list of attack patterns; it picks the
// first one that is off cooldown and whose range condition holds, shows a
// telegraph during the windup, then strikes. Below half HP it gets angry and
// its cooldowns shrink. Bosses never leave the treasure room.

import { FAN_60, HERO_RADIUS, type BossPattern, type MonsterBehaviour, type MonsterDef } from '../content';
import { TICK_SECONDS, ticks } from '../rules';
import { circleHitsWall, hasLineOfSight, hasWalkLine, walkable } from './geometry';
import { approach, retreat } from './monsterLogic';
import type { RaidSim } from './raidSim';
import type { MonsterState, SimEvent } from './state';

type Boss = Extract<MonsterBehaviour, { kind: 'boss' }>;

/** Eight unit directions, for blink and summon positions (no trigonometry in the sim). */
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0.7071067811865476, 0.7071067811865476],
  [0, 1],
  [-0.7071067811865476, 0.7071067811865476],
  [-1, 0],
  [-0.7071067811865476, -0.7071067811865476],
  [0, -1],
  [0.7071067811865476, -0.7071067811865476],
];

export function bossTick(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Boss, dist: number, events: SimEvent[]): void {
  const h = sim.hero;
  for (let i = 0; i < m.cooldowns.length; i++) if ((m.cooldowns[i] as number) > 0) m.cooldowns[i] = (m.cooldowns[i] as number) - 1;

  // Charging: a straight run that hits once.
  if (m.chargeTicks > 0) {
    const p = b.patterns[m.pattern];
    const speed = p && p.kind === 'charge' ? p.speed : 8;
    const ox = m.x;
    const oy = m.y;
    sim.moveMonster(m, m.chargeX * speed * TICK_SECONDS, m.chargeY * speed * TICK_SECONDS);
    m.chargeTicks--;
    const stopped = Math.abs(m.x - ox) + Math.abs(m.y - oy) < 1e-4;
    if (!m.chargeHit && p && p.kind === 'charge') {
      // The charge runs over everyone in its way, then it's spent.
      const reach = def.radius + HERO_RADIUS + 0.2;
      const hit = sim.heroes.filter((x) => !x.dead && (x.x - m.x) ** 2 + (x.y - m.y) ** 2 <= reach * reach);
      if (hit.length > 0) m.chargeHit = true;
      for (const x of hit) {
        sim.withHero(x.id, () => {
          if (sim.damageHero(sim.patternDamage(m, p.damage), 'monster', events)) sim.knockHero(m.x, m.y, p.knockback);
        }, events);
      }
    }
    if (stopped || m.chargeTicks <= 0) {
      m.chargeTicks = 0;
      m.mode = 'recover';
      m.modeTicks = ticks(0.7);
      m.pattern = -1;
    }
    return;
  }

  if (sim.wow && m.restTicks === undefined) m.restTicks = ticks(PACE.first);
  if (m.restTicks) m.restTicks--;

  if (m.mode === 'windup' && m.pattern < 0) {
    if (--m.modeTicks > 0) return;
    basicAttack(sim, m, def, b, dist, events);
    m.mode = 'recover';
    m.modeTicks = ticks(0.25);
    return;
  }
  if (m.mode === 'windup') {
    if (--m.modeTicks <= 0) {
      const p = b.patterns[m.pattern];
      if (p) strike(sim, m, def, p, events);
      if (m.chargeTicks === 0) {
        m.mode = 'recover';
        m.modeTicks = ticks(0.5);
        m.pattern = -1;
      } else {
        m.mode = 'chase';
      }
    }
    return;
  }
  if (m.mode === 'recover') {
    if (--m.modeTicks <= 0) m.mode = 'chase';
    return;
  }
  if (h.dead) return;

  // Pick the first ready pattern whose condition holds.
  const gap = dist - def.radius - HERO_RADIUS;
  // At WoW scale one special at a time, with ordinary blows between them; the one
  // that has waited longest goes first, so the player learns a rhythm.
  const order = b.patterns.map((_, i) => i);
  if (sim.wow) order.sort((x, y) => (m.usedAt?.[x] ?? -1) - (m.usedAt?.[y] ?? -1) || x - y);
  for (const i of sim.wow && m.restTicks ? [] : order) {
    const p = b.patterns[i] as BossPattern;
    if ((m.cooldowns[i] as number) > 0 || !ready(sim, m, p, dist, gap)) continue;
    if (sim.wow) {
      m.restTicks = ticks((m.enraged ? PACE.angry : PACE.calm) + ('windup' in p ? p.windup : 0));
      m.usedAt = b.patterns.map((_, k) => (k === i ? sim.tick : (m.usedAt?.[k] ?? -1)));
    }
    m.pattern = i;
    m.cooldowns[i] = ticks(p.cooldown * (m.enraged ? b.enrageCooldownFactor : 1));
    m.aimX = h.x;
    m.aimY = h.y;
    if (dist > 1e-4) {
      m.chargeX = (h.x - m.x) / dist;
      m.chargeY = (h.y - m.y) / dist;
    }
    events.push({ type: 'bossPattern', id: m.id, pattern: i, name: p.name });
    if (p.kind === 'blink') {
      strike(sim, m, def, p, events);
      m.pattern = -1;
      return;
    }
    m.mode = 'windup';
    m.modeTicks = ticks(p.windup);
    events.push({ type: 'monsterWindup', id: m.id });
    return;
  }

  // An ordinary blow (or bolt) every couple of seconds.
  if (sim.wow && m.attackCooldown === 0 && (b.keepDistance > 0 ? dist <= 28 && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y) : gap <= SWING_REACH)) {
    m.pattern = -1;
    m.mode = 'windup';
    m.modeTicks = ticks(0.45);
    m.attackCooldown = ticks(PACE.swing);
    events.push({ type: 'monsterWindup', id: m.id });
    return;
  }

  // Otherwise move: casters keep their distance, brutes close in.
  if (b.keepDistance > 0) {
    if (dist < b.keepDistance - 0.5) retreat(sim, m, def);
    else if (dist > b.keepDistance + 3 || !hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y)) approach(sim, m, def);
  } else if (gap > 0.5) {
    approach(sim, m, def);
  }
}

/** Seconds: before the first special, between specials (calm, then below half health), and between ordinary blows. */
const PACE = { first: 6, calm: 9, angry: 6.5, swing: 2.4 } as const;
const SWING_REACH = 2;

function basicAttack(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Boss, dist: number, events: SimEvent[]): void {
  const h = sim.hero;
  if (h.dead) return;
  if (b.keepDistance <= 0) {
    if (dist - def.radius - HERO_RADIUS <= SWING_REACH + 0.6) sim.monsterSwing(m, events, 0.65);
    return;
  }
  const dx = (h.x - m.x) / (dist || 1);
  const dy = (h.y - m.y) / (dist || 1);
  const speed = 18;
  sim.spawnProjectile({ kind: 'bolt', fromHero: false, x: m.x + dx * 0.6, y: m.y + dy * 0.6, vx: dx * speed, vy: dy * speed, damage: sim.monsterDamage(m) * 0.7, ticksLeft: ticks(30 / speed), tx: h.x, ty: h.y, blastRadius: 0 });
  events.push({ type: 'shot', from: 'monster', id: m.id });
}

function ready(sim: RaidSim, m: MonsterState, p: BossPattern, dist: number, gap: number): boolean {
  const h = sim.hero;
  switch (p.kind) {
    case 'slam':
      return gap <= p.maxGap;
    case 'quake':
      return dist <= p.maxDistance;
    case 'charge':
      return dist >= p.minDistance && dist <= p.maxDistance && hasWalkLine(sim.grid, m.x, m.y, h.x, h.y);
    case 'summon':
      return reserveOf(sim, m).length > 0 && activeMinions(sim, m) < p.count;
    case 'spray':
    case 'volley':
      return dist <= p.maxDistance && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y);
    case 'blink':
      return dist <= p.maxDistance;
  }
}

const minionPrefix = (m: MonsterState) => `${m.placementId}-minion-`;

function reserveOf(sim: RaidSim, m: MonsterState): MonsterState[] {
  const prefix = minionPrefix(m);
  return sim.monsters.filter((o) => o.reserve && o.placementId.startsWith(prefix));
}

function activeMinions(sim: RaidSim, m: MonsterState): number {
  const prefix = minionPrefix(m);
  return sim.monsters.filter((o) => !o.reserve && o.mode !== 'dead' && o.placementId.startsWith(prefix)).length;
}

function strike(sim: RaidSim, m: MonsterState, def: MonsterDef, p: BossPattern, events: SimEvent[]): void {
  switch (p.kind) {
    case 'slam':
    case 'quake':
      // Area attacks hit everyone standing in them: spread out!
      events.push({ type: 'slam', x: m.x, y: m.y, radius: p.radius });
      for (const x of sim.heroes) {
        if (x.dead || (x.x - m.x) ** 2 + (x.y - m.y) ** 2 > (p.radius + HERO_RADIUS) ** 2) continue;
        sim.withHero(x.id, () => {
          if (sim.damageHero(sim.patternDamage(m, p.damage), 'monster', events)) sim.knockHero(m.x, m.y, p.knockback);
        }, events);
      }
      break;

    case 'charge':
      m.chargeTicks = Math.max(1, ticks(p.distance / p.speed));
      m.chargeHit = false;
      break;

    case 'summon': {
      const free = reserveOf(sim, m).slice(0, p.count);
      free.forEach((minion, k) => {
        const [dx, dy] = DIRS[(k * 3) % DIRS.length] as readonly [number, number];
        const r = def.radius + 0.6;
        const x = m.x + dx * r;
        const y = m.y + dy * r;
        const ok = walkable(sim.grid, Math.floor(x), Math.floor(y)) && sim.roomAt(x, y) === m.homeRoom && !circleHitsWall(sim.grid, x, y, 0.3);
        minion.x = ok ? x : m.x;
        minion.y = ok ? y : m.y;
        minion.hp = minion.maxHp;
        minion.reserve = false;
        minion.mode = 'chase';
        minion.aware = true;
        minion.asleep = false;
        events.push({ type: 'monsterSpawned', id: minion.id });
      });
      break;
    }

    case 'spray': {
      const fx = m.chargeX;
      const fy = m.chargeY;
      for (const [c, s] of FAN_60.slice(0, p.count)) {
        const dx = fx * c - fy * s;
        const dy = fx * s + fy * c;
        sim.spawnProjectile({
          kind: 'snot',
          fromHero: false,
          x: m.x + dx * (def.radius + 0.2),
          y: m.y + dy * (def.radius + 0.2),
          vx: dx * p.speed,
          vy: dy * p.speed,
          damage: sim.patternDamage(m, p.damage),
          ticksLeft: ticks(p.range / p.speed),
          tx: 0,
          ty: 0,
          blastRadius: 0,
          slowTicks: ticks(p.slowSeconds),
        });
      }
      events.push({ type: 'shot', from: 'monster', id: m.id });
      break;
    }

    case 'volley': {
      // One fireball on the spot the hero stood, the others to each side.
      const ax = m.aimX - m.x;
      const ay = m.aimY - m.y;
      const ad = Math.sqrt(ax * ax + ay * ay) || 1;
      const px = -ay / ad;
      const py = ax / ad;
      for (let k = 0; k < p.count; k++) {
        const side = k === 0 ? 0 : k % 2 === 1 ? 1 : -1;
        const step = Math.ceil(k / 2);
        const tx = m.aimX + px * p.spread * side * step;
        const ty = m.aimY + py * p.spread * side * step;
        const dx = tx - m.x;
        const dy = ty - m.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        sim.spawnProjectile({
          kind: 'fireball',
          fromHero: false,
          x: m.x + (dx / d) * 0.5,
          y: m.y + (dy / d) * 0.5,
          vx: (dx / d) * p.speed,
          vy: (dy / d) * p.speed,
          damage: sim.patternDamage(m, p.damage),
          ticksLeft: Math.max(1, Math.ceil(d / (p.speed * TICK_SECONDS))),
          tx,
          ty,
          blastRadius: p.blastRadius,
        });
      }
      events.push({ type: 'shot', from: 'monster', id: m.id });
      break;
    }

    case 'blink': {
      // Jump to the spot in the room furthest from the hero it's fighting, up to `distance` away.
      const h = sim.hero;
      let best: { x: number; y: number; score: number } | null = null;
      for (const [dx, dy] of DIRS) {
        for (const r of [p.distance, p.distance * 0.6]) {
          const x = m.x + dx * r;
          const y = m.y + dy * r;
          if (!walkable(sim.grid, Math.floor(x), Math.floor(y)) || sim.roomAt(x, y) !== m.homeRoom || circleHitsWall(sim.grid, x, y, def.radius)) continue;
          const score = (x - h.x) ** 2 + (y - h.y) ** 2;
          if (!best || score > best.score) best = { x, y, score };
        }
      }
      if (best) {
        events.push({ type: 'blink', id: m.id, fromX: m.x, fromY: m.y });
        m.x = best.x;
        m.y = best.y;
      }
      break;
    }
  }
}
