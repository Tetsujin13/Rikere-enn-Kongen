// Castle edits the editor makes by drag and drop, as pure functions:
// each returns the new castle, or why the edit isn't allowed (in Norwegian).
// The 3D editor, the tests and anything else share the same rules.

import { castleBuildPoints, localToRoom, newId, placementCost, placementProblem, roomFits, roomFloors, roomTiles, roomToLocal, type HeartLimits } from './building';
import { CELL_TILES, ROOM_TEMPLATES, isBossRoom } from './rooms';
import { FLOORS, isBossId, type Castle, type MonsterId, type Placement, type RoomInstance, type RoomTemplateId, type Rotation, type TilePos, type TrapId } from './types';

export type EditResult = { ok: true; castle: Castle; note?: string; selectRoom?: string } | { ok: false; why: string };

const fail = (why: string): EditResult => ({ ok: false, why });

/** What the palette hands out. */
export type NewThing =
  | { kind: 'room'; template: RoomTemplateId; rotation: Rotation }
  | { kind: 'monster'; type: MonsterId; elite: boolean }
  | { kind: 'trap'; type: TrapId; rotation: Rotation };

/**
 * The room covering a tile on a floor, and the tile in the room's template coordinates.
 * `main` is false when it is the far end of a stair (placements go where the stair starts).
 */
export function roomAtTile(castle: Castle, tile: TilePos, floor = 0): { room: RoomInstance; local: TilePos; main: boolean } | null {
  for (const room of castle.rooms) {
    if (!roomFloors(room).includes(floor)) continue;
    const s = roomTiles(room);
    const x = tile.x - room.cell.x * CELL_TILES;
    const y = tile.y - room.cell.y * CELL_TILES;
    if (x >= 0 && y >= 0 && x < s.w && y < s.h) return { room, local: roomToLocal(room, { x, y }), main: (room.floor ?? 0) === floor };
  }
  return null;
}

/** Top-left cell for a room held by the pointer at `tile`, grabbed `grab` cells from its corner. */
export function roomCellFor(tile: TilePos, grab: TilePos = { x: 0, y: 0 }): TilePos {
  return { x: Math.floor(tile.x / CELL_TILES) - grab.x, y: Math.floor(tile.y / CELL_TILES) - grab.y };
}

/** A new room from the palette. A boss room replaces the old one; the boss moves along. */
export function addRoom(castle: Castle, template: RoomTemplateId, rotation: Rotation, cell: TilePos, limits: HeartLimits, floor = 0): EditResult {
  const t = ROOM_TEMPLATES[template];
  if (t.stairs && !(FLOORS as readonly number[]).includes(floor + t.stairs.dir)) return fail(t.stairs.dir < 0 ? 'Det finnes ingen etasje under denne.' : 'Det finnes ingen etasje over denne.');
  if (floor !== 0 && template === 'entrance') return fail('Inngangen må være i slottet (første etasje).');
  const oldBoss = t.boss ? castle.rooms.find((r) => isBossRoom(r.template)) : undefined;
  if (oldBoss) {
    const boss = oldBoss.placements.find((p) => p.kind === 'monster' && isBossId(p.type));
    const swapped: RoomInstance = { id: oldBoss.id, template, cell, rotation, placements: boss ? [{ ...boss, tile: { ...t.boss!.bossAt } }] : [], ...(floor !== 0 ? { floor } : {}) };
    const without = { ...castle, rooms: castle.rooms.filter((r) => r.id !== oldBoss.id) };
    if (!roomFits(without, swapped)) return fail('Bossrommet får ikke plass der.');
    return { ok: true, castle: { ...without, rooms: [...without.rooms, swapped] }, note: `Bossrommet er nå ${t.name.toLowerCase()}. Bossen ble med, resten må plasseres på nytt.`, selectRoom: swapped.id };
  }
  if (template === 'entrance' && castle.rooms.some((r) => r.template === 'entrance')) return fail('Slottet har allerede en inngang. Dra den for å flytte den.');
  if (castle.rooms.length >= limits.maxRooms) return fail(`Maks ${limits.maxRooms} rom på dette hjertenivået. Oppgrader hjertet for flere.`);
  const room: RoomInstance = { id: newId('r'), template, cell, rotation, placements: [], ...(floor !== 0 ? { floor } : {}) };
  if (!roomFits(castle, room)) return fail(t.stairs ? 'Trappen får ikke plass: den trenger samme rute ledig i etasjen den fører til.' : 'Rommet får ikke plass der.');
  return { ok: true, castle: { ...castle, rooms: [...castle.rooms, room] }, selectRoom: room.id };
}

/** Moves and/or turns a room with everything in it. */
export function moveRoom(castle: Castle, roomId: string, cell: TilePos, rotation?: Rotation): EditResult {
  const room = castle.rooms.find((r) => r.id === roomId);
  if (!room) return fail('Fant ikke rommet.');
  const next: RoomInstance = { ...room, cell, rotation: rotation ?? room.rotation };
  if (!roomFits(castle, next, room.id)) return fail(rotation !== undefined && rotation !== room.rotation ? 'Rommet får ikke plass når det snus.' : 'Rommet får ikke plass der.');
  return { ok: true, castle: { ...castle, rooms: castle.rooms.map((r) => (r.id === roomId ? next : r)) } };
}

export function removeRoom(castle: Castle, roomId: string): EditResult {
  const room = castle.rooms.find((r) => r.id === roomId);
  if (!room) return fail('Fant ikke rommet.');
  if (room.template === 'entrance' || isBossRoom(room.template)) return fail('Inngangen og bossrommet kan flyttes, men ikke fjernes.');
  return { ok: true, castle: { ...castle, rooms: castle.rooms.filter((r) => r.id !== roomId) } };
}

