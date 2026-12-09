// Turns keyboard, mouse and touch into one TickInput per simulation tick.
//
// WoW controls, with a third-person camera (cameraRig.ts):
//  - W/S forward and back (back at 60 % speed), A/D turn, Q/E strafe.
//  - Hold the right mouse to steer: the hero turns with the camera and A/D strafe.
//  - Hold both mouse buttons to run forward. Num Lock (or Å) runs on its own.
//  - Left click selects a target, right click on an enemy attacks it; Tab picks
//    the next enemy in front of you, Esc clears the target.
//  - 1–4 and Shift+1–4 cast, F attacks, V dashes, Space jumps, R drinks, X swaps spec.
// Tablet: joystick on the left (the hero turns to where it walks), drag with
// the other thumb to turn the camera; Mål / Angrip / Dash / Drikk and the bar.

import { MONSTERS } from '../core/content';
import { encodeTarget, nearestEnemy, targetableTrap } from '../core/sim/combat';
import { makeInput, type TickInput } from '../core/sim/input';
import type { RaidSim } from '../core/sim/raidSim';
import type { TargetRef } from '../core/sim/state';

export interface AimSource {
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null;
  /** Turns the stick vector to follow the camera. */
  moveToWorld?(mx: number, my: number): { x: number; y: number };
  /** True if the press that just ended turned the camera. */
  wasCameraDrag?(): boolean;
  /** The camera: its turn and which mouse buttons are held. */
  cameraControl?: {
    yaw: number;
    rightHeld: boolean;
    leftHeld: boolean;
    follow(heading: number, moving: boolean, dt: number): void;
  };
  /** A little hop (just for show; the simulation has no jumping). */
  jump?(): void;
}

/** WoW turning speed with A/D (radians per tick at 20 Hz: 180° a second). */
const TURN_PER_TICK = Math.PI / 20;

/** How far Tab looks for targets. */
const TAB_RANGE = 16;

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
  /** Which way the hero faces (same convention as the camera's yaw). */
  heading: number | null = null;
  private autorun = false;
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
    this.listen(window, 'mouseup', (e) => {
      const m = e as MouseEvent;
      if (m.target !== canvas) return;
      if (m.button !== 0 && m.button !== 2) return;
      // A drag turned the camera; only a click picks what's under the cursor.
      if (this.aim.wasCameraDrag?.()) return;
      // Like WoW: a left click only selects, a right click on an enemy attacks it.
      this.clickLatched = { x: m.clientX, y: m.clientY, attack: m.button === 2 };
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
    const k = (c: string) => this.keys.has(c);
    const cam = this.aim.cameraControl;
    if (this.heading === null) this.heading = cam?.yaw ?? 0;
    if (this.stick.active) {
      // Tablet: walk where the stick points (relative to the camera) and face that way.
      let sx = this.stick.x;
      let sy = this.stick.y;
      if (this.aim.moveToWorld) ({ x: sx, y: sy } = this.aim.moveToWorld(sx, sy));
      mx = sx;
      my = sy;
      if (Math.hypot(sx, sy) > 0.2) this.heading = Math.atan2(-sx, -sy);
      cam?.follow(this.heading, Math.hypot(sx, sy) > 0.2, 1 / 20);
    } else {
      // W/S along the heading, A/D turn (strafe with the right mouse), Q/E strafe.
      if (cam?.rightHeld) this.heading = cam.yaw;
      let fwd = 0;
      let side = 0;
      const both = !!cam?.rightHeld && !!cam?.leftHeld;
      if (k('KeyW') || k('ArrowUp') || both) fwd += 1;
      if (k('KeyS') || k('ArrowDown')) fwd -= 1;
      if (fwd !== 0) this.autorun = false;
      if (this.autorun) fwd = 1;
      if (k('KeyQ')) side -= 1;
      if (k('KeyE')) side += 1;
      const left = k('KeyA') || k('ArrowLeft');
      const right = k('KeyD') || k('ArrowRight');
      if (cam?.rightHeld) {
        if (left) side -= 1;
        if (right) side += 1;
      } else {
        if (left) this.heading += TURN_PER_TICK;
        if (right) this.heading -= TURN_PER_TICK;
      }
      // Forward for heading h is (−sin h, −cos h) on the map; right is (cos h, −sin h).
      const sn = Math.sin(this.heading);
      const cs = Math.cos(this.heading);
      mx = -sn * fwd + cs * side;
      my = -cs * fwd - sn * side;
      // Walking backwards is slower, as in WoW.
      if (fwd < 0 && side === 0) {
        mx *= 0.6;
        my *= 0.6;
      }
      cam?.follow(this.heading, fwd !== 0 || side !== 0 || left || right, 1 / 20);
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
        if (this.clickLatched.attack && picked.kind === 'trap') attack = true;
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
    // The hero looks where it's heading (not at the mouse).
    const ax = -Math.sin(this.heading);
    const ay = -Math.cos(this.heading);
    return makeInput(mx, my, ax, ay, { attack, skill, dash, potion, ability, swap, target });
  }

  /** Tab: the next enemy, those in front of you first (like WoW), nearest first; skips the current target. */
  private cycleTarget(sim: RaidSim): TargetRef | null {
    const h = sim.hero;
    const fx = -Math.sin(this.heading ?? 0);
    const fy = -Math.cos(this.heading ?? 0);
    const list = sim.monsters
      .filter((m) => m.mode !== 'dead' && !m.reserve && m.mode !== 'dormant' && Math.hypot(m.x - h.x, m.y - h.y) <= TAB_RANGE + MONSTERS[m.type].radius)
      .map((m) => {
        const dx = m.x - h.x;
        const dy = m.y - h.y;
        const d = Math.hypot(dx, dy);
        const inFront = d < 0.01 || (dx * fx + dy * fy) / d > 0.5;
        return { id: m.id, d: d - (m.aware ? 2 : 0) + (inFront ? 0 : 100) };
      })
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
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (down && e.code === 'KeyV' && !e.repeat) this.dashLatched = true;
    if (down && e.code === 'Space') {
      if (!e.repeat) this.aim.jump?.();
      e.preventDefault();
    }
    if (down && !e.repeat && (e.code === 'NumLock' || e.code === 'BracketLeft')) this.autorun = !this.autorun;
    if (down && (e.code === 'KeyF' || e.code === 'KeyJ') && !e.repeat) this.attackLatched = true;
    if (down && (e.code === 'KeyR' || e.code === 'KeyH') && !e.repeat) this.potionLatched = true;
    if (down && /^Digit[1-8]$/.test(e.code)) {
      // 1–4, and Shift+1–4 for slots 5–8 (5–8 work too).
      // Holding a key keeps pressing it (and the engine queues it near the end of the GCD).
      const n = Number(e.code.slice(5));
      this.abilityLatched = n <= 4 && e.shiftKey ? n + 4 : n;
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
