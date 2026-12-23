// The painted textures (scripts/paint_textures.py), loaded beside the models.

import * as THREE from 'three';

const NAMES = [
  'sol_wall', 'sol_stone', 'sol_trim', 'sol_floor', 'sol_vault', 'sol_banner', 'sol_carpet', 'sol_glass',
  'gruve_wall', 'gruve_floor', 'gruve_banner', 'gruve_carpet',
  'krypt_wall', 'krypt_stone', 'krypt_trim', 'krypt_floor', 'krypt_vault', 'krypt_banner', 'krypt_carpet',
  'grotte_wall', 'grotte_floor', 'grotte_banner', 'grotte_carpet',
  'skog_grass', 'skog_dirt', 'skog_rock', 'skog_banner', 'skog_carpet', 'bark',
  'pyr_wall', 'pyr_trim', 'pyr_floor', 'pyr_sand', 'pyr_stone', 'pyr_banner', 'pyr_carpet',
  'hav_wall', 'hav_trim', 'hav_floor', 'hav_sand', 'hav_stone', 'hav_banner', 'hav_carpet',
  'is_wall', 'is_floor', 'is_snow', 'is_stone', 'is_banner', 'is_carpet',
  'lava_wall', 'lava_floor', 'lava_flow', 'lava_stone', 'lava_trim', 'lava_banner', 'lava_carpet',
  'planks', 'm_cloth', 'm_metal', 'm_hide',
] as const;
/** Pictures that are not surfaces. */
const SHEETS = ['fx_atlas'] as const;
export type PaintName = (typeof NAMES)[number];
const PLAIN = /_(banner|carpet|glass|flow)$/;
const WITH_NORMALS = NAMES.filter((n) => !PLAIN.test(n));
/** Surfaces with a picture of where they glow. */
const GLOWING = ['lava_floor'] as const;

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
  all ??= Promise.all([...NAMES.map((n) => load(n, true)), ...WITH_NORMALS.map((n) => load(`${n}_n`, false)), ...GLOWING.map((n) => load(`${n}_e`, false)), ...SHEETS.map((n) => load(n, false))]).then(() => undefined);
  return all;
}

export const picture = (name: (typeof SHEETS)[number]): THREE.Texture | null => loaded.get(name) ?? null;
export const painted = (name: PaintName): THREE.Texture | null => loaded.get(name) ?? null;
export const paintedNormal = (name: PaintName): THREE.Texture | null => loaded.get(`${name}_n`) ?? null;
export const paintedGlow = (name: PaintName): THREE.Texture | null => loaded.get(`${name}_e`) ?? null;
