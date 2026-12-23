// Bundles the shared game core for the Supabase edge functions (Deno):
// npm run build:server → supabase/functions/_shared/game.js
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false, // the server needs the rules, not the pictures
  build: {
    lib: { entry: 'src/server/index.ts', formats: ['es'], fileName: () => 'game.js' },
    outDir: 'supabase/functions/_shared',
    emptyOutDir: false,
    minify: false,
    target: 'es2022',
    sourcemap: false,
  },
});
