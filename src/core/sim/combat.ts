// WoW-style hero combat in the deterministic simulation: targets, auto-attack,
// the global cooldown, cast bars and channels, an ability queue, per-class
// resources, damage and healing over time, crowd control, pets and totems,
// druid forms, talent procs, and the dual-spec swap.

import { BLOCK_REDUCTION, GLANCING_DAMAGE, isBehind, monsterDefense, rollAttack } from '../combat/table';
import { HERO_RADIUS } from '../content';
import type { BarSpell } from '../combat/loadout';
import type { Form, Fx, Gain, Proc, Resource } from '../combat/types';
import { TICK_SECONDS, ticks } from '../rules';
import { circleHitsWall, hasLineOfSight, moveBody } from './geometry';
import type { TickInput } from './input';
import type { RaidSim } from './raidSim';
import { afterSpell, spellCard, stepRun, tuned } from './runLogic';
import type { AllyState, HeroState, MonsterState, SimEvent, TargetRef, TrapState } from './state';

/** Pressing an ability this close to the end of the GCD or a cast queues it. */
export const QUEUE_WINDOW = 0.5;
export const OUT_OF_COMBAT_SECONDS = 5;
export const RUNE_RECHARGE = 10;
export const SWAP = { castSeconds: 3, calmSeconds: 3, threatRange: 7 };

// ------------------------------------------------------------ targets

function monsterOf(sim: RaidSim, ref: TargetRef | null): MonsterState | null {
  if (!ref || ref.kind !== 'monster') return null;
  const m = sim.monsters[ref.id];
  return m && m.mode !== 'dead' && !m.reserve ? m : null;
}

function trapOf(sim: RaidSim, ref: TargetRef | null): TrapState | null {
  if (!ref || ref.kind !== 'trap') return null;
  const t = sim.traps[ref.id];
  return t && t.mode !== 'gone' && t.hp > 0 ? t : null;
}

/** Where a target is and how big; null if it's gone. */
export function targetSpot(sim: RaidSim, ref: TargetRef | null): { x: number; y: number; r: number } | null {
  const m = monsterOf(sim, ref);
  if (m) return { x: m.x, y: m.y, r: sim.defs[m.type].radius };
  const t = trapOf(sim, ref);
  if (t) return { x: t.tx + 0.5, y: t.ty + 0.5, r: 0.45 };
  return null;
}

/** Breakable traps: barricades and powder barrels. */
export function targetableTrap(t: TrapState): boolean {
  return t.mode !== 'gone' && t.hp > 0 && (t.type === 'barricade' || t.type === 'powder_barrel');
}

/** The nearest enemy in front of the hero within a range (for auto-targeting). */
export function nearestEnemy(sim: RaidSim, range: number, only?: (m: { aware: boolean }) => boolean): TargetRef | null {
  const h = sim.hero;
  let best: TargetRef | null = null;
  let bestScore = Infinity;
  for (const m of sim.monsters) {
    if (m.mode === 'dead' || m.reserve || m.mode === 'dormant' || (only && !only(m))) continue;
    const dx = m.x - h.x;
    const dy = m.y - h.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > range + sim.defs[m.type].radius) continue;
    if (!hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
    const facing = d > 1e-6 ? (dx * h.fx + dy * h.fy) / d : 1;
    const score = d - facing * 1.5 - (m.aware ? 1 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = { kind: 'monster', id: m.id };
    }
  }
  return best;
}

function setTarget(sim: RaidSim, ref: TargetRef | null, events: SimEvent[]): void {
  const h = sim.hero;
  const same = (h.target?.kind ?? null) === (ref?.kind ?? null) && (h.target?.id ?? -1) === (ref?.id ?? -1);
  if (same) return;
  h.target = ref;
  h.swingTimer = Math.max(h.swingTimer, ticks(0.3));
  events.push({ type: 'targetChanged' });
}

/**
 * Keeps the fight flowing: when nobody is chosen, or the one you fought has
 * fallen, the nearest enemy that is after you is next; a swordsman turns to
 * whoever has come close; and the weapon swings by itself as long as there is
 * someone to swing at.
 */
function assist(sim: RaidSim, moving: boolean, events: SimEvent[]): void {
  const h = sim.hero;
  if (h.picked > 0) h.picked--;
  const ranged = sim.auto.ranged, reach = ranged ? Math.min(26, sim.auto.range) : 7;
  const spot = targetSpot(sim, h.target);
  const far = !!spot && !ranged && Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r > sim.distances.melee + 1.5;
  if (h.picked === 0 && !h.cast && !h.charge && (!spot || (far && h.chase === 0))) {
    const after = (m: { aware: boolean }) => m.aware;
    const near = nearestEnemy(sim, spot ? sim.distances.melee : reach, after);
    if (near) setTarget(sim, near, events);
  }
  const m = monsterOf(sim, h.target);
  if (m && m.aware && !h.autoAttack && (!moving || ranged || !far)) h.autoAttack = true;
}

/** Input target byte: 0 = keep, 1..199 = monster id + 1, 200..254 = trap index + 200, 255 = clear. */
export function decodeTarget(sim: RaidSim, v: number): TargetRef | null | undefined {
  if (v === 0) return undefined;
  if (v === 255) return null;
  if (v < 200) {
    const m = sim.monsters[v - 1];
    return m && m.mode !== 'dead' && !m.reserve ? { kind: 'monster', id: v - 1 } : undefined;
  }
  const t = sim.traps[v - 200];
  return t && targetableTrap(t) ? { kind: 'trap', id: v - 200 } : undefined;
}

export function encodeTarget(ref: TargetRef | null): number {
  if (!ref) return 255;
  return ref.kind === 'monster' ? Math.min(199, ref.id + 1) : Math.min(254, 200 + ref.id);
}

// ------------------------------------------------------------ resources

export function activeResource(sim: RaidSim): Resource {
  const lo = sim.loadout;
  return lo.formResources?.[sim.hero.form] ?? lo.resource;
}

