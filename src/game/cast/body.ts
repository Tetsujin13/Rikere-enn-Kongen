// The living body. A fighter is posed from the inside out, every frame:
// hips, then the turn and bend of the chest, then where the weapon is and
// which way it points; arms and legs are solved to fit. That way two hands
// stay on a two-handed axe, feet stay planted in a blow, and a swing can start
// from whatever the body was doing. Running, rolling and falling come from
// recorded clips; the weapon arm rides on top of them.

import * as THREE from 'three';
import type { Actor, Style } from '../actors';
import type { FigureLight } from './sculpt';
import type { Pose, Rig } from './rig';
import { CARRY, MOVES, STANCE, type Carry, type Key, type MoveId, type V3 } from './moves';

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/** Everything a pose says, as plain numbers, so that any two can be mixed. */
export interface Stand {
  hip: THREE.Vector3;
  /** Turn of the hips, degrees. */
  twist: number;
  /** Chest: turn, bend forward, lean sideways. */
  chest: THREE.Vector3;
  R: THREE.Vector3;
  S: THREE.Vector3;
  L: THREE.Vector3;
  /** Left weapon (or the fingers of an open left hand). */
  T: THREE.Vector3;
  /** How much the left hand holds on to the right hand's weapon, and where on the shaft. */
  grip: number;
  at: number;
  /** 1: open left hand, palm along `palm`. */
  open: number;
  palm: THREE.Vector3;
  /** Feet: sideways, ahead, turned out (degrees). */
  fl: THREE.Vector3;
  fr: THREE.Vector3;
  /** Elbows: which way they point. */
  el: THREE.Vector3;
  er: THREE.Vector3;
  look: THREE.Vector3;
  /** Off the ground (leaps). */
  air: number;
  /** Bowstring drawn. */
  draw: number;
  /** The whole body turned round, degrees. */
  spin: number;
}
const VECS = ['hip', 'chest', 'R', 'S', 'L', 'T', 'palm', 'fl', 'fr', 'el', 'er', 'look'] as const;
const NUMS = ['twist', 'grip', 'at', 'open', 'air', 'draw', 'spin'] as const;
/** These swing round the shoulder instead of taking the short cut through the chest. */
const ROUND = new Set<string>(['R', 'L']);
const TURNS = new Set<string>(['S', 'T', 'palm', 'el', 'er']);

function blank(): Stand {
  return { hip: new THREE.Vector3(), twist: 0, chest: new THREE.Vector3(), R: new THREE.Vector3(-0.3, -0.35, 0.3), S: new THREE.Vector3(0, 0.6, 0.8), L: new THREE.Vector3(0.3, -0.35, 0.3), T: new THREE.Vector3(0, 0.6, 0.8), grip: 0, at: -0.28, open: 0, palm: new THREE.Vector3(0, -1, 0), fl: new THREE.Vector3(0.14, 0.12, 8), fr: new THREE.Vector3(-0.16, -0.14, -28), el: new THREE.Vector3(0.6, -0.75, -0.3), er: new THREE.Vector3(-0.6, -0.75, -0.3), look: new THREE.Vector3(), air: 0, draw: 0, spin: 0 };
}
function copyStand(to: Stand, from: Stand): void {
  for (const k of VECS) to[k].copy(from[k]);
  for (const k of NUMS) to[k] = from[k];
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
/** Turns one direction towards another along the shorter arc. */
function arc(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, k: number, length: number): void {
  va.copy(a).normalize();
  vb.copy(b).normalize();
  if (va.dot(vb) < -0.995) vb.x += 0.12;
  qa.identity().slerp(qb.setFromUnitVectors(va, vb.normalize()), k);
  out.copy(va).applyQuaternion(qa).multiplyScalar(length);
}
function mix(out: Stand, a: Stand, b: Stand, k: number): void {
  for (const n of VECS) {
    if (ROUND.has(n)) arc(out[n], a[n], b[n], k, a[n].length() + (b[n].length() - a[n].length()) * k);
    else if (TURNS.has(n)) arc(out[n], a[n], b[n], k, 1);
    else out[n].lerpVectors(a[n], b[n], k);
  }
  for (const n of NUMS) out[n] = a[n] + (b[n] - a[n]) * k;
}
const set = (v: THREE.Vector3, a: V3 | undefined): void => void (a && v.set(a[0], a[1], a[2]));
/** Lays a key on top of a stand: what it doesn't mention stays. */
function lay(s: Stand, k: Partial<Key>): void {
  set(s.hip, k.hip);
  set(s.chest, k.chest);
  set(s.R, k.R);
  set(s.S, k.S);
  set(s.L, k.L);
  set(s.T, k.T);
  set(s.palm, k.palm);
  set(s.fl, k.fl);
  set(s.fr, k.fr);
  set(s.el, k.el);
  set(s.er, k.er);
  set(s.look, k.look);
  for (const n of NUMS) if (k[n] !== undefined) s[n] = k[n]!;
}

const EASE: Record<string, (t: number) => number> = {
  lin: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  io: (t) => t * t * (3 - 2 * t),
  snap: (t) => 1 - (1 - t) ** 5,
};

interface Joint {
  bone: THREE.Bone;
  up: Joint | null;
  /** Turn and place in the figure's own space, now and at rest. */
  q: THREE.Quaternion;
  p: THREE.Vector3;
  q0: THREE.Quaternion;
  p0: THREE.Vector3;
}
const inv = new THREE.Quaternion(), tmp = new THREE.Vector3(), tm2 = new THREE.Vector3(), mat = new THREE.Matrix4();
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), e3 = new THREE.Vector3();

