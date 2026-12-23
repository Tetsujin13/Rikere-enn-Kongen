// PvE dungeons and keeps with four difficulties, WoW style:
// Normal → Elite → Heroisk → Mytisk. Each one up hits harder, has more
// elites and stronger bosses, and drops better loot: higher item level,
// rarer items, more of them. Mytisk adds this week's affixes.
//
// The nine places themselves are drawn in dungeon/samples.ts, so every player
// (and the server) gets the same dungeon.

import { MONSTERS } from './content';
import { toCastle, type Dungeon as Plan } from './dungeon/dungeon';
import { SAMPLES } from './dungeon/samples';
import { createRng, hashString } from './rng';
import { MAX_LEVEL } from './rules';
import type { Castle } from './types';
import type { Rarity } from './hero/items';

export type Difficulty = 'normal' | 'elite' | 'heroic' | 'mythic';
export const DIFFICULTIES: readonly Difficulty[] = ['normal', 'elite', 'heroic', 'mythic'];

export interface DifficultyDef {
  name: string;
  /** Monster levels above your hero (or the dungeon's own level). */
  levelBonus: number;
  /** Monster health and damage on top of the level. */
  hp: number;
  damage: number;
  /** Share of ordinary monsters promoted to elites. */
  eliteShare: number;
  /** Loot: rarer rolls, higher item level, extra pieces, a floor on rarity. */
  luck: number;
  itemLevelBonus: number;
  extraDrops: number;
  minRarity: Rarity;
  gold: number;
  xp: number;
  color: string;
}

export const DIFFICULTY: Record<Difficulty, DifficultyDef> = {
  normal: { name: 'Normal', levelBonus: 0, hp: 1, damage: 1, eliteShare: 0, luck: 1, itemLevelBonus: 0, extraDrops: 0, minRarity: 'common', gold: 1, xp: 1, color: '#d8d0c0' },
  elite: { name: 'Elite', levelBonus: 1, hp: 1.3, damage: 1.15, eliteShare: 0.2, luck: 1.6, itemLevelBonus: 1, extraDrops: 1, minRarity: 'uncommon', gold: 1.6, xp: 1.35, color: '#6fd36b' },
  heroic: { name: 'Heroisk', levelBonus: 3, hp: 1.6, damage: 1.35, eliteShare: 0.35, luck: 2.4, itemLevelBonus: 3, extraDrops: 1, minRarity: 'rare', gold: 2.4, xp: 1.8, color: '#5aa8ff' },
  mythic: { name: 'Mytisk', levelBonus: 5, hp: 2.1, damage: 1.6, eliteShare: 0.5, luck: 3.5, itemLevelBonus: 5, extraDrops: 2, minRarity: 'epic', gold: 3.5, xp: 2.5, color: '#c77dff' },
};

/** Mythic affixes: two each week, one "Forsterket"/"Tyrannisk" and one more. */
export type Affix = 'fortified' | 'tyrannical' | 'raging' | 'bolstering' | 'volcanic';
export const AFFIX_INFO: Record<Affix, { name: string; text: string; icon: string }> = {
  fortified: { name: 'Forsterket', text: 'Vanlige monstre har 20 % mer liv og slår 20 % hardere.', icon: '🛡️' },
  tyrannical: { name: 'Tyrannisk', text: 'Bosser og eliter har 30 % mer liv og slår 15 % hardere.', icon: '👑' },
  raging: { name: 'Rasende', text: 'Monstre under 30 % liv blir rasende og slår 50 % hardere.', icon: '😡' },
  bolstering: { name: 'Styrkende', text: 'Når et monster dør, får de rundt det mer liv og kraft.', icon: '💪' },
  volcanic: { name: 'Vulkansk', text: 'I kamp spruter lava opp under heltene. Se etter de røde ringene!', icon: '🌋' },
};

/** The week's two affixes (the same for everyone, from the ISO week). */
export function weeklyAffixes(weekKey: string): Affix[] {
  const rng = createRng(hashString(`affix:${weekKey}`));
  const big: Affix = rng.next() < 0.5 ? 'fortified' : 'tyrannical';
  const small: Affix[] = ['raging', 'bolstering', 'volcanic'];
  return [big, small[Math.floor(rng.next() * small.length)] as Affix];
}

