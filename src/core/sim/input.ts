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
  /** The dodge roll, in the direction of the movement. */
  dash: boolean;
  /** Held down: run faster, on Stamina. */
  sprint: boolean;
  jump: boolean;
  potion: boolean;
  /** Action bar slot pressed, 1–10 (0 = none). `skill` is the same as slot 1. 11–15 answer the card hand (see runLogic.ts). */
  ability: number;
  /** Dual spec: start swapping. */
  swap: boolean;
  /**
   * Target selection: 0 = keep, 1..199 = monster id + 1, 200..254 = trap
   * index + 200, 255 = clear (see combat.ts).
   */
  target: number;
}

export const NO_INPUT: TickInput = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, attack: false, skill: false, dash: false, sprint: false, jump: false, potion: false, ability: 0, swap: false, target: 0 };

const clampAxis = (v: number) => Math.max(-127, Math.min(127, Math.round(v * 127))) || 0; // no -0: replays must match bit for bit

export interface InputFlags {
  attack?: boolean;
  skill?: boolean;
  dash?: boolean;
  sprint?: boolean;
  jump?: boolean;
  potion?: boolean;
  ability?: number;
  swap?: boolean;
  target?: number;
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
    ability: Math.max(0, Math.min(15, Math.floor(flags.ability ?? 0))),
    target: Math.max(0, Math.min(255, Math.floor(flags.target ?? 0))),
    swap: flags.swap ?? false,
    dash: flags.dash ?? false,
    sprint: flags.sprint ?? false,
    jump: flags.jump ?? false,
    potion: flags.potion ?? false,
  };
}

// ------------------------------------------------------------ replays

const FLAG_ATTACK = 1;
const FLAG_SKILL = 2;
const FLAG_DASH = 4;
const FLAG_POTION = 8;
const FLAG_SWAP = 16;
const FLAG_SPRINT = 32;
const FLAG_JUMP = 64;
const RECORD = 8;

/** Packs inputs into 8 bytes per record, base64. Repeated ticks are run-length coded. */
export function encodeInputs(inputs: readonly TickInput[]): string {
  const bytes: number[] = [];
  let i = 0;
  while (i < inputs.length) {
    const a = inputs[i] as TickInput;
    let run = 1;
    while (run < 255 && i + run < inputs.length && sameInput(a, inputs[i + run] as TickInput)) run++;
    const flags = (a.attack ? FLAG_ATTACK : 0) | (a.skill ? FLAG_SKILL : 0) | (a.dash ? FLAG_DASH : 0) | (a.potion ? FLAG_POTION : 0) | (a.swap ? FLAG_SWAP : 0) | (a.sprint ? FLAG_SPRINT : 0) | (a.jump ? FLAG_JUMP : 0);
    bytes.push(run, a.moveX & 0xff, a.moveY & 0xff, a.aimX & 0xff, a.aimY & 0xff, flags, a.ability & 0xff, a.target & 0xff);
    i += run;
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeInputs(data: string): TickInput[] {
  const bin = atob(data);
  if (bin.length % RECORD !== 0) throw new Error('Ugyldig opptak');
  const out: TickInput[] = [];
  const s8 = (v: number) => (v > 127 ? v - 256 : v);
  for (let i = 0; i < bin.length; i += RECORD) {
    const run = bin.charCodeAt(i);
    const flags = bin.charCodeAt(i + 5);
    const input: TickInput = {
      moveX: Math.max(-127, s8(bin.charCodeAt(i + 1))),
      moveY: Math.max(-127, s8(bin.charCodeAt(i + 2))),
      aimX: Math.max(-127, s8(bin.charCodeAt(i + 3))),
      aimY: Math.max(-127, s8(bin.charCodeAt(i + 4))),
      attack: (flags & FLAG_ATTACK) !== 0,
      skill: (flags & FLAG_SKILL) !== 0,
      dash: (flags & FLAG_DASH) !== 0,
      sprint: (flags & FLAG_SPRINT) !== 0, jump: (flags & FLAG_JUMP) !== 0,
      potion: (flags & FLAG_POTION) !== 0,
      swap: (flags & FLAG_SWAP) !== 0,
      ability: Math.min(15, bin.charCodeAt(i + 6)),
      target: bin.charCodeAt(i + 7),
    };
    for (let k = 0; k < run; k++) out.push(input);
  }
  return out;
}

function sameInput(a: TickInput, b: TickInput): boolean {
  return a.moveX === b.moveX && a.moveY === b.moveY && a.aimX === b.aimX && a.aimY === b.aimY && a.attack === b.attack && a.skill === b.skill && a.dash === b.dash && a.sprint === b.sprint && a.jump === b.jump && a.potion === b.potion && a.ability === b.ability && a.swap === b.swap && a.target === b.target;
}
