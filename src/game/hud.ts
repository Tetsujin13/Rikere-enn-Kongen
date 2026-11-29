// DOM heads-up display: health, timer, gold, cooldowns, potions and floating numbers.

import { CLASSES, DASH, ELITE, MONSTERS } from '../core/content';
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
  private potions = $('.stats .potions');
  private timer = $('.timer');
  private target = $('.target');
  private limitFill = $('.limit-fill');
  private limitTarget = $('.limit-target');
  private banner = $('.banner');
  private dashCd = $('#btn-dash .cd');
  private skillCd = $('#btn-skill .cd');
  private skillLabel = $('#btn-skill .label');
  private potionCount = $('#btn-potion .count');
  private potionBtn = $<HTMLButtonElement>('#btn-potion');
  private skillName = $('.skill-name');
  private skillState = $('.skill-state');
  private dashState = $('.dash-state');
  private floaters = $('#floaters');
  private bossBar = $('.boss-bar');
  private bossName = $('.boss-name');
  private bossFill = $('.boss-hp-fill');
  private bossShown = -1;

  constructor(
    private sim: RaidSim,
    private projector: ScreenProjector,
  ) {
    this.root.classList.remove('hidden');
    this.target.textContent = sim.castle.validation ? `Mål ${formatClock(sim.targetTimeMs)} · Grense ${formatClock(sim.timeLimitMs)}` : `Ingen mål ennå · Grense ${formatClock(sim.timeLimitMs)}`;
    this.limitTarget.style.left = `${(sim.targetTimeMs / sim.timeLimitMs) * 100}%`;
    this.banner.classList.add('hidden');
    this.floaters.innerHTML = '';
    const skill = CLASSES[sim.hero.classId].skill.name;
    this.skillLabel.textContent = skill;
    this.skillName.textContent = skill;
  }

  handleEvents(events: SimEvent[]): void {
    const sim = this.sim;
    const h = sim.hero;
    for (const e of events) {
      switch (e.type) {
        case 'heroHit':
          this.float(h.x, h.y, `−${e.amount}`, 'hurt');
          break;
        case 'monsterHit': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y, e.blocked ? `${e.amount} blokkert` : `${e.amount}`, e.blocked ? 'blocked' : '');
          break;
        }
        case 'monsterDied': {
          const m = sim.monsters[e.id];
          if (m && e.gold > 0) this.float(m.x, m.y - 0.4, `+${e.gold} gull`, 'gold');
          break;
        }
        case 'potion':
          this.float(h.x, h.y, `+${e.amount}`, 'heal');
          break;
        case 'heroRooted':
          this.float(h.x, h.y - 0.4, 'Fanget!', 'hurt');
          break;
        case 'mimicRevealed': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 0.4, 'En mimik!', 'hurt');
          break;
        }
        case 'bossPattern': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 0.8, `${e.name}!`, 'boss');
          break;
        }
        case 'enraged': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 0.8, 'Raseri!', 'boss');
          break;
        }
        case 'chestOpened': {
          const t = sim.traps[e.id];
          if (t) this.float(t.tx + 0.5, t.ty, `+${e.gold} gull`, 'gold');
          break;
        }
        case 'vaultSealed': {
          const b = sim.monsters[e.boss];
          if (b) this.float(h.x, h.y - 0.6, `Forseglet! Beseir ${MONSTERS[b.type].name}`, 'seal');
          break;
        }
        case 'vaultOpened':
          this.float(sim.map.vault.x, sim.map.vault.y, 'Seglet er brutt!', 'gold');
          break;
        default:
          break;
      }
    }
  }

  update(): void {
    const sim = this.sim;
    const h = sim.hero;
    const cls = CLASSES[h.classId];
    this.hpFill.style.width = `${(h.hp / h.maxHp) * 100}%`;
    this.hpText.textContent = `${h.hp} / ${h.maxHp}`;
    this.gold.textContent = String(sim.roomGold);
    this.deaths.textContent = String(sim.deaths);
    this.potions.textContent = String(h.potions);
    this.potionCount.textContent = String(h.potions);
    this.potionBtn.disabled = h.potions === 0;

    const ms = sim.elapsedMs;
    this.timer.textContent = formatTime(ms);
    this.timer.classList.toggle('over-target', ms > sim.targetTimeMs);
    this.timer.classList.toggle('danger', sim.timeLimitMs - ms < 10_000);
    this.limitFill.style.width = `${Math.min(100, (ms / sim.timeLimitMs) * 100)}%`;

    const dashTotal = DASH.cooldown * TICK_RATE;
    const skillTotal = cls.skill.cooldown * TICK_RATE;
    this.dashCd.style.height = `${(h.dashCooldown / dashTotal) * 100}%`;
    this.skillCd.style.height = `${(h.skillCooldown / skillTotal) * 100}%`;
    this.setState(this.skillState, h.skillCooldown);
    this.setState(this.dashState, h.dashCooldown);

    this.updateBossBar();

    if (h.dead && sim.status === 'running') {
      this.banner.textContent = `Du falt! Tilbake om ${Math.ceil(h.respawnTicks / TICK_RATE)} …`;
      this.banner.classList.remove('hidden');
    } else {
      this.banner.classList.add('hidden');
    }
  }

  /** Big bar for the final boss, or for an elite fighting the hero in its room. */
  private updateBossBar(): void {
    const sim = this.sim;
    const h = sim.hero;
    const target =
      sim.monsters.find((m) => m.boss && m.mode !== 'dead' && m.aware) ??
      sim.monsters.find((m) => m.elite && m.mode !== 'dead' && m.aware && m.homeRoom === h.room) ??
      null;
    if (!target) {
      this.bossBar.classList.add('hidden');
      this.bossShown = -1;
      return;
    }
    if (this.bossShown !== target.id) {
      this.bossShown = target.id;
      const name = MONSTERS[target.type].name;
      this.bossName.innerHTML = '';
      this.bossName.append(target.elite ? `${ELITE.namePrefix} ${name}` : name);
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = target.boss ? 'sluttboss' : 'elite';
      this.bossName.append(tag);
    }
    this.bossBar.classList.remove('hidden');
    this.bossBar.classList.toggle('enraged', target.enraged);
    this.bossFill.style.width = `${(target.hp / target.maxHp) * 100}%`;
  }

  private setState(el: HTMLElement, cooldownTicks: number): void {
    const ready = cooldownTicks === 0;
    el.textContent = ready ? 'klar' : `${Math.ceil(cooldownTicks / TICK_RATE)} s`;
    el.classList.toggle('ready', ready);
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
    this.bossBar.classList.add('hidden');
  }
}
