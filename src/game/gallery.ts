// A hidden model gallery (open the game with #galleri): every class and monster
// side by side on the dungeon floor, playing their clips in turn. For checking
// looks and animations without playing.

import * as THREE from 'three';
import { CLASS_IDS, type MonsterId, type TrapId } from '../core/types';
import { MONSTERS, TRAPS } from '../core/content';
import { createHero, createMonster, createTrap, createVault } from './models';
import { loadAssets, pieceParts } from './assets';
import { PostFX } from './post';
import { createCastHero, createFolk, createMob, FOLK_IDS, type FolkId, mobFigure } from './cast/cast';
import { loadFigures } from './cast/figures';
import { MOB_IDS, type MobId } from '../core/mobs';
import type { ClassId } from '../core/types';
import { MOVES, type MoveId } from './cast/moves';

/** #figurer:from:to[:move] – the new cast, close up and evenly lit. */
async function castGallery(gl: THREE.WebGLRenderer): Promise<void> {
  const [, a, b, move, turned] = location.hash.split(':');
  const ids = [...MOB_IDS.map((id) => ['mob', id] as const), ...CLASS_IDS.map((id) => ['hero', id] as const), ...FOLK_IDS.map((id) => ['folk', id] as const)].slice(Number(a ?? 0), Number(b ?? 6));
  await loadFigures(ids.map(([k, id]) => (k === 'mob' ? mobFigure(id as MobId) : `${k}_${id}`)));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x4a4a58);
  scene.add(new THREE.HemisphereLight(0xc8d0e8, 0x8a7060, 1.3));
  const sun = new THREE.DirectionalLight(0xffe2c0, 1.8);
  sun.position.set(-3, 6, 7);
  scene.add(sun);
  const figs = ids.map(([kind, id], i) => {
    const f = kind === 'mob' ? createMob(id as MobId)! : kind === 'folk' ? createFolk(id as FolkId)! : createCastHero(id as ClassId)!;
    f.root.position.x = (i - (ids.length - 1) / 2) * 2.1;
    f.root.rotation.y = Number(turned ?? 0.35);
    f.light?.ambient.value.setRGB(0.35, 0.3, 0.26);
    if (kind === 'folk' && !move) f.loop('idle');
    else if (move === 'run') f.runAt(6);
    else if (move) f.once(move as 'attack', { hold: false });
    else f.loop('combat');
    scene.add(f.root);
    return f;
  });
  const w = ids.length * 2.1;
  const camera = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, ids.length === 1 ? 1.3 : 1.5, ids.length === 1 ? 5.6 : w / 2 / Math.tan((12 * Math.PI) / 180) / camera.aspect + 1);
  camera.lookAt(0, ids.length === 1 ? 1.0 : 1.3, 0);
  gl.setSize(innerWidth, innerHeight);
  (window as unknown as { __REK_CAST__?: unknown }).__REK_CAST__ = (t: number) => {
    for (const f of figs) f.update(t);
    gl.render(scene, camera);
  };
  document.title = 'klar';
}

/** #galleri-bevegelser:warrior:chop,sweep:turn:n – each row a move, each column a moment in it. */
async function moveSheet(gl: THREE.WebGLRenderer): Promise<void> {
  const [, who, list, turned, count] = location.hash.split(':');
  const names = (list || 'idle').split(','), n = Number(count ?? 8), id = who as ClassId;
  const mob = (MOB_IDS as readonly string[]).includes(who!);
  await loadFigures([`${mob ? 'mob' : 'hero'}_${who}`]);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x4a4a58);
  scene.add(new THREE.HemisphereLight(0xc8d0e8, 0x8a7060, 1.3));
  const sun = new THREE.DirectionalLight(0xffe2c0, 1.8);
  sun.position.set(-3, 6, 7);
  scene.add(sun);
  const W = 2.5, H = 2.9, w = innerWidth, h = Math.round((w / n) * (H / W));
  const camera = new THREE.OrthographicCamera((-n * W) / 2, (n * W) / 2, H - 0.25, -0.25, -20, 40);
  camera.position.set(0, 0.35, 3);
  camera.lookAt(0, 0, 0);
  gl.setPixelRatio(1);
  gl.setSize(w, h * names.length);
  gl.setScissorTest(true);
  gl.autoClear = false;
  names.forEach((move, r) => {
    const figs = Array.from({ length: n }, (_, i) => {
      const f = mob ? createMob(who as MobId)! : createCastHero(id)!;
      f.root.position.x = (i - (n - 1) / 2) * W;
      f.root.rotation.y = Number(turned || 0.6);
      f.light?.ambient.value.setRGB(0.35, 0.3, 0.26);
      scene.add(f.root);
      const step = (s: number) => {
        for (let q = 0; q < Math.round(s * 60); q++) f.update(1 / 60);
      };
      const known = (MOVES as Record<string, { len: number }>)[move];
      if (move.startsWith('run')) {
        const v = Number(move.slice(3) || 7);
        f.runAt(v);
        step(1 + (i / n) * 0.75);
      } else if (move === 'idle' || move === 'combat') {
        f.loop(move);
        step(1 + i * 0.4);
      } else {
        f.loop('combat');
        step(1);
        const len = known ? f.act!(move as MoveId) : move === 'roll' ? f.roll!(0) : f.once(move as 'attack');
        step(((i + 0.5) / n) * (len + 0.1));
      }
      return f;
    });
    const y = h * (names.length - 1 - r);
    gl.setViewport(0, y, w, h);
    gl.setScissor(0, y, w, h);
    gl.clear();
    gl.render(scene, camera);
    for (const f of figs) scene.remove(f.root);
  });
  document.title = 'klar';
}

