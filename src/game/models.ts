// Placeholder 3D models built from simple shapes, in a warm Torchlight-like
// palette. They are swapped for KayKit glTF models later; everything else
// only talks to the objects these functions return.
// Models face +z ("forward"); the renderer turns them with rotation.y.

import type { Look } from '../core/hero/look';
import type { MobId } from '../core/mobs';
import * as THREE from 'three';
import type { ClassId, MonsterId, TrapId } from '../core/types';
import { createHeroActor, createMonsterActor, type Actor } from './actors';
import { assets } from './assets';
import { createKitMimic, createKitTrap, createKitVault } from './kitProps';

const geoCache = new Map<string, THREE.BufferGeometry>();
const cachedGeometries = new Set<THREE.BufferGeometry>();

/** Shared geometries live for the whole app; only per-raid ones are disposed. */
export function isSharedGeometry(g: THREE.BufferGeometry): boolean {
  return cachedGeometries.has(g);
}
function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
    cachedGeometries.add(g);
  }
  return g as T;
}

export const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  return o;
}

const sphere = (r: number, w = 14, h = 10) => geo(`s${r}-${w}`, () => new THREE.SphereGeometry(r, w, h));
const box = (x: number, y: number, z: number) => geo(`b${x}-${y}-${z}`, () => new THREE.BoxGeometry(x, y, z));
const cyl = (rt: number, rb: number, h: number, s = 12) => geo(`c${rt}-${rb}-${h}-${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const cone = (r: number, h: number, s = 8) => geo(`k${r}-${h}-${s}`, () => new THREE.ConeGeometry(r, h, s));
const capsule = (r: number, l: number) => geo(`p${r}-${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 12));

// ------------------------------------------------------------------ hero

export interface HeroModel {
  root: THREE.Group;
  /** Rotates for swings (knight) or recoils for shots (hunter). */
  weaponPivot: THREE.Group;
  body: THREE.Mesh;
  /** Materials that flash red when hurt. */
  materials: THREE.MeshStandardMaterial[];
  /** The animated KayKit character, when the models are loaded. */
  actor?: Actor;
}

const ARMOUR_COLORS: Record<ClassId, number> = {
  warrior: 0x8c3b2e,
  paladin: 0xe8d9a8,
  deathknight: 0x2c3440,
  shaman: 0x2f6aa8,
  hunter: 0x4c7a3a,
  rogue: 0x3a3340,
  druid: 0x7a5a2a,
  priest: 0xf2f0e8,
  mage: 0x6a3fb5,
  warlock: 0x5a1f4a,
};

