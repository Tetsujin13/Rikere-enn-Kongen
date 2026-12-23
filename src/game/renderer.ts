// Three.js view of a RaidSim. Reads simulation state, never changes it.
// World mapping: tile x → three x, tile y → three z, height → three y.

import * as THREE from 'three';
import { ELITE, HERO_RADIUS, MONSTERS, STAMINA, TRAPS } from '../core/content';
import { SCHOOL_COLORS, type School } from '../core/combat/types';
import { spellBlocked, spellInRange, targetableTrap, targetSpot } from '../core/sim/combat';
import { hasLineOfSight, fall, JUMP, moveBody } from '../core/sim/geometry';
import { TICK_SECONDS, ticks } from '../core/rules';
import type { TargetRef } from '../core/sim/state';
import type { LiveMove } from './controls';
import type { MonsterState, RaidSim, SimEvent, TrapState } from '../core/sim/raidSim';
import { assets } from './assets';
import { CameraRig } from './cameraRig';
import { disposeTree } from './dispose';
import { Dust, PostFX } from './post';
import { buildEnvironment, skyDome, type Environment } from './environment';
import { buildLevel, levelCeiling, levelMood, levelSecretDoors, TorchLights } from './level';
import type { LevelMood } from './world/tileset';
import { cutAway, flicker, heroAt, worldTime } from './world/kit';
import { updateLods, type Lod } from './world/scenery';
import { sfx } from './sound';
import { spellMove } from './cast/spellMoves';
import { Sparks, Swoosh } from './fx';
import { createHelper, createMissile, type Helper } from './helpers';
import { Magic, type Mark } from './magic';
import { knives } from '../core/sim/runLogic';
import type { Actor } from './actors';
import { groundOf } from '../core/dungeon/height';
import type { Look } from '../core/hero/look';
import { toEdge } from '../core/dungeon/relief';
import { Debris } from './debris';
import { hide, type Handle } from './world/scenery';
import { floorAt, Tile } from '../core/castleMap';
import type { SecretDoorView } from './stairs';
import { PartyViews } from './partyViews';
import { applyWeaponGlow } from './weaponGlow';
import {
  createCoin,
  createEliteRing,
  createHero,
  createMerchant,
  createMonster,
  createProjectile,
  createTextSprite,
  createTrap,
  createVault,
  mat,
  type HeroModel,
  type MonsterModel,
  type TrapModel,
} from './models';


interface MonsterView {
  /** Animation time not yet played (far figures move in bigger steps). */
  owed?: number;
  model: MonsterModel;
  hpBar: THREE.Group;
  hpFill: THREE.Mesh;
  zzz: THREE.Sprite;
  flashUntil: number;
  windupAt: number;
  diedAt: number;
  telegraph: Mark | null;
  /** Boss attack warning: a circle for blasts, a strip for charges. */
  warnCircle: Mark | null;
  warnStrip: THREE.Mesh | null;
  scale: number;
}

interface TrapView {
  model: TrapModel;
  hitAt: number;
  firedAt: number;
  goneAt: number;
}

interface Effect {
  obj: THREE.Object3D;
  born: number;
  life: number;
  update: (k: number) => void;
}

/** Someone who stands about and looks at whoever comes up to them. */
export interface Guest {
  actor: Actor;
  x: number;
  y: number;
  yaw: number;
  look: number | null;
}

