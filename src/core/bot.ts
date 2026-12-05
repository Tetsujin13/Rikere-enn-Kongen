// A simple autopilot: walks the shortest path to the vault, fights what
// attacks it, breaks barricades in its way, uses its skill and potions.
// Used in tests to prove a castle can be completed, as a demo mode, and later
// (v2) to measure target times for AI castles.

import { floodDistances, Tile, walkMask } from './castleMap';
import type { BarSpell } from './combat/loadout';
import { HERO_RADIUS, MONSTERS, TRAPS } from './content';
import { encodeTarget, spellBlocked, spellInRange } from './sim/combat';
import { circleHitsWall, hasClearPath, hasLineOfSight } from './sim/geometry';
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

  /** Distances to the hero we follow (companions), refreshed now and then. */
  private toLeader: Int32Array | null = null;
  private leaderTick = -999;

  /**
   * @param heroIndex which hero in the raid this bot plays (companions: 1..4)
   * @param follow a companion stays close to this hero instead of racing to the vault
   */
  constructor(
    private sim: RaidSim,
    private heroIndex = 0,
    private follow: number | null = null,
  ) {
    const { map } = sim;
    // Distances to the vault over the castle's static floor (barricades are breakable).
    const tiles = map.tiles.slice();
    const vx = Math.floor(map.vault.x);
    const vy = Math.floor(map.vault.y);
    tiles[vy * map.width + vx] = Tile.Floor;
    this.toVault = floodDistances(walkMask(tiles), map.width, map.height, vx, vy, map.jumpsBack);
  }

  /**
   * Plays fair in guarded rooms: once inside a boss's or elite's room in a
   * fight, it doesn't step back out (that would reset the fight anyway).
   */
  input(): TickInput {
    return this.sim.withHero(this.heroIndex, () => this.play());
  }

  private play(): TickInput {
    const lead = this.follow !== null ? this.sim.heroes[this.follow] : undefined;
    if (lead && !lead.dead && !this.sim.hero.dead && !this.inFight()) {
      const h = this.sim.hero;
      // Each companion keeps its own spot behind the leader, so they fan out.
      const ang = Math.atan2(-lead.fy, -lead.fx) + (this.heroIndex % 2 === 0 ? 1 : -1) * (0.5 + Math.floor((this.heroIndex - 1) / 2) * 0.7);
      const spot = { x: lead.x + Math.cos(ang) * 1.6, y: lead.y + Math.sin(ang) * 1.6 };
      const free = !circleHitsWall(this.sim.grid, spot.x, spot.y, HERO_RADIUS);
      const goal = free ? spot : lead;
      const far = (goal.x - h.x) ** 2 + (goal.y - h.y) ** 2;
      if (far > 0.6 * 0.6 && ((lead.x - h.x) ** 2 + (lead.y - h.y) ** 2 > 2.2 * 2.2 || far > 1.2 * 1.2)) return this.followLeader(goal);
      if (this.sim.monsters.every((m) => m.mode === 'dead' || !m.aware)) return NO_INPUT;
    }
    this.dodging = false;
    // Rest up between fights (health comes back out of combat), like any sensible player.
    const me = this.sim.hero;
    const nearGate = !this.sim.bossPulled && this.sim.map.bossGate.some((g) => (g.x + 0.5 - me.x) ** 2 + (g.y + 0.5 - me.y) ** 2 < 10 * 10);
    const restTo = nearGate ? 0.97 : 0.7;
    // (Not where something keeps hurting us: a trap's reach is no place to rest.)
    if (!me.dead && me.hp < me.maxHp * restTo && !this.inFight() && this.sim.tick - me.lastHurtTick > 40 && this.sim.tick - Math.max(me.lastCombatTick, me.lastHurtTick) < 20 * 25) return NO_INPUT;
    const raw = this.decide();
    const sim = this.sim;
    const h = sim.hero;
    if (raw.moveX === 0 && raw.moveY === 0) return raw;
    const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== 'dead' && m.aware && m.homeRoom === h.room);
    const len = Math.hypot(raw.moveX, raw.moveY);
    const look = 0.8;
    const stays = (x: number, y: number) => !guard || sim.roomAt(h.x + (x / len) * look, h.y + (y / len) * look) === h.room;
    // Dodging: pick the open direction closest to "away" (not into a wall, not out of a guarded room).
    if (this.dodging) {
      const free = (x: number, y: number) => {
        const l = Math.hypot(x, y) || 1;
        return !circleHitsWall(sim.grid, h.x + (x / l) * 0.6, h.y + (y / l) * 0.6, HERO_RADIUS) && stays(x, y);
      };
      if (free(raw.moveX, raw.moveY)) return raw;
      let best: { x: number; y: number } | null = null;
      let bestDot = -Infinity;
      for (let k = 1; k < 16; k++) {
        const ang = (k * Math.PI) / 8;
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const x = (raw.moveX * c - raw.moveY * sn) / len;
        const y = (raw.moveX * sn + raw.moveY * c) / len;
        if (!free(x, y)) continue;
        const dot = c;
        if (dot > bestDot) {
          bestDot = dot;
          best = { x, y };
        }
      }
      return best ? { ...raw, ...this.towards(best.x, best.y) } : raw;
    }
    if (!guard) return raw;
    if (stays(raw.moveX, raw.moveY)) return raw;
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

  /** A monster that is after us (or the group) is close. */
  private inFight(): boolean {
    const h = this.sim.hero;
    return this.sim.monsters.some((m) => m.mode !== 'dead' && m.mode !== 'dormant' && m.aware && !m.reserve && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < 8 * 8);
  }

  /** Walks after the hero we follow: straight if the way is clear, else along a flood from them. */
  private followLeader(lead: { x: number; y: number }): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (hasClearPath(sim.grid, h.x, h.y, lead.x, lead.y, HERO_RADIUS)) return { ...NO_INPUT, ...this.towards(lead.x - h.x, lead.y - h.y) };
    const { width, height } = sim.map;
    if (!this.toLeader || sim.tick - this.leaderTick >= 10) {
      this.toLeader = floodDistances(sim.grid.walk, width, height, Math.floor(lead.x), Math.floor(lead.y), sim.map.jumpsBack);
      this.leaderTick = sim.tick;
    }
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    let best = this.toLeader[cy * width + cx] ?? -1;
    let step: { x: number; y: number } | null = null;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const d = this.toLeader[(cy + dy) * width + cx + dx] ?? -1;
      if (d >= 0 && (best < 0 || d < best)) {
        best = d;
        step = { x: cx + dx + 0.5, y: cy + dy + 0.5 };
      }
    }
    return step ? { ...NO_INPUT, ...this.towards(step.x - h.x, step.y - h.y) } : NO_INPUT;
  }

  private towards(dx: number, dy: number): { moveX: number; moveY: number } {
    const i = makeInput(dx, dy, 0, 0);
    return { moveX: i.moveX, moveY: i.moveY };
  }

  private decide(): TickInput {
    const sim = this.sim;
    const h = sim.hero;
    if (h.dead || sim.status !== 'running') return NO_INPUT;
    this.trackProgress();
    const pushing = sim.tick < this.pushUntil;
    const ranged = sim.auto.ranged;
    const meleeReach = 1.2;
    const potion = h.hp < h.maxHp * 0.35 && h.potions > 0;

    // Dodge telegraphed attacks first: boss blasts and charges, fireball landing spots.
    // Almost done casting: finish the spell first, then dodge.
    const boss0 = sim.boss;
    const finishing = !!h.cast && (h.cast.ticks <= 4 || (!!boss0 && boss0.mode === 'windup' && h.cast.ticks + 10 < boss0.modeTicks));
    const dodge = finishing ? null : this.dodge();
    if (dodge) {
      this.dodging = true;
      // Instants still work on the move.
      const t = h.target;
      const ability = t && t.kind === 'monster' ? this.pickSpell({ kind: 'monster', id: t.id }, true, 0, true, true) : 0;
      return makeInput(dodge.x, dodge.y, 0, 0, { potion, dash: dodge.dash, ability, attack: !!t });
    }

    // Fight the nearest awake monster that is close enough to matter.
    let target: { x: number; y: number; dist: number; reach: number; boss?: boolean; id: number } | null = null;
    let near = 0;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.mode === 'dormant' || !m.aware) continue;
      const dx = m.x - h.x;
      const dy = m.y - h.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 2.2) near++;
      const lookout = ranged ? 7 : 4;
      if (dist > lookout || !hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y)) continue;
      const reach = ranged ? (pushing ? 2.2 : 7) : meleeReach + MONSTERS[m.type].radius;
      if (!target || dist < target.dist) target = { x: m.x, y: m.y, dist, reach, id: m.id };
    }
    if (target) {
      const picked = sim.monsters.find((m) => m.x === target!.x && m.y === target!.y) ?? null;
      this.engaged = picked;
      this.engagedUntil = sim.tick + 40;
    } else if (this.engaged && sim.tick < this.engagedUntil && this.engaged.mode !== 'dead' && this.engaged.mode !== 'dormant') {
      const m = this.engaged;
      const dist = Math.hypot(m.x - h.x, m.y - h.y);
      if (dist < 10) target = { x: m.x, y: m.y, dist, reach: ranged ? (pushing ? 2.2 : 7) : meleeReach + MONSTERS[m.type].radius, id: m.id };
    }
    // The vault is sealed: go after the final boss wherever it is in its room.
    const boss = sim.boss;
    if (!target && boss && (boss.aware || (h.room === boss.homeRoom && (sim.bossPulled || sim.map.bossRoom < 0)))) {
      const dist = Math.hypot(boss.x - h.x, boss.y - h.y);
      const reach = ranged ? (pushing ? 2.5 : 6) : meleeReach + MONSTERS[boss.type].radius;
      target = { x: boss.x, y: boss.y, dist, reach, boss: true, id: boss.id };
    }
    if (target) {
      const ax = target.x - h.x;
      const ay = target.y - h.y;
      // Bosses and elites must be fought from inside their room (shooting in
      // from the doorway only resets them), so walk in before stopping.
      const guard = sim.monsters.find((m) => (m.boss || m.elite) && m.mode !== 'dead' && Math.abs(m.x - target!.x) < 1e-9 && Math.abs(m.y - target!.y) < 1e-9);
      const outside = !!guard && h.room !== guard.homeRoom;
      const inReach = !outside && target.dist <= target.reach * 0.9;
      const ref = { kind: 'monster' as const, id: target.id };
      const hunterClass = sim.loadout.resource === 'focus';
      const keepAway = ranged && (hunterClass ? target.dist < 3.2 : !!target.boss && target.dist < 2.4);
      const ability = this.pickSpell(ref, inReach, near, !!target.boss || !!guard, keepAway);
      const skill = false;
      // Hunters back off when monsters get close (casters stand and cast); melee closes in.
      // Hunters kite everything; casters stand and cast, but keep away from bosses.
      const tooClose = ranged && !pushing && !h.cast && (hunterClass ? target.dist < 2.5 : !!target.boss && target.dist < 2.4);
      let mx = tooClose ? -ax : inReach ? 0 : ax;
      let my = tooClose ? -ay : inReach ? 0 : ay;
      // Kiting in a tight room: circle around its middle instead of backing into a corner.
      if (tooClose) {
        const d = Math.hypot(ax, ay) || 1;
        const awayX = -ax / d;
        const awayY = -ay / d;
        const c = this.roomCentre(h.room);
        const cx = c.x - h.x;
        const cy = c.y - h.y;
        let tx = -awayY;
        let ty = awayX;
        if (tx * cx + ty * cy < 0) {
          tx = -tx;
          ty = -ty;
        }
        const cl = Math.hypot(cx, cy) || 1;
        mx = awayX * 0.6 + tx * 0.9 + (cx / cl) * 0.35;
        my = awayY * 0.6 + ty * 0.9 + (cy / cl) * 0.35;
      }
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
      // Standing still to cast: don't walk off mid-spell unless something is too close.
      if (h.cast) {
        mx = 0;
        my = 0;
      }
      const attack = inReach && clearShot && hasLineOfSight(sim.grid, h.x, h.y, target.x, target.y);
      return makeInput(mx, my, ax, ay, { attack, skill, ability, potion, target: this.pickTarget(ref) });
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
          const reach = ranged ? 6 : 1.5;
          const close = d <= reach;
          return makeInput(close ? 0 : ax, close ? 0 : ay, ax, ay, { attack: close, potion, target: close ? this.pickTarget({ kind: 'trap', id: blocker.id }) : 0 });
        }
      }
    }
    return makeInput(bx - h.x, by - h.y, 0, 0, { potion });
  }

  /** Something telegraphed is coming our way: don't start a long cast. */
  private danger(): boolean {
    const sim = this.sim;
    const h = sim.hero;
    const boss = sim.boss;
    if (boss && boss.mode === 'windup' && Math.hypot(boss.x - h.x, boss.y - h.y) < 6) return true;
    return sim.projectiles.some((p) => p.kind === 'fireball' && Math.hypot(p.tx - h.x, p.ty - h.y) < p.blastRadius + 1.5);
  }

  /** Target byte for the input: only when it changes. */
  private pickTarget(ref: { kind: 'monster' | 'trap'; id: number }): number {
    const t = this.sim.hero.target;
    return t && t.kind === ref.kind && t.id === ref.id ? 0 : encodeTarget(ref);
  }

  /** A simple rotation: heal when low, defend when crowded, otherwise the first useful spell on the bar. */
  private pickSpell(ref: { kind: 'monster'; id: number }, inReach: boolean, near: number, bigFight: boolean, noCasts: boolean): number {
    const sim = this.sim;
    const h = sim.hero;
    const bar = sim.loadout.bar;
    const m = sim.monsters[ref.id];
    const hpFrac = h.hp / Math.max(1, h.maxHp);
    const has = (k: BarSpell['effects'][number]['k'], s: BarSpell) => s.effects.some((f) => f.k === k);
    let best = 0;
    let bestScore = 0;
    for (let i = 0; i < bar.length; i++) {
      const s = bar[i]!;
      if (spellBlocked(sim, i)) continue;
      // Feral druids fight as a cat (cat spells shift them); others stay in their form.
      const feral = sim.loadout.specTree === 'druid_feral';
      if (s.forms && !s.forms.includes(h.form) && !(feral && s.forms.includes('cat'))) continue;
      if (feral && h.form === 'cat' && s.forms?.includes('caster') && !(hpFrac < 0.35 && s.effects.some((f) => f.k === 'heal'))) continue;
      if (has('form', s) || has('blink', s)) continue;
      if ((noCasts || this.danger()) && s.cast > 0) continue;
      const selfOnly = s.range === 'self';
      let score = 0;
      const heals = has('heal', s) || has('hot', s);
      const damages = s.effects.some((f) => f.k === 'strike' || f.k === 'damage' || f.k === 'missile' || f.k === 'dot' || f.k === 'meteor' || (f.k === 'aoe' && (f.amount || f.weapon)));
      if (has('selfDamage', s)) score = h.res.mana < sim.loadout.stats.kraftMax * 0.3 && hpFrac > 0.6 ? 5 : 0;
      else if (heals && !damages) {
        const hot = s.effects.find((f) => f.k === 'hot');
        if (hot && h.hots.some((x) => x.id === (hot as { id: string }).id)) score = 0;
        else score = hpFrac < 0.45 ? 10 : hpFrac < 0.7 && hot ? 4 : 0;
      } else if (has('absorb', s) && !damages) score = (near >= 2 || bigFight) && h.absorb <= 0 && hpFrac < 0.8 ? 7 : 0;
      else if (has('summon', s) && !damages) {
        const ally = s.effects.find((f) => f.k === 'summon') as { ally: { id: string } } | undefined;
        score = inReach && !sim.allies.some((a) => a.def.id === ally?.ally.id) ? 6 : 0;
      } else if (has('buff', s) && !damages) score = inReach && (bigFight || near >= 2) && !h.buffs.some((b) => s.effects.some((f) => f.k === 'buff' && f.id === b.id)) ? 5 : 0;
      else if (has('charge', s)) score = m && Math.hypot(m.x - h.x, m.y - h.y) > 3 && spellInRange(sim, i, ref) ? 6 : 0;
      else if (selfOnly && has('aoe', s)) score = near >= 2 || (bigFight && inReach) ? 6 : 0;
      else if (damages) {
        if (!inReach || !spellInRange(sim, i, ref)) continue;
        const d = s.effects.find((f) => f.k === 'dot') as { id: string } | undefined;
        if (d && m?.dots.some((x) => x.id === d.id)) continue;
        if (s.finisher && h.res.combo < 3 && !(m && m.hp < m.maxHp * 0.25)) continue;
        score = 3 + (s.cooldown > 0 ? 1 : 0) + (d ? 0.5 : 0);
      } else if (has('debuff', s)) score = inReach && spellInRange(sim, i, ref) && m && !m.boss && m.stunTicks === 0 && near >= 2 ? 2 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = i + 1;
      }
    }
    return best;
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
      this.live = floodDistances(walk, map.width, map.height, vx, vy, map.jumpsBack);
      this.liveTick = sim.tick;
    }
    return this.live;
  }

  /** Centre of the next tile on the shortest walk to (x, y), or null. */
  private stepTowards(x: number, y: number): { x: number; y: number } | null {
    const sim = this.sim;
    const { width, height } = sim.map;
    const dist = floodDistances(sim.grid.walk, width, height, Math.floor(x), Math.floor(y), sim.map.jumpsBack);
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
    // Lava (Vulkansk): step out of the red ring.
    for (const st of sim.strikes) {
      if (!st.hostile) continue;
      const dx = h.x - st.x;
      const dy = h.y - st.y;
      const d = Math.hypot(dx, dy);
      if (d < st.radius + 0.5) return d > 1e-3 ? { x: dx / d, y: dy / d, dash: false } : { x: Math.cos(this.heroIndex * 2.1), y: Math.sin(this.heroIndex * 2.1), dash: false };
    }
    return null;
  }
}
