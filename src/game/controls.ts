// Turns keyboard, mouse and touch into one TickInput per simulation tick.
// WoW-style: pick a target (click it, or Tab through the nearest), start
// auto-attacking (F, right click, or clicking an enemy), cast with 1–0.
// WASD/arrows move (and break casts), Space/Shift dash, Q drink, X swap spec,
// Esc clears the target. Tablet: joystick left; Mål / Angrip / Dash / Drikk
// and the action bar on the right.

import { MONSTERS } from '../core/content';
import { encodeTarget, nearestEnemy, targetableTrap } from '../core/sim/combat';
import { makeInput, type TickInput } from '../core/sim/input';
import type { RaidSim } from '../core/sim/raidSim';
import type { TargetRef } from '../core/sim/state';

export interface AimSource {
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null;
  /** Turns the stick / WASD vector to follow the camera. */
  moveToWorld?(mx: number, my: number): { x: number; y: number };
  /** True if the press that just ended turned the camera. */
  wasCameraDrag?(): boolean;
}

/** How far Tab looks for targets. */
const TAB_RANGE = 14;

export class Controls {
  private keys = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  /** Presses are latched until the next tick consumes them, so quick taps are never lost. */
  private attackLatched = false;
  private dashLatched = false;
  private skillLatched = false;
  private abilityLatched = 0;
  private swapLatched = false;
  private potionLatched = false;
  private tabLatched = false;
  private clearLatched = false;
  private clickLatched: { x: number; y: number; attack: boolean } | null = null;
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
    });
    this.listen(canvas, 'mousemove', (e) => {
      const m = e as MouseEvent;
      this.mouse = { x: m.clientX, y: m.clientY };
      this.usingTouch = false;
    });
    this.listen(canvas, 'mouseup', (e) => {
      const m = e as MouseEvent;
      if (m.button !== 0 && m.button !== 2) return;
      // A drag turned the camera; only a click picks what's under the cursor (and attacks an enemy).
      if (this.aim.wasCameraDrag?.()) return;
      this.clickLatched = { x: m.clientX, y: m.clientY, attack: true };
    });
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
    if (this.aim.moveToWorld && (mx !== 0 || my !== 0)) {
      const w = this.aim.moveToWorld(mx, my);
      mx = w.x;
      my = w.y;
    }

    let attack = this.attackLatched || this.touchAttack;
    const dash = this.dashLatched;
    const skill = this.skillLatched;
    const potion = this.potionLatched;
    const ability = this.abilityLatched;
    const swap = this.swapLatched;
    let target = 0;
    if (this.clearLatched) target = 255;
    if (this.tabLatched) {
      const next = this.cycleTarget(sim);
      if (next) target = encodeTarget(next);
    }
    if (this.clickLatched) {
      const p = this.aim.screenToWorld(this.clickLatched.x, this.clickLatched.y);
      const picked = p ? this.pickAt(sim, p.x, p.y) : null;
      if (picked) {
        target = encodeTarget(picked);
        if (this.clickLatched.attack && picked.kind === 'monster') attack = true;
        if (picked.kind === 'trap') attack = true;
      }
    }
    // A spell with nothing selected: take the nearest enemy (like WoW's auto-target).
    if ((ability > 0 || skill) && !sim.hero.target && target === 0) {
      const near = nearestEnemy(sim, 10);
      if (near) target = encodeTarget(near);
    }
    this.attackLatched = false;
    this.dashLatched = false;
    this.skillLatched = false;
    this.potionLatched = false;
    this.abilityLatched = 0;
    this.swapLatched = false;
    this.tabLatched = false;
    this.clearLatched = false;
    this.clickLatched = null;

    let ax = 0;
    let ay = 0;
    const h = sim.hero;
    if (this.mouse && !this.usingTouch) {
      const p = this.aim.screenToWorld(this.mouse.x, this.mouse.y);
      if (p) {
        ax = p.x - h.x;
        ay = p.y - h.y;
      }
    }
    return makeInput(mx, my, ax, ay, { attack, skill, dash, potion, ability, swap, target });
  }

  /** Tab: the next enemy by distance (nearest first), skipping the current target. */
  private cycleTarget(sim: RaidSim): TargetRef | null {
    const h = sim.hero;
    const list = sim.monsters
      .filter((m) => m.mode !== 'dead' && !m.reserve && m.mode !== 'dormant' && Math.hypot(m.x - h.x, m.y - h.y) <= TAB_RANGE + MONSTERS[m.type].radius)
      .map((m) => ({ id: m.id, d: Math.hypot(m.x - h.x, m.y - h.y) - (m.aware ? 2 : 0) }))
      .sort((a, b) => a.d - b.d);
    if (list.length === 0) return null;
    const cur = h.target?.kind === 'monster' ? list.findIndex((x) => x.id === h.target!.id) : -1;
    return { kind: 'monster', id: list[(cur + 1) % list.length]!.id };
  }

  /** The monster (or breakable trap) closest to a clicked point. */
  private pickAt(sim: RaidSim, x: number, y: number): TargetRef | null {
    let best: TargetRef | null = null;
    let bestD = Infinity;
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.reserve) continue;
      const d = Math.hypot(m.x - x, m.y - y) - MONSTERS[m.type].radius;
      if (d < 0.9 && d < bestD) {
        bestD = d;
        best = { kind: 'monster', id: m.id };
      }
    }
    if (best) return best;
    for (const t of sim.traps) {
      if (!targetableTrap(t)) continue;
      const d = Math.hypot(t.tx + 0.5 - x, t.ty + 0.5 - y);
      if (d < 0.9 && d < bestD) {
        bestD = d;
        best = { kind: 'trap', id: t.id };
      }
    }
    return best;
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (down && (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight')) {
      if (!e.repeat) this.dashLatched = true;
      e.preventDefault();
    }
    if (down && (e.code === 'KeyF' || e.code === 'KeyJ') && !e.repeat) this.attackLatched = true;
    if (down && (e.code === 'KeyQ' || e.code === 'KeyR') && !e.repeat) this.potionLatched = true;
    if (down && /^Digit[0-9]$/.test(e.code)) {
      // Holding a key keeps pressing it (and the engine queues it near the end of the GCD).
      const n = Number(e.code.slice(5));
      this.abilityLatched = n === 0 ? 10 : n;
    }
    if (down && !e.repeat && e.code === 'Tab') {
      this.tabLatched = true;
      e.preventDefault();
    }
    if (down && !e.repeat && e.code === 'Escape') this.clearLatched = true;
    if (down && !e.repeat && e.code === 'KeyX') this.swapLatched = true;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }

  private setupTouch(): void {
    const zone = document.getElementById('stick-zone');
    const base = document.getElementById('stick-base');
    const knob = document.getElementById('stick-knob');
    const attackBtn = document.getElementById('btn-attack');
    const targetBtn = document.getElementById('btn-target');
    const dashBtn = document.getElementById('btn-dash');
    const potionBtn = document.getElementById('btn-potion');
    const controls = document.getElementById('touch-controls');
    const hud = document.getElementById('hud');
    const bar = document.querySelector('.ability-bar');
    if (bar) {
      // Ability and swap buttons (built by the HUD), for mouse and touch.
      this.listen(bar, 'pointerdown', (ev) => {
        const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-slot],[data-swap]');
        if (!el) return;
        ev.preventDefault();
        if (el.dataset.swap !== undefined) this.swapLatched = true;
        else this.abilityLatched = Number(el.dataset.slot);
      });
    }
    if (!zone || !base || !knob || !attackBtn || !dashBtn || !potionBtn || !controls) return;

    const showTouch = () => {
      this.usingTouch = true;
      controls.classList.remove('hidden');
      hud?.classList.add('touch');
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
    if (targetBtn) {
      this.listen(targetBtn, 'pointerdown', (e) => {
        e.preventDefault();
        this.tabLatched = true;
      });
    }
    this.listen(dashBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.dashLatched = true;
    });
    this.listen(potionBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.potionLatched = true;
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
