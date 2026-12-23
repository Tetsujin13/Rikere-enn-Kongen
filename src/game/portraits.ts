// Small pictures of the figures for the menus, the builder's palette and the
// frames in a fight. They are painted once with the game's own renderer
// (paintPortrait) and kept in src/assets/faces.

import * as THREE from 'three';
import type { MobId } from '../core/mobs';
import { defaultLook, type Look } from '../core/hero/look';
import type { ClassId } from '../core/types';
import { assets } from './assets';
import { createCastHero, createMob } from './cast/cast';

const BAKED = import.meta.glob('../assets/faces/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The ready picture of a figure ('' if there is none yet). */
export const portrait = (kind: 'mob' | 'hero', id: MobId | ClassId): string => BAKED[`../assets/faces/${kind}_${id}.webp`] ?? '';

let shared: THREE.WebGLRenderer | null = null;
export const usePortraitRenderer = (gl: THREE.WebGLRenderer): void => {
  shared = gl;
};

// ---- the player's own face, painted as soon as the castle stands and again when it is changed
const own = new Map<string, string>(), told = new Set<() => void>(), named = (id: ClassId, look: Look) => id + JSON.stringify(look);
let turn = 0;
export const facesChanged = (fn: () => void): (() => void) => (told.add(fn), () => void told.delete(fn));
export const facesTurn = (): number => turn;
/** The hero as the player made it, or the class's own picture until that is painted. */
export const ownFace = (id: ClassId, look?: Look | null): string => (look && own.get(named(id, look))) || portrait('hero', id);
export function takeOwnFace(gl: THREE.WebGLRenderer, id: ClassId, look: Look = defaultLook(id)): void {
  const key = named(id, look);
  if (own.has(key)) return;
  shared = gl;
  const url = paintPortrait('hero', id, 160, look);
  shared = null;
  if (!url) return;
  if (own.size > 12) own.delete(own.keys().next().value!);
  own.set(key, url);
  turn++;
  for (const fn of told) fn();
}

/** Paints one; its figure must be loaded. */
export function paintPortrait(kind: 'mob' | 'hero', id: MobId | ClassId, SIZE = 192, look?: Look): string {
  if (!shared || !assets.ready) return '';
  const actor = kind === 'mob' ? createMob(id as MobId) : createCastHero(id as ClassId, look ?? defaultLook(id as ClassId));
  if (!actor) return '';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a3448);
  scene.add(new THREE.HemisphereLight(0xc8d0e8, 0x8a7060, 1.2));
  const sun = new THREE.DirectionalLight(0xffe2c0, 2.4);
  sun.position.set(-2, 4, 5);
  scene.add(sun, actor.root);
  actor.light?.ambient.value.setRGB(0.4, 0.34, 0.3);
  actor.root.rotation.y = 0.35;
  actor.loop('idle');
  actor.update(0.3);
  scene.updateMatrixWorld(true);
  const head = actor.root.getObjectByName('Head');
  const at = head ? new THREE.Vector3().setFromMatrixPosition(head.matrixWorld) : new THREE.Vector3(0, 0.5, 0);
  const k = head ? actor.height / 1.9 : 1;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  cam.position.set(at.x + (head ? 0 : 1.2), at.y + 0.1 * k, at.z + (head ? 2.1 * k : 3.6));
  cam.lookAt(at.x, at.y - 0.03 * k, at.z);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const before = shared.getRenderTarget();
  shared.setRenderTarget(target);
  shared.render(scene, cam);
  const px = new Uint8Array(SIZE * SIZE * 4);
  shared.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
  shared.setRenderTarget(before);
  target.dispose();
  actor.dispose();
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const im = g.createImageData(SIZE, SIZE);
  // Render targets are upside down.
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const a = ((SIZE - 1 - y) * SIZE + x) * 4, b = (y * SIZE + x) * 4;
    for (let q = 0; q < 3; q++) im.data[b + q] = px[a + q]!;
    im.data[b + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL('image/webp', 0.88);
}
