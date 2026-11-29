// App entry: one shared WebGL context, React menus on top.

import './style.css';
import { createRoot } from 'react-dom/client';
import { RaidRenderer } from './game/renderer';
import { App } from './ui/App';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const gl = RaidRenderer.createGL(canvas);
const root = document.getElementById('ui') as HTMLDivElement;
createRoot(root).render(<App gl={gl} canvas={canvas} />);
