// Talent trees: three per class, five tiers each. One point per level after
// the first, spent per class (the weapon is the class). A tier opens when
// the tree has 3 points per tier below it.

import type { ClassId } from '../types';
import { addMods, type StatMods } from './stats';

export interface AbilityMod {
  damage?: number;
  cooldown?: number;
}

export interface Talent {
  id: string;
  name: string;
  tier: number;
  maxRank: number;
  /** Per rank. */
  mods?: StatMods;
  /** Per rank, by ability id. */
  abilityMods?: Record<string, AbilityMod>;
  description: string;
}

export interface TalentTree {
  id: string;
  name: string;
  talents: Talent[];
}

export const POINTS_PER_TIER = 3;
export const MAX_LEVEL = 20;

const t = (id: string, name: string, tier: number, maxRank: number, description: string, mods?: StatMods, abilityMods?: Record<string, AbilityMod>): Talent => ({
  id,
  name,
  tier,
  maxRank,
  description,
  ...(mods ? { mods } : {}),
  ...(abilityMods ? { abilityMods } : {}),
});

export const TALENT_TREES: Record<ClassId, TalentTree[]> = {
  knight: [
    {
      id: 'knight_guard',
      name: 'Vern',
      talents: [
        t('k_plate', 'Ekstra plater', 1, 3, '+12 liv per poeng.', { maxHp: 12 }),
        t('k_shield', 'Skjoldvant', 2, 3, '3 % mindre skade per poeng.', { armor: 0.03 }),
        t('k_bandage', 'Plaster på såret', 3, 2, 'Drikkene gir 8 % mer liv per poeng.', { potionHeal: 0.08 }),
        t('k_bash', 'Tyngre smell', 4, 3, 'Skjoldsmell gjør 25 % mer skade per poeng.', undefined, { shield_bash: { damage: 0.25, cooldown: 0.08 } }),
        t('k_wall', 'Den levende muren', 5, 1, '+40 liv og 8 % mindre skade. Mamma er stolt.', { maxHp: 40, armor: 0.08 }),
      ],
    },
    {
      id: 'knight_blade',
      name: 'Sverd',
      talents: [
        t('k_edge', 'Slipt egg', 1, 3, '4 % mer skade per poeng.', { damage: 0.04 }),
        t('k_whirl', 'Svimmel virvel', 2, 3, 'Virvel gjør 15 % mer skade per poeng.', undefined, { whirl: { damage: 0.15 } }),
        t('k_quick', 'Raske håndledd', 3, 2, '6 % raskere angrep per poeng.', { attackSpeed: 0.06 }),
        t('k_lunge', 'Langt utfall', 4, 3, 'Utfall gjør 20 % mer skade og kommer 10 % oftere per poeng.', undefined, { lunge: { damage: 0.2, cooldown: 0.1 } }),
        t('k_master', 'Sverdmester', 5, 1, '+8 % kritisk sjanse og +25 % kritisk skade.', { crit: 0.08, critDamage: 0.25 }),
      ],
    },
    {
      id: 'knight_honor',
      name: 'Ære',
      talents: [
        t('k_oath', 'Ed og plikt', 1, 3, '+1 Kraft per sekund per poeng.', { kraftRegen: 1 }),
        t('k_pride', 'Rak rygg', 2, 3, '+3 % fart per poeng.', { speed: 0.03 }),
        t('k_tithe', 'Tiende', 3, 2, '8 % mer gull per poeng. Kongen tar sin del, men ikke denne.', { goldFind: 0.08 }),
        t('k_vigor', 'Ridderlig helse', 4, 3, '2 % livstyveri per poeng.', { lifesteal: 0.02 }),
        t('k_legend', 'Levende legende', 5, 1, '10 % kortere ventetid på evner og +10 % erfaring.', { cooldown: 0.1, xpBonus: 0.1 }),
      ],
    },
  ],
  hunter: [
    {
      id: 'hunter_marks',
      name: 'Skarpskytter',
      talents: [
        t('h_aim', 'Stødig hånd', 1, 3, '3 % kritisk sjanse per poeng.', { crit: 0.03 }),
        t('h_draw', 'Hard strenge', 2, 3, '4 % mer skade per poeng.', { damage: 0.04 }),
        t('h_pierce', 'Gjennom alt', 3, 2, 'Gjennomboring gjør 25 % mer skade per poeng.', undefined, { piercing_shot: { damage: 0.25 } }),
        t('h_deadly', 'Dødelig presisjon', 4, 3, '+15 % kritisk skade per poeng.', { critDamage: 0.15 }),
        t('h_eagle', 'Ørneøye', 5, 1, '+10 % skade og 10 % raskere angrep.', { damage: 0.1, attackSpeed: 0.1 }),
      ],
    },
    {
      id: 'hunter_wild',
      name: 'Villmark',
      talents: [
        t('h_feet', 'Mosesko', 1, 3, '+3 % fart per poeng.', { speed: 0.03 }),
        t('h_hide', 'Skinnjakke', 2, 3, '+10 liv per poeng.', { maxHp: 10 }),
        t('h_volley', 'Pilregn', 3, 2, 'Flerskudd gjør 20 % mer skade og kommer 10 % oftere per poeng.', undefined, { multishot: { damage: 0.2, cooldown: 0.1 } }),
        t('h_dodge', 'Unnamanøver', 4, 3, '−0,5 s dash-ventetid per poeng.', { dashCooldown: -0.5 }),
        t('h_ranger', 'Skogens venn', 5, 1, '+5 % livstyveri og +2 Kraft per sekund. Fuglene synger for deg.', { lifesteal: 0.05, kraftRegen: 2 }),
      ],
    },
    {
      id: 'hunter_traps',
      name: 'Fallemaker',
      talents: [
        t('h_glue', 'Ekstra lim', 1, 3, 'Snarepil kommer 10 % oftere per poeng.', undefined, { snare_shot: { cooldown: 0.1 } }),
        t('h_quick', 'Lett på avtrekkeren', 2, 3, '5 % raskere angrep per poeng.', { attackSpeed: 0.05 }),
        t('h_loot', 'Lommedyp', 3, 2, '10 % mer gull per poeng.', { goldFind: 0.1 }),
        t('h_snare', 'Klissete situasjon', 4, 3, 'Snarepil gjør 40 % mer skade per poeng.', undefined, { snare_shot: { damage: 0.4 } }),
        t('h_hunter', 'Mesterjeger', 5, 1, '15 % kortere ventetid på evner.', { cooldown: 0.15 }),
      ],
    },
  ],
  barbarian: [
    {
      id: 'barb_rage',
      name: 'Raseri',
      talents: [
        t('b_angry', 'Sur fra fødselen', 1, 3, '5 % mer skade per poeng.', { damage: 0.05 }),
        t('b_frenzy', 'Vill i blikket', 2, 3, '5 % raskere angrep per poeng.', { attackSpeed: 0.05 }),
        t('b_rage', 'Lengre blodrus', 3, 2, 'Blodrus kommer 15 % oftere per poeng.', undefined, { blood_rage: { cooldown: 0.15 } }),
        t('b_thirst', 'Blodtørst', 4, 3, '2 % livstyveri per poeng.', { lifesteal: 0.02 }),
        t('b_berserk', 'Bersærk', 5, 1, '+12 % skade og +10 % kritisk sjanse. Ikke snakk til ham før frokost.', { damage: 0.12, crit: 0.1 }),
      ],
    },
    {
      id: 'barb_heavy',
      name: 'Tungvekt',
      talents: [
        t('b_belly', 'Solid mage', 1, 3, '+15 liv per poeng.', { maxHp: 15 }),
        t('b_quake', 'Større jordskjelv', 2, 3, 'Jordskjelv gjør 20 % mer skade per poeng.', undefined, { quake: { damage: 0.2 } }),
        t('b_hide', 'Tykk skalle', 3, 2, '4 % mindre skade per poeng.', { armor: 0.04 }),
        t('b_charge', 'Ustoppelig', 4, 3, 'Stormløp gjør 25 % mer skade per poeng.', undefined, { charge: { damage: 0.25, cooldown: 0.05 } }),
        t('b_mountain', 'Fjellet', 5, 1, '+50 liv og 6 % mindre skade.', { maxHp: 50, armor: 0.06 }),
      ],
    },
    {
      id: 'barb_reckless',
      name: 'Uvøren',
      talents: [
        t('b_run', 'Kort lunte', 1, 3, '+3 % fart per poeng.', { speed: 0.03 }),
        t('b_crit', 'Treffer der det gjør vondt', 2, 3, '3 % kritisk sjanse per poeng.', { crit: 0.03 }),
        t('b_loot', 'Plyndrer', 3, 2, '10 % mer gull per poeng.', { goldFind: 0.1 }),
        t('b_smash', 'Knus alt', 4, 3, '+15 % kritisk skade per poeng.', { critDamage: 0.15 }),
        t('b_chaos', 'Rent kaos', 5, 1, '15 % kortere ventetid på evner og +3 Kraft per sekund.', { cooldown: 0.15, kraftRegen: 3 }),
      ],
    },
  ],
  mage: [
    {
      id: 'mage_fire',
      name: 'Ild',
      talents: [
        t('m_spark', 'Gnist', 1, 3, '4 % mer skade per poeng.', { damage: 0.04 }),
        t('m_fireball', 'Større kule', 2, 3, 'Ildkule gjør 20 % mer skade per poeng.', undefined, { fireball: { damage: 0.2 } }),
        t('m_burn', 'Brannfarlig', 3, 2, '4 % kritisk sjanse per poeng.', { crit: 0.04 }),
        t('m_meteor', 'Stjerneskudd', 4, 3, 'Meteor gjør 20 % mer skade og kommer 10 % oftere per poeng.', undefined, { meteor: { damage: 0.2, cooldown: 0.1 } }),
        t('m_inferno', 'Inferno', 5, 1, '+15 % trolldomskraft og +25 % kritisk skade. Røykvarsleren gir opp.', { spellPower: 0.15, critDamage: 0.25 }),
      ],
    },
    {
      id: 'mage_frost',
      name: 'Frost',
      talents: [
        t('m_chill', 'Kjølig hode', 1, 3, '+10 liv per poeng.', { maxHp: 10 }),
        t('m_ice', 'Isrustning', 2, 3, '3 % mindre skade per poeng.', { armor: 0.03 }),
        t('m_ring', 'Bredere frost', 3, 2, 'Frostring gjør 40 % mer skade og kommer 10 % oftere per poeng.', undefined, { frost_ring: { damage: 0.4, cooldown: 0.1 } }),
        t('m_slide', 'Skøyteløper', 4, 3, '+3 % fart per poeng.', { speed: 0.03 }),
        t('m_glacier', 'Isbre', 5, 1, '+40 liv og 8 % mindre skade.', { maxHp: 40, armor: 0.08 }),
      ],
    },
    {
      id: 'mage_arcane',
      name: 'Arkan',
      talents: [
        t('m_focus', 'Fokus', 1, 3, '+20 Kraft per poeng.', { kraftMax: 20 }),
        t('m_flow', 'Kraftflyt', 2, 3, '+1,5 Kraft per sekund per poeng.', { kraftRegen: 1.5 }),
        t('m_stars', 'Flere stjerner', 3, 2, 'Stjerneskudd gjør 25 % mer skade per poeng.', undefined, { arcane_fan: { damage: 0.25 } }),
        t('m_haste', 'Tidsbøyer', 4, 3, '5 % kortere ventetid på evner per poeng.', { cooldown: 0.05 }),
        t('m_sage', 'Vismann', 5, 1, '+10 % trolldomskraft, +15 % erfaring og +20 % læring.', { spellPower: 0.1, xpBonus: 0.15, apBonus: 0.2 }),
      ],
    },
  ],
};

