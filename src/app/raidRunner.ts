// Runs one raid in the shared canvas: fixed-step simulation, renderer, HUD
// and controls. The React UI starts it and gets the outcome back.

import { CLASS_IDS } from '../core/types';
import type * as THREE from 'three';
import { Bot } from '../core/bot';
import { TICK_SECONDS } from '../core/rules';
import type { TickInput } from '../core/sim/input';
import { RaidSim, type RaidOptions, type RaidOutcome } from '../core/sim/raidSim';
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
}

export interface RaidStart extends RaidOptions {
  castle: Castle;
  /** Let the autopilot play (demo mode). */
  bot?: boolean;
  onEnd: (result: RaidResult) => void;
}

export class RaidRunner {
  private stopped = false;
  private sim: RaidSim;
  private view: RaidRenderer;
  private controls: Controls;
  private hud: Hud;
  private bot: Bot | null;
  private inputs: TickInput[] = [];

  constructor(
    private gl: THREE.WebGLRenderer,
    private canvas: HTMLCanvasElement,
    private start: RaidStart,
  ) {
    this.sim = new RaidSim(start.castle, start);
    this.view = new RaidRenderer(gl, this.sim);
    this.controls = new Controls(canvas, this.view);
    this.hud = new Hud(this.sim, this.view);
    this.bot = start.bot ? new Bot(this.sim) : null;
    const camBtn = document.getElementById('btn-camera');
    const toggle = () => this.view.rig.toggle();
    camBtn?.addEventListener('click', toggle);
    this.unbind = () => camBtn?.removeEventListener('click', toggle);
    this.loop();
  }

  private unbind: () => void = () => undefined;

  private loop(): void {
    let last = performance.now();
    let acc = 0;
    let endedAt = -1;
    const frame = (now: number) => {
      if (this.stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= TICK_SECONDS) {
        acc -= TICK_SECONDS;
        if (this.sim.status !== 'running') break;
        const input = this.bot ? this.bot.input() : this.controls.sample(this.sim);
        this.inputs.push(input);
        this.view.beforeStep();
        const events = this.sim.step(input);
        this.view.handleEvents(events);
        this.hud.handleEvents(events);
        sfx.handle(events);
      }
      this.view.render(this.sim.status === 'running' ? acc / TICK_SECONDS : 1, dt);
      this.hud.update();
      if (this.sim.status !== 'running') {
        if (endedAt < 0) endedAt = now;
        // Let the victory or defeat land for a moment before the result.
        if (now - endedAt > 900) {
          const result = { outcome: this.sim.outcome(), sim: this.sim, inputs: this.inputs };
          this.stop();
          this.start.onEnd(result);
          return;
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  resize(): void {
    this.view.resize();
  }

  /** Ends the raid without a result (e.g. the player gave up). */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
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
