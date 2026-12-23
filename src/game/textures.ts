// The painted textures (scripts/paint_textures.py), loaded beside the models.

import * as THREE from 'three';

const NAMES = [
  'sol_wall', 'sol_stone', 'sol_trim', 'sol_floor', 'sol_vault', 'sol_banner', 'sol_carpet', 'sol_glass',
  'gruve_wall', 'gruve_floor', 'gruve_banner', 'gruve_carpet',
  'krypt_wall', 'krypt_stone', 'krypt_trim', 'krypt_floor', 'krypt_vault', 'krypt_banner', 'krypt_carpet',
  'planks', 'm_cloth', 'm_metal', 'm_hide',
] as const;
export type PaintName = (typeof NAMES)[number];
const WITH_NORMALS = new Set<string>(['sol_stone', 'krypt_stone', 'sol_wall', 'sol_trim', 'sol_floor', 'sol_vault', 'gruve_wall', 'gruve_floor', 'krypt_wall', 'krypt_trim', 'krypt_floor', 'krypt_vault', 'planks', 'm_cloth', 'm_metal', 'm_hide']);

const loaded = new Map<string, THREE.Texture>();

function load(name: string, color: boolean): Promise<void> {
  const inline = (window as unknown as { __REK_TEX__?: Record<string, string> }).__REK_TEX__;
  const url = inline?.[name] ?? new URL(`./textures/${name}.webp`, document.baseURI).href;
  return new Promise((done) => {
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (color) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        loaded.set(name, t);
        done();
      },
      undefined,
      // A missing picture leaves that surface plain; the game still runs.
      () => done(),
    );
  });
}

let all: Promise<void> | null = null;
export function loadTextures(): Promise<void> {
  all ??= Promise.all([...NAMES.map((n) => load(n, true)), ...[...WITH_NORMALS].map((n) => load(`${n}_n`, false))]).then(() => undefined);
  return all;
}

export const painted = (name: PaintName): THREE.Texture | null => loaded.get(name) ?? null;
export const paintedNormal = (name: PaintName): THREE.Texture | null => loaded.get(`${name}_n`) ?? null;
