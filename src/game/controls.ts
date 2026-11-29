// Turns keyboard, mouse and touch into one TickInput per simulation tick.
// PC: WASD/arrows to move, mouse to aim, left click or J to strike, Space/Shift to dash.
// Tablet: virtual joystick on the left, Strike and Dash buttons on the right,
// strikes aim automatically at the nearest monster in front of you.

import { makeInput, type TickInput } from '../core/sim/input';
import type { RaidSim } from '../core/sim/raidSim';

export interface AimSource {
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null;
}

const AUTO_AIM_RANGE = 3;

export class Controls {
  private keys = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  private mouseDown = false;
  /** Presses are latched until the next tick consumes them, so quick taps are never lost. */
  private attackLatched = false;
  private dashLatched = false;
  private stick = { active: false, id: -1, cx: 0, cy: 0, x: 0, y: 0 };
  private touchAttack = false;
  private usingTouch = false;
  private cleanup: (() => void)[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private aim: AimSource,
  ) {
    this.listen(window, 'keydown', (e) => this.onKey(e as KeyboardEvent, true));
    this.listen(window, 'keyup', (e) => this.onKey(e as KeyboardEvent, false));
    this.listen(window, 'blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    this.listen(canvas, 'mousemove', (e) => {
      const m = e as MouseEvent;
      this.mouse = { x: m.clientX, y: m.clientY };
      this.usingTouch = false;
    });
    this.listen(canvas, 'mousedown', (e) => {
      if ((e as MouseEvent).button !== 0) return;
      this.mouseDown = true;
      this.attackLatched = true;
    });
    this.listen(window, 'mouseup', () => (this.mouseDown = false));
    this.listen(canvas, 'contextmenu', (e) => e.preventDefault());
    this.setupTouch();
  }

  get touchMode(): boolean {
    return this.usingTouch;
  }

  /** Called once per simulation tick. */
  sample(sim: RaidSim): TickInput {
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.stick.active) {
      mx = this.stick.x;
      my = this.stick.y;
    }

    const attack = this.attackLatched || this.mouseDown || this.keys.has('KeyJ') || this.touchAttack;
    const dash = this.dashLatched;
    this.attackLatched = false;
    this.dashLatched = false;

    let ax = 0;
    let ay = 0;
    const h = sim.hero;
    if (this.mouse && !this.usingTouch) {
      const p = this.aim.screenToWorld(this.mouse.x, this.mouse.y);
      if (p) {
        ax = p.x - h.x;
        ay = p.y - h.y;
      }
    } else if (attack) {
      const target = this.autoAim(sim, mx, my);
      if (target) {
        ax = target.x - h.x;
        ay = target.y - h.y;
      }
    }
    return makeInput(mx, my, ax, ay, attack, dash);
  }

  /** Nearest living monster within reach, preferring those in front. */
  private autoAim(sim: RaidSim, mx: number, my: number): { x: number; y: number } | null {
    const h = sim.hero;
    const len = Math.hypot(mx, my);
    const fx = len > 0.1 ? mx / len : h.fx;
    const fy = len > 0.1 ? my / len : h.fy;
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (const m of sim.monsters) {
      if (m.mode === 'dead') continue;
      const dx = m.x - h.x;
      const dy = m.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > AUTO_AIM_RANGE) continue;
      const facing = d > 0 ? (dx * fx + dy * fy) / d : 1;
      const score = d - facing * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = { x: m.x, y: m.y };
      }
    }
    return best;
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (down && (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight')) {
      if (!e.repeat) this.dashLatched = true;
      e.preventDefault();
    }
    if (down && e.code === 'KeyJ' && !e.repeat) this.attackLatched = true;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }

  private setupTouch(): void {
    const zone = document.getElementById('stick-zone');
    const base = document.getElementById('stick-base');
    const knob = document.getElementById('stick-knob');
    const attackBtn = document.getElementById('btn-attack');
    const dashBtn = document.getElementById('btn-dash');
    const controls = document.getElementById('touch-controls');
    if (!zone || !base || !knob || !attackBtn || !dashBtn || !controls) return;

    const showTouch = () => {
      this.usingTouch = true;
      controls.classList.remove('hidden');
    };
    this.listen(window, 'touchstart', showTouch, { passive: true });
    if (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches) showTouch();

    const RADIUS = 55;
    const updateKnob = () => {
      knob.style.transform = `translate(${this.stick.x * RADIUS}px, ${this.stick.y * RADIUS}px)`;
    };
    this.listen(zone, 'pointerdown', (ev) => {
      const e = ev as PointerEvent;
      const rect = base.getBoundingClientRect();
      this.stick = { active: true, id: e.pointerId, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, x: 0, y: 0 };
      zone.setPointerCapture(e.pointerId);
      this.moveStick(e.clientX, e.clientY, RADIUS);
      updateKnob();
    });
    this.listen(zone, 'pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (!this.stick.active || e.pointerId !== this.stick.id) return;
      this.moveStick(e.clientX, e.clientY, RADIUS);
      updateKnob();
    });
    const endStick = (ev: Event) => {
      if ((ev as PointerEvent).pointerId !== this.stick.id) return;
      this.stick = { active: false, id: -1, cx: 0, cy: 0, x: 0, y: 0 };
      updateKnob();
    };
    this.listen(zone, 'pointerup', endStick);
    this.listen(zone, 'pointercancel', endStick);

    this.listen(attackBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.touchAttack = true;
      this.attackLatched = true;
      attackBtn.classList.add('pressed');
    });
    const endAttack = () => {
      this.touchAttack = false;
      attackBtn.classList.remove('pressed');
    };
    this.listen(attackBtn, 'pointerup', endAttack);
    this.listen(attackBtn, 'pointercancel', endAttack);
    this.listen(attackBtn, 'pointerleave', endAttack);
    this.listen(dashBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.dashLatched = true;
    });
  }

  private moveStick(px: number, py: number, radius: number): void {
    let dx = (px - this.stick.cx) / radius;
    let dy = (py - this.stick.cy) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    // Small dead zone so a resting thumb does not drift.
    if (len < 0.15) {
      dx = 0;
      dy = 0;
    }
    this.stick.x = dx;
    this.stick.y = dy;
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.cleanup.push(() => target.removeEventListener(type, fn, opts));
  }

  dispose(): void {
    for (const off of this.cleanup) off();
    this.cleanup = [];
  }
}