export function manaMax(sim: RaidSim): number {
  return sim.loadout.stats.kraftMax;
}

function runesReady(h: HeroState): number {
  return h.res.runes.filter((r) => r === 0).length;
}

/** Why a spell can't be paid for, or null. */
function cantPay(sim: RaidSim, s: BarSpell): string | null {
  const r = sim.hero.res;
  const c = s.cost;
  if (c.rage && r.rage < c.rage) return 'Ikke nok raseri';
  if (c.energy && r.energy < c.energy) return 'Ikke nok energi';
  if (c.focus && r.focus < c.focus) return 'Ikke nok fokus';
  if (c.runic && r.runic < c.runic) return 'Ikke nok runekraft';
  if (c.mana && r.mana < c.mana * manaMax(sim)) return 'Ikke nok mana';
  if (c.runes && runesReady(sim.hero) < c.runes) return 'Ingen runer klare';
  if (c.shards && r.shards < c.shards) return 'Ingen sjelesplinter';
  if (s.finisher && r.combo === 0) return 'Ingen kombopoeng';
  return null;
}

function pay(sim: RaidSim, s: BarSpell): void {
  const r = sim.hero.res;
  const c = s.cost;
  if (c.rage) r.rage -= c.rage;
  if (c.energy) r.energy -= c.energy;
  if (c.focus) r.focus -= c.focus;
  if (c.runic) r.runic -= c.runic;
  if (c.mana) r.mana -= c.mana * manaMax(sim);
  if (c.shards) r.shards -= c.shards;
  if (c.runes) {
    let left = c.runes;
    for (let i = 0; i < r.runes.length && left > 0; i++) {
      if (r.runes[i] === 0) {
        r.runes[i] = ticks(RUNE_RECHARGE / sim.heroAttackSpeed());
        left--;
      }
    }
    // Spending runes builds runic power.
    r.runic = Math.min(100, r.runic + 10 * c.runes);
  }
}

/** The same spell at a lower price (runes and shards are whole things and stay). */
function cheaper(s: BarSpell, k: number): BarSpell {
  const c = s.cost;
  return { ...s, cost: { ...c, ...(c.rage ? { rage: c.rage * k } : {}), ...(c.energy ? { energy: c.energy * k } : {}), ...(c.focus ? { focus: c.focus * k } : {}), ...(c.runic ? { runic: c.runic * k } : {}), ...(c.mana ? { mana: c.mana * k } : {}) } };
}

export function addGain(sim: RaidSim, g: Gain | undefined): void {
  if (!g) return;
  const r = sim.hero.res;
  if (g.rage) r.rage = Math.min(100, r.rage + g.rage);
  if (g.energy) r.energy = Math.min(100, r.energy + g.energy);
  if (g.focus) r.focus = Math.min(100, r.focus + g.focus);
  if (g.runic) r.runic = Math.min(100, r.runic + g.runic);
  if (g.combo) r.combo = Math.min(5, r.combo + g.combo);
  if (g.shards) r.shards = Math.min(3, r.shards + g.shards);
  if (g.mana) r.mana = Math.min(manaMax(sim), r.mana + g.mana * manaMax(sim));
}

function regen(sim: RaidSim): void {
  const h = sim.hero;
  const r = h.res;
  const haste = sim.heroAttackSpeed();
  const inCombat = sim.tick - h.lastCombatTick < ticks(OUT_OF_COMBAT_SECONDS);
  r.energy = Math.min(100, r.energy + 10 * haste * TICK_SECONDS);
  r.focus = Math.min(100, r.focus + 6 * haste * TICK_SECONDS);
  const mm = manaMax(sim);
  r.mana = Math.min(mm, r.mana + mm * (0.015 + sim.loadout.stats.kraftRegen / 400) * TICK_SECONDS * (inCombat ? 1 : 2));
  if (!inCombat) {
    r.rage = Math.max(0, r.rage - 3 * TICK_SECONDS);
    r.runic = Math.max(0, r.runic - 3 * TICK_SECONDS);
    if (sim.tick % ticks(10) === 0) r.combo = 0;
  }
  for (let i = 0; i < r.runes.length; i++) if ((r.runes[i] ?? 0) > 0) r.runes[i]!--;
}

// ------------------------------------------------------------ damage

/**
 * Deals hero damage to a target: power, the attack table (miss, dodge,
 * parry, glancing, block, crit), lifesteal and procs. DoTs and procs pass
 * noCrit and skip the table.
 */
export function heroHit(sim: RaidSim, ref: TargetRef, base: number, school: string, spell: boolean, events: SimEvent[], opts: { crit?: number; leech?: number; noCrit?: boolean; fromX?: number; fromY?: number; auto?: boolean } = {}): number {
  const h = sim.hero;
  const spot = targetSpot(sim, ref);
  if (!spot || base <= 0) return 0;
  h.lastCombatTick = sim.tick;
  let amount = base * sim.powerMult(spell);
  let crit = false;
  const m = monsterOf(sim, ref);
  if (m && !opts.noCrit) {
    const outcome = rollAttack(sim.rng, {
      attackerLevel: sim.loadout.level,
      defenderLevel: sim.monsterLevel,
      spell,
      auto: !!opts.auto,
      behind: isBehind(m.x, m.y, m.fx, m.fy, opts.fromX ?? h.x, opts.fromY ?? h.y),
      defense: monsterDefense(m.type, m.boss),
      crit: sim.loadout.stats.crit + sim.buffSum('crit') + (opts.crit ?? 0),
    });
    if (outcome === 'miss' || outcome === 'dodge' || outcome === 'parry') {
      events.push({ type: 'avoided', who: 'monster', id: m.id, kind: outcome });
      // Being swung at still wakes it up.
      if (m.mode !== 'dead') sim.alert(m, events);
      return 0;
    }
    if (outcome === 'glancing') {
      amount *= GLANCING_DAMAGE;
      events.push({ type: 'glancing', id: m.id });
    }
    if (outcome === 'block') {
      amount *= 1 - BLOCK_REDUCTION;
      events.push({ type: 'blocked', who: 'monster', id: m.id });
    }
    if (outcome === 'crit') {
      amount *= sim.loadout.stats.critMult;
      crit = true;
    }
  } else if (!m && !opts.noCrit) {
    // Traps and barricades: no table, just the crit roll.
    const p = sim.heroPower(base, spell);
    amount = p.amount;
    crit = p.crit;
  }
  amount = Math.round(amount * 10) / 10;
  if (m) {
    const wasAlive = m.mode !== 'dead';
    const dealt = sim.heroDamageMonster(m, amount, opts.fromX ?? h.x, opts.fromY ?? h.y, events, crit, school !== 'physical');
    events.push({ type: 'spellHit', id: m.id, school, amount: dealt, crit });
    if (opts.leech && dealt > 0 && !h.dead) h.hp = Math.min(h.maxHp, h.hp + dealt * opts.leech);
    if (crit) procs(sim, 'crit', events);
    if (wasAlive && m.mode === 'dead') procs(sim, 'kill', events);
    return dealt;
  }
  const t = trapOf(sim, ref);
  if (t) {
    sim.damageTrap(t, amount, events);
    events.push({ type: 'spellHit', id: t.id, school, amount, crit, trap: true });
    return amount;
  }
  return 0;
}

