// The castle editor's 3D view: the same rooms, monsters and traps you meet in
// a raid, drawn live while you build. It only draws and answers "what is
// under the pointer?"; the editor screen owns the castle and the rules.

import * as THREE from 'three';
import { buildCastleMap, CASTLE_CELLS, DOOR_MID_INDEX, floorOrigin, MAP_TILES, SIDE_STEP, Tile, type CastleMap } from '../core/castleMap';
import { FLOORS } from '../core/types';
import { ELITE } from '../core/content';
import { CELL_TILES, ROOM_TEMPLATES } from '../core/rooms';
import type { Castle, MonsterId, RoomInstance, TilePos, TrapId } from '../core/types';
import type { Actor } from './actors';
import { assets } from './assets';
import { PostFX } from './post';
import { buildEnvironment, type Environment } from './environment';
import { buildLevel, TorchLights } from './level';
import { disposeTree } from './dispose';
import { createEliteRing, createMonster, createTextSprite, createTrap, createVault } from './models';

/** What is being dragged, where, and whether it may go there. */
export type EditorGhost =
  | { kind: 'room'; room: RoomInstance; valid: boolean }
  | { kind: 'monster'; type: MonsterId; elite: boolean; tile: TilePos; valid: boolean }
  | { kind: 'trap'; type: TrapId; dir: TilePos; tile: TilePos; valid: boolean };

/** Camera direction: the same angle as in a raid. */
const VIEW_DIR = new THREE.Vector3(0, 12.5, 9).normalize();
const MIN_DIST = 9;
const MAX_DIST = 95;

/** Makes every material of a model see-through and tinted (for ghosts). */
function ghostify(root: THREE.Object3D, valid: boolean): void {
  const tint = new THREE.Color(valid ? 0x3cff7a : 0xff3b2f);
  root.traverse((o) => {
    if (o instanceof THREE.Light) o.visible = false;
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      const c = (m as THREE.Material).clone() as THREE.MeshStandardMaterial;
      c.transparent = true;
      c.opacity = 0.55;
      c.depthWrite = false;
      if ('emissive' in c && c.emissive) {
        c.emissive = tint.clone();
        c.emissiveIntensity = 0.45;
      }
      return c;
    });
    o.material = Array.isArray(o.material) ? out : out[0]!;
  });
}

