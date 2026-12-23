// Klostersalen: the first room in real World of Warcraft size, to test running,
// fighting and kiting before whole dungeons are built from the same measures.
//
//   porch 15 × 12 m → passage 11 m wide, 16 m long → hall 45 × 75 m → apse with the vault
//
// The hall has two rows of piers (nave 21 m, aisles 10 m each). Four packs
// stand at least 22 m apart, so one can be pulled at a time: monsters notice
// you at 16 m and wake friends within 8 m. The boss waits in front of the apse.

import type { Castle, CastleLayout, MonsterId, TilePos } from '../types';

/** The hall's floor, in tiles. */
export const HALL = { x: 55, y: 26, w: 45, h: 75, cx: 77.5 } as const;

let n = 0;
const mon = (type: MonsterId, x: number, y: number): CastleLayout['placements'][number] => ({ id: `h${n++}`, kind: 'monster', type, tile: { x, y }, room: 2 });

/** 3 × 3 m piers: four 2 × 2 blocks that overlap in the middle. */
const pier = (cx: number, cy: number): TilePos[] => [
  { x: cx - 1, y: cy - 1 },
  { x: cx, y: cy - 1 },
  { x: cx - 1, y: cy },
  { x: cx, y: cy },
];
/** Centre tiles of the piers. */
export const PIERS: TilePos[] = [33, 45, 57, 69, 81, 93].flatMap((y) => [
  { x: 65, y },
  { x: 89, y },
]);

export const HALL_LAYOUT: CastleLayout = {
  look: 'monastery',
  areas: [
    { x: 70, y: 117, w: 15, h: 12, room: 0, ceiling: 7 }, // porch
    { x: 72, y: 101, w: 11, h: 16, room: 1, ceiling: 7 }, // passage
    { x: HALL.x, y: HALL.y, w: HALL.w, h: HALL.h, room: 2, ceiling: 15 }, // the hall
    { x: 68, y: 15, w: 19, h: 11, room: 2, ceiling: 11 }, // apse (same room, so the boss can follow you in)
  ],
  pillars: PIERS.flatMap((p) => pier(p.x, p.y)),
  start: { x: 77, y: 124 },
  vault: { x: 77, y: 18 },
  placements: [
    // First pack, in the nave: four little ones and a shield guard.
    mon('snotling', 75, 82),
    mon('snotling', 79, 82),
    mon('snotling', 73, 80),
    mon('snotling', 81, 80),
    mon('shield_guard', 77, 79),
    // West: two archers behind three runners.
    mon('snotling', 60, 64),
    mon('snotling', 63, 63),
    mon('snotling', 58, 62),
    mon('skeleton_archer', 58, 58),
    mon('skeleton_archer', 62, 58),
    // East: a healer, an imp and four little ones.
    mon('snotling', 92, 64),
    mon('snotling', 95, 63),
    mon('snotling', 91, 61),
    mon('snotling', 97, 61),
    mon('shaman', 94, 58),
    mon('fire_imp', 96, 58),
    // Before the boss: a troll with company.
    mon('troll', 77, 49),
    mon('snotling', 74, 51),
    mon('snotling', 80, 51),
    mon('snotling', 73, 48),
    mon('snotling', 81, 48),
    mon('bomb_beetle', 77, 46),
    // The boss.
    mon('troll_chieftain', 77, 31),
  ],
};

export const HALL_CASTLE: Castle = {
  schemaVersion: 3,
  id: 'klostersal',
  ownerId: null,
  name: 'Klostersalen',
  version: 1,
  heartLevel: 10,
  validation: null,
  scale: 'wow',
  monsterLevel: 30,
  rooms: [],
  layout: HALL_LAYOUT,
};