export function createHero(classId: ClassId, form: 'caster' | 'bear' | 'cat' = 'caster', look?: Look): HeroModel {
  if (form !== 'caster') return createBeast(form);
  const actor = assets.ready ? createHeroActor(classId, look) : null;
  if (actor) {
    const weaponPivot = new THREE.Group();
    const body = new THREE.Mesh();
    actor.root.add(weaponPivot, body);
    return { root: actor.root, weaponPivot, body, materials: actor.materials, actor };
  }
  const root = new THREE.Group();
  const armour = mat(ARMOUR_COLORS[classId], classId === 'warrior' || classId === 'paladin' || classId === 'deathknight' ? { metalness: 0.4, roughness: 0.45 } : { roughness: 0.75 });
  const trim = mat(0xf2c14e, { metalness: 0.6, roughness: 0.35 });
  const skin = mat(0xf0c8a0);
  const steel = mat(0xdfe6ee, { metalness: 0.85, roughness: 0.25 });
  const wood = mat(0x8a5a2b, { roughness: 0.7 });
  const plate = classId === 'warrior' || classId === 'paladin' || classId === 'deathknight';

  const body = mesh(capsule(plate ? 0.29 : 0.26, 0.42), armour, 0, 0.55, 0);
  root.add(body);
  const belt = mesh(geo('belt', () => new THREE.TorusGeometry(0.255, 0.04, 6, 16)), plate || classId === 'mage' || classId === 'priest' ? trim : wood, 0, 0.48, 0);
  belt.rotation.x = Math.PI / 2;
  root.add(belt);
  root.add(mesh(sphere(0.2, 16, 12), skin, 0, 1.05, 0));
  const helmet = (m: THREE.MeshStandardMaterial) => mesh(geo('helmet', () => new THREE.SphereGeometry(0.215, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), m, 0, 1.07, 0);
  const shield = (color: number) => {
    const sh = mesh(cyl(0.22, 0.22, 0.05, 16), mat(color), -0.3, 0.6, 0.05);
    sh.rotation.z = Math.PI / 2;
    root.add(sh, mesh(sphere(0.06, 8, 6), trim, -0.34, 0.6, 0.05));
  };
  const staff = (orbColor: number) => {
    const st = mesh(cyl(0.03, 0.04, 1.1, 8), wood, 0, 0.1, 0);
    const orb = mesh(sphere(0.1, 12, 10), mat(orbColor, { emissive: orbColor, emissiveIntensity: 1.1 }), 0, 0.7, 0, false);
    weaponPivot.add(st, orb);
  };

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.3, 0.65, 0.02);
  switch (classId) {
    case 'warrior': {
      root.add(helmet(steel), mesh(cone(0.06, 0.25), mat(0xd94a3d), 0, 1.33, -0.05));
      shield(0x6a2a20);
      weaponPivot.add(mesh(box(0.07, 0.04, 0.75), steel, 0, 0, 0.45), mesh(box(0.22, 0.05, 0.05), trim, 0, 0, 0.08));
      break;
    }
    case 'paladin': {
      root.add(helmet(trim));
      shield(0x2f5aa8);
      const handle = mesh(cyl(0.035, 0.035, 0.7, 8), wood, 0, 0, 0.3);
      handle.rotation.x = Math.PI / 2;
      weaponPivot.add(handle, mesh(box(0.22, 0.2, 0.3), mat(0xc9c9c9, { metalness: 0.8 }), 0, 0, 0.7));
      break;
    }
    case 'deathknight': {
      const hornMat = mat(0x9fe0ff, { emissive: 0x2a8ac0, emissiveIntensity: 0.6 });
      const hornL = mesh(cone(0.05, 0.28, 8), hornMat, -0.2, 1.22, 0);
      hornL.rotation.z = 0.7;
      const hornR = mesh(cone(0.05, 0.28, 8), hornMat, 0.2, 1.22, 0);
      hornR.rotation.z = -0.7;
      root.add(helmet(mat(0x3a3f4a, { metalness: 0.7 })), hornL, hornR);
      weaponPivot.add(mesh(box(0.09, 0.04, 0.95), mat(0x9fe0ff, { emissive: 0x3aa0e0, emissiveIntensity: 0.8 }), 0, 0, 0.55), mesh(box(0.25, 0.05, 0.05), steel, 0, 0, 0.08));
      break;
    }
    case 'shaman': {
      root.add(mesh(sphere(0.13, 10, 8), mat(0x6a4a2a), 0, 0.93, 0.12));
      const mask = mesh(box(0.3, 0.12, 0.05), mat(0xd8b070), 0, 1.12, 0.19);
      root.add(mask);
      shield(0x7a5a2a);
      const handle = mesh(cyl(0.035, 0.035, 0.8, 8), wood, 0, 0, 0.35);
      handle.rotation.x = Math.PI / 2;
      weaponPivot.add(handle, mesh(box(0.05, 0.3, 0.22), steel, 0, 0.1, 0.72));
      break;
    }
    case 'hunter': {
      root.add(mesh(cone(0.25, 0.35, 12), mat(0x3d6130), 0, 1.22, -0.02));
      const quiver = mesh(cyl(0.07, 0.07, 0.45), wood, -0.12, 0.75, -0.25);
      quiver.rotation.x = 0.4;
      root.add(quiver);
      weaponPivot.position.set(0.05, 0.7, 0.32);
      const bow = mesh(geo('bow', () => new THREE.TorusGeometry(0.38, 0.03, 6, 20, Math.PI)), wood);
      bow.rotation.set(0, 0, Math.PI / 2);
      weaponPivot.add(bow, mesh(box(0.01, 0.76, 0.01), mat(0xeeeeee), -0.0, 0, 0, false));
      break;
    }
    case 'rogue': {
      root.add(mesh(cone(0.24, 0.3, 12), mat(0x2a2530), 0, 1.2, -0.03), mesh(box(0.32, 0.08, 0.05), mat(0x111111), 0, 1.02, 0.18));
      weaponPivot.add(mesh(box(0.05, 0.03, 0.38), steel, 0, 0, 0.25));
      const off = mesh(box(0.05, 0.03, 0.38), steel, -0.6, 0, 0.25);
      weaponPivot.add(off);
      break;
    }
    case 'druid': {
      const antlerMat = mat(0xd8c8a0);
      const aL = mesh(cone(0.03, 0.3, 6), antlerMat, -0.12, 1.3, 0);
      aL.rotation.z = 0.5;
      const aR = mesh(cone(0.03, 0.3, 6), antlerMat, 0.12, 1.3, 0);
      aR.rotation.z = -0.5;
      root.add(aL, aR, mesh(sphere(0.12, 10, 8), mat(0x8a6a3a), 0, 0.93, 0.12));
      staff(0x7dff6a);
      break;
    }
    case 'priest': {
      root.add(mesh(cyl(0.2, 0.24, 0.08, 16), trim, 0, 1.24, 0));
      weaponPivot.add(mesh(cyl(0.025, 0.03, 0.8, 8), trim, 0, 0.1, 0), mesh(sphere(0.09, 12, 10), mat(0xfff0a0, { emissive: 0xffe060, emissiveIntensity: 1.2 }), 0, 0.55, 0, false));
      break;
    }
    case 'mage': {
      const hat = mesh(cone(0.26, 0.55, 14), mat(0x4b2a8a), 0, 1.42, 0);
      const brim = mesh(cyl(0.34, 0.34, 0.03, 18), mat(0x4b2a8a), 0, 1.18, 0);
      root.add(hat, brim, mesh(sphere(0.12, 10, 8), mat(0xe8e8f0), 0, 0.93, 0.12));
      weaponPivot.add(mesh(cyl(0.02, 0.025, 0.55, 8), wood, 0, 0.05, 0), mesh(sphere(0.06, 10, 8), mat(0x8fd0ff, { emissive: 0x4fa8ff, emissiveIntensity: 1.2 }), 0, 0.35, 0, false));
      break;
    }
    case 'warlock': {
      const hood = mesh(cone(0.27, 0.45, 12), mat(0x3a0f30), 0, 1.25, -0.02);
      root.add(hood, mesh(sphere(0.04, 6, 6), mat(0x9aff6a, { emissive: 0x6aff3a, emissiveIntensity: 1.5 }), -0.07, 1.06, 0.18, false), mesh(sphere(0.04, 6, 6), mat(0x9aff6a, { emissive: 0x6aff3a, emissiveIntensity: 1.5 }), 0.07, 1.06, 0.18, false));
      weaponPivot.position.set(0.28, 0.7, 0.2);
      weaponPivot.add(mesh(box(0.26, 0.06, 0.32), mat(0x2a1a1a), 0, 0, 0), mesh(box(0.2, 0.065, 0.26), mat(0x9a4fd8, { emissive: 0x5a1f9a, emissiveIntensity: 0.6 }), 0, 0, 0, false));
      break;
    }
  }
  root.add(weaponPivot);
  return { root, weaponPivot, body, materials: [armour, skin] };
}