/** A turn from its y and (roughly) x axes. */
function fromYX(out: THREE.Quaternion, y: THREE.Vector3, x: THREE.Vector3): THREE.Quaternion {
  e2.copy(y).normalize();
  e1.copy(x).addScaledVector(e2, -x.dot(e2));
  if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0).addScaledVector(e2, -e2.x);
  e1.normalize();
  e3.crossVectors(e1, e2);
  return out.setFromRotationMatrix(mat.makeBasis(e1, e2, e3));
}
/** …and from its z (the shaft in a fist) and roughly y (the knuckles). */
function fromZY(out: THREE.Quaternion, z: THREE.Vector3, y: THREE.Vector3): THREE.Quaternion {
  e3.copy(z).normalize();
  e2.copy(y).addScaledVector(e3, -y.dot(e3));
  if (e2.lengthSq() < 1e-6) e2.set(0, 1, 0).addScaledVector(e3, -e3.y);
  e2.normalize();
  e1.crossVectors(e2, e3);
  return out.setFromRotationMatrix(mat.makeBasis(e1, e2, e3));
}
const ypr = (out: THREE.Quaternion, v: THREE.Vector3): THREE.Quaternion => out.setFromEuler(eu.set(v.y * DEG, v.x * DEG, v.z * DEG, 'YXZ'));
const eu = new THREE.Euler();

export interface BodyKit {
  rig: Rig;
  pose: Pose;
  model: THREE.Object3D;
  root: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  style: Style;
  size: number;
  stoop: number;
  light: FigureLight;
  height: number;
  clip(name: string): THREE.AnimationClip | null;
  /** A hero's own way of standing and carrying (class name), if it has one. */
  manner?: string;
}

/** Names of the clips that carry the whole body. */
const WHOLE = { roll: 'Roll', death: 'Death01', awaken: 'LayToIdle' } as const;

