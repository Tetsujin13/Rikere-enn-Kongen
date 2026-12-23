// The scene behind the menus: your own hero (and whoever comes along) standing
// in camp. The hero is put where the page leaves room for it: an element with
// the class `hero-gap`.

import type * as THREE from 'three';
import { CAMP, CAMP_SPOT } from '../core/dungeon/camp';
import { toCastle } from '../core/dungeon/dungeon';
import type { Loadout } from '../core/hero/hero';
import { RaidSim } from '../core/sim/raidSim';
import { prepareRaid } from '../game/raidArt';
import { RaidRenderer } from '../game/renderer';
import { sfx } from '../game/sound';

const FOV = 32;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));

export interface CampHeroes {
  mine: Loadout[];
  party: Loadout[][];
  names: string[];
}
/** What has to change before the camp is set up again. */
/** (The castle changes the hero's looks without being built anew: `looks` false.) */
export const campKey = (h: CampHeroes, looks = true): string => [h.mine, ...h.party].map((l) => `${l[0]?.classId}:${looks && l[0]?.look ? Object.values(l[0].look).join() : ''}:${l[0]?.weaponGlow ? JSON.stringify(l[0].weaponGlow) : ''}`).join('|') + h.names.join('|');

export class CampRunner {
  private stopped = false;
  private view: RaidRenderer | null = null;
  private yaw = 0.25;
  private spin = 0;
  private drag: { id: number; x: number } | null = null;
  private pose = { dist: 5.4, sx: 0, sy: 0 };
  private fresh = true;
  private cleanup: (() => void)[] = [];

  constructor(
    private gl: THREE.WebGLRenderer,
    heroes: CampHeroes,
    onReady: () => void,
  ) {
    const castle = toCastle(CAMP);
    prepareRaid(castle, [...heroes.mine, ...heroes.party.flat()]).then(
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
    // Pull the hero round to see it from all sides.
    on('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest?.('.hero-gap')) this.drag = { id: e.pointerId, x: e.clientX };
    });
    on('pointermove', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.spin = (e.clientX - this.drag.x) * 0.012;
      this.yaw += this.spin;
      this.drag.x = e.clientX;
    });
    on('pointerup', () => (this.drag = null));
    on('pointercancel', () => (this.drag = null));
  }

  private start(castle: ReturnType<typeof toCastle>, heroes: CampHeroes): void {
    const sim = new RaidSim(castle, { seed: 1, peaceful: true, profile: 'standard', classId: heroes.mine[0]?.classId ?? 'warrior', loadouts: heroes.mine, party: heroes.party });
    const places = [[0, 0], [-2.1, -1.5], [2.2, -1.6], [-3.9, -2.6], [4, -2.8]] as const;
    sim.heroes.forEach((h, i) => {
      const [dx, dy] = places[i % places.length]!;
      Object.assign(h, { x: CAMP_SPOT.x + dx, y: CAMP_SPOT.y + dy, fx: -dx * 0.1, fy: 1 });
    });
    const view = new RaidRenderer(this.gl, sim, heroes.names);
    this.view = view;
    sfx.ambience('skog');
    view.beforeStep();
    view.rig.still = (cam, dt) => this.frameHero(cam, dt);
    let last = performance.now();
    const frame = (now: number) => {
      if (this.stopped) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!this.drag) this.yaw += (this.spin *= Math.exp(-dt * 5)) * (dt * 60);
      sim.hero.fx = Math.sin(this.yaw);
      sim.hero.fy = Math.cos(this.yaw);
      view.render(0, dt);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private frameHero(cam: THREE.PerspectiveCamera, dt: number): void {
    const cv = this.gl.domElement, W = cv.clientWidth || 1, H = cv.clientHeight || 1;
    const r = document.querySelector('.hero-gap')?.getBoundingClientRect();
    // Two metres of hero fill most of the gap; without one it stands in the middle, further off.
    const seen = r && r.height > 60 && r.width > 60 ? r : null;
    const fill = seen ? Math.min(seen.height * 0.8, seen.width * 1.45) : H * 0.5;
    const want = { dist: Math.max(3.4, Math.min(11, (2.15 / (fill / H)) / (2 * TAN))), sx: seen ? (seen.left + seen.width / 2) / W - 0.5 : 0, sy: seen ? (seen.top + seen.height / 2) / H - 0.5 : 0 };
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 6);
    this.fresh = false;
    this.pose.dist += (want.dist - this.pose.dist) * k;
    this.pose.sx += (want.sx - this.pose.sx) * k;
    this.pose.sy += (want.sy - this.pose.sy) * k;
    cam.fov = FOV;
    cam.aspect = W / H;
    cam.position.set(CAMP_SPOT.x, 1.45, CAMP_SPOT.y + this.pose.dist);
    cam.lookAt(CAMP_SPOT.x, 1.02, CAMP_SPOT.y);
    cam.setViewOffset(W, H, -this.pose.sx * W, -this.pose.sy * H, W, H);
  }

  resize(): void {
    this.view?.resize();
  }

  stop(): void {
    this.stopped = true;
    for (const fn of this.cleanup) fn();
    this.view?.dispose();
    this.view = null;
  }
}
