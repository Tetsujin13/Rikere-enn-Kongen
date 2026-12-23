// The cards you pick when you grow during a run. Every run starts from
// nothing; the cards on offer are drawn from what your hero can already do.
//
//   spell  makes one of your own spells stronger, wider, quicker …
//   stat   a plain lift: damage, haste, health …
//   auto   a power that fires by itself while you fight
//   evo    what an auto becomes when it is full and its partner is there
//
// Plain data and pure functions: the simulation, the server and the screen
// read the same thing.

import type { BarSpell } from '../combat/loadout';
import type { School } from '../combat/types';
import type { StatMods } from '../hero/stats';
import { createRng, hashString } from '../rng';
import type { ClassId } from '../types';

export type SpellTweak = 'kraft' | 'ekko' | 'spredning' | 'bredde' | 'hurtig' | 'mester';
export type AutoId = 'kniver' | 'lyn' | 'frostpuls' | 'ildregn' | 'aander' | 'torner' | 'lysbronn' | 'glodspor' | 'giftsky' | 'hammer';
export type LiftId = 'styrke' | 'hurtighet' | 'blikk' | 'hud' | 'hjerte' | 'fot' | 'torst' | 'flyt';

export interface Lift {
  name: string;
  text: string;
  mods: StatMods;
  max: number;
}
export const LIFTS: Record<LiftId, Lift> = {
  styrke: { name: 'Rå styrke', text: '+22 % skade med alt', mods: { damage: 0.22, spellPower: 0.22 }, max: 3 },
  hurtighet: { name: 'Raske hender', text: '+18 % angreps- og kastefart', mods: { attackSpeed: 0.18 }, max: 3 },
  blikk: { name: 'Falkeblikk', text: '+12 % sjanse for kritisk treff', mods: { crit: 0.12 }, max: 3 },
  hud: { name: 'Jernhud', text: '12 % mindre skade', mods: { armor: 0.12 }, max: 3 },
  hjerte: { name: 'Stort hjerte', text: '+22 % liv, og fyller på like mye', mods: { health: 0.22 }, max: 3 },
  fot: { name: 'Lette føtter', text: '+10 % løpefart', mods: { speed: 0.1 }, max: 2 },
  torst: { name: 'Blodtørst', text: '7 % av skaden blir til liv', mods: { lifesteal: 0.07 }, max: 2 },
  flyt: { name: 'Klart hode', text: 'Evnene er klare 14 % fortere', mods: { cooldown: 0.14 }, max: 3 },
};

export interface Auto {
  name: string;
  text: string;
  school: School;
  max: number;
  /** Which lift turns it into its final form. */
  partner: LiftId;
  evo: { name: string; text: string };
  classes: readonly ClassId[];
}
export const AUTOS: Record<AutoId, Auto> = {
  kniver: { name: 'Svirrende kniver', text: 'Kniver går i ring rundt deg. Flere for hvert kort.', school: 'physical', max: 3, partner: 'fot', evo: { name: 'Knivstormen', text: 'Dobbelt så mange, i to ringer.' }, classes: ['warrior', 'rogue', 'hunter', 'paladin'] },
  lyn: { name: 'Kjedelyn', text: 'Slår ned i en fiende og hopper videre. Flere hopp for hvert kort.', school: 'nature', max: 3, partner: 'blikk', evo: { name: 'Uvær', text: 'Tre lyn om gangen.' }, classes: ['shaman', 'druid', 'mage', 'paladin'] },
  frostpuls: { name: 'Frostpuls', text: 'En kald ring som skader og sinker alle nær deg.', school: 'frost', max: 3, partner: 'hud', evo: { name: 'Fimbulvinter', text: 'Ringen fryser dem fast.' }, classes: ['mage', 'deathknight', 'shaman', 'priest'] },
  ildregn: { name: 'Ildregn', text: 'Glødende stein faller på fiendene. Flere for hvert kort.', school: 'fire', max: 3, partner: 'styrke', evo: { name: 'Dommedag', text: 'Dobbelt så mange, dobbelt så store.' }, classes: ['mage', 'warlock', 'shaman', 'warrior'] },
  aander: { name: 'Hjelpende ånder', text: 'Ånder flyr ut og finner fiendene selv. Flere for hvert kort.', school: 'shadow', max: 3, partner: 'hurtighet', evo: { name: 'Åndetoget', text: 'De kommer dobbelt så ofte.' }, classes: ['warlock', 'priest', 'deathknight', 'hunter', 'druid'] },
  torner: { name: 'Tornerustning', text: 'Den som slår deg, stikker seg. Alle rundt også.', school: 'nature', max: 3, partner: 'hjerte', evo: { name: 'Pinnsvinet', text: 'Tornene skyter ut hvert andre sekund.' }, classes: ['druid', 'warrior', 'paladin', 'deathknight'] },
  lysbronn: { name: 'Lysbrønn', text: 'En puls som leger deg og svir de andre.', school: 'holy', max: 3, partner: 'torst', evo: { name: 'Soloppgang', text: 'Dobbelt så stor, dobbelt så sterk.' }, classes: ['paladin', 'priest', 'druid'] },
  glodspor: { name: 'Glødende spor', text: 'Det brenner der du har løpt.', school: 'fire', max: 3, partner: 'flyt', evo: { name: 'Ildvei', text: 'Sporet er dobbelt så bredt.' }, classes: ['rogue', 'hunter', 'warlock', 'warrior'] },
  giftsky: { name: 'Giftsky', text: 'Alle nær deg puster inn noe de burde latt være.', school: 'nature', max: 3, partner: 'torst', evo: { name: 'Pesten', text: 'Skyen er dobbelt så stor.' }, classes: ['rogue', 'warlock', 'deathknight', 'hunter'] },
  hammer: { name: 'Tordenhammer', text: 'En hammer slår ned foran deg og bedøver.', school: 'holy', max: 3, partner: 'hud', evo: { name: 'Smiens dom', text: 'Tre hammere i vifte.' }, classes: ['paladin', 'shaman', 'warrior'] },
};
export const AUTO_IDS = Object.keys(AUTOS) as AutoId[];
export const LIFT_IDS = Object.keys(LIFTS) as LiftId[];
/** At most this many powers that fire by themselves. */
export const MAX_AUTOS = 4;

