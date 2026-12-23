// Collision and line-of-sight against walk/sight masks. Pure and deterministic:
// only + − × ÷ and sqrt, no trigonometry.

import { STEP_UP } from '../dungeon/height';
import type { Relief, Solid } from '../dungeon/relief';
import { insideLoop } from '../dungeon/outline';

/** A dungeon with real walls: outlines, solids and ground (see relief.ts). */
export interface World {
  relief: Relief;
  /** Breakables that lie in pieces. */
  gone: Uint8Array;
  /** Tiles that can be walked when nothing is shut (gates and barricades shut them for a while). */
  open: Uint8Array;
}

export interface Grid {
  world?: World;
  width: number;
  height: number;
  /** 1 = walkable (floor without blockers). */
  walk: Uint8Array;
  /** 1 = you can see and shoot across it. */
  sight: Uint8Array;
  /** Bodies glide round corners instead of catching on them (WoW-scale castles). */
  smooth?: boolean;
}

export function walkable(g: Grid, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= g.width || ty >= g.height) return false;
  return g.walk[ty * g.width + tx] === 1;
}

export function transparent(g: Grid, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= g.width || ty >= g.height) return false;
  return g.sight[ty * g.width + tx] === 1;
}

/** True if a circle at (x, y) with radius r overlaps any non-walkable tile. */
export function circleHitsWall(g: Grid, x: number, y: number, r: number, z?: number): boolean {
  if (g.world) return overlaps(g, g.world, x, y, r, z);
  const minX = Math.floor(x - r);
  const maxX = Math.floor(x + r);
  const minY = Math.floor(y - r);
  const maxY = Math.floor(y + r);
  const r2 = r * r;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (walkable(g, tx, ty)) continue;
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
  /** Heroes only: height of the feet. They step off edges, wade and jump; everyone else keeps to the floor. */
  z?: number;
}

/**
 * Moves a circular body by (dx, dy), sliding along walls.
 * Large moves are split into steps of at most 0.25 tiles so nothing tunnels.
 */
export function moveBody(g: Grid, body: Body, dx: number, dy: number, r: number): void {
  if (g.world) {
    slide(g, g.world, body, dx, dy, r);
    return;
  }
  if (g.smooth) {
    glideBody(g, body, dx, dy, r);
    return;
  }
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return;
  const steps = Math.max(1, Math.ceil(len / 0.25));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    let movedX = sx === 0;
    let movedY = sy === 0;
    if (sx !== 0 && !circleHitsWall(g, body.x + sx, body.y, r)) {
      body.x += sx;
      movedX = true;
    }
    if (sy !== 0 && !circleHitsWall(g, body.x, body.y + sy, r)) {
      body.y += sy;
      movedY = true;
    }
    // Corner snag (e.g. the edge of a doorway): slide towards the middle of
    // the current tile so a body heading straight on slips through.
    if (!movedY && Math.abs(sy) > Math.abs(sx)) {
      const c = Math.floor(body.x) + 0.5;
      const nudge = Math.sign(c - body.x) * Math.min(Math.abs(c - body.x), Math.abs(sy));
      if (nudge !== 0 && !circleHitsWall(g, body.x + nudge, body.y, r)) body.x += nudge;
    } else if (!movedX && Math.abs(sx) > Math.abs(sy)) {
      const c = Math.floor(body.y) + 0.5;
      const nudge = Math.sign(c - body.y) * Math.min(Math.abs(c - body.y), Math.abs(sx));
      if (nudge !== 0 && !circleHitsWall(g, body.x, body.y + nudge, r)) body.y += nudge;
    }
  }
}

/**
 * Moves a round body and pushes it out of whatever it overlaps, along the
 * shortest way out. Walls let it slide at full sideways speed, and corners
 * roll it around them: it never catches on an edge.
 */
