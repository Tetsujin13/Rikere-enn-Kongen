// PvE dungeons and keeps with four difficulties, WoW style:
// Normal → Elite → Heroisk → Mytisk. Each one up hits harder, has more
// elites and stronger bosses, and drops better loot: higher item level,
// rarer items, more of them. Mytisk adds this week's affixes.
//
// The castles are built by the AI generator from fixed seeds, so every
// player (and the server) gets the same dungeon.

import { generateAiCastle } from './ai/generator';
import type { PersonalityId } from './ai/personalities';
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
  kind: 'dungeon' | 'keep';
  blurb: string;
  /** Size: the AI generator's castle level (rooms, build points). */
  size: number;
  /** Monsters are never below this level. */
  minLevel: number;
  personality: PersonalityId;
  seed: number;
}

export const DUNGEONS: readonly Dungeon[] = [
  { id: 'snorrgruvene', name: 'Snørrgruvene', kind: 'dungeon', blurb: 'Klissete ganger der snørrklanen graver etter gull. Bra første tur.', size: 4, minLevel: 1, personality: 'snot', seed: 1101 },
  { id: 'pilhvelvet', name: 'Pilhvelvet', kind: 'dungeon', blurb: 'Skyttere på hver hylle. Hold deg i bevegelse og bruk skjold.', size: 5, minLevel: 4, personality: 'archers', seed: 2202 },
  { id: 'fellekjelleren', name: 'Fellekjelleren', kind: 'dungeon', blurb: 'Ingeniør Oops har bygget om kjelleren. Se hvor du tråkker.', size: 6, minLevel: 8, personality: 'trapper', seed: 3303 },
  { id: 'trollfestningen', name: 'Trollfestningen', kind: 'keep', blurb: 'En hel festning full av troll. Ta med en tank.', size: 8, minLevel: 12, personality: 'brutes', seed: 4404 },
  { id: 'askeborgen', name: 'Askeborgen', kind: 'keep', blurb: 'Ildheksas borg på toppen av vulkanen. Det blir varmt.', size: 9, minLevel: 18, personality: 'fire', seed: 5505 },
  { id: 'kongens-hvelv', name: 'Kongens hvelv', kind: 'keep', blurb: 'Den største skatten i riket. Bare for de modigste gruppene.', size: 10, minLevel: 25, personality: 'brutes', seed: 6606 },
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

/** The dungeon's castle at a difficulty: the same layout, with more elites the harder it gets. */
export function dungeonCastle(dungeon: Dungeon, d: Difficulty): Castle {
  const key = `${dungeon.id}:${d}`;
  const cached = castleCache.get(key);
  if (cached) return structuredClone(cached);
  const ai = generateAiCastle({ seed: dungeon.seed, level: dungeon.size, personality: dungeon.personality });
  const castle: Castle = structuredClone(ai.castle);
  castle.id = `dungeon-${dungeon.id}`;
  castle.name = dungeon.name;
  castle.ownerId = null;
  // Harder: promote some ordinary monsters to elites (always the same ones).
  const share = DIFFICULTY[d].eliteShare;
  if (share > 0) {
    const rng = createRng(hashString(`${dungeon.id}:elites`));
    for (const room of castle.rooms) {
      for (const p of room.placements) {
        if (p.kind !== 'monster' || p.elite || p.id === 'boss') continue;
        if (rng.next() < share) p.elite = true;
      }
    }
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
