// Leaves: little painted sprays on the crowns of the trees and bushes, so they
// read as foliage and not as green clay. One shape per kind of tree, drawn
// once for every tree of that kind nearby.

import * as THREE from 'three';
import { cutAway, flicker, hash, heroAt, ONLY_TWO, SEE_THROUGH, worldTime } from './kit';

interface Foliage {
  many: number;
  /** Size of a spray in metres. */
  size: number;
  /** Where on the plant leaves start (share of its height). */
  from: number;
  colors: number[];
}
const FOLIAGE: Record<string, Foliage> = {
  eik: { many: 680, size: 0.95, from: 0.42, colors: [0x5fa03a, 0x78b848, 0x4a8a30, 0x8cc858] },
  host: { many: 620, size: 0.9, from: 0.42, colors: [0xe08a2c, 0xd0642a, 0xf0a83a, 0xb84a24] },
  busk: { many: 110, size: 0.42, from: 0.15, colors: [0x5c9c3c, 0x7cb850, 0x4a8a34] },
  hostbusk: { many: 100, size: 0.4, from: 0.15, colors: [0xd8782c, 0xc04c28, 0xe89a38] },
};
export const hasLeaves = (kit: string, part: string): boolean => kit === 'kit_skog' && part in FOLIAGE;

let picture: THREE.Texture | null = null;
function spray(): THREE.Texture {
  if (picture) return picture;
  const N = 128, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  const leaf = (x: number, y: number, a: number, l: number, tone: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const c = (k: number) => `rgb(${Math.min(255, 235 * k)},${Math.min(255, 235 * k)},${Math.min(255, 225 * k)})`;
    const blade = (w: number) => {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(w, -l * 0.25, w * 0.9, -l * 0.7, 0, -l);
      g.bezierCurveTo(-w * 0.9, -l * 0.7, -w, -l * 0.25, 0, 0);
    };
    blade(l * 0.36);
    g.fillStyle = c(tone * 0.5);
    g.fill();
    blade(l * 0.28);
    const f = g.createLinearGradient(-l * 0.25, 0, l * 0.25, -l);
    f.addColorStop(0, c(tone * 0.78));
    f.addColorStop(1, c(tone * 1.15));
    g.fillStyle = f;
    g.fill();
    g.strokeStyle = c(tone * 1.3);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -2);
    g.lineTo(0, -l * 0.86);
    g.stroke();
    g.restore();
  };
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, r = 8 + 30 * ((15 - i) / 15);
    leaf(64 + Math.cos(a) * r * 0.55, 68 + Math.sin(a) * r * 0.55, a + Math.PI / 2 + (hash(i) - 0.5) * 0.7, 24 + hash(i, 2) * 12, 0.66 + (i / 15) * 0.4);
  }
  // Bleed the colour outwards so far-off leaves get no dark rim.
  const im = g.getImageData(0, 0, N, N);
  for (let i = 0; i < N * N; i++) if (im.data[i * 4 + 3]! < 8) im.data.set([140, 140, 134, 0], i * 4);
  g.putImageData(im, 0, 0);
  picture = new THREE.CanvasTexture(cv);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 4;
  return picture;
}

const shapes = new Map<string, THREE.BufferGeometry>();
function crown(part: string, src: THREE.BufferGeometry): THREE.BufferGeometry {
  const known = shapes.get(part);
  if (known) return known;
  const f = FOLIAGE[part]!, P = src.getAttribute('position'), top = src.boundingBox!.max.y;
  const N = src.getAttribute('normal');
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  const taken: THREE.Vector3[] = [];
  for (let i = 0, made = 0; made < f.many && i < f.many * 12; i++) {
    const j = Math.floor(hash(i, 5) * P.count);
    p.fromBufferAttribute(P, j);
    if (p.y < top * f.from) continue;
    // The branches under the crown stay bare.
    if (Math.hypot(p.x, p.z) < top * 0.09 && p.y < top * 0.7) continue;
    if (taken.some((q) => q.distanceToSquared(p) < (f.size * 0.2) ** 2)) continue;
    taken.push(p.clone());
    n.fromBufferAttribute(N, j).normalize();
    // Sprays lie nearly flat on the crown, a little up and every which way.
    const look = n.clone().add(new THREE.Vector3(hash(i, 1) - 0.5, hash(i, 2) - 0.3, hash(i, 3) - 0.5).multiplyScalar(0.9)).normalize();
    u.set(hash(i, 6) - 0.5, hash(i, 7) - 0.5, hash(i, 8) - 0.5).cross(look).normalize();
    v.crossVectors(look, u);
    const s = f.size * (0.4 + hash(i, 9) * 0.28), o = pos.length / 3;
    p.addScaledVector(n, f.size * 0.06);
    const soft = n.clone().multiplyScalar(0.75).add(new THREE.Vector3(0, 0.45, 0)).normalize();
    // Darker inside and below, brighter towards the light.
    c.setHex(f.colors[Math.floor(hash(i, 4) * f.colors.length)]!).multiplyScalar(0.95 + 0.75 * Math.max(0, (p.y / top - f.from) / (1 - f.from)) * (0.6 + 0.4 * n.y));
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(p.x + (u.x * a + v.x * b) * s, p.y + (u.y * a + v.y * b) * s, p.z + (u.z * a + v.z * b) * s);
      nor.push(soft.x, soft.y, soft.z);
      uv.push((a + 1) / 2, (b + 1) / 2);
      col.push(c.r, c.g, c.b);
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    made++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  g.userData.keep = true;
  shapes.set(part, g);
  return g;
}

let paint: THREE.MeshStandardMaterial | null = null;
function material(): THREE.MeshStandardMaterial {
  if (paint) return paint;
  paint = new THREE.MeshStandardMaterial({ map: spray(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 });
  paint.userData.keep = true;
  paint.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: worldTime, uHeroAt: heroAt, uCut: cutAway, uFlicker: flicker });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;\ntransformed += vec3(sin(uTime * 1.3 + wp.x * 0.8 + wp.y), 0.5 * sin(uTime * 1.9 + wp.z), cos(uTime * 1.1 + wp.z * 0.7)) * 0.035;\nvAt = wp;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;' + SEE_THROUGH)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nseeThrough(vAt);')
      // Leaves are lit the same from both sides.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_begin>', ONLY_TWO())
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.42, 0.44, 0.3);');
  };
  return paint;
}

export function leavesFor(part: string, src: THREE.BufferGeometry, at: readonly THREE.Matrix4[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(crown(part, src), material(), at.length);
  at.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.computeBoundingSphere();
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
