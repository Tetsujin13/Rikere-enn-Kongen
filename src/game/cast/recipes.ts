// Who's who: every mob and hero class as a recipe of parts. All our own.

import * as THREE from 'three';
import type { MobId } from '../../core/mobs';
import type { ClassId } from '../../core/types';
import type { Style } from '../actors';
import { hash, lathe, shard } from '../world/kit';
import * as P from './parts';
import { PERSON, type Build } from './rig';
import { shade, slab, V, type Sculpt } from './sculpt';

export interface Recipe {
  build: Partial<Build>;
  /** Whole-figure size. */
  size: number;
  style: Style | 'feral' | 'float';
  /** Leans forward (radians), head kept up. */
  stoop?: number;
  make(s: Sculpt): void;
}
const M = P.M;
const col = (c: number, k = 1) => () => shade(c, k);

// ------------------------------------------------------------------ Klokkeordenen
const BLUE = 0x2b6390, DEEP = 0x1c3f63, GOLD = 0xe2ab48, CREAM = 0xe2d3b0, STEEL = 0xb9c0cc, SKIN = 0xd39a74, TAN = 0xa9714e;
// ------------------------------------------------------------------ Gråhakkene
const GREY = 0x8c93a0, SLATE = 0x6d7484, RUST = 0xa85a2c, LEATHER = 0x6e4527, IRON = 0x7c7a82, SAND = 0xc9a86a;
// ------------------------------------------------------------------ De uhvilende
const GHOUL = 0x8fa07c, PLUM = 0x4a335f, NIGHT = 0x2b2140, JADE = 0x6fffb8, BONE = 0xdccfa8, COLD = 0x8f9bb0, VERDI = 0x5f9a86;