function procs(sim: RaidSim, on: Proc['on'], events: SimEvent[]): void {
  for (const pr of sim.loadout.procs) {
    if (pr.on !== on) continue;
    if (sim.rng.next() >= pr.chance) continue;
    applyFx(sim, pr.effect, { target: sim.hero.target, mult: 1, combo: 1, spell: true, school: 'arcane' }, events);
  }
}

/** Called when the hero takes damage (procs, rage, swap/cast interruption is elsewhere). */
export function onHeroHurt(sim: RaidSim, amount: number, events: SimEvent[]): void {
  const h = sim.hero;
  h.lastCombatTick = sim.tick;
  if (activeResource(sim) === 'rage') h.res.rage = Math.min(100, h.res.rage + (amount / Math.max(1, h.maxHp)) * 60);
  procs(sim, 'hurt', events);
}

/** Soaks damage with an absorb shield first. Returns what's left. */
export function absorbDamage(sim: RaidSim, amount: number, events: SimEvent[]): number {
  const h = sim.hero;
  if (h.absorb <= 0) return amount;
  const soaked = Math.min(h.absorb, amount);
  h.absorb -= soaked;
  if (soaked > 0) events.push({ type: 'absorbed', amount: Math.round(soaked) });
  return amount - soaked;
}

// ------------------------------------------------------------ effects

interface Ctx {
  target: TargetRef | null;
  /** A plain auto-attack (can glance). */
  auto?: boolean;
  /** Damage multiplier (execute, finisher combo). */
  mult: number;
  combo: number;
  spell: boolean;
  school: string;
}

function monstersNear(sim: RaidSim, x: number, y: number, radius: number): MonsterState[] {
  const out: MonsterState[] = [];
  for (const m of sim.monsters) {
    if (m.mode === 'dead' || m.reserve) continue;
    const r = radius + sim.defs[m.type].radius;
    if ((m.x - x) ** 2 + (m.y - y) ** 2 <= r * r) out.push(m);
  }
  return out;
}

function control(m: MonsterState, fx: { slow?: number; root?: number; stun?: number }): void {
  // Bosses shrug off stuns and roots and halve slows.
  if (fx.slow) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? fx.slow / 2 : fx.slow));
  if (!m.boss && fx.root) m.rootTicks = Math.max(m.rootTicks, ticks(fx.root));
  if (!m.boss && fx.stun) m.stunTicks = Math.max(m.stunTicks, ticks(m.elite ? fx.stun / 2 : fx.stun));
}

