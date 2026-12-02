// The WoW attack table. One roll decides how a blow lands:
//   melee:  miss → dodge → parry → glancing → block → crit → hit
//   spells: miss, then a separate crit roll (spells can't be dodged or parried)
// Dodge, parry and block only work from the front: hit them from behind
// (a rogue's dream) and only misses and crits are left.
// Level differences matter as in WoW: higher-level enemies are missed more
// often, and your auto-attacks glance off them.

import type { Rng } from '../rng';
import type { ClassId, MonsterId } from '../types';

export type Outcome = 'hit' | 'crit' | 'miss' | 'dodge' | 'parry' | 'glancing' | 'block';

export interface Defense {
  dodge: number;
  parry: number;
  block: number;
}

export interface Roll {
  attackerLevel: number;
  defenderLevel: number;
  /** Spells use the spell table. */
  spell: boolean;
  /** Plain auto-attacks can glance. */
  auto: boolean;
  /** Attacker stands behind the defender. */
  behind: boolean;
  defense: Defense;
  crit: number;
}

/** Share of damage a block stops, and glancing blows' damage. */
export const BLOCK_REDUCTION = 0.4;
export const GLANCING_DAMAGE = 0.7;

export function missChance(r: Pick<Roll, 'attackerLevel' | 'defenderLevel' | 'spell'>): number {
  const diff = r.defenderLevel - r.attackerLevel;
  const base = r.spell ? 0.04 : 0.05;
  // Each level above you: +1 % (spells +2 % from the third level, as in WoW).
  const extra = diff <= 0 ? diff * 0.005 : r.spell && diff > 2 ? 0.02 + (diff - 2) * 0.02 : diff * 0.01;
  return Math.max(0.01, Math.min(r.spell ? 0.3 : 0.25, base + extra));
}

export function rollAttack(rng: Rng, r: Roll): Outcome {
  const roll = rng.next();
  let edge = missChance(r);
  if (roll < edge) return 'miss';
  if (r.spell) return rng.next() < r.crit ? 'crit' : 'hit';
  const front = !r.behind;
  const diff = Math.max(0, r.defenderLevel - r.attackerLevel);
  if (front) {
    edge += r.defense.dodge + diff * 0.002;
    if (roll < edge) return 'dodge';
    edge += r.defense.parry + (r.defense.parry > 0 ? diff * 0.002 : 0);
    if (roll < edge) return 'parry';
  }
  if (r.auto && diff > 0) {
    edge += Math.min(0.3, 0.1 * diff);
    if (roll < edge) return 'glancing';
  }
  if (front && r.defense.block > 0) {
    edge += r.defense.block;
    if (roll < edge) return 'block';
  }
  edge += Math.max(0, r.crit - diff * 0.002);
  if (roll < edge) return 'crit';
  return 'hit';
}

/** Is (ax, ay) behind something at (x, y) facing (fx, fy)? */
export function isBehind(x: number, y: number, fx: number, fy: number, ax: number, ay: number): boolean {
  const dx = ax - x;
  const dy = ay - y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return false;
  return (dx * fx + dy * fy) / d < -0.35;
}

/** How monsters defend. Weapon fighters parry; shield guards block; little things dodge. */
export function monsterDefense(type: MonsterId, boss: boolean): Defense {
  switch (type) {
    case 'shield_guard':
      return { dodge: 0.04, parry: 0.06, block: 0.2 };
    case 'troll':
    case 'troll_chieftain':
      return { dodge: 0.03, parry: 0.06, block: 0 };
    case 'snotling':
    case 'fire_imp':
    case 'bomb_beetle':
      return { dodge: 0.08, parry: 0, block: 0 };
    case 'skeleton_archer':
      return { dodge: 0.06, parry: 0.04, block: 0 };
    case 'mimic':
      return { dodge: 0, parry: 0, block: 0.1 };
    default:
      return boss ? { dodge: 0.04, parry: 0.05, block: 0 } : { dodge: 0.05, parry: 0, block: 0 };
  }
}

/** How the hero defends: plate classes parry, agile ones dodge, a shield blocks. */
export function heroDefense(classId: ClassId, shield: boolean): Defense {
  const parry = classId === 'warrior' || classId === 'paladin' || classId === 'deathknight' ? 0.06 : classId === 'rogue' ? 0.05 : 0;
  const dodge = classId === 'rogue' || classId === 'hunter' || classId === 'druid' ? 0.09 : classId === 'warrior' || classId === 'paladin' || classId === 'deathknight' || classId === 'shaman' ? 0.05 : 0.04;
  return { dodge, parry, block: shield ? 0.14 : 0 };
}
