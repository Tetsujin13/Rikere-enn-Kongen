// Trees that have grown: a trunk with roots that parts into limbs, branches
// and twigs, with sprays of small leaves (or needles) at the ends. Three of
// each kind, grown once and drawn many times, and a lighter twin for afar.

import * as THREE from 'three';
import { painted } from '../textures';
import { cutAway, flicker, hash, heroAt, ONLY_TWO, SEE_THROUGH, worldTime } from './kit';

type Kind = 'eik' | 'host' | 'gran' | 'snogran';
export const isTree = (part: string): part is Kind => part === 'eik' || part === 'host' || part === 'gran' || part === 'snogran';
const VARIANTS = 3;
interface Spray { at: THREE.Vector3; dir: THREE.Vector3; size: number }
interface Grown { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry; plainWood: THREE.BufferGeometry; plainLeaves: THREE.BufferGeometry }

const COLORS: Record<Kind, number[]> = {
  eik: [0x74a840, 0x8cc04e, 0x64983a, 0xa2d062, 0x7cb246],
  host: [0xf0983a, 0xe07038, 0xffba44, 0xcc5a34, 0xffcc58],
  gran: [0x4a8656, 0x5a9a5e, 0x42784c, 0x6cac66],
  snogran: [0x6a9a8a, 0x7cac98, 0x5e8a7c, 0x8cbca8],
};

/** A dead simple stream of numbers for growing. */
function stream(seed: number): () => number {
  let i = 0;
  return () => hash(seed, ++i, 5);
}

/** Bark round a bent line, thinner towards the end. */
function tube(out: { pos: number[]; nor: number[]; uv: number[]; idx: number[] }, line: THREE.Vector3[], radius: (t: number) => number, sides: number, roots = false): void {
  const base = out.pos.length / 3, d = new THREE.Vector3(), u = new THREE.Vector3(1, 0, 0.01), v = new THREE.Vector3();
  let run = 0;
  line.forEach((p, i) => {
    d.subVectors(line[Math.min(line.length - 1, i + 1)]!, line[Math.max(0, i - 1)]!).normalize();
    u.addScaledVector(d, -u.dot(d)).normalize();
    v.crossVectors(d, u);
    if (i) run += p.distanceTo(line[i - 1]!);
    const t = i / (line.length - 1), r = radius(t);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      // Roots spread at the foot, and old bark is never quite round.
      const foot = roots ? Math.max(0, 1 - p.y / 0.75) : 0;
      const q = r * (1 + (roots ? 0.1 * Math.sin(a * 3 + p.y * 1.3) : 0) + foot * foot * (0.45 + 0.75 * Math.max(0, Math.sin(a * 5 + 0.7))));
      const x = u.x * Math.cos(a) + v.x * Math.sin(a), y = u.y * Math.cos(a) + v.y * Math.sin(a), z = u.z * Math.cos(a) + v.z * Math.sin(a);
      out.pos.push(p.x + x * q, p.y + y * q, p.z + z * q);
      out.nor.push(x, y, z);
      out.uv.push((k / sides) * Math.max(1, Math.round(r * 5)), run * 0.36);
    }
    if (i) for (let k = 0; k < sides; k++) {
      const a = base + (i - 1) * (sides + 1) + k, b = a + sides + 1;
      out.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  });
}