function glideBody(g: Grid, body: Body, dx: number, dy: number, r: number): void {
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return;
  const steps = Math.max(1, Math.ceil(len / 0.2));
  for (let i = 0; i < steps; i++) {
    const ox = body.x;
    const oy = body.y;
    body.x += dx / steps;
    body.y += dy / steps;
    // The deepest overlap first; then neighbours of a flat wall no longer touch.
    for (let k = 0; k < 4; k++) {
      let depth = 1e-9;
      let px = 0;
      let py = 0;
      for (let ty = Math.floor(body.y - r); ty <= Math.floor(body.y + r); ty++) {
        for (let tx = Math.floor(body.x - r); tx <= Math.floor(body.x + r); tx++) {
          if (walkable(g, tx, ty)) continue;
          const cx = body.x < tx ? tx : body.x > tx + 1 ? tx + 1 : body.x;
          const cy = body.y < ty ? ty : body.y > ty + 1 ? ty + 1 : body.y;
          const ex = body.x - cx;
          const ey = body.y - cy;
          const d = Math.sqrt(ex * ex + ey * ey);
          if (d < 1e-9 || r - d <= depth) continue;
          depth = r - d;
          px = ex / d;
          py = ey / d;
        }
      }
      if (px === 0 && py === 0) break;
      body.x += px * (depth + 1e-6);
      body.y += py * (depth + 1e-6);
    }
    // A centre inside something solid (never in practice): stay where we were.
    if (!walkable(g, Math.floor(body.x), Math.floor(body.y))) {
      body.x = ox;
      body.y = oy;
      return;
    }
  }
}

/** Line of sight between two points: no opaque tile along the segment. */
export function hasLineOfSight(g: Grid, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.ceil(len / 0.25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!transparent(g, Math.floor(ax + dx * t), Math.floor(ay + dy * t))) return false;
  }
  return true;
}

/** Clear walking line (used for "can I move straight there?"). */
export function hasWalkLine(g: Grid, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.ceil(len / 0.25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!walkable(g, Math.floor(ax + dx * t), Math.floor(ay + dy * t))) return false;
  }
  return true;
}

/** Can a circle of radius r slide straight from a to b without touching a wall? */
export function hasClearPath(g: Grid, ax: number, ay: number, bx: number, by: number, r: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(1, Math.ceil(len / 0.2));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (circleHitsWall(g, ax + dx * t, ay + dy * t, r)) return false;
  }
  return true;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// ------------------------------------------------------------ dungeons with real walls

/** What you walk up without jumping. */
export const STEP = 0.5;
/** How tall a hero is, for walking in under things. */
export const TALL = 1.75;
const BELOW = 0.05;

