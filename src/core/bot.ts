// A simple autopilot: walks the shortest path to the vault, fights what
// attacks it, breaks barricades in its way, uses its skill and potions.
// Used in tests to prove a castle can be completed, as a demo mode, and later
// (v2) to measure target times for AI castles.

import { floodDistances, Tile, walkMask } from './castleMap';
import { CLASSES, HERO_RADIUS, MONSTERS, TRAPS } from './content';
import { hasClearPath, hasLineOfSight } from './sim/geometry';
import { makeInput, NO_INPUT, type TickInput } from './sim/input';
import type { MonsterState, RaidSim } from './sim/raidSim';

export class Bot {
  private toVault: Int32Array;
  /** Distances to the vault around current blockers (refreshed now and then). */
  private live: Int32Array | null = null;
  private liveTick = -999;
  /** Livelock guard: when nothing gets hurt and the vault gets no closer, push in. */
  private progressTick = 0;
  private lastMonsterHp = -1;
  private bestVaultDist = Number.MAX_SAFE_INTEGER;
  private pushUntil = -1;
  /** The monster we're fighting: chased for a while even out of sight, so we don't dither at corners. */
  private engaged: MonsterState | null = null;
  private engagedUntil = -1;

  constructor(private sim: RaidSim) {
    const { map } = sim;
    // Distances to the vault over the castle's static floor (barricades are breakable).
    const tiles = map.tiles.slice();
    const vx = Math.floor(map.vault.x);
    const vy = Math.floor(map.vault.y);
    tiles[vy * map.width + vx] = Tile.Floor;
    this.toVault = floodDistances(walkMask(tiles), map.width, map.height, vx, vy);
  }

