// Collision and line-of-sight against the tile map. Pure and deterministic:
// only + − × ÷ and sqrt, no trigonometry.

import { isWalkable, type CastleMap } from '../castleMap';

export function tileAt(map: CastleMap, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 1;
  return map.tiles[ty * map.width + tx] as number;
}

export function walkableTile(map: CastleMap, tx: number, ty: number): boolean {
  return isWalkable(tileAt(map, tx, ty));
}

/** True if a circle at (x, y) with radius r overlaps any blocking tile. */
export function circleHitsWall(map: CastleMap, x: number, y: number, r: number): boolean {
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  const r2 = r * r;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (walkableTile(map, tx, ty)) continue;
      const cx = x < tx ? tx : x > tx + 1 ? tx + 1 : x;
      const cy = y < ty ? ty : y > ty + 1 ? ty + 1 : y;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < r2) return true;
    }
  }
  return false;
}

export interface Body {
  x: number;
  y: number;
}

/**
 * Moves a circular body by (dx, dy), sliding along walls.
 * Large moves are split into steps of at most 0.25 tiles so nothing tunnels.
 */
export function moveBody(map: CastleMap, body: Body, dx: number, dy: number, r: number): void {
  const len = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.ceil(len / 0.25));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && !circleHitsWall(map, body.x + sx, body.y, r)) body.x += sx;
    if (sy !== 0 && !circleHitsWall(map, body.x, body.y + sy, r)) body.y += sy;
  }
}

/** Line of sight between two points: no blocking tile along the segment. */
export function hasLineOfSight(map: CastleMap, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.ceil(len / 0.25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!walkableTile(map, Math.floor(ax + dx * t), Math.floor(ay + dy * t))) return false;
  }
  return true;
}
