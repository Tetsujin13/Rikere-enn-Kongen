// Animated KayKit characters (CC0) for heroes and monsters. Five adventurers
// and four skeletons share one rig and one set of clips, so any of them can
// run, swing, shoot, cast, flinch, dodge and fall. Classes and monster kinds
// are told apart by gear, size and colour.

import { mergeSkinned } from './mergeSkinned';
import * as THREE from 'three';
import type { ClassId, MonsterId } from '../core/types';
import { clip, clonePiece } from './assets';
import { graphics } from './post';
import { createHumanHero, createHumanMonster } from './humans';
import { Overlay, UPPER_OK } from './overlay';
import { createCastHero, createMob } from './cast/cast';
import type { FigureLight } from './cast/sculpt';
import type { MobId } from '../core/mobs';

export type Base = 'Knight' | 'Barbarian' | 'Mage' | 'Rogue' | 'Rogue_Hooded' | 'Skeleton_Warrior' | 'Skeleton_Mage' | 'Skeleton_Rogue' | 'Skeleton_Minion';
/** How the character fights, which picks its clips. */
export type Style = 'twohand' | 'onehand' | 'dual' | 'ranged' | 'caster' | 'unarmed';

/** Colour change: `hue` turns clothes (not skin) around the colour wheel; `mul` tints everything. */
interface Recolor {
  hue?: number;
  sat?: number;
  val?: number;
  mul?: [number, number, number];
  glow?: number;
}

interface Look {
  base: Base;
  style: Style;
  /** Gear and clothing to show; the rest of the base's gear is hidden. */
  show: string[];
  /** Loose gear from gear.glb: [piece, bone]. */
  attach?: [string, 'handslot.r' | 'handslot.l'][];
  scale?: number;
  color?: Recolor;
}

