// Seeded pseudo-random number generator (mulberry32).
// Deterministic across machines: uses only 32-bit integer arithmetic.

export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max]. */
  int(min: number, max: number): number;
  /** Current internal state, for snapshots. */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const nextU32 = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    next: () => nextU32() / 4294967296,
    int: (min, max) => min + (nextU32() % (max - min + 1)),
    state: () => s,
  };
}

/** FNV-1a hash of a string, for seeds and state hashes. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Each group member's own loot stream (the leader keeps the raid's seed). */
export function memberSeed(seed: number, slot: number): number {
  return slot === 0 ? seed >>> 0 : (seed ^ Math.imul(slot, 0x9e3779b1)) >>> 0;
}
