// The raid camera: a WoW-style third-person camera.
//
// It sits behind and a little above the hero, looking at the shoulders.
//  - Hold the right mouse: steer (the hero turns with the camera, see controls.ts).
//  - Hold the left mouse: look around without turning the hero; the camera
//    swings back behind the hero when you walk.
//  - Both buttons: run forward (controls.ts).
//  - Wheel or + / −: zoom 2–28 m. A pinch zooms and turns on a tablet.
// Walls and ceilings between the hero and the camera pull it in quickly; it
// eases back out when the way is clear again.

import * as THREE from 'three';

/** Kept for the controls: there is only one camera now. */
export type CameraMode = 'third';

const KEY = 'rek.camera.v4';
const DRAG_PX = 5;
/** Height the camera looks at (the hero's shoulders), metres. */
export const SHOULDER = 1.5;
const MIN_ZOOM = 2;
const MAX_ZOOM = 28;
/** Closest the camera comes to the hero on its own, metres. */
const NEAREST = 4.4;
const MIN_PITCH = -0.35;
const MAX_PITCH = 1.25;

/** How far the camera can go along a line before something is in the way (0–1). */
export type CameraCollider = (from: THREE.Vector3, to: THREE.Vector3) => number;

function load(): { zoom: number; pitch: number } {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { zoom?: number; pitch?: number };
    return { zoom: s.zoom ?? 9, pitch: s.pitch ?? 0.3 };
  } catch {
    return { zoom: 9, pitch: 0.3 };
  }
}

/** Hides and frees the cursor while steering. Not allowed everywhere (some embedded pages): then plain dragging works. */
function lockPointer(el: HTMLElement): void {
  try {
    const r = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
    r?.catch?.(() => undefined);
  } catch {
    // Not allowed here.
  }
}

