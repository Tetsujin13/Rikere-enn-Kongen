// How each place looks: its surfaces, its light, and what stands in it.

import type { DecorId, TilesetId } from '../../core/dungeon/tilesets';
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

/** [kit, piece, size]; a lamp colour makes it shine. */
export type Prop = [kit: string, part: string, size: number, lamp?: number, power?: number];
const f = (part: string, size = 1, lamp?: number, power?: number): Prop => ['felles', part, size, lamp, power];

export const DRESS: Record<TilesetId, Partial<Record<DecorId, Prop[]>>> = {
  solkloster: {
    tre: [['skog', 'host', 0.8]], busk: [['skog', 'busk', 0.8]], stein: [['solkloster', 'ruin', 0.8]], ruin: [['solkloster', 'ruin', 1.1]], statue: [['solkloster', 'statue', 1]], merke: [['solkloster', 'klokke', 1]], merke2: [['solkloster', 'pult', 1]], lykt: [['solkloster', 'lysestake', 1, 0xffc48a, 0.9]],
  },
  gruve: { tre: [['gruve', 'dryppstein', 1.2]], busk: [['gruve', 'stein0', 0.5]], stein: [['gruve', 'stein0', 1], ['gruve', 'stein1', 1]], ruin: [['gruve', 'stein1', 1.4]], statue: [['gruve', 'statue', 1]], merke: [['gruve', 'vogn', 1, 0x46b4ff, 0.6]], merke2: [['gruve', 'hakke', 1, 0xffa860, 0.8]], lykt: [['gruve', 'hakke', 1, 0xffa860, 0.9]] },
  krypt: { tre: [['krypt', 'skallepilar', 1, 0x4fe0a0, 0.9]], busk: [f('hodeskaller', 0.8)], stein: [['krypt', 'gravstein', 1]], ruin: [['krypt', 'gravstein', 1.2]], statue: [['krypt', 'statue', 1, 0x4fe0a0, 0.8]], merke: [['krypt', 'gargoyle', 1]], merke2: [['krypt', 'skallepilar', 1, 0x4fe0a0, 0.9]], lykt: [['krypt', 'skallepilar', 0.8, 0x4fe0a0, 0.9]], kiste: [['krypt', 'gravkiste', 1]], krukke: [['krypt', 'urne', 0.8]] },
  grotte: { tre: [['grotte', 'storsopp', 1, 0x40b0ff, 0.9]], busk: [['grotte', 'bregne', 1], ['grotte', 'sopper', 0.7, 0xb070ff, 0.4]], stein: [['grotte', 'stein0', 1], ['grotte', 'stein1', 1]], ruin: [['grotte', 'dryppstein', 1.1]], statue: [['grotte', 'statue', 1, 0x3ad8d0, 0.8]], merke: [['grotte', 'storsopp', 1.3, 0x40b0ff, 1]], merke2: [['grotte', 'rot', 1.3]], lykt: [['grotte', 'sopper', 1, 0xff8ad8, 1]], krystall: [['grotte', 'krystall', 1, 0x3affe0, 1]] },
  skog: { tre: [['skog', 'eik', 1], ['skog', 'host', 1], ['skog', 'gran', 1.1]], busk: [['skog', 'busk', 1], ['skog', 'hostbusk', 1], ['skog', 'bregne', 1.1]], stein: [['skog', 'stein0', 1], ['skog', 'stein1', 1]], ruin: [['skog', 'ruin', 1]], statue: [['skog', 'statue', 1]], merke: [['skog', 'runestein', 1.1, 0x9affc0, 0.7]], merke2: [['skog', 'stubbe', 1.1]], lykt: [['skog', 'lyktestolpe', 1, 0xffc070, 1.1]], krukke: [['skog', 'stokk', 0.9]] },
  pyramide: { tre: [['pyramide', 'palme', 1]], busk: [['pyramide', 'sandhaug', 0.8]], stein: [['pyramide', 'blokker', 0.8]], ruin: [['pyramide', 'blokker', 1.1]], statue: [['pyramide', 'statue', 1.1, 0xffb468, 0.4]], merke: [['pyramide', 'obelisk', 1, 0x40e0d8, 0.5]], merke2: [['pyramide', 'sarkofag', 1.1]], fakkel: [['pyramide', 'fat', 1.1, 0xffb468, 0.9]], lykt: [['pyramide', 'fat', 0.8, 0xffb468, 0.5]], kiste: [['pyramide', 'sarkofag', 1]], krukke: [['pyramide', 'krukke', 1]] },
  hav: { tre: [['hav', 'tang', 1.5]], busk: [['hav', 'korall1', 1], ['hav', 'korall0', 0.8], ['hav', 'tang', 0.7]], stein: [['hav', 'stein0', 1], ['hav', 'stein1', 1]], ruin: [['hav', 'ribbein', 1]], statue: [['hav', 'statue', 1.1]], merke: [['hav', 'anker', 1]], merke2: [['hav', 'ribbein', 1.2]], fakkel: [['hav', 'musling', 1.3, 0x6ac8dc, 0.8]], lykt: [['hav', 'musling', 1, 0x6ac8dc, 0.55]], krukke: [['hav', 'amfora', 1]], krystall: [['hav', 'korall0', 1.2]] },
  isen: { tre: [['isen', 'snogran', 1.1]], busk: [['isen', 'snohaug', 1]], stein: [['isen', 'stein0', 1], ['isen', 'stein1', 1]], ruin: [['isen', 'istapp', 0.9]], statue: [['isen', 'statue', 1.1, 0x7ac8ff, 0.5]], merke: [['isen', 'runestein', 1.1, 0x9af0ff, 0.7]], merke2: [['isen', 'istapp', 1.2]], lykt: [['isen', 'iskrystall', 0.8, 0x7ac8ff, 0.5]], krystall: [['isen', 'iskrystall', 1.1, 0x9a8aff, 0.55]] },
  slagg: { tre: [['slagg', 'pigg', 1.2]], busk: [['slagg', 'stein0', 0.5]], stein: [['slagg', 'stein0', 1, 0xff6a20, 0.4], ['slagg', 'stein1', 1, 0xff6a20, 0.4]], ruin: [['slagg', 'pigg', 0.9]], statue: [['slagg', 'statue', 1.1]], merke: [['slagg', 'ovn', 1, 0xff8a40, 1.5]], merke2: [['slagg', 'ambolt', 1.1, 0xff8a40, 0.4]], lykt: [['slagg', 'digel', 0.9, 0xff8a40, 1.1]], krukke: [['slagg', 'barrer', 1]], vaapen: [f('vaapen')] },
};
export const COMMON: Partial<Record<DecorId, Prop[]>> = { krystall: [['gruve', 'krystall', 1, 0x46b4ff, 0.9]], kiste: [['krypt', 'gravkiste', 1]], krukke: [f('krukke')], vaapen: [f('vaapen')], benk: [f('benk')], bord: [f('bord', 1, 0xffc070, 0.4)], bein: [f('bein')] };

