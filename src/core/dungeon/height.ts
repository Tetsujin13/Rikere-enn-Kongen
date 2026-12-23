// Floors at different heights. The simulation still walks a flat map: a slope
// only lifts what is drawn, and where two floors don't meet a railing on the
// high side keeps everyone from walking off the edge (you can shoot over it).

import type { CastleLayout } from '../types';

type Area = CastleLayout['areas'][number];

/** Height of an area's floor at a point (its slope carried on past the ends is cut off). */
export function areaHeight(a: Area, x: number, y: number): number {
  const base = a.floor ?? 0;
  if (!a.rise) return base;
  const t = a.up === 'E' ? (x - a.x) / a.w : a.up === 'W' ? 1 - (x - a.x) / a.w : a.up === 'S' ? (y - a.y) / a.h : 1 - (y - a.y) / a.h;
  return base + a.rise * Math.max(0, Math.min(1, t));
}

/** Which area owns each tile (later areas lie on top), -1 for rock. */
export function areaGrid(layout: Pick<CastleLayout, 'areas'>, width: number, height: number): Int16Array {
  const own = new Int16Array(width * height).fill(-1);
  layout.areas.forEach((a, i) => {
    for (let y = Math.max(0, a.y); y < Math.min(height, a.y + a.h); y++) for (let x = Math.max(0, a.x); x < Math.min(width, a.x + a.w); x++) own[y * width + x] = i;
  });
  return own;
}

/** How big a step you can simply walk over. */
export const STEP_UP = 0.7;

export const NEIGHBOURS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;

/** Tiles that get a railing: the high side of every drop. */
export function railingTiles(layout: Pick<CastleLayout, 'areas'>, width: number, height: number): number[] {
  if (!layout.areas.some((a) => a.floor || a.rise)) return [];
  const own = areaGrid(layout, width, height);
  const out: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const a = own[y * width + x]!;
      if (a < 0) continue;
      for (const { dx, dy } of NEIGHBOURS) {
        const b = own[(y + dy) * width + x + dx]!;
        if (b < 0 || b === a) continue;
        const ex = x + 0.5 + dx * 0.5;
        const ey = y + 0.5 + dy * 0.5;
        if (areaHeight(layout.areas[a]!, ex, ey) - areaHeight(layout.areas[b]!, ex, ey) > STEP_UP) {
          out.push(y * width + x);
          break;
        }
      }
    }
  }
  return out;
}

/** Ground height anywhere on the map, for drawing. Null when everything is flat. */
export function groundOf(layout: CastleLayout | undefined, width: number, height: number): ((x: number, y: number) => number) | null {
  if (!layout || !layout.areas.some((a) => a.floor || a.rise)) return null;
  const own = areaGrid(layout, width, height);
  return (x, y) => {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= width || ty >= height) return 0;
    const i = own[ty * width + tx]!;
    return i < 0 ? 0 : areaHeight(layout.areas[i]!, x, y);
  };
}
