// The cards you pick when you grow during a run. Every run starts from
// nothing, and what is on offer belongs to your own class and nobody else's:
//
//   s  one of your own spells, better in one to four ways at once
//   p  a power that fires by itself; every class has three of its own
//   e  what a power becomes when it is full and its partner is there
//   l  a plain lift: damage, haste, health …
//   j  jewellery: a necklace bound to one spell, or a ring or trinket for all
//
// Every card has a tier. The rarer it is, the more it does: more lines, bigger
// numbers, and from «Episk» up a special that changes how the spell works.
// A card's id holds all of it, so the server deals and reads the same hand.

import type { BarSpell } from '../combat/loadout';
import type { School } from '../combat/types';
import type { StatMods } from '../hero/stats';
import { createRng, hashString } from '../rng';
import type { ClassId } from '../types';

export type Tier = 0 | 1 | 2 | 3 | 4;
export type Rarity = 'vanlig' | 'uvanlig' | 'sjelden' | 'episk' | 'legendarisk';
export const TIERS: readonly { id: Rarity; name: string; weight: number; mult: number; rolls: number }[] = [
  { id: 'vanlig', name: 'Vanlig', weight: 52, mult: 1, rolls: 1 },
  { id: 'uvanlig', name: 'Uvanlig', weight: 27, mult: 1.5, rolls: 1 },
  { id: 'sjelden', name: 'Sjelden', weight: 13, mult: 1.5, rolls: 2 },
  { id: 'episk', name: 'Episk', weight: 6, mult: 1.8, rolls: 2 },
  { id: 'legendarisk', name: 'Legendarisk', weight: 2.2, mult: 2.2, rolls: 3 },
];

// ---------------------------------------------------------------- lifts

export type LiftId = 'styrke' | 'hurtighet' | 'blikk' | 'hud' | 'hjerte' | 'fot' | 'torst' | 'flyt';
export interface Lift { name: string; mods: StatMods; text: (k: number) => string }
const pct = (v: number): string => `${Math.round(v * 100)} %`;
export const LIFTS: Record<LiftId, Lift> = {
  styrke: { name: 'Rå styrke', mods: { damage: 0.12, spellPower: 0.12 }, text: (k) => `+${pct(0.12 * k)} skade med alt` },
  hurtighet: { name: 'Raske hender', mods: { attackSpeed: 0.1 }, text: (k) => `+${pct(0.1 * k)} angreps- og kastefart` },
  blikk: { name: 'Falkeblikk', mods: { crit: 0.07 }, text: (k) => `+${pct(0.07 * k)} sjanse for kritisk treff` },
  hud: { name: 'Jernhud', mods: { armor: 0.07 }, text: (k) => `${pct(0.07 * k)} mindre skade` },
  hjerte: { name: 'Stort hjerte', mods: { health: 0.13 }, text: (k) => `+${pct(0.13 * k)} liv, og fyller på like mye` },
  fot: { name: 'Lette føtter', mods: { speed: 0.06 }, text: (k) => `+${pct(0.06 * k)} løpefart` },
  torst: { name: 'Blodtørst', mods: { lifesteal: 0.035 }, text: (k) => `${(3.5 * k).toFixed(1).replace('.0', '').replace('.', ',')} % av skaden blir til liv` },
  flyt: { name: 'Klart hode', mods: { cooldown: 0.08 }, text: (k) => `Evnene er klare ${pct(0.08 * k)} fortere` },
};
export const LIFT_IDS = Object.keys(LIFTS) as LiftId[];
export const LIFT_MAX = 6;

// ---------------------------------------------------------------- powers

