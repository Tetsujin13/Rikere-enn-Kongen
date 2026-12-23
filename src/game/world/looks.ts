// How each place looks: its surfaces, its light, and what stands in it.

import type { TilesetId } from '../../core/dungeon/tilesets';
import type { Surface } from './kit';

export interface Look {
  /** Built walls and vaults, natural rock with a roof, or rock under the open sky. */
  style: 'masonry' | 'cave' | 'open';
  wall: Surface;
  trim: Surface;
  /** Dressed stone without joints. */
  stone: Surface;
  floor: Surface;
  /** Drifts over the floor in patches and along the walls. */
  over?: Surface;
  overMuch?: number;
  roof: Surface;
  /** Flat ceilings and side aisles. */
  boards: Surface;
  wallPer: number;
  floorPer: number;
  /** Lava, water or none, in coves beyond the edge of the floor. */
  pool?: 'lava' | 'water' | 'ice';
  poolMuch?: number;
  fog: number;
  near: number;
  far: number;
  sky: number;
  bounce: number;
  hemi: number;
  sun: number;
  sunPower: number;
  /** Colour from horizon to top, where the sky is open. */
  dome?: { low: number; mid: number; top: number; sun?: number; stars?: boolean; aurora?: boolean; clouds?: number };
  air: { kind: 'dust' | 'leaves' | 'bubbles' | 'snow' | 'embers' | 'spores' | 'sand'; color: number; many: number };
  caustics?: number;
}

export const LOOKS: Record<TilesetId, Look> = {
  solkloster: { style: 'masonry', wall: 'sol_wall', trim: 'sol_trim', stone: 'sol_stone', floor: 'sol_floor', roof: 'sol_vault', boards: 'planks', wallPer: 5, floorPer: 5, fog: 0x4a4258, near: 30, far: 150, sky: 0xc4cdea, bounce: 0xa08a78, hemi: 1.45, sun: 0xffe2b8, sunPower: 1.1, air: { kind: 'dust', color: 0xffe0a8, many: 260 } },
  gruve: { style: 'cave', wall: 'gruve_wall', trim: 'planks', stone: 'planks', floor: 'gruve_floor', roof: 'gruve_wall', boards: 'planks', wallPer: 7, floorPer: 6, fog: 0x3a3040, near: 22, far: 120, sky: 0x9aa8dc, bounce: 0x8a6c5c, hemi: 2.0, sun: 0xffcf9a, sunPower: 1.0, air: { kind: 'dust', color: 0xe0b890, many: 260 } },
  krypt: { style: 'masonry', wall: 'krypt_wall', trim: 'krypt_trim', stone: 'krypt_stone', floor: 'krypt_floor', roof: 'krypt_vault', boards: 'krypt_vault', wallPer: 5, floorPer: 5, fog: 0x24323e, near: 20, far: 110, sky: 0x8fa8d8, bounce: 0x6a7484, hemi: 1.95, sun: 0xd8dcff, sunPower: 0.9, air: { kind: 'spores', color: 0x8affc8, many: 160 } },
  grotte: { style: 'cave', wall: 'grotte_wall', trim: 'grotte_wall', stone: 'grotte_wall', floor: 'grotte_floor', roof: 'grotte_wall', boards: 'grotte_wall', wallPer: 7, floorPer: 6, pool: 'water', poolMuch: 0.5, fog: 0x1f4458, near: 20, far: 115, sky: 0x9accf0, bounce: 0x6a9a98, hemi: 2.5, sun: 0xd0f0ff, sunPower: 0.95, air: { kind: 'spores', color: 0x7affe8, many: 420 } },
  skog: { style: 'open', wall: 'skog_rock', trim: 'bark', stone: 'skog_rock', floor: 'skog_grass', over: 'skog_dirt', overMuch: 0.42, roof: 'skog_rock', boards: 'planks', wallPer: 7, floorPer: 5, pool: 'water', poolMuch: 0.3, fog: 0x7fa8a4, near: 26, far: 135, sky: 0xc4dcf0, bounce: 0x5a7a48, hemi: 1.15, sun: 0xffe2a8, sunPower: 1.7, dome: { low: 0xf4dca8, mid: 0x8fc0d8, top: 0x3f78b8, sun: 0xfff0c0, clouds: 0.75 }, air: { kind: 'leaves', color: 0xf0b850, many: 220 } },
  pyramide: { style: 'masonry', wall: 'pyr_wall', trim: 'pyr_trim', stone: 'pyr_stone', floor: 'pyr_floor', over: 'pyr_sand', overMuch: 0.46, roof: 'pyr_wall', boards: 'pyr_stone', wallPer: 6, floorPer: 6, fog: 0x7a4e3c, near: 26, far: 140, sky: 0xf4d8b0, bounce: 0xc08a58, hemi: 1.4, sun: 0xffe0a0, sunPower: 1.3, air: { kind: 'sand', color: 0xffd890, many: 420 } },
  hav: { style: 'masonry', wall: 'hav_wall', trim: 'hav_trim', stone: 'hav_stone', floor: 'hav_floor', over: 'hav_sand', overMuch: 0.5, roof: 'hav_wall', boards: 'hav_wall', wallPer: 6, floorPer: 7, fog: 0x14587c, near: 8, far: 92, sky: 0x8ad8f4, bounce: 0x3a7a8a, hemi: 1.15, sun: 0xc0ecff, sunPower: 1.05, dome: { low: 0x14587c, mid: 0x2a90b0, top: 0xa8f4f4 }, air: { kind: 'bubbles', color: 0xd8fbff, many: 380 }, caustics: 0.8 },
  isen: { style: 'open', wall: 'is_wall', trim: 'is_stone', stone: 'is_stone', floor: 'is_floor', over: 'is_snow', overMuch: 0.6, roof: 'is_wall', boards: 'is_stone', wallPer: 7, floorPer: 6, pool: 'ice', poolMuch: 0.4, fog: 0x5a7ab4, near: 24, far: 130, sky: 0xb8d8ff, bounce: 0x7a98d0, hemi: 1.25, sun: 0xd8e8ff, sunPower: 0.95, dome: { low: 0x7a98d0, mid: 0x2a4a8e, top: 0x0e1c48, stars: true, aurora: true }, air: { kind: 'snow', color: 0xffffff, many: 900 } },
  slagg: { style: 'cave', wall: 'lava_wall', trim: 'lava_trim', stone: 'lava_stone', floor: 'lava_floor', roof: 'lava_wall', boards: 'lava_trim', wallPer: 7, floorPer: 7, pool: 'lava', poolMuch: 0.62, fog: 0x5a2a22, near: 20, far: 115, sky: 0xf0c4b0, bounce: 0xc06a44, hemi: 2.5, sun: 0xffb070, sunPower: 1.0, air: { kind: 'embers', color: 0xff8a30, many: 420 } },
};