export type TalentPoints = Record<string, number>;

export function talentById(classId: ClassId, id: string): { tree: TalentTree; talent: Talent } | null {
  for (const tree of TALENT_TREES[classId]) {
    const talent = tree.talents.find((x) => x.id === id);
    if (talent) return { tree, talent };
  }
  return null;
}

export function pointsAvailable(level: number): number {
  return Math.max(0, Math.min(MAX_LEVEL, level) - 1);
}

export function pointsSpent(points: TalentPoints): number {
  return Object.values(points).reduce((a, b) => a + b, 0);
}

export function treePoints(tree: TalentTree, points: TalentPoints): number {
  return tree.talents.reduce((sum, x) => sum + (points[x.id] ?? 0), 0);
}

/** Why a point can't go into this talent now, or null. */
export function cannotAdd(classId: ClassId, level: number, points: TalentPoints, id: string): string | null {
  const hit = talentById(classId, id);
  if (!hit) return 'Ukjent talent.';
  if (pointsSpent(points) >= pointsAvailable(level)) return 'Ingen ledige poeng.';
  if ((points[id] ?? 0) >= hit.talent.maxRank) return 'Fullt.';
  const below = hit.tree.talents.filter((x) => x.tier < hit.talent.tier).reduce((s, x) => s + (points[x.id] ?? 0), 0);
  if (below < (hit.talent.tier - 1) * POINTS_PER_TIER) return `Trenger ${(hit.talent.tier - 1) * POINTS_PER_TIER} poeng i ${hit.tree.name} først.`;
  return null;
}