/** How a power works; what it looks like and what it is called is the class's own. */
export type Engine = 'kniver' | 'lyn' | 'frostpuls' | 'ildregn' | 'aander' | 'torner' | 'lysbronn' | 'glodspor' | 'giftsky' | 'hammer';
export interface Power { classId: ClassId; engine: Engine; school: School; name: string; text: string; partner: LiftId; evo: { name: string; text: string } }
const w = (classId: ClassId, engine: Engine, school: School, partner: LiftId, name: string, text: string, evoName: string, evoText: string): Power => ({ classId, engine, school, partner, name, text, evo: { name: evoName, text: evoText } });
export const POWERS = {
  oksevirvel: w('warrior', 'kniver', 'physical', 'styrke', 'Øksevirvel', 'Kasteøkser går i ring rundt deg', 'Øksestormen', 'Dobbelt så mange, i to ringer'),
  jordskjelv: w('warrior', 'hammer', 'physical', 'hud', 'Jordskjelv', 'Bakken sprekker foran deg og slår dem over ende', 'Landskredet', 'Tre sprekker i vifte'),
  stridsnag: w('warrior', 'torner', 'physical', 'hjerte', 'Stridsnag', 'Den som slår deg, får igjen med renter', 'Berserkens nag', 'Slår ut av seg selv hvert andre sekund'),
  dommens: w('paladin', 'hammer', 'holy', 'hud', 'Dommens hammer', 'En hammer av lys faller og bedøver', 'Den siste dom', 'Tre hammere i vifte'),
  vigslet: w('paladin', 'lysbronn', 'holy', 'hjerte', 'Vigslet grunn', 'Jorda under deg legger deg og svir de andre', 'Hellig mark', 'Dobbelt så stor, dobbelt så sterk'),
  lysskjold: w('paladin', 'kniver', 'holy', 'hurtighet', 'Vernende skjold', 'Skjold av lys kretser rundt deg', 'Skjoldborgen', 'Dobbelt så mange, i to ringer'),
  rimstorm: w('deathknight', 'frostpuls', 'frost', 'hud', 'Rimstorm', 'En ring av rim skader og sinker alle nær deg', 'Fimbulvinter', 'Ringen fryser dem fast'),
  pestsky: w('deathknight', 'giftsky', 'shadow', 'torst', 'Pestsky', 'Alle nær deg råtner på rot', 'Svartedauden', 'Skyen er dobbelt så stor'),
  runeblad: w('deathknight', 'kniver', 'frost', 'styrke', 'Dansende runeblad', 'Runesverd slåss ved siden av deg', 'De dødes dans', 'Dobbelt så mange, i to ringer'),
  kjedelyn: w('shaman', 'lyn', 'nature', 'blikk', 'Kjedelyn', 'Slår ned i en fiende og hopper videre', 'Uvær', 'Tre lyn om gangen'),
  jordstoet: w('shaman', 'hammer', 'nature', 'hjerte', 'Jordstøt', 'Et totem slår i bakken og bedøver', 'Jordens vrede', 'Tre støt i vifte'),
  lavautbrudd: w('shaman', 'ildregn', 'fire', 'styrke', 'Lavautbrudd', 'Glødende stein faller på fiendene', 'Vulkanen', 'Dobbelt så mange, dobbelt så store'),
  haukeflokk: w('hunter', 'aander', 'physical', 'hurtighet', 'Haukeflokk', 'Hauker stuper på fiendene helt selv', 'Ørnenes konge', 'De stuper dobbelt så ofte'),
  pilregn: w('hunter', 'ildregn', 'physical', 'blikk', 'Pilregn', 'Piler hagler ned over dem', 'Himmelen formørkes', 'Dobbelt så mange, dobbelt så tett'),
  snarespor: w('hunter', 'glodspor', 'nature', 'fot', 'Snarespor', 'Tornefeller blir liggende der du har løpt', 'Tornekrattet', 'Sporet er dobbelt så bredt'),
  knivvifte: w('rogue', 'kniver', 'physical', 'fot', 'Knivvifte', 'Kniver virvler rundt deg', 'Knivstormen', 'Dobbelt så mange, i to ringer'),
  giftdunst: w('rogue', 'giftsky', 'nature', 'torst', 'Giftdunst', 'Alle nær deg puster inn noe de burde latt være', 'Dødens pust', 'Skyen er dobbelt så stor'),
  skyggesteg: w('rogue', 'glodspor', 'shadow', 'flyt', 'Skyggesteg', 'Skyggen din skjærer i dem som følger etter', 'Nattens kappe', 'Skyggen er dobbelt så bred'),
  tornekaape: w('druid', 'torner', 'nature', 'hjerte', 'Tornekåpe', 'Den som slår deg, stikker seg', 'Villrosen', 'Tornene skyter ut hvert andre sekund'),
  skogsaander: w('druid', 'aander', 'nature', 'hurtighet', 'Skogsånder', 'Små lys fra skogen finner fiendene selv', 'Skogens hær', 'De kommer dobbelt så ofte'),
  stjernefall: w('druid', 'ildregn', 'arcane', 'styrke', 'Stjernefall', 'Stjerner faller på fiendene', 'Stjernenatt', 'Dobbelt så mange, dobbelt så store'),
  boennboelge: w('priest', 'lysbronn', 'holy', 'torst', 'Bønnens bølge', 'En bølge av lys leger deg og svir de andre', 'Soloppgang', 'Dobbelt så stor, dobbelt så sterk'),
  skyggevesen: w('priest', 'aander', 'shadow', 'hurtighet', 'Skyggevesener', 'Skygger flyr ut og finner fiendene selv', 'Skyggetoget', 'De kommer dobbelt så ofte'),
  lysnova: w('priest', 'frostpuls', 'holy', 'flyt', 'Blendende lys', 'En ring av lys skader og sinker alle nær deg', 'Åpenbaringen', 'Ringen holder dem fast'),
  frostnova: w('mage', 'frostpuls', 'frost', 'hud', 'Frostnova', 'En kald ring som skader og sinker alle nær deg', 'Istiden', 'Ringen fryser dem fast'),
  meteorregn: w('mage', 'ildregn', 'fire', 'styrke', 'Meteorregn', 'Brennende stein faller på fiendene', 'Dommedag', 'Dobbelt så mange, dobbelt så store'),
  arkane: w('mage', 'aander', 'arcane', 'flyt', 'Arkane gnister', 'Gnister flyr ut og finner fiendene selv', 'Arkant fyrverkeri', 'De kommer dobbelt så ofte'),
  sjelejegere: w('warlock', 'aander', 'shadow', 'hurtighet', 'Sjelejegere', 'Bundne sjeler jager fiendene for deg', 'Den ville jakt', 'De kommer dobbelt så ofte'),
  felild: w('warlock', 'glodspor', 'fire', 'fot', 'Felild', 'Det brenner grønt der du har løpt', 'Helvetesveien', 'Sporet er dobbelt så bredt'),
  forbannelse: w('warlock', 'giftsky', 'shadow', 'torst', 'Forbannelsen', 'Alle nær deg visner', 'Undergangen', 'Skyen er dobbelt så stor'),
} as const satisfies Record<string, Power>;
export type PowerId = keyof typeof POWERS;
export const POWER_IDS = Object.keys(POWERS) as PowerId[];
export const POWER_MAX = 5;

