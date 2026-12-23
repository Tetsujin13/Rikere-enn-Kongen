// Attacks on the move: the arms and chest play the swing or the spell while the
// legs keep running, as in World of Warcraft. The clip is copied without its
// leg tracks and mixed over the running loop with a high weight.

import * as THREE from 'three';

/** Bones that belong to the legs (or carry the whole body): never part of the overlay. */
const LOWER = /^(root|rig|armature|pelvis|hips|scene|mannequin|thigh|calf|shin|upperleg|lowerleg|foot|ball|toe|knee|heel|control|ik_)/i;

const cache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();

function upperClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  let c = cache.get(clip);
  if (!c) {
    c = new THREE.AnimationClip(`${clip.name}:upper`, clip.duration, clip.tracks.filter((t) => !LOWER.test(t.name)));
    cache.set(clip, c);
  }
  return c;
}

const IN = 0.07;
const OUT = 0.16;
/** How much of the pose comes from the overlay at full strength. */
const FULL = 0.965;

export class Overlay {
  private action: THREE.AnimationAction | null = null;
  private left = 0;
  private fade = 0;

  constructor(private mixer: THREE.AnimationMixer) {}

  get active(): boolean {
    return this.left > 0;
  }

  play(clip: THREE.AnimationClip, speed: number, from = 0): void {
    const next = this.mixer.clipAction(upperClip(clip));
    if (this.action && this.action !== next) this.action.stop();
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.setEffectiveTimeScale(speed);
    next.time = from;
    next.play();
    this.action = next;
    this.left = Math.max(0.05, (clip.duration - from) / speed);
    this.apply();
  }

  stop(): void {
    this.left = Math.min(this.left, OUT);
  }

  update(dt: number): void {
    if (!this.action) return;
    this.left -= dt;
    this.fade = this.left > OUT ? Math.min(1, this.fade + dt / IN) : Math.max(0, this.left / OUT);
    if (this.left <= 0) {
      this.action.stop();
      this.action = null;
      this.fade = 0;
      return;
    }
    this.apply();
  }

  private apply(): void {
    // Mixer weights are relative: w / (w + 1) of the pose comes from this clip.
    const f = this.fade * FULL;
    this.action?.setEffectiveWeight(Math.max(0.0001, f / (1 - f)));
  }
}

/** Clips that can play on the upper body alone. */
export const UPPER_OK = new Set(['attack', 'special', 'cast', 'shoot', 'hit', 'block']);
