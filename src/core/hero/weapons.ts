// Weapons and shields: a forge tree per weapon type (see forgeTrees.ts).
// Tier 1 is smithed from scratch (the first is the free starter); higher
// tiers are forged at the smithy from a weapon above plus materials, and most
// need a plan (bought at great cost, found rarely in raids, or from the
// wandering merchant). Weapons also drop from monsters and, rarely, bosses.

import { DIFFICULTIES, DIFFICULTY, type Difficulty } from '../dungeons';
import { MAX_LEVEL } from '../rules';
import type { Rng } from '../rng';
import { CLASS_IDS, type ClassId, type MonsterId } from '../types';
import { FORGE_TREES } from './forgeTrees';
import { nodeEffects, weaponBudgetFactor } from './forgeQuality';
import { newUid, RARITIES, statBudget, type Item, type Rarity } from './items';
import type { StatKey, StatMods } from './stats';

// ------------------------------------------------------------ materials

export interface Material {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
}

export const MATERIALS: Record<string, Material> = {
  snot: { id: 'snot', name: 'Snørrklump', rarity: 'common', description: 'Seig, grønn og overraskende nyttig.' },
  bone: { id: 'bone', name: 'Skjelettbein', rarity: 'common', description: 'Fra en bueskytter som ikke trenger det lenger.' },
  scrap: { id: 'scrap', name: 'Jernskrap', rarity: 'common', description: 'Biter av skjold og vakter.' },
  hair: { id: 'hair', name: 'Trollhår', rarity: 'uncommon', description: 'Lukter som det ser ut.' },
  ember: { id: 'ember', name: 'Glør', rarity: 'uncommon', description: 'Fortsatt varme. Ikke ha dem i lomma.' },
  powder: { id: 'powder', name: 'Krutt', rarity: 'uncommon', description: 'Fra biller og tønner. Smell inkludert.' },
  herb: { id: 'herb', name: 'Sjamanurt', rarity: 'uncommon', description: 'Lukter av mynte og dårlige beslutninger.' },
  crystal: { id: 'crystal', name: 'Krystallsplint', rarity: 'rare', description: 'Glitrer når ingen ser på.' },
  crown_shard: { id: 'crown_shard', name: 'Trollkronesplint', rarity: 'epic', description: 'Fra Trollhøvdingens krone. Han savner den.' },
  slime_core: { id: 'slime_core', name: 'Slimkjerne', rarity: 'epic', description: 'Hjertet til Snørrkongen. Det banker fortsatt.' },
  ash_heart: { id: 'ash_heart', name: 'Askehjerte', rarity: 'epic', description: 'Det Ildheksa hadde der hjertet skulle vært.' },
  kings_gold: { id: 'kings_gold', name: 'Kongegull', rarity: 'legendary', description: 'Stjålet fra Kongen. Han vet ikke om det ennå.' },
};

/** What each monster may leave behind. */
const MONSTER_MATERIAL: Partial<Record<MonsterId, string>> = {
  snotling: 'snot',
  skeleton_archer: 'bone',
  shield_guard: 'scrap',
  troll: 'hair',
  fire_imp: 'ember',
  bomb_beetle: 'powder',
  shaman: 'herb',
  mimic: 'crystal',
  troll_chieftain: 'crown_shard',
  snot_king: 'slime_core',
  fire_witch: 'ash_heart',
};

// ------------------------------------------------------------ synthesis trees

export interface WeaponNode {
  id: string;
  /** Weapons make you a class; shields go in the off hand. */
  kind: 'weapon' | 'shield';
  classId?: ClassId;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
  /** Column in the forge tree (1–3). */
  col: number;
  /** Forged from one of these. */
  from: string[];
  materials: Record<string, number>;
  gold: number;
  /** Needs a plan to forge. */
  plan: boolean;
  teaches: string[];
  /** Stats the weapon rolls (weights). */
  stats: Partial<Record<StatKey, number>>;
  description: string;
}

