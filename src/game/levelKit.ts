// A real dungeon from the KayKit kit (CC0): stone floor tiles with cracks and
// weeds, brick walls with shelves, windows and arches, pillars, set tables,
// banners and mounted torches. One InstancedMesh per piece part keeps it to a
// few dozen draw calls even for a 16-room castle.
//
// KayKit's grid is 2 units per floor tile and 4 per wall; one game tile is one
// unit, so everything is scaled by 1/2. Walls are squashed a little so the
// raid camera sees over them, and the walls between the camera and the room
// (south side) are cut low, as in Torchlight and Diablo.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { createRng } from '../core/rng';
import { pieceParts } from './assets';
import type { Torch } from './level';

const S = 0.5;
/** Wall height factor (of KayKit's 4 units, after S) by the side the room is on. */
const WALL_Y = { N: 0.42, E: 0.36, W: 0.36, S: 0.12 } as const;
type Dir = keyof typeof WALL_Y;
/** Where the wall tile is, seen from the floor tile. */
const STEP: Record<Dir, [number, number]> = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] };
/** Turns the wall so its decorated front (+z) faces the room. */
const YAW: Record<Dir, number> = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 };

let glowTexture: THREE.Texture | null = null;
function glow(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,240,200,1)');
  grad.addColorStop(0.25, 'rgba(255,170,60,0.85)');
  grad.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export function buildKitLevel(map: CastleMap): THREE.Group {
  const group = new THREE.Group();
  const torches: Torch[] = [];
  group.userData.torches = torches;
  const rng = createRng(4321);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? Tile.Wall : (map.tiles[y * map.width + x] as number));
  const isWall = (x: number, y: number) => at(x, y) === Tile.Wall;
  const open = (x: number, y: number) => !isWall(x, y);
  const hash = (x: number, y: number, k = 0) => {
    let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const instances = new Map<string, THREE.Matrix4[]>();
  const add = (piece: string, m: THREE.Matrix4) => {
    let list = instances.get(piece);
    if (!list) instances.set(piece, (list = []));
    list.push(m);
  };
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const place = (x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw).clone(), new THREE.Vector3(sx, sy, sz));

  // ---------------------------------------------------------------- floors
  // Mostly clean stone, now and then a crack, weeds or bones.
  const pickFloor = (h: number) =>
    h < 0.8 ? 'floor_tile_small' : h < 0.87 ? 'floor_tile_small_broken_A' : h < 0.93 ? 'floor_tile_small_broken_B' : h < 0.965 ? 'floor_tile_small_weeds_A' : h < 0.985 ? 'floor_tile_small_weeds_B' : 'floor_tile_small_decorated';
  const slabs: [number, number][] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = at(x, y);
      if (t === Tile.Wall || t === Tile.Pit) continue;
      const h = hash(x, y);
      add(pickFloor(h), place(x + 0.5, 0, y + 0.5, Math.floor(hash(x, y, 1) * 4) * (Math.PI / 2), S, S, S));
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx!, y + dy!) === Tile.Pit)) slabs.push([x, y]);
      if (t === Tile.Pillar) add(hash(x, y, 2) < 0.3 ? 'pillar_decorated' : 'pillar', place(x + 0.5, 0, y + 0.5, 0, 0.42, 0.42, 0.42));
      if (t === Tile.Table) {
        const r = hash(x, y, 3);
        add(r < 0.45 ? 'table_medium_decorated_A' : r < 0.6 ? 'table_medium_broken' : 'table_medium', place(x + 0.5, 0, y + 0.5, Math.floor(hash(x, y, 4) * 2) * (Math.PI / 2), S, S, S));
      }
    }
  }
  // Stone under the floor at pit edges, so the drop has a side.
  if (slabs.length > 0) {
    const slab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.9, 1), new THREE.MeshStandardMaterial({ color: 0x4a3f36, roughness: 0.95 }), slabs.length);
    const m = new THREE.Matrix4();
    slabs.forEach(([x, y], i) => slab.setMatrixAt(i, m.makeTranslation(x + 0.5, -0.47, y + 0.5)));
    slab.receiveShadow = true;
    group.add(slab);
  }
  // The deep below the pits.
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(map.width, map.height), new THREE.MeshBasicMaterial({ color: 0x050307 }));
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(map.width / 2, -4, map.height / 2);
  group.add(abyss);

  // ---------------------------------------------------------------- walls
  // Every floor edge that touches a wall tile, grouped into straight runs.
  const runs = new Map<string, number[]>();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!open(x, y)) continue;
      for (const d of ['N', 'S', 'W', 'E'] as Dir[]) {
        const [dx, dy] = STEP[d];
        if (!isWall(x + dx, y + dy)) continue;
        const key = d === 'N' || d === 'S' ? `${d}:${y}` : `${d}:${x}`;
        let list = runs.get(key);
        if (!list) runs.set(key, (list = []));
        list.push(d === 'N' || d === 'S' ? x : y);
      }
    }
  }
  const FULL = ['wall', 'wall', 'wall', 'wall', 'wall', 'wall_cracked', 'wall_cracked', 'wall_window_closed', 'wall_arched', 'wall_broken'];
  const BANNERS = ['banner_patternA_red', 'banner_shield_red', 'banner_thin_yellow', 'banner_red', 'banner_triple_red', 'banner_patternB_blue'];
  const flameMat = new THREE.SpriteMaterial({ map: glow(), color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  let torchCount = 0;

  for (const [key, coords] of runs) {
    const [d, lineStr] = key.split(':') as [Dir, string];
    const line = Number(lineStr);
    coords.sort((a, b) => a - b);
    const horizontal = d === 'N' || d === 'S';
    const ys = WALL_Y[d];
    const yaw = YAW[d];
    // Wall centre line: a quarter tile into the wall tile.
    const across = d === 'N' ? line - 0.25 : d === 'S' ? line + 1.25 : d === 'W' ? line - 0.25 : line + 1.25;
    const front = new THREE.Vector3(...(d === 'N' ? [0, 0, 1] : d === 'S' ? [0, 0, -1] : d === 'W' ? [1, 0, 0] : [-1, 0, 0]) as [number, number, number]);
    const at3 = (along: number) => (horizontal ? new THREE.Vector3(along, 0, across) : new THREE.Vector3(across, 0, along));
    let i = 0;
    let sinceTorch = 2;
    while (i < coords.length) {
      const c = coords[i]!;
      const pair = coords[i + 1] === c + 1;
      if (pair) {
        // Two tiles: one full wall piece centred on the seam.
        const pos = at3(c + 1);
        const h = hash(c, line, d.charCodeAt(0));
        let piece = FULL[Math.floor(h * FULL.length)]!;
        if (d === 'N' && h > 0.93) piece = 'wall_shelves';
        if (d === 'S') piece = 'wall';
        const m = place(pos.x, 0, pos.z, yaw, S, ys, S);
        add(piece, m);
        const wallTop = 4 * ys;
        // Torches on the walls you see, about every fourth tile.
        if (d !== 'S' && sinceTorch >= (d === 'N' ? 3 : 4) && piece !== 'wall_window_closed' && piece !== 'wall_shelves') {
          sinceTorch = 0;
          const tp = pos.clone().addScaledVector(front, 0.25);
          tp.y = wallTop * 0.62;
          add('torch_mounted', place(tp.x, tp.y, tp.z, yaw, S, S, S));
          const flame = new THREE.Sprite(flameMat);
          flame.position.copy(tp).addScaledVector(front, 0.18);
          flame.position.y += 0.3;
          flame.scale.setScalar(0.55);
          group.add(flame);
          torches.push({ pos: flame.position.clone().addScaledVector(front, 0.35), flame });
          torchCount++;
        } else if (d === 'N' && piece === 'wall' && h < 0.28) {
          add(BANNERS[Math.floor(hash(c, line, 9) * BANNERS.length)]!, m);
        } else if (d !== 'S' && h > 0.86 && h < 0.93) {
          const sp = pos.clone().addScaledVector(front, 0.3);
          add('sword_shield', place(sp.x, wallTop * 0.55, sp.z, yaw, 0.32, 0.32, 0.32));
        }
        sinceTorch += 2;
        i += 2;
      } else {
        // One tile: half a wall. Its mesh runs from 0 to 2 units along its x axis.
        const startAlong = d === 'N' || d === 'E' ? c : c + 1;
        const pos = at3(startAlong);
        add('wall_half', place(pos.x, 0, pos.z, yaw, S, ys, S));
        sinceTorch += 1;
        i += 1;
      }
    }
  }

  // Inside corners: a stone block fills the notch where two walls meet.
  const corners = new Set<string>();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!open(x, y)) continue;
      for (const [vx, hx] of [['N', 'W'], ['N', 'E'], ['S', 'W'], ['S', 'E']] as [Dir, Dir][]) {
        const [ax, ay] = STEP[vx];
        const [bx, by] = STEP[hx];
        if (!isWall(x + ax, y + ay) || !isWall(x + bx, y + by)) continue;
        const cx = x + (bx > 0 ? 1.25 : -0.25);
        const cz = y + (ay > 0 ? 1.25 : -0.25);
        const key = `${cx},${cz}`;
        if (corners.has(key)) continue;
        corners.add(key);
        const ys = Math.max(WALL_Y[vx], WALL_Y[hx]);
        // wall_half spans 0..2 units in x: start it a quarter tile to the left of the centre.
        add('wall_half', place(cx - 0.25, 0, cz, 0, 0.25, ys, S));
      }
    }
  }

  // ---------------------------------------------------------------- instancing
  const tmp = new THREE.Matrix4();
  for (const [piece, mats] of instances) {
    for (const part of pieceParts(piece)) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, mats.length);
      mats.forEach((m, k) => mesh.setMatrixAt(k, tmp.multiplyMatrices(m, part.matrix)));
      mesh.castShadow = !piece.startsWith('floor');
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  group.userData.torchCount = torchCount;
  void rng;
  return group;
}
