// Magic in the world: painted signs on the floor, shock waves, lightning,
// flames and glints. Everything is a tinted picture from one sheet
// (scripts/forge/fxpaint.py), drawn in a single call.

import * as THREE from 'three';
import { picture } from './textures';

const CELLS = ['shock', 'rune', 'warn', 'swirl', 'burst', 'slash', 'select', 'smoke', 'flame', 'frost', 'glint', 'cracks', 'thorns', 'glow', 'rays', 'bubbles'] as const;
export type Stamp = (typeof CELLS)[number];
const MAX = 420;

export interface Mark {
  stamp: Stamp;
  x: number;
  /** Height above zero. */
  y: number;
  z: number;
  /** Across, in metres; from → to over its life. */
  size: number;
  grow?: number;
  color: number;
  /** Seconds (Infinity: until you drop it). */
  life: number;
  /** 'floor' lies on the ground, 'face' turns to the camera, 'stand' only turns about the upright axis. */
  lie: 'floor' | 'face' | 'stand' | 'beam';
  strength?: number;
  spin?: number;
  turn?: number;
  /** Covers what is behind it a little (0 = pure light). */
  solid?: number;
  /** Fade in over this share of its life. */
  rise?: number;
  /** Upwards, metres a second. */
  up?: number;
  /** Beams: the other end. */
  to?: [number, number, number];
  /** Beams: how wide. */
  wide?: number;
  /** Blinks (warnings). */
  pulse?: number;
  age: number;
}
export type MarkSpec = Omit<Mark, 'age'>;

export class Magic {
  readonly mesh: THREE.Mesh;
  private marks: Mark[] = [];
  private geo: THREE.InstancedBufferGeometry;
  private a: Record<'iPos' | 'iX' | 'iY' | 'iTint' | 'iCell', THREE.InstancedBufferAttribute>;
  private X = new THREE.Vector3();
  private Y = new THREE.Vector3();
  private N = new THREE.Vector3();
  private D = new THREE.Vector3();
  private c = new THREE.Color();
  private right = new THREE.Vector3();
  private top = new THREE.Vector3();

