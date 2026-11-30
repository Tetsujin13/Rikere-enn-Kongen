// Room templates. A room fills 1 × 1 or 2 × 1 cells on the macro grid; a
// cell is 13 × 13 tiles, so rotated rooms still fit. Doors are 3 tiles wide,
// centred on a cell edge (tiles 5–7 of that cell).
//
// Legend: '#' wall, '.' floor, 'o' pillar, '~' pit (blocks walking, not sight),
// 't' table (blocks walking, not sight), 'S' hero start, 'T' the vault.
// Door gaps are drawn as wall; the castle builder opens a door only when a
// neighbouring room has a matching door.

import type { RoomTemplateId } from './types';

export const CELL_TILES = 13;
export const DOOR_OFFSETS = [5, 6, 7] as const;

export type Side = 'N' | 'E' | 'S' | 'W';

export interface DoorDef {
  side: Side;
  /** Which cell along that side (0 = left/top). */
  seg: number;
}

export interface RoomTemplate {
  id: RoomTemplateId;
  name: string;
  description: string;
  /** Size in cells before rotation. */
  cellsW: number;
  cellsH: number;
  rows: readonly string[];
  doors: readonly DoorDef[];
  /** Final boss rooms: hold the vault, the boss, and lock behind you. */
  boss?: BossRoomInfo;
}

export interface BossRoomInfo {
  /** Where the boss waits (local tile, before rotation). */
  bossAt: { x: number; y: number };
  /** The boss wakes when you are this many tiles from every door. */
  aggroDepth: number;
  size: 'liten' | 'middels' | 'stor';
}

// ------------------------------------------------------------- drawing kit

type Grid = string[][];

function blank(cellsW: number, cellsH: number): Grid {
  return Array.from({ length: cellsH * CELL_TILES }, () => Array.from({ length: cellsW * CELL_TILES }, () => '#'));
}

function fill(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = y0; y <= y1; y++) {
    const row = g[y];
    if (!row) continue;
    for (let x = x0; x <= x1; x++) if (x >= 0 && x < row.length) row[x] = ch;
  }
}

function put(g: Grid, points: readonly (readonly [number, number])[], ch: string): void {
  for (const [x, y] of points) {
    const row = g[y];
    if (row && x >= 0 && x < row.length) row[x] = ch;
  }
}

function toRows(g: Grid): string[] {
  return g.map((r) => r.join(''));
}

function template(
  id: RoomTemplateId,
  name: string,
  description: string,
  cellsW: number,
  cellsH: number,
  doors: DoorDef[],
  draw: (g: Grid) => void,
  boss?: BossRoomInfo,
): RoomTemplate {
  const g = blank(cellsW, cellsH);
  draw(g);
  return { id, name, description, cellsW, cellsH, rows: toRows(g), doors, ...(boss ? { boss } : {}) };
}

function circle(g: Grid, cx: number, cy: number, r: number, ch: string): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(g, [[x, y]], ch);
}

const d = (side: Side, seg = 0): DoorDef => ({ side, seg });

// ------------------------------------------------------------- templates