// ---------------------------------------------------------------- better spells

export type Buff = 'kraft' | 'krit' | 'fart' | 'bredde' | 'ekko' | 'flere' | 'etter' | 'liv' | 'smell' | 'dobbel' | 'frys' | 'gratis';
/** Points of each, per spell. */
export type Buffs = Partial<Record<Buff, number>>;
/** One point; the text for so many. */
const BUFFS: Record<Buff, { step: number; text: (v: number) => string; special?: boolean }> = {
  kraft: { step: 0.2, text: (v) => `+${pct(v)} virkning` },
  krit: { step: 0.1, text: (v) => `+${pct(v)} sjanse for kritisk` },
  fart: { step: 0.1, text: (v) => `Klar ${pct(v)} fortere` },
  bredde: { step: 0.16, text: (v) => `+${pct(v)} større område` },
  ekko: { step: 0.14, text: (v) => `${pct(v)} sjanse for at den går av to ganger` },
  flere: { step: 1, text: (v) => (v < 1.5 ? 'Treffer én fiende til' : `Treffer ${Math.round(v)} fiender til`) },
  etter: { step: 0.25, text: (v) => `Skader ${pct(v)} til over fire sekunder` },
  liv: { step: 0.06, text: (v) => `${pct(v)} av skaden blir til liv` },
  smell: { step: 1, special: true, text: () => 'Hvert treff smeller i alle innen fire meter' },
  dobbel: { step: 1, special: true, text: () => 'Går alltid av en gang til, med halv kraft' },
  frys: { step: 1, special: true, text: () => 'Lammer den som blir truffet i et sekund' },
  gratis: { step: 1, special: true, text: () => 'Koster ingenting' },
};
/** Most of it a spell can have. */
const CAP: Partial<Record<Buff, number>> = { fart: 0.5, ekko: 0.8, krit: 0.6, bredde: 1.2, flere: 5, liv: 0.3 };