  constructor(private ground: (x: number, z: number) => number) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    const at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
    this.a = { iPos: at(3), iX: at(3), iY: at(3), iTint: at(4), iCell: at(1) };
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, v);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: picture('fx_atlas') } },
      vertexShader: `attribute vec3 iPos; attribute vec3 iX; attribute vec3 iY; attribute vec4 iTint; attribute float iCell; varying vec2 vU; varying vec4 vT; varying float vNear;
void main() { vT = iTint; vec2 c = vec2(mod(iCell, 4.0), 3.0 - floor(iCell / 4.0)); vU = (c + clamp(uv, 0.004, 0.996)) / 4.0; vec4 p = viewMatrix * vec4(iPos + iX * position.x + iY * position.y, 1.0); gl_Position = projectionMatrix * p; vNear = -p.z; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec4 vT; varying float vNear;
void main() { float v = texture2D(map, vU).r * smoothstep(0.7, 3.6, vNear); float peak = max(vT.r, max(vT.g, vT.b)); float core = smoothstep(0.75, 1.0, v); vec3 c = mix(vT.rgb, vec3(peak), core * 0.3) * 0.5; float a = clamp(v * (vT.a + peak * 0.22), 0.0, 1.0); gl_FragColor = vec4(c * v, a); 
#include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  add(s: MarkSpec): Mark {
    const m: Mark = { ...s, age: 0 };
    if (this.marks.length >= MAX) {
      const i = this.marks.findIndex((q) => q.life !== Infinity);
      this.marks.splice(Math.max(0, i), 1);
    }
    this.marks.push(m);
    return m;
  }
  drop(m: Mark | null | undefined): void {
    if (m) m.life = 0;
  }

  // ------------------------------------------------------------ small phrases
  /** A sign on the floor at a spot. */
  floor(stamp: Stamp, x: number, z: number, radius: number, color: number, life: number, o: Partial<MarkSpec> = {}): Mark {
    return this.add({ stamp, x, z, y: this.ground(x, z) + 0.07, size: radius * 2.08, color, life, lie: 'floor', ...o });
  }
  /** A picture that faces you, `h` above the floor. */
  face(stamp: Stamp, x: number, h: number, z: number, size: number, color: number, life: number, o: Partial<MarkSpec> = {}): Mark {
    return this.add({ stamp, x, z, y: this.ground(x, z) + h, size, color, life, lie: 'face', ...o });
  }
  /** Lightning between two points: a crooked line that flickers. */
  bolt(a: [number, number, number], b: [number, number, number], color: number, life = 0.22, wide = 0.42): void {
    const n = Math.max(3, Math.min(9, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1)));
    let p = a;
    for (let i = 1; i <= n; i++) {
      const k = i / n, w = i < n ? 0.75 : 0;
      const q: [number, number, number] = [a[0] + (b[0] - a[0]) * k + (Math.random() - 0.5) * w, a[1] + (b[1] - a[1]) * k + (Math.random() - 0.5) * w, a[2] + (b[2] - a[2]) * k + (Math.random() - 0.5) * w];
      this.add({ stamp: 'glow', x: p[0], y: p[1], z: p[2], to: q, wide, size: 1, color, life: life * (0.8 + Math.random() * 0.5), lie: 'beam', strength: 1.6 });
      this.add({ stamp: 'glow', x: p[0], y: p[1], z: p[2], to: q, wide: wide * 0.34, size: 1, color: 0xffffff, life, lie: 'beam', strength: 1.4 });
      p = q;
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    const e = camera.matrixWorld.elements;
    this.right.set(e[0]!, e[1]!, e[2]!);
    this.top.set(e[4]!, e[5]!, e[6]!);
    let n = 0, keep = 0;
    for (const m of this.marks) {
      m.age += dt;
      if (m.age >= m.life) continue;
      this.marks[keep++] = m;
      if (n >= MAX) continue;
      const k = m.life === Infinity ? 0 : m.age / m.life;
      if (m.up) m.y += m.up * dt;
      const size = m.grow === undefined ? m.size : m.size + (m.grow - m.size) * (1 - (1 - k) * (1 - k));
      const turn = (m.turn ?? 0) + (m.spin ?? 0) * m.age, cs = Math.cos(turn), sn = Math.sin(turn);
      let px = m.x, py = m.y, pz = m.z;
      if (m.lie === 'beam' && m.to) {
        this.D.set(m.to[0] - m.x, m.to[1] - m.y, m.to[2] - m.z);
        px += this.D.x / 2;
        py += this.D.y / 2;
        pz += this.D.z / 2;
        const l = this.D.length() || 1;
        this.N.set(px - e[12]!, py - e[13]!, pz - e[14]!);
        this.Y.crossVectors(this.D, this.N).normalize().multiplyScalar(m.wide ?? 0.3);
        // The soft picture fades at its ends: stretch it so the pieces meet.
        this.X.copy(this.D).multiplyScalar((l + (m.wide ?? 0.3) * 1.2) / l * 1.35);
      } else if (m.lie === 'floor') {
        // Lies along the slope it is on.
        const r = Math.min(1.5, size * 0.3), gx = (this.ground(m.x + r, m.z) - this.ground(m.x - r, m.z)) / (2 * r), gz = (this.ground(m.x, m.z + r) - this.ground(m.x, m.z - r)) / (2 * r);
        const sx = Math.abs(gx) < 0.75 ? gx : 0, sz = Math.abs(gz) < 0.75 ? gz : 0;
        this.X.set(cs, cs * sx + sn * sz, sn).multiplyScalar(size);
        this.Y.set(sn, sn * sx - cs * sz, -cs).multiplyScalar(size);
      } else {
        const T = m.lie === 'stand' ? this.N.set(0, 1, 0) : this.top;
        this.X.copy(this.right).multiplyScalar(cs).addScaledVector(T, sn).multiplyScalar(size);
        this.Y.copy(T).multiplyScalar(cs).addScaledVector(this.right, -sn).multiplyScalar(size);
      }
      const rise = m.rise ?? 0;
      const fade = m.life === Infinity ? 1 : (rise > 0 ? Math.min(1, k / rise) : 1) * Math.min(1, (1 - k) / Math.min(0.7, 1 - rise));
      const s = (m.strength ?? 1) * fade * (m.pulse ? 0.72 + 0.28 * Math.sin(m.age * m.pulse) : 1);
      this.c.setHex(m.color);
      this.a.iPos.setXYZ(n, px, py, pz);
      this.a.iX.setXYZ(n, this.X.x, this.X.y, this.X.z);
      this.a.iY.setXYZ(n, this.Y.x, this.Y.y, this.Y.z);
      this.a.iTint.setXYZW(n, this.c.r * s, this.c.g * s, this.c.b * s, Math.min(1, (m.solid ?? 0) * s));
      this.a.iCell.setX(n, CELLS.indexOf(m.stamp));
      n++;
    }
    this.marks.length = keep;
    this.geo.instanceCount = n;
    for (const v of Object.values(this.a)) {
      v.clearUpdateRanges();
      v.addUpdateRange(0, n * v.itemSize);
      v.needsUpdate = true;
    }
  }
}
