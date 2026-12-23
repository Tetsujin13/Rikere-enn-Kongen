// From recipe to living figure: sculpted once per look, then shared.

import * as THREE from 'three';
import type { MobId } from '../../core/mobs';
import type { ClassId } from '../../core/types';
import type { Actor, Style } from '../actors';
import { animate } from '../humans';
import { graphics } from '../post';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash, lathe } from '../world/kit';
import { buildOf, HERO_RECIPES, MOB_RECIPES, type Recipe } from './recipes';
import { clipFor, poseFor, type Pose } from './rig';
import { figureLight, figureMaterial, Sculpt, shade, type Stuff } from './sculpt';

interface Look {
  pose: Pose;
  parts: Map<Stuff, THREE.BufferGeometry>;
}
const looks = new Map<string, Look | null>();

function lookOf(id: string, r: Recipe): Look | null {
  const known = looks.get(id);
  if (known !== undefined) return known;
  const pose = poseFor(buildOf(r));
  if (!pose) return null;
  const s = new Sculpt(pose);
  r.make(s);
  const look = { pose, parts: s.finish() };
  for (const g of look.parts.values()) {
    g.computeBoundingSphere();
    g.userData.shared = true;
  }
  looks.set(id, look);
  return look;
}

function figure(id: string, r: Recipe): Actor | null {
  const look = lookOf(id, r);
  if (!look) return null;
  const rig = look.pose.rig();
  const model = new THREE.Group();
  model.add(rig.root);
  const light = figureLight();
  const materials: THREE.MeshStandardMaterial[] = [];
  for (const [stuff, geo] of look.parts) {
    const m = figureMaterial(stuff, light);
    const mesh = new THREE.SkinnedMesh(geo, m);
    mesh.bind(rig.skeleton, new THREE.Matrix4());
    mesh.castShadow = graphics.quality === 'high' && stuff !== 'glow';
    mesh.receiveShadow = false;
    // (The rest pose is not where the figure is drawn.)
    mesh.frustumCulled = false;
    model.add(mesh);
    materials.push(m);
  }
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(r.size);
  inner.add(model);
  root.add(inner);
  const style: Style = r.style === 'feral' ? 'unarmed' : r.style === 'float' ? 'caster' : r.style;
  const build = buildOf(r);
  const legs = build.legs * r.size;
  const actor = animate(root, model, style, materials, [], legs, {
    clip: (n) => clipFor(n, build),
    bones: rig.bones,
    stoop: r.stoop ?? 0,
    ...(r.style === 'feral' ? { clips: { idle: 'Zombie_Idle_Loop', combat: 'Zombie_Idle_Loop', attacks: ['Zombie_Scratch', 'Melee_Hook'] } } : {}),
    ...(r.style === 'float' ? { clips: { run: 'Spell_Simple_Idle_Loop' }, float: true } : {}),
  });
  const head = look.pose.joint('Head').y;
  actor.height = (head + 0.27) * r.size;
  actor.light = light;
  return actor;
}

export const createMob = (id: MobId): Actor | null => (id === 'sprengbille' ? beetle() : figure(`mob:${id}`, MOB_RECIPES[id]));
export const createCastHero = (id: ClassId): Actor | null => figure(`hero:${id}`, HERO_RECIPES[id]);

