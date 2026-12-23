// Growing during a run: experience, the card hand, and the powers that fire by
// themselves. All of it follows from the seed and the inputs.

import type { BarSpell } from '../combat/loadout';
import type { Fx } from '../combat/types';
import { scaleFx } from '../combat/loadout';
import { addMods, type StatMods } from '../hero/stats';
import { autoRank, AUTOS, cardOf, drawCards, KILL_XP, liftMods, PER_GLOW, runXpFor, spellRanks, type AutoId } from '../run/cards';
import { ticks } from '../rules';
import { applyFx, heroHit } from './combat';
import { hasLineOfSight } from './geometry';
import type { RaidSim } from './raidSim';
import type { HeroState, MonsterState, SimEvent, TargetRef } from './state';

export interface RunState {
  /** Starts at 0 in every run (shown as 1). */
  level: number;
  xp: number;
  /** Hands still to be picked. */
  waiting: number;
  /** The cards on the table (null: nothing to pick). */
  hand: string[] | null;
  /** Fresh hands you may still ask for. */
  redraws: number;
  /** How many hands have been dealt (the draw depends on it). */
  dealt: number;
  cards: Record<string, number>;
  mods: StatMods;
  /** Counts down per power. */
  timers: Record<string, number>;
  /** Knives: when each monster may be cut again. */
  cuts: Record<number, number>;
  trailX: number;
  trailY: number;
}
export const newRun = (x: number, y: number): RunState => ({ level: 0, xp: 0, waiting: 0, hand: null, redraws: 2, dealt: 0, cards: {}, mods: {}, timers: {}, cuts: {}, trailX: x, trailY: y });

/** Input `ability` values that answer the hand: 11, 12, 13 (14) pick, 15 asks for a new one. */
export const PICK = 11;
export const REDRAW = 15;

function deal(sim: RaidSim, h: HeroState): void {
  const r = h.run;
  const lo = h.loadouts[h.spec]!;
  r.hand = drawCards(r.cards, lo.bar, lo.classId, sim.seed, `${h.id}:${r.dealt++}`);
  if (r.hand.length === 0) {
    r.hand = null;
    r.waiting = 0;
  }
}

/** Everyone in the run learns from every kill. */
export function gainRunXp(sim: RaidSim, m: MonsterState, events: SimEvent[]): void {
  if (!sim.wow) return;
  const kind = sim.defs[m.type].behaviour.kind;
  const big = sim.defs[m.type].maxHp >= 60;
  const xp = m.boss ? KILL_XP.boss : (big ? KILL_XP.big : kind === 'guard' || kind === 'archer' || kind === 'healer' ? KILL_XP.mid : KILL_XP.small) * (m.elite ? KILL_XP.elite : 1);
  for (const h of sim.heroes) {
    const r = h.run;
    r.xp += xp;
    while (r.xp >= runXpFor(r.level)) {
      r.xp -= runXpFor(r.level);
      r.level++;
      r.waiting++;
      events.push({ type: 'runLevel', level: r.level, hero: h.id });
    }
  }
}

/** A bonus chest holds a hand of cards too. */
export function gainHand(sim: RaidSim): void {
  if (sim.wow) sim.hero.run.waiting++;
}

function pick(sim: RaidSim, i: number, events: SimEvent[]): void {
  const h = sim.hero, r = h.run;
  const id = r.hand?.[i];
  if (!id || !cardOf(id, r.cards, sim.loadout.bar)) return;
  r.cards[id] = (r.cards[id] ?? 0) + 1;
  r.hand = null;
  r.waiting--;
  const before = r.mods.health ?? 0;
  r.mods = addMods(liftMods(r.cards), PER_GLOW, r.level);
  const more = (r.mods.health ?? 0) - before;
  if (more > 0) {
    const add = Math.round(sim.loadout.stats.maxHp * more);
    h.maxHp += add;
    if (!h.dead) h.hp += add;
  }
  events.push({ type: 'cardPicked', id });
}

