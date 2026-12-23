// Three dungeons of our own, one for each set. They are built with the same
// pieces the player has, and can be copied into the builder as a start.

import type { MobId } from '../mobs';
import type { Rotation, Side4, TrapId } from '../types';
import type { Dungeon, DungeonDecor, DungeonGroup, DungeonMob, DungeonRoom, DungeonTrap } from './dungeon';
import { PIECES, type DecorId, type PieceId, type TilesetId } from './tilesets';

class Plan {
  rooms: DungeonRoom[] = [];
  groups: DungeonGroup[] = [];
  mobs: DungeonMob[] = [];
  traps: DungeonTrap[] = [];
  decor: DungeonDecor[] = [];
  room(kind: PieceId, x: number, y: number, w: number, h: number, up?: Side4, rise?: number, ceiling?: number): this {
    const p = PIECES[kind];
    this.rooms.push({ id: `r${this.rooms.length}`, kind, x, y, w, h, ceiling: ceiling ?? p.ceiling, pillars: 'pillars' in p, ...('rise' in p ? { rise: rise ?? p.rise, up: up ?? 'N' } : {}) });
    return this;
  }
  /** A group round a middle point: [mob, dx, dy] each. */
  pack(name: string, x: number, y: number, aggro: number, members: [MobId, number, number][]): this {
    const id = `g${this.groups.length}`;
    this.groups.push({ id, name, aggro, linked: true });
    for (const [mob, dx, dy] of members) this.mobs.push({ id: `m${this.mobs.length}`, mob, x: x + dx, y: y + dy, group: id });
    return this;
  }
  one(mob: MobId, x: number, y: number, aggro: number, elite = false): this {
    this.mobs.push({ id: `m${this.mobs.length}`, mob, x, y, group: null, aggro, ...(elite ? { elite } : {}) });
    return this;
  }
  trap(type: TrapId, x: number, y: number, hidden = false, rotation: Rotation = 0): this {
    this.traps.push({ id: `t${this.traps.length}`, type, x, y, rotation, hidden });
    return this;
  }
  prop(piece: DecorId, x: number, y: number, rotation: Rotation = 0): this {
    this.decor.push({ id: `p${this.decor.length}`, piece, x, y, rotation });
    return this;
  }
  done(id: string, name: string, tileset: TilesetId, start: [number, number], vault: [number, number]): Dungeon {
    return { schema: 1, id, name, tileset, level: 30, timeLimit: 600, rooms: this.rooms, groups: this.groups, mobs: this.mobs, traps: this.traps, decor: this.decor, start: { x: start[0], y: start[1] }, vault: { x: vault[0], y: vault[1] } };
  }
}

/** Up the hill to the bell: gatehouse, court, a stair to the great hall, and the bell loft on top. */
const klokketaarnet = new Plan()
  .room('forrom', 20, 126, 18, 16)
  .room('gang', 25, 114, 8, 12)
  .room('kammer', 14, 84, 32, 30, undefined, undefined, 10)
  .room('trapp', 46, 94, 12, 10, 'E', 4)
  .room('soylesal', 58, 74, 56, 44)
  .room('trapp', 80, 60, 14, 14, 'N', 5, 9)
  .room('bossrom', 64, 14, 46, 46)
  .room('skattkammer', 110, 32, 18, 12)
  .pack('Vaktlaget i gården', 30, 96, 14, [['novise', -3, 0], ['novise', 3, 0], ['novise', -1, -3], ['klostervakt', 1, 2]])
  .one('lysskytter', 18, 88, 20)
  .pack('Koret', 74, 82, 14, [['korleder', 0, -2], ['novise', -3, 1], ['novise', 3, 1], ['fakkelmunk', 2, -4]])
  .pack('Søndre benkerader', 86, 110, 13, [['novise', -4, 0], ['novise', -2, 2], ['novise', 2, 2], ['novise', 4, 0], ['lysskytter', 0, 4]])
  .pack('Klokkeløfterne', 104, 92, 15, [['klokkeloefter', 0, 0], ['klostervakt', -3, 3], ['korleder', 3, -3]])
  .one('klostervakt', 87, 68, 12, false)
  .one('abbed', 87, 32, 18)
  .trap('spikes', 28, 119, false)
  .trap('spikes', 29, 119, false)
  .trap('spikes', 30, 119, false)
  .trap('bear_trap', 62, 99, true)
  .trap('bear_trap', 88, 77, true)
  .trap('arrow_trap', 59, 106, false, 0)
  .prop('statue', 22, 130)
  .prop('statue', 35, 130)
  .prop('fakkel', 18, 110)
  .prop('fakkel', 42, 110)
  .prop('benk', 72, 100)
  .prop('benk', 72, 104)
  .prop('benk', 98, 100)
  .prop('benk', 98, 104)
  .prop('fakkel', 70, 20)
  .prop('fakkel', 104, 20)
  .prop('fakkel', 70, 54)
  .prop('fakkel', 104, 54)
  .prop('statue', 114, 34)
  .prop('statue', 114, 41)
  .done('klokketaarnet', 'Klokketårnet', 'solkloster', [28, 134], [124, 38]);

