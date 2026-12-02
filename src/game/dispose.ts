// Frees GPU memory for a scene or part of it, but never the shared pieces:
// cached geometries from models.ts and everything from the KayKit packs.

import * as THREE from 'three';
import { isAssetResource } from './assets';
import { isSharedGeometry } from './models';

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.LineSegments || o instanceof THREE.Points) {
      // Sprites share one built-in geometry.
      if (!(o instanceof THREE.Sprite) && !isSharedGeometry(o.geometry) && !isAssetResource(o.geometry)) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats as THREE.Material[]) {
        if (isAssetResource(m)) continue;
        const map = (m as THREE.MeshBasicMaterial).map;
        if (map && !isAssetResource(map)) map.dispose();
        m.dispose();
      }
    }
  });
}
