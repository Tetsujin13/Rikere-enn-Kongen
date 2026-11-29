// DOM heads-up display: health, timer, gold, cooldowns, potions and floating numbers.

import { CLASSES, ELITE, MONSTERS } from '../core/content';
import { swapBlocked } from '../core/sim/abilityLogic';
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

/** What the final bosses shout when they spot you. */
const BOSS_TAUNTS: Partial<Record<string, string[]>> = {
  troll_chieftain: ['«Hvem tråkker på teppet mitt?!»', '«Jeg har knust større helter enn deg. Til frokost.»', '«Gullet er mitt! Kongen sa det!»'],
  snot_king: ['«Atsjo! … Unnskyld. ATSJO!»', '«Ingen rører snørret mitt!»', '«Du er klissete nå. Det er mitt rike.»'],
  fire_witch: ['«Regnskapet er IKKE brent med vilje!»', '«Du står i lyset mitt. Og i ilden min.»', '«Revisor? Nei? Da kan du brenne.»'],
};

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
  private potionCount = $('#btn-potion .count');
  private potionBtn = $<HTMLButtonElement>('#btn-potion');
  private dashState = $('.dash-state');
  private kraftFill = $('.kraft-fill');
  private kraftText = $('.kraft-text');
  private abilityBar = $('.ability-bar');
  private swapCast = $('.swap-cast');
  private swapFill = $('.swap-fill');
  private abilityButtons: { el: HTMLElement; cd: HTMLElement; slot: number }[] = [];
  private swapButton: HTMLElement | null = null;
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
    this.buildAbilityBar();
  }

  /** One button per active ability (keys 1–5), plus the spec swap with dual spec. */
  private buildAbilityBar(): void {
    const sim = this.sim;
    this.abilityBar.innerHTML = '';
    this.abilityButtons = [];
    sim.loadout.actives.forEach((a, i) => {
      const el = document.createElement('button');
      el.className = `ability ${a.kind}`;
      el.dataset.slot = String(i + 1);
      el.title = a.name;
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = a.name;
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(i + 1);
      const cost = document.createElement('span');
      cost.className = 'cost';
      cost.textContent = a.cost > 0 ? String(a.cost) : '';
      const cd = document.createElement('span');
      cd.className = 'cd';
      el.append(label, key, cost, cd);
      this.abilityBar.append(el);
      this.abilityButtons.push({ el, cd, slot: i });
    });
    this.swapButton = null;
    if (sim.hero.loadouts.length > 1) {
      const other = sim.hero.loadouts[sim.hero.spec === 0 ? 1 : 0]!;
      const el = document.createElement('button');
      el.className = 'ability swap';
      el.dataset.swap = '';
      el.title = 'Bytt spesialisering (X)';
      el.innerHTML = `<span class="label">⇄ ${CLASSES[other.classId].name}</span><span class="key">X</span>`;
      this.abilityBar.append(el);
      this.swapButton = el;
    }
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
          if (m) this.float(m.x, m.y, e.blocked ? `${Math.round(e.amount)} blokkert` : `${Math.round(e.amount)}`, e.blocked ? 'blocked' : '');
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
        case 'heroHeal':
          this.float(h.x, h.y, `+${e.amount}`, 'heal');
          break;
        case 'crit': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 0.6, 'Kritisk!', 'boss');
          break;
        }
        case 'noKraft':
          this.float(h.x, h.y - 0.5, 'Ikke nok Kraft', 'blocked');
          break;
        case 'swapped':
          this.float(h.x, h.y - 0.6, CLASSES[e.classId].name, 'gold');
          this.buildAbilityBar();
          break;
        case 'monsterAggro': {
          const m = sim.monsters[e.id];
          const lines = m && m.boss ? BOSS_TAUNTS[m.type] : undefined;
          if (m && lines) this.float(m.x, m.y - 1, lines[Math.floor(Math.random() * lines.length)]!, 'boss');
          break;
        }
        case 'monsterReset': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 1, 'Full helse igjen!', 'boss');
          break;
        }
        case 'merchantMet':
          if (sim.merchant) this.float(sim.merchant.x, sim.merchant.y - 0.8, 'Gubben Gnom: «Psst! Kom innom etter raidet.»', 'gold');
          break;
        case 'swapInterrupted':
          this.float(h.x, h.y - 0.6, 'Byttet ble avbrutt', 'hurt');
          break;
        default:
          break;
      }
    }
  }

  update(): void {
    const sim = this.sim;
    const h = sim.hero;
    const lo = sim.loadout;
    this.hpFill.style.width = `${(h.hp / h.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(h.hp)} / ${h.maxHp}`;
    const usesKraft = lo.actives.some((a) => a.cost > 0);
    this.kraftFill.parentElement?.classList.toggle('hidden', !usesKraft);
    this.kraftFill.style.width = `${(h.kraft / lo.stats.kraftMax) * 100}%`;
    this.kraftText.textContent = `${Math.floor(h.kraft)} Kraft`;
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

    const dashTotal = lo.stats.dashCooldown * TICK_RATE;
    this.dashCd.style.height = `${(h.dashCooldown / dashTotal) * 100}%`;
    this.setState(this.dashState, h.dashCooldown);
    for (const b of this.abilityButtons) {
      const a = lo.actives[b.slot];
      if (!a) continue;
      const cd = h.abilityCooldowns[b.slot] ?? 0;
      b.cd.style.height = `${(cd / (a.cooldown * TICK_RATE)) * 100}%`;
      b.el.classList.toggle('no-kraft', h.kraft < a.cost);
    }
    if (this.swapButton) this.swapButton.classList.toggle('blocked', swapBlocked(sim) !== null);
    this.swapCast.classList.toggle('hidden', h.swapTicks === 0);
    if (h.swapTicks > 0) this.swapFill.style.width = `${(1 - h.swapTicks / (3 * TICK_RATE)) * 100}%`;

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
