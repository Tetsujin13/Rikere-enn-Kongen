// Monster behaviour, one function per kind. All movement goes through
// moveBody so walls, pits, tables, barricades and barrels are respected.

import { ELITE, HERO_RADIUS, type MonsterBehaviour, type MonsterDef } from '../content';
import { RULES, TICK_SECONDS, ticks } from '../rules';
import { hasLineOfSight, hasWalkLine } from './geometry';
import { bossTick } from './bossLogic';
import type { RaidSim } from './raidSim';
import type { MonsterState, SimEvent } from './state';

/** Bosses and elites heal this many times their max health per second once you leave their room. */
export const LEASH_REGEN_PER_SECOND = 10;
/** Seconds outside a guarded room before its boss or elite gives up and heals. */
export const LEASH_GRACE_SECONDS = 2;

export function stepMonsters(sim: RaidSim, events: SimEvent[]): void {
  for (const m of sim.monsters) {
    if (m.mode === 'dead') continue;
    // Each monster acts against one hero: the one at the top of its threat table.
    let target = sim.targetFor(m);
    // Guards stay in their room: they fight whoever is in it.
    if ((m.boss || (m.elite && !sim.wow)) && sim.heroes.length > 1 && sim.heroes[target]?.room !== m.homeRoom) {
      const inside = sim.heroes.find((x) => !x.dead && x.room === m.homeRoom);
      if (inside) target = m.targetHero = inside.id;
    }
    sim.withHero(target, () => stepMonster(sim, m, events), events);
  }
}

function stepMonster(sim: RaidSim, m: MonsterState, events: SimEvent[]): void {
  const h = sim.hero;
  const def = sim.defs[m.type];
  const b = def.behaviour;
  if (m.attackCooldown > 0) m.attackCooldown--;
  if (m.slowTicks > 0) m.slowTicks--;
  if (m.rootTicks > 0) m.rootTicks--;
  // Stunned (sheep, fear, hammer...): nothing happens, and a wind-up is lost.
  if (m.stunTicks > 0) {
    m.stunTicks--;
    if (m.mode === 'windup' || m.mode === 'recover') m.mode = 'chase';
    return;
  }

  const dx = h.x - m.x;
  const dy = h.y - m.y;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Mimics wait as chests until the hero comes close.
  if (m.mode === 'dormant') {
    if (b.kind === 'mimic' && !h.dead && dist <= b.revealRange) sim.revealMimic(m, events);
    return;
  }

  if (!m.aware) {
    // The final boss waits for the hero to come well inside its room (see RaidSim.checkEnd).
    if (m.boss && sim.map.bossRoom >= 0) return;
    const range = m.asleep ? RULES.sleepingAggroRange : (m.aggro ?? def.aggroRange);
    // Bosses notice anyone who walks into their room.
    // (In the big WoW halls the boss shares its room with others: it waits until you come close.)
    const intruder = m.boss && !sim.wow && sim.heroInRoom(m.homeRoom);
    if (intruder || (!h.dead && dist <= range && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y))) sim.alert(m, events);
    return;
  }

  // Elites and bosses guard their room: if the hero leaves it, they walk back to their post.
  // In the big halls elites hunt you like everyone else; only the boss keeps to its room.
  const guarding = m.boss || (m.elite && !sim.wow);
  // A short grace period: being knocked or dodging through the door doesn't reset the fight.
  const nobodyHome = !sim.heroInRoom(m.homeRoom);
  const away = guarding && nobodyHome && sim.tick - sim.heroLeftRoomTick(m.homeRoom) >= ticks(LEASH_GRACE_SECONDS);
  if (guarding && nobodyHome && m.mode !== 'windup' && m.mode !== 'fuse' && m.chargeTicks === 0) {
    if (m.mode === 'recover') m.mode = 'chase';
    const home = Math.sqrt((m.spawnX - m.x) * (m.spawnX - m.x) + (m.spawnY - m.y) * (m.spawnY - m.y));
    if (home > 0.2) stepTo(sim, m, def, m.spawnX, m.spawnY, speedOf(m, def) * TICK_SECONDS);
    if (m.attackCooldown > 0) m.attackCooldown--;
    // Leaving the room resets the fight: 1000 % health per second until full,
    // so you can't chip a boss down by stepping in and out of its room.
    if (away && m.hp < m.maxHp) {
      if (m.hp > 0 && !m.resetting) events.push({ type: 'monsterReset', id: m.id });
      m.resetting = true;
      m.hp = Math.min(m.maxHp, m.hp + m.maxHp * LEASH_REGEN_PER_SECOND * TICK_SECONDS);
    }
    if (m.hp >= m.maxHp && m.resetting) {
      m.resetting = false;
      m.enraged = false;
      m.cooldowns = m.cooldowns.map(() => 0);
      m.pattern = -1;
    }
    return;
  }

  // Face the hero (shield guards turn slowly, everyone else at once).
  if (!h.dead && dist > 1e-4 && m.mode !== 'windup' && m.chargeTicks === 0) turnTowards(m, dx / dist, dy / dist, b.kind === 'guard' ? b.turnRate : 1);

  switch (b.kind) {
    case 'melee':
    case 'guard':
    case 'mimic':
      meleeTick(sim, m, def, b, dist, events);
      break;
    case 'archer':
      rangedTick(sim, m, def, b, dist, events);
      break;
    case 'lobber':
      rangedTick(sim, m, def, b, dist, events);
      break;
    case 'healer':
      healerTick(sim, m, def, b, dist, events);
      break;
    case 'bomber':
      bomberTick(sim, m, def, b, dist, events);
      break;
    case 'boss':
      bossTick(sim, m, def, b, dist, events);
      break;
  }
}

