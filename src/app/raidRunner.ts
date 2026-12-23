// Runs one raid in the shared canvas: fixed-step simulation, renderer, HUD
// and controls. The React UI starts it and gets the outcome back.

import { CLASS_IDS } from '../core/types';
import type * as THREE from 'three';
import { Bot } from '../core/bot';
import { KiteBot } from '../core/kiteBot';
import { TICK_SECONDS } from '../core/rules';
import { NO_INPUT, type TickInput } from '../core/sim/input';
import type { LeaderSync, MemberSync } from '../core/net/lockstep';
import { RaidSim, splitEvents, type RaidOptions, type RaidOutcome, type SimEvent } from '../core/sim/raidSim';
import type { Castle } from '../core/types';
import { Controls } from '../game/controls';
import { Hud } from '../game/hud';
import { RaidRenderer } from '../game/renderer';
import { sfx } from '../game/sound';

export interface RaidResult {
  outcome: RaidOutcome;
  sim: RaidSim;
  /** Every input, so the raid can be replayed or checked by the server. */
  inputs: TickInput[];
  /** In a group: every hero's inputs, tick by tick per hero (index 0 = leader). */
  partyInputs?: TickInput[][];
}

/** Online group play: this screen leads (and relays) or follows the leader. */
export type RaidNet = { role: 'leader'; sync: LeaderSync } | { role: 'member'; sync: MemberSync };

export interface RaidStart extends RaidOptions {
  castle: Castle;
  /** Let the autopilot play (demo mode). */
  bot?: boolean;
  /** Group members played by bots on this screen (offline companions): hero indexes. */
  botHeroes?: number[];
  /** Names over the heroes' heads and in the group frames. */
  names?: string[];
  net?: RaidNet;
  onEnd: (result: RaidResult) => void;
  /** A group member: the leader gave up the raid. */
  onAbandon?: () => void;
}

export class RaidRunner {
  private stopped = false;
  private sim: RaidSim;
  private view: RaidRenderer;
  private controls: Controls;
  private hud: Hud;
  private bot: Bot | KiteBot | null;
  private inputs: TickInput[] = [];
  private partyInputs: TickInput[][] = [];
  private companions: { index: number; bot: Bot }[] = [];
  private lastAsk = 0;
  /** The leader waits (up to a few seconds) until everyone's screen is listening. */
  private waitUntil = 0;

  constructor(
    private gl: THREE.WebGLRenderer,
    private canvas: HTMLCanvasElement,
    private start: RaidStart,
  ) {
    this.sim = new RaidSim(start.castle, start);
    // Test hook (#debug in the address): lets automated checks move the hero around.
    if (typeof location !== 'undefined' && location.hash.includes('debug')) (window as unknown as { __REK_SIM__?: RaidSim }).__REK_SIM__ = this.sim;
    this.view = new RaidRenderer(gl, this.sim, start.names ?? []);
    if (typeof location !== 'undefined' && location.hash.includes('debug')) (window as unknown as { __REK_VIEW__?: RaidRenderer }).__REK_VIEW__ = this.view;
    this.controls = new Controls(canvas, this.view);
    this.hud = new Hud(this.sim, this.view, start.names ?? []);
    this.bot = start.bot ? (this.sim.wow ? new KiteBot(this.sim) : new Bot(this.sim, this.sim.localHero)) : null;
    this.companions = (start.botHeroes ?? []).filter((i) => i > 0 && i < this.sim.heroes.length).map((index) => ({ index, bot: new Bot(this.sim, index, 0) }));
    this.partyInputs = this.sim.heroes.map(() => []);
    this.loop();
  }

  private unbind: () => void = () => undefined;

