// Traps, the vault and the mimic built from KayKit dungeon pieces (CC0).
// They keep the same moving parts as the hand-built ones (TrapModel.part
// and part2), so the renderer animates them the same way.

import * as THREE from 'three';
import type { TrapId } from '../core/types';
import { clonePiece } from './assets';

export interface KitTrap {
  root: THREE.Group;
  part?: THREE.Object3D;
  part2?: THREE.Object3D;
}

/** A piece, scaled and placed in its own holder. */
function piece(name: string, scale: number | [number, number, number], y = 0): THREE.Group | null {
  const obj = clonePiece(name);
  if (!obj) return null;
  const holder = new THREE.Group();
  if (Array.isArray(scale)) obj.scale.set(scale[0], scale[1], scale[2]);
  else obj.scale.setScalar(scale);
  obj.position.y = y;
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  holder.add(obj);
  return holder;
}

function find(root: THREE.Object3D, name: string): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!hit && o.name === name) hit = o;
  });
  return hit;
}

/** Gives a piece its own materials (for hit flashes), returned for the flash list. */
function ownMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const out: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = (o.material as THREE.MeshStandardMaterial).clone();
    o.material = m;
    out.push(m);
  });
  return out;
}

export function createKitTrap(type: TrapId, seal: () => THREE.Group): KitTrap | null {
  switch (type) {
    case 'spikes': {
      // The big spike tile is 4 × 4 units: a quarter makes one tile. The spikes rise out of it.
      const base = piece('floor_tile_big_spikes', 0.25);
      if (!base) return null;
      const spikes = find(base, 'spikes');
      if (!spikes) return null;
      spikes.parent?.remove(spikes);
      const part = new THREE.Group();
      const scaled = new THREE.Group();
      scaled.scale.setScalar(0.25);
      scaled.add(spikes);
      part.add(scaled);
      base.add(part);
      return { root: base, part };
    }
    case 'barricade': {
      // A heap of crates you have to smash through.
      const g = piece('crates_stacked', 0.46);
      if (!g) return null;
      const root = new THREE.Group();
      root.add(g);
      return { root, part: g };
    }
    case 'powder_barrel': {
      const barrel = piece('barrel_small', 0.78);
      if (!barrel) return null;
      // A red warning label and a fuse spark, as before.
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshStandardMaterial({ color: 0xd93a2b, emissive: 0x5a0a00, side: THREE.DoubleSide }));
      label.position.set(0, 0.42, 0.395);
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff7b00, emissiveIntensity: 2.5 }));
      spark.position.y = 0.9;
      spark.visible = false;
      barrel.add(label, spark);
      const root = new THREE.Group();
      root.add(barrel);
      return { root, part: barrel, part2: spark };
    }
    case 'bonus_chest': {
      const chest = piece('chest', 0.42);
      if (!chest) return null;
      const lid = find(chest, 'chest_lid');
      if (!lid) return null;
      const coins = piece('coin_stack_small', 0.4, 0.2);
      if (coins) {
        coins.visible = false;
        chest.add(coins);
      }
      lid.userData.coins = coins ?? new THREE.Object3D();
      const s = seal();
      s.scale.setScalar(0.8);
      chest.add(s);
      return { root: chest, part: lid, part2: s };
    }
    default:
      return null;
  }
}

/** The treasure: a golden chest with a pile of coins and its own warm light. */
export function createKitVault(seal: () => THREE.Group): { root: THREE.Group; lid: THREE.Mesh; light: THREE.PointLight; seal: THREE.Group } | null {
  const chest = piece('chest_gold', 0.6);
  if (!chest) return null;
  const lid = find(chest, 'chest_gold_lid');
  if (!(lid instanceof THREE.Mesh)) return null;
  for (const [x, z, n] of [
    [0.75, 0.25, 'coin_stack_large'],
    [-0.7, 0.35, 'coin_stack_medium'],
    [0.45, -0.55, 'coin_stack_small'],
    [-0.55, -0.4, 'coin_stack_small'],
  ] as const) {
    const c = piece(n, 0.35);
    if (c) {
      c.position.set(x, 0, z);
      chest.add(c);
    }
  }
  const light = new THREE.PointLight(0xffc55a, 6, 7, 1.6);
  light.position.y = 1.2;
  chest.add(light);
  const s = seal();
  chest.add(s);
  return { root: chest, lid, light, seal: s };
}

/** The mimic: a real chest with teeth and a tongue. */
export function createKitMimic(): { root: THREE.Group; body: THREE.Object3D; materials: THREE.MeshStandardMaterial[]; extra: THREE.Object3D; height: number } | null {
  const chest = piece('chest', 0.5);
  if (!chest) return null;
  const lid = find(chest, 'chest_lid');
  if (!lid) return null;
  const materials = ownMaterials(chest);
  const tooth = new THREE.MeshStandardMaterial({ color: 0xfaf3e0 });
  const toothGeo = new THREE.ConeGeometry(0.08, 0.24, 5);
  for (let i = 0; i < 6; i++) {
    // Lid space is in KayKit units (×2 the game's).
    const t = new THREE.Mesh(toothGeo, tooth);
    t.position.set(-0.6 + i * 0.24, -0.05, 1.05);
    t.rotation.x = Math.PI;
    lid.add(t);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.5), new THREE.MeshStandardMaterial({ color: 0xc2185b }));
  tongue.position.set(0, 0.55, 0.15);
  tongue.visible = false;
  chest.add(tongue);
  lid.userData.tongue = tongue;
  // Glowing eyes under the lid.
  const eye = new THREE.MeshStandardMaterial({ color: 0xffe14a, emissive: 0xffb000, emissiveIntensity: 1.5 });
  for (const x of [-0.18, 0.18]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eye);
    e.position.set(x, 0.52, 0.32);
    chest.add(e);
  }
  const root = new THREE.Group();
  root.add(chest);
  return { root, body: chest, materials, extra: lid, height: 0.9 };
}