const LIST: RoomTemplate[] = [
  template('entrance', 'Inngang', 'Her starter raidet.', 1, 1, [d('N')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    put(g, [[3, 3], [9, 3], [3, 9], [9, 9]], 'o');
    put(g, [[6, 7]], 'S');
  }),
  // ----------------------------------------------- final boss rooms (one per castle)
  template(
    'treasure',
    'Skattkammer',
    'Lite og trangt. Bossen våkner når du er halvveis inne.',
    1,
    1,
    [d('S')],
    (g) => {
      fill(g, 1, 1, 11, 11, '.');
      put(g, [[2, 2], [10, 2], [2, 10], [10, 10]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 4 }, aggroDepth: 4, size: 'liten' },
  ),
  template(
    'throne',
    'Tronsal',
    'En lang sal med søyler på rad. Tronen står helt innerst.',
    1,
    2,
    [d('S')],
    (g) => {
      fill(g, 1, 1, 11, 24, '.');
      for (let y = 4; y <= 22; y += 4) put(g, [[3, y], [9, y]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 5 }, aggroDepth: 9, size: 'middels' },
  ),
  template(
    'crypt',
    'Krypten',
    'En smal gang med graver på sidene, og et gravkammer innerst.',
    1,
    2,
    [d('S')],
    (g) => {
      fill(g, 4, 13, 8, 24, '.');
      for (let y = 15; y <= 23; y += 4) {
        fill(g, 2, y, 3, y + 1, '.');
        fill(g, 9, y, 10, y + 1, '.');
      }
      fill(g, 1, 1, 11, 12, '.');
      put(g, [[3, 4], [9, 4], [3, 9], [9, 9]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 6 }, aggroDepth: 11, size: 'middels' },
  ),
  template(
    'lava_court',
    'Glødende gård',
    'Bred gård med lavagroper. Hvelvet står i det fjerneste hjørnet.',
    2,
    1,
    [d('S', 0)],
    (g) => {
      fill(g, 1, 1, 24, 11, '.');
      fill(g, 9, 3, 11, 5, '~');
      fill(g, 9, 8, 11, 9, '~');
      fill(g, 15, 2, 16, 4, '~');
      fill(g, 15, 7, 17, 9, '~');
      put(g, [[22, 6]], 'T');
    },
    { bossAt: { x: 19, y: 6 }, aggroDepth: 9, size: 'middels' },
  ),
  template(
    'great_hall',
    'Stor slottsal',
    'Enorm sal med en ring av søyler. God plass til å løpe, og til å bli jaget.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 1, 1, 24, 24, '.');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        put(g, [[Math.round(13 + Math.cos(a) * 7), Math.round(12 + Math.sin(a) * 7)]], 'o');
      }
      fill(g, 2, 2, 3, 3, 't');
      fill(g, 22, 2, 23, 3, 't');
      put(g, [[13, 2]], 'T');
    },
    { bossAt: { x: 13, y: 8 }, aggroDepth: 9, size: 'stor' },
  ),
  template(
    'pit_arena',
    'Kampgropa',
    'En rund plattform omgitt av et stup, med fire broer inn. Bossen venter i midten.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 1, 1, 24, 24, '.');
      circle(g, 12.5, 12.5, 9.5, '~');
      circle(g, 12.5, 12.5, 6.5, '.');
      fill(g, 12, 3, 13, 22, '.');
      fill(g, 3, 12, 22, 13, '.');
      put(g, [[2, 2], [23, 2], [2, 23], [23, 23]], 'o');
      put(g, [[12, 2]], 'T');
    },
    { bossAt: { x: 12, y: 12 }, aggroDepth: 10, size: 'stor' },
  ),
  template(
    'cathedral',
    'Katedralen',
    'Et høyt kirkeskip formet som et kors. Lang vei til alteret.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 4, 1, 21, 24, '.');
      fill(g, 1, 6, 24, 12, '.');
      for (let y = 15; y <= 22; y += 3) put(g, [[7, y], [18, y]], 'o');
      put(g, [[6, 13], [19, 13]], 'o');
      fill(g, 9, 16, 11, 17, 't');
      fill(g, 14, 16, 16, 17, 't');
      fill(g, 9, 20, 11, 21, 't');
      fill(g, 14, 20, 16, 21, 't');
      put(g, [[12, 2]], 'T');
    },
    { bossAt: { x: 12, y: 6 }, aggroDepth: 12, size: 'stor' },
  ),
  template('corridor', 'Korridor', 'Smal inn og ut, litt bredere på midten.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 5, 1, 7, 11, '.');
    fill(g, 4, 3, 8, 9, '.');
    fill(g, 3, 4, 9, 8, '.');
  }),
  template('corner', 'Hjørne', 'En blindsone rundt hjørnet.', 1, 1, [d('S'), d('E')], (g) => {
    fill(g, 4, 4, 11, 7, '.');
    fill(g, 4, 8, 8, 8, '.');
    fill(g, 5, 9, 7, 11, '.');
  }),
  template('hall', 'Hall', 'Åpent rom med fire søyler og dører på alle kanter.', 1, 1, [d('N'), d('E'), d('S'), d('W')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    put(g, [[3, 3], [9, 3], [3, 9], [9, 9]], 'o');
  }),
  template('tjunction', 'T-kryss', 'Tre veier møtes.', 1, 1, [d('W'), d('E'), d('S')], (g) => {
    fill(g, 1, 4, 11, 8, '.');
    fill(g, 4, 4, 8, 11, '.');
  }),
  template('cross', 'Kors', 'Fire smale ganger og en liten plass i midten.', 1, 1, [d('N'), d('E'), d('S'), d('W')], (g) => {
    fill(g, 1, 5, 11, 7, '.');
    fill(g, 5, 1, 7, 11, '.');
    fill(g, 4, 4, 8, 8, '.');
  }),
  template('pillarhall', 'Søylesal', 'Mange søyler å gjemme seg bak.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    for (const x of [2, 4, 8, 10]) for (const y of [3, 6, 9]) put(g, [[x, y]], 'o');
  }),
  template('bridge', 'Bro', 'En smal bro over et stup. Ikke bli dyttet.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 1, 1, 11, 11, '~');
    fill(g, 1, 1, 11, 2, '.');
    fill(g, 1, 10, 11, 11, '.');
    fill(g, 5, 1, 7, 11, '.');
    fill(g, 3, 5, 9, 7, '.');
  }),
  template('maze', 'Irrgang', 'Veien går i sikksakk.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    fill(g, 1, 4, 8, 4, '#');
    fill(g, 4, 8, 11, 8, '#');
  }),
  template('arena', 'Arena', 'Rundt rom uten steder å gjemme seg.', 1, 1, [d('W'), d('E')], (g) => {
    for (let y = 1; y <= 11; y++) for (let x = 1; x <= 11; x++) if ((x - 6) ** 2 + (y - 6) ** 2 <= 30.25) put(g, [[x, y]], '.');
  }),
  template('dining', 'Spisesal', 'Lange bord, og en midtgang mellom dem.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    fill(g, 2, 3, 4, 4, 't');
    fill(g, 8, 3, 10, 4, 't');
    fill(g, 2, 8, 4, 9, 't');
    fill(g, 8, 8, 10, 9, 't');
  }),
  template('longhall', 'Langhall', 'Dobbelt så lang. Perfekt for skyttere.', 2, 1, [d('W'), d('E'), d('N', 1), d('S', 0)], (g) => {
    fill(g, 1, 1, 24, 11, '.');
    put(g, [[6, 3], [6, 9], [12, 3], [12, 9], [13, 3], [13, 9], [19, 3], [19, 9]], 'o');
  }),
];

/** The final boss rooms, smallest first. */
export const BOSS_ROOM_IDS = LIST.filter((t) => t.boss).map((t) => t.id);

export function isBossRoom(id: RoomTemplateId): boolean {
  return !!ROOM_TEMPLATES[id]?.boss;
}

export const ROOM_TEMPLATES = Object.fromEntries(LIST.map((t) => [t.id, t])) as Record<RoomTemplateId, RoomTemplate>;
export const ROOM_TEMPLATE_LIST: readonly RoomTemplate[] = LIST;
