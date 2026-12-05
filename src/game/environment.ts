// What the castle sits in, as in Mighty Quest: each room cell rests on a
// jagged rock that hangs over a sea of clouds at dusk. Between the rooms the
// rock top is grassy ground with autumn trees, lanterns, fences and the odd
// grave. Purely decoration: nothing here touches the simulation.

import * as THREE from 'three';
import { addGrime } from './surface';
import { floorAt, Tile, type CastleMap } from '../core/castleMap';
import { CELL_TILES } from '../core/rooms';
import { pieceParts } from './assets';

const ROCK = new THREE.MeshStandardMaterial({ color: 0x6a5a4c, roughness: 0.95, flatShading: true });
const EARTH = new THREE.MeshStandardMaterial({ color: 0x46502a, roughness: 1 });
/** The cellar is cut into wet bedrock; the tower stands on slate roofs. */
const BEDROCK = new THREE.MeshStandardMaterial({ color: 0x1d1814, roughness: 1, flatShading: true });
const SLATE = new THREE.MeshStandardMaterial({ color: 0x3b3a44, roughness: 0.8 });
addGrime(ROCK, { grime: 0.5, bump: 1.1, tone: 0.8, damp: 0.2 });
addGrime(EARTH, { grime: 0.7, bump: 0.9, tone: 0.85, damp: 0.1 });

function hash(x: number, y: number, k = 0): number {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A jagged upside-down cone of rock under one cell. */
function rockGeometry(seed: number, radius: number, depth: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius * 0.12, depth, 10, 5, false);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Leave the top rim flat so it meets the floor; roughen the rest.
    const k = 1 - (y + depth / 2) / depth;
    const n = hash(Math.round(pos.getX(i) * 10), Math.round(pos.getZ(i) * 10), seed + Math.round(y * 10));
    pos.setX(i, pos.getX(i) * (1 + (n - 0.5) * 0.35 * Math.min(1, k * 3)));
    pos.setZ(i, pos.getZ(i) * (1 + (hash(i, seed) - 0.5) * 0.35 * Math.min(1, k * 3)));
    pos.setY(i, y + (n - 0.5) * 1.2 * k);
  }
  g.computeVertexNormals();
  return g;
}

let cloudTexture: THREE.Texture | null = null;
function cloudTex(): THREE.Texture {
  if (cloudTexture) return cloudTexture;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const x = 30 + Math.random() * 68;
    const y = 40 + Math.random() * 48;
    const r = 18 + Math.random() * 26;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  cloudTexture = new THREE.CanvasTexture(c);
  cloudTexture.colorSpace = THREE.SRGBColorSpace;
  return cloudTexture;
}

/** The dusk sky: warm haze below the horizon, deep blue above. */
export function skyDome(): THREE.Mesh {
  // Follows the camera (see renderer); inside the far plane.
  const geo = new THREE.SphereGeometry(150, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x1c2a4e) },
      horizon: { value: new THREE.Color(0xd98a52) },
      bottom: { value: new THREE.Color(0x5a3a3a) },
    },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.6)) : mix(horizon, bottom, pow(-h, 0.5));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  return dome;
}

export interface Environment {
  group: THREE.Group;
  /** Drifts the clouds. */
  update(t: number): void;
}