export function createBody(kit: BodyKit): Actor {
  const { rig, pose, model, size } = kit;
  const b = pose.build;
  const J = new Map<string, Joint>();
  for (const name of pose.order) {
    const bone = rig.bones.get(name)!;
    const m = pose.rest(name), p0 = new THREE.Vector3(), q0 = new THREE.Quaternion();
    m.decompose(p0, q0, tmp);
    J.set(name, { bone, up: (bone.parent && J.get(bone.parent.name)) || null, q: q0.clone(), p: p0.clone(), q0, p0 });
  }
  const j = (n: string): Joint => J.get(n)!;
  const fk = (x: Joint): void => {
    if (x.up) {
      x.q.copy(x.up.q).multiply(x.bone.quaternion);
      x.p.copy(x.bone.position).applyQuaternion(x.up.q).add(x.up.p);
    } else {
      x.q.copy(x.bone.quaternion);
      x.p.copy(x.bone.position);
    }
  };
  const turnTo = (x: Joint, q: THREE.Quaternion): void => {
    x.bone.quaternion.copy(inv.copy(x.up!.q).invert()).multiply(q);
    x.q.copy(q);
  };
  const root = j('root'), pelvis = j('pelvis'), spine = [j('spine_01'), j('spine_02'), j('spine_03')], neck = j('neck_01'), head = j('Head');
  const arm = (s: 'l' | 'r') => {
    const roll = J.get(`ftwist_${s}`) ?? null, clav = j(`clavicle_${s}`), up = j(`upperarm_${s}`), low = j(`lowerarm_${s}`), hand = j(`hand_${s}`), mid = j(`middle_01_${s}`), ix = j(`index_01_${s}`), pk = j(`pinky_01_${s}`);
    // Where the shaft runs through the fist, in the hand's own space.
    const g = new THREE.Vector3(hand.p0.x + (mid.p0.x - hand.p0.x) * 0.95, hand.p0.y - 0.036, (ix.p0.z + pk.p0.z) / 2).sub(hand.p0).applyQuaternion(hand.q0.clone().invert());
    return { roll, clav, up, low, hand, grip: g, a: up.p0.distanceTo(low.p0), b: low.p0.distanceTo(hand.p0), side: s === 'l' ? 1 : -1, fingers: [...J.values()].filter((x) => new RegExp(`^(index|middle|ring|pinky|thumb)_0[123]_${s}$`).test(x.bone.name)) };
  };
  const left = arm('l'), right = arm('r');
  const leg = (s: 'l' | 'r') => {
    const th = j(`thigh_${s}`), ca = j(`calf_${s}`), fo = j(`foot_${s}`), ba = j(`ball_${s}`);
    return { th, ca, fo, ba, a: th.p0.distanceTo(ca.p0), b: ca.p0.distanceTo(fo.p0), at: new THREE.Vector3(), lift: 0 };
  };
  const legL = leg('l'), legR = leg('r');
  // The middle between the shoulders, seen from the chest bone.
  const mid0 = left.up.p0.clone().add(right.up.p0).multiplyScalar(0.5).sub(spine[2]!.p0);
  const reach = b.arms, tall = b.legs;

  // Fists and open hands, read from the clips once.
  const fist = new Map<Joint, THREE.Quaternion>(), flat = new Map<Joint, THREE.Quaternion>();
  const punch = kit.clip('Punch_Jab');
  for (const x of [...left.fingers, ...right.fingers]) {
    flat.set(x, x.bone.quaternion.clone());
    const t = punch?.tracks.find((q) => q.name === `${x.bone.name}.quaternion`);
    fist.set(x, t ? new THREE.Quaternion(t.values[0], t.values[1], t.values[2], t.values[3]) : x.bone.quaternion.clone());
  }

  // ---------------------------------------------------------------- clips
  const mixer = new THREE.AnimationMixer(model);
  const gait = (name: string, mps: number) => {
    const c = kit.clip(name);
    if (!c) return null;
    const a = mixer.clipAction(c);
    a.play();
    a.setEffectiveWeight(0);
    a.setEffectiveTimeScale(0);
    return { a, d: c.duration, mps, w: 0 };
  };
  const walk = gait('Walk_Loop', 1.75), jog = gait('Jog_Fwd_Loop', 5.2), sprint = gait('Sprint_Loop', 8.4);
  let whole: { a: THREE.AnimationAction; left: number; w: number; hold: boolean; name: string } | null = null;

  // ---------------------------------------------------------------- state
  const carry: Carry = (kit.manner && CARRY[kit.manner]) || CARRY[kit.style]!;
  const stance = blank(), idle = blank(), runner = blank(), dash = blank();
  lay(stance, STANCE[kit.style] ?? {});
  if (kit.manner) lay(stance, STANCE[kit.manner] ?? {});
  for (const [s, k] of [[idle, carry.idle], [runner, carry.run], [dash, carry.sprint]] as const) {
    copyStand(s, stance);
    lay(s, k);
  }
  const rest = blank(), now = blank(), from = blank(), keyA = blank(), keyB = blank();
  copyStand(rest, idle);
  copyStand(now, idle);
  let act: { keys: readonly Key[]; t: number; speed: number; len: number; loop: boolean; name: string; legs: boolean } | null = null;
  let time = Math.random() * 10, phase = 0, mps = 0, wantMps = 0, legYaw = 0, wantYaw = 0, moveW = 0, fight = 0, wantFight = 0, dead = false;
  let back = 1, backLen = 0.24;
  /** Blows shake the chest and head like a spring. */
  const jolt = new THREE.Vector3(), joltV = new THREE.Vector3();
  const edge = new THREE.Vector3(0, -0.6, 0.8), tip = new THREE.Vector3(), tipV = new THREE.Vector3();
  let freeze = 0, lastFacing = 0, bank = 0;
  let guard = 0, wantGuard = false;
  let aloft = 0, flying = false, airWay = 0, leadLeft = false, dip = 0, dipV = 0;

  /** The pose of a move at a moment, into `now`. */
  const sample = (m: NonNullable<typeof act>): void => {
    copyStand(keyA, from);
    let t0 = 0;
    for (const k of m.keys) {
      copyStand(keyB, keyA);
      if (k.back) {
        copyStand(keyB, rest);
      }
      lay(keyB, k);
      if (m.t <= k.t) {
        mix(now, keyA, keyB, EASE[k.ease ?? 'io']!(clamp((m.t - t0) / Math.max(1e-3, k.t - t0), 0, 1)));
        return;
      }
      copyStand(keyA, keyB);
      t0 = k.t;
    }
    copyStand(now, keyA);
  };

  const play = (name: MoveId, opts: { duration?: number; speed?: number; hitIn?: number; loop?: boolean } = {}): number => {
    const m = MOVES[name];
    if (!m || dead) return 0;
    // Re-asking for a loop that runs already changes nothing.
    if (opts.loop) wantFight = 1;
    if (opts.loop && act?.name === name && act.loop) return m.len;
    copyStand(from, now);
    const speed = opts.duration ? m.len / opts.duration : (opts.speed ?? 1);
    act = { keys: m.keys, t: 0, speed, len: opts.loop || m.loop ? m.len : m.keys[m.keys.length - 1]!.t, loop: !!opts.loop || !!m.loop, name, legs: !!m.legs };
    // The blow lands `hitIn` seconds from now: skip what there is no time for.
    if (opts.hitIn !== undefined) {
      const lead = opts.hitIn * speed;
      if (m.hit > lead) act.t = m.hit - lead;
      else act.speed = Math.max(speed * 0.55, m.hit / opts.hitIn);
      // Jumping into the wind-up: aim from where the body is.
      if (act.t > 0) {
        blendIn = 1;
        copyStand(lead0, from);
      }
    }
    return (act.len - act.t) / act.speed;
  };
  let blendIn = 0;
  const lead0 = blank(), out = blank();

  const wholeClip = (name: keyof typeof WHOLE, duration: number | undefined, hold: boolean): number => {
    const c = kit.clip(WHOLE[name]);
    if (!c) return 0;
    const a = mixer.clipAction(c);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    const len = duration ?? c.duration;
    a.setEffectiveTimeScale(c.duration / len);
    a.setEffectiveWeight(1);
    a.play();
    if (whole && whole.a !== a) whole.a.stop();
    whole = { a, left: len, w: whole ? whole.w : 0, hold, name };
    act = null;
    return len;
  };

  // ---------------------------------------------------------------- solving
  const D = new THREE.Quaternion(), P = new THREE.Quaternion(), Q = new THREE.Quaternion(), H = new THREE.Quaternion(), clipQ = new THREE.Quaternion();
  const mid = new THREE.Vector3(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), dir = new THREE.Vector3(), knee = new THREE.Vector3(), low = new THREE.Vector3(), axis = new THREE.Vector3(), shaft = new THREE.Vector3(), knuck = new THREE.Vector3(), hipAt = new THREE.Vector3(), rg = new THREE.Vector3(), v = new THREE.Vector3();

  /** Two bones to a goal, bending towards the pole. Leaves the end joint's place in `x`. */
  const limb = (a: Joint, c: Joint, la: number, lb: number, to: THREE.Vector3, bend: THREE.Vector3, k: number): void => {
    dir.subVectors(to, a.p);
    const d = clamp(dir.length(), Math.abs(la - lb) + 0.02, (la + lb) * 0.997);
    dir.normalize();
    const cosA = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
    pole.copy(bend).addScaledVector(dir, -bend.dot(dir));
    if (pole.lengthSq() < 1e-5) pole.set(0, 0, 1).addScaledVector(dir, -dir.z);
    pole.normalize();
    knee.copy(a.p).addScaledVector(dir, cosA * la).addScaledVector(pole, Math.sqrt(1 - cosA * cosA) * la);
    low.copy(a.p).addScaledVector(dir, d);
    tmp.subVectors(knee, a.p);
    tm2.subVectors(low, knee);
    axis.crossVectors(tmp, tm2);
    if (axis.lengthSq() < 1e-7) axis.crossVectors(pole, dir).negate();
    fromYX(Q, tmp, axis);
    if (k < 1) Q.copy(clipQ.copy(a.q).slerp(Q, k));
    turnTo(a, Q);
    fk(c);
    tm2.subVectors(low, k < 1 ? c.p : knee);
    if (k < 1) tm2.lerpVectors(v.set(0, 1, 0).applyQuaternion(c.q), tm2.normalize(), k);
    fromYX(Q, tm2, axis);
    if (k < 1) Q.copy(clipQ.copy(c.q).slerp(Q, k));
    turnTo(c, Q);
  };

  /** What the forearm can turn: from palm down (0) to palm up. Returns how far over the limit it is. */
  const over = (A: typeof left, a: number): number => { const s = a * A.side; return s > 0.4 ? (s - 0.4) * A.side : s < -2.5 ? (s + 2.5) * A.side : 0; };
  const rollOf = (A: typeof left, rot: THREE.Quaternion, f: THREE.Vector3): number => {
    f.set(0, 1, 0).applyQuaternion(A.low.q);
    tmp.set(1, 0, 0).applyQuaternion(A.low.q);
    tm2.set(1, 0, 0).applyQuaternion(rot);
    tm2.addScaledVector(f, -tm2.dot(f));
    if (tm2.lengthSq() < 1e-4) return 0;
    tm2.normalize();
    return Math.atan2(axis.crossVectors(tmp, tm2).dot(f), tmp.dot(tm2));
  };
  const elb = new THREE.Vector3(), reachTo = new THREE.Vector3();
  /** `shaftAt`: the hand is closed round a shaft with this direction, and may turn on it. `lead`: where its edge wants to go. */
  const holdArm = (A: typeof left, at: THREE.Vector3, rot: THREE.Quaternion, elbow: THREE.Vector3, k: number, curl: number, shaftAt: THREE.Vector3 | null = null, lead: THREE.Vector3 | null = null): void => {
    // The shoulder follows the hand a little: up when it reaches up, across when it reaches across.
    fk(A.clav);
    fk(A.up);
    v.copy(at).sub(A.up.p);
    const far = clamp(v.length() / (A.a + A.b), 0, 1.1);
    v.normalize();
    tmp.set(A.side, 0, 0).applyQuaternion(D);
    Q.setFromUnitVectors(tmp, v);
    Q.copy(qa.identity().slerp(Q, 0.2 * far * k));
    turnTo(A.clav, Q.multiply(A.clav.q));
    fk(A.up);
    fk(A.low);
    fk(A.hand);
    goal.copy(A.grip).applyQuaternion(rot).negate().add(at);
    elb.copy(elbow);
    limb(A.up, A.low, A.a, A.b, goal, elb, 1);
    for (let turn = 0; turn < 3; turn++) {
      if (shaftAt) {
        // The knuckles go on where the forearm points: a fist slides round the shaft, a wrist hardly bends.
        fk(A.hand);
        v.subVectors(A.hand.p, A.low.p).normalize();
        knuck.copy(v).addScaledVector(shaftAt, -v.dot(shaftAt));
        if (knuck.lengthSq() < 0.03) knuck.copy(rg.subVectors(at, A.up.p));
        knuck.addScaledVector(shaftAt, -knuck.dot(shaftAt)).normalize();
        if (lead) { const a = Math.atan2(axis.crossVectors(knuck, lead).dot(shaftAt), knuck.dot(lead)); knuck.applyAxisAngle(shaftAt, clamp(a, -0.5, 0.5)); }
        fromZY(rot, shaftAt, knuck);
        goal.copy(A.grip).applyQuaternion(rot).negate().add(at);
      }
      // An arm that would have to be wrung lifts or drops its elbow instead.
      const o = over(A, rollOf(A, rot, v));
      if (Math.abs(o) > 0.02) { reachTo.subVectors(goal, A.up.p).normalize(); elb.addScaledVector(reachTo, -elb.dot(reachTo)).normalize().applyAxisAngle(reachTo, clamp(o, -0.7, 0.7)); }
      else if (!shaftAt || turn > 0) break;
      limb(A.up, A.low, A.a, A.b, goal, elb, 1);
    }
    if (k < 1) limb(A.up, A.low, A.a, A.b, goal, elb, k);
    fk(A.hand);
    // Half of the wrist's turn is the forearm's.
    const f = v.set(0, 1, 0).applyQuaternion(A.low.q);
    tmp.set(1, 0, 0).applyQuaternion(A.low.q);
    tm2.set(1, 0, 0).applyQuaternion(rot);
    tm2.addScaledVector(f, -tm2.dot(f));
    if (tm2.lengthSq() > 1e-4) {
      tm2.normalize();
      const a = Math.atan2(axis.crossVectors(tmp, tm2).dot(f), tmp.dot(tm2));
      const a1 = clamp(a - over(A, a), -2.7, 2.7);
      Q.setFromAxisAngle(f, a1 * (A.roll ? 0.22 : 0.5) * k).multiply(A.low.q);
      turnTo(A.low, Q);
      if (A.roll) { fk(A.roll); Q.setFromAxisAngle(f, a1 * 0.5 * k).multiply(A.low.q); turnTo(A.roll, Q); }
      fk(A.hand);
    }
    if (k < 1) Q.copy(A.hand.q).slerp(rot, k);
    else Q.copy(rot);
    turnTo(A.hand, Q);
    for (const x of A.fingers) x.bone.quaternion.slerp(qa.copy(flat.get(x)!).slerp(fist.get(x)!, curl), k);
  };

  // ---------------------------------------------------------------- loose cloth
  // A cape or a strip of cloth is a string of points out in the world: it trails
  // when you run, swings when you turn, and is kept off the back and the legs.
  const world = new THREE.Matrix4(), unworld = new THREE.Matrix4();
  const chainOf = (name: string, on: Joint, back: number, drag: number, wind: number) => {
    const js = [1, 2, 3, 4, 5].map((i) => J.get(`${name}_${i}`)).filter((x): x is Joint => !!x);
    const pts = js.map((c, i) => ({ at: c.p0.clone(), was: c.p0.clone(), len: i ? c.p0.distanceTo(js[i - 1]!.p0) : 0 }));
    // The last joint carries a piece of its own.
    const last = js[js.length - 1]!, prev = js[js.length - 2]!;
    const end = last.p0.clone().multiplyScalar(2).sub(prev.p0);
    pts.push({ at: end.clone(), was: end.clone(), len: end.distanceTo(last.p0) });
    return { js, pts, on, back, drag, wind, ready: false, home: js[0]!.p0.clone().sub(on.p0), rest: [...js.map((c) => c.p0.clone()), end] };
  };
  const chains = [chainOf('cape', spine[2]!, -1, 7, 1), chainOf('tabf', pelvis, 1, 11, 0.5), chainOf('tabb', pelvis, -1, 11, 0.5)];
  const A0 = new THREE.Vector3(), B0 = new THREE.Vector3(), AB = new THREE.Vector3(), AP = new THREE.Vector3(), hang = new THREE.Vector3(), behind = new THREE.Vector3(), spineBack = new THREE.Vector3(), seat = new THREE.Vector3(), sideways = new THREE.Vector3(), turnQ = new THREE.Quaternion();
  const limbs = [[legL.th, legL.ca, 0.105], [legR.th, legR.ca, 0.105], [legL.ca, legL.fo, 0.085], [legR.ca, legR.fo, 0.085]] as const;
  /** Moved aside by the body, not thrown by it: it keeps almost none of the push. */
  const shove = (p: { at: THREE.Vector3; was: THREE.Vector3 }, by: number, dir: THREE.Vector3): void => {
    p.at.addScaledVector(dir, by);
    p.was.addScaledVector(dir, by * 0.92);
  };
  const swing = (dt: number): void => {
    model.updateWorldMatrix(true, false);
    world.copy(model.matrixWorld);
    unworld.copy(world).invert();
    const s = size, floor = world.elements[13]! + 0.03;
    for (const c of chains) {
      turnQ.copy(c.on.q).multiply(qb.copy(c.on.q0).invert());
      hang.copy(c.home).applyQuaternion(turnQ).add(c.on.p).applyMatrix4(world);
      const pts = c.pts;
      if (!c.ready || pts[0]!.at.distanceTo(hang) > 2.5) {
        pts.forEach((p, i) => {
          p.at.copy(c.rest[i]!).applyMatrix4(world);
          p.was.copy(p.at);
        });
        c.ready = true;
      }
      pts[0]!.at.copy(hang);
      behind.set(0, 0, c.back).applyQuaternion(turnQ).transformDirection(world);
      spineBack.copy(behind);
      // Below the small of the back it hangs straight down, however you bend.
      behind.y = 0;
      behind.normalize();
      seat.copy(pelvis.p).applyMatrix4(world);
      const steps = Math.max(1, Math.min(4, Math.round(dt * 90))), h = dt / steps;
      for (let q = 0; q < steps; q++) {
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i]!;
          tmp.copy(p.at).sub(p.was).multiplyScalar(Math.exp(-h * c.drag));
          p.was.copy(p.at);
          const gust = Math.sin(time * 1.7 + i * 0.7) * 0.5 + Math.sin(time * 2.9 + i) * 0.3;
          p.at.add(tmp).addScaledVector(Y, -19 * h * h).addScaledVector(behind, (0.9 + gust * 0.8) * c.wind * h * h);
        }
        for (let k = 0; k < 3; k++) for (let i = 1; i < pts.length; i++) {
          const p = pts[i]!, u = pts[i - 1]!;
          tmp.subVectors(p.at, u.at);
          const l = tmp.length() || 1;
          p.at.addScaledVector(tmp, (p.len * s) / l - 1);
          // Never through the back: stay behind a leaning plate.
          const room = (c.back < 0 ? 0.01 + i * 0.02 : -0.02) * s;
          if (c.back > 0 || i < 3) {
            const depth = tmp.subVectors(p.at, hang).dot(spineBack);
            if (depth < room) shove(p, room - depth, spineBack);
          } else {
            const depth = tmp.subVectors(p.at, seat).dot(behind);
            if (depth < 0.13 * s) shove(p, 0.13 * s - depth, behind);
          }
          // …nor through the legs.
          for (const [from0, to0, r] of limbs) {
            A0.copy(from0.p).applyMatrix4(world);
            AB.copy(B0.copy(to0.p).applyMatrix4(world)).sub(A0);
            AP.subVectors(p.at, A0);
            const f = clamp(AP.dot(AB) / AB.lengthSq(), 0, 1);
            AP.addScaledVector(AB, -f);
            // (Only the way it hangs: cloth does not slip to the side of the leg.)
            const out = AP.dot(behind), across = Math.sqrt(Math.max(0, AP.lengthSq() - out * out)), rr = (r + 0.03) * s;
            if (across < rr * 1.5) {
              const need = Math.sqrt(Math.max(0, rr * rr * 2.25 - across * across)) - rr * 0.5;
              if (out < need && out > -rr * 2.4) shove(p, need - out, behind);
            }
          }
          // Heavy cloth: it streams out behind, it does not fly over your head.
          const roof = hang.y - i * (c.back > 0 ? 0.1 : 0.062) * s;
          if (p.at.y > roof) p.was.y += roof - p.at.y, (p.at.y = roof);
          if (p.at.y < floor) p.at.y = floor;
        }
      }
      sideways.set(1, 0, 0).applyQuaternion(turnQ);
      c.js.forEach((x, i) => {
        fk(x);
        tmp.subVectors(pts[i]!.at, pts[i + 1]!.at).transformDirection(unworld);
        fromYX(Q, tmp, sideways);
        turnTo(x, Q);
      });
    }
  };
  // Shoulder plates ride along with part of the arm's swing, stiff as they are.
  const plates = ([['l', left], ['r', right]] as const).map(([s, A]) => ({ A, parts: [[j(`pauld_${s}`), 0.12], [j(`lame_${s}`), 0.34]] as const }));
  const shoulderPlates = (): void => {
    for (const { A, parts } of plates) {
      clipQ.copy(A.clav.q).multiply(inv.copy(A.clav.q0).invert());
      clipQ.slerp(turnQ.copy(spine[2]!.q).multiply(inv.copy(spine[2]!.q0).invert()), 0.4);
      tmp.set(A.side, 0, 0).applyQuaternion(clipQ);
      tm2.subVectors(A.low.p, A.up.p).normalize();
      if (tmp.dot(tm2) < -0.97) tm2.y += 0.2;
      Q.setFromUnitVectors(tmp, tm2.normalize());
      for (const [x, k] of parts) {
        fk(x);
        turnTo(x, qa.identity().slerp(Q, k).multiply(clipQ));
      }
    }
  };

  // ---------------------------------------------------------------- a frame
  const solve = (dt: number): void => {
    const w = whole ? whole.w : 0;
    // Rhythm of the feet drives the bob of the arms.
    const beat = Math.sin(phase * Math.PI * 2), moving = moveW * (1 - w);
    root.bone.updateMatrix();
    fk(root);
    fk(pelvis);
    // Hips: planted by the pose, or as the clip runs.
    ypr(P, v.set(now.twist, now.chest.y * 0.22, now.chest.z * 0.3));
    clipQ.copy(pelvis.q).multiply(inv.copy(pelvis.q0).invert());
    if (moving > 0) {
      Q.setFromAxisAngle(Y, legYaw);
      clipQ.premultiply(Q);
    }
    const still = Math.max(1 - moveW, aloft) * (1 - w);
    P.slerp(clipQ, 1 - still);
    hipAt.copy(pelvis.p0);
    hipAt.x += now.hip.x * tall;
    hipAt.y += now.hip.y * tall + Math.sin(time * 1.9) * 0.0035;
    hipAt.z += now.hip.z * tall;
    pelvis.p.lerp(hipAt, still);
    pelvis.p.y += (now.air + dip * tall) * (1 - w);
    pelvis.bone.position.copy(tmp.copy(pelvis.p).sub(root.p).applyQuaternion(inv.copy(root.q).invert()));
    turnTo(pelvis, Q.copy(P).multiply(pelvis.q0));

    // Chest: its own turn and bend, whatever the hips do.
    const run = moving * clamp(mps / 5, 0, 1.6);
    v.set(now.chest.x + jolt.x + beat * 4 * run, now.chest.y + jolt.y + Math.sin(time * 1.9 + 0.6) * 0.8 + kit.stoop * 60, now.chest.z + jolt.z + bank * 9 * moving);
    if (moving > 0) v.x = clamp(v.x, -70, 70);
    ypr(D, v);
    if (w > 0) {
      clipQ.copy(D);
      for (const s of spine) fk(s);
      Q.copy(spine[2]!.q).multiply(inv.copy(spine[2]!.q0).invert());
      D.slerp(Q, w);
    }
    spine.forEach((s, i) => {
      fk(s);
      Q.copy(P).slerp(D, [0.36, 0.7, 1][i]!).multiply(s.q0);
      if (w > 0) Q.slerp(s.q, w);
      turnTo(s, Q);
    });
    // Eyes on the foe: the head undoes most of what the chest did.
    fk(neck);
    ypr(H, v.set(now.look.x * 0.9 + jolt.x * 1.2, now.look.y + 3 + jolt.y * 1.4 + beat * run, now.look.z + jolt.z));
    const off = 2 * Math.acos(Math.min(1, Math.abs(qa.copy(D).invert().multiply(H).w)));
    const far = Math.min(1, 1.15 / Math.max(0.01, off));
    Q.copy(D).slerp(H, 0.45 * far).multiply(neck.q0);
    if (w > 0) Q.slerp(neck.q, w);
    turnTo(neck, Q);
    fk(head);
    Q.copy(D).slerp(H, far).multiply(head.q0);
    if (w > 0) Q.slerp(head.q, w);
    turnTo(head, Q);

    // Arms.
    const kA = 1 - w;
    if (kA > 0.01) {
      mid.copy(mid0).applyQuaternion(D).add(spine[2]!.p);
      const pump = run * (act ? 0.25 : 1);
      shaft.copy(now.S).normalize();
      rg.copy(now.R).multiplyScalar(reach);
      rg.z += beat * 0.16 * pump * carry.pump * (1 - now.grip);
      rg.y += Math.abs(beat) * 0.05 * pump;
      if (now.grip > 0.5) {
        rg.x += beat * 0.05 * pump;
        rg.y += Math.cos(phase * Math.PI * 4) * 0.02 * pump;
      }
      if (aloft > 0) { rg.y += aloft * 0.1; rg.x -= aloft * 0.08; }
      rg.add(mid);
      // The edge leads: the blade turns into the way it is going.
      tm2.copy(rg).addScaledVector(shaft, 0.8);
      if (dt > 0) {
        tipV.subVectors(tm2, tip).multiplyScalar(1 / dt);
        tip.copy(tm2);
        const sp = tipV.length();
        if (sp < 60) edge.lerp(tipV.divideScalar(sp || 1), clamp((sp - 2.2) * 0.12, 0, 1) * (1 - Math.exp(-dt * 40)));
      }
      dir.subVectors(rg, right.up.p).normalize();
      knuck.copy(dir).addScaledVector(shaft, -dir.dot(shaft)).normalize();
      fromZY(H, shaft, knuck);
      // The edge leads: the blade turns into the way it is going, as far as a wrist will.
      const led = leadR.copy(edge).addScaledVector(shaft, -edge.dot(shaft)), hasEdge = led.lengthSq() > 0.02 && kit.style !== 'caster' && kit.style !== 'ranged';
      if (hasEdge) led.normalize();
      holdArm(right, gripR.copy(rg), qb.copy(H).clone(), now.er, kA, 1, shaftR.copy(shaft), hasEdge ? led : null);
      rg.copy(gripR);

      // Left: on the shaft, with a weapon of its own, or open.
      goal.copy(now.L).multiplyScalar(reach);
      goal.z -= beat * 0.2 * pump * carry.pump * (1 - now.grip);
      goal.y += Math.abs(beat) * 0.05 * pump;
      if (aloft > 0) { goal.y += aloft * 0.16; goal.x += aloft * 0.12; }
      goal.add(mid);
      const gp = v.copy(rg).addScaledVector(shaft, now.at);
      const lg = clamp(now.grip, 0, 1);
      const la = goal.clone().lerp(gp, lg);
      let onShaft: THREE.Vector3 | null = null;
      dir.subVectors(la, left.up.p).normalize();
      if (now.open > 0.5 && lg < 0.5) {
        // Fingers along T, palm facing `palm` (on this side the palm looks along the bone's +x).
        e2.copy(now.T).normalize();
        tmp.copy(now.palm).addScaledVector(e2, -now.palm.dot(e2)).normalize();
        fromYX(Q, e2, tmp);
      } else {
        const s = tmp.copy(now.T).normalize().lerp(shaft, lg).normalize().clone();
        fromZY(Q, s, dir);
        // (A shield or a bow stays the way it is held.)
        if (lg > 0.5 || kit.style === 'dual') onShaft = s;
      }
      holdArm(left, la, qb.copy(Q).clone(), now.el, kA, now.open > 0.5 && lg < 0.5 ? 0.12 : 1, onShaft);
    } else {
      for (const A of [left, right]) for (const x of [A.clav, A.up, A.low, A.hand]) fk(x);
    }

    // Legs: planted feet, or the clip's, turned the way you go.
    legs(still, dt);
    shoulderPlates();
    swing(dt);
    // The string and the arrow on it.
    const nock = J.get('nock');
    if (nock) {
      fk(nock);
      const d = clamp(now.draw, 0, 1) * kA;
      if (d > 0.01) {
        tmp.copy(right.grip).applyQuaternion(right.hand.q).add(right.hand.p);
        nock.p.lerp(tmp, d);
        nock.bone.position.copy(tmp.copy(nock.p).sub(nock.up!.p).applyQuaternion(inv.copy(nock.up!.q).invert()));
      } else nock.bone.position.copy(nockHome);
      nock.bone.scale.setScalar(1);
      const arrow = J.get('arrow');
      if (arrow) {
        const on = now.draw > 0.04 && kA > 0.5;
        arrow.bone.scale.setScalar(on ? 1 : 0.001);
        if (on) {
          // From the string past the bow hand.
          tmp.copy(left.grip).applyQuaternion(left.hand.q).add(left.hand.p).sub(nock.p).normalize();
          nock.q.copy(nock.up!.q).multiply(nock.bone.quaternion);
          fk(arrow);
          turnTo(arrow, Q.setFromUnitVectors(tm2.set(1, 0, 0), tmp));
        }
      }
    }
  };
  const leadR = new THREE.Vector3(), gripR = new THREE.Vector3(), shaftR = new THREE.Vector3();
  const nockHome = J.get('nock')?.bone.position.clone() ?? new THREE.Vector3();
  const foot0 = legL.fo.p0.y;
  const legs = (still: number, dt: number): void => {
    for (const [L, f, s] of [[legL, now.fl, 1], [legR, now.fr, -1]] as const) {
      fk(L.th);
      fk(L.ca);
      fk(L.fo);
      if (still > 0.01) {
        // A foot that has to go somewhere is lifted there.
        goal.set(f.x * tall, 0, f.y * tall);
        if (dt > 0) {
          const d = Math.hypot(goal.x - L.at.x, goal.z - L.at.z), step = Math.min(d, dt * 5.2 + d * (1 - Math.exp(-dt * 13)));
          if (d > 1e-4) {
            L.at.x += ((goal.x - L.at.x) * step) / d;
            L.at.z += ((goal.z - L.at.z) * step) / d;
          }
          L.lift += (clamp(d * 0.55, 0, 0.12) - L.lift) * (1 - Math.exp(-dt * 26));
        }
        goal.set(L.at.x, foot0 + L.lift + now.air * 0.92, L.at.z);
        if (aloft > 0.01) {
          // One knee up, the other leg trailing; on the way down they reach for the floor.
          const lead = (s > 0) === leadLeft, up = clamp(airWay * 0.5 + 0.5, 0, 1);
          goal.y += aloft * (lead ? 0.2 + 0.26 * up : 0.1 + 0.05 * up) * tall;
          goal.z += aloft * (lead ? 0.2 : -0.3 - 0.1 * up) * tall;
        }
        v.set(s * 0.06 + Math.sin(f.z * DEG) * 0.42, 0.05, 1);
        limb(L.th, L.ca, L.a, L.b, goal, v, still);
        fk(L.fo);
        Q.setFromAxisAngle(Y, f.z * DEG);
        if (now.air > 0.05) Q.multiply(qa.setFromAxisAngle(X, 0.5 * Math.min(1, now.air)));
        Q.multiply(L.fo.q0);
        turnTo(L.fo, Q.copy(clipQ.copy(L.fo.q).slerp(Q, still)));
      } else {
        // Keep track of where the feet are, so stopping steps from there.
        L.at.set(L.fo.p.x, 0, L.fo.p.z);
        L.lift = 0;
      }
      fk(L.ba);
    }
  };

  const LOOPS: Record<string, MoveId | undefined> = { channel: carry.channel };

  const actor: Actor = {
    root: kit.root,
    materials: kit.materials,
    held: [],
    height: kit.height,
    style: kit.style,
    base: 'Knight',
    light: kit.light,
    loop(name, speed = 1) {
      if (name === 'run') {
        wantMps = 4.6 * speed * size;
        return;
      }
      wantFight = name === 'combat' || name === 'channel' ? 1 : 0;
      if (name === 'channel') {
        if (act?.name !== LOOPS.channel) play(LOOPS.channel!, { loop: true });
      } else if (act?.loop && act.name !== 'cheer') {
        // Whatever it was holding, it lets go now.
        now.spin %= 360;
        copyStand(from, now);
        act = null;
        back = 0;
        backLen = 0.22;
      }
    },
    once(name, opts = {}) {
      if (name === 'death') {
        dead = true;
        return wholeClip('death', opts.duration ?? 1.9 / (opts.speed ?? 1), true);
      }
      if (name === 'awaken') return wholeClip('awaken', 1.4, false);
      if (dead) {
        dead = false;
        if (whole) whole.hold = false;
      }
      if (name === 'dodge') return actor.roll!(0, opts.duration);
      if (name === 'hit') {
        actor.flinch!(Math.random() * 2 - 1, 1);
        return 0.25;
      }
      const list = name === 'attack' ? carry.attacks : name === 'cast' ? [carry.cast] : name === 'shoot' ? [carry.shoot] : name === 'special' ? [carry.special] : name === 'cheer' ? (['cheer'] as MoveId[]) : name === 'block' ? [carry.block] : carry.attacks;
      const m = list[turn++ % list.length]!;
      return play(m, { ...(opts.duration ? { duration: opts.duration } : { speed: opts.speed ?? 1 }), loop: !!opts.hold && name === 'cheer' });
    },
    act(name, opts) {
      return play(name, opts);
    },
    swing(hitIn) {
      return play(carry.attacks[turn++ % carry.attacks.length]!, { hitIn });
    },
    roll(_angle, duration = 0.62) {
      return wholeClip('roll', duration, false);
    },
    flinch(side, power) {
      joltV.x += side * 150 * power;
      joltV.y += -170 * power;
      joltV.z += side * 60 * power;
    },
    hold(seconds) {
      freeze = Math.max(freeze, seconds);
    },
    guard(on) {
      wantGuard = on;
    },
    busy: () => (!!act && !act.loop) || (!!whole && whole.left > 0.08),
    doing: () => act?.name ?? whole?.name ?? null,
    runAt(v2) {
      wantMps = v2;
    },
    setMoving(on) {
      if (!on) wantMps = 0;
    },
    turnLegs(a) {
      wantYaw = a;
    },
    air(way) {
      if (way !== null && !flying) leadLeft = Math.sin(phase * Math.PI * 2) > 0;
      flying = way !== null;
      if (way !== null) airWay = way;
    },
    land(power) {
      dipV -= 1.1 + power * 2.4;
    },
    update(dt0) {
      let dt = dt0;
      // A blow that bites stops for a blink.
      if (freeze > 0) {
        freeze -= dt0;
        dt *= 0.08;
      }
      time += dt;
      const face = kit.root.rotation.y;
      let turned = face - lastFacing;
      while (turned > Math.PI) turned -= Math.PI * 2;
      while (turned < -Math.PI) turned += Math.PI * 2;
      lastFacing = face;
      const ease = (r: number) => 1 - Math.exp(-dt * r);
      bank += (clamp(-turned / Math.max(dt, 1e-3) / 4, -1, 1) * clamp(Math.abs(mps) / 6, 0, 1) - bank) * ease(7);
      mps += (wantMps - mps) * ease(wantMps === 0 ? 14 : 9);
      moveW += ((Math.abs(wantMps) > 0.3 ? 1 : 0) - moveW) * ease(Math.abs(wantMps) > 0.3 ? 16 : 11);
      if (moveW < 0.004) moveW = 0;
      if (moveW > 0.996) moveW = 1;
      legYaw += (wantYaw - legYaw) * ease(12);
      aloft += ((flying ? 1 : 0) - aloft) * ease(flying ? 18 : 16);
      if (!flying && aloft < 0.01) aloft = 0;
      dipV += (-dip * 190 - dipV * 21) * Math.min(dt, 0.033);
      dip = clamp(dip + dipV * Math.min(dt, 0.033), -0.2, 0.04);
      fight += (wantFight - fight) * ease(wantFight ? 7 : 2.4);
      guard += ((wantGuard ? 1 : 0) - guard) * ease(18);
      for (const q of ['x', 'y', 'z'] as const) {
        joltV[q] += (-jolt[q] * 320 - joltV[q] * 22) * Math.min(dt, 0.033);
        jolt[q] += joltV[q] * Math.min(dt, 0.033);
      }

      // Feet: walk, jog and sprint share one rhythm.
      const real = Math.abs(mps) / (size * tall), fast = clamp((real - 6.1) / 1.9, 0, 1), slow = 1 - clamp((real - 1.9) / 1.9, 0, 1);
      const gaits = [[walk, slow], [jog, (1 - slow) * (1 - fast)], [sprint, fast]] as const;
      let rate = 0;
      for (const [g, k] of gaits) if (g) rate += k * (1 / g.d) * clamp(real / g.mps, 0.55, 1.75);
      phase = (phase + dt * rate * Math.sign(mps || 1) + 1) % 1;
      const w = whole ? whole.w : 0;
      for (const [g, k] of gaits) {
        if (!g) continue;
        g.a.time = phase * g.d;
        g.a.setEffectiveWeight(Math.max(1e-4, k * Math.max(moveW, 0.001) * (1 - w)));
      }
      if (whole) {
        whole.left -= dt;
        const on = whole.hold || whole.left > (whole.name === 'roll' ? 0.14 : 0.3);
        whole.w = on ? Math.min(1, whole.w + dt / (whole.name === 'roll' ? 0.07 : 0.12)) : Math.max(0, whole.w - dt / (whole.name === 'roll' ? 0.14 : 0.3));
        whole.a.setEffectiveWeight(Math.max(1e-4, whole.w));
        if (!on && whole.w <= 0) {
          whole.a.stop();
          whole = null;
        }
      }
      mixer.update(dt);

      // How it stands when it does nothing: at ease, on guard, running, sprinting.
      mix(rest, idle, stance, fight);
      if (moveW > 0) {
        const sp = clamp((real - 6.1) / 1.6, 0, 1);
        mix(out, runner, dash, sp);
        mix(rest, rest, out, moveW * (sp > 0 ? 1 : 0.9));
      }
      if (guard > 0.01) {
        copyStand(out, rest);
        lay(out, MOVES[carry.block]!.keys[0]!);
        mix(rest, rest, out, guard);
      }
      if (act) {
        act.t += dt * act.speed;
        if (act.t >= act.len) {
          if (act.loop) {
            act.t -= act.len;
            now.spin %= 360;
            copyStand(from, now);
          } else {
            now.spin = 0;
            copyStand(from, now);
            act = null;
            back = 0;
            backLen = 0.34;
          }
        }
      }
      if (act) {
        sample(act);
        if (blendIn > 0) {
          blendIn = Math.max(0, blendIn - dt / 0.085);
          mix(now, now, lead0, EASE.io!(blendIn));
        }
      } else if (back < 1) {
        back = Math.min(1, back + dt / backLen);
        mix(now, from, rest, EASE.io!(back));
      } else copyStand(now, rest);
      model.rotation.y = now.spin * DEG;
      solve(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
  let turn = 0;
  return actor;
}
