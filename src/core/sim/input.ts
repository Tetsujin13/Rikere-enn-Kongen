// Player input for one simulation tick. Values are small integers and flags,
// so a raid can be recorded, replayed and checked by the server bit for bit.

export interface TickInput {
  /** Movement, each axis −127..127. y grows southwards (down the screen). */
  moveX: number;
  moveY: number;
  /** Aim direction, each axis −127..127. (0, 0) = aim where you walk. */
  aimX: number;
  aimY: number;
  attack: boolean;
  skill: boolean;
  dash: boolean;
  potion: boolean;
}

export const NO_INPUT: TickInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, attack: false, skill: false, dash: false, potion: false };

const clampAxis = (v: number) => Math.max(-127, Math.min(127, Math.round(v * 127)));

export interface InputFlags {
  attack?: boolean;
  skill?: boolean;
  dash?: boolean;
  potion?: boolean;
}

/** Builds a quantized input from float directions in −1..1. */
export function makeInput(moveX: number, moveY: number, aimX: number, aimY: number, flags: InputFlags = {}): TickInput {
  // Normalise movement so diagonals are not faster.
  const len = Math.sqrt(moveX * moveX + moveY * moveY);
  const mx = len > 1 ? moveX / len : moveX;
  const my = len > 1 ? moveY / len : moveY;
  const alen = Math.sqrt(aimX * aimX + aimY * aimY);
  const ax = alen > 0 ? aimX / alen : 0;
  const ay = alen > 0 ? aimY / alen : 0;
  return {
    moveX: clampAxis(mx),
    moveY: clampAxis(my),
    aimX: clampAxis(ax),
    aimY: clampAxis(ay),
    attack: flags.attack ?? false,
    skill: flags.skill ?? false,
    dash: flags.dash ?? false,
    potion: flags.potion ?? false,
  };
}
