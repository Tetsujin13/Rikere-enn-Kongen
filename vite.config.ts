/// <reference types="vitest/config" />
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Single-file build: bake the model packs into the page as data URLs, so the
 * one index.html works anywhere (opened from disk, mailed, or as an artifact).
 */
function inlineModels(): Plugin {
  return {
    name: 'inline-models',
    transformIndexHtml() {
      const packs: Record<string, string> = {};
      for (const f of readdirSync('public/models').filter((n: string) => n.endsWith('.glb'))) {
        packs[f.replace('.glb', '')] = `data:model/gltf-binary;base64,${readFileSync(`public/models/${f}`).toString('base64')}`;
      }
      const pictures: Record<string, string> = {};
      for (const f of readdirSync('public/textures').filter((n: string) => n.endsWith('.webp'))) {
        pictures[f.replace('.webp', '')] = `data:image/webp;base64,${readFileSync(`public/textures/${f}`).toString('base64')}`;
      }
      return [{ tag: 'script', children: `window.__REK_MODELS__=${JSON.stringify(packs)};window.__REK_TEX__=${JSON.stringify(pictures)};`, injectTo: 'head-prepend' }];
    },
  };
}

// `vite build --mode single` bundles everything into one index.html,
// so the prototype can be shared as a single file or published as a page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [inlineModels(), viteSingleFile()] : [],
  // The single file carries the models itself.
  publicDir: mode === 'single' ? false : 'public',
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // The bot-driven balance tests take a few seconds; don't fail them on a busy machine.
    testTimeout: 30_000,
  },
}));