export const TWEAKS: Record<SpellTweak, { name: string; max: number }> = {
  kraft: { name: 'Sterkere', max: 2 },
  ekko: { name: 'Ekko', max: 2 },
  spredning: { name: 'Spredning', max: 2 },
  bredde: { name: 'Bredere', max: 2 },
  hurtig: { name: 'Hurtigere', max: 2 },
  mester: { name: 'Mesterlig', max: 1 },
};

export type Rarity = 'vanlig' | 'sjelden' | 'episk' | 'legende';
export interface Card {
  id: string;
  kind: 'spell' | 'stat' | 'auto' | 'evo';
  name: string;
  text: string;
  rarity: Rarity;
  /** The rank it takes you to, and the last one. */
  rank: number;
  max: number;
  icon: string;
  school?: School;
  /** What it can grow into. */
  hint?: string;
}

export type Cards = Readonly<Record<string, number>>;
const has = (c: Cards, id: string): number => c[id] ?? 0;

/** The mods of all lifts together. */
export function liftMods(c: Cards): StatMods {
  const out: StatMods = {};
  for (const id of LIFT_IDS) {
    const n = has(c, `l:${id}`);
    if (n === 0) continue;
    for (const [k, v] of Object.entries(LIFTS[id].mods) as [keyof StatMods, number][]) out[k] = (out[k] ?? 0) + v * n;
  }
  return out;
}

const flat = (s: BarSpell): BarSpell['effects'] => s.effects.flatMap((f) => (f.k === 'missile' ? [f, ...f.then] : [f]));
const HURTS = new Set(['strike', 'damage', 'dot', 'meteor']);
/** Which tweaks make sense for a spell. */
export function tweaksFor(s: BarSpell): SpellTweak[] {
  const fx = flat(s);
  const hurts = fx.some((f) => HURTS.has(f.k) || (f.k === 'aoe' && !!(f.amount || f.weapon)));
  const heals = fx.some((f) => f.k === 'heal' || f.k === 'hot' || f.k === 'absorb');
  const single = s.range !== 'self' && fx.some((f) => HURTS.has(f.k));
  const wide = fx.some((f) => f.k === 'aoe' || f.k === 'meteor');
  const out: SpellTweak[] = [];
  if (hurts || heals) out.push('kraft');
  if (hurts) out.push('ekko');
  if (single && !wide) out.push('spredning');
  if (wide) out.push('bredde');
  if (s.cooldown >= 5) out.push('hurtig');
  return out;
}

const TEXT: Record<SpellTweak, (r: number) => string> = {
  kraft: () => '+50 % virkning',
  ekko: (r) => `${r * 35} % sjanse for at den går av to ganger`,
  spredning: (r) => `Treffer ${r * 2} fiender til i nærheten, med 60 % styrke`,
  bredde: () => '+40 % rekkevidde på området',
  hurtig: () => 'Klar 25 % fortere, og koster mindre',
  mester: () => 'Hvert treff smeller i alle innen 4 meter',
};

/** Points put into one spell. */
export function spellRanks(c: Cards, spell: string): number {
  return (['kraft', 'ekko', 'spredning', 'bredde', 'hurtig'] as const).reduce((n, t) => n + has(c, `s:${spell}:${t}`), 0);
}

