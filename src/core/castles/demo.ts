// Hard-coded test castle that shows off all content: every room template,
// monster, trap and boss. Main route: Entrance → Corridor → Hall → Bridge →
// Cross → Longhall → Treasure room (final boss). Side routes: the Arena (an
// elite troll guarding a bonus chest), the Pillar hall, and an eastern loop
// through Dining hall, Corner, Maze and a second Hall (an elite archer
// guarding another bonus chest) into the Longhall.
// Below the hall a spiral stair leads to the cellar: a corridor, a crypt-like
// pillar hall and a secret room behind a cracked wall (with a trap door from
// the pillar hall above dropping right into it). Off the longhall a tower
// stair climbs to an arena with an elite troll and a chest.
// Placement tiles are local to each room template (before rotation).

import type { BossId, Castle, MonsterId, Placement, Rotation, TrapId } from '../types';
import { isBossRoom } from '../rooms';
import { migrateCastle } from '../castleMap';

let n = 0;
const mon = (type: MonsterId, x: number, y: number, elite = false): Placement => ({
  id: `m${++n}-${type}${elite ? '-elite' : ''}`,
  kind: 'monster',
  type,
  tile: { x, y },
  ...(elite ? { elite } : {}),
});
const trap = (type: TrapId, x: number, y: number, rotation: Rotation = 0): Placement => ({ id: `t${++n}-${type}`, kind: 'trap', type, tile: { x, y }, rotation });

const sleepy = [mon('snotling', 3, 2), mon('snotling', 9, 10), mon('snotling', 6, 6)];

// Drawn on the 13-tile design grid, then moved to the game grid.
const BASE: Castle = migrateCastle({
  schemaVersion: 1,
  id: 'demo-proveborgen',
  ownerId: null,
  name: 'Prøveborgen',
  version: 2,
  heartLevel: 3,
  rooms: [
    { id: 'inngang', template: 'entrance', cell: { x: 1, y: 5 }, rotation: 0, placements: [] },
    {
      id: 'korridor',
      template: 'corridor',
      cell: { x: 1, y: 4 },
      rotation: 0,
      placements: [trap('spikes', 5, 6), trap('spikes', 6, 6), trap('spikes', 7, 6), mon('snotling', 6, 3), mon('snotling', 4, 7)],
    },
    {
      id: 'hall',
      template: 'hall',
      cell: { x: 1, y: 3 },
      rotation: 0,
      placements: [mon('snotling', 4, 4), mon('snotling', 8, 4), mon('snotling', 5, 7), mon('snotling', 7, 7), mon('shaman', 6, 2), trap('slime', 6, 6)],
    },
    {
      id: 't-kryss',
      template: 'tjunction',
      cell: { x: 2, y: 3 },
      rotation: 0,
      placements: [trap('arrow_trap', 10, 5, 180), trap('bear_trap', 6, 6), mon('bomb_beetle', 8, 7)],
    },
    {
      id: 'arena',
      template: 'arena',
      cell: { x: 2, y: 4 },
      rotation: 90,
      placements: [mon('troll', 6, 6, true), mon('snotling', 4, 5), mon('snotling', 8, 7), trap('bonus_chest', 6, 2)],
    },
    {
      id: 'bro',
      template: 'bridge',
      cell: { x: 1, y: 2 },
      rotation: 0,
      placements: [mon('skeleton_archer', 3, 6), mon('skeleton_archer', 9, 6), trap('hamster_wheel', 6, 4, 90)],
    },
    {
      id: 'kors',
      template: 'cross',
      cell: { x: 1, y: 1 },
      rotation: 0,
      placements: [mon('bomb_beetle', 6, 2), mon('bomb_beetle', 10, 6), trap('bear_trap', 6, 9), trap('bear_trap', 4, 6)],
    },
    {
      id: 'soylesal',
      template: 'pillarhall',
      cell: { x: 0, y: 1 },
      rotation: 90,
      placements: [mon('mimic', 6, 6), ...sleepy.slice(0, 2)],
    },
    {
      id: 'langhall',
      template: 'longhall',
      cell: { x: 2, y: 1 },
      rotation: 0,
      placements: [
        mon('shield_guard', 8, 6),
        mon('shield_guard', 16, 6),
        mon('skeleton_archer', 22, 3),
        mon('skeleton_archer', 22, 9),
        trap('barricade', 11, 5),
        trap('barricade', 11, 6),
        trap('barricade', 11, 7),
        trap('powder_barrel', 14, 2),
        trap('powder_barrel', 20, 10),
        trap('spikes', 18, 6),
        trap('spikes', 19, 6),
      ],
    },
    {
      id: 'skattkammer',
      template: 'treasure',
      cell: { x: 3, y: 0 },
      rotation: 0,
      placements: [
        mon('troll_chieftain', 6, 5),
        trap('flamethrower', 1, 4, 0),
        trap('flamethrower', 11, 8, 180),
        trap('spikes', 5, 10),
        trap('spikes', 6, 10),
        trap('spikes', 7, 10),
      ],
    },
    {
      id: 'spisesal',
      template: 'dining',
      cell: { x: 3, y: 3 },
      rotation: 90,
      placements: [mon('fire_imp', 3, 6), mon('fire_imp', 9, 6), trap('powder_barrel', 3, 1), trap('powder_barrel', 9, 11), mon('mimic', 6, 10)],
    },
    {
      id: 'hjorne',
      template: 'corner',
      cell: { x: 4, y: 3 },
      rotation: 180,
      placements: [trap('slime', 6, 6), mon('snotling', 8, 5), mon('snotling', 9, 6)],
    },
    {
      id: 'irrgang',
      template: 'maze',
      cell: { x: 4, y: 2 },
      rotation: 0,
      placements: [mon('shield_guard', 2, 6), trap('bear_trap', 10, 2), trap('arrow_trap', 1, 10, 0)],
    },
    {
      id: 'osthall',
      template: 'hall',
      cell: { x: 4, y: 1 },
      rotation: 0,
      placements: [mon('skeleton_archer', 2, 6, true), mon('skeleton_archer', 10, 6), sleepy[2] as Placement, trap('bonus_chest', 6, 2)],
    },
  ],
  validation: {
    castleVersion: 2,
    structureHash: 'demo-v2',
    bpAtValidation: 120,
    targetTimeMs: 120_000,
    sleepingPlacementIds: sleepy.map((p) => p.id),
    schema: 3,
  },
});

