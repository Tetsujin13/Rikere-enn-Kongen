// World of Warcraft distances (1 tile = 1 m, about 1 yard).
//
// The first castles were drawn small: heroes walked 4.5 m/s and shot 10 m.
// Castles marked `scale: 'wow'` use WoW's own numbers instead, measured from
// the dungeon videos: 7 m/s running, melee from about 4 m, spells to 30 m,
// monsters that notice you at about 16 m. Timing and damage stay the same.
//
// Everything is a pure conversion of the existing content, done once when the
// raid starts, so a replay on the server gives the same result.

import type { BarSpell, CombatLoadout } from './combat/loadout';
import type { Fx } from './combat/types';
import { DASH, ELITE, HURT_INVULNERABLE, MONSTERS, type BossPattern, type MonsterBehaviour, type MonsterDef } from './content';
import type { MonsterId } from './types';

/** The distances the simulation itself uses (everything else is in the content). */
export interface Distances {
  /** Melee reach, from the hero's centre to the target's edge. */
  melee: number;
  /** How far a melee ability looks for a target when none is selected. */
  meleeSeek: number;
  /** Other enemies this close to the target are hit by a cleave. */
  cleave: number;
  dash: number;
  dashSeconds: number;
  /** Metres per tick while charging at a target. */
  chargeStep: number;
  /** An elite's ground slam. */
  eliteSlam: number;
  /** Pets keep this close, and jump to their owner beyond `petLeash`. */
  petFollow: number;
  petLeash: number;
  /** Nobody recovers with enemies this close. */
  calm: number;
  /** Seconds after a hit when other hits miss (0: every monster in a swarm hurts, so kite them). */
  hurtGrace: number;
}

export const OLD_DISTANCES: Distances = { melee: 1.25, meleeSeek: 2.5, cleave: 1.6, dash: DASH.distance, dashSeconds: DASH.duration, chargeStep: 0.6, eliteSlam: ELITE.slamRadius, petFollow: 1.6, petLeash: 12, calm: 10, hurtGrace: HURT_INVULNERABLE };
export const WOW_DISTANCES: Distances = { melee: 3.6, meleeSeek: 8, cleave: 5, dash: 5.8, dashSeconds: 0.55, chargeStep: 1.3, eliteSlam: 6, petFollow: 2.6, petLeash: 40, calm: 30, hurtGrace: 0 };

/** Old running speed → 7 m/s. */
const SPEED = 7 / 4.5;
const RANGE = 3;
const RADIUS = 3;

const round = (v: number) => Math.round(v * 100) / 100;

function scaleFx(fx: Fx): Fx {
  switch (fx.k) {
    case 'aoe':
      return { ...fx, radius: Math.min(10, round(fx.radius * RADIUS)), ...(fx.knock ? { knock: fx.knock * 2 } : {}) };
    case 'missile':
      return { ...fx, speed: round(fx.speed * 1.8), then: fx.then.map(scaleFx) };
    case 'meteor':
      return { ...fx, radius: Math.min(10, round(fx.radius * RADIUS)) };
    case 'blink':
      return { ...fx, distance: Math.max(-16, Math.min(20, fx.distance * 4)) };
    case 'summon':
      return {
        ...fx,
        ally: {
          ...fx.ally,
          speed: round(fx.ally.speed * 1.8),
          range: round(fx.ally.range * 2.5),
          ...(fx.ally.pulse ? { pulse: { ...fx.ally.pulse, radius: Math.min(12, round(fx.ally.pulse.radius * RADIUS)) } } : {}),
        },
      };
    default:
      return fx;
  }
}

const scaleRange = (r: BarSpell['range']): BarSpell['range'] => (typeof r === 'number' ? Math.min(30, round(r * RANGE)) : r);
const scaleAuto = (a: CombatLoadout['auto']): CombatLoadout['auto'] => ({ ...a, range: a.ranged ? Math.min(30, round(a.range * RANGE)) : WOW_DISTANCES.melee });

export function wowLoadout(lo: CombatLoadout): CombatLoadout {
  // Whoever has to stand in the middle of the pack is built for it.
  const close = !lo.auto.ranged && !lo.formAuto;
  return {
    ...lo,
    stats: { ...lo.stats, speed: round(lo.stats.speed * SPEED), ...(close ? { maxHp: Math.round(lo.stats.maxHp * 1.22), armor: Math.min(0.7, lo.stats.armor + 0.17), lifesteal: lo.stats.lifesteal + 0.025 } : {}) },
    gcd: round(lo.gcd * 0.8),
    auto: scaleAuto(lo.auto),
    ...(lo.formAuto ? { formAuto: Object.fromEntries(Object.entries(lo.formAuto).map(([k, a]) => [k, scaleAuto(a!)])) } : {}),
    bar: lo.bar.map((s) => ({ ...s, range: scaleRange(s.range), effects: s.effects.map(scaleFx) })),
    procs: lo.procs.map((p) => ({ ...p, effect: scaleFx(p.effect) })),
  };
}