export type Cards = Readonly<Record<string, number>>;

const flat = (s: BarSpell): BarSpell['effects'] => s.effects.flatMap((f) => (f.k === 'missile' ? [f, ...f.then] : [f]));
const HURTS = new Set(['strike', 'damage', 'dot', 'meteor']);
export const schoolOfSpell = (s: BarSpell): School => (flat(s).find((f) => 'school' in f && !!f.school) as { school?: School } | undefined)?.school ?? 'physical';
/** What can be made better about a spell: [plain, special]. */
export function buffsFor(s: BarSpell): [Buff[], Buff[]] {
  const fx = flat(s);
  const hurts = fx.some((f) => HURTS.has(f.k) || (f.k === 'aoe' && !!(f.amount || f.weapon)));
  const heals = fx.some((f) => f.k === 'heal' || f.k === 'hot' || f.k === 'absorb');
  const single = s.range !== 'self' && fx.some((f) => HURTS.has(f.k)), wide = fx.some((f) => f.k === 'aoe' || f.k === 'meteor');
  const plain: Buff[] = [], special: Buff[] = [];
  if (hurts || heals) plain.push('kraft');
  if (hurts) plain.push('krit', 'ekko', 'liv');
  if (hurts && single) plain.push('etter', 'flere');
  if (wide) plain.push('bredde');
  if (s.cooldown >= 4 || s.cast > 0) plain.push('fart');
  if (hurts) special.push('dobbel');
  if (hurts && single) special.push('smell', 'frys');
  if (Object.values(s.cost).some((v) => typeof v === 'number' && v > 0)) special.push('gratis');
  return [plain, special];
}

// ---------------------------------------------------------------- jewellery

