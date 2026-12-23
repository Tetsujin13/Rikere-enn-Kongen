// An autopilot for the big WoW-scale rooms: pulls one pack at a time, runs
// from what chases it, and casts whenever there is room to stand still.
// Used in tests (can every class win here alone?) and for the demo mode.

import { Tile, floodDistances } from './castleMap';
import type { BarSpell } from './combat/loadout';
import { CLASSES, HERO_RADIUS } from './content';
import { encodeTarget, spellBlocked, spellInRange } from './sim/combat';
import { circleHitsWall, hasLineOfSight, hasWalkLine } from './sim/geometry';
import { makeInput, NO_INPUT, type TickInput } from './sim/input';
import type { MonsterState, RaidSim } from './sim/raidSim';
import { PICK } from './sim/runLogic';
import { favourite } from './run/cards';

const DIRS = Array.from({ length: 24 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 12), y: Math.sin((k * Math.PI) / 12) }));
const has = (s: BarSpell, k: string) => s.effects.some((f) => f.k === k || (f.k === 'missile' && f.then.some((t) => t.k === k)));
const slows = (s: BarSpell) => s.effects.some((f) => ((f.k === 'aoe' || f.k === 'debuff') && !!(f.slow || f.root || f.stun)) || (f.k === 'summon' && !!f.ally.pulse?.slowSeconds));

export class KiteBot {
  private field: Int32Array | null = null;
  private fieldFor = -1;
  private fieldTick = -99;
  private runX = 0;
  private runY = 0;
  private thinkAt = 0;
  private guard: MonsterState | null = null;

  /** @param index which hero it plays (companions follow the first one between fights) */
  constructor(
    private sim: RaidSim,
    private index = 0,
  ) {}

  input(): TickInput {
    return this.sim.withHero(this.index, () => this.answer());
  }

  private answer(): TickInput {
    const move = this.around(this.play());
    // Answer the card hand on the way (one press; the ability can wait a tick).
    const { hand, cards } = this.sim.hero.run;
    if (!hand) return move;
    return { ...move, skill: false, ability: PICK + favourite(hand, cards) };
  }

  private lastX = 0;
  private lastY = 0;
  private held = 0;
  private turn = 0;
  /** Going nowhere? Break what is in the way, hop, and try round the side. */
  private around(m: TickInput): TickInput {
    const h = this.sim.hero, wants = Math.abs(m.moveX) + Math.abs(m.moveY) > 60;
    // (Looked at over half a second: shuffling back and forth is going nowhere too.)
    this.held = wants && !h.cast && h.rootTicks === 0 ? this.held + 1 : 0;
    if (this.held === 1) {
      this.lastX = h.x;
      this.lastY = h.y;
    }
    const gone = Math.abs(h.x - this.lastX) + Math.abs(h.y - this.lastY);
    if (this.held > 10 && gone > 0.6) this.held = 0;
    if (this.held > 10) {
      this.held = 0;
      this.turn = this.turn > 0 ? -14 : 14;
      return { ...m, aimX: m.moveX, aimY: m.moveY, attack: true, jump: true };
    }
    if (this.turn === 0) return m;
    const s = this.turn > 0 ? 1 : -1;
    this.turn -= s;
    const x = m.moveX * 0.35 - m.moveY * 0.93 * s, y = m.moveY * 0.35 + m.moveX * 0.93 * s;
    return { ...m, moveX: Math.max(-127, Math.min(127, Math.round(x))), moveY: Math.max(-127, Math.min(127, Math.round(y))), aimX: m.moveX, aimY: m.moveY, attack: true };
  }