export function applyFx(sim: RaidSim, fx: Fx, ctx: Ctx, events: SimEvent[]): void {
  const h = sim.hero;
  const lo = sim.loadout;
  const spot = targetSpot(sim, ctx.target);
  switch (fx.k) {
    case 'strike': {
      if (!ctx.target || !spot) return;
      const amount = (sim.auto.damage * fx.weapon + (fx.flat ?? 0)) * ctx.mult;
      heroHit(sim, ctx.target, amount, fx.school ?? 'physical', false, events, { auto: ctx.auto, crit: fx.crit, leech: fx.leech });
      if (fx.cleave) {
        let n = 0;
        for (const m of monstersNear(sim, spot.x, spot.y, sim.distances.cleave)) {
          if (ctx.target.kind === 'monster' && m.id === ctx.target.id) continue;
          if (n++ >= fx.cleave) break;
          heroHit(sim, { kind: 'monster', id: m.id }, amount * 0.6, fx.school ?? 'physical', false, events);
        }
      }
      h.swingTicks = ticks(0.25);
      events.push({ type: 'swing' });
      return;
    }
    case 'damage':
      if (ctx.target) heroHit(sim, ctx.target, fx.amount * ctx.mult, fx.school, ctx.spell, events, { crit: fx.crit, leech: fx.leech });
      return;
    case 'missile': {
      if (!ctx.target || !spot) return;
      const dx = spot.x - h.x;
      const dy = spot.y - h.y;
      const d = Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
      const p = sim.spawnProjectile({
        kind: fx.look,
        fromHero: true,
        x: h.x + (dx / d) * 0.4,
        y: h.y + (dy / d) * 0.4,
        vx: (dx / d) * fx.speed,
        vy: (dy / d) * fx.speed,
        damage: 0,
        ticksLeft: ticks(30 / fx.speed) + 40,
        tx: 0,
        ty: 0,
        blastRadius: 0,
        homing: { ...ctx.target },
        fx: ctx.mult !== 1 ? fx.then.map((f) => scaleOne(f, ctx.mult)) : fx.then,
        spell: ctx.spell,
        school: fx.school,
      });
      void p;
      h.swingTicks = ticks(0.2);
      events.push({ type: 'shot', from: 'hero', id: -1 });
      return;
    }
    case 'aoe': {
      const c = fx.at === 'target' && spot ? spot : { x: h.x, y: h.y };
      const base = (fx.amount ?? 0) + (fx.weapon ? sim.auto.damage * fx.weapon : 0);
      events.push({ type: 'nova', x: c.x, y: c.y, radius: fx.radius, frost: fx.school === 'frost', school: fx.school });
      sim.smash(c.x, c.y, fx.radius * 0.8, h.z, events);
      for (const m of monstersNear(sim, c.x, c.y, fx.radius)) {
        if (base > 0) heroHit(sim, { kind: 'monster', id: m.id }, base * ctx.mult, fx.school, ctx.spell, events, { fromX: c.x, fromY: c.y, crit: fx.crit, leech: fx.leech });
        if (m.mode === 'dead') continue;
        control(m, fx);
        if (fx.knock && !m.boss && m.mode !== 'dormant' && sim.defs[m.type].behaviour.kind !== 'guard') {
          const dx = m.x - c.x;
          const dy = m.y - c.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > 1e-4) sim.moveMonster(m, (dx / d) * fx.knock, (dy / d) * fx.knock);
        }
      }
      if (base > 0) {
        for (const t of sim.traps) {
          if (!targetableTrap(t)) continue;
          if ((t.tx + 0.5 - c.x) ** 2 + (t.ty + 0.5 - c.y) ** 2 <= (fx.radius + 0.45) ** 2) sim.damageTrap(t, base * ctx.mult, events);
        }
      }
      if (fx.at === 'self') h.whirlTicks = Math.max(h.whirlTicks, ticks(0.3));
      return;
    }
    case 'dot': {
      const m = monsterOf(sim, ctx.target);
      if (!m) return;
      const pulses = Math.max(1, Math.round(fx.seconds / fx.every));
      const perTick = (fx.amount * ctx.mult * sim.powerMult(ctx.spell)) / pulses;
      const existing = m.dots.find((d) => d.id === fx.id);
      const dot = { id: fx.id, perTick, every: ticks(fx.every), next: ticks(fx.every), left: pulses, school: fx.school, owner: sim.active };
      if (existing) Object.assign(existing, dot);
      else m.dots.push(dot);
      h.lastCombatTick = sim.tick;
      return;
    }
    case 'heal': {
      // In a group, heals go to whoever needs them most (like clicking their frame).
      const t = sim.healTarget();
      const amount = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * fx.fraction * (1 + (lo.stats.spellPower - 1) * 0.5)));
      t.hp += amount;
      sim.healThreat(sim.active, amount);
      events.push({ type: 'heroHeal', amount, target: t.id });
      return;
    }
    case 'hot': {
      const t = sim.healTarget();
      const pulses = Math.max(1, Math.round(fx.seconds / fx.every));
      const perTick = (t.maxHp * fx.fraction) / pulses;
      t.hots = t.hots.filter((x) => x.id !== fx.id);
      t.hots.push({ id: fx.id, perTick, every: ticks(fx.every), next: ticks(fx.every), left: pulses });
      return;
    }
    case 'absorb': {
      const t = sim.healTarget();
      t.absorb = Math.max(t.absorb, t.maxHp * fx.fraction);
      t.absorbTicks = ticks(fx.seconds);
      return;
    }
    case 'buff':
      h.buffs = h.buffs.filter((b) => b.id !== fx.id);
      h.buffs.push({ id: fx.id, ticks: ticks(fx.seconds), mods: fx.mods });
      return;
    case 'debuff': {
      const m = monsterOf(sim, ctx.target);
      if (m) control(m, fx);
      return;
    }
    case 'charge': {
      if (!spot) return;
      const dx = spot.x - h.x;
      const dy = spot.y - h.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const travel = Math.max(0, d - spot.r - 0.6);
      const n = Math.max(1, Math.ceil(travel / sim.distances.chargeStep));
      h.charge = { ticks: n, stepX: (dx / d) * (travel / n), stepY: (dy / d) * (travel / n), stun: fx.stun ?? 0 };
      h.invulnerableTicks = Math.max(h.invulnerableTicks, n);
      return;
    }
    case 'blink': {
      const fromX = h.x;
      const fromY = h.y;
      // Forward along your steering (never into the enemy you're looking at); backwards away from your target.
      const n = Math.ceil(Math.abs(fx.distance) / 0.25);
      const dirX = sim.wow && fx.distance > 0 ? h.headX : h.fx;
      const dirY = sim.wow && fx.distance > 0 ? h.headY : h.fy;
      for (let i = 0; i < n; i++) {
        const nx = h.x + (dirX * fx.distance) / n;
        const ny = h.y + (dirY * fx.distance) / n;
        if (circleHitsWall(sim.grid, nx, ny, HERO_RADIUS)) break;
        h.x = nx;
        h.y = ny;
      }
      h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(0.2));
      events.push({ type: 'heroBlink', fromX, fromY });
      return;
    }
    case 'meteor': {
      const at = spot ?? { x: h.x + h.fx * 4, y: h.y + h.fy * 4 };
      const total = ticks(fx.delay);
      const p = sim.powerMult(true);
      sim.strikes.push({ owner: sim.active, x: at.x, y: at.y, radius: fx.radius, damage: fx.amount * ctx.mult * p, ticks: total, total });
      events.push({ type: 'strikeIncoming', x: at.x, y: at.y, radius: fx.radius, delay: fx.delay });
      return;
    }
    case 'summon': {
      const count = fx.count ?? 1;
      for (let i = 0; i < count; i++) {
        // Replace an older copy of the same helper beyond the count.
        const same = sim.allies.filter((a) => a.def.id === fx.ally.id);
        if (same.length >= count) sim.allies = sim.allies.filter((a) => a !== same[0]);
        const id = sim.nextAllyId++;
        const angle = (i / count) * 6.283185307179586;
        void angle;
        const ox = i % 2 === 0 ? 0.8 : -0.8;
        const oy = i < 2 ? 0.6 : -0.6;
        const x = circleHitsWall(sim.grid, h.x + ox, h.y + oy, 0.3) ? h.x : h.x + ox;
        const y = circleHitsWall(sim.grid, x, h.y + oy, 0.3) ? h.y : h.y + oy;
        sim.allies.push({ id, owner: sim.active, def: fx.ally, x, y, ticksLeft: fx.seconds > 0 ? ticks(fx.seconds) : -1, attackTimer: ticks(0.5), pulseTimer: ticks(fx.ally.pulse?.every ?? 1) });
        events.push({ type: 'allySummoned', id });
      }
      return;
    }
    case 'form':
      if (h.form !== fx.form) {
        h.form = fx.form;
        events.push({ type: 'formChanged', form: fx.form });
      }
      return;
    case 'gain':
      addGain(sim, fx.gain);
      return;
    case 'execute':
      return; // handled before the other effects
    case 'selfDamage':
      h.hp = Math.max(1, h.hp - Math.round(h.maxHp * fx.fraction));
      return;
    case 'reset': {
      const i = lo.bar.findIndex((b) => b.id === fx.spell);
      if (i >= 0) h.cooldowns[i] = 0;
      return;
    }
  }
}

