// Packs the grown-up hero models (all CC0) into public/models/:
//   heroes.glb      Quaternius Universal Base Characters (male, female) with
//                   hair, the Modular Character Outfits – Fantasy (ranger and
//                   peasant), Fantasy Props MegaKit weapons and KayKit
//                   Adventurers 2.0 staffs, wands, books, crossbows, shields.
//   heroanims.glb   Quaternius Universal Animation Library 1 + 2 clips on the
//                   shared (Unreal-style) rig.
// Textures are shrunk to 512 px WebP so the single-file build stays small.
//
// Usage: node scripts/build-heroes.mjs <base chars> <anim lib 1> <anim lib 2> <outfits> <props> <kaykit 2.0 gltf>

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, quantize, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [BASE, UAL1, UAL2, OUTFITS, PROPS, KAYKIT] = process.argv.slice(2);
if (!KAYKIT) throw new Error('Usage: build-heroes.mjs <base chars> <ual1.glb> <ual2.glb> <outfits dir> <props dir> <kaykit gltf dir>');
const out = 'public/models';
mkdirSync(out, { recursive: true });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function dropAnimation(a) {
  for (const s of a.listSamplers()) s.dispose();
  for (const c of a.listChannels()) c.dispose();
  a.dispose();
}

async function pack(files) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('pieces');
  for (const [file, name] of files) {
    const part = await io.read(file);
    for (const a of part.getRoot().listAnimations()) dropAnimation(a);
    const map = mergeDocuments(doc, part);
    const partScene = part.getRoot().getDefaultScene() ?? part.getRoot().listScenes()[0];
    const copied = map.get(partScene);
    const holder = doc.createNode(name);
    for (const child of copied.listChildren()) holder.addChild(child);
    scene.addChild(holder);
    copied.dispose();
  }
  const [first, ...rest] = doc.getRoot().listBuffers();
  for (const b of rest) {
    for (const a of doc.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(first);
    b.dispose();
  }
  return doc;
}

async function finish(doc, name, { animations = false, textures = false } = {}) {
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root')) a.dispose();
  await doc.transform(
    dedup(),
    prune({ keepLeaves: true }),
    ...(animations ? [resample({ tolerance: 0.0005 })] : []),
    ...(textures ? [textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 })] : []),
    quantize(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const path = join(out, name);
  await io.write(path, doc);
  console.log(`${name}: ${(statSync(path).size / 1024).toFixed(0)} KB`);
}

const HAIR = join(BASE, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)');
const BODIES = join(BASE, 'Base Characters/Godot - UE');

await finish(
  await pack([
    [join(BODIES, 'Superhero_Male_FullBody.gltf'), 'Body_Male'],
    [join(BODIES, 'Superhero_Female_FullBody.gltf'), 'Body_Female'],
    ...['Hair_Beard', 'Hair_Long', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Eyebrows_Regular', 'Eyebrows_Female'].map((n) => [join(HAIR, `${n}.gltf`), n]),
    ...['Male_Ranger', 'Female_Ranger', 'Male_Peasant', 'Female_Peasant'].map((n) => [join(OUTFITS, 'Outfits', `${n}.gltf`), `Outfit_${n}`]),
    ...['Sword_Bronze', 'Axe_Bronze', 'Axe_Double_Bronze', 'Hammer_Large_Bronze', 'Hammer_Medium_Bronze', 'Dagger_Bronze', 'Shield_Wooden'].map((n) => [join(PROPS, `${n}.gltf`), n]),
    ...['staff', 'wand', 'spellbook_open', 'crossbow_2handed', 'bow_withString', 'shield_badge_color', 'shield_round_color', 'sword_2handed_color', 'quiver'].map((n) => [join(KAYKIT, `${n}.gltf`), `kk_${n}`]),
  ]),
  'heroes.glb',
  { textures: true },
);

const CLIPS = new Set([
  'Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Walk_Loop', 'Sword_Idle', 'Sword_Attack', 'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'Sword_Heavy_Combo',
  'Melee_Hook', 'Punch_Jab', 'Punch_Cross', 'Spell_Simple_Shoot', 'Spell_Simple_Idle_Loop', 'Spell_Simple_Enter', 'Pistol_Shoot', 'Pistol_Idle_Loop', 'Pistol_Aim_Neutral',
  'Roll', 'Death01', 'Hit_Chest', 'Hit_Head', 'Hit_Knockback', 'Idle_Shield_Loop', 'Shield_Dash', 'Shield_OneShot', 'Sword_Block', 'Sword_Dash', 'OverhandThrow', 'Consume',
  'Dance_Loop', 'Yes', 'LayToIdle', 'Zombie_Idle_Loop', 'Zombie_Walk_Fwd_Loop', 'Zombie_Scratch',
]);

async function clips(file, skip) {
  const doc = await io.read(file);
  for (const a of doc.getRoot().listAnimations()) if (!CLIPS.has(a.getName()) || skip.has(a.getName())) dropAnimation(a);
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) n.setMesh(null);
  for (const s of doc.getRoot().listSkins()) s.dispose();
  for (const m of doc.getRoot().listMaterials()) m.dispose();
  return doc;
}
const a1 = await clips(UAL1, new Set());
const have = new Set(a1.getRoot().listAnimations().map((a) => a.getName()));
const a2 = await clips(UAL2, have);
const byName = new Map(a1.getRoot().listNodes().map((n) => [n.getName(), n]));
const map = mergeDocuments(a1, a2);
const s2 = map.get(a2.getRoot().getDefaultScene() ?? a2.getRoot().listScenes()[0]);
for (const a of a1.getRoot().listAnimations()) {
  for (const ch of a.listChannels()) {
    const t = ch.getTargetNode();
    const own = t && byName.get(t.getName());
    if (t && own && own !== t) ch.setTargetNode(own);
  }
}
s2.dispose();
const [b0, ...bs] = a1.getRoot().listBuffers();
for (const b of bs) {
  for (const a of a1.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(b0);
  b.dispose();
}
console.log('clips:', a1.getRoot().listAnimations().map((a) => a.getName()).join(', '));
await finish(a1, 'heroanims.glb', { animations: true });