export type JewelSlot = 'halskjede' | 'ring' | 'smykke' | 'brosje' | 'amulett';
interface Relic { slot: JewelSlot; name: string; icon: string; text: (k: number) => string; mods?: StatMods; /** What it does that no number does. */ does?: 'hell' | 'laering' | 'foniks' | 'beger' | 'gull' | 'hopp' }
export const RELICS = {
  blodring: { slot: 'ring', name: 'Blodring', icon: '🩸', mods: { lifesteal: 0.05 }, text: (k) => `${pct(0.05 * k)} av skaden blir til liv` },
  gnistring: { slot: 'ring', name: 'Gnistring', icon: '⚡', mods: { attackSpeed: 0.12 }, text: (k) => `+${pct(0.12 * k)} angreps- og kastefart` },
  steinring: { slot: 'ring', name: 'Steinring', icon: '🔰', mods: { armor: 0.1 }, text: (k) => `${pct(0.1 * k)} mindre skade` },
  rovring: { slot: 'ring', name: 'Rovdyrets ring', icon: '👁️', mods: { crit: 0.09, critDamage: 0.2 }, text: (k) => `+${pct(0.09 * k)} kritisk, og kritiske treff slår hardere` },
  hjertestein: { slot: 'amulett', name: 'Hjertestein', icon: '❤️', mods: { health: 0.2 }, text: (k) => `+${pct(0.2 * k)} liv` },
  solstein: { slot: 'amulett', name: 'Solstein', icon: '💠', mods: { damage: 0.15, spellPower: 0.15 }, text: (k) => `+${pct(0.15 * k)} skade med alt` },
  timeglass: { slot: 'smykke', name: 'Lommetimeglass', icon: '⏳', mods: { cooldown: 0.12 }, text: (k) => `Evnene er klare ${pct(0.12 * k)} fortere` },
  vindfjaer: { slot: 'brosje', name: 'Vindfjær', icon: '🥾', mods: { speed: 0.1 }, does: 'hopp', text: (k) => `+${pct(0.1 * k)} løpefart, og du hopper høyere` },
  kloever: { slot: 'smykke', name: 'Firkløver', icon: '🍀', does: 'hell', text: (k) => `Mer hell: bedre kort resten av hulen (+${Math.round(k)})` },
  ugle: { slot: 'brosje', name: 'Uglebrosje', icon: '🦉', does: 'laering', text: (k) => `Gløden vokser ${pct(0.2 * k)} fortere` },
  beger: { slot: 'smykke', name: 'Bunnløst beger', icon: '🍷', does: 'beger', text: (k) => `${1 + Math.floor(k / 1.5)} drikker med en gang, og de virker bedre`, mods: { potionHeal: 0.15 } },
  foniks: { slot: 'smykke', name: 'Fønikspust', icon: '🔥', does: 'foniks', text: () => 'Faller du, reiser du deg igjen med halvt liv. Én gang.' },
  goldgaas: { slot: 'smykke', name: 'Gullgåsa', icon: '🪙', does: 'gull', text: (k) => `Alt du knuser, har ${pct(0.6 * k)} mer gull i seg` },
} as const satisfies Record<string, Relic>;
export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
const SLOT_ICON: Record<JewelSlot, string> = { halskjede: 'slot-neck', ring: 'slot-ring', smykke: 'slot-trinket', brosje: '🎖️', amulett: '📿' };
const SLOT_NAME: Record<JewelSlot, string> = { halskjede: 'Halskjede', ring: 'Ring', smykke: 'Klenodium', brosje: 'Brosje', amulett: 'Amulett' };

// ---------------------------------------------------------------- reading a card

export interface Card {
  id: string;
  kind: 'spell' | 'stat' | 'power' | 'evo' | 'jewel';
  /** What it is, in a word: «Evne», «Ring» … */
  sort: string;
  name: string;
  tier: Tier;
  rarity: Rarity;
  lines: { text: string; star?: boolean }[];
  /** How many of it you will have with this one; 1 = new to you. */
  rank: number;
  max?: number;
  icon: string;
  /** A second picture: the spell a necklace is bound to. */
  badge?: string;
  school?: School;
  /** What it can grow into. */
  hint?: string;
}