/** Druid shapes: a big brown bear or a lean black cat. */
function createBeast(form: 'bear' | 'cat'): HeroModel {
  const root = new THREE.Group();
  const bear = form === 'bear';
  const fur = mat(bear ? 0x6a4422 : 0x2a2a30, { roughness: 0.9 });
  const body = mesh(capsule(bear ? 0.34 : 0.22, bear ? 0.5 : 0.55), fur, 0, bear ? 0.45 : 0.32, 0);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  const head = mesh(sphere(bear ? 0.24 : 0.17, 12, 10), fur, 0, bear ? 0.6 : 0.45, bear ? 0.52 : 0.45);
  root.add(head);
  const ear = (x: number) => mesh(bear ? sphere(0.07, 8, 6) : cone(0.06, 0.14, 6), fur, x, bear ? 0.82 : 0.62, bear ? 0.5 : 0.45);
  root.add(ear(-0.12), ear(0.12));
  const eyes = mat(bear ? 0x222222 : 0xf2d14e, bear ? {} : { emissive: 0xc0a020, emissiveIntensity: 0.8 });
  root.add(mesh(sphere(0.03, 6, 6), eyes, -0.07, bear ? 0.66 : 0.5, bear ? 0.74 : 0.6, false), mesh(sphere(0.03, 6, 6), eyes, 0.07, bear ? 0.66 : 0.5, bear ? 0.74 : 0.6, false));
  for (const [x, z] of [
    [-0.18, 0.3],
    [0.18, 0.3],
    [-0.18, -0.3],
    [0.18, -0.3],
  ] as const) root.add(mesh(cyl(bear ? 0.08 : 0.05, bear ? 0.08 : 0.05, bear ? 0.3 : 0.25, 8), fur, x, bear ? 0.15 : 0.12, z));
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, 0.5, 0.5);
  root.add(weaponPivot);
  return { root, weaponPivot, body, materials: [fur] };
}