/** What gathers along the walls: weight, then the piece. */
export const EDGES: Record<TilesetId, [number, Prop][]> = {
  solkloster: [[3, ['solkloster', 'lysestake', 0.8, 0xffc48a, 0.5]], [2, f('krukke', 0.9)], [2, f('kasse', 0.7)], [1, f('toenne', 0.9)], [1, ['solkloster', 'ruin', 0.5]]],
  gruve: [[4, ['gruve', 'stein0', 0.55]], [4, ['gruve', 'stein1', 0.5]], [2, ['gruve', 'krystall', 0.5, 0x46b4ff, 0.5]], [2, ['gruve', 'dryppstein', 0.45]], [2, f('kasse', 0.8)], [2, f('toenne')], [1, ['gruve', 'hakke', 0.8, 0xffa860, 0.5]]],
  krypt: [[3, f('hodeskaller', 0.8)], [3, f('bein')], [2, ['krypt', 'urne', 0.8]], [2, ['krypt', 'gravstein', 0.8]]],
  grotte: [[4, ['grotte', 'stein0', 0.5]], [4, ['grotte', 'sopper', 0.6, 0xff8ad8, 0.5]], [4, ['grotte', 'bregne', 0.8]], [3, ['grotte', 'dryppstein', 0.5]], [2, ['grotte', 'krystall', 0.5, 0x3affe0, 0.5]], [1, ['grotte', 'storsopp', 0.45, 0x40b0ff, 0.4]]],
  skog: [[4, ['skog', 'busk', 0.8]], [4, ['skog', 'bregne', 0.9]], [3, ['skog', 'hostbusk', 0.7]], [3, ['skog', 'stein0', 0.6]], [2, ['skog', 'stein1', 0.6]], [1, ['skog', 'stubbe', 0.7]], [1, ['skog', 'stokk', 0.7]]],
  pyramide: [[5, ['pyramide', 'sandhaug', 0.8]], [3, ['pyramide', 'krukke', 0.8]], [2, ['pyramide', 'blokker', 0.55]], [2, ['pyramide', 'fat', 0.8, 0xffb468, 0.7]]],
  hav: [[4, ['hav', 'tang', 0.8]], [4, ['hav', 'korall1', 0.8]], [4, ['hav', 'korall0', 0.7]], [2, ['hav', 'amfora', 0.9]], [2, ['hav', 'stein0', 0.6]], [1, ['hav', 'musling', 0.8, 0x6ac8dc, 0.35]]],
  isen: [[5, ['isen', 'snohaug', 0.8]], [3, ['isen', 'stein1', 0.6]], [3, ['isen', 'istapp', 0.45]], [2, ['isen', 'iskrystall', 0.5, 0x7ac8ff, 0.45]]],
  slagg: [[4, ['slagg', 'stein0', 0.5, 0xff6a20, 0.3]], [3, ['slagg', 'pigg', 0.5]], [2, ['slagg', 'barrer', 0.8]], [1, ['slagg', 'digel', 0.7, 0xff8a40, 0.7]], [1, f('toenne')]],
};

