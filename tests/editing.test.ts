import { describe, expect, it } from 'vitest';
import { castleBuildPoints, castleProblems, heartLimits, starterCastle } from '../src/core/building';
import {
  addPlacement,
  addRoom,
  findPlacement,
  movePlacement,
  moveRoom,
  placementWorldTile,
  removePlacement,
  removeRoom,
  roomAtTile,
  roomCellFor,
  toggleElite,
  turnTrap,
} from '../src/core/editing';
import { CELL_TILES } from '../src/core/rooms';
import type { Castle } from '../src/core/types';

const limits = heartLimits(1, 1);
const ok = (r: ReturnType<typeof addRoom>): Castle => {
  if (!r.ok) throw new Error(r.why);
  return r.castle;
};
/** World tile near the corner of the starter hall (cell 2,3), plus local offsets. */
const hallTile = (dx = 0, dy = 0) => ({ x: 2 * CELL_TILES + 7 + dx, y: 3 * CELL_TILES + 7 + dy });

describe('drag-and-drop editing', () => {
  it('finds the room and template tile under a world tile', () => {
    const c = starterCastle('p', 'x');
    const at = roomAtTile(c, hallTile())!;
    expect(at.room.template).toBe('hall');
    expect(at.local).toEqual({ x: 7, y: 7 });
    expect(roomAtTile(c, { x: 0, y: 0 })).toBeNull();
    expect(roomCellFor({ x: 60, y: 30 }, { x: 1, y: 0 })).toEqual({ x: 1, y: 1 });
  });

  it('adds rooms where they fit, within the room limit, with one entrance', () => {
    const c = starterCastle('p', 'x');
    const next = ok(addRoom(c, 'hall', 0, { x: 3, y: 3 }, limits));
    expect(next.rooms).toHaveLength(5);
    expect(addRoom(c, 'hall', 0, { x: 2, y: 3 }, limits)).toMatchObject({ ok: false });
    expect(addRoom(next, 'corridor', 0, { x: 0, y: 0 }, limits)).toMatchObject({ ok: false, why: expect.stringContaining('Maks 5 rom') });
    expect(addRoom(c, 'entrance', 0, { x: 0, y: 0 }, limits)).toMatchObject({ ok: false, why: expect.stringContaining('inngang') });
  });

  it('swaps the boss room and keeps the boss', () => {
    const c = starterCastle('p', 'x');
    const r = addRoom(c, 'throne', 0, { x: 4, y: 0 }, limits);
    expect(r.ok).toBe(true);
    const next = ok(r);
    expect(next.rooms.some((x) => x.template === 'treasure')).toBe(false);
    const throne = next.rooms.find((x) => x.template === 'throne')!;
    expect(throne.placements.some((p) => p.kind === 'monster' && p.type === 'troll_chieftain')).toBe(true);
  });

  it('moves and turns rooms with their contents, and keeps entrance and boss room', () => {
    const c = starterCastle('p', 'x');
    const moved = ok(moveRoom(c, 'hall', { x: 3, y: 3 }));
    expect(moved.rooms.find((r) => r.id === 'hall')!.cell).toEqual({ x: 3, y: 3 });
    expect(moved.rooms.find((r) => r.id === 'hall')!.placements).toHaveLength(5);
    expect(moveRoom(c, 'hall', { x: 2, y: 2 })).toMatchObject({ ok: false });
    expect(ok(moveRoom(c, 'hall', { x: 2, y: 3 }, 90)).rooms.find((r) => r.id === 'hall')!.rotation).toBe(90);
    expect(removeRoom(c, 'inngang')).toMatchObject({ ok: false });
    expect(removeRoom(c, 'skattkammer')).toMatchObject({ ok: false });
    expect(ok(removeRoom(c, 'korridor')).rooms).toHaveLength(3);
  });

  it('places monsters and traps on free floor within the build points', () => {
    const c = starterCastle('p', 'x');
    const next = ok(addPlacement(c, { kind: 'monster', type: 'snotling', elite: false }, hallTile(), limits));
    expect(castleBuildPoints(next)).toBe(castleBuildPoints(c) + 1);
    expect(castleProblems(next)).toEqual([]);
    // Same tile again: taken.
    expect(addPlacement(next, { kind: 'monster', type: 'snotling', elite: false }, hallTile(), limits)).toMatchObject({ ok: false, why: expect.stringContaining('opptatt') });
    // Outside any room.
    expect(addPlacement(c, { kind: 'trap', type: 'spikes', rotation: 0 }, { x: 0, y: 0 }, limits)).toMatchObject({ ok: false });
    // Too expensive.
    expect(addPlacement(c, { kind: 'monster', type: 'troll', elite: true }, hallTile(), { ...limits, buildPoints: 20 })).toMatchObject({ ok: false, why: expect.stringContaining('byggepoeng') });
    // A boss only goes in the boss room.
    expect(addPlacement(c, { kind: 'monster', type: 'snot_king', elite: false }, hallTile(), limits)).toMatchObject({ ok: false });
  });

  it('moves placements between rooms, removes them, but never the boss', () => {
    const c = starterCastle('p', 'x');
    const corridor = c.rooms.find((r) => r.id === 'korridor')!;
    const target = placementWorldTile(corridor, { id: 'x', kind: 'monster', type: 'snotling', tile: { x: 12, y: 12 } });
    const moved = ok(movePlacement(c, 's1', target));
    expect(findPlacement(moved, 's1')!.room.id).toBe('korridor');
    expect(moved.rooms.find((r) => r.id === 'hall')!.placements.some((p) => p.id === 's1')).toBe(false);
    expect(movePlacement(c, 'boss', hallTile())).toMatchObject({ ok: false });
    expect(removePlacement(c, 'boss')).toMatchObject({ ok: false });
    expect(ok(removePlacement(c, 's1')).rooms.find((r) => r.id === 'hall')!.placements).toHaveLength(4);
  });

  it('turns traps and makes elites when there are points for it', () => {
    const c = starterCastle('p', 'x');
    const withArrow = ok(addPlacement(c, { kind: 'trap', type: 'arrow_trap', rotation: 0 }, hallTile(1, 0), limits));
    const id = withArrow.rooms.find((r) => r.id === 'hall')!.placements.find((p) => p.type === 'arrow_trap')!.id;
    const turned = ok(turnTrap(withArrow, id));
    expect(findPlacement(turned, id)!.placement).toMatchObject({ rotation: 90 });
    const elite = ok(toggleElite(c, 's1', limits));
    expect(findPlacement(elite, 's1')!.placement).toMatchObject({ elite: true });
    expect(findPlacement(ok(toggleElite(elite, 's1', limits)), 's1')!.placement).not.toHaveProperty('elite');
    expect(toggleElite(c, 'boss', limits)).toMatchObject({ ok: false });
  });
});
