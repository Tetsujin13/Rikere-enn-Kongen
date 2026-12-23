// Deterministic raid simulation at a fixed 20 Hz tick.
// Same castle + class + seed + inputs = same result, on any machine.
// No rendering, no wall-clock time, no Math.random: the renderer reads the
// state, the server can replay it, and the bot/AI validation can run it headless.

import { gainHand, gainRunXp, newRun, thorns } from './runLogic';
import { buildCastleMap, floodDistances, sightMask, walkMask, type CastleMap } from '../castleMap';
import { DASH, ELITE, HERO_RADIUS, MONSTERS, STAMINA, TRAPS } from '../content';
import { defaultLoadout, type Loadout } from '../hero/hero';
import { MOB_IDS, mobDef } from '../mobs';
import { createRng, hashString, type Rng } from '../rng';
import { BLOCK_REDUCTION, heroDefense, isBehind, rollAttack } from '../combat/table';
import { computeStars, MAX_LEVEL, RULES, TICK_RATE, ticks, timeLimitSeconds, type StarResult } from '../rules';
import { levelScale } from '../hero/stats';
import type { Castle, ClassId, MonsterId, ProfileType } from '../types';
import type { MonsterDef } from '../content';
import { reliefOf } from '../dungeon/relief';
import { dice } from '../dungeon/outline';
import { circleHitsWall, hasLineOfSight, moveBody, type Grid } from './geometry';
import { stepHero } from './heroLogic';
import { absorbDamage, newResources, onHeroHurt, stepAllies, stepDots, stepStrikes } from './combat';
import { NO_INPUT, type TickInput } from './input';
import { stepMonsters } from './monsterLogic';
import { stepProjectiles } from './projectileLogic';
import type { AllyState, EndReason, GroundStrike, HeroState, MonsterState, Projectile, RaidStatus, SimEvent, TrapState } from './state';
import { initTrap, stepTraps } from './trapLogic';
import { isBossRoom } from '../rooms';
import { OLD_DISTANCES, WOW_DISTANCES, wowLoadout, wowMonsters, type Distances } from '../wowScale';
import { DIFFICULTY, type Affix, type Difficulty } from '../dungeons';

export { splitEvents } from './state';
export type { AllyState, EndReason, GroundStrike, HeroState, MonsterState, Projectile, RaidStatus, SimEvent, TrapState } from './state';

export interface RaidOptions {
  seed: number;
  profile: ProfileType;
  classId?: ClassId;
  /** Practice from this room (index in castle.rooms) instead of the entrance. */
  startRoom?: number;
  /** Just a place to stand (the camp): no boss needed. */
  peaceful?: boolean;
  /** Override the time limit (the owner's validation run gets more time). */
  timeLimitSeconds?: number;
  /** The hero's loadouts (second = dual spec). Without it: the class's plain loadout. */
  loadouts?: Loadout[];
  /** Monster level: health and damage of everything in the castle grow 4 % per level. */
  monsterLevel?: number;
  /** The rest of the group (up to 4 more heroes): each member's loadouts. */
  party?: Loadout[][];
  /** Which hero this screen plays (online group members other than the leader). */
  localHero?: number;
  /** Dungeons: Normal, Elite, Heroisk or Mytisk (with the week's affixes). */
  difficulty?: Difficulty;
  affixes?: Affix[];
}

/** Heroes in a group, like a WoW dungeon party. */
export const MAX_PARTY = 5;

export interface RaidOutcome extends StarResult {
  timeMs: number;
  deaths: number;
  roomGold: number;
  targetTimeMs: number;
  timeLimitMs: number;
  classId: ClassId;
  /** For XP: build points of everything killed, the boss, chests opened. */
  killedBp: number;
  bossKilled: boolean;
  chestsOpened: number;
  /** Heroes in the raid (1 alone, up to 5 in a group). */
  partySize: number;
  /** Dungeon difficulty (Normal for castles). */
  difficulty: Difficulty;
  /** Specs used (dual spec swaps). */
  specsUsed: number[];
  /** Kills by monster type (for materials). */
  killedTypes: Partial<Record<MonsterId, number>>;
  /** Why it ended, and the castle's monster level (for XP). */
  endReason: EndReason;
  monsterLevel: number;
  /** Met the wandering merchant in this raid. */
  merchantMet: boolean;
}

/** Chance that the wandering merchant is somewhere in the castle. */
export const MERCHANT_CHANCE = 0.12;

const FLOW_REFRESH_TICKS = 5;

export class RaidSim {
  readonly castle: Castle;
  readonly map: CastleMap;
  readonly seed: number;
  readonly targetTimeMs: number;
  readonly timeLimitTicks: number;
  /** Walk/sight masks; walk changes when barricades and barrels are destroyed. */
  readonly grid: Grid;
  private readonly baseWalk: Uint8Array;

  tick = 0;
  status: RaidStatus = 'running';
  endReason: EndReason = 'timeout';
  /** Monster level and the health/damage factor it gives. */
  readonly monsterLevel: number;
  readonly dangerScale: number;
  readonly mercy: { hp: number; damage: number };
  /**
   * Monsters are tougher for a group (WoW-style scaling): +80 % health per extra
   * hero and +10 % damage, so five heroes don't just walk through a castle built for one.
   */
  groupHpScale = 1;
  readonly difficulty: Difficulty;
  readonly affixes: ReadonlySet<Affix>;
  /** The final boss has been pulled: the gate is shut until it dies. */
  bossPulled = false;
  private notReadyTick = -1000;
  /** Time is up but the boss lives: you may still beat it (no treasure). */
  overtime = false;
  readonly overtimeTicks: number;
  deaths = 0;
  roomGold = 0;
  /** Nobody fights here and it never ends: your own castle. */
  readonly peaceful: boolean;
  chestsOpened = 0;
  private specsUsed = new Set<number>([0]);
  private leftRoomAt = new Map<number, number>();
  strikes: GroundStrike[] = [];
  /** Pets, totems and summons. */
  allies: AllyState[] = [];
  nextAllyId = 1;
  /** The wandering merchant, if he's visiting this castle. */
  merchant: { x: number; y: number; met: boolean } | null = null;
  /** Stair mouths by tile, and the secret doors (with how long someone has pushed on each). */
  private readonly portalAt = new Map<number, CastleMap['portals'][number]>();
  readonly secrets: { tiles: number[]; open: boolean; push: number }[] = [];
  /** Every hero in the raid; index 0 leads the group. */
  heroes: HeroState[] = [];
  /**
   * The hero the code acts for right now: during a hero's own step, or the one
   * a monster is after during that monster's step. Between steps it is this
   * screen's hero, so the renderer, HUD and bot can keep reading "sim.hero".
   */
  active = 0;
  /** This screen's hero (0 offline and for the group leader). */
  localHero = 0;
  get hero(): HeroState {
    return this.heroes[this.active] as HeroState;
  }
  monsters: MonsterState[];
  traps: TrapState[];
  projectiles: Projectile[] = [];
  nextProjectileId = 1;
  /** Trap id + 1 per tile for traps that block movement, 0 = none. */
  readonly blockerAt: Int16Array;
  readonly rng: Rng;
  /** Steps from each tile to each hero, refreshed every few ticks. */
  private flows: Int32Array[] = [];
  private flowTicks: number[] = [];
  /** Flow field towards the active hero. */
  get flow(): Int32Array {
    return this.flows[this.active] as Int32Array;
  }
  private sealNoticeTick = -1000;

  /** World of Warcraft distances? Monster numbers and reach follow from it. */
  readonly wow: boolean;
  readonly defs: Record<MonsterId, MonsterDef>;
  readonly distances: Distances;