const s = (part: string, size = 1): Prop => ['smaa', part, size];
/** What lies about in the middle of the rooms, to look at and walk over: weight, then the piece. */
export const LITTER: Record<TilesetId, { many: number; list: [number, Prop][] }> = {
  solkloster: { many: 0.03, list: [[4, s('grus', 0.8)], [2, s('bok')], [3, s('kvist', 0.9)], [2, s('skaar')], [1, s('mynter', 0.8)], [2, s('halm')]] },
  gruve: { many: 0.05, list: [[5, s('grusmork')], [4, s('grusrod')], [2, s('halm')], [2, s('tau')], [1, s('mynter', 0.8)]] },
  krypt: { many: 0.045, list: [[5, s('grusmork')], [3, f('bein', 0.8)], [2, s('skaar')], [1, s('mynter', 0.8)], [2, f('hodeskaller', 0.5)]] },
  grotte: { many: 0.085, list: [[5, s('smaasopp', 1.2)], [4, s('grusblaa')], [6, s('tuer', 1.3)], [2, ['grotte', 'bregne', 0.5]]] },
  skog: { many: 0.05, list: [[5, s('kvist', 1.3)], [3, s('grusmork')], [3, ['skog', 'bregne', 0.6]], [2, ['skog', 'stein0', 0.2]]] },
  pyramide: { many: 0.045, list: [[5, s('sandtue', 1.4)], [4, s('grussand')], [2, s('skaar')], [2, s('mynter')]] },
  hav: { many: 0.055, list: [[4, s('skjell', 1.2)], [3, s('grusblaa', 0.9)], [3, ['hav', 'korall1', 0.35]], [2, ['hav', 'tang', 0.4]], [1, s('mynter')]] },
  isen: { many: 0.05, list: [[4, s('isbiter', 1.2)], [5, s('snotue', 1.6)], [2, s('grusblaa', 0.9)]] },
  slagg: { many: 0.055, list: [[5, s('glor', 1.2)], [5, s('grusrod', 1.1)], [1, s('tau')], [1, s('mynter')]] },
};
