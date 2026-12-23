/// <reference types="vitest/config" />
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { encode91 } from './src/game/base91';

/**
 * Builds that need no server: the model packs and pictures are baked into the
 * page as data URLs. The figures are either baked in too (`whole`: one file
 * that works anywhere) or put beside the page as scripts (`single`: small
 * enough to publish as an artifact, and only what a raid needs is fetched).
 */
function inlineModels(whole: boolean): Plugin {
  const figures = () => readdirSync('public/figures').filter((n: string) => n.endsWith('.fig')).map((f) => [f.replace('.fig', ''), encode91(readFileSync(`public/figures/${f}`))] as const);
  return {
    name: 'inline-models',
    closeBundle() {
      if (whole) return;
      rmSync('dist-single/figs', { recursive: true, force: true });
      mkdirSync('dist-single/figs', { recursive: true });
      for (const [id, text] of figures()) writeFileSync(`dist-single/figs/${id}.js`, `(window.__REK_FIGS__??={})[${JSON.stringify(id)}]="${text}";`);
    },
    transformIndexHtml() {
      const packs: Record<string, string> = {};
      for (const f of readdirSync('public/models').filter((n: string) => n.endsWith('.glb'))) {
        packs[f.replace('.glb', '')] = `data:model/gltf-binary;base64,${readFileSync(`public/models/${f}`).toString('base64')}`;
      }
      const pictures: Record<string, string> = {};
      for (const f of readdirSync('public/textures').filter((n: string) => n.endsWith('.webp'))) {
        pictures[f.replace('.webp', '')] = `data:image/webp;base64,${readFileSync(`public/textures/${f}`).toString('base64')}`;
      }
      return [{ tag: 'script', children: `window.__REK_MODELS__=${JSON.stringify(packs)};window.__REK_TEX__=${JSON.stringify(pictures)};${whole ? `window.__REK_FIGS__=${JSON.stringify(Object.fromEntries(figures()))};` : 'window.__REK_FIGS_BESIDE__=true;'}`, injectTo: 'head-prepend' }];
    },
  };
}

// `vite build --mode single` bundles everything into one index.html,
// so the prototype can be shared as a single file or published as a page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' || mode === 'whole' ? [inlineModels(mode === 'whole'), viteSingleFile()] : [],
  // The single file carries the models itself.
  publicDir: mode === 'single' || mode === 'whole' ? false : 'public',
  build: {
    outDir: mode === 'single' ? 'dist-single' : mode === 'whole' ? 'dist-whole' : 'dist',
    // Everything the page needs goes into it.
    ...(mode === 'single' || mode === 'whole' ? { assetsInlineLimit: 100_000_000 } : {}),
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // The bot-driven balance tests take a few seconds; don't fail them on a busy machine.
    testTimeout: 30_000,
  },
}));
