// DOM heads-up display: health, timer, gold, cooldowns, potions and floating numbers.

import { CLASS_COLORS } from './classColors';
import { monsterName } from '../core/mobs';
import { portrait } from './portraits';
import { RESOURCE_COLORS, RESOURCE_NAMES } from '../core/combat/types';
import { SPELLS } from '../core/classes';
import { CLASSES, ELITE, MONSTERS, TRAPS } from '../core/content';
import { activeResource, manaMax, SWAP, spellBlocked, spellInRange, swapBlocked } from '../core/sim/combat';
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
  abbed: ['«Hvem ringer uten å spørre?»', '«Klokken slår for deg. Én gang holder.»', '«Knel. Eller bli banket flat.»'],
  storformann: ['«PAUSEN ER OVER!»', '«Du er ikke på vaktlisten. Fjern ham!»', '«Alt som glitrer er mitt. Du glitrer litt.»'],
  askedronning: ['«Så varm du er. Det går over.»', '«Jeg har ventet i tre hundre år. Du er sen.»', '«Bli hos oss. Alle blir hos oss.»'],
  fire_witch: ['«Regnskapet er IKKE brent med vilje!»', '«Du står i lyset mitt. Og i ilden min.»', '«Revisor? Nei? Da kan du brenne.»'],
};

export interface ScreenProjector {
  worldToScreen(x: number, height: number, y: number): { x: number; y: number; behind?: boolean };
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
  private abilityButtons: { el: HTMLElement; cd: HTMLElement; cdText: HTMLElement; slot: number }[] = [];
  private pips = $('.res-pips');
  private pipsKey = '';
  private targetFrame = $('.target-frame');
  private tfName = $('.tf-name');
  private tfFill = $('.tf-hp-fill');
  private tfText = $('.tf-hp-text');
  private tfDebuffs = $('.tf-debuffs');
  private buffBar = $('.buff-bar');
  private buffKey = '';
  private partyBox = $('.party-frames');
  private partyRows: { fill: HTMLElement; row: HTMLElement; index: number }[] = [];
  private castBar = $('.cast-bar');
  private castFill = $('.cast-fill');
  private castName = $('.cast-name');
  private swapButton: HTMLElement | null = null;
  private floaters = $('#floaters');
  private bossBar = $('.boss-bar');
  private bossName = $('.boss-name');
  private bossFill = $('.boss-hp-fill');
  private bossShown = -1;
  private help = $('.hud-bottom-left-pc');
  private helpUntil = 14;
  private faceOf = '';
  private face = $<HTMLImageElement>('.tf-face');
  private alpha = 0;
  private saidAt = new Map<string, number>();
  private floating: { el: HTMLElement; x: number; y: number; h: number; dx: number; age: number; life: number; big: boolean; id: number }[] = [];

  constructor(
    private sim: RaidSim,
    private projector: ScreenProjector,
    names: readonly string[] = [],
  ) {
    this.root.classList.remove('hidden');
    this.buildPartyFrames(names);
    this.target.textContent = sim.castle.validation ? `Mål ${formatClock(sim.targetTimeMs)} · Grense ${formatClock(sim.timeLimitMs)}` : sim.castle.layout?.look ? `Skatten låses om ${formatClock(sim.timeLimitMs)}` : `Ingen mål ennå · Grense ${formatClock(sim.timeLimitMs)}`;
    this.limitTarget.style.left = `${(sim.targetTimeMs / sim.timeLimitMs) * 100}%`;
    this.banner.classList.add('hidden');
    this.floaters.innerHTML = '';
    this.buildAbilityBar();
    this.root.classList.toggle('painted', !!sim.castle.layout?.look);
    this.help.classList.remove('gone');
    this.helpUntil = 14;
    $<HTMLImageElement>('.me-face').src = portrait('hero', sim.hero.classId) || 'data:,';
    $('.me-level').textContent = String(sim.loadout.level);
    this.root.style.setProperty('--mine', CLASS_COLORS[sim.hero.classId] ?? '#c9973c');
  }