/** A homing missile arrived: apply what it carries. */
export function landMissile(sim: RaidSim, p: { homing?: TargetRef; fx?: Fx[]; spell?: boolean; school?: string }, events: SimEvent[]): void {
  if (!p.homing || !p.fx) return;
  const ctx: Ctx = { target: p.homing, mult: 1, combo: 1, spell: !!p.spell, school: p.school ?? 'physical' };
  for (const f of p.fx) applyFx(sim, f, ctx, events);
}

function scaleOne(f: Fx, mult: number): Fx {
  if (f.k === 'damage' || f.k === 'dot' || f.k === 'meteor') return { ...f, amount: f.amount * mult };
  if (f.k === 'aoe' && f.amount) return { ...f, amount: f.amount * mult };
  if (f.k === 'strike') return { ...f, weapon: f.weapon * mult, ...(f.flat ? { flat: f.flat * mult } : {}) };
  return f;
}

/** Applies a spell's effects. */
function resolve(sim: RaidSim, s: BarSpell, target: TargetRef | null, events: SimEvent[], fraction = 1): void {
  const h = sim.hero;
  const spell = s.effects.some((f) => f.k === 'damage' || f.k === 'dot' || f.k === 'meteor' || f.k === 'heal' || f.k === 'hot' || (f.k === 'missile' && f.look === 'bolt'));
  let mult = fraction;
  const combo = s.finisher ? Math.max(1, h.res.combo) : 1;
  if (s.finisher) mult *= combo;
  // Execute: more damage on a wounded target.
  for (const f of s.effects) {
    if (f.k !== 'execute') continue;
    const m = monsterOf(sim, target);
    if (m && m.hp <= m.maxHp * f.below) mult *= f.mult;
  }
  const first = s.effects.find((f) => 'school' in f && !!f.school) as { school?: string } | undefined;
  const school = first?.school ?? 'physical';
  const fx = tuned(sim, s);
  for (const f of fx) applyFx(sim, f, { target, mult, combo, spell, school }, events);
  if (Object.keys(h.run.cards).length > 0) {
    const hits = fx.filter((f) => f.k === 'strike' || f.k === 'damage' || f.k === 'dot' || f.k === 'missile' || f.k === 'aoe' || f.k === 'meteor');
    afterSpell(sim, s, target, (t, part) => { for (const f of hits) applyFx(sim, f, { target: t, mult: mult * part, combo, spell, school }, events); }, events);
  }
  if (s.finisher) h.res.combo = 0;
  addGain(sim, s.gain);
  procs(sim, 'cast', events);
}

// ------------------------------------------------------------ casting

function inRange(sim: RaidSim, s: BarSpell, ref: TargetRef | null): boolean {
  if (s.range === 'self') return true;
  const spot = targetSpot(sim, ref);
  if (!spot) return false;
  const h = sim.hero;
  const d = Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r;
  const reach = s.range === 'melee' ? sim.distances.melee : s.range;
  if (d > reach || (s.range === 'melee' && sim.outOfReach(spot))) return false;
  return s.range === 'melee' || hasLineOfSight(sim.grid, h.x, h.y, spot.x, spot.y);
}

function needsTarget(s: BarSpell): boolean {
  return s.range !== 'self';
}

/**
 * Why the spell in a slot can't be used right now (ignoring the target), or
 * null. For the action bar and the bot; the engine checks the same things.
 */
export function spellBlocked(sim: RaidSim, slot: number): string | null {
  const h = sim.hero;
  const s = sim.loadout.bar[slot];
  if (!s) return 'Tom plass.';
  if (h.dead) return 'Du er død.';
  if ((h.cooldowns[slot] ?? 0) > 0) return 'Ikke klar.';
  return spellCard(sim, s, 'gratis') > 0 ? null : cantPay(sim, s);
}

/** Is this spell's target in range and sight? */
export function spellInRange(sim: RaidSim, slot: number, ref: TargetRef | null): boolean {
  const s = sim.loadout.bar[slot];
  return !!s && inRange(sim, s, ref);
}

