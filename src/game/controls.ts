// Turns keyboard, mouse and touch into one TickInput per simulation tick.
//
// WoW controls, with a third-person camera (cameraRig.ts):
//  - W/S forward and back (back at 60 % speed), A/D turn, Q/E strafe.
//  - Hold the right mouse to steer: the hero turns with the camera and A/D strafe.
//  - Hold both mouse buttons to run forward. Num Lock (or Å) runs on its own.
//  - Left click selects a target, right click on an enemy attacks it; Tab picks
//    the next enemy in front of you, Esc clears the target.
//  - Space jumps. C, or a direction tapped twice, rolls that way; holding Shift sprints.
//  - 1–4 and Shift+1–4 cast, F strikes (enemies, barrels, crates), R drinks, X swaps spec.
// Tablet: joystick on the left (the hero turns to where it walks), drag with
// the other thumb to turn the camera; Mål / Angrip / Rull / Drikk and the bar;
// the stick pushed all the way out for a moment sprints.

import { MONSTERS } from '../core/content';
import { encodeTarget, nearestEnemy, targetableTrap } from '../core/sim/combat';
import { makeInput, type TickInput } from '../core/sim/input';
import { TICK_SECONDS } from '../core/rules';
import { hasLineOfSight } from '../core/sim/geometry';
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
  /** Space went down: show the jump at once. */
  jump?(): void;
  /** The enemy (or breakable trap) drawn under a point on the screen. */
  pickTarget?(clientX: number, clientY: number): TargetRef | null;
  /** An ability key went down: show it at once, before the simulation's next step. */
  anticipate?(slot: number): void;
}

/** What the player asks for right now, read every frame (see RaidRenderer.render). */
export interface LiveMove {
  /** Direction on the map times 0–1 (backwards is slower). */
  x: number;
  y: number;
  /** Which way the hero looks. */
  heading: number;
  /** Steps relative to the heading: forward 1 / back −1, right 1 / left −1. */
  fwd: number;
  side: number;
  turning: boolean;
  /** Wants to sprint. */
  sprint: boolean;
  /** Steps taken since the last simulation tick, in seconds of running (so nothing is lost between ticks). */
  aheadX: number;
  aheadY: number;
}

/** WoW turning speed with A/D: 180° a second. */
const TURN_SPEED = Math.PI;

/** How far Tab looks for targets. */
const TAB_RANGE = 16;
const TAB_RANGE_WOW = 40;

