// Nine dungeons of our own, one for each place. They are built with the same
// pieces the player has, and can be copied into the builder as a start.

import { MOB_IDS, MOBS, type MobId } from '../mobs';
import type { Rotation, Side4, TrapId } from '../types';
import { railingTiles } from './height';
import { DUNGEON_SIZE, pillarSpots, roomAt, toCastle, type Dungeon, type DungeonDecor, type DungeonGroup, type DungeonMob, type DungeonRoom, type DungeonTrap } from './dungeon';
import { DECOR, PIECES, type DecorId, type PieceId, type TilesetId } from './tilesets';

/** What belongs on the floors of each place (how many in the bag, and what). */
const FURNITURE: Record<TilesetId, [number, DecorId][]> = {
  solkloster: [[3, 'lykt'], [3, 'benk'], [2, 'krukke'], [1, 'statue'], [2, 'merke2'], [1, 'kasser'], [2, 'ruin']],
  gruve: [[3, 'stein'], [2, 'kasser'], [2, 'toenner'], [2, 'merke'], [3, 'krystall'], [2, 'lykt']],
  krypt: [[3, 'kiste'], [2, 'stein'], [3, 'lykt'], [2, 'krukke'], [1, 'ruin'], [1, 'merke']],
  grotte: [[2, 'tre'], [3, 'krystall'], [4, 'lykt'], [3, 'busk'], [2, 'ruin'], [2, 'stein'], [1, 'merke2']],
  skog: [[3, 'busk'], [2, 'stein'], [2, 'tre'], [2, 'merke2'], [2, 'krukke'], [2, 'lykt'], [1, 'ruin'], [1, 'merke']],
  pyramide: [[3, 'krukke'], [1, 'ruin'], [1, 'statue'], [1, 'fakkel'], [2, 'lykt'], [1, 'kiste'], [1, 'merke'], [1, 'stein']],
  hav: [[3, 'busk'], [2, 'tre'], [3, 'lykt'], [1, 'stein'], [1, 'ruin'], [2, 'krukke'], [1, 'krystall']],
  isen: [[3, 'lykt'], [2, 'krystall'], [2, 'ruin'], [2, 'stein'], [2, 'busk'], [2, 'tre'], [1, 'merke']],
  slagg: [[3, 'lykt'], [1, 'merke2'], [2, 'krukke'], [3, 'stein'], [2, 'tre'], [1, 'vaapen']],
};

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
  /**
   * Every pack brings its small ones along: a crowd to run in circles with,
   * and something for the powers you pick up on the way to bite into.
   */
  private crowd(tileset: TilesetId, vault: [number, number], start: [number, number]): void {
    const small = MOB_IDS.find((k) => MOBS[k].faction === tileset && MOBS[k].type === 'snotling')!;
    const taken: [number, number, number][] = [
      ...this.rooms.flatMap((r) => pillarSpots(r).map((p): [number, number, number] => [p.x + 0.5, p.y + 0.5, 2.4])),
      ...this.decor.map((p): [number, number, number] => [p.x, p.y, DECOR[p.piece].solid ? 2.2 : 1]),
      ...this.traps.map((p): [number, number, number] => [p.x, p.y, 2.2]),
      ...this.mobs.map((m): [number, number, number] => [m.x, m.y, 1.9]),
      [vault[0], vault[1], 3],
      [start[0], start[1], 12],
    ];
    // Nobody stands on the edge of a drop.
    const edge = new Set(railingTiles(toCastle(this.sheet('x', '', tileset, start, vault)).layout!, DUNGEON_SIZE, DUNGEON_SIZE));
    for (const r of this.rooms) for (const p of pillarSpots(r)) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) edge.add((p.y + dy) * DUNGEON_SIZE + p.x + dx);
    for (const p of this.decor) if (DECOR[p.piece].solid) edge.add(p.y * DUNGEON_SIZE + p.x);
    for (const m of this.mobs) {
      const at = roomAt(this, m.x, m.y);
      for (let k = 1; k < 40 && edge.has(m.y * DUNGEON_SIZE + m.x); k++) {
        const x = Math.round(m.x + Math.cos(k * 2.4) * (0.5 + k * 0.15)), y = Math.round(m.y + Math.sin(k * 2.4) * (0.5 + k * 0.15));
        if (roomAt(this, x, y) === at && !edge.has(y * DUNGEON_SIZE + x)) Object.assign(m, { x, y });
      }
    }
    for (const g of this.groups) {
      const own = this.mobs.filter((m) => m.group === g.id);
      if (own.length < 3) continue;
      const cx = own.reduce((n, m) => n + m.x, 0) / own.length, cy = own.reduce((n, m) => n + m.y, 0) / own.length;
      const home = roomAt(this, own[0]!.x, own[0]!.y);
      let left = Math.min(5, own.length);
      for (let ring = 3; ring <= 9 && left > 0; ring += 1.5)
        for (let k = 0; k < 10 && left > 0; k++) {
          const a = k * 2.4 + ring;
          const x = Math.round(cx + Math.cos(a) * ring), y = Math.round(cy + Math.sin(a) * ring);
          if (!home || x < home.x + 2 || y < home.y + 2 || x >= home.x + home.w - 2 || y >= home.y + home.h - 2 || roomAt(this, x, y) !== home) continue;
          if (edge.has(y * DUNGEON_SIZE + x)) continue;
          if (taken.some(([tx, ty, r]) => (tx - x) ** 2 + (ty - y) ** 2 < r * r)) continue;
          this.mobs.push({ id: `m${this.mobs.length}`, mob: small, x, y, group: g.id });
          taken.push([x, y, 1.9]);
          left--;
        }
    }
  }
  /** Fills the big floors: things to look at, dodge round and hide behind, never in front of a door. */
  private furnish(tileset: TilesetId, vault: [number, number], start: [number, number]): void {
    const kinds = FURNITURE[tileset];
    const bag = kinds.flatMap(([n, p]) => Array.from({ length: n }, () => p));
    const taken: [number, number, number][] = [
      ...this.rooms.flatMap((r) => pillarSpots(r).map((p): [number, number, number] => [p.x + 0.5, p.y + 0.5, 4.5])),
      ...this.decor.map((p): [number, number, number] => [p.x, p.y, 5.5]),
      ...this.traps.map((p): [number, number, number] => [p.x, p.y, 3.5]),
      ...this.mobs.map((m): [number, number, number] => [m.x, m.y, 3]),
      [vault[0], vault[1], 6],
      [start[0], start[1], 6],
    ];
    // Keep the ways between rooms open.
    const doors: [number, number][] = [];
    for (const a of this.rooms) for (const b of this.rooms) {
      if (a === b) continue;
      const x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w), y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
      if (x1 >= x0 && y1 >= y0) doors.push([(x0 + x1) / 2, (y0 + y1) / 2]);
    }
    let n = 0;
    for (const r of this.rooms) {
      if (r.kind === 'trapp' || r.kind === 'bakke' || r.kind === 'gang' || r.w * r.h < 180) continue;
      let left = Math.round((r.w * r.h) / (r.kind === 'bossrom' ? 190 : 95));
      for (let k = 1; k < 260 && left > 0; k++) {
        // A low-discrepancy walk over the floor: even, but not in rows.
        const u = (k * 0.7549 + r.x * 0.131) % 1, v = (k * 0.5698 + r.y * 0.173) % 1;
        const x = r.x + 3 + Math.floor(u * (r.w - 6)), y = r.y + 3 + Math.floor(v * (r.h - 6));
        // The boss needs the middle of its room.
        if (r.kind === 'bossrom' && Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) < Math.min(r.w, r.h) * 0.3) continue;
        if (roomAt(this, x, y) !== r || doors.some(([dx, dy]) => (dx - x) ** 2 + (dy - y) ** 2 < 64)) continue;
        if (taken.some(([tx, ty, d]) => (tx - x) ** 2 + (ty - y) ** 2 < d * d)) continue;
        this.prop(bag[(n * 7 + 3) % bag.length]!, x, y, ([0, 90, 180, 270] as const)[(k * 3) % 4]);
        taken.push([x, y, 5.5]);
        n++;
        left--;
      }
    }
  }

  /** Two chests off the path: one an elite sits on, one for those who look round. */
  private chests(vault: [number, number], start: [number, number]): void {
    const brute = this.mobs.find((m) => MOBS[m.mob].type === 'troll');
    if (brute) brute.elite = true;
    const solid = [...this.rooms.flatMap((r) => pillarSpots(r)), ...this.decor, ...this.mobs, ...this.traps, { x: vault[0], y: vault[1] }];
    const big = this.rooms.filter((r) => r.kind !== 'trapp' && r.kind !== 'bossrom' && r.kind !== 'skattkammer' && r.w * r.h > 300 && !(Math.abs(start[0] - r.x - r.w / 2) < r.w / 2 && Math.abs(start[1] - r.y - r.h / 2) < r.h / 2));
    const guarded = brute && roomAt(this, brute.x, brute.y);
    const rooms = [...(guarded ? [guarded] : []), ...big.filter((r) => r !== guarded).reverse()].slice(0, 2);
    for (const r of rooms) {
      let best: [number, number] | null = null, far = 0;
      for (const [x, y] of [[r.x + 3, r.y + 3], [r.x + r.w - 4, r.y + 3], [r.x + 3, r.y + r.h - 4], [r.x + r.w - 4, r.y + r.h - 4], [r.x + Math.round(r.w / 2), r.y + 3], [r.x + Math.round(r.w / 2), r.y + r.h - 4]] as const) {
        if (roomAt(this, x, y) !== r || solid.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < 7)) continue;
        const d = Math.hypot(x - start[0], y - start[1]);
        if (d > far) [far, best] = [d, [x, y]];
      }
      if (best) this.trap('bonus_chest', best[0], best[1]);
    }
  }
  done(id: string, name: string, tileset: TilesetId, start: [number, number], vault: [number, number]): Dungeon {
    this.crowd(tileset, vault, start);
    this.chests(vault, start);
    this.furnish(tileset, vault, start);
    return this.sheet(id, name, tileset, start, vault);
  }
  private sheet(id: string, name: string, tileset: TilesetId, start: [number, number], vault: [number, number]): Dungeon {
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

/** Deeper for every hall, then out on a shelf above the black water. */
const lysgrotta = new Plan()
  .room('forrom', 14, 14, 20, 18)
  .room('bakke', 34, 17, 22, 12, 'W', 4, 8)
  .room('kammer', 56, 8, 36, 34, undefined, undefined, 11)
  .room('gang', 69, 42, 10, 14, undefined, undefined, 7)
  .room('storsal', 52, 56, 48, 40, undefined, undefined, 13)
  .room('bakke', 36, 70, 16, 12, 'E', 3, 8)
  .room('kammer', 10, 60, 26, 32, undefined, undefined, 10)
  .room('bakke', 17, 92, 12, 14, 'N', 4, 9)
  .room('bossrom', 10, 106, 44, 38, undefined, undefined, 15)
  .room('skattkammer', 54, 118, 16, 12)
  .pack('Sporflokken', 74, 24, 14, [['sporling', -3, 0], ['sporling', 3, 1], ['sporling', 0, -3], ['sporling', 1, 3], ['skallvakt', -1, 1]])
  .one('dryppskytter', 88, 12, 20)
  .pack('Ved tjernet', 62, 66, 14, [['sporeprest', 0, -3], ['sporling', -3, 0], ['sporling', 3, 0], ['lysmanet', 1, -5]])
  .pack('Trollet og vennene hans', 88, 84, 15, [['grottetroll', 0, 0], ['sporling', -4, 1], ['sporling', 3, 3], ['dryppskytter', 4, -4]])
  .pack('Skallmuren', 22, 74, 13, [['skallvakt', -2, 0], ['skallvakt', 2, 0], ['lysmanet', 0, -5], ['sporling', 0, 3]])
  .one('modermorkel', 32, 126, 18)
  .trap('slime', 74, 48)
  .trap('bear_trap', 72, 52, true)
  .trap('bear_trap', 44, 76, true)
  .trap('trapdoor', 23, 88, true)
  .trap('arrow_trap', 38, 71, false, 90)
  .prop('tre', 60, 12)
  .prop('tre', 88, 38)
  .prop('merke', 56, 92)
  .prop('krystall', 95, 60)
  .prop('krystall', 12, 62)
  .prop('lykt', 32, 88)
  .prop('statue', 14, 110)
  .prop('statue', 50, 110)
  .prop('merke', 14, 140)
  .prop('krystall', 50, 140)
  .prop('bein', 40, 122)
  .done('lysgrotta', 'Lysgrotta', 'grotte', [20, 22], [66, 124]);

/** Through the wood, up the old road, to where the roots meet. */
const taakeskogen = new Plan()
  .room('forrom', 64, 126, 22, 18)
  .room('bakke', 69, 108, 13, 18, 'N', 3)
  .room('kammer', 56, 74, 38, 34)
  .room('gang', 94, 86, 14, 10)
  .room('kammer', 108, 76, 30, 34)
  .room('bakke', 117, 58, 13, 18, 'N', 4)
  .room('storsal', 92, 18, 46, 40)
  .room('gang', 76, 32, 16, 11)
  .room('trapp', 64, 33, 12, 10, 'W', 4)
  .room('bossrom', 18, 14, 46, 46)
  .room('skattkammer', 32, 60, 14, 14)
  .pack('Kvistene', 74, 92, 14, [['barkling', -3, 0], ['barkling', 3, 0], ['barkling', 0, -3], ['barkling', 2, 3], ['eikevakt', 0, 1]])
  .one('tornskytter', 60, 78, 20)
  .pack('Lysningen', 124, 92, 14, [['hjorteseer', 0, -3], ['barkling', -3, 1], ['barkling', 3, 1], ['vettelys', 3, -5]])
  .pack('Galtene', 104, 30, 15, [['villsvin', 0, 0], ['barkling', -3, 3], ['barkling', 3, 3]])
  .pack('Gamleskogen', 126, 46, 14, [['eikevakt', -2, 0], ['tornskytter', 3, 2], ['vettelys', 0, 4], ['barkling', -3, -3]])
  .one('eikevakt', 82, 37, 12)
  .one('rotkongen', 40, 36, 19)
  .trap('bear_trap', 75, 112, true)
  .trap('bear_trap', 100, 90, true)
  .trap('bear_trap', 122, 64, true)
  .trap('arrow_trap', 93, 24, false, 90)
  .trap('hamster_wheel', 74, 38)
  .prop('merke', 66, 130)
  .prop('lykt', 82, 130)
  .prop('tre', 62, 100)
  .prop('tre', 88, 80)
  .prop('merke2', 64, 86)
  .prop('statue', 122, 80)
  .prop('stein', 112, 104)
  .prop('tre', 132, 106)
  .prop('ruin', 98, 52)
  .prop('merke2', 130, 24)
  .prop('merke', 24, 20)
  .prop('merke', 58, 20)
  .prop('merke', 24, 54)
  .prop('lykt', 56, 54)
  .prop('busk', 70, 80)
  .prop('busk', 116, 88)
  .done('taakeskogen', 'Tåkeskogen', 'skog', [75, 136], [39, 70]);

/** Down the ramp, past the court that never adjourned, up to the sun. */
const solkammeret = new Plan()
  .room('forrom', 64, 126, 22, 16)
  .room('bakke', 69, 108, 12, 18, 'S', 4, 8)
  .room('kammer', 58, 78, 34, 30, undefined, undefined, 10)
  .room('trapp', 46, 88, 12, 10, 'W', 4, 8)
  .room('kammer', 16, 78, 30, 32, undefined, undefined, 10)
  .room('gang', 26, 62, 9, 16, undefined, undefined, 7)
  .room('soylesal', 14, 18, 48, 44, undefined, undefined, 13)
  .room('trapp', 62, 34, 14, 12, 'E', 5, 9)
  .room('bossrom', 76, 16, 48, 46)
  .room('skattkammer', 124, 32, 16, 14)
  .pack('Gravrøverne', 75, 94, 14, [['sandrotte', -3, 0], ['sandrotte', 3, 0], ['sandrotte', 0, -3], ['sandrotte', 2, 3]])
  .one('skarabe', 88, 82, 12)
  .pack('Æresvakten', 30, 94, 14, [['gravsoldat', -2, 0], ['gravsoldat', 2, 0], ['balsamerer', 0, 5], ['sandrotte', -4, 3]])
  .pack('Hoffet', 28, 36, 14, [['balsamerer', 0, 0], ['sjakalskytter', -4, -3], ['gravsoldat', 2, 3], ['sandrotte', -3, 3]])
  .pack('Vokterne', 50, 48, 15, [['steinvokter', 0, 0], ['sandaand', 3, 4], ['sandrotte', -3, 2]])
  .one('skarabe', 42, 24, 11)
  .one('solfarao', 100, 39, 19)
  .trap('spikes', 73, 112)
  .trap('spikes', 74, 112)
  .trap('spikes', 75, 112)
  .trap('trapdoor', 30, 68, true)
  .trap('arrow_trap', 33, 64, false, 270)
  .trap('flamethrower', 16, 40, false, 90)
  .trap('bear_trap', 54, 40, true)
  .prop('statue', 66, 130)
  .prop('statue', 83, 130)
  .prop('merke', 62, 82)
  .prop('krukke', 88, 104)
  .prop('merke2', 20, 82)
  .prop('merke2', 20, 104)
  .prop('fakkel', 42, 82)
  .prop('fakkel', 18, 22)
  .prop('fakkel', 57, 22)
  .prop('statue', 82, 20)
  .prop('statue', 118, 20)
  .prop('fakkel', 82, 56)
  .prop('fakkel', 118, 56)
  .prop('merke', 120, 39)
  .prop('krukke', 132, 33)
  .done('solkammeret', 'Solkammeret', 'pyramide', [75, 135], [135, 39]);

/** The palace the tide took. The court is still at table. */
const druknedepalass = new Plan()
  .room('forrom', 14, 62, 18, 22)
  .room('bakke', 32, 67, 20, 12, 'W', 5, 8)
  .room('kammer', 52, 56, 34, 34, undefined, undefined, 12)
  .room('gang', 64, 42, 9, 14)
  .room('kammer', 54, 14, 30, 28, undefined, undefined, 11)
  .room('trapp', 84, 22, 12, 10, 'E', 4, 9)
  .room('soylesal', 96, 12, 44, 48, undefined, undefined, 13)
  .room('trapp', 112, 60, 14, 14, 'N', 5, 10)
  .room('bossrom', 94, 74, 48, 46)
  .room('skattkammer', 110, 120, 16, 14)
  .pack('Stimen', 70, 74, 14, [['dypling', -3, 0], ['dypling', 3, 0], ['dypling', 0, -3], ['dypling', 0, 3], ['krabbevakt', -5, 0]])
  .one('harpunist', 82, 60, 20)
  .pack('Perlekammeret', 68, 26, 14, [['perleprest', 0, -3], ['krabbevakt', -2, 1], ['dypling', 3, 1], ['manetaand', 5, -5]])
  .pack('Ankerlaget', 124, 26, 15, [['dyphavsbrute', 0, 0], ['dypling', -3, 3], ['harpunist', 4, -5]])
  .pack('Taffelet', 108, 46, 14, [['krabbevakt', 0, 0], ['dypling', -3, 2], ['dypling', 3, 2], ['perleprest', 0, 5]])
  .one('manetaand', 132, 50, 16)
  .one('tidedronning', 118, 98, 19)
  .trap('bear_trap', 44, 73, true)
  .trap('trapdoor', 68, 50, true)
  .trap('arrow_trap', 98, 40, false, 90)
  .trap('slime', 118, 66)
  .trap('bear_trap', 116, 40, true)
  .prop('fakkel', 18, 66)
  .prop('fakkel', 18, 80)
  .prop('statue', 56, 60)
  .prop('statue', 56, 86)
  .prop('tre', 82, 86)
  .prop('merke', 58, 18)
  .prop('merke2', 78, 38)
  .prop('tre', 100, 16)
  .prop('tre', 136, 56)
  .prop('fakkel', 100, 80)
  .prop('fakkel', 136, 80)
  .prop('fakkel', 100, 114)
  .prop('fakkel', 136, 114)
  .prop('merke', 104, 98)
  .prop('busk', 60, 70)
  .prop('busk', 130, 98)
  .done('druknedepalass', 'Det druknede palasset', 'hav', [20, 73], [118, 129]);

/** Up the frozen stair, under the northern lights, to a very old king. */
const frostborgen = new Plan()
  .room('forrom', 14, 120, 24, 20)
  .room('bakke', 19, 100, 14, 20, 'N', 5)
  .room('kammer', 12, 64, 34, 36)
  .room('trapp', 46, 76, 14, 12, 'E', 5)
  .room('soylesal', 60, 62, 46, 42)
  .room('gang', 76, 48, 12, 14)
  .room('kammer', 66, 18, 32, 30)
  .room('trapp', 98, 26, 14, 14, 'E', 5)
  .room('bossrom', 112, 12, 34, 46)
  .room('skattkammer', 121, 58, 16, 14)
  .pack('Nissene', 28, 86, 14, [['rimnisse', -3, 0], ['rimnisse', 3, 0], ['rimnisse', 0, -3], ['rimnisse', 1, 3], ['isvakt', 0, 0]])
  .one('snoskytter', 40, 68, 20)
  .pack('Runeringen', 74, 76, 14, [['runemor', 0, 0], ['rimnisse', -3, 2], ['rimnisse', 3, 2], ['frostaand', 0, -5]])
  .pack('Snømannen', 96, 92, 15, [['yeti', 0, 0], ['snoskytter', 4, -5], ['rimnisse', -4, 1]])
  .pack('Murvakten', 82, 34, 14, [['isvakt', -2, 0], ['isvakt', 2, 0], ['runemor', 0, -5], ['frostaand', 5, -4]])
  .one('jotunkong', 129, 32, 19)
  .trap('bear_trap', 26, 106, true)
  .trap('spikes', 81, 54)
  .trap('spikes', 82, 54)
  .trap('spikes', 83, 54)
  .trap('trapdoor', 70, 90, true)
  .trap('arrow_trap', 61, 66, false, 90)
  .trap('bear_trap', 94, 30, true)
  .prop('merke', 17, 124)
  .prop('lykt', 34, 124)
  .prop('tre', 16, 96)
  .prop('tre', 42, 96)
  .prop('merke', 16, 68)
  .prop('krystall', 102, 66)
  .prop('statue', 82, 98)
  .prop('merke2', 70, 22)
  .prop('statue', 82, 21)
  .prop('fakkel', 116, 16)
  .prop('fakkel', 142, 16)
  .prop('fakkel', 116, 53)
  .prop('fakkel', 142, 53)
  .prop('kiste', 125, 68)
  .done('frostborgen', 'Frostborgen', 'isen', [25, 132], [129, 67]);

/** Follow the heat. */
const slaggsmia = new Plan()
  .room('forrom', 116, 14, 22, 18)
  .room('bakke', 96, 17, 20, 12, 'E', 5, 8)
  .room('kammer', 62, 10, 34, 34, undefined, undefined, 12)
  .room('gang', 74, 44, 10, 14, undefined, undefined, 7)
  .room('storsal', 54, 58, 50, 46, undefined, undefined, 14)
  .room('trapp', 104, 74, 14, 12, 'E', 4, 9)
  .room('kammer', 118, 64, 24, 34, undefined, undefined, 11)
  .room('trapp', 40, 74, 14, 14, 'W', 5, 10)
  .room('bossrom', 8, 58, 32, 48, undefined, undefined, 15)
  .room('skattkammer', 16, 106, 16, 14)
  .pack('Svennene', 80, 26, 14, [['gloding', -3, 0], ['gloding', 3, 0], ['gloding', 0, -3], ['gloding', 1, 3], ['slaggvakt', -1, 0]])
  .one('globille', 92, 38, 12)
  .pack('Esselaget', 66, 70, 14, [['smiprest', 0, -2], ['gloding', -3, 1], ['gloding', 3, 1], ['flammeaand', 2, -5]])
  .pack('Golemen', 90, 92, 15, [['magmagolem', 0, 0], ['glorskytter', 5, 2], ['gloding', -3, 2]])
  .pack('Støperiet', 130, 82, 14, [['slaggvakt', -2, 0], ['slaggvakt', 2, 0], ['smiprest', 0, 6], ['flammeaand', 4, -6]])
  .one('globille', 60, 96, 11)
  .one('smimester', 24, 82, 19)
  .trap('flamethrower', 76, 44, false, 0)
  .trap('bear_trap', 78, 52, true)
  .trap('powder_barrel', 72, 80)
  .trap('powder_barrel', 98, 62)
  .trap('spikes', 110, 78)
  .trap('spikes', 110, 79)
  .trap('spikes', 110, 80)
  .trap('hamster_wheel', 48, 78)
  .prop('lykt', 120, 18)
  .prop('merke2', 134, 28)
  .prop('merke', 78, 13)
  .prop('merke2', 66, 38)
  .prop('merke', 79, 100)
  .prop('lykt', 58, 62)
  .prop('lykt', 100, 100)
  .prop('merke', 138, 81, 270)
  .prop('krukke', 122, 94)
  .prop('fakkel', 12, 62)
  .prop('fakkel', 36, 62)
  .prop('fakkel', 12, 102)
  .prop('fakkel', 36, 102)
  .prop('merke2', 24, 62)
  .done('slaggsmia', 'Slaggsmia', 'slagg', [130, 23], [23, 115]);

/** In the order a hero would meet them. */
export const SAMPLES: readonly Dungeon[] = [taakeskogen, klokketaarnet, kruttgangen, lysgrotta, solkammeret, druknedepalass, askedypet, frostborgen, slaggsmia];
