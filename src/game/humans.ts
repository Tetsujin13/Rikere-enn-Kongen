// Beasts and floating things: the shared skeleton driven by recorded clips.
// (Those who fight on two feet with steel or spells are moved by cast/body.ts.)

import * as THREE from 'three';
import { clip } from './assets';
import type { Actor, Style } from './actors';
import { Overlay, UPPER_OK } from './overlay';

const CLIPS: Record<Style, { idle: string; combat: string; run: string; attacks: string[]; special: string; cast: string; channel: string; shoot: string }> = {
  twohand: { idle: 'Idle_Loop', combat: 'Sword_Idle', run: 'Jog_Fwd_Loop', attacks: ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C'], special: 'Sword_Heavy_Combo', cast: 'Shield_OneShot', channel: 'Sword_Idle', shoot: 'OverhandThrow' },
  onehand: { idle: 'Idle_Loop', combat: 'Idle_Shield_Loop', run: 'Jog_Fwd_Loop', attacks: ['Sword_Regular_A', 'Sword_Regular_B', 'Sword_Attack'], special: 'Shield_Dash', cast: 'Spell_Simple_Shoot', channel: 'Idle_Shield_Loop', shoot: 'OverhandThrow' },
  dual: { idle: 'Idle_Loop', combat: 'Sword_Idle', run: 'Jog_Fwd_Loop', attacks: ['Sword_Regular_A', 'Melee_Hook', 'Sword_Regular_C'], special: 'Sword_Dash', cast: 'OverhandThrow', channel: 'Sword_Idle', shoot: 'OverhandThrow' },
  ranged: { idle: 'Idle_Loop', combat: 'Pistol_Idle_Loop', run: 'Jog_Fwd_Loop', attacks: ['Pistol_Shoot'], special: 'Pistol_Shoot', cast: 'OverhandThrow', channel: 'Pistol_Aim_Neutral', shoot: 'Pistol_Shoot' },
  caster: { idle: 'Idle_Loop', combat: 'Spell_Simple_Idle_Loop', run: 'Jog_Fwd_Loop', attacks: ['Spell_Simple_Shoot'], special: 'Spell_Simple_Enter', cast: 'Spell_Simple_Shoot', channel: 'Spell_Simple_Idle_Loop', shoot: 'Spell_Simple_Shoot' },
  unarmed: { idle: 'Idle_Loop', combat: 'Idle_Loop', run: 'Jog_Fwd_Loop', attacks: ['Punch_Jab', 'Punch_Cross'], special: 'Punch_Cross', cast: 'OverhandThrow', channel: 'Idle_Loop', shoot: 'OverhandThrow' },
};

/** The rig is in metres (about 1.8 tall); the game's heroes stand about 1.25 tiles tall. */
/** Heroes are 1.8 m tall (1 tile = 1 m). */

/** How a sculpted figure bends the standard clips. */
export interface Manner {
  /** The clip in this figure's proportions. */
  clip(name: string): THREE.AnimationClip | null;
  bones: Map<string, THREE.Bone>;
  /** Leans from the waist, with the head kept level. */
  stoop: number;
  clips?: Partial<(typeof CLIPS)[Style]>;
  /** Hovers instead of walking. */
  float?: boolean;
}

export function animate(root: THREE.Group, model: THREE.Object3D, style: Style, materials: THREE.MeshStandardMaterial[], held: THREE.Object3D[], size = 1, manner?: Manner): Actor {
  const mixer = new THREE.AnimationMixer(model);
  const set = { ...CLIPS[style], ...manner?.clips };
  const names: Record<string, string> = {
    idle: set.idle,
    combat: set.combat,
    run: set.run,
    channel: set.channel,
    pose: set.idle,
    special: set.special,
    cast: set.cast,
    shoot: set.shoot,
    hit: 'Hit_Chest',
    death: 'Death01',
    dodge: 'Roll',
    cheer: 'Dance_Loop',
    awaken: 'LayToIdle',
    block: 'Sword_Block',
  };
  const actions = new Map<string, THREE.AnimationAction>();
  const action = (n: string): THREE.AnimationAction | null => {
    let a = actions.get(n);
    if (a) return a;
    const c = manner ? manner.clip(n) : clip(`h:${n}`);
    if (!c) return null;
    a = mixer.clipAction(c);
    actions.set(n, a);
    return a;
  };
  let current: THREE.AnimationAction | null = null;
  let currentLoop = '';
  let busyUntil = 0;
  let time = 0;
  let attackIndex = 0;
  /** The jog clip is slower than KayKit's run: speed it up a little (runAt works from metres per second instead). */
  let runBoost = 1.2;
  const overlay = new Overlay(mixer);
  let moving = false;
  /** The full-body swing being played, so it can move to the arms if the legs start running. */
  let swing: { clip: THREE.AnimationClip; speed: number; start: number } | null = null;
  const fadeTo = (next: THREE.AnimationAction, fade: number) => {
    if (current === next) return;
    next.reset().play();
    if (current) next.crossFadeFrom(current, fade, false);
    current = next;
  };
  const actor: Actor = {
    root,
    materials,
    held,
    height: 1.8 * 1 * size,
    style,
    base: 'Knight',
    loop(name, speed = 1) {
      if (time < busyUntil) return;
      const n = names[name]!;
      const a = action(n) ?? action(names.idle!);
      if (!a) return;
      a.setEffectiveTimeScale(name === 'run' ? speed * runBoost : speed);
      if (currentLoop === n && current === a) return;
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = false;
      currentLoop = n;
      fadeTo(a, 0.2);
    },
    once(name, opts = {}) {
      let n = names[name] ?? name;
      if (name === 'attack') n = set.attacks[attackIndex++ % set.attacks.length]!;
      const a = action(n);
      if (!a) return 0;
      const length = a.getClip().duration;
      // These clips are longer than KayKit's: play attacks a bit faster.
      const base = name === 'attack' || name === 'shoot' || name === 'cast' ? 1.35 : 1;
      const speed = opts.duration ? length / opts.duration : (opts.speed ?? 1) * base;
      if (moving && !opts.hold && UPPER_OK.has(name)) {
        overlay.play(a.getClip(), speed);
        return length / speed;
      }
      swing = !opts.hold && UPPER_OK.has(name) ? { clip: a.getClip(), speed, start: time } : null;
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = !!opts.hold;
      a.setEffectiveTimeScale(speed);
      currentLoop = '';
      if (current === a) a.reset().play();
      else fadeTo(a, 0.1);
      busyUntil = opts.hold ? Infinity : time + (length / speed) * 0.9;
      return length / speed;
    },
    busy() {
      return time < busyUntil || overlay.active;
    },
    runAt(mps, size2 = 1) {
      // The jog covers about 5.2 m a second: match it, so the feet grip the floor.
      runBoost = 1;
      actor.loop('run', Math.sign(mps || 1) * Math.max(0.6, Math.min(2.2, Math.abs(mps) / (5.2 * size * size2))));
    },
    setMoving(on) {
      if (on && !moving && swing && time < busyUntil) {
        // Started running mid-swing: the arms finish it, the legs go.
        overlay.play(swing.clip, swing.speed, Math.min(swing.clip.duration * 0.95, (time - swing.start) * swing.speed));
        busyUntil = 0;
        swing = null;
      }
      moving = on;
    },
    update(dt) {
      time += dt;
      // Undo last frame's own bends before the clips write theirs.
      for (const b of bends) b.bone.quaternion.copy(b.before);
      overlay.update(dt);
      mixer.update(dt);
      lean += (leanTo - lean) * (1 - Math.exp(-dt * 12));
      for (const b of bends) {
        b.before.copy(b.bone.quaternion);
        const dead = busyUntil === Infinity ? 0 : 1;
        b.bone.quaternion.multiply(turn.setFromEuler(euler.set(b.stoop * dead, b.lean * lean * dead, 0)));
      }
      if (manner?.float) model.position.y = 0.16 + Math.sin(time * 2.1) * 0.07;
    },
    turnLegs(angle) {
      leanTo = angle;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
  // Bends on top of the clips: a stoop, and hips that turn towards where the feet are going.
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  let lean = 0;
  let leanTo = 0;
  const bends: { bone: THREE.Bone; before: THREE.Quaternion; stoop: number; lean: number }[] = [];
  const bend = (name: string, stoop: number, twist: number) => {
    const bone = manner?.bones.get(name);
    if (bone) bends.push({ bone, before: bone.quaternion.clone(), stoop, lean: twist });
  };
  if (manner) {
    const s = manner.stoop;
    bend('pelvis', 0, 1);
    bend('spine_01', s * 0.5, -0.35);
    bend('spine_02', s * 0.5, -0.35);
    bend('spine_03', 0, -0.3);
    bend('Head', -s * 0.8, 0);
  }
  actor.loop('idle');
  return actor;
}
