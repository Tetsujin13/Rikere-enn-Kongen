// Those who fight beside you, and what flies through the air: put together
// from the pieces in kit_magi and from the figures of the dungeon peoples.

import * as THREE from 'three';
import type { School } from '../core/combat/types';
import type { MobId } from '../core/mobs';
import type { Actor } from './actors';
import { createMob } from './cast/cast';
import { figureOf, figurePaint } from './cast/figures';
import { figureLight, type FigureLight } from './cast/sculpt';

export interface Helper {
  root: THREE.Object3D;
  light: FigureLight | null;
  /** @param run metres a second */
  update(dt: number, run: number, attack: boolean): void;
  dispose(): void;
}

function kit(): { piece(n: string, s?: number): THREE.Mesh; light: FigureLight; material: THREE.MeshStandardMaterial } | null {
  const f = figureOf('kit_magi');
  if (!f || f.parts.size === 0) return null;
  const light = figureLight(), material = figurePaint(f, light);
  return {
    light,
    material,
    piece: (n, s = 1) => {
      const m = new THREE.Mesh(f.parts.get(n)!, material);
      m.scale.setScalar(s);
      m.castShadow = true;
      return m;
    },
  };
}

/** A wolf on four quick legs. */
function wolf(spirit: boolean): Helper | null {
  const k = kit();
  if (!k) return null;
  const root = new THREE.Group(), inner = new THREE.Group();
  root.add(inner);
  const body = k.piece('ulv');
  inner.add(body);
  // The kit draws the wolf 1.6 m to the unit already.
  const legs = ([[0.16, 0.36], [-0.16, 0.36], [0.17, -0.46], [-0.17, -0.46]] as const).map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 0.78, z);
    g.add(k.piece('ulvbein'));
    inner.add(g);
    return g;
  });
  if (spirit) {
    k.material.transparent = true;
    k.material.opacity = 0.72;
    k.material.emissive.setHex(0x2f9a7a);
    k.material.emissiveIntensity = 0.9;
  }
  let t = Math.random() * 9, bite = 0;
  return {
    root,
    light: k.light,
    update: (dt, run, attack) => {
      if (attack) bite = 0.32;
      bite = Math.max(0, bite - dt);
      t += dt * (run > 0.3 ? 5 + run * 1.5 : 1);
      const on = run > 0.3 ? Math.min(1, run / 4) : 0;
      legs.forEach((g, i) => (g.rotation.x = Math.sin(t * 2 + (i === 0 || i === 3 ? 0 : 2.4)) * 0.75 * on));
      inner.position.y = Math.abs(Math.sin(t * 2)) * 0.07 * on;
      inner.rotation.x = Math.sin(t * 2 + 1) * 0.06 * on - Math.sin((bite / 0.32) * Math.PI) * 0.35;
      inner.position.z = Math.sin((bite / 0.32) * Math.PI) * 0.45;
      body.scale.y = 1 + Math.sin(t * 1.4) * 0.012;
    },
    dispose: () => k.material.dispose(),
  };
}

function totem(): Helper | null {
  const k = kit();
  if (!k) return null;
  const root = new THREE.Group(), p = k.piece('totem');
  root.add(p);
  let t = 0;
  return {
    root,
    light: k.light,
    update: (dt) => {
      t += dt;
      const up = Math.min(1, t * 4);
      p.scale.setScalar(up * (1 + Math.sin(up * Math.PI) * 0.2));
      p.rotation.y = Math.sin(t * 1.7) * 0.12;
    },
    dispose: () => k.material.dispose(),
  };
}

const PEOPLE: Record<string, [MobId, number]> = { ghoul: ['gravgast', 0.95], imp: ['gloding', 0.85], treant: ['barkling', 1.15], spirit: ['askeaand', 0.85] };
const ELEMENTS: Partial<Record<School, MobId>> = { fire: 'flammeaand', frost: 'frostaand', nature: 'vettelys', shadow: 'askeaand' };

/** Which figures a helper may need (so they are fetched before the raid). */
export const helperFigures = (look: string, school: School): MobId | null => (look === 'elemental' ? (ELEMENTS[school] ?? 'frostaand') : (PEOPLE[look]?.[0] ?? null));

function person(id: MobId, scale: number): Helper | null {
  const a: Actor | null = createMob(id);
  if (!a) return null;
  a.root.scale.setScalar(scale);
  return {
    root: a.root,
    light: a.light ?? null,
    update: (dt, run, attack) => {
      a.setMoving(run > 0.3);
      if (attack) a.once('attack', { speed: 1.5 });
      if (run > 0.3) a.runAt(run, scale);
      else if (!a.busy()) a.loop('combat');
      a.update(dt);
    },
    dispose: () => a.dispose(),
  };
}

export function createHelper(look: string, school: School): Helper | null {
  if (look === 'wolf') return wolf(school !== 'physical');
  if (look === 'totem') return totem();
  const id = helperFigures(look, school);
  return id ? person(id, PEOPLE[look]?.[1] ?? 1) : null;
}

/** Arrows, bolts and hot stones. They point along +z. */
export function createMissile(kind: 'arrow' | 'bolt' | 'fireball' | 'trap_arrow' | 'snot' | 'dagger' | 'hammer'): THREE.Object3D | null {
  const k = kit();
  if (!k) return null;
  const g = new THREE.Group();
  const p = kind === 'fireball' ? k.piece('meteor', 0.75) : kind === 'dagger' ? k.piece('dolk', 1.25) : kind === 'hammer' ? k.piece('hammer', 1.2) : k.piece(kind === 'trap_arrow' ? 'bolt' : 'pil', 1.25);
  g.add(p);
  g.userData.light = k.light;
  k.light.ambient.value.setRGB(0.9, 0.85, 0.8);
  return g;
}
