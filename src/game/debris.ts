// What is left of a barrel: staves, splinters and shards that fly, bounce and
// lie about for a while. One mesh for all of it.

import * as THREE from 'three';

const MAX = 160;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: THREE.Vector3; spin: number; turn: number; size: [number, number, number]; age: number; life: number }

export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private bits: (Bit | null)[] = new Array<Bit | null>(MAX).fill(null);
  private next = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private awake = 0;

  constructor(private floor: (x: number, z: number) => number, readonly light: THREE.Color = new THREE.Color(0.5, 0.45, 0.4)) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, new THREE.Color(0xffffff)); }
  }

  /** `part`: what it was, for the shape and colour of the pieces. */
  burst(part: string, x: number, y: number, z: number, r: number, fromX: number, fromZ: number): void {
    const wood = part === 'kasse' || part === 'toenne' || part === 'kiste';
    const n = wood ? 13 : 11;
    const d = Math.hypot(x - fromX, z - fromZ) || 1, ux = (x - fromX) / d, uz = (z - fromZ) / d;
    const tones = wood ? [0x8a5a30, 0x6d4424, 0xa06c3a, 0x54504e] : [0xb86a40, 0x96502e, 0xcf8a5c, 0x7c3f26];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, out = 1.4 + Math.random() * 2.6, k = r * (0.7 + Math.random() * 0.8);
      const iron = wood && i === 0;
      this.bits[this.next] = {
        x: x + Math.cos(a) * r * 0.5, y: y + 0.15 + Math.random() * r * 1.6, z: z + Math.sin(a) * r * 0.5,
        vx: Math.cos(a) * out + ux * 2.4, vy: 2 + Math.random() * 3.4, vz: Math.sin(a) * out + uz * 2.4,
        ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: (Math.random() - 0.5) * 22, turn: Math.random() * 6,
        size: wood ? [k * 0.24, k * 1.3, 0.045] : [k * 0.5, k * 0.42, 0.05], age: 0, life: 4 + Math.random() * 3,
      };
      this.mesh.setColorAt(this.next, new THREE.Color(iron ? 0x4a4850 : tones[i % 3]!).multiplyScalar(0.8 + Math.random() * 0.4));
      this.next = (this.next + 1) % MAX;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.awake = 9;
  }

  update(dt: number): void {
    if (this.awake <= 0) return;
    this.awake -= dt;
    dt = Math.min(dt, 0.05);
    this.bits.forEach((b, i) => {
      if (!b) return;
      b.age += dt;
      if (b.age > b.life) {
        this.bits[i] = null;
        this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      const g = this.floor(b.x, b.z) + 0.04;
      if (b.y > g || b.vy > 0) {
        b.vy -= 17 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.turn += b.spin * dt;
        if (b.y < g) {
          b.y = g;
          if (b.vy < -1.6) { b.vy *= -0.32; b.vx *= 0.55; b.vz *= 0.55; b.spin *= 0.5; } else { b.vy = b.vx = b.vz = b.spin = 0; }
        }
      }
      const left = Math.min(1, (b.life - b.age) / 0.6);
      this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromAxisAngle(b.ax, b.turn), this.s.set(b.size[0] * left, b.size[1] * left, b.size[2] * left));
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
