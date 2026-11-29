// Room templates. Each room fills one square cell of 13 × 13 tiles on the
// macro grid. Square cells keep rotation simple: a rotated room still fits
// its cell. Doors are 3 tiles wide, centred on an edge (tiles 5–7).
//
// Legend: '#' wall, '.' floor, 'o' pillar, 'S' hero start (entrance),
// 'T' the vault (treasure room). Door gaps are written as wall; the castle
// builder opens a door only when a neighbouring room has a matching door.

import type { RoomTemplateId } from './types';

export const CELL_TILES = 13;
export const DOOR_TILES = [5, 6, 7] as const;

export type Side = 'N' | 'E' | 'S' | 'W';

export interface RoomTemplate {
  id: RoomTemplateId;
  name: string;
  rows: readonly string[];
  doors: readonly Side[];
}

export const ROOM_TEMPLATES: Record<RoomTemplateId, RoomTemplate> = {
  entrance: {
    id: 'entrance',
    name: 'Inngang',
    doors: ['N'],
    rows: [
      '#############',
      '#...........#',
      '#...........#',
      '#..o.....o..#',
      '#...........#',
      '#...........#',
      '#.....S.....#',
      '#...........#',
      '#...........#',
      '#..o.....o..#',
      '#...........#',
      '#...........#',
      '#############',
    ],
  },
  corridor: {
    id: 'corridor',
    name: 'Korridor',
    doors: ['N', 'S'],
    rows: [
      '#############',
      '#####...#####',
      '#####...#####',
      '####.....####',
      '###.......###',
      '###.......###',
      '###.......###',
      '###.......###',
      '###.......###',
      '####.....####',
      '#####...#####',
      '#####...#####',
      '#############',
    ],
  },
  corner: {
    id: 'corner',
    name: 'Hjørne',
    doors: ['S', 'E'],
    rows: [
      '#############',
      '#############',
      '#############',
      '#############',
      '####........#',
      '####........#',
      '####........#',
      '####........#',
      '####.....####',
      '#####...#####',
      '#####...#####',
      '#####...#####',
      '#############',
    ],
  },
  hall: {
    id: 'hall',
    name: 'Hall',
    doors: ['N', 'E', 'S', 'W'],
    rows: [
      '#############',
      '#...........#',
      '#...........#',
      '#..o.....o..#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#..o.....o..#',
      '#...........#',
      '#...........#',
      '#############',
    ],
  },
  treasure: {
    id: 'treasure',
    name: 'Skattkammer',
    doors: ['S'],
    rows: [
      '#############',
      '#...........#',
      '#.o...T...o.#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#...........#',
      '#.o.......o.#',
      '#...........#',
      '#############',
    ],
  },
};
