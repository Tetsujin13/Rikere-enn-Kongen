// Weathering for the toy-clean KayKit stone (closer to Torchlight's painted
// dungeons): world-space grime that darkens and blotches surfaces, fine grain,
// a little bump so stones catch the torchlight, and a slightly different
// shade per floor slab. All procedural in the shader: no textures to ship.

import type * as THREE from 'three';

export interface GrimeOptions {
  /** How dark the grime gets (0 none, 1 very). */
  grime?: number;
  /** Bump strength. */
  bump?: number;
  /** Overall brightness multiplier. */
  tone?: number;
  /** Damp, cool tint in the dark patches (0..1). */
  damp?: number;
}

const NOISE = /* glsl */ `
varying vec3 vGrimePos;
varying vec3 vGrimeN;
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1,0,0)), f.x), mix(gHash(i + vec3(0,1,0)), gHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0,0,1)), gHash(i + vec3(1,0,1)), f.x), mix(gHash(i + vec3(0,1,1)), gHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float gFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * gNoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

/** Adds weathering to a material (once; safe to call again). */
export function addGrime(mat: THREE.Material, o: GrimeOptions = {}): void {
  const m = mat as THREE.MeshStandardMaterial;
  if (m.userData.grime) return;
  m.userData.grime = true;
  const grime = o.grime ?? 0.55;
  const bump = o.bump ?? 0.6;
  const tone = o.tone ?? 0.85;
  const damp = o.damp ?? 0.35;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    prev?.call(m, shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrimePos;\nvarying vec3 vGrimeN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec4 gp = vec4(transformed, 1.0);
  vec3 gn = objectNormal;
  #ifdef USE_INSTANCING
    gp = instanceMatrix * gp;
    gn = mat3(instanceMatrix) * gn;
  #endif
  vGrimePos = (modelMatrix * gp).xyz;
  vGrimeN = normalize(mat3(modelMatrix) * gn);
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 p = vGrimePos;
  // Big blotches of dirt and soot, fine grain on top.
  float big = gFbm(p * 0.28);
  float fine = gNoise(p * 7.0);
  float dirt = smoothstep(0.35, 0.8, big);
  vec3 c = diffuseColor.rgb * ${tone.toFixed(3)};
  c *= 1.0 - ${grime.toFixed(3)} * dirt * 0.65;
  c *= 0.94 + fine * 0.1;
  // Damp, cool patches low down and in the dirt.
  float low = 1.0 - smoothstep(0.0, 1.2, p.y);
  c = mix(c, c * vec3(0.78, 0.86, 0.92), ${damp.toFixed(3)} * dirt * (0.4 + 0.6 * low));
  diffuseColor.rgb = c;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // Bump from noise: stones catch the light at their edges.
  float h = gFbm(vGrimePos * 1.6);
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  float hx = dFdx(h);
  float hy = dFdy(h);
  vec3 r1 = cross(dpy, normal);
  vec3 r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (hx * r1 + hy * r2);
  normal = normalize(abs(det) * normal - grad * ${(bump * 0.12).toFixed(3)});
}`,
      );
  };
  const key = `grime:${grime}:${bump}:${tone}:${damp}`;
  const prevKey = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|${key}`;
  m.needsUpdate = true;
}
