// Level geometry shared by the raid view and the castle editor. With the
// KayKit models loaded it builds a real dungeon (levelKit.ts); before that,
// or without them, simple blocks. Torches are lit by a small pool of
// flickering lights that follows the camera (TorchLights), so the number of
// lights never changes and stays cheap on tablets.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { CELL_TILES } from '../core/rooms';
import { createRng } from '../core/rng';
import { assets } from './assets';
import { buildKitLevel } from './levelKit';
import { buildSecretDoors, buildStairs, type SecretDoorView } from './stairs';
import { mat } from './models';
import { buildTileset, type LevelMood } from './world/tileset';
import type { CastleLayout } from '../core/types';

export const WALL_HEIGHT = 1.25;

/** A torch the light pool can light: where the light sits, and its flame (if any) to flicker. */
export interface Torch {
  pos: THREE.Vector3;
  flame: THREE.Object3D | null;
  color?: THREE.Color;
}

export function levelTorches(level: THREE.Object3D): Torch[] {
  return (level.userData.torches as Torch[] | undefined) ?? [];
}

/** Height of the ceiling over a spot, if the level isn't the plain 5 m kind. */
export function levelCeiling(level: THREE.Object3D): ((x: number, z: number) => number) | null {
  return (level.userData.ceiling as ((x: number, z: number) => number) | undefined) ?? null;
}

/** Fog, sky and sun of a painted tileset (null: the old castles). */
export function levelMood(level: THREE.Object3D): LevelMood | null {
  return (level.userData.mood as LevelMood | undefined) ?? null;
}

export function buildLevel(map: CastleMap, layout?: CastleLayout): THREE.Group {
  if (layout?.look) return buildTileset(map, layout);
  const group = assets.ready ? buildKitLevel(map) : buildBasicLevel(map);
  // Stairs and secret doors, for both looks.
  group.add(buildStairs(map));
  group.add(buildCeiling(map));
  const secrets = buildSecretDoors(map);
  for (const s of secrets) group.add(s.root);
  group.userData.secretDoors = secrets;
  return group;
}

/**
 * A ceiling over every room and corridor, at the top of the walls. It faces
 * down only, so it is invisible from above (when the camera is zoomed out
 * past it) and never casts a shadow into the room.
 */
export const CEILING_HEIGHT = 5;
let ceilingMat: THREE.MeshStandardMaterial | null = null;
function buildCeiling(map: CastleMap): THREE.Object3D {
  const open: number[] = [];
  for (let i = 0; i < map.tiles.length; i++) if (map.tiles[i] !== Tile.Wall) open.push(i);
  ceilingMat ??= new THREE.MeshStandardMaterial({ color: 0x2c231c, roughness: 1 });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.02, 1.02).rotateX(Math.PI / 2), ceilingMat, Math.max(1, open.length));
  const m4 = new THREE.Matrix4();
  open.forEach((i, k) => mesh.setMatrixAt(k, m4.makeTranslation((i % map.width) + 0.5, CEILING_HEIGHT, Math.floor(i / map.width) + 0.5)));
  mesh.count = open.length;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = 'ceiling';
  return mesh;
}

/** The secret doors built into a level (the raid sinks them when found). */
export function levelSecretDoors(level: THREE.Object3D): SecretDoorView[] {
  return (level.userData.secretDoors as SecretDoorView[] | undefined) ?? [];
}

function buildBasicLevel(map: CastleMap): THREE.Group {
  const group = new THREE.Group();
  const torches: Torch[] = [];
  group.userData.torches = torches;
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
      if (t === Tile.Pit || t === Tile.Stair) continue;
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
  group.add(floorMesh, grout);

  // The deep below the pits.
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), new THREE.MeshBasicMaterial({ color: 0x07050a }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(map.width / 2, -4, map.height / 2);
  group.add(abyss);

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
  group.add(wallMesh);

  const pillarMat = mat(0x8a7a68, { roughness: 0.8 });
  const pillarGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.9, 10);
  for (const [x, y] of pillars) {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(x + 0.5, 0.95, y + 0.5);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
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
    group.add(top, leg);
    if (rng.next() < 0.35) {
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(x + 0.5, 0.77, y + 0.5);
      group.add(plate);
    }
  }

  // A torch light in the middle of each room cell.
  const seen = new Set<string>();
  for (const [x, y] of floors) {
    const cx = Math.floor(x / CELL_TILES);
    const cy = Math.floor(y / CELL_TILES);
    const key = `${cx},${cy}`;
    if (seen.has(key)) continue;
    seen.add(key);
    torches.push({ pos: new THREE.Vector3(cx * CELL_TILES + 6.5, 2.2, cy * CELL_TILES + 6.5), flame: null });
  }
  return group;
}

/**
 * A fixed pool of warm point lights placed at the torches nearest the camera,
 * flickering. Same light count always, so materials never recompile.
 */
export class TorchLights {
  private pool: THREE.PointLight[] = [];
  private home: THREE.Color[] = [];
  private torches: Torch[] = [];
  private lit: (Torch | null)[] = [];
  private nextPick = 0;
  private flicker = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  constructor(
    scene: THREE.Scene,
    count = 8,
    private intensity = 3.4,
    private range = 9,
  ) {
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xff9440, 0, range, 1.6);
      this.home.push(l.color.clone());
      scene.add(l);
      this.pool.push(l);
      this.lit.push(null);
    }
  }

  setLevel(level: THREE.Object3D): void {
    this.torches = levelTorches(level);
    this.nextPick = 0;
  }

  update(target: THREE.Vector3, t: number): void {
    if (t >= this.nextPick) {
      this.nextPick = t + 0.3;
      const near = [...this.torches].sort((a, b) => a.pos.distanceToSquared(target) - b.pos.distanceToSquared(target)).slice(0, this.pool.length);
      this.pool.forEach((l, i) => {
        const torch = near[i] ?? null;
        this.lit[i] = torch;
        if (torch) {
          l.position.copy(torch.pos);
          l.color.copy(torch.color ?? this.home[i]!);
        }
      });
    }
    this.pool.forEach((l, i) => {
      const torch = this.lit[i];
      if (!torch) {
        l.intensity = 0;
        return;
      }
      // Two sines at odd rates make a lively, never-repeating flicker.
      const k = 0.82 + 0.1 * Math.sin(t * 9.3 + i * 1.7) + 0.08 * Math.sin(t * 23.1 + i * 4.1);
      this.flicker[i] = k;
      l.intensity = this.intensity * k;
      if (torch.flame) torch.flame.scale.setScalar(0.85 + (k - 0.82) * 1.6);
    });
  }
}