/** Pets, totems and summons. */
export function createAlly(look: string): THREE.Group {
  const root = new THREE.Group();
  switch (look) {
    case 'totem': {
      root.add(mesh(cyl(0.12, 0.15, 0.7, 8), mat(0x8a5a2b), 0, 0.35, 0), mesh(box(0.3, 0.18, 0.18), mat(0xd94a3d), 0, 0.62, 0.02), mesh(sphere(0.05, 6, 6), mat(0xf2d14e, { emissive: 0xc0a020, emissiveIntensity: 1 }), 0, 0.8, 0.1, false));
      break;
    }
    case 'wolf':
    case 'ghoul': {
      const fur = mat(look === 'wolf' ? 0x7a7a80 : 0x6a7a5a, { roughness: 0.9 });
      const b = mesh(capsule(0.16, 0.4), fur, 0, 0.3, 0);
      b.rotation.x = Math.PI / 2;
      root.add(b, mesh(sphere(0.14, 10, 8), fur, 0, 0.4, 0.35));
      break;
    }
    case 'imp': {
      root.add(mesh(capsule(0.14, 0.2), mat(0xc0402a), 0, 0.4, 0), mesh(sphere(0.13, 10, 8), mat(0xd04a30), 0, 0.68, 0), mesh(cone(0.03, 0.12, 6), mat(0x222222), -0.07, 0.82, 0), mesh(cone(0.03, 0.12, 6), mat(0x222222), 0.07, 0.82, 0));
      break;
    }
    case 'treant': {
      root.add(mesh(cyl(0.14, 0.2, 0.9, 8), mat(0x6a4a2a), 0, 0.45, 0), mesh(sphere(0.32, 10, 8), mat(0x3d8a3a), 0, 1.0, 0));
      break;
    }
    case 'elemental': {
      root.add(mesh(sphere(0.32, 12, 10), mat(0x5a9ad8, { emissive: 0x2a5aa8, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), 0, 0.6, 0));
      break;
    }
    default: {
      root.add(mesh(sphere(0.25, 12, 10), mat(0xd8d0ff, { emissive: 0x8a7ad8, emissiveIntensity: 0.9, transparent: true, opacity: 0.7 }), 0, 0.6, 0, false));
      break;
    }
  }
  return root;
}

/** The wandering merchant: a little gnome with a big backpack. */
export function createMerchant(): THREE.Group {
  const root = new THREE.Group();
  root.add(mesh(capsule(0.2, 0.3), mat(0x7a4fa0, { roughness: 0.8 }), 0, 0.4, 0));
  root.add(mesh(sphere(0.17, 14, 10), mat(0xf0c8a0), 0, 0.82, 0));
  root.add(mesh(sphere(0.12, 10, 8), mat(0xeeeeee), 0, 0.72, 0.1));
  root.add(mesh(cone(0.2, 0.42, 12), mat(0xd94a3d), 0, 1.1, 0));
  root.add(mesh(box(0.42, 0.5, 0.26), mat(0x8a5a2b, { roughness: 0.8 }), 0, 0.6, -0.27));
  root.add(mesh(sphere(0.07, 8, 6), mat(0xf2c14e, { metalness: 0.6, emissive: 0x6a4a00, emissiveIntensity: 0.6 }), 0.16, 0.95, -0.35));
  return root;
}

// -------------------------------------------------------------- monsters

export interface MonsterModel {
  root: THREE.Group;
  /** The part that squashes and bobs. */
  body: THREE.Object3D;
  /** Materials that flash when hit. */
  materials: THREE.MeshStandardMaterial[];
  /** Mimic lid, beetle fuse spark, shaman orb … */
  extra?: THREE.Object3D;
  height: number;
  /** The animated KayKit character, when the models are loaded. */
  actor?: Actor;
}

function eyes(root: THREE.Object3D, y: number, z: number, spread: number, size = 0.07, color = 0xffffff): void {
  const white = mat(color, { roughness: 0.3, emissive: color === 0xffffff ? 0x000000 : color, emissiveIntensity: 0.8 });
  const black = mat(0x111111);
  for (const s of [-1, 1]) {
    root.add(mesh(sphere(size, 10, 8), white, s * spread, y, z, false));
    if (color === 0xffffff) root.add(mesh(sphere(size * 0.5, 8, 6), black, s * spread, y, z + size * 0.8, false));
  }
}

export function createMonster(type: MonsterId, skin?: MobId): MonsterModel {
  const actor = assets.ready ? createMonsterActor(skin) : null;
  if (actor) {
    const body = new THREE.Object3D();
    actor.root.add(body);
    return { root: actor.root, body, materials: actor.materials, height: actor.height, actor };
  }
  const root = new THREE.Group();
  switch (type) {
    case 'snotling': {
      const m = mat(0x7cc35a, { roughness: 0.55 });
      const body = mesh(sphere(0.3, 16, 12), m, 0, 0.28, 0);
      body.scale.set(1, 0.85, 1);
      root.add(body);
      eyes(root, 0.4, 0.22, 0.11);
      for (const s of [-1, 1]) {
        const horn = mesh(cone(0.04, 0.14, 6), mat(0xe8dcc0), s * 0.16, 0.55, 0.02);
        horn.rotation.z = -s * 0.4;
        root.add(horn);
      }
      const drip = mesh(sphere(0.035, 8, 6), mat(0xb8f28a, { transparent: true, opacity: 0.85 }), 0.02, 0.26, 0.28, false);
      drip.scale.y = 1.6;
      root.add(drip);
      return { root, body, materials: [m], height: 0.75 };
    }
    case 'skeleton_archer': {
      const bone = mat(0xe9e2cf, { roughness: 0.6 });
      const body = new THREE.Group();
      body.add(mesh(capsule(0.17, 0.45), bone, 0, 0.55, 0));
      for (let i = 0; i < 3; i++) body.add(mesh(box(0.42, 0.03, 0.22), bone, 0, 0.5 + i * 0.1, 0));
      body.add(mesh(sphere(0.18, 12, 10), bone, 0, 1.0, 0));
      eyes(body, 1.02, 0.14, 0.07, 0.045, 0xff5533);
      const bow = mesh(geo('bow', () => new THREE.TorusGeometry(0.38, 0.03, 6, 20, Math.PI)), mat(0x5a3a1e), 0.05, 0.7, 0.3);
      bow.rotation.set(0, 0, Math.PI / 2);
      body.add(bow);
      root.add(body);
      return { root, body, materials: [bone], height: 1.3 };
    }
    case 'troll': {
      const skin = mat(0x7f8f6a, { roughness: 0.85 });
      const body = new THREE.Group();
      const torso = mesh(sphere(0.5, 16, 12), skin, 0, 0.62, 0);
      torso.scale.set(1.1, 1.05, 0.9);
      body.add(torso);
      body.add(mesh(sphere(0.22, 12, 10), skin, 0, 1.2, 0.18));
      eyes(body, 1.25, 0.36, 0.08, 0.04);
      body.add(mesh(cone(0.05, 0.16, 6), mat(0xf4ecd8), -0.07, 1.06, 0.38));
      const club = mesh(cyl(0.12, 0.06, 1.0, 10), mat(0x6b4423), 0.55, 0.75, 0.25);
      club.rotation.x = 0.9;
      body.add(club);
      root.add(body);
      return { root, body, materials: [skin], extra: club, height: 1.6 };
    }
    case 'shaman': {
      const robe = mat(0x6a3d9a, { roughness: 0.8 });
      const body = new THREE.Group();
      body.add(mesh(cone(0.32, 0.95, 12), robe, 0, 0.48, 0));
      const mask = mesh(box(0.26, 0.3, 0.06), mat(0xd9b36b), 0, 1.02, 0.12);
      body.add(mesh(sphere(0.17, 12, 10), mat(0x7cc35a), 0, 1.02, 0), mask);
      eyes(body, 1.05, 0.16, 0.06, 0.035, 0x9cff6a);
      body.add(mesh(cyl(0.025, 0.025, 1.3, 6), mat(0x6b4423), 0.32, 0.7, 0.1));
      const orb = mesh(sphere(0.1, 12, 10), mat(0x9cff6a, { emissive: 0x5ad13a, emissiveIntensity: 1.4 }), 0.32, 1.4, 0.1, false);
      body.add(orb);
      root.add(body);
      return { root, body, materials: [robe], extra: orb, height: 1.5 };
    }
    case 'bomb_beetle': {
      const shell = mat(0x22201f, { roughness: 0.25, metalness: 0.3 });
      const body = new THREE.Group();
      const s = mesh(geo('beetle', () => new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), shell, 0, 0.08, 0);
      s.scale.set(1, 0.9, 1.2);
      body.add(s);
      for (const [x, z] of [
        [0.12, 0.05],
        [-0.12, 0.05],
        [0, -0.15],
      ] as const)
        body.add(mesh(sphere(0.05, 8, 6), mat(0xd93a2b), x, 0.3, z, false));
      body.add(mesh(sphere(0.12, 10, 8), shell, 0, 0.15, 0.32));
      const fuse = mesh(cyl(0.015, 0.015, 0.2, 5), mat(0x8a7a5a), 0, 0.45, -0.05, false);
      const spark = mesh(sphere(0.05, 8, 6), mat(0xffb347, { emissive: 0xff7b00, emissiveIntensity: 2 }), 0, 0.57, -0.05, false);
      body.add(fuse, spark);
      root.add(body);
      return { root, body, materials: [shell], extra: spark, height: 0.7 };
    }
    case 'shield_guard': {
      const armour = mat(0x6f7883, { metalness: 0.55, roughness: 0.4 });
      const body = new THREE.Group();
      body.add(mesh(capsule(0.3, 0.45), armour, 0, 0.6, 0));
      body.add(mesh(sphere(0.21, 12, 10), armour, 0, 1.12, 0));
      body.add(mesh(box(0.3, 0.05, 0.05), mat(0x111111), 0, 1.14, 0.2, false));
      const shield = mesh(box(0.7, 0.85, 0.08), mat(0x9a7b3c, { metalness: 0.5, roughness: 0.4 }), 0, 0.65, 0.42);
      shield.add(mesh(box(0.5, 0.06, 0.02), mat(0x5a4520), 0, 0.15, 0.05, false));
      body.add(shield);
      root.add(body);
      return { root, body, materials: [armour], extra: shield, height: 1.45 };
    }
    case 'fire_imp': {
      const skin = mat(0xd9452b, { roughness: 0.55 });
      const body = new THREE.Group();
      const torso = mesh(sphere(0.25, 12, 10), skin, 0, 0.5, 0);
      torso.scale.set(0.9, 1.2, 0.9);
      body.add(torso);
      body.add(mesh(sphere(0.18, 12, 10), skin, 0, 0.92, 0.04));
      eyes(body, 0.96, 0.18, 0.07, 0.04, 0xffe066);
      for (const s of [-1, 1]) {
        const horn = mesh(cone(0.05, 0.2, 6), mat(0x2b1a12), s * 0.12, 1.12, 0);
        horn.rotation.z = -s * 0.5;
        const wing = mesh(box(0.35, 0.25, 0.02), mat(0x7a2418, { side: THREE.DoubleSide }), s * 0.3, 0.75, -0.15, false);
        wing.rotation.y = s * 0.6;
        body.add(horn, wing);
      }
      const flame = mesh(sphere(0.12, 10, 8), mat(0xffa53a, { emissive: 0xff6a00, emissiveIntensity: 2 }), 0.28, 0.75, 0.2, false);
      body.add(flame);
      root.add(body);
      return { root, body, materials: [skin], extra: flame, height: 1.3 };
    }
    case 'mimic': {
      const kitMimic = assets.ready ? createKitMimic() : null;
      if (kitMimic) return kitMimic;
      const wood = mat(0x7a4a24, { roughness: 0.8 });
      const gold = mat(0xf2c14e, { metalness: 0.9, roughness: 0.25 });
      const body = new THREE.Group();
      body.add(mesh(box(0.9, 0.5, 0.6), wood, 0, 0.25, 0));
      body.add(mesh(box(0.94, 0.08, 0.64), gold, 0, 0.42, 0, false));
      // The lid hinges at the back; teeth and tongue sit under it.
      const lid = new THREE.Group();
      lid.position.set(0, 0.5, -0.3);
      const lidMesh = mesh(geo('lid', () => new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16, 1, false, 0, Math.PI)), wood, 0, 0, 0.3);
      lidMesh.rotation.z = Math.PI / 2;
      lid.add(lidMesh);
      const tooth = mat(0xfaf3e0);
      for (let i = 0; i < 6; i++) {
        const t = mesh(cone(0.04, 0.12, 5), tooth, -0.35 + i * 0.14, -0.04, 0.58, false);
        t.rotation.x = Math.PI;
        lid.add(t);
        body.add(mesh(cone(0.04, 0.12, 5), tooth, -0.35 + i * 0.14, 0.52, 0.28, false));
      }
      body.add(lid);
      const tongue = mesh(box(0.25, 0.04, 0.5), mat(0xc2185b), 0, 0.5, 0.3, false);
      tongue.visible = false;
      body.add(tongue);
      lid.userData.tongue = tongue;
      root.add(body);
      return { root, body, materials: [wood], extra: lid, height: 0.9 };
    }
    case 'troll_chieftain': {
      const skin = mat(0x6f8a5a, { roughness: 0.85 });
      const body = new THREE.Group();
      const torso = mesh(sphere(0.75, 18, 14), skin, 0, 0.95, 0);
      torso.scale.set(1.1, 1.05, 0.9);
      body.add(torso);
      body.add(mesh(sphere(0.32, 14, 12), skin, 0, 1.85, 0.25));
      eyes(body, 1.9, 0.52, 0.12, 0.06, 0xffd23a);
      for (const sx of [-1, 1]) body.add(mesh(cone(0.07, 0.25, 6), mat(0xf4ecd8), sx * 0.12, 1.66, 0.55));
      // Belt, shoulder pads and a crown, so you know who is in charge.
      const belt = mesh(geo('chiefbelt', () => new THREE.TorusGeometry(0.8, 0.08, 8, 24)), mat(0x5a3a1e), 0, 0.75, 0);
      belt.rotation.x = Math.PI / 2;
      body.add(belt);
      for (const sx of [-1, 1]) body.add(mesh(sphere(0.25, 10, 8), mat(0x6f7883, { metalness: 0.6, roughness: 0.4 }), sx * 0.72, 1.45, 0));
      body.add(crown(0.28, 2.12, 0.22));
      const club = mesh(cyl(0.2, 0.09, 1.6, 10), mat(0x5a3a1e), 0.85, 1.1, 0.35);
      club.rotation.x = 0.9;
      for (let i = 0; i < 5; i++) club.add(mesh(cone(0.05, 0.16, 5), mat(0xc9ced6, { metalness: 0.8 }), Math.cos(i * 1.3) * 0.2, 0.55, Math.sin(i * 1.3) * 0.2, false));
      body.add(club);
      root.add(body);
      return { root, body, materials: [skin], extra: club, height: 2.4 };
    }
    case 'snot_king': {
      const m = mat(0x6db34a, { roughness: 0.45 });
      const body = new THREE.Group();
      const blob = mesh(sphere(0.7, 20, 16), m, 0, 0.62, 0);
      blob.scale.set(1, 0.85, 1);
      body.add(blob);
      eyes(body, 0.95, 0.52, 0.24, 0.13);
      for (const sx of [-1, 1]) {
        const horn = mesh(cone(0.08, 0.3, 6), mat(0xe8dcc0), sx * 0.38, 1.22, 0.05);
        horn.rotation.z = -sx * 0.4;
        body.add(horn);
      }
      // A royal cape and a crown slightly too small.
      const cape = mesh(geo('cape', () => new THREE.CylinderGeometry(0.55, 0.8, 0.9, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8)), mat(0x8c1d40, { side: THREE.DoubleSide }), 0, 0.55, -0.05);
      body.add(cape);
      body.add(crown(0.22, 1.33, 0));
      const drip = mesh(sphere(0.07, 8, 6), mat(0xb8f28a, { transparent: true, opacity: 0.85 }), 0.05, 0.55, 0.66, false);
      drip.scale.y = 1.8;
      body.add(drip);
      root.add(body);
      return { root, body, materials: [m], extra: drip, height: 1.6 };
    }
    case 'fire_witch': {
      const robe = mat(0x8c2a1e, { roughness: 0.75 });
      const body = new THREE.Group();
      body.add(mesh(cone(0.42, 1.25, 14), robe, 0, 0.63, 0));
      body.add(mesh(sphere(0.19, 12, 10), mat(0xc9b89a), 0, 1.38, 0));
      eyes(body, 1.4, 0.16, 0.07, 0.04, 0xffa53a);
      const hat = mesh(cone(0.3, 0.75, 12), mat(0x2b1a12), 0, 1.78, 0);
      hat.rotation.z = 0.15;
      const brim = mesh(cyl(0.42, 0.42, 0.03, 16), mat(0x2b1a12), 0, 1.5, 0);
      body.add(hat, brim);
      body.add(mesh(cyl(0.03, 0.03, 1.7, 6), mat(0x4a2c17), 0.42, 0.9, 0.12));
      const orb = mesh(sphere(0.16, 12, 10), mat(0xffa53a, { emissive: 0xff5a00, emissiveIntensity: 2.4 }), 0.42, 1.8, 0.12, false);
      body.add(orb);
      root.add(body);
      return { root, body, materials: [robe], extra: orb, height: 2.2 };
    }
  }
}

