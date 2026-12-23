// What stands in each place: the pieces behind every decoration, what gathers
// along the walls and what lies about. The simulation reads this too, so what
// you see is what you bump into.

import type { DecorId, TilesetId } from './tilesets';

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

/** One sculpted piece of something set out: where it stands within it, how it is turned and how big. */
export interface Part { p: Prop; dx: number; dy: number; dz: number; yaw: number; size: number }

/** What a piece of decoration is made of. (Carpets and the frame of a stall are drawn by hand: see SOLID_DECOR.) */
export function partsOf(set: TilesetId, piece: DecorId, seed: number): Part[] {
  const at = (p: Prop, dx: number, dy: number, dz: number, yaw: number, size: number): Part => ({ p, dx, dy, dz, yaw, size });
  switch (piece) {
    case 'kasser': return [at(f('kasse'), -0.3, 0, 0.05, 0.12, 0.95), at(f('kasse'), 0.62, 0, 0.12, -0.3, 0.66), at(f('kasse'), -0.24, 0.93, 0.02, 0.5, 0.6)];
    case 'toenner': return [at(f('toenne'), -0.45, 0, 0, 0, 0.95), at(f('toenne'), 0.5, 0, 0.18, 1, 0.88), at(f('toenne'), 0.05, 0, -0.75, 2, 1)];
    case 'teppe': return [];
    case 'bod': return [at(f('kasse'), -1.1, 0, -0.5, 0.2, 0.7), at(f('toenne'), 1.2, 0, -0.5, 0.2, 0.75)];
    case 'esse': return [at(['slagg', 'ovn', 1], 0, 0, 0, 0, 0.95), at(['slagg', 'ambolt', 1], 2.7, 0, 2.7, 0.1, 0.78), at(f('toenne'), -1.9, 0, 0.7, 0.4, 0.8)];
  }
  const list = DRESS[set][piece] ?? COMMON[piece] ?? (piece === 'fakkel' ? [f('fyrfat', 1.05)] : null);
  if (!list) return [];
  const p = list[seed % list.length]!;
  if (piece === 'krukke' && p[1] !== 'stokk' && p[1] !== 'barrer') return [at(p, -0.35, 0, 0.1, 0, 1), at(p, 0.45, 0, -0.05, 1.3, 0.8), at(p, 0.1, 0, 0.62, 2.4, 0.62)];
  return [at(p, 0, 0, 0, 0, 1)];
}

/** Boxes of what is built from boards rather than sculpted: x, z, half width, half depth, from, to. */
export const SOLID_DECOR: Partial<Record<DecorId, [number, number, number, number, number, number][]>> = {
  bod: [[0, 0.78, 1.75, 0.45, 0, 1.02], [-1.7, -0.9, 0.09, 0.09, 0, 2.9], [1.7, -0.9, 0.09, 0.09, 0, 2.9], [0, 0.1, 2, 1.3, 2.35, 2.68]],
};

/** Plants and drifts you walk straight through. */
export const SOFT: ReadonlySet<string> = new Set(['busk', 'hostbusk', 'bregne', 'tang', 'sandhaug', 'snohaug', 'rot']);
/** Wood and clay: one blow and it is in pieces. */
export const BRITTLE: ReadonlySet<string> = new Set(['kasse', 'toenne', 'krukke', 'urne', 'amfora']);