function turnTowards(m: MonsterState, tx: number, ty: number, rate: number): void {
  if (rate >= 1) {
    m.fx = tx;
    m.fy = ty;
    return;
  }
  let fx = m.fx + (tx - m.fx) * rate;
  let fy = m.fy + (ty - m.fy) * rate;
  let len = Math.sqrt(fx * fx + fy * fy);
  if (len < 1e-4) {
    // Exactly opposite: nudge sideways so it can start turning.
    fx = -m.fy;
    fy = m.fx;
    len = 1;
  }
  m.fx = fx / len;
  m.fy = fy / len;
}

export function speedOf(m: MonsterState, def: MonsterDef): number {
  if (m.rootTicks > 0) return 0;
  const enraged = m.enraged && m.elite ? ELITE.enrageSpeedFactor : 1;
  return def.speed * (m.slowTicks > 0 ? 0.5 : 1) * enraged;
}

/** Attack cooldown in ticks, shorter for enraged elites. */
function cooldownTicks(m: MonsterState, seconds: number): number {
  return ticks(seconds * (m.enraged && m.elite ? ELITE.enrageCooldownFactor : 1));
}

/** Walks towards the hero: straight when the way is clear, otherwise along the flow field. */
export function approach(sim: RaidSim, m: MonsterState, def: MonsterDef): void {
  const h = sim.hero;
  const step = speedOf(m, def) * TICK_SECONDS;
  if (step === 0) return;
  let tx = h.x;
  let ty = h.y;
  if (!hasWalkLine(sim.grid, m.x, m.y, h.x, h.y)) {
    const next = sim.nextFlowTile(m.x, m.y);
    if (!next) return;
    tx = next.x + 0.5;
    ty = next.y + 0.5;
  }
  stepTo(sim, m, def, tx, ty, step);
}

/** Moves away from the hero, preferring tiles that are further along the flow field. */
export function retreat(sim: RaidSim, m: MonsterState, def: MonsterDef): void {
  const step = speedOf(m, def) * TICK_SECONDS;
  if (step === 0) return;
  const next = sim.nextFlowTile(m.x, m.y, true);
  if (next) stepTo(sim, m, def, next.x + 0.5, next.y + 0.5, step);
}

export function stepTo(sim: RaidSim, m: MonsterState, _def: MonsterDef, tx: number, ty: number, step: number): void {
  const dx = tx - m.x;
  const dy = ty - m.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1e-4) return;
  const s = Math.min(d, step);
  sim.moveMonster(m, (dx / d) * s, (dy / d) * s);
}

type Melee = Extract<MonsterBehaviour, { kind: 'melee' | 'guard' | 'mimic' }>;

