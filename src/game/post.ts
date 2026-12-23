// The Torchlight look after the scene is drawn: glow around fire and magic
// (bloom), a warm colour grade, a soft vignette, and dust drifting in the
// torchlight. "Lav" grafikk skips all of it for older tablets.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type Quality = 'high' | 'low';
const KEY = 'rek.quality';

function guessQuality(): Quality {
  // Phones and small tablets: start low; they can switch it up in the menu.
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse && Math.min(screen.width, screen.height) < 700 ? 'low' : 'high';
}

let current: Quality | null = null;
const listeners = new Set<(q: Quality) => void>();

export const graphics = {
  get quality(): Quality {
    if (!current) {
      try {
        const saved = localStorage.getItem(KEY);
        current = saved === 'high' || saved === 'low' ? saved : guessQuality();
      } catch {
        current = guessQuality();
      }
    }
    return current;
  },
  setQuality(q: Quality): void {
    current = q;
    try {
      localStorage.setItem(KEY, q);
    } catch {
      // Private mode: keep it for this visit.
    }
    for (const fn of listeners) fn(q);
  },
  subscribe(fn: (q: Quality) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** Warm grade and vignette, in linear light before tone mapping. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    shadowTint: { value: new THREE.Color(0.62, 0.66, 0.95) },
    lightTint: { value: new THREE.Color(1.06, 0.97, 0.86) },
    vignette: { value: 0.42 },
    aspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 shadowTint;
    uniform vec3 lightTint;
    uniform float vignette;
    uniform float aspect;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // Cool shadows, warm lights: the dungeon-at-night look.
      vec3 tint = mix(shadowTint, lightTint, smoothstep(0.02, 0.45, l));
      c.rgb *= tint;
      // A little more bite: deeper darks, richer colour (Torchlight's painted look).
      float l2 = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l2), c.rgb, 1.14);
      c.rgb = c.rgb * (0.85 + 0.15 * smoothstep(0.0, 0.6, l2));
      vec2 d = (vUv - 0.5) * vec2(aspect, 1.0);
      c.rgb *= 1.0 - vignette * smoothstep(0.35, 1.05, length(d));
      gl_FragColor = c;
    }`,
};

export class PostFX {
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private off: () => void;

  constructor(
    private gl: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    this.build(graphics.quality);
    this.off = graphics.subscribe((q) => this.build(q));
  }

  /** The composer only frees its own two pictures; the glow alone has eleven more. */
  private free(): void {
    for (const p of this.composer?.passes ?? []) (p as { dispose?: () => void }).dispose?.();
    this.composer?.dispose();
    this.composer = null;
  }

  private build(q: Quality): void {
    this.free();
    this.composer = null;
    this.gl.shadowMap.enabled = true;
    if (q === 'low') return;
    const size = this.gl.getSize(new THREE.Vector2());
    const composer = new EffectComposer(this.gl);
    composer.setPixelRatio(this.gl.getPixelRatio());
    composer.setSize(size.x, size.y);
    composer.addPass(new RenderPass(this.scene, this.camera));
    // Half-resolution bloom: only bright things (fire, magic, gold) glow.
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.45, 0.82));
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  setSize(w: number, h: number): void {
    this.composer?.setPixelRatio(this.gl.getPixelRatio());
    this.composer?.setSize(w, h);
    if (this.grade) this.grade.uniforms.aspect!.value = w / Math.max(1, h);
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.off();
    this.free();
  }
}

/** Specks of dust drifting through the light around a point. */
export class Dust {
  readonly points: THREE.Points;
  private base: Float32Array;
  private phase: Float32Array;

  constructor(count = 90, private size = 9) {
    const pos = new Float32Array(count * 3);
    this.base = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.base[i * 3] = (Math.random() - 0.5) * size;
      this.base[i * 3 + 1] = 0.2 + Math.random() * 2.2;
      this.base[i * 3 + 2] = (Math.random() - 0.5) * size;
      this.phase[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffcf8a, size: 0.035, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  update(center: THREE.Vector3, t: number): void {
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const half = this.size / 2;
    for (let i = 0; i < this.phase.length; i++) {
      const p = this.phase[i]!;
      // Specks stay put in the world; the ones that fall out of the box around the centre wrap to the other side.
      let x = this.base[i * 3]! + Math.sin(t * 0.15 + p) * 0.6 - center.x;
      let z = this.base[i * 3 + 2]! + Math.cos(t * 0.12 + p) * 0.6 - center.z;
      x = ((((x + half) % this.size) + this.size) % this.size) - half;
      z = ((((z + half) % this.size) + this.size) % this.size) - half;
      arr[i * 3] = center.x + x;
      arr[i * 3 + 1] = this.base[i * 3 + 1]! + Math.sin(t * 0.4 + p) * 0.15;
      arr[i * 3 + 2] = center.z + z;
    }
    attr.needsUpdate = true;
  }
}
