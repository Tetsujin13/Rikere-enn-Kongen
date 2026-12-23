// Collision and line-of-sight against walk/sight masks. Pure and deterministic:
// only + − × ÷ and sqrt, no trigonometry.

export interface Grid {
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
export function circleHitsWall(g: Grid, x: number, y: number, r: number): boolean {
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
}

/**
 * Moves a circular body by (dx, dy), sliding along walls.
 * Large moves are split into steps of at most 0.25 tiles so nothing tunnels.
 */
export function moveBody(g: Grid, body: Body, dx: number, dy: number, r: number): void {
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
