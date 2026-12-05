// Room templates. A room fills 1 × 1, 1 × 2 or 2 × 2 cells on the macro grid.
// Templates are drawn on a 13 × 13 design grid per cell and built at twice
// that size (26 × 26 tiles per cell). Rooms are compact chambers joined by
// narrow corridors; the rock between them is solid.
// Doors are 2 tiles wide and 2 deep, centred on a cell edge (tiles 12–13).
//
// Legend: '#' wall, '.' floor, 'o' pillar, '~' pit (blocks walking, not sight),
// 't' table (blocks walking, not sight), 'S' hero start, 'T' the vault,
// '=' stair steps (block walking, not sight), 'P' the top or bottom step you
// walk onto to take the stairs, 'A' where you arrive from the other floor.
// Door gaps are drawn as wall; the castle builder opens a door only when a
// neighbouring room has a matching door.

import type { RoomTemplateId } from './types';

/** Tiles per cell on the design grid the templates are drawn on. */
export const DESIGN_TILES = 13;
/** Every design tile becomes ROOM_SCALE × ROOM_SCALE tiles. */
export const ROOM_SCALE = 2;
export const CELL_TILES = DESIGN_TILES * ROOM_SCALE;
/** Door tiles along a cell edge, and how deep the doorway goes into the room. */
export const DOOR_OFFSETS = [12, 13] as const;
export const DOOR_MID = 12;
export const DOOR_DEPTH = 2;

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
  /** Stairs: the room also fills the same cell on the floor above or below. */
  stairs?: StairInfo;
  /** Every door of a secret room is a secret door: a cracked wall until someone pushes on it. */
  secret?: boolean;
}

export interface StairInfo {
  /** −1: down to the floor below, +1: up to the floor above. */
  dir: -1 | 1;
  kind: 'spiral' | 'straight';
  /** The same cell on the other floor, and its doors. */
  rows: readonly string[];
  doors: readonly DoorDef[];
}

export interface BossRoomInfo {
  /** Where the boss waits (local tile on the game grid, before rotation). */
  bossAt: { x: number; y: number };
  /** The boss wakes when you are this many tiles from every door. */
  aggroDepth: number;
  size: 'liten' | 'middels' | 'stor';
}

// ------------------------------------------------------------- drawing kit

type Grid = string[][];

function blank(cellsW: number, cellsH: number): Grid {
  return Array.from({ length: cellsH * DESIGN_TILES }, () => Array.from({ length: cellsW * DESIGN_TILES }, () => '#'));
}

/** Design grid → game grid. The start and the vault stay single tiles (top-left of their block). */
function upscale(g: Grid): string[] {
  const out: string[] = [];
  g.forEach((row) => {
    for (let dy = 0; dy < ROOM_SCALE; dy++) {
      let line = '';
      for (const ch of row) for (let dx = 0; dx < ROOM_SCALE; dx++) line += (ch === 'S' || ch === 'T' || ch === 'A') && (dx > 0 || dy > 0) ? '.' : ch;
      out.push(line);
    }
  });
  return out;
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
  const scaledBoss = boss ? { ...boss, bossAt: { x: boss.bossAt.x * ROOM_SCALE, y: boss.bossAt.y * ROOM_SCALE }, aggroDepth: boss.aggroDepth * ROOM_SCALE } : undefined;
  return { id, name, description, cellsW, cellsH, rows: upscale(g), doors, ...(scaledBoss ? { boss: scaledBoss } : {}) };
}

/** A room that spans two floors: `draw` is this floor, `other` the same cell one floor up or down. */
function stairTemplate(
  id: RoomTemplateId,
  name: string,
  description: string,
  doors: DoorDef[],
  draw: (g: Grid) => void,
  stairs: { dir: -1 | 1; kind: 'spiral' | 'straight'; doors: DoorDef[]; draw: (g: Grid) => void },
): RoomTemplate {
  const base = template(id, name, description, 1, 1, doors, draw);
  const g = blank(1, 1);
  stairs.draw(g);
  return { ...base, stairs: { dir: stairs.dir, kind: stairs.kind, rows: upscale(g), doors: stairs.doors } };
}

/** A round stair tower: the steps wind round a central post; four ways out on both floors. */
function spiralTower(g: Grid): void {
  circle(g, 6, 6, 4.6, '.');
  path(g, 6, 0, 6, 2);
  path(g, 6, 10, 6, 12);
  path(g, 0, 6, 2, 6);
  path(g, 10, 6, 12, 6);
  fill(g, 5, 5, 7, 7, '=');
  put(g, [[6, 6]], 'o');
  put(g, [[6, 7]], 'P');
  put(g, [[6, 9]], 'A');
}