function meleeTick(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Melee, dist: number, events: SimEvent[]): void {
  const h = sim.hero;
  const gap = dist - def.radius - HERO_RADIUS;
  // Up on a ledge? They throw what they have.
  const high = sim.outOfReach(m);
  if (high && m.mode === 'windup' && m.modeTicks <= 1 && dist < 16) {
    const v = 17, d = Math.max(0.5, dist);
    sim.spawnProjectile({ kind: 'bolt', fromHero: false, x: m.x, y: m.y, vx: ((h.x - m.x) / d) * v, vy: ((h.y - m.y) / d) * v, damage: sim.monsterDamage(m) * 0.6, ticksLeft: ticks(1.4), tx: h.x, ty: h.y, blastRadius: 0 });
    events.push({ type: 'shot', from: 'monster', id: m.id });
    m.attackCooldown = cooldownTicks(m, b.attackCooldown * 1.6) + sim.rng.int(0, 8);
    m.mode = 'recover';
    m.modeTicks = ticks(0.3);
    return;
  }
  if (m.mode === 'windup') {
    if (--m.modeTicks <= 0) {
      // Elites slam the floor and hit everything around them.
      const reach = m.elite ? sim.distances.eliteSlam + HERO_RADIUS : def.radius + HERO_RADIUS + b.attackRange + 0.3;
      if (m.elite) events.push({ type: 'slam', x: m.x, y: m.y, radius: sim.distances.eliteSlam });
      // Elite slams hit everything around; a normal swing goes through the attack table (miss, dodge, parry, block, crit).
      const landed = !h.dead && dist <= reach && (m.elite ? sim.damageHero(sim.monsterDamage(m), 'monster', events) : sim.monsterSwing(m, events));
      if (landed) sim.knockHero(m.x, m.y, b.knockback + (m.elite ? 0.8 : 0));
      // A little randomness so a swarm does not attack in lockstep.
      m.attackCooldown = cooldownTicks(m, b.attackCooldown) + sim.rng.int(0, 4);
      m.mode = 'recover';
      m.modeTicks = b.kind === 'guard' ? ticks(0.6) : ticks(0.15);
    }
    return;
  }
  if (m.mode === 'recover') {
    if (--m.modeTicks <= 0) m.mode = 'chase';
    return;
  }
  if (h.dead) return;
  if (gap <= b.attackRange + (m.elite ? 0.5 : 0) || (high && dist < 12 && m.attackCooldown === 0 && hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y))) {
    if (m.attackCooldown === 0) {
      m.mode = 'windup';
      m.modeTicks = ticks(b.windup);
      events.push({ type: 'monsterWindup', id: m.id });
    }
    return;
  }
  approach(sim, m, def);
}

type Ranged = Extract<MonsterBehaviour, { kind: 'archer' | 'lobber' }>;

function rangedTick(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Ranged, dist: number, events: SimEvent[]): void {
  const h = sim.hero;
  if (m.mode === 'windup') {
    if (--m.modeTicks <= 0) {
      fire(sim, m, b, 0);
      // Elite archers fire a fan of three bolts; elite imps throw three fireballs.
      if (m.elite) {
        fire(sim, m, b, 1);
        fire(sim, m, b, -1);
      }
      events.push({ type: 'shot', from: 'monster', id: m.id });
      m.attackCooldown = cooldownTicks(m, b.attackCooldown) + sim.rng.int(0, 6);
      m.mode = 'chase';
    }
    return;
  }
  if (h.dead) return;
  const sees = hasLineOfSight(sim.grid, m.x, m.y, h.x, h.y);
  const flee = b.kind === 'archer' ? b.fleeDistance : 2;
  if (dist < flee) {
    retreat(sim, m, def);
  } else if (dist > b.range || !sees) {
    approach(sim, m, def);
  } else {
    if (dist < b.keepDistance) retreat(sim, m, def);
    if (m.attackCooldown === 0) {
      m.mode = 'windup';
      m.modeTicks = ticks(b.windup);
      // Lobbers commit to where the hero stands now; moving away dodges the blast.
      m.aimX = h.x;
      m.aimY = h.y;
      events.push({ type: 'monsterWindup', id: m.id });
    }
  }
}

