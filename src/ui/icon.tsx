// The painted icons (scripts/forge/icons.py). They are looked up by the sign
// the data uses, so a spell or talent only has to name its sign.

import type { Fx, School } from '../core/combat/types';
import sheet from './icons.json';

const AT = sheet.at as Record<string, number>;
export type Tile = School | 'plain' | 'steel';

export const hasIcon = (sign: string): boolean => sign in AT;

/** CSS for one icon on its painted background. */
export function iconVars(sign: string, tile: Tile = 'plain'): Record<string, string> {
  const i = AT[sign] ?? AT['📜']!;
  const x = i % sheet.cols, y = Math.floor(i / sheet.cols);
  return { '--ix': `${(x / (sheet.cols - 1)) * 100}%`, '--iy': `${(y / (sheet.rows - 1)) * 100}%`, '--it': `${(sheet.tiles.indexOf(tile) / (sheet.tiles.length - 1)) * 100}%` };
}

/** For the parts of the game that are not React. */
export function iconEl(sign: string, tile: Tile = 'plain', cls = ''): HTMLElement {
  const el = document.createElement('i');
  setIcon(el, sign, tile);
  el.className = `ico ${cls}`;
  return el;
}
export function setIcon(el: HTMLElement, sign: string, tile: Tile = 'plain'): void {
  for (const [k, v] of Object.entries(iconVars(sign, tile))) el.style.setProperty(k, v);
}

export function Icon({ sign, tile, bare, size, title, className = '' }: { sign: string; tile?: Tile; bare?: boolean; size?: number; title?: string; className?: string }) {
  return <i className={`ico ${bare ? 'bare' : ''} ${className}`} style={{ ...iconVars(sign, tile), ...(size ? { width: size, height: size } : {}) }} {...(title ? { title, role: 'img', 'aria-label': title } : { 'aria-hidden': true })} />;
}

let pictures: HTMLImageElement | null = null;
/** For the maps drawn on a canvas; `size` is the width in its units, x and y the middle. */
export function drawIcon(g: CanvasRenderingContext2D, sign: string, x: number, y: number, size: number): void {
  if (!pictures) {
    pictures = new Image();
    // The sheet is in the page once, in the style sheet.
    pictures.src = getComputedStyle(document.documentElement).getPropertyValue('--icons').trim().replace(/^url\(["']?|["']?\)$/g, '');
  }
  if (!pictures.complete || pictures.naturalWidth === 0) return;
  const i = AT[sign] ?? AT['📜']!, w = pictures.naturalWidth / sheet.cols, h = pictures.naturalHeight / sheet.rows;
  g.drawImage(pictures, (i % sheet.cols) * w, Math.floor(i / sheet.cols) * h, w, h, x - size / 2, y - size / 2, size, size);
}

/** Which kind of power a spell is made of (for the colour behind its picture). */
export function schoolOf(effects: readonly Fx[]): School {
  for (const f of effects) {
    if (f.k === 'missile') return f.school === 'physical' ? schoolOf(f.then) : f.school;
    if ('school' in f && f.school) return f.school;
    if (f.k === 'summon') return f.ally.school;
    if (f.k === 'heal' || f.k === 'hot' || f.k === 'absorb') return 'holy';
  }
  return 'physical';
}