const TIER_RARITY: Record<number, Rarity> = { 1: 'common', 2: 'uncommon', 3: 'rare', 4: 'epic', 5: 'legendary' };
/** Weapon level when forged, by tier. */
export const TIER_LEVEL: Record<number, number> = { 1: 1, 2: 4, 3: 8, 4: 13, 5: 18 };
/** Smithy level needed per tier. */
export const TIER_SMITHY: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };
/** Hero level needed to forge a tier. */
export const TIER_HERO_LEVEL: Record<number, number> = { 1: 1, 2: 10, 3: 25, 4: 45, 5: 70 };
export const SMITHY_UPGRADE_COST = [600, 1800, 4500, 9000];
export const MAX_SMITHY = 5;

const NODES: WeaponNode[] = Object.values(FORGE_TREES).flat();

export const WEAPON_NODES: Record<string, WeaponNode> = Object.fromEntries(NODES.map((x) => [x.id, x]));
export const WEAPON_NODE_LIST: readonly WeaponNode[] = NODES;

export function classTree(classId: ClassId): WeaponNode[] {
  return NODES.filter((x) => x.classId === classId);
}

/** Weapons are stronger than other items: they carry the class. */
export const WEAPON_BUDGET_FACTOR = 1.6;

export function weaponBudget(level: number, rarity: Rarity): number {
  return statBudget(level, rarity) * WEAPON_BUDGET_FACTOR;
}

const STAT_STEP: Partial<Record<StatKey, number>> = { maxHp: 4, kraftMax: 5, kraftRegen: 0.5 };
const STAT_COST: Partial<Record<StatKey, number>> = {
  str: 1, agi: 1, int: 1, sta: 1, maxHp: 0.25, damage: 100, attackSpeed: 120, speed: 150, armor: 150, crit: 150, critDamage: 60,
  kraftMax: 0.3, kraftRegen: 4, cooldown: 150, lifesteal: 200, goldFind: 60, spellPower: 100, health: 150,
};

/** Rolls a weapon item for a tree node. */
export function makeWeapon(rng: Rng, node: WeaponNode, opts: { level?: number; rarity?: Rarity; prefix?: string; budget?: number } = {}): Item {
  const rarity = opts.rarity ?? TIER_RARITY[node.tier]!;
  const level = opts.level ?? TIER_LEVEL[node.tier]!;
  const mods: StatMods = {};
  const keys = Object.keys(node.stats) as StatKey[];
  if (keys.length > 0) {
    const budget = weaponBudget(level, rarity) * (opts.budget ?? 1) * (0.9 + rng.next() * 0.1);
    const weights = keys.map((k) => node.stats[k] ?? 0);
    const total = weights.reduce((a, b) => a + b, 0);
    let spent = 0;
    for (let guard = 0; guard < 500 && spent < budget; guard++) {
      let r = rng.next() * total;
      let key = keys[0]!;
      for (let i = 0; i < keys.length; i++) {
        r -= weights[i]!;
        if (r <= 0) {
          key = keys[i]!;
          break;
        }
      }
      const step = STAT_STEP[key] ?? (['str', 'agi', 'int', 'sta'].includes(key) ? 1 : 0.01);
      const cost = step * (STAT_COST[key] ?? 100);
      if (spent + cost > budget) break;
      mods[key] = Math.round(((mods[key] ?? 0) + step) * 1000) / 1000;
      spent += cost;
    }
  }
  return {
    uid: newUid(rng),
    base: node.id,
    name: opts.prefix ? `${opts.prefix} ${node.name.toLowerCase()}` : node.name,
    slot: node.kind === 'shield' ? 'shield' : 'weapon',
    level,
    rarity,
    mods,
    teaches: [...node.teaches],
    ...(node.classId ? { classId: node.classId } : {}),
    tags: [`tier${node.tier}`],
    ...(node.tier >= 3 ? { effects: nodeEffects(node).map((id) => ({ id, rank: Math.max(1, node.tier - 2) })) } : {}),
  };
}

