// The fight's screen: your frame and your enemy's, the globes of life and
// power, the action bar, the small map, and the numbers that fly.

import { CLASS_COLORS } from './classColors';
import { Hand } from './hand';
import { Minimap } from './minimap';
import { Plates, type PlateView } from './plates';
import { ownFace, portrait } from './portraits';
import { iconEl, schoolOf, setIcon } from '../ui/icon';
import { mobDef, monsterName, type MobId } from '../core/mobs';
import { RESOURCE_COLORS, RESOURCE_NAMES, SCHOOL_COLORS, type School } from '../core/combat/types';
import { SPELLS } from '../core/classes';
import { CLASSES, ELITE, MONSTERS, STAMINA, TRAPS } from '../core/content';
import { cardOf, runXpFor } from '../core/run/cards';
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

/** What those in charge say when they see you. */
const BOSS_TAUNTS: Partial<Record<string, string[]>> = {
  troll_chieftain: ['«Hvem tråkker på teppet mitt?!»', '«Jeg har knust større helter enn deg. Til frokost.»', '«Gullet er mitt! Kongen sa det!»'],
  snot_king: ['«Atsjo! … Unnskyld. ATSJO!»', '«Ingen rører snørret mitt!»', '«Du er klissete nå. Det er mitt rike.»'],
  fire_witch: ['«Regnskapet er IKKE brent med vilje!»', '«Du står i lyset mitt. Og i ilden min.»', '«Revisor? Nei? Da kan du brenne.»'],
  abbed: ['«Hvem ringer uten å spørre?»', '«Klokken slår for deg. Én gang holder.»', '«Knel. Eller bli banket flat.»'],
  storformann: ['«PAUSEN ER OVER!»', '«Du er ikke på vaktlisten. Fjern ham!»', '«Alt som glitrer er mitt. Du glitrer litt.»'],
  askedronning: ['«Så varm du er. Det går over.»', '«Jeg har ventet i tre hundre år. Du er sen.»', '«Bli hos oss. Alle blir hos oss.»'],
  modermorkel: ['«Barna mine! Vi har fått mat på døra!»', '«Tørk av deg på beina. Neivel. Da tar vi beina.»', '«Du lukter så friskt. Det skal vi få bort.»'],
  rotkongen: ['«Skogen husker hvem som hogg.»', '«Du står på foten min. Alt her er foten min.»', '«Slå rot. Det er en ordre.»'],
  solfarao: ['«Jeg er evig! Nesten.»', '«Du har vekket meg klokken tre. Klokken tre, for fire tusen år siden.»', '«Hent bandasjene. Ikke til meg.»'],
  tidedronning: ['«Fottøy? Her nede?»', '«Hold pusten. Lenge.»', '«Alt som synker, er mitt.»'],
  jotunkong: ['«HVEM LOT DØRA STÅ OPPE?»', '«Du skjelver. Bra. Det er høflig.»', '«Jeg hadde en helt her i fjor. Han står der borte, i isen.»'],
  smimester: ['«Endelig! Noe å banke på!»', '«Du er litt myk i kantene. Det fikser vi.»', '«Svenner! Tang og hammer!»'],
};

