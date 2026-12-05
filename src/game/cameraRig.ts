// The raid camera. Two modes, switched with V or the camera button:
//  - "Oversikt" (Torchlight/Diablo): from above at an angle. It glides after
//    the hero and looks a little ahead of where you're going. Q/E turn it in
//    45° steps, right-drag turns it freely; wheel, + / − or a pinch zooms.
//  - "Bak helten" (WoW): behind the hero, following where the hero faces.
//    Hold the right mouse to steer with the mouse (mouselook); left-drag looks
//    around without turning the hero; it swings back when you walk.
// Left mouse in "Oversikt" is for walking and fighting (see controls.ts).

import * as THREE from 'three';

export type CameraMode = 'iso' | 'third';

// v2: the camera sits closer by default (Torchlight-style), so old saved zooms are dropped.
const KEY = 'rek.camera.v2';
interface Saved {
  mode: CameraMode;
  isoZoom: number;
  thirdZoom: number;
}

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { mode: s.mode === 'third' ? 'third' : 'iso', isoZoom: s.isoZoom ?? 0.72, thirdZoom: s.thirdZoom ?? 6 };
  } catch {
    return { mode: 'iso', isoZoom: 0.72, thirdZoom: 6 };
  }
}

const ISO_OFFSET = new THREE.Vector3(0, 12.5, 9);
const DRAG_PX = 6;