export const MOB_RECIPES: Record<MobId, Recipe> = {
  novise: {
    build: { legs: 0.9, spine: 0.96, shoulders: 0.95 }, size: 0.92, style: 'onehand',
    make(s) {
      P.body(s, { bulk: 1, skin: SKIN, torso: BLUE, sleeves: BLUE, trousers: 0x4a3a34, boots: LEATHER, trim: GOLD });
      P.skirt(s, { color: BLUE, hem: GOLD, to: 0.3, flare: 0.9 });
      P.belt(s, 0xcaa468, GOLD, 1.04);
      const c = P.head(s, { size: 1.28, skin: SKIN, jaw: 0.3, nose: 0.4, ears: 'none' });
      P.hood(s, c, 1.28, BLUE, GOLD);
      P.weapon(s, 'r', 'club', { metal: GOLD, edge: GOLD, wood: 0x8a5a34 }, 0.8);
    },
  },
  klostervakt: {
    build: { shoulders: 1.12, arms: 0.98 }, size: 1.06, style: 'onehand',
    make(s) {
      P.body(s, { bulk: 1.18, chest: 1.1, skin: SKIN, torso: DEEP, sleeves: DEEP, gloves: 0x5a4030, trousers: 0x3c4350, boots: 0x4a3426, trim: GOLD });
      P.breastplate(s, STEEL, GOLD, 1.18, 1.1);
      P.pauldrons(s, STEEL, GOLD, 1.35, { layers: 3 });
      P.bracers(s, STEEL, GOLD, 1.15);
      P.greaves(s, STEEL, GOLD, 1.1);
      P.tabard(s, BLUE, GOLD, 0.42, 0.14, 0.2);
      P.belt(s, LEATHER, GOLD, 1.16);
      const c = P.head(s, { size: 1.2, skin: SKIN, ears: 'none' });
      P.helm(s, c, 1.3, 'bucket', STEEL, GOLD);
      P.shield(s, 'kite', BLUE, GOLD, 1.12);
      P.weapon(s, 'r', 'hammer', { metal: STEEL, edge: GOLD }, 0.86);
    },
  },
  lysskytter: {
    build: { legs: 1.04 }, size: 1, style: 'ranged',
    make(s) {
      P.body(s, { bulk: 0.98, skin: TAN, torso: CREAM, sleeves: BLUE, gloves: LEATHER, trousers: 0x4a3f38, boots: LEATHER, trim: GOLD });
      P.skirt(s, { color: CREAM, hem: BLUE, to: 0.62, flare: 0.6, split: true });
      P.belt(s, LEATHER, GOLD, 1.04);
      P.bracers(s, 0x8a5a34, GOLD, 1);
      const c = P.head(s, { size: 1.16, skin: TAN, jaw: 0.35, ears: 'person', eyes: 0xf0e8d8 });
      P.hood(s, c, 1.18, CREAM, BLUE, 0.6);
      P.cape(s, BLUE, GOLD, 0.7, { wide: 0.8 });
      // Quiver on the back.
      s.fix('cloth', 'spine_03', lathe([[0.001, 0], [0.06, 0], [0.075, 0.45], [0.06, 0.45], [0.001, 0.4]], 10), M(-0.1, s.j('spine_02').y, -0.24, 0, 0, 0.35), col(LEATHER, 1.1));
      for (let i = 0; i < 5; i++) s.fix('metal', 'spine_03', slab(0.012, 0.16, 0.04, 0.005), M(-0.27 + i * 0.016, s.j('spine_02').y + 0.42, -0.24 + (i % 2) * 0.02, 0, i, 0.35), col(i % 2 ? GOLD : 0xf0e8d8, 1.1));
      P.bow(s, 0x8a5a30, GOLD, 1.05);
    },
  },
  korleder: {
    build: { shoulders: 0.92, hips: 0.95 }, size: 1.02, style: 'caster',
    make(s) {
      P.body(s, { bulk: 0.92, skin: 0xe0ac88, torso: CREAM, sleeves: CREAM, trousers: CREAM, boots: GOLD, trim: GOLD });
      P.skirt(s, { color: CREAM, hem: GOLD, to: 0.06, flare: 1.25 });
      P.tabard(s, BLUE, GOLD, 0.2, 0.1, 0.17, { to: 0.06, flare: 1.25 });
      P.collar(s, BLUE, GOLD);
      P.belt(s, GOLD, 0x8fc4ff, 1.03);
      const c = P.head(s, { size: 1.18, skin: 0xe0ac88, jaw: 0.15, nose: 0.25, ears: 'person', eyes: 0xf6f0e2 });
      P.helm(s, c, 1.18, 'mitre', CREAM, GOLD);
      hair(s, c, 1.18, 0xd9b26a, true);
      P.weapon(s, 'r', 'crook', { metal: STEEL, edge: GOLD, wood: 0xe0c89a, glow: 0xffe08a });
    },
  },
  fakkelmunk: {
    build: { spine: 0.94, legs: 0.9 }, size: 1.02, style: 'caster',
    make(s) {
      P.body(s, { bulk: 1.22, belly: 0.75, skin: TAN, torso: 0x8a3f22, sleeves: 0x8a3f22, trousers: 0x4a2a20, boots: LEATHER, trim: GOLD });
      P.skirt(s, { color: 0x8a3f22, hem: 0xffb24a, to: 0.2, flare: 1, girth: 1.25 });
      P.belt(s, 0xcaa468, GOLD, 1.38, 1.25);
      P.collar(s, 0x6a2c18, GOLD);
      const c = P.head(s, { size: 1.26, skin: TAN, jaw: 0.7, nose: 0.6, cheeks: 0.7, ears: 'person', beard: 0x7a4a2a });
      s.fix('cloth', 'Head', new THREE.TorusGeometry(0.128, 0.03, 6, 20).rotateX(Math.PI / 2), M(c.x, c.y + 0.045, c.z - 0.01), col(0x6a3f22));
      P.weapon(s, 'r', 'censer', { metal: GOLD, edge: 0xb9863a, glow: 0xff7a20 }, 1.25);
      P.weapon(s, 'l', 'torch', { metal: IRON, edge: IRON, glow: 0xffa030 });
    },
  },
  klokkeloefter: {
    build: { legs: 0.86, arms: 1.16, spine: 1.08, shoulders: 1.5, hips: 1.25, hands: 1.3, neck: 0.7 }, size: 1.42, style: 'twohand', stoop: 0.16,
    make(s) {
      P.body(s, { bulk: 1.65, belly: 0.5, chest: 1.12, arms: 1.05, skin: 0xb98264, trousers: 0x4a4048, boots: LEATHER, gloves: LEATHER, trim: GOLD });
      P.skirt(s, { color: DEEP, hem: GOLD, to: 0.5, flare: 1, girth: 1.42 });
      P.belt(s, LEATHER, GOLD, 1.52, 1.12);
      P.tabard(s, BLUE, GOLD, 0.34, 0.17, 0.3, { to: 0.5, flare: 1, girth: 1.42 });
      P.pauldrons(s, 0x8a7a5a, GOLD, 1.7, { layers: 2, spikes: 0 });
      P.bracers(s, 0x8a7a5a, GOLD, 1.75);
      straps(s, LEATHER, GOLD, 1.65);
      const c = P.head(s, { size: 1.3, skin: 0xb98264, jaw: 0.9, brow: 0.8, ears: 'person' });
      P.helm(s, c, 1.4, 'bucket', 0x8a7a5a, GOLD);
      P.weapon(s, 'r', 'bell', { metal: GOLD, edge: 0x9a6a30, wood: 0x5a3a20 }, 0.95);
    },
  },
  abbed: {
    build: { legs: 0.94, arms: 1.1, spine: 1.08, shoulders: 1.42, hips: 1.15, hands: 1.2, neck: 0.85 }, size: 1.85, style: 'twohand', stoop: 0.08,
    make(s) {
      P.body(s, { bulk: 1.5, belly: 0.35, chest: 1.15, skin: 0xc08a6c, torso: DEEP, sleeves: CREAM, gloves: 0x7a5a3a, trousers: DEEP, boots: GOLD, trim: GOLD });
      P.skirt(s, { color: CREAM, hem: GOLD, to: 0.1, flare: 1.35, girth: 1.32 });
      P.tabard(s, BLUE, GOLD, 0.16, 0.17, 0.27, { to: 0.1, flare: 1.35, girth: 1.32 });
      P.breastplate(s, 0xc79a4a, 0xfff0c0, 1.5, 1.15);
      P.pauldrons(s, GOLD, 0xfff0c0, 1.75, { layers: 3, spikes: 5 });
      P.bracers(s, GOLD, 0xfff0c0, 1.55);
      P.belt(s, LEATHER, 0xfff0c0, 1.42, 1.1);
      P.cape(s, BLUE, GOLD, 0.12, { wide: 1.05 });
      const c = P.head(s, { size: 1.4, skin: 0xc08a6c, jaw: 0.8, brow: 1, nose: 0.6, ears: 'person', eyes: 0xffd070, glow: true, beard: 0xe8e2d4 });
      P.helm(s, c, 1.42, 'crown', GOLD, 0xffdf90);
      // A sun behind the head.
      const n = s.j('neck_01');
      for (let i = 0; i < 13; i++) { const a = -1.9 + (i / 12) * 3.8; s.fix('metal', 'spine_03', lathe([[0.001, 0], [0.035, 0], [0.026, 0.16], [0.001, i % 2 ? 0.3 : 0.44]], 5), M(Math.sin(a) * 0.24, n.y + 0.12 + Math.cos(a) * 0.24, n.z - 0.24, 0, 0, -a), col(GOLD, 1.2)); }
      s.fix('metal', 'spine_03', new THREE.TorusGeometry(0.24, 0.025, 6, 30), M(0, n.y + 0.12, n.z - 0.24), col(0xffe6a0, 1.1));
      P.weapon(s, 'r', 'bell', { metal: 0xffd070, edge: 0xb07a34, wood: 0x5a3a20 }, 0.98);
    },
  },

  hakkefant: {
    build: { legs: 0.62, arms: 1.02, spine: 0.84, shoulders: 1.02, hips: 1.05, hands: 1.25, neck: 0.6 }, size: 0.92, style: 'onehand', stoop: 0.2,
    make(s) {
      P.body(s, { bulk: 1.12, belly: 0.4, skin: GREY, torso: RUST, trousers: 0x4a3c34, gloves: LEATHER, boots: LEATHER, trim: SAND });
      P.belt(s, LEATHER, SAND, 1.18, 1.1);
      P.tabard(s, LEATHER, SAND, 0.32, 0.12, 0.18);
      const c = P.head(s, { size: 1.6, skin: GREY, jaw: 0.6, brow: 0.8, nose: 1.4, cheeks: 0.6, ears: 'long', eyes: 0xffd860, tusks: 0.7, shape: [1.06, 0.92, 1] });
      P.helm(s, c, 1.6, 'pot', IRON, 0x9a7a4a);
      P.weapon(s, 'r', 'pick', { metal: 0xa8a8b4, edge: IRON }, 0.95);
    },
  },
  gruvevakt: {
    build: { legs: 0.72, arms: 1, spine: 0.98, shoulders: 1.25, hips: 1.15, hands: 1.25, neck: 0.6 }, size: 1.12, style: 'onehand', stoop: 0.12,
    make(s) {
      P.body(s, { bulk: 1.4, belly: 0.35, chest: 1.1, skin: SLATE, torso: 0x54443c, sleeves: 0x54443c, gloves: LEATHER, trousers: 0x3e3834, boots: 0x3a2a20, trim: SAND });
      P.breastplate(s, IRON, RUST, 1.42, 1.1);
      P.pauldrons(s, IRON, RUST, 1.6, { layers: 2, spikes: 3 });
      P.greaves(s, IRON, RUST, 1.35);
      P.belt(s, LEATHER, SAND, 1.36);
      const c = P.head(s, { size: 1.42, skin: SLATE, jaw: 1, brow: 1, nose: 1.1, ears: 'long', eyes: 0xffd860, tusks: 1, beard: 0x4a4650 });
      P.helm(s, c, 1.44, 'crest', IRON, RUST);
      P.shield(s, 'door', 0x7a4f2c, IRON, 1.15);
      P.weapon(s, 'r', 'axe', { metal: 0xa8a8b4, edge: RUST }, 0.85);
    },
  },
  boltskytter: {
    build: { legs: 0.7, arms: 1.02, spine: 0.88, hands: 1.2, neck: 0.65 }, size: 1, style: 'ranged', stoop: 0.1,
    make(s) {
      P.body(s, { bulk: 1.08, belly: 0.2, skin: GREY, torso: 0x5a6a4a, sleeves: SAND, gloves: LEATHER, trousers: 0x4a4038, boots: LEATHER, trim: SAND });
      P.skirt(s, { color: 0x5a6a4a, hem: SAND, to: 0.42, flare: 0.6, split: true, girth: 1.05 });
      P.belt(s, LEATHER, SAND, 1.12);
      const c = P.head(s, { size: 1.5, skin: GREY, jaw: 0.4, brow: 0.7, nose: 1.6, ears: 'long', eyes: 0xffd860 });
      // Goggles on a leather cap.
      s.fix('cloth', 'Head', new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), M(c.x, c.y + 0.012, c.z - 0.006), col(LEATHER, 1.1));
      for (const e of [-1, 1]) { s.fix('metal', 'Head', new THREE.TorusGeometry(0.045, 0.014, 6, 14), M(c.x + e * 0.055, c.y + 0.085, c.z + 0.155, -0.4), col(0xc9a050, 1.1)); s.fix('glow', 'Head', new THREE.CircleGeometry(0.042, 12), M(c.x + e * 0.055, c.y + 0.085, c.z + 0.157, -0.4), col(0x70c8ff, 0.7)); }
      P.crossbow(s, 0x7a4f2c, IRON, 1.05);
    },
  },
  lampekone: {
    build: { legs: 0.7, spine: 0.9, hips: 1.1, hands: 1.15, neck: 0.65 }, size: 1.02, style: 'caster', stoop: 0.14,
    make(s) {
      P.body(s, { bulk: 1.08, belly: 0.25, skin: 0x9aa0a8, torso: 0x3f6a78, sleeves: 0x3f6a78, trousers: 0x3f6a78, boots: LEATHER, trim: SAND });
      P.skirt(s, { color: 0x3f6a78, hem: SAND, to: 0.06, flare: 1.2, girth: 1.1 });
      P.tabard(s, SAND, 0x8a5a34, 0.2, 0.12, 0.19, { to: 0.06, flare: 1.2, girth: 1.1 });
      P.collar(s, 0xa85a3c, SAND);
      const c = P.head(s, { size: 1.5, skin: 0x9aa0a8, jaw: 0.35, nose: 1.7, cheeks: 0.6, ears: 'long', eyes: 0xffd860 });
      hair(s, c, 1.5, 0xe0dccf, true);
      s.fix('cloth', 'Head', lathe([[0.001, 0.2], [0.12, 0.16], [0.185, 0.03], [0.17, 0]], 14), M(c.x, c.y + 0.03, c.z - 0.02, -0.15), col(0xa85a3c, 1.05));
      P.weapon(s, 'r', 'lantern', { metal: IRON, edge: 0xc99a50, wood: 0x6a4a2c, glow: 0xffd070 });
    },
  },
  kruttkaster: {
    build: { legs: 0.66, arms: 1.06, spine: 0.9, hips: 1.1, hands: 1.3, neck: 0.6 }, size: 1.02, style: 'caster', stoop: 0.1,
    make(s) {
      P.body(s, { bulk: 1.22, belly: 0.8, skin: SLATE, torso: 0x8a6a3a, gloves: 0x3a2a24, trousers: 0x4a3c34, boots: 0x3a2a24, trim: RUST });
      P.belt(s, 0x3a2a24, RUST, 1.4, 1.3);
      straps(s, 0x4a3020, RUST, 1.35);
      const c = P.head(s, { size: 1.54, skin: SLATE, jaw: 0.9, brow: 0.6, nose: 1.2, cheeks: 0.9, ears: 'long', eyes: 0xff9a40, tusks: 0.6 });
      hair(s, c, 1.5, RUST, false);
      // A powder keg on the back with a fuse.
      const y = s.j('spine_02').y;
      s.fix('hide', 'spine_03', lathe([[0.001, 0], [0.15, 0], [0.2, 0.18], [0.2, 0.28], [0.15, 0.46], [0.001, 0.46]], 12), M(0, y - 0.06, -0.38), col(0x8a5a34, 1));
      for (const h of [0.1, 0.36]) s.fix('metal', 'spine_03', new THREE.TorusGeometry(0.185, 0.014, 5, 18).rotateX(Math.PI / 2), M(0, y - 0.06 + h, -0.38), col(IRON, 1.1));
      s.fix('glow', 'spine_03', new THREE.SphereGeometry(0.03, 8, 6), M(0.05, y + 0.5, -0.38), col(0xffb040, 1.2));
      for (const side of ['l', 'r'] as const) { const h = s.j(`middle_01_${side}`); s.fix('metal', `hand_${side}`, new THREE.SphereGeometry(0.085, 14, 10), M(h.x, h.y - 0.08, h.z), col(0x34323c, 1.2)); s.fix('glow', `hand_${side}`, new THREE.SphereGeometry(0.018, 6, 5), M(h.x, h.y - 0.08, h.z + 0.095), col(0xffc040, 1.3)); }
    },
  },
  sprengbille: { build: {}, size: 1, style: 'unarmed', make() { /* has its own body, see beetle() */ } },
  malmknuser: {
    build: { legs: 0.78, arms: 1.28, spine: 1.12, shoulders: 1.72, hips: 1.35, hands: 1.6, neck: 0.4 }, size: 1.42, style: 'unarmed', stoop: 0.3,
    make(s) {
      P.body(s, { bulk: 1.85, belly: 0.45, chest: 1.15, arms: 1.1, skin: 0x757c8a, trousers: 0x54443c, boots: 0x3a2a20, trim: SAND });
      P.boulders(s, 0x8a7a70, 1.9);
      P.belt(s, LEATHER, SAND, 1.72, 1.15);
      P.tabard(s, RUST, SAND, 0.32, 0.17, 0.33);
      P.bracers(s, IRON, RUST, 2.05);
      const c = P.head(s, { size: 1.42, skin: 0x757c8a, jaw: 1.4, brow: 1.4, nose: 0.9, ears: 'long', eyes: 0xffb040, glow: true, tusks: 1.5, shape: [1.1, 0.9, 1] });
      void c;
      for (let i = 0; i < 3; i++) s.fix('glow', 'spine_03', shard(0.05, 0.26 + i * 0.06), M((i - 1) * 0.16, s.j('spine_03').y + 0.16, -0.3, -0.7, i, (i - 1) * -0.4), col(0x46b4ff, 0.8));
    },
  },
  storformann: {
    build: { legs: 0.74, arms: 1.12, spine: 1.05, shoulders: 1.5, hips: 1.35, hands: 1.4, neck: 0.5 }, size: 1.78, style: 'twohand', stoop: 0.14,
    make(s) {
      P.body(s, { bulk: 1.65, belly: 0.95, chest: 1.05, skin: GREY, torso: 0x7a2f22, sleeves: SAND, gloves: 0x3a2a24, trousers: 0x3e3834, boots: 0x3a2a20, trim: GOLD });
      P.belt(s, 0x3a2a24, GOLD, 1.72, 1.42);
      straps(s, 0x3a2a24, GOLD, 1.9);
      P.pauldrons(s, IRON, GOLD, 1.65, { layers: 2, spikes: 4 });
      P.cape(s, 0x7a2f22, GOLD, 0.2, { wide: 1.05, ragged: true });
      P.greaves(s, IRON, GOLD, 1.6);
      const c = P.head(s, { size: 1.72, skin: GREY, jaw: 1.2, brow: 1, nose: 1.5, cheeks: 0.8, ears: 'long', eyes: 0xffd860, tusks: 1.6, beard: 0x3a3640 });
      P.helm(s, c, 1.66, 'pot', 0xc99a40, 0x8a6a34);
      P.weapon(s, 'r', 'pick', { metal: 0xffc860, edge: GOLD, wood: 0x4a3020 }, 1.75);
    },
  },

  gravgast: {
    build: { legs: 0.9, arms: 1.2, spine: 0.98, shoulders: 0.98, hips: 0.9, hands: 1.55, neck: 1.1 }, size: 0.98, style: 'feral', stoop: 0.5,
    make(s) {
      P.body(s, { bulk: 0.82, chest: 1.05, skin: GHOUL, trousers: 0x4a4038 });
      P.skirt(s, { color: 0x5a4c40, hem: 0x3a302a, to: 0.6, flare: 0.5, girth: 0.95, ragged: true });
      const c = P.head(s, { size: 1.2, skin: GHOUL, jaw: 0.9, brow: 0.9, nose: 0.05, cheeks: 0.1, ears: 'long', eyes: 0xb8ff60, glow: true, shape: [0.92, 1.05, 1] });
      for (let i = 0; i < 6; i++) s.fix('metal', 'Head', lathe([[0.001, 0], [0.012, 0], [0.001, 0.05]], 4), M(c.x + (i - 2.5) * 0.016, c.y - 0.098, c.z + 0.118 - Math.abs(i - 2.5) * 0.005, Math.PI), col(BONE, 1.1));
      hair(s, c, 1.18, 0x3a3c34, true);
      // Spine showing through, claws on the fingers.
      for (let i = 0; i < 6; i++) s.fix('hide', i < 3 ? 'spine_02' : 'spine_03', lathe([[0.001, 0], [0.026, 0], [0.001, 0.07]], 5), M(0, s.j('spine_02').y + i * 0.07, -0.13, -1.9), col(BONE, 1));
      for (const f of ['index', 'middle', 'pinky', 'thumb']) s.pair('metal', `${f}_03_l`, lathe([[0.001, 0], [0.012, 0], [0.001, 0.09]], 5), M(s.j(`${f}_04_leaf_l`).x - 0.005, s.j(`${f}_04_leaf_l`).y, s.j(`${f}_04_leaf_l`).z, 0, 0, -Math.PI / 2), col(0x3c3a30, 1));
    },
  },
  beinvakt: {
    build: { shoulders: 1.08 }, size: 1.1, style: 'onehand',
    make(s) {
      P.bonesBody(s);
      P.skullHead(s, 1.2, JADE);
      P.helm(s, V(0, s.j('Head').y + 0.155, s.j('Head').z + 0.02), 1.24, 'crest', VERDI, 0xc9b070);
      P.pauldrons(s, VERDI, 0xc9b070, 1.35, { layers: 2, spikes: 2 });
      P.tabard(s, PLUM, VERDI, 0.4, 0.13, 0.12);
      P.belt(s, LEATHER, 0xc9b070, 0.98);
      P.greaves(s, VERDI, 0xc9b070, 0.92);
      P.shield(s, 'tower', PLUM, VERDI, 1.18);
      P.weapon(s, 'r', 'sword', { metal: 0xaec4c0, edge: 0xc9b070, glow: JADE });
    },
  },
  beinskytter: {
    build: {}, size: 1.02, style: 'ranged',
    make(s) {
      P.bonesBody(s);
      const c = P.skullHead(s, 1.16, JADE);
      P.hood(s, c.add(V(0, 0.008, -0.022)), 1.24, NIGHT, VERDI, 0.7);
      P.cape(s, NIGHT, VERDI, 0.35, { wide: 0.85, ragged: true });
      P.skirt(s, { color: NIGHT, hem: VERDI, to: 0.6, flare: 0.5, split: true, girth: 0.92, ragged: true });
      P.bow(s, 0xcabf98, VERDI, 1.05);
    },
  },
  likprest: {
    build: { shoulders: 0.95 }, size: 1.1, style: 'caster',
    make(s) {
      P.body(s, { bulk: 0.85, skin: GHOUL, torso: PLUM, sleeves: PLUM, trousers: PLUM, boots: NIGHT, trim: JADE });
      P.skirt(s, { color: PLUM, hem: VERDI, to: 0.04, flare: 1.2, ragged: true });
      P.tabard(s, NIGHT, VERDI, 0.16, 0.1, 0.17, { to: 0.04, flare: 1.2 });
      const c = P.skullHead(s, 1.16, JADE);
      P.hood(s, c.add(V(0, 0.008, -0.022)), 1.26, PLUM, VERDI, 0.9);
      P.pauldrons(s, BONE, VERDI, 1.1, { layers: 1, spikes: 4, stuff: 'hide' });
      P.weapon(s, 'r', 'scythe', { metal: 0xaec4c0, edge: VERDI, wood: 0x3a3040, glow: JADE });
    },
  },
  askeaand: {
    build: { arms: 1.15, hands: 1.4, shoulders: 1.05 }, size: 1.12, style: 'float', stoop: 0.12,
    make(s) {
      const pel = s.j('pelvis');
      s.tube('cloth', [
        { at: V(0, 0.12, -0.3), rx: 0.02, rz: 0.02, w: [['spine_01', 1]] },
        { at: V(0, 0.4, -0.16), rx: 0.1, rz: 0.09, w: [['spine_01', 1]] },
        { at: V(0, pel.y - 0.12, -0.03), rx: 0.18, rz: 0.15, w: [['spine_01', 1]], form: (a) => 1 + 0.12 * Math.sin(a * 6) },
        { at: V(0, s.j('spine_02').y, 0), rx: 0.17, rz: 0.13, w: [['spine_02', 1]], form: (a) => 1 + 0.07 * Math.sin(a * 6) },
        { at: V(0, s.j('spine_03').y + 0.08, 0), rx: 0.22, rz: 0.14, w: [['spine_03', 1]] },
        { at: V(0, s.j('neck_01').y, 0), rx: 0.09, rz: 0.09, w: [['spine_03', 1]] },
      ], (_p, t) => shade(0x9fb4d0, 0.35 + t * 0.8), { sides: 20 });
      const el = s.j('lowerarm_l'), ha = s.j('hand_l'), sh = s.j('upperarm_l');
      s.limbs('cloth', [
        { at: V(sh.x - 0.06, sh.y, sh.z), rx: 0.09, rz: 0.09, w: [['spine_03', 0.5], ['upperarm_l', 0.5]] },
        { at: sh.clone().lerp(el, 0.5), rx: 0.075, rz: 0.08, w: [['upperarm_l', 1]] },
        { at: el, rx: 0.08, rz: 0.1, w: [['upperarm_l', 0.5], ['lowerarm_l', 0.5]] },
        { at: ha.clone().add(V(-0.02, -0.04, 0)), rx: 0.13, rz: 0.13, w: [['lowerarm_l', 1]] },
      ], (_p, t) => shade(0x9fb4d0, 1.05 - t * 0.55), { sides: 12, open: true });
      claws(s, 0xc8f0ff);
      const c = P.skullHead(s, 1.2, 0x8fd8ff, 0xbfd0dc);
      P.hood(s, c.add(V(0, 0.008, -0.022)), 1.3, 0x8ba0c0, 0xbfe4ff, 1.1);
      for (let i = 0; i < 5; i++) s.fix('glow', 'spine_01', shard(0.02, 0.16), M(Math.sin(i * 1.26) * 0.3, 0.55 + (i % 2) * 0.2, Math.cos(i * 1.26) * 0.3, 0, i), col(0x7fd0ff, 0.8));
    },
  },
  likkoloss: {
    build: { legs: 0.8, arms: 1.24, spine: 1.1, shoulders: 1.62, hips: 1.35, hands: 1.5, neck: 0.45 }, size: 1.44, style: 'twohand', stoop: 0.26,
    make(s) {
      P.body(s, { bulk: 1.78, belly: 1, chest: 1.05, arms: 1.08, skin: 0x9aa48a, trousers: 0x4c4450 });
      P.belt(s, 0x3a2f34, IRON, 1.75, 1.4);
      P.skirt(s, { color: 0x4c4450, hem: 0x33303c, to: 0.45, flare: 0.8, girth: 1.62, ragged: true });
      P.head(s, { size: 1.3, skin: 0xa8a898, jaw: 1.1, brow: 0.8, nose: 0.2, ears: 'person', eyes: JADE, glow: true });
      // Seams with iron staples, and one arm in plate.
      const y0 = s.j('spine_01').y + 0.06, y1 = s.j('neck_01').y - 0.1;
      for (let i = 0; i < 9; i++) { const y = y0 + ((y1 - y0) * i) / 8; s.fix('metal', i < 4 ? 'spine_01' : 'spine_03', slab(0.14, 0.022, 0.03, 0.008), M(0.05 + 0.03 * Math.sin(i), y, 0.25 + 0.17 * Math.exp(-(((i - 2) / 2.6) ** 2)), 0, 0.1, 0.12 * (i % 2 ? 1 : -1)), col(0x3c3a44, 1.2)); }
      P.pauldrons(s, 0x5a5a68, 0x8a8a9a, 1.6, { layers: 2, spikes: 3 });
      for (let i = 0; i < 6; i++) s.fix('metal', i < 4 ? 'spine_02' : 'spine_03', new THREE.TorusGeometry(0.05, 0.014, 5, 10), M(-0.3 + i * 0.11, s.j('spine_02').y - 0.05 + i * 0.075, 0.33 - Math.abs(i - 2.5) * 0.03, 0, i % 2, 0.6), col(IRON, 1.1));
      P.weapon(s, 'r', 'club', { metal: 0x8a8a98, edge: IRON, wood: 0x54483c }, 1.55);
    },
  },
  askedronning: {
    build: { legs: 1.12, arms: 1.05, spine: 1.02, shoulders: 1.02, hips: 1, neck: 1.15 }, size: 1.62, style: 'caster',
    make(s) {
      P.body(s, { bulk: 0.95, chest: 1.05, skin: 0xb8bccb, torso: NIGHT, sleeves: PLUM, trousers: NIGHT, boots: NIGHT, trim: JADE });
      P.skirt(s, { color: PLUM, hem: JADE, to: 0.02, flare: 2.1 });
      P.tabard(s, NIGHT, 0xc9b070, 0.1, 0.1, 0.19, { to: 0.02, flare: 2.1 });
      P.breastplate(s, 0x6a5a80, 0xc9b070, 0.98);
      P.pauldrons(s, 0x6a5a80, 0xc9b070, 1.45, { layers: 2, spikes: 5 });
      P.cape(s, NIGHT, JADE, 0.03, { wide: 1.15, ragged: true });
      P.belt(s, 0xc9b070, JADE, 1.03);
      const c = P.head(s, { size: 1.18, skin: 0xb8bccb, jaw: 0.12, brow: 0.5, nose: 0.3, cheeks: 0.5, ears: 'person', eyes: JADE, glow: true, shape: [0.95, 1.05, 1] });
      hair(s, c, 1.2, 0xe8ecf4, true);
      P.helm(s, c, 1.2, 'crown', 0xc9b070, 0xc9b070);
      // A tall collar of bone.
      const n = s.j('neck_01');
      for (let i = 0; i < 9; i++) { const a = -1.7 + (i / 8) * 3.4; s.fix('hide', 'spine_03', lathe([[0.001, 0], [0.035, 0], [0.022, 0.18], [0.001, 0.38]], 6), M(Math.sin(a) * 0.19, n.y - 0.02, n.z - 0.03 - Math.cos(a) * 0.13, -0.42 * Math.cos(a), 0, -Math.sin(a) * 0.5), col(BONE, 1.1)); }
      P.weapon(s, 'r', 'staff', { metal: 0xc9b070, edge: 0xc9b070, wood: 0x2f2840, glow: JADE }, 1.1);
    },
  },
};