/** How a spell's effects look with this run's cards on it. */
export function tuned(sim: RaidSim, s: BarSpell): Fx[] {
  const c = sim.hero.run.cards;
  const kraft = c[`s:${s.id}:kraft`] ?? 0, bredde = c[`s:${s.id}:bredde`] ?? 0;
  if (kraft === 0 && bredde === 0) return s.effects;
  let fx = kraft > 0 ? scaleFx(s.effects, 1 + 0.5 * kraft, true) : s.effects;
  if (kraft > 0) fx = fx.map((f) => (f.k === 'heal' || f.k === 'hot' || f.k === 'absorb' ? { ...f, fraction: f.fraction * (1 + 0.5 * kraft) } : f));
  if (bredde > 0) {
    const wide = (list: Fx[]): Fx[] => list.map((f) => (f.k === 'aoe' || f.k === 'meteor' ? { ...f, radius: f.radius * (1 + 0.4 * bredde) } : f.k === 'missile' ? { ...f, then: wide(f.then) } : f));
    fx = wide(fx);
  }
  return fx;
}
export const spellCard = (sim: RaidSim, s: BarSpell, tweak: string): number => sim.hero.run.cards[`s:${s.id}:${tweak}`] ?? 0;

/** What happens on top of a spell: more targets, a repeat, and the master's bang. */
export function afterSpell(sim: RaidSim, s: BarSpell, target: TargetRef | null, again: (t: TargetRef | null, fraction: number) => void, events: SimEvent[]): void {
  const spread = spellCard(sim, s, 'spredning');
  if (spread > 0 && target?.kind === 'monster') {
    const m = sim.monsters[target.id];
    if (m) for (const o of awake(sim, m.x, m.y, 8).filter((q) => q.id !== m.id).slice(0, spread * 2)) again({ kind: 'monster', id: o.id }, 0.6);
  }
  const echo = spellCard(sim, s, 'ekko');
  if (echo > 0 && sim.rng.next() < 0.35 * echo) {
    again(target, 0.7);
    events.push({ type: 'echo' });
  }
  if (spellCard(sim, s, 'mester') > 0) {
    const m = target?.kind === 'monster' ? sim.monsters[target.id] : null;
    const h = sim.hero;
    burst(sim, m?.x ?? h.x, m?.y ?? h.y, 4, power(sim) * 1.1, schoolOf(s), events, false);
  }
  void spellRanks;
}
const schoolOf = (s: BarSpell): string => (s.effects.flatMap((f) => (f.k === 'missile' ? [f, ...f.then] : [f])).find((f) => 'school' in f && !!f.school) as { school?: string } | undefined)?.school ?? 'physical';

/** Enemies that are already in the fight: powers never wake a sleeping group. */
function awake(sim: RaidSim, x: number, y: number, r: number): MonsterState[] {
  const out: [number, MonsterState][] = [];
  for (const m of sim.monsters) {
    if (m.mode === 'dead' || m.reserve || !m.aware || (m.boss && !sim.bossPulled && sim.map.bossRoom >= 0)) continue;
    const d = Math.sqrt((m.x - x) ** 2 + (m.y - y) ** 2) - sim.defs[m.type].radius;
    if (d <= r && hasLineOfSight(sim.grid, x, y, m.x, m.y)) out.push([d, m]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).map((e) => e[1]);
}

/** A power's strength follows the hero's own weapon. */
const power = (sim: RaidSim): number => sim.auto.damage;

function burst(sim: RaidSim, x: number, y: number, radius: number, amount: number, school: string, events: SimEvent[], show = true, fx?: { slow?: number; root?: number; stun?: number }): void {
  if (show) events.push({ type: 'pulse', x, y, radius, school });
  for (const m of awake(sim, x, y, radius)) {
    heroHit(sim, { kind: 'monster', id: m.id }, amount, school, true, events, { fromX: x, fromY: y });
    if (m.mode === 'dead' || !fx) continue;
    if (fx.slow) m.slowTicks = Math.max(m.slowTicks, ticks(m.boss ? fx.slow / 2 : fx.slow));
    if (!m.boss && fx.root) m.rootTicks = Math.max(m.rootTicks, ticks(fx.root));
    if (!m.boss && fx.stun) m.stunTicks = Math.max(m.stunTicks, ticks(m.elite ? fx.stun / 2 : fx.stun));
  }
}

/** Where the knives are right now: the simulation and the screen agree. */
export function knives(h: HeroState, tick: number): { x: number; y: number; r: number }[] {
  const n = autoRank(h.run.cards['a:kniver'] ?? 0);
  if (n === 0) return [];
  const evo = (h.run.cards['e:kniver'] ?? 0) > 0;
  const out: { x: number; y: number; r: number }[] = [];
  const ring = (count: number, radius: number, spin: number) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283185307179586 + tick * spin;
      out.push({ x: h.x + Math.cos(a) * radius, y: h.y + Math.sin(a) * radius, r: radius });
    }
  };
  ring(n + 1, 2.7, 0.17);
  if (evo) ring(n + 3, 4.6, -0.13);
  return out;
}

