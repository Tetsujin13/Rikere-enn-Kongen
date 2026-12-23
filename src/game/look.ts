// The character maker and whoever draws the hero find each other here.

import type { Look } from '../core/hero/look';

let watching: ((l: Look) => void) | null = null;
export const watchLook = (fn: ((l: Look) => void) | null): void => { watching = fn; };
export const showLook = (l: Look): void => watching?.(l);
