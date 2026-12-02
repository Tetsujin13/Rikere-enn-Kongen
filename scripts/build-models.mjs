// Packs the free KayKit models (CC0, Kay Lousberg, www.kaylousberg.com) into
// a few small, compressed files under public/models/:
//   dungeon.glb     walls, floors, pillars, torches, props: one named node each
//   characters.glb  the adventurers and skeletons, without animations
//   anims.glb       the shared rig with the animation clips the game uses
//   gear.glb        loose weapons and shields for the skeletons
//
// Usage: node scripts/build-models.mjs <folder with the cloned KayKit repos>
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, quantize, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const src = process.argv[2];
if (!src) throw new Error('Give the folder with the KayKit repos.');
const out = 'public/models';
mkdirSync(out, { recursive: true });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const DUNGEON = join(src, 'KayKit-Dungeon-Remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf');
const HALLOWEEN = join(src, 'KayKit-Halloween-Bits-1.0/addons/kaykit_halloween_bits/Assets/gltf');
const ADVENTURERS = join(src, 'KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf');
const SKELETONS = join(src, 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons');

const DUNGEON_PIECES = [
  'floor_tile_large', 'floor_tile_large_rocks', 'floor_tile_small', 'floor_tile_small_broken_A', 'floor_tile_small_broken_B', 'floor_tile_small_decorated', 'floor_tile_small_weeds_A', 'floor_tile_small_weeds_B',
  'floor_tile_grate', 'floor_dirt_small_A', 'floor_dirt_small_B',
  'wall_half', 'wall', 'wall_cracked', 'wall_broken', 'wall_shelves', 'wall_window_closed', 'wall_arched', 'wall_doorway', 'wall_corner_small',
  'pillar', 'pillar_decorated', 'column',
  'table_medium', 'table_medium_decorated_A', 'table_medium_broken', 'table_small_decorated_A', 'table_small_decorated_B',
  'torch_mounted', 'torch_lit', 'candle_lit', 'candle_triple',
  'banner_patternA_red', 'banner_shield_red', 'banner_thin_yellow', 'banner_red', 'banner_triple_red', 'banner_patternB_blue',
  'barrel_small', 'barrel_large', 'box_small', 'crates_stacked', 'keg', 'chest', 'chest_gold', 'barrier', 'barrier_column', 'floor_tile_big_spikes',
  'coin', 'coin_stack_small', 'coin_stack_medium', 'coin_stack_large', 'rubble_half', 'sword_shield', 'shelf_small_candles', 'bottle_A_green', 'plate_food_A',
];
const CHARACTERS = [
  [ADVENTURERS, 'Knight'], [ADVENTURERS, 'Barbarian'], [ADVENTURERS, 'Mage'], [ADVENTURERS, 'Rogue'], [ADVENTURERS, 'Rogue_Hooded'],
  [join(SKELETONS, 'Characters/gltf'), 'Skeleton_Warrior'], [join(SKELETONS, 'Characters/gltf'), 'Skeleton_Mage'],
  [join(SKELETONS, 'Characters/gltf'), 'Skeleton_Rogue'], [join(SKELETONS, 'Characters/gltf'), 'Skeleton_Minion'],
];
const GEAR = ['Skeleton_Axe', 'Skeleton_Blade', 'Skeleton_Crossbow', 'Skeleton_Staff', 'Skeleton_Shield_Small_A', 'Skeleton_Shield_Large_A', 'Skeleton_Arrow', 'Skeleton_Quiver'];
const CLIPS = new Set([
  'Idle', 'Unarmed_Idle', '2H_Melee_Idle', 'Idle_Combat', 'Idle_B', 'Running_A', 'Running_B', 'Running_C', 'Walking_A', 'Walking_D_Skeletons',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab',
  '2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Stab',
  'Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice', 'Dualwield_Melee_Attack_Stab',
  '1H_Ranged_Shoot', '1H_Ranged_Aiming', '2H_Ranged_Shoot', '2H_Ranged_Aiming',
  'Spellcast_Shoot', 'Spellcast_Long', 'Spellcasting', 'Spellcast_Raise', 'Spellcast_Summon',
  'Block', 'Blocking', 'Block_Hit', 'Hit_A', 'Hit_B', 'Death_A', 'Death_A_Pose', 'Death_B', 'Death_B_Pose', 'Death_C_Skeletons',
  'Dodge_Forward', 'Cheer', 'Throw', 'Taunt', 'Unarmed_Melee_Attack_Punch_A', 'Unarmed_Melee_Attack_Kick', 'Use_Item', 'Interact', 'Jump_Full_Short',
  'Skeletons_Awaken_Standing', 'Skeletons_Awaken_Floor', 'Spawn_Ground_Skeletons', 'Skeleton_Inactive_Standing_Pose',
]);

/** Removes an animation with its samplers, channels and keyframe data. */
function dropAnimation(a) {
  // Keyframe accessors can be shared between clips; finish() drops the ones nobody uses.
  for (const s of a.listSamplers()) s.dispose();
  for (const c of a.listChannels()) c.dispose();
  a.dispose();
}

/** Merges single-scene files into one document; each file becomes one named node in the scene. */
async function pack(files, opts = {}) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('pieces');
  for (const [file, name] of files) {
    const part = await io.read(file);
    if (opts.dropAnimations) for (const a of part.getRoot().listAnimations()) dropAnimation(a);
    const map = mergeDocuments(doc, part);
    const partScene = part.getRoot().getDefaultScene() ?? part.getRoot().listScenes()[0];
    const copied = map.get(partScene);
    const holder = doc.createNode(name);
    for (const child of copied.listChildren()) holder.addChild(child);
    scene.addChild(holder);
    copied.dispose();
  }
  // One buffer is enough.
  const [first, ...rest] = doc.getRoot().listBuffers();
  for (const b of rest) {
    for (const a of doc.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(first);
    b.dispose();
  }
  return doc;
}

async function finish(doc, name, { animations = false } = {}) {
  // Accessors left behind by dropped animations.
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
  await doc.transform(dedup(), prune({ keepLeaves: true }), ...(animations ? [resample()] : []), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const path = join(out, name);
  await io.write(path, doc);
  console.log(`${name}: ${(statSync(path).size / 1024).toFixed(0)} KB`);
}

// Trees, lanterns, fences and bones for the islands the castle floats on.
const NATURE = [
  'tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_large', 'tree_pine_yellow_medium', 'tree_dead_large', 'tree_dead_medium',
  'lantern_standing', 'post_lantern', 'fence', 'fence_pillar', 'bone_A', 'skull', 'gravestone', 'pumpkin_orange',
];

// 1. Dungeon kit (and the nature bits).
await finish(
  await pack([
    ...DUNGEON_PIECES.map((n) => [join(DUNGEON, n.startsWith('chest') || n === 'floor_tile_big_spikes' || n === 'wall_doorway' ? `${n}.glb` : `${n}.gltf.glb`), n]),
    ...NATURE.map((n) => [join(HALLOWEEN, `${n}.gltf`), n]),
  ]),
  'dungeon.glb',
);

// 2. Characters without their animations.
await finish(await pack(CHARACTERS.map(([dir, n]) => [join(dir, `${n}.glb`), n]), { dropAnimations: true }), 'characters.glb');

// 3. Loose skeleton gear.
await finish(await pack(GEAR.map((n) => [join(SKELETONS, `Assets/gltf/${n}.gltf`), n])), 'gear.glb');

// 4. Animations: the knight's clips plus the skeleton-only ones, on a bare rig.
async function clips(file, skip) {
  const doc = await io.read(file);
  for (const a of doc.getRoot().listAnimations()) if (!CLIPS.has(a.getName()) || skip.has(a.getName())) dropAnimation(a);
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) n.setMesh(null);
  for (const s of doc.getRoot().listSkins()) s.dispose();
  return doc;
}
const adv = await clips(join(ADVENTURERS, 'Knight.glb'), new Set());
const have = new Set(adv.getRoot().listAnimations().map((a) => a.getName()));
const skel = await clips(join(SKELETONS, 'Characters/gltf/Skeleton_Minion.glb'), have);
// Point the skeleton clips at the knight's bones (same names) and drop the second rig.
const byName = new Map(adv.getRoot().listNodes().map((n) => [n.getName(), n]));
const map = mergeDocuments(adv, skel);
const skelScene = map.get(skel.getRoot().getDefaultScene() ?? skel.getRoot().listScenes()[0]);
for (const a of adv.getRoot().listAnimations()) {
  for (const ch of a.listChannels()) {
    const target = ch.getTargetNode();
    const own = target && byName.get(target.getName());
    if (target && own && own !== target) ch.setTargetNode(own);
  }
}
skelScene.dispose();
const [b0, ...bs] = adv.getRoot().listBuffers();
for (const b of bs) {
  for (const a of adv.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(b0);
  b.dispose();
}
console.log('clips:', adv.getRoot().listAnimations().length);
await finish(adv, 'anims.glb', { animations: true });
