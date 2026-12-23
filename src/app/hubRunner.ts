// Your own castle: walk about in it with your hero, up to people, and talk to
// them. When a page is open the hero steps forward to be looked at instead,
// where the page leaves room for it (an element with the class `hero-gap`).

import type * as THREE from 'three';
import { HUB, HUB_PLACES, HUB_STAGE, type HubPlace } from '../core/dungeon/hub';
import { toCastle } from '../core/dungeon/dungeon';
import { TICK_SECONDS } from '../core/rules';
import { NO_INPUT } from '../core/sim/input';
import { RaidSim } from '../core/sim/raidSim';
import type { SimEvent } from '../core/sim/state';
import { createFolk, FOLK_IDS, folkFigure, type FolkId } from '../game/cast/cast';
import { loadFigures } from '../game/cast/figures';
import { Controls } from '../game/controls';
import { prepareRaid } from '../game/raidArt';
import { RaidRenderer } from '../game/renderer';
import { watchLook } from '../game/look';
import { takeOwnFace } from '../game/portraits';
import { sfx } from '../game/sound';
import type { CampHeroes } from './campRunner';

const FOV = 32;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
/** Close enough to talk. */
const REACH = 4.2;

interface Tag {
  place: HubPlace;
  el: HTMLElement;
  line: HTMLElement;
  /** Said something since you came. */
  said: boolean;
  /** When the smith strikes next. */
  next: number;
}

export class HubRunner {
  private stopped = false;
  private view: RaidRenderer | null = null;
  private sim: RaidSim | null = null;
  private controls: Controls | null = null;
  private walking = true;
  private was = { x: HUB.start.x + 0.5, y: HUB.start.y + 0.5, heading: 0 };
  private yaw = 0.25;
  private spin = 0;
  private drag: { id: number; x: number } | null = null;
  private pose = { dist: 5.4, up: 1, sx: 0, sy: 0 };
  private fresh = true;
  private tags: Tag[] = [];
  private near: HubPlace | null = null;
  private layer = document.createElement('div');
  private cleanup: (() => void)[] = [];
  private snap = 0;

