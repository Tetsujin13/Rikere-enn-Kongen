// Floor decals for a lived-in dungeon (Torchlight scatters them everywhere):
// soot and dirt, cracks, old stains, moss, scorch marks, puddles and worn
// red rugs down the middle of big rooms. Drawn on canvases at start, lit
// like the floor, a few per room, always in the same places for a castle.

import * as THREE from 'three';
import { Tile, type CastleMap } from '../core/castleMap';
import { createRng, type Rng } from '../core/rng';

type Kind = 'dirt' | 'crack' | 'stain' | 'moss' | 'scorch' | 'puddle' | 'rug';

function canvas(size: number, draw: (g: CanvasRenderingContext2D, rng: Rng) => void, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  draw(g, createRng(seed));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const blotch = (g: CanvasRenderingContext2D, rng: Rng, color: [number, number, number], alpha: number, count: number, size: number) => {
  for (let i = 0; i < count; i++) {
    const x = 128 + (rng.next() - 0.5) * 140;
    const y = 128 + (rng.next() - 0.5) * 140;
    const r = size * (0.4 + rng.next() * 0.8);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${color.join(',')},${alpha})`);
    grad.addColorStop(1, `rgba(${color.join(',')},0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
};

const DRAW: Record<Exclude<Kind, 'rug'>, (g: CanvasRenderingContext2D, rng: Rng) => void> = {
  dirt: (g, rng) => blotch(g, rng, [20, 14, 8], 0.35, 16, 46),
  stain: (g, rng) => {
    blotch(g, rng, [70, 10, 8], 0.4, 7, 34);
    blotch(g, rng, [30, 6, 4], 0.3, 5, 20);
  },
  moss: (g, rng) => {
    blotch(g, rng, [40, 70, 22], 0.45, 14, 30);
    blotch(g, rng, [70, 100, 30], 0.3, 10, 14);
  },
  scorch: (g, rng) => {
    blotch(g, rng, [6, 4, 3], 0.7, 3, 70);
    blotch(g, rng, [40, 18, 6], 0.25, 8, 30);
  },
  puddle: (g, rng) => blotch(g, rng, [10, 16, 22], 0.55, 6, 48),
  crack: (g, rng) => {
    g.strokeStyle = 'rgba(8,6,5,0.85)';
    g.lineCap = 'round';
    const branch = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      let px = x;
      let py = y;
      for (let i = 0; i < len; i++) {
        a += (rng.next() - 0.5) * 0.8;
        const nx = px + Math.cos(a) * 9;
        const ny = py + Math.sin(a) * 9;
        g.lineWidth = Math.max(0.6, w * (1 - i / len));
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(nx, ny);
        g.stroke();
        px = nx;
        py = ny;
        if (depth > 0 && rng.next() < 0.18) branch(px, py, a + (rng.next() - 0.5) * 2, len / 2, w * 0.6, depth - 1);
      }
    };
    for (let k = 0; k < 2; k++) branch(128, 128, rng.next() * Math.PI * 2, 12, 3, 2);
  },
};

function rugTexture(): THREE.CanvasTexture {
  return canvas(
    256,
    (g, rng) => {
      g.fillStyle = '#5a1410';
      g.fillRect(0, 0, 256, 256);
      // Border and a diamond pattern, worn.
      g.strokeStyle = '#b08a3a';
      g.lineWidth = 8;
      g.strokeRect(18, 0, 220, 256);
      g.lineWidth = 3;
      g.strokeRect(32, 0, 192, 256);
      g.fillStyle = '#7a2016';
      for (let y = 20; y < 256; y += 56) {
        g.beginPath();
        g.moveTo(128, y);
        g.lineTo(168, y + 28);
        g.lineTo(128, y + 56);
        g.lineTo(88, y + 28);
        g.closePath();
        g.fill();
      }
      for (let i = 0; i < 2400; i++) {
        g.fillStyle = `rgba(0,0,0,${rng.next() * 0.12})`;
        g.fillRect(rng.next() * 256, rng.next() * 256, 2, 2);
      }
    },
    77,
  );
}

let textures: Map<Kind, THREE.CanvasTexture> | null = null;
function decalTextures(): Map<Kind, THREE.CanvasTexture> {
  if (textures) return textures;
  textures = new Map();
  let seed = 1;
  for (const k of Object.keys(DRAW) as Exclude<Kind, 'rug'>[]) textures.set(k, canvas(256, DRAW[k], seed++ * 97));
  textures.set('rug', rugTexture());
  return textures;
}

const WEIGHTS: [Kind, number][] = [
  ['dirt', 0.34],
  ['crack', 0.22],
  ['stain', 0.1],
  ['moss', 0.14],
  ['scorch', 0.08],
  ['puddle', 0.12],
];

/** The decals for a castle: one InstancedMesh per kind. */
export function buildDecals(map: CastleMap, seed = 9137): THREE.Group {
  const group = new THREE.Group();
  const rng = createRng(seed);
  const tex = decalTextures();
  const floor = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.tiles[y * map.width + x] === Tile.Floor;
  const lists = new Map<Kind, THREE.Matrix4[]>();
  const push = (k: Kind, m: THREE.Matrix4) => {
    let l = lists.get(k);
    if (!l) lists.set(k, (l = []));
    l.push(m);
  };
  const q = new THREE.Quaternion();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (!floor(x, y) || rng.next() > 0.085) continue;
      let r = rng.next();
      let kind: Kind = 'dirt';
      for (const [k, w] of WEIGHTS) {
        if (r < w) {
          kind = k;
          break;
        }
        r -= w;
      }
      const size = 1.2 + rng.next() * 2.2;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng.next() * Math.PI * 2).multiply(flat);
      push(kind, new THREE.Matrix4().compose(new THREE.Vector3(x + 0.5, 0.012 + rng.next() * 0.004, y + 0.5), q.clone(), new THREE.Vector3(size, size, 1)));
    }
  }
  // Rugs down the middle of each room, from door to door, where the floor is open.
  const rooms = new Map<number, { minX: number; maxX: number; minY: number; maxY: number }>();
  for (let i = 0; i < map.roomOf.length; i++) {
    const r = map.roomOf[i] as number;
    if (r < 0) continue;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    const b = rooms.get(r) ?? { minX: x, maxX: x, minY: y, maxY: y };
    b.minX = Math.min(b.minX, x);
    b.maxX = Math.max(b.maxX, x);
    b.minY = Math.min(b.minY, y);
    b.maxY = Math.max(b.maxY, y);
    rooms.set(r, b);
  }
  for (const [room, b] of rooms) {
    if ((room * 7919 + seed) % 3 !== 0) continue;
    const cx = Math.floor((b.minX + b.maxX) / 2);
    const cy = Math.floor((b.minY + b.maxY) / 2);
    const vertical = (room % 2 === 0) as boolean;
    // Longest clear run through the centre.
    let a = 0;
    let z = 0;
    const clear = (t: number) => (vertical ? floor(cx, cy + t) && floor(cx - 1, cy + t) && floor(cx + 1, cy + t) : floor(cx + t, cy) && floor(cx + t, cy - 1) && floor(cx + t, cy + 1));
    while (clear(a - 1) && a > -10) a--;
    while (clear(z + 1) && z < 10) z++;
    const len = z - a + 1;
    if (len < 6) continue;
    const mid = (a + z + 1) / 2;
    const pos = vertical ? new THREE.Vector3(cx + 0.5, 0.016, cy + mid) : new THREE.Vector3(cx + mid, 0.016, cy + 0.5);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), vertical ? 0 : Math.PI / 2).multiply(flat);
    push('rug', new THREE.Matrix4().compose(pos, q.clone(), new THREE.Vector3(2.6, len - 1, 1)));
  }
  const plane = new THREE.PlaneGeometry(1, 1);
  for (const [kind, list] of lists) {
    const t = tex.get(kind)!;
    if (kind === 'rug') {
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, 3);
    }
    const mat = new THREE.MeshStandardMaterial({
      map: t,
      transparent: kind !== 'rug',
      depthWrite: false,
      roughness: kind === 'puddle' ? 0.15 : 0.95,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.InstancedMesh(plane, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    group.add(mesh);
  }
  return group;
}