/** The deepest overlap of a circle with anything solid, as a push out of it: written into `out`, 0 when clear. */
const out = { depth: 0, x: 0, y: 0, of: -1 };
function deepest(g: Grid, w: World, x: number, y: number, r: number, z: number, bold: boolean): boolean {
  const R = w.relief, tx = Math.floor(x), ty = Math.floor(y);
  out.depth = 1e-9;
  out.of = -1;
  const hit = (depth: number, nx: number, ny: number, of = -1) => {
    if (depth <= out.depth) return;
    out.depth = depth;
    out.x = nx;
    out.y = ny;
    out.of = of;
  };
  for (const e of R.wallsAt(tx, ty)) {
    const ex = e.x1 - e.x0, ey = e.y1 - e.y0, q = ex * ex + ey * ey;
    const t = ((x - e.x0) * ex + (y - e.y0) * ey) / q, k = t < 0 ? 0 : t > 1 ? 1 : t;
    const ax = x - e.x0 - ex * k, ay = y - e.y0 - ey * k, d = Math.sqrt(ax * ax + ay * ay);
    if (d >= r) continue;
    const side = ax * e.nx + ay * e.ny;
    if (t > 0 && t < 1) hit(side >= 0 ? r - d : r + d, e.nx, e.ny);
    else if (d > 1e-6) hit(r - d, ax / d, ay / d);
  }
  for (const s of R.solidsAt(tx, ty)) {
    if (s.hi <= z + STEP || s.lo >= z + TALL || (s.of >= 0 && w.gone[s.of] === 1)) continue;
    solidPush(s, x, y, r, hit);
  }
  // Shut gates, and for all but heroes: pools and the brink of a drop.
  const own = R.own, W = R.width, here = own[ty * W + tx]!;
  for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
    if (i < 0 || j < 0 || i >= W || j >= R.height) continue;
    const t = j * W + i, o = own[t]!;
    let shut = g.walk[t] === 0 && w.open[t] === 1;
    if (!shut && !bold && R.pool[t]! >= 0) shut = true;
    if (!shut && o >= 0 && o !== here && here >= 0) {
      const px = x < i ? i + 0.02 : x > i + 1 ? i + 0.98 : x, py = y < j ? j + 0.02 : y > j + 1 ? j + 0.98 : y, h = R.height_(px, py);
      if (h > z + STEP || (!bold && h < z - STEP_UP)) shut = true;
    }
    if (!shut) continue;
    const cx = x < i ? i : x > i + 1 ? i + 1 : x, cy = y < j ? j : y > j + 1 ? j + 1 : y, ex = x - cx, ey = y - cy, d = Math.sqrt(ex * ex + ey * ey);
    if (d > 1e-9 && d < r) hit(r - d, ex / d, ey / d);
  }
  return out.depth > 1e-9;
}
function solidPush(s: Solid, x: number, y: number, r: number, hit: (depth: number, nx: number, ny: number, of?: number) => void): void {
  const dx = x - s.x, dy = y - s.y;
  if (s.hy === 0) {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= r + s.hx) return;
    if (d > 1e-6) hit(r + s.hx - d, dx / d, dy / d, s.of);
    else hit(r + s.hx, 1, 0, s.of);
    return;
  }
  const a = dx * s.ux + dy * s.uy, b = -dx * s.uy + dy * s.ux;
  const ca = a < -s.hx ? -s.hx : a > s.hx ? s.hx : a, cb = b < -s.hy ? -s.hy : b > s.hy ? s.hy : b;
  const ea = a - ca, eb = b - cb, d = Math.sqrt(ea * ea + eb * eb);
  if (d >= r) return;
  if (d > 1e-6) {
    const na = ea / d, nb = eb / d;
    hit(r - d, na * s.ux - nb * s.uy, na * s.uy + nb * s.ux, s.of);
    return;
  }
  // The middle is inside: out through the nearest face.
  const pa = s.hx - Math.abs(a), pb = s.hy - Math.abs(b);
  if (pa < pb) { const q = a < 0 ? -1 : 1; hit(r + pa, q * s.ux, q * s.uy, s.of); } else { const q = b < 0 ? -1 : 1; hit(r + pb, -q * s.uy, q * s.ux, s.of); }
}

function overlaps(g: Grid, w: World, x: number, y: number, r: number, z?: number): boolean {
  const t = Math.floor(y) * g.width + Math.floor(x), o = w.relief.own[t] ?? -1;
  if (o < 0 && (z === undefined || (w.relief.pool[t] ?? -1) < 0) && !insideAny(w.relief, x, y)) return true;
  return deepest(g, w, x, y, r, z ?? w.relief.height_(x, y), z !== undefined);
}
/** Inside some room's outline (tiles only know about their middles). */
function insideAny(R: Relief, x: number, y: number): boolean {
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const t = (ty + j) * R.width + tx + i, o = R.own[t] ?? -1;
    if (o >= 0 && insideLoop(R.outlines[o]!.pts, x, y)) return true;
  }
  return false;
}

/** The breakable a body ran into on its last move, −1 = none. */
export let touched = -1;