function geometryOf(o: { pos: number[]; nor: number[]; uv: number[]; idx: number[]; col?: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  if (o.col) g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
  g.setIndex(o.idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  g.userData.shared = true;
  return g;
}

/** Oak and its like: limbs that spread and lift towards the light. */
function broad(seed: number): { limbs: [THREE.Vector3[], number, number, number][]; sprays: Spray[]; mid: THREE.Vector3 } {
  const r = stream(seed), limbs: [THREE.Vector3[], number, number, number][] = [], sprays: Spray[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, thick: number, depth: number) => {
    const n = depth === 0 ? 7 : depth === 1 ? 5 : 4, line = [from.clone()], d = dir.clone(), p = from.clone();
    for (let i = 1; i <= n; i++) {
      const bend = depth === 0 ? 0.13 : 0.34;
      d.add(new THREE.Vector3((r() - 0.5) * bend, depth === 0 ? 0.12 : 0.1 + (depth > 1 ? 0.03 : 0.07), (r() - 0.5) * bend)).normalize();
      p.addScaledVector(d, len / n);
      line.push(p.clone());
    }
    const end = depth === 0 ? thick * 0.55 : thick * 0.3;
    limbs.push([line, thick, end, depth]);
    if (depth >= 2) {
      for (const t of depth === 2 ? [0.45, 0.72, 1] : [0.6, 1]) sprays.push({ at: line[Math.round(t * n)]!.clone(), dir: d.clone(), size: 0.62 + r() * 0.26 });
      if (depth === 3) return;
    }
    const kids = depth === 0 ? 5 : depth === 1 ? 5 : 2, turn = r() * 6.28;
    for (let k = 0; k < kids; k++) {
      const t = depth === 0 ? 0.62 + 0.38 * (k / (kids - 1)) : 0.35 + 0.65 * ((k + 1) / kids);
      const at = line[Math.min(n, Math.round(t * n))]!, a = turn + k * 2.4 + (r() - 0.5) * 0.5;
      const open = depth === 0 ? 1.0 - 0.45 * t + r() * 0.2 : 0.7 + r() * 0.35;
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      side.addScaledVector(d, -side.dot(d)).normalize();
      const nd = d.clone().multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open));
      if (nd.y < 0.05) nd.y = 0.05 + r() * 0.15;
      grow(at, nd.normalize(), len * (depth === 0 ? 0.72 + r() * 0.16 : 0.58 + r() * 0.16), (thick + (end - thick) * t) * (depth === 0 ? 0.62 : 0.6), depth + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3((r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.16).normalize(), 3.5 + r() * 0.7, 0.3 + r() * 0.06, 0);
  const mid = sprays.reduce((q, s) => q.add(s.at), new THREE.Vector3()).divideScalar(sprays.length);
  return { limbs, sprays, mid };
}

/** Spruce: a straight stem, and skirts of drooping branches that shorten towards the top. */
function needle(seed: number): { limbs: [THREE.Vector3[], number, number, number][]; sprays: Spray[]; mid: THREE.Vector3 } {
  const r = stream(seed), H = 8.4 + r() * 1.8, limbs: [THREE.Vector3[], number, number, number][] = [], sprays: Spray[] = [];
  const lean = new THREE.Vector3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
  const stem = (y: number) => new THREE.Vector3(lean.x * (y / H) ** 2, y, lean.z * (y / H) ** 2);
  limbs.push([[-0.25, 0.4, 1.2, 2.6, 4.4, 6.2, H].map(stem), 0.25, 0.02, 0]);
  let turn = 0;
  for (let y = 1.15; y < H - 0.25; ) {
    const t = y / H, reach = (1 - t) ** 0.85 * (2.35 + r() * 0.35) + 0.16, n = Math.max(4, Math.round(8 - t * 3));
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * 6.283 + (r() - 0.5) * 0.35, len = reach * (0.82 + r() * 0.3), up = 0.18 + t * 0.7;
      const line = [0, 0.35, 0.7, 1].map((q) => stem(y + (r() - 0.5) * 0.06).add(new THREE.Vector3(Math.cos(a) * len * q, up * len * q * (1 - q) * 1.2 - 0.34 * len * q * q * (1 - t * 0.8), Math.sin(a) * len * q)));
      if (len > 0.8) limbs.push([line, 0.05, 0.012, 2]);
      const steps = Math.max(1, Math.round(len / 0.5));
      for (let s = 1; s <= steps; s++) {
        const q = s / steps, i = Math.min(2, Math.floor(q * 3)), w = q * 3 - i;
        const at = line[i]!.clone().lerp(line[i + 1]!, w), dir = line[i + 1]!.clone().sub(line[i]!).normalize();
        sprays.push({ at: at.addScaledVector(dir, -0.12), dir, size: (0.5 + 0.34 * (1 - q * 0.55)) * (0.75 + (1 - t) * 0.35) });
      }
    }
    turn += 0.9;
    y += 0.34 + (1 - t) * 0.22;
  }
  sprays.push({ at: stem(H - 0.35), dir: new THREE.Vector3(0, 1, 0), size: 0.42 });
  return { limbs, sprays, mid: new THREE.Vector3(0, H * 0.42, 0) };
}

const grown = new Map<string, Grown>();
function treeOf(kind: Kind, v: number): Grown {
  const key = `${kind}${v}`, known = grown.get(key);
  if (known) return known;
  const spruce = kind === 'gran' || kind === 'snogran';
  const { limbs, sprays, mid } = spruce ? needle(700 + v * 31) : broad((kind === 'eik' ? 100 : 400) + v * 37);
  const wood = (low: boolean) => {
    const o = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[] };
    for (const [line, a, b, depth] of limbs) {
      if (low && depth > 1) continue;
      const bark = depth === 0 ? line : low ? [line[0]!, line[line.length - 1]!] : line;
      // The trunk is followed closely near the ground, where you stand beside it.
      const fine = depth === 0 && !low ? new THREE.CatmullRomCurve3(line).getPoints(18) : bark;
      tube(o, fine, (t) => a + (b - a) * t ** 0.8, depth === 0 ? (low ? 6 : 14) : depth === 1 ? (low ? 4 : 7) : 4, depth === 0);
    }
    return geometryOf(o);
  };
  const crown = (low: boolean) => {
    const o = { pos: [] as number[], nor: [] as number[], uv: [] as number[], idx: [] as number[], col: [] as number[] };
    const n = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), c = new THREE.Color(), tones = COLORS[kind];
    const lowest = Math.min(...sprays.map((s) => s.at.y)), highest = Math.max(...sprays.map((s) => s.at.y));
    const wide = Math.max(...sprays.map((s) => Math.hypot(s.at.x - mid.x, s.at.z - mid.z)));
    sprays.forEach((s, i) => {
      if (low && i % 3) return;
      const cards = low ? 1 : spruce ? 1 : 3, size = s.size * (low ? 1.75 : 1);
      // Light falls on the crown as on one round thing.
      n.subVectors(s.at, mid);
      if (spruce) n.set(s.at.x, 0.45 * Math.hypot(s.at.x, s.at.z) + 0.25, s.at.z);
      const out = Math.min(1, n.length() / Math.max(0.1, wide));
      n.normalize();
      const high = (s.at.y - lowest) / Math.max(0.1, highest - lowest);
      for (let k = 0; k < cards; k++) {
        const at = s.at, b = o.pos.length / 3;
        if (spruce) {
          // A flat fan along the branch, tilted a little.
          u.copy(s.dir);
          w.set(-s.dir.z, 0, s.dir.x).normalize().applyAxisAngle(s.dir, (hash(i, v, 3) - 0.5) * 0.9);
        } else {
          u.set(hash(i, k, 1) - 0.5, hash(i, k, 2) - 0.25, hash(i, k, 3) - 0.5).normalize();
          w.set(hash(i, k, 4) - 0.5, hash(i, k, 5) - 0.5, hash(i, k, 6) - 0.5).cross(u).normalize();
        }
        const shift = spruce ? 0 : 0.28;
        const ox = (hash(i, k, 7) - 0.5) * shift, oy = (hash(i, k, 8) - 0.5) * shift, oz = (hash(i, k, 9) - 0.5) * shift;
        c.setHex(tones[Math.floor(hash(i, k, 10) * tones.length)]!).multiplyScalar((0.55 + 0.5 * out) * (0.85 + 0.55 * high));
        for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          const x = q * size * (spruce ? 0.95 : 0.9), y = p * size * (spruce ? 0.62 : 0.9);
          o.pos.push(at.x + ox + u.x * x + w.x * y, at.y + oy + u.y * x + w.y * y, at.z + oz + u.z * x + w.z * y);
          o.nor.push(n.x * 0.85, n.y * 0.85 + 0.3, n.z * 0.85);
          o.uv.push((p + 1) / 2, (q + 1) / 2);
          o.col.push(c.r, c.g, c.b);
        }
        o.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    });
    return geometryOf(o);
  };
  const g: Grown = { wood: wood(false), leaves: crown(false), plainWood: wood(true), plainLeaves: crown(true) };
  grown.set(key, g);
  return g;
}