  constructor(castle: Castle, options: RaidOptions) {
    this.castle = castle;
    this.wow = castle.scale === 'wow';
    this.defs = this.wow ? wowMonsters() : MONSTERS;
    this.distances = this.wow ? WOW_DISTANCES : OLD_DISTANCES;
    this.peaceful = !!options.peaceful;
    this.map = buildCastleMap(castle);
    if (this.map.errors.length > 0 && !options.peaceful) throw new Error(`Slottet kan ikke spilles: ${this.map.errors.join(' ')}`);
    this.seed = options.seed;
    this.rng = createRng(options.seed);
    this.targetTimeMs = castle.validation?.targetTimeMs ?? (castle.scale === 'wow' ? 270_000 : 60_000);
    // Dungeons have no tight clock (Mytisk keeps one, like a keystone): 15 or 10 minutes.
    const dungeonLimit = castle.difficulty ? (castle.difficulty === 'mythic' ? 600 : 900) : null;
    this.timeLimitTicks = ticks(options.timeLimitSeconds ?? dungeonLimit ?? timeLimitSeconds(this.targetTimeMs, options.profile));
    this.overtimeTicks = Math.max(ticks(60), Math.round(this.timeLimitTicks * 0.5));
    this.monsterLevel = Math.max(1, Math.min(MAX_LEVEL, Math.round(options.monsterLevel ?? castle.monsterLevel ?? 1)));
    this.dangerScale = levelScale(this.monsterLevel);
    // New heroes have few spells and no gear: the big halls go easy on them for the first levels.
    const grown = Math.min(1, (this.monsterLevel - 1) / 19);
    this.mercy = !this.wow ? { hp: 1, damage: 1 } : { hp: 0.85 + 0.3 * grown, damage: 0.56 + 0.5 * grown };
    this.difficulty = options.difficulty ?? castle.difficulty ?? 'normal';
    this.affixes = new Set(options.affixes ?? castle.affixes ?? []);

    const { width, height } = this.map;
    this.baseWalk = walkMask(this.map.tiles);
    this.grid = { width, height, walk: this.baseWalk.slice(), sight: sightMask(this.map.tiles), smooth: this.wow };
    if (castle.layout && this.wow) this.grid.world = { relief: reliefOf(castle.layout, width, height), gone: new Uint8Array(reliefOf(castle.layout, width, height).brittle.length), open: this.baseWalk };
    this.blockerAt = new Int16Array(width * height);

    const leader = options.loadouts && options.loadouts.length > 0 ? options.loadouts.slice(0, 2) : [defaultLoadout(options.classId ?? 'warrior')];
    const members = [leader, ...(options.party ?? []).filter((l) => l.length > 0).map((l) => l.slice(0, 2))].slice(0, MAX_PARTY).map((l) => (this.wow ? l.map(wowLoadout) : l));
    const start = options.startRoom !== undefined ? this.roomStart(options.startRoom) : this.map.heroStart;
    members.forEach((loadouts, i) => {
      // The group stands in a little ring around the start.
      const spot = i === 0 ? start : this.freeSpotNear(start.x + Math.cos(i * 1.9) * 1.1, start.y + Math.sin(i * 1.9) * 1.1, start);
      this.heroes.push(this.newHero(i, loadouts[0] as Loadout, loadouts, spot));
    });

    for (const h of this.heroes) h.z = this.floorAt(h.x, h.y);
    this.groupHpScale = 1 + 0.8 * (this.heroes.length - 1);
    this.localHero = this.active = Math.max(0, Math.min(this.heroes.length - 1, options.localHero ?? 0));

    const sleeping = new Set(castle.validation?.sleepingPlacementIds ?? []);
    const newMonster = (id: number, placementId: string, type: MonsterState['type'], x: number, y: number, elite: boolean, room: number): MonsterState => {
      const def = this.defs[type];
      const big = !!def.boss || elite;
      const diff = DIFFICULTY[this.difficulty];
      // Mythic affixes: Forsterket for the rank and file, Tyrannisk for bosses and elites.
      const affixHp = this.affixes.has('fortified') && !big ? 1.2 : this.affixes.has('tyrannical') && big ? 1.3 : 1;
      const affixDmg = this.affixes.has('fortified') && !big ? 1.2 : this.affixes.has('tyrannical') && big ? 1.15 : 1;
      const maxHp = def.maxHp * (elite ? ELITE.hpFactor : 1) * this.dangerScale * this.groupHpScale * diff.hp * affixHp * this.mercy.hp;
      return {
        id,
        placementId,
        type,
        x,
        y,
        hp: maxHp,
        maxHp,
        mode: def.behaviour.kind === 'mimic' ? 'dormant' : 'idle',
        aware: false,
        asleep: sleeping.has(placementId),
        modeTicks: 0,
        attackCooldown: 0,
        fx: 0,
        fy: 1,
        slowTicks: 0,
        rootTicks: 0,
        aimX: 0,
        aimY: 0,
        pulseTicks: 0,
        elite,
        boss: !!def.boss,
        enraged: false,
        homeRoom: room,
        spawnX: x,
        spawnY: y,
        pattern: -1,
        cooldowns: def.behaviour.kind === 'boss' ? def.behaviour.patterns.map(() => 0) : [],
        chargeTicks: 0,
        chargeX: 0,
        chargeY: 0,
        chargeHit: false,
        reserve: false,
        resetting: false,
        stunTicks: 0,
        dots: [],
        dmgMult: affixDmg,
        bolster: 0,
        threat: [],
        targetHero: 0,
      };
    };
    this.monsters = this.map.monsters.map((m, i) => ({
      ...newMonster(i, m.placementId, m.type, m.pos.x, m.pos.y, m.elite, m.room),
      ...(m.skin ? { skin: m.skin } : {}),
      ...(m.aggro !== undefined ? { aggro: m.aggro } : {}),
      ...(m.group ? { group: m.group } : {}),
    }));
    // Bosses that summon get a hidden reserve of minions, so the monster list never grows.
    for (const boss of [...this.monsters]) {
      const b = this.defs[boss.type].behaviour;
      if (b.kind !== 'boss') continue;
      for (const p of b.patterns) {
        if (p.kind !== 'summon') continue;
        for (let k = 0; k < p.reserve; k++) {
          const m = newMonster(this.monsters.length, `${boss.placementId}-minion-${k}`, p.monster, boss.x, boss.y, false, boss.homeRoom);
          m.mode = 'dead';
          m.hp = 0;
          m.reserve = true;
          // A boss calls its own people.
          if (boss.skin) {
            const own = MOB_IDS.find((k) => mobDef(k).type === p.monster && mobDef(k).faction === mobDef(boss.skin!).faction);
            if (own) m.skin = own;
          }
          this.monsters.push(m);
        }
      }
    }

    // The wandering merchant: his own random stream, so nothing else shifts.
    const mrng = createRng(hashString(`merchant:${options.seed}`));
    const L = castle.layout;
    const rooms = L
      ? L.areas.map((_, i) => ({ i })).filter(({ i }) => i !== this.map.bossRoom && i !== this.roomAt(L.start.x + 0.5, L.start.y + 0.5) && !L.areas[i]!.rise)
      : castle.rooms.map((r, i) => ({ r, i })).filter((x) => x.r.template !== 'entrance' && !isBossRoom(x.r.template));
    if (rooms.length > 0 && mrng.next() < MERCHANT_CHANCE) {
      const pick = rooms[Math.floor(mrng.next() * rooms.length)]!;
      const at = this.roomStart(pick.i);
      this.merchant = { x: at.x, y: at.y, met: false };
    }

    for (const p of this.map.portals) this.portalAt.set(p.tile, p);
    for (const d of this.map.secretDoors) this.secrets.push({ tiles: d.tiles.map((p) => p.y * width + p.x), open: false, push: 0 });
    this.traps = this.map.traps.map((t, i) => initTrap(this, t, i));
    for (const t of this.traps) if (TRAPS[t.type].blocks) this.setBlocker(t, true);
    this.flows = this.heroes.map(() => new Int32Array(width * height).fill(-1));
    this.flowTicks = this.heroes.map(() => -FLOW_REFRESH_TICKS);
  }