export class EditorView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  private sun: THREE.DirectionalLight;
  private level: THREE.Group | null = null;
  private things = new THREE.Group();
  private marks = new THREE.Group();
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private selectBox: THREE.LineSegments | null = null;
  private selectRing: THREE.Mesh;
  private pidRoots = new Map<string, THREE.Object3D>();
  private bobbers: { body: THREE.Object3D; phase: number }[] = [];
  private actors: Actor[] = [];
  private vaultLight: THREE.PointLight | null = null;
  private hidden = new Set<string>();
  private map: CastleMap | null = null;
  private target = new THREE.Vector3(MAP_TILES / 2, 0, MAP_TILES / 2);
  private dist = 60;
  private inset = { right: 0, top: 0 };
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private running = false;
  private time = 0;
  private torchLights: TorchLights;
  private env: Environment | null = null;
  private post: PostFX;
  private lastCastle: Castle | null = null;
  private offReady: () => void;

  constructor(private gl: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color(0x15100c);
    this.scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2e2118, 1.25));
    this.sun = new THREE.DirectionalLight(0xffd9a0, 2.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);

    // The building ground: a dark plate with the 6 × 6 cell grid on it.
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(MAP_TILES + 4, MAP_TILES + 4), new THREE.MeshStandardMaterial({ color: 0x241a13, roughness: 1 }));
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(MAP_TILES / 2, -0.62, MAP_TILES / 2);
    plate.receiveShadow = true;
    this.scene.add(plate);
    const pts: number[] = [];
    for (let i = 0; i <= CASTLE_CELLS; i++) {
      const v = i * CELL_TILES;
      pts.push(v, -0.6, 0, v, -0.6, MAP_TILES, 0, -0.6, v, MAP_TILES, -0.6, v);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.scene.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0xb8860b, transparent: true, opacity: 0.45 })));

    this.selectRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 32), new THREE.MeshBasicMaterial({ color: 0xffd56b, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.05;
    this.selectRing.visible = false;
    this.scene.add(this.things, this.marks, this.selectRing);
    this.torchLights = new TorchLights(this.scene, 12, 3, 10);
    this.post = new PostFX(gl, this.scene, this.camera);
    // When the models arrive, draw the castle again with them.
    this.offReady = assets.onReady(() => {
      if (this.lastCastle) this.setCastle(this.lastCastle);
    });
    this.resize();
  }

  // ------------------------------------------------------------- content

  /** Which floor the editor shows, and where it starts in the map (everything is shifted so it sits at 0). */
  private floor = 0;
  private floorX0 = 0;

  /** Rebuilds the whole view for a castle (one floor of it). Cheap enough to call after every change. */
  setCastle(castle: Castle, floor = this.floor): void {
    this.lastCastle = castle;
    this.floor = floor;
    const map = buildCastleMap(castle, { floors: FLOORS });
    this.map = map;
    this.floorX0 = floorOrigin(map, floor) ?? 0;
    if (this.level) {
      this.scene.remove(this.level);
      disposeTree(this.level);
    }
    this.level = buildLevel(map);
    this.level.position.x = -this.floorX0;
    this.things.position.x = -this.floorX0;
    this.marks.position.x = -this.floorX0;
    this.scene.add(this.level);
    if (this.env) {
      this.scene.remove(this.env.group);
      disposeTree(this.env.group);
      this.env = null;
    }
    if (assets.ready) {
      this.env = buildEnvironment(map);
      this.env.group.position.x = -this.floorX0;
      this.scene.add(this.env.group);
    }
    this.torchLights.setLevel(this.level);

    for (const g of [this.things, this.marks]) {
      for (const c of [...g.children]) {
        g.remove(c);
        disposeTree(c);
      }
    }
    this.pidRoots.clear();
    this.bobbers = [];
    for (const a of this.actors) a.dispose();
    this.actors = [];
    this.vaultLight = null;

    for (const m of map.monsters) {
      const model = createMonster(m.type);
      model.root.position.set(m.pos.x, 0, m.pos.y);
      if (m.elite) {
        model.root.scale.setScalar(ELITE.scale);
        model.root.add(createEliteRing());
      }
      model.root.userData.pid = m.placementId;
      this.things.add(model.root);
      this.pidRoots.set(m.placementId, model.root);
      if (model.actor) {
        this.actors.push(model.actor);
        // Everyone idles out of step.
        model.actor.update((m.pos.x * 0.37 + m.pos.y * 0.61) % 2);
      } else this.bobbers.push({ body: model.body, phase: m.pos.x * 1.7 + m.pos.y });
    }
    for (const t of map.traps) {
      const model = createTrap(t.type);
      model.root.position.set(t.tile.x + 0.5, 0, t.tile.y + 0.5);
      model.root.rotation.y = Math.atan2(t.dir.x, t.dir.y);
      if (t.type === 'hamster_wheel' && model.part2) model.part2.rotation.set(0, Math.PI / 2, 0);
      model.root.userData.pid = t.placementId;
      this.things.add(model.root);
      this.pidRoots.set(t.placementId, model.root);
    }
    // Something to click on even for flat traps: an invisible box per placement.
    const hitGeo = new THREE.BoxGeometry(0.9, 1.4, 0.9);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const [pid, root] of this.pidRoots) {
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.y = 0.7;
      hit.userData.pid = pid;
      root.add(hit);
    }

    // The vault, if the castle has one.
    for (let i = 0; i < map.tiles.length; i++) {
      if (map.tiles[i] !== Tile.Vault) continue;
      const v = createVault();
      v.seal.visible = false;
      v.root.position.set((i % map.width) + 0.5, 0, Math.floor(i / map.width) + 0.5);
      this.vaultLight = v.light;
      this.things.add(v.root);
      break;
    }

    // Entrance banner.
    if (!map.errors.includes('Slottet mangler en inngang.')) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 32), new THREE.MeshBasicMaterial({ color: 0x7bd389, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(map.heroStart.x, 0.04, map.heroStart.y);
      const label = createTextSprite('Inn', '#a8f0b4');
      label.position.set(map.heroStart.x, 1.3, map.heroStart.y);
      label.scale.set(1.6, 0.8, 1);
      this.marks.add(ring, label);
    }

    // Doors that lead nowhere yet: glowing arrows on the ground outside them.
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.55);
    arrowShape.lineTo(0.5, -0.1);
    arrowShape.lineTo(0.18, -0.1);
    arrowShape.lineTo(0.18, -0.5);
    arrowShape.lineTo(-0.18, -0.5);
    arrowShape.lineTo(-0.18, -0.1);
    arrowShape.lineTo(-0.5, -0.1);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    for (const d of map.doors) {
      if (d.open) continue;
      const mid = d.tiles[DOOR_MID_INDEX]!;
      const step = SIDE_STEP[d.side];
      const ax = mid.x + 0.5 + step.x * 1.1;
      const ay = mid.y + 0.5 + step.y * 1.1;
      if (ax < this.floorX0 || ay < 0 || ax > this.floorX0 + MAP_TILES || ay > MAP_TILES) continue;
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.rotation.x = -Math.PI / 2;
      // Shape points +y; on the ground that is -z (north). Turn to the door's side.
      arrow.rotation.z = -Math.atan2(step.x, -step.y);
      arrow.position.set(ax, -0.55, ay);
      arrow.userData.door = true;
      this.marks.add(arrow);
    }
    this.applyHidden();
  }

  /** Placements to leave out (the one being dragged). */
  setHidden(ids: Iterable<string>): void {
    this.hidden = new Set(ids);
    this.applyHidden();
  }

  private applyHidden(): void {
    for (const [pid, root] of this.pidRoots) root.visible = !this.hidden.has(pid);
  }

  /** Outlines the selected room and rings the selected placement. */
  setSelection(room: RoomInstance | null, placementId: string | null): void {
    if (this.selectBox) {
      this.scene.remove(this.selectBox);
      disposeTree(this.selectBox);
      this.selectBox = null;
    }
    if (room) {
      const { w, h } = this.roomSize(room);
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w - 0.1, 1.6, h - 0.1)), new THREE.LineBasicMaterial({ color: 0xffd56b }));
      box.position.set(room.cell.x * CELL_TILES + w / 2, 0.8, room.cell.y * CELL_TILES + h / 2);
      this.selectBox = box;
      this.scene.add(box);
    }
    const root = placementId ? this.pidRoots.get(placementId) : undefined;
    this.selectRing.visible = !!root;
    if (root) this.selectRing.position.set(root.position.x - this.floorX0, 0.05, root.position.z);
  }

  /** A map of just this room at the corner of floor 0 (stairs also fill the next floor), and where floor 0 starts. */
  private soloMap(room: RoomInstance): { map: CastleMap; x0: number } {
    const map = buildCastleMap({ schemaVersion: 3, id: 'g', ownerId: null, name: '', version: 1, heartLevel: 1, validation: null, rooms: [{ ...room, floor: 0, cell: { x: 0, y: 0 }, placements: [] }] });
    return { map, x0: floorOrigin(map, 0) ?? 0 };
  }

  private roomSize(room: RoomInstance): { w: number; h: number } {
    const { map: one, x0 } = this.soloMap(room);
    let w = 0;
    let h = 0;
    for (let i = 0; i < one.roomOf.length; i++) {
      if (one.roomOf[i] !== 0) continue;
      const x = i % one.width;
      if (x < x0 || x >= x0 + MAP_TILES) continue;
      w = Math.max(w, x - x0 + 1);
      h = Math.max(h, Math.floor(i / one.width) + 1);
    }
    return { w, h };
  }

  setGhost(g: EditorGhost | null): void {
    if (!g) {
      if (this.ghost) {
        this.scene.remove(this.ghost);
        disposeTree(this.ghost);
      }
      this.ghost = null;
      this.ghostKey = '';
      return;
    }
    const key = g.kind === 'room' ? `r:${g.room.template}:${g.room.rotation}:${g.valid}` : g.kind === 'monster' ? `m:${g.type}:${g.elite}:${g.valid}` : `t:${g.type}:${g.dir.x},${g.dir.y}:${g.valid}`;
    if (key !== this.ghostKey) {
      this.setGhost(null);
      this.ghostKey = key;
      const grp = new THREE.Group();
      if (g.kind === 'room') {
        const { map: one, x0 } = this.soloMap(g.room);
        const lvl = buildLevel(one);
        lvl.position.x = -x0;
        ghostify(lvl, g.valid);
        const { w, h } = this.roomSize(g.room);
        const foot = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: g.valid ? 0x3cff7a : 0xff3b2f, transparent: true, opacity: 0.22, depthWrite: false }));
        foot.rotation.x = -Math.PI / 2;
        foot.position.set(w / 2, 0.08, h / 2);
        lvl.position.y = 0.15;
        grp.add(lvl, foot);
      } else {
        const model = g.kind === 'monster' ? createMonster(g.type) : createTrap(g.type);
        if (g.kind === 'monster' && g.elite) {
          model.root.scale.setScalar(ELITE.scale);
          model.root.add(createEliteRing());
        }
        if (g.kind === 'trap') model.root.rotation.y = Math.atan2(g.dir.x, g.dir.y);
        if ('actor' in model && model.actor) model.actor.update(0.3);
        ghostify(model.root, g.valid);
        model.root.position.set(0.5, 0, 0.5);
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: g.valid ? 0x3cff7a : 0xff3b2f, transparent: true, opacity: 0.45, depthWrite: false }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(0.5, 0.03, 0.5);
        grp.add(model.root, pad);
      }
      this.ghost = grp;
      this.scene.add(grp);
    }
    if (g.kind === 'room') this.ghost!.position.set(g.room.cell.x * CELL_TILES, 0, g.room.cell.y * CELL_TILES);
    else this.ghost!.position.set(g.tile.x, 0, g.tile.y);
  }

  // ------------------------------------------------------------- picking

  private ray(clientX: number, clientY: number): void {
    const rect = this.gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  private groundAt(clientX: number, clientY: number, height = 0): THREE.Vector3 | null {
    this.ray(clientX, clientY);
    this.ground.constant = -height;
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.ground, hit) ? hit : null;
  }

  /** The tile under the pointer (may be outside the castle). */
  tileAt(clientX: number, clientY: number): TilePos | null {
    const p = this.groundAt(clientX, clientY);
    return p ? { x: Math.floor(p.x), y: Math.floor(p.z) } : null;
  }

  /** The monster or trap under the pointer, if any. */
  placementAt(clientX: number, clientY: number): string | null {
    this.ray(clientX, clientY);
    const hits = this.raycaster.intersectObjects(this.things.children, true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.pid) o = o.parent;
      if (o && o.visible) return o.userData.pid as string;
    }
    return null;
  }

  /** Where a world point lands on screen. */
  toScreen(x: number, y: number, height = 0): { x: number; y: number } {
    const v = new THREE.Vector3(x, height, y).project(this.camera);
    const rect = this.gl.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  // ------------------------------------------------------------- camera

  /** Space the UI covers on the right and top; the castle centres in what's left. */
  setInset(right: number, top: number): void {
    this.inset = { right, top };
    this.resize();
  }

  pan(fromX: number, fromY: number, toX: number, toY: number): void {
    const a = this.groundAt(fromX, fromY);
    const b = this.groundAt(toX, toY);
    if (!a || !b) return;
    this.target.add(a.sub(b));
    this.clampTarget();
    this.place();
  }

  /** Zooms towards a screen point (factor < 1 zooms in). */
  zoom(factor: number, clientX: number, clientY: number): void {
    const before = this.groundAt(clientX, clientY);
    this.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, this.dist * factor));
    this.place();
    const after = this.groundAt(clientX, clientY);
    if (before && after) this.target.add(before.sub(after));
    this.clampTarget();
    this.place();
  }

  /** Fits the camera to the rooms (or the whole grid). */
  frame(castle: Castle): void {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const r of castle.rooms) {
      const f = r.floor ?? 0;
      const st = ROOM_TEMPLATES[r.template]?.stairs;
      if (f !== this.floor && !(st && f + st.dir === this.floor)) continue;
      const { w, h } = this.roomSize(r);
      x0 = Math.min(x0, r.cell.x * CELL_TILES);
      y0 = Math.min(y0, r.cell.y * CELL_TILES);
      x1 = Math.max(x1, r.cell.x * CELL_TILES + w);
      y1 = Math.max(y1, r.cell.y * CELL_TILES + h);
    }
    if (!Number.isFinite(x0)) {
      x0 = 0;
      y0 = 0;
      x1 = MAP_TILES;
      y1 = MAP_TILES;
    }
    // One empty cell of margin so there's room to build.
    x0 = Math.max(0, x0 - CELL_TILES * 0.5);
    x1 = Math.min(MAP_TILES, x1 + CELL_TILES * 0.5);
    this.target.set((x0 + x1) / 2, 0, (y0 + y1) / 2 + 1);
    const span = Math.max(x1 - x0, (y1 - y0) * 1.1);
    const aspect = Math.max(0.6, this.camera.aspect * (1 - this.inset.right / Math.max(1, this.gl.domElement.clientWidth)));
    this.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, (span / Math.min(1.4, aspect)) * 1.45 + 4));
    this.place();
  }

  private clampTarget(): void {
    this.target.x = Math.max(-4, Math.min(MAP_TILES + 4, this.target.x));
    this.target.z = Math.max(-4, Math.min(MAP_TILES + 4, this.target.z));
  }

  private place(): void {
    this.camera.position.copy(this.target).addScaledVector(VIEW_DIR, this.dist);
    this.camera.lookAt(this.target);
    const s = Math.max(16, this.dist * 0.75);
    const sc = this.sun.shadow.camera;
    sc.left = -s;
    sc.right = s;
    sc.top = s;
    sc.bottom = -s;
    sc.near = 1;
    sc.far = 80 + this.dist;
    sc.updateProjectionMatrix();
    this.sun.position.set(this.target.x - 10, 30, this.target.z - 7);
    this.sun.target.position.copy(this.target);
  }

  resize(): void {
    const canvas = this.gl.domElement;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 58 : 42;
    // Shift the picture so the castle sits in the free area left of the palette and below the bar.
    this.camera.setViewOffset(w, h, this.inset.right / 2, -this.inset.top / 2, w, h);
    this.camera.updateProjectionMatrix();
    this.post?.setSize(w, h);
    this.place();
  }

  // ------------------------------------------------------------- loop

  start(): void {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.time += dt;
      for (const b of this.bobbers) b.body.scale.y = 1 + Math.sin(this.time * 2 + b.phase) * 0.03;
      for (const a of this.actors) a.update(dt);
      if (this.vaultLight) this.vaultLight.intensity = 5 + Math.sin(this.time * 3) * 1.2;
      const pulse = 0.6 + Math.sin(this.time * 4) * 0.3;
      for (const m of this.marks.children) if (m.userData.door) ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = pulse;
      this.selectRing.rotation.z = this.time;
      this.torchLights.update(this.target, this.time);
      this.post.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
  }

  dispose(): void {
    this.stop();
    this.offReady();
    this.post.dispose();
    this.camera.clearViewOffset();
    disposeTree(this.scene);
    this.scene.clear();
  }

  /** Exposed for tests and the editor: the last built map. */
  get castleMap(): CastleMap | null {
    return this.map;
  }
}