export type ScreenProjector = PlateView & {
  worldToScreen(x: number, height: number, y: number): { x: number; y: number; behind?: boolean };
};

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class Hud {
  private root = $('#hud');
  private foe = $('.unit.foe');
  private bar = $('.ability-bar');
  private dock = $('.dock');
  private banner = $('.banner');
  private bossBar = $('.boss-bar');
  private castBar = $('.cast-bar');
  private swapCast = $('.swap-cast');
  private floaters = $('#floaters');
  private partyBox = $('.party-frames');
  private buffBar = $('.buff-bar');
  private cardsBox = $('.run-cards');
  private pips = $('.res-pips');
  private speech = $('.speech');
  private tip = $('.spell-tip');
  private help = $('.hud-help');
  private el = Object.fromEntries(['.orb.life', '.orb.power', '.me .uf-hp i', '.me .uf-pow i', '.me .uf-stam', '.me .uf-stam i', '.breath', '.breath i', '.me .uf-hp span', '.foe .uf-hp i', '.foe .uf-hp span', '.foe .uf-name', '.foe .uf-face', '.foe .uf-cast', '.foe .uf-cast i', '.foe .uf-cast span', '.foe .uf-marks', '.foe .tot', '.boss-bar .boss-name', '.boss-bar i', '.cast-fill', '.cast-name', '.swap-fill', '.run-xp i', '.run-xp span', '.map-clock', '.goal-foes', '.goal-boss', '.goal-gold', '.goal-time'].map((s) => [s, $(s)])) as Record<string, HTMLElement>;
  private slots: { el: HTMLElement; cd: HTMLElement; text: HTMLElement; slot: number; was: number }[] = [];
  private extra: { dash: HTMLElement; potion: HTMLElement; swap: HTMLElement | null } = { dash: this.root, potion: this.root, swap: null };
  private partyRows: { fill: HTMLElement; row: HTMLElement; index: number }[] = [];
  private pipsKey = '';
  private buffKey = '';
  private cardsKey = '';
  private markKey = '';
  private faceOf = '';
  private bossShown = -1;
  private foeWind = { id: -1, left: 0, max: 1 };
  private helpUntil = 16;
  private speechUntil = 0;
  private flashUntil = 0;
  private alpha = 0;
  private life = 1;
  private power = 1;
  private breath = 1;
  private saidAt = new Map<string, number>();
  private plates: Plates;
  private map: Minimap;
  readonly hand: Hand;
  private foes: number;
  private cleanup: (() => void)[] = [];
  private floating: { el: HTMLElement; x: number; y: number; h: number; dx: number; age: number; life: number; big: boolean; id: number }[] = [];

  /** @param answer what you chose from the hand of cards */
  constructor(
    private sim: RaidSim,
    private projector: ScreenProjector,
    names: readonly string[] = [],
    answer: (a: number | 'nytt') => void = () => undefined,
  ) {
    this.root.classList.remove('hidden');
    this.root.dataset.place = sim.castle.layout?.look ?? 'slott';
    this.buildPartyFrames(names);
    this.banner.classList.add('hidden');
    this.speech.classList.add('hidden');
    this.tip.classList.add('hidden');
    this.floaters.innerHTML = '';
    this.buildBar();
    this.help.classList.remove('gone');
    const id = sim.hero.classId;
    $<HTMLImageElement>('.me .uf-face').src = ownFace(id, sim.loadout.look) || 'data:,';
    $('.me .uf-level').textContent = String(sim.loadout.level);
    $('.me .uf-name').textContent = names[sim.hero.id] ?? CLASSES[id].name;
    $('.foe .uf-level').textContent = String(sim.monsterLevel);
    $('.goal-title').textContent = sim.castle.name;
    this.root.style.setProperty('--mine', CLASS_COLORS[id] ?? '#c9973c');
    this.foes = sim.monsters.filter((m) => !m.reserve && !m.boss).length;
    this.plates = new Plates($<HTMLCanvasElement>('#plates'), sim, projector);
    this.map = new Minimap($<HTMLCanvasElement>('.map-disc'), sim);
    this.hand = new Hand($('.hand'), answer);
    const wheel = (e: Event) => {
      this.map.zoom((e as WheelEvent).deltaY > 0 ? 1.15 : 1 / 1.15);
      e.preventDefault();
    };
    const disc = $('.minimap');
    disc.addEventListener('wheel', wheel, { passive: false });
    this.cleanup.push(() => disc.removeEventListener('wheel', wheel));
  }

  /** The enemy under the cursor lights up its plate. */
  set hover(id: number) {
    this.plates.hover = id;
  }

  /** The action bar: eight places (1–4 and Shift+1–4), then dash, drink and the spec swap. */
  private buildBar(): void {
    const sim = this.sim;
    this.bar.innerHTML = '';
    const place = (cls: string, sign: string, tile: Parameters<typeof iconEl>[1], key: string) => {
      const el = document.createElement('button');
      el.className = `slot ${cls}`;
      const cd = document.createElement('span');
      cd.className = 'cd';
      const text = document.createElement('span');
      text.className = 'cd-text';
      const k = document.createElement('span');
      k.className = 'key';
      k.textContent = key;
      el.append(iconEl(sign, tile), cd, text, k);
      return el;
    };
    this.slots = [];
    for (let i = 0; i < 8; i++) {
      const a = sim.loadout.bar[i];
      const el = a ? place('spell', a.icon, schoolOf(a.effects), i < 4 ? String(i + 1) : `⇧${i - 3}`) : document.createElement('span');
      if (!a) el.className = 'slot empty';
      else {
        el.dataset.slot = String(i + 1);
        el.addEventListener('pointerenter', (e) => (e as PointerEvent).pointerType === 'mouse' && this.explain(i, el));
        el.addEventListener('pointerleave', () => this.tip.classList.add('hidden'));
        this.slots.push({ el, cd: el.querySelector('.cd')!, text: el.querySelector('.cd-text')!, slot: i, was: 0 });
      }
      this.bar.append(el);
    }
    const gap = document.createElement('span');
    gap.className = 'bar-gap';
    const dash = place('small', 'dash', 'steel', 'C');
    dash.dataset.press = 'dash';
    dash.title = 'Rull unna (C, eller to raske trykk på W, A, S eller D)';
    const potion = place('small', 'potion', 'plain', 'R');
    potion.dataset.press = 'potion';
    potion.title = 'Drikk';
    const count = document.createElement('b');
    count.className = 'count';
    potion.append(count);
    this.bar.append(gap, dash, potion);
    this.extra = { dash, potion, swap: null };
    if (sim.hero.loadouts.length > 1) {
      const other = sim.hero.loadouts[sim.hero.spec === 0 ? 1 : 0]!;
      const el = place('small', '🔁', 'arcane', 'X');
      el.dataset.swap = '';
      el.title = `Bytt til ${CLASSES[other.classId].name}`;
      this.bar.append(el);
      this.extra.swap = el;
    }
    this.pipsKey = '';
  }

  /** What an ability does, with what this run has added. */
  private explain(i: number, at: HTMLElement): void {
    const a = this.sim.loadout.bar[i];
    if (!a) return;
    const d = SPELLS[a.id];
    const cost = costLabel(a.cost);
    const line = (cls: string, l: string, r = '') => `<div class="${cls}"><span>${l}</span><span>${r}</span></div>`;
    const range = a.range === 'self' ? '' : a.range === 'melee' ? 'Nærkamp' : `${Math.round(a.range)} m`;
    const mine = Object.keys(this.sim.hero.run.cards).filter((c) => c.startsWith(`s:${a.id}:`) || c.startsWith(`n:${a.id}:`));
    const more = mine.map((c) => cardOf(c, { ...this.sim.hero.run.cards, [c]: this.sim.hero.run.cards[c]! - 1 }, this.sim.loadout.bar)).filter((c) => !!c);
    this.tip.innerHTML = `${line('t-name', a.name, mine.length > 0 ? `+${mine.length}` : '')}${line('t-dim', cost ? `${cost} ${RESOURCE_NAMES[activeResource(this.sim)].toLowerCase()}` : 'Gratis', range)}${line('t-dim', a.cast > 0 ? `${a.cast.toFixed(1).replace('.', ',')} s å kaste` : 'Med en gang', a.cooldown > 0 ? `${Math.round(a.cooldown)} s ventetid` : '')}<p>${d?.description ?? ''}</p>${more.flatMap((c) => c.lines.map((l) => `<p class="t-run">${l.star ? '★ ' : ''}${l.text}</p>`)).join('')}`;
    this.tip.classList.remove('hidden');
    const r = at.getBoundingClientRect();
    this.tip.style.left = `${Math.min(window.innerWidth - 290, Math.max(8, r.left + r.width / 2 - 140))}px`;
    this.tip.style.bottom = `${window.innerHeight - r.top + 16}px`;
  }

  handleEvents(events: SimEvent[]): void {
    const sim = this.sim;
    const h = sim.hero;
    for (const e of events) {
      switch (e.type) {
        case 'smashed':
          if (e.gold) this.float(e.x, e.y, `+${e.gold} gull`, 'gold');
          if (e.potion) this.float(e.x, e.y + 0.5, '+1 drikk', 'heal');
          if (e.prize) this.float(e.x, e.y - 0.7, 'Klatreskatt!', 'gold');
          break;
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
          if (m) this.flash(`${monsterName(m, MONSTERS)}: ${e.name}!`, 1500, 'danger');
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
        case 'bossRetry':
          this.flash(e.left > 0 ? 'Bossen vant denne gangen. Samle deg, og prøv igjen!' : 'Siste forsøk! Vinner bossen nå, er raidet tapt.', 4500, 'danger');
          break;
        case 'bossWipe':
          this.flash('Bossen vant. Raidet må startes på nytt.', 4000);
          break;
        case 'heroHeal':
          this.float(h.x, h.y, `+${e.amount}`, 'heal');
          break;
        case 'crit':
          this.makeCrit(e.id);
          break;
        case 'spellHit':
          this.colour(e.id, e.school);
          break;
        case 'runLevel':
          this.float(h.x, h.y - 0.4, `Glød ${e.level + 1}!`, 'level');
          break;
        case 'cardPicked': {
          const c = cardOf(e.id, { ...h.run.cards, [e.id]: (h.run.cards[e.id] ?? 1) - 1 }, sim.loadout.bar);
          if (c) this.float(h.x, h.y - 0.4, c.name, 'gold');
          break;
        }
        case 'echo':
          this.float(h.x, h.y - 0.6, 'Ekko!', 'level');
          break;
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
          this.buildBar();
          break;
        case 'monsterAggro': {
          const m = sim.monsters[e.id];
          const lines = m && m.boss ? BOSS_TAUNTS[m.skin ?? m.type] : undefined;
          if (m && lines) this.speak(monsterName(m, MONSTERS), lines[Math.floor(Math.random() * lines.length)]!, m.skin);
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
    const { sim, el } = this;
    const h = sim.hero;
    const lo = sim.loadout;
    this.moveFloaters(dt);
    this.plates.update(dt);
    this.map.update();
    if (this.helpUntil > 0 && (this.helpUntil -= dt) <= 0) this.help.classList.add('gone');
    this.updatePartyFrames();

    // The globes fill and drain smoothly.
    const ease = 1 - Math.exp(-dt * 9);
    this.life += (h.hp / h.maxHp - this.life) * ease;
    const r = activeResource(sim);
    const max = r === 'mana' ? manaMax(sim) : 100;
    const value = r === 'mana' ? h.res.mana : h.res[r];
    this.power += (value / max - this.power) * ease;
    const life = el['.orb.life']!, pow = el['.orb.power']!;
    life.style.setProperty('--fill', this.life.toFixed(3));
    life.classList.toggle('low', h.hp < h.maxHp * 0.3 && !h.dead);
    life.style.setProperty('--shield', Math.min(1, h.absorb / h.maxHp).toFixed(3));
    life.lastElementChild!.textContent = String(Math.ceil(h.hp));
    pow.style.setProperty('--fill', this.power.toFixed(3));
    pow.style.setProperty('--c', RESOURCE_COLORS[r]);
    pow.lastElementChild!.textContent = String(Math.floor(value));
    pow.title = RESOURCE_NAMES[r];
    el['.me .uf-hp i']!.style.width = `${this.life * 100}%`;
    el['.me .uf-hp span']!.textContent = `${Math.ceil(h.hp)} / ${h.maxHp}`;
    // Breath: in the frame, and close to the hero while it is being used.
    this.breath += (h.stamina / h.maxStamina - this.breath) * 0.35;
    for (const s of ['.me .uf-stam i', '.breath i']) el[s]!.style.width = `${this.breath * 100}%`;
    for (const s of ['.me .uf-stam', '.breath']) el[s]!.classList.toggle('winded', h.winded || h.stamina < sim.rollCost());
    el['.breath']!.classList.toggle('gone', h.stamina >= h.maxStamina || h.dead);
    el['.me .uf-pow i']!.style.width = `${this.power * 100}%`;
    el['.me .uf-pow i']!.style.background = RESOURCE_COLORS[r];
    this.root.classList.toggle('hurt', h.hp < h.maxHp * 0.3 && !h.dead);
    this.updatePips(r === 'energy', lo.classId === 'deathknight', lo.classId === 'warlock');
    this.updateBuffs();

    // The run: level, cards and the hand on the table.
    const run = h.run;
    el['.run-xp i']!.style.width = `${Math.min(100, (run.xp / runXpFor(run.level)) * 100)}%`;
    el['.run-xp span']!.textContent = String(run.level + 1);
    this.updateCards();
    this.hand.show(run.hand, run.cards, lo.bar, run.level, run.redraws, run.waiting);

    // The clock and what is left to do.
    const ms = sim.elapsedMs;
    const left = sim.timeLimitMs - ms;
    el['.map-clock']!.textContent = formatClock(ms);
    const time = el['.goal-time']!;
    time.textContent = sim.overtime ? `Overtid ${formatClock(Math.max(0, left + (sim.overtimeTicks * 1000) / TICK_RATE))}` : `Skatten låses om ${formatClock(Math.max(0, left))}`;
    time.classList.toggle('danger', sim.overtime || left < 60_000);
    const alive = sim.monsters.filter((m) => !m.reserve && !m.boss && m.mode !== 'dead').length;
    el['.goal-foes']!.textContent = `Fiender ${this.foes - alive} / ${this.foes}`;
    const boss = sim.monsters.find((m) => m.boss);
    el['.goal-boss']!.textContent = boss ? `${boss.mode === 'dead' ? 'Slått' : 'Beseir'}: ${monsterName(boss, MONSTERS)}` : 'Finn skatten';
    el['.goal-boss']!.classList.toggle('done', !boss || boss.mode === 'dead');
    el['.goal-gold']!.textContent = `${sim.roomGold} gull${sim.deaths > 0 ? ` · ${sim.deaths} dødsfall` : ''}`;

    for (const b of this.slots) {
      const a = lo.bar[b.slot];
      if (!a) continue;
      const cd = Math.max(0, (h.cooldowns[b.slot] ?? 0) - alpha);
      const total = Math.max(1, a.cooldown * lo.stats.cooldownMult * TICK_RATE);
      // A clock hand sweeps the cooldown; the global cooldown does the same, lighter.
      const gcdLeft = a.offGcd ? 0 : Math.max(0, h.gcd - alpha);
      const gcdTotal = Math.max(1, (lo.gcd / sim.heroAttackSpeed()) * TICK_RATE);
      const sweep = Math.max(Math.min(1, cd / total), cd < gcdLeft ? Math.min(1, gcdLeft / gcdTotal) : 0);
      b.cd.style.setProperty('--left', `${(sweep * 360).toFixed(1)}deg`);
      b.text.textContent = cd > TICK_RATE ? String(Math.ceil(cd / TICK_RATE)) : '';
      if (b.was > TICK_RATE && cd === 0) {
        b.el.classList.remove('ready');
        void b.el.offsetWidth;
        b.el.classList.add('ready');
      }
      b.was = cd > 0 ? Math.max(b.was, cd) : 0;
      b.el.classList.toggle('blocked', !!spellBlocked(sim, b.slot) && cd === 0);
      b.el.classList.toggle('far', a.range !== 'self' && !!h.target && !spellInRange(sim, b.slot, h.target));
      b.el.classList.toggle('queued', h.queued === b.slot);
      b.el.classList.toggle('casting', h.cast?.slot === b.slot);
    }
    const sweep = (el_: HTMLElement, leftTicks: number, total: number) => {
      (el_.querySelector('.cd') as HTMLElement).style.setProperty('--left', `${(Math.min(1, leftTicks / Math.max(1, total)) * 360).toFixed(1)}deg`);
      el_.querySelector('.cd-text')!.textContent = leftTicks > TICK_RATE ? String(Math.ceil(leftTicks / TICK_RATE)) : '';
    };
    sweep(this.extra.dash, h.dashCooldown, STAMINA.rollEvery * TICK_RATE);
    this.extra.dash.classList.toggle('blocked', h.stamina < sim.rollCost());
    sweep(this.extra.potion, h.potionCooldown, 10 * TICK_RATE);
    this.extra.potion.querySelector('.count')!.textContent = String(h.potions);
    this.extra.potion.classList.toggle('blocked', h.potions === 0);
    $('#btn-potion .count').textContent = String(h.potions);
    this.extra.swap?.classList.toggle('blocked', swapBlocked(sim) !== null);

    this.updateTarget();
    this.updateCastBar();
    this.updateBossBar();
    this.swapCast.classList.toggle('hidden', h.swapTicks === 0);
    if (h.swapTicks > 0) el['.swap-fill']!.style.width = `${(1 - h.swapTicks / (SWAP.castSeconds * TICK_RATE)) * 100}%`;

    const now = performance.now();
    if (h.dead && sim.status === 'running') {
      this.banner.className = 'banner danger';
      this.banner.textContent = `Du falt! Tilbake om ${Math.ceil(h.respawnTicks / TICK_RATE)}`;
      this.flashUntil = 0;
    } else if (now >= this.flashUntil) this.banner.classList.add('hidden');
    if (now >= this.speechUntil) this.speech.classList.add('hidden');
  }

  /** Combo points, runes and soul shards. */
  private updatePips(combo: boolean, runes: boolean, shards: boolean): void {
    const h = this.sim.hero;
    const key = `${combo}:${runes}:${shards}`;
    if (key !== this.pipsKey) {
      this.pipsKey = key;
      const n = combo ? 5 : runes ? 6 : shards ? 3 : 0;
      this.pips.replaceChildren(...Array.from({ length: n }, () => {
        const e = document.createElement('i');
        e.className = runes ? 'rune' : shards ? 'shard' : 'combo';
        return e;
      }));
    }
    const els = this.pips.children;
    for (let i = 0; i < els.length; i++) els[i]!.classList.toggle('on', combo ? i < h.res.combo : runes ? (h.res.runes[i] ?? 1) === 0 : i < h.res.shards);
  }

  private updateTarget(): void {
    const { sim, el } = this;
    const t = sim.hero.target;
    const m = t?.kind === 'monster' ? sim.monsters[t.id] : undefined;
    const trap = t?.kind === 'trap' ? sim.traps[t.id] : undefined;
    this.foe.classList.toggle('hidden', !m && !trap);
    if (!m && !trap) return;
    const name = el['.foe .uf-name']!, hp = el['.foe .uf-hp i']!, text = el['.foe .uf-hp span']!, cast = el['.foe .uf-cast']!;
    if (!m) {
      const b = TRAPS[trap!.type].behaviour;
      name.textContent = TRAPS[trap!.type].name;
      hp.style.width = `${(trap!.hp / (b.kind === 'barricade' ? b.hp : 1)) * 100}%`;
      text.textContent = String(Math.ceil(trap!.hp));
      cast.classList.add('hidden');
      this.foe.classList.remove('faced', 'boss', 'elite');
      return;
    }
    name.textContent = monsterName(m, MONSTERS, ELITE.namePrefix);
    if (this.faceOf !== (m.skin ?? '-')) {
      this.faceOf = m.skin ?? '-';
      (el['.foe .uf-face'] as HTMLImageElement).src = (m.skin && portrait('mob', m.skin)) || 'data:,';
    }
    this.foe.classList.toggle('faced', !!m.skin);
    this.foe.classList.toggle('boss', m.boss);
    this.foe.classList.toggle('elite', m.elite);
    hp.style.width = `${(m.hp / m.maxHp) * 100}%`;
    text.textContent = `${Math.ceil(m.hp)} / ${Math.ceil(m.maxHp)}`;
    // What it is winding up, if it takes long enough to matter.
    const w = this.foeWind;
    const winding = m.mode === 'windup' || m.mode === 'fuse';
    if (!winding || w.id !== m.id || m.modeTicks > w.left) this.foeWind = { id: m.id, left: m.modeTicks, max: Math.max(1, m.modeTicks) };
    else w.left = m.modeTicks;
    const show = winding && this.foeWind.max >= 12;
    cast.classList.toggle('hidden', !show);
    if (show) {
      const b = sim.defs[m.type].behaviour;
      el['.foe .uf-cast i']!.style.width = `${(1 - (m.modeTicks - this.alpha) / this.foeWind.max) * 100}%`;
      el['.foe .uf-cast span']!.textContent = b.kind === 'boss' && m.pattern >= 0 ? (b.patterns[m.pattern]?.name ?? 'Lader') : b.kind === 'healer' ? 'Leger' : b.kind === 'lobber' ? 'Ildkule' : b.kind === 'bomber' ? 'Sprenger!' : 'Slår';
    }
    const marks: [string, School | 'plain'][] = [];
    if (m.stunTicks > 0) marks.push(['💫', 'holy']);
    if (m.rootTicks > 0) marks.push(['🌿', 'nature']);
    if (m.slowTicks > 0) marks.push(['🐌', 'frost']);
    if (m.enraged) marks.push(['😡', 'fire']);
    for (const d of m.dots) marks.push([SPELLS[d.id]?.icon ?? '🩸', d.school as School]);
    const key = marks.map((x) => x[0]).join('');
    if (key !== this.markKey) {
      this.markKey = key;
      el['.foe .uf-marks']!.replaceChildren(...marks.map(([s, c]) => iconEl(s, c)));
    }
    // Who it is after: alone that is always you.
    const after = sim.heroes[m.targetHero];
    const tot = el['.foe .tot']!;
    tot.classList.toggle('hidden', !m.aware || !after);
    if (after) {
      tot.textContent = after === sim.hero ? 'Etter deg' : `Etter ${CLASSES[after.classId].name}`;
    }
  }

  /** Your buffs, heals over time and shield, with seconds left. */
  private updateBuffs(): void {
    const h = this.sim.hero;
    const items: [string, School | 'plain', number, string][] = [];
    for (const b of h.buffs) {
      const s = SPELLS[b.id];
      items.push([s?.icon ?? '✨', s ? schoolOf(s.effects) : 'holy', Math.ceil(b.ticks / TICK_RATE), s?.name ?? '']);
    }
    for (const hot of h.hots) items.push(['💚', 'nature', Math.ceil((hot.left * hot.every) / TICK_RATE), 'Helbredelse']);
    if (h.absorb > 0) items.push(['🛡️', 'holy', Math.ceil(h.absorbTicks / TICK_RATE), `Skjold ${Math.ceil(h.absorb)}`]);
    const key = items.map((i) => i.join()).join(';');
    if (key === this.buffKey) return;
    this.buffKey = key;
    this.buffBar.replaceChildren(...items.map(([sign, tile, secs, name]) => {
      const e = iconEl(sign, tile, 'buff');
      e.title = name;
      const s = document.createElement('small');
      s.textContent = String(secs);
      e.append(s);
      return e;
    }));
  }

  /** What this run has given you: powers first, then lifts, then the spells you improved. */
  private updateCards(): void {
    const { cards } = this.sim.hero.run, bar = this.sim.loadout.bar;
    const key = Object.entries(cards).join();
    if (key === this.cardsKey) return;
    this.cardsKey = key;
    const seen: { sign: string; tile: School | 'steel' | 'plain'; n: number; title: string; evo: boolean; order: number; tier: number }[] = [];
    for (const [id, n] of Object.entries(cards)) {
      const [kind, a] = id.split(':') as [string, string];
      const c = cardOf(id, { ...cards, [id]: n - 1 }, bar) ?? cardOf(id, {}, bar);
      if (!c) continue;
      const words = c.lines.map((l) => l.text).join(', ');
      if (kind === 'e') {
        const own = seen.find((s) => s.sign === c.icon);
        if (own) Object.assign(own, { evo: true, tier: 4, title: `${c.name}: ${words}` });
        continue;
      }
      const sign = kind === 'j' ? c.badge! : c.icon;
      const same = seen.find((s) => s.sign === sign && s.order === (kind === 'p' ? 0 : kind === 'l' ? 1 : kind === 'j' ? 2 : kind === 'n' ? 3 : 4));
      if (same && kind !== 'n') {
        same.n += n;
        same.tier = Math.max(same.tier, c.tier);
        same.title += `\n${words}`;
      } else seen.push({ sign: kind === 'n' ? c.badge! : sign, tile: c.school ?? (c.kind === 'stat' ? 'steel' : 'plain'), n, title: `${c.name}: ${words}`, evo: false, order: kind === 'p' ? 0 : kind === 'l' ? 1 : kind === 'j' ? 2 : kind === 'n' ? 3 : 4, tier: c.tier });
      void a;
    }
    seen.sort((a, b) => a.order - b.order);
    this.cardsBox.replaceChildren(...seen.map((s) => {
      const e = iconEl(s.sign, s.tile, `have t${s.tier}${s.evo ? ' evo' : ''}`);
      e.title = s.title;
      const b = document.createElement('small');
      b.textContent = String(s.n);
      e.append(b);
      return e;
    }));
  }

  private updateCastBar(): void {
    const c = this.sim.hero.cast;
    this.castBar.classList.toggle('hidden', !c);
    if (!c) return;
    const s = this.sim.loadout.bar[c.slot];
    const channel = !!s?.channel;
    this.castBar.classList.toggle('channel', channel);
    const left = Math.max(0, c.ticks - this.alpha);
    const k = 1 - left / Math.max(1, c.total);
    this.el['.cast-fill']!.style.width = `${(channel ? 1 - k : k) * 100}%`;
    this.el['.cast-name']!.textContent = `${s?.name ?? ''} ${(left / TICK_RATE).toFixed(1).replace('.', ',')}`;
    const ico = this.castBar.querySelector<HTMLElement>('.ico');
    if (ico && s && ico.dataset.of !== s.id) {
      ico.dataset.of = s.id;
      setIcon(ico, s.icon, schoolOf(s.effects));
    }
  }

  /** The wide bar for the one in charge, or for an elite fighting you in its room. */
  private updateBossBar(): void {
    const sim = this.sim;
    const h = sim.hero;
    const boss = sim.monsters.find((m) => m.boss && m.mode !== 'dead' && m.aware) ?? sim.monsters.find((m) => m.elite && m.mode !== 'dead' && m.aware && m.homeRoom === h.room) ?? null;
    this.bossBar.classList.toggle('hidden', !boss);
    if (!boss) {
      this.bossShown = -1;
      return;
    }
    if (this.bossShown !== boss.id) {
      this.bossShown = boss.id;
      this.el['.boss-bar .boss-name']!.textContent = monsterName(boss, MONSTERS, ELITE.namePrefix);
    }
    this.bossBar.classList.toggle('enraged', boss.enraged);
    this.el['.boss-bar i']!.style.width = `${(boss.hp / boss.maxHp) * 100}%`;
  }

  /** Someone in charge has something to say. */
  private speak(who: string, words: string, skin?: MobId): void {
    const img = this.speech.querySelector('img')!;
    img.src = (skin && portrait('mob', skin)) || 'data:,';
    this.speech.querySelector('b')!.textContent = who;
    this.speech.querySelector('span')!.textContent = words;
    this.speech.classList.remove('hidden');
    this.speechUntil = performance.now() + 4200;
  }

  /** The number just drawn for that monster takes the colour of the spell. */
  private colour(id: number, school: string): void {
    if (school === 'physical') return;
    for (let i = this.floating.length - 1; i >= 0; i--) {
      const f = this.floating[i]!;
      if (f.id !== id || f.age > 0.05) continue;
      f.el.style.color = hex(SCHOOL_COLORS[school as School] ?? 0xffffff);
      return;
    }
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

  /** A big message across the screen for a few seconds. */
  private flash(text: string, ms: number, cls = ''): void {
    this.banner.textContent = text;
    this.banner.className = `banner ${cls}`;
    this.flashUntil = performance.now() + ms;
  }

  hide(): void {
    for (const f of this.cleanup) f();
    this.hand.dispose();
    this.root.classList.add('hidden');
    this.floaters.innerHTML = '';
    this.floating = [];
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