function fire(sim: RaidSim, id: AutoId, rank: number, evo: boolean, events: SimEvent[]): number {
  const h = sim.hero;
  const P = power(sim) * (evo ? 1.35 : 1);
  switch (id) {
    case 'lyn': {
      const near = awake(sim, h.x, h.y, 15);
      if (near.length === 0) return 0.4;
      for (let b = 0; b < (evo ? 3 : 1); b++) {
        let at: MonsterState | undefined = near[b % near.length];
        const line: [number, number][] = [[h.x, h.y]];
        const hit = new Set<number>();
        for (let i = 0; i <= rank && at; i++) {
          hit.add(at.id);
          line.push([at.x, at.y]);
          heroHit(sim, { kind: 'monster', id: at.id }, P * 0.95 * 0.9 ** i, 'nature', true, events);
          const from: MonsterState = at;
          at = awake(sim, from.x, from.y, 8).find((m) => !hit.has(m.id));
        }
        events.push({ type: 'chain', line });
      }
      return 3.2;
    }
    case 'frostpuls': {
      if (awake(sim, h.x, h.y, 6).length === 0) return 0.4;
      burst(sim, h.x, h.y, 5 + rank * 0.4, P * (0.6 + 0.18 * rank), 'frost', events, true, evo ? { root: 1.6, slow: 4 } : { slow: 2 + rank * 0.3 });
      return 5;
    }
    case 'ildregn': {
      const near = awake(sim, h.x, h.y, 16);
      if (near.length === 0) return 0.4;
      const n = (1 + Math.floor(rank / 2)) * (evo ? 2 : 1), radius = evo ? 3.6 : 2.3;
      for (let i = 0; i < n; i++) {
        const m = near[Math.floor(sim.rng.next() * near.length)]!;
        const total = ticks(0.8 + i * 0.2);
        sim.strikes.push({ owner: sim.active, x: m.x, y: m.y, radius, damage: P * (1.1 + 0.22 * rank) * sim.powerMult(true), ticks: total, total });
        events.push({ type: 'strikeIncoming', x: m.x, y: m.y, radius, delay: total / 20 });
      }
      return 4.5;
    }
    case 'aander': {
      const near = awake(sim, h.x, h.y, 18);
      if (near.length === 0) return 0.4;
      for (let i = 0; i <= rank; i++) {
        const m = near[i % near.length]!;
        applyFx(sim, { k: 'missile', speed: 11 + (i % 3), look: 'bolt', school: 'shadow', then: [{ k: 'damage', amount: P * (0.62 + 0.06 * rank), school: 'shadow' }] }, { target: { kind: 'monster', id: m.id }, mult: 1, combo: 1, spell: true, school: 'shadow' }, events);
      }
      return evo ? 1.7 : 3.4;
    }
    case 'torner': {
      // Only the final form fires on its own; the rest answers blows (see thorns()).
      if (!evo || awake(sim, h.x, h.y, 5).length === 0) return 0.5;
      burst(sim, h.x, h.y, 5, P * (0.5 + 0.12 * rank), 'nature', events);
      return 2;
    }
    case 'lysbronn': {
      const near = awake(sim, h.x, h.y, 7);
      if (near.length === 0 && h.hp >= h.maxHp) return 0.5;
      const heal = Math.min(h.maxHp - h.hp, Math.round(h.maxHp * (0.02 + 0.008 * rank) * (evo ? 2 : 1)));
      if (heal > 0) {
        h.hp += heal;
        events.push({ type: 'heroHeal', amount: heal, target: h.id });
      }
      burst(sim, h.x, h.y, evo ? 8 : 4.5, P * (0.45 + 0.12 * rank) * (evo ? 1.5 : 1), 'holy', events);
      return 5;
    }
    case 'glodspor': {
      const r = h.run;
      if ((h.x - r.trailX) ** 2 + (h.y - r.trailY) ** 2 < 1.6 * 1.6) return 0.05;
      const fighting = awake(sim, h.x, h.y, 16).length > 0;
      if (fighting) {
        const radius = evo ? 2.4 : 1.3;
        for (const d of [0.4, 1.2, 2]) {
          const total = ticks(d);
          sim.strikes.push({ owner: sim.active, x: r.trailX, y: r.trailY, radius, damage: P * (0.3 + 0.09 * rank) * sim.powerMult(true), ticks: total, total, quiet: true });
        }
        events.push({ type: 'ember', x: r.trailX, y: r.trailY, radius });
      }
      r.trailX = h.x;
      r.trailY = h.y;
      return 0.05;
    }
    case 'giftsky': {
      const radius = evo ? 8 : 4 + rank * 0.25;
      const near = awake(sim, h.x, h.y, radius);
      if (near.length === 0) return 0.4;
      for (const m of near) heroHit(sim, { kind: 'monster', id: m.id }, P * (0.16 + 0.05 * rank), 'nature', true, events, { noCrit: true });
      events.push({ type: 'cloud', x: h.x, y: h.y, radius });
      return 1;
    }
    case 'hammer': {
      const near = awake(sim, h.x, h.y, 9);
      if (near.length === 0) return 0.4;
      const at = near[0]!;
      const a = Math.atan2(at.y - h.y, at.x - h.x), d = Math.min(6, Math.sqrt((at.x - h.x) ** 2 + (at.y - h.y) ** 2));
      for (const o of evo ? [-0.75, 0, 0.75] : [0]) {
        const x = h.x + Math.cos(a + o) * d, y = h.y + Math.sin(a + o) * d;
        events.push({ type: 'hammer', x, y });
        burst(sim, x, y, 3.4, P * (0.8 + 0.22 * rank), 'holy', events, true, { stun: 0.5 + 0.12 * rank });
      }
      return 6;
    }
    case 'kniver': {
      const r = h.run;
      const blades = knives(h, sim.tick);
      for (const m of sim.monsters) {
        if (m.mode === 'dead' || m.reserve || !m.aware || (r.cuts[m.id] ?? 0) > sim.tick) continue;
        const reach = sim.defs[m.type].radius + 0.45;
        if (!blades.some((b) => (m.x - b.x) ** 2 + (m.y - b.y) ** 2 <= reach * reach)) continue;
        if (m.boss && !sim.bossPulled && sim.map.bossRoom >= 0) continue;
        r.cuts[m.id] = sim.tick + ticks(0.55);
        heroHit(sim, { kind: 'monster', id: m.id }, P * (0.34 + 0.05 * rank), 'physical', false, events);
      }
      return 0;
    }
  }
}

