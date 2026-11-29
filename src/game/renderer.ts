// Three.js view of a RaidSim. Reads simulation state, never changes it.
// World mapping: tile x → three x, tile y → three z, height → three y.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { createRng } from '../core/rng';
import { TICK_RATE } from '../core/rules';
import type { RaidSim, SimEvent, TrapState } from '../core/sim/raidSim';
import { createCoin, createHero, createSnotling, createSpikes, createVault, type HeroModel, type MonsterModel } from './models';

interface Snapshot {
  hx: number;
  hy: number;
  mx: Float64Array;
  my: Float64Array;
}

interface Flash {
  until: number;
}

interface CoinFx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  born: number;
}

const WALL_HEIGHT = 1.25;
const CAMERA_OFFSET = new THREE.Vector3(0, 12.5, 9);

export class RaidRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  private sun: THREE.DirectionalLight;
  private hero: HeroModel;
  private monsters: MonsterModel[] = [];
  private monsterDeathAt: number[] = [];
  private spikes: { trap: TrapState; spikes: THREE.Group }[] = [];
  private vault: ReturnType<typeof createVault>;
  private prev: Snapshot;
  private heroFlash: Flash = { until: 0 };
  private monsterFlash: Flash[] = [];
  private windupStart: number[] = [];
  private coins: CoinFx[] = [];
  private ghosts: { mesh: THREE.Object3D; born: number }[] = [];
  private cameraTarget = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private time = 0;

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

    this.buildLevel(sim.map);

    this.hero = createHero();
    this.scene.add(this.hero.root);

    for (const m of sim.monsters) {
      const model = createSnotling();
      model.root.position.set(m.x, 0, m.y);
      this.scene.add(model.root);
      this.monsters.push(model);
      this.monsterFlash.push({ until: 0 });
      this.windupStart.push(-1);
      this.monsterDeathAt.push(-1);
    }

    for (const trap of sim.traps) {
      const s = createSpikes();
      s.root.position.set(trap.tx + 0.5, 0, trap.ty + 0.5);
      this.scene.add(s.root);
      this.spikes.push({ trap, spikes: s.spikes });
    }

    this.vault = createVault();
    this.vault.root.position.set(sim.map.vault.x, 0, sim.map.vault.y);
    this.scene.add(this.vault.root);

    this.prev = this.snapshot();
    this.cameraTarget.set(sim.hero.x, 0, sim.hero.y);
    this.resize();
  }

  // ------------------------------------------------------------- level

  private buildLevel(map: CastleMap): void {
    const rng = createRng(1234);
    const floors: [number, number][] = [];
    const walls: [number, number][] = [];
    const pillars: [number, number][] = [];
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? Tile.Wall : (map.tiles[y * map.width + x] as number));
    const nearFloor = (x: number, y: number) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== Tile.Wall) return true;
      return false;
    };
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const t = at(x, y);
        if (t === Tile.Wall) {
          if (nearFloor(x, y)) walls.push([x, y]);
        } else {
          floors.push([x, y]);
          if (t === Tile.Pillar) pillars.push([x, y]);
        }
      }
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const floorMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.2, 0.98), new THREE.MeshStandardMaterial({ roughness: 0.9 }), floors.length);
    floors.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, -0.1, y + 0.5);
      dummy.updateMatrix();
      floorMesh.setMatrixAt(i, dummy.matrix);
      const checker = (x + y) % 2 === 0 ? 0.0 : 0.035;
      color.setHSL(0.08, 0.22, 0.27 + checker + rng.next() * 0.04);
      floorMesh.setColorAt(i, color);
    });
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    // Grout under the tiles so gaps read as stone joints.
    const grout = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), new THREE.MeshStandardMaterial({ color: 0x120d0a }));
    grout.rotation.x = -Math.PI / 2;
    grout.position.set(map.width / 2, -0.19, map.height / 2);
    this.scene.add(grout);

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

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.8 });
    const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.9, 10);
    for (const [x, y] of pillars) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(x + 0.5, 0.95, y + 0.5);
      p.castShadow = true;
      p.receiveShadow = true;
      this.scene.add(p);
    }

    // Warm torch light in each room, without shadows to stay cheap on tablets.
    const roomsSeen = new Set<number>();
    floors.forEach(([x, y]) => {
      const r = map.roomOf[y * map.width + x] as number;
      if (r < 0 || roomsSeen.has(r)) return;
      roomsSeen.add(r);
      const cx = Math.floor(x / 13) * 13 + 6.5;
      const cy = Math.floor(y / 13) * 13 + 6.5;
      const light = new THREE.PointLight(0xff9a4a, 3.2, 9, 1.8);
      light.position.set(cx, 2.2, cy);
      this.scene.add(light);
    });
  }

  // ------------------------------------------------------------ frame

  /** Call right before sim.step() so the next frame can interpolate. */
  beforeStep(): void {
    this.prev = this.snapshot();
  }

  private snapshot(): Snapshot {
    const n = this.sim.monsters.length;
    const s: Snapshot = { hx: this.sim.hero.x, hy: this.sim.hero.y, mx: new Float64Array(n), my: new Float64Array(n) };
    this.sim.monsters.forEach((m, i) => {
      s.mx[i] = m.x;
      s.my[i] = m.y;
    });
    return s;
  }

  handleEvents(events: SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'heroHit':
          this.heroFlash.until = this.time + 0.18;
          break;
        case 'monsterHit':
          (this.monsterFlash[e.id] as Flash).until = this.time + 0.12;
          break;
        case 'monsterWindup':
          this.windupStart[e.id] = this.time;
          break;
        case 'monsterDied': {
          this.monsterDeathAt[e.id] = this.time;
          const m = this.sim.monsters[e.id];
          if (m) this.spawnCoins(m.x, m.y, e.gold);
          break;
        }
        case 'dash':
          this.spawnGhost();
          break;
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

    // Hero.
    const hx = this.prev.hx + (h.x - this.prev.hx) * alpha;
    const hy = this.prev.hy + (h.y - this.prev.hy) * alpha;
    const hm = this.hero;
    hm.root.position.set(hx, 0, hy);
    const targetYaw = Math.atan2(h.fx, h.fy);
    hm.root.rotation.y = lerpAngle(hm.root.rotation.y, targetYaw, Math.min(1, dt * 18));
    const moving = Math.abs(h.x - this.prev.hx) + Math.abs(h.y - this.prev.hy) > 0.01;
    hm.body.position.y = 0.55 + (moving ? Math.abs(Math.sin(t * 12)) * 0.05 : 0);
    // Sword swing: sweeps across the front.
    const swing = h.swingTicks > 0 ? 1 - (h.swingTicks - alpha) / Math.round(0.2 * TICK_RATE) : 1;
    hm.swordPivot.rotation.y = h.swingTicks > 0 ? 1.1 - swing * 2.4 : 0.35;
    hm.swordPivot.rotation.x = h.swingTicks > 0 ? 0.2 : -0.35;
    const flashing = t < this.heroFlash.until;
    for (const m of hm.materials) m.emissive.setHex(flashing ? 0x991a10 : 0x000000);
    hm.root.visible = !h.dead || Math.floor(t * 10) % 2 === 0;
    if (h.dead) {
      hm.root.rotation.z = Math.min(Math.PI / 2, hm.root.rotation.z + dt * 6);
    } else {
      hm.root.rotation.z = 0;
      // Blink while invulnerable after respawning.
      if (h.invulnerableTicks > 4 && h.dashTicks === 0) hm.root.visible = Math.floor(t * 14) % 2 === 0;
    }

    // Monsters.
    sim.monsters.forEach((m, i) => {
      const model = this.monsters[i] as MonsterModel;
      const deathAt = this.monsterDeathAt[i] as number;
      if (m.mode === 'dead') {
        const k = deathAt >= 0 ? Math.min(1, (t - deathAt) / 0.35) : 1;
        model.root.scale.setScalar(Math.max(0.001, 1 - k));
        model.root.position.y = k * 0.3;
        if (k >= 1) model.root.visible = false;
        return;
      }
      const mx = (this.prev.mx[i] as number) + (m.x - (this.prev.mx[i] as number)) * alpha;
      const my = (this.prev.my[i] as number) + (m.y - (this.prev.my[i] as number)) * alpha;
      model.root.position.set(mx, 0, my);
      if (m.aware) {
        const yaw = Math.atan2(hx - mx, hy - my);
        model.root.rotation.y = lerpAngle(model.root.rotation.y, yaw, Math.min(1, dt * 10));
      }
      const bob = m.aware ? Math.abs(Math.sin(t * 14 + i)) * 0.08 : Math.sin(t * 2 + i) * 0.03;
      const windup = m.mode === 'windup' ? Math.min(1, (t - (this.windupStart[i] as number)) / 0.3) : 0;
      model.body.scale.set(1 + windup * 0.25, 0.85 - windup * 0.15 + bob, 1 + windup * 0.25);
      const flash = t < (this.monsterFlash[i] as Flash).until;
      model.material.emissive.setHex(flash ? 0xffffff : windup > 0 ? 0x661100 : 0x000000);
      model.material.emissiveIntensity = flash ? 0.8 : windup;
    });

    // Spikes: up, down, and a small warning poke just before they rise.
    for (const s of this.spikes) {
      const up = sim.spikesUp(s.trap);
      const soon = !up && sim.spikesUp(s.trap, sim.tick + 5);
      const target = up ? 0 : soon ? -0.32 : -0.5;
      s.spikes.position.y += (target - s.spikes.position.y) * Math.min(1, dt * (up ? 30 : 12));
    }

    // Vault glow.
    this.vault.light.intensity = 5 + Math.sin(t * 3) * 1.2;
    this.vault.lid.rotation.x = sim.status === 'won' ? Math.max(-1.2, this.vault.lid.rotation.x - dt * 3) : 0;

    this.updateCoins(t, dt);
    this.updateGhosts(t);

    // Camera follows smoothly; the sun follows so shadows stay sharp near the hero.
    this.cameraTarget.lerp(new THREE.Vector3(hx, 0, hy), Math.min(1, dt * 6));
    this.camera.position.copy(this.cameraTarget).add(CAMERA_OFFSET);
    this.camera.lookAt(this.cameraTarget.x, 0.6, this.cameraTarget.z);
    this.sun.position.set(this.cameraTarget.x - 6, 14, this.cameraTarget.z - 4);
    this.sun.target.position.copy(this.cameraTarget);

    this.renderer.render(this.scene, this.camera);
  }

  private spawnCoins(x: number, y: number, count: number): void {
    for (let i = 0; i < count + 2; i++) {
      const mesh = createCoin();
      mesh.position.set(x, 0.4, y);
      this.scene.add(mesh);
      const a = (i / (count + 2)) * Math.PI * 2;
      this.coins.push({ mesh, vx: Math.cos(a) * 1.2, vy: 3 + (i % 2), vz: Math.sin(a) * 1.2, born: this.time });
    }
  }

  private updateCoins(t: number, dt: number): void {
    const h = this.hero.root.position;
    this.coins = this.coins.filter((c) => {
      const age = t - c.born;
      if (age < 0.45) {
        c.vy -= 12 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y = Math.max(0.05, c.mesh.position.y + c.vy * dt);
        c.mesh.position.z += c.vz * dt;
      } else {
        // Fly to the hero: gold is collected automatically.
        c.mesh.position.lerp(new THREE.Vector3(h.x, 0.8, h.z), Math.min(1, dt * 10));
      }
      c.mesh.rotation.y += dt * 10;
      if (age > 0.9) {
        this.scene.remove(c.mesh);
        return false;
      }
      return true;
    });
  }

  private spawnGhost(): void {
    const ghost = this.hero.root.clone(true);
    ghost.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0.45, depthWrite: false });
        o.castShadow = false;
      }
    });
    this.scene.add(ghost);
    this.ghosts.push({ mesh: ghost, born: this.time });
  }

  private updateGhosts(t: number): void {
    this.ghosts = this.ghosts.filter((g) => {
      const age = t - g.born;
      g.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) (o.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.45 - age * 1.5);
      });
      if (age > 0.3) {
        this.scene.remove(g.mesh);
        return false;
      }
      return true;
    });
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
  }

  /** Frees GPU memory for this raid's scene (the WebGL context is kept). */
  dispose(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m.dispose();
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
