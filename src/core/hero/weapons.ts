// Weapons: per class a hidden synthesis tree. Tier 1 is the starter weapon;
// higher tiers are forged at the smithy from the weapon below plus materials,
// and most need a plan (bought at great cost, found rarely in raids, or from
// the wandering merchant). Weapons also drop from monsters and, rarely, bosses.

import { MAX_LEVEL } from '../rules';
import type { Rng } from '../rng';
import { CLASS_IDS, type ClassId, type MonsterId } from '../types';
import { ABILITIES } from './abilities';
import { newUid, statBudget, type Item, type Rarity } from './items';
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
  classId: ClassId;
  name: string;
  tier: 1 | 2 | 3 | 4 | 5;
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
export const SMITHY_UPGRADE_COST = [600, 1800, 4500, 9000];
export const MAX_SMITHY = 5;

const n = (node: Omit<WeaponNode, 'plan'> & { plan?: boolean }): WeaponNode => ({ plan: node.tier >= 3, ...node });

const NODES: WeaponNode[] = [
  // ------------------------------------------------ Kriger
  n({ id: 'w_sword', classId: 'warrior', name: 'Treningssverd', tier: 1, from: [], materials: {}, gold: 0, teaches: ['whirl', 'shield_bash', 'lunge'], stats: {}, description: 'Litt sløvt, men sverd er sverd.' }),
  n({ id: 'k_iron', classId: 'warrior', name: 'Jernsverd', tier: 2, from: ['w_sword'], materials: { scrap: 6, bone: 3 }, gold: 150, teaches: ['whirl', 'shield_bash', 'lunge', 'thick_skin'], stats: { str: 3, sta: 2, damage: 1 }, description: 'Et ordentlig sverd. Endelig.' }),
  n({ id: 'k_flame', classId: 'warrior', name: 'Flammeegg', tier: 3, from: ['k_iron'], materials: { ember: 6, scrap: 4 }, gold: 600, teaches: ['whirl', 'lunge', 'brute'], stats: { str: 3, damage: 2, crit: 1 }, description: 'Varm i hånda, varmere i andre enden.' }),
  n({ id: 'k_guard', classId: 'warrior', name: 'Vokterens skjold', tier: 3, from: ['k_iron'], materials: { scrap: 10, hair: 3 }, gold: 600, teaches: ['shield_bash', 'stoneskin', 'thick_skin'], stats: { sta: 4, armor: 2, maxHp: 1 }, description: 'Stort nok til å gjemme en liten bror bak.' }),
  n({ id: 'k_swift', classId: 'warrior', name: 'Snartsverd', tier: 3, from: ['k_iron'], materials: { bone: 8, herb: 3 }, gold: 600, teaches: ['lunge', 'quick_hands', 'haste'], stats: { str: 2, agi: 2, attackSpeed: 2 }, description: 'Lett og kvikt. Slår før du har bestemt deg.' }),
  n({ id: 'k_dragon', classId: 'warrior', name: 'Dragetann', tier: 4, from: ['k_flame', 'k_swift'], materials: { ember: 10, crystal: 2, ash_heart: 1 }, gold: 2000, teaches: ['whirl', 'lunge', 'lifesteal'], stats: { str: 4, damage: 3, critDamage: 1 }, description: 'Smidd av en ekte drage. Sier smeden.' }),
  n({ id: 'k_bulwark', classId: 'warrior', name: 'Bastionen', tier: 4, from: ['k_guard'], materials: { scrap: 15, crystal: 2, crown_shard: 1 }, gold: 2000, teaches: ['shield_bash', 'stoneskin', 'heal'], stats: { sta: 5, armor: 2, maxHp: 2 }, description: 'Et skjold med eget postnummer.' }),
  n({ id: 'k_kings', classId: 'warrior', name: 'Kongens Glemte Sverd', tier: 5, from: ['k_dragon', 'k_bulwark'], materials: { crystal: 5, kings_gold: 1 }, gold: 6000, teaches: ['whirl', 'shield_bash', 'lunge', 'meteor'], stats: { str: 4, sta: 3, damage: 3, crit: 1 }, description: 'Kongen la det fra seg et sted. Nå er det ditt.' }),
  // ------------------------------------------------ Jeger
  n({ id: 'w_bow', classId: 'hunter', name: 'Jaktbue', tier: 1, from: [], materials: {}, gold: 0, teaches: ['multishot', 'piercing_shot', 'snare_shot'], stats: {}, description: 'Laget av en gren. Ganske rett gren.' }),
  n({ id: 'h_long', classId: 'hunter', name: 'Langbue', tier: 2, from: ['w_bow'], materials: { bone: 6, snot: 3 }, gold: 150, teaches: ['multishot', 'piercing_shot', 'snare_shot', 'sharp_edges'], stats: { agi: 3, crit: 1, damage: 1 }, description: 'Lengre bue, lengre skudd. Logisk.' }),
  n({ id: 'h_storm', classId: 'hunter', name: 'Stormbue', tier: 3, from: ['h_long'], materials: { bone: 8, crystal: 1 }, gold: 600, teaches: ['multishot', 'quick_hands', 'haste'], stats: { agi: 3, attackSpeed: 2, speed: 1 }, description: 'Pilene går så fort at de glemmer å stoppe.' }),
  n({ id: 'h_venom', classId: 'hunter', name: 'Klisterbue', tier: 3, from: ['h_long'], materials: { snot: 10, herb: 3 }, gold: 600, teaches: ['snare_shot', 'lifesteal', 'gold_nose'], stats: { agi: 3, lifesteal: 1, goldFind: 1 }, description: 'Strengen er laget av snørr. Ikke spør.' }),
  n({ id: 'h_eagle', classId: 'hunter', name: 'Ørnebue', tier: 3, from: ['h_long'], materials: { bone: 6, hair: 3 }, gold: 600, teaches: ['piercing_shot', 'sharp_edges', 'blink'], stats: { agi: 4, crit: 2 }, description: 'Ser lenger enn du gjør.' }),
  n({ id: 'h_thunder', classId: 'hunter', name: 'Tordenbue', tier: 4, from: ['h_storm', 'h_eagle'], materials: { crystal: 3, powder: 6, crown_shard: 1 }, gold: 2000, teaches: ['multishot', 'piercing_shot', 'meteor'], stats: { agi: 4, damage: 3, crit: 1 }, description: 'Hvert skudd smeller. Naboene klager.' }),
  n({ id: 'h_wild', classId: 'hunter', name: 'Villmarksbue', tier: 4, from: ['h_venom'], materials: { herb: 8, crystal: 2, slime_core: 1 }, gold: 2000, teaches: ['snare_shot', 'heal', 'extra_potion'], stats: { agi: 3, sta: 3, lifesteal: 1 }, description: 'Skogen selv lånte deg den.' }),
  n({ id: 'h_kings', classId: 'hunter', name: 'Kongens Jaktbue', tier: 5, from: ['h_thunder', 'h_wild'], materials: { crystal: 5, kings_gold: 1 }, gold: 6000, teaches: ['multishot', 'piercing_shot', 'snare_shot', 'blink'], stats: { agi: 5, damage: 3, crit: 2 }, description: 'Kongen jaktet en gang. På sofaen.' }),
  // ------------------------------------------------ Sjaman
  n({ id: 'w_axe', classId: 'shaman', name: 'Vedøks', tier: 1, from: [], materials: {}, gold: 0, teaches: ['quake', 'charge', 'blood_rage'], stats: {}, description: 'Har kløyvd mye ved. Og et bord.' }),
  n({ id: 'b_war', classId: 'shaman', name: 'Stridsøks', tier: 2, from: ['w_axe'], materials: { scrap: 5, hair: 2 }, gold: 150, teaches: ['quake', 'charge', 'blood_rage', 'brute'], stats: { str: 3, sta: 2, damage: 1 }, description: 'Til strid, ikke ved. Men ved går også.' }),
  n({ id: 'b_skull', classId: 'shaman', name: 'Hodeskalleknuser', tier: 3, from: ['b_war'], materials: { bone: 10, hair: 3 }, gold: 600, teaches: ['quake', 'brute', 'lifesteal'], stats: { str: 4, damage: 2 }, description: 'Navnet sier det meste.' }),
  n({ id: 'b_boom', classId: 'shaman', name: 'Kruttøksa', tier: 3, from: ['b_war'], materials: { powder: 8, ember: 2 }, gold: 600, teaches: ['charge', 'gold_nose', 'haste'], stats: { str: 3, critDamage: 2, crit: 1 }, description: 'Smeller når den treffer. Og av og til ellers.' }),
  n({ id: 'b_hide', classId: 'shaman', name: 'Bjørneøksa', tier: 3, from: ['b_war'], materials: { hair: 8, scrap: 4 }, gold: 600, teaches: ['blood_rage', 'thick_skin', 'extra_potion'], stats: { sta: 4, str: 2, maxHp: 1 }, description: 'Skaftet er pakket i bjørneskinn. Bjørnen var enig.' }),
  n({ id: 'b_quake', classId: 'shaman', name: 'Fjellkløyver', tier: 4, from: ['b_skull', 'b_hide'], materials: { crystal: 3, hair: 10, crown_shard: 1 }, gold: 2000, teaches: ['quake', 'charge', 'stoneskin'], stats: { str: 5, damage: 3 }, description: 'Fjellet gikk i to. Det var et lite fjell.' }),
  n({ id: 'b_blaze', classId: 'shaman', name: 'Brannøks', tier: 4, from: ['b_boom'], materials: { ember: 10, powder: 6, ash_heart: 1 }, gold: 2000, teaches: ['blood_rage', 'meteor', 'brute'], stats: { str: 4, critDamage: 2, crit: 1 }, description: 'Ikke bruk den innendørs.' }),
  n({ id: 'b_kings', classId: 'shaman', name: 'Kongens Vedøks', tier: 5, from: ['b_quake', 'b_blaze'], materials: { crystal: 5, kings_gold: 1 }, gold: 6000, teaches: ['quake', 'charge', 'blood_rage', 'lifesteal'], stats: { str: 5, sta: 3, damage: 3 }, description: 'Kongen hogget ved én gang. Det står i historiebøkene.' }),
  // ------------------------------------------------ Magiker
  n({ id: 'w_staff', classId: 'mage', name: 'Bjørkestav', tier: 1, from: [], materials: {}, gold: 0, teaches: ['fireball', 'frost_ring', 'arcane_fan'], stats: {}, description: 'En pinne med ambisjoner.' }),
  n({ id: 'm_oak', classId: 'mage', name: 'Eikestav', tier: 2, from: ['w_staff'], materials: { herb: 4, snot: 4 }, gold: 150, teaches: ['fireball', 'frost_ring', 'arcane_fan', 'kraft_well'], stats: { int: 3, kraftMax: 2, spellPower: 1 }, description: 'Tyngre pinne, større ambisjoner.' }),
  n({ id: 'm_ember', classId: 'mage', name: 'Glørstav', tier: 3, from: ['m_oak'], materials: { ember: 8, herb: 2 }, gold: 600, teaches: ['fireball', 'meteor', 'brute'], stats: { int: 3, spellPower: 2, damage: 1 }, description: 'Lukter grillkveld.' }),
  n({ id: 'm_frost', classId: 'mage', name: 'Isstav', tier: 3, from: ['m_oak'], materials: { crystal: 2, snot: 6 }, gold: 600, teaches: ['frost_ring', 'stoneskin', 'thick_skin'], stats: { int: 3, sta: 2, armor: 1 }, description: 'Kald å holde. Ta på votter.' }),
  n({ id: 'm_star', classId: 'mage', name: 'Stjernestav', tier: 3, from: ['m_oak'], materials: { crystal: 2, herb: 5 }, gold: 600, teaches: ['arcane_fan', 'blink', 'eager_student'], stats: { int: 4, cooldown: 1 }, description: 'Glitrer. Selvfølgelig glitrer den.' }),
  n({ id: 'm_phoenix', classId: 'mage', name: 'Føniksstav', tier: 4, from: ['m_ember', 'm_star'], materials: { ember: 10, crystal: 3, ash_heart: 1 }, gold: 2000, teaches: ['fireball', 'meteor', 'heal'], stats: { int: 5, spellPower: 3 }, description: 'Brenner opp og kommer tilbake. Som en dårlig vits.' }),
  n({ id: 'm_glacier', classId: 'mage', name: 'Brestav', tier: 4, from: ['m_frost'], materials: { crystal: 4, snot: 10, slime_core: 1 }, gold: 2000, teaches: ['frost_ring', 'blink', 'stoneskin'], stats: { int: 4, sta: 3, armor: 1 }, description: 'Rundt staven er det alltid vinter.' }),
  n({ id: 'm_kings', classId: 'mage', name: 'Kongens Septer', tier: 5, from: ['m_phoenix', 'm_glacier'], materials: { crystal: 5, kings_gold: 1 }, gold: 6000, teaches: ['fireball', 'frost_ring', 'arcane_fan', 'meteor'], stats: { int: 5, spellPower: 3, cooldown: 1 }, description: 'Kongen bruker det til å peke på ting han vil ha.' }),
  // ------------------------------------------------ Starters for the newer classes (full trees come with the forge rework)
  n({ id: 'w_hammer', classId: 'paladin', name: 'Treningshammer', tier: 1, from: [], materials: {}, gold: 0, teaches: ['thick_skin'], stats: {}, description: 'Laget for å slå inn spiker. Og troll.' }),
  n({ id: 'w_runeblade', classId: 'deathknight', name: 'Rustent runeblad', tier: 1, from: [], materials: {}, gold: 0, teaches: ['lifesteal'], stats: {}, description: 'Runene glør svakt. Det hvisker om lekser.' }),
  n({ id: 'w_daggers', classId: 'rogue', name: 'Smørkniver', tier: 1, from: [], materials: {}, gold: 0, teaches: ['sharp_edges'], stats: {}, description: 'Lånt fra kjøkkenet. Ingen har merket det ennå.' }),
  n({ id: 'w_nature', classId: 'druid', name: 'Grenstav', tier: 1, from: [], materials: {}, gold: 0, teaches: ['kraft_well'], stats: {}, description: 'Det vokser fortsatt blader på den.' }),
  n({ id: 'w_sceptre', classId: 'priest', name: 'Lysesepter', tier: 1, from: [], materials: {}, gold: 0, teaches: ['potion_master'], stats: {}, description: 'Lyser opp rommet og humøret.' }),
  n({ id: 'w_grimoire', classId: 'warlock', name: 'Støvete svartebok', tier: 1, from: [], materials: {}, gold: 0, teaches: ['kraft_well'], stats: {}, description: 'Noen har skrevet "IKKE LES" på forsiden.' }),
];