export class RaidRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  private sun: THREE.DirectionalLight;
  private flash: THREE.PointLight;
  private hero: HeroModel;
  /** Pulses the forged weapon's glow. */
  private heroGlow: ((t: number) => void) | null = null;
  /** The rest of the group. */
  private party: PartyViews;
  private monsters: MonsterView[] = [];
  private traps: TrapView[] = [];
  private projectiles = new Map<number, THREE.Object3D>();
  /** Landing markers for fireballs in flight. */
  private landing = new Map<number, Mark>();
  private orbs = new Map<number, Mark[]>();
  private vault: ReturnType<typeof createVault>;
  private merchant: THREE.Group | null = null;
  private prevHero = { x: 0, y: 0, z: 0 };
  /** Where the hero is drawn, and how far that is from where the simulation puts it (fades out). */
  private shown = { x: 0, y: 0 };
  private slip = { x: 0, y: 0 };
  private predicting = false;
  /** Turned towards the target for a moment while acting on the spot. */
  private faceTargetUntil = 0;
  /** An animation started on the key press; the simulation's own event for it is skipped. */
  private anticipated = { slot: -1, until: 0 };
  private prevMonsters: Float64Array;
  private prevProjectiles = new Map<number, { x: number; y: number }>();
  private heroFlashUntil = 0;
  private heroForm = 'caster';
  private heroDown = false;
  private gateBars: THREE.Group[] = [];
  private allies = new Map<number, { helper: Helper | null; root: THREE.Object3D; swing: number }>();
  private magic!: Magic;
  private targetMark: Mark | null = null;
  private castMark: Mark | null = null;
  private handMark: Mark | null = null;
  private blades: THREE.Object3D[] = [];
  /** Where the hands are while casting. */
  private handAt = new THREE.Vector3();
  private shotAt = -1;
  private effects: Effect[] = [];
  private cameraTarget = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private time = 0;
  private flashUntil = 0;
  private torchLights: TorchLights;
  /** The camera: isometric overview or behind the hero. */
  rig!: CameraRig;
  private heroLight: THREE.PointLight;
  private dust = new Dust();
  private environment: Environment | null = null;
  private sky: THREE.Mesh | null = null;
  private post: PostFX;
  /** Floors: which one we're on, the light for each, the black fade between them. */
  private floor = 0;
  private hemi: THREE.HemisphereLight;
  private mood!: { fog: number; near: number; far: number; bg: number; hemi: number; sun: number };
  private fadeEl: HTMLDivElement | null = null;
  private secretViews: SecretDoorView[] = [];
  private lods: Lod[] = [];
  private walked = 0;
  private footAt = { x: 0, y: 0 };
  private secretOpenedAt: number[] = [];
  /** Average seconds per picture, and how many times the resolution was lowered for it. */
  private pace = 1 / 60;
  private pacedAt = 0;
  private paceSteps = 0;
  private sparks = new Sparks();
  private swoosh = new Swoosh();
  /** People who only stand about (your own castle). */
  private guests = new Map<string, Guest>();
  /** A blow already on its way: no second one before this. */
  private swungUntil = -1;
  private biteAt = 0;
  private probe: ((x: number, y: number, z: number) => THREE.Color) | null = null;
  private shake = 0;
  private frame = 0;
  private castDebt = 0;
  /** The picture in which the last steel arc was drawn (one is plenty). */
  private slashed = -1;
  /** How far into the next step we draw. */
  private subTick = 0;
  private hand: THREE.Object3D | null = null;
  /** Height of the floor at a spot. */
  private g: (x: number, y: number) => number = () => 0;
  /** Ceiling heights in a big hall (null: 5 m everywhere). */
  private ceiling: ((x: number, z: number) => number) | null = null;

  /** One WebGL context for the whole app; a new RaidRenderer per raid. */
  static createGL(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.15;
    return gl;
  }

  constructor(
    gl: THREE.WebGLRenderer,
    private sim: RaidSim,
    names: readonly string[] = [],
  ) {
    this.renderer = gl;
    this.scene.background = new THREE.Color(0x1b1410);
    this.scene.fog = assets.ready ? new THREE.Fog(0x6a4a46, 34, 110) : new THREE.Fog(0x0d0a08, 16, 32);

    // Dim, cool fill: the torches and the hero's light do the warm work.
    this.hemi = new THREE.HemisphereLight(0x8f9cc4, 0x22170f, assets.ready ? 0.45 : 1.1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd2a8, assets.ready ? 0.75 : 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -14;
    sc.right = 14;
    sc.top = 14;
    sc.bottom = -14;
    sc.near = 1;
    sc.far = 50;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);
    // One reusable light for explosions.
    this.flash = new THREE.PointLight(0xffa040, 0, 8, 1.5);
    this.scene.add(this.flash);

    const started = performance.now();
    const level = buildLevel(sim.map, sim.castle.layout);
    if (typeof location !== 'undefined' && location.hash.includes('debug')) console.info(`level ${Math.round(performance.now() - started)} ms`);
    const hall = levelMood(level);
    this.g = (level.userData.ground as typeof this.g | undefined) ?? groundOf(sim.castle.layout, sim.map.width, sim.map.height) ?? (() => 0);
    this.feet.z = this.stand = sim.hero.z;
    for (const b of (level.userData.brittle as { of: number; handle: Handle }[] | undefined) ?? []) { const l = this.brittle.get(b.of); if (l) l.push(b.handle); else this.brittle.set(b.of, [b.handle]); }
    this.ceiling = levelCeiling(level);
    this.probe = (level.userData.probe as typeof this.probe) ?? null;
    this.scene.add(level);
    this.lods = (level.userData.lods as Lod[] | undefined) ?? [];
    this.secretViews = levelSecretDoors(level);
    this.secretOpenedAt = this.secretViews.map(() => -1);
    if (assets.ready && !hall) {
      // The castle floats on rocks over the clouds at dusk.
      this.environment = buildEnvironment(sim.map);
      this.sky = skyDome();
      this.scene.add(this.environment.group, this.sky);
    }
    // A soft light that walks with the hero. (It and the flash come before the torches: painted walls listen only to these two.)
    this.heroLight = new THREE.PointLight(0xffd3a0, 5, 11, 1.3);
    this.scene.add(this.heroLight);
    this.torchLights = hall ? new TorchLights(this.scene, 6, 22, 15) : new TorchLights(this.scene, 10, 8, 10);
    if (hall) this.lightDungeon(hall);
    this.torchLights.setLevel(level);
    this.magic = new Magic(this.g);
    this.debris = new Debris(this.g);
    this.scene.add(this.debris.mesh);
    this.scene.add(this.dust.points, this.sparks.points, this.swoosh.mesh, this.magic.mesh);
    // The big halls have their own air.
    this.dust.points.visible = !sim.wow;
    this.post = new PostFX(gl, this.scene, this.camera);

    this.hero = createHero(sim.hero.classId, 'caster', sim.loadout.look);
    this.heroGlow = applyWeaponGlow(this.hero, sim.loadout.weaponGlow);
    this.scene.add(this.hero.root);
    this.party = new PartyViews(this.scene, sim, names);

    for (const m of sim.monsters) this.monsters.push(this.createMonsterView(m));
    for (const t of sim.traps) {
      const model = createTrap(t.type);
      model.root.position.set(t.tx + 0.5, this.g(t.tx + 0.5, t.ty + 0.5), t.ty + 0.5);
      model.root.rotation.y = Math.atan2(t.dirX, t.dirY);
      if (t.type === 'hamster_wheel' && model.part2) model.part2.rotation.set(0, Math.PI / 2, 0);
      this.lightPiece(model.root);
      this.scene.add(model.root);
      this.traps.push({ model, hitAt: -1, firedAt: -1, goneAt: -1 });
    }

    this.vault = createVault();
    if (sim.merchant) {
      this.merchant = createMerchant();
      this.merchant.position.set(sim.merchant.x, this.g(sim.merchant.x, sim.merchant.y), sim.merchant.y);
      this.scene.add(this.merchant);
    }
    this.vault.root.position.set(sim.map.vault.x, this.g(sim.map.vault.x, sim.map.vault.y), sim.map.vault.y);
    this.lightPiece(this.vault.root);
    this.scene.add(this.vault.root);

    // The boss room's portcullis: iron bars that drop when the fight starts.
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.8, roughness: 0.4 });
    for (const g of sim.map.bossGate) {
      const bars = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), iron);
        bar.position.set(-0.375 + i * 0.25, 0.9, 0);
        bars.add(bar);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.1), iron);
      cross.position.y = 1.2;
      bars.add(cross);
      bars.position.set(g.x + 0.5, 3, g.y + 0.5);
      // Bars run across the doorway.
      const horizontal = sim.map.bossGate.some((o) => o.y === g.y && o.x !== g.x);
      if (!horizontal) bars.rotation.y = Math.PI / 2;
      bars.visible = false;
      this.scene.add(bars);
      this.gateBars.push(bars);
    }

    this.prevMonsters = new Float64Array(sim.monsters.length * 2);
    this.beforeStep();
    this.cameraTarget.set(sim.hero.x, 0, sim.hero.y);
    this.rig = new CameraRig(this.camera, gl.domElement);
    this.rig.cutaway = sim.wow;
    this.rig.collider = (from, to) => cameraClearance(sim, from, to, this.ceiling, this.g);
    this.rig.update(sim.hero.x, sim.hero.y, 0, true, this.g(sim.hero.x, sim.hero.y));
    const fog = this.scene.fog as THREE.Fog;
    this.mood = { fog: fog.color.getHex(), near: fog.near, far: fog.far, bg: (this.scene.background as THREE.Color).getHex(), hemi: this.hemi.intensity, sun: this.sun.intensity };
    this.floor = floorAt(sim.map, sim.hero.x).floor;
    this.applyMood(this.floor);
    this.resize();
  }

  /** Gives a thing the lamp light of the spot it stands on. */
  private lightPiece(o: THREE.Object3D): void {
    const l = o.userData.light as { ambient: { value: THREE.Color } } | undefined;
    if (l && this.probe) l.ambient.value.copy(this.probe(o.position.x, o.position.y + 0.8, o.position.z)).multiplyScalar(1.1);
  }

  /** A painted dungeon: haze, sky-fill and shadows in the colours of its set. */
  private lightDungeon(m: LevelMood): void {
    this.scene.background = new THREE.Color(m.fog).multiplyScalar(0.55);
    this.scene.fog = new THREE.Fog(m.fog, m.near, m.far);
    this.hemi.color.setHex(m.sky);
    this.hemi.groundColor.setHex(m.bounce);
    this.hemi.intensity = m.hemi;
    this.sun.color.setHex(m.sun);
    this.sun.intensity = m.sunPower;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -24;
    sc.right = sc.top = 24;
    sc.far = 70;
    sc.updateProjectionMatrix();
  }

  // ------------------------------------------------------------- floors

  /** The cellar is dark and close, the tower airy; the castle floor is dusk. */
  private applyMood(floor: number): void {
    const m = this.mood;
    const fog = this.scene.fog as THREE.Fog;
    const bg = this.scene.background as THREE.Color;
    if (floor < 0) {
      fog.color.setHex(0x0b0807);
      fog.near = 6;
      fog.far = 38;
      bg.setHex(0x050404);
      this.hemi.intensity = m.hemi * 0.4;
      this.sun.intensity = m.sun * 0.12;
      this.heroLight.intensity = 7;
      this.heroLight.distance = 13;
    } else {
      fog.color.setHex(floor > 0 ? 0x7d6070 : m.fog);
      fog.near = floor > 0 ? m.near + 6 : m.near;
      fog.far = floor > 0 ? m.far + 20 : m.far;
      bg.setHex(m.bg);
      this.hemi.intensity = m.hemi * (floor > 0 ? 1.2 : 1);
      this.sun.intensity = m.sun * (floor > 0 ? 1.25 : 1);
      this.heroLight.intensity = 5;
      this.heroLight.distance = 11;
    }
    if (this.sky) this.sky.visible = floor >= 0;
  }

  /** Stairs or a trap door: cut to black, jump the camera, fade back in. */
  private changeFloor(floor: number): void {
    const h = this.sim.hero;
    this.floor = floor;
    this.prevHero.x = h.x;
    this.prevHero.y = h.y;
    this.prevHero.z = h.z;
    this.rig.update(h.x, h.y, 0, true, this.g(h.x, h.y));
    this.applyMood(floor);
    const parent = this.renderer.domElement.parentElement;
    if (!parent) return;
    if (!this.fadeEl) {
      this.fadeEl = document.createElement('div');
      this.fadeEl.className = 'floor-fade';
      parent.appendChild(this.fadeEl);
    }
    const el = this.fadeEl;
    el.style.transition = 'none';
    el.style.opacity = '1';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        el.style.transition = 'opacity 0.6s ease-out';
        el.style.opacity = '0';
      }),
    );
  }

  /** Secret doors sink into the floor when found; until then a glint gives them away up close. */
  private renderSecrets(t: number, hx: number, hy: number): void {
    this.secretViews.forEach((v, i) => {
      const open = this.sim.secrets[i]?.open;
      if (open) {
        if (this.secretOpenedAt[i]! < 0) this.secretOpenedAt[i] = t;
        const k = Math.min(1, (t - this.secretOpenedAt[i]!) / 1.1);
        v.root.position.y = -k * 1.6;
        v.root.position.x = v.x + (k < 1 ? Math.sin(t * 70) * 0.03 : 0);
        v.root.visible = k < 1;
        return;
      }
      const d = Math.hypot(v.x - hx, v.y - hy);
      const mat = v.glint.material as THREE.SpriteMaterial;
      mat.opacity = d < 5 ? (1 - d / 5) * (0.35 + 0.35 * Math.sin(t * 2.6 + i)) : 0;
      v.glint.position.y = 0.9 + Math.sin(t * 1.3 + i) * 0.15;
    });
  }

  // ------------------------------------------------------------- level

  private createMonsterView(m: MonsterState): MonsterView {
    const model = createMonster(m.type, m.skin);
    model.root.position.set(m.x, this.g(m.x, m.y), m.y);
    model.root.rotation.y = Math.atan2(m.fx, m.fy);
    // The skeleton kit is drawn for a 1.2 m world: in the WoW-size rooms they stand as tall as people.
    const big = m.skin || !this.sim.wow || m.type === 'troll' || m.type === 'troll_chieftain' ? 1 : m.type === 'snotling' || m.type === 'fire_imp' ? 1.9 : 1.5;
    const scale = (m.elite ? ELITE.scale : 1) * big;
    model.root.scale.setScalar(scale);
    if (m.elite) model.root.add(createEliteRing());
    if (m.reserve) model.root.visible = false;
    this.scene.add(model.root);

    const hpBar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.09), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
    const hpFill = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.06).translate(0.33, 0, 0), new THREE.MeshBasicMaterial({ color: 0xe0483e, depthWrite: false }));
    hpFill.position.set(-0.33, 0, 0.001);
    hpBar.add(bg, hpFill);
    hpBar.visible = false;
    this.scene.add(hpBar);

    const zzz = createTextSprite('Zzz', '#cfe3ff');
    zzz.visible = false;
    this.scene.add(zzz);

    return { model, hpBar, hpFill, zzz, flashUntil: 0, windupAt: -1, diedAt: -1, telegraph: null, warnCircle: null, warnStrip: null, scale };
  }

  // ------------------------------------------------------------ frame

  /** Call right before sim.step() so the next frame can interpolate. */
  beforeStep(): void {
    const sim = this.sim;
    this.prevHero.x = sim.hero.x;
    this.prevHero.y = sim.hero.y;
    this.prevHero.z = sim.hero.z;
    this.party.beforeStep();
    sim.monsters.forEach((m, i) => {
      this.prevMonsters[i * 2] = m.x;
      this.prevMonsters[i * 2 + 1] = m.y;
    });
    this.prevProjectiles.clear();
    for (const p of sim.projectiles) this.prevProjectiles.set(p.id, { x: p.x, y: p.y });
  }

  /** Events made by the other heroes in the group. */
  handlePartyEvents(events: SimEvent[]): void {
    for (const e of events) this.party.handle(e, this.time);
  }

  handleEvents(events: SimEvent[]): void {
    const t = this.time;
    for (const e of events) {
      switch (e.type) {
        case 'heroHit': {
          this.heroFlashUntil = t + 0.18;
          const a = this.hero.actor;
          if (a?.flinch) a.flinch(Math.random() * 2 - 1, Math.min(1.6, 0.35 + (e.amount / this.sim.hero.maxHp) * 7));
          else if (a && !a.busy() && !this.sim.hero.cast && e.amount >= this.sim.hero.maxHp * 0.08) a.once('hit', { speed: 1.8 });
          break;
        }
        case 'swing':
          this.faceTargetUntil = Math.max(this.faceTargetUntil, t + 0.35);
          // An ability already plays its own swing.
          if (this.hero.actor?.swing) {
            // Usually it is already on its way down (see prepareSwing).
            if (t > this.swungUntil && !this.hero.actor.busy()) {
              this.hero.actor.swing(0.1);
              this.swoosh.start(0.32);
            }
            this.swungUntil = -1;
          } else if (!this.sim.wow || !this.hero.actor?.busy()) {
            this.hero.actor?.once('attack', { speed: 1.5 });
            this.swoosh.start(0.32);
          }
          break;
        case 'castDone':
          this.faceTargetUntil = t + 0.45;
          if (this.hero.actor?.act) this.hero.actor.act(spellMove(e.id, this.hero.actor.style).go, { hitIn: 0.07 });
          else this.hero.actor?.once('cast', { speed: 1.6 });
          break;
        case 'avoided':
        case 'blocked': {
          // Slips aside, or gets the weapon in the way.
          const who = e.who === 'hero' ? this.hero.actor : this.monsters[e.id]?.model.actor;
          const kind = e.type === 'blocked' ? 'parry' : e.kind;
          if (kind === 'miss' || !who?.flinch) break;
          if (kind === 'dodge') who.flinch(Math.random() < 0.5 ? -2.4 : 2.4, 1);
          else if (!who.busy()) who.once('block');
          break;
        }
        case 'won':
          this.hero.actor?.once('cheer', { hold: true });
          break;
        case 'monsterHit': {
          const v = this.monsters[e.id] as MonsterView;
          v.flashUntil = t + 0.12;
          this.hitSparks(e.id, e.amount);
          const a = v.model.actor;
          const boss = this.sim.monsters[e.id]?.boss, big = e.amount > this.sim.auto.damage * 1.7;
          if (a?.flinch) a.flinch(Math.random() * 2 - 1, boss ? 0.35 : big ? 1.5 : 0.9);
          else if (a && !a.busy() && this.sim.monsters[e.id]?.mode !== 'dead' && !boss) a.once('hit', { speed: 1.8 });
          // A heavy blow at arm's length bites: both stop for a blink.
          if (big && !this.sim.auto.ranged && t > this.biteAt && Math.hypot(v.model.root.position.x - this.shown.x, v.model.root.position.z - this.shown.y) < 6) {
            this.biteAt = t + 0.35;
            this.hero.actor?.hold?.(0.055);
            a?.hold?.(0.09);
            this.shake = Math.max(this.shake, 0.05);
          }
          break;
        }
        case 'monsterWindup': {
          const v = this.monsters[e.id] as MonsterView;
          v.windupAt = t;
          const m = this.sim.monsters[e.id];
          const def = m ? this.sim.defs[m.type] : null;
          const windup = def && 'windup' in def.behaviour ? def.behaviour.windup : 0.4;
          // The swing lands as the wind-up ends: the clip's hit is about halfway through.
          if (v.model.actor?.swing && v.model.actor.style !== 'caster' && v.model.actor.style !== 'ranged') v.model.actor.swing(windup);
          else v.model.actor?.once(v.model.actor.style === 'caster' ? 'cast' : v.model.actor.style === 'ranged' ? 'shoot' : 'attack', { duration: windup / 0.5 });
          break;
        }
        case 'monsterAggro': {
          const a = (this.monsters[e.id] as MonsterView).model.actor;
          if (a && a.base.startsWith('Skeleton') && this.sim.monsters[e.id]?.asleep) a.once('awaken', { speed: 2.2 });
          break;
        }
        case 'monsterDied': {
          (this.monsters[e.id] as MonsterView).diedAt = t;
          (this.monsters[e.id] as MonsterView).model.actor?.once('death', { hold: true, speed: 1.2 });
          const m = this.sim.monsters[e.id];
          if (m && e.gold > 0) this.spawnCoins(m.x, m.y, e.gold);
          break;
        }
        case 'monsterHealed': {
          const m = this.sim.monsters[e.id];
          if (m) this.spawnRing(m.x, m.y, 0x7dff6a, 0.9, 0.5);
          break;
        }
        case 'shot':
          if (e.from === 'hero') {
            this.shotAt = t;
            const a = this.hero.actor;
            this.faceTargetUntil = Math.max(this.faceTargetUntil, t + 0.35);
            if (a?.swing) {
              if (t > this.swungUntil && !a.busy()) a.swing(0.08);
              this.swungUntil = -1;
            } else if (a && (!this.sim.wow || !a.busy())) a.once(a.style === 'caster' ? 'cast' : a.style === 'ranged' ? 'shoot' : 'attack', { speed: 1.6 });
          }
          if (e.from === 'monster' && this.sim.monsters[e.id]?.boss) this.monsters[e.id]?.model.actor?.once('cast', { speed: 1.4 });
          if (e.from === 'trap') (this.traps[e.id] as TrapView).firedAt = t;
          break;
        case 'trapHit':
          (this.traps[e.id] as TrapView).hitAt = t;
          break;
        case 'trapDestroyed': {
          (this.traps[e.id] as TrapView).goneAt = t;
          const tr = this.sim.traps[e.id];
          if (tr && tr.type === 'barricade') this.spawnDebris(tr.tx + 0.5, tr.ty + 0.5);
          break;
        }
        case 'explosion':
          this.spawnExplosion(e.x, e.y, e.radius);
          break;
        case 'dash':
          if (this.hero.actor?.roll) {
            this.hero.actor.roll(0, 0.62);
            this.spawnDust(this.shown.x, this.shown.y, 0.9);
          } else {
            this.spawnGhost();
            this.hero.actor?.once('dodge', { speed: 1.7 });
          }
          break;
        case 'risen':
          this.magic.floor('rune', this.shown.x, this.shown.y, 1.2, 0xff8a30, 1.4, { grow: 6, spin: 1.6 });
          this.rise(this.shown.x, this.shown.y, 0xffa040, 60);
          break;
        case 'swungAir':
          this.hero.actor?.swing?.(0.12);
          if (this.hero.actor && this.hero.actor.style !== 'caster' && this.hero.actor.style !== 'ranged') this.swoosh.start(0.34);
          break;
        case 'land':
          if (e.speed > 5) this.spawnDust(this.shown.x, this.shown.y, Math.min(1.1, e.speed / 11));
          this.hero.actor?.land?.(Math.min(1, e.speed / 13));
          sfx.step(this.sim.castle.layout?.look ?? 'solkloster');
          break;
        case 'splash': {
          const c = e.pool === 'lava' ? 0xff7a24 : 0xbfeaff;
          this.sparks.burst(this.shown.x, this.feet.z + 0.45, this.shown.y, c, 26, { speed: 3.4, up: 3, size: 0.2, life: 0.55, fall: 12 });
          break;
        }
        case 'smashed': {
          for (const h of this.brittle.get(e.id) ?? []) hide(h);
          this.debris.burst(e.part, e.x, e.z, e.y, 0.5, this.shown.x, this.shown.y);
          this.magic.add({ stamp: 'smoke', x: e.x, y: e.z + 0.4, z: e.y, size: 0.9, grow: 1.8, color: 0xa89070, life: 0.5, lie: 'face', strength: 0.5 });
          if (e.gold) this.sparks.burst(e.x, e.z + 0.5, e.y, 0xffd24a, 12 + (e.prize ? 26 : 0), { speed: 3, up: 3, size: 0.2, life: 0.7, fall: 9 });
          if (e.potion) this.sparks.burst(e.x, e.z + 0.5, e.y, 0xff5a7a, 14, { speed: 2.4, up: 2.6, size: 0.2, life: 0.7, fall: 6 });
          break;
        }
        case 'potion':
          this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xff5a8a, 1.0, 0.6);
          break;
        case 'slam':
          this.spawnRing(e.x, e.y, 0xffd08a, e.radius, 0.35);
          this.spawnDust(e.x, e.y, e.radius);
          if (this.sim.wow) {
            const gy = this.g(e.x, e.y);
            for (let i = 0; i < 26; i++) {
              const a = (i / 26) * Math.PI * 2, r = e.radius * (0.35 + Math.random() * 0.6);
              this.sparks.add({ x: e.x + Math.cos(a) * r, y: gy + 0.15, z: e.y + Math.sin(a) * r, vx: Math.cos(a) * 2, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * 2, color: 0x9a8468, size: 0.6, life: 0.6, drag: 2, fall: 1, smoke: true });
            }
            this.shake = Math.max(this.shake, Math.max(0, 1 - Math.hypot(e.x - this.sim.hero.x, e.y - this.sim.hero.y) / 22) * 0.16);
          }
          break;
        case 'monsterSpawned': {
          const v = this.monsters[e.id] as MonsterView;
          const m = this.sim.monsters[e.id];
          v.diedAt = -1;
          if (v.model.actor) v.model.actor.once('hit', { speed: 3 });
          v.model.root.visible = true;
          v.model.root.position.y = this.g(v.model.root.position.x, v.model.root.position.z);
          v.model.root.scale.setScalar(v.scale);
          if (m) {
            this.prevMonsters[e.id * 2] = m.x;
            this.prevMonsters[e.id * 2 + 1] = m.y;
            this.spawnRing(m.x, m.y, 0x7dff6a, 0.8, 0.4);
          }
          break;
        }
        case 'blink': {
          const m = this.sim.monsters[e.id];
          this.spawnRing(e.fromX, e.fromY, 0xff7a1a, 1.2, 0.4);
          if (m) {
            this.prevMonsters[e.id * 2] = m.x;
            this.prevMonsters[e.id * 2 + 1] = m.y;
            this.spawnRing(m.x, m.y, 0xff7a1a, 1.2, 0.4);
          }
          break;
        }
        case 'enraged': {
          const m = this.sim.monsters[e.id];
          if (m) this.spawnRing(m.x, m.y, 0xff2a1a, 2.2, 0.6);
          break;
        }
        case 'chestOpened': {
          const tr = this.sim.traps[e.id];
          if (tr) this.spawnCoins(tr.tx + 0.5, tr.ty + 0.5, 8);
          break;
        }
        case 'secretOpened': {
          const v = this.secretViews[e.index];
          if (v) {
            this.spawnDust(v.x, v.y, 1.6);
            this.spawnRing(v.x, v.y, 0xffd27a, 1.6, 0.6);
          }
          break;
        }
        case 'heroFell':
          this.spawnDust(this.sim.hero.x, this.sim.hero.y, 1.4);
          break;
        case 'vaultOpened': {
          const v = this.sim.map.vault;
          this.spawnRing(v.x, v.y, 0xf2c14e, 2.5, 0.8);
          break;
        }
        case 'nova': {
          const c = e.frost ? 0x9fe0ff : e.school && e.school !== 'physical' ? (SCHOOL_COLORS[e.school as School] ?? 0xffb060) : 0xffb870;
          this.spawnRing(e.x, e.y, c, e.radius, 0.45);
          this.magic.floor(e.frost ? 'frost' : e.school === 'physical' || !e.school ? 'cracks' : 'swirl', e.x, e.y, e.radius * 0.7, c, e.frost ? 0.9 : 0.55, { grow: e.radius * 1.9, turn: Math.random() * 6, spin: e.frost ? 0 : 1.5, strength: 0.65 });
          this.sparks.burst(e.x, this.g(e.x, e.y) + 0.5, e.y, c, 34, { speed: e.radius * 2.2, flat: true, size: 0.28, life: 0.45, fall: 1, up: 1 });
          if (e.school === 'physical' || !e.school) this.spawnDust(e.x, e.y, e.radius);
          break;
        }
        case 'heroBlink':
          this.spawnRing(e.fromX, e.fromY, 0xb58aff, 1.0, 0.4);
          this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xb58aff, 1.0, 0.4);
          this.prevHero.x = this.sim.hero.x;
          this.prevHero.y = this.sim.hero.y;
          this.prevHero.z = this.sim.hero.z;
          break;
        case 'heroHeal':
          this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0x7dff6a, 1.2, 0.6);
          this.rise(this.sim.hero.x, this.sim.hero.y, 0x8dff7a, 18);
          break;
        case 'ability': {
          const a = this.sim.loadout.bar[e.slot];
          const actor = this.hero.actor;
          const early = this.anticipated.slot === e.slot && t < this.anticipated.until;
          this.anticipated.slot = -1;
          if (actor && !this.sim.hero.cast && !early) this.playAbility(actor, a?.id);
          this.faceTargetUntil = t + 0.45;
          if (a?.effects.some((f) => f.k === 'charge')) this.spawnGhost();
          if (a?.effects.some((f) => f.k === 'buff' || f.k === 'absorb')) this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xff8a3a, 1.1, 0.5);
          break;
        }
        case 'spellHit': {
          const spot = targetSpot(this.sim, { kind: e.trap ? 'trap' : 'monster', id: e.id });
          if (spot && e.school !== 'physical') {
            const c = SCHOOL_COLORS[e.school as School] ?? 0xffffff;
            this.magic.face(e.school === 'frost' ? 'frost' : e.school === 'shadow' ? 'swirl' : 'burst', spot.x, 1.1, spot.y, 0.7, c, 0.28, { grow: e.crit ? 3.4 : 2.1, turn: Math.random() * 6, spin: 2, strength: 1.2 });
            this.sparks.burst(spot.x, this.g(spot.x, spot.y) + 1.1, spot.y, c, 14, { speed: 5, size: 0.26, life: 0.4 });
          }
          break;
        }
        case 'allySummoned': {
          const a = this.sim.allies.find((x) => x.id === e.id);
          if (a) this.spawnRing(a.x, a.y, 0x8fd14f, 0.8, 0.4);
          break;
        }
        case 'merchantMet':
          if (this.sim.merchant) this.spawnCoins(this.sim.merchant.x, this.sim.merchant.y, 6);
          break;
        case 'strikeIncoming':
          this.spawnWarning(e.x, e.y, e.radius, e.delay);
          if (this.sim.wow) this.fallingStone(e.x, e.y, e.delay);
          break;
        case 'chain': {
          const c = SCHOOL_COLORS[e.school as School] ?? 0x7ac8ff;
          for (let i = 1; i < e.line.length; i++) {
            const [ax, ay] = e.line[i - 1]!, [bx, by] = e.line[i]!;
            this.magic.bolt([ax, this.g(ax, ay) + (i === 1 ? 5 : 1.2), ay], [bx, this.g(bx, by) + 1.1, by], c, 0.24 + i * 0.03);
            this.magic.face('burst', bx, 1.1, by, 0.8, 0x9ad8ff, 0.2, { grow: 1.9, turn: i });
          }
          break;
        }
        case 'pulse': {
          const c = SCHOOL_COLORS[e.school as School] ?? 0xffffff;
          this.magic.floor(e.school === 'frost' ? 'frost' : e.school === 'nature' ? 'thorns' : e.school === 'holy' ? 'rays' : 'burst', e.x, e.y, e.radius * 0.5, c, 0.6, { grow: e.radius * 2.1, spin: 0.6, strength: 0.85 });
          this.magic.floor('shock', e.x, e.y, e.radius * 0.3, c, 0.42, { grow: e.radius * 2.1 });
          this.sparks.burst(e.x, this.g(e.x, e.y) + 0.4, e.y, c, 40, { speed: e.radius * 2.2, flat: true, size: 0.3, life: 0.45, fall: 1, up: 1 });
          break;
        }
        case 'ember':
          this.magic.floor('cracks', e.x, e.y, e.radius, e.school && e.school !== 'fire' ? (SCHOOL_COLORS[e.school as School] ?? 0xff5a18) : 0xff5a18, 2.1, { turn: Math.random() * 6, strength: 0.9 });
          for (let i = 0; i < 3; i++) {
            const a = Math.random() * 6.28, r = e.radius * 0.6 * Math.random();
            this.magic.add({ stamp: 'flame', x: e.x + Math.cos(a) * r, y: this.g(e.x, e.y) + 0.45, z: e.y + Math.sin(a) * r, size: 1.05, grow: 0.7, color: 0xff7a24, life: 1.5 + Math.random() * 0.6, lie: 'stand', rise: 0.1, pulse: 21 + i * 3 });
          }
          break;
        case 'cloud':
          this.magic.floor('bubbles', e.x, e.y, e.radius, e.school && e.school !== 'nature' ? (SCHOOL_COLORS[e.school as School] ?? 0x6ad838) : 0x6ad838, 1.25, { rise: 0.25, spin: 0.5, turn: Math.random() * 6, strength: 0.6, solid: 0.12 });
          break;
        case 'hammer': {
          const gy = this.g(e.x, e.y), ham = createMissile('hammer');
          if (ham) this.addEffect(ham, 0.42, (k) => {
            const drop = Math.min(1, k * 2.2);
            ham.position.set(e.x, 5 * (1 - drop * drop), e.y);
            ham.rotation.set(Math.PI, k < 0.45 ? k * 9 : 4, 0);
            ham.visible = k < 0.95;
          });
          this.magic.bolt([e.x, gy + 9, e.y], [e.x, gy + 0.2, e.y], e.school && e.school !== 'holy' ? (SCHOOL_COLORS[e.school as School] ?? 0xffe48a) : 0xffe48a, 0.3, 0.7);
          this.spawnExplosion(e.x, e.y, 3, 0xffd860);
          break;
        }
        case 'runLevel': {
          const h = this.shown;
          this.magic.floor('rune', h.x, h.y, 1.2, 0xffc850, 1.3, { grow: 5.4, spin: 1.4 });
          this.magic.face('rays', h.x, 1.2, h.y, 1.4, 0xffc040, 0.7, { grow: 4, spin: 1, strength: 0.7 });
          this.magic.add({ stamp: 'glow', x: h.x, y: this.g(h.x, h.y), z: h.y, to: [h.x, this.g(h.x, h.y) + 7, h.y], wide: 1.1, size: 1, color: 0xffc850, life: 0.7, lie: 'beam', strength: 0.7 });
          this.rise(h.x, h.y, 0xffe08a, 40);
          break;
        }
        case 'cardPicked':
          this.magic.floor('swirl', this.shown.x, this.shown.y, 2.4, 0xffc860, 0.7, { spin: 6, grow: 1 });
          this.rise(this.shown.x, this.shown.y, 0xffc860, 26);
          break;
        case 'echo':
          this.magic.face('glint', this.shown.x, 2.5, this.shown.y, 0.6, 0xd8a8ff, 0.5, { grow: 1.8, spin: 3 });
          break;
        case 'swapped': {
          const old = this.hero;
          this.hero = createHero(e.classId, 'caster', this.sim.loadout.look);
          this.heroGlow = applyWeaponGlow(this.hero, this.sim.loadout.weaponGlow);
          this.hero.root.position.copy(old.root.position);
          this.hero.root.rotation.copy(old.root.rotation);
          this.scene.remove(old.root);
          this.scene.add(this.hero.root);
          this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0x8fd14f, 1.4, 0.6);
          break;
        }
        default:
          break;
      }
    }
  }

  /**
   * Draws the hero where it is *now*, not where the last simulation step left
   * it. The simulation steps 20 times a second; between steps the hero moves on
   * with the keys held this very frame, through the same walls. When a step
   * lands somewhere slightly different the gap closes within a few frames.
   */
  private placeHero(alpha: number, dt: number, live: LiveMove | null): void {
    const sim = this.sim;
    const h = sim.hero;
    let x: number;
    let y: number;
    if (live && sim.status === 'running') {
      const world = sim.grid.world;
      const body: { x: number; y: number; z?: number } = world ? { x: h.x, y: h.y, z: Math.max(h.z, this.feet.z) } : { x: h.x, y: h.y };
      let secs = alpha * TICK_SECONDS;
      let vx = 0;
      let vy = 0;
      if (h.dead) {
        // Lies still.
      } else if (h.dashTicks > 0) {
        const v = sim.distances.dash / sim.distances.dashSeconds;
        vx = h.dashX * v;
        vy = h.dashY * v;
      } else if (h.charge) {
        vx = h.charge.stepX / TICK_SECONDS;
        vy = h.charge.stepY / TICK_SECONDS;
      } else if (h.rootTicks === 0 && h.swapTicks === 0) {
        const v = sim.heroSpeed() * sim.heroPace() * this.sprintNow(live);
        const spot = h.chase > 0 && live.x === 0 && live.y === 0 && !h.cast ? targetSpot(sim, h.target) : null;
        const far = spot ? Math.hypot(spot.x - h.x, spot.y - h.y) : 0;
        this.closing = !!spot && far - spot.r > sim.distances.melee * 0.72;
        if (this.closing) {
          // Walking up to the enemy on its own.
          vx = ((spot!.x - h.x) / far) * v;
          vy = ((spot!.y - h.y) / far) * v;
        } else {
        vx = live.x * v;
        vy = live.y * v;
        // The steps taken since the last tick; the next tick will take exactly the same ones.
        moveBody(sim.grid, body, live.aheadX * v, live.aheadY * v, HERO_RADIUS);
        secs = 0;
        }
      }
      if (secs > 0) moveBody(sim.grid, body, vx * secs, vy * secs, HERO_RADIUS);
      if (this.predicting) {
        // Where the picture would be if it just carried on; what's left over is the slip.
        const on: { x: number; y: number; z?: number } = world ? { x: this.shown.x, y: this.shown.y, z: this.feet.z } : { x: this.shown.x, y: this.shown.y };
        moveBody(sim.grid, on, vx * dt, vy * dt, HERO_RADIUS);
        this.slip.x = on.x - body.x;
        this.slip.y = on.y - body.y;
        const far = Math.hypot(this.slip.x, this.slip.y);
        // A jump that big is a blink, a respawn or stairs: go there at once.
        const k = far > 3 ? 0 : Math.exp(-dt * 12);
        this.slip.x *= k;
        this.slip.y *= k;
      }
      this.predicting = true;
      x = body.x + this.slip.x;
      y = body.y + this.slip.y;
    } else {
      this.predicting = false;
      this.slip.x = 0;
      this.slip.y = 0;
      x = this.prevHero.x + (h.x - this.prevHero.x) * alpha;
      y = this.prevHero.y + (h.y - this.prevHero.y) * alpha;
    }
    this.shown.x = x;
    this.shown.y = y;
  }

  /**
   * How high the feet are, worked out every picture with the same jump and the
   * same ground as the simulation, so a hop starts the moment you press.
   */
  private lift(alpha: number, dt: number, live: boolean): void {
    const h = this.sim.hero, w = this.sim.grid.world, f = this.feet;
    f.x = this.shown.x;
    f.y = this.shown.y;
    if (!w) { f.z = this.stand = this.g(f.x, f.y); return; }
    if (!live) {
      f.z = this.prevHero.z + (h.z - this.prevHero.z) * alpha;
      f.vz = h.vz;
      this.aloft = !h.grounded;
    } else {
      for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 0.025) this.aloft = !fall(w, f, Math.min(left, 0.025));
      // The simulation has the last word, but only when they really disagree.
      const off = Math.abs(h.z - f.z);
      this.apart = off > 0.6 && h.grounded !== this.aloft ? this.apart + dt : 0;
      if (off > 2.6 || this.apart > 0.16) { f.z = h.z; f.vz = h.vz; this.apart = 0; }
    }
    // Up and down steps the body glides; in the air it flies as it does.
    if (this.aloft) this.stand = Math.abs(this.stand - f.z) < 0.02 ? f.z : this.stand + (f.z - this.stand) * (1 - Math.exp(-dt * 40));
    else this.stand += (f.z - this.stand) * (1 - Math.exp(-dt * 20));
    if (Math.abs(this.stand - f.z) > 3) this.stand = f.z;
  }
  private feet = { x: 0, y: 0, z: 0, vz: 0 };
  /** Where the feet are drawn. */
  private stand = 0;
  private aloft = false;
  private apart = 0;
  private closing = false;
  private brittle = new Map<number, Handle[]>();
  private debris!: Debris;

  /** Sprinting right now? The same test the simulation makes. */
  private sprintNow(live: LiveMove | null): number {
    const h = this.sim.hero;
    const on = this.sim.wow && (live ? live.sprint && live.fwd > 0 && !h.winded && h.stamina > 0 && h.sprintLock === 0 && !h.cast && h.dashTicks === 0 : h.sprinting);
    return on ? STAMINA.sprintSpeed : 1;
  }

  /** Which way the body turns: along the run (sideways steps turn the hips), or at the target while acting. */
  private heroYaw(live: LiveMove | null, moving: boolean, acting: boolean): number {
    const h = this.sim.hero;
    if (!live) return Math.atan2(h.fx, h.fy);
    if (h.dashTicks > 0) return Math.atan2(h.dashX, h.dashY);
    if (h.charge) return Math.atan2(h.charge.stepX, h.charge.stepY);
    if (this.closing || (acting && !moving)) {
      const spot = targetSpot(this.sim, h.target);
      if (spot) return Math.atan2(spot.x - this.shown.x, spot.y - this.shown.y);
    }
    // The model looks along +z; heading 0 looks along −z.
    const base = live.heading + Math.PI;
    // Sculpted figures turn their hips instead, and keep their eyes ahead.
    if (!moving || live.side === 0 || this.hero.actor?.turnLegs) return base;
    const turn = live.fwd === 0 ? 1.25 : 0.7;
    return base - live.side * turn * (live.fwd < 0 ? -1 : 1);
  }

  /** The character maker: the hero, looking like this from now on. */
  wear(look: Look): void {
    const old = this.hero, h = this.sim.hero;
    this.hero = createHero(h.classId, h.form, look);
    this.heroGlow = applyWeaponGlow(this.hero, this.sim.loadout.weaponGlow);
    this.hero.root.position.copy(old.root.position);
    this.hero.root.rotation.copy(old.root.rotation);
    this.scene.remove(old.root);
    this.scene.add(this.hero.root);
    old.actor?.dispose();
    for (const m of old.materials) m.dispose();
  }
  /** How tall the hero stands, to the top of the head. */
  get heroTall(): number {
    return this.hero.actor?.height ?? 1.85;
  }

  addGuest(id: string, actor: Actor, x: number, y: number, yaw: number): void {
    actor.root.position.set(x, this.g(x, y), y);
    actor.root.rotation.y = yaw;
    actor.loop('idle');
    this.scene.add(actor.root);
    this.guests.set(id, { actor, x, y, yaw, look: null });
  }

  /** Hammer on iron, pick on stone. */
  strikeSparks(x: number, up: number, y: number): void {
    this.sparks.burst(x, this.g(x, y) + up, y, 0xffb040, 16, { speed: 3.2, up: 2.4, size: 0.12, life: 0.4, fall: 11 });
  }

  guest(id: string): Guest | undefined {
    return this.guests.get(id);
  }

  private renderGuests(dt: number): void {
    let i = 0;
    for (const g of this.guests.values()) {
      const r = g.actor.root, d = Math.hypot(r.position.x - this.camera.position.x, r.position.z - this.camera.position.z);
      r.visible = d < 90;
      if (!r.visible) continue;
      r.rotation.y = lerpAngle(r.rotation.y, g.look ?? g.yaw, 1 - Math.exp(-dt * 5));
      this.lightFigure(g.actor, g.x, g.y, ++i);
      g.actor.update(dt);
    }
  }

  /** Lamp light and floor glow on a figure, refreshed a few times a second. */
  private lightFigure(a: Actor, x: number, y: number, turn: number): void {
    if (!a.light || !this.probe) return;
    const seen = a.root.userData as { lit?: THREE.Color };
    if (!seen.lit || (this.frame + turn) % 9 === 0) {
      const c = this.probe(x, this.g(x, y) + 1.4, y).clone();
      // Bright spots are held back, so white cloth keeps its folds.
      c.multiplyScalar(0.62 / (0.62 + Math.max(c.r, c.g, c.b))).addScalar(0.13);
      seen.lit = c;
    }
    a.light.ambient.value.lerp(seen.lit, 0.12);
  }

  private hitSparks(id: number, amount: number): void {
    const m = this.sim.monsters[id];
    if (!m || !this.sim.wow) return;
    const big = Math.min(1.6, 0.7 + amount / m.maxHp * 3);
    const dx = m.x - this.shown.x, dy = m.y - this.shown.y, d = Math.hypot(dx, dy) || 1;
    const x = m.x - (dx / d) * 0.35, z = m.y - (dy / d) * 0.35, y = this.g(m.x, m.y) + Math.min(1.4, (this.monsters[id]?.model.height ?? 1.8) * 0.62);
    if (d < 6 && this.frame !== this.slashed) {
      this.slashed = this.frame;
      this.magic.add({ stamp: 'slash', x, y, z, size: 2.1 * big, color: 0xffe8c8, life: 0.17, lie: 'face', turn: Math.random() * 6.28, spin: -5, strength: 0.9 });
    }
    if (d < 6) this.sparks.burst(x, y, z, 0xffd9a0, Math.round(9 * big), { speed: 5 * big, size: 0.16, life: 0.3, fall: 9 });
    this.sparks.add({ x, y, z, color: 0xfff0d0, size: 0.9 * big, life: 0.1 });
  }

  /** Lights rising round someone: healing and blessings. */
  private rise(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      this.sparks.add({ x: x + Math.cos(a) * 0.55, y: this.g(x, y) + Math.random() * 0.9, z: y + Math.sin(a) * 0.55, vy: 1.2 + Math.random() * 1.4, color, size: 0.24, life: 0.6 + Math.random() * 0.5 });
    }
  }

  /** Power gathers at the hands while a spell is cast. */
  private castSparks(dt: number): void {
    const cast = this.sim.hero.cast;
    if (!cast || !this.sim.wow) return;
    this.castDebt += dt * 70;
    const s = this.sim.loadout.bar[cast.slot];
    const school = (s?.effects.find((f) => 'school' in f && !!f.school) as { school?: School } | undefined)?.school ?? 'arcane';
    const p = this.handAt;
    for (; this.castDebt > 1; this.castDebt--) {
      const a = Math.random() * 6.28, h = Math.random() * 2 - 1, r = 0.7;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      this.sparks.add({ x: p.x + x, y: p.y + h * 0.6, z: p.z + z, vx: -x * 2.6, vy: -h * 1.6, vz: -z * 2.6, color: SCHOOL_COLORS[school] ?? 0xffffff, size: 0.2, life: 0.32 });
    }
  }

  private trailBlade(a: Actor, dt: number): void {
    if (!a.light) return;
    this.hand ??= a.root.getObjectByName('hand_r') ?? null;
    if (!this.hand || !this.hero.root.getObjectById(this.hand.id)) this.hand = a.root.getObjectByName('hand_r') ?? null;
    if (!this.hand) return;
    this.hand.updateWorldMatrix(true, false);
    // The weapon runs out from the thumb side of the fist (the bone's own axis there is z).
    const e = this.hand.matrixWorld;
    this.swoosh.update(dt, new THREE.Vector3(0, 0.09, 0.35).applyMatrix4(e), new THREE.Vector3(0, 0.09, 1.0).applyMatrix4(e));
  }

  /** An ability key went down: start the swing or the spell right away if it will work. */
  anticipate(slot: number): void {
    const sim = this.sim;
    const h = sim.hero;
    const s = sim.loadout.bar[slot];
    const actor = this.hero.actor;
    if (!s || !actor || h.dead || h.cast || s.cast > 0 || (!s.offGcd && h.gcd > 0) || spellBlocked(sim, slot)) return;
    if (s.range !== 'self' && (!h.target || !spellInRange(sim, slot, h.target))) return;
    this.anticipated = { slot, until: this.time + 0.25 };
    this.playAbility(actor, s.id);
  }

  /** The next blow of the weapon starts before it lands, so that it lands when the enemy feels it. */
  private prepareSwing(alpha: number): void {
    const sim = this.sim, h = sim.hero, a = this.hero.actor;
    if (!a?.swing || !h.autoAttack || !h.target || h.cast || h.charge || h.dashTicks > 0 || h.sprinting || h.dead || this.time < this.swungUntil || a.busy()) return;
    const auto = sim.auto, timer = auto.dual && !auto.ranged ? Math.min(h.swingTimer, h.offTimer > 0 ? h.offTimer : 99) : h.swingTimer;
    const left = (timer - alpha) * TICK_SECONDS;
    if (left > (auto.ranged ? 0.42 : 0.34) || left < 0.02) return;
    const spot = targetSpot(sim, h.target);
    if (!spot || Math.hypot(spot.x - h.x, spot.y - h.y) - spot.r > (auto.ranged ? auto.range : sim.distances.melee) + 0.4) return;
    a.swing(left);
    this.faceTargetUntil = Math.max(this.faceTargetUntil, this.time + left + 0.3);
    this.swungUntil = this.time + left + 0.12;
    if (!auto.ranged) this.swoosh.start(left + 0.22);
  }

  private playAbility(actor: NonNullable<HeroModel['actor']>, id?: string): void {
    this.faceTargetUntil = this.time + 0.45;
    if (actor.act) {
      if (actor.style !== 'caster' && actor.style !== 'ranged') this.swoosh.start(0.42);
      actor.act(spellMove(id, actor.style).go, { hitIn: 0.17 });
      return;
    }
    if (actor.style !== 'caster' && actor.style !== 'ranged') this.swoosh.start(0.4);
    actor.once(actor.style === 'caster' ? 'cast' : actor.style === 'ranged' ? 'shoot' : 'special', { speed: 1.5 });
  }

  /** The enemy drawn under a point on the screen: its body, not the floor behind it. */
  pickTarget(clientX: number, clientY: number): TargetRef | null {
    const sim = this.sim;
    let best: TargetRef | null = null;
    let bestScore = 1;
    const test = (ref: TargetRef, x: number, y: number, height: number, radius: number) => {
      const foot = this.worldToScreen(x, 0, y);
      const head = this.worldToScreen(x, height, y);
      const side = this.worldToScreen(x, height / 2, y);
      if (foot.behind || head.behind) return;
      const tall = Math.max(18, Math.abs(foot.y - head.y));
      // Half the width: from the size on screen, never smaller than a fingertip.
      const half = Math.max(14, (tall / height) * (radius + 0.25));
      const dx = Math.abs(clientX - side.x) / half;
      const over = clientY < head.y ? (head.y - clientY) / 14 : clientY > foot.y ? (clientY - foot.y) / 14 : 0;
      const score = Math.max(dx, over);
      // Among overlapping bodies the nearest one is on top.
      const depth = Math.hypot(x - this.camera.position.x, y - this.camera.position.z) * 0.0005;
      if (score <= 1 && score * 0.2 + depth < bestScore) {
        bestScore = score * 0.2 + depth;
        best = ref;
      }
    };
    sim.monsters.forEach((m, i) => {
      if (m.mode === 'dead' || m.reserve) return;
      const v = this.monsters[i] as MonsterView;
      test({ kind: 'monster', id: m.id }, v.model.root.position.x, v.model.root.position.z, v.model.height * v.scale, sim.defs[m.type].radius);
    });
    for (const tr of sim.traps) if (targetableTrap(tr)) test({ kind: 'trap', id: tr.id }, tr.tx + 0.5, tr.ty + 0.5, 1.2, 0.5);
    return best;
  }

  render(alpha: number, dt: number, live: LiveMove | null = null): void {
    this.time += dt;
    this.subTick = alpha;
    this.keepPace(dt);
    this.frame++;
    const sim = this.sim;
    const t = this.time;
    const h = sim.hero;

    if (this.merchant && sim.merchant) {
      // Bobs and turns to watch the hero; waves after you've met.
      this.merchant.position.y = this.g(sim.merchant.x, sim.merchant.y) + Math.abs(Math.sin(t * (sim.merchant.met ? 6 : 2))) * 0.06;
      this.merchant.rotation.y = Math.atan2(h.x - sim.merchant.x, h.y - sim.merchant.y);
    }

    // Portcullis: drops fast when the gate shuts, rises when it opens.
    for (const bars of this.gateBars) {
      const want = sim.gateShut ? 0 : 3;
      if (sim.gateShut) bars.visible = true;
      bars.position.y += (want - bars.position.y) * Math.min(1, dt * (sim.gateShut ? 14 : 3));
      if (!sim.gateShut && bars.position.y > 2.9) bars.visible = false;
    }

    // Druid shapeshift: swap the model.
    if (h.form !== this.heroForm) {
      this.heroForm = h.form;
      const old = this.hero;
      this.hero = createHero(h.classId, h.form, sim.loadout.look);
      this.heroGlow = applyWeaponGlow(this.hero, sim.loadout.weaponGlow);
      this.hero.root.rotation.copy(old.root.rotation);
      this.scene.remove(old.root);
      this.scene.add(this.hero.root);
      this.spawnRing(h.x, h.y, 0x7dff6a, 1.2, 0.5);
    }
    this.renderAllies(t, dt);
    this.renderTarget(t);

    // Took the stairs (or fell)? Cut to the other floor.
    const floorNow = floorAt(sim.map, h.x).floor;
    if (floorNow !== this.floor) this.changeFloor(floorNow);

    // Hero.
    const hm = this.hero;
    this.placeHero(alpha, dt, live);
    const hx = this.shown.x;
    const hy = this.shown.y;
    this.lift(alpha, dt, !!live && sim.status === 'running');
    hm.root.position.set(hx, this.stand, hy);
    hm.actor?.air?.(this.aloft ? Math.max(-1, Math.min(1, this.feet.vz / 7)) : null);
    const free = !h.dead && h.rootTicks === 0 && h.swapTicks === 0;
    const moving = live ? free && (live.fwd !== 0 || live.side !== 0 || this.closing) : Math.abs(h.x - this.prevHero.x) + Math.abs(h.y - this.prevHero.y) > 0.01;
    const actor = hm.actor;
    if (actor) {
      const acting = !!h.cast || t < this.faceTargetUntil;
      hm.root.rotation.y = lerpAngle(hm.root.rotation.y, this.heroYaw(live, moving, acting), 1 - Math.exp(-dt * (live ? 26 : 18)));
      if (h.dead) {
        if (!this.heroDown) {
          this.heroDown = true;
          actor.once('death', { hold: true, speed: 1.3 });
        }
      } else {
        if (this.heroDown) {
          this.heroDown = false;
          actor.once('hit', { speed: 3 });
        }
        actor.setMoving(moving);
        const back = !!live && live.fwd < 0;
        actor.turnLegs?.(live && moving ? Math.atan2(-live.side * (back ? -1 : 1), Math.abs(live.fwd)) : 0);
        this.lightFigure(actor, hx, hy, 0);
        // Every other metre, a footfall.
        if (moving && sim.wow && h.dashTicks === 0 && !this.aloft) {
          this.walked += Math.hypot(hx - this.footAt.x, hy - this.footAt.y);
          if (this.walked > 2.05) {
            this.walked = 0;
            sfx.step(sim.castle.layout?.look ?? 'solkloster');
          }
        }
        this.footAt.x = hx;
        this.footAt.y = hy;
        const inFight = sim.monsters.some((m) => m.aware && m.mode !== 'dead' && Math.hypot(m.x - h.x, m.y - h.y) < (sim.wow ? 30 : 7));
        // On the run the legs run, whatever the arms are up to.
        if (moving && sim.wow && actor.act && h.whirlTicks === 0 && !h.cast) actor.loop('combat');
        if (h.whirlTicks > 0 && !(sim.wow && moving)) actor.loop('channel', 1.2);
        else if (h.cast && actor.act) actor.act(spellMove(sim.loadout.bar[h.cast.slot]?.id, actor.style).hold ?? 'gather', { loop: true });
        else if (h.cast) actor.loop('channel');
        else if (moving && sim.wow) actor.runAt(sim.heroSpeed() * sim.heroPace() * this.sprintNow(live) * (live && live.fwd < 0 ? -0.64 : 1));
        else if (moving) actor.loop('run', 1.15);
        else actor.loop(inFight ? 'combat' : 'idle');
      }
      this.prepareSwing(alpha);
      actor.update(dt);
      this.trailBlade(actor, dt);
    } else {
      hm.body.position.y = 0.55 + (moving ? Math.abs(Math.sin(t * 12)) * 0.05 : 0);
      if (h.whirlTicks > 0) {
        hm.root.rotation.y += dt * 22;
        hm.weaponPivot.rotation.set(0, Math.PI / 2, 0);
      } else {
        const targetYaw = Math.atan2(h.fx, h.fy);
        hm.root.rotation.y = lerpAngle(hm.root.rotation.y, targetYaw, Math.min(1, dt * 18));
        if (!sim.auto.ranged) {
          const swing = h.swingTicks > 0 ? 1 - (h.swingTicks - alpha) / ticks(0.2) : 1;
          hm.weaponPivot.rotation.y = h.swingTicks > 0 ? 1.1 - swing * 2.4 : 0.35;
          hm.weaponPivot.rotation.x = h.swingTicks > 0 ? 0.2 : -0.35;
        } else {
          const k = Math.min(1, (t - this.shotAt) / 0.15);
          const baseZ = h.classId === 'hunter' ? 0.32 : 0.05;
          hm.weaponPivot.position.z = baseZ - (1 - k) * 0.12;
        }
      }
    }
    const flashing = t < this.heroFlashUntil;
    for (const m of hm.materials) m.emissive.setHex(flashing ? (this.sim.wow ? 0x3a0a06 : 0x991a10) : h.rootTicks > 0 ? 0x333333 : h.slowTicks > 0 ? 0x1f3a10 : ((m.userData.baseEmissive as number | undefined) ?? 0x000000));
    hm.root.visible = true;
    if (h.dead) {
      if (!actor) {
        hm.root.rotation.z = Math.min(Math.PI / 2, hm.root.rotation.z + dt * 6);
        hm.root.visible = Math.floor(t * 10) % 2 === 0;
      }
    } else {
      hm.root.rotation.z = 0;
      if (h.invulnerableTicks > 4 && h.dashTicks === 0) hm.root.visible = Math.floor(t * 14) % 2 === 0;
    }

    this.heroGlow?.(t);
    this.party.render(alpha, dt, t, this.camera);
    if (this.guests.size > 0) this.renderGuests(dt);
    sim.monsters.forEach((m, i) => this.renderMonster(m, this.monsters[i] as MonsterView, i, alpha, dt));
    sim.traps.forEach((tr, i) => this.renderTrap(tr, this.traps[i] as TrapView, dt));
    this.renderProjectiles(alpha);
    this.renderSecrets(t, hx, hy);

    // Vault glow, and its chains while the final boss lives.
    const sealed = sim.sealed;
    this.vault.seal.visible = sealed;
    this.vault.light.color.setHex(sealed ? 0xff5a3a : 0xffc55a);
    this.vault.light.intensity = 5 + Math.sin(t * 3) * 1.2;
    this.vault.lid.rotation.x = sim.status === 'won' ? Math.max(-1.2, this.vault.lid.rotation.x - dt * 3) : 0;

    if (this.lods.length > 0 && this.frame % 12 === 1) updateLods(this.lods, hx, hy);
    this.updateEffects(t);
    this.castSparks(dt);
    this.magic.update(dt, this.camera);
    this.debris.update(dt);
    this.sparks.update(dt, this.camera, this.renderer.domElement.height);
    this.flash.intensity = t < this.flashUntil ? (this.flashUntil - t) * 40 : 0;

    // Camera follows smoothly; the sun follows so shadows stay sharp near the hero.
    this.rig.update(hx, hy, dt, false, this.stand);
    // Backed into a corner, the camera would end up inside the hero.
    if (sim.wow && this.camera.position.distanceTo(hm.root.position.clone().setY(hm.root.position.y + 1.5)) < 1.5) hm.root.visible = false;
    if (this.shake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 9);
    }
    this.cameraTarget.copy(this.rig.target);
    this.torchLights.update(this.cameraTarget, t);
    this.dust.update(this.cameraTarget, t);
    this.environment?.update(t);
    const gh = this.stand;
    this.ground.constant = -gh;
    this.heroLight.position.set(hx, gh + 2.8, hy + 0.6);
    this.sun.position.set(this.cameraTarget.x - 6, gh + 14, this.cameraTarget.z - 4);
    worldTime.value = this.time;
    heroAt.value.set(hx, gh + 1.4, hy);
    cutAway.value += ((this.rig.inWall ? 1 : 0) - cutAway.value) * (1 - Math.exp(-dt * 14));
    if (cutAway.value < 0.02) cutAway.value = 0;
    flicker.value = 1 + Math.sin(this.time * 9.1) * 0.025 + Math.sin(this.time * 14.7) * 0.02;
    this.sun.target.position.copy(this.cameraTarget);

    this.sky?.position.copy(this.camera.position);
    this.post.render();
  }

  private renderMonster(m: MonsterState, v: MonsterView, i: number, alpha: number, dt: number): void {
    const t = this.time;
    const def = this.sim.defs[m.type];
    const model = v.model;
    // Far away and at rest: every fourth picture is plenty.
    const far = this.sim.wow && !m.aware && m.mode !== 'dead' ? Math.hypot(m.x - this.shown.x, m.y - this.shown.y) : 0;
    v.owed = (v.owed ?? 0) + dt;
    if (far < 30 || (this.frame + i) % 4 === 0) {
      model.actor?.update(v.owed);
      v.owed = 0;
    }
    if (model.actor && model.root.visible) this.lightFigure(model.actor, model.root.position.x, model.root.position.z, i + 1);
    // The white flash of a blow must not follow it into the grave.
    if (m.mode === 'dead' && t >= v.flashUntil) for (const mt of model.materials) {
      mt.emissive.setHex((mt.userData.baseEmissive as number | undefined) ?? 0x000000);
      mt.emissiveIntensity = (mt.userData.baseEmissiveIntensity as number | undefined) ?? 1;
    }
    if (m.mode === 'dead' && model.actor) {
      // Fall, lie a moment, then sink into the floor.
      const since = v.diedAt >= 0 ? t - v.diedAt : 9;
      model.root.position.y = this.g(model.root.position.x, model.root.position.z) - Math.max(0, since - (this.sim.wow ? 9 : 1.6)) * 0.9;
      if (since > (this.sim.wow ? 10.5 : 2.8)) model.root.visible = false;
      v.hpBar.visible = false;
      v.zzz.visible = false;
      this.magic.drop(v.telegraph);
      this.magic.drop(v.warnCircle);
      v.telegraph = v.warnCircle = null;
      if (v.warnStrip) v.warnStrip.visible = false;
      return;
    }
    if (m.mode === 'dead') {
      const k = v.diedAt >= 0 ? Math.min(1, (t - v.diedAt) / 0.35) : 1;
      model.root.scale.setScalar(Math.max(0.001, (1 - k) * v.scale));
      model.root.position.y = this.g(model.root.position.x, model.root.position.z) + k * 0.3;
      if (k >= 1) model.root.visible = false;
      v.hpBar.visible = false;
      v.zzz.visible = false;
      this.magic.drop(v.telegraph);
      this.magic.drop(v.warnCircle);
      v.telegraph = v.warnCircle = null;
      if (v.warnStrip) v.warnStrip.visible = false;
      return;
    }
    const px = this.prevMonsters[i * 2] as number;
    const py = this.prevMonsters[i * 2 + 1] as number;
    const mx = px + (m.x - px) * alpha;
    const my = py + (m.y - py) * alpha;
    model.root.position.set(mx, this.g(mx, my), my);
    if (m.aware) model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(m.fx, m.fy), 1 - Math.exp(-dt * 11));

    const charging = m.mode === 'windup' || m.mode === 'fuse';
    const windupTime = 'windup' in def.behaviour ? def.behaviour.windup : 0.4;
    const windup = charging ? Math.min(1, (t - v.windupAt) / windupTime) : 0;
    if (model.actor) {
      const a = model.actor;
      const movingM = Math.abs(m.x - px) + Math.abs(m.y - py) > 0.004;
      a.setMoving(movingM);
      if (!a.busy() || movingM) {
        if (movingM && this.sim.wow) a.runAt(def.speed * (m.slowTicks > 0 ? 0.5 : 1), m.skin ? v.scale / (m.elite ? 1 : v.scale) : v.scale);
        else if (movingM) a.loop('run', Math.max(0.7, Math.min(1.4, def.speed / 3.6)));
        else if (m.asleep && !m.aware && a.base.startsWith('Skeleton')) a.loop('pose');
        else a.loop(m.aware ? 'combat' : 'idle');
      }
      // A little swell while winding up, on top of the clip.
      model.root.scale.setScalar(v.scale * (1 + windup * 0.08));
    } else {
      const bob = m.aware ? Math.abs(Math.sin(t * 14 + i)) * 0.06 : Math.sin(t * 2 + i) * 0.02;
      model.body.scale.set(1 + windup * 0.2, 1 - windup * 0.1 + bob, 1 + windup * 0.2);
    }

    const flash = t < v.flashUntil;
    for (const mt of model.materials) {
      const base = (mt.userData.baseEmissive as number | undefined) ?? 0x000000;
      mt.emissive.setHex(flash ? 0xffffff : windup > 0 ? 0x661100 : m.rootTicks > 0 ? (this.sim.wow ? 0x2a5a9a : 0x333333) : this.sim.wow && m.slowTicks > 0 ? 0x123a6a : m.enraged ? 0x4a0800 : base);
      mt.emissiveIntensity = flash ? 0.8 : windup > 0 ? windup : m.enraged ? 0.6 + Math.sin(t * 8) * 0.3 : ((mt.userData.baseEmissiveIntensity as number | undefined) ?? 1);
    }
    if (m.boss) this.renderBossWarning(m, v);

    // Per-type touches (the hand-built models only).
    switch (model.actor ? null : m.type) {
      case 'mimic': {
        const lid = model.extra as THREE.Object3D;
        const tongue = lid.userData.tongue as THREE.Object3D;
        const open = m.mode !== 'dormant';
        lid.rotation.x = open ? -0.5 - Math.abs(Math.sin(t * 9)) * 0.5 : 0;
        tongue.visible = open;
        break;
      }
      case 'bomb_beetle': {
        const spark = model.extra as THREE.Mesh;
        spark.visible = m.mode === 'fuse' ? Math.floor(t * 20) % 2 === 0 : Math.floor(t * 6) % 3 !== 0;
        break;
      }
      case 'shaman':
      case 'fire_imp':
        (model.extra as THREE.Object3D).scale.setScalar(1 + Math.sin(t * 6 + i) * 0.15);
        break;
      case 'troll':
      case 'troll_chieftain':
        (model.extra as THREE.Object3D).rotation.x = m.mode === 'windup' ? 0.9 - windup * 1.6 : 0.9;
        break;
      case 'fire_witch':
        (model.extra as THREE.Object3D).scale.setScalar(1 + Math.sin(t * 6 + i) * 0.15 + windup * 0.8);
        break;
      default:
        break;
    }

    // HP bar above wounded monsters.
    // Bosses get the big bar in the HUD instead.
    v.hpBar.visible = !this.sim.wow && m.hp < m.maxHp && !m.boss;
    if (v.hpBar.visible) {
      v.hpBar.position.set(mx, this.g(mx, my) + model.height * v.scale + 0.25, my);
      v.hpBar.quaternion.copy(this.camera.quaternion);
      v.hpFill.scale.x = Math.max(0.001, m.hp / m.maxHp);
    }

    v.zzz.visible = m.asleep && !m.aware;
    if (v.zzz.visible) v.zzz.position.set(mx + 0.25, this.g(mx, my) + model.height + 0.3 + Math.sin(t * 2 + i) * 0.08, my);

    // Those who lob fire show where it will land.
    if (def.behaviour.kind === 'lobber') {
      const show = m.mode === 'windup';
      if (show && !v.telegraph) v.telegraph = this.magic.floor('warn', m.aimX, m.aimY, def.behaviour.blastRadius, 0xff4a1a, Infinity, { pulse: 16, solid: 0.25 });
      if (show && v.telegraph) {
        v.telegraph.x = m.aimX;
        v.telegraph.z = m.aimY;
        v.telegraph.y = this.g(m.aimX, m.aimY) + 0.07;
      }
      if (!show && v.telegraph) {
        this.magic.drop(v.telegraph);
        v.telegraph = null;
      }
    }
  }

  private renderTrap(tr: TrapState, v: TrapView, dt: number): void {
    const t = this.time;
    const sim = this.sim;
    const model = v.model;
    if (tr.hidden && tr.mode !== 'gone') {
      // A hidden trap gives itself away only up close: a glint, then the whole thing.
      const d = Math.hypot(tr.tx + 0.5 - this.shown.x, tr.ty + 0.5 - this.shown.y);
      const seen = tr.mode !== 'armed' || d < 3.2;
      model.root.visible = seen;
      if (!seen) {
        if (d < 7 && Math.random() < dt * 2.2) this.sparks.add({ x: tr.tx + 0.2 + Math.random() * 0.6, y: this.g(tr.tx + 0.5, tr.ty + 0.5) + 0.12, z: tr.ty + 0.2 + Math.random() * 0.6, vy: 0.4, color: 0xffe2a0, size: 0.3, life: 0.5 });
        return;
      }
    }
    const b = TRAPS[tr.type].behaviour;
    if (tr.mode === 'gone') {
      const k = v.goneAt >= 0 ? Math.min(1, (t - v.goneAt) / 0.25) : 1;
      model.root.scale.setScalar(Math.max(0.001, 1 - k));
      if (k >= 1) model.root.visible = false;
      return;
    }
    switch (b.kind) {
      case 'spikes': {
        const period = ticks(b.upTime) + ticks(b.downTime);
        const up = (sim.tick + tr.phase) % period < ticks(b.upTime);
        const soon = !up && (sim.tick + 5 + tr.phase) % period < ticks(b.upTime);
        const target = up ? 0 : soon ? -0.32 : -0.5;
        const spikes = model.part as THREE.Object3D;
        spikes.position.y += (target - spikes.position.y) * Math.min(1, dt * (up ? 30 : 12));
        break;
      }
      case 'flamethrower': {
        const period = ticks(b.onTime) + ticks(b.offTime);
        const phase = (sim.tick + tr.phase) % period;
        const on = phase < ticks(b.onTime);
        const warming = !on && phase > period - ticks(0.4);
        const flame = model.part as THREE.Mesh;
        flame.visible = on || warming;
        const len = Math.max(0.3, tr.flameTiles.length);
        const flick = 1 + Math.sin(t * 40) * 0.08;
        flame.scale.set(warming ? 0.3 : flick, warming ? 0.6 : len + 0.2, warming ? 0.3 : flick);
        break;
      }
      case 'slime': {
        const bubbles = model.part as THREE.Object3D;
        bubbles.children.forEach((c, i) => (c.position.y = 0.04 + Math.abs(Math.sin(t * 2 + i * 1.3)) * 0.06));
        break;
      }
      case 'barricade': {
        const group = model.part as THREE.Object3D;
        group.position.x = t - v.hitAt < 0.15 ? Math.sin(t * 80) * 0.05 : 0;
        group.rotation.z = (1 - tr.hp / b.hp) * 0.25;
        break;
      }
      case 'wheel': {
        const holder = model.part as THREE.Object3D;
        const wheel = model.part2 as THREE.Object3D;
        const sign = tr.dirX + tr.dirY;
        holder.position.z = tr.wheelPos * sign;
        wheel.rotation.set(0, Math.PI / 2, -tr.wheelPos * 2 * sign);
        break;
      }
      case 'arrow': {
        const k = Math.min(1, (t - v.firedAt) / 0.2);
        (model.part as THREE.Object3D).position.z = -(1 - k) * 0.12;
        break;
      }
      case 'beartrap': {
        const closed = tr.mode === 'cooldown';
        for (const jaw of (model.part as THREE.Object3D).children) {
          const side = jaw.userData.side as number;
          const target = closed ? -side * 1.3 : 0;
          jaw.rotation.x += (target - jaw.rotation.x) * Math.min(1, dt * (closed ? 40 : 4));
        }
        break;
      }
      case 'trapdoor': {
        const open = tr.mode === 'cooldown';
        for (const leaf of (model.part as THREE.Object3D).children) {
          const side = leaf.userData.side as number;
          leaf.rotation.z += ((open ? side * 1.4 : 0) - leaf.rotation.z) * Math.min(1, dt * (open ? 25 : 3));
        }
        break;
      }
      case 'chest': {
        const lid = model.part as THREE.Object3D;
        const seal = model.part2 as THREE.Object3D;
        const open = tr.mode === 'open';
        lid.rotation.x += ((open ? -1.3 : 0) - lid.rotation.x) * Math.min(1, dt * 8);
        (lid.userData.coins as THREE.Object3D).visible = open;
        seal.visible = !open && sim.chestSealed(tr);
        break;
      }
      case 'barrel': {
        const fuse = tr.mode === 'fuse';
        (model.part2 as THREE.Object3D).visible = fuse && Math.floor(t * 20) % 2 === 0;
        (model.part as THREE.Object3D).position.x = fuse ? Math.sin(t * 60) * 0.03 : 0;
        break;
      }
    }
  }

  /** Pets, totems and summons: simple models that follow the simulation. */
  private renderAllies(t: number, dt: number): void {
    const alive = new Set<number>();
    for (const a of this.sim.allies) {
      alive.add(a.id);
      let v = this.allies.get(a.id);
      if (!v) {
        const helper = createHelper(a.def.look, a.def.school);
        const root = helper?.root ?? new THREE.Group();
        root.position.set(a.x, this.g(a.x, a.y), a.y);
        this.scene.add(root);
        v = { helper, root, swing: a.attackTimer };
        this.allies.set(a.id, v);
      }
      const obj = v.root;
      const dx = a.x - obj.position.x;
      const dz = a.y - obj.position.z;
      const k = 1 - Math.exp(-dt * 16);
      obj.position.x += dx * k;
      obj.position.z += dz * k;
      const far = Math.hypot(dx, dz);
      if (far > 0.02) obj.rotation.y = lerpAngle(obj.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12));
      const float = a.def.look === 'spirit' || a.def.look === 'elemental';
      obj.position.y = this.g(obj.position.x, obj.position.z) + (float ? 0.12 + Math.sin(t * 3 + a.id) * 0.07 : 0);
      const struck = a.attackTimer > v.swing + 2;
      v.swing = a.attackTimer;
      v.helper?.update(dt, far > 0.06 ? Math.min(9, a.def.speed) : 0, struck);
      if (v.helper?.light && this.probe && (this.frame + a.id) % 9 === 0) {
        const c = this.probe(obj.position.x, obj.position.y + 1, obj.position.z);
        v.helper.light.ambient.value.copy(c);
      }
    }
    for (const [id, v] of this.allies) {
      if (alive.has(id)) continue;
      this.magic.face('smoke', v.root.position.x, 0.8, v.root.position.z, 1.4, 0xc8d0e0, 0.6, { grow: 2.4, solid: 0.3 });
      this.scene.remove(v.root);
      v.helper?.dispose();
      this.allies.delete(id);
    }
    this.renderKnives();
  }

  /** The daggers that circle the hero: exactly where the simulation says they cut. */
  private renderKnives(): void {
    const h = this.sim.hero;
    const spots = h.dead ? [] : knives(h, this.sim.tick + this.subTick);
    while (this.blades.length < spots.length) {
      const b = createMissile('dagger') ?? new THREE.Group();
      this.scene.add(b);
      this.blades.push(b);
    }
    this.blades.forEach((b, i) => {
      const s = spots[i];
      b.visible = !!s;
      if (!s) return;
      const x = s.x - h.x + this.shown.x, z = s.y - h.y + this.shown.y, a = Math.atan2(s.y - h.y, s.x - h.x), way = s.r > 4 ? -1 : 1;
      b.position.set(x, this.g(x, z) + 1.05, z);
      // Point first round the ring.
      b.rotation.set(0, 0, 0);
      b.lookAt(x - Math.sin(a) * way, b.position.y, z + Math.cos(a) * way);
      b.rotateX(Math.PI / 2);
      if (this.frame % 2 === 0) this.magic.add({ stamp: 'glow', x, y: b.position.y, z, size: 0.55, grow: 0.2, color: 0xbcd4ff, life: 0.16, lie: 'face', strength: 0.5 });
    });
  }

  /** The sign under your target, and the circle you stand in while you cast. */
  private renderTarget(t: number): void {
    const h = this.sim.hero;
    const ref = h.target;
    const spot = targetSpot(this.sim, ref);
    if (!spot && this.targetMark) {
      this.magic.drop(this.targetMark);
      this.targetMark = null;
    }
    if (spot) {
      const seen = ref?.kind === 'monster' ? (this.monsters[ref.id] as MonsterView).model.root.position : null;
      const x = seen?.x ?? spot.x, z = seen?.z ?? spot.y;
      this.targetMark ??= this.magic.floor('select', x, z, 1, 0xff3a24, Infinity, { solid: 0.35 });
      const k = this.targetMark, size = (spot.r + 0.42) * 2.5;
      k.x = x;
      k.z = z;
      k.y = this.g(x, z) + 0.07;
      // Snaps down on a new target.
      k.size = k.size > size * 2.4 ? size * 2.2 : k.size + (size - k.size) * 0.2;
      k.turn = t * 0.7;
      k.strength = h.autoAttack ? 1.25 : 0.8;
    }
    const cast = h.dead ? null : h.cast;
    if (!cast) {
      this.magic.drop(this.castMark);
      this.magic.drop(this.handMark);
      this.castMark = this.handMark = null;
      return;
    }
    const s = this.sim.loadout.bar[cast.slot];
    const color = SCHOOL_COLORS[(s?.effects.find((f) => 'school' in f && !!f.school) as { school?: School } | undefined)?.school ?? 'arcane'];
    const p = this.hero.root.position, k = 1 - cast.ticks / Math.max(1, cast.total), yaw = this.hero.root.rotation.y;
    this.handAt.set(p.x + Math.sin(yaw) * 0.6, p.y + 1.25, p.z + Math.cos(yaw) * 0.6);
    this.castMark ??= this.magic.floor('rune', p.x, p.z, 1.5, color, Infinity);
    this.handMark ??= this.magic.add({ stamp: 'rays', x: 0, y: 0, z: 0, size: 1, color, life: Infinity, lie: 'face' });
    Object.assign(this.castMark, { x: p.x, y: this.g(p.x, p.z) + 0.06, z: p.z, size: 2.6 + k * 0.7, turn: t * 0.9, strength: 0.35 + k * 0.6, color });
    Object.assign(this.handMark, { x: this.handAt.x, y: this.handAt.y, z: this.handAt.z, size: 0.45 + k * 0.75 + Math.sin(t * 24) * 0.05, turn: t * 2.2, strength: 0.45 + k * 0.5, color });
  }

  private renderProjectiles(alpha: number): void {
    const alive = new Set<number>();
    for (const p of this.sim.projectiles) {
      alive.add(p.id);
      const spell = p.kind === 'bolt';
      const color = p.fromHero ? (SCHOOL_COLORS[(p.school ?? 'arcane') as School] ?? 0xd38aff) : p.kind === 'fireball' ? 0xff7a28 : spell ? (this.sim.castle.layout?.look === 'krypt' ? 0x6fffb8 : 0xffd070) : 0;
      let obj = this.projectiles.get(p.id);
      if (!obj) {
        obj = spell ? new THREE.Group() : (createMissile(p.kind) ?? createProjectile(p.kind));
        this.scene.add(obj);
        this.projectiles.set(p.id, obj);
        if (spell) this.orbs.set(p.id, [this.magic.add({ stamp: 'glow', x: 0, y: 0, z: 0, size: 1.15, color, life: Infinity, lie: 'face', strength: 0.8 }), this.magic.add({ stamp: 'swirl', x: 0, y: 0, z: 0, size: 0.8, color, life: Infinity, lie: 'face', spin: 11, strength: 1.1 }), this.magic.add({ stamp: 'glow', x: 0, y: 0, z: 0, size: 0.36, color: 0xffffff, life: Infinity, lie: 'face', strength: 1.2 })]);
      }
      const prev = this.prevProjectiles.get(p.id) ?? { x: p.x, y: p.y };
      const x = prev.x + (p.x - prev.x) * alpha;
      const y = prev.y + (p.y - prev.y) * alpha;
      // Fireballs arc down onto their target; arrows fly flat at chest height.
      const height = p.kind === 'fireball' ? 0.4 + Math.min(2.6, Math.hypot(p.tx - x, p.ty - y) * 0.4) : 0.8;
      obj.position.set(x, this.g(x, y) + (this.sim.wow ? height + 0.5 : height), y);
      obj.rotation.y = Math.atan2(p.vx, p.vy);
      if (p.kind === 'fireball') obj.children[0]?.rotateX(0.2);
      for (const m of this.orbs.get(p.id) ?? []) Object.assign(m, { x, y: obj.position.y, z: y });
      if (color) for (let q = 0; q < 2; q++) this.sparks.add({ x: x + (Math.random() - 0.5) * 0.15, y: obj.position.y + (Math.random() - 0.5) * 0.15, z: y + (Math.random() - 0.5) * 0.15, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 0.8, color, size: p.kind === 'fireball' ? 0.5 : 0.34, life: 0.32 });
      else if (this.frame % 2 === 0) this.magic.add({ stamp: 'glow', x: prev.x, y: obj.position.y, z: prev.y, to: [x, obj.position.y, y], wide: 0.07, size: 1, color: p.fromHero ? 0xffe8c0 : 0xffa080, life: 0.14, lie: 'beam', strength: 0.5 });
      if (p.kind === 'fireball' && this.frame % 3 === 0) this.magic.add({ stamp: 'flame', x, y: obj.position.y + 0.2, z: y, size: 1.1, grow: 0.5, color: 0xff7a28, life: 0.22, lie: 'stand' });
    }
    for (const [id, obj] of this.projectiles) {
      if (alive.has(id)) continue;
      this.scene.remove(obj);
      this.projectiles.delete(id);
      for (const m of this.orbs.get(id) ?? []) this.magic.drop(m);
      this.orbs.delete(id);
    }
    // Where each fireball will land.
    for (const p of this.sim.projectiles) {
      if (p.kind !== 'fireball' || this.landing.has(p.id)) continue;
      this.landing.set(p.id, this.magic.floor('warn', p.tx, p.ty, p.blastRadius, 0xff4a1a, Infinity, { pulse: 18, solid: 0.25 }));
    }
    for (const [id, m] of this.landing) {
      if (alive.has(id)) continue;
      this.magic.drop(m);
      this.landing.delete(id);
    }
  }

  /** Red warning on the floor while a boss winds up: a circle for blasts, a strip for charges. */
  private renderBossWarning(m: MonsterState, v: MonsterView): void {
    const b = this.sim.defs[m.type].behaviour;
    const p = b.kind === 'boss' && m.mode === 'windup' && m.pattern >= 0 ? b.patterns[m.pattern] : undefined;
    const mat = () => new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    if (!v.warnStrip) {
      v.warnStrip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat());
      v.warnStrip.rotation.x = -Math.PI / 2;
      this.scene.add(v.warnStrip);
    }
    const pulse = 0.25 + Math.abs(Math.sin(this.time * 12)) * 0.25;
    const circle = p && (p.kind === 'quake' || p.kind === 'slam');
    if (circle && !v.warnCircle) v.warnCircle = this.magic.floor('warn', m.x, m.y, p.radius, 0xff2a1a, Infinity, { solid: 0.35, pulse: 14 });
    if (circle && v.warnCircle) Object.assign(v.warnCircle, { x: m.x, z: m.y, y: this.g(m.x, m.y) + 0.08 });
    if (!circle && v.warnCircle) {
      this.magic.drop(v.warnCircle);
      v.warnCircle = null;
    }
    const strip = p && p.kind === 'charge';
    v.warnStrip.visible = !!strip;
    if (strip) {
      const width = this.sim.defs[m.type].radius * 2;
      v.warnStrip.position.set(m.x, this.g(m.x, m.y) + 0.07, m.y);
      v.warnStrip.scale.set(width, p.distance, 1);
      // The strip points along +y before the floor rotation; turn it towards the charge.
      v.warnStrip.rotation.set(-Math.PI / 2, 0, Math.atan2(-m.chargeX, -m.chargeY));
      (v.warnStrip.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
  }

  private spawnDust(x: number, y: number, radius: number): void {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.6, r = radius * (0.45 + Math.random() * 0.35);
      // Low and thin: it lies round the feet and never hides the fight.
      this.magic.add({ stamp: 'smoke', x: x + Math.cos(a) * r, y: this.g(x, y) + 0.12, z: y + Math.sin(a) * r, size: 0.4, grow: 1.05, color: 0x6a5a44, life: 0.35 + Math.random() * 0.2, lie: 'face', up: 0.25, turn: a, strength: 0.32, solid: 0.35 });
    }
  }

  // ----------------------------------------------------------- effects

  private addEffect(obj: THREE.Object3D, life: number, update: (k: number) => void): void {
    // Effects think in heights above the floor they start on.
    update(0);
    const lift = new THREE.Group();
    lift.position.y = this.g(obj.position.x, obj.position.z);
    lift.add(obj);
    this.scene.add(lift);
    this.effects.push({ obj: lift, born: this.time, life, update });
  }

  private updateEffects(t: number): void {
    this.effects = this.effects.filter((e) => {
      const k = (t - e.born) / e.life;
      if (k >= 1) {
        this.scene.remove(e.obj);
        return false;
      }
      e.update(k);
      return true;
    });
  }

  private spawnExplosion(x: number, y: number, radius: number, color = 0xff8a30): void {
    const M = this.magic, hot = color === 0xff8a30;
    M.face('burst', x, radius * 0.35 + 0.3, y, radius * 1.6, color, 0.26, { grow: radius * 2.7, turn: Math.random() * 6, strength: 1.5 });
    M.floor('shock', x, y, radius * 0.4, hot ? 0xffb060 : color, 0.42, { grow: radius * 2.5 });
    M.floor('cracks', x, y, radius * 0.8, color, 1.3, { turn: Math.random() * 6, strength: 0.6 });
    const n = Math.min(7, 3 + Math.round(radius));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random(), r = radius * 0.55 * Math.random();
      if (hot) M.add({ stamp: 'flame', x: x + Math.cos(a) * r, y: this.g(x, y) + 0.7, z: y + Math.sin(a) * r, size: 1.3 + radius * 0.35, grow: 0.7 + radius * 0.3, color, life: 0.35 + Math.random() * 0.3, lie: 'stand', up: 1.6, strength: 1.2 });
      M.add({ stamp: 'smoke', x: x + Math.cos(a) * r, y: this.g(x, y) + 0.8, z: y + Math.sin(a) * r, size: radius * 0.7, grow: radius * 1.3, color: 0x4a3c38, life: 0.8 + Math.random() * 0.5, lie: 'face', up: 1.1, solid: 0.55, strength: 0.6, turn: a });
    }
    const gy = this.g(x, y) + 0.5;
    this.sparks.burst(x, gy, y, color, 34, { speed: radius * 3.4, size: 0.4, life: 0.55, up: 2 });
    this.flash.color.setHex(color);
    this.flash.position.set(x, gy + 1, y);
    this.flashUntil = this.time + 0.2;
    this.shake = Math.max(this.shake, Math.max(0, 1 - Math.hypot(x - this.shown.x, y - this.shown.y) / 16) * 0.05);
  }

  /** A circle that fills up until something lands there. */
  private spawnWarning(x: number, y: number, radius: number, delay: number): void {
    this.magic.floor('warn', x, y, radius, 0xff5a2a, delay, { solid: 0.2, rise: 0.25, pulse: 14 });
    this.magic.floor('shock', x, y, radius * 1.5, 0xffb060, delay, { grow: radius * 0.4, rise: 0.4 });
  }

  private spawnRing(x: number, y: number, color: number, radius: number, life: number): void {
    this.magic.floor('shock', x, y, radius * 0.45, color, life, { grow: radius * 2.4, strength: 0.9 });
  }

  private spawnDebris(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.08), mat(0x8a5a2b));
      const a = i * 1.05;
      const vx = Math.cos(a) * 2;
      const vz = Math.sin(a) * 2;
      this.addEffect(piece, 0.6, (k) => {
        piece.position.set(x + vx * k, 0.5 + 2.5 * k - 5 * k * k, y + vz * k);
        piece.rotation.set(k * 8, k * 5, 0);
      });
    }
  }

  private spawnCoins(x: number, y: number, count: number): void {
    for (let i = 0; i < count + 2; i++) {
      const coin = createCoin();
      const a = (i / (count + 2)) * Math.PI * 2;
      const vx = Math.cos(a) * 1.2;
      const vz = Math.sin(a) * 1.2;
      coin.position.set(x, 0.4, y);
      this.addEffect(coin, 0.9, (k) => {
        if (k < 0.5) {
          const s = k * 0.9;
          coin.position.set(x + vx * s, 0.4 + 3 * s - 6 * s * s, y + vz * s);
        } else {
          // Fly to the hero: gold is collected automatically.
          const hp = this.hero.root.position;
          coin.position.lerp(new THREE.Vector3(hp.x, 0.8, hp.z), 0.25);
        }
        coin.rotation.y = k * 20;
      });
    }
  }

  /** A glowing stone on its way down to a marked spot. */
  private fallingStone(x: number, y: number, delay: number): void {
    const stone = createMissile('fireball');
    if (!stone) return;
    const fall = Math.min(0.55, delay * 0.8), wait = 1 - fall / delay;
    this.addEffect(stone, delay, (k) => {
      const f = Math.max(0, (k - wait) / (1 - wait));
      stone.visible = f > 0;
      stone.scale.setScalar(1.8);
      stone.position.set(x - 3 * (1 - f), 12 * (1 - f), y - 2 * (1 - f));
      stone.rotation.x = k * 14;
      if (f > 0) this.magic.add({ stamp: 'flame', x: stone.position.x, y: this.g(x, y) + stone.position.y + 0.7, z: stone.position.z, size: 2.2, grow: 0.8, color: 0xff7a28, life: 0.25, lie: 'stand' });
    });
  }

  private spawnGhost(): void {
    const ghost = this.hero.root.clone(true);
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0.45, depthWrite: false });
    ghost.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.material = ghostMat;
        o.castShadow = false;
      }
    });
    this.addEffect(ghost, 0.3, (k) => (ghostMat.opacity = 0.45 * (1 - k)));
  }

  // ------------------------------------------------------------- utils

  /** WASD / stick vector → world direction, following the camera's turn. */
  moveToWorld(mx: number, my: number): { x: number; y: number } {
    return this.rig.toWorld(mx, my);
  }


  /** Space went down: the picture jumps at once, the simulation on its next step. */
  jump(): void {
    const h = this.sim.hero;
    if (this.aloft || h.dead || h.rootTicks > 0 || h.charge || h.swapTicks > 0 || !this.sim.grid.world) return;
    this.feet.vz = JUMP * (h.run.sum.relics.vindfjaer ? 1.12 : 1) * (this.sim.wading() ? 0.85 : 1);
    this.aloft = true;
  }

  /** The camera rig (mode, turn, mouselook) for the controls. */
  get cameraControl(): CameraRig {
    return this.rig;
  }

  /** The last press became a camera drag, not a click. */
  wasCameraDrag(): boolean {
    return this.rig.wasDrag();
  }

  /** Screen point → world tile position on the floor, or null. */
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.ground, hit) ? { x: hit.x, y: hit.z } : null;
  }

  private rect: DOMRect | null = null;
  private rectAt = -1;

  /** World position → screen pixels, for floating numbers and picking. */
  /** Where the top of a monster is on the screen (for its nameplate). */
  headOf(id: number): { x: number; y: number; behind: boolean } | null {
    const v = this.monsters[id];
    if (!v || !v.model.root.visible) return null;
    const p = v.model.root.position;
    return this.worldToScreen(p.x, v.model.height * v.scale + 0.3, p.z);
  }

  worldToScreen(x: number, height: number, y: number): { x: number; y: number; behind: boolean } {
    const v = new THREE.Vector3(x, this.g(x, y) + height, y).project(this.camera);
    // Asking for the canvas's place on the page is slow: once a second is plenty.
    if (!this.rect || this.time - this.rectAt > 1) {
      this.rect = this.renderer.domElement.getBoundingClientRect();
      this.rectAt = this.time;
    }
    const rect = this.rect;
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, behind: v.z > 1 };
  }

  /**
   * Smooth beats sharp: if the pictures keep coming slower than about 52 a
   * second, draw a little coarser (at most two steps, down to 70 %).
   */
  private keepPace(dt: number): void {
    // A hiccup (loading, another tab) says nothing about the machine.
    if (dt > 0.1 || this.time < 3 || this.paceSteps >= 2) return;
    this.pace += (dt - this.pace) * 0.02;
    if (this.pace < 0.0192 || this.time - this.pacedAt < 3) return;
    this.paceSteps++;
    this.pacedAt = this.time;
    this.renderer.setPixelRatio(this.renderer.getPixelRatio() * 0.84);
    this.resize();
  }

  resize(): void {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull the camera back a little on narrow (portrait) screens.
    this.camera.fov = this.sim.wow ? (w < h ? 66 : 52) : w < h ? 58 : 42;
    this.rect = null;
    this.camera.updateProjectionMatrix();
    this.post?.setSize(w, h);
  }

  /** Frees GPU memory for this raid's scene (the WebGL context and shared geometries are kept). */
  dispose(): void {
    this.fadeEl?.remove();
    this.rig.dispose();
    this.post.dispose();
    this.sun.dispose();
    disposeTree(this.scene);
    this.scene.clear();
  }
}

