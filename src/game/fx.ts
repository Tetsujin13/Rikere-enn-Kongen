// Sparks: every glowing speck in the game in one draw call. Spells, impacts,
// embers and healing are bursts and trails of these.

import * as THREE from 'three';

const MAX = 1400;

export interface Spark {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  color: number;
  size: number;
  life: number;
  /** Falls (positive) or floats up (negative), m/s². */
  fall?: number;
  /** Slows down: share of speed lost per second. */
  drag?: number;
  /** 0 = soft light, 1 = streak of smoke (dark, not glowing). */
  smoke?: boolean;
}

export class Sparks {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private age = new Float32Array(MAX).fill(9);
  private life = new Float32Array(MAX).fill(1);
  private full = new Float32Array(MAX);
  private fall = new Float32Array(MAX);
  private drag = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  private c = new THREE.Color();
  private scale = { value: 500 };

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      uniforms: { uScale: this.scale },
      vertexShader: `attribute vec4 tint; attribute float size; varying vec4 vTint; uniform float uScale;
void main() { vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(220.0, size * uScale / max(0.3, -p.z)); }`,
      // Premultiplied: glowing sparks add light, smoke covers what is behind it.
      fragmentShader: `varying vec4 vTint;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 1.6); float core = smoothstep(0.45, 0.0, d);
vec3 c = vTint.a > 0.0 ? vTint.rgb * vTint.a : vTint.rgb + core * 0.6 * max(vTint.r, max(vTint.g, vTint.b)); gl_FragColor = vec4(c * a, a * vTint.a); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  add(s: Spark): void {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.pos.set([s.x, s.y, s.z], i * 3);
    this.vel.set([s.vx ?? 0, s.vy ?? 0, s.vz ?? 0], i * 3);
    this.c.setHex(s.color);
    this.col.set([this.c.r, this.c.g, this.c.b, 0], i * 4);
    this.alpha[i] = s.smoke ? 0.5 : 0;
    this.full[i] = s.size;
    this.life[i] = s.life;
    this.age[i] = 0;
    this.fall[i] = s.fall ?? 0;
    this.drag[i] = s.drag ?? 0;
  }

  /** Bursts outwards in all directions. */
  burst(x: number, y: number, z: number, color: number, n: number, o: { speed?: number; size?: number; life?: number; fall?: number; up?: number; flat?: boolean; smoke?: boolean } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, h = o.flat ? 0.1 : Math.random() * 2 - 1, r = Math.sqrt(1 - h * h), v = (o.speed ?? 4) * (0.4 + Math.random() * 0.8);
      this.add({ x, y, z, vx: Math.cos(a) * r * v, vy: h * v + (o.up ?? 0), vz: Math.sin(a) * r * v, color, size: (o.size ?? 0.22) * (0.6 + Math.random() * 0.8), life: (o.life ?? 0.45) * (0.7 + Math.random() * 0.6), fall: o.fall ?? 5, drag: 2.5, ...(o.smoke ? { smoke: true } : {}) });
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, height: number): void {
    this.scale.value = height * 0.5 * camera.projectionMatrix.elements[5]!;
    for (let i = 0; i < MAX; i++) {
      const a = (this.age[i]! += dt), k = a / this.life[i]!;
      if (k >= 1) {
        this.size[i] = 0;
        continue;
      }
      const slow = Math.exp(-this.drag[i]! * dt);
      this.vel[i * 3]! *= slow;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1]! * slow - this.fall[i]! * dt;
      this.vel[i * 3 + 2]! *= slow;
      for (let q = 0; q < 3; q++) this.pos[i * 3 + q]! += this.vel[i * 3 + q]! * dt;
      const smoke = this.alpha[i]! > 0;
      this.size[i] = this.full[i]! * (smoke ? 0.6 + k * 1.4 : 1 - k * k);
      this.col[i * 4 + 3] = smoke ? Math.max(0.001, this.alpha[i]! * (1 - k)) : 0;
    }
    const g = this.points.geometry;
    for (const n of ['position', 'tint', 'size']) (g.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** The bright arc a blade leaves behind. */
export class Swoosh {
  readonly mesh: THREE.Mesh;
  private tip: THREE.Vector3[] = [];
  private foot: THREE.Vector3[] = [];
  private readonly n = 14;
  private on = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(this.n * 6), idx: number[] = [];
    for (let i = 0; i < this.n; i++) {
      const k = (1 - i / (this.n - 1)) ** 1.6;
      col.set([k, k, k, k * 0.25, k * 0.25, k * 0.25], i * 6);
      if (i < this.n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false;
  }

  start(seconds: number, color = 0xffe8c0): void {
    this.on = seconds;
    (this.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  update(dt: number, foot: THREE.Vector3, tip: THREE.Vector3): void {
    this.on -= dt;
    this.tip.unshift(tip.clone());
    this.foot.unshift(foot.clone());
    if (this.tip.length > this.n) {
      this.tip.pop();
      this.foot.pop();
    }
    this.mesh.visible = this.on > -0.12;
    if (!this.mesh.visible) return;
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      const k = Math.min(i, this.tip.length - 1);
      p.setXYZ(i * 2, this.tip[k]!.x, this.tip[k]!.y, this.tip[k]!.z);
      p.setXYZ(i * 2 + 1, this.foot[k]!.x, this.foot[k]!.y, this.foot[k]!.z);
    }
    p.needsUpdate = true;
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, (this.on + 0.12) / 0.2)) * 0.75;
  }
}

const labels = new Map<string, THREE.Texture>();
/** A name as a picture, sharp at a distance. */
export function nameTexture(text: string, color: string): THREE.Texture {
  const key = `${color}${text}`;
  const known = labels.get(key);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 56;
  const g = c.getContext('2d')!;
  g.font = '700 34px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.strokeText(text, 192, 28, 372);
  g.fillStyle = color;
  g.fillText(text, 192, 28, 372);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  labels.set(key, t);
  return t;
}
