// Deterministic raid simulation at a fixed 20 Hz tick.
// Same castle + same seed + same inputs = same result, on any machine.
// No rendering, no wall-clock time, no Math.random: the renderer reads the
// state, the server can replay it, and the bot/AI validation can run it headless.

import { buildCastleMap, floodDistances, type CastleMap } from '../castleMap';
import { HERO, MONSTERS, TRAPS } from '../content';
import { createRng, hashString, type Rng } from '../rng';
import { computeStars, RULES, TICK_RATE, TICK_SECONDS, timeLimitSeconds, type StarResult } from '../rules';
import type { Castle, MonsterId, ProfileType, TrapId } from '../types';
import { circleHitsWall, hasLineOfSight, moveBody } from './geometry';
import type { TickInput } from './input';

const ticks = (seconds: number) => Math.round(seconds * TICK_RATE);

export type RaidStatus = 'running' | 'won' | 'lost';

export interface HeroState {
  x: number;
  y: number;
  /** Facing, unit vector. */
  fx: number;
  fy: number;
  hp: number;
  attackCooldown: number;
  /** Ticks left of the swing animation (for the renderer). */
  swingTicks: number;
  dashCooldown: number;
  dashTicks: number;
  dashX: number;
  dashY: number;
  invulnerableTicks: number;
  dead: boolean;
  respawnTicks: number;
  room: number;
  checkpointX: number;
  checkpointY: number;
}

export type MonsterMode = 'idle' | 'chase' | 'windup' | 'dead';

export interface MonsterState {
  id: number;
  placementId: string;
  type: MonsterId;
  x: number;
  y: number;
  hp: number;
  mode: MonsterMode;
  aware: boolean;
  modeTicks: number;
  attackCooldown: number;
}

export interface TrapState {
  placementId: string;
  type: TrapId;
  tx: number;
  ty: number;
  /** Tick offset so neighbouring traps alternate. */
  phase: number;
  /** Last cycle each target was hit in: index 0 = hero, 1.. = monsters. */
  lastHitCycle: Int32Array;
}

export type SimEvent =
  | { type: 'swing' }
  | { type: 'dash' }
  | { type: 'heroHit'; amount: number; source: 'monster' | 'trap' }
  | { type: 'monsterHit'; id: number; amount: number }
  | { type: 'monsterWindup'; id: number }
  | { type: 'monsterAggro'; id: number }
  | { type: 'monsterDied'; id: number; gold: number }
  | { type: 'heroDied' }
  | { type: 'heroRespawned' }
  | { type: 'roomEntered'; room: number }
  | { type: 'won' }
  | { type: 'lost' };

export interface RaidOptions {
  seed: number;
  profile: ProfileType;
}

export interface RaidOutcome extends StarResult {
  timeMs: number;
  deaths: number;
  roomGold: number;
  targetTimeMs: number;
  timeLimitMs: number;
}

const FLOW_REFRESH_TICKS = 5;

export class RaidSim {
  readonly castle: Castle;
  readonly map: CastleMap;
  readonly seed: number;
  readonly targetTimeMs: number;
  readonly timeLimitTicks: number;

  tick = 0;
  status: RaidStatus = 'running';
  deaths = 0;
  roomGold = 0;
  hero: HeroState;
  monsters: MonsterState[];
  traps: TrapState[];

  private rng: Rng;
  private flow: Int32Array;
  private flowTick = -FLOW_REFRESH_TICKS;

  constructor(castle: Castle, options: RaidOptions) {
    this.castle = castle;
    this.map = buildCastleMap(castle);
    if (this.map.errors.length > 0) {
      throw new Error(`Slottet kan ikke spilles: ${this.map.errors.join(' ')}`);
    }
    this.seed = options.seed;
    this.rng = createRng(options.seed);
    this.targetTimeMs = castle.validation?.targetTimeMs ?? 60_000;
    this.timeLimitTicks = ticks(timeLimitSeconds(this.targetTimeMs, options.profile));

    const start = this.map.heroStart;
    const startRoom = this.roomAt(start.x, start.y);
    this.hero = {
      x: start.x,
      y: start.y,
      fx: 0,
      fy: -1,
      hp: HERO.maxHp,
      attackCooldown: 0,
      swingTicks: 0,
      dashCooldown: 0,
      dashTicks: 0,
      dashX: 0,
      dashY: 0,
      invulnerableTicks: 0,
      dead: false,
      respawnTicks: 0,
      room: startRoom,
      checkpointX: start.x,
      checkpointY: start.y,
    };
    this.monsters = this.map.monsters.map((m, i) => ({
      id: i,
      placementId: m.placementId,
      type: m.type,
      x: m.pos.x,
      y: m.pos.y,
      hp: MONSTERS[m.type].maxHp,
      mode: 'idle' as MonsterMode,
      aware: false,
      modeTicks: 0,
      attackCooldown: 0,
    }));
    const def = (t: TrapId) => TRAPS[t];
    this.traps = this.map.traps.map((t) => ({
      placementId: t.placementId,
      type: t.type,
      tx: t.tile.x,
      ty: t.tile.y,
      phase: ((t.tile.x + t.tile.y) % 2) * ticks(def(t.type).upTime),
      lastHitCycle: new Int32Array(this.monsters.length + 1).fill(-1),
    }));
    this.flow = new Int32Array(this.map.width * this.map.height).fill(-1);
  }

