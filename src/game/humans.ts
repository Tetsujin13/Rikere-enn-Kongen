// Grown-up heroes: Quaternius Universal Base Characters dressed in the
// Modular Character Outfits (ranger, peasant), with hair, real weapons and
// the Universal Animation Library (all CC0). Every class gets its own body,
// outfit, colours and weapons; one shared rig runs all the clips.

import * as THREE from 'three';
import type { ClassId, MonsterId } from '../core/types';
import { clip, clonePiece, hasHeroModels } from './assets';
import type { Actor, Style } from './actors';
import { graphics } from './post';
import { Overlay, UPPER_OK } from './overlay';

type Body = 'Male' | 'Female';
type Outfit = 'Ranger' | 'Peasant';

interface Grip {
  piece: string;
  hand: 'hand_r' | 'hand_l';
  /** Rotation (radians, XYZ) and offset in the hand bone's space, and size. */
  rot?: [number, number, number];
  pos?: [number, number, number];
  scale?: number;
}

interface HumanLook {
  body: Body;
  outfit: Outfit;
  /** Parts of the outfit to leave off (by mesh name ending: 'Head_Hood', 'Acc_Pauldron' …). */
  without?: string[];
  hair: string[];
  style: Style;
  /** Clothes tint (multiplies the outfit texture) and how strongly it's applied. */
  cloth: number;
  clothMix?: number;
  /** Hair colour. */
  hairColor?: number;
  /** Skin: 'light' leaves the texture, other values tint it a little darker. */
  skin?: number;
  grips: Grip[];
  /** Glowing eyes/clothes for the dark classes. */
  glow?: number;
}

// Grips are tuned for the Unreal-style hand bones of the Quaternius rig.
const SWORD_R: Omit<Grip, 'piece'> = { hand: 'hand_r', rot: [Math.PI, 0, 0], pos: [0, 0.02, 0.0] };
const SHIELD_L: Omit<Grip, 'piece'> = { hand: 'hand_l', rot: [0, Math.PI / 2, -Math.PI / 2], pos: [0, -0.06, 0.04] };

const LOOKS: Record<ClassId, HumanLook> = {
  warrior: { body: 'Male', outfit: 'Ranger', without: ['Head_Hood'], hair: ['Hair_Buzzed', 'Hair_Beard', 'Eyebrows_Regular'], hairColor: 0x3a2414, style: 'twohand', cloth: 0x9a4a38, clothMix: 0.55, grips: [{ piece: 'Axe_Double_Bronze', ...SWORD_R, scale: 1.1 }] },
  paladin: { body: 'Male', outfit: 'Ranger', without: ['Head_Hood'], hair: ['Hair_SimpleParted', 'Eyebrows_Regular'], hairColor: 0xb89660, style: 'onehand', cloth: 0xe8dcc0, clothMix: 0.7, grips: [{ piece: 'Hammer_Medium_Bronze', ...SWORD_R }, { piece: 'kk_shield_badge_color', ...SHIELD_L, scale: 0.8 }] },
  deathknight: { body: 'Male', outfit: 'Ranger', hair: ['Eyebrows_Regular'], style: 'twohand', cloth: 0x3c4a5c, clothMix: 0.85, skin: 0x9fb4c8, glow: 0.15, grips: [{ piece: 'kk_sword_2handed_color', ...SWORD_R, scale: 0.85 }] },
  shaman: { body: 'Male', outfit: 'Peasant', hair: ['Hair_Long', 'Hair_Beard', 'Eyebrows_Regular'], hairColor: 0x2a1c12, style: 'onehand', cloth: 0x3f6f9a, clothMix: 0.6, skin: 0xc8946a, grips: [{ piece: 'Axe_Bronze', ...SWORD_R }, { piece: 'kk_shield_round_color', ...SHIELD_L, scale: 0.8 }] },
  hunter: { body: 'Female', outfit: 'Ranger', hair: ['Hair_Long', 'Eyebrows_Female'], hairColor: 0x7a4a24, style: 'ranged', cloth: 0x5b7a3a, clothMix: 0.55, grips: [{ piece: 'kk_crossbow_2handed', hand: 'hand_r', rot: [Math.PI / 2, 0, Math.PI / 2], pos: [0, 0.02, 0], scale: 0.8 }] },
  rogue: { body: 'Female', outfit: 'Ranger', hair: ['Hair_BuzzedFemale', 'Eyebrows_Female'], style: 'dual', cloth: 0x2c2a30, clothMix: 0.8, grips: [{ piece: 'Dagger_Bronze', ...SWORD_R }, { piece: 'Dagger_Bronze', hand: 'hand_l', rot: [Math.PI, 0, 0], pos: [0, 0.02, 0] }] },
  druid: { body: 'Female', outfit: 'Peasant', hair: ['Hair_Long', 'Eyebrows_Female'], hairColor: 0x9a5a2a, style: 'caster', cloth: 0x4f7a40, clothMix: 0.6, grips: [{ piece: 'kk_staff', ...SWORD_R, scale: 0.8 }] },
  priest: { body: 'Female', outfit: 'Peasant', hair: ['Hair_Buns', 'Eyebrows_Female'], hairColor: 0xe0c890, style: 'caster', cloth: 0xf0ead8, clothMix: 0.75, grips: [{ piece: 'kk_wand', ...SWORD_R, scale: 0.9 }] },
  mage: { body: 'Male', outfit: 'Peasant', hair: ['Hair_SimpleParted', 'Hair_Beard', 'Eyebrows_Regular'], hairColor: 0x8a8a8a, style: 'caster', cloth: 0x3a4ea0, clothMix: 0.7, grips: [{ piece: 'kk_staff', ...SWORD_R, scale: 0.8 }] },
  warlock: { body: 'Female', outfit: 'Ranger', hair: ['Eyebrows_Female'], style: 'caster', cloth: 0x5a2a5a, clothMix: 0.8, glow: 0.12, grips: [{ piece: 'kk_spellbook_open', hand: 'hand_l', rot: [0, 0, Math.PI / 2], pos: [0, 0.05, 0.05], scale: 0.7 }] },
};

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
const SCALE = 1.0;

