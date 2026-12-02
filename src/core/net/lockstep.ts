// Group play over the network: deterministic lockstep with the group leader
// as the relay. Every screen runs the same RaidSim; only inputs travel.
//
//   member ──"in" (its inputs, in order)──▶ leader
//   leader ──"frame" (every hero's input for the next ticks)──▶ everyone
//
// The leader never waits: a member whose input hasn't arrived keeps walking
// the way it was going (buttons released). Members play the leader's frames
// a few ticks behind, with a small jitter buffer. The leader's recording of
// every hero's inputs is what the server replays.

import { decodeInputs, encodeInputs, NO_INPUT, type TickInput } from '../sim/input';

export type NetMsg =
  /** Member → leader: the member's next inputs, `first` = its own running count. */
  | { k: 'in'; from: number; first: number; inputs: string }
  /** Leader → all: from tick `tick`, one encoded input string per hero; and now and then the state hash to compare. */
  | { k: 'frame'; tick: number; heroes: string[]; hash?: { tick: number; value: number } }
  /** Member → leader: I'm missing frames from this tick on. */
  | { k: 'resend'; from: number; tick: number }
  /** Anyone: I'm here (with my hero index) / I left. */
  | { k: 'hello'; from: number }
  | { k: 'bye'; from: number }
  /** Leader → all: the raid is over (or was abandoned). */
  | { k: 'end'; reason: 'finished' | 'abandoned'; tick: number }
  /** Lobby: the group changed, fetch it again. */
  | { k: 'changed' }
  /** Lobby, leader → all: the raid starts now (the server's ticket and everyone's names). */
  | { k: 'start'; ticket: unknown; names: string[]; title: string; recordKey?: string };

/** How messages travel: Supabase Realtime in the game, a loopback in tests. */
export interface Wire {
  send(msg: NetMsg): void;
  onMessage(fn: (msg: NetMsg) => void): void;
  close(): void;
}

/** Ticks per message (10 messages a second at 20 Hz). */
export const BATCH_TICKS = 2;
/** The leader drops a member's backlog beyond this, so delay can't build up. */
const MAX_QUEUE = 8;
/** Members check their state against the leader's this often. */
export const HASH_EVERY = 40;

const release = (i: TickInput): TickInput => ({ ...NO_INPUT, moveX: i.moveX, moveY: i.moveY, aimX: i.aimX, aimY: i.aimY, target: i.target });

/** The leader: gathers every hero's input for each tick and sends out the frames. */
export class LeaderSync {
  private queues: TickInput[][];
  private last: TickInput[];
  private received: number[];
  private batch: TickInput[][];
  private batchStart = 0;
  /** Every hero's input for every tick played (for the server). */
  readonly recording: TickInput[][];
  private present: boolean[];

  constructor(
    private wire: Wire,
    readonly heroes: number,
  ) {
    this.queues = Array.from({ length: heroes }, () => []);
    this.last = Array.from({ length: heroes }, () => NO_INPUT);
    this.received = Array.from({ length: heroes }, () => 0);
    this.batch = Array.from({ length: heroes }, () => []);
    this.recording = Array.from({ length: heroes }, () => []);
    this.present = Array.from({ length: heroes }, (_, i) => i === 0);
    wire.onMessage((m) => this.receive(m));
  }

  private receive(m: NetMsg): void {
    if (m.k === 'hello' && m.from > 0 && m.from < this.heroes) this.present[m.from] = true;
    if (m.k === 'bye' && m.from > 0 && m.from < this.heroes) this.present[m.from] = false;
    if (m.k === 'resend') this.resend(m.tick);
    if (m.k !== 'in' || m.from <= 0 || m.from >= this.heroes) return;
    let inputs: TickInput[];
    try {
      inputs = decodeInputs(m.inputs);
    } catch {
      return;
    }
    this.present[m.from] = true;
    // Skip what we already have (messages can repeat), keep order.
    const have = this.received[m.from] as number;
    const skip = Math.max(0, have - m.first);
    if (m.first > have) {
      // A gap (lost message): fill it with "keep going".
      const q = this.queues[m.from] as TickInput[];
      for (let i = have; i < m.first; i++) q.push(release(this.last[m.from] as TickInput));
    }
    const fresh = inputs.slice(skip);
    (this.queues[m.from] as TickInput[]).push(...fresh);
    this.received[m.from] = Math.max(have, m.first + inputs.length);
    const q = this.queues[m.from] as TickInput[];
    if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
  }