/** A twig full of small leaves, or of needles (with snow on them). */
function twig(kind: 'loev' | 'bar' | 'sne'): THREE.Texture {
  const N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  const grey = (k: number) => `rgb(${Math.min(255, 240 * k)},${Math.min(255, 242 * k)},${Math.min(255, 228 * k)})`;
  if (kind === 'loev') {
    const leaf = (x: number, y: number, a: number, l: number, k: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const w = l * 0.34;
      g.beginPath();
      g.moveTo(0, 0);
      // Shallow lobes down each side.
      for (let i = 1; i <= 4; i++) { const t = i / 4; g.quadraticCurveTo(w * (0.9 + 0.35 * Math.sin(t * 3)), -l * (t - 0.16), w * Math.sin(Math.PI * (0.18 + t * 0.72)) * 0.8, -l * t); }
      g.lineTo(0, -l * 1.06);
      for (let i = 4; i >= 1; i--) { const t = i / 4; g.quadraticCurveTo(-w * (0.9 + 0.35 * Math.sin(t * 3)), -l * (t - 0.1), -w * Math.sin(Math.PI * (0.18 + (t - 0.25) * 0.72)) * 0.8, -l * (t - 0.25)); }
      g.closePath();
      const f = g.createLinearGradient(-w, 0, w, -l);
      f.addColorStop(0, grey(k * 0.72));
      f.addColorStop(1, grey(k * 1.12));
      g.fillStyle = f;
      g.fill();
      g.strokeStyle = grey(k * 0.6);
      g.lineWidth = 1.2;
      g.stroke();
      g.strokeStyle = grey(k * 1.3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -l * 0.9);
      g.stroke();
      g.restore();
    };
    for (let i = 0; i < 74; i++) {
      const a = i * 2.39996, r = 100 * Math.sqrt((74 - i) / 74);
      leaf(128 + Math.cos(a) * r * 0.86, 128 + Math.sin(a) * r * 0.86, a + Math.PI / 2 + (hash(i, 1) - 0.5) * 1.5, 25 + hash(i, 2) * 13, 0.5 + 0.5 * (i / 74) + (hash(i, 3) - 0.5) * 0.18);
    }
  } else {
    // A flat fan: a middle twig with side twigs, all set with needles. Its foot is at the lower edge.
    const row = (x0: number, y0: number, x1: number, y1: number, l: number, k: number) => {
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, n = Math.round(len / 2.3);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const t = i / n, a = 0.72 + hash(i, s + 3, l) * 0.25, q = l * (1 - t * 0.45) * (0.8 + hash(i, s, 3) * 0.4);
        const nx = ux * Math.cos(a) - uy * Math.sin(a) * s, ny = uy * Math.cos(a) + ux * Math.sin(a) * s;
        g.strokeStyle = grey(k * (0.62 + hash(i, s, 9) * 0.5 + t * 0.15));
        g.lineWidth = 2.1;
        g.beginPath();
        g.moveTo(x0 + dx * t, y0 + dy * t);
        g.lineTo(x0 + dx * t + nx * q, y0 + dy * t + ny * q);
        g.stroke();
      }
    };
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const y = 236 - i * 23, l = (1 - i / 10) * 92 + 12, a = 0.95 - i * 0.03;
      row(128, y, 128 + s * Math.sin(a) * l, y - Math.cos(a) * l, 17, 0.72 + i * 0.03);
    }
    row(128, 250, 128, 14, 20, 0.95);
    if (kind === 'sne') {
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 150; i++) {
        const x = hash(i, 1) * N, y = hash(i, 2) * N, q = 6 + hash(i, 3) * 15;
        const f = g.createRadialGradient(x, y, 0, x, y, q);
        f.addColorStop(0, 'rgba(255,255,255,0.95)');
        f.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = f;
        g.fillRect(x - q, y - q, q * 2, q * 2);
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  // Bleed the colour outwards so far-off leaves get no dark rim.
  const im = g.getImageData(0, 0, N, N);
  for (let i = 0; i < N * N; i++) if (im.data[i * 4 + 3]! < 8) im.data.set([150, 152, 142, 0], i * 4);
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const paints = new Map<string, THREE.MeshStandardMaterial>();
function paint(kind: 'bark' | 'loev' | 'bar' | 'sne'): THREE.MeshStandardMaterial {
  const known = paints.get(kind);
  if (known) return known;
  const leafy = kind !== 'bark';
  const m = leafy
    ? new THREE.MeshStandardMaterial({ map: twig(kind), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 })
    : new THREE.MeshStandardMaterial({ map: painted('bark'), color: 0xd8c4b0, roughness: 1 });
  m.userData.keep = true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: worldTime, uHeroAt: heroAt, uCut: cutAway, uFlicker: flicker });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