/**
 * Dyes cloth: takes the brightness of the texture and colours it, so a green
 * ranger coat can become a crimson tabard or a white robe. Metal (bright,
 * grey) bits keep more of their own colour.
 */
function dyed(src: THREE.MeshStandardMaterial, color: THREE.Color, amount: number, glow = 0): THREE.MeshStandardMaterial {
  const m = tinted(src, new THREE.Color(1, 1, 1), 0, 0);
  if (glow > 0) {
    m.emissive = color.clone();
    m.emissiveIntensity = glow;
    m.userData.baseEmissive = color.getHex();
    m.userData.baseEmissiveIntensity = glow;
  }
  const c = [color.r, color.g, color.b];
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDye = { value: new THREE.Vector3(c[0], c[1], c[2]) };
    shader.uniforms.uAmount = { value: amount };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uDye; uniform float uAmount;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  vec3 d = uDye * (0.35 + lum * 1.9);
  // Leather straps and metal (low saturation) keep more of their own colour.
  float k = uAmount * smoothstep(0.02, 0.12, sat);
  diffuseColor.rgb = mix(diffuseColor.rgb, d, k);
}`,
      );
  };
  m.customProgramCacheKey = () => `dye:${color.getHex()}:${amount}`;
  return m;
}

function tinted(src: THREE.MeshStandardMaterial, color: THREE.Color, mix: number, glow = 0): THREE.MeshStandardMaterial {
  const m = src.clone();
  m.color = new THREE.Color(1, 1, 1).lerp(color, mix);
  m.userData.baseEmissive = 0x000000;
  m.userData.baseEmissiveIntensity = 1;
  if (glow > 0) {
    m.emissive = color.clone();
    m.emissiveIntensity = glow;
    m.userData.baseEmissive = color.getHex();
    m.userData.baseEmissiveIntensity = glow;
  }
  return m;
}

/**
 * Hides everything of a skinned body that isn't head or neck: the clothes
 * underneath have their own skin where it shows, and the body would poke
 * through them.
 */
function headOnly(mat: THREE.MeshStandardMaterial, skeleton: THREE.Skeleton): void {
  const keep = skeleton.bones.map((b) => (b.name === 'Head' || b.name === 'neck_01' ? 1 : 0));
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prev.call(mat, shader, r);
    shader.uniforms.uKeep = { value: keep };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uKeep[${keep.length}];\nvarying float vKeep;`)
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
vKeep = skinWeight.x * uKeep[int(skinIndex.x)] + skinWeight.y * uKeep[int(skinIndex.y)] + skinWeight.z * uKeep[int(skinIndex.z)] + skinWeight.w * uKeep[int(skinIndex.w)];`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKeep;').replace('void main() {', 'void main() {\n  if (vKeep < 0.5) discard;');
  };
  mat.customProgramCacheKey = () => `headonly:${keep.length}`;
}

/** Binds a skinned mesh from another file to the body's bones (same rig, same names). */
function rebind(mesh: THREE.SkinnedMesh, bones: Map<string, THREE.Bone>): void {
  const list = mesh.skeleton.bones.map((b) => bones.get(b.name) ?? b);
  mesh.bind(new THREE.Skeleton(list, mesh.skeleton.boneInverses), mesh.bindMatrix);
  mesh.frustumCulled = false;
}

/** Big green trolls: the grown-up body, green skin, rough clothes, a huge weapon. */
const MONSTER_LOOKS: Partial<Record<MonsterId, HumanLook & { size: number }>> = {
  troll: { size: 1.35, body: 'Male', outfit: 'Peasant', hair: ['Hair_Long', 'Hair_Beard', 'Eyebrows_Regular'], hairColor: 0x1c2410, style: 'twohand', cloth: 0x5a4632, clothMix: 0.75, skin: 0x6f9a4a, grips: [{ piece: 'Hammer_Large_Bronze', ...SWORD_R, scale: 1.2 }] },
  troll_chieftain: { size: 1.75, body: 'Male', outfit: 'Ranger', without: ['Head_Hood'], hair: ['Hair_Buzzed', 'Hair_Beard', 'Eyebrows_Regular'], hairColor: 0x1c2410, style: 'twohand', cloth: 0x7a2a1a, clothMix: 0.7, skin: 0x5f8a3e, grips: [{ piece: 'Axe_Double_Bronze', ...SWORD_R, scale: 1.3 }] },
};

export function createHumanHero(classId: ClassId): Actor | null {
  return createHuman(LOOKS[classId], 1);
}

export function createHumanMonster(type: MonsterId): Actor | null {
  const look = MONSTER_LOOKS[type];
  return look ? createHuman(look, look.size) : null;
}

function createHuman(look: HumanLook, size: number): Actor | null {
  if (!hasHeroModels()) return null;
  const body = clonePiece(`Body_${look.body}`);
  if (!body) return null;
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(SCALE * size);
  inner.add(body);
  root.add(inner);

  const bones = new Map<string, THREE.Bone>();
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
  });
  const materials: THREE.MeshStandardMaterial[] = [];
  const cloth = new THREE.Color(look.cloth);
  const shadows = graphics.quality === 'high';

  // The body: only the head shows (the outfit brings its own arms, legs and hands).
  body.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    const isSkin = /Superhero|Regular/i.test(m.name);
    const mat = isSkin && look.skin ? tinted(m, new THREE.Color(look.skin), 0.5, look.glow ? look.glow * 0.3 : 0) : tinted(m, new THREE.Color(1, 1, 1), 0);
    if (isSkin) headOnly(mat, o.skeleton);
    o.material = mat;
    o.castShadow = shadows;
    o.frustumCulled = false;
    materials.push(mat);
  });

  // Outfit and hair: skinned to the same rig.
  const dress = (piece: string, paint: (m: THREE.MeshStandardMaterial, meshName: string) => THREE.MeshStandardMaterial, keep: (name: string) => boolean = () => true) => {
    const part = clonePiece(piece);
    if (!part) return;
    const meshes: THREE.SkinnedMesh[] = [];
    part.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) meshes.push(o);
    });
    for (const mesh of meshes) {
      if (!keep(mesh.name)) continue;
      rebind(mesh, bones);
      const mat = paint(mesh.material as THREE.MeshStandardMaterial, mesh.name);
      mesh.material = mat;
      mesh.castShadow = shadows;
      materials.push(mat);
      body.add(mesh);
    }
  };
  const without = look.without ?? [];
  dress(
    `Outfit_${look.body}_${look.outfit}`,
    (m) => (/Regular/i.test(m.name) ? tinted(m, new THREE.Color(look.skin ?? 0xffffff), look.skin ? 0.5 : 0) : dyed(m, cloth, look.clothMix ?? 0.6, look.glow ?? 0)),
    (name) => !without.some((w) => name.includes(w)),
  );
  for (const h of look.hair) dress(h, (m) => tinted(m, new THREE.Color(look.hairColor ?? 0x2a1a10), look.hairColor ? 0.85 : 0.6));

  // Weapons in hand.
  const held: THREE.Object3D[] = [];
  for (const g of look.grips) {
    const w = clonePiece(g.piece);
    const bone = bones.get(g.hand);
    if (!w || !bone) continue;
    w.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mat = tinted(o.material as THREE.MeshStandardMaterial, new THREE.Color(1, 1, 1), 0);
        o.material = mat;
        o.castShadow = shadows;
        materials.push(mat);
      }
    });
    // Bones carry the body's scale; the weapon is in metres like the rig.
    const holder = new THREE.Group();
    const test = (window as unknown as { __REK_GRIP__?: [number, number, number] }).__REK_GRIP__;
    holder.rotation.set(...(test ?? g.rot ?? [0, 0, 0]));
    holder.position.set(...(g.pos ?? [0, 0, 0]));
    holder.scale.setScalar(g.scale ?? 1);
    holder.add(w);
    bone.add(holder);
    held.push(w);
  }

  return animate(root, body, look.style, materials, held, size);
}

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
    height: 1.8 * SCALE * size,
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
