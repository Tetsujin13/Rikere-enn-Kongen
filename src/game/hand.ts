// The three cards you choose from when you grow during a run. Alone, the
// fight holds its breath while you choose; in a group it goes on.

import type { BarSpell } from '../core/combat/loadout';
import { cardOf, type Card, type Cards } from '../core/run/cards';
import { iconEl } from '../ui/icon';
import { sfx } from './sound';

const WORD: Record<Card['kind'], string> = { spell: 'Evne', stat: 'Styrke', auto: 'Kraft', evo: 'Forvandling' };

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
    const title = document.createElement('div');
    title.className = 'hand-title';
    title.innerHTML = `<b>Glød ${level + 1}</b><span>Velg ett kort – det varer til hulen er ferdig${waiting > 1 ? ` · ${waiting} valg igjen` : ''}</span>`;
    const row = document.createElement('div');
    row.className = 'hand-row';
    hand.forEach((id, i) => {
      const c = cardOf(id, cards, bar);
      if (c) row.append(this.card(c, i));
    });
    const again = document.createElement('button');
    again.className = 'btn hand-again';
    again.disabled = redraws === 0;
    again.textContent = `Trekk nye (${redraws})`;
    again.title = 'R';
    again.onclick = () => this.redraw();
    this.root.replaceChildren(title, row, again);
  }

  private card(c: Card, i: number): HTMLElement {
    const el = document.createElement('button');
    el.className = `run-card r-${c.rarity}`;
    el.style.setProperty('--i', String(i));
    const pic = iconEl(c.icon, c.school ?? (c.kind === 'stat' ? 'steel' : 'plain'), 'run-pic');
    const kind = document.createElement('span');
    kind.className = 'run-kind';
    kind.textContent = WORD[c.kind];
    const name = document.createElement('strong');
    name.textContent = c.name;
    const text = document.createElement('p');
    text.textContent = c.text;
    const rank = document.createElement('span');
    rank.className = 'run-rank';
    for (let q = 0; q < c.max; q++) {
      const s = document.createElement('i');
      if (q < c.rank) s.className = q === c.rank - 1 ? 'new' : 'on';
      rank.append(s);
    }
    const key = document.createElement('kbd');
    key.textContent = String(i + 1);
    if (c.hint) {
      const hint = document.createElement('span');
      hint.className = 'run-hint';
      hint.textContent = c.hint;
      el.append(hint);
    }
    el.append(pic, kind, name, text, rank, key);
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