  private loop(): void {
    let last = performance.now();
    this.waitUntil = last + 8000;
    let acc = 0;
    let endedAt = -1;
    const frame = (now: number) => {
      if (this.stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      // Steering first, every frame: turning and the camera never wait for a simulation step.
      const live = this.bot ? null : this.controls.frame(dt);
      const leaderWaits = this.start.net?.role === 'leader' && !this.start.net.sync.allPresent() && now < this.waitUntil;
      if (leaderWaits) acc = 0;
      while (acc >= TICK_SECONDS) {
        acc -= TICK_SECONDS;
        if (this.sim.status !== 'running') break;
        this.tick(acc);
      }
      // A member waiting for the leader: catch up if frames pile up, so the delay stays short.
      const net = this.start.net;
      if (net?.role === 'member' && this.sim.status === 'running') {
        while (net.sync.buffered > 6) this.playFrame(net.sync);
        // Waiting with nothing to play: ask again now and then (a lost start or end).
        if (net.sync.buffered === 0 && now - this.lastAsk > 1000) {
          this.lastAsk = now;
          net.sync.hello();
          net.sync.askFromStart();
          if (net.sync.ended) net.sync.askForTail();
        }
        if (net.sync.ended === 'abandoned') {
          this.stop();
          this.start.onAbandon?.();
          return;
        }
      }
      const alpha = this.sim.status === 'running' ? acc / TICK_SECONDS : 1;
      // A group member's hero answers a little later (the leader's word counts), so it isn't drawn ahead.
      this.view.render(alpha, dt, net?.role === 'member' ? null : live);
      this.hud.update(alpha, dt);
      if (this.sim.status !== 'running') {
        if (endedAt < 0) endedAt = now;
        // Let the victory or defeat land for a moment before the result.
        if (now - endedAt > 900) {
          const net = this.start.net;
          if (net?.role === 'leader') {
            net.sync.flush(this.sim.tick);
            net.sync.end('finished');
          }
          const partyInputs = net?.role === 'leader' ? net.sync.recording : this.sim.heroes.length > 1 ? this.partyInputs : undefined;
          const result: RaidResult = { outcome: this.sim.outcome(), sim: this.sim, inputs: this.inputs, ...(partyInputs ? { partyInputs } : {}) };
          this.stop();
          this.start.onEnd(result);
          return;
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** One fixed step: gather every hero's input (here, from bots or over the network) and step. */
  private tick(rest: number): void {
    const local = this.bot ? this.bot.input() : this.controls.sample(this.sim, rest);
    this.inputs.push(local);
    const net = this.start.net;
    if (net?.role === 'member') {
      net.sync.pushLocal(local);
      this.playFrame(net.sync);
      return;
    }
    let inputs: TickInput[];
    if (net?.role === 'leader') inputs = net.sync.gather(local);
    else {
      inputs = this.sim.heroes.map(() => NO_INPUT);
      inputs[this.sim.localHero] = local;
      for (const c of this.companions) inputs[c.index] = c.bot.input();
    }
    this.apply(inputs);
    if (net?.role === 'leader') net.sync.stepped(this.sim.tick, inputs, () => this.sim.stateHash());
  }

  /** A member plays the leader's next frame, if it has come. */
  private playFrame(sync: MemberSync): void {
    const f = sync.take();
    if (!f) return;
    this.apply(f);
    sync.check(this.sim.tick, () => this.sim.stateHash());
  }

  private apply(inputs: TickInput[]): void {
    inputs.forEach((x, i) => this.partyInputs[i]?.push(x));
    this.view.beforeStep();
    const events = this.sim.step(inputs.length === 1 ? (inputs[0] as TickInput) : inputs);
    this.dispatch(events);
  }

  private dispatch(events: SimEvent[]): void {
    const { mine, others } = splitEvents(events, this.sim.localHero);
    this.view.handleEvents(mine);
    if (others.length > 0) this.view.handlePartyEvents(others);
    this.hud.handleEvents(mine);
    sfx.handle(mine);
  }

  resize(): void {
    this.view.resize();
  }

  /** Ends the raid without a result (e.g. the player gave up). */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    const net = this.start.net;
    if (net?.role === 'leader' && this.sim.status === 'running') net.sync.end('abandoned');
    if (net?.role === 'member') net.sync.leave();
    this.unbind();
    this.controls.dispose();
    this.hud.hide();
    this.view.dispose();
  }

  get raidSim(): RaidSim {
    return this.sim;
  }
}

/** Attract mode: the autopilot plays a castle behind the menus. */
export class PreviewRunner {
  private stopped = false;
  private view: RaidRenderer | null = null;

  constructor(
    private gl: THREE.WebGLRenderer,
    private castle: () => Castle,
  ) {
    this.startRun();
  }

  private startRun(): void {
    const sim = new RaidSim(this.castle(), { seed: (Date.now() & 0xffff) >>> 0, profile: 'standard', classId: CLASS_IDS[Math.floor(Math.random() * CLASS_IDS.length)] ?? 'warrior' });
    const view = new RaidRenderer(this.gl, sim);
    const bot = new Bot(sim);
    this.view = view;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      if (this.stopped || this.view !== view) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= TICK_SECONDS) {
        acc -= TICK_SECONDS;
        if (sim.status !== 'running') break;
        view.beforeStep();
        view.handleEvents(sim.step(bot.input()));
      }
      view.render(acc / TICK_SECONDS, dt);
      if (sim.status !== 'running') {
        view.dispose();
        this.startRun();
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  resize(): void {
    this.view?.resize();
  }

  stop(): void {
    this.stopped = true;
    this.view?.dispose();
    this.view = null;
  }
}