function crown(size: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const gold = mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x3a2400 });
  g.add(mesh(cyl(size, size, size * 0.45, 12, ), gold, 0, 0, 0, false));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mesh(cone(size * 0.22, size * 0.6, 4), gold, Math.cos(a) * size * 0.9, size * 0.45, Math.sin(a) * size * 0.9, false));
  }
  g.position.set(0, y, z);
  return g;
}

/** Chains and a glowing lock: shown on the vault and bonus chests while sealed. */
export function createSeal(width = 1): THREE.Group {
  const g = new THREE.Group();
  const iron = mat(0x6a6f78, { metalness: 0.8, roughness: 0.35 });
  for (const rot of [0.6, -0.6]) {
    const chain = new THREE.Group();
    for (let i = -4; i <= 4; i++) {
      const link = mesh(geo('link', () => new THREE.TorusGeometry(0.07, 0.022, 6, 10)), iron, i * 0.12 * width, 0, 0, false);
      link.rotation.y = i % 2 === 0 ? 0 : Math.PI / 2;
      chain.add(link);
    }
    chain.rotation.set(0, rot, 0);
    chain.position.y = 0.45;
    g.add(chain);
  }
  const lock = mesh(box(0.22, 0.24, 0.1), mat(0xd93a2b, { emissive: 0xaa1a10, emissiveIntensity: 1.2, metalness: 0.5 }), 0, 0.5, 0.36, false);
  g.add(lock);
  return g;
}

