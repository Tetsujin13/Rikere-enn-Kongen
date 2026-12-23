// From sculpted file to living figure: read once per look, then shared.

import * as THREE from 'three';
import type { MobId } from '../../core/mobs';
import type { ClassId } from '../../core/types';
import type { Actor, Style } from '../actors';
import { animate } from '../humans';
import { graphics } from '../post';
import { figureOf, figurePaint } from './figures';
import { createBody } from './body';
import { clipFor, PERSON, poseFor, type Build } from './rig';
import { figureLight } from './sculpt';

/** A sculpted figure on the shared skeleton. */
function sculpted(id: string): Actor | null {
  const f = figureOf(id);
  if (!f || !f.skinned) return null;
  const build: Build = { ...PERSON, ...f.build };
  const pose = poseFor(build);
  const rig = pose.rig();
  const model = new THREE.Group();
  model.add(rig.root);
  const light = figureLight();
  const m = figurePaint(f, light);
  const mesh = new THREE.SkinnedMesh(f.geometry, m);
  mesh.bind(rig.skeleton, new THREE.Matrix4());
  mesh.castShadow = graphics.quality === 'high';
  // (The rest pose is not where the figure is drawn.)
  mesh.frustumCulled = false;
  model.add(mesh);
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(f.size);
  inner.add(model);
  root.add(inner);
  const style: Style = f.style === 'feral' ? 'unarmed' : f.style === 'float' ? 'caster' : f.style;
  if (f.style !== 'feral' && f.style !== 'float') {
    const height = (pose.joint('Head').y + 0.27) * f.size;
    return createBody({ rig, pose, model, root, materials: [m], style, size: f.size, stoop: f.stoop, light, height, clip: (n) => clipFor(n, build), ...(id.startsWith('hero_') ? { manner: id.slice(5) } : {}) });
  }
  const actor = animate(root, model, style, [m], [], build.legs * f.size, {
    clip: (n) => clipFor(n, build),
    bones: rig.bones,
    stoop: f.stoop,
    ...(f.style === 'feral' ? { clips: { idle: 'Zombie_Idle_Loop', combat: 'Zombie_Idle_Loop', attacks: ['Zombie_Scratch', 'Melee_Hook'] } } : {}),
    ...(f.style === 'float' ? { clips: { run: 'Spell_Simple_Idle_Loop' }, float: true } : {}),
  });
  actor.height = (pose.joint('Head').y + 0.27) * f.size;
  actor.light = light;
  return actor;
}

/** The names of the files a place needs. */
const BEETLES: Partial<Record<MobId, string>> = { sprengbille: 'krutt', skarabe: 'gull', globille: 'glo' };
export const mobFigure = (id: MobId): string => (BEETLES[id] ? 'kit_biller' : `mob_${id}`);
export const heroFigure = (id: ClassId): string => `hero_${id}`;

export const createMob = (id: MobId): Actor | null => (BEETLES[id] ? beetle(BEETLES[id]) : sculpted(mobFigure(id)));
export const createCastHero = (id: ClassId): Actor | null => sculpted(heroFigure(id));

/** The people in your own castle. */
export const FOLK_IDS = ['smed', 'kjopmann', 'gruvesjef', 'byggmester', 'vaapenmester', 'skriver', 'herold'] as const;
export type FolkId = (typeof FOLK_IDS)[number];
export const folkFigure = (id: FolkId): string => `folk_${id}`;
export const createFolk = (id: FolkId): Actor | null => sculpted(folkFigure(id));

/** The beetles: a shell full of trouble on six quick legs, moved by hand. */
function beetle(kind: string): Actor | null {
  const f = figureOf('kit_biller');
  const shell = f?.parts.get(kind), limb = f?.parts.get('bein');
  if (!f || !shell || !limb) return null;
  const light = figureLight();
  const m = figurePaint(f, light);
  const root = new THREE.Group(), inner = new THREE.Group();
  root.add(inner);
  const body = new THREE.Mesh(shell, m);
  body.castShadow = true;
  inner.add(body);
  const legs: THREE.Group[] = [];
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    g.position.set(e * 0.3, 0.4, 0.34 - i * 0.36);
    const leg = new THREE.Mesh(limb, m);
    leg.rotation.y = e > 0 ? -0.35 + i * 0.35 : Math.PI + 0.35 - i * 0.35;
    leg.castShadow = true;
    g.add(leg);
    inner.add(g);
    legs.push(g);
  }
  let t = 0, run = 0, speed = 1, dead = -1, busy = 0;
  const actor: Actor = {
    root, materials: [m], held: [], height: 1.05, style: 'unarmed', base: 'Knight', light,
    loop: (n, s = 1) => { run = n === 'run' ? 1 : 0; speed = s; },
    once: (n) => { if (n === 'death') dead = t; busy = t + 0.3; return 0.3; },
    busy: () => t < busy,
    runAt: (v) => { run = 1; speed = Math.abs(v) / 4; },
    setMoving: (on) => { if (!on) run = 0; },
    update: (dt) => {
      t += dt;
      legs.forEach((g, i) => { const a = t * 22 * speed + (i % 2) * Math.PI + (i > 2 ? Math.PI : 0); g.rotation.y = run * Math.sin(a) * 0.55; g.rotation.x = run * Math.max(0, Math.cos(a)) * 0.3; });
      body.position.y = run * Math.abs(Math.sin(t * 22 * speed)) * 0.04 + Math.sin(t * 3) * 0.012;
      body.scale.setScalar(t < busy ? 1.1 : 1);
      if (dead >= 0) { const k = Math.min(1, (t - dead) * 2.4); inner.rotation.z = Math.PI * k; inner.position.y = 0.85 * k; }
    },
    dispose: () => undefined,
  };
  return actor;
}
