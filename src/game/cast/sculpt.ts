// How figures take the light of the place they stand in.

import * as THREE from 'three';

export interface FigureLight {
  /** Lamp light where the figure stands (set by the renderer). */
  ambient: { value: THREE.Color };
  rim: { value: THREE.Color };
}
export const figureLight = (): FigureLight => ({ ambient: { value: new THREE.Color(0.25, 0.2, 0.16) }, rim: { value: new THREE.Color(0.32, 0.36, 0.46) } });

/** Adds the light of the place and a painted edge light to any figure's material. */
export function litFigure(m: THREE.MeshStandardMaterial, l: FigureLight): void {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey.bind(m);
  const had = key();
  m.onBeforeCompile = (shader, r) => {
    before.call(m, shader, r);
    shader.uniforms.uAmbient = l.ambient;
    shader.uniforms.uRim = l.rim;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform vec3 uAmbient;\nuniform vec3 uRim;\nvoid main() {').replace(
      '#include <emissivemap_fragment>',
      `// White cloth and hair keep some room for the light.
diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.35, 1.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
#include <emissivemap_fragment>
{
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sky = 0.62 + 0.38 * dot(normal, upV);
  totalEmissiveRadiance += diffuseColor.rgb * uAmbient * sky;
  float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.12) * uRim * edge * (0.45 + 0.55 * sky);
}`,
    );
  };
  m.customProgramCacheKey = () => `${had}|figure`;
}