/** Plausibility for weapons (the server checks this). */
export function weaponProblem(item: Item): string | null {
  const node = WEAPON_NODES[item.base];
  if (!node) return `${item.name}: ukjent våpen.`;
  if ((node.kind === 'shield') !== (item.slot === 'shield')) return `${item.name}: feil type.`;
  if (node.kind === 'weapon' && item.classId !== node.classId) return `${item.name}: feil klasse.`;
  if (item.teaches.some((t) => !node.teaches.includes(t))) return `${item.name}: lærer noe det ikke skal.`;
  let used = 0;
  for (const k of Object.keys(item.mods) as StatKey[]) used += Math.abs((item.mods[k] ?? 0) * (STAT_COST[k] ?? 100));
  if (used > weaponBudget(item.level, item.rarity) * weaponBudgetFactor(item) * 1.05 + 0.5) return `${item.name} er for sterkt.`;
  const allowed = new Set(nodeEffects(node));
  const maxRank = Math.max(1, node.tier - 2) + 1;
  for (const e of item.effects ?? []) if (!allowed.has(e.id) || e.rank > maxRank || e.rank < 1) return `${item.name}: feil effekt.`;
  return null;
}

// ------------------------------------------------------------ drops

export interface DropFacts {
  /** Dungeon difficulty: more materials, better weapons. */
  difficulty?: Difficulty;
  killedTypes: Partial<Record<MonsterId, number>>;
  bossKilled: boolean;
  reachedTreasure: boolean;
}

export interface MaterialDrops {
  materials: Record<string, number>;
  weapons: Item[];
  plans: string[];
}

const PREFIXES: Record<Rarity, string> = { common: 'Rusten', uncommon: 'Solid', rare: 'Sjelden', epic: 'Strålende', legendary: 'Legendarisk' };

/** Materials, weapons and plans from a raid. Deterministic from the seed. */
export function rollWeaponDrops(seed: number, f: DropFacts, level: number, knownPlans: readonly string[]): MaterialDrops {
  // Own stream, so it never shifts the armour drops.
  let s = (seed ^ 0x2545f491) >>> 0;
  const rng: Rng = {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min: number, max: number) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    state() {
      return s;
    },
  } as Rng;
  const materials: Record<string, number> = {};
  const add = (id: string, k: number) => (materials[id] = (materials[id] ?? 0) + k);
  for (const [type, count] of Object.entries(f.killedTypes) as [MonsterId, number][]) {
    const mat = MONSTER_MATERIAL[type];
    if (!mat) continue;
    const boss = type === 'troll_chieftain' || type === 'snot_king' || type === 'fire_witch';
    for (let i = 0; i < count; i++) {
      if (boss) add(mat, rng.next() < 0.35 ? 1 : 0);
      else if (rng.next() < 0.55) add(mat, 1);
    }
  }
  if (f.reachedTreasure && rng.next() < 0.08) add('crystal', 1);
  if (f.bossKilled && rng.next() < 0.015) add('kings_gold', 1);
  // Harder dungeons give more of everything.
  const diff = DIFFICULTY[f.difficulty ?? 'normal'];
  const dIndex = DIFFICULTIES.indexOf(f.difficulty ?? 'normal');
  if (dIndex > 0) for (const k of Object.keys(materials)) materials[k] = Math.round((materials[k] ?? 0) * (1 + dIndex * 0.6));
  for (const k of Object.keys(materials)) if (materials[k] === 0) delete materials[k];
  const floorAt = RARITIES.indexOf(diff.minRarity);
  const atLeast = (r: Rarity): Rarity => (RARITIES.indexOf(r) < floorAt ? diff.minRarity : r);
  const wLevel = Math.max(1, Math.min(MAX_LEVEL, level + diff.itemLevelBonus));

  // Weapons: mostly from monsters, rarely from the boss.
  const weapons: Item[] = [];
  const kills = Object.values(f.killedTypes).reduce((a, b) => a + (b ?? 0), 0);
  const classes: ClassId[] = CLASS_IDS.filter((c) => NODES.some((x) => x.classId === c && x.tier === 2));
  if (rng.next() < Math.min(0.35 + dIndex * 0.15, kills * 0.02 * (1 + dIndex * 0.5))) {
    // One in eight drops is a shield.
    const shield = rng.next() < 0.125;
    const cls = classes[Math.floor(rng.next() * classes.length)]!;
    const pool = NODES.filter((x) => x.tier === 2 && (shield ? x.kind === 'shield' : x.classId === cls));
    const tier2 = pool[Math.floor(rng.next() * pool.length)]!;
    const rarity: Rarity = atLeast(rng.next() < 0.2 ? 'rare' : rng.next() < 0.6 ? 'uncommon' : 'common');
    weapons.push(makeWeapon(rng, tier2, { level: wLevel, rarity, prefix: PREFIXES[rarity] }));
  }
  if (f.bossKilled && rng.next() < 0.06 + dIndex * 0.08) {
    const cls = classes[Math.floor(rng.next() * classes.length)]!;
    const options = NODES.filter((x) => x.classId === cls && x.tier === 3);
    const node = options[Math.floor(rng.next() * options.length)]!;
    // Mythic bosses can drop a legendary.
    const top: Rarity = dIndex >= 3 && rng.next() < 0.25 ? 'legendary' : 'epic';
    weapons.push(makeWeapon(rng, node, { level: wLevel, rarity: top, prefix: PREFIXES[top] }));
  }

  // Plans: very rare.
  const plans: string[] = [];
  if (rng.next() < (f.bossKilled ? 0.03 : 0.005)) {
    const unknown = NODES.filter((x) => x.plan && x.tier <= 4 && !knownPlans.includes(x.id));
    if (unknown.length > 0) plans.push(unknown[Math.floor(rng.next() * unknown.length)]!.id);
  }
  return { materials, weapons, plans };
}