/** Long hair down the back, or a tuft on top. */
function hair(s: Sculpt, c: THREE.Vector3, size: number, color: number, long: boolean): void {
  const r = P.HEAD * size;
  const paint = (v: THREE.Vector3) => shade(color, 0.75 + 0.4 * Math.abs(Math.sin(v.x * 90 + v.y * 14)) * 0.6 + 0.15);
  const cap = new THREE.SphereGeometry(1.02, 20, 14), p = cap.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const face = z > 0.1 && y < 0.52;
    const k = face ? 0.7 : 1.04 + 0.05 * Math.sin(Math.atan2(x, z) * 11);
    p.setXYZ(i, x * k * 0.94, y * k, z * k);
  }
  cap.computeVertexNormals();
  s.fix('hide', 'Head', cap, M(c.x, c.y + r * 0.06, c.z - r * 0.06, 0, 0, 0, r), paint);
  if (!long) { for (let i = 0; i < 7; i++) s.fix('hide', 'Head', lathe([[0.001, 0], [0.16, 0.05], [0.001, 0.75]], 6), M(c.x, c.y + r * (0.85 - i * 0.12), c.z + r * (0.5 - i * 0.24), 0.5 - i * 0.32, 0, 0, r), col(color, 0.9 + hash(i) * 0.3)); return; }
  const n = s.j('neck_01');
  for (let i = 0; i < 11; i++) {
    const a = Math.PI + (i / 10 - 0.5) * 3.3, x = Math.sin(a) * r * 0.86, z = c.z + Math.cos(a) * r * 0.82;
    s.tube('hide', [
      { at: V(c.x + x, c.y + r * 0.3, z), rx: r * 0.24, rz: r * 0.2, w: [['Head', 1]] },
      { at: V(c.x + x * 1.1, c.y - r * 0.7, z - 0.01), rx: r * 0.27, rz: r * 0.2, w: [['Head', 0.8], ['neck_01', 0.2]] },
      { at: V(c.x + x * 1.25, n.y - 0.05 - 0.05 * hash(i), z - 0.055), rx: r * 0.2, rz: r * 0.16, w: [['spine_03', 1]] },
      { at: V(c.x + x * 1.3, n.y - 0.2 - 0.08 * hash(i, 1), z - 0.06), rx: r * 0.05, rz: r * 0.05, w: [['spine_03', 1]] },
    ], (_p, t) => shade(color, 1.08 - 0.35 * t + 0.14 * (i % 2)), { sides: 6 });
  }
}

