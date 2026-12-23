// The pictures of the nine places, and who rules each of them.
import { MOB_IDS, mobDef, type MobId } from '../core/mobs';
import type { TilesetId } from '../core/dungeon/tilesets';

const PICS = import.meta.glob('../assets/places/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const placePicture = (set: TilesetId): string => PICS[`../assets/places/${set}.webp`] ?? '';
export const bossOf = (set: TilesetId): MobId => MOB_IDS.find((m) => mobDef(m).faction === set && mobDef(m).boss)!;