function circle(g: Grid, cx: number, cy: number, r: number, ch: string): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(g, [[x, y]], ch);
}

const d = (side: Side, seg = 0): DoorDef => ({ side, seg });

// ------------------------------------------------------------- templates

// Rooms are compact and joined by narrow corridors (2 tiles wide), as in
// Torchlight and Dungeon Siege: every trap and monster in a corridor matters.
/** A 1-wide (design) corridor from (x0, y0) to (x1, y1), straight or L-shaped (horizontal first). */
function path(g: Grid, x0: number, y0: number, x1: number, y1: number): void {
  fill(g, Math.min(x0, x1), y0, Math.max(x0, x1), y0, '.');
  fill(g, x1, Math.min(y0, y1), x1, Math.max(y0, y1), '.');
}

const LIST: RoomTemplate[] = [
  template('entrance', 'Inngang', 'Her starter raidet: et lite forkammer med en smal gang ut.', 1, 1, [d('N')], (g) => {
    fill(g, 3, 5, 9, 10, '.');
    path(g, 6, 1, 6, 5);
    put(g, [[3, 5], [9, 5]], 'o');
    put(g, [[6, 8]], 'S');
  }),
  // ----------------------------------------------- final boss rooms (one per castle)
  template(
    'treasure',
    'Skattkammer',
    'Et lite, trangt kammer. Bossen våkner når du er halvveis inne.',
    1,
    1,
    [d('S')],
    (g) => {
      // Boss rooms stay roomy enough to dodge in.
      fill(g, 1, 1, 11, 9, '.');
      path(g, 6, 9, 6, 11);
      put(g, [[2, 2], [10, 2]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 4 }, aggroDepth: 3, size: 'liten' },
  ),
  template(
    'throne',
    'Tronsal',
    'En lang, smal sal med søyler på rad. Tronen står helt innerst.',
    1,
    2,
    [d('S')],
    (g) => {
      fill(g, 2, 1, 10, 19, '.');
      path(g, 6, 19, 6, 24);
      for (let y = 4; y <= 16; y += 4) put(g, [[3, y], [9, y]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 5 }, aggroDepth: 9, size: 'middels' },
  ),
  template(
    'crypt',
    'Krypten',
    'En trang gang med gravnisjer på sidene, og et gravkammer innerst.',
    1,
    2,
    [d('S')],
    (g) => {
      path(g, 6, 10, 6, 24);
      for (let y = 13; y <= 22; y += 3) {
        put(g, [[5, y], [7, y]], '.');
      }
      fill(g, 2, 1, 10, 10, '.');
      put(g, [[3, 3], [9, 3], [3, 8], [9, 8]], 'o');
      put(g, [[6, 2]], 'T');
    },
    { bossAt: { x: 6, y: 5 }, aggroDepth: 12, size: 'middels' },
  ),
  template(
    'lava_court',
    'Glødende gård',
    'En gård med lavagroper og smale stier mellom dem.',
    2,
    1,
    [d('S', 0)],
    (g) => {
      fill(g, 2, 2, 23, 9, '.');
      path(g, 6, 9, 6, 11);
      fill(g, 9, 2, 11, 5, '~');
      fill(g, 9, 7, 11, 9, '~');
      fill(g, 15, 2, 16, 4, '~');
      fill(g, 15, 6, 17, 9, '~');
      put(g, [[22, 5]], 'T');
    },
    { bossAt: { x: 19, y: 5 }, aggroDepth: 9, size: 'middels' },
  ),
  template(
    'great_hall',
    'Stor slottsal',
    'Slottets største sal, med en ring av søyler. Bossen holder hoff her.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 4, 3, 21, 20, '.');
      path(g, 6, 20, 6, 24);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        put(g, [[Math.round(13 + Math.cos(a) * 6), Math.round(12 + Math.sin(a) * 6)]], 'o');
      }
      fill(g, 5, 4, 6, 5, 't');
      fill(g, 19, 4, 20, 5, 't');
      put(g, [[13, 4]], 'T');
    },
    { bossAt: { x: 13, y: 9 }, aggroDepth: 8, size: 'stor' },
  ),
  template(
    'pit_arena',
    'Kampgropa',
    'En rund plattform omgitt av et stup, med fire smale broer inn. Bossen venter i midten.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 2, 2, 23, 23, '~');
      circle(g, 12.5, 12.5, 5.5, '.');
      fill(g, 12, 2, 13, 23, '.');
      fill(g, 2, 12, 23, 13, '.');
      fill(g, 2, 2, 23, 3, '.');
      fill(g, 2, 22, 23, 23, '.');
      fill(g, 2, 2, 3, 23, '.');
      fill(g, 22, 2, 23, 23, '.');
      path(g, 6, 23, 6, 24);
      put(g, [[12, 3]], 'T');
    },
    { bossAt: { x: 12, y: 12 }, aggroDepth: 9, size: 'stor' },
  ),
  template(
    'cathedral',
    'Katedralen',
    'Et høyt kirkeskip formet som et kors. Lang vei til alteret.',
    2,
    2,
    [d('S', 0)],
    (g) => {
      fill(g, 9, 1, 16, 21, '.');
      fill(g, 4, 6, 21, 10, '.');
      path(g, 6, 24, 6, 21);
      fill(g, 6, 21, 9, 21, '.');
      for (let y = 13; y <= 19; y += 3) put(g, [[10, y], [15, y]], 'o');
      fill(g, 11, 14, 12, 15, 't');
      fill(g, 13, 17, 14, 18, 't');
      put(g, [[12, 2]], 'T');
    },
    { bossAt: { x: 12, y: 5 }, aggroDepth: 11, size: 'stor' },
  ),
  template('corridor', 'Korridor', 'En lang, smal gang med en liten nisje på midten.', 1, 1, [d('N'), d('S')], (g) => {
    path(g, 6, 1, 6, 11);
    fill(g, 5, 5, 7, 7, '.');
  }),
  template('corner', 'Hjørne', 'En trang sving: du ser ikke hva som venter.', 1, 1, [d('S'), d('E')], (g) => {
    path(g, 11, 6, 6, 11);
    put(g, [[5, 6], [6, 5]], '.');
  }),
  template('hall', 'Hall', 'Et lite rom med fire søyler og ganger ut til alle kanter.', 1, 1, [d('N'), d('E'), d('S'), d('W')], (g) => {
    fill(g, 3, 3, 9, 9, '.');
    path(g, 6, 1, 6, 3);
    path(g, 6, 9, 6, 11);
    fill(g, 1, 6, 3, 6, '.');
    fill(g, 9, 6, 11, 6, '.');
    put(g, [[4, 4], [8, 4], [4, 8], [8, 8]], 'o');
  }),
  template('tjunction', 'T-kryss', 'Tre smale ganger møtes.', 1, 1, [d('W'), d('E'), d('S')], (g) => {
    fill(g, 1, 6, 11, 6, '.');
    path(g, 6, 6, 6, 11);
    fill(g, 5, 5, 7, 7, '.');
  }),
  template('cross', 'Kors', 'Fire smale ganger og en liten plass i midten.', 1, 1, [d('N'), d('E'), d('S'), d('W')], (g) => {
    fill(g, 1, 6, 11, 6, '.');
    fill(g, 6, 1, 6, 11, '.');
    fill(g, 5, 5, 7, 7, '.');
  }),
  template('pillarhall', 'Søylesal', 'Et rom fullt av søyler å gjemme seg bak.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 2, 3, 10, 9, '.');
    path(g, 6, 1, 6, 3);
    path(g, 6, 9, 6, 11);
    for (const x of [3, 5, 7, 9]) for (const y of [4, 8]) put(g, [[x, y]], 'o');
  }),
  template('bridge', 'Bro', 'En smal bro over et stup. Ikke bli dyttet.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 2, 2, 10, 10, '~');
    path(g, 6, 1, 6, 11);
    fill(g, 5, 5, 7, 7, '.');
  }),
  template('maze', 'Irrgang', 'Den smale gangen går i sikksakk.', 1, 1, [d('N'), d('S')], (g) => {
    path(g, 6, 1, 6, 3);
    fill(g, 2, 3, 6, 3, '.');
    path(g, 2, 3, 2, 6);
    fill(g, 2, 6, 10, 6, '.');
    path(g, 10, 6, 10, 9);
    fill(g, 6, 9, 10, 9, '.');
    path(g, 6, 9, 6, 11);
  }),
  template('arena', 'Arena', 'Et lite, rundt rom uten steder å gjemme seg.', 1, 1, [d('W'), d('E')], (g) => {
    circle(g, 6, 6, 3.6, '.');
    fill(g, 1, 6, 11, 6, '.');
  }),
  template('dining', 'Spisesal', 'Lange bord, og en trang midtgang mellom dem.', 1, 1, [d('N'), d('S')], (g) => {
    fill(g, 2, 3, 10, 9, '.');
    path(g, 6, 1, 6, 3);
    path(g, 6, 9, 6, 11);
    fill(g, 3, 4, 4, 5, 't');
    fill(g, 8, 4, 9, 5, 't');
    fill(g, 3, 7, 4, 8, 't');
    fill(g, 8, 7, 9, 8, 't');
  }),
  template('longhall', 'Langhall', 'En lang, smal hall. Perfekt for skyttere.', 2, 1, [d('W'), d('E'), d('N', 1), d('S', 0)], (g) => {
    fill(g, 3, 4, 22, 8, '.');
    fill(g, 1, 6, 3, 6, '.');
    fill(g, 22, 6, 24, 6, '.');
    path(g, 19, 1, 19, 4);
    path(g, 6, 8, 6, 11);
    put(g, [[8, 4], [8, 8], [13, 4], [13, 8], [17, 4], [17, 8]], 'o');
  }),
  // ----------------------------------------------- floors and secrets
  stairTemplate('spiral_down', 'Spiraltrapp ned', 'En smal vindeltrapp ned i kjelleren. Kommer ut i samme rute én etasje ned.', [d('N'), d('E'), d('S'), d('W')], spiralTower, {
    dir: -1,
    kind: 'spiral',
    doors: [d('N'), d('E'), d('S'), d('W')],
    draw: spiralTower,
  }),
  stairTemplate('spiral_up', 'Tårntrapp', 'En vindeltrapp opp i tårnet. Kommer ut i samme rute én etasje opp.', [d('N'), d('E'), d('S'), d('W')], spiralTower, {
    dir: 1,
    kind: 'spiral',
    doors: [d('N'), d('E'), d('S'), d('W')],
    draw: spiralTower,
  }),
  stairTemplate(
    'cellar_stairs',
    'Kjellertrapp',
    'En bratt, smal trapp rett ned i en fuktig kjeller.',
    [d('N'), d('W'), d('E')],
    (g) => {
      fill(g, 3, 2, 9, 4, '.');
      path(g, 6, 0, 6, 2);
      path(g, 0, 3, 3, 3);
      path(g, 9, 3, 12, 3);
      fill(g, 6, 6, 6, 10, '=');
      put(g, [[6, 5]], 'P');
      put(g, [[6, 3]], 'A');
    },
    {
      dir: -1,
      kind: 'straight',
      doors: [d('S'), d('W'), d('E')],
      draw: (g) => {
        fill(g, 2, 7, 10, 10, '.');
        path(g, 6, 10, 6, 12);
        path(g, 0, 9, 2, 9);
        path(g, 10, 9, 12, 9);
        fill(g, 6, 1, 6, 5, '=');
        put(g, [[6, 6]], 'P');
        put(g, [[6, 8]], 'A');
        put(g, [[2, 7], [10, 7]], 'o');
      },
    },
  ),
  {
    ...template('secret_room', 'Hemmelig kammer', 'Et skjult kammer bak en sprukken vegg. Bare de som leter, finner det. Fint for en bonuskiste.', 1, 1, [d('N'), d('E'), d('S'), d('W')], (g) => {
      fill(g, 4, 4, 8, 8, '.');
      path(g, 6, 0, 6, 4);
      path(g, 6, 8, 6, 12);
      path(g, 0, 6, 4, 6);
      path(g, 8, 6, 12, 6);
      put(g, [[4, 4], [8, 4], [4, 8], [8, 8]], 'o');
    }),
    secret: true,
  },
];

/** The final boss rooms, smallest first. */
export const BOSS_ROOM_IDS = LIST.filter((t) => t.boss).map((t) => t.id);

export function isBossRoom(id: RoomTemplateId): boolean {
  return !!ROOM_TEMPLATES[id]?.boss;
}

export const ROOM_TEMPLATES = Object.fromEntries(LIST.map((t) => [t.id, t])) as Record<RoomTemplateId, RoomTemplate>;
export const ROOM_TEMPLATE_LIST: readonly RoomTemplate[] = LIST;
