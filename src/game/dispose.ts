// Frees GPU memory for a scene or part of it, but never the shared pieces:
// cached geometries from models.ts and everything from the KayKit packs.

import * as THREE from 'three';
import { isAssetResource } from './assets';
import { isSharedGeometry } from './models';

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
    if (o instanceof THREE.Light) (o as THREE.Light & { dispose?: () => void }).dispose?.();
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.LineSegments || o instanceof THREE.Points) {
      // Sprites share one built-in geometry.
      if (!(o instanceof THREE.Sprite) && !isSharedGeometry(o.geometry) && !isAssetResource(o.geometry) && !o.geometry.userData.shared) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats as THREE.Material[]) {
        // What the figures and the scenery share is kept: making it anew costs more than it holds.
        if (isAssetResource(m) || m.userData.keep) continue;
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map && !isAssetResource(map)) map.dispose();
        m.dispose();
      }
    }
  });
}