export class CameraRig {
  mode: CameraMode;
  /** Turn around the hero, radians. 0 = looking north, as the map is drawn. */
  yaw = 0;
  /** Where the yaw is heading (Q/E steps glide there). */
  private yawGoal: number | null = null;
  /** Looking a little ahead of the hero (smoothed). */
  private lead = new THREE.Vector3();
  private lastHero: { x: number; y: number } | null = null;
  /** Right mouse held: mouselook in "Bak helten". */
  rightHeld = false;
  /** Left-drag in "Bak helten": free look; the camera swings back when you move. */
  private freeLook = false;
  private pitch = 0.42;
  private isoZoom: number;
  private thirdZoom: number;
  private focus = new THREE.Vector3();
  private pointers = new Map<number, { x: number; y: number; startX: number; startY: number; button: number }>();
  private dragging = false;
  private pinch: { dist: number; angle: number } | null = null;
  private cleanup: (() => void)[] = [];
  private listeners = new Set<(mode: CameraMode) => void>();

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLElement,
  ) {
    const s = load();
    this.mode = s.mode;
    this.isoZoom = s.isoZoom;
    this.thirdZoom = s.thirdZoom;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };
    on(canvas, 'wheel', (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY > 0 ? 1.1 : 1 / 1.1);
    }, { passive: false });
    on(canvas, 'pointerdown', (e) => {
      // Touch on the joystick or buttons never reaches the canvas.
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, button: e.button });
      if (this.pointers.size === 1) this.dragging = false;
      if (e.button === 2) this.rightHeld = true;
      if (this.pointers.size === 2) this.pinch = this.pinchState();
    });
    on(window, 'pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size >= 2) {
        const now = this.pinchState();
        if (this.pinch && now) {
          this.zoomBy(this.pinch.dist / Math.max(1, now.dist));
          this.yaw += now.angle - this.pinch.angle;
        }
        this.pinch = now;
        this.dragging = true;
        return;
      }
      // A single finger is for the joystick and taps.
      if (e.pointerType === 'touch') return;
      // Overview: the left mouse walks and fights; only right/middle drags turn the camera.
      // Behind the hero: right-drag steers (mouselook), left-drag looks around.
      const turns = p.button === 2 || p.button === 1 || this.mode === 'third';
      if (!turns) return;
      if (!this.dragging && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > DRAG_PX) this.dragging = true;
      if (this.dragging) {
        this.yawGoal = null;
        this.yaw -= dx * 0.008;
        if (this.mode === 'third') {
          this.pitch = Math.max(0.12, Math.min(1.2, this.pitch + dy * 0.006));
          if (p.button === 0) this.freeLook = true;
        }
      }
    });
    const up = (e: PointerEvent) => {
      if (e.button === 2) this.rightHeld = false;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
    };
    on(window, 'pointerup', up);
    on(window, 'pointercancel', up);
    on(window, 'keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'KeyV') this.toggle();
      // Overview: Q/E turn the camera a quarter-step (in "Bak helten" they strafe).
      if (this.mode === 'iso' && !e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE')) this.turnStep(e.code === 'KeyQ' ? 1 : -1);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomBy(1 / 1.15);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomBy(1.15);
    });
  }

  /** Glides the camera 45° around the hero. */
  turnStep(dir: number): void {
    const base = this.yawGoal ?? this.yaw;
    this.yawGoal = Math.round((base + (dir * Math.PI) / 4) / (Math.PI / 4)) * (Math.PI / 4);
  }

  /** Behind the hero: swing the camera to look the way the hero faces (unless the player is looking around). */
  follow(heading: number, moving: boolean, dt: number): void {
    if (this.mode !== 'third') return;
    if (this.rightHeld) {
      this.freeLook = false;
      return;
    }
    if (moving) this.freeLook = false;
    if (this.freeLook) return;
    let d = heading - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * (moving ? 5 : 2.5));
  }

  /** True if the last press turned into a camera drag (so it isn't a click). */
  wasDrag(): boolean {
    return this.dragging;
  }

  private pinchState(): { dist: number; angle: number } | null {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return null;
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  zoomBy(f: number): void {
    if (this.mode === 'iso') this.isoZoom = Math.max(0.45, Math.min(2.4, this.isoZoom * f));
    else this.thirdZoom = Math.max(3, Math.min(14, this.thirdZoom * f));
    this.save();
  }

  toggle(): void {
    this.mode = this.mode === 'iso' ? 'third' : 'iso';
    this.save();
    for (const fn of this.listeners) fn(this.mode);
  }

  onChange(fn: (mode: CameraMode) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: this.mode, isoZoom: this.isoZoom, thirdZoom: this.thirdZoom }));
    } catch {
      // Private mode: fine.
    }
  }

  /** Turns a stick or WASD vector (x right, y down the screen) into a world direction. */
  toWorld(mx: number, my: number): { x: number; y: number } {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return { x: mx * c + my * s, y: -mx * s + my * c };
  }

  /** Where the camera looks (the hero, smoothed), on the floor. */
  get target(): THREE.Vector3 {
    return this.focus;
  }

  update(heroX: number, heroY: number, dt: number, snap = false): void {
    // Q/E steps glide.
    if (this.yawGoal !== null) {
      const d = this.yawGoal - this.yaw;
      this.yaw += d * Math.min(1, dt * 8);
      if (Math.abs(d) < 0.002) {
        this.yaw = this.yawGoal;
        this.yawGoal = null;
      }
    }
    // Overview: look a little ahead of where the hero is going.
    if (this.lastHero && dt > 0) {
      const vx = (heroX - this.lastHero.x) / dt;
      const vy = (heroY - this.lastHero.y) / dt;
      const ahead = this.mode === 'iso' ? 0.45 : 0;
      this.lead.lerp(new THREE.Vector3(vx * ahead, 0, vy * ahead), Math.min(1, dt * 2.5));
    }
    this.lastHero = { x: heroX, y: heroY };
    const want = new THREE.Vector3(heroX + this.lead.x, 0, heroY + this.lead.z);
    if (snap) this.focus.copy(want);
    else this.focus.lerp(want, Math.min(1, dt * (this.mode === 'third' ? 14 : 7)));
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    if (this.mode === 'iso') {
      const off = ISO_OFFSET.clone().multiplyScalar(this.isoZoom).applyQuaternion(q);
      this.camera.position.copy(this.focus).add(off);
      this.camera.lookAt(this.focus.x, 0.6, this.focus.z);
    } else {
      const d = this.thirdZoom;
      const off = new THREE.Vector3(0, Math.sin(this.pitch) * d, Math.cos(this.pitch) * d).applyQuaternion(q);
      this.camera.position.set(this.focus.x + off.x, 1.3 + off.y, this.focus.z + off.z);
      this.camera.lookAt(this.focus.x, 1.1, this.focus.z);
    }
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
  }
}