// Weapons teach only passives now (spells come from class and level).
for (const node of NODES) node.teaches = node.teaches.filter((id) => !!ABILITIES[id]);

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
  kraftMax: 0.3, kraftRegen: 4, cooldown: 150, lifesteal: 200, goldFind: 60, spellPower: 100,
};

/** Rolls a weapon item for a tree node. */
export function makeWeapon(rng: Rng, node: WeaponNode, opts: { level?: number; rarity?: Rarity; prefix?: string } = {}): Item {
  const rarity = opts.rarity ?? TIER_RARITY[node.tier]!;
  const level = opts.level ?? TIER_LEVEL[node.tier]!;
  const mods: StatMods = {};
  const keys = Object.keys(node.stats) as StatKey[];
  if (keys.length > 0) {
    const budget = weaponBudget(level, rarity) * (0.9 + rng.next() * 0.1);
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
    slot: 'weapon',
    level,
    rarity,
    mods,
    teaches: [...node.teaches],
    classId: node.classId,
    tags: [`tier${node.tier}`],
  };
}

/** Plausibility for weapons (the server checks this). */
export function weaponProblem(item: Item): string | null {
  const node = WEAPON_NODES[item.base];
  if (!node) return `${item.name}: ukjent våpen.`;
  if (item.classId !== node.classId) return `${item.name}: feil klasse.`;
  if (item.teaches.some((t) => !node.teaches.includes(t))) return `${item.name}: lærer noe det ikke skal.`;
  let used = 0;
  for (const k of Object.keys(item.mods) as StatKey[]) used += Math.abs((item.mods[k] ?? 0) * (STAT_COST[k] ?? 100));
  if (used > weaponBudget(item.level, item.rarity) * 1.05 + 0.5) return `${item.name} er for sterkt.`;
  return null;
}

