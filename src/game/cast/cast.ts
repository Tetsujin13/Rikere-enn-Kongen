// From sculpted file to living figure: read once per look, then shared.

import * as THREE from 'three';
import type { MobId } from '../../core/mobs';
import type { ClassId } from '../../core/types';
import type { Actor, Style } from '../actors';
import { animate } from '../humans';
import { graphics } from '../post';
import { hashString } from '../../core/rng';
import { defaultLook, HAIRS, RACES, randomLook, skinOf, type Look, type RaceId } from '../../core/hero/look';
import { figureOf, figurePaint, type Figure } from './figures';
import { createHead } from './heads';
import { createBody } from './body';
import { clipFor, PERSON, poseFor, type Build } from './rig';
import { figureLight } from './sculpt';

/** How a race changes a body: bones, girth, size. */
function raceBuild(f: Figure, race: RaceId): Build {
  const b: Build = { ...PERSON, ...f.build }, r = RACES[race].bones ?? {};
  return { ...b, legs: b.legs * (r.legs ?? 1), arms: b.arms * (r.arms ?? 1), hands: b.hands * (r.hands ?? 1), shoulders: b.shoulders * (r.shoulders ?? 1) };
}
const NEXT: Record<string, string> = { spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', upperarm: 'lowerarm', lowerarm: 'hand', hand: 'middle_01', ftwist: 'hand', thigh: 'calf', calf: 'foot' };
const cut = new Map<string, THREE.BufferGeometry>();
/** The same clothes on another body: another shape under them, longer or shorter bones, thicker limbs. */
function fit(f: Figure, look: Look | null, hat: boolean): { geometry: THREE.BufferGeometry; build: Build } {
  const race = look ? RACES[look.race] : null, build = look ? raceBuild(f, look.race) : { ...PERSON, ...f.build };
  const key = `${f.id}|${look ? `${look.race}${look.sex}` : ''}|${hat}`, known = cut.get(key);
  if (known) return { geometry: known, build };
  const g = new THREE.BufferGeometry();
  for (const n of ['uv', 'skinIndex', 'skinWeight']) g.setAttribute(n, f.geometry.getAttribute(n));
  const idx = f.geometry.index!;
  g.setIndex(f.hat && !hat ? new THREE.BufferAttribute(idx.array.slice(0, f.hat[0] * 3), 1) : idx);
  const pos = (f.geometry.getAttribute('position').array as Float32Array).slice(), nor = f.geometry.getAttribute('normal'), n = pos.length / 3;
  const bend = (name: string, k: number) => { const d = f.keys.get(name); if (d && k) for (let i = 0; i < pos.length; i++) pos[i]! += ((d.d[i]! * d.max) / 127) * k; };
  if (look && race) {
    bend('kvinne', look.sex === 'k' ? 1 : 0);
    bend('kraftig', race.heavy);
    const from = poseFor({ ...PERSON, ...f.build }), to = poseFor(build), thick = race.wide, m: number[][] = [];
    for (const name of from.order) {
      const side = name.slice(-2), stem = /_[lr]$/.test(name) ? name.slice(0, -2) : name, next = NEXT[stem] ? NEXT[stem] + (/_[lr]$/.test(name) ? side : '') : null;
      const A = from.rest(name), B = to.rest(name), limb = /^(upperarm|lowerarm|ftwist|thigh|calf|hand|pauld|lame)/.test(stem);
      const long = next ? to.joint(name).distanceTo(to.joint(next)) / from.joint(name).distanceTo(from.joint(next)) : /^(cape|tab)/.test(stem) ? build.legs / (f.build.legs ?? 1) : 1;
      const t = limb ? 1 + (thick - 1) * 0.9 : /^(spine|pelvis|clavicle)/.test(stem) ? 1 + (thick - 1) * 0.75 : /^(index|middle|ring|pinky|thumb|hand)/.test(stem) ? build.hands / (f.build.hands ?? 1) : 1;
      m.push(B.multiply(new THREE.Matrix4().makeScale(t, long, t)).multiply(A.invert()).elements as unknown as number[]);
    }
    const si = f.geometry.getAttribute('skinIndex').array, sw = f.geometry.getAttribute('skinWeight').array;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
      let X = 0, Y = 0, Z = 0;
      for (let q = 0; q < 4; q++) {
        const w = sw[i * 4 + q]! / 255;
        if (!w) continue;
        const e = m[si[i * 4 + q]!]!;
        X += w * (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!);
        Y += w * (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!);
        Z += w * (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
      }
      pos[i * 3] = X; pos[i * 3 + 1] = Y; pos[i * 3 + 2] = Z;
    }
    if (f.hat && hat && race.head !== 1) {
      // Headgear is made to measure.
      const J = to.joint('Head'), seen = new Set<number>();
      for (let t = f.hat[0] * 3; t < (f.hat[0] + f.hat[1]) * 3; t++) seen.add(idx.getX(t));
      for (const i of seen) { pos[i * 3] = J.x + (pos[i * 3]! - J.x) * race.head; pos[i * 3 + 1] = J.y + (pos[i * 3 + 1]! - J.y) * race.head; pos[i * 3 + 2] = J.z + (pos[i * 3 + 2]! - J.z) * race.head; }
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', nor);
  g.computeBoundingSphere();
  g.userData.shared = true;
  cut.set(key, g);
  return { geometry: g, build };
}

/** Somebody the sculptor only described: a face to match. */
const HAIR_OF: Record<string, string> = { topknot: 'kriger', swept: 'bakover', short: 'kort', long: 'langt', tail: 'hestehale', wild: 'rufsete', bob: 'bob', braids: 'fletter', mohawk: 'hanekam' };
const BEARD_OF: Record<string, number> = { short: 4, full: 5, long: 6, braid: 7 };
export function lookOf(f: Figure): Look {
  const n = f.face!, seed = hashString(f.id), brute = (f.build.shoulders ?? 1) > 1.25, race: RaceId = (n.tusks ?? 0) > 0.6 ? ((n.nose ?? 0) > 1.6 ? 'troll' : 'ork') : n.ears === 'long' ? ((n.nose ?? 0) > 1.2 ? 'goblin' : 'solalv') : 'menneske';
  const l = randomLook(seed, { race, sex: n.female ? 'k' : 'm', mark: 0, extra: 0, scar: 0 });
  const tune = l.tune.slice();
  tune[9] = Math.min(1, n.age ?? 0);
  if (f.id.startsWith('mob_')) {
    // The enemy's own features: a heavy jaw on the heavy ones, and nobody looks pleased.
    const keep = (v: number) => Math.max(-1, Math.min(1, v));
    tune[0] = keep((n.nose ?? 0.5) - 0.6); tune[2] = brute ? 1 : keep((n.jaw ?? 0.5) * 1.2 - 0.6); tune[3] = brute ? 0.8 : tune[3]!; tune[8] = -0.5 - (seed % 50) / 100;
    if (brute) { tune[4] = 0.6; tune[5] = -0.5; }
  }
  return { ...l, tune, hair: Math.max(0, HAIRS.findIndex((h) => h.id === (n.hair ? HAIR_OF[n.hair] : n.female ? 'langt' : 'snau'))), beard: n.beard ? (BEARD_OF[n.beard] ?? 4) : 0 };
}

/** A sculpted figure on the shared skeleton. */
function sculpted(id: string, look: Look | null = null, crowd = false): Actor | null {
  const f = figureOf(id);
  if (!f || !f.skinned) return null;
  const hero = id.startsWith('hero_'), note = f.face, who = look ?? (note ? lookOf(f) : null), race = look ? RACES[look.race] : null;
  const hat = look ? look.hat : true, { geometry, build } = fit(f, look, hat);
  const pose = poseFor(build);
  const rig = pose.rig();
  const model = new THREE.Group();
  model.add(rig.root);
  const light = figureLight();
  let skin: THREE.Color | undefined;
  if (look && note) { const a = new THREE.Color(skinOf(look)), b = new THREE.Color(note.skin); skin = new THREE.Color(a.r / b.r, a.g / b.g, a.b / b.b); }
  const m = figurePaint(f, light, skin), materials = [m];
  const mesh = new THREE.SkinnedMesh(geometry, m);
  mesh.bind(rig.skeleton, new THREE.Matrix4());
  mesh.castShadow = graphics.quality === 'high';
  // (The rest pose is not where the figure is drawn.)
  mesh.frustumCulled = false;
  model.add(mesh);
  if (who && note) {
    const dk = id === 'hero_deathknight', wl = id === 'hero_warlock';
    const h = createHead(who, pose, rig.skeleton, light, {
      low: crowd, cover: hat ? f.cover : 'ingen', cloth: /mage|priest|warlock|paladin|deathknight|hunter|rogue/.test(id) ? 0.052 : 0.036, size: (race?.head ?? 1) * (crowd && !look ? (note.size ?? build.neck ?? 1) : 1),
      ...(dk ? { glow: true, eye: 0x6fd4ff } : wl ? { glow: true, eye: 0xa8f43c } : {}),
      ...(!look ? { skin: note.skin, ...(note.eye !== undefined ? { eye: note.eye } : {}), glow: (note.glow ?? 0) > 0.3, ...(note.hairc ?? note.beardc ?? note.brow ? { hair: (note.hairc ?? note.beardc ?? note.brow)! } : {}) } : {}),
    });
    if (h) {
      h.mesh.castShadow = mesh.castShadow;
      model.add(h.mesh);
      materials.push(h.material);
    }
  }
  const root = new THREE.Group();
  const inner = new THREE.Group();
  const size = f.size * (race?.size ?? 1), stoop = f.stoop + (race?.stoop ?? 0);
  inner.scale.setScalar(size);
  inner.add(model);
  root.add(inner);
  const style: Style = f.style === 'feral' ? 'unarmed' : f.style === 'float' ? 'caster' : f.style;
  if (f.style !== 'feral' && f.style !== 'float') {
    const height = (pose.joint('Head').y + 0.24) * size;
    return createBody({ rig, pose, model, root, materials, style, size, stoop, light, height, clip: (n) => clipFor(n, build), ...(hero ? { manner: id.slice(5) } : {}) });
  }
  const actor = animate(root, model, style, materials, [], build.legs * f.size, {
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

export const createMob = (id: MobId): Actor | null => (BEETLES[id] ? beetle(BEETLES[id]) : sculpted(mobFigure(id), null, true));
export const createCastHero = (id: ClassId, look: Look = defaultLook(id)): Actor | null => sculpted(heroFigure(id), look);

/** The people in your own castle. */
export const FOLK_IDS = ['smed', 'kjopmann', 'gruvesjef', 'byggmester', 'vaapenmester', 'skriver', 'herold'] as const;
export type FolkId = (typeof FOLK_IDS)[number];
export const folkFigure = (id: FolkId): string => `folk_${id}`;
/** Who they are is settled by chance, once: nobody shares a face. */
const FOLK_LOOK: Record<FolkId, Look> = {
  smed: randomLook(11, { race: 'dverg', sex: 'm', beard: 7, hair: 1, extra: 0, mark: 0 }),
  kjopmann: randomLook(27, { race: 'goblin', sex: 'm', beard: 0, extra: 7, hair: 3, mark: 0, hairColor: 1 }),
  gruvesjef: randomLook(35, { race: 'dverg', sex: 'm', beard: 5, extra: 0, hair: 2, mark: 0 }),
  byggmester: randomLook(52, { race: 'ork', sex: 'k', hair: 11, extra: 1, mark: 0 }),
  vaapenmester: randomLook(64, { race: 'menneske', sex: 'm', hair: 2, beard: 4, scar: 1, extra: 0, mark: 0, hairColor: 13 }),
  skriver: randomLook(83, { race: 'solalv', sex: 'k', hair: 8, extra: 5, mark: 0 }),
  herold: randomLook(98, { race: 'menneske', sex: 'k', hair: 9, extra: 0, mark: 0, hairColor: 2 }),
};
export const createFolk = (id: FolkId): Actor | null => sculpted(folkFigure(id), FOLK_LOOK[id]);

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
