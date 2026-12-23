// A kit character comes in up to nine skinned pieces that share one rig and one
// texture. Drawn one by one, a hall full of them costs hundreds of draw calls
// (twice, with shadows); joined, each costs one.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const joined = new Map<string, THREE.BufferGeometry | null>();
const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];

/** The pieces with only the shared attributes, and bone numbers counted in `order`. */
function prepared(mesh: THREE.SkinnedMesh, order: Map<string, number>): THREE.BufferGeometry | null {
  const src = mesh.geometry;
  if (KEEP.some((k) => !src.getAttribute(k))) return null;
  const g = new THREE.BufferGeometry();
  const n = src.getAttribute('position').count;
  for (const k of KEEP) {
    const a = src.getAttribute(k);
    const out = k === 'skinIndex' ? new Uint16Array(n * 4) : new Float32Array(n * a.itemSize);
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < a.itemSize; c++) {
        const v = a.getComponent(i, c);
        out[i * a.itemSize + c] = k === 'skinIndex' ? (order.get(mesh.skeleton.bones[v]?.name ?? '') ?? 0) : v;
      }
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
  const index = src.getIndex();
  g.setIndex(index ? Array.from(index.array) : Array.from({ length: n }, (_, i) => i));
  return g;
}

/**
 * Joins the visible skinned pieces that wear the same texture on the same rig.
 * Returns the materials that are gone. `key` names the look (the geometry is
 * shared by everyone who wears it).
 */
export function mergeSkinned(model: THREE.Object3D, key: string, keep: (m: THREE.SkinnedMesh) => boolean): Set<THREE.Material> {
  const gone = new Set<THREE.Material>();
  const groups = new Map<string, THREE.SkinnedMesh[]>();
  model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh) || !o.visible || keep(o) || Array.isArray(o.material)) return;
    const k = (o.material as THREE.MeshStandardMaterial).map?.uuid ?? 'plain';
    groups.set(k, [...(groups.get(k) ?? []), o]);
  });
  let nr = 0;
  for (const meshes of groups.values()) {
    nr++;
    const first = meshes[0]!;
    if (meshes.length < 2) continue;
    const bones = first.skeleton.bones;
    const order = new Map(bones.map((b, i) => [b.name, i]));
    // The pack stores each piece in its own small box, with the way back hidden in the
    // rest pose: `into` is what takes a piece's points to the first one's box. Every
    // piece must hang on bones the first one has, and one such step must fit them all.
    const tmp = new THREE.Matrix4();
    const into = meshes.map((m) => {
      if (!m.bindMatrix.equals(first.bindMatrix)) return null;
      let step: THREE.Matrix4 | null = null;
      for (let i = 0; i < m.skeleton.bones.length; i++) {
        const at = order.get(m.skeleton.bones[i]!.name);
        if (at === undefined || bones[at] !== m.skeleton.bones[i]) return null;
        tmp.copy(first.skeleton.boneInverses[at]!).invert().multiply(m.skeleton.boneInverses[i]!);
        if (!step) step = tmp.clone();
        else if (tmp.elements.some((v, e) => Math.abs(v - step!.elements[e]!) > 2e-3)) return null;
      }
      return step;
    });
    if (into.some((s) => !s)) continue;
    const id = `${key}/${nr}`;
    let geo = joined.get(id);
    if (geo === undefined) {
      const parts = meshes.map((m, i) => prepared(m, order)?.applyMatrix4(into[i]!) ?? null);
      geo = parts.some((p) => !p) ? null : mergeGeometries(parts as THREE.BufferGeometry[]);
      joined.set(id, geo);
    }
    if (!geo) continue;
    const whole = new THREE.SkinnedMesh(geo, first.material);
    whole.name = 'Body_joined';
    whole.castShadow = first.castShadow;
    whole.receiveShadow = first.receiveShadow;
    // The rest-pose bounds don't follow the animation; the room is small enough to skip the test.
    whole.frustumCulled = false;
    first.parent!.add(whole);
    whole.position.copy(first.position);
    whole.quaternion.copy(first.quaternion);
    whole.scale.copy(first.scale);
    whole.bind(first.skeleton, first.bindMatrix);
    for (const m of meshes) {
      if (m !== first) gone.add(m.material as THREE.Material);
      m.removeFromParent();
    }
  }
  return gone;
}