  constructor(
    private gl: THREE.WebGLRenderer,
    private canvas: HTMLCanvasElement,
    heroes: CampHeroes,
    walking: boolean,
    private onUse: (p: HubPlace) => void,
    onReady: () => void,
    private onFind: (gold: number) => number = () => 0,
  ) {
    this.walking = walking;
    const castle = toCastle(HUB);
    castle.layout!.folk = HUB_PLACES.filter((p) => p.id !== 'port').map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
    Promise.all([prepareRaid(castle, [...heroes.mine, ...heroes.party.flat()]), loadFigures(FOLK_IDS.map(folkFigure))]).then(
      () => {
        if (this.stopped) return;
        this.start(castle, heroes);
        onReady();
      },
      () => undefined,
    );
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, fn);
      this.cleanup.push(() => window.removeEventListener(type, fn));
    };
    on('keydown', (e) => {
      if (this.walking && e.code === 'KeyF' && !e.repeat && (e.target as HTMLElement | null)?.tagName !== 'INPUT') this.use();
    });
    on('pointerdown', (e) => {
      if (!this.walking && (e.target as HTMLElement | null)?.closest?.('.hero-gap')) this.drag = { id: e.pointerId, x: e.clientX };
    });
    on('pointermove', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.spin = (e.clientX - this.drag.x) * 0.012;
      this.yaw += this.spin;
      this.drag.x = e.clientX;
    });
    on('pointerup', () => (this.drag = null));
    on('pointercancel', () => (this.drag = null));
    this.layer.className = 'folk-tags';
    document.getElementById('floaters')?.after(this.layer);
    this.cleanup.push(() => this.layer.remove());
  }

  private start(castle: ReturnType<typeof toCastle>, heroes: CampHeroes): void {
    const sim = new RaidSim(castle, { seed: 1, peaceful: true, profile: 'standard', classId: heroes.mine[0]?.classId ?? 'warrior', loadouts: heroes.mine, party: heroes.party });
    this.sim = sim;
    const places = [[0, 0], [-2.1, -1.5], [2.2, -1.6], [-3.9, -2.6], [4, -2.8]] as const;
    sim.heroes.forEach((h, i) => {
      if (i === sim.localHero) return;
      const [dx, dy] = places[i % places.length]!;
      Object.assign(h, { x: HUB_STAGE.x + dx, y: HUB_STAGE.y + dy, fx: -dx * 0.1, fy: 1 });
    });
    const view = new RaidRenderer(this.gl, sim, heroes.names);
    this.view = view;
    if (location.hash.includes('debug')) Object.assign(window, { __REK_SIM__: sim, __REK_VIEW__: view });
    sfx.ambience('solkloster');
    for (const place of HUB_PLACES) {
      const el = document.createElement('button');
      el.className = 'folk-tag';
      el.style.display = 'none';
      el.innerHTML = `<b></b><small></small><i><kbd>F</kbd> <span></span></i>`;
      el.querySelector('b')!.textContent = place.name;
      el.querySelector('span')!.textContent = place.does;
      el.addEventListener('click', () => this.near?.id === place.id && this.use());
      this.layer.append(el);
      this.tags.push({ place, el, line: el.querySelector('small')!, said: false, next: 1 + Math.random() * 2 });
      if (place.id !== 'port') {
        const a = createFolk(place.id as FolkId);
        if (a) view.addGuest(place.id, a, place.x + 0.5, place.y + 0.5, place.yaw);
      }
    }
    this.controls = new Controls(this.canvas, view);
    watchLook((look) => {
      for (const lo of sim.hero.loadouts) lo.look = look;
      view.wear(look);
      snapshot(700);
    });
    // The picture by the name and in the raids shows the face the player made.
    const snapshot = (wait: number) => {
      clearTimeout(this.snap);
      this.snap = window.setTimeout(() => !this.stopped && takeOwnFace(this.gl, sim.hero.classId, sim.loadout.look), wait);
    };
    snapshot(400);
    this.cleanup.push(() => watchLook(null), () => clearTimeout(this.snap));
    this.settle(true);
    let last = performance.now(), acc = 0, time = 0;
    const frame = (now: number) => {
      if (this.stopped) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      time += dt;
      if (this.walking) {
        const live = this.controls!.frame(dt);
        acc += dt;
        while (acc >= TICK_SECONDS) {
          acc -= TICK_SECONDS;
          const mine = { ...this.controls!.sample(sim, acc), ...(this.near ? { attack: false } : {}), skill: false, ability: 0, target: 0, potion: false, swap: false };
          view.beforeStep();
          view.handleEvents(this.stepped(sim.step(sim.heroes.length === 1 ? mine : sim.heroes.map((_, i) => (i === sim.localHero ? mine : NO_INPUT)))));
        }
        view.render(acc / TICK_SECONDS, dt, live);
      } else {
        if (!this.drag) this.yaw += (this.spin *= Math.exp(-dt * 5)) * (dt * 60);
        sim.hero.fx = Math.sin(this.yaw);
        sim.hero.fy = Math.cos(this.yaw);
        view.beforeStep();
        view.render(0, dt);
      }
      this.talk(time);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** What the walk about the castle turned up. */
  private stepped(events: SimEvent[]): SimEvent[] {
    sfx.handle(events);
    for (const e of events) if (e.type === 'smashed') {
      e.potion = false;
      e.gold = e.gold > 0 ? this.onFind(e.gold) : 0;
      if (e.gold > 0) this.say(`+${e.gold} gull`, e.x, e.z + 1, e.y);
    }
    return events;
  }

  /** A word that rises and fades. */
  private say(text: string, x: number, up: number, y: number): void {
    const s = this.view!.worldToScreen(x, up, y), el = document.createElement('span');
    el.className = 'floater gold';
    el.textContent = text;
    el.style.left = `${s.x}px`;
    el.style.top = `${s.y}px`;
    this.layer.append(el);
    window.setTimeout(() => el.remove(), 1000);
  }

  /** Name tags over their heads, a word when you come close, and turning to look at you. */
  private talk(time: number): void {
    const view = this.view!, sim = this.sim!, h = sim.hero;
    let best = Infinity;
    this.near = null;
    if (this.walking) for (const { place: p } of this.tags) {
      const d = Math.hypot(h.x - p.x - 0.5, h.y - p.y - 0.5);
      if (d < (p.id === 'port' ? REACH + 2 : REACH) && d < best) {
        best = d;
        this.near = p;
      }
    }
    for (const t of this.tags) {
      const p = t.place, on = this.near?.id === p.id;
      const d = Math.hypot(h.x - p.x - 0.5, h.y - p.y - 0.5);
      const s = view.worldToScreen(p.x + 0.5, p.id === 'port' ? 3.4 : 2.55, p.y + 0.5);
      const show = this.walking && !s.behind && d < 34 && s.x > -80 && s.x < window.innerWidth + 80;
      t.el.style.display = show ? '' : 'none';
      if (show) t.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      t.el.classList.toggle('near', on);
      t.el.style.opacity = on ? '1' : String(Math.max(0.25, Math.min(1, 1.35 - d / 30)));
      if (on && !t.said) {
        t.said = true;
        t.line.textContent = p.lines[Math.floor(Math.random() * p.lines.length)]!;
      } else if (d > 9) {
        t.said = false;
        t.line.textContent = '';
      }
      const g = view.guest(p.id);
      if (!g) continue;
      // They look at whoever stands in front of them; the smith goes on hammering when nobody does.
      g.look = on ? Math.atan2(h.x - g.x, h.y - g.y) : null;
      if ((p.id === 'smed' || p.id === 'gruvesjef') && !on && time > t.next) {
        t.next = time + (p.id === 'smed' ? 1.15 : 2.8) + Math.random() * 0.5;
        const smith = p.id === 'smed';
        g.actor.act?.(smith ? 'smi' : 'overhead', { speed: 0.9 });
        // The sound and the sparks come when the hammer lands.
        window.setTimeout(() => {
          if (this.stopped) return;
          if (d < 22) sfx.clang(1 - d / 22);
          view.strikeSparks(g.x + Math.sin(g.yaw) * (smith ? 0.92 : 1.2), smith ? 0.86 : 0.7, g.y + Math.cos(g.yaw) * (smith ? 0.92 : 1.2));
        }, smith ? 440 : 380);
      }
    }
  }

  private use(): void {
    if (this.near) {
      sfx.click();
      this.onUse(this.near);
    }
  }

  /** Walking about, or standing to be looked at while a page is open. */
  setWalking(on: boolean): void {
    if (on === this.walking) return;
    this.walking = on;
    this.settle(false);
  }

  private settle(first: boolean): void {
    const sim = this.sim, view = this.view;
    if (!sim || !view) return;
    const h = sim.hero;
    document.getElementById('hud')?.classList.toggle('strolling', this.walking);
    document.getElementById('hud')?.classList.toggle('hidden', !this.walking);
    if (this.walking) {
      h.x = this.was.x;
      h.y = this.was.y;
      h.z = sim.floorAt(h.x, h.y);
      h.vz = 0;
      if (this.controls) this.controls.heading = this.was.heading;
      view.rig.yaw = this.was.heading;
      view.rig.still = null;
      // A little lower than in a fight: this is a place to look about in.
      view.rig.pitch = 0.2;
      view.camera.clearViewOffset();
      view.resize();
      this.canvas.focus?.();
    } else {
      if (!first) this.was = { x: h.x, y: h.y, heading: this.controls?.heading ?? 0 };
      h.x = HUB_STAGE.x;
      h.y = HUB_STAGE.y;
      h.z = sim.floorAt(h.x, h.y);
      h.vz = 0;
      this.fresh = true;
      this.yaw = 0.25;
      view.rig.still = (cam, dt) => this.frameHero(cam, dt);
      if (document.pointerLockElement) document.exitPointerLock();
    }
    view.beforeStep();
  }

  private frameHero(cam: THREE.PerspectiveCamera, dt: number): void {
    const cv = this.gl.domElement, W = cv.clientWidth || 1, H = cv.clientHeight || 1;
    const r = document.querySelector('.hero-gap')?.getBoundingClientRect();
    // Two metres of hero fill most of the gap; without one it stands in the middle, further off.
    const seen = r && r.height > 60 && r.width > 60 ? r : null;
    // The character maker looks the hero in the eye.
    const close = !!document.querySelector('.hero-gap.closeup'), tall = this.view?.heroTall ?? 1.85, show = close ? 0.62 + tall * 0.05 : tall * 1.16;
    const fill = seen ? Math.min(seen.height * 0.8, seen.width * 1.45) : H * 0.5;
    const want = { dist: Math.max(close ? 1.1 : 2.6, Math.min(11, (show / (fill / H)) / (2 * TAN))), up: close ? tall - 0.17 : tall * 0.55, sx: seen ? (seen.left + seen.width / 2) / W - 0.5 : 0, sy: seen ? (seen.top + seen.height / 2) / H - 0.5 : 0 };
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 6);
    this.fresh = false;
    this.pose.dist += (want.dist - this.pose.dist) * k;
    this.pose.up += (want.up - this.pose.up) * k;
    this.pose.sx += (want.sx - this.pose.sx) * k;
    this.pose.sy += (want.sy - this.pose.sy) * k;
    cam.fov = FOV;
    cam.aspect = W / H;
    const floor = this.sim?.hero.z ?? 0;
    cam.position.set(HUB_STAGE.x, floor + this.pose.up + this.pose.dist * 0.08, HUB_STAGE.y + this.pose.dist);
    cam.lookAt(HUB_STAGE.x, floor + this.pose.up, HUB_STAGE.y);
    cam.setViewOffset(W, H, -this.pose.sx * W, -this.pose.sy * H, W, H);
  }

  resize(): void {
    this.view?.resize();
  }

  stop(): void {
    this.stopped = true;
    for (const fn of this.cleanup) fn();
    this.controls?.dispose();
    const hud = document.getElementById('hud');
    hud?.classList.remove('strolling');
    hud?.classList.add('hidden');
    this.view?.dispose();
    this.view = null;
  }
}