  /**
   * Plays fair in guarded rooms: once inside a boss's or elite's room in a
   * fight, it doesn't step back out (that would reset the fight anyway).
   */
  input(): TickInput {
    this.dodging = false;
    const raw = this.decide();
    const sim = this.sim;
    const h = sim.hero;
    // Dodging may step out briefly: the fight only resets after a while outside.
    if (this.dodging || (raw.moveX === 0 && raw.moveY === 0)) return raw;
    const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== 'dead' && m.aware && m.homeRoom === h.room);
    if (!guard) return raw;
    const len = Math.hypot(raw.moveX, raw.moveY);
    const look = 0.8;
    if (sim.roomAt(h.x + (raw.moveX / len) * look, h.y + (raw.moveY / len) * look) === h.room) return raw;
    // Would leave: slide along the room instead, towards its middle.
    const c = this.roomCentre(h.room);
    return { ...raw, ...this.towards(c.x - h.x, c.y - h.y) };
  }

  private dodging = false;
  private centres = new Map<number, { x: number; y: number }>();
  private roomCentre(room: number): { x: number; y: number } {
    let c = this.centres.get(room);
    if (!c) {
      const { roomOf, width } = this.sim.map;
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let i = 0; i < roomOf.length; i++) {
        if (roomOf[i] !== room) continue;
        sx += (i % width) + 0.5;
        sy += Math.floor(i / width) + 0.5;
        n++;
      }
      c = n > 0 ? { x: sx / n, y: sy / n } : { x: this.sim.hero.x, y: this.sim.hero.y };
      this.centres.set(room, c);
    }
    return c;
  }

  private towards(dx: number, dy: number): { moveX: number; moveY: number } {
    const i = makeInput(dx, dy, 0, 0);
    return { moveX: i.moveX, moveY: i.moveY };
  }

  private decide(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (h.dead || sim.status !== 'running') return NO_INPUT;
    const cls = CLASSES[h.classId];
    this.trackProgress();
    const pushing = sim.tick < this.pushUntil;
    const ranged = cls.attack.kind === 'shot';
    const potion = h.hp < h.maxHp * 0.35 && h.potions > 0;

    // Dodge telegraphed attacks first: boss blasts and charges, fireball landing spots.
    const dodge = this.dodge();
    if (dodge) {
      this.dodging = true;
      return makeInput(dodge.x, dodge.y, 0, 0, { potion, dash: dodge.dash });
    }

    // Fight the nearest awake monster that is close enough to matter.
    let target: { x: number; y: number; dist: number; reach: number; boss?: boolean } | null = null;
    let near = 0;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.mode === 'dormant' || !m.aware) continue;
      const dx = m.x - h.x;
      const dy = m.y - h.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 2.2) near++;
      const lookout = ranged ? 7 : 4;
      if (dist > lookout || !hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
      const reach = ranged ? (pushing ? 2.2 : 7) : (cls.attack.kind === 'melee' ? cls.attack.range : 1) + MONSTERS[m.type].radius;
      if (!target || dist < target.dist) target = { x: m.x, y: m.y, dist, reach };
    }
    if (target) {
      const picked = sim.monsters.find((m) => m.x === target!.x && m.y === target!.y) ?? null;
      this.engaged = picked;
      this.engagedUntil = sim.tick + 40;
    } else if (this.engaged && sim.tick < this.engagedUntil && this.engaged.mode !== 'dead' && this.engaged.mode !== 'dormant') {
      const m = this.engaged;
      const dist = Math.hypot(m.x - h.x, m.y - h.y);
      if (dist < 10) target = { x: m.x, y: m.y, dist, reach: ranged ? (pushing ? 2.2 : 7) : (cls.attack.kind === 'melee' ? cls.attack.range : 1) + MONSTERS[m.type].radius };
    }
    // The vault is sealed: go after the final boss wherever it is in its room.
    const boss = sim.boss;
    if (!target && boss && (boss.aware || h.room === boss.homeRoom)) {
      const dist = Math.hypot(boss.x - h.x, boss.y - h.y);
      const reach = ranged ? (pushing ? 2.5 : 6) : (cls.attack.kind === 'melee' ? cls.attack.range : 1) + MONSTERS[boss.type].radius;
      target = { x: boss.x, y: boss.y, dist, reach, boss: true };
    }
    if (target) {
      const ax = target.x - h.x;
      const ay = target.y - h.y;
      // Bosses and elites must be fought from inside their room (shooting in
      // from the doorway only resets them), so walk in before stopping.
      const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== 'dead' && Math.abs(m.x - target!.x) < 1e-9 && Math.abs(m.y - target!.y) < 1e-9);
      const outside = !!guard && h.room !== guard.homeRoom;
      const inReach = !outside && target.dist <= target.reach * 0.9;
      // Abilities: area moves when crowded, the rest when in reach; heal when low.
      const actives = sim.loadout.actives;
      let ability = 0;
      for (let i = 0; i < actives.length && ability === 0; i++) {
        const a = actives[i]!;
        if ((h.abilityCooldowns[i] ?? 0) > 0 || h.kraft < a.cost) continue;
        const k = a.effect.kind;
        const want =
          k === 'whirl' || k === 'nova' ? near >= 2 || (target.boss && target.dist < 2.2) : k === 'heal' ? h.hp < h.maxHp * 0.5 : k === 'blink' ? false : k === 'buff' ? inReach : inReach;
        if (want) ability = i + 1;
      }
      const skill = false;
      // Hunters back off when monsters get close; knights close in.
      const tooClose = ranged && !pushing && target.dist < 2.5;
      let mx = tooClose ? -ax : inReach ? 0 : ax;
      let my = tooClose ? -ay : inReach ? 0 : ay;
      // Pillar or wall in the way: walk around it along the floor instead.
      if (!tooClose && !inReach && !hasClearPath(sim.grid, h.x, h.y, target.x, target.y, HERO_RADIUS)) {
        const step = this.stepTowards(target.x, target.y);
        if (step) {
          mx = step.x - h.x;
          my = step.y - h.y;
        }
      }
      // Shots need a clean line; otherwise step to a better angle.
      const clearShot = !ranged || hasClearPath(sim.grid, h.x, h.y, target.x, target.y, 0.15);
      if (ranged && inReach && !clearShot) {
        const step = this.stepTowards(target.x, target.y);
        if (step) {
          mx = step.x - h.x;
          my = step.y - h.y;
        }
      }
      return makeInput(mx, my, ax, ay, { attack: inReach && clearShot && hasLineOfSight(sim.grid, h.x, h.y, target.x, target.y), skill, ability, potion });
    }

    // Walk towards the vault: around blockers if possible, through them if not.
    const w = sim.map.width;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    const live = this.liveField();
    const field = (live[cy * w + cx] ?? -1) >= 0 ? live : this.toVault;
    const here = field[cy * w + cx] ?? -1;
    let bx = sim.map.vault.x;
    let by = sim.map.vault.y;
    let best = here;
    let nextTile: { x: number; y: number } | null = null;
    for (const [nx, ny] of [
      [cx, cy - 1],
      [cx + 1, cy],
      [cx, cy + 1],
      [cx - 1, cy],
    ] as const) {
      const d = field[ny * w + nx] ?? -1;
      if (d >= 0 && d < best) {
        best = d;
        bx = nx + 0.5;
        by = ny + 0.5;
        nextTile = { x: nx, y: ny };
      }
    }
    // A barricade or barrel in the way: walk up and break it (shoot it from range).
    if (nextTile && field === this.toVault) {
      for (let k = 0; k < 4; k++) {
        const blocker = sim.blockerTrap(cx + (nextTile.x - cx) * (k + 1), cy + (nextTile.y - cy) * (k + 1));
        if (blocker && (blocker.type === 'barricade' || blocker.type === 'powder_barrel')) {
          const ax = blocker.tx + 0.5 - h.x;
          const ay = blocker.ty + 0.5 - h.y;
          const d = Math.sqrt(ax * ax + ay * ay);
          const reach = ranged ? 6 : 1.3;
          const close = d <= reach;
          return makeInput(close ? 0 : ax, close ? 0 : ay, ax, ay, { attack: close, potion });
        }
      }
    }
    return makeInput(bx - h.x, by - h.y, 0, 0, { potion });
  }

  private trackProgress(): void {
    const sim = this.sim;
    let hp = 0;
    for (const m of sim.monsters) if (m.mode !== 'dead' && !m.reserve) hp += m.hp;
    const w = sim.map.width;
    const d = this.toVault[Math.floor(sim.hero.y) * w + Math.floor(sim.hero.x)] ?? -1;
    if (hp !== this.lastMonsterHp || (d >= 0 && d < this.bestVaultDist) || sim.hero.dead) {
      this.lastMonsterHp = hp;
      if (d >= 0 && d < this.bestVaultDist) this.bestVaultDist = d;
      this.progressTick = sim.tick;
    }
    if (sim.tick - this.progressTick > 120 && sim.tick >= this.pushUntil) {
      this.pushUntil = sim.tick + 100;
      this.progressTick = sim.tick;
    }
  }

  private liveField(): Int32Array {
    const sim = this.sim;
    if (!this.live || sim.tick - this.liveTick >= 10) {
      const { map } = sim;
      const walk = sim.grid.walk.slice();
      const vx = Math.floor(map.vault.x);
      const vy = Math.floor(map.vault.y);
      walk[vy * map.width + vx] = 1;
      this.live = floodDistances(walk, map.width, map.height, vx, vy);
      this.liveTick = sim.tick;
    }
    return this.live;
  }

  /** Centre of the next tile on the shortest walk to (x, y), or null. */
  private stepTowards(x: number, y: number): { x: number; y: number } | null {
    const sim = this.sim;
    const { width, height } = sim.map;
    const dist = floodDistances(sim.grid.walk, width, height, Math.floor(x), Math.floor(y));
    const h = sim.hero;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    let best = dist[cy * width + cx] ?? -1;
    let out: { x: number; y: number } | null = null;
    for (const [nx, ny] of [
      [cx, cy - 1],
      [cx + 1, cy],
      [cx, cy + 1],
      [cx - 1, cy],
    ] as const) {
      const d = dist[ny * width + nx] ?? -1;
      if (d >= 0 && (best < 0 || d < best)) {
        best = d;
        out = { x: nx + 0.5, y: ny + 0.5 };
      }
    }
    return out;
  }

  /** A direction to step out of a telegraphed attack, or null. */
  private dodge(): { x: number; y: number; dash: boolean } | null {
    const sim = this.sim;
    const h = sim.hero;
    const boss = sim.boss;
    if (boss && boss.mode === 'windup' && boss.pattern >= 0) {
      const b = MONSTERS[boss.type].behaviour;
      const p = b.kind === 'boss' ? b.patterns[boss.pattern] : undefined;
      const dx = h.x - boss.x;
      const dy = h.y - boss.y;
      const d = Math.hypot(dx, dy) || 1;
      if (p && (p.kind === 'quake' || p.kind === 'slam') && d < p.radius + 1.2) return { x: dx / d, y: dy / d, dash: d < p.radius && boss.modeTicks < 6 };
      if (p && p.kind === 'charge') return { x: -boss.chargeY, y: boss.chargeX, dash: boss.modeTicks < 5 };
    }
    for (const t of sim.traps) {
      if (t.mode !== 'fuse') continue;
      const b = TRAPS[t.type].behaviour;
      const blast = b.kind === 'barrel' ? b.blastRadius : 2;
      const dx = h.x - (t.tx + 0.5);
      const dy = h.y - (t.ty + 0.5);
      const d = Math.hypot(dx, dy);
      if (d < blast + 0.8) return d > 1e-3 ? { x: dx / d, y: dy / d, dash: d < blast } : { x: 1, y: 0, dash: true };
    }
    for (const p of sim.projectiles) {
      if (p.kind !== 'fireball') continue;
      const dx = h.x - p.tx;
      const dy = h.y - p.ty;
      const d = Math.hypot(dx, dy);
      if (d < p.blastRadius + 0.6) return d > 1e-3 ? { x: dx / d, y: dy / d, dash: false } : { x: 1, y: 0, dash: false };
    }
    return null;
  }
}