/** Down one hill and up another, round a lake of crystal. */
const kruttgangen = new Plan()
  .room('forrom', 12, 12, 20, 18)
  .room('bakke', 32, 15, 24, 12, 'W', 5, 8)
  .room('kammer', 56, 8, 34, 32, undefined, undefined, 11)
  .room('gang', 68, 40, 9, 16, undefined, undefined, 7)
  .room('storsal', 48, 56, 50, 44, undefined, undefined, 14)
  .room('bakke', 32, 70, 16, 13, 'W', 4, 9)
  .room('kammer', 8, 62, 24, 30, undefined, undefined, 10)
  .room('trapp', 14, 92, 10, 12, 'S', 5, 9)
  .room('bossrom', 8, 104, 44, 40, undefined, undefined, 15)
  .room('skattkammer', 52, 118, 16, 12)
  .pack('Vognlaget', 72, 22, 14, [['hakkefant', -3, 0], ['hakkefant', 3, 1], ['hakkefant', 0, -3], ['hakkefant', 1, 3], ['gruvevakt', -1, 1]])
  .one('sprengbille', 84, 34, 12)
  .pack('Kruttlaget', 60, 66, 14, [['kruttkaster', -2, -2], ['boltskytter', 2, -3], ['hakkefant', 0, 1], ['hakkefant', 3, 2]])
  .pack('Knuserne', 86, 88, 15, [['malmknuser', 0, 0], ['lampekone', 3, 3], ['hakkefant', -3, 1], ['hakkefant', -2, -3]])
  .one('sprengbille', 72, 80, 11)
  .pack('Nattskiftet', 18, 78, 14, [['gruvevakt', 0, 0], ['hakkefant', -3, 2], ['hakkefant', 3, 2], ['boltskytter', 0, -6]])
  .one('storformann', 30, 124, 18)
  .trap('powder_barrel', 60, 12)
  .trap('powder_barrel', 72, 68)
  .trap('bear_trap', 72, 48, true)
  .trap('bear_trap', 40, 76, true)
  .trap('trapdoor', 73, 52, true)
  .trap('hamster_wheel', 18, 98, false)
  .prop('krystall', 86, 12)
  .prop('krystall', 52, 94)
  .prop('krystall', 94, 60)
  .prop('kasser', 14, 14)
  .prop('toenner', 28, 15)
  .prop('toenner', 60, 36)
  .prop('kasser', 10, 88)
  .prop('fakkel', 12, 108)
  .prop('fakkel', 48, 108)
  .prop('fakkel', 12, 140)
  .prop('fakkel', 48, 140)
  .prop('krystall', 65, 121)
  .done('kruttgangen', 'Kruttgangen', 'gruve', [18, 20], [64, 124]);

/** Three floors down to where the ash is warm. */
const askedypet = new Plan()
  .room('forrom', 66, 126, 18, 16)
  .room('trapp', 70, 114, 10, 12, 'S', 5, 8)
  .room('kammer', 60, 88, 30, 26, undefined, undefined, 10)
  .room('gang', 90, 97, 14, 8)
  .room('kammer', 104, 88, 26, 28, undefined, undefined, 10)
  .room('trapp', 111, 74, 11, 14, 'S', 5, 9)
  .room('soylesal', 88, 30, 44, 44, undefined, undefined, 13)
  .room('trapp', 74, 46, 14, 11, 'E', 4, 9)
  .room('bossrom', 28, 28, 46, 46)
  .room('skattkammer', 12, 45, 16, 12)
  .pack('De første gravene', 74, 98, 13, [['gravgast', -3, 0], ['gravgast', 3, 0], ['gravgast', 0, -3], ['beinvakt', 0, 2]])
  .pack('Likvaken', 118, 104, 14, [['likprest', 0, 3], ['gravgast', -3, 0], ['gravgast', 3, 0], ['beinskytter', -2, 6]])
  .one('askeaand', 126, 94, 18)
  .pack('Askekoret', 100, 60, 14, [['askeaand', 0, 0], ['gravgast', -3, 2], ['gravgast', 2, 3], ['likprest', 3, -2]])
  .pack('Kolossens vakt', 118, 42, 14, [['likkoloss', 0, 0], ['beinvakt', -3, 3], ['beinskytter', 4, -4]])
  .one('beinskytter', 92, 36, 20)
  .one('askedronning', 46, 50, 18)
  .trap('trapdoor', 96, 100, true)
  .trap('spikes', 74, 110)
  .trap('spikes', 75, 110)
  .trap('flamethrower', 90, 58, false, 0)
  .trap('bear_trap', 116, 86, true)
  .trap('bear_trap', 92, 50, true)
  .prop('kiste', 64, 94)
  .prop('kiste', 64, 100)
  .prop('kiste', 86, 94, 180)
  .prop('kiste', 108, 110)
  .prop('kiste', 126, 110)
  .prop('bein', 82, 108)
  .prop('bein', 100, 40)
  .prop('statue', 69, 130)
  .prop('statue', 80, 130)
  .prop('fakkel', 34, 34)
  .prop('fakkel', 68, 34)
  .prop('fakkel', 34, 68)
  .prop('fakkel', 68, 68)
  .prop('statue', 20, 47)
  .prop('statue', 20, 54)
  .done('askedypet', 'Askedypet', 'krypt', [74, 138], [15, 51]);

export const SAMPLES: readonly Dungeon[] = [klokketaarnet, kruttgangen, askedypet];