  get elapsedMs(): number {
    return Math.round((this.tick * 1000) / TICK_RATE);
  }

  get timeLimitMs(): number {
    return Math.round((this.timeLimitTicks * 1000) / TICK_RATE);
  }

  /**
   * Advances the raid by one tick: one input per hero (or a single input for a
   * lone hero). Returns what happened, for effects and sound; events about a
   * hero carry its index in `hero`.
   */
  step(input: TickInput | readonly TickInput[]): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.status !== 'running') return events;
    const inputs: readonly TickInput[] = Array.isArray(input) ? input : [input as TickInput];
    this.tick++;
    for (let i = 0; i < this.heroes.length; i++) this.withHero(i, () => stepHero(this, inputs[i] ?? NO_INPUT, events), events);
    this.takeStairs(events);
    this.pushSecrets(events);
    stepAllies(this, events);
    stepDots(this, events);
    this.refreshFlow();
    stepMonsters(this, events);
    this.separateBodies();
    stepTraps(this, events);
    stepProjectiles(this, events);
    stepStrikes(this, events);
    if (this.affixes.has('volcanic')) this.volcanic(events);
    const mer = this.merchant;
    if (mer && !mer.met && this.heroes.some((h) => !h.dead && (mer.x - h.x) ** 2 + (mer.y - h.y) ** 2 < (this.wow ? 9 : 1.6 * 1.6))) {
      mer.met = true;
      events.push({ type: 'merchantMet' });
    }
    for (const e of events) if (e.type === 'chestOpened') {
      this.chestsOpened++;
      this.withHero(e.hero ?? 0, () => gainHand(this));
    }
    // (Your own castle never ends, not even at the treasure.)
    if (!this.peaceful) this.checkEnd(events);
    this.active = this.localHero;
    return events;
  }

  private newHero(id: number, lo: Loadout, loadouts: Loadout[], start: { x: number; y: number }): HeroState {
    return {
      id,
      classId: lo.classId,
      x: start.x,
      y: start.y,
      fx: 0,
      fy: -1,
      headX: 0,
      headY: -1,
      hp: lo.stats.maxHp,
      maxHp: lo.stats.maxHp,
      swingTicks: 0,
      target: null,
      autoAttack: false,
      swingTimer: 0,
      offTimer: 0,
      gcd: 0,
      cooldowns: lo.bar.map(() => 0),
      cast: null,
      queued: -1,
      queuedTicks: 0,
      res: newResources({ loadout: lo }),
      form: 'caster',
      absorb: 0,
      absorbTicks: 0,
      hots: [],
      charge: null,
      whirlTicks: 0,
      loadouts,
      spec: 0,
      buffs: [],
      swapTicks: 0,
      lastHurtTick: -1000,
      lastCombatTick: -1000,
      dashCooldown: 0,
      stamina: STAMINA.byClass[lo.classId] ?? STAMINA.max,
      maxStamina: STAMINA.byClass[lo.classId] ?? STAMINA.max,
      staminaRest: 0,
      sprinting: false,
      winded: false,
      sprintLock: 0,
      z: 0,
      vz: 0,
      grounded: true,
      jumpTicks: 0,
      coyote: 0,
      chase: 0,
      picked: 0,
      safeX: start.x,
      safeY: start.y,
      wedged: 0,
      dashTicks: 0,
      dashX: 0,
      dashY: 0,
      invulnerableTicks: 0,
      dead: false,
      respawnTicks: 0,
      room: this.roomAt(start.x, start.y),
      checkpointX: start.x,
      checkpointY: start.y,
      potions: lo.stats.potions,
      potionCooldown: 0,
      slowTicks: 0,
      rootTicks: 0,
      portalLock: 0,
      run: newRun(start.x, start.y),
    };
  }

  /** A walkable spot near (x, y), or the fallback. */
  private freeSpotNear(x: number, y: number, fallback: { x: number; y: number }): { x: number; y: number } {
    const i = Math.floor(y) * this.map.width + Math.floor(x);
    return this.grid.walk[i] === 1 ? { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 } : fallback;
  }

  /** Runs code as one hero (sim.hero = that hero); events it makes are marked with the hero. */
  withHero<T>(i: number, fn: () => T, events?: SimEvent[]): T {
    const prev = this.active;
    this.active = i;
    const mark = events ? events.length : 0;
    try {
      return fn();
    } finally {
      if (events) for (let k = mark; k < events.length; k++) (events[k] as SimEvent).hero ??= i;
      this.active = prev;
    }
  }

  /** Vulkansk: in a fight, lava bursts up under each hero now and then (telegraphed). */
  private volcanic(events: SimEvent[]): void {
    if (this.tick % ticks(7) !== 0) return;
    for (const h of this.heroes) {
      if (h.dead) continue;
      const fighting = this.monsters.some((m) => m.aware && m.mode !== 'dead' && m.mode !== 'dormant' && (m.x - h.x) ** 2 + (m.y - h.y) ** 2 < 81);
      if (!fighting) continue;
      const total = ticks(1.5);
      this.strikes.push({ owner: h.id, hostile: true, x: h.x, y: h.y, radius: 1.2, damage: 10, ticks: total, total });
      events.push({ type: 'strikeIncoming', x: h.x, y: h.y, radius: 1.2, delay: 1.5 });
    }
  }

  /** Who a heal lands on: alone, yourself; in a group, the hurt hero (by share of health) close enough to reach. */
  healTarget(range = 14): HeroState {
    const me = this.hero;
    if (this.heroes.length === 1) return me;
    let best = me;
    let bestFrac = me.dead ? 2 : me.hp / me.maxHp;
    for (const h of this.heroes) {
      if (h.dead || (h.x - me.x) ** 2 + (h.y - me.y) ** 2 > range * range) continue;
      const f = h.hp / h.maxHp;
      if (f < bestFrac - 0.05) {
        best = h;
        bestFrac = f;
      }
    }
    return best;
  }

  /** Is any living hero inside this room? */
  heroInRoom(room: number): boolean {
    return this.heroes.some((h) => !h.dead && h.room === room);
  }

  /** Runs code once for each living hero, as that hero. */
  forEachLivingHero(fn: (h: HeroState, i: number) => void, events?: SimEvent[]): void {
    for (let i = 0; i < this.heroes.length; i++) {
      const h = this.heroes[i] as HeroState;
      if (!h.dead) this.withHero(i, () => fn(h, i), events);
    }
  }

  // ------------------------------------------------------------- threat

  /** Threat a hero makes: shield bearers hold aggro, as WoW tanks do; plate a little. */
  threatMod(i: number): number {
    const h = this.heroes[i] as HeroState;
    const lo = h.loadouts[h.spec] as Loadout;
    if (lo.shield) return 2;
    return lo.classId === 'deathknight' || lo.classId === 'warrior' || lo.classId === 'paladin' ? 1.3 : 1;
  }

  addThreat(m: MonsterState, i: number, amount: number): void {
    if (this.heroes.length < 2) return;
    while (m.threat.length <= i) m.threat.push(0);
    m.threat[i] = (m.threat[i] as number) + amount * this.threatMod(i);
  }

  /** Healing makes threat on every monster fighting the group, shared out (half the healing). */
  healThreat(i: number, amount: number): void {
    if (this.heroes.length < 2 || amount <= 0) return;
    const fighting = this.monsters.filter((m) => m.aware && m.mode !== 'dead' && m.threat.some((t) => t > 0));
    for (const m of fighting) this.addThreat(m, i, (amount * 0.5) / fighting.length);
  }

  /**
   * Which hero a monster goes for: the nearest until it's in the fight, then the
   * top of its threat table. Like WoW, it only switches when someone passes the
   * current target by 10 %.
   */
  targetFor(m: MonsterState): number {
    if (this.heroes.length === 1) return 0;
    const alive = this.heroes.filter((h) => !h.dead);
    if (alive.length === 0) return m.targetHero;
    const threatOf = (i: number) => m.threat[i] ?? 0;
    if (!m.aware || !m.threat.some((t) => t > 0)) {
      let best = alive[0] as HeroState;
      for (const h of alive) if ((h.x - m.x) ** 2 + (h.y - m.y) ** 2 < (best.x - m.x) ** 2 + (best.y - m.y) ** 2) best = h;
      m.targetHero = best.id;
      return best.id;
    }
    let top = alive[0] as HeroState;
    for (const h of alive) if (threatOf(h.id) > threatOf(top.id)) top = h;
    const cur = this.heroes[m.targetHero];
    if (!cur || cur.dead || threatOf(top.id) > threatOf(cur.id) * 1.1) m.targetHero = top.id;
    return m.targetHero;
  }

  outcome(): RaidOutcome {
    const won = this.status === 'won';
    return {
      endReason: this.endReason,
      monsterLevel: this.monsterLevel,
      ...computeStars(won, this.elapsedMs, this.targetTimeMs, this.deaths),
      timeMs: this.elapsedMs,
      deaths: this.deaths,
      roomGold: this.roomGold,
      targetTimeMs: this.targetTimeMs,
      timeLimitMs: this.timeLimitMs,
      classId: (this.heroes[0] as HeroState).classId,
      partySize: this.heroes.length,
      difficulty: this.difficulty,
      killedBp: this.monsters.reduce((sum, m) => sum + (m.mode === 'dead' && !m.reserve ? this.defs[m.type].buildPoints * (m.elite ? ELITE.buildPointFactor : 1) : 0), 0),
      bossKilled: this.monsters.some((m) => m.boss && m.mode === 'dead'),
      chestsOpened: this.chestsOpened,
      specsUsed: [...this.specsUsed].sort(),
      killedTypes: this.monsters.reduce<Partial<Record<MonsterId, number>>>((acc, m) => {
        if (m.mode === 'dead' && !m.reserve) acc[m.type] = (acc[m.type] ?? 0) + 1;
        return acc;
      }, {}),
      merchantMet: !!this.merchant?.met,
    };
  }

  /** Hash of everything that matters, for determinism tests and server checks. */
  stateHash(): number {
    const parts: (number | string | boolean)[] = [this.tick, this.status, this.deaths, this.roomGold, this.rng.state()];
    for (const h of this.heroes) {
      const r = h.res;
      parts.push(h.x, h.y, h.fx, h.fy, h.hp, h.swingTimer, h.gcd, h.cooldowns.join(','), h.cast?.ticks ?? -1, h.target?.kind ?? '', h.target?.id ?? -1, h.autoAttack, h.form, h.absorb, h.spec, h.swapTicks, h.dashCooldown, h.dashTicks, h.stamina, h.sprinting, h.invulnerableTicks, h.dead, h.potions, h.slowTicks, h.rootTicks);
      parts.push(h.run.level, h.run.xp, h.run.waiting, h.run.hand?.join(',') ?? '', Object.entries(h.run.cards).join(';'));
      parts.push(r.rage, r.energy, r.mana, r.focus, r.runic, r.runes.join(','), r.combo, r.shards);
    }
    for (const a of this.allies) parts.push(a.id, a.x, a.y, a.ticksLeft);
    for (const m of this.monsters) {
      parts.push(m.x, m.y, m.hp, m.mode, m.aware, m.modeTicks, m.attackCooldown, m.fx, m.fy, m.pattern, m.chargeTicks, m.enraged, m.cooldowns.join(','), m.stunTicks, m.dots.length, m.targetHero);
    }
    for (const t of this.traps) parts.push(t.hp, t.mode, t.timer, t.wheelPos);
    if (this.grid.world) { let n = 0; for (const v of this.grid.world.gone) n += v; parts.push(n, this.heroes.map((h) => h.z).join()); }
    for (const p of this.projectiles) parts.push(p.id, p.x, p.y, p.ticksLeft);
    return hashString(parts.join('|'));
  }

  /** The vault stays sealed while a final boss lives. */
  get sealed(): boolean {
    return this.monsters.some((m) => m.boss && m.mode !== 'dead');
  }

  /** The living final boss, if any. */
  get boss(): MonsterState | null {
    return this.monsters.find((m) => m.boss && m.mode !== 'dead') ?? null;
  }

  /** A bonus chest stays sealed while an elite placed in the same room lives. */
  chestSealed(t: TrapState): boolean {
    const room = this.roomAt(t.tx + 0.5, t.ty + 0.5);
    return this.monsters.some((m) => m.elite && m.mode !== 'dead' && m.homeRoom === room);
  }

  /** Damage a monster deals per attack, with elite bonus. */
  monsterDamage(m: MonsterState): number {
    return Math.round(this.patternDamage(m, this.defs[m.type].damage * (m.elite ? ELITE.damageFactor : 1)));
  }

  /** A monster's hit with its own multipliers (affixes, bolstering, raging). */
  patternDamage(m: MonsterState, base: number): number {
    const raging = this.affixes.has('raging') && !m.boss && m.hp < m.maxHp * 0.3 ? 1.5 : 1;
    return base * m.dmgMult * raging;
  }

  /**
   * Moves a monster. Elites and bosses are leashed: they never step outside
   * the room they were placed in, so the fight happens where the owner put them.
   */
  moveMonster(m: MonsterState, dx: number, dy: number): void {
    const r = this.defs[m.type].radius;
    if ((!m.elite || this.wow) && !m.boss) {
      moveBody(this.grid, m, dx, dy, r);
      return;
    }
    const ox = m.x;
    const oy = m.y;
    moveBody(this.grid, m, dx, dy, r);
    if (this.roomAt(m.x, m.y) !== m.homeRoom) {
      m.x = ox;
      m.y = oy;
    }
  }

  /** The walkable tile closest to the middle of a room. */
  private roomStart(room: number): { x: number; y: number } {
    const { width, height, roomOf } = this.map;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < roomOf.length; i++) {
      if (roomOf[i] !== room) continue;
      sx += i % width;
      sy += Math.floor(i / width);
      n++;
    }
    if (n === 0) return this.map.heroStart;
    const occupied = new Set(this.map.traps.map((t) => t.tile.y * width + t.tile.x));
    for (const m of this.map.monsters) occupied.add(Math.floor(m.pos.y) * width + Math.floor(m.pos.x));
    const cx = sx / n;
    const cy = sy / n;
    let best = this.map.heroStart;
    let bestD = Infinity;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (roomOf[i] !== room || this.grid.walk[i] !== 1 || occupied.has(i)) continue;
        const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: x + 0.5, y: y + 0.5 };
        }
      }
    }
    return best;
  }

  roomAt(x: number, y: number): number {
    return this.map.roomOf[Math.floor(y) * this.map.width + Math.floor(x)] ?? -1;
  }

  // ---------------------------------------------------------- floors

  /** Heroes standing on a stair mouth come out on the other floor. */
  private takeStairs(events: SimEvent[]): void {
    if (this.portalAt.size === 0) return;
    const w = this.map.width;
    for (const h of this.heroes) {
      if (h.dead || h.dashTicks !== 0 || this.tick < h.portalLock) continue;
      const p = this.portalAt.get(Math.floor(h.y) * w + Math.floor(h.x));
      if (!p) continue;
      this.withHero(h.id, () => {
        this.moveHeroTo(h, p.to.x, p.to.y);
        events.push({ type: 'stairs', floor: p.toFloor, down: p.toFloor < p.from });
      }, events);
    }
  }

  /**
   * Moves a hero to another floor (stairs, trap doors): its pets come along,
   * a cast is lost, and stairs wait a moment before working again.
   */
  moveHeroTo(h: HeroState, x: number, y: number): void {
    const dx = x - h.x;
    const dy = y - h.y;
    h.x = x;
    h.y = y;
    h.z = this.floorAt(x, y);
    h.vz = 0;
    h.cast = null;
    h.charge = null;
    h.portalLock = this.tick + ticks(0.6);
    for (const a of this.allies) {
      if (a.owner !== h.id) continue;
      a.x += dx;
      a.y += dy;
      if (circleHitsWall(this.grid, a.x, a.y, 0.2)) {
        a.x = x;
        a.y = y;
      }
    }
  }

  /** A hero leaning on a cracked wall for half a second finds the secret door behind it. */
  private pushSecrets(events: SimEvent[]): void {
    const w = this.map.width;
    this.secrets.forEach((d, index) => {
      if (d.open) return;
      const near = this.heroes.some((h) => !h.dead && d.tiles.some((i) => (h.x - (i % w) - 0.5) ** 2 + (h.y - Math.floor(i / w) - 0.5) ** 2 < 1.25 * 1.25));
      d.push = near ? d.push + 1 : 0;
      if (d.push < ticks(0.5)) return;
      d.open = true;
      for (const i of d.tiles) {
        this.baseWalk[i] = 1;
        this.grid.walk[i] = 1;
        this.grid.sight[i] = 1;
      }
      events.push({ type: 'secretOpened', index });
    });
  }

  // ---------------------------------------------------------- damage & helpers

  damageHero(amount: number, source: 'monster' | 'trap' | 'blast', events: SimEvent[]): boolean {
    const h = this.hero;
    if (h.dead || h.invulnerableTicks > 0 || amount <= 0) return false;
    amount = Math.round(amount * this.mercy.damage * this.dangerScale * (1 + 0.1 * (this.heroes.length - 1)) * DIFFICULTY[this.difficulty].damage);
    const armor = this.heroArmor();
    if (armor > 0) amount = Math.max(1, Math.round(amount * (1 - armor)));
    h.lastHurtTick = this.tick;
    onHeroHurt(this, amount, events);
    if (source === 'monster') thorns(this, events);
    amount = Math.round(absorbDamage(this, amount, events));
    if (amount <= 0) {
      h.invulnerableTicks = ticks(this.distances.hurtGrace);
      return true;
    }
    if (h.swapTicks > 0) {
      h.swapTicks = 0;
      events.push({ type: 'swapInterrupted' });
    }
    h.hp = Math.max(0, h.hp - amount);
    h.invulnerableTicks = ticks(this.distances.hurtGrace);
    events.push({ type: 'heroHit', amount, source });
    this.pushBackCast(events);
    if (h.hp === 0 && h.run.sum.relics.foniks && !h.run.risen) {
      // The phoenix: up again, once.
      h.run.risen = true;
      h.hp = Math.round(h.maxHp / 2);
      h.invulnerableTicks = ticks(2);
      events.push({ type: 'risen' });
    }
    if (h.hp === 0) {
      h.dead = true;
      h.respawnTicks = ticks(RULES.respawnDelaySeconds);
      h.dashTicks = 0;
      h.whirlTicks = 0;
      h.charge = null;
      h.cast = null;
      h.queued = -1;
      h.rootTicks = 0;
      h.buffs = [];
      h.hots = [];
      h.absorb = 0;
      h.autoAttack = false;
      h.target = null;
      this.deaths++;
      // The dead drop off every threat table.
      for (const m of this.monsters) if (m.threat.length > h.id) m.threat[h.id] = 0;
      events.push({ type: 'heroDied' });
    }
    return true;
  }

  knockHero(fromX: number, fromY: number, distance: number): void {
    const h = this.hero;
    if (h.dead || distance <= 0) return;
    const dx = h.x - fromX;
    const dy = h.y - fromY;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return;
    moveBody(this.grid, h, (dx / d) * distance, (dy / d) * distance, HERO_RADIUS);
  }

  /**
   * Damages a monster. (fromX, fromY) is where the blow came from, for shields.
   * Blasts ignore shields. Returns the damage dealt.
   */
  damageMonster(m: MonsterState, amount: number, fromX: number, fromY: number, events: SimEvent[], ignoreShield = false): number {
    // The final boss can't be hurt before the fight starts (no shooting it from the doorway).
    // In the big halls a blow from inside the room starts the fight.
    if (m.boss && !this.bossPulled && this.wow && this.hero.room === this.map.bossRoom) this.pullBoss(events);
    if (m.boss && !this.bossPulled && this.map.bossRoom >= 0) {
      if (this.tick - this.notReadyTick >= ticks(1)) {
        this.notReadyTick = this.tick;
        events.push({ type: 'bossNotReady' });
      }
      return 0;
    }
    if (m.mode === 'dead' || amount <= 0) return 0;
    const def = this.defs[m.type];
    let dealt = amount;
    let blocked = false;
    const b = def.behaviour;
    if (b.kind === 'guard' && !ignoreShield && m.mode !== 'windup' && m.mode !== 'recover') {
      const dx = fromX - m.x;
      const dy = fromY - m.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-6 && (dx * m.fx + dy * m.fy) / d >= b.blockCos) {
        dealt = Math.max(1, Math.round(amount * b.blockFactor));
        blocked = true;
      }
    }
    m.hp = Math.max(0, m.hp - dealt);
    events.push({ type: 'monsterHit', id: m.id, amount: dealt, blocked });
    if (m.mode === 'dormant') this.revealMimic(m, events);
    if (m.hp === 0) {
      m.mode = 'dead';
      m.chargeTicks = 0;
      const gold = Math.floor(def.goldDrop * (m.elite ? ELITE.goldFactor : 1) * this.loadout.stats.goldFind);
      this.roomGold += gold;
      events.push({ type: 'monsterDied', id: m.id, gold });
      // Styrkende: the others nearby grow stronger when one falls.
      if (this.affixes.has('bolstering') && !m.boss) {
        for (const o of this.monsters) {
          if (o === m || o.mode === 'dead' || o.boss || !o.aware || (o.x - m.x) ** 2 + (o.y - m.y) ** 2 > 36) continue;
          o.maxHp *= 1.15;
          o.hp = Math.min(o.maxHp, o.hp * 1.15);
          o.dmgMult *= 1.1;
          o.bolster++;
          events.push({ type: 'monsterHealed', id: o.id, amount: 0 });
        }
      }
      if (m.boss && !this.sealed) events.push({ type: 'vaultOpened' });
      gainRunXp(this, m, events);
      return dealt;
    }
    const enrageAt = b.kind === 'boss' ? b.enrageAt : m.elite ? ELITE.enrageAt : 0;
    if (!m.enraged && m.hp <= m.maxHp * enrageAt) {
      m.enraged = true;
      events.push({ type: 'enraged', id: m.id });
    }
    m.asleep = false;
    this.alert(m, events);
    return dealt;
  }

  // ---------------------------------------------------------- hero numbers

  get loadout(): Loadout {
    return this.hero.loadouts[this.hero.spec] as Loadout;
  }

  /** Sum of a stat over active buffs (and the druid form). */
  buffSum(key: 'damage' | 'attackSpeed' | 'speed' | 'armor' | 'crit' | 'spellPower'): number {
    let s = (this.loadout.formMods?.[this.hero.form]?.[key] ?? 0) + (this.hero.run.mods[key] ?? 0);
    for (const b of this.hero.buffs) s += b.mods[key] ?? 0;
    return s;
  }

  /** The auto-attack in the current form. */
  get auto(): Loadout['auto'] {
    return this.loadout.formAuto?.[this.hero.form] ?? this.loadout.auto;
  }

  /** Damage multiplier for weapon blows or spells. */
  powerMult(spell: boolean): number {
    const st = this.loadout.stats;
    return spell ? st.spellPower + this.buffSum('spellPower') + this.buffSum('damage') * 0.5 : st.damageMult + this.buffSum('damage');
  }

  heroArmor(): number {
    return Math.min(0.75, this.loadout.stats.armor + this.buffSum('armor'));
  }

  /** Height of the bare ground. */
  floorAt(x: number, y: number): number {
    const w = this.grid.world;
    return w ? w.relief.height_(x, y) : 0;
  }

  /** Too far up or down for a blow to reach. */
  outOfReach(m: { x: number; y: number }, h: HeroState = this.hero): boolean {
    return !!this.grid.world && Math.abs(h.z - this.floorAt(m.x, m.y)) > 2.3;
  }

  /** Standing in water, ice or lava. */
  wading(h: HeroState = this.hero): 'lava' | 'water' | 'ice' | null {
    const r = this.grid.world?.relief;
    if (!r?.poolKind || !h.grounded) return null;
    const i = r.pool[Math.floor(h.y) * r.width + Math.floor(h.x)] ?? -1;
    return i >= 0 && h.z < (this.castle.layout!.areas[i]!.floor ?? 0) - 0.2 ? r.poolKind : null;
  }

  /** Everything that slows the hero's own steps just now (sprinting not counted). */
  heroPace(h: HeroState = this.hero): number {
    let k = h.slowTicks > 0 ? 0.5 : 1;
    if (h.cast && this.wow) k *= this.loadout.bar[h.cast.slot]?.mobile ? 1 : 0.5;
    if (this.wading(h)) k *= 0.6;
    return k;
  }

  /** Breaks every barrel, crate and jar within r of a spot, near the hero's own height. */
  smash(x: number, y: number, r: number, z: number, events: SimEvent[]): boolean {
    const w = this.grid.world;
    if (!w) return false;
    let any = false;
    for (const b of w.relief.brittle) {
      if (w.gone[b.id] === 1) continue;
      const dx = b.x - x, dy = b.y - y, q = r + b.r;
      if (dx * dx + dy * dy > q * q || Math.abs(b.z - z) > 2) continue;
      w.gone[b.id] = 1;
      any = true;
      // Now and then there was something in it. The same thing every time you ask, so the server agrees.
      const s = dice(this.seed | 0, b.id, 19), h = this.hero;
      const gold = Math.round((b.prize ? 25 + Math.floor(s * 20) : s < 0.26 ? 1 + Math.floor(s * 15) : 0) * (1 + 0.6 * (h.run.sum.relics.goldgaas ?? 0)));
      const potion = (b.prize || (s > 0.9 && s < 0.98)) && h.potions < 6;
      if (potion) h.potions++;
      this.roomGold += gold;
      if (b.prize && !this.peaceful) gainHand(this);
      events.push({ type: 'smashed', id: b.id, x: b.x, y: b.y, z: b.z, part: b.part, gold, potion, prize: b.prize });
    }
    return any;
  }

  heroSpeed(): number {
    return this.loadout.stats.speed * (1 + this.buffSum('speed'));
  }

  /** What a roll costs: light feet pay less. */
  rollCost(): number {
    return (STAMINA.roll * this.loadout.stats.dashCooldown) / DASH.cooldown;
  }

  heroAttackSpeed(): number {
    return this.loadout.stats.attackSpeedMult + this.buffSum('attackSpeed');
  }

  /**
   * WoW pushback: a hit while casting adds half a second (three times at
   * most); a hit while channelling cuts a fifth off the channel, and its
   * ticks with it.
   */
  pushBackCast(events: SimEvent[]): void {
    const c = this.hero.cast;
    if (!c) return;
    const s = this.loadout.bar[c.slot];
    if (!s) return;
    // Alone against a whole pack, three long pushes would mean a cast that never ends.
    const most = this.wow ? 2 : 3;
    if (s.channel && s.channel > 0) {
      if (this.wow && (c.pushes ?? 0) >= most) return;
      c.pushes = (c.pushes ?? 0) + 1;
      c.ticks = Math.max(1, c.ticks - Math.ceil(c.total * (this.wow ? 0.1 : 0.2)));
      c.pulsesLeft = Math.min(c.pulsesLeft, Math.ceil((c.ticks / c.total) * s.channel));
    } else {
      if ((c.pushes ?? 0) >= most) return;
      c.pushes = (c.pushes ?? 0) + 1;
      c.ticks = Math.min(c.total, c.ticks + ticks(this.wow ? 0.25 : 0.5));
    }
    events.push({ type: 'castPushed' });
  }

  /** A monster's normal swing at the hero, through the attack table. True if it landed. */
  monsterSwing(m: MonsterState, events: SimEvent[], factor = 1): boolean {
    if (this.outOfReach(m)) return false;
    const h = this.hero;
    const outcome = rollAttack(this.rng, {
      attackerLevel: this.monsterLevel,
      defenderLevel: this.loadout.level,
      spell: false,
      auto: false,
      behind: isBehind(h.x, h.y, h.fx, h.fy, m.x, m.y),
      defense: heroDefense(this.loadout.classId, !!this.loadout.shield),
      crit: m.boss ? 0.08 : 0.05,
    });
    if (outcome === 'miss' || outcome === 'dodge' || outcome === 'parry') {
      events.push({ type: 'avoided', who: 'hero', id: m.id, kind: outcome });
      return false;
    }
    let dmg = this.monsterDamage(m) * factor;
    if (outcome === 'block') {
      dmg *= 1 - BLOCK_REDUCTION;
      events.push({ type: 'blocked', who: 'hero', id: m.id });
    }
    if (outcome === 'crit') dmg *= 1.5;
    return this.damageHero(dmg, 'monster', events);
  }

  /** Damage for a hero blow: power, buffs and maybe a critical hit. */
  heroPower(base: number, spell: boolean): { amount: number; crit: boolean } {
    const st = this.loadout.stats;
    let amount = base * this.powerMult(spell);
    let crit = false;
    const chance = st.crit + this.buffSum('crit');
    if (chance > 0 && this.rng.next() < chance) {
      amount *= st.critMult;
      crit = true;
    }
    return { amount: Math.round(amount * 10) / 10, crit };
  }

  /** A hero blow landing (final amount): lifesteal and crit marks. */
  heroDamageMonster(m: MonsterState, amount: number, fromX: number, fromY: number, events: SimEvent[], crit = false, ignoreShield = false): number {
    const dealt = this.damageMonster(m, amount, fromX, fromY, events, ignoreShield);
    if (dealt > 0) this.addThreat(m, this.active, dealt);
    if (crit && dealt > 0) events.push({ type: 'crit', id: m.id });
    const ls = this.loadout.stats.lifesteal + (this.hero.run.mods.lifesteal ?? 0);
    const h = this.hero;
    if (ls > 0 && dealt > 0 && !h.dead && h.hp < h.maxHp) h.hp = Math.min(h.maxHp, h.hp + dealt * ls);
    return dealt;
  }

  /** Tick the hero last left this room (or never was in it: 0 counts as long ago). */
  heroLeftRoomTick(room: number): number {
    return this.leftRoomAt.get(room) ?? -100000;
  }

  /** Called by the hero logic on every room change. */
  noteRoomChange(from: number): void {
    this.leftRoomAt.set(from, this.tick);
  }

  markSpecUsed(spec: number): void {
    this.specsUsed.add(spec);
  }

  revealMimic(m: MonsterState, events: SimEvent[]): void {
    if (m.mode !== 'dormant') return;
    m.mode = 'chase';
    m.aware = true;
    events.push({ type: 'mimicRevealed', id: m.id });
  }

  /** A monster notices the hero and calls nearby friends that can see it. */
  alert(m: MonsterState, events: SimEvent[]): void {
    if (m.aware || m.mode === 'dead' || m.mode === 'dormant') return;
    if (m.boss && !this.bossPulled && this.map.bossRoom >= 0) return;
    m.aware = true;
    m.asleep = false;
    if (m.mode === 'idle') m.mode = 'chase';
    events.push({ type: 'monsterAggro', id: m.id });
    const call = this.defs[m.type].callRange;
    for (const other of this.monsters) {
      if (other.aware || other.asleep || other.mode === 'dead' || other.mode === 'dormant') continue;
      // Built groups wake together, wherever they stand, and never wake another group.
      if (m.group !== undefined || other.group !== undefined) {
        if (m.group === other.group) this.alert(other, events);
        continue;
      }
      // Placed one by one: each looks after itself.
      if (m.aggro !== undefined) continue;
      const dx = other.x - m.x;
      const dy = other.y - m.y;
      if (dx * dx + dy * dy <= call * call && hasLineOfSight(this.grid, m.x, m.y, other.x, other.y)) this.alert(other, events);
    }
  }

  heal(m: MonsterState, amount: number, events: SimEvent[]): void {
    if (m.mode === 'dead' || m.hp >= m.maxHp) return;
    amount *= this.dangerScale;
    const healed = Math.min(amount, m.maxHp - m.hp);
    m.hp += healed;
    events.push({ type: 'monsterHealed', id: m.id, amount: healed });
  }

  /** Damages a barricade or sets off a barrel. */
  damageTrap(t: TrapState, amount: number, events: SimEvent[]): void {
    if (t.mode === 'gone') return;
    const b = TRAPS[t.type].behaviour;
    if (b.kind === 'barricade') {
      t.hp = Math.max(0, t.hp - amount);
      events.push({ type: 'trapHit', id: t.id });
      if (t.hp === 0) this.removeTrap(t, events);
    } else if (b.kind === 'barrel' && t.mode === 'armed') {
      t.mode = 'fuse';
      t.timer = ticks(b.fuse);
      events.push({ type: 'trapTriggered', id: t.id });
    }
  }

  removeTrap(t: TrapState, events: SimEvent[]): void {
    t.mode = 'gone';
    if (TRAPS[t.type].blocks) this.setBlocker(t, false);
    events.push({ type: 'trapDestroyed', id: t.id });
  }

  /** A blocking trap at this tile, if any. */
  blockerTrap(tx: number, ty: number): TrapState | null {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return null;
    const v = this.blockerAt[ty * this.map.width + tx] as number;
    return v > 0 ? (this.traps[v - 1] ?? null) : null;
  }

  private setBlocker(t: TrapState, on: boolean): void {
    const i = t.ty * this.map.width + t.tx;
    this.blockerAt[i] = on ? t.id + 1 : 0;
    this.grid.walk[i] = on ? 0 : (this.baseWalk[i] as number);
    this.flowTicks = this.flowTicks.map(() => -FLOW_REFRESH_TICKS);
  }

  /** Hurts everything in a circle: hero, monsters, barricades; sets off barrels. */
  explode(x: number, y: number, radius: number, damage: number, events: SimEvent[]): void {
    events.push({ type: 'explosion', x, y, radius });
    const reach = (r: number) => (radius + r) * (radius + r);
    for (const h of this.heroes) {
      if (h.dead || (h.x - x) ** 2 + (h.y - y) ** 2 > reach(HERO_RADIUS)) continue;
      this.withHero(h.id, () => {
        if (this.damageHero(damage, 'blast', events)) this.knockHero(x, y, 0.8);
      }, events);
    }
    for (const m of this.monsters) {
      if (m.mode === 'dead') continue;
      if ((m.x - x) ** 2 + (m.y - y) ** 2 <= reach(this.defs[m.type].radius)) this.damageMonster(m, damage * this.dangerScale, x, y, events, true);
    }
    for (const t of this.traps) {
      if (t.mode === 'gone') continue;
      if ((t.tx + 0.5 - x) ** 2 + (t.ty + 0.5 - y) ** 2 <= reach(0.45)) this.damageTrap(t, damage * this.dangerScale, events);
    }
  }

  spawnProjectile(p: Omit<Projectile, 'id' | 'slowTicks' | 'owner'> & { slowTicks?: number }): Projectile {
    const proj: Projectile = { ...p, owner: this.active, slowTicks: p.slowTicks ?? 0, id: this.nextProjectileId++ };
    this.projectiles.push(proj);
    return proj;
  }

  // ------------------------------------------------------------- movement

  private refreshFlow(): void {
    for (let i = 0; i < this.heroes.length; i++) {
      const h = this.heroes[i] as HeroState;
      if (h.dead || this.tick - (this.flowTicks[i] as number) < FLOW_REFRESH_TICKS) continue;
      this.flowTicks[i] = this.tick;
      this.flows[i] = floodDistances(this.grid.walk, this.map.width, this.map.height, Math.floor(h.x), Math.floor(h.y));
    }
  }

  /** The neighbouring tile one step closer to the hero, or null. */
  nextFlowTile(x: number, y: number, away = false): { x: number; y: number } | null {
    const w = this.map.width;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const here = this.flow[cy * w + cx] ?? -1;
    if (here < 0) {
      // Hard against a wall, where no path runs: out to the nearest tile that has one.
      let near = 99, out: { x: number; y: number } | null = null;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const d = this.flow[(cy + j) * w + cx + i] ?? -1, q = (cx + i + 0.5 - x) ** 2 + (cy + j + 0.5 - y) ** 2;
        if (d >= 0 && q < near && hasLineOfSight(this.grid, x, y, cx + i + 0.5, cy + j + 0.5)) { near = q; out = { x: cx + i, y: cy + j }; }
      }
      if (!this.grid.world) return null;
      return out;
    }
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
      if (d < 0) continue;
      if (away ? d > bestD : d < bestD) {
        bestD = d;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  /** Pushes overlapping bodies apart so swarms spread out around the hero. */
  private separateBodies(): void {
    // Heroes in a group don't stand inside each other.
    for (let i = 0; i < this.heroes.length; i++) {
      const a = this.heroes[i] as HeroState;
      if (a.dead) continue;
      for (let j = i + 1; j < this.heroes.length; j++) {
        const b = this.heroes[j] as HeroState;
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = HERO_RADIUS * 2 + 0.1;
        if (d2 >= min * min || Math.abs(a.z - b.z) > 1.6) continue;
        // Exactly on top of each other: split along a fixed direction (deterministic).
        const d = Math.sqrt(d2);
        const nx = d > 1e-6 ? dx / d : Math.cos(j * 2.4);
        const ny = d > 1e-6 ? dy / d : Math.sin(j * 2.4);
        const push = Math.min(0.08, (min - d) / 2);
        moveBody(this.grid, a, -nx * push, -ny * push, HERO_RADIUS);
        moveBody(this.grid, b, nx * push, ny * push, HERO_RADIUS);
      }
    }
    const alive = this.monsters.filter((m) => m.mode !== 'dead');
    for (let i = 0; i < alive.length; i++) {
      const a = alive[i] as MonsterState;
      const ra = this.defs[a.type].radius;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j] as MonsterState;
        const rb = this.defs[b.type].radius;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = ra + rb;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / 2;
        if (a.mode !== 'dormant') this.moveMonster(a, (-dx / d) * push, (-dy / d) * push);
        if (b.mode !== 'dormant') this.moveMonster(b, (dx / d) * push, (dy / d) * push);
      }
      for (const h of this.heroes) {
        // (Whoever stands over their heads is left alone.)
        if (h.dead || (this.grid.world && Math.abs(h.z - this.floorAt(a.x, a.y)) > 0.9)) continue;
        const dx = a.x - h.x;
        const dy = a.y - h.y;
        const d2 = dx * dx + dy * dy;
        const min = ra + HERO_RADIUS;
        if (d2 < min * min && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          // Big bodies (bosses, dormant mimics) push the hero instead.
          if (a.mode === 'dormant' || a.boss) moveBody(this.grid, h, (-dx / d) * (min - d), (-dy / d) * (min - d), HERO_RADIUS);
          else this.moveMonster(a, (dx / d) * (min - d), (dy / d) * (min - d));
        }
      }
    }
  }

  // ----------------------------------------------------------------- end

  private checkEnd(events: SimEvent[]): void {
    const boss = this.boss;
    // The boss wakes when a hero is well inside its room; the gate slams shut.
    if (boss && !this.bossPulled && this.map.bossRoom >= 0) {
      const deep = this.heroes.find((h) => !h.dead && h.room === this.map.bossRoom && this.depthInBossRoom(h) >= this.map.bossAggroDepth);
      if (deep) this.withHero(deep.id, () => this.pullBoss(events));
    }
    // A wipe: everyone locked in with the boss is dead. Start again from the beginning.
    if (this.bossPulled && boss && this.heroes.every((h) => h.dead || h.room !== this.map.bossRoom)) {
      // Normal and Elite let you gather yourself outside the gate and try again.
      if (this.wow && this.retries > 0 && (this.difficulty === 'normal' || this.difficulty === 'elite')) {
        this.retries--;
        this.resetBoss(boss, events);
        return;
      }
      this.finish('lost', 'wipe', events);
      events.push({ type: 'bossWipe' });
      return;
    }
    if (this.bossPulled && !boss && this.gateShut) this.openGate(events);
    for (const h of this.heroes) {
      if (h.dead || this.overtime) continue;
      const dx = h.x - this.map.vault.x;
      const dy = h.y - this.map.vault.y;
      const near = this.grid.world ? 2.4 : RULES.treasureReach;
      if (dx * dx + dy * dy <= near * near) {
        if (!boss) {
          this.finish('won', 'treasure', events);
          events.push({ type: 'won' });
          return;
        }
        // Touching the sealed vault: remind the player, at most once a second.
        if (this.tick - this.sealNoticeTick >= ticks(1)) {
          this.sealNoticeTick = this.tick;
          events.push({ type: 'vaultSealed', boss: boss.id });
        }
        if (this.map.bossRoom < 0) this.withHero(h.id, () => this.alert(boss, events));
      }
    }
    if (this.overtime && !boss) {
      // Beaten in overtime: boss loot, but the treasure stays locked.
      this.finish('bossOnly', 'bossOnly', events);
      events.push({ type: 'bossOnly' });
      return;
    }
    if (this.tick >= this.timeLimitTicks && !this.overtime) {
      if (boss) {
        this.overtime = true;
        events.push({ type: 'overtime', seconds: Math.round(this.overtimeTicks / TICK_RATE) });
      } else if (this.monsters.some((m) => m.boss)) {
        this.finish('bossOnly', 'bossOnly', events);
        events.push({ type: 'bossOnly' });
        return;
      } else {
        this.finish('lost', 'timeout', events);
        events.push({ type: 'lost' });
        return;
      }
    }
    if (this.tick >= this.timeLimitTicks + this.overtimeTicks) {
      this.finish('lost', 'timeout', events);
      events.push({ type: 'lost' });
    }
  }

  private finish(status: RaidStatus, reason: EndReason, events: SimEvent[]): void {
    void events;
    this.status = status;
    this.endReason = reason;
  }

  /** How far (tiles) the hero is from the boss room's doorway. */
  depthInBossRoom(h: HeroState = this.hero): number {
    let best = Infinity;
    for (const t of this.map.bossGate) best = Math.min(best, Math.sqrt((t.x + 0.5 - h.x) ** 2 + (t.y + 0.5 - h.y) ** 2));
    return best === Infinity ? 0 : best;
  }

  /** Is the boss room's gate shut right now? */
  gateShut = false;

  /** How many times the boss may beat you before the raid is lost. */
  retries = 2;

  /** The fight starts over: gate up, boss rested, everyone back outside it. */
  private resetBoss(boss: MonsterState, events: SimEvent[]): void {
    this.openGate(events);
    this.bossPulled = false;
    Object.assign(boss, { hp: boss.maxHp, x: boss.spawnX, y: boss.spawnY, mode: 'idle', aware: false, enraged: false, pattern: -1, chargeTicks: 0, modeTicks: 0, stunTicks: 0, dots: [] });
    for (const m of this.monsters) if (m.reserve === false && m.placementId.startsWith(`${boss.placementId}-minion-`) && m.mode !== 'dead') {
      m.mode = 'dead';
      m.hp = 0;
      m.reserve = true;
    }
    // A few steps out from the gate.
    const { width } = this.map, g = this.map.bossGate[Math.floor(this.map.bossGate.length / 2)];
    if (g) {
      let at = g.y * width + g.x;
      const seen = new Set([at]);
      let edge = [at];
      for (let k = 0; k < 6; k++) {
        const next: number[] = [];
        for (const i of edge) for (const j of [i - 1, i + 1, i - width, i + width]) if (!seen.has(j) && this.grid.walk[j] === 1 && this.map.roomOf[j] !== this.map.bossRoom) {
          seen.add(j);
          next.push(j);
        }
        if (next.length === 0) break;
        edge = next;
        at = next[Math.floor(next.length / 2)]!;
      }
      for (const h of this.heroes) {
        h.checkpointX = (at % width) + 0.5;
        h.checkpointY = Math.floor(at / width) + 0.5;
      }
    }
    events.push({ type: 'bossRetry', left: this.retries });
  }

  private pullBoss(events: SimEvent[]): void {
    const boss = this.boss;
    if (!boss || this.bossPulled) return;
    this.bossPulled = true;
    this.gateShut = true;
    for (const t of this.map.bossGate) {
      const i = t.y * this.map.width + t.x;
      this.grid.walk[i] = 0;
      this.grid.sight[i] = 0;
    }
    this.flowTicks = this.flowTicks.map(() => -FLOW_REFRESH_TICKS);
    // Anything standing in the doorway is pushed into the room.
    for (const m of this.monsters) {
      if (m.mode === 'dead') continue;
      if (circleHitsWall(this.grid, m.x, m.y, this.defs[m.type].radius * 0.5)) this.nudgeIntoBossRoom(m);
    }
    for (const a of this.allies) if (circleHitsWall(this.grid, a.x, a.y, 0.2)) this.nudgeIntoBossRoom(a);
    for (const x of this.heroes) if (!x.dead && x !== this.hero && circleHitsWall(this.grid, x.x, x.y, HERO_RADIUS * 0.5)) this.nudgeIntoBossRoom(x);
    events.push({ type: 'bossGateClosed' });
    this.alert(boss, events);
  }

  private nudgeIntoBossRoom(body: { x: number; y: number }): void {
    const h = this.hero;
    body.x = h.x;
    body.y = h.y;
  }

  private openGate(events: SimEvent[]): void {
    this.gateShut = false;
    for (const t of this.map.bossGate) {
      const i = t.y * this.map.width + t.x;
      this.grid.walk[i] = this.baseWalk[i] as number;
      this.grid.sight[i] = 1;
    }
    this.flowTicks = this.flowTicks.map(() => -FLOW_REFRESH_TICKS);
    events.push({ type: 'bossGateOpened' });
  }

  /** True if the hero's circle overlaps a wall: should never happen. */
  heroInsideWall(): boolean {
    return circleHitsWall(this.grid, this.hero.x, this.hero.y, HERO_RADIUS - 0.01);
  }
}
