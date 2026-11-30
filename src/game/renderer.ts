// Three.js view of a RaidSim. Reads simulation state, never changes it.
// World mapping: tile x → three x, tile y → three z, height → three y.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { ELITE, MONSTERS, TRAPS } from '../core/content';
import { SCHOOL_COLORS, type School } from '../core/combat/types';
import { targetSpot } from '../core/sim/combat';
import { CELL_TILES } from '../core/rooms';
import { createRng } from '../core/rng';
import { ticks } from '../core/rules';
import type { MonsterState, RaidSim, SimEvent, TrapState } from '../core/sim/raidSim';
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
  isSharedGeometry,
  mat,
  type HeroModel,
  type MonsterModel,
  type TrapModel,
} from './models';

const WALL_HEIGHT = 1.25;
const CAMERA_OFFSET = new THREE.Vector3(0, 12.5, 9);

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

  /** One WebGL context for the whole app; a new RaidRenderer per raid. */
  static createGL(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
    const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    return gl;
  }

  constructor(
    gl: THREE.WebGLRenderer,
    private sim: RaidSim,
  ) {
    this.renderer = gl;
    this.scene.background = new THREE.Color(0x1b1410);
    this.scene.fog = new THREE.Fog(0x1b1410, 18, 34);

    this.scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2e2118, 1.1));
    this.sun = new THREE.DirectionalLight(0xffd9a0, 2.2);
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

    this.buildLevel(sim.map);

    this.hero = createHero(sim.hero.classId);
    this.scene.add(this.hero.root);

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
    this.resize();
  }

  // ------------------------------------------------------------- level

  private buildLevel(map: CastleMap): void {
    const rng = createRng(1234);
    const floors: [number, number][] = [];
    const walls: [number, number][] = [];
    const pillars: [number, number][] = [];
    const tables: [number, number][] = [];
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? Tile.Wall : (map.tiles[y * map.width + x] as number));
    const nearOpen = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== Tile.Wall) return true;
      return false;
    };
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const t = at(x, y);
        if (t === Tile.Wall) {
          if (nearOpen(x, y)) walls.push([x, y]);
          continue;
        }
        if (t === Tile.Pit) continue;
        floors.push([x, y]);
        if (t === Tile.Pillar) pillars.push([x, y]);
        if (t === Tile.Table) tables.push([x, y]);
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Floor slabs are thick so pits show a stone edge.
    const floorMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.6, 0.98), new THREE.MeshStandardMaterial({ roughness: 0.9 }), floors.length);
    const grout = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.55, 1), new THREE.MeshStandardMaterial({ color: 0x120d0a }), floors.length);
    floors.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, -0.3, y + 0.5);
      dummy.updateMatrix();
      floorMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.y = -0.33;
      dummy.updateMatrix();
      grout.setMatrixAt(i, dummy.matrix);
      const checker = (x + y) % 2 === 0 ? 0.0 : 0.035;
      color.setHSL(0.08, 0.22, 0.27 + checker + rng.next() * 0.04);
      floorMesh.setColorAt(i, color);
    });
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh, grout);

    // The deep below the pits.
    const abyss = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), new THREE.MeshBasicMaterial({ color: 0x07050a }));
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(map.width / 2, -4, map.height / 2);
    this.scene.add(abyss);

    const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, WALL_HEIGHT, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), walls.length);
    walls.forEach(([x, y], i) => {
      const h = WALL_HEIGHT * (0.92 + rng.next() * 0.16);
      dummy.position.set(x + 0.5, h / 2, y + 0.5);
      dummy.scale.set(1, h / WALL_HEIGHT, 1);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.07, 0.16, 0.36 + rng.next() * 0.08);
      wallMesh.setColorAt(i, color);
    });
    dummy.scale.set(1, 1, 1);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    this.scene.add(wallMesh);

    const pillarMat = mat(0x8a7a68, { roughness: 0.8 });
    const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.9, 10);
    for (const [x, y] of pillars) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x + 0.5, 0.95, y + 0.5);
      p.castShadow = true;
      p.receiveShadow = true;
      this.scene.add(p);
    }

    const wood = mat(0x8a5a2b, { roughness: 0.7 });
    const topGeo = new THREE.BoxGeometry(1.0, 0.1, 1.0);
    const legGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
    const plateGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12);
    const plateMat = mat(0xe8e0d0);
    for (const [x, y] of tables) {
      const top = new THREE.Mesh(topGeo, wood);
      top.position.set(x + 0.5, 0.7, y + 0.5);
      top.castShadow = true;
      top.receiveShadow = true;
      const leg = new THREE.Mesh(legGeo, wood);
      leg.position.set(x + 0.5, 0.33, y + 0.5);
      this.scene.add(top, leg);
      if (rng.next() < 0.35) {
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.position.set(x + 0.5, 0.77, y + 0.5);
        this.scene.add(plate);
      }
    }

    // Warm torch light in the middle of each room cell, without shadows to stay cheap on tablets.
    const seen = new Set<string>();
    for (const [x, y] of floors) {
      const cx = Math.floor(x / CELL_TILES);
      const cy = Math.floor(y / CELL_TILES);
      const key = `${cx},${cy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const light = new THREE.PointLight(0xff9a4a, 3.2, 9, 1.8);
      light.position.set(cx * CELL_TILES + 6.5, 2.2, cy * CELL_TILES + 6.5);
      this.scene.add(light);
    }
  }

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
    sim.monsters.forEach((m, i) => {
      this.prevMonsters[i * 2] = m.x;
      this.prevMonsters[i * 2 + 1] = m.y;
    });
    this.prevProjectiles.clear();
    for (const p of sim.projectiles) this.prevProjectiles.set(p.id, { x: p.x, y: p.y });
  }

  handleEvents(events: SimEvent[]): void {
    const t = this.time;
    for (const e of events) {
      switch (e.type) {
        case 'heroHit':
          this.heroFlashUntil = t + 0.18;
          break;
        case 'monsterHit':
          (this.monsters[e.id] as MonsterView).flashUntil = t + 0.12;
          break;
        case 'monsterWindup':
          (this.monsters[e.id] as MonsterView).windupAt = t;
          break;
        case 'monsterDied': {
          (this.monsters[e.id] as MonsterView).diedAt = t;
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
          if (e.from === 'hero') this.shotAt = t;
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
      this.hero.root.rotation.copy(old.root.rotation);
      this.scene.remove(old.root);
      this.scene.add(this.hero.root);
      this.spawnRing(h.x, h.y, 0x7dff6a, 1.2, 0.5);
    }
    this.renderAllies(t);
    this.renderTarget(t);

    // Hero.
    const hx = this.prevHero.x + (h.x - this.prevHero.x) * alpha;
    const hy = this.prevHero.y + (h.y - this.prevHero.y) * alpha;
    const hm = this.hero;
    hm.root.position.set(hx, 0, hy);
    const moving = Math.abs(h.x - this.prevHero.x) + Math.abs(h.y - this.prevHero.y) > 0.01;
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
    const flashing = t < this.heroFlashUntil;
    for (const m of hm.materials) m.emissive.setHex(flashing ? 0x991a10 : h.rootTicks > 0 ? 0x333333 : h.slowTicks > 0 ? 0x1f3a10 : 0x000000);
    hm.root.visible = true;
    if (h.dead) {
      hm.root.rotation.z = Math.min(Math.PI / 2, hm.root.rotation.z + dt * 6);
      hm.root.visible = Math.floor(t * 10) % 2 === 0;
    } else {
      hm.root.rotation.z = 0;
      if (h.invulnerableTicks > 4 && h.dashTicks === 0) hm.root.visible = Math.floor(t * 14) % 2 === 0;
    }

    sim.monsters.forEach((m, i) => this.renderMonster(m, this.monsters[i] as MonsterView, i, alpha, dt));
    sim.traps.forEach((tr, i) => this.renderTrap(tr, this.traps[i] as TrapView, dt));
    this.renderProjectiles(alpha);

    // Vault glow, and its chains while the final boss lives.
    const sealed = sim.sealed;
    this.vault.seal.visible = sealed;
    this.vault.light.color.setHex(sealed ? 0xff5a3a : 0xffc55a);
    this.vault.light.intensity = 5 + Math.sin(t * 3) * 1.2;
    this.vault.lid.rotation.x = sim.status === 'won' ? Math.max(-1.2, this.vault.lid.rotation.x - dt * 3) : 0;

    this.updateEffects(t);
    this.flash.intensity = t < this.flashUntil ? (this.flashUntil - t) * 40 : 0;

    // Camera follows smoothly; the sun follows so shadows stay sharp near the hero.
    this.cameraTarget.lerp(new THREE.Vector3(hx, 0, hy), Math.min(1, dt * 6));
    this.camera.position.copy(this.cameraTarget).add(CAMERA_OFFSET);
    this.camera.lookAt(this.cameraTarget.x, 0.6, this.cameraTarget.z);
    this.sun.position.set(this.cameraTarget.x - 6, 14, this.cameraTarget.z - 4);
    this.sun.target.position.copy(this.cameraTarget);

    this.renderer.render(this.scene, this.camera);
  }

  private renderMonster(m: MonsterState, v: MonsterView, i: number, alpha: number, dt: number): void {
    const t = this.time;
    const def = MONSTERS[m.type];
    const model = v.model;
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
    const bob = m.aware ? Math.abs(Math.sin(t * 14 + i)) * 0.06 : Math.sin(t * 2 + i) * 0.02;
    model.body.scale.set(1 + windup * 0.2, 1 - windup * 0.1 + bob, 1 + windup * 0.2);

    const flash = t < v.flashUntil;
    for (const mt of model.materials) {
      mt.emissive.setHex(flash ? 0xffffff : windup > 0 ? 0x661100 : m.rootTicks > 0 ? 0x333333 : m.enraged ? 0x4a0800 : 0x000000);
      mt.emissiveIntensity = flash ? 0.8 : windup > 0 ? windup : m.enraged ? 0.6 + Math.sin(t * 8) * 0.3 : 1;
    }
    if (m.boss) this.renderBossWarning(m, v);

    // Per-type touches.
    switch (m.type) {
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
  }

  /** Frees GPU memory for this raid's scene (the WebGL context and shared geometries are kept). */
  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
        // Sprites share one built-in geometry, so only meshes free theirs.
        if (o instanceof THREE.Mesh && !isSharedGeometry(o.geometry)) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        }
      }
    });
    this.scene.clear();
  }
}

function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
