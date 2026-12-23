// The round map in the corner: the rooms you have found, who is after you,
// and the way to what you came for.

import type { RaidSim } from '../core/sim/raidSim';

const PX = 4;
const GROUND: Record<string, [string, string]> = {
  solkloster: ['#c9a878', '#5a3f28'], gruve: ['#a08468', '#3f3026'], krypt: ['#8a94a8', '#2c3040'], grotte: ['#6a98a0', '#1f3440'], skog: ['#9ab060', '#2f4424'],
  pyramide: ['#e0b878', '#6a4a22'], hav: ['#7ac0b8', '#1c4450'], isen: ['#d0e8f8', '#3a5f80'], slagg: ['#b07858', '#3c1c18'],
};

export class Minimap {
  private map: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private found = new Set<number>();
  private size: number;
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  /** Metres from the middle to the edge. */
  private reach = 30;

  constructor(
    private canvas: HTMLCanvasElement,
    private sim: RaidSim,
  ) {
    this.map = document.createElement('canvas');
    this.map.width = sim.map.width * PX;
    this.map.height = sim.map.height * PX;
    this.size = canvas.clientWidth || 150;
    canvas.width = canvas.height = Math.round(this.size * this.dpr);
    this.g = canvas.getContext('2d')!;
  }

  zoom(by: number): void {
    this.reach = Math.max(16, Math.min(60, this.reach * by));
  }

  /** Draws a room onto the map the first time you set foot in it. */
  private reveal(room: number): void {
    this.found.add(room);
    const { map, grid } = this.sim, g = this.map.getContext('2d')!;
    const [light, dark] = GROUND[this.sim.castle.layout?.look ?? 'solkloster'] ?? GROUND.solkloster!;
    const slope = this.sim.castle.layout?.areas[room]?.rise;
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      if (map.roomOf[i] !== room) continue;
      const open = grid.sight[i] === 1;
      g.fillStyle = dark;
      g.fillRect(x * PX - 2, y * PX - 2, PX + 4, PX + 4);
      if (!open) continue;
    }
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      if (!this.found.has(map.roomOf[i]!) || grid.sight[i] !== 1) continue;
      g.fillStyle = light;
      g.fillRect(x * PX, y * PX, PX, PX);
      const step = map.roomOf[i] === room && slope;
      if ((step && (x + y) % 2 === 0) || (x * 7 + y * 13) % 11 === 0) {
        g.fillStyle = 'rgba(40,20,10,0.14)';
        g.fillRect(x * PX, y * PX, PX, PX);
      }
    }
  }

  update(): void {
    const { g, sim } = this, h = sim.hero, S = this.size;
    const here = sim.roomAt(h.x, h.y);
    if (here >= 0 && !this.found.has(here)) this.reveal(here);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#120c0e';
    g.fillRect(0, 0, S, S);
    const k = S / 2 / this.reach;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.map, (h.x - this.reach) * PX, (h.y - this.reach) * PX, this.reach * 2 * PX, this.reach * 2 * PX, 0, 0, S, S);
    const at = (x: number, y: number): [number, number] => [S / 2 + (x - h.x) * k, S / 2 + (y - h.y) * k];
    const dot = (x: number, y: number, r: number, c: string) => {
      const [px, py] = at(x, y);
      g.beginPath();
      g.arc(px, py, r, 0, 7);
      g.fillStyle = c;
      g.strokeStyle = '#1a0a08';
      g.lineWidth = 1.2;
      g.fill();
      g.stroke();
    };
    const v = sim.map.vault;
    if (this.found.has(sim.roomAt(v.x, v.y))) {
      const [px, py] = at(v.x, v.y);
      g.fillStyle = '#ffd050';
      g.strokeStyle = '#3a1c06';
      g.lineWidth = 1.5;
      g.fillRect(px - 4, py - 3, 8, 6);
      g.strokeRect(px - 4, py - 3, 8, 6);
    }
    for (const m of sim.monsters) {
      if (m.mode === 'dead' || m.reserve || m.mode === 'dormant') continue;
      if (!m.aware && !this.found.has(m.homeRoom)) continue;
      dot(m.x, m.y, m.boss ? 5 : m.elite ? 3.8 : m.aware ? 3 : 2.3, m.aware ? '#ff4a30' : '#b85a3a');
    }
    for (const a of sim.allies) if (a.def.kind !== 'totem') dot(a.x, a.y, 2.2, '#6ad86a');
    for (const o of sim.heroes) if (o !== h && !o.dead) dot(o.x, o.y, 3, '#5ab0ff');
    // You: an arrow that turns with you.
    g.translate(S / 2, S / 2);
    g.rotate(Math.atan2(h.headY, h.headX) + Math.PI / 2);
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(5.5, 6);
    g.lineTo(0, 3);
    g.lineTo(-5.5, 6);
    g.closePath();
    g.fillStyle = '#fff3c8';
    g.strokeStyle = '#3a1c06';
    g.lineWidth = 1.6;
    g.fill();
    g.stroke();
    g.restore();
  }
}