/** Problems with a whole allocation (the server checks this). */
export function talentProblems(classId: ClassId, level: number, points: TalentPoints): string[] {
  const out: string[] = [];
  if (pointsSpent(points) > pointsAvailable(level)) out.push('For mange talentpoeng.');
  for (const [id, n] of Object.entries(points)) {
    const hit = talentById(classId, id);
    if (!hit) {
      out.push(`Ukjent talent ${id}.`);
      continue;
    }
    if (n < 0 || n > hit.talent.maxRank || !Number.isInteger(n)) out.push(`Ugyldig rang på ${hit.talent.name}.`);
    if (n > 0) {
      const below = hit.tree.talents.filter((x) => x.tier < hit.talent.tier).reduce((s, x) => s + (points[x.id] ?? 0), 0);
      if (below < (hit.talent.tier - 1) * POINTS_PER_TIER) out.push(`${hit.talent.name} mangler poeng under seg.`);
    }
  }
  return out;
}

export function talentMods(classId: ClassId, points: TalentPoints): { mods: StatMods; abilityMods: Record<string, AbilityMod> } {
  const mods: StatMods = {};
  const abilityMods: Record<string, AbilityMod> = {};
  for (const tree of TALENT_TREES[classId]) {
    for (const talent of tree.talents) {
      const n = points[talent.id] ?? 0;
      if (n <= 0) continue;
      if (talent.mods) addMods(mods, talent.mods, n);
      for (const [aid, m] of Object.entries(talent.abilityMods ?? {})) {
        const cur = (abilityMods[aid] ??= {});
        cur.damage = (cur.damage ?? 0) + (m.damage ?? 0) * n;
        cur.cooldown = (cur.cooldown ?? 0) + (m.cooldown ?? 0) * n;
      }
    }
  }
  return { mods, abilityMods };
}