float loose = ${leafy ? '0.02 + 0.03 * clamp(position.y * 0.15, 0.0, 1.0)' : '0.0'};
transformed += vec3(sin(uTime * 1.3 + wp.x * 0.8 + wp.y), 0.5 * sin(uTime * 1.9 + wp.z), cos(uTime * 1.1 + wp.z * 0.8 + wp.y)) * loose;
vAt = wp;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;' + SEE_THROUGH)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nseeThrough(vAt);')
      .replace('#include <lights_fragment_begin>', ONLY_TWO())
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(${leafy ? '0.42, 0.46, 0.3' : '0.24, 0.22, 0.2'});`);
    // Leaves are lit the same from both sides.
    if (leafy) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => `tree-${leafy}`;
  paints.set(kind, m);
  return m;
}

/** All trees of a kind in a patch of the map: [close by, far off]. */
export function trees(kind: Kind, at: readonly THREE.Matrix4[], tint: readonly number[]): [THREE.Group, THREE.Group] {
  const near = new THREE.Group(), far = new THREE.Group(), c = new THREE.Color();
  for (let v = 0; v < VARIANTS; v++) {
    const mine = at.map((m, i) => [m, tint[i] ?? 0xffffff] as const).filter((_, i) => (i + Math.round(Math.abs(at[i]!.elements[12]! * 7))) % VARIANTS === v);
    if (!mine.length) continue;
    const g = treeOf(kind, v);
    const add = (to: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, shade: boolean, tinted: boolean) => {
      const mesh = new THREE.InstancedMesh(geo, mat, mine.length);
      mine.forEach(([m, t], i) => { mesh.setMatrixAt(i, m); if (tinted) mesh.setColorAt(i, c.setHex(t)); });
      mesh.computeBoundingSphere();
      mesh.castShadow = shade;
      mesh.receiveShadow = shade;
      mesh.matrixAutoUpdate = false;
      to.add(mesh);
    };
    const leaf = paint(kind === 'gran' ? 'bar' : kind === 'snogran' ? 'sne' : 'loev');
    add(near, g.wood, paint('bark'), true, false);
    add(near, g.leaves, leaf, true, true);
    add(far, g.plainWood, paint('bark'), false, false);
    add(far, g.plainLeaves, leaf, false, true);
  }
  return [near, far];
}