/** Fires one shot. `side` offsets it sideways (elite spreads): −1, 0 or +1. */
function fire(sim: RaidSim, m: MonsterState, b: Ranged, side: number): void {
  const h = sim.hero;
  let tx = b.kind === 'lobber' ? m.aimX : h.x;
  let ty = b.kind === 'lobber' ? m.aimY : h.y;
  const bx = tx - m.x;
  const by = ty - m.y;
  const bd = Math.sqrt(bx * bx + by * by);
  if (bd < 1e-4) return;
  // Sideways offset, perpendicular to the line of fire.
  tx += (-by / bd) * side * (b.kind === 'lobber' ? 1.4 : bd * 0.25);
  ty += (bx / bd) * side * (b.kind === 'lobber' ? 1.4 : bd * 0.25);
  const dx = tx - m.x;
  const dy = ty - m.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / d;
  const uy = dy / d;
  const travel = b.kind === 'lobber' ? d : b.range + 1;
  sim.spawnProjectile({
    kind: b.kind === 'lobber' ? 'fireball' : 'bolt',
    fromHero: false,
    x: m.x + ux * 0.35,
    y: m.y + uy * 0.35,
    vx: ux * b.projectileSpeed,
    vy: uy * b.projectileSpeed,
    damage: sim.monsterDamage(m),
    ticksLeft: Math.max(1, Math.ceil(travel / (b.projectileSpeed * TICK_SECONDS))),
    tx,
    ty,
    blastRadius: b.kind === 'lobber' ? b.blastRadius : 0,
  });
}

type Healer = Extract<MonsterBehaviour, { kind: 'healer' }>;

function healerTick(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Healer, dist: number, events: SimEvent[]): void {
  if (--m.pulseTicks <= 0) {
    m.pulseTicks = ticks(b.pulseEvery);
    const radius = b.healRadius * (m.elite ? ELITE.healRadiusFactor : 1);
    const amount = b.healPerPulse * (m.elite ? ELITE.healFactor : 1);
    for (const other of sim.monsters) {
      if (other.mode === 'dead' || other.mode === 'dormant') continue;
      if ((other.x - m.x) ** 2 + (other.y - m.y) ** 2 <= radius * radius) sim.heal(other, amount, events);
    }
  }
  if (sim.hero.dead) return;
  if (dist < b.keepDistance) {
    retreat(sim, m, def);
    return;
  }
  // Drift towards the most wounded ally, but never closer to the hero than keepDistance.
  let target: MonsterState | null = null;
  let worst = 1;
  for (const other of sim.monsters) {
    if (other === m || other.mode === 'dead' || other.mode === 'dormant' || !other.aware) continue;
    const share = other.hp / other.maxHp;
    if (share < worst && (other.x - m.x) ** 2 + (other.y - m.y) ** 2 < 64) {
      worst = share;
      target = other;
    }
  }
  if (target && (target.x - m.x) ** 2 + (target.y - m.y) ** 2 > (b.healRadius * 0.6) ** 2 && hasWalkLine(sim.grid, m.x, m.y, target.x, target.y)) {
    stepTo(sim, m, def, target.x, target.y, speedOf(m, def) * TICK_SECONDS);
  }
}

type Bomber = Extract<MonsterBehaviour, { kind: 'bomber' }>;

function bomberTick(sim: RaidSim, m: MonsterState, def: MonsterDef, b: Bomber, dist: number, events: SimEvent[]): void {
  if (m.mode === 'fuse') {
    if (--m.modeTicks <= 0) {
      // The beetle is destroyed by its own blast and gives no gold.
      m.mode = 'dead';
      m.hp = 0;
      events.push({ type: 'monsterDied', id: m.id, gold: 0 });
      sim.explode(m.x, m.y, b.blastRadius * (m.elite ? ELITE.blastFactor : 1), sim.monsterDamage(m), events);
    }
    return;
  }
  if (sim.hero.dead) return;
  const gap = dist - def.radius - HERO_RADIUS;
  if (gap <= b.triggerRange) {
    m.mode = 'fuse';
    m.modeTicks = ticks(b.fuse);
    events.push({ type: 'monsterWindup', id: m.id });
    return;
  }
  approach(sim, m, def);
}
