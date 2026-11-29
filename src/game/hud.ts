// DOM heads-up display: health, timer, gold, cooldowns and floating numbers.

import { HERO } from '../core/content';
import { TICK_RATE } from '../core/rules';
import type { RaidSim, SimEvent } from '../core/sim/raidSim';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export function formatTime(ms: number): string {
  const total = Math.max(0, ms) / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function formatClock(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export interface ScreenProjector {
  worldToScreen(x: number, height: number, y: number): { x: number; y: number };
}

export class Hud {
  private root = $('#hud');
  private hpFill = $('.hp-fill');
  private hpText = $('.hp-text');
  private gold = $('.stats .gold');
  private deaths = $('.stats .deaths');
  private timer = $('.timer');
  private target = $('.target');
  private limitFill = $('.limit-fill');
  private limitTarget = $('.limit-target');
  private banner = $('.banner');
  private dashCd = $('#btn-dash .cd');
  private floaters = $('#floaters');

  constructor(
    private sim: RaidSim,
    private projector: ScreenProjector,
  ) {
    this.root.classList.remove('hidden');
    this.target.textContent = `Mål ${formatClock(sim.targetTimeMs)} · Grense ${formatClock(sim.timeLimitMs)}`;
    this.limitTarget.style.left = `${(sim.targetTimeMs / sim.timeLimitMs) * 100}%`;
    this.banner.classList.add('hidden');
    this.floaters.innerHTML = '';
  }

  handleEvents(events: SimEvent[]): void {
    const sim = this.sim;
    for (const e of events) {
      if (e.type === 'heroHit') this.float(sim.hero.x, sim.hero.y, `−${e.amount}`, 'hurt');
      if (e.type === 'monsterHit') {
        const m = sim.monsters[e.id];
        if (m) this.float(m.x, m.y, `${e.amount}`, '');
      }
      if (e.type === 'monsterDied') {
        const m = sim.monsters[e.id];
        if (m) this.float(m.x, m.y - 0.4, `+${e.gold} gull`, 'gold');
      }
    }
  }

  update(): void {
    const sim = this.sim;
    const h = sim.hero;
    this.hpFill.style.width = `${(h.hp / HERO.maxHp) * 100}%`;
    this.hpText.textContent = `${h.hp} / ${HERO.maxHp}`;
    this.gold.textContent = String(sim.roomGold);
    this.deaths.textContent = String(sim.deaths);

    const ms = sim.elapsedMs;
    this.timer.textContent = formatTime(ms);
    this.timer.classList.toggle('over-target', ms > sim.targetTimeMs);
    this.timer.classList.toggle('danger', sim.timeLimitMs - ms < 10_000);
    this.limitFill.style.width = `${Math.min(100, (ms / sim.timeLimitMs) * 100)}%`;

    const dashTotal = HERO.dash.cooldown * TICK_RATE;
    this.dashCd.style.height = `${(h.dashCooldown / dashTotal) * 100}%`;

    if (h.dead && sim.status === 'running') {
      this.banner.textContent = `Du falt! Tilbake om ${Math.ceil(h.respawnTicks / TICK_RATE)} …`;
      this.banner.classList.remove('hidden');
    } else {
      this.banner.classList.add('hidden');
    }
  }

  private float(x: number, y: number, text: string, cls: string): void {
    const p = this.projector.worldToScreen(x, 1.2, y);
    const el = document.createElement('div');
    el.className = `floater ${cls}`;
    el.textContent = text;
    el.style.left = `${p.x + (Math.random() - 0.5) * 16}px`;
    el.style.top = `${p.y}px`;
    this.floaters.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}