/** "2026-W49": the ISO week of a date. */
export function weekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export interface Dungeon {
  id: string;
  name: string;
  blurb: string;
  /** How much is in the vault. */
  size: number;
  /** Monsters are never below this level. */
  minLevel: number;
  /** The place itself: rooms, peoples and traps. */
  plan: Plan;
}

const place = (id: string, size: number, minLevel: number, blurb: string): Dungeon => {
  const plan = SAMPLES.find((s) => s.id === id)!;
  return { id, name: plan.name, blurb, size, minLevel, plan };
};
/** The nine, from the friendliest to the hottest. */
export const DUNGEONS: readonly Dungeon[] = [
  place('taakeskogen', 3, 1, 'Trærne flytter på seg når du ikke ser. De minste har klubber. Bra første tur.'),
  place('klokketaarnet', 4, 1, 'Munkene ringer inn til kamp. Følg trappene opp til klokka.'),
  place('kruttgangen', 4, 1, 'Lunter, krutt og korte pauser. Billene er raskere enn deg.'),
  place('lysgrotta', 5, 1, 'Alt som lyser her nede, er i live. Noe av det er sint.'),
  place('solkammeret', 6, 1, 'Faraoen skulle hvile evig. Det var før du kom.'),
  place('druknedepalass', 7, 1, 'Hoffet danser fortsatt, bare våtere. Pust med magen.'),
  place('askedypet', 8, 1, 'Asken legger seg aldri helt til ro. Det gjør ikke de døde heller.'),
  place('frostborgen', 9, 1, 'Jotunkongen samler på helter. Han har dem på rekke, i is.'),
  place('slaggsmia', 10, 1, 'Smimesteren har ventet på noe å banke på. Ta med vann.'),
];

export const dungeonById = (id: string): Dungeon | undefined => DUNGEONS.find((d) => d.id === id);

/** Record and server key: "dng:<id>:<difficulty>". */
export const dungeonKey = (id: string, d: Difficulty): string => `dng:${id}:${d}`;

export function parseDungeonKey(key: string): { dungeon: Dungeon; difficulty: Difficulty } | null {
  const [tag, id, diff] = key.split(':');
  const dungeon = tag === 'dng' && id ? dungeonById(id) : undefined;
  if (!dungeon || !DIFFICULTIES.includes(diff as Difficulty)) return null;
  return { dungeon, difficulty: diff as Difficulty };
}

/** The difficulty you must clear first (null for Normal). */
export const previousDifficulty = (d: Difficulty): Difficulty | null => (d === 'normal' ? null : (DIFFICULTIES[DIFFICULTIES.indexOf(d) - 1] as Difficulty));

/** Monster level for a hero of this level. */
export function dungeonMonsterLevel(dungeon: Dungeon, d: Difficulty, heroLevel: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.max(dungeon.minLevel, heroLevel) + DIFFICULTY[d].levelBonus));
}

const castleCache = new Map<string, Castle>();

/** The dungeon at a difficulty: the same halls, with more elites the harder it gets. */
export function dungeonCastle(dungeon: Dungeon, d: Difficulty): Castle {
  const key = `${dungeon.id}:${d}`;
  const cached = castleCache.get(key);
  if (cached) return structuredClone(cached);
  const castle = toCastle(dungeon.plan);
  castle.id = `dungeon-${dungeon.id}`;
  delete castle.monsterLevel;
  // Harder: promote some to elites (always the same ones). A third of the share: an elite counts for many here.
  const share = DIFFICULTY[d].eliteShare / 3;
  const rng = createRng(hashString(`${dungeon.id}:elites`));
  for (const p of castle.layout!.placements) {
    if (p.kind !== 'monster' || p.elite || MONSTERS[p.type].boss) continue;
    if (rng.next() < share) p.elite = true;
  }
  castleCache.set(key, castle);
  return structuredClone(castle);
}

/** Gold for a dungeon run: the AI vault scale times the difficulty. */
export function dungeonGold(dungeon: Dungeon, d: Difficulty, stars: number, roomGold: number, firstClear: boolean): number {
  const vault = 60 + dungeon.size * 40;
  const starShare = [0, 0.4, 0.7, 1][stars] ?? 0;
  return Math.round((roomGold + vault * starShare * (firstClear ? 2 : 1)) * DIFFICULTY[d].gold);
}
