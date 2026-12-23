// Traps, the treasure chest and the mimic, put together from the sculpted
// pieces in kit_felles. Moving parts keep the shape the renderer expects
// (TrapModel.part and part2), so they are animated in one place.

import * as THREE from 'three';
import type { TrapId } from '../core/types';
import { figureOf, figurePaint } from './cast/figures';
import { figureLight, type FigureLight } from './cast/sculpt';
import { worldTime } from './world/kit';

export interface KitTrap {
  root: THREE.Group;
  part?: THREE.Object3D;
  part2?: THREE.Object3D;
}

/** One material (and one lamp light) for all the pieces of a thing. */
class Set {
  readonly light: FigureLight = figureLight();
  readonly material: THREE.MeshStandardMaterial;
  constructor(private f: NonNullable<ReturnType<typeof figureOf>>) {
    this.material = figurePaint(f, this.light);
  }
  piece(name: string, scale = 1): THREE.Mesh {
    const m = new THREE.Mesh(this.f.parts.get(name)!, this.material);
    m.scale.setScalar(scale);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  root(): THREE.Group {
    const g = new THREE.Group();
    g.userData.light = this.light;
    return g;
  }
}
function pieces(): Set | null {
  const f = figureOf('kit_felles');
  return f && f.parts.size > 20 ? new Set(f) : null;
}

/** A roaring jet along +y, one unit long: the renderer stretches it. */
function jet(): THREE.Group {
  const g = new THREE.Group();
  for (const [w, k] of [[0.62, 0.55], [0.36, 1]] as const) {
    const geo = new THREE.CylinderGeometry(w, 0.09, 1, 18, 12, true).translate(0, 0.5, 0);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: k } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uTime; uniform float uK;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float y = vU.y;
  vec2 p = vec2(vU.x * 8.0, y * 3.2 - uTime * 6.0);
  float a = n(p) * 0.6 + n(p * 2.3 + 5.0) * 0.4;
  float k = smoothstep(0.25 + y * 0.45, 0.75, a + (1.0 - y) * 0.35) * smoothstep(1.0, 0.75, y);
  vec3 c = mix(vec3(1.0, 0.85, 0.35), vec3(1.0, 0.25, 0.04), smoothstep(0.1, 0.85, y + (1.0 - a) * 0.3));
  gl_FragColor = vec4(c * 1.6, k * 0.85 * uK);
  #include <colorspace_fragment>
}`,
    });
    m.uniforms.uTime = worldTime;
    g.add(new THREE.Mesh(geo, m));
  }
  return g;
}

export function createKitTrap(type: TrapId, seal: () => THREE.Group): KitTrap | null {
  const s = pieces();
  if (!s) return null;
  const root = s.root();
  switch (type) {
    case 'spikes': {
      const part = new THREE.Group();
      part.add(s.piece('pigger'));
      root.add(s.piece('piggplate'), part);
      return { root, part };
    }
    case 'flamethrower': {
      const flame = jet();
      flame.position.set(0, 0.42, 0.5);
      flame.rotation.x = Math.PI / 2;
      const holder = new THREE.Group();
      // The renderer stretches the part along its own y.
      holder.position.copy(flame.position);
      holder.rotation.copy(flame.rotation);
      flame.position.set(0, 0, 0);
      flame.rotation.set(0, 0, 0);
      holder.add(flame);
      root.add(s.piece('flammehode'), holder);
      return { root, part: holder };
    }
    case 'arrow_trap': {
      const part = new THREE.Group();
      part.add(s.piece('pilhode'));
      root.add(part);
      return { root, part };
    }
    case 'barricade': {
      const part = new THREE.Group();
      part.add(s.piece('barrikade'));
      root.add(part);
      return { root, part };
    }
    case 'bear_trap': {
      const jaws = new THREE.Group();
      for (const side of [-1, 1]) {
        const jaw = new THREE.Group();
        const m = s.piece('bjornkjeft');
        if (side < 0) m.rotation.y = Math.PI;
        jaw.position.y = 0.05;
        jaw.userData.side = side;
        jaw.add(m);
        jaws.add(jaw);
      }
      root.add(s.piece('bjorn'), jaws);
      return { root, part: jaws };
    }
    case 'hamster_wheel': {
      const holder = new THREE.Group(), wheel = new THREE.Group();
      wheel.add(s.piece('hjul'));
      wheel.position.y = 0.6;
      const hamster = s.piece('hamster');
      hamster.position.y = 0.16;
      holder.add(wheel, hamster);
      root.add(holder);
      return { root, part: holder, part2: wheel };
    }
    case 'trapdoor': {
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x040206 }));
      hole.position.y = 0.012;
      const leaves = new THREE.Group();
      for (const side of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(side * 0.45, 0.045, 0);
        const leaf = s.piece('lukedor');
        leaf.scale.set(0.56, 1, 1);
        leaf.position.x = -side * 0.225;
        hinge.add(leaf);
        hinge.userData.side = side;
        leaves.add(hinge);
      }
      root.add(s.piece('luke'), hole, leaves);
      return { root, part: leaves };
    }
    case 'powder_barrel': {
      const barrel = new THREE.Group();
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false }));
      spark.position.set(0.03, 1.24, 0.05);
      spark.visible = false;
      barrel.add(s.piece('krutt'), spark);
      root.add(barrel);
      return { root, part: barrel, part2: spark };
    }
    case 'bonus_chest': {
      const lid = new THREE.Group();
      lid.position.set(0, 0.42, -0.4);
      lid.add(s.piece('lokk'));
      lid.userData.coins = new THREE.Object3D();
      const box = new THREE.Group();
      box.scale.setScalar(0.72);
      box.add(s.piece('kiste'), lid);
      lid.position.multiplyScalar(1.25);
      const q = seal();
      q.scale.setScalar(0.8);
      root.add(box, q);
      return { root, part: lid, part2: q };
    }
    default:
      return null;
  }
}

/** The treasure: a chest you can see the glow of from the door, on a heap of gold. */
export function createKitVault(seal: () => THREE.Group): { root: THREE.Group; lid: THREE.Object3D; light: THREE.PointLight; seal: THREE.Group } | null {
  const s = pieces();
  if (!s) return null;
  const root = s.root();
  const lid = new THREE.Group();
  lid.position.set(0, 0.42 * 1.25, -0.4 * 1.25);
  lid.add(s.piece('lokk'));
  const box = new THREE.Group();
  box.position.y = 0.12;
  box.scale.setScalar(1.15);
  box.add(s.piece('kiste'), lid);
  root.add(box);
  for (const [x, z, k, a] of [[1.25, 0.25, 0.9, 0], [-1.2, 0.4, 1, 1.4], [0.5, -0.9, 0.8, 2.2], [-0.7, -0.85, 0.7, 3.6], [0.35, 1, 0.55, 4.4]] as const) {
    const heap = s.piece('gullhaug', k);
    heap.position.set(x, -0.04, z);
    heap.rotation.y = a;
    root.add(heap);
  }
  const light = new THREE.PointLight(0xffc55a, 6, 7, 1.6);
  light.position.y = 1.2;
  root.add(light);
  const q = seal();
  root.add(q);
  return { root, lid, light, seal: q };
}

/** The mimic: a real chest with teeth and a tongue. */
export function createKitMimic(): { root: THREE.Group; body: THREE.Object3D; materials: THREE.MeshStandardMaterial[]; extra: THREE.Object3D; height: number } | null {
  const s = pieces();
  if (!s) return null;
  const chest = new THREE.Group(), lid = new THREE.Group();
  chest.scale.setScalar(0.85);
  lid.position.set(0, 0.42 * 1.25, -0.4 * 1.25);
  lid.add(s.piece('lokk'));
  chest.add(s.piece('kiste'), lid);
  const ivory = new THREE.MeshStandardMaterial({ color: 0xf4ead0 });
  for (let i = 0; i < 8; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 6), ivory);
    t.position.set(-0.62 + i * 0.177, -0.06, 0.96);
    t.rotation.x = Math.PI;
    lid.add(t);
    const u = t.clone();
    u.rotation.x = 0;
    u.position.set(-0.53 + i * 0.177, 0.6, 0.46);
    if (i < 7) chest.add(u);
  }
  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.6, 4, 10).scale(1, 1, 0.3).rotateX(1.9), new THREE.MeshStandardMaterial({ color: 0xc8285a, roughness: 0.5 }));
  tongue.position.set(0, 0.5, 0.6);
  tongue.visible = false;
  chest.add(tongue);
  lid.userData.tongue = tongue;
  const eye = new THREE.MeshBasicMaterial({ color: 0xffe14a, toneMapped: false });
  for (const x of [-0.26, 0.26]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eye);
    e.position.set(x, 0.18, 0.98);
    lid.add(e);
  }
  const root = s.root();
  root.add(chest);
  return { root, body: chest, materials: [s.material], extra: lid, height: 1.1 };
}