export class CameraRig {
  readonly mode: CameraMode = 'third';
  /** Turn around the hero, radians. 0 = looking north, as the map is drawn. */
  yaw = 0;
  pitch: number;
  /** Mouse buttons held (right = mouselook, both = run forward). */
  rightHeld = false;
  leftHeld = false;
  /** Left-drag: free look; the camera swings back when you move. */
  private freeLook = false;
  private zoom: number;
  /** Zoom glides to where the wheel put it. */
  private zoomNow: number;
  /** Rooms whose walls can be cut away between you and the camera. */
  cutaway = false;
  /** The camera is inside a wall right now. */
  inWall = false;
  /** The distance actually used after walls pulled the camera in. */
  private dist: number;
  private focus = new THREE.Vector3();
  private pointers = new Map<number, { x: number; y: number; startX: number; startY: number; button: number }>();
  private dragging = false;
  private pinch: { dist: number; angle: number } | null = null;
  private cleanup: (() => void)[] = [];
  collider: CameraCollider | null = null;
  /** The menus place the camera themselves. */
  still: ((camera: THREE.PerspectiveCamera, dt: number) => void) | null = null;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLElement,
  ) {
    const s = load();
    this.zoom = s.zoom;
    this.zoomNow = s.zoom;
    this.pitch = s.pitch;
    this.dist = s.zoom;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      el.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener, opts));
    };
    on(canvas, 'wheel', (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    on(canvas, 'pointerdown', (e) => {
      // Touch on the joystick or buttons never reaches the canvas.
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, button: e.button });
      if (this.pointers.size === 1) this.dragging = false;
      if (this.pointers.size === 2) this.pinch = this.pinchState();
    });
    on(window, 'pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      // With the pointer locked the cursor stands still and only the movement is reported.
      const locked = document.pointerLockElement === canvas;
      const clamp = (v: number) => Math.max(-160, Math.min(160, v));
      const dx = locked ? clamp(e.movementX) : e.clientX - p.x;
      const dy = locked ? clamp(e.movementY) : e.clientY - p.y;
      if (!locked) {
        p.x = e.clientX;
        p.y = e.clientY;
      }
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
      if (!this.dragging && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > DRAG_PX) {
        this.dragging = true;
        // Like WoW: the cursor disappears while you steer, so it never runs into the edge of the screen.
        if (e.pointerType === 'mouse') lockPointer(canvas);
      }
      if (!this.dragging) return;
      // A finger or any mouse button turns the camera; only the right button turns the hero too.
      this.yaw -= dx * 0.0055;
      this.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.pitch + dy * 0.0045));
      if (p.button !== 2 && !this.rightHeld) this.freeLook = true;
    });
    // Which mouse buttons are down. A pointer only reports its first button going down and its
    // last one coming up; the mouse events tell about each, so holding both works.
    const buttons = (e: MouseEvent) => {
      this.rightHeld = (e.buttons & 2) !== 0;
      this.leftHeld = (e.buttons & 1) !== 0;
    };
    on(canvas, 'mousedown', buttons);
    on(window, 'mouseup', (e) => {
      if (this.rightHeld || this.leftHeld) buttons(e);
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0) {
        this.save();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
      }
    };
    on(window, 'pointerup', up);
    on(window, 'pointercancel', up);
    // Losing focus (alt-tab) would leave a button "held".
    on(window, 'blur', () => {
      this.rightHeld = false;
      this.leftHeld = false;
      this.pointers.clear();
    });
    on(window, 'keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomBy(1 / 1.15);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomBy(1.15);
    });
  }

  /** Swings the camera to look the way the hero faces (unless the player is looking around). */
  follow(heading: number, moving: boolean, dt: number): void {
    if (this.rightHeld) {
      this.freeLook = false;
      return;
    }
    if (moving && !this.leftHeld) this.freeLook = false;
    if (this.freeLook) return;
    let d = heading - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    // WoW only swings the camera round while you move.
    if (!moving) return;
    // Eased by time, not by frame, so it's equally smooth at any frame rate.
    this.yaw += d * (1 - Math.exp(-dt * 5));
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

  private floor = 0;

  zoomBy(f: number): void {
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom * f));
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ zoom: this.zoom, pitch: this.pitch }));
    } catch {
      // Private mode: fine.
    }
  }

  /** Turns a stick vector (x right, y down the screen) into a world direction. */
  toWorld(mx: number, my: number): { x: number; y: number } {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return { x: mx * c + my * s, y: -mx * s + my * c };
  }

  /** Where the camera looks (the hero, smoothed), on the floor. */
  get target(): THREE.Vector3 {
    return new THREE.Vector3(this.focus.x, this.floor, this.focus.z);
  }

  update(heroX: number, heroY: number, dt: number, snap = false, floor = 0): void {
    // Steps are eased, so stairs feel like a slope to the eye.
    this.floor = snap ? floor : this.floor + (floor - this.floor) * (1 - Math.exp(-dt * 16));
    if (this.still) {
      this.focus.set(heroX, this.floor + SHOULDER, heroY);
      this.still(this.camera, dt);
      return;
    }
    const want = new THREE.Vector3(heroX, this.floor + SHOULDER, heroY);
    // Fixed to the hero: any lag here reads as the hero stuttering.
    this.focus.copy(want);
    this.zoomNow = snap ? this.zoom : this.zoomNow + (this.zoom - this.zoomNow) * (1 - Math.exp(-dt * 14));
    const along = (pitch: number) => new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw));
    const dir = along(this.pitch);
    // Walls and ceilings in the way pull the camera in at once; it eases out again.
    const ideal = this.focus.clone().addScaledVector(dir, this.zoomNow);
    const free = this.collider ? this.collider(this.focus, ideal) : 1;
    let allowed = Math.max(0.6, this.zoomNow * free - (free < 1 ? 0.35 : 0));
    // With your back to a wall it stops here and looks through the wall instead of crawling into your neck.
    const least = Math.min(NEAREST, this.zoomNow);
    this.inWall = this.cutaway && allowed < least;
    if (this.inWall) allowed = least;
    if (snap || allowed < this.dist) this.dist = allowed;
    else this.dist += (allowed - this.dist) * (1 - Math.exp(-dt * 6));
    const pos = this.focus.clone().addScaledVector(dir, this.dist);
    pos.y = Math.max(this.floor - 12, pos.y);
    this.camera.position.copy(pos);
    this.camera.lookAt(this.focus.x, this.focus.y + 0.1, this.focus.z);
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
    this.cleanup = [];
  }
}