function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/** Walls are this tall, and rooms have a ceiling at this height (metres). */
export const WALL_HEIGHT = 5;

/**
 * How far along from→to the camera can go before a wall, a pillar or the
 * ceiling is in the way (0–1). Marches through the tile grid.
 */
const ROCKY = new Set<string>(['skog', 'grotte', 'gruve', 'isen', 'slagg']);
function cameraClearance(sim: RaidSim, from: THREE.Vector3, to: THREE.Vector3, ceiling: ((x: number, z: number) => number) | null, ground: (x: number, y: number) => number): number {
  const { width, height, tiles } = sim.map;
  const len = from.distanceTo(to);
  const steps = Math.max(1, Math.ceil(len / 0.15));
  const relief = sim.grid.world?.relief;
  const wall = (x: number, z: number) => tiles[Math.floor(z) * width + Math.floor(x)] === Tile.Wall;
  // Sculpted rock bulges further out than built walls, at its foot most of all. Close to it you get less room, never none.
  let margin = ROCKY.has(sim.castle.layout?.look ?? '') ? 1.3 : 0.5;
  for (const d of [0.5, 0.9, 1.3, 1.8]) if (wall(from.x + d, from.z) || wall(from.x - d, from.z) || wall(from.x, from.z + d) || wall(from.x, from.z - d)) {
    margin = Math.min(margin, d * 0.5);
    break;
  }
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const x = from.x + (to.x - from.x) * f;
    const y = from.y + (to.y - from.y) * f;
    const z = from.z + (to.z - from.z) * f;
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    if (tx < 0 || tz < 0 || tx >= width || tz >= height) return (i - 1) / steps;
    const t = tiles[tz * width + tx];
    const solid = t === Tile.Wall || t === Tile.Pillar || (t === Tile.Secret && !secretOpenAt(sim, tz * width + tx));
    if (relief) {
      // The real walls: rock leans out over the way further up.
      const up = y - ground(x, z), keep = 0.3 + (relief.natural ? Math.max(0, up - 2.2) * 0.33 : 0.1);
      const near = i > 3 && relief.wallsAt(tx, tz).some((e) => toEdge(e, x, z) < keep);
      if (solid && t === Tile.Wall && !relief.wallsAt(tx, tz).length) return (i - 1) / steps;
      if (near || (ceiling && y > ceiling(x, z) - 0.4) || y < ground(x, z) + 0.25) return (i - 1) / steps;
      continue;
    }
    if (ceiling) {
      // In the halls the camera looks through pillars, and keeps half a metre off the walls.
      const m = margin * (y - ground(from.x, from.z) > 2.6 ? 0.45 : 1);
      const tight = i > 6 && (wall(x + m, z) || wall(x - m, z) || wall(x, z + m) || wall(x, z - m));
      if ((solid && t !== Tile.Pillar) || tight || y > ceiling(x, z) - 0.4 || y < ground(x, z) + 0.25) return (i - 1) / steps;
      continue;
    }
    if (solid && y < WALL_HEIGHT + 0.2) return (i - 1) / steps;
    if (!solid && y > WALL_HEIGHT - 0.35) return (i - 1) / steps;
  }
  return 1;
}

function secretOpenAt(sim: RaidSim, tile: number): boolean {
  return sim.secrets.some((d) => d.open && d.tiles.includes(tile));
}