/** Two crossed straps over the chest. */
function straps(s: Sculpt, c: number, stud: number, bulk: number): void {
  const y0 = s.j('spine_01').y + 0.05, y1 = s.j('neck_01').y - 0.05, x = s.j('upperarm_l').x * 0.62;
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), px = e * (x - 2 * x * t), py = y1 + (y0 - y1) * t;
      const z = f * (0.15 * bulk + 0.03 + (f > 0 ? 0.05 * bulk * t : 0)) * Math.sqrt(Math.max(0.2, 1 - (px / (x * 1.7)) ** 2));
      s.fix('cloth', t < 0.5 ? 'spine_03' : 'spine_02', slab(0.085, (y1 - y0) / n + 0.05, 0.03, 0.01), M(px, py - 0.03, z, 0, 0, e * f * -0.75 * f), col(c, 1.05));
      if (i % 2 === 0) s.fix('metal', t < 0.5 ? 'spine_03' : 'spine_02', new THREE.SphereGeometry(0.018, 8, 6), M(px, py, z + f * 0.02), col(stud, 1.2));
    }
  }
}

function claws(s: Sculpt, c: number): void {
  const h = s.j('hand_l');
  s.pair('glow', 'hand_l', new THREE.SphereGeometry(0.045, 10, 8), M(h.x + 0.05, h.y, h.z, 0, 0, 0, [1.3, 0.6, 1]), col(c, 0.55));
  for (const f of ['index', 'middle', 'pinky', 'thumb']) {
    const a = s.j(`${f}_01_l`), b = s.j(`${f}_04_leaf_l`), d = b.clone().sub(a), l = d.length();
    s.pair('glow', `${f}_02_l`, lathe([[0.001, 0], [0.016, 0.02], [0.012, l * 0.7], [0.001, l * 1.35]], 5), new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), col(c, 0.6));
  }
}

