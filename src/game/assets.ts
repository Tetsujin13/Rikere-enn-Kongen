// The free KayKit models (CC0, Kay Lousberg) packed by scripts/build-models.mjs.
// They load in the background at start; until then (or if they can't load)
// the game uses its own simple shapes, so nothing ever waits on a download.

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
// The decoder written in plain JavaScript: hosted pages may forbid WebAssembly.
import { MeshoptDecoder } from '../../node_modules/meshoptimizer/meshopt_decoder_reference.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { addGrime } from './surface';
import { loadTextures } from './textures';
import { graphics } from './post';

type Pack = 'dungeon' | 'characters' | 'gear' | 'anims' | 'heroes' | 'heroanims';
const PACKS: Pack[] = ['dungeon', 'characters', 'gear', 'anims', 'heroes', 'heroanims'];

/** One mesh of a piece, with its transform inside the piece baked in. For instancing. */
export interface PiecePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
}

const pieces = new Map<string, THREE.Object3D>();
const parts = new Map<string, PiecePart[]>();
const clips = new Map<string, THREE.AnimationClip>();
const shared = new Set<object>();
let state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export const assets = {
  get ready(): boolean {
    return state === 'ready';
  },
  get state() {
    return state;
  },
  /** Called once when the models are in. */
  onReady(fn: () => void): () => void {
    if (state === 'ready') fn();
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

function baseUrl(): string {
  return new URL('./models/', document.baseURI).href;
}

/**
 * Where each pack lives. Normally next to the page (models/<pack>.glb); a host
 * that keeps them elsewhere (the published artifact stores them as assets)
 * lists their urls in models/manifest.json.
 */
async function packUrls(): Promise<Record<Pack, string>> {
  // The single-file build carries the packs inside the page.
  const inline = (window as unknown as { __REK_MODELS__?: Partial<Record<Pack, string>> }).__REK_MODELS__;
  if (inline?.dungeon && inline.characters && inline.gear && inline.anims) return inline as Record<Pack, string>;
  const plain = { dungeon: 'dungeon.glb', characters: 'characters.glb', gear: 'gear.glb', anims: 'anims.glb', heroes: 'heroes.glb', heroanims: 'heroanims.glb' };
  const urls = Object.fromEntries(Object.entries(plain).map(([k, v]) => [k, baseUrl() + v])) as Record<Pack, string>;
  try {
    const res = await fetch(`${baseUrl()}manifest.json`);
    if (!res.ok) return urls;
    const listed = (await res.json()) as Partial<Record<Pack, string>>;
    for (const k of Object.keys(plain) as Pack[]) {
      const u = listed[k];
      if (typeof u === 'string' && (u.startsWith('/') || u.startsWith('./') || u.startsWith('https://'))) urls[k] = new URL(u, document.baseURI).href;
    }
  } catch {
    // No manifest: the packs sit next to the page.
  }
  return urls;
}

/**
 * Opens a pack. One that is carried inside the page is unpacked by hand: a
 * hosted page may neither fetch data: and blob: addresses nor run WebAssembly,
 * and then every figure would turn into a plain peg.
 */
async function read(loader: GLTFLoader, url: string): Promise<GLTF> {
  if (!url.startsWith('data:')) return loader.loadAsync(url);
  const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return loader.parseAsync(picturesInside(b), '');
}

interface GltfJson {
  images?: { uri?: string; mimeType?: string; bufferView?: number }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
}
/** The same GLB with its pictures as data: addresses, which an <img> may show. */
function picturesInside(b: Uint8Array): ArrayBuffer {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n))) as GltfJson, bin = 20 + n + 8;
  for (const im of json.images ?? []) {
    if (im.bufferView === undefined) continue;
    const at = json.bufferViews![im.bufferView]!, from = bin + (at.byteOffset ?? 0);
    let s = '';
    for (let i = from; i < from + at.byteLength; i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(from + at.byteLength, i + 8192)));
    im.uri = `data:${im.mimeType ?? 'image/webp'};base64,${btoa(s)}`;
    delete im.bufferView;
  }
  let text = new TextEncoder().encode(JSON.stringify(json));
  if (text.length % 4) text = new Uint8Array([...text, ...new Array<number>(4 - (text.length % 4)).fill(32)]);
  const rest = b.subarray(20 + n), out = new Uint8Array(20 + text.length + rest.length), w = new DataView(out.buffer);
  out.set(b.subarray(0, 20));
  w.setUint32(8, out.length, true);
  w.setUint32(12, text.length, true);
  out.set(text, 20);
  out.set(rest, 20 + text.length);
  return out.buffer;
}