// ----------------------------------------------------------------- traps

export interface TrapModel {
  root: THREE.Group;
  /** Moving part: spikes, wheel, jaws, flame … */
  part?: THREE.Object3D;
  part2?: THREE.Object3D;
}

export function createTrap(type: TrapId): TrapModel {
  const kit = assets.ready ? createKitTrap(type, () => createSeal(0.8)) : null;
  if (kit) return kit;
  const root = new THREE.Group();
  switch (type) {
    case 'spikes': {
      root.add(mesh(box(0.9, 0.04, 0.9), mat(0x3a332d, { roughness: 0.9 }), 0, 0.02, 0, false));
      const spikes = new THREE.Group();
      const steel = mat(0xc9ced6, { metalness: 0.8, roughness: 0.3 });
      for (const [x, z] of [
        [-0.25, -0.25],
        [0.25, -0.25],
        [0, 0],
        [-0.25, 0.25],
        [0.25, 0.25],
      ] as const) {
        root.add(mesh(cyl(0.07, 0.07, 0.01, 8), mat(0x16120f), x, 0.045, z, false));
        spikes.add(mesh(cone(0.07, 0.5), steel, x, 0.25, z));
      }
      root.add(spikes);
      return { root, part: spikes };
    }
    case 'flamethrower': {
      const iron = mat(0x3b3b40, { metalness: 0.7, roughness: 0.4 });
      root.add(mesh(box(0.8, 0.5, 0.8), iron, 0, 0.25, 0));
      const head = mesh(cone(0.22, 0.5, 10), mat(0x8a3324, { metalness: 0.4 }), 0, 0.45, 0.4);
      head.rotation.x = Math.PI / 2;
      root.add(head);
      // The flame is a stretched cone along +z, scaled to its length by the renderer.
      const flameGeo = geo('flame', () => new THREE.ConeGeometry(0.45, 1, 10, 1, true).translate(0, -0.5, 0));
      const flame = mesh(flameGeo, mat(0xff7a1a, { emissive: 0xff5500, emissiveIntensity: 2.2, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 0, 0.45, 0.5, false);
      flame.rotation.x = -Math.PI / 2;
      root.add(flame);
      return { root, part: flame };
    }
    case 'slime': {
      const goo = mat(0x8fd14f, { transparent: true, opacity: 0.55, roughness: 0.2, emissive: 0x1f3a10 });
      const pool = mesh(cyl(1.45, 1.45, 0.03, 24), goo, 0, 0.02, 0, false);
      pool.receiveShadow = true;
      root.add(pool);
      const bubbles = new THREE.Group();
      for (let i = 0; i < 6; i++) bubbles.add(mesh(sphere(0.06 + (i % 3) * 0.02, 8, 6), goo, Math.cos(i * 1.7) * 0.9, 0.05, Math.sin(i * 2.3) * 0.9, false));
      root.add(bubbles);
      return { root, part: bubbles };
    }
    case 'barricade': {
      const wood = mat(0x8a5a2b, { roughness: 0.85 });
      const group = new THREE.Group();
      for (const [y, rot] of [
        [0.35, 0.35],
        [0.75, -0.3],
      ] as const) {
        const plank = mesh(box(1.0, 0.18, 0.1), wood, 0, y, 0);
        plank.rotation.z = rot;
        group.add(plank);
      }
      for (const x of [-0.4, 0.4]) group.add(mesh(box(0.12, 1.1, 0.12), mat(0x5a3a1e), x, 0.55, 0.05));
      root.add(group);
      return { root, part: group };
    }
    case 'hamster_wheel': {
      const wheel = new THREE.Group();
      const rim = mat(0xb3863c, { metalness: 0.3 });
      const ring = mesh(geo('wheel', () => new THREE.TorusGeometry(0.5, 0.06, 8, 24)), rim);
      wheel.add(ring);
      for (let i = 0; i < 4; i++) {
        const spoke = mesh(box(0.04, 1.0, 0.04), rim, 0, 0, 0, false);
        spoke.rotation.z = (i * Math.PI) / 4;
        wheel.add(spoke);
      }
      for (const z of [-0.2, 0.2]) {
        const rim2 = mesh(geo('wheel', () => new THREE.TorusGeometry(0.5, 0.06, 8, 24)), rim, 0, 0, z);
        wheel.add(rim2);
      }
      wheel.position.y = 0.56;
      const holder = new THREE.Group();
      holder.add(wheel);
      // The hamster runs inside and stays upright.
      const hamster = mesh(sphere(0.13, 10, 8), mat(0xd9a066), 0, 0.2, 0);
      hamster.scale.set(1, 0.85, 1.3);
      hamster.add(mesh(sphere(0.04, 6, 4), mat(0xf5c6c6), 0, 0.04, 0.16, false));
      holder.add(hamster);
      root.add(holder);
      return { root, part: holder, part2: wheel };
    }
    case 'arrow_trap': {
      const stone = mat(0x8a8178, { roughness: 0.9 });
      root.add(mesh(box(0.85, 0.5, 0.85), stone, 0, 0.25, 0));
      const head = mesh(box(0.55, 0.55, 0.55), stone, 0, 0.78, 0);
      head.add(mesh(box(0.35, 0.06, 0.05), mat(0x111111), 0, -0.05, 0.28, false));
      eyes(head, 0.12, 0.28, 0.12, 0.05, 0xff4422);
      root.add(head);
      return { root, part: head };
    }
    case 'bear_trap': {
      const steel = mat(0x9aa0a8, { metalness: 0.8, roughness: 0.35 });
      root.add(mesh(cyl(0.12, 0.12, 0.04, 10), steel, 0, 0.03, 0, false));
      const jaws = new THREE.Group();
      for (const s of [-1, 1]) {
        const jaw = new THREE.Group();
        const arc = mesh(geo('jaw', () => new THREE.TorusGeometry(0.33, 0.025, 6, 16, Math.PI)), steel, 0, 0, 0, false);
        arc.rotation.x = Math.PI / 2;
        jaw.add(arc);
        for (let i = 1; i < 6; i++) {
          const t = mesh(cone(0.03, 0.09, 4), steel, Math.cos((i * Math.PI) / 6) * 0.33, 0.04, Math.sin((i * Math.PI) / 6) * 0.33, false);
          jaw.add(t);
        }
        jaw.rotation.y = s > 0 ? 0 : Math.PI;
        jaw.position.y = 0.04;
        jaw.userData.side = s;
        jaws.add(jaw);
      }
      root.add(jaws);
      return { root, part: jaws };
    }
    case 'trapdoor': {
      // Two plank leaves over a dark hole; they swing down when someone falls through.
      const wood = mat(0x5a3d22, { roughness: 0.9 });
      const iron = mat(0x2b2b2b, { metalness: 0.6, roughness: 0.5 });
      root.add(mesh(box(0.98, 0.02, 0.98), mat(0x020102), 0, 0.005, 0, false));
      const leaves = new THREE.Group();
      for (const s of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(s * 0.47, 0.03, 0);
        const leaf = mesh(box(0.46, 0.04, 0.92), wood, -s * 0.235, 0, 0, false);
        for (const z of [-0.3, 0.3]) leaf.add(mesh(box(0.42, 0.015, 0.05), iron, 0, 0.025, z, false));
        hinge.add(leaf);
        hinge.userData.side = s;
        leaves.add(hinge);
      }
      root.add(leaves);
      return { root, part: leaves };
    }
    case 'powder_barrel': {
      const wood = mat(0x7a4a24, { roughness: 0.8 });
      const barrel = new THREE.Group();
      barrel.add(mesh(cyl(0.36, 0.36, 0.85, 14), wood, 0, 0.43, 0));
      for (const y of [0.15, 0.71]) barrel.add(mesh(cyl(0.37, 0.37, 0.06, 14), mat(0x2b2b2b, { metalness: 0.6 }), 0, y, 0, false));
      barrel.add(mesh(box(0.3, 0.3, 0.02), mat(0xd93a2b), 0, 0.45, 0.36, false));
      const spark = mesh(sphere(0.07, 8, 6), mat(0xffb347, { emissive: 0xff7b00, emissiveIntensity: 2.5 }), 0, 0.95, 0, false);
      spark.visible = false;
      barrel.add(spark);
      root.add(barrel);
      return { root, part: barrel, part2: spark };
    }
    case 'bonus_chest': {
      const wood = mat(0x5e3a1c, { roughness: 0.8 });
      const gold = mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x4a3000 });
      root.add(mesh(box(0.7, 0.42, 0.5), wood, 0, 0.21, 0));
      root.add(mesh(box(0.74, 0.07, 0.54), gold, 0, 0.36, 0, false));
      const lid = new THREE.Group();
      lid.position.set(0, 0.42, -0.25);
      const lidMesh = mesh(geo('smalllid', () => new THREE.CylinderGeometry(0.25, 0.25, 0.7, 14, 1, false, 0, Math.PI)), wood, 0, 0, 0.25);
      lidMesh.rotation.z = Math.PI / 2;
      lid.add(lidMesh);
      root.add(lid);
      const coins = mesh(cyl(0.28, 0.3, 0.12, 12), gold, 0, 0.4, 0, false);
      coins.visible = false;
      root.add(coins);
      lid.userData.coins = coins;
      const seal = createSeal(0.8);
      seal.scale.setScalar(0.8);
      root.add(seal);
      return { root, part: lid, part2: seal };
    }
  }
}