/**
 * Running speeds. Heroes run at 7: most monsters are a little slower, so you
 * can pull away, but you only win real time by slowing or rooting them. The
 * bomb beetle is faster than you: kill it or dodge it.
 */
const SPEEDS: Record<MonsterId, number> = {
  snotling: 6.2,
  skeleton_archer: 5.2,
  troll: 5.4,
  shaman: 5.2,
  bomb_beetle: 7.6,
  shield_guard: 5.6,
  fire_imp: 5.4,
  mimic: 6,
  troll_chieftain: 5.8,
  snot_king: 5.8,
  fire_witch: 5.6,
};

/** A special comes back after this many seconds at the earliest (bossLogic also keeps a pause between any two). */
const LONG_COOLDOWN = 15;

function scaleBehaviour(b: MonsterBehaviour): MonsterBehaviour {
  switch (b.kind) {
    case 'melee':
    case 'guard':
      return { ...b, attackRange: 1.7, knockback: b.knockback * 2.5 };
    case 'mimic':
      return { ...b, attackRange: 1.7, revealRange: 4, knockback: b.knockback * 2.5 };
    // Casters stand and shoot, as in WoW: break their line of sight to bring them to you.
    case 'archer':
      return { ...b, range: 26, keepDistance: 0, fleeDistance: 0, projectileSpeed: 20 };
    case 'lobber':
      return { ...b, range: 26, keepDistance: 0, projectileSpeed: 14, blastRadius: 3.5 };
    case 'healer':
      return { ...b, keepDistance: 6, healRadius: 12 };
    case 'bomber':
      return { ...b, triggerRange: 0.9, fuse: 0.7, blastRadius: 4.5 };
    case 'boss':
      return { ...b, keepDistance: b.keepDistance * 2.8, patterns: b.patterns.map(scalePattern).map(patternDamage).map((p) => ({ ...p, cooldown: Math.max(p.cooldown, LONG_COOLDOWN) })) };
  }
}

function scalePattern(p: BossPattern): BossPattern {
  switch (p.kind) {
    case 'slam':
      // A bigger blow to run out of: the warning lasts long enough to see it, react and get clear.
      return { ...p, maxGap: 1.9, radius: round(p.radius * 2.1), windup: Math.max(p.windup, 1.2), cooldown: Math.max(p.cooldown, 3.6), knockback: p.knockback * 2 };
    case 'quake':
      return { ...p, maxDistance: p.maxDistance * 2.4, windup: Math.max(p.windup, 1.8), radius: round(p.radius * 2.6), knockback: p.knockback * 2.5 };
    case 'charge':
      return { ...p, minDistance: 9, maxDistance: 28, distance: 24, speed: 22, windup: Math.max(p.windup, 1.1), knockback: p.knockback * 2.5 };
    case 'spray':
      return { ...p, maxDistance: 18, range: 22, speed: 15 };
    case 'volley':
      return { ...p, maxDistance: 28, spread: p.spread * 2.8, blastRadius: 3.6, speed: 14 };
    case 'blink':
      return { ...p, maxDistance: 6, distance: 18 };
    case 'summon':
      return p;
  }
}

/** Room to kite makes fights easier: monsters live longer and hit harder to match. */
const TOUGH = { hp: 1.5, damage: 1.4 };
const patternDamage = (p: BossPattern): BossPattern => ('damage' in p ? { ...p, damage: Math.round(p.damage * TOUGH.damage) } : p);

let table: Record<MonsterId, MonsterDef> | null = null;

/** Every monster with WoW distances and speeds. */
export function wowMonsters(): Record<MonsterId, MonsterDef> {
  table ??= Object.fromEntries(
    (Object.entries(MONSTERS) as [MonsterId, MonsterDef][]).map(([id, d]) => [id, { ...d, maxHp: Math.round(d.maxHp * TOUGH.hp * (d.boss ? 1.35 : 1)), damage: Math.round(d.damage * TOUGH.damage), speed: SPEEDS[id], aggroRange: id === 'mimic' ? 4 : d.boss ? 18 : 16, callRange: id === 'mimic' ? 0 : 8, behaviour: scaleBehaviour(d.behaviour) }]),
  ) as Record<MonsterId, MonsterDef>;
  return table;
}