/** Starts loading (once). Resolves true when ready, false if it failed. */
export function loadAssets(): Promise<boolean> {
  if (loading) return loading;
  state = 'loading';
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // Pictures come as <img>, for the same reason.
  loader.register((parser) => {
    parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
    return { name: 'pictures-as-img' };
  });
  loading = packUrls()
    // The grown-up heroes are optional: without them the KayKit adventurers stand in.
    .then((urls) => loadTextures().then(() => urls))
    .then((urls) => Promise.all(PACKS.map((pack) => (urls[pack] ? read(loader, urls[pack]) : Promise.reject(new Error(pack))).catch((e: unknown) => (pack === 'heroes' || pack === 'heroanims' ? null : Promise.reject(e))))))
    .then(
    ([dungeon, characters, gear, anims, heroes, heroanims]) => {
      const loaded = [dungeon!, characters!, gear!, anims!, ...(heroes && heroanims ? [heroes, heroanims] : [])];
      // The loader makes names unique per file ("hips_3"); every character has
      // its own bones, so give them back their real names, and the clips too.
      const realNames = new Map<string, string>();
      for (const g of loaded) {
        g.scene.traverse((o) => {
          const original = o.userData.name as string | undefined;
          if (!original) return;
          const real = THREE.PropertyBinding.sanitizeNodeName(original);
          realNames.set(o.name, real);
          o.name = real;
        });
      }
      for (const c of [...anims!.animations, ...(heroanims?.animations ?? [])]) {
        for (const track of c.tracks) {
          const dot = track.name.indexOf('.');
          const node = track.name.slice(0, dot);
          track.name = (realNames.get(node) ?? node) + track.name.slice(dot);
        }
      }
      for (const g of [dungeon!, characters!, gear!, ...(heroes ? [heroes] : [])]) {
        for (const child of g.scene.children) {
          child.updateMatrixWorld(true);
          pieces.set(child.name, child);
        }
      }
      for (const clip of anims!.animations) clips.set(clip.name, clip);
      // The hero clips live on another rig: keep them apart ("h:" + name).
      for (const clip of heroanims?.animations ?? []) clips.set(`h:${clip.name}`, clip);
      grownUps = !!heroes && !!heroanims;
      // Shared palette textures: crisp but smooth up close.
      for (const p of pieces.values()) {
        p.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.castShadow = true;
          o.receiveShadow = true;
          const m = o.material as THREE.MeshStandardMaterial;
          if (m.map) m.map.anisotropy = 4;
          shared.add(o.geometry);
          shared.add(m);
          if (m.map) shared.add(m.map);
        });
      }
      // Weather the dungeon stone and the island ground (see surface.ts); not on low graphics.
      const done = new Set<THREE.Material>();
      if (graphics.quality === 'high') dungeon!.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = o.material as THREE.Material;
        if (done.has(m)) return;
        done.add(m);
        addGrime(m, { grime: 0.6, bump: 1, tone: 0.84, damp: 0.35 });
      });
      state = 'ready';
      for (const fn of listeners) fn();
      return true;
    },
    (e: unknown) => {
      console.warn('Fant ikke modellene, bruker enkle former.', e);
      state = 'failed';
      return false;
    },
  );
  return loading;
}

let grownUps = false;
/** Are the grown-up hero models in? */
export function hasHeroModels(): boolean {
  return grownUps;
}

export function hasPiece(name: string): boolean {
  return pieces.has(name);
}

/** A fresh copy of a piece (skinned characters get their own skeleton). Materials are shared. */
export function clonePiece(name: string): THREE.Object3D | null {
  const src = pieces.get(name);
  if (!src) return null;
  const copy = cloneSkinned(src);
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  copy.scale.set(1, 1, 1);
  return copy;
}

/** The meshes of a static piece, for InstancedMesh. */
export function pieceParts(name: string): PiecePart[] {
  const cached = parts.get(name);
  if (cached) return cached;
  const src = pieces.get(name);
  if (!src) return [];
  const out: PiecePart[] = [];
  const rootInv = new THREE.Matrix4().copy(src.matrixWorld).invert();
  src.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) {
      out.push({ geometry: o.geometry, material: o.material as THREE.Material, matrix: new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld) });
    }
  });
  parts.set(name, out);
  return out;
}

export function clip(name: string): THREE.AnimationClip | null {
  return clips.get(name) ?? null;
}

/** Geometries, materials and textures from the packs live for the whole app: never dispose them. */
export function isAssetResource(r: object): boolean {
  return shared.has(r);
}