/** Tries to start the spell in a slot now. Returns true if it started (or was handled). */
function tryStart(sim: RaidSim, slot: number, events: SimEvent[], quiet: boolean, moving: boolean): 'started' | 'later' | 'failed' {
  const h = sim.hero;
  const s = sim.loadout.bar[slot];
  if (!s) return 'failed';
  if (h.dashTicks > 0 || h.charge || h.swapTicks > 0) return 'later';
  if (h.cast || (!s.offGcd && h.gcd > 0)) return 'later';
  const wait = h.cooldowns[slot] ?? 0;
  if (wait > 0) {
    // Almost ready: queue it, just like at the end of the global cooldown.
    if (wait <= ticks(QUEUE_WINDOW)) return 'later';
    if (!quiet) events.push({ type: 'notReady' });
    return 'failed';
  }
  if (s.forms && !s.forms.includes(h.form)) {
    // Druid: abilities of another form shift you into it first.
    const want = s.forms[0]!;
    h.form = want;
    events.push({ type: 'formChanged', form: want });
  }
  let target = h.target;
  if (needsTarget(s)) {
    if (!targetSpot(sim, target)) {
      target = nearestEnemy(sim, s.range === 'melee' ? sim.distances.meleeSeek : (s.range as number));
      if (target) setTarget(sim, target, events);
    }
    if (!target) {
      if (!quiet) events.push({ type: 'noTarget' });
      return 'failed';
    }
    if (!inRange(sim, s, target)) {
      // Too far for the blade: step up to them, and strike when you get there.
      const spot = targetSpot(sim, target);
      if (sim.wow && s.range === 'melee' && spot && (spot.x - h.x) ** 2 + (spot.y - h.y) ** 2 < 15 * 15) {
        if (!moving) h.chase = ticks(2.2);
        h.autoAttack = true;
        return 'later';
      }
      if (!quiet) events.push({ type: 'outOfRange' });
      return 'failed';
    }
  }
  if (spellCard(sim, s, 'gratis') === 0 && cantPay(sim, s)) {
    if (!quiet) events.push({ type: 'noKraft' });
    return 'failed';
  }
  if (spellCard(sim, s, 'gratis') === 0) pay(sim, s);
  if (!s.offGcd) h.gcd = ticks(Math.max(0.75, sim.loadout.gcd / sim.heroAttackSpeed()));
  h.cooldowns[slot] = ticks(s.cooldown * sim.loadout.stats.cooldownMult * (1 - spellCard(sim, s, 'fart')) * Math.max(0.5, 1 - (h.run.mods.cooldown ?? 0)));
  if (needsTarget(s) && target) h.autoAttack = true;
  events.push({ type: 'skill' });
  events.push({ type: 'ability', id: s.id, slot });
  if (s.cast > 0) {
    const total = Math.max(1, ticks((s.cast * (1 - spellCard(sim, s, 'fart'))) / sim.heroAttackSpeed()));
    h.cast = { slot, ticks: total, total, pulsesLeft: s.channel ?? 0, target };
    events.push({ type: 'castStart', slot, id: s.id });
  } else {
    resolve(sim, s, target, events);
  }
  return 'started';
}

function stepCast(sim: RaidSim, moving: boolean, events: SimEvent[]): void {
  const h = sim.hero;
  const c = h.cast;
  if (!c) return;
  const s = sim.loadout.bar[c.slot];
  if (!s) {
    h.cast = null;
    return;
  }
  // (In the big halls you cast on the move, at half pace.)
  if (moving && !s.mobile && !sim.wow) {
    h.cast = null;
    events.push({ type: 'castInterrupted' });
    return;
  }
  c.ticks--;
  if (s.channel && s.channel > 0) {
    // Channels: effects in even pulses across the cast.
    const done = s.channel - Math.ceil((c.ticks / c.total) * s.channel);
    while (s.channel - c.pulsesLeft < done) {
      c.pulsesLeft--;
      if (s.range !== 'self' && !targetSpot(sim, c.target)) break;
      resolve(sim, s, c.target, events);
    }
    if (c.ticks <= 0) {
      h.cast = null;
      events.push({ type: 'castDone', slot: c.slot, id: s.id });
    }
    return;
  }
  if (c.ticks <= 0) {
    h.cast = null;
    if (s.range !== 'self' && !targetSpot(sim, c.target)) return;
    events.push({ type: 'castDone', slot: c.slot, id: s.id });
    resolve(sim, s, c.target, events);
  }
}

// ------------------------------------------------------------ auto-attack

function stepAutoAttack(sim: RaidSim, events: SimEvent[]): void {
  const h = sim.hero;
  if (h.swingTimer > 0) h.swingTimer--;
  if (h.offTimer > 0) h.offTimer--;
  if (!h.autoAttack || h.cast || h.charge || h.dashTicks > 0 || h.sprinting || h.swapTicks > 0) return;
  const spot = targetSpot(sim, h.target);
  if (!spot) return;
  const a = sim.auto;
  const d = Math.sqrt((spot.x - h.x) ** 2 + (spot.y - h.y) ** 2) - spot.r;
  const reach = a.ranged ? a.range : sim.distances.melee;
  if (d > reach || (a.ranged ? !hasLineOfSight(sim.grid, h.x, h.y, spot.x, spot.y) : sim.outOfReach(spot))) {
    // Standing still a few steps off: close the gap.
    if (sim.wow && !a.ranged && d < reach + 4 && h.chase === 0 && !sim.outOfReach(spot)) h.chase = ticks(0.4);
    return;
  }
  const target = h.target!;
  const speed = ticks(a.speed / sim.heroAttackSpeed());
  // Dual wield: the off hand swings on its own timer, half a swing out of step, at half damage.
  if (a.dual && !a.ranged && h.offTimer <= 0 && h.swingTimer > 0) {
    h.offTimer = speed;
    applyFx(sim, { k: 'strike', weapon: 0.5, school: a.school }, { target, mult: 1, combo: 1, spell: false, school: a.school, auto: true }, events);
  }
  if (h.swingTimer > 0) return;
  h.swingTimer = speed;
  if (a.dual && h.offTimer <= 0) h.offTimer = Math.floor(speed / 2);
  if (a.ranged) {
    applyFx(sim, { k: 'missile', speed: a.look === 'bolt' ? 12 : 16, look: a.look ?? 'arrow', school: a.school, then: [{ k: 'strike', weapon: 1, school: a.school }] }, { target, mult: 1, combo: 1, spell: false, school: a.school, auto: true }, events);
  } else {
    applyFx(sim, { k: 'strike', weapon: 1, school: a.school }, { target, mult: 1, combo: 1, spell: false, school: a.school, auto: true }, events);
    if (sim.wow) {
      // The swing goes on through whoever else stands in front.
      let left = 2;
      const fx = spot.x - h.x, fy = spot.y - h.y, fl = Math.sqrt(fx * fx + fy * fy) || 1;
      for (const m of sim.monsters) {
        if (left === 0) break;
        if (m.mode === 'dead' || m.reserve || m.mode === 'dormant' || !m.aware || (target.kind === 'monster' && target.id === m.id)) continue;
        const dx = m.x - h.x, dy = m.y - h.y, q = Math.sqrt(dx * dx + dy * dy) || 1;
        if (q - sim.defs[m.type].radius > sim.distances.melee || (dx * fx + dy * fy) / (q * fl) < 0.35 || sim.outOfReach(m)) continue;
        applyFx(sim, { k: 'strike', weapon: 0.35, school: a.school }, { target: { kind: 'monster', id: m.id }, mult: 1, combo: 1, spell: false, school: a.school, auto: true }, events);
        left--;
      }
      sim.smash(h.x + (fx / fl) * 1.5, h.y + (fy / fl) * 1.5, 1.3, h.z, events);
    }
  }
  // Rage from hitting.
  if (activeResource(sim) === 'rage') h.res.rage = Math.min(100, h.res.rage + 9 * a.speed);
  procs(sim, 'auto', events);
}

