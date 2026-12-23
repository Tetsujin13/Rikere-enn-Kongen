// One skeleton, many builds. Every figure moves on the same clips, but legs,
// arms, spine and shoulders can be longer or shorter: the bones' offsets are
// changed in the rest pose and in the clips alike.

import * as THREE from 'three';
import { clip } from '../assets';
import REST from '../../../scripts/forge/rest.json';

/** Length factors. 1 = a grown person 1.8 m tall. */
export interface Build {
  legs: number;
  arms: number;
  spine: number;
  neck: number;
  /** Shoulder and hip width. */
  shoulders: number;
  hips: number;
  hands: number;
}
export const PERSON: Build = { legs: 1, arms: 1, spine: 1, neck: 1, shoulders: 1, hips: 1, hands: 1 };

interface RestBone {
  name: string;
  parent: string | null;
  local: THREE.Matrix4;
}

let rest: RestBone[] | null = null;

/** The rest pose: the same numbers the figures were sculpted round. */
function readRest(): RestBone[] {
  rest ??= (REST as { n: string; p: string | null; t: number[]; q: number[] }[]).map((r) => ({
    name: r.n,
    parent: r.p,
    local: new THREE.Matrix4().compose(new THREE.Vector3(...(r.t as [number, number, number])), new THREE.Quaternion(...(r.q as [number, number, number, number])), new THREE.Vector3(1, 1, 1)),
  }));
  return rest;
}

function factor(name: string, b: Build): [number, number, number] {
  if (name === 'pelvis') return [1, b.legs, b.legs];
  if (/^spine/.test(name)) return [b.spine, b.spine, b.spine];
  if (name === 'neck_01') return [b.spine, b.spine, b.spine];
  if (name === 'Head') return [b.neck, b.neck, b.neck];
  if (/^clavicle/.test(name)) return [b.spine, b.spine, b.spine];
  if (/^(upperarm|pauld|lame)/.test(name)) return [b.shoulders, b.shoulders, b.shoulders];
  if (/^(lowerarm|hand|ftwist)/.test(name)) return [b.arms, b.arms, b.arms];
  if (/^thigh/.test(name)) return [b.hips, 1, 1];
  if (/^(calf|foot)/.test(name)) return [b.legs, b.legs, b.legs];
  if (/^(index|middle|ring|pinky|thumb)/.test(name)) return [b.hands, b.hands, b.hands];
  if (name === 'cape_1') return [1, b.spine, b.spine];
  if (/^(cape|tab)/.test(name)) return [1, /_1$/.test(name) ? 1 : b.legs, 1];
  return [1, 1, 1];
}

export interface Rig {
  root: THREE.Bone;
  bones: Map<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
}

export interface Pose {
  build: Build;
  order: string[];
  /** Where each joint is in the rest pose (arms straight out, facing +z), in metres. */
  joint(name: string): THREE.Vector3;
  /** A bone's place and turn in the rest pose. */
  rest(name: string): THREE.Matrix4;
  rig(): Rig;
}

export function poseFor(build: Build): Pose {
  const base = readRest();
  const locals = base.map((r) => {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    r.local.decompose(p, q, s);
    const f = factor(r.name, build);
    p.set(p.x * f[0], p.y * f[1], p.z * f[2]);
    return { p, q };
  });
  const world = new Map<string, THREE.Matrix4>();
  base.forEach((r, i) => {
    const m = new THREE.Matrix4().compose(locals[i]!.p, locals[i]!.q, new THREE.Vector3(1, 1, 1));
    world.set(r.name, r.parent ? world.get(r.parent)!.clone().multiply(m) : m);
  });
  const inverses = base.map((r) => world.get(r.name)!.clone().invert());
  return {
    build,
    order: base.map((r) => r.name),
    rest: (name) => world.get(name)!.clone(),
    joint: (name) => new THREE.Vector3().setFromMatrixPosition(world.get(name)!),
    rig() {
      const bones = new Map<string, THREE.Bone>();
      let root!: THREE.Bone;
      base.forEach((r, i) => {
        const b = new THREE.Bone();
        b.name = r.name;
        b.position.copy(locals[i]!.p);
        b.quaternion.copy(locals[i]!.q);
        bones.set(r.name, b);
        if (r.parent) bones.get(r.parent)!.add(b);
        else root = b;
      });
      return { root, bones, skeleton: new THREE.Skeleton(base.map((r) => bones.get(r.name)!), inverses) };
    },
  };
}

const fitted = new Map<string, THREE.AnimationClip>();
/** A clip for a build: the same turns, with the bones' offsets in its proportions. */
export function clipFor(name: string, build: Build): THREE.AnimationClip | null {
  const src = clip(`h:${name}`);
  if (!src) return null;
  const key = `${name}|${Object.values(build).join()}`;
  const known = fitted.get(key);
  if (known) return known;
  const c = src.clone();
  // Only turns, plus the travel of the hips: fewer tracks, and nothing pulls the build out of shape.
  c.tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
  for (const t of c.tracks) {
    if (t.name !== 'pelvis.position') continue;
    const f = factor('pelvis', build);
    for (let i = 0; i < t.values.length; i += 3) {
      t.values[i]! *= f[0];
      t.values[i + 1]! *= f[1];
      t.values[i + 2]! *= f[2];
    }
  }
  fitted.set(key, c);
  return c;
}