// ------------------------------------------------------------ forging

export interface ForgeState {
  gold: number;
  smithyLevel: number;
  materials: Record<string, number>;
  plans: readonly string[];
  /** The hero's level (higher tiers need more). */
  level?: number;
}

/** Starter weapons everyone has: the first node of each class tree. */
export function isStarterNode(node: WeaponNode): boolean {
  return node.kind === 'weapon' && node.tier === 1 && node.gold === 0;
}

/** Why a node can't be forged from this weapon (null = from scratch, for tier 1) now, or null. */
export function forgeProblem(node: WeaponNode, from: Item | null, st: ForgeState): string | null {
  if (isStarterNode(node)) return 'Startvåpenet har du allerede.';
  if (st.smithyLevel < TIER_SMITHY[node.tier]!) return `Smia må være nivå ${TIER_SMITHY[node.tier]}.`;
  if (st.level !== undefined && st.level < TIER_HERO_LEVEL[node.tier]!) return `Helten må være nivå ${TIER_HERO_LEVEL[node.tier]}.`;
  if (node.plan && !st.plans.includes(node.id)) return 'Du har ikke tegningen.';
  if (node.from.length > 0 && (!from || !node.from.includes(from.base))) return `Trenger ${node.from.map((id) => WEAPON_NODES[id]?.name).join(' eller ')}.`;
  if (st.gold < node.gold) return `Trenger ${node.gold} gull.`;
  for (const [m, k] of Object.entries(node.materials)) if ((st.materials[m] ?? 0) < k) return `Trenger ${k} × ${MATERIALS[m]?.name}.`;
  return null;
}

export function smithyUpgradeCost(level: number): number | null {
  return level >= MAX_SMITHY ? null : (SMITHY_UPGRADE_COST[level - 1] ?? null);
}

// ------------------------------------------------------------ shops

export interface Offer {
  id: string;
  kind: 'weapon' | 'plan' | 'material';
  price: number;
  /** weapon: the item; plan: node id; material: id + count. */
  item?: Item;
  plan?: string;
  material?: { id: string; count: number };
}