const HERO_LOOKS: Record<ClassId, Look> = {
  warrior: { base: 'Barbarian', style: 'twohand', show: ['2H_Axe', 'Barbarian_Hat', 'Barbarian_Cape'] },
  paladin: { base: 'Knight', style: 'onehand', show: ['1H_Sword', 'Badge_Shield', 'Knight_Helmet', 'Knight_Cape'], color: { hue: 0.12, sat: 0.9, val: 1.15 } },
  deathknight: { base: 'Knight', style: 'twohand', show: ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'], color: { hue: 0.55, sat: 0.55, val: 0.6, glow: 0.15 } },
  shaman: { base: 'Barbarian', style: 'onehand', show: ['1H_Axe', 'Barbarian_Round_Shield', 'Barbarian_Cape'], color: { hue: 0.5, sat: 1.1, val: 1 } },
  hunter: { base: 'Rogue_Hooded', style: 'ranged', show: ['2H_Crossbow', 'Rogue_Cape'] },
  rogue: { base: 'Rogue', style: 'dual', show: ['Knife', 'Knife_Offhand', 'Rogue_Cape'], color: { sat: 0.4, val: 0.55 } },
  druid: { base: 'Mage', style: 'caster', show: ['2H_Staff', 'Mage_Cape'], color: { hue: 0.38, sat: 0.9, val: 0.9 } },
  priest: { base: 'Mage', style: 'caster', show: ['1H_Wand', 'Mage_Cape'], color: { sat: 0.15, val: 1.45 } },
  mage: { base: 'Mage', style: 'caster', show: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'] },
  warlock: { base: 'Mage', style: 'caster', show: ['Spellbook_open', 'Mage_Hat', 'Mage_Cape'], color: { hue: -0.12, sat: 1.1, val: 0.55, glow: 0.1 } },
};

/** Monsters with a KayKit body. The rest (beetle, mimic) keep their own shapes. */
const MONSTER_LOOKS: Partial<Record<MonsterId, Look>> = {
  snotling: { base: 'Skeleton_Minion', style: 'unarmed', show: ['Skeleton_Minion_Cloak'], scale: 0.62, color: { mul: [0.55, 1.05, 0.45] } },
  skeleton_archer: { base: 'Skeleton_Rogue', style: 'ranged', show: ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'], attach: [['Skeleton_Crossbow', 'handslot.r']], scale: 0.92 },
  shaman: { base: 'Skeleton_Mage', style: 'caster', show: ['Skeleton_Mage_Hat'], attach: [['Skeleton_Staff', 'handslot.r']], scale: 0.9, color: { hue: 0.4, sat: 1.2 } },
  troll: { base: 'Barbarian', style: 'twohand', show: ['2H_Axe'], scale: 1.4, color: { mul: [0.62, 0.85, 0.55] } },
  shield_guard: { base: 'Skeleton_Warrior', style: 'onehand', show: ['Skeleton_Warrior_Helmet', 'Skeleton_Warrior_Cloak'], attach: [['Skeleton_Blade', 'handslot.r'], ['Skeleton_Shield_Large_A', 'handslot.l']], scale: 1.0 },
  fire_imp: { base: 'Skeleton_Minion', style: 'caster', show: [], scale: 0.6, color: { mul: [1.25, 0.5, 0.3], glow: 0.35 } },
  troll_chieftain: { base: 'Barbarian', style: 'twohand', show: ['2H_Axe', 'Barbarian_Hat', 'Barbarian_Cape'], scale: 1.9, color: { mul: [0.6, 0.85, 0.5] } },
  snot_king: { base: 'Skeleton_Minion', style: 'caster', show: ['Skeleton_Minion_Cloak'], attach: [['Skeleton_Staff', 'handslot.r']], scale: 1.6, color: { mul: [0.5, 1.1, 0.4], glow: 0.1 } },
  fire_witch: { base: 'Skeleton_Mage', style: 'caster', show: ['Skeleton_Mage_Hat'], attach: [['Skeleton_Staff', 'handslot.r']], scale: 1.45, color: { mul: [1.2, 0.55, 0.4], glow: 0.25 } },
};

const CLIPS: Record<Style, { idle: string; combat: string; run: string; attacks: string[]; special: string; cast: string; channel: string }> = {
  twohand: { idle: 'Idle', combat: '2H_Melee_Idle', run: 'Running_A', attacks: ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Stab'], special: '2H_Melee_Attack_Spin', cast: 'Spellcast_Raise', channel: '2H_Melee_Attack_Spinning' },
  onehand: { idle: 'Idle', combat: 'Idle', run: 'Running_A', attacks: ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal'], special: '1H_Melee_Attack_Stab', cast: 'Spellcast_Raise', channel: 'Blocking' },
  dual: { idle: 'Idle', combat: 'Idle', run: 'Running_B', attacks: ['Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab'], special: 'Dualwield_Melee_Attack_Stab', cast: 'Throw', channel: 'Spellcasting' },
  ranged: { idle: 'Idle', combat: '2H_Ranged_Aiming', run: 'Running_A', attacks: ['2H_Ranged_Shoot'], special: '2H_Ranged_Shoot', cast: 'Throw', channel: '2H_Ranged_Aiming' },
  caster: { idle: 'Idle', combat: 'Idle', run: 'Running_B', attacks: ['Spellcast_Shoot'], special: 'Spellcast_Raise', cast: 'Spellcast_Shoot', channel: 'Spellcasting' },
  unarmed: { idle: 'Unarmed_Idle', combat: 'Unarmed_Idle', run: 'Running_A', attacks: ['Unarmed_Melee_Attack_Punch_A', 'Unarmed_Melee_Attack_Kick'], special: 'Unarmed_Melee_Attack_Kick', cast: 'Throw', channel: 'Spellcasting' },
};

/** Character model height in KayKit units; the game's characters are half size. */
const SCALE = 0.5;
const BODY_PARTS = /Arm|Body|Head|Leg|Eyes|Jaw|Skull/;

// ------------------------------------------------------------------ colour

/** A copy of a material with the look's colours. Each actor gets its own, so hit flashes stay its own. */
function recolored(src: THREE.MeshStandardMaterial, c: Recolor | undefined): THREE.MeshStandardMaterial {
  const m = src.clone();
  m.userData.baseEmissive = 0x000000;
  m.userData.baseEmissiveIntensity = 1;
  if (!c) return m;
  if (c.mul) m.color.setRGB(c.mul[0], c.mul[1], c.mul[2]);
  if (c.glow) {
    const glow = c.mul ? new THREE.Color(...c.mul) : new THREE.Color(1, 0.6, 0.3);
    m.emissive = glow;
    m.emissiveMap = m.map;
    m.emissiveIntensity = c.glow;
    m.userData.baseEmissive = glow.getHex();
    m.userData.baseEmissiveIntensity = c.glow;
  }
  if (c.hue !== undefined || c.sat !== undefined || c.val !== undefined) {
    const hue = c.hue ?? 0;
    const sat = c.sat ?? 1;
    const val = c.val ?? 1;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uHue = { value: hue };
      shader.uniforms.uSat = { value: sat };
      shader.uniforms.uVal = { value: val };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uHue; uniform float uSat; uniform float uVal;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1.0e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
vec3 hsv2rgb(vec3 c){ vec4 K=vec4(1.,2./3.,1./3.,3.); vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www); return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y); }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{
  vec3 hsv = rgb2hsv(diffuseColor.rgb);
  // Leave skin (red-orange hues, not too saturated) and greys alone; turn the clothes.
  float dh = abs(fract(hsv.x - 0.05 + 0.5) - 0.5);
  float skin = (1.0 - smoothstep(0.06, 0.12, dh)) * (1.0 - smoothstep(0.55, 0.75, hsv.y));
  float cloth = smoothstep(0.12, 0.3, hsv.y) * (1.0 - skin);
  vec3 turned = hsv2rgb(vec3(fract(hsv.x + uHue), clamp(hsv.y * uSat, 0.0, 1.0), clamp(hsv.z * uVal, 0.0, 1.0)));
  diffuseColor.rgb = mix(diffuseColor.rgb, turned, cloth);
}`,
        );
    };
    m.customProgramCacheKey = () => `recolor:${hue}:${sat}:${val}`;
  }
  return m;
}

// ------------------------------------------------------------------ actor

export interface Actor {
  root: THREE.Group;
  /** Materials of this actor only: safe to flash. */
  materials: THREE.MeshStandardMaterial[];
  /** What it holds in its hands (for weapon glow). */
  held: THREE.Object3D[];
  height: number;
  style: Style;
  base: Base;
  /** Loop clip for standing, running, casting. */
  loop(name: 'idle' | 'combat' | 'run' | 'channel' | 'pose', speed?: number): void;
  /** One-shot clip; holds the last frame if `hold`. Returns its length in seconds. */
  once(name: 'attack' | 'special' | 'cast' | 'shoot' | 'hit' | 'death' | 'dodge' | 'cheer' | 'awaken' | 'block', opts?: { speed?: number; hold?: boolean; duration?: number }): number;
  /** True while a one-shot is playing. */
  busy(): boolean;
  /** The running loop at a real speed in metres per second (negative: backwards), so the feet don't slide. */
  runAt(mps: number, size?: number): void;
  /** Running? Then attacks play on the upper body while the legs keep going. */
  setMoving(on: boolean): void;
  /** Turns the hips towards the way the feet go (radians) while the chest keeps facing ahead. */
  turnLegs?(angle: number): void;
  /** Light of the place on a sculpted figure. */
  light?: FigureLight;
  update(dt: number): void;
  dispose(): void;
}

/** Gear pieces that are weapons (not shields, hats or capes). */
const WEAPON_PART = /(1H_|2H_|Knife|Staff|Wand|Spellbook|Crossbow|Sword|Axe|Dagger)/i;

function makeActor(look: Look): Actor | null {
  const model = clonePiece(look.base);
  if (!model) return null;
  const root = new THREE.Group();
  const inner = new THREE.Group();
  const scale = SCALE * (look.scale ?? 1);
  inner.scale.setScalar(scale);
  inner.add(model);
  root.add(inner);

  let materials: THREE.MeshStandardMaterial[] = [];
  const bones = new Map<string, THREE.Object3D>();
  const held: THREE.Object3D[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o);
    if (!(o instanceof THREE.Mesh)) return;
    const gear = !BODY_PARTS.test(o.name);
    if (gear && !look.show.includes(o.name)) {
      o.visible = false;
      return;
    }
    o.castShadow = graphics.quality === 'high';
    o.receiveShadow = false;
    const mat = recolored(o.material as THREE.MeshStandardMaterial, look.color);
    o.material = mat;
    materials.push(mat);
    // Weapons the character holds (glow when forged).
    if (gear && WEAPON_PART.test(o.name)) held.push(o);
  });
  for (const [piece, bone] of look.attach ?? []) {
    const g = clonePiece(piece);
    const b = bones.get(bone.replace('.', ''));
    if (!g || !b) continue;
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        const mat = recolored(o.material as THREE.MeshStandardMaterial, look.color);
        o.material = mat;
        materials.push(mat);
      }
    });
    b.add(g);
    if (bone === 'handslot.r' || !/shield/i.test(piece)) held.push(g);
  }

  const gone = mergeSkinned(model, `${look.base}|${look.show.join()}`, (m) => held.includes(m));
  materials = materials.filter((m) => !gone.has(m));

  const mixer = new THREE.AnimationMixer(model);
  // Less of a big-headed toy: KayKit heads are drawn smaller (re-applied after each animation step).
  const headBone = bones.get('head') ?? bones.get('Head');
  const headScale = look.base.startsWith('Skeleton') ? 0.74 : 0.8;
  const set = CLIPS[look.style];
  const skeleton = look.base.startsWith('Skeleton');
  const names: Record<string, string> = {
    idle: set.idle,
    combat: skeleton && look.style !== 'ranged' ? 'Idle_Combat' : set.combat,
    run: skeleton && look.base === 'Skeleton_Minion' ? 'Running_C' : set.run,
    channel: set.channel,
    pose: 'Skeleton_Inactive_Standing_Pose',
    special: set.special,
    cast: set.cast,
    shoot: set.attacks[0]!,
    hit: 'Hit_A',
    death: skeleton ? 'Death_C_Skeletons' : 'Death_A',
    dodge: 'Dodge_Forward',
    cheer: 'Cheer',
    awaken: 'Skeletons_Awaken_Standing',
    block: 'Block_Hit',
  };
  const actions = new Map<string, THREE.AnimationAction>();
  const action = (clipName: string): THREE.AnimationAction | null => {
    let a = actions.get(clipName);
    if (a) return a;
    const c = clip(clipName);
    if (!c) return null;
    a = mixer.clipAction(c);
    actions.set(clipName, a);
    return a;
  };
  let current: THREE.AnimationAction | null = null;
  let currentLoop = '';
  let busyUntil = 0;
  let time = 0;
  let attackIndex = 0;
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
    height: (skeleton ? 2.4 : 2.45) * scale,
    style: look.style,
    base: look.base,
    loop(name, speed = 1) {
      if (time < busyUntil) return;
      const clipName = names[name]!;
      const a = action(clipName) ?? action(names.idle!);
      if (!a) return;
      a.setEffectiveTimeScale(speed);
      if (currentLoop === clipName && current === a) return;
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.clampWhenFinished = false;
      currentLoop = clipName;
      fadeTo(a, 0.18);
    },
    once(name, opts = {}) {
      let clipName = names[name] ?? name;
      if (name === 'attack') {
        clipName = set.attacks[attackIndex++ % set.attacks.length]!;
      }
      const a = action(clipName);
      if (!a) return 0;
      const length = a.getClip().duration;
      const speed = opts.duration ? length / opts.duration : (opts.speed ?? 1);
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
      else fadeTo(a, 0.08);
      busyUntil = opts.hold ? Infinity : time + (length / speed) * 0.92;
      return length / speed;
    },
    busy() {
      return time < busyUntil || overlay.active;
    },
    runAt(mps, size = 1) {
      actor.loop('run', Math.sign(mps || 1) * Math.max(0.7, Math.min(2.3, Math.abs(mps) / (7.4 * scale * size))));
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
      overlay.update(dt);
      mixer.update(dt);
      headBone?.scale.setScalar(headScale);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    },
  };
  actor.loop('idle');
  return actor;
}

export function createHeroActor(classId: ClassId): Actor | null {
  // Grown-up heroes when their models are in; KayKit adventurers otherwise.
  return createCastHero(classId) ?? createHumanHero(classId) ?? makeActor(HERO_LOOKS[classId]);
}

export function createMonsterActor(type: MonsterId, skin?: MobId): Actor | null {
  const mob = skin ? createMob(skin) : null;
  if (mob) return mob;
  const human = createHumanMonster(type);
  if (human) return human;
  const look = MONSTER_LOOKS[type];
  return look ? makeActor(look) : null;
}

/** Releases a "hold" (after death) so the actor can play again (respawn). */
export function wake(actor: Actor): void {
  actor.once('hit', { speed: 3 });
  actor.loop('idle');
}