/** The powder beetle: a barrel of a body on six quick legs, animated by hand. */
function beetle(): Actor {
  const light = figureLight();
  const mats = { hide: figureMaterial('hide', light), metal: figureMaterial('metal', light), glow: figureMaterial('glow', light) };
  const root = new THREE.Group(), inner = new THREE.Group(), bodyG = new THREE.Group();
  root.add(inner);
  inner.add(bodyG);
  const paint = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number, k = 1) => {
    const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m), p = q.getAttribute('position');
    const col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const s = shade(c, k * (0.75 + 0.4 * Math.min(1, p.getY(i) / 0.8))); col.set([s.r, s.g, s.b], i * 3); uv.set([p.getX(i) + p.getZ(i), p.getY(i)], i * 2); }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3));
    q.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return q;
  };
  const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...s));
  const shell = [paint(new THREE.SphereGeometry(0.5, 20, 14), M(0, 0.5, -0.1, 0, 0, 0, [0.95, 0.75, 1.25]), 0x4a5a86), paint(new THREE.SphereGeometry(0.3, 16, 12), M(0, 0.42, 0.55, 0, 0, 0, [1.1, 0.8, 0.8]), 0x3a4468)];
  for (let i = 0; i < 9; i++) shell.push(paint(lathe([[0.001, 0], [0.05, 0], [0.001, 0.2]], 5), M((hash(i) - 0.5) * 0.7, 0.8 + hash(i, 1) * 0.04, -0.1 + (hash(i, 2) - 0.5) * 0.9, (hash(i, 2) - 0.5) * 0.9, 0, -(hash(i) - 0.5) * 1.2), 0x8a94b8));
  const metal = [0.18, -0.15, -0.45].map((z) => paint(new THREE.TorusGeometry(0.46, 0.035, 6, 22), M(0, 0.5, z, 0, 0, 0, [0.97 - Math.abs(z + 0.1) * 0.25, 0.78 - Math.abs(z + 0.1) * 0.25, 1]), 0xc9973c));
  for (const e of [-1, 1]) metal.push(paint(new THREE.TorusGeometry(0.16, 0.035, 6, 12, Math.PI * 1.1), M(e * 0.12, 0.34, 0.84, Math.PI / 2, 0, e < 0 ? 2.2 : 0.2), 0x2a2a34, 1.2));
  const glow = [paint(new THREE.SphereGeometry(0.17, 12, 10), M(0, 0.86, -0.35), 0xff7a20), ...[-1, 1].map((e) => paint(new THREE.SphereGeometry(0.06, 8, 6), M(e * 0.15, 0.5, 0.76), 0xffd040))];
  for (const [list, m] of [[shell, mats.hide], [metal, mats.metal], [glow, mats.glow]] as const) { const q = new THREE.Mesh(mergeGeometries(list)!, m); q.castShadow = m !== mats.glow; bodyG.add(q); }
  const legs: THREE.Group[] = [];
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.position.set(e * 0.34, 0.42, 0.3 - i * 0.36);
    const leg = new THREE.Mesh(mergeGeometries([paint(new THREE.CapsuleGeometry(0.045, 0.34, 3, 7), M(e * 0.18, 0.08, 0, 0, 0, e * -1.0), 0x3a4468), paint(lathe([[0.001, 0], [0.045, 0.05], [0.03, 0.3], [0.001, 0.5]], 6), M(e * 0.36, 0.14, 0, 0, 0, Math.PI + e * 0.28), 0x2c3450)])!, mats.hide);
    leg.castShadow = true;
    g.add(leg);
    inner.add(g);
    legs.push(g);
  }
  let t = 0, run = 0, speed = 1, dead = -1, busy = 0;
  const actor: Actor = {
    root, materials: Object.values(mats), held: [], height: 1.05, style: 'unarmed', base: 'Knight', light,
    loop: (n, s = 1) => { run = n === 'run' ? 1 : 0; speed = s; },
    once: (n) => { if (n === 'death') dead = t; busy = t + 0.3; return 0.3; },
    busy: () => t < busy,
    runAt: (v) => { run = 1; speed = Math.abs(v) / 4; },
    setMoving: (on) => { if (!on) run = 0; },
    update: (dt) => {
      t += dt;
      legs.forEach((g, i) => { const a = t * 22 * speed + (i % 2) * Math.PI + (i > 2 ? Math.PI : 0); g.rotation.y = run * Math.sin(a) * 0.55; g.rotation.x = run * Math.max(0, Math.cos(a)) * 0.3; });
      bodyG.position.y = run * Math.abs(Math.sin(t * 22 * speed)) * 0.04 + Math.sin(t * 3) * 0.012;
      bodyG.scale.setScalar(t < busy ? 1.1 : 1);
      if (dead >= 0) inner.rotation.z = Math.min(Math.PI, (t - dead) * 6);
    },
    dispose: () => undefined,
  };
  return actor;
}