/** What a run's cards add up to. */
export interface Sum {
  mods: StatMods;
  spells: Record<string, Buffs>;
  powers: Partial<Record<PowerId, number>>;
  evos: Partial<Record<PowerId, true>>;
  lifts: Partial<Record<LiftId, number>>;
  relics: Partial<Record<RelicId, number>>;
  /** How many cards each spell has had. */
  taken: Record<string, number>;
}
interface Parsed { kind: string; what: string; tier: Tier; buffs: [Buff, number][] }
const parse = (id: string): Parsed => {
  const [kind = '', what = '', tier = '0', rolled = ''] = id.split(':');
  return { kind, what, tier: Math.max(0, Math.min(4, Number(tier) || 0)) as Tier, buffs: rolled ? rolled.split(',').map((b): [Buff, number] => { const [n, v] = b.split('=') as [Buff, string]; return [n, Number(v) || 0]; }).filter(([n]) => n in BUFFS) : [] };
};
export function sumOf(cards: Cards): Sum {
  const out: Sum = { mods: {}, spells: {}, powers: {}, evos: {}, lifts: {}, relics: {}, taken: {} };
  const mods = (m: StatMods, k: number) => { for (const [q, v] of Object.entries(m) as [keyof StatMods, number][]) out.mods[q] = (out.mods[q] ?? 0) + v * k; };
  for (const [id, n] of Object.entries(cards)) for (let i = 0; i < n; i++) {
    const c = parse(id), k = TIERS[c.tier]!.mult;
    const spell = () => {
      const b = (out.spells[c.what] ??= {});
      for (const [q, v] of c.buffs) b[q] = Math.min(CAP[q] ?? 99, (b[q] ?? 0) + v);
    };
    if (c.kind === 's') { spell(); out.taken[c.what] = (out.taken[c.what] ?? 0) + 1; }
    else if (c.kind === 'n') spell();
    else if (c.kind === 'l' && c.what in LIFTS) { mods(LIFTS[c.what as LiftId].mods, k); out.lifts[c.what as LiftId] = (out.lifts[c.what as LiftId] ?? 0) + 1; }
    else if (c.kind === 'p' && c.what in POWERS) out.powers[c.what as PowerId] = Math.min(POWER_MAX, (out.powers[c.what as PowerId] ?? 0) + (c.tier >= 2 ? 2 : 1));
    else if (c.kind === 'e' && c.what in POWERS) out.evos[c.what as PowerId] = true;
    else if (c.kind === 'j' && c.what in RELICS) { const r: Relic = RELICS[c.what as RelicId]; if (r.mods) mods(r.mods, k); out.relics[c.what as RelicId] = (out.relics[c.what as RelicId] ?? 0) + k; }
  }
  return out;
}

const lines = (buffs: readonly [Buff, number][]): Card['lines'] => buffs.map(([b, v]) => ({ text: BUFFS[b].text(v), ...(BUFFS[b].special ? { star: true } : {}) }));

/** One card as it would look now. Null if it can't be taken (any more). */
export function cardOf(id: string, cards: Cards, bar: readonly BarSpell[]): Card | null {
  const c = parse(id), sum = sumOf(cards), t = TIERS[c.tier]!, base = { id, tier: c.tier, rarity: t.id };
  if (c.kind === 's' || c.kind === 'n') {
    const s = bar.find((q) => q.id === c.what);
    if (!s || !c.buffs.length) return null;
    if (c.kind === 's') return { ...base, kind: 'spell', sort: 'Evne', name: s.name, lines: lines(c.buffs), rank: (sum.taken[s.id] ?? 0) + 1, icon: s.icon, school: schoolOfSpell(s) };
    const had = Object.keys(cards).filter((q) => q.startsWith(`n:${s.id}:`)).length;
    return { ...base, kind: 'jewel', sort: 'Halskjede', name: `${s.name}s kjede`.replace('ss kjede', 's kjede'), lines: lines(c.buffs), rank: had + 1, icon: SLOT_ICON.halskjede, badge: s.icon, school: schoolOfSpell(s) };
  }
  if (c.kind === 'l') {
    const l = LIFTS[c.what as LiftId], had = sum.lifts[c.what as LiftId] ?? 0;
    if (!l || had >= LIFT_MAX) return null;
    return { ...base, kind: 'stat', sort: 'Styrke', name: l.name, lines: [{ text: l.text(t.mult) }], rank: had + 1, max: LIFT_MAX, icon: `lift-${c.what}` };
  }
  if (c.kind === 'p') {
    const x = POWERS[c.what as PowerId], had = sum.powers[c.what as PowerId] ?? 0;
    if (!x || had >= POWER_MAX) return null;
    const rank = Math.min(POWER_MAX, had + (c.tier >= 2 ? 2 : 1));
    return { ...base, kind: 'power', sort: 'Kraft', name: x.name, lines: [{ text: had ? `Sterkere: fra trinn ${had} til ${rank}` : x.text }, ...(had ? [] : [{ text: 'Går av seg selv mens du slåss' }])], rank, max: POWER_MAX, icon: `auto-${x.engine}`, school: x.school, hint: `Full, og med ${LIFTS[x.partner].name}: ${x.evo.name}` };
  }
  if (c.kind === 'e') {
    const x = POWERS[c.what as PowerId];
    if (!x || sum.evos[c.what as PowerId] || (sum.powers[c.what as PowerId] ?? 0) < POWER_MAX || !sum.lifts[x.partner]) return null;
    return { ...base, tier: 4, rarity: 'legendarisk', kind: 'evo', sort: 'Forvandling', name: x.evo.name, lines: [{ text: x.evo.text, star: true }, { text: `${x.name} blir til noe nytt` }], rank: 1, max: 1, icon: `auto-${x.engine}`, school: x.school };
  }
  if (c.kind === 'j') {
    const r: Relic | undefined = RELICS[c.what as RelicId];
    if (!r || (r.does === 'foniks' && sum.relics.foniks)) return null;
    const had = Object.keys(cards).filter((q) => q.startsWith(`j:${c.what}:`)).reduce((n, q) => n + (cards[q] ?? 0), 0);
    return { ...base, kind: 'jewel', sort: SLOT_NAME[r.slot], name: r.name, lines: [{ text: r.text(t.mult), ...(r.does ? { star: true } : {}) }], rank: had + 1, icon: SLOT_ICON[r.slot], badge: r.icon };
  }
  return null;
}

