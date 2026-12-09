import { describe, expect, it } from 'vitest';
import { castleProblems, placementProblem, roomFits } from '../src/core/building';
import { Bot } from '../src/core/bot';
import { buildCastleMap, floorAt } from '../src/core/castleMap';
import { addRoom } from '../src/core/editing';
import { heartLimits } from '../src/core/building';
import { ROOM_TEMPLATES } from '../src/core/rooms';
import { NO_INPUT } from '../src/core/sim/input';
import { RaidSim } from '../src/core/sim/raidSim';
import type { SimEvent } from '../src/core/sim/state';
import type { Castle, RoomInstance } from '../src/core/types';

/** The first free floor tile of a room (not in a doorway lane). */
function freeTile(room: RoomInstance, skip = 0): { x: number; y: number } {
  const rows = ROOM_TEMPLATES[room.template].rows;
  let n = 0;
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows[y]!.length; x++) {
      if (placementProblem(room, { x, y }, { kind: 'trap', type: 'trapdoor' })) continue;
      if (n++ === skip) return { x, y };
    }
  throw new Error('no free tile');
}

function cellarCastle(): Castle {
  const hall: RoomInstance = { id: 'h', template: 'hall', cell: { x: 1, y: 3 }, rotation: 0, placements: [] };
  hall.placements.push({ id: 'fall', kind: 'trap', type: 'trapdoor', tile: freeTile(hall, 6) });
  const secret: RoomInstance = { id: 'x', template: 'secret_room', cell: { x: 3, y: 3 }, rotation: 0, placements: [] };
  secret.placements.push({ id: 'chest', kind: 'trap', type: 'bonus_chest', tile: freeTile(secret, 3) });
  const boss = ROOM_TEMPLATES.treasure.boss!.bossAt;
  return {
    schemaVersion: 3,
    id: 'floors',
    ownerId: null,
    name: 'Kjellerborgen',
    version: 1,
    heartLevel: 5,
    validation: null,
    rooms: [
      { id: 'e', template: 'entrance', cell: { x: 2, y: 4 }, rotation: 0, placements: [] },
      { id: 's', template: 'spiral_down', cell: { x: 2, y: 3 }, rotation: 0, placements: [{ id: 'm1', kind: 'monster', type: 'snotling', tile: { x: 6, y: 12 } }] },
      secret,
      hall,
      { id: 'ch', template: 'hall', cell: { x: 1, y: 3 }, rotation: 0, floor: -1, placements: [] },
      { id: 'c', template: 'corridor', cell: { x: 2, y: 2 }, rotation: 0, floor: -1, placements: [{ id: 'm2', kind: 'monster', type: 'snotling', tile: { x: 12, y: 8 } }] },
      { id: 't', template: 'treasure', cell: { x: 2, y: 1 }, rotation: 0, floor: -1, placements: [{ id: 'b', kind: 'monster', type: 'troll_chieftain', tile: boss }] },
    ],
  };
}

describe('floors, stairs and secrets', () => {
  it('builds a castle with a cellar: two floors, stairs both ways and a secret door', () => {
    const map = buildCastleMap(cellarCastle());
    expect(map.errors).toEqual([]);
    expect(map.floors.map((f) => f.floor)).toEqual([-1, 0]);
    expect(map.stairs).toHaveLength(2);
    expect(map.stairs.find((s) => s.floor === 0)?.descends).toBe(true);
    expect(map.stairs.find((s) => s.floor === -1)?.descends).toBe(false);
    expect(map.portals.length).toBe(8);
    expect(map.secretDoors).toHaveLength(1);
    // The vault is in the cellar.
    expect(floorAt(map, map.vault.x).floor).toBe(-1);
    expect(castleProblems(cellarCastle())).toEqual([]);
  });

  it('a hero walks down the spiral stair, the boss in the cellar falls', () => {
    const sim = new RaidSim(cellarCastle(), { seed: 5, profile: 'standard', classId: 'warrior', timeLimitSeconds: 300 });
    const bot = new Bot(sim);
    const floors = new Set<number>();
    let stairs = 0;
    while (sim.status === 'running') {
      for (const e of sim.step(bot.input())) if (e.type === 'stairs') stairs++;
      floors.add(floorAt(sim.map, sim.hero.x).floor);
    }
    expect(sim.status).toBe('won');
    expect(stairs).toBeGreaterThan(0);
    expect([...floors].sort()).toEqual([-1, 0]);
  });

  it('pushing on a cracked wall opens the secret door', () => {
    const sim = new RaidSim(cellarCastle(), { seed: 5, profile: 'standard', classId: 'warrior' });
    const d = sim.map.secretDoors[0]!;
    // Stand just west of the door and lean east into it.
    const t = d.tiles.reduce((a, p) => (p.x < a.x ? p : a));
    sim.hero.x = t.x - 0.6;
    sim.hero.y = t.y + 0.5;
    expect(sim.grid.walk[t.y * sim.map.width + t.x]).toBe(0);
    const events: SimEvent[] = [];
    for (let i = 0; i < 20; i++) events.push(...sim.step({ ...NO_INPUT, moveX: 1 }));
    expect(events.some((e) => e.type === 'secretOpened')).toBe(true);
    expect(sim.secrets[0]!.open).toBe(true);
    expect(sim.grid.walk[t.y * sim.map.width + t.x]).toBe(1);
  });

  it('a trap door drops you to the floor below', () => {
    const sim = new RaidSim(cellarCastle(), { seed: 5, profile: 'standard', classId: 'warrior' });
    const trap = sim.traps.find((t) => t.type === 'trapdoor')!;
    sim.hero.x = trap.tx + 0.5;
    sim.hero.y = trap.ty + 0.5;
    const hp = sim.hero.hp;
    const events = sim.step(NO_INPUT);
    expect(events.some((e) => e.type === 'heroFell')).toBe(true);
    expect(floorAt(sim.map, sim.hero.x).floor).toBe(-1);
    expect(sim.hero.hp).toBeLessThan(hp);
  });

  it('stairs need the same cell free on the floor they lead to, and a floor to lead to', () => {
    const c = cellarCastle();
    // The cellar hall sits under the hall: a stair down there has nowhere to land.
    const blocked: RoomInstance = { id: 'z', template: 'cellar_stairs', cell: { x: 1, y: 3 }, rotation: 0, placements: [] };
    expect(roomFits({ ...c, rooms: c.rooms.filter((r) => r.id !== 'h') }, blocked)).toBe(false);
    const limits = heartLimits(5);
    expect(addRoom(c, 'spiral_down', 0, { x: 4, y: 4 }, limits, -1).ok).toBe(false);
    expect(addRoom(c, 'spiral_up', 0, { x: 4, y: 4 }, limits, 0).ok).toBe(true);
    expect(addRoom(c, 'entrance', 0, { x: 4, y: 4 }, limits, 1).ok).toBe(false);
  });
});

import { GYM_CASTLE } from '../src/core/castles/gym';
describe('testbanen', () => {
  it('builds from a metric floor plan and can be won', () => {
    const m = buildCastleMap(GYM_CASTLE);
    expect(m.errors).toEqual([]);
    expect(m.monsters.length).toBe(12);
    const sim = new RaidSim(GYM_CASTLE, { seed: 3, profile: 'standard', classId: 'warrior', timeLimitSeconds: 300 });
    const bot = new Bot(sim);
    while (sim.status === 'running') sim.step(bot.input());
    expect(sim.status).toBe('won');
  });
});
