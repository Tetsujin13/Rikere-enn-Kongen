// Three.js view of a RaidSim. Reads simulation state, never changes it.
// World mapping: tile x → three x, tile y → three z, height → three y.

import * as THREE from 'three';
import { ELITE, HERO_RADIUS, MONSTERS, TRAPS } from '../core/content';
import { SCHOOL_COLORS, type School } from '../core/combat/types';
import { spellBlocked, spellInRange, targetableTrap, targetSpot } from '../core/sim/combat';
import { hasLineOfSight, moveBody } from '../core/sim/geometry';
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
import { flicker } from './world/kit';
import { nameTexture, Sparks, Swoosh } from './fx';
import { monsterName } from '../core/mobs';
import type { Actor } from './actors';
import { groundOf } from '../core/dungeon/height';
import { floorAt, Tile } from '../core/castleMap';
import type { SecretDoorView } from './stairs';
import { PartyViews } from './partyViews';
import { applyWeaponGlow } from './weaponGlow';
import {
  createCoin,
  createEliteRing,
  createAlly,
  createHero,
  createSpellOrb,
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
  telegraph: THREE.Mesh | null;
  /** Boss attack warning: a circle for blasts, a strip for charges. */
  warnCircle: THREE.Mesh | null;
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
  private landing = new Map<number, THREE.Mesh>();
  private vault: ReturnType<typeof createVault>;
  private merchant: THREE.Group | null = null;
  private prevHero = { x: 0, y: 0 };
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
  private allies = new Map<number, THREE.Group>();
  private targetRing: THREE.Mesh | null = null;
  private castGlow: THREE.Mesh | null = null;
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
  private secretOpenedAt: number[] = [];
  /** Average seconds per picture, and how many times the resolution was lowered for it. */
  private pace = 1 / 60;
  private pacedAt = 0;
  private paceSteps = 0;
  private sparks = new Sparks();
  private swoosh = new Swoosh();
  private probe: ((x: number, y: number, z: number) => THREE.Color) | null = null;
  private shake = 0;
  private frame = 0;
  private castDebt = 0;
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
    this.g = groundOf(sim.castle.layout, sim.map.width, sim.map.height) ?? (() => 0);
    this.ceiling = levelCeiling(level);
    this.probe = (level.userData.probe as typeof this.probe) ?? null;
    this.scene.add(level);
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
    this.scene.add(this.dust.points, this.sparks.points, this.swoosh.mesh);
    this.post = new PostFX(gl, this.scene, this.camera);

    this.hero = createHero(sim.hero.classId);
    this.heroGlow = applyWeaponGlow(this.hero, sim.loadout.weaponGlow);
    this.scene.add(this.hero.root);
    this.party = new PartyViews(this.scene, sim, names);

    for (const m of sim.monsters) this.monsters.push(this.createMonsterView(m));
    for (const t of sim.traps) {
      const model = createTrap(t.type);
      model.root.position.set(t.tx + 0.5, this.g(t.tx + 0.5, t.ty + 0.5), t.ty + 0.5);
      model.root.rotation.y = Math.atan2(t.dirX, t.dirY);
      if (t.type === 'hamster_wheel' && model.part2) model.part2.rotation.set(0, Math.PI / 2, 0);
      this.scene.add(model.root);
      this.traps.push({ model, hitAt: -1, firedAt: -1, goneAt: -1 });
    }

    this.vault = createVault();
    if (sim.merchant) {
      this.merchant = createMerchant();
      this.merchant.position.set(sim.merchant.x, 0, sim.merchant.y);
      this.scene.add(this.merchant);
    }
    this.vault.root.position.set(sim.map.vault.x, this.g(sim.map.vault.x, sim.map.vault.y), sim.map.vault.y);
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
    this.rig.collider = (from, to) => cameraClearance(sim, from, to, this.ceiling, this.g);
    this.rig.update(sim.hero.x, sim.hero.y, 0, true, this.g(sim.hero.x, sim.hero.y));
    const fog = this.scene.fog as THREE.Fog;
    this.mood = { fog: fog.color.getHex(), near: fog.near, far: fog.far, bg: (this.scene.background as THREE.Color).getHex(), hemi: this.hemi.intensity, sun: this.sun.intensity };
    this.floor = floorAt(sim.map, sim.hero.x).floor;
    this.applyMood(this.floor);
    this.resize();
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
    if (this.sim.wow) {
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.28), new THREE.MeshBasicMaterial({ map: nameTexture(monsterName(m, MONSTERS), m.boss ? '#ffb347' : m.elite ? '#ffd36a' : '#ff9a86'), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      label.position.y = 0.2;
      hpBar.add(label);
      for (const c of [bg, hpFill]) (c.material as THREE.MeshBasicMaterial).fog = false;
    }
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
          if (a && !a.busy() && !this.sim.hero.cast && e.amount >= this.sim.hero.maxHp * 0.08) a.once('hit', { speed: 1.8 });
          break;
        }
        case 'swing':
          this.faceTargetUntil = Math.max(this.faceTargetUntil, t + 0.35);
          // An ability already plays its own swing.
          if (!this.sim.wow || !this.hero.actor?.busy()) {
            this.hero.actor?.once('attack', { speed: 1.5 });
            this.swoosh.start(0.32);
          }
          break;
        case 'castDone':
          this.faceTargetUntil = t + 0.45;
          this.hero.actor?.once('cast', { speed: 1.6 });
          break;
        case 'won':
          this.hero.actor?.once('cheer', { hold: true });
          break;
        case 'monsterHit': {
          const v = this.monsters[e.id] as MonsterView;
          v.flashUntil = t + 0.12;
          this.hitSparks(e.id, e.amount);
          const a = v.model.actor;
          if (a && !a.busy() && this.sim.monsters[e.id]?.mode !== 'dead' && !this.sim.monsters[e.id]?.boss) a.once('hit', { speed: 1.8 });
          break;
        }
        case 'monsterWindup': {
          const v = this.monsters[e.id] as MonsterView;
          v.windupAt = t;
          const m = this.sim.monsters[e.id];
          const def = m ? this.sim.defs[m.type] : null;
          const windup = def && 'windup' in def.behaviour ? def.behaviour.windup : 0.4;
          // The swing lands as the wind-up ends: the clip's hit is about halfway through.
          v.model.actor?.once(v.model.actor.style === 'caster' ? 'cast' : v.model.actor.style === 'ranged' ? 'shoot' : 'attack', { duration: windup / 0.5 });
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
            if (a && (!this.sim.wow || !a.busy())) a.once(a.style === 'caster' ? 'cast' : a.style === 'ranged' ? 'shoot' : 'attack', { speed: 1.6 });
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
          this.spawnGhost();
          this.hero.actor?.once('dodge', { speed: 1.7 });
          break;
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
              this.sparks.add({ x: e.x + Math.cos(a) * r, y: gy + 0.15, z: e.y + Math.sin(a) * r, vx: Math.cos(a) * 2, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * 2, color: 0x9a8468, size: 0.9, life: 0.8, drag: 2, fall: 1, smoke: true });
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
        case 'nova':
          this.spawnRing(e.x, e.y, e.frost ? 0x9fe0ff : 0xffd08a, e.radius, 0.45);
          this.sparks.burst(e.x, this.g(e.x, e.y) + 0.5, e.y, e.frost ? 0x8fd8ff : 0xffb060, 60, { speed: e.radius * 2.4, flat: true, size: 0.34, life: 0.5, fall: 1, up: 1 });
          if (!e.frost) this.spawnDust(e.x, e.y, e.radius);
          break;
        case 'heroBlink':
          this.spawnRing(e.fromX, e.fromY, 0xb58aff, 1.0, 0.4);
          this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xb58aff, 1.0, 0.4);
          this.prevHero.x = this.sim.hero.x;
          this.prevHero.y = this.sim.hero.y;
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
          if (actor && !this.sim.hero.cast && !early) this.playAbility(actor);
          this.faceTargetUntil = t + 0.45;
          if (a?.effects.some((f) => f.k === 'charge')) this.spawnGhost();
          if (a?.effects.some((f) => f.k === 'buff' || f.k === 'absorb')) this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xff8a3a, 1.1, 0.5);
          break;
        }
        case 'spellHit': {
          const spot = targetSpot(this.sim, { kind: e.trap ? 'trap' : 'monster', id: e.id });
          if (spot && e.school !== 'physical') {
            const c = SCHOOL_COLORS[e.school as School] ?? 0xffffff;
            this.spawnRing(spot.x, spot.y, c, 0.6, 0.25);
            this.sparks.burst(spot.x, this.g(spot.x, spot.y) + 1.1, spot.y, c, 22, { speed: 5, size: 0.3, life: 0.4 });
            this.sparks.add({ x: spot.x, y: this.g(spot.x, spot.y) + 1.1, z: spot.y, color: c, size: 2.2, life: 0.18 });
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
          break;
        case 'swapped': {
          const old = this.hero;
          this.hero = createHero(e.classId);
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
      const body = { x: h.x, y: h.y };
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
        const v = sim.heroSpeed() * (h.slowTicks > 0 ? 0.5 : 1);
        vx = live.x * v;
        vy = live.y * v;
        // The steps taken since the last tick; the next tick will take exactly the same ones.
        moveBody(sim.grid, body, live.aheadX * v, live.aheadY * v, HERO_RADIUS);
        secs = 0;
      }
      if (secs > 0) moveBody(sim.grid, body, vx * secs, vy * secs, HERO_RADIUS);
      if (this.predicting) {
        // Where the picture would be if it just carried on; what's left over is the slip.
        const on = { x: this.shown.x, y: this.shown.y };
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

  /** Which way the body turns: along the run (sideways steps turn the hips), or at the target while acting. */
  private heroYaw(live: LiveMove | null, moving: boolean, acting: boolean): number {
    const h = this.sim.hero;
    if (!live) return Math.atan2(h.fx, h.fy);
    if (h.dashTicks > 0) return Math.atan2(h.dashX, h.dashY);
    if (h.charge) return Math.atan2(h.charge.stepX, h.charge.stepY);
    if (acting && !moving) {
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
    const p = this.castGlow!.position;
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
    this.playAbility(actor);
  }

  private playAbility(actor: NonNullable<HeroModel['actor']>): void {
    this.faceTargetUntil = this.time + 0.45;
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
    this.keepPace(dt);
    this.frame++;
    const sim = this.sim;
    const t = this.time;
    const h = sim.hero;

    if (this.merchant && sim.merchant) {
      // Bobs and turns to watch the hero; waves after you've met.
      this.merchant.position.y = Math.abs(Math.sin(t * (sim.merchant.met ? 6 : 2))) * 0.06;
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
      this.hero = createHero(h.classId, h.form);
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
    // Space: a little hop, just for show.
    const jt = t - this.jumpAt;
    hm.root.position.set(hx, jt < 0.5 ? Math.sin((jt / 0.5) * Math.PI) * (sim.wow ? 0.9 : 0.55) + this.g(hx, hy) : this.g(hx, hy), hy);
    const free = !h.dead && h.rootTicks === 0 && h.swapTicks === 0;
    const moving = live ? free && (live.fwd !== 0 || live.side !== 0) : Math.abs(h.x - this.prevHero.x) + Math.abs(h.y - this.prevHero.y) > 0.01;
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
        actor.setMoving(moving && !h.cast);
        const back = !!live && live.fwd < 0;
        actor.turnLegs?.(live && moving ? Math.atan2(-live.side * (back ? -1 : 1), Math.abs(live.fwd)) : 0);
        this.lightFigure(actor, hx, hy, 0);
        const inFight = sim.monsters.some((m) => m.aware && m.mode !== 'dead' && Math.hypot(m.x - h.x, m.y - h.y) < (sim.wow ? 30 : 7));
        if (h.whirlTicks > 0 && !(sim.wow && moving)) actor.loop('channel', 1.2);
        else if (h.cast) actor.loop('channel');
        else if (moving && sim.wow) actor.runAt(sim.heroSpeed() * (h.slowTicks > 0 ? 0.5 : 1) * (live && live.fwd < 0 ? -0.64 : 1));
        else if (moving) actor.loop('run', 1.15);
        else actor.loop(inFight ? 'combat' : 'idle');
      }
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

    this.updateEffects(t);
    this.castSparks(dt);
    this.sparks.update(dt, this.camera, this.renderer.domElement.height);
    this.flash.intensity = t < this.flashUntil ? (this.flashUntil - t) * 40 : 0;

    // Camera follows smoothly; the sun follows so shadows stay sharp near the hero.
    this.rig.update(hx, hy, dt, false, this.g(hx, hy));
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
    const gh = this.g(hx, hy);
    this.ground.constant = -gh;
    this.heroLight.position.set(hx, gh + 2.8, hy + 0.6);
    this.sun.position.set(this.cameraTarget.x - 6, gh + 14, this.cameraTarget.z - 4);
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
    if (m.mode === 'dead' && model.actor) {
      // Fall, lie a moment, then sink into the floor.
      const since = v.diedAt >= 0 ? t - v.diedAt : 9;
      model.root.position.y = this.g(model.root.position.x, model.root.position.z) - Math.max(0, since - (this.sim.wow ? 9 : 1.6)) * 0.9;
      if (since > (this.sim.wow ? 10.5 : 2.8)) model.root.visible = false;
      v.hpBar.visible = false;
      v.zzz.visible = false;
      if (v.telegraph) v.telegraph.visible = false;
      if (v.warnCircle) v.warnCircle.visible = false;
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
      if (v.telegraph) v.telegraph.visible = false;
      if (v.warnCircle) v.warnCircle.visible = false;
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
    const near = Math.hypot(m.x - this.shown.x, m.y - this.shown.y);
    v.hpBar.visible = this.sim.wow ? m.mode !== 'dormant' && near < (m.aware ? 45 : 26) && hasLineOfSight(this.sim.grid, this.shown.x, this.shown.y, m.x, m.y) : m.hp < m.maxHp && !m.boss;
    if (v.hpBar.visible) {
      // Plates keep nearly the same size on the screen, and stand out when it's your target.
      const mine = this.sim.hero.target?.kind === 'monster' && this.sim.hero.target.id === m.id;
      if (this.sim.wow) v.hpBar.scale.setScalar(Math.max(0.8, Math.min(2.6, this.camera.position.distanceTo(v.hpBar.position) * 0.075)) * (mine ? 1.35 : m.aware ? 1.05 : 0.9));
      v.hpBar.position.set(mx, this.g(mx, my) + model.height * v.scale + 0.25, my);
      v.hpBar.quaternion.copy(this.camera.quaternion);
      v.hpFill.scale.x = Math.max(0.001, m.hp / m.maxHp);
    }

    v.zzz.visible = m.asleep && !m.aware;
    if (v.zzz.visible) v.zzz.position.set(mx + 0.25, this.g(mx, my) + model.height + 0.3 + Math.sin(t * 2 + i) * 0.08, my);

    // Fire imps show where their fireball will land.
    if (def.behaviour.kind === 'lobber') {
      if (!v.telegraph) {
        v.telegraph = new THREE.Mesh(
          new THREE.RingGeometry(def.behaviour.blastRadius * 0.85, def.behaviour.blastRadius, 32),
          new THREE.MeshBasicMaterial({ color: 0xff4a1a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
        );
        v.telegraph.rotation.x = -Math.PI / 2;
        this.scene.add(v.telegraph);
      }
      const show = m.mode === 'windup';
      v.telegraph.visible = show;
      if (show) {
        v.telegraph.position.set(m.aimX, this.g(m.aimX, m.aimY) + 0.06, m.aimY);
        (v.telegraph.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.abs(Math.sin(t * 10)) * 0.4;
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
      let obj = this.allies.get(a.id);
      if (!obj) {
        obj = createAlly(a.def.look);
        obj.position.set(a.x, this.g(a.x, a.y), a.y);
        this.scene.add(obj);
        this.allies.set(a.id, obj);
      }
      const dx = a.x - obj.position.x;
      const dz = a.y - obj.position.z;
      const k = 1 - Math.exp(-dt * 16);
      obj.position.x += dx * k;
      obj.position.z += dz * k;
      if (Math.abs(dx) + Math.abs(dz) > 0.003) obj.rotation.y = Math.atan2(dx, dz);
      if (this.sim.wow) obj.position.y = this.g(obj.position.x, obj.position.z);
      if (a.def.look === 'spirit' || a.def.look === 'elemental') obj.position.y = this.g(obj.position.x, obj.position.z) + 0.15 + Math.sin(t * 3 + a.id) * 0.08;
    }
    for (const [id, obj] of this.allies) {
      if (alive.has(id)) continue;
      this.scene.remove(obj);
      this.allies.delete(id);
    }
  }

  /** A ring under the selected target (red = enemy), and a glow while casting. */
  private renderTarget(t: number): void {
    const h = this.sim.hero;
    const spot = targetSpot(this.sim, h.target);
    if (!this.targetRing) {
      this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      this.targetRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.targetRing);
    }
    this.targetRing.visible = !!spot;
    if (spot) {
      const r = spot.r + 0.25;
      this.targetRing.scale.set(r, r, r);
      this.targetRing.position.set(spot.x, this.g(spot.x, spot.y) + 0.06, spot.y);
      this.targetRing.rotation.z = t * 0.8;
      (this.targetRing.material as THREE.MeshBasicMaterial).opacity = h.autoAttack ? 0.85 : 0.5;
    }
    if (!this.castGlow) {
      this.castGlow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
      this.scene.add(this.castGlow);
    }
    const cast = h.cast;
    this.castGlow.visible = !!cast && !h.dead;
    if (cast) {
      const s = this.sim.loadout.bar[cast.slot];
      const school = (s?.effects.find((f) => 'school' in f && !!f.school) as { school?: School } | undefined)?.school ?? 'arcane';
      (this.castGlow.material as THREE.MeshBasicMaterial).color.setHex(SCHOOL_COLORS[school]);
      const k = 1 - cast.ticks / Math.max(1, cast.total);
      const sc = 0.6 + k * 0.9 + Math.sin(t * 20) * 0.08;
      this.castGlow.scale.set(sc, sc, sc);
      this.castGlow.position.set(this.hero.root.position.x + h.fx * 0.45, this.hero.root.position.y + 1.2, this.hero.root.position.z + h.fy * 0.45);
    }
  }

  private renderProjectiles(alpha: number): void {
    const alive = new Set<number>();
    for (const p of this.sim.projectiles) {
      alive.add(p.id);
      let obj = this.projectiles.get(p.id);
      if (!obj) {
        const own = p.fromHero && p.kind === 'bolt';
        obj = own ? createSpellOrb(SCHOOL_COLORS[(p.school ?? 'arcane') as School] ?? 0xd38aff) : createProjectile(p.kind);
        obj.userData.trail = own ? (SCHOOL_COLORS[(p.school ?? 'arcane') as School] ?? 0xd38aff) : p.kind === 'fireball' ? 0xff7a28 : p.kind === 'bolt' ? (this.sim.castle.layout?.look === 'krypt' ? 0x6fffb8 : 0xffd070) : 0;
        this.scene.add(obj);
        this.projectiles.set(p.id, obj);
      }
      const prev = this.prevProjectiles.get(p.id) ?? { x: p.x, y: p.y };
      const x = prev.x + (p.x - prev.x) * alpha;
      const y = prev.y + (p.y - prev.y) * alpha;
      // Fireballs arc down onto their target; arrows fly flat at chest height.
      const height = p.kind === 'fireball' ? 0.4 + Math.min(1.8, Math.hypot(p.tx - x, p.ty - y) * 0.4) : 0.8;
      obj.position.set(x, this.g(x, y) + (this.sim.wow ? height + 0.5 : height), y);
      obj.rotation.y = Math.atan2(p.vx, p.vy);
      const trail = obj.userData.trail as number;
      if (trail && this.sim.wow) for (let q = 0; q < 2; q++) this.sparks.add({ x: x + (Math.random() - 0.5) * 0.15, y: obj.position.y + (Math.random() - 0.5) * 0.15, z: y + (Math.random() - 0.5) * 0.15, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.5) * 0.8, vz: (Math.random() - 0.5) * 0.8, color: trail, size: p.kind === 'fireball' ? 0.5 : 0.34, life: 0.32 });
    }
    for (const [id, obj] of this.projectiles) {
      if (!alive.has(id)) {
        this.scene.remove(obj);
        this.projectiles.delete(id);
      }
    }
    // A pulsing circle where each fireball will land.
    for (const p of this.sim.projectiles) {
      if (p.kind !== 'fireball') continue;
      let ring = this.landing.get(p.id);
      if (!ring) {
        ring = new THREE.Mesh(
          new THREE.RingGeometry(p.blastRadius * 0.85, p.blastRadius, 32),
          new THREE.MeshBasicMaterial({ color: 0xff4a1a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.tx, this.g(p.tx, p.ty) + 0.06, p.ty);
        this.scene.add(ring);
        this.landing.set(p.id, ring);
      }
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.abs(Math.sin(this.time * 10)) * 0.4;
    }
    for (const [id, ring] of this.landing) {
      if (!alive.has(id)) {
        this.scene.remove(ring);
        ring.geometry.dispose();
        this.landing.delete(id);
      }
    }
  }

  /** Red warning on the floor while a boss winds up: a circle for blasts, a strip for charges. */
  private renderBossWarning(m: MonsterState, v: MonsterView): void {
    const b = this.sim.defs[m.type].behaviour;
    const p = b.kind === 'boss' && m.mode === 'windup' && m.pattern >= 0 ? b.patterns[m.pattern] : undefined;
    const mat = () => new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    if (!v.warnCircle) {
      v.warnCircle = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat());
      v.warnCircle.rotation.x = -Math.PI / 2;
      this.scene.add(v.warnCircle);
    }
    if (!v.warnStrip) {
      v.warnStrip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat());
      v.warnStrip.rotation.x = -Math.PI / 2;
      this.scene.add(v.warnStrip);
    }
    const pulse = 0.25 + Math.abs(Math.sin(this.time * 12)) * 0.25;
    const circle = p && (p.kind === 'quake' || p.kind === 'slam');
    v.warnCircle.visible = !!circle;
    if (circle) {
      v.warnCircle.position.set(m.x, this.g(m.x, m.y) + 0.07, m.y);
      v.warnCircle.scale.setScalar(p.radius);
      (v.warnCircle.material as THREE.MeshBasicMaterial).opacity = pulse;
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
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xc9b38a, transparent: true, opacity: 0.6, depthWrite: false }));
      const a = (i / 8) * Math.PI * 2;
      this.addEffect(puff, 0.5, (k) => {
        puff.position.set(x + Math.cos(a) * radius * k, 0.2 + k * 0.4, y + Math.sin(a) * radius * k);
        puff.scale.setScalar(1 + k * 2);
        (puff.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
      });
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

  private spawnExplosion(x: number, y: number, radius: number): void {
    const material = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, depthWrite: false });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
    ball.position.set(x, 0.4, y);
    this.addEffect(ball, 0.45, (k) => {
      ball.scale.setScalar(radius * (0.3 + k * 0.9));
      material.opacity = 0.85 * (1 - k);
      material.color.setHSL(0.09 - k * 0.07, 1, 0.6 - k * 0.3);
    });
    this.spawnRing(x, y, 0xffc070, radius, 0.4);
    const gy = this.g(x, y) + 0.5;
    this.sparks.burst(x, gy, y, 0xff8a30, 46, { speed: radius * 3.4, size: 0.5, life: 0.55, up: 2 });
    this.sparks.burst(x, gy, y, 0x4a3c38, 12, { speed: radius * 1.2, size: 1.1, life: 1.1, fall: -0.6, smoke: true });
    this.flash.position.set(x, this.g(x, y) + 1.5, y);
    this.flashUntil = this.time + 0.2;
  }

  /** A red circle that fills up until something lands there. */
  private spawnWarning(x: number, y: number, radius: number, delay: number): void {
    const material = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.35, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), material);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.05, y);
    disc.scale.setScalar(radius);
    this.addEffect(disc, delay, (k) => {
      material.opacity = 0.2 + 0.4 * k;
    });
    this.spawnRing(x, y, 0xff5a2a, radius * 1.25, delay);
  }

  private spawnRing(x: number, y: number, color: number, radius: number, life: number): void {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.05, y);
    this.addEffect(ring, life, (k) => {
      ring.scale.setScalar(radius * (0.4 + k * 0.8));
      material.opacity = 0.8 * (1 - k);
    });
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

  private jumpAt = -9;

  /** Space: the hero hops (only the picture; the simulation has no jumping). */
  jump(): void {
    if (this.time - this.jumpAt > 0.55 && !this.sim.hero.dead) this.jumpAt = this.time;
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
function cameraClearance(sim: RaidSim, from: THREE.Vector3, to: THREE.Vector3, ceiling: ((x: number, z: number) => number) | null, ground: (x: number, y: number) => number): number {
  const { width, height, tiles } = sim.map;
  const len = from.distanceTo(to);
  const steps = Math.max(1, Math.ceil(len / 0.15));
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
    if (ceiling) {
      if (solid || y > ceiling(x, z) - 0.4 || y < ground(x, z) + 0.25) return (i - 1) / steps;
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