// ---------------------------------------------------------------- dealing

export type HandKind = 'evner' | 'smykker';
type Rng = ReturnType<typeof createRng>;

/** Every point of luck lifts the odds of the good ones. */
function tier(rng: Rng, luck: number, least: Tier = 0): Tier {
  const odds = TIERS.map((t, i) => (i < least ? 0 : t.weight * (1 + luck * 0.22 * i)));
  let pick = rng.next() * odds.reduce((a, b) => a + b, 0);
  for (let i = 0; i < odds.length; i++) if ((pick -= odds[i]!) < 0) return i as Tier;
  return least;
}
const round = (v: number): number => Math.round(v * 100) / 100;
/** The lines on a spell's card: as many as the tier gives, never the same twice. */
function roll(rng: Rng, s: BarSpell, t: Tier, had: Buffs): string {
  const [plain, special] = buffsFor(s), T = TIERS[t]!, out: string[] = [];
  const pool = plain.filter((b) => (had[b] ?? 0) < (CAP[b] ?? 99) - 0.01);
  if (t >= 3) {
    const fresh = special.filter((b) => !had[b]);
    if (fresh.length) out.push(`${fresh[Math.floor(rng.next() * fresh.length)]!}=1`);
  }
  for (let i = 0; i < T.rolls && pool.length; i++) {
    // Plain strength is the commonest thing to get.
    const heavy = pool.includes('kraft') && rng.next() < 0.3 ? pool.indexOf('kraft') : Math.floor(rng.next() * pool.length);
    const [b] = pool.splice(heavy, 1) as [Buff];
    out.push(`${b}=${b === 'flere' ? Math.max(1, Math.round(T.mult)) : round(BUFFS[b].step * T.mult)}`);
  }
  return out.join(',');
}