export function buildEnvironment(map: CastleMap): Environment {
  const group = new THREE.Group();

  // Which cells hold a room?
  const cells = new Set<string>();
  for (let i = 0; i < map.roomOf.length; i++) {
    if ((map.roomOf[i] as number) < 0) continue;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    cells.add(`${Math.floor(x / CELL_TILES)},${Math.floor(y / CELL_TILES)}`);
  }

  const floorOf = (x: number) => floorAt(map, x).floor;
  // Cells with a stair well going down: no rock there, or it would fill the well.
  const wells = new Set(map.stairs.filter((s) => s.descends).map((s) => `${Math.floor(s.mouth.x / CELL_TILES)},${Math.floor(s.mouth.y / CELL_TILES)}`));
  // Rock under every cell of the castle floor (the cellar is inside it, the tower above it).
  for (const key of cells) {
    const [cx, cy] = key.split(',').map(Number) as [number, number];
    if (floorOf(cx * CELL_TILES) !== 0 || wells.has(key)) continue;
    const depth = 10 + hash(cx, cy) * 8;
    const rock = new THREE.Mesh(rockGeometry(cx * 7 + cy, CELL_TILES * 0.74, depth), ROCK);
    rock.position.set(cx * CELL_TILES + CELL_TILES / 2, -0.62 - depth / 2, cy * CELL_TILES + CELL_TILES / 2);
    rock.rotation.y = hash(cx, cy, 3) * Math.PI;
    rock.receiveShadow = true;
    group.add(rock);
  }
  // Grassy ground level with the floor wherever there is no room, and darkness down the pits.
  const ground: number[] = [];
  const bedrock: number[] = [];
  const slate: number[] = [];
  const holes: number[] = [];
  for (let i = 0; i < map.tiles.length; i++) {
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    if (!cells.has(`${Math.floor(x / CELL_TILES)},${Math.floor(y / CELL_TILES)}`)) continue;
    if (map.tiles[i] === Tile.Wall) {
      const f = floorOf(x);
      (f < 0 ? bedrock : f > 0 ? slate : ground).push(i);
    }
    if (map.tiles[i] === Tile.Pit) holes.push(i);
  }
  const m4 = new THREE.Matrix4();
  if (ground.length) {
    const earth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 1), EARTH, ground.length);
    ground.forEach((i, k) => {
      // A little unevenness so it reads as ground, not a table top.
      const y = -0.33 - hash(i, 5) * 0.06;
      earth.setMatrixAt(k, m4.makeTranslation((i % map.width) + 0.5, y, Math.floor(i / map.width) + 0.5));
    });
    earth.receiveShadow = true;
    group.add(earth);
  }
  for (const [list, mat, top] of [
    [bedrock, BEDROCK, 0.35],
    [slate, SLATE, -0.15],
  ] as const) {
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.6, 1), mat, list.length);
    list.forEach((i, k) => mesh.setMatrixAt(k, m4.makeTranslation((i % map.width) + 0.5, top - 0.3 - hash(i, 5) * 0.08, Math.floor(i / map.width) + 0.5)));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (holes.length) {
    const dark = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050307 }), holes.length);
    holes.forEach((i, k) => dark.setMatrixAt(k, m4.makeTranslation((i % map.width) + 0.5, -0.6, Math.floor(i / map.width) + 0.5)));
    group.add(dark);
  }

  // Nature on the ground between rooms: only tiles well away from any floor.
  const floorNear = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= map.width || yy >= map.height) continue;
        if (map.tiles[yy * map.width + xx] !== Tile.Wall) return true;
      }
    return false;
  };
  const props = new Map<string, THREE.Matrix4[]>();
  const put = (name: string, x: number, y: number, s: number, yaw: number) => {
    let l = props.get(name);
    if (!l) props.set(name, (l = []));
    l.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)));
  };
  const TREES = ['tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_large', 'tree_pine_yellow_medium', 'tree_dead_large', 'tree_dead_medium'];
  for (let y = 1; y < map.height - 1; y += 3) {
    for (let x = 1; x < map.width - 1; x += 3) {
      const cell = `${Math.floor(x / CELL_TILES)},${Math.floor(y / CELL_TILES)}`;
      if (!cells.has(cell) || map.tiles[y * map.width + x] !== Tile.Wall || floorNear(x, y, 2) || floorOf(x) !== 0) continue;
      const h = hash(x, y, 11);
      const jx = x + 0.5 + (hash(x, y, 12) - 0.5) * 1.6;
      const jy = y + 0.5 + (hash(x, y, 13) - 0.5) * 1.6;
      if (h < 0.55) put(TREES[Math.floor(hash(x, y, 14) * TREES.length)]!, jx, jy, 0.3 + hash(x, y, 15) * 0.15, hash(x, y, 16) * Math.PI * 2);
      else if (h < 0.62) put('lantern_standing', jx, jy, 0.7, 0);
      else if (h < 0.67) put('gravestone', jx, jy, 0.45, hash(x, y, 17) * 0.6 - 0.3);
      else if (h < 0.7) put('pumpkin_orange', jx, jy, 0.5, hash(x, y, 18) * 6);
    }
  }
  const tmp = new THREE.Matrix4();
  for (const [name, mats] of props) {
    for (const part of pieceParts(name)) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, mats.length);
      mats.forEach((m, i) => mesh.setMatrixAt(i, tmp.multiplyMatrices(m, part.matrix)));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  // A sea of clouds below, and a few drifting banks.
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex(), color: 0xffd2b0, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const banks: THREE.Mesh[] = [];
  const cx = map.width / 2;
  const cz = map.height / 2;
  for (let i = 0; i < 26; i++) {
    const size = 40 + hash(i, 1) * 60;
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(size, size), cloudMat);
    bank.rotation.x = -Math.PI / 2;
    bank.rotation.z = hash(i, 2) * Math.PI;
    const a = hash(i, 3) * Math.PI * 2;
    const r = hash(i, 4) * 140;
    bank.position.set(cx + Math.cos(a) * r, -16 - hash(i, 5) * 14, cz + Math.sin(a) * r);
    bank.userData.speed = 0.4 + hash(i, 6) * 0.6;
    banks.push(bank);
    group.add(bank);
  }
  return {
    group,
    update(t: number) {
      for (const b of banks) b.position.x += Math.sin(t * 0.02 + b.position.z) * 0.002 + (b.userData.speed as number) * 0.004;
    },
  };
}
