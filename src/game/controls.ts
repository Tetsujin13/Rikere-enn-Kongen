// Turns keyboard, mouse and touch into one TickInput per simulation tick.
//
// Overview camera (Torchlight/Diablo): click or hold the left mouse to walk
// (around walls), click an enemy to run up to it and attack. WASD also walks.
// Behind the hero (WoW): W/S forward and back, A/D turn (strafe while the
// right mouse is held), Q/E strafe, right-drag steers with the mouse.
// Everywhere: Tab / click picks a target, F or right click attacks, 1–0 cast,
// Space/Shift dash, R/H drink, X swap spec, Esc clears the target.
// Tablet: joystick left; Mål / Angrip / Dash / Drikk and the action bar.

import { floorAt, floodDistances } from '../core/castleMap';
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
  /** The camera, for its mode, turn and mouselook. */
  cameraControl?: {
    mode: 'iso' | 'third';
    yaw: number;
    rightHeld: boolean;
    follow(heading: number, moving: boolean, dt: number): void;
  };
}

/** WoW turning speed with A/D (radians per tick at 20 Hz: 180° a second). */
const TURN_PER_TICK = Math.PI / 20;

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
  /** Click-to-move: where we're walking, the left button still held, and the flood towards the goal. */
  private goal: { x: number; y: number } | null = null;
  private holding = false;
  private chase = false;
  private flow: { tile: number; dist: Int32Array } | null = null;
  /** WoW mode: which way the hero faces (same convention as the camera's yaw). */
  heading: number | null = null;
  private lastFloorX = 0;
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
    this.listen(canvas, 'mousedown', (e) => {
      const m = e as MouseEvent;
      // Overview: the left button walks (and attacks what it lands on).
      if (m.button === 0 && this.overview) {
        this.holding = true;
        this.clickLatched = { x: m.clientX, y: m.clientY, attack: true };
      }
    });
    this.listen(window, 'mouseup', (e) => {
      const m = e as MouseEvent;
      if (m.button === 0) this.holding = false;
      if (m.target !== canvas) return;
      if (m.button !== 0 && m.button !== 2) return;
      if (m.button === 0 && this.overview) return;
      // A drag turned the camera; only a click picks what's under the cursor (and attacks an enemy).
      if (this.aim.wasCameraDrag?.()) return;
      // Behind the hero, a left click only selects (like WoW); right click attacks.
      this.clickLatched = { x: m.clientX, y: m.clientY, attack: m.button === 2 || this.overview };
    });
    this.listen(canvas, 'contextmenu', (e) => e.preventDefault());
    this.setupTouch();
  }

  get touchMode(): boolean {
    return this.usingTouch;
  }

  private get overview(): boolean {
    return (this.aim.cameraControl?.mode ?? 'iso') === 'iso';
  }

  /** Called once per simulation tick. */
  sample(sim: RaidSim): TickInput {
    let mx = 0;
    let my = 0;
    const k = (c: string) => this.keys.has(c);
    const cam = this.aim.cameraControl;
    const wow = !!cam && cam.mode === 'third' && !this.stick.active;
    if (wow) {
      // WoW: W/S along the heading, A/D turn (strafe with the right mouse), Q/E strafe.
      if (this.heading === null) this.heading = cam.yaw;
      if (cam.rightHeld) this.heading = cam.yaw;
      let fwd = 0;
      let side = 0;
      if (k('KeyW') || k('ArrowUp')) fwd += 1;
      if (k('KeyS') || k('ArrowDown')) fwd -= 1;
      if (k('KeyQ')) side -= 1;
      if (k('KeyE')) side += 1;
      const left = k('KeyA') || k('ArrowLeft');
      const right = k('KeyD') || k('ArrowRight');
      if (cam.rightHeld) {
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
      cam.follow(this.heading, fwd !== 0 || side !== 0 || left || right, 1 / 20);
      if (mx !== 0 || my !== 0) this.goal = null;
    } else {
      if (k('KeyW') || k('ArrowUp')) my -= 1;
      if (k('KeyS') || k('ArrowDown')) my += 1;
      if (k('KeyA') || k('ArrowLeft')) mx -= 1;
      if (k('KeyD') || k('ArrowRight')) mx += 1;
      if (this.stick.active) {
        mx = this.stick.x;
        my = this.stick.y;
      }
      if (this.aim.moveToWorld && (mx !== 0 || my !== 0)) {
        const w = this.aim.moveToWorld(mx, my);
        mx = w.x;
        my = w.y;
      }
      if (mx !== 0 || my !== 0) {
        this.goal = null;
        this.chase = false;
      }
      this.heading = null;
    }
    // Holding the left mouse: keep walking towards the cursor.
    if (this.holding && this.overview && this.mouse && !this.chase) {
      const p = this.aim.screenToWorld(this.mouse.x, this.mouse.y);
      if (p) this.goal = p;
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
        // Overview: run up to what you clicked.
        if (this.overview && this.clickLatched.attack) {
          this.chase = true;
          this.holding = false;
        }
      } else if (this.overview && p && this.clickLatched.attack) {
        this.goal = p;
        this.chase = false;
      }
    }
    // Stairs or a trap door took the hero to another floor: forget where we were walking.
    const floorX = floorAt(sim.map, sim.hero.x).x0;
    if (floorX !== this.lastFloorX) {
      this.lastFloorX = floorX;
      this.goal = null;
      this.chase = false;
      this.holding = false;
    }
    // Walking to a goal, or up to the target, along the floor (around walls and pillars).
    if (mx === 0 && my === 0 && !this.stick.active) {
      const h = sim.hero;
      let goal = this.goal;
      let stopAt = 0.25;
      if (this.chase) {
        const t = h.target;
        const m = t?.kind === 'monster' ? sim.monsters[t.id] : undefined;
        const tr = t?.kind === 'trap' ? sim.traps.find((x) => x.id === t.id) : undefined;
        if (m && m.mode !== 'dead') {
          goal = { x: m.x, y: m.y };
          stopAt = sim.auto.ranged ? Math.min(6, sim.auto.range ?? 6) - 0.5 : MONSTERS[m.type].radius + 0.95;
        } else if (tr) {
          goal = { x: tr.tx + 0.5, y: tr.ty + 0.5 };
          stopAt = 1.1;
        } else {
          this.chase = false;
          goal = null;
        }
      }
      if (goal) {
        const d = Math.hypot(goal.x - h.x, goal.y - h.y);
        if (d <= stopAt) {
          if (!this.chase && !this.holding) this.goal = null;
        } else {
          const dir = this.stepTowards(sim, goal);
          mx = dir.x;
          my = dir.y;
        }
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
    // Behind the hero, the hero looks where it's heading (not at the mouse).
    if (this.heading !== null) {
      ax = -Math.sin(this.heading);
      ay = -Math.cos(this.heading);
    }
    return makeInput(mx, my, ax, ay, { attack, skill, dash, potion, ability, swap, target });
  }

  /** The next step towards a point: straight when the way is clear, else down the flood from the goal. */
  private stepTowards(sim: RaidSim, goal: { x: number; y: number }): { x: number; y: number } {
    const h = sim.hero;
    const { width, height } = sim.map;
    const gx = Math.floor(goal.x);
    const gy = Math.floor(goal.y);
    const tile = gy * width + gx;
    if (!this.flow || this.flow.tile !== tile) this.flow = { tile, dist: floodDistances(sim.grid.walk, width, height, gx, gy, sim.map.jumpsBack) };
    const dist = this.flow.dist;
    const cx = Math.floor(h.x);
    const cy = Math.floor(h.y);
    const here = dist[cy * width + cx] ?? -1;
    // Unreachable goal (clicked a wall): just head that way.
    if (here < 0) return { x: goal.x - h.x, y: goal.y - h.y };
    if (here <= 1) return { x: goal.x - h.x, y: goal.y - h.y };
    // Look a few steps down the flood and aim at the furthest tile we can see in a straight line.
    let bx = cx;
    let by = cy;
    for (let i = 0; i < 6; i++) {
      let best = dist[by * width + bx] ?? -1;
      let nx = bx;
      let ny = by;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const x = bx + dx;
        const y = by + dy;
        const v = dist[y * width + x] ?? -1;
        // Diagonals only when both sides are open (no cutting corners).
        if (dx !== 0 && dy !== 0 && ((dist[by * width + x] ?? -1) < 0 || (dist[y * width + bx] ?? -1) < 0)) continue;
        if (v >= 0 && v < best) {
          best = v;
          nx = x;
          ny = y;
        }
      }
      if (nx === bx && ny === by) break;
      bx = nx;
      by = ny;
    }
    return { x: bx + 0.5 - h.x, y: by + 0.5 - h.y };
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
    if (down && (e.code === 'KeyR' || e.code === 'KeyH') && !e.repeat) this.potionLatched = true;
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