// ------------------------------------------------------------ drops

export interface DropFacts {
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
  for (const k of Object.keys(materials)) if (materials[k] === 0) delete materials[k];

  // Weapons: mostly from monsters, rarely from the boss.
  const weapons: Item[] = [];
  const kills = Object.values(f.killedTypes).reduce((a, b) => a + (b ?? 0), 0);
  const classes: ClassId[] = CLASS_IDS.filter((c) => NODES.some((x) => x.classId === c && x.tier === 2));
  if (rng.next() < Math.min(0.35, kills * 0.02)) {
    const cls = classes[Math.floor(rng.next() * classes.length)]!;
    const tier2 = NODES.find((x) => x.classId === cls && x.tier === 2)!;
    const rarity: Rarity = rng.next() < 0.2 ? 'rare' : rng.next() < 0.6 ? 'uncommon' : 'common';
    weapons.push(makeWeapon(rng, tier2, { level: Math.max(1, Math.min(MAX_LEVEL, level)), rarity, prefix: PREFIXES[rarity] }));
  }
  if (f.bossKilled && rng.next() < 0.06) {
    const cls = classes[Math.floor(rng.next() * classes.length)]!;
    const options = NODES.filter((x) => x.classId === cls && x.tier === 3);
    const node = options[Math.floor(rng.next() * options.length)]!;
    weapons.push(makeWeapon(rng, node, { level: Math.max(1, Math.min(MAX_LEVEL, level)), rarity: 'epic', prefix: PREFIXES.epic }));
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
}

/** Why a node can't be forged from this weapon now, or null. */
export function forgeProblem(node: WeaponNode, from: Item | null, st: ForgeState): string | null {
  if (node.tier === 1) return 'Startvåpen kan ikke smies.';
  if (st.smithyLevel < TIER_SMITHY[node.tier]!) return `Smia må være nivå ${TIER_SMITHY[node.tier]}.`;
  if (node.plan && !st.plans.includes(node.id)) return 'Du har ikke tegningen.';
  if (!from || !node.from.includes(from.base)) return `Trenger ${node.from.map((id) => WEAPON_NODES[id]?.name).join(' eller ')}.`;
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