/** Three cards, always the same for the same run, hero and moment. */
export function drawCards(cards: Cards, bar: readonly BarSpell[], classId: ClassId, seed: number, moment: string, kind: HandKind = 'evner', least: Tier = 0, count = 3): string[] {
  const rng = createRng(hashString(`kort:${seed}:${moment}`)), sum = sumOf(cards), luck = sum.relics.kloever ?? 0;
  const out: string[] = [];
  const able = bar.filter((s) => buffsFor(s)[0].length > 0);
  const add = (id: string): boolean => {
    const what = id.split(':').slice(0, 2).join(':');
    if (out.some((o) => o.startsWith(`${what}:`)) || !cardOf(id, cards, bar)) return false;
    out.push(id);
    return true;
  };
  if (kind === 'smykker') {
    for (let i = 0; i < 40 && out.length < count; i++) {
      const t = tier(rng, luck + 1, least);
      if (rng.next() < 0.4 && able.length) {
        const s = able[Math.floor(rng.next() * able.length)]!;
        add(`n:${s.id}:${t}:${roll(rng, s, t, sum.spells[s.id] ?? {})}`);
      } else {
        const r = RELIC_IDS[Math.floor(rng.next() * RELIC_IDS.length)]!;
        // Some things only come in gold.
        add(`j:${r}:${r === 'foniks' ? 4 : t}`);
      }
    }
    return out;
  }
  // A power that is ready to change always turns up.
  for (const p of POWER_IDS) if (POWERS[p].classId === classId && sum.powers[p] === POWER_MAX) add(`e:${p}:4`);
  const powers = POWER_IDS.filter((p) => POWERS[p].classId === classId);
  let lifts = 0;
  for (let i = 0; i < 60 && out.length < count; i++) {
    const t = tier(rng, luck, least), q = rng.next();
    if (q < 0.27) {
      // What you have already started on comes back more often.
      const started = powers.filter((p) => sum.powers[p]);
      const p = started.length && rng.next() < 0.55 ? started[Math.floor(rng.next() * started.length)]! : powers[Math.floor(rng.next() * powers.length)]!;
      add(`p:${p}:${t}`);
    } else if (q < 0.45 && lifts === 0) {
      const wanted = powers.filter((p) => (sum.powers[p] ?? 0) >= 3 && !sum.lifts[POWERS[p].partner]).map((p) => POWERS[p].partner);
      const l = wanted.length && rng.next() < 0.6 ? wanted[0]! : LIFT_IDS[Math.floor(rng.next() * LIFT_IDS.length)]!;
      if (add(`l:${l}:${t}`)) lifts++;
    } else if (able.length) {
      const s = able[Math.floor(rng.next() * able.length)]!;
      add(`s:${s.id}:${t}:${roll(rng, s, t, sum.spells[s.id] ?? {})}`);
    }
  }
  return out;
}

/** «Glød»: what fills the bar during a run. It starts at 1 in every dungeon and goes out when the run ends. */
export const runXpFor = (level: number): number => 26 + level * 8;
/** Each step also makes the hero a little stronger by itself. */
export const PER_GLOW: StatMods = { damage: 0.035, spellPower: 0.035, health: 0.03 };
/** Which hand a step brings: every third is jewellery. */
export const handFor = (level: number): HandKind => (level % 3 === 0 ? 'smykker' : 'evner');
export const KILL_XP = { small: 9, mid: 13, big: 30, boss: 70, elite: 2.4 } as const;

/** A sensible pick for the autopilot: the rarest, and what is started before what is new. */
export function favourite(hand: readonly string[], cards: Cards): number {
  const sum = sumOf(cards);
  const worth = (id: string): number => {
    const c = parse(id), base = TIERS[c.tier]!.mult * (1 + 0.5 * (TIERS[c.tier]!.rolls - 1)) * 10;
    if (c.kind === 'e') return 100;
    if (c.kind === 'p') return base + 8 + (sum.powers[c.what as PowerId] ?? 0) * 2;
    if (c.kind === 's' || c.kind === 'n') return base + 4 + Math.min(4, sum.taken[c.what] ?? 0) * 2;
    return base + (c.what === 'styrke' || c.what === 'hjerte' || c.what === 'solstein' || c.what === 'hjertestein' ? 8 : 2);
  };
  return hand.reduce((b, id, i) => (worth(id) > worth(hand[b]!) ? i : b), 0);
}