export async function runGallery(gl: THREE.WebGLRenderer): Promise<void> {
  await loadAssets();
  if (location.hash.startsWith('#galleri-figurer')) return castGallery(gl);
  if (location.hash.startsWith('#galleri-bevegelser')) return moveSheet(gl);
  // #galleri-helter:idle:rx,ry,rz tries another weapon grip on everyone.
  const grip = location.hash.split(':')[2];
  if (grip) (window as unknown as { __REK_GRIP__?: number[] }).__REK_GRIP__ = grip.split(',').map(Number);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0a08);
  scene.add(new THREE.HemisphereLight(0xa9b4d6, 0x2a1d14, 0.7));
  const sun = new THREE.DirectionalLight(0xffe2c0, 1.6);
  sun.position.set(-4, 10, 6);
  sun.castShadow = true;
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(5.5, 6.5, 11);
  camera.lookAt(5.5, 0.6, 0.6);
  const floor = pieceParts('floor_tile_small')[0];
  if (floor) {
    const m = new THREE.InstancedMesh(floor.geometry, floor.material, 14 * 6);
    let k = 0;
    for (let x = 0; x < 14; x++) for (let z = 0; z < 6; z++) m.setMatrixAt(k++, new THREE.Matrix4().compose(new THREE.Vector3(x - 1, 0, z - 2.5), new THREE.Quaternion(), new THREE.Vector3(0.5, 0.5, 0.5)));
    m.receiveShadow = true;
    scene.add(m);
  }
  const heroes = CLASS_IDS.map((id, i) => {
    const h = createHero(id);
    h.root.position.set(i * 1.25, 0, 3.2);
    const label = document.createElement('div');
    scene.add(h.root);
    void label;
    return h;
  });
  const monsters = (Object.keys(MONSTERS) as MonsterId[]).map((id, i) => {
    const m = createMonster(id);
    m.root.position.set(i * 1.1, 0, 0);
    scene.add(m.root);
    return m;
  });
  (Object.keys(TRAPS) as TrapId[]).forEach((id, i) => {
    const t = createTrap(id);
    t.root.position.set(i * 1.2, 0, -1.4);
    scene.add(t.root);
  });
  const vault = createVault();
  vault.root.position.set(12, 0, -1.4);
  scene.add(vault.root);
  // #galleri-helter[:move]: a close look at the heroes only, optionally holding one move.
  const focus = location.hash.includes('helter');
  const fixed = location.hash.split(':')[1];
  if (focus) {
    camera.position.set(5.6, 3.0, 10.8);
    camera.lookAt(5.6, 0.8, 3.2);
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    for (const m of monsters) m.root.visible = false;
  }
  const post = new PostFX(gl, scene, camera);
  gl.setSize(innerWidth, innerHeight, false);
  post.setSize(innerWidth, innerHeight);
  const moves = ['idle', 'attack', 'run', 'special', 'cast', 'hit', 'dodge', 'death'] as const;
  let step = 0;
  let next = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (now > next) {
      next = now + 1600;
      const move = (fixed as (typeof moves)[number] | undefined) ?? moves[step++ % moves.length]!;
      for (const a of [...heroes.map((h) => h.actor), ...monsters.map((m) => m.actor)]) {
        if (!a) continue;
        if (move === 'idle' || move === 'run') a.loop(move);
        else a.once(move);
      }
    }
    for (const a of [...heroes.map((h) => h.actor), ...monsters.map((m) => m.actor)]) a?.update(dt);
    post.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
