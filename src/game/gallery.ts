// A hidden model gallery (open the game with #galleri): every class and monster
// side by side on the dungeon floor, playing their clips in turn. For checking
// looks and animations without playing.

import * as THREE from 'three';
import { CLASS_IDS, type MonsterId, type TrapId } from '../core/types';
import { MONSTERS, TRAPS } from '../core/content';
import { createHero, createMonster, createTrap, createVault } from './models';
import { loadAssets, pieceParts } from './assets';
import { PostFX } from './post';

export async function runGallery(gl: THREE.WebGLRenderer): Promise<void> {
  await loadAssets();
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
      const move = moves[step++ % moves.length]!;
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