// ------------------------------------------------------------ the tick

export function stepCombat(sim: RaidSim, input: TickInput, moving: boolean, events: SimEvent[]): void {
  const h = sim.hero;
  regen(sim);
  if (h.gcd > 0) h.gcd--;
  for (let i = 0; i < h.cooldowns.length; i++) if ((h.cooldowns[i] ?? 0) > 0) h.cooldowns[i]!--;
  if (h.absorbTicks > 0 && --h.absorbTicks === 0) h.absorb = 0;
  if (h.buffs.length > 0) {
    for (const b of h.buffs) b.ticks--;
    h.buffs = h.buffs.filter((b) => b.ticks > 0);
  }
  for (const hot of h.hots) {
    if (--hot.next > 0) continue;
    hot.next = hot.every;
    hot.left--;
    const amount = Math.min(h.maxHp - h.hp, hot.perTick);
    if (amount > 0) h.hp += amount;
  }
  h.hots = h.hots.filter((x) => x.left > 0);
  if (h.swapTicks > 0 && --h.swapTicks === 0) finishSwap(sim, events);
  stepRun(sim, input.ability, events);
  if (h.dead) return;

  // Target from the input.
  const t = decodeTarget(sim, input.target);
  if (t !== undefined) {
    setTarget(sim, t, events);
    h.picked = ticks(t ? 2.5 : 1.5);
  }
  if (sim.wow) assist(sim, moving, events);
  if (h.target && !targetSpot(sim, h.target)) {
    h.target = null;
    h.autoAttack = false;
    events.push({ type: 'targetChanged' });
  }
  // "Attack": start auto-attacking (picks the nearest enemy if nothing is selected).
  if (input.attack) {
    if (!h.target) {
      const near = nearestEnemy(sim, Math.max(sim.auto.range, sim.distances.meleeSeek));
      if (near) setTarget(sim, near, events);
    }
    if (h.target) {
      h.autoAttack = true;
      const spot = targetSpot(sim, h.target);
      if (sim.wow && spot && !sim.auto.ranged && !moving && (spot.x - h.x) ** 2 + (spot.y - h.y) ** 2 < 15 * 15) h.chase = ticks(2.2);
    } else if (sim.wow && h.swingTimer === 0) {
      // Nobody there: the blow falls on what is.
      h.swingTimer = ticks(0.45);
      events.push({ type: 'swungAir' });
      sim.smash(h.x + h.fx * 1.4, h.y + h.fy * 1.4, 1.5, h.z, events);
    }
  }
  // Face the target (strafing like in WoW).
  // On the move you look where you run, so kiting feels right; the shot still goes to the target.
  const spot = targetSpot(sim, h.target);
  if (spot && !h.charge && !(sim.wow && moving)) {
    const dx = spot.x - h.x;
    const dy = spot.y - h.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-4) {
      h.fx = dx / d;
      h.fy = dy / d;
    }
  }

  // Charge in progress.
  if (h.charge) {
    const c = h.charge;
    // A charge goes over low things in the way.
    const z = h.z;
    h.z += 1.1;
    moveBody(sim.grid, h, c.stepX, c.stepY, HERO_RADIUS);
    h.z = z;
    if (--c.ticks <= 0) {
      h.charge = null;
      const m = monsterOf(sim, h.target);
      if (m && c.stun > 0) control(m, { stun: c.stun });
      events.push({ type: 'slam', x: h.x, y: h.y, radius: 1 });
    }
  }

  stepCast(sim, moving, events);

  // Ability pressed: start now, or queue it if the GCD/cast is nearly done.
  const pressed = input.ability > 10 ? -1 : input.ability > 0 ? input.ability - 1 : input.skill ? 0 : -1;
  if (pressed >= 0 && h.swapTicks === 0) {
    const r = tryStart(sim, pressed, events, false, moving);
    if (r === 'later') {
      const left = Math.max(h.gcd, h.cast ? h.cast.ticks : 0, h.cooldowns[pressed] ?? 0);
      if (left <= ticks(QUEUE_WINDOW)) {
        h.queued = pressed;
        h.queuedTicks = Math.max(ticks(QUEUE_WINDOW) + 2, h.chase);
      }
    }
  }
  if (h.queued >= 0) {
    if (--h.queuedTicks <= 0) h.queued = -1;
    else if (tryStart(sim, h.queued, events, true, moving) !== 'later') h.queued = -1;
  }

  stepAutoAttack(sim, events);
}