  /** Sends recorded frames again, from `tick` (1-based), up to 40 at a time. */
  private resend(tick: number): void {
    const from = Math.max(1, Math.floor(tick));
    const played = (this.recording[0] as TickInput[]).length;
    if (from > played) return;
    const to = Math.min(played, from + 39);
    this.wire.send({ k: 'frame', tick: from, heroes: this.recording.map((r) => encodeInputs(r.slice(from - 1, to))) });
  }

  /** Everyone has said hello (the raid can start). */
  allPresent(): boolean {
    return this.present.every(Boolean);
  }

  /** Is this member connected (sent anything, didn't say bye)? */
  connected(i: number): boolean {
    return this.present[i] === true;
  }

  /** Every hero's input for the coming tick; `local` is the leader's own. */
  gather(local: TickInput): TickInput[] {
    const out: TickInput[] = [local];
    for (let i = 1; i < this.heroes; i++) {
      const q = this.queues[i] as TickInput[];
      const next = q.shift();
      const input = next ?? release(this.last[i] as TickInput);
      this.last[i] = input;
      out.push(input);
    }
    return out;
  }

  /** Call after stepping the sim with gather()'s inputs. */
  stepped(tick: number, inputs: readonly TickInput[], hash: () => number): void {
    if ((this.batch[0] as TickInput[]).length === 0) this.batchStart = tick;
    inputs.forEach((x, i) => {
      (this.batch[i] as TickInput[]).push(x);
      (this.recording[i] as TickInput[]).push(x);
    });
    if ((this.batch[0] as TickInput[]).length >= BATCH_TICKS) this.flush(tick, hash);
  }

  /** Sends what's waiting (also at the end of the raid). */
  flush(tick: number, hash?: () => number): void {
    if ((this.batch[0] as TickInput[]).length === 0) return;
    const msg: NetMsg = { k: 'frame', tick: this.batchStart, heroes: this.batch.map((b) => encodeInputs(b)) };
    if (hash && Math.floor(tick / HASH_EVERY) !== Math.floor((this.batchStart - 1) / HASH_EVERY)) msg.hash = { tick, value: hash() };
    this.wire.send(msg);
    this.batch = this.batch.map(() => []);
  }

  end(reason: 'finished' | 'abandoned'): void {
    this.wire.send({ k: 'end', reason, tick: (this.recording[0] as TickInput[]).length });
  }
}

/** A member: sends its own inputs, plays the leader's frames. */
export class MemberSync {
  private outbox: TickInput[] = [];
  private sent = 0;
  /** Ticks to play: every hero's input, in order. */
  private frames: TickInput[][] = [];
  /** The tick the next frame is for. */
  private nextTick = 1;
  private hashes = new Map<number, number>();
  /** Frames that came early (a message went missing): tick → inputs. */
  private early = new Map<number, TickInput[]>();
  private askedAt = -1;
  private askedCount = 0;
  private got = 0;
  /** Set when the leader ended the raid. */
  ended: 'finished' | 'abandoned' | null = null;
  /** Set when our state didn't match the leader's. */
  desync = false;

  constructor(
    private wire: Wire,
    readonly index: number,
  ) {
    wire.onMessage((m) => this.receive(m));
    this.hello();
  }

  /** Say hello (again: the channel may not have been ready the first time). */
  hello(): void {
    this.wire.send({ k: 'hello', from: this.index });
  }

  /** The leader's last tick, once the raid has ended. */
  lastTick = -1;

  /** After the end: ask for any last frames that never came. */
  askForTail(): void {
    const have = this.nextTick - 1 + this.frames.length;
    if (this.lastTick > have) this.wire.send({ k: 'resend', from: this.index, tick: have + 1 });
  }

