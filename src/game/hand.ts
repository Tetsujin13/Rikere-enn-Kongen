// The three cards you choose from when you grow during a run. Alone, the
// fight holds its breath while you choose; in a group it goes on.

import type { BarSpell } from '../core/combat/loadout';
import { cardOf, TIERS, type Card, type Cards } from '../core/run/cards';
import { iconEl } from '../ui/icon';
import { sfx } from './sound';

export class Hand {
  private shown = '';
  private at = 0;
  private picked = -1;
  open = false;
  private onKey: (e: KeyboardEvent) => void;

  /** @param answer 0..2 picks a card, 'nytt' asks for others */
  constructor(
    private root: HTMLElement,
    private answer: (a: number | 'nytt') => void,
  ) {
    this.onKey = (e) => {
      if (!this.open) return;
      const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (n) this.choose(Number(n[1]) - 1, e.repeat);
      else if (e.code === 'KeyR' && !e.repeat) this.redraw();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    // Before the controls get to see the key.
    window.addEventListener('keydown', this.onKey, true);
  }

  private get ready(): boolean {
    return performance.now() - this.at > 420;
  }
  private choose(i: number, repeat = false): void {
    if (repeat || this.picked >= 0 || !this.ready) return;
    const el = this.root.querySelectorAll<HTMLElement>('.run-card')[i];
    if (!el) return;
    this.picked = i;
    el.classList.add('taken');
    this.root.classList.add('leaving');
    sfx.play('card');
    // Let the card land before the fight goes on.
    window.setTimeout(() => this.answer(i), 230);
  }
  private redraw(): void {
    if (this.picked >= 0 || !this.ready) return;
    this.answer('nytt');
  }

  show(hand: readonly string[] | null, cards: Cards, bar: readonly BarSpell[], level: number, redraws: number, waiting: number): void {
    const key = hand ? hand.join('|') + redraws : '';
    if (key === this.shown) return;
    this.shown = key;
    this.open = !!hand;
    this.root.classList.toggle('hidden', !hand);
    this.root.classList.remove('leaving');
    if (!hand) return;
    if (document.pointerLockElement) document.exitPointerLock();
    this.at = performance.now();
    this.picked = -1;
    const all = hand.map((id) => cardOf(id, cards, bar));
    const jewels = all.every((c) => c?.kind === 'jewel'), best = Math.max(...all.map((c) => c?.tier ?? 0));
    this.root.dataset.tier = String(best);
    const title = document.createElement('div');
    title.className = 'hand-title';
    title.innerHTML = `${best >= 3 ? `<em class="t${best}">${best === 4 ? 'Legendarisk hell!' : 'Lykketreff!'}</em>` : ''}<b>${jewels ? 'Et smykke til deg' : `Glød ${level + 1}`}</b><span>Velg ett – det varer til hulen er ferdig${waiting > 1 ? ` · ${waiting} valg igjen` : ''}</span>`;
    const row = document.createElement('div');
    row.className = 'hand-row';
    all.forEach((c, i) => c && row.append(this.card(c, i)));
    const again = document.createElement('button');
    again.className = 'btn hand-again';
    again.disabled = redraws === 0;
    again.textContent = `Trekk nye (${redraws})`;
    again.title = 'R';
    again.onclick = () => this.redraw();
    this.root.replaceChildren(title, row, again);
    if (best >= 3) window.setTimeout(() => this.open && sfx.play('lucky'), 260);
  }

  private card(c: Card, i: number): HTMLElement {
    const make = (tag: string, cls: string, text = ''): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      e.textContent = text;
      return e;
    };
    const el = make('button', `run-card t${c.tier}`);
    el.style.setProperty('--i', String(i));
    // Top to bottom, each in its own place in the flow: nothing can lie over anything else.
    const pic = make('span', 'rc-pic');
    pic.append(iconEl(c.icon, c.school ?? (c.kind === 'stat' ? 'steel' : 'plain'), 'rc-ico'));
    if (c.badge) pic.append(iconEl(c.badge, c.school ?? 'plain', 'rc-badge'));
    const list = make('ul', 'rc-lines');
    for (const l of c.lines) list.append(make('li', l.star ? 'star' : '', l.text));
    const tag = c.rank === 1 ? make('span', 'rc-new', 'Ny!') : make('span', 'rc-level', c.max ? `Trinn ${c.rank} av ${c.max}` : `Kort nummer ${c.rank}`);
    const head = make('span', 'rc-head');
    head.append(make('span', 'rc-tier', TIERS[c.tier]!.name));
    const sort = make('span', 'rc-sort');
    sort.append(make('span', '', c.sort), tag);
    el.append(head, pic, make('strong', 'rc-name', c.name), sort, list);
    if (c.hint) el.append(make('span', 'rc-hint', c.hint));
    el.append(make('kbd', '', String(i + 1)));
    el.onclick = () => this.choose(i);
    return el;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.root.classList.add('hidden');
    this.root.replaceChildren();
    this.open = false;
  }
}