  private play(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (h.dead) return NO_INPUT;
    const awake = sim.monsters.filter((m) => m.mode !== 'dead' && m.mode !== 'dormant' && !m.reserve && m.aware);
    const potion = h.hp < h.maxHp * 0.4 && awake.length > 0;
    if (awake.length === 0) {
      const lead = this.index > 0 ? sim.heroes[0] : undefined;
      if (lead) {
        // Stay close, each at its own side.
        const a = Math.atan2(-lead.fy, -lead.fx) + (this.index % 2 ? 0.8 : -0.8), x = lead.x + Math.cos(a) * 3, y = lead.y + Math.sin(a) * 3;
        if (Math.hypot(lead.x - h.x, lead.y - h.y) < 4.5) return NO_INPUT;
        const step = circleHitsWall(sim.grid, x, y, HERO_RADIUS) ? this.towards(lead.x, lead.y, 9000) : this.towards(x, y, 9000);
        return makeInput(step.x, step.y, step.x, step.y);
      }
      if (h.hp < h.maxHp * 0.9) return NO_INPUT;
      return this.explore();
    }
    const d = (m: MonsterState) => Math.hypot(m.x - h.x, m.y - h.y);
    const seen = awake.filter((m) => hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y));
    const chasers = awake.filter((m) => !this.isRanged(m) && m.stunTicks === 0 && m.rootTicks === 0);
    const nearest = chasers.reduce((b, m) => Math.min(b, d(m)), 99);
    const ranged = CLASSES[h.classId].ranged;
    const reach = ranged ? 28 : sim.distances.melee;
    // Focus: the nearest one we can see; ranged heroes finish wounded ones first.
    const pool = seen.length > 0 ? seen : awake;
    const target = pool.reduce((b, m) => (this.worth(m, d(m), ranged) < this.worth(b, d(b), ranged) ? m : b));
    const near = awake.filter((m) => d(m) < 7).length;
    const inReach = d(target) - sim.defs[target.type].radius <= reach && seen.includes(target);
    const warned = this.hazard();
    // A guard gives up if you leave its room: stay in there with it.
    const guard = (this.guard = awake.find((m) => m.boss) ?? null);
    if (guard && !warned && h.room !== guard.homeRoom && awake.every((m) => m === guard || d(m) > 25)) {
      const step = this.towards(guard.spawnX, guard.spawnY, guard.id);
      return makeInput(step.x, step.y, step.x, step.y, { potion, attack: true });
    }
    // Room to finish a cast before anything arrives?
    const pace = chasers.reduce((b, m) => Math.max(b, sim.defs[m.type].speed * (m.slowTicks > 10 ? 0.5 : 1)), 0);
    const time = (nearest - 3) / Math.max(1, pace);
    const ability = this.pick(target, inReach, near, warned ? 0 : ranged ? time : 1.6);
    const sel = h.target?.kind === 'monster' && h.target.id === target.id ? 0 : encodeTarget({ kind: 'monster', id: target.id });
    const flags = { potion, attack: true, target: sel, ability };
    if (warned) return makeInput(warned.x, warned.y, warned.x, warned.y, flags);
    if (h.cast) return makeInput(0, 0, target.x - h.x, target.y - h.y, { potion, target: sel });
    if (ability > 0 && (sim.loadout.bar[ability - 1]?.cast ?? 0) > 0) return makeInput(0, 0, target.x - h.x, target.y - h.y, flags);
    if (ranged && nearest < 9) {
      const r = this.run(chasers);
      return makeInput(r.x, r.y, r.x, r.y, flags);
    }
    if (!ranged && h.hp < h.maxHp * 0.3 && nearest < 9 && chasers.some((m) => m.slowTicks > 0)) {
      const r = this.run(chasers);
      return makeInput(r.x, r.y, r.x, r.y, flags);
    }
    if (inReach) return makeInput(0, 0, target.x - h.x, target.y - h.y, flags);
    const step = this.towards(target.x, target.y, target.id);
    return makeInput(step.x, step.y, step.x, step.y, flags);
  }

  private isRanged(m: MonsterState): boolean {
    const k = this.sim.defs[m.type].behaviour.kind;
    return k === 'archer' || k === 'lobber' || k === 'healer';
  }

  private worth(m: MonsterState, dist: number, ranged: boolean): number {
    return dist + (ranged ? (m.hp / m.maxHp) * 6 : 0) + (m.hp > 200 ? 4 : 0);
  }

  /** Standing in a warned area? The way out. */
  private hazard(): { x: number; y: number } | null {
    const sim = this.sim;
    const h = sim.hero;
    for (const m of sim.monsters) {
      if (m.mode === 'fuse' && Math.hypot(m.x - h.x, m.y - h.y) < 6) return this.away(m.x, m.y);
      if (!m.boss || m.mode !== 'windup' || m.pattern < 0) continue;
      const b = sim.defs[m.type].behaviour;
      const p = b.kind === 'boss' ? b.patterns[m.pattern] : undefined;
      if (p && (p.kind === 'quake' || p.kind === 'slam') && Math.hypot(m.x - h.x, m.y - h.y) < p.radius + 1.5) return this.away(m.x, m.y);
      if (p?.kind === 'charge') return { x: -m.chargeY, y: m.chargeX };
    }
    for (const p of sim.projectiles) if (p.kind === 'fireball' && Math.hypot(p.tx - h.x, p.ty - h.y) < p.blastRadius + 1) return this.away(p.tx, p.ty);
    return null;
  }

  private away(x: number, y: number): { x: number; y: number } {
    const h = this.sim.hero;
    return this.best((nx, ny) => Math.hypot(nx - x, ny - y), 4) ?? { x: h.x - x, y: h.y - y };
  }

  /** The open direction that scores best `reach` metres ahead. */
  private best(score: (x: number, y: number) => number, reach: number): { x: number; y: number } | null {
    const { grid, hero: h } = this.sim;
    let out: { x: number; y: number } | null = null;
    let top = -Infinity;
    for (const dir of DIRS) {
      let far = 0;
      while (far < reach && !circleHitsWall(grid, h.x + dir.x * (far + 0.5), h.y + dir.y * (far + 0.5), HERO_RADIUS)) far += 0.5;
      if (far < 1) continue;
      const outside = this.guard && this.sim.roomAt(h.x + dir.x * far, h.y + dir.y * far) !== this.guard.homeRoom ? 30 : 0;
      const s = score(h.x + dir.x * far, h.y + dir.y * far) + far * 0.3 - outside;
      if (s > top) {
        top = s;
        out = dir;
      }
    }
    return out;
  }

  private run(chasers: MonsterState[]): { x: number; y: number } {
    const sim = this.sim;
    if (sim.tick >= this.thinkAt) {
      this.thinkAt = sim.tick + 4;
      const dir = this.best((x, y) => {
        // Far from every chaser, along the way as well as at the end; keep turning the same way.
        let min = 99;
        for (const m of chasers) {
          const midX = (x + sim.hero.x) / 2;
          const midY = (y + sim.hero.y) / 2;
          min = Math.min(min, Math.hypot(m.x - x, m.y - y) * 0.6, Math.hypot(m.x - midX, m.y - midY));
        }
        const l = Math.hypot(x - sim.hero.x, y - sim.hero.y) || 1;
        return min + (((x - sim.hero.x) * this.runX + (y - sim.hero.y) * this.runY) / l) * 1.5;
      }, 12);
      if (dir) {
        this.runX = dir.x;
        this.runY = dir.y;
      }
    }
    return { x: this.runX, y: this.runY };
  }

  private pick(target: MonsterState, inReach: boolean, near: number, castTime: number): number {
    const sim = this.sim;
    const h = sim.hero;
    const hp = h.hp / h.maxHp;
    let best = 0;
    let top = 0;
    sim.loadout.bar.forEach((s, i) => {
      if (spellBlocked(sim, i) || s.cast > castTime || (s.forms && !s.forms.includes(h.form)) || has(s, 'form')) return;
      if (s.range !== 'self' && !spellInRange(sim, i, { kind: 'monster', id: target.id })) return;
      const d = s.effects.find((f) => f.k === 'dot') as { id: string } | undefined;
      let v = 0;
      if (has(s, 'heal') && !has(s, 'strike') && !has(s, 'damage')) v = hp < 0.5 ? 9 : 0;
      else if (has(s, 'hot') || has(s, 'absorb')) v = hp < 0.75 && h.absorb <= 0 && h.hots.length === 0 ? 8 : 0;
      else if (has(s, 'blink')) v = near >= 2 && hp < 0.8 ? 7 : 0;
      else if (s.range === 'self' && has(s, 'aoe')) v = near >= 2 ? 8 : near === 1 && inReach ? 3.5 : 0;
      else if (has(s, 'summon')) v = !sim.allies.some((a) => s.effects.some((f) => f.k === 'summon' && f.ally.id === a.def.id)) ? (slows(s) ? (near >= 2 ? 7 : 0) : 5) : 0;
      else if (has(s, 'buff') && s.range === 'self') v = near >= 3 && !h.buffs.some((b) => s.effects.some((f) => f.k === 'buff' && f.id === b.id)) ? 5 : 0;
      else if (has(s, 'charge')) v = inReach ? 0 : 6;
      else if (s.finisher) v = h.res.combo >= 3 ? 6 : 0;
      else if (d && target.dots.some((x) => x.id === d.id)) v = 0;
      else v = 4 + (slows(s) && target.slowTicks < 10 && target.rootTicks === 0 ? 2 : 0) + (s.cooldown > 0 ? 1 : 0);
      if (v > top) {
        top = v;
        best = i + 1;
      }
    });
    return best;
  }

  /** The nearest sleeping pack, or the vault when everyone is gone. */
  private explore(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    const left = sim.monsters.filter((m) => m.mode !== 'dead' && !m.reserve);
    const next = left.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) + (a.boss ? 200 : 0) - Math.hypot(b.x - h.x, b.y - h.y) - (b.boss ? 200 : 0))[0];
    const goal = next ? { x: next.x, y: next.y, id: next.id } : { x: sim.map.vault.x, y: sim.map.vault.y, id: 9999 };
    // Pull with a spell from range.
    // (Bosses and elites keep to their room: go in first.)
    const inside = !next || !next.boss || h.room === next.homeRoom;
    const pull = inside && next && CLASSES[h.classId].ranged && Math.hypot(next.x - h.x, next.y - h.y) < 26 && hasLineOfSight(sim.grid, h.x, h.y, next.x, next.y);
    if (pull) return makeInput(0, 0, goal.x - h.x, goal.y - h.y, { attack: true, ability: h.cast ? 0 : 1, target: encodeTarget({ kind: 'monster', id: next.id }) });
    const step = this.towards(goal.x, goal.y, goal.id);
    return makeInput(step.x, step.y, step.x, step.y);
  }

  private towards(x: number, y: number, id: number): { x: number; y: number } {
    const sim = this.sim;
    const h = sim.hero;
    const w = sim.map.width;
    if (hasWalkLine(sim.grid, h.x, h.y, x, y) && sim.grid.walk[Math.floor(y) * w + Math.floor(x)] === 1) return { x: x - h.x, y: y - h.y };
    if (!this.field || this.fieldFor !== id || sim.tick - this.fieldTick > 15) {
      const walk = sim.grid.walk.slice();
      walk[Math.floor(y) * w + Math.floor(x)] = 1;
      // (A big chest fills the tiles round it.)
      if (sim.grid.world) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = (Math.floor(y) + j) * w + Math.floor(x) + i; if (sim.map.tiles[k] === Tile.Table) walk[k] = 1; }
      this.field = floodDistances(walk, w, sim.map.height, Math.floor(x), Math.floor(y));
      this.fieldFor = id;
      this.fieldTick = sim.tick;
    }
    let best = { x: x - h.x, y: y - h.y };
    let bestD = Infinity;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    for (const [nx, ny] of [[cx, cy - 1], [cx + 1, cy], [cx, cy + 1], [cx - 1, cy]] as const) {
      const v = this.field[ny * w + nx] ?? -1;
      if (v >= 0 && v < bestD) {
        bestD = v;
        best = { x: nx + 0.5 - h.x, y: ny + 0.5 - h.y };
      }
    }
    if (bestD === Infinity) {
      // Against a wall, off the path: out to it first.
      let near = 99;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const v = this.field[(cy + j) * w + cx + i] ?? -1, q = (cx + i + 0.5 - h.x) ** 2 + (cy + j + 0.5 - h.y) ** 2;
        if (v >= 0 && q < near && hasLineOfSight(sim.grid, h.x, h.y, cx + i + 0.5, cy + j + 0.5)) { near = q; best = { x: cx + i + 0.5 - h.x, y: cy + j + 0.5 - h.y }; }
      }
    }
    return best;
  }
}
