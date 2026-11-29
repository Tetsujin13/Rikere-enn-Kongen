// Placeholder 3D models built from simple shapes, in a warm Torchlight-like
// palette. They are swapped for KayKit glTF models later; everything else
// only talks to the Object3D these functions return.

import * as THREE from 'three';

const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });

export interface HeroModel {
  root: THREE.Group;
  swordPivot: THREE.Group;
  body: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
}

export function createHero(): HeroModel {
  const root = new THREE.Group();
  const armour = mat(0x4f7cc4, { metalness: 0.35, roughness: 0.45 });
  const trim = mat(0xf2c14e, { metalness: 0.6, roughness: 0.35 });
  const skin = mat(0xf0c8a0);
  const steel = mat(0xdfe6ee, { metalness: 0.85, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.42, 4, 12), armour);
  body.position.y = 0.55;
  body.castShadow = true;
  root.add(body);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.04, 6, 16), trim);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.48;
  root.add(belt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), skin);
  head.position.y = 1.05;
  head.castShadow = true;
  root.add(head);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel);
  helmet.position.y = 1.07;
  root.add(helmet);

  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 8), mat(0xd94a3d));
  plume.position.set(0, 1.33, -0.05);
  root.add(plume);

  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), mat(0x8c3b2e));
  shield.rotation.z = Math.PI / 2;
  shield.position.set(-0.3, 0.6, 0.05);
  shield.castShadow = true;
  root.add(shield);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), trim);
  boss.position.set(-0.34, 0.6, 0.05);
  root.add(boss);

  // The sword swings around a pivot at the right shoulder.
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.3, 0.65, 0);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.75), steel);
  blade.position.z = 0.45;
  blade.castShadow = true;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), trim);
  guard.position.z = 0.08;
  swordPivot.add(blade, guard);
  root.add(swordPivot);

  return { root, swordPivot, body, materials: [armour, skin] };
}

export interface MonsterModel {
  root: THREE.Group;
  body: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

export function createSnotling(): MonsterModel {
  const root = new THREE.Group();
  const material = mat(0x7cc35a, { roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), material);
  body.scale.set(1, 0.85, 1);
  body.position.y = 0.28;
  body.castShadow = true;
  root.add(body);

  const white = mat(0xffffff, { roughness: 0.3 });
  const black = mat(0x111111);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), white);
    eye.position.set(side * 0.11, 0.4, 0.22);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), black);
    pupil.position.set(side * 0.11, 0.4, 0.29);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 6), mat(0xe8dcc0));
    horn.position.set(side * 0.16, 0.55, 0.02);
    horn.rotation.z = -side * 0.4;
    root.add(eye, pupil, horn);
  }
  // A drip of snot, naturally.
  const drip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat(0xb8f28a, { transparent: true, opacity: 0.85 }));
  drip.position.set(0.02, 0.26, 0.28);
  drip.scale.y = 1.6;
  root.add(drip);

  return { root, body, material };
}

export function createSpikes(): { root: THREE.Group; spikes: THREE.Group } {
  const root = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.9), mat(0x3a332d, { roughness: 0.9 }));
  plate.position.y = 0.02;
  plate.receiveShadow = true;
  root.add(plate);
  const holes = mat(0x16120f);
  const spikes = new THREE.Group();
  const steel = mat(0xc9ced6, { metalness: 0.8, roughness: 0.3 });
  for (const [x, z] of [
    [-0.25, -0.25],
    [0.25, -0.25],
    [0, 0],
    [-0.25, 0.25],
    [0.25, 0.25],
  ] as const) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 8), holes);
    hole.position.set(x, 0.045, z);
    root.add(hole);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 8), steel);
    spike.position.set(x, 0.25, z);
    spike.castShadow = true;
    spikes.add(spike);
  }
  root.add(spikes);
  return { root, spikes };
}

export function createVault(): { root: THREE.Group; lid: THREE.Mesh; light: THREE.PointLight } {
  const root = new THREE.Group();
  const wood = mat(0x7a4a24, { roughness: 0.8 });
  const gold = mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x4a3000 });
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), wood);
  chest.position.y = 0.25;
  chest.castShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.5;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.64), gold);
  band.position.y = 0.42;
  root.add(chest, lid, band);
  // A heap of coins around the chest.
  const coinGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 12);
  for (let i = 0; i < 26; i++) {
    const coin = new THREE.Mesh(coinGeo, gold);
    const a = (i / 26) * Math.PI * 2 * 3;
    const r = 0.55 + (i % 4) * 0.08;
    coin.position.set(Math.cos(a) * r, 0.02 + (i % 3) * 0.02, Math.sin(a) * r * 0.8);
    coin.rotation.set((i % 5) * 0.3, 0, (i % 3) * 0.4);
    root.add(coin);
  }
  const light = new THREE.PointLight(0xffc55a, 6, 7, 1.6);
  light.position.y = 1.2;
  root.add(light);
  return { root, lid, light };
}

export function createCoin(): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.03, 14),
    mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x5a3a00 }),
  );
}
