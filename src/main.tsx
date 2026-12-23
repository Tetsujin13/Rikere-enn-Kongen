// App entry: one shared WebGL context, React menus on top.

import './style.css';
import './ui/frames.css';
import './ui/menus.css';
import { createRoot } from 'react-dom/client';
import { loadAssets } from './game/assets';
import { RaidRenderer } from './game/renderer';
import { App } from './ui/App';

// The KayKit models load in the background; until then the game uses simple shapes.
void loadAssets();

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const gl = RaidRenderer.createGL(canvas);
const root = document.getElementById('ui') as HTMLDivElement;
if (location.hash.startsWith('#galleri')) void import('./game/gallery').then((g) => g.runGallery(gl));
else createRoot(root).render(<App gl={gl} canvas={canvas} />);