const MATERIAL_PRICE: Record<Rarity, number> = { common: 25, uncommon: 60, rare: 250, epic: 900, legendary: 5000 };
export const PLAN_PRICE: Record<number, number> = { 3: 2500, 4: 6000, 5: 15000 };

function streamRng(seedText: string): Rng {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min: number, max: number) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    state() {
      return s;
    },
  } as Rng;
}

/** The shopkeeper's stock: rare, extremely expensive weapons, plans, and everyday materials. Same for everyone per day and level. */
export function shopStock(day: string, level: number): Offer[] {
  const rng = streamRng(`shop:${day}:${level}`);
  const offers: Offer[] = [];
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  for (let i = 0; i < 2; i++) {
    const tier = rng.next() < 0.7 ? 3 : 4;
    const options = NODES.filter((x) => x.tier === tier);
    const node = options[Math.floor(rng.next() * options.length)]!;
    const item = makeWeapon(rng, node, { level: Math.max(lv, TIER_LEVEL[tier]! - 2) });
    offers.push({ id: `w${i}`, kind: 'weapon', price: tier === 3 ? 4000 + lv * 150 : 9000 + lv * 300, item });
  }
  const planNodes = NODES.filter((x) => x.plan && x.tier <= 5);
  for (let i = 0; i < 2; i++) {
    const node = planNodes[Math.floor(rng.next() * planNodes.length)]!;
    if (offers.some((o) => o.plan === node.id)) continue;
    offers.push({ id: `p${i}`, kind: 'plan', price: PLAN_PRICE[node.tier]!, plan: node.id });
  }
  for (const id of ['snot', 'bone', 'scrap', 'hair', 'ember', 'powder', 'herb']) {
    if (rng.next() < 0.5) continue;
    const m = MATERIALS[id]!;
    offers.push({ id: `m_${id}`, kind: 'material', price: MATERIAL_PRICE[m.rarity] * 3, material: { id, count: 3 } });
  }
  return offers;
}

/** The wandering merchant's stock in a raid where you met him: cheaper plans, rare materials. */
export function merchantStock(seed: number, level: number, knownPlans: readonly string[]): Offer[] {
  const rng = streamRng(`merchant:${seed}`);
  const offers: Offer[] = [];
  const planNodes = NODES.filter((x) => x.plan && x.tier <= 4 && !knownPlans.includes(x.id));
  if (planNodes.length > 0) {
    const node = planNodes[Math.floor(rng.next() * planNodes.length)]!;
    offers.push({ id: 'plan', kind: 'plan', price: Math.round(PLAN_PRICE[node.tier]! * 0.45), plan: node.id });
  }
  const rare = ['crystal', 'crystal', 'crown_shard', 'slime_core', 'ash_heart'];
  const pick = rare[Math.floor(rng.next() * rare.length)]!;
  offers.push({ id: 'mat', kind: 'material', price: MATERIAL_PRICE[MATERIALS[pick]!.rarity], material: { id: pick, count: 1 } });
  if (rng.next() < 0.4) {
    const tier3 = NODES.filter((x) => x.tier === 3);
    const node = tier3[Math.floor(rng.next() * tier3.length)]!;
    const item = makeWeapon(rng, node, { level: Math.max(1, Math.min(MAX_LEVEL, level)), rarity: 'rare', prefix: 'Brukt' });
    offers.push({ id: 'weapon', kind: 'weapon', price: 1500 + level * 80, item });
  }
  return offers;
}

/** What the shopkeeper pays for an item. */
export function sellValue(item: Item): number {
  const r = { common: 1, uncommon: 2, rare: 5, epic: 12, legendary: 30 }[item.rarity];
  return Math.round((5 + item.level * 3) * r * (item.slot === 'weapon' ? 1.5 : 1));
}

/** Crafted items get their uid from the player and a counter, so the server can make the same. */
export function forgeRng(playerKey: string, counter: number): Rng {
  return streamRng(`forge:${playerKey}:${counter}`);
}