/** The cloister's stone out in the evening sun: your own castle's yard. */
export const YARD: Partial<Look> = { over: 'skog_grass', overMuch: 0.06, fog: 0x9aa4b8, near: 45, far: 190, sky: 0xcfdcf4, bounce: 0xa08a68, hemi: 1.25, sun: 0xffdca4, sunPower: 1.9, dome: { low: 0xf6dcb0, mid: 0x7cb2e4, top: 0x2f66b8, sun: 0xffecc0, clouds: 0.7 }, air: { kind: 'leaves', color: 0xf0a040, many: 90 } };

/** Colours of light for each set. */
export const LIGHT: Record<TilesetId, { flame: number; lamp: number; second: number }> = {
  solkloster: { flame: 0xffc36a, lamp: 0xffc48a, second: 0x8fc4ff },
  gruve: { flame: 0xffb050, lamp: 0xffa860, second: 0x46b4ff },
  krypt: { flame: 0x8dffc0, lamp: 0x4fe0a0, second: 0x9a6cff },
  grotte: { flame: 0x7affe8, lamp: 0x3ad8d0, second: 0xb070ff },
  skog: { flame: 0xffc860, lamp: 0xffc070, second: 0x9affc0 },
  pyramide: { flame: 0xffb050, lamp: 0xffb468, second: 0x40e0d8 },
  hav: { flame: 0xc8fbff, lamp: 0x60d8f0, second: 0xffb0a0 },
  isen: { flame: 0x9ae8ff, lamp: 0x7ac8ff, second: 0xb8a0ff },
  slagg: { flame: 0xffa040, lamp: 0xff8a40, second: 0xff5a20 },
};

export { COMMON, DRESS, EDGES, LITTER, type Prop } from '../../core/dungeon/dressing';
