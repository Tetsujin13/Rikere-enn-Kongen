// Testbanen: a practice course drawn in metres (1 tile = 1 m, the hero is 1.8 m),
// to try the new sizes with the third-person camera before the castles are rebuilt.
//
//   start hall 8×8 → side corridor 3 m wide, 8 m long → medium room 12×12 (pillars, a pack)
//   → main corridor 6 m wide, 12 m long (spikes) → large room 16×20 (pillars, a pack, an elite troll)
//      ├ north: side corridor 3×4 m → small room 8×8 with a chest
//      ├ south: dead end 3 m wide, 12 m long with a chest at the end
//      └ east: main corridor 5 m wide, 10 m long → boss room 16×18 (the vault)

import type { Castle, CastleLayout, MonsterId, TilePos, TrapId } from '../types';

let n = 0;
const mon = (type: MonsterId, x: number, y: number, room: number, elite = false): CastleLayout['placements'][number] => ({ id: `g${n++}`, kind: 'monster', type, tile: { x, y }, room, ...(elite ? { elite } : {}) });
const trap = (type: TrapId, x: number, y: number, room: number): CastleLayout['placements'][number] => ({ id: `g${n++}`, kind: 'trap', type, tile: { x, y }, room });
const pillar = (x: number, y: number): TilePos => ({ x, y });

export const GYM_LAYOUT: CastleLayout = {
  areas: [
    { x: 10, y: 62, w: 8, h: 8, room: 0 }, // start hall 8×8
    { x: 12, y: 54, w: 3, h: 8, room: 1 }, // side corridor 3 m wide, 8 m long
    { x: 7, y: 42, w: 12, h: 12, room: 2 }, // medium room 12×12
    { x: 19, y: 45, w: 12, h: 6, room: 3 }, // main corridor 6 m wide, 12 m long
    { x: 31, y: 38, w: 16, h: 20, room: 4 }, // large room 16×20
    { x: 37, y: 34, w: 3, h: 4, room: 5 }, // side corridor 3 × 4 m
    { x: 34, y: 26, w: 8, h: 8, room: 6 }, // small room 8×8
    { x: 38, y: 58, w: 3, h: 12, room: 7 }, // dead end 3 m wide, 12 m long
    { x: 47, y: 45, w: 10, h: 5, room: 8 }, // main corridor 5 m wide, 10 m long
    { x: 57, y: 38, w: 16, h: 18, room: 9 }, // boss room 16×18
  ],
  pillars: [
    pillar(9, 44),
    pillar(15, 44),
    pillar(9, 50),
    pillar(15, 50),
    pillar(34, 42),
    pillar(42, 42),
    pillar(34, 48),
    pillar(42, 48),
    pillar(34, 53),
    pillar(42, 53),
    pillar(60, 41),
    pillar(68, 41),
    pillar(60, 51),
    pillar(68, 51),
  ],
  start: { x: 14, y: 67 },
  vault: { x: 64, y: 40 },
  placements: [
    // A pack of four in the medium room.
    mon('snotling', 12, 46, 2),
    mon('snotling', 13, 47, 2),
    mon('snotling', 11, 48, 2),
    mon('shield_guard', 12, 48, 2),
    trap('spikes', 25, 47, 3),
    trap('spikes', 25, 48, 3),
    // Five in the large room, led by an elite troll.
    mon('troll', 39, 45, 4, true),
    mon('snotling', 38, 47, 4),
    mon('snotling', 40, 47, 4),
    mon('skeleton_archer', 44, 40, 4),
    mon('skeleton_archer', 45, 46, 4),
    trap('bonus_chest', 37, 28, 6),
    trap('spikes', 39, 62, 7),
    trap('bonus_chest', 39, 68, 7),
    // The boss and two helpers.
    mon('troll_chieftain', 64, 47, 9),
    mon('snotling', 61, 49, 9),
    mon('snotling', 67, 49, 9),
  ],
};

export const GYM_CASTLE: Castle = {
  schemaVersion: 3,
  id: 'gym',
  ownerId: null,
  name: 'Testbanen',
  version: 1,
  heartLevel: 10,
  validation: null,
  rooms: [],
  layout: GYM_LAYOUT,
};
