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
): RoomTemplate {
  const g = blank(cellsW, cellsH);
  draw(g);
  return { id, name, description, cellsW, cellsH, rows: toRows(g), doors };
}

const d = (side: Side, seg = 0): DoorDef => ({ side, seg });

// ------------------------------------------------------------- templates

const LIST: RoomTemplate[] = [
  template('entrance', 'Inngang', 'Her starter raidet.', 1, 1, [d('N')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    put(g, [[3, 3], [9, 3], [3, 9], [9, 9]], 'o');
    put(g, [[6, 7]], 'S');
  }),
  template('treasure', 'Skattkammer', 'Målet. Hvelvet står mot bakveggen.', 1, 1, [d('S')], (g) => {
    fill(g, 1, 1, 11, 11, '.');
    put(g, [[2, 2], [10, 2], [2, 10], [10, 10]], 'o');
    put(g, [[6, 2]], 'T');
  }),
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

export const ROOM_TEMPLATES = Object.fromEntries(LIST.map((t) => [t.id, t])) as Record<RoomTemplateId, RoomTemplate>;
export const ROOM_TEMPLATE_LIST: readonly RoomTemplate[] = LIST;