  /** Nothing has come yet: ask for the start. */
  askFromStart(): void {
    if (this.nextTick === 1 && this.frames.length === 0) this.wire.send({ k: 'resend', from: this.index, tick: 1 });
  }

  private receive(m: NetMsg): void {
    if (m.k === 'end') {
      this.ended = m.reason;
      this.lastTick = m.tick;
      this.askForTail();
    }
    if (m.k !== 'frame') return;
    this.got++;
    let per: TickInput[][];
    try {
      per = m.heroes.map((h) => decodeInputs(h));
    } catch {
      return;
    }
    const count = per[0]?.length ?? 0;
    for (let k = 0; k < count; k++) {
      const tick = m.tick + k;
      if (tick >= this.nextTick + this.frames.length) this.early.set(tick, per.map((p) => p[k] ?? NO_INPUT));
    }
    // Move everything that now lines up into the play queue.
    for (let next = this.nextTick + this.frames.length, f = this.early.get(next); f; f = this.early.get(next)) {
      this.frames.push(f);
      this.early.delete(next);
      next++;
    }
    // A hole: ask the leader to send it again (not more than once per batch of messages).
    if (this.early.size > 0) {
      const want = this.nextTick + this.frames.length;
      // Ask again if the answer got lost too (after a few more messages).
      if (want !== this.askedAt || this.got - this.askedCount >= 6) {
        this.askedAt = want;
        this.askedCount = this.got;
        this.wire.send({ k: 'resend', from: this.index, tick: want });
      }
    }
    if (m.hash) this.hashes.set(m.hash.tick, m.hash.value);
  }

  /** Queue this screen's input for this frame (sent in batches). */
  pushLocal(input: TickInput): void {
    this.outbox.push(input);
    if (this.outbox.length >= BATCH_TICKS) {
      this.wire.send({ k: 'in', from: this.index, first: this.sent, inputs: encodeInputs(this.outbox) });
      this.sent += this.outbox.length;
      this.outbox = [];
    }
  }

  /** Frames waiting to be played. */
  get buffered(): number {
    return this.frames.length;
  }

  /** The next tick's inputs for every hero, or null to wait for the leader. */
  take(): TickInput[] | null {
    const f = this.frames.shift();
    if (!f) return null;
    this.nextTick++;
    return f;
  }

  /** Compare with the leader's hash for this tick, if it sent one. */
  check(tick: number, hash: () => number): void {
    const want = this.hashes.get(tick);
    if (want === undefined) return;
    this.hashes.delete(tick);
    if (want !== hash()) this.desync = true;
  }

  leave(): void {
    this.wire.send({ k: 'bye', from: this.index });
    this.wire.close();
  }
}

/** In-memory wires for tests and for trying it out: messages arrive after `delay` calls of tick(). */
export class LoopbackHub {
  private pending: { at: number; to: number; msg: NetMsg }[] = [];
  private handlers: ((m: NetMsg) => void)[][] = [];
  private now = 0;

  constructor(
    private delay = 3,
    private lossEvery = 0,
    private dropFrames = false,
  ) {}

  private sentCount = 0;

  wire(): Wire {
    const id = this.handlers.length;
    this.handlers.push([]);
    return {
      send: (msg) => {
        this.sentCount++;
        if (this.lossEvery > 0 && this.sentCount % this.lossEvery === 0 && (msg.k === 'in' || (this.dropFrames && msg.k === 'frame'))) return;
        for (let to = 0; to < this.handlers.length; to++) if (to !== id) this.pending.push({ at: this.now + this.delay, to, msg: JSON.parse(JSON.stringify(msg)) as NetMsg });
      },
      onMessage: (fn) => (this.handlers[id] as ((m: NetMsg) => void)[]).push(fn),
      close: () => {
        this.handlers[id] = [];
      },
    };
  }

  tick(): void {
    this.now++;
    const due = this.pending.filter((p) => p.at <= this.now);
    this.pending = this.pending.filter((p) => p.at > this.now);
    for (const p of due) for (const fn of this.handlers[p.to] ?? []) fn(p.msg);
  }
}