function slide(g: Grid, w: World, body: Body, dx: number, dy: number, r: number): void {
  touched = -1;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return;
  const bold = body.z !== undefined, steps = Math.max(1, Math.ceil(len / 0.2));
  const reach = bold ? r : Math.min(r, 0.75);
  for (let i = 0; i < steps; i++) {
    const ox = body.x, oy = body.y;
    body.x += dx / steps;
    body.y += dy / steps;
    let clear = false;
    for (let k = 0; k < 6; k++) {
      const z = bold ? body.z! : w.relief.height_(body.x, body.y);
      if (!deepest(g, w, body.x, body.y, reach, z, bold)) { clear = true; break; }
      if (out.of >= 0) touched = out.of;
      body.x += out.x * (out.depth + 1e-6);
      body.y += out.y * (out.depth + 1e-6);
    }
    // Wedged in a corner is fine; through the wall is not.
    if (!clear || !fine(w.relief, body.x, body.y, bold)) {
      if (!fine(w.relief, body.x, body.y, bold) || out.depth > 0.12) {
        body.x = ox;
        body.y = oy;
        return;
      }
    }
  }
}
function fine(R: Relief, x: number, y: number, bold: boolean): boolean {
  const t = Math.floor(y) * R.width + Math.floor(x);
  return (R.own[t] ?? -1) >= 0 || (bold && (R.pool[t] ?? -1) >= 0) || insideAny(R, x, y);
}

/** What is under the feet at (x, y) for someone at height z: the ground, or the highest top they stand over. */
export function floorUnder(w: World, x: number, y: number, z: number): number {
  let h = w.relief.height_(x, y);
  for (const s of w.relief.solidsAt(Math.floor(x), Math.floor(y))) {
    if (s.hi <= h || s.hi > z + STEP || (s.of >= 0 && w.gone[s.of] === 1)) continue;
    const dx = x - s.x, dy = y - s.y;
    if (s.hy === 0) { if (dx * dx + dy * dy > (s.hx + 0.16) * (s.hx + 0.16)) continue; }
    else if (Math.abs(dx * s.ux + dy * s.uy) > s.hx + 0.16 || Math.abs(-dx * s.uy + dy * s.ux) > s.hy + 0.16) continue;
    h = s.hi;
  }
  return h;
}
/** Is there room over someone's head to rise to z? The lowest underside above them, or Infinity. */
export function roofOver(w: World, x: number, y: number, z: number): number {
  let h = Infinity;
  for (const s of w.relief.solidsAt(Math.floor(x), Math.floor(y))) {
    if (s.lo < z + TALL - 0.3 || s.lo >= h || (s.of >= 0 && w.gone[s.of] === 1)) continue;
    const dx = x - s.x, dy = y - s.y;
    if (s.hy === 0 ? dx * dx + dy * dy < s.hx * s.hx : Math.abs(dx * s.ux + dy * s.uy) < s.hx && Math.abs(-dx * s.uy + dy * s.ux) < s.hy) h = s.lo;
  }
  return h;
}
/** Up, down and landing: one step in time for someone in the air or on the ground. Returns true while on the ground. */
export const GRAVITY = 21;
export const JUMP = 8.35;
export function fall(w: World, b: { x: number; y: number; z: number; vz: number }, dt: number): boolean {
  const floor = floorUnder(w, b.x, b.y, b.z);
  if (b.vz <= 0 && b.z - floor < 0.52 + BELOW && b.vz > -0.001) {
    // Walking: feet follow the ground, down steps and up.
    b.z = floor;
    b.vz = 0;
    return true;
  }
  b.vz -= GRAVITY * dt;
  let z = b.z + b.vz * dt;
  if (b.vz > 0) {
    const roof = roofOver(w, b.x, b.y, b.z);
    if (z + TALL > roof) { z = Math.max(b.z, roof - TALL); b.vz = 0; }
  }
  if (b.vz <= 0 && z <= floor) {
    b.z = floor;
    b.vz = 0;
    return true;
  }
  b.z = z;
  return false;
}