// ----------------------------------------------------------- misc props

export function createVault(): { root: THREE.Group; lid: THREE.Object3D; light: THREE.PointLight; seal: THREE.Group } {
  const kit = assets.ready ? createKitVault(() => createSeal(1.2)) : null;
  if (kit) return kit;
  const root = new THREE.Group();
  const wood = mat(0x7a4a24, { roughness: 0.8 });
  const gold = mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x4a3000 });
  root.add(mesh(box(0.9, 0.5, 0.6), wood, 0, 0.25, 0));
  const lid = mesh(geo('lid', () => new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16, 1, false, 0, Math.PI)), wood, 0, 0.5, 0);
  lid.rotation.z = Math.PI / 2;
  root.add(lid, mesh(box(0.94, 0.08, 0.64), gold, 0, 0.42, 0, false));
  const coinGeo = cyl(0.09, 0.09, 0.025, 12);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 * 3;
    const r = 0.55 + (i % 4) * 0.08;
    const coin = mesh(coinGeo, gold, Math.cos(a) * r, 0.02 + (i % 3) * 0.02, Math.sin(a) * r * 0.8, false);
    coin.rotation.set((i % 5) * 0.3, 0, (i % 3) * 0.4);
    root.add(coin);
  }
  const light = new THREE.PointLight(0xffc55a, 6, 7, 1.6);
  light.position.y = 1.2;
  root.add(light);
  const seal = createSeal(1.2);
  root.add(seal);
  return { root, lid, light, seal };
}

