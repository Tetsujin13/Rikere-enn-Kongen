// Three.js view of a RaidSim. Reads simulation state, never changes it.
// World mapping: tile x → three x, tile y → three z, height → three y.

import * as THREE from 'three';
import { ELITE, MONSTERS, TRAPS } from '../core/content';
import { SCHOOL_COLORS, type School } from '../core/combat/types';
import { targetSpot } from '../core/sim/combat';
import { ticks } from '../core/rules';
import type { MonsterState, RaidSim, SimEvent, TrapState } from '../core/sim/raidSim';
import { assets } from './assets';
import { CameraRig } from './cameraRig';
import { disposeTree } from './dispose';
import { Dust, PostFX } from './post';
import { buildEnvironment, skyDome, type Environment } from './environment';
import { buildLevel, levelSecretDoors, TorchLights } from './level';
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

    const level = buildLevel(sim.map);
    this.scene.add(level);
    this.secretViews = levelSecretDoors(level);
    this.secretOpenedAt = this.secretViews.map(() => -1);
    if (assets.ready) {
      // The castle floats on rocks over the clouds at dusk.
      this.environment = buildEnvironment(sim.map);
      this.sky = skyDome();
      this.scene.add(this.environment.group, this.sky);
    }
    this.torchLights = new TorchLights(this.scene, 10, 8, 10);
    this.torchLights.setLevel(level);
    // Torchlight's trick: a warm light that walks with the hero.
    this.heroLight = new THREE.PointLight(0xffd3a0, 5, 11, 1.3);
    this.scene.add(this.heroLight);
    this.scene.add(this.dust.points);
    this.post = new PostFX(gl, this.scene, this.camera);

    this.hero = createHero(sim.hero.classId);
    this.heroGlow = applyWeaponGlow(this.hero, sim.loadout.weaponGlow);
    this.scene.add(this.hero.root);
    this.party = new PartyViews(this.scene, sim, names);

    for (const m of sim.monsters) this.monsters.push(this.createMonsterView(m));
    for (const t of sim.traps) {
      const model = createTrap(t.type);
      model.root.position.set(t.tx + 0.5, 0, t.ty + 0.5);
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
    this.vault.root.position.set(sim.map.vault.x, 0, sim.map.vault.y);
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
    this.rig.collider = (from, to) => cameraClearance(sim, from, to);
    this.rig.update(sim.hero.x, sim.hero.y, 0, true);
    const fog = this.scene.fog as THREE.Fog;
    this.mood = { fog: fog.color.getHex(), near: fog.near, far: fog.far, bg: (this.scene.background as THREE.Color).getHex(), hemi: this.hemi.intensity, sun: this.sun.intensity };
    this.floor = floorAt(sim.map, sim.hero.x).floor;
    this.applyMood(this.floor);
    this.resize();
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
    this.rig.update(h.x, h.y, 0, true);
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
    const model = createMonster(m.type);
    model.root.position.set(m.x, 0, m.y);
    model.root.rotation.y = Math.atan2(m.fx, m.fy);
    const scale = m.elite ? ELITE.scale : 1;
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
          if (a && !a.busy() && e.amount >= this.sim.hero.maxHp * 0.08) a.once('hit', { speed: 1.8 });
          break;
        }
        case 'swing':
          this.hero.actor?.once('attack', { speed: 1.5 });
          break;
        case 'castDone':
          this.hero.actor?.once('cast', { speed: 1.6 });
          break;
        case 'won':
          this.hero.actor?.once('cheer', { hold: true });
          break;
        case 'monsterHit': {
          const v = this.monsters[e.id] as MonsterView;
          v.flashUntil = t + 0.12;
          const a = v.model.actor;
          if (a && !a.busy() && this.sim.monsters[e.id]?.mode !== 'dead' && !this.sim.monsters[e.id]?.boss) a.once('hit', { speed: 1.8 });
          break;
        }
        case 'monsterWindup': {
          const v = this.monsters[e.id] as MonsterView;
          v.windupAt = t;
          const m = this.sim.monsters[e.id];
          const def = m ? MONSTERS[m.type] : null;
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
            if (a) a.once(a.style === 'caster' ? 'cast' : a.style === 'ranged' ? 'shoot' : 'attack', { speed: 1.6 });
          }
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
          break;
        case 'monsterSpawned': {
          const v = this.monsters[e.id] as MonsterView;
          const m = this.sim.monsters[e.id];
          v.diedAt = -1;
          if (v.model.actor) v.model.actor.once('hit', { speed: 3 });
          v.model.root.visible = true;
          v.model.root.position.y = 0;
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
          break;
        case 'ability': {
          const a = this.sim.loadout.bar[e.slot];
          const actor = this.hero.actor;
          if (actor && !this.sim.hero.cast) actor.once(actor.style === 'caster' ? 'cast' : actor.style === 'ranged' ? 'shoot' : 'special', { speed: 1.5 });
          if (a?.effects.some((f) => f.k === 'charge')) this.spawnGhost();
          if (a?.effects.some((f) => f.k === 'buff' || f.k === 'absorb')) this.spawnRing(this.sim.hero.x, this.sim.hero.y, 0xff8a3a, 1.1, 0.5);
          break;
        }
        case 'spellHit': {
          const spot = targetSpot(this.sim, { kind: e.trap ? 'trap' : 'monster', id: e.id });
          if (spot && e.school !== 'physical') this.spawnRing(spot.x, spot.y, SCHOOL_COLORS[e.school as School] ?? 0xffffff, 0.6, 0.25);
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

  render(alpha: number, dt: number): void {
    this.time += dt;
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
    this.renderAllies(t);
    this.renderTarget(t);

    // Took the stairs (or fell)? Cut to the other floor.
    const floorNow = floorAt(sim.map, h.x).floor;
    if (floorNow !== this.floor) this.changeFloor(floorNow);

    // Hero.
    const hx = this.prevHero.x + (h.x - this.prevHero.x) * alpha;
    const hy = this.prevHero.y + (h.y - this.prevHero.y) * alpha;
    const hm = this.hero;
    // Space: a little hop, just for show.
    const jt = t - this.jumpAt;
    hm.root.position.set(hx, jt < 0.5 ? Math.sin((jt / 0.5) * Math.PI) * 0.55 : 0, hy);
    const moving = Math.abs(h.x - this.prevHero.x) + Math.abs(h.y - this.prevHero.y) > 0.01;
    const actor = hm.actor;
    if (actor) {
      actor.update(dt);
      hm.root.rotation.y = lerpAngle(hm.root.rotation.y, Math.atan2(h.fx, h.fy), Math.min(1, dt * 18));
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
        const inFight = sim.monsters.some((m) => m.aware && m.mode !== 'dead' && Math.hypot(m.x - h.x, m.y - h.y) < 7);
        if (h.whirlTicks > 0) actor.loop('channel', 1.2);
        else if (h.cast) actor.loop('channel');
        else if (moving) actor.loop('run', 1.15);
        else actor.loop(inFight ? 'combat' : 'idle');
      }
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
    for (const m of hm.materials) m.emissive.setHex(flashing ? 0x991a10 : h.rootTicks > 0 ? 0x333333 : h.slowTicks > 0 ? 0x1f3a10 : ((m.userData.baseEmissive as number | undefined) ?? 0x000000));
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
    this.flash.intensity = t < this.flashUntil ? (this.flashUntil - t) * 40 : 0;

    // Camera follows smoothly; the sun follows so shadows stay sharp near the hero.
    this.rig.update(hx, hy, dt);
    this.cameraTarget.copy(this.rig.target);
    this.torchLights.update(this.cameraTarget, t);
    this.dust.update(this.cameraTarget, t);
    this.environment?.update(t);
    this.heroLight.position.set(hx, 2.8, hy + 0.6);
    this.sun.position.set(this.cameraTarget.x - 6, 14, this.cameraTarget.z - 4);
    this.sun.target.position.copy(this.cameraTarget);

    this.sky?.position.copy(this.camera.position);
    this.post.render();
  }

  private renderMonster(m: MonsterState, v: MonsterView, i: number, alpha: number, dt: number): void {
    const t = this.time;
    const def = MONSTERS[m.type];
    const model = v.model;
    model.actor?.update(dt);
    if (m.mode === 'dead' && model.actor) {
      // Fall, lie a moment, then sink into the floor.
      const since = v.diedAt >= 0 ? t - v.diedAt : 9;
      model.root.position.y = -Math.max(0, since - 1.6) * 0.9;
      if (since > 2.8) model.root.visible = false;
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
      model.root.position.y = k * 0.3;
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
    model.root.position.set(mx, 0, my);
    if (m.aware) model.root.rotation.y = lerpAngle(model.root.rotation.y, Math.atan2(m.fx, m.fy), Math.min(1, dt * 12));

    const charging = m.mode === 'windup' || m.mode === 'fuse';
    const windupTime = 'windup' in def.behaviour ? def.behaviour.windup : 0.4;
    const windup = charging ? Math.min(1, (t - v.windupAt) / windupTime) : 0;
    if (model.actor) {
      const a = model.actor;
      const movingM = Math.abs(m.x - px) + Math.abs(m.y - py) > 0.004;
      if (!a.busy()) {
        if (movingM) a.loop('run', Math.max(0.7, Math.min(1.4, def.speed / 3.6)));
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
      mt.emissive.setHex(flash ? 0xffffff : windup > 0 ? 0x661100 : m.rootTicks > 0 ? 0x333333 : m.enraged ? 0x4a0800 : base);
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
    v.hpBar.visible = m.hp < m.maxHp && !m.boss;
    if (v.hpBar.visible) {
      v.hpBar.position.set(mx, model.height * v.scale + 0.25, my);
      v.hpBar.quaternion.copy(this.camera.quaternion);
      v.hpFill.scale.x = Math.max(0.001, m.hp / m.maxHp);
    }

    v.zzz.visible = m.asleep && !m.aware;
    if (v.zzz.visible) v.zzz.position.set(mx + 0.25, model.height + 0.3 + Math.sin(t * 2 + i) * 0.08, my);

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
        v.telegraph.position.set(m.aimX, 0.03, m.aimY);
        (v.telegraph.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.abs(Math.sin(t * 10)) * 0.4;
      }
    }
  }

  private renderTrap(tr: TrapState, v: TrapView, dt: number): void {
    const t = this.time;
    const sim = this.sim;
    const model = v.model;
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
  private renderAllies(t: number): void {
    const alive = new Set<number>();
    for (const a of this.sim.allies) {
      alive.add(a.id);
      let obj = this.allies.get(a.id);
      if (!obj) {
        obj = createAlly(a.def.look);
        obj.position.set(a.x, 0, a.y);
        this.scene.add(obj);
        this.allies.set(a.id, obj);
      }
      const dx = a.x - obj.position.x;
      const dz = a.y - obj.position.z;
      obj.position.x += dx * 0.5;
      obj.position.z += dz * 0.5;
      if (Math.abs(dx) + Math.abs(dz) > 0.003) obj.rotation.y = Math.atan2(dx, dz);
      if (a.def.look === 'spirit' || a.def.look === 'elemental') obj.position.y = 0.15 + Math.sin(t * 3 + a.id) * 0.08;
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
      this.targetRing.position.set(spot.x, 0.04, spot.y);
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
      this.castGlow.position.set(this.hero.root.position.x + h.fx * 0.45, 1.0, this.hero.root.position.z + h.fy * 0.45);
    }
  }

  private renderProjectiles(alpha: number): void {
    const alive = new Set<number>();
    for (const p of this.sim.projectiles) {
      alive.add(p.id);
      let obj = this.projectiles.get(p.id);
      if (!obj) {
        obj = p.fromHero && p.kind === 'bolt' ? createSpellOrb(SCHOOL_COLORS[(p.school ?? 'arcane') as School] ?? 0xd38aff) : createProjectile(p.kind);
        this.scene.add(obj);
        this.projectiles.set(p.id, obj);
      }
      const prev = this.prevProjectiles.get(p.id) ?? { x: p.x, y: p.y };
      const x = prev.x + (p.x - prev.x) * alpha;
      const y = prev.y + (p.y - prev.y) * alpha;
      // Fireballs arc down onto their target; arrows fly flat at chest height.
      const height = p.kind === 'fireball' ? 0.4 + Math.min(1.8, Math.hypot(p.tx - x, p.ty - y) * 0.4) : 0.8;
      obj.position.set(x, height, y);
      obj.rotation.y = Math.atan2(p.vx, p.vy);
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
        ring.position.set(p.tx, 0.03, p.ty);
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
    const b = MONSTERS[m.type].behaviour;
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
      v.warnCircle.position.set(m.x, 0.04, m.y);
      v.warnCircle.scale.setScalar(p.radius);
      (v.warnCircle.material as THREE.MeshBasicMaterial).opacity = pulse;
    }
    const strip = p && p.kind === 'charge';
    v.warnStrip.visible = !!strip;
    if (strip) {
      const width = MONSTERS[m.type].radius * 2;
      v.warnStrip.position.set(m.x, 0.04, m.y);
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
    this.scene.add(obj);
    this.effects.push({ obj, born: this.time, life, update });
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
    this.flash.position.set(x, 1.5, y);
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

  /** World position → screen pixels, for floating numbers. */
  worldToScreen(x: number, height: number, y: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, height, y).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  resize(): void {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull the camera back a little on narrow (portrait) screens.
    this.camera.fov = w < h ? 58 : 42;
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
function cameraClearance(sim: RaidSim, from: THREE.Vector3, to: THREE.Vector3): number {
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
    if (solid && y < WALL_HEIGHT + 0.2) return (i - 1) / steps;
    if (!solid && y > WALL_HEIGHT - 0.35) return (i - 1) / steps;
  }
  return 1;
}

function secretOpenAt(sim: RaidSim, tile: number): boolean {
  return sim.secrets.some((d) => d.open && d.tiles.includes(tile));
}