export class Controls {
  private keys = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  /** Presses are latched until the next tick consumes them, so quick taps are never lost. */
  private attackLatched = false;
  private dashLatched = false;
  private jumpLatched = false;
  /** When each direction was last tapped, for rolling on the second tap. */
  private tapped = new Map<string, number>();
  /** Which way the roll goes: steps ahead and to the right. */
  private rollWay = { fwd: 1, side: 0 };
  private stickOut = 0;
  private skillLatched = false;
  private abilityLatched = 0;
  /** An ability key held down keeps asking for it, like WoW's press-and-hold casting. */
  private abilityHeld = 0;
  private heldKey = '';
  private live: LiveMove = { x: 0, y: 0, heading: 0, fwd: 0, side: 0, turning: false, sprint: false, aheadX: 0, aheadY: 0 };
  private swapLatched = false;
  private potionLatched = false;
  private tabLatched = false;
  /** Shift + Tab goes back through the ones you had. */
  private backLatched = false;
  /** Enemies Tab has already been to, newest last (WoW never sends you straight back). */
  private visited: number[] = [];
  private overAt = 0;
  private over = -1;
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
      this.abilityHeld = 0;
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
    // No menu if the right button is let go over a bar or button after steering.
    this.listen(window, 'contextmenu', (e) => e.preventDefault());
    this.setupTouch();
  }

  get touchMode(): boolean {
    return this.usingTouch;
  }

  /**
   * Called every frame: turns the hero and the camera, and works out where the
   * player wants to go. Turning here (not once per simulation tick) is what
   * makes steering as smooth as the screen.
   */
  frame(dt: number): LiveMove {
    const k = (c: string) => this.keys.has(c);
    const cam = this.aim.cameraControl;
    if (this.heading === null) this.heading = cam?.yaw ?? 0;
    const live = this.live;
    live.turning = false;
    if (this.stick.active) {
      // Tablet: walk where the stick points (relative to the camera) and face that way.
      let sx = this.stick.x;
      let sy = this.stick.y;
      if (this.aim.moveToWorld) ({ x: sx, y: sy } = this.aim.moveToWorld(sx, sy));
      const on = Math.hypot(sx, sy) > 0.2;
      if (on) this.heading = Math.atan2(-sx, -sy);
      live.x = sx;
      live.y = sy;
      live.fwd = on ? 1 : 0;
      live.side = 0;
      this.stickOut = Math.hypot(this.stick.x, this.stick.y) > 0.97 ? this.stickOut + dt : 0;
      live.sprint = this.stickOut > 0.5;
      cam?.follow(this.heading, on, dt);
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
        if (left) this.heading += TURN_SPEED * dt;
        if (right) this.heading -= TURN_SPEED * dt;
        live.turning = left !== right;
      }
      side = Math.max(-1, Math.min(1, side));
      // Forward for heading h is (−sin h, −cos h) on the map; right is (cos h, −sin h).
      const sn = Math.sin(this.heading);
      const cs = Math.cos(this.heading);
      const len = Math.hypot(fwd, side) || 1;
      // Walking backwards is slower, as in WoW.
      const pace = (fwd < 0 ? 0.64 : 1) / len;
      live.x = (-sn * fwd + cs * side) * pace;
      live.y = (-cs * fwd - sn * side) * pace;
      live.fwd = fwd;
      live.side = side;
      live.sprint = fwd > 0 && (k('ShiftLeft') || k('ShiftRight'));
      cam?.follow(this.heading, fwd !== 0 || side !== 0 || left || right, dt);
    }
    live.heading = this.heading;
    live.aheadX += live.x * dt;
    live.aheadY += live.y * dt;
    return live;
  }

  /**
   * Called once per simulation tick. The tick gets exactly the running done
   * since the last one: let go halfway through and the hero moves half a step,
   * so the simulation always lands where the picture already is.
   * @param rest seconds of this frame that belong to the next tick
   */
  sample(sim: RaidSim, rest = 0): TickInput {
    const live = this.live;
    let mx = (live.aheadX - live.x * rest) / TICK_SECONDS;
    let my = (live.aheadY - live.y * rest) / TICK_SECONDS;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    live.aheadX -= mx * TICK_SECONDS;
    live.aheadY -= my * TICK_SECONDS;
    // Rounding must not pile up into a debt of steps.
    const debt = Math.hypot(live.aheadX, live.aheadY);
    if (debt > 0.1) {
      live.aheadX *= 0.1 / debt;
      live.aheadY *= 0.1 / debt;
    }
    if (this.heading === null) this.heading = this.aim.cameraControl?.yaw ?? 0;
    let attack = this.attackLatched || this.touchAttack;
    const dash = this.dashLatched, jump = this.jumpLatched;
    const skill = this.skillLatched;
    const potion = this.potionLatched;
    const ability = this.abilityLatched || this.abilityHeld;
    const swap = this.swapLatched;
    let target = 0;
    if (this.clearLatched) target = 255;
    if (this.tabLatched || this.backLatched) {
      const next = this.backLatched ? this.lastTarget(sim) : this.cycleTarget(sim);
      if (next) target = encodeTarget(next);
    }
    if (this.clickLatched) {
      // What you see under the cursor; failing that, whatever stands nearest that spot on the floor.
      let picked = this.aim.pickTarget?.(this.clickLatched.x, this.clickLatched.y) ?? null;
      if (!picked) {
        const p = this.aim.screenToWorld(this.clickLatched.x, this.clickLatched.y);
        picked = p ? this.pickAt(sim, p.x, p.y) : null;
      }
      if (picked) {
        target = encodeTarget(picked);
        // Either button on an enemy means the same: have at it.
        attack = true;
      } else if (sim.wow && !this.usingTouch) attack = attack || this.clickLatched.attack;
    }
    // A spell with nothing selected: take the nearest enemy (like WoW's auto-target).
    if ((ability > 0 || skill) && !sim.hero.target && target === 0) {
      const near = nearestEnemy(sim, sim.wow ? 30 : 10);
      if (near) target = encodeTarget(near);
    }
    if (dash) {
      // This step is the roll itself.
      const { fwd, side } = this.rollWay, sn = Math.sin(this.heading), cs = Math.cos(this.heading);
      if (this.stick.active && Math.hypot(live.x, live.y) > 0.2) {
        mx = live.x;
        my = live.y;
      } else {
        mx = -sn * fwd + cs * side;
        my = -cs * fwd - sn * side;
      }
      const l = Math.hypot(mx, my) || 1;
      mx /= l;
      my /= l;
      live.aheadX = live.aheadY = 0;
    }
    this.attackLatched = false;
    this.dashLatched = this.jumpLatched = false;
    this.skillLatched = false;
    this.potionLatched = false;
    this.abilityLatched = 0;
    this.swapLatched = false;
    this.tabLatched = this.backLatched = false;
    this.clearLatched = false;
    this.clickLatched = null;
    // The hero looks where it's heading (not at the mouse).
    const ax = -Math.sin(this.heading);
    const ay = -Math.cos(this.heading);
    return makeInput(mx, my, ax, ay, { attack, skill, dash, jump, sprint: live.sprint, potion, ability, swap, target });
  }

  private leap(): void {
    this.jumpLatched = true;
    this.aim.jump?.();
  }

  /** The way you hold is the way you roll; A and D count even when they only turn you. */
  private roll(): void {
    const k = (c: string) => this.keys.has(c);
    const fwd = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    const side = (k('KeyD') || k('KeyE') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('KeyQ') || k('ArrowLeft') ? 1 : 0);
    this.rollWay = fwd === 0 && side === 0 ? { fwd: 1, side: 0 } : { fwd, side };
    this.dashLatched = true;
  }

  /**
   * Tab, as in WoW: the nearest enemy in front of you that you have not just
   * had. Those already in the fight come first, and only ones you can see.
   */
  private cycleTarget(sim: RaidSim): TargetRef | null {
    const h = sim.hero;
    const yaw = this.aim.cameraControl?.yaw ?? this.heading ?? 0;
    const fx = -Math.sin(yaw), fy = -Math.cos(yaw);
    const reach = sim.wow ? TAB_RANGE_WOW : TAB_RANGE;
    const list = sim.monsters
      .filter((m) => m.mode !== 'dead' && !m.reserve && m.mode !== 'dormant' && Math.hypot(m.x - h.x, m.y - h.y) <= reach + sim.defs[m.type].radius && hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y))
      .map((m) => {
        const dx = m.x - h.x, dy = m.y - h.y, d = Math.hypot(dx, dy);
        const ahead = d < 2.5 || (dx * fx + dy * fy) / d > 0.45;
        return { id: m.id, d: d + (m.aware ? 0 : 12) + (ahead ? 0 : 100), ahead };
      })
      .sort((a, b) => a.d - b.d);
    if (list.length === 0) return null;
    const now = h.target?.kind === 'monster' ? h.target.id : -1;
    if (now >= 0 && this.visited.at(-1) !== now) this.visited.push(now);
    const front = list.filter((x) => x.ahead);
    const pool = front.length > 0 ? front : list;
    let next = pool.find((x) => x.id !== now && !this.visited.includes(x.id));
    if (!next) {
      // Been round them all: start again.
      this.visited = now >= 0 ? [now] : [];
      next = pool.find((x) => x.id !== now) ?? pool[0]!;
    }
    this.visited.push(next.id);
    if (this.visited.length > 24) this.visited.shift();
    return { kind: 'monster', id: next.id };
  }

  /** Shift + Tab: back to the one before. */
  private lastTarget(sim: RaidSim): TargetRef | null {
    const now = sim.hero.target?.kind === 'monster' ? sim.hero.target.id : -1;
    while (this.visited.length > 0) {
      const id = this.visited.pop()!;
      const m = sim.monsters[id];
      if (id !== now && m && m.mode !== 'dead' && !m.reserve) return { kind: 'monster', id };
    }
    return this.cycleTarget(sim);
  }

  /** The enemy under the cursor (looked up a few times a second), and the cursor to match. */
  hovering(now: number): number {
    if (now - this.overAt < 90) return this.over;
    this.overAt = now;
    const ref = this.mouse && !this.usingTouch && !this.aim.cameraControl?.rightHeld ? this.aim.pickTarget?.(this.mouse.x, this.mouse.y) : null;
    this.over = ref?.kind === 'monster' ? ref.id : -1;
    this.canvas.classList.toggle('over-foe', !!ref);
    return this.over;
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
    if (down && e.code === 'Space') {
      if (!e.repeat) this.leap();
      e.preventDefault();
    }
    if (down && !e.repeat && (e.code === 'KeyC' || e.code === 'KeyV')) this.roll();
    if (down && !e.repeat && /^Key[WASDQE]$/.test(e.code)) {
      // The same way twice, quickly: a roll.
      const now = performance.now();
      if (now - (this.tapped.get(e.code) ?? -9999) < 240) {
        this.keys.add(e.code);
        this.roll();
        this.tapped.delete(e.code);
      } else this.tapped.set(e.code, now);
    }
    if (down && !e.repeat && (e.code === 'NumLock' || e.code === 'BracketLeft')) this.autorun = !this.autorun;
    if (down && (e.code === 'KeyF' || e.code === 'KeyJ') && !e.repeat) this.attackLatched = true;
    if (down && (e.code === 'KeyR' || e.code === 'KeyH') && !e.repeat) this.potionLatched = true;
    if (down && /^Digit[1-8]$/.test(e.code)) {
      // 1–4, and Shift+1–4 for slots 5–8 (5–8 work too).
      // Holding the key keeps asking for it (and the engine queues it near the end of the GCD).
      if (!e.repeat) {
        const n = Number(e.code.slice(5));
        this.abilityLatched = this.abilityHeld = n <= 4 && e.shiftKey ? n + 4 : n;
        this.heldKey = e.code;
        this.press(this.abilityLatched);
        this.aim.anticipate?.(this.abilityLatched - 1);
      }
      e.preventDefault();
    }
    if (!down && e.code === this.heldKey) {
      this.abilityHeld = 0;
      this.heldKey = '';
    }
    if (down && !e.repeat && e.code === 'Tab') {
      if (e.shiftKey) this.backLatched = true;
      else this.tabLatched = true;
      e.preventDefault();
    }
    if (down && !e.repeat && e.code === 'Escape') this.clearLatched = true;
    if (down && !e.repeat && e.code === 'KeyX') this.swapLatched = true;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }

  /** Shows the press on the bar at once. */
  private press(slot: number): void {
    const el = document.querySelector<HTMLElement>(`.ability-bar [data-slot="${slot}"]`);
    if (!el) return;
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), 110);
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
        const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-slot],[data-swap],[data-press]');
        if (!el) return;
        ev.preventDefault();
        if (el.dataset.press === 'dash') this.roll();
        else if (el.dataset.press === 'jump') this.leap();
        else if (el.dataset.press === 'potion') this.potionLatched = true;
        else if (el.dataset.swap !== undefined) this.swapLatched = true;
        else {
          this.abilityLatched = Number(el.dataset.slot);
          this.press(this.abilityLatched);
          this.aim.anticipate?.(this.abilityLatched - 1);
        }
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
    const jumpBtn = document.getElementById('btn-jump');
    if (jumpBtn) this.listen(jumpBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.leap();
    });
    this.listen(dashBtn, 'pointerdown', (e) => {
      e.preventDefault();
      this.roll();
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