  /** The action bar: eight slots (1–4 and Shift+1–4), plus the spec swap with dual spec. */
  private buildAbilityBar(): void {
    const sim = this.sim;
    this.abilityBar.innerHTML = '';
    this.abilityButtons = [];
    sim.loadout.bar.forEach((a, i) => {
      const el = document.createElement('button');
      el.className = 'ability';
      el.dataset.slot = String(i + 1);
      const costText = costLabel(a.cost);
      el.title = `${a.name}${a.cast > 0 ? ` · ${a.cast} s` : ' · øyeblikkelig'}${a.cooldown > 0 ? ` · ${a.cooldown} s ventetid` : ''}${costText ? ` · ${costText}` : ''}`;
      const icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = a.icon;
      const schoolOf = (list: readonly object[]): string | undefined => {
        for (const f of list) {
          const q = f as { school?: string; then?: readonly object[] };
          const found = q.school ?? (q.then ? schoolOf(q.then) : undefined);
          if (found) return found;
        }
        return undefined;
      };
      const school = schoolOf(a.effects) ?? 'physical';
      el.dataset.school = school;
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = a.name;
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = i < 4 ? String(i + 1) : `⇧${i - 3}`;
      const cost = document.createElement('span');
      cost.className = 'cost';
      cost.textContent = costText;
      const cd = document.createElement('span');
      cd.className = 'cd';
      const cdText = document.createElement('span');
      cdText.className = 'cd-text';
      el.append(icon, label, key, cost, cd, cdText);
      this.abilityBar.append(el);
      this.abilityButtons.push({ el, cd, cdText, slot: i });
    });
    this.swapButton = null;
    if (sim.hero.loadouts.length > 1) {
      const other = sim.hero.loadouts[sim.hero.spec === 0 ? 1 : 0]!;
      const el = document.createElement('button');
      el.className = 'ability swap';
      el.dataset.swap = '';
      el.title = 'Bytt spesialisering (X)';
      el.innerHTML = `<span class="icon">⇄</span><span class="label">${CLASSES[other.classId].name}</span><span class="key">X</span>`;
      this.abilityBar.append(el);
      this.swapButton = el;
    }
    this.pipsKey = '';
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
          // Like WoW: you see your own damage numbers, not the group's.
          if (e.hero !== undefined && e.hero !== sim.localHero) break;
          if (m) this.float(m.x, m.y, e.blocked ? `${Math.round(e.amount)} blokkert` : `${Math.round(e.amount)}`, e.blocked ? 'blocked' : '', m.id);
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
        case 'avoided': {
          const word = e.kind === 'miss' ? 'Bom' : e.kind === 'dodge' ? 'Unnvikelse' : 'Parert';
          if (e.who === 'hero') this.float(h.x, h.y - 0.3, word, 'avoid-me');
          else {
            const m = sim.monsters[e.id];
            if (m) this.float(m.x, m.y - 0.3, word, 'avoid');
          }
          break;
        }
        case 'blocked':
          if (e.who === 'hero') this.float(h.x, h.y - 0.3, 'Blokkert', 'avoid-me');
          break;
        case 'glancing': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x + 0.3, m.y - 0.5, 'Streif', 'avoid');
          break;
        }
        case 'castPushed':
          this.float(h.x, h.y - 0.9, 'Skjøvet', 'blocked');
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
          if (b) this.float(h.x, h.y - 0.6, `Forseglet! Beseir ${monsterName(b, MONSTERS)}`, 'seal');
          break;
        }
        case 'vaultOpened':
          this.float(sim.map.vault.x, sim.map.vault.y, 'Seglet er brutt!', 'gold');
          break;
        case 'bossGateClosed':
          this.flash('Porten smeller igjen bak deg! Nå er det deg eller bossen.', 3500);
          break;
        case 'bossGateOpened':
          this.float(h.x, h.y - 0.8, 'Porten åpner seg igjen', 'gold');
          break;
        case 'bossNotReady':
          this.float(h.x, h.y - 0.6, 'Bossen venter på deg. Gå lenger inn!', 'blocked');
          break;
        case 'overtime':
          this.flash(`Tiden er ute! Skatten er låst, men du har ${e.seconds} s overtid til å slå bossen.`, 4000);
          break;
        case 'bossWipe':
          this.flash('Bossen vant. Raidet må startes på nytt.', 4000);
          break;
        case 'heroHeal':
          this.float(h.x, h.y, `+${e.amount}`, 'heal');
          break;
        case 'crit': {
          const m = sim.monsters[e.id];
          if (m) {
            if (sim.wow) this.makeCrit(m.id);
            else this.float(m.x, m.y - 0.6, 'Kritisk!', 'boss');
          }
          break;
        }
        case 'noKraft':
          this.say(`Ikke nok ${RESOURCE_NAMES[activeResource(sim)].toLowerCase()}`);
          break;
        case 'outOfRange':
          this.say('For langt unna');
          break;
        case 'noTarget':
          this.say('Velg et mål (Tab)');
          break;
        case 'needStill':
          this.say('Stå stille for å kaste denne');
          break;
        case 'notReady':
          this.say('Ikke klar ennå');
          break;
        case 'castInterrupted':
          this.float(h.x, h.y - 0.5, 'Avbrutt', 'hurt');
          break;
        case 'absorbed':
          this.float(h.x, h.y - 0.3, `(${e.amount} tatt av skjoldet)`, 'blocked');
          break;
        case 'formChanged':
          this.float(h.x, h.y - 0.6, e.form === 'bear' ? 'Bjørneham!' : e.form === 'cat' ? 'Katteham!' : 'Druide', 'gold');
          this.pipsKey = '';
          break;
        case 'swapped':
          this.float(h.x, h.y - 0.6, CLASSES[e.classId].name, 'gold');
          this.buildAbilityBar();
          break;
        case 'monsterAggro': {
          const m = sim.monsters[e.id];
          const lines = m && m.boss ? BOSS_TAUNTS[m.skin ?? m.type] : undefined;
          if (m && lines) this.float(m.x, m.y - 1, lines[Math.floor(Math.random() * lines.length)]!, 'boss');
          break;
        }
        case 'monsterReset': {
          const m = sim.monsters[e.id];
          if (m) this.float(m.x, m.y - 1, 'Full helse igjen!', 'boss');
          break;
        }
        case 'stairs':
          this.flash(e.floor < 0 ? 'Ned i kjelleren …' : e.floor > 0 ? 'Opp i tårnet!' : e.down ? 'Ned i slottet igjen' : 'Opp i slottet igjen', 1800);
          break;
        case 'heroFell':
          this.flash(e.floor < 0 ? 'Au! Du falt gjennom et fanghull og ned i kjelleren!' : 'Au! Du falt gjennom et fanghull!', 2600);
          break;
        case 'secretOpened': {
          const d = sim.map.secretDoors[e.index];
          const p = d?.tiles[0];
          if (p) this.float(p.x + 0.5, p.y, 'En hemmelig dør!', 'gold');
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

  /** Group frames, WoW-style: name in class colour and a health bar per member. */
  private buildPartyFrames(names: readonly string[]): void {
    this.partyBox.innerHTML = '';
    this.partyRows = [];
    const others = this.sim.heroes.filter((h) => h.id !== this.sim.localHero);
    this.partyBox.classList.toggle('hidden', others.length === 0);
    for (const h of others) {
      const row = document.createElement('div');
      row.className = 'pf';
      const name = document.createElement('span');
      name.className = 'pf-name';
      name.textContent = names[h.id] ?? `Helt ${h.id + 1}`;
      name.style.color = CLASS_COLORS[h.classId];
      const bar = document.createElement('div');
      bar.className = 'pf-hp';
      const fill = document.createElement('div');
      fill.className = 'pf-fill';
      bar.append(fill);
      row.append(name, bar);
      this.partyBox.append(row);
      this.partyRows.push({ fill, row, index: h.id });
    }
  }

  private updatePartyFrames(): void {
    for (const r of this.partyRows) {
      const h = this.sim.heroes[r.index];
      if (!h) continue;
      r.fill.style.width = `${Math.max(0, (h.hp / h.maxHp) * 100)}%`;
      r.row.classList.toggle('dead', h.dead);
      r.fill.classList.toggle('low', h.hp / h.maxHp < 0.35);
    }
  }

  /** @param alpha how far we are into the current simulation step (0–1), so bars glide instead of ticking */
  update(alpha = 0, dt = 0): void {
    this.alpha = alpha;
    this.moveFloaters(dt);
    if (this.helpUntil > 0 && (this.helpUntil -= dt) <= 0) this.help.classList.add('gone');
    const sim = this.sim;
    const h = sim.hero;
    this.updatePartyFrames();
    const lo = sim.loadout;
    this.hpFill.style.width = `${(h.hp / h.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(h.hp)} / ${h.maxHp}`;
    this.updateResource();
    this.updateBuffs();
    this.gold.textContent = String(sim.roomGold);
    this.deaths.textContent = String(sim.deaths);
    this.potions.textContent = String(h.potions);
    this.potionCount.textContent = String(h.potions);
    this.potionBtn.disabled = h.potions === 0;

    const ms = sim.elapsedMs;
    if (sim.overtime) {
      // Overtime counts down: beat the boss before it runs out.
      const left = sim.timeLimitMs + (sim.overtimeTicks * 1000) / TICK_RATE - ms;
      this.timer.textContent = `Overtid ${formatTime(Math.max(0, left))}`;
    } else {
      this.timer.textContent = formatTime(ms);
    }
    this.timer.classList.toggle('over-target', ms > sim.targetTimeMs);
    this.timer.classList.toggle('danger', sim.overtime || sim.timeLimitMs - ms < 10_000);
    this.limitFill.style.width = `${Math.min(100, (ms / sim.timeLimitMs) * 100)}%`;

    const dashTotal = lo.stats.dashCooldown * TICK_RATE;
    this.dashCd.style.height = `${(h.dashCooldown / dashTotal) * 100}%`;
    this.setState(this.dashState, h.dashCooldown);
    for (const b of this.abilityButtons) {
      const a = lo.bar[b.slot];
      if (!a) continue;
      const cd = Math.max(0, (h.cooldowns[b.slot] ?? 0) - this.alpha);
      const total = Math.max(1, a.cooldown * lo.stats.cooldownMult * TICK_RATE);
      // A clock hand sweeps the cooldown; the global cooldown does the same, lighter.
      const gcdLeft = a.offGcd ? 0 : Math.max(0, h.gcd - this.alpha);
      const gcdTotal = Math.max(1, (lo.gcd / sim.heroAttackSpeed()) * TICK_RATE);
      const sweep = Math.max(Math.min(1, cd / total), cd < gcdLeft ? Math.min(1, gcdLeft / gcdTotal) : 0);
      b.cd.style.setProperty('--left', `${(sweep * 360).toFixed(1)}deg`);
      b.cdText.textContent = cd > TICK_RATE ? String(Math.ceil(cd / TICK_RATE)) : '';
      const why = spellBlocked(sim, b.slot);
      b.el.classList.toggle('no-kraft', !!why && cd === 0);
      b.el.classList.toggle('out-of-range', a.range !== 'self' && !!h.target && !spellInRange(sim, b.slot, h.target));
      b.el.classList.toggle('queued', h.queued === b.slot);
      b.el.classList.toggle('casting', h.cast?.slot === b.slot);
    }
    this.updateTargetFrame();
    this.updateCastBar();
    if (this.swapButton) this.swapButton.classList.toggle('blocked', swapBlocked(sim) !== null);
    this.swapCast.classList.toggle('hidden', h.swapTicks === 0);
    if (h.swapTicks > 0) this.swapFill.style.width = `${(1 - h.swapTicks / (SWAP.castSeconds * TICK_RATE)) * 100}%`;

    this.updateBossBar();

    if (h.dead && sim.status === 'running') {
      this.banner.textContent = `Du falt! Tilbake om ${Math.ceil(h.respawnTicks / TICK_RATE)} …`;
      this.banner.classList.remove('hidden');
      this.flashUntil = 0;
    } else if (performance.now() >= this.flashUntil) {
      this.banner.classList.add('hidden');
    }
  }

  /** The resource bar (rage, energy, mana, focus, runic power) and pips (combo points, runes, shards). */
  private updateResource(): void {
    const sim = this.sim;
    const h = sim.hero;
    const r = activeResource(sim);
    const max = r === 'mana' ? manaMax(sim) : 100;
    const value = r === 'mana' ? h.res.mana : h.res[r];
    this.kraftFill.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    this.kraftFill.style.background = RESOURCE_COLORS[r];
    this.kraftText.textContent = `${Math.floor(value)} ${RESOURCE_NAMES[r].toLowerCase()}`;
    const lo = sim.loadout;
    const combo = r === 'energy';
    const runes = lo.classId === 'deathknight';
    const shards = lo.classId === 'warlock';
    const key = `${combo}:${runes}:${shards}`;
    if (key !== this.pipsKey) {
      this.pipsKey = key;
      this.pips.innerHTML = '';
      const n = combo ? 5 : runes ? 6 : shards ? 3 : 0;
      for (let i = 0; i < n; i++) {
        const el = document.createElement('span');
        el.className = `pip${runes ? ' rune' : shards ? ' shard' : ''}`;
        this.pips.append(el);
      }
    }
    const els = this.pips.children;
    for (let i = 0; i < els.length; i++) {
      const on = combo ? i < h.res.combo : runes ? (h.res.runes[i] ?? 1) === 0 : i < h.res.shards;
      els[i]!.classList.toggle('on', on);
    }
  }

  private updateTargetFrame(): void {
    const sim = this.sim;
    const t = sim.hero.target;
    const m = t?.kind === 'monster' ? sim.monsters[t.id] : undefined;
    const trap = t?.kind === 'trap' ? sim.traps[t.id] : undefined;
    if (!m && !trap) {
      this.targetFrame.classList.add('hidden');
      return;
    }
    this.targetFrame.classList.remove('hidden');
    if (m) {
      this.tfName.textContent = monsterName(m, MONSTERS, ELITE.namePrefix);
      if (this.faceOf !== (m.skin ?? '')) {
        this.faceOf = m.skin ?? '';
        this.face.src = (m.skin && portrait('mob', m.skin)) || 'data:,';
        this.targetFrame.classList.toggle('faced', !!m.skin);
      }
      this.tfFill.style.width = `${(m.hp / m.maxHp) * 100}%`;
      this.tfText.textContent = `${Math.ceil(m.hp)} / ${Math.ceil(m.maxHp)}`;
      const marks: string[] = [];
      if (m.stunTicks > 0) marks.push('💫');
      if (m.rootTicks > 0) marks.push('🌿');
      if (m.slowTicks > 0) marks.push('🐌');
      for (const d of m.dots) marks.push(d.school === 'fire' ? '🔥' : d.school === 'shadow' ? '🟣' : d.school === 'nature' ? '🐍' : d.school === 'frost' ? '❄️' : '🩸');
      this.tfDebuffs.textContent = marks.join(' ');
    } else if (trap) {
      this.tfName.textContent = TRAPS[trap.type].name;
      const b = TRAPS[trap.type].behaviour;
      const max = b.kind === 'barricade' ? b.hp : 1;
      this.tfFill.style.width = `${(trap.hp / max) * 100}%`;
      this.tfText.textContent = `${Math.ceil(trap.hp)}`;
      this.tfDebuffs.textContent = '';
    }
  }

  /** The hero's buffs, heals over time and shield, as WoW-style icons with seconds left. */
  private updateBuffs(): void {
    const h = this.sim.hero;
    const items: string[] = [];
    for (const b of h.buffs) items.push(`${SPELLS[b.id]?.icon ?? '✨'}|${Math.ceil(b.ticks / TICK_RATE)}|${SPELLS[b.id]?.name ?? ''}`);
    for (const hot of h.hots) items.push(`💚|${Math.ceil((hot.left * hot.every) / TICK_RATE)}|Helbredelse`);
    if (h.absorb > 0) items.push(`🛡️|${Math.ceil(h.absorbTicks / TICK_RATE)}|Skjold ${Math.ceil(h.absorb)}`);
    const key = items.join(';');
    if (key === this.buffKey) return;
    this.buffKey = key;
    this.buffBar.replaceChildren(
      ...items.map((it) => {
        const [icon, secs, name] = it.split('|');
        const el = document.createElement('span');
        el.className = 'buff';
        el.title = name ?? '';
        el.textContent = icon ?? '';
        const t = document.createElement('small');
        t.textContent = `${secs}`;
        el.append(t);
        return el;
      }),
    );
  }

  private updateCastBar(): void {
    const sim = this.sim;
    const c = sim.hero.cast;
    if (!c) {
      this.castBar.classList.add('hidden');
      return;
    }
    const s = sim.loadout.bar[c.slot];
    const channel = !!s?.channel;
    this.castBar.classList.remove('hidden');
    this.castBar.classList.toggle('channel', channel);
    const left = Math.max(0, c.ticks - this.alpha);
    const k = 1 - left / Math.max(1, c.total);
    this.castFill.style.width = `${(channel ? 1 - k : k) * 100}%`;
    this.castName.textContent = `${s?.name ?? ''} ${(left / TICK_RATE).toFixed(1)} s`;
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
      this.bossName.innerHTML = '';
      this.bossName.append(monsterName(target, MONSTERS, ELITE.namePrefix));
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

  /** A critical hit: the number just drawn for that monster grows and turns gold. */
  private makeCrit(id: number): void {
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const f = this.floating[i]!;
      if (f.id !== id || f.age > 0.05) continue;
      f.big = true;
      f.el.classList.add('crit');
      return;
    }
  }

  /** A number that rises from a spot in the world and stays with it when the camera turns. */
  private float(x: number, y: number, text: string, cls: string, id = -1): void {
    const el = document.createElement('div');
    el.className = `floater ${cls}`;
    el.textContent = text;
    const f = { el, x, y, h: this.sim.wow ? 2 : 1.2, dx: (Math.random() - 0.5) * 46, age: 0, life: cls === 'boss' || cls === 'seal' ? 1.6 : 1, big: false, id };
    // Too many at once only makes noise: let the oldest go.
    if (this.floating.length > 40) this.floating.shift()?.el.remove();
    this.floating.push(f);
    this.placeFloater(f);
    this.floaters.appendChild(el);
  }

  private placeFloater(f: (typeof this.floating)[number]): void {
    const p = this.projector.worldToScreen(f.x, f.h, f.y);
    const k = f.age / f.life;
    // Quick up, slow at the top; crits pop.
    const rise = (1 - (1 - k) * (1 - k)) * 70;
    const pop = f.big ? 1 + 0.9 * Math.max(0, 1 - f.age / 0.14) : 1;
    f.el.style.transform = `translate(${(p.x + f.dx * Math.min(1, k * 2)).toFixed(1)}px, ${(p.y - rise).toFixed(1)}px) translate(-50%, -50%) scale(${pop.toFixed(2)})`;
    f.el.style.opacity = p.behind ? '0' : k > 0.65 ? ((1 - k) / 0.35).toFixed(2) : '1';
  }

  private moveFloaters(dt: number): void {
    let n = 0;
    for (const f of this.floating) {
      f.age += dt;
      if (f.age >= f.life) {
        f.el.remove();
        continue;
      }
      this.placeFloater(f);
      this.floating[n++] = f;
    }
    this.floating.length = n;
  }

  /** A short word under the hero ("out of range"), like WoW's red text: the same one at most every other second. */
  private say(text: string): void {
    const now = performance.now();
    if (now - (this.saidAt.get(text) ?? -9999) < 1800) return;
    this.saidAt.set(text, now);
    const h = this.sim.hero;
    this.float(h.x, h.y - 0.5, text, 'blocked');
  }

  private flashUntil = 0;
  /** A big message across the screen for a few seconds. */
  private flash(text: string, ms: number): void {
    this.banner.textContent = text;
    this.banner.classList.remove('hidden');
    this.flashUntil = performance.now() + ms;
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.partyBox.classList.add('hidden');
    this.bossBar.classList.add('hidden');
  }
}

function costLabel(c: { mana?: number; rage?: number; energy?: number; focus?: number; runic?: number; runes?: number; shards?: number }): string {
  if (c.mana) return `${Math.round(c.mana * 100)} %`;
  if (c.rage) return `${Math.round(c.rage)}`;
  if (c.energy) return `${Math.round(c.energy)}`;
  if (c.focus) return `${Math.round(c.focus)}`;
  if (c.runic) return `${Math.round(c.runic)}`;
  if (c.runes) return '◆'.repeat(c.runes);
  if (c.shards) return '◈';
  return '';
}
