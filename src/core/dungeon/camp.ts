// The camp between raids: a clearing in the forest where your hero waits
// behind the menus.

import type { Dungeon, DungeonDecor } from './dungeon';
import type { Rotation } from '../types';
import type { DecorId } from './tilesets';

const at = (piece: DecorId, x: number, y: number, rotation: Rotation = 0): DungeonDecor => ({ id: `c${x}_${y}`, piece, x, y, rotation });

/** Where the hero stands, looking south at the camera. */
export const CAMP_SPOT = { x: 72.5, y: 72.5 };

export const CAMP: Dungeon = {
  schema: 1,
  id: 'leir',
  name: 'Leiren',
  tileset: 'skog',
  level: 1,
  timeLimit: 600,
  rooms: [{ id: 'r0', kind: 'kammer', x: 56, y: 58, w: 34, h: 34, ceiling: 9, pillars: false }],
  groups: [],
  mobs: [],
  traps: [],
  decor: [
    at('fakkel', 69, 68), at('stein', 65, 65), at('kasser', 76, 68), at('toenner', 78, 69, 90), at('vaapen', 75, 65, 180), at('merke2', 67, 70), at('lykt', 79, 65), at('lykt', 63, 69),
    at('tre', 62, 62), at('tre', 81, 61, 90), at('merke', 71, 60), at('busk', 66, 62), at('busk', 78, 63), at('krukke', 66, 72, 90), at('busk', 82, 70), at('busk', 61, 72),
  ],
  start: { x: 72, y: 72 },
  vault: { x: 86, y: 88 },
};