// ------------------------------------------------------------------ the heroes
export const HERO_RECIPES: Record<ClassId, Recipe> = {
  warrior: {
    build: { shoulders: 1.2, arms: 1.03, hands: 1.1 }, size: 1.04, style: 'twohand',
    make(s) {
      P.body(s, { bulk: 1.25, chest: 1.12, skin: 0xc98c66, torso: 0x5a3a2c, gloves: 0x4a3024, trousers: 0x4a3c3a, boots: 0x4a3024, trim: 0xb9863a });
      P.breastplate(s, 0x9a3a30, 0xd8b060, 1.22, 1.1);
      P.pauldrons(s, 0x9a3a30, 0xd8b060, 1.65, { layers: 3, spikes: 3 });
      P.bracers(s, 0x8a8e9a, 0xd8b060, 1.25);
      P.greaves(s, 0x8a8e9a, 0xd8b060, 1.2);
      P.belt(s, 0x3a2620, 0xd8b060, 1.2);
      P.tabard(s, 0x7a2a24, 0xd8b060, 0.42, 0.14, 0.2);
      const c = P.head(s, { size: 1.18, skin: 0xc98c66, jaw: 0.7, brow: 0.7, nose: 0.5, beard: 0x5a3420 });
      hair(s, c, 1.18, 0x5a3420, false);
      P.weapon(s, 'r', 'axe', { metal: 0xc8ccd8, edge: 0xd8b060, wood: 0x5a3a24 }, 1.35);
    },
  },
  paladin: {
    build: { shoulders: 1.2 }, size: 1.05, style: 'onehand',
    make(s) {
      P.body(s, { bulk: 1.22, chest: 1.12, skin: 0xd8a27c, torso: 0xe8e0cc, sleeves: 0xe8e0cc, gloves: 0x8a6a3a, trousers: 0x6a6470, boots: 0x7a5a34, trim: 0xf0c050 });
      P.breastplate(s, 0xdcdfe8, 0xf0c050, 1.22, 1.12);
      P.pauldrons(s, 0xdcdfe8, 0xf0c050, 1.75, { layers: 3 });
      P.bracers(s, 0xdcdfe8, 0xf0c050, 1.2);
      P.greaves(s, 0xdcdfe8, 0xf0c050, 1.18);
      P.belt(s, 0x7a5a34, 0xf0c050, 1.18);
      P.tabard(s, 0xf0e4c0, 0xf0c050, 0.36, 0.14, 0.2);
      P.cape(s, 0xc9a23c, 0xfff0c0, 0.2);
      const c = P.head(s, { size: 1.14, skin: 0xd8a27c, jaw: 0.5, nose: 0.4 });
      hair(s, c, 1.16, 0xc9a060, false);
      P.shield(s, 'kite', 0xf0e4c0, 0xf0c050, 1.1);
      P.weapon(s, 'r', 'hammer', { metal: 0xdcdfe8, edge: 0xf0c050 }, 0.95);
    },
  },
  deathknight: {
    build: { shoulders: 1.22, legs: 1.03 }, size: 1.07, style: 'twohand',
    make(s) {
      P.body(s, { bulk: 1.22, chest: 1.12, skin: 0x9fb0c4, torso: 0x2a3040, sleeves: 0x2a3040, gloves: 0x23262f, trousers: 0x2a2e3a, boots: 0x23262f, trim: 0x8fc8ff });
      P.breastplate(s, 0x4a5468, 0x8fc8e8, 1.22, 1.12);
      P.pauldrons(s, 0x4a5468, 0x8fc8e8, 1.75, { layers: 2, spikes: 4 });
      P.bracers(s, 0x4a5468, 0x8fc8e8, 1.22);
      P.greaves(s, 0x4a5468, 0x8fc8e8, 1.2);
      P.belt(s, 0x23262f, 0x8fc8e8, 1.18);
      P.cape(s, 0x26405c, 0x8fc8e8, 0.18, { ragged: true });
      const c = P.head(s, { size: 1.14, skin: 0x9fb0c4, eyes: 0x80d0ff, glow: true });
      P.helm(s, c, 1.2, 'horned', 0x4a5468, 0x8fc8e8);
      P.weapon(s, 'r', 'greatsword', { metal: 0x9fb8cc, edge: 0x4a5468, glow: 0x70c8ff }, 1.08);
    },
  },
  shaman: {
    build: { shoulders: 1.15 }, size: 1.03, style: 'onehand',
    make(s) {
      P.body(s, { bulk: 1.16, skin: 0xa8714c, torso: 0x2f6a7a, sleeves: 0x2f6a7a, gloves: 0x5a3a24, trousers: 0x5a4030, boots: 0x5a3a24, trim: 0xe0b060 });
      P.skirt(s, { color: 0x2f6a7a, hem: 0xe0b060, to: 0.42, flare: 0.8, split: true });
      P.pauldrons(s, 0xc9b088, 0x5a3a24, 1.6, { layers: 1, spikes: 4, stuff: 'hide' });
      P.collar(s, 0x8a6444, 0xd8c090);
      P.belt(s, 0x5a3a24, 0x46c8d8, 1.14);
      const c = P.head(s, { size: 1.16, skin: 0xa8714c, jaw: 0.6, nose: 0.6, brow: 0.6 });
      hair(s, c, 1.18, 0x2a1c18, true);
      for (const e of [-1, 1]) s.fix('hide', 'Head', lathe([[0.001, 0], [0.026, 0], [0.018, 0.12], [0.001, 0.3]], 6), M(c.x + e * 0.1, c.y + 0.09, c.z - 0.02, 0, 0, e * -0.7), col(0xe8dab8, 1));
      P.shield(s, 'round', 0x3f8a98, 0xe0b060, 1);
      P.weapon(s, 'r', 'axe', { metal: 0x9ad8e0, edge: 0xe0b060 }, 0.9);
    },
  },
  hunter: {
    build: { legs: 1.03, shoulders: 1.02 }, size: 1.02, style: 'ranged',
    make(s) {
      P.body(s, { bulk: 1.02, skin: 0xd09a72, torso: 0x5a6a34, sleeves: 0x7a5a38, gloves: 0x4a3222, trousers: 0x5a4632, boots: 0x4a3222, trim: 0xc9a050 });
      P.skirt(s, { color: 0x4c5a2e, hem: 0xc9a050, to: 0.66, flare: 0.6, split: true });
      P.pauldrons(s, 0x7a5a38, 0xc9a050, 1.25, { layers: 2, stuff: 'cloth' });
      P.bracers(s, 0x7a5a38, 0xc9a050, 1.05);
      P.belt(s, 0x4a3222, 0xc9a050, 1.05);
      P.cape(s, 0x3f5230, 0xc9a050, 0.42);
      const c = P.head(s, { size: 1.14, skin: 0xd09a72, jaw: 0.35 });
      P.hood(s, c, 1.16, 0x4c5a2e, 0xc9a050, 0.6);
      P.bow(s, 0x8a5a2e, 0xc9a050, 1.12);
    },
  },
  rogue: {
    build: { legs: 1.04 }, size: 1, style: 'dual',
    make(s) {
      P.body(s, { bulk: 1, skin: 0xd8a482, torso: 0x35303c, sleeves: 0x28242e, gloves: 0x1f1c24, trousers: 0x2c2832, boots: 0x1f1c24, trim: 0xb04a5a });
      P.pauldrons(s, 0x4a4454, 0xb04a5a, 1.2, { layers: 2, stuff: 'cloth', spikes: 1 });
      P.bracers(s, 0x4a4454, 0xb04a5a, 1.02);
      P.belt(s, 0x6a2a38, 0xd8b0a0, 1.04);
      straps(s, 0x6a2a38, 0xd8b0a0, 1.02);
      P.cape(s, 0x3a2230, 0xb04a5a, 0.55, { wide: 0.85, ragged: true });
      const c = P.head(s, { size: 1.14, skin: 0xd8a482, jaw: 0.25, eyes: 0xf0ece0 });
      P.hood(s, c, 1.17, 0x35303c, 0xb04a5a, 0.7);
      s.fix('cloth', 'Head', new THREE.SphereGeometry(0.125, 16, 10, -0.2, Math.PI + 0.4, Math.PI * 0.55, Math.PI * 0.35), M(c.x, c.y + 0.005, c.z + 0.012), col(0x6a2a38, 1));
      P.weapon(s, 'r', 'dagger', { metal: 0xd0d4e0, edge: 0xb04a5a, glow: 0x8fe060 }, 1.25);
      P.weapon(s, 'l', 'dagger', { metal: 0xd0d4e0, edge: 0xb04a5a, glow: 0x8fe060 }, 1.25);
    },
  },
  druid: {
    build: { shoulders: 1.05, legs: 1.02 }, size: 1.03, style: 'caster',
    make(s) {
      P.body(s, { bulk: 1.05, skin: 0xb98a68, torso: 0x4c6a3a, sleeves: 0x6a5234, trousers: 0x5a4632, boots: 0x5a4028, trim: 0xb8d070 });
      P.skirt(s, { color: 0x4c6a3a, hem: 0xb8d070, to: 0.22, flare: 0.95, split: true });
      P.pauldrons(s, 0x7a5a38, 0xb8d070, 1.45, { layers: 1, spikes: 0, stuff: 'hide' });
      for (let i = 0; i < 8; i++) s.pair('cloth', 'upperarm_l', lathe([[0.001, 0], [0.045, 0.06], [0.03, 0.14], [0.001, 0.2]], 5), M(s.j('upperarm_l').x + 0.03 + hash(i) * 0.08, s.j('upperarm_l').y + 0.09, (i / 7 - 0.5) * 0.28, 0.9 * (i / 7 - 0.5), i, -0.9), col(i % 2 ? 0x7fae4a : 0x5f8f3c, 1.05));
      P.belt(s, 0x5a4028, 0xb8d070, 1.05);
      const c = P.head(s, { size: 1.16, skin: 0xb98a68, jaw: 0.4, ears: 'long', eyes: 0xf0f0d0 });
      hair(s, c, 1.18, 0x8a4a24, true);
      for (const e of [-1, 1]) for (const [y, a, l] of [[0, -0.5, 0.36], [0.14, -1.3, 0.18], [0.24, 0.1, 0.16]] as const) s.fix('hide', 'Head', lathe([[0.001, 0], [0.018, 0], [0.012, l * 0.6], [0.001, l]], 6), M(c.x + e * (0.07 + y * 0.45), c.y + 0.1 + y * 0.8, c.z - 0.02, 0, 0, e * a), col(0xc9b088, 1.05));
      P.weapon(s, 'r', 'staff', { metal: 0x8a6a40, edge: 0x7a5a34, wood: 0x6a4a2c, glow: 0xa8e860 });
    },
  },
  priest: {
    build: { shoulders: 0.97 }, size: 1, style: 'caster',
    make(s) {
      P.body(s, { bulk: 0.96, skin: 0xe0b08c, torso: 0xf0eadc, sleeves: 0xf0eadc, trousers: 0xe0d8c8, boots: 0xc9a860, trim: 0xe8c060 });
      P.skirt(s, { color: 0xf0eadc, hem: 0xe8c060, to: 0.05, flare: 1.15 });
      P.tabard(s, 0x7a9ad0, 0xe8c060, 0.18, 0.1, 0.17, { to: 0.05, flare: 1.15 });
      P.collar(s, 0x7a9ad0, 0xe8c060);
      P.pauldrons(s, 0xf0eadc, 0xe8c060, 1.3, { layers: 2, stuff: 'cloth' });
      P.belt(s, 0xe8c060, 0xfff0c0, 1.02);
      const c = P.head(s, { size: 1.14, skin: 0xe0b08c, jaw: 0.15, nose: 0.25 });
      hair(s, c, 1.17, 0xe8d49a, true);
      s.fix('glow', 'Head', new THREE.TorusGeometry(0.13, 0.009, 6, 28).rotateX(Math.PI / 2), M(c.x, c.y + 0.21, c.z - 0.03, 0.25), col(0xffe9a0, 0.9));
      P.weapon(s, 'r', 'crook', { metal: 0xf0eadc, edge: 0xe8c060, wood: 0xf0e8d8, glow: 0xfff0b0 });
    },
  },
  mage: {
    build: { shoulders: 1 }, size: 1.02, style: 'caster',
    make(s) {
      P.body(s, { bulk: 1, skin: 0xd8a27c, torso: 0x3a4aa0, sleeves: 0x3a4aa0, trousers: 0x2c3570, boots: 0x3a2c50, trim: 0x8fd0ff });
      P.skirt(s, { color: 0x3a4aa0, hem: 0x8fd0ff, to: 0.06, flare: 1.2 });
      P.tabard(s, 0x5a3a90, 0xe8c060, 0.2, 0.11, 0.175, { to: 0.06, flare: 1.2 });
      P.pauldrons(s, 0x5a3a90, 0xe8c060, 1.5, { layers: 2, spikes: 0 });
      for (let i = 0; i < 3; i++) s.pair('glow', 'upperarm_l', shard(0.028, 0.16 + i * 0.03), M(s.j('upperarm_l').x + 0.09, s.j('upperarm_l').y + 0.12, (i - 1) * 0.08, (i - 1) * 0.4, 0, -0.5), col(0x70c8ff, 0.8));
      P.belt(s, 0xe8c060, 0x70c8ff, 1.04);
      P.cape(s, 0x2c3570, 0xe8c060, 0.12);
      const c = P.head(s, { size: 1.14, skin: 0xd8a27c, jaw: 0.35, nose: 0.6, beard: 0xd0d4dc });
      hair(s, c, 1.16, 0xd0d4dc, true);
      // A soft pointed hat with a bent tip.
      s.tube('cloth', [
        { at: V(c.x, c.y + 0.06, c.z - 0.01), rx: 0.27, rz: 0.27, w: [['Head', 1]] },
        { at: V(c.x, c.y + 0.085, c.z - 0.01), rx: 0.14, rz: 0.14, w: [['Head', 1]] },
        { at: V(c.x, c.y + 0.24, c.z - 0.03), rx: 0.095, rz: 0.095, w: [['Head', 1]] },
        { at: V(c.x + 0.015, c.y + 0.38, c.z - 0.09), rx: 0.05, rz: 0.05, w: [['Head', 1]] },
        { at: V(c.x + 0.05, c.y + 0.42, c.z - 0.2), rx: 0.012, rz: 0.012, w: [['Head', 1]] },
      ], (_p, t) => (t < 0.06 ? shade(0xe8c060, 1) : t > 0.24 && t < 0.33 ? shade(0xe8c060, 1.05) : shade(0x3a4aa0, 0.95 + t * 0.2)), { sides: 20 });
      P.weapon(s, 'r', 'staff', { metal: 0xe8c060, edge: 0xe8c060, wood: 0x6a4a3c, glow: 0x70c8ff }, 1.05);
    },
  },
  warlock: {
    build: { shoulders: 1.05 }, size: 1.03, style: 'caster',
    make(s) {
      P.body(s, { bulk: 1, skin: 0xc09a90, torso: 0x4a2448, sleeves: 0x2c1a34, gloves: 0x23162a, trousers: 0x2c1a34, boots: 0x23162a, trim: 0xb8f060 });
      P.skirt(s, { color: 0x4a2448, hem: 0xb8f060, to: 0.05, flare: 1.15, ragged: true });
      P.tabard(s, 0x23162a, 0xb8f060, 0.18, 0.11, 0.175, { to: 0.05, flare: 1.15 });
      P.pauldrons(s, 0x5a4a60, 0xb8f060, 1.5, { layers: 2, spikes: 5 });
      P.belt(s, 0x23162a, 0xb8f060, 1.04);
      P.cape(s, 0x2c1a34, 0x7aa83c, 0.12, { ragged: true });
      const c = P.head(s, { size: 1.14, skin: 0xc09a90, eyes: 0xb8f060, glow: true, jaw: 0.3 });
      P.hood(s, c, 1.17, 0x4a2448, 0xb8f060, 0.7);
      P.weapon(s, 'r', 'staff', { metal: 0x5a4a60, edge: 0x8a7a90, wood: 0x33243a, glow: 0xa8f040 });
    },
  },
};

export const buildOf = (r: Recipe): Build => ({ ...PERSON, ...r.build });