/** Damage over time on monsters; called once per tick. */
export function stepDots(sim: RaidSim, events: SimEvent[]): void {
  for (const m of sim.monsters) {
    if (m.dots.length === 0) continue;
    if (m.mode === 'dead') {
      m.dots = [];
      continue;
    }
    for (const d of m.dots) {
      if (--d.next > 0) continue;
      d.next = d.every;
      d.left--;
      sim.withHero(d.owner ?? 0, () => {
        const dealt = sim.heroDamageMonster(m, d.perTick, m.x, m.y, events, false, true);
        events.push({ type: 'spellHit', id: m.id, school: d.school, amount: dealt, crit: false });
        sim.hero.lastCombatTick = sim.tick;
      }, events);
      if (m.hp <= 0) break;
    }
    m.dots = m.dots.filter((d) => d.left > 0);
  }
}

// ------------------------------------------------------------ allies

export function stepAllies(sim: RaidSim, events: SimEvent[]): void {
  if (sim.allies.length === 0) return;
  const keep = [];
  for (const a of sim.allies) {
    if (a.ticksLeft > 0 && --a.ticksLeft === 0) continue;
    const owner = sim.heroes[a.owner];
    if ((!owner || owner.dead) && a.def.kind === 'totem') continue;
    keep.push(a);
    sim.withHero(a.owner, () => stepAlly(sim, a, events), events);
  }
  sim.allies = keep;
}

/** One pet, guardian or totem, acting for its owner. */
function stepAlly(sim: RaidSim, a: AllyState, events: SimEvent[]): void {
  const h = sim.hero;
  const d = a.def;
  if (d.kind === 'totem') {
    if (d.pulse && --a.pulseTimer <= 0) {
      a.pulseTimer = ticks(d.pulse.every);
      const pl = d.pulse;
      if (pl.damage || pl.slowSeconds) {
        for (const m of monstersNear(sim, a.x, a.y, pl.radius)) {
          if (pl.damage) heroHit(sim, { kind: 'monster', id: m.id }, pl.damage, d.school, true, events, { noCrit: true, fromX: a.x, fromY: a.y });
          if (pl.slowSeconds && m.mode !== 'dead') control(m, { slow: pl.slowSeconds });
        }
        events.push({ type: 'nova', x: a.x, y: a.y, radius: pl.radius, frost: d.school === 'frost' });
      }
      // Healing totems heal the whole group standing near them.
      if (pl.healFraction) {
        for (const t of sim.heroes) {
          if (t.dead || (t.x - a.x) ** 2 + (t.y - a.y) ** 2 > pl.radius * pl.radius) continue;
          const amount = Math.min(t.maxHp - t.hp, t.maxHp * pl.healFraction);
          if (amount > 0) {
            t.hp += amount;
            sim.healThreat(a.owner, amount);
            events.push({ type: 'heroHeal', amount: Math.round(amount), target: t.id });
          }
        }
      }
    }
    return;
  }
  // Pets and guardians: attack the hero's target (or the nearest monster attacking the hero), else follow.
  let ref: TargetRef | null = h.target && targetSpot(sim, h.target) ? h.target : null;
  if (!ref) {
    let best = Infinity;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.reserve || !m.aware) continue;
      const dd = (m.x - a.x) ** 2 + (m.y - a.y) ** 2;
      if (dd < best && dd < (sim.wow ? 900 : 64)) {
        best = dd;
        ref = { kind: 'monster', id: m.id };
      }
    }
  }
  const spot = targetSpot(sim, ref);
  const step = d.speed * TICK_SECONDS;
  if (spot) {
    const dx = spot.x - a.x;
    const dy = spot.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy) - spot.r;
    if (dist > d.range) moveBody(sim.grid, a, (dx / (dist + spot.r)) * step, (dy / (dist + spot.r)) * step, 0.3);
    if (a.attackTimer > 0) a.attackTimer--;
    if (dist <= d.range + 0.1 && a.attackTimer <= 0 && ref) {
      a.attackTimer = ticks(d.attackEvery);
      heroHit(sim, ref, d.damage, d.school, d.school !== 'physical', events, { noCrit: true, fromX: a.x, fromY: a.y });
    }
  } else {
    const dx = h.x - a.x;
    const dy = h.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > sim.distances.petFollow) moveBody(sim.grid, a, (dx / dist) * step, (dy / dist) * step, 0.3);
    if (dist > sim.distances.petLeash) {
      a.x = h.x;
      a.y = h.y;
    }
  }
}

// ------------------------------------------------------------ dual spec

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
  h.cast = null;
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
  h.cooldowns = lo.bar.map(() => 0);
  h.form = 'caster';
  h.res.mana = Math.min(h.res.mana, manaMax(sim));
  h.buffs = [];
  sim.allies = [];
  events.push({ type: 'swapped', classId: lo.classId });
}

/** Meteors and similar falling. */
export function stepStrikes(sim: RaidSim, events: SimEvent[]): void {
  if (sim.strikes.length === 0) return;
  const keep = [];
  for (const s of sim.strikes) {
    if (--s.ticks > 0) {
      keep.push(s);
      continue;
    }
    if (!s.quiet) events.push({ type: 'explosion', x: s.x, y: s.y, radius: s.radius });
    if (s.hostile) {
      for (const h of sim.heroes) {
        if (h.dead || (h.x - s.x) ** 2 + (h.y - s.y) ** 2 > (s.radius + 0.3) ** 2) continue;
        sim.withHero(h.id, () => sim.damageHero(s.damage, 'blast', events), events);
      }
      continue;
    }
    sim.withHero(s.owner, () => {
      for (const m of monstersNear(sim, s.x, s.y, s.radius)) sim.heroDamageMonster(m, s.damage, s.x, s.y, events, false, true);
    });
    for (const t of sim.traps) {
      if (!targetableTrap(t)) continue;
      if ((t.tx + 0.5 - s.x) ** 2 + (t.ty + 0.5 - s.y) ** 2 <= (s.radius + 0.45) ** 2) sim.damageTrap(t, s.damage, events);
    }
  }
  sim.strikes = keep;
}

export function newResources(sim: { loadout: { stats: { kraftMax: number } } }): HeroState['res'] {
  return { rage: 0, energy: 100, mana: sim.loadout.stats.kraftMax, focus: 100, runic: 0, runes: [0, 0, 0, 0, 0, 0], combo: 0, shards: 1 };
}

export type { Form };