/** Glowing gold ring under elite monsters. */
export function createEliteRing(): THREE.Mesh {
  const ring = new THREE.Mesh(
    geo('elitering', () => new THREE.RingGeometry(0.55, 0.7, 32)),
    new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  return ring;
}

export function createCoin(): THREE.Mesh {
  return mesh(cyl(0.12, 0.12, 0.03, 14), mat(0xf2c14e, { metalness: 0.9, roughness: 0.25, emissive: 0x5a3a00 }), 0, 0, 0, false);
}

export function createProjectile(kind: 'arrow' | 'bolt' | 'fireball' | 'trap_arrow' | 'snot'): THREE.Object3D {
  if (kind === 'snot') {
    return mesh(sphere(0.16, 10, 8), mat(0x9be05a, { transparent: true, opacity: 0.85, roughness: 0.2, emissive: 0x2a4a10 }), 0, 0, 0, false);
  }
  if (kind === 'fireball') {
    const g = new THREE.Group();
    g.add(mesh(sphere(0.18, 12, 10), mat(0xffa53a, { emissive: 0xff5a00, emissiveIntensity: 2.5 }), 0, 0, 0, false));
    g.add(mesh(sphere(0.28, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0, 0, false));
    return g;
  }
  const g = new THREE.Group();
  const shaftColor = kind === 'arrow' ? 0xc9a36b : kind === 'bolt' ? 0xe9e2cf : 0x7a7a7a;
  const shaft = mesh(box(0.03, 0.03, 0.55), mat(shaftColor), 0, 0, 0, false);
  const tip = mesh(cone(0.045, 0.12, 6), mat(0xdfe6ee, { metalness: 0.8 }), 0, 0, 0.32, false);
  tip.rotation.x = Math.PI / 2;
  const feather = mesh(box(0.1, 0.01, 0.12), mat(kind === 'arrow' ? 0x4c7a3a : 0xd93a2b), 0, 0, -0.25, false);
  g.add(shaft, tip, feather);
  return g;
}

/** A glowing ball of magic in a school's colour. */
export function createSpellOrb(color: number): THREE.Object3D {
  const g = new THREE.Group();
  g.add(mesh(sphere(0.13, 12, 10), mat(color, { emissive: color, emissiveIntensity: 2.2 }), 0, 0, 0, false));
  g.add(mesh(sphere(0.24, 12, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }), 0, 0, 0, false));
  return g;
}

/** A small canvas-texture sprite, e.g. "Zzz" above sleeping monsters. */
export function createTextSprite(text: string, color = '#ffffff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.font = 'bold 44px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(text, 64, 34);
  ctx.fillStyle = color;
  ctx.fillText(text, 64, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sprite.scale.set(0.8, 0.4, 1);
  return sprite;
}