/** Being hit with thorns on. */
export function thorns(sim: RaidSim, events: SimEvent[]): void {
  const h = sim.hero, rank = autoRank(h.run.cards['a:torner'] ?? 0);
  if (rank === 0 || h.dead || (h.run.timers.hurt ?? 0) > sim.tick) return;
  h.run.timers.hurt = sim.tick + ticks(0.4);
  burst(sim, h.x, h.y, 3.2, power(sim) * (0.45 + 0.16 * rank), 'nature', events);
}

/** One tick for the active hero. */
export function stepRun(sim: RaidSim, ability: number, events: SimEvent[]): void {
  const h = sim.hero, r = h.run;
  if (!sim.wow) return;
  if (r.waiting > 0 && !r.hand) deal(sim, h);
  if (r.hand) {
    if (ability >= PICK && ability < REDRAW) pick(sim, ability - PICK, events);
    else if (ability === REDRAW && r.redraws > 0) {
      r.redraws--;
      deal(sim, h);
    }
  }
  if (h.dead) return;
  for (const id of Object.keys(AUTOS) as AutoId[]) {
    const rank = autoRank(r.cards[`a:${id}`] ?? 0);
    if (rank === 0) continue;
    const left = (r.timers[id] ?? ticks(0.6)) - 1;
    r.timers[id] = left;
    if (left > 0) continue;
    r.timers[id] = Math.max(1, ticks(fire(sim, id, rank, (r.cards[`e:${id}`] ?? 0) > 0, events)));
  }
}