  get elapsedMs(): number {
    return Math.round((this.tick * 1000) / TICK_RATE);
  }

  get timeLimitMs(): number {
    return Math.round((this.timeLimitTicks * 1000) / TICK_RATE);
  }

  /** Advances the raid by one tick. Returns what happened, for effects and sound. */
  step(input: TickInput): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.status !== 'running') return events;
    this.tick++;

    this.stepHero(input, events);
    this.refreshFlow();
    this.stepMonsters(events);
    this.separateBodies();
    this.stepTraps(events);
    this.checkEnd(events);
    return events;
  }

  outcome(): RaidOutcome {
    const won = this.status === 'won';
    const stars = computeStars(won, this.elapsedMs, this.targetTimeMs, this.deaths);
    return {
      ...stars,
      timeMs: this.elapsedMs,
      deaths: this.deaths,
      roomGold: this.roomGold,
      targetTimeMs: this.targetTimeMs,
      timeLimitMs: this.timeLimitMs,
    };
  }

  /** Hash of everything that matters, for determinism tests and server checks. */
  stateHash(): number {
    const h = this.hero;
    const parts: (number | string | boolean)[] = [
      this.tick,
      this.status,
      this.deaths,
      this.roomGold,
      this.rng.state(),
      h.x,
      h.y,
      h.fx,
      h.fy,
      h.hp,
      h.attackCooldown,
      h.dashCooldown,
      h.dashTicks,
      h.invulnerableTicks,
      h.dead,
      h.respawnTicks,
    ];
    for (const m of this.monsters) parts.push(m.x, m.y, m.hp, m.mode, m.aware, m.modeTicks, m.attackCooldown);
    return hashString(parts.join('|'));
  }

  roomAt(x: number, y: number): number {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    return this.map.roomOf[ty * this.map.width + tx] ?? -1;
  }

  // ---------------------------------------------------------------- hero

  private stepHero(input: TickInput, events: SimEvent[]): void {
    const h = this.hero;
    if (h.attackCooldown > 0) h.attackCooldown--;
    if (h.swingTicks > 0) h.swingTicks--;
    if (h.dashCooldown > 0) h.dashCooldown--;
    if (h.invulnerableTicks > 0) h.invulnerableTicks--;

    if (h.dead) {
      if (--h.respawnTicks <= 0) {
        h.dead = false;
        h.hp = HERO.maxHp;
        h.x = h.checkpointX;
        h.y = h.checkpointY;
        h.invulnerableTicks = ticks(1);
        events.push({ type: 'heroRespawned' });
      }
      return;
    }

    let mx = input.moveX / 127;
    let my = input.moveY / 127;
    const mlen = Math.sqrt(mx * mx + my * my);
    if (mlen > 1) {
      mx /= mlen;
      my /= mlen;
    }

    // Facing: aim if given, otherwise movement direction.
    const alen = Math.sqrt(input.aimX * input.aimX + input.aimY * input.aimY);
    if (alen > 0) {
      h.fx = input.aimX / alen;
      h.fy = input.aimY / alen;
    } else if (mlen > 0.1) {
      const flen = Math.sqrt(mx * mx + my * my);
      h.fx = mx / flen;
      h.fy = my / flen;
    }

    // Dash.
    if (input.dash && h.dashCooldown === 0 && h.dashTicks === 0) {
      const dx = mlen > 0.1 ? mx : h.fx;
      const dy = mlen > 0.1 ? my : h.fy;
      const dlen = Math.sqrt(dx * dx + dy * dy);
      h.dashX = dx / dlen;
      h.dashY = dy / dlen;
      h.dashTicks = ticks(HERO.dash.duration);
      h.dashCooldown = ticks(HERO.dash.cooldown);
      h.invulnerableTicks = Math.max(h.invulnerableTicks, ticks(HERO.dash.invulnerable));
      events.push({ type: 'dash' });
    }

    if (h.dashTicks > 0) {
      h.dashTicks--;
      const step = HERO.dash.distance / ticks(HERO.dash.duration);
      moveBody(this.map, h, h.dashX * step, h.dashY * step, HERO.radius);
    } else {
      const step = HERO.speed * TICK_SECONDS;
      moveBody(this.map, h, mx * step, my * step, HERO.radius);
    }

    // Attack: an instant swing in a 100° arc.
    if (input.attack && h.attackCooldown === 0 && h.dashTicks === 0) {
      h.attackCooldown = ticks(HERO.sword.cooldown);
      h.swingTicks = ticks(0.2);
      events.push({ type: 'swing' });
      for (const m of this.monsters) {
        if (m.mode === 'dead') continue;
        const def = MONSTERS[m.type];
        const dx = m.x - h.x;
        const dy = m.y - h.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > HERO.sword.range + def.radius) continue;
        if (dist > 0.0001 && (dx * h.fx + dy * h.fy) / dist < HERO.sword.arcCos) continue;
        this.damageMonster(m, HERO.sword.damage, events);
        if (m.hp > 0 && dist > 0.0001) {
          moveBody(this.map, m, (dx / dist) * HERO.sword.knockback, (dy / dist) * HERO.sword.knockback, def.radius);
        }
      }
    }

    // Room change sets the respawn checkpoint.
    const room = this.roomAt(h.x, h.y);
    if (room >= 0 && room !== h.room) {
      h.room = room;
      h.checkpointX = h.x;
      h.checkpointY = h.y;
      events.push({ type: 'roomEntered', room });
    }
  }

  private damageHero(amount: number, source: 'monster' | 'trap', events: SimEvent[]): void {
    const h = this.hero;
    if (h.dead || h.invulnerableTicks > 0) return;
    h.hp = Math.max(0, h.hp - amount);
    h.invulnerableTicks = ticks(HERO.hurtInvulnerable);
    events.push({ type: 'heroHit', amount, source });
    if (h.hp === 0) {
      h.dead = true;
      h.respawnTicks = ticks(RULES.respawnDelaySeconds);
      h.dashTicks = 0;
      this.deaths++;
      events.push({ type: 'heroDied' });
    }
  }

  // ------------------------------------------------------------ monsters

  private damageMonster(m: MonsterState, amount: number, events: SimEvent[]): void {
    if (m.mode === 'dead') return;
    m.hp = Math.max(0, m.hp - amount);
    events.push({ type: 'monsterHit', id: m.id, amount });
    if (m.hp === 0) {
      m.mode = 'dead';
      const gold = MONSTERS[m.type].goldDrop;
      this.roomGold += gold;
      events.push({ type: 'monsterDied', id: m.id, gold });
      return;
    }
    this.alert(m, events);
  }

  private alert(m: MonsterState, events: SimEvent[]): void {
    if (m.aware || m.mode === 'dead') return;
    m.aware = true;
    m.mode = 'chase';
    events.push({ type: 'monsterAggro', id: m.id });
    const call = MONSTERS[m.type].callRange;
    for (const other of this.monsters) {
      if (other.aware || other.mode === 'dead') continue;
      const dx = other.x - m.x;
      const dy = other.y - m.y;
      if (dx * dx + dy * dy <= call * call && hasLineOfSight(this.map, m.x, m.y, other.x, other.y)) {
        this.alert(other, events);
      }
    }
  }

  private refreshFlow(): void {
    const h = this.hero;
    if (h.dead || this.tick - this.flowTick < FLOW_REFRESH_TICKS) return;
    this.flowTick = this.tick;
    this.flow = floodDistances(this.map.tiles, this.map.width, this.map.height, Math.floor(h.x), Math.floor(h.y));
  }

  private stepMonsters(events: SimEvent[]): void {
    const h = this.hero;
    for (const m of this.monsters) {
      if (m.mode === 'dead') continue;
      const def = MONSTERS[m.type];
      if (m.attackCooldown > 0) m.attackCooldown--;
      const dx = h.x - m.x;
      const dy = h.y - m.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const gap = dist - def.radius - HERO.radius;

      if (!m.aware) {
        if (!h.dead && dist <= def.aggroRange && hasLineOfSight(this.map, m.x, m.y, h.x, h.y)) this.alert(m, events);
        continue;
      }

      if (m.mode === 'windup') {
        if (--m.modeTicks <= 0) {
          if (!h.dead && gap <= def.attackRange + 0.3) this.damageHero(def.damage, 'monster', events);
          // A little randomness so a swarm does not attack in lockstep.
          m.attackCooldown = ticks(def.attackCooldown) + this.rng.int(0, 4);
          m.mode = 'chase';
        }
        continue;
      }

      if (h.dead) continue;

      if (gap <= def.attackRange) {
        if (m.attackCooldown === 0) {
          m.mode = 'windup';
          m.modeTicks = ticks(def.windup);
          events.push({ type: 'monsterWindup', id: m.id });
        }
        continue;
      }

      // Chase: straight at the hero when visible, otherwise follow the flow field.
      let tx = h.x;
      let ty = h.y;
      if (!hasLineOfSight(this.map, m.x, m.y, h.x, h.y)) {
        const next = this.nextFlowTile(m.x, m.y);
        if (!next) continue;
        tx = next.x + 0.5;
        ty = next.y + 0.5;
      }
      const ddx = tx - m.x;
      const ddy = ty - m.y;
      const dlen = Math.sqrt(ddx * ddx + ddy * ddy);
      if (dlen < 0.0001) continue;
      const step = Math.min(dlen, def.speed * TICK_SECONDS);
      moveBody(this.map, m, (ddx / dlen) * step, (ddy / dlen) * step, def.radius);
    }
  }

  private nextFlowTile(x: number, y: number): { x: number; y: number } | null {
    const w = this.map.width;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const here = this.flow[cy * w + cx] ?? -1;
    if (here < 0) return null;
    let best: { x: number; y: number } | null = null;
    let bestD = here;
    const options = [
      [cx, cy - 1],
      [cx + 1, cy],
      [cx, cy + 1],
      [cx - 1, cy],
    ] as const;
    for (const [nx, ny] of options) {
      const d = this.flow[ny * w + nx] ?? -1;
      if (d >= 0 && d < bestD) {
        bestD = d;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  /** Pushes overlapping bodies apart so swarms spread out around the hero. */
  private separateBodies(): void {
    const alive = this.monsters.filter((m) => m.mode !== 'dead');
    const h = this.hero;
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i] as MonsterState;
      const ra = MONSTERS[a.type].radius;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j] as MonsterState;
        const rb = MONSTERS[b.type].radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = ra + rb;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        moveBody(this.map, a, (-dx / d) * push, (-dy / d) * push, ra);
        moveBody(this.map, b, (dx / d) * push, (dy / d) * push, rb);
      }
      if (!h.dead) {
        const dx = a.x - h.x;
        const dy = a.y - h.y;
        const d2 = dx * dx + dy * dy;
        const min = ra + HERO.radius;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          moveBody(this.map, a, (dx / d) * (min - d), (dy / d) * (min - d), ra);
        }
      }
    }
  }

  // --------------------------------------------------------------- traps

  /** Whether spikes are up this tick. */
  spikesUp(trap: TrapState, tick = this.tick): boolean {
    const def = TRAPS[trap.type];
    const period = ticks(def.upTime) + ticks(def.downTime);
    return (tick + trap.phase) % period < ticks(def.upTime);
  }

  private stepTraps(events: SimEvent[]): void {
    const h = this.hero;
    for (const trap of this.traps) {
      if (!this.spikesUp(trap)) continue;
      const def = TRAPS[trap.type];
      const period = ticks(def.upTime) + ticks(def.downTime);
      const cycle = Math.floor((this.tick + trap.phase) / period);
      const inside = (x: number, y: number) =>
        x > trap.tx + 0.1 && x < trap.tx + 0.9 && y > trap.ty + 0.1 && y < trap.ty + 0.9;

      if (!h.dead && inside(h.x, h.y) && trap.lastHitCycle[0] !== cycle && h.dashTicks === 0) {
        trap.lastHitCycle[0] = cycle;
        this.damageHero(def.damage, 'trap', events);
      }
      for (const m of this.monsters) {
        if (m.mode === 'dead' || !inside(m.x, m.y) || trap.lastHitCycle[m.id + 1] === cycle) continue;
        trap.lastHitCycle[m.id + 1] = cycle;
        this.damageMonster(m, def.damage, events);
      }
    }
  }

  // ----------------------------------------------------------------- end

  private checkEnd(events: SimEvent[]): void {
    const h = this.hero;
    if (!h.dead) {
      const dx = h.x - this.map.vault.x;
      const dy = h.y - this.map.vault.y;
      if (dx * dx + dy * dy <= RULES.treasureReach * RULES.treasureReach) {
        this.status = 'won';
        events.push({ type: 'won' });
        return;
      }
    }
    if (this.tick >= this.timeLimitTicks) {
      this.status = 'lost';
      events.push({ type: 'lost' });
    }
  }

  /** True if the hero's circle overlaps a wall: should never happen. */
  heroInsideWall(): boolean {
    return circleHitsWall(this.map, this.hero.x, this.hero.y, HERO.radius - 0.01);
  }
}