/** The cellar and the tower (drawn on the game grid). */
const FLOOR_ROOMS: Castle['rooms'] = [
  { id: 'vindeltrapp', template: 'spiral_down', cell: { x: 0, y: 3 }, rotation: 0, placements: [mon('snotling', 6, 8)] },
  { id: 'kjellergang', template: 'corridor', cell: { x: 0, y: 2 }, rotation: 0, floor: -1, placements: [mon('snotling', 12, 7), mon('snotling', 13, 17), trap('spikes', 12, 12), trap('spikes', 13, 13)] },
  { id: 'kjellerhall', template: 'pillarhall', cell: { x: 0, y: 4 }, rotation: 0, floor: -1, placements: [mon('shield_guard', 8, 10), mon('bomb_beetle', 16, 14), mon('skeleton_archer', 18, 7), trap('slime', 10, 13)] },
  { id: 'hemmelig', template: 'secret_room', cell: { x: 0, y: 1 }, rotation: 0, floor: -1, placements: [trap('bonus_chest', 10, 10), mon('mimic', 15, 15)] },
  { id: 'kjellertrapp', template: 'cellar_stairs', cell: { x: 1, y: 0 }, rotation: 180, placements: [mon('snotling', 8, 6)] },
  { id: 'vinkjeller', template: 'corner', cell: { x: 2, y: 0 }, rotation: 90, floor: -1, placements: [mon('snotling', 12, 12), mon('skeleton_archer', 13, 13), trap('bear_trap', 12, 15)] },
  { id: 'taarntrapp', template: 'spiral_up', cell: { x: 2, y: 2 }, rotation: 0, placements: [] },
  { id: 'taarnarena', template: 'arena', cell: { x: 3, y: 2 }, rotation: 0, floor: 1, placements: [mon('troll', 12, 9, true), mon('fire_imp', 8, 10), mon('fire_imp', 16, 15), trap('bonus_chest', 16, 8)] },
];

export const DEMO_CASTLE: Castle = { ...BASE, rooms: [...BASE.rooms.map((r) => (r.id === 'soylesal' ? { ...r, placements: [...r.placements, trap('trapdoor', 8, 12)] } : r)), ...FLOOR_ROOMS] };

/** The demo castle with another final boss in the treasure room. */
export function demoCastleWithBoss(boss: BossId): Castle {
  return {
    ...DEMO_CASTLE,
    rooms: DEMO_CASTLE.rooms.map((r) =>
      !isBossRoom(r.template)
        ? r
        : { ...r, placements: r.placements.map((p) => (p.kind === 'monster' && p.type === 'troll_chieftain' ? { ...p, type: boss } : p)) },
    ),
  };
}