/** One card as it would look now. Null if it can't be taken (any more). */
export function cardOf(id: string, c: Cards, bar: readonly BarSpell[]): Card | null {
  const [kind, a, b] = id.split(':') as [string, string, string | undefined];
  const rank = has(c, id) + 1;
  if (kind === 'l') {
    const l = LIFTS[a as LiftId];
    if (!l || rank > l.max) return null;
    return { id, kind: 'stat', name: l.name, text: l.text, rarity: rank >= 2 ? 'sjelden' : 'vanlig', rank, max: l.max, icon: `lift-${a}` };
  }
  if (kind === 'a') {
    const x = AUTOS[a as AutoId];
    if (!x || rank > x.max) return null;
    return { id, kind: 'auto', name: x.name, text: x.text, rarity: rank === 1 ? 'episk' : 'sjelden', rank, max: x.max, icon: `auto-${a}`, school: x.school, hint: `Full, og med ${LIFTS[x.partner].name}: ${x.evo.name}` };
  }
  if (kind === 'e') {
    const x = AUTOS[a as AutoId];
    if (!x || rank > 1 || has(c, `a:${a}`) < x.max || has(c, `l:${x.partner}`) === 0) return null;
    return { id, kind: 'evo', name: x.evo.name, text: x.evo.text, rarity: 'legende', rank: 1, max: 1, icon: `auto-${a}`, school: x.school };
  }
  if (kind === 's' && b) {
    const s = bar.find((q) => q.id === a);
    const t = TWEAKS[b as SpellTweak];
    if (!s || !t || rank > t.max) return null;
    const school = (flat(s).find((f) => 'school' in f && !!f.school) as { school?: School } | undefined)?.school ?? 'physical';
    if (b === 'mester') {
      if (spellRanks(c, a) < 3) return null;
      return { id, kind: 'spell', name: `Mesterlig ${s.name.toLowerCase()}`, text: TEXT.mester(1), rarity: 'legende', rank: 1, max: 1, icon: s.icon, school };
    }
    return { id, kind: 'spell', name: `${s.name}: ${t.name.toLowerCase()}`, text: TEXT[b as SpellTweak](rank), rarity: rank === 2 ? 'episk' : spellRanks(c, a) > 0 ? 'sjelden' : 'vanlig', rank, max: t.max, icon: s.icon, school };
  }
  return null;
}

/** Everything that could be offered, with how likely it is. */
export function deck(c: Cards, bar: readonly BarSpell[], classId: ClassId): [string, number][] {
  const out: [string, number][] = [];
  const add = (id: string, weight: number) => {
    if (cardOf(id, c, bar)) out.push([id, weight]);
  };
  const autos = AUTO_IDS.filter((a) => has(c, `a:${a}`) > 0);
  for (const a of AUTO_IDS) {
    if (has(c, `e:${a}`)) continue;
    add(`e:${a}`, 60);
    const mine = AUTOS[a].classes.includes(classId);
    if (has(c, `a:${a}`) > 0) add(`a:${a}`, 9);
    else if (autos.length < MAX_AUTOS) add(`a:${a}`, mine ? 5 : 1.4);
  }
  // A lift that completes an evolution turns up more often.
  for (const l of LIFT_IDS) add(`l:${l}`, autos.some((a) => AUTOS[a].partner === l) && !has(c, `l:${l}`) ? 7 : 3.2);
  for (const s of bar) {
    for (const t of tweaksFor(s)) add(`s:${s.id}:${t}`, 1.5 + 0.7 * spellRanks(c, s.id));
    add(`s:${s.id}:mester`, 40);
  }
  return out;
}

/** Three cards (four with luck), always the same for the same run, hero and moment. */
export function drawCards(c: Cards, bar: readonly BarSpell[], classId: ClassId, seed: number, moment: string, count = 3): string[] {
  const rng = createRng(hashString(`kort:${seed}:${moment}`));
  const pool = deck(c, bar, classId);
  const out: string[] = [];
  while (out.length < count && pool.length > 0) {
    let pick = rng.next() * pool.reduce((n, p) => n + p[1], 0);
    let i = 0;
    while (i < pool.length - 1 && (pick -= pool[i]![1]) >= 0) i++;
    const [id] = pool.splice(i, 1)[0]!;
    // Never two cards for the same spell in one hand.
    const group = id.startsWith('s:') ? id.split(':')[1] : null;
    if (group && out.some((o) => o.startsWith(`s:${group}:`))) continue;
    out.push(id);
  }
  return out;
}

/**
 * «Glød»: what fills the bar during a run. It starts at 1 in every dungeon and
 * goes out when the run ends. About seven steps in a full clear, each with one card.
 */
export const runXpFor = (level: number): number => 30 + level * 14;
/** Each step also makes the hero a little stronger by itself. */
export const PER_GLOW: StatMods = { damage: 0.05, spellPower: 0.05, health: 0.04 };
/** Powers have three ranks; what each is worth in the old five. */
export const autoRank = (n: number): number => [0, 2, 3, 5][Math.min(3, n)]!;
export const KILL_XP = { small: 9, mid: 13, big: 30, boss: 70, elite: 2.4 } as const;

/** A sensible pick for the autopilot: finish what is started, then powers, then the rest. */
export function favourite(hand: readonly string[], c: Cards): number {
  const worth = (id: string): number => {
    if (id.startsWith('e:') || id.endsWith(':mester')) return 100;
    if (id.startsWith('a:')) return 20 + has(c, id) * 2;
    if (id.startsWith('s:')) return 14 + has(c, id) * 3;
    return id === 'l:styrke' || id === 'l:hjerte' ? 17 : 12;
  };
  return hand.reduce((b, id, i) => (worth(id) > worth(hand[b]!) ? i : b), 0);
}