/** A new monster or trap from the palette onto a world tile. A final boss replaces the old one. */
export function addPlacement(castle: Castle, thing: Exclude<NewThing, { kind: 'room' }>, tile: TilePos, limits: HeartLimits, floor = 0): EditResult {
  const at = roomAtTile(castle, tile, floor);
  if (!at) return fail('Slipp den inne i et rom.');
  if (!at.main) return fail('Plasser den i etasjen der trappen starter.');
  const { room, local } = at;
  if (thing.kind === 'monster' && isBossId(thing.type)) {
    if (!isBossRoom(room.template)) return fail('Sluttbossen må stå i bossrommet.');
    const rest = room.placements.filter((p) => !(p.kind === 'monster' && isBossId(p.type)));
    const why = placementProblem({ ...room, placements: rest }, local, { kind: 'monster', type: thing.type });
    if (why) return fail(`Kan ikke stå der: ${why}.`);
    const boss: Placement = { id: newId('b'), kind: 'monster', type: thing.type, tile: local };
    return { ok: true, castle: withRoom(castle, { ...room, placements: [...rest, boss] }) };
  }
  const placement: Placement =
    thing.kind === 'monster'
      ? { id: newId('m'), kind: 'monster', type: thing.type, tile: local, ...(thing.elite ? { elite: true } : {}) }
      : { id: newId('t'), kind: 'trap', type: thing.type, tile: local, ...(thing.rotation ? { rotation: thing.rotation } : {}) };
  const why = placementProblem(room, local, placement);
  if (why) return fail(`Kan ikke stå der: ${why}.`);
  const total = castleBuildPoints(castle) + placementCost(placement);
  if (total > limits.buildPoints) return fail(`Ikke nok byggepoeng (${total} av ${limits.buildPoints}).`);
  return { ok: true, castle: withRoom(castle, { ...room, placements: [...room.placements, placement] }) };
}

/** Moves a monster or trap to another tile, also into another room. */
export function movePlacement(castle: Castle, placementId: string, tile: TilePos, floor = 0): EditResult {
  const from = findPlacement(castle, placementId);
  if (!from) return fail('Fant den ikke.');
  const at = roomAtTile(castle, tile, floor);
  if (!at) return fail('Slipp den inne i et rom.');
  if (!at.main) return fail('Plasser den i etasjen der trappen starter.');
  const moved = { ...from.placement, tile: at.local } as Placement;
  if (moved.kind === 'monster' && isBossId(moved.type) && !isBossRoom(at.room.template)) return fail('Sluttbossen må stå i bossrommet.');
  const why = placementProblem(at.room, at.local, moved);
  if (why) return fail(`Kan ikke stå der: ${why}.`);
  let next = withRoom(castle, { ...from.room, placements: from.room.placements.filter((p) => p.id !== placementId) });
  const target = next.rooms.find((r) => r.id === at.room.id)!;
  next = withRoom(next, { ...target, placements: [...target.placements, moved] });
  return { ok: true, castle: next };
}

export function removePlacement(castle: Castle, placementId: string): EditResult {
  const from = findPlacement(castle, placementId);
  if (!from) return fail('Fant den ikke.');
  if (from.placement.kind === 'monster' && isBossId(from.placement.type)) return fail('Sluttbossen kan byttes ut, men ikke fjernes. Dra en annen boss inn i bossrommet.');
  return { ok: true, castle: withRoom(castle, { ...from.room, placements: from.room.placements.filter((p) => p.id !== placementId) }) };
}

/** Turns a trap a quarter clockwise. */
export function turnTrap(castle: Castle, placementId: string): EditResult {
  const from = findPlacement(castle, placementId);
  if (!from || from.placement.kind !== 'trap') return fail('Bare feller kan snus.');
  const p = from.placement;
  const rotation = (((p.rotation ?? 0) + 90) % 360) as Rotation;
  return { ok: true, castle: withRoom(castle, { ...from.room, placements: from.room.placements.map((q) => (q.id === placementId ? { ...p, rotation } : q)) }) };
}

/** Makes a monster elite or normal again. Elites cost more build points. */
export function toggleElite(castle: Castle, placementId: string, limits: HeartLimits): EditResult {
  const from = findPlacement(castle, placementId);
  if (!from || from.placement.kind !== 'monster' || isBossId(from.placement.type)) return fail('Bare vanlige monstre kan bli eliter.');
  const p = from.placement;
  const next: Placement = p.elite ? { id: p.id, kind: 'monster', type: p.type, tile: p.tile } : { ...p, elite: true };
  const castle2 = withRoom(castle, { ...from.room, placements: from.room.placements.map((q) => (q.id === placementId ? next : q)) });
  if (!p.elite && castleBuildPoints(castle2) > limits.buildPoints) return fail(`Ikke nok byggepoeng til en elite (${castleBuildPoints(castle2)} av ${limits.buildPoints}).`);
  return { ok: true, castle: castle2 };
}

export function findPlacement(castle: Castle, placementId: string): { room: RoomInstance; placement: Placement } | null {
  for (const room of castle.rooms) {
    const placement = room.placements.find((p) => p.id === placementId);
    if (placement) return { room, placement };
  }
  return null;
}

/** World tile of a placement (for highlighting). */
export function placementWorldTile(room: RoomInstance, p: Placement): TilePos {
  const t = localToRoom(room, p.tile);
  return { x: room.cell.x * CELL_TILES + t.x, y: room.cell.y * CELL_TILES + t.y };
}

function withRoom(castle: Castle, room: RoomInstance): Castle {
  return { ...castle, rooms: castle.rooms.map((r) => (r.id === room.id ? room : r)) };
}
