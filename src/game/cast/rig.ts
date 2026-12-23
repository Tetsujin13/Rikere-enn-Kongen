// One skeleton, many builds. Every figure moves on the same clips, but legs,
// arms, spine and shoulders can be longer or shorter: the bones' offsets are
// changed in the rest pose and in the clips alike.

import * as THREE from 'three';
import { clip, clonePiece } from '../assets';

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

/** Reads the rest pose from the packed body, in metres with the feet on the floor. */
function readRest(): RestBone[] | null {
  if (rest) return rest;
  const body = clonePiece('Body_Male');
  let mesh: THREE.SkinnedMesh | null = null;
  body?.traverse((o) => {
    if (!mesh && o instanceof THREE.SkinnedMesh && o.skeleton.bones.length > 40) mesh = o;
  });
  if (!mesh) return null;
  const { bones, boneInverses } = (mesh as THREE.SkinnedMesh).skeleton;
  const world = new Map<string, THREE.Matrix4>();
  const root = bones.findIndex((b) => b.name === 'root');
  const origin = new THREE.Vector3().setFromMatrixPosition(boneInverses[root]!.clone().invert());
  bones.forEach((b, i) => {
    // The pack stores shapes in its own units: back to metres, without the scale.
    const m = boneInverses[i]!.clone().invert();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    p.sub(origin).divideScalar(s.x);
    world.set(b.name, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
  });
  rest = bones.map((b) => {
    const parent = b.parent && world.has(b.parent.name) ? b.parent.name : null;
    const local = parent ? world.get(parent)!.clone().invert().multiply(world.get(b.name)!) : world.get(b.name)!.clone();
    return { name: b.name, parent, local };
  });
  return rest;
}

function factor(name: string, b: Build): [number, number, number] {
  if (name === 'pelvis') return [1, b.legs, b.legs];
  if (/^spine/.test(name)) return [b.spine, b.spine, b.spine];
  if (name === 'neck_01') return [b.spine, b.spine, b.spine];
  if (name === 'Head') return [b.neck, b.neck, b.neck];
  if (/^clavicle/.test(name)) return [b.spine, b.spine, b.spine];
  if (/^upperarm/.test(name)) return [b.shoulders, b.shoulders, b.shoulders];
  if (/^(lowerarm|hand)/.test(name)) return [b.arms, b.arms, b.arms];
  if (/^thigh/.test(name)) return [b.hips, 1, 1];
  if (/^(calf|foot)/.test(name)) return [b.legs, b.legs, b.legs];
  if (/^(index|middle|ring|pinky|thumb)/.test(name)) return [b.hands, b.hands, b.hands];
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
  rig(): Rig;
}

export function poseFor(build: Build): Pose | null {
  const base = readRest();
  if (!base) return null;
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
