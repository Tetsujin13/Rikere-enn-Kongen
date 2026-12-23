// Nameplates over the enemies, drawn on a flat canvas above the picture. They
// keep out of each other's way, show who is winding up a blow, and the one you
// have chosen stands out.

import { SCHOOL_COLORS } from '../core/combat/types';
import { ELITE, MONSTERS } from '../core/content';
import { monsterName } from '../core/mobs';
import { hasLineOfSight } from '../core/sim/geometry';
import type { MonsterState, RaidSim } from '../core/sim/raidSim';

export interface PlateView {
  /** Where the top of a monster is on the screen. */
  headOf(id: number): { x: number; y: number; behind: boolean } | null;
}
interface Plate {
  y: number;
  shown: number;
  /** Health as last drawn: the white part catches up. */
  ghost: number;
  wind: number;
  windMax: number;
  named: boolean;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class Plates {
  private g: CanvasRenderingContext2D;
  private plates = new Map<number, Plate>();
  private names = new Map<string, HTMLCanvasElement>();
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** The enemy under the cursor. */
  hover = -1;

  constructor(
    private canvas: HTMLCanvasElement,
    private sim: RaidSim,
    private view: PlateView,
  ) {
    this.g = canvas.getContext('2d')!;
  }

  private fit(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  private name(text: string, color: string): HTMLCanvasElement {
    const key = color + text;
    const known = this.names.get(key);
    if (known) return known;
    const c = document.createElement('canvas');
    c.width = 440;
    c.height = 44;
    const g = c.getContext('2d')!;
    g.font = "700 30px 'Alegreya Sans', 'Trebuchet MS', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(10,5,8,0.92)';
    g.strokeText(text, 220, 22, 430);
    g.fillStyle = color;
    g.fillText(text, 220, 22, 430);
    this.names.set(key, c);
    return c;
  }

  update(dt: number): void {
    this.fit();
    const { g, sim } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    const h = sim.hero;
    const mine = h.target?.kind === 'monster' ? h.target.id : -1;
    const list: { m: MonsterState; x: number; y: number; d: number; k: number }[] = [];
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.reserve || m.mode === 'dormant') continue;
      const d = Math.hypot(m.x - h.x, m.y - h.y);
      const chosen = m.id === mine || m.id === this.hover;
      const near = d < (m.aware ? 42 : 24) || chosen;
      let p = this.plates.get(m.id);
      const seen = near && hasLineOfSight(sim.grid, h.x, h.y, m.x, m.y);
      if (!p) {
        if (!seen) continue;
        this.plates.set(m.id, (p = { y: 0, shown: 0, ghost: m.hp / m.maxHp, wind: 0, windMax: 1, named: true }));
      }
      p.shown = Math.max(0, Math.min(1, p.shown + (seen ? dt * 6 : -dt * 4)));
      if (p.shown === 0) continue;
      const at = this.view.headOf(m.id);
      if (!at || at.behind || at.x < -120 || at.x > this.w + 120 || at.y < -40 || at.y > this.h + 40) continue;
      list.push({ m, x: at.x, y: Math.max(26, at.y - 10), d, k: m.id === mine ? 1.3 : m.boss ? 1.25 : m.elite ? 1.1 : m.aware ? 1 : 0.86 });
    }
    // Your target keeps its place; the others make room, nearest first.
    list.sort((a, b) => (a.m.id === mine ? -1 : b.m.id === mine ? 1 : a.d - b.d));
    // In a crowd only the ones that matter carry their name.
    const crowd = list.length > 6;
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const e of list) {
      const named = (this.plates.get(e.m.id)!.named = !crowd || e.m.id === mine || e.m.id === this.hover || e.m.boss || e.m.elite);
      const w = 96 * e.k, tall = (named ? 30 : 13) * e.k;
      let y = e.y;
      for (let tries = 0; tries < 6; tries++) {
        const hit = placed.find((q) => Math.abs(q.x - e.x) < (q.w + w) / 2 && y - tall < q.y && y > q.y - q.h);
        if (!hit) break;
        y = hit.y - hit.h - 1;
      }
      placed.push({ x: e.x, y, w, h: tall });
      const p = this.plates.get(e.m.id)!;
      // Glide to the new place instead of jumping.
      const shift = y - e.y;
      p.y += (shift - p.y) * Math.min(1, dt * 12);
    }
    // Farthest first, so the nearest lie on top.
    for (let i = list.length - 1; i >= 0; i--) this.draw(list[i]!, mine, dt);
    if (this.plates.size > 80) for (const [id, p] of this.plates) if (p.shown === 0) this.plates.delete(id);
  }

  private draw(e: { m: MonsterState; x: number; y: number; d: number; k: number }, mine: number, dt: number): void {
    const { g } = this;
    const m = e.m, p = this.plates.get(m.id)!, chosen = m.id === mine, hover = m.id === this.hover;
    const w = 92 * e.k, b = (chosen ? 9 : 7) * e.k, x = Math.round(e.x - w / 2), y = Math.round(e.y + p.y - b);
    g.globalAlpha = p.shown * (chosen || hover ? 1 : mine >= 0 && m.aware ? 0.82 : m.aware ? 0.95 : 0.8);
    const share = Math.max(0, m.hp / m.maxHp);
    p.ghost = Math.max(share, p.ghost - dt * 0.7);
    // The housing.
    g.fillStyle = '#0c0709';
    g.fillRect(x - 2.5, y - 2.5, w + 5, b + 5);
    g.fillStyle = chosen ? '#ffd873' : hover ? '#e8c890' : m.boss ? '#d99a3c' : m.elite ? '#c9a05a' : '#6b5230';
    g.fillRect(x - 1.5, y - 1.5, w + 3, b + 3);
    g.fillStyle = '#1a0c0e';
    g.fillRect(x, y, w, b);
    g.fillStyle = '#f5e6d0';
    g.fillRect(x, y, w * p.ghost, b);
    const c = m.enraged ? ['#ff9a3c', '#c0301a'] : m.aware ? ['#ff6a50', '#a81f16'] : ['#c88a5a', '#7a4426'];
    const fill = g.createLinearGradient(0, y, 0, y + b);
    fill.addColorStop(0, c[0]!);
    fill.addColorStop(0.55, c[1]!);
    fill.addColorStop(1, c[1]!);
    g.fillStyle = fill;
    g.fillRect(x, y, w * share, b);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(x, y, w * share, Math.max(1, b * 0.28));
    if (p.named && (chosen || e.d < 26 || m.boss || m.elite || hover)) {
      const n = this.name(monsterName(m, MONSTERS, ELITE.namePrefix), chosen ? '#fff1c8' : m.boss ? '#ffb347' : m.elite ? '#ffd36a' : m.aware ? '#ffb8a4' : '#e0c8a8');
      const s = 0.42 * e.k;
      g.drawImage(n, e.x - (n.width * s) / 2, y - 3 - n.height * s, n.width * s, n.height * s);
    }
    if (chosen) {
      // Two gold points hold the plate.
      const t = Math.sin(performance.now() / 180) * 1.5;
      g.fillStyle = '#ffd873';
      g.strokeStyle = '#2a1406';
      g.lineWidth = 1.5;
      for (const q of [-1, 1]) {
        const px = e.x + q * (w / 2 + 6 + t), py = y + b / 2;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + q * 9, py - 7);
        g.lineTo(px + q * 9, py + 7);
        g.closePath();
        g.stroke();
        g.fill();
      }
    }
    // What it is about to do.
    if (m.mode === 'windup' || m.mode === 'fuse') {
      if (p.wind <= m.modeTicks) p.windMax = Math.max(1, m.modeTicks);
      p.wind = m.modeTicks;
      const slow = p.windMax >= 14;
      if (slow) {
        const k = 1 - m.modeTicks / p.windMax;
        g.fillStyle = '#0c0709';
        g.fillRect(x - 2, y + b + 3, w + 4, 6 * e.k + 2);
        g.fillStyle = m.boss ? '#ffb02c' : '#ffd85a';
        g.fillRect(x, y + b + 4, w * k, 6 * e.k);
      }
    } else p.wind = 0;
    // Curses and burns as small stones.
    m.dots.slice(0, 5).forEach((d, i) => {
      g.fillStyle = '#0c0709';
      g.fillRect(x + i * 9 - 1, y + b + 3, 8, 5);
      g.fillStyle = hex(SCHOOL_COLORS[d.school as keyof typeof SCHOOL_COLORS] ?? 0xffffff);
      g.fillRect(x + i * 9, y + b + 4, 6, 3);
    });
    g.globalAlpha = 1;
  }
}
