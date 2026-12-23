// What a hero (or anyone else) looks like: race, face, hair, marks. Only
// numbers and names; src/game/cast/heads.ts turns them into a head.
// The same list is used by the character maker and by chance, for townsfolk.

import { createRng } from '../rng';
import type { ClassId } from '../types';

export const RACE_IDS = ['menneske', 'dverg', 'skogalv', 'solalv', 'gnom', 'ork', 'troll', 'gjenganger', 'hornfolk', 'goblin'] as const;
export type RaceId = (typeof RACE_IDS)[number];
export type Sex = 'm' | 'k';
/** Slider values, −1…1 (some may go a little beyond for a race). */
export type Shape = Record<string, number>;

export interface Race {
  name: string;
  blurb: string;
  /** Height, width of the body, size of the head on it; how much of the heavy build. */
  size: number;
  wide: number;
  head: number;
  heavy: number;
  stoop: number;
  /** Bone lengths compared with a person. */
  bones?: { legs?: number; arms?: number; hands?: number; shoulders?: number };
  shape: Shape;
  /** Added on top for women. */
  shapeK?: Shape;
  ears: 'person' | 'lang' | 'stor';
  tusks?: number;
  horns?: boolean;
  skins: readonly number[];
  hair: readonly number[];
  eyes: readonly number[];
  glow?: boolean;
  beards: boolean;
}

const HAIR = [0x17120f, 0x2b1d15, 0x4a2f1f, 0x6b4327, 0x8a5a30, 0xa8743c, 0xc79a56, 0xe0c07a, 0xf0dfae, 0x7a2e16, 0xa3441c, 0xc9652c, 0x6e6a68, 0xa8a6a4, 0xe6e4e0];
const EYES = [0x5a3a20, 0x7a5228, 0x8a7a3a, 0x4f7a3f, 0x3f7a78, 0x3f78b8, 0x7aa0c0, 0x7a7f88];
const SKINS = [0xf2cdb0, 0xe8b894, 0xdba47c, 0xc98d64, 0xb0744c, 0x94593a, 0x74432c, 0x553122, 0x3f251b];

export const RACES: Record<RaceId, Race> = {
  menneske: { name: 'Menneske', blurb: 'Litt av alt, og sikker på at det er nok.', size: 1, wide: 1, head: 1, heavy: 0, stoop: 0, shape: { kjeve: 0.25, bryn_fram: 0.3 }, shapeK: { kjeve: -0.2, bryn_fram: -0.3 }, ears: 'person', skins: SKINS, hair: HAIR, eyes: EYES, beards: true },
  dverg: { name: 'Dverg', blurb: 'Kort i bena, lang i minnet.', size: 0.8, wide: 1.16, head: 1.2, heavy: 0.75, stoop: 0, bones: { legs: 0.8, arms: 0.98, hands: 1.12, shoulders: 1.08 }, shape: { bredde: 0.45, nese_volum: 0.7, nese_bredde: 0.6, nese_dybde: 0.35, bryn_fram: 0.7, kjeve: 0.5, kinnbein: 0.4, hals: 0.7, rund: 0.25, oye_apent: -0.15 }, shapeK: { nese_volum: -0.35, kjeve: -0.35, bryn_fram: -0.55, kinn: 0.4 }, ears: 'person', skins: [0xf0c4a4, 0xe6ae88, 0xd89870, 0xc4845c, 0xa86c48, 0x8a5538], hair: HAIR, eyes: EYES, beards: true },
  skogalv: { name: 'Skogalv', blurb: 'Eldre enn trærne, og sier det gjerne.', size: 1.07, wide: 0.97, head: 1, heavy: 0, stoop: 0, bones: { legs: 1.03 }, shape: { spiss: 0.45, kinnbein: 0.7, oye_krok: 0.65, hoyde: 0.2, nese_rygg: -0.3, nese_hoyde: 0.2, hake_bredde: -0.3, bryn_vinkel: 0.6, oye: 0.35 }, ears: 'lang', skins: [0xcbb8dc, 0xb39ccc, 0x9a86bc, 0x8094c4, 0x6a7ab0, 0xa8c0d4, 0x7c6494], hair: [0x1f3a5c, 0x2f6a6a, 0x3c7a4a, 0xe4e8f0, 0x9ab0d0, 0x5a4080, 0x7a3a6a, 0x20202c], eyes: [0xf0d860, 0xd8f0ff, 0x9af0b0, 0xf0b050], glow: true, beards: true },
  solalv: { name: 'Solalv', blurb: 'Vakker, og har allerede lagt merke til det.', size: 1.0, wide: 0.93, head: 0.99, heavy: 0, stoop: 0, shape: { spiss: 0.55, kinnbein: 0.55, oye_krok: 0.5, nese_rygg: -0.45, nese_tipp: 0.25, hake_bredde: -0.35, oye: 0.3, bryn_vinkel: 0.4, overleppe: 0.2 }, ears: 'lang', skins: [0xfbe0cc, 0xf4d0b4, 0xe8bc98, 0xdca880, 0xc8906a], hair: [0xf4e0a0, 0xe8c468, 0xd09a40, 0xc0542a, 0x8a2f1c, 0x3a2418, 0x18141a, 0xf4f0e8], eyes: [0x60e08a, 0x58c8f0, 0xf0c850, 0x4a9a6a], glow: true, beards: true },
  gnom: { name: 'Gnom', blurb: 'Har en plan. Den ryker litt.', size: 0.66, wide: 1.06, head: 1.5, heavy: 0.3, stoop: 0, bones: { legs: 0.82, arms: 0.94, hands: 1.15, shoulders: 0.92 }, shape: { rund: 0.6, oye: 0.9, nese_volum: 0.75, nese_tipp: 0.5, nese_hoyde: -0.3, kinn: 0.7, hake_hoyde: -0.35, panne: 0.3, ore: 0.8, bryn_hoyde: 0.5, smil: 0.35 }, ears: 'stor', skins: [0xf8d4bc, 0xf0c09c, 0xe2ac84, 0xcc946c, 0xb07a54], hair: [0xe85a9a, 0x58b0e0, 0x60c070, 0xf0903c, 0xf4e8f0, 0xb0382a, 0x5a3a24, 0xe8c468], eyes: EYES, beards: true },
  ork: { name: 'Ork', blurb: 'Snill mot dyr. Mindre snill mot dører.', size: 1.04, wide: 1.13, head: 1.04, heavy: 0.55, stoop: 0.1, bones: { arms: 1.05, hands: 1.15, shoulders: 1.08 }, shape: { underbitt: 1.0, kjeve: 0.9, bred_kjeve: 0.5, hake_bredde: 0.6, bryn_fram: 1.0, nese_flat: 0.5, nese_bredde: 0.65, nese_hoyde: -0.35, panne: -0.3, hals: 0.8, underleppe: 0.3, oye: -0.15, munn_bredde: 0.35, kinnbein: 0.4 }, shapeK: { underbitt: -0.55, kjeve: -0.6, bryn_fram: -0.65, hals: -0.5, nese_bredde: -0.35 }, ears: 'lang', tusks: 1, skins: [0x7f9a4e, 0x6a8a44, 0x8aa868, 0x5a7440, 0x9a8a5a, 0x7a6a4c, 0x8a5a48], hair: [0x14110f, 0x2b1d15, 0x4a2f1f, 0x6e6a68, 0x7a2e16, 0xc9c6c0], eyes: [0xd8a030, 0xb84a20, 0x7a5228, 0xe0d070], beards: true },
  troll: { name: 'Troll', blurb: 'Høy, bøyd og alltid på vei et annet sted.', size: 1.13, wide: 0.98, head: 1.0, heavy: 0, stoop: 0.24, bones: { legs: 1.04, arms: 1.12, hands: 1.2 }, shape: { hoyde: 0.5, nese_hoyde: 0.9, nese_dybde: 0.9, nese_volum: 0.8, nese_tipp: -0.5, nese_kul: 0.6, underbitt: 0.55, kantet: 0.5, bryn_fram: 0.7, kinnbein: 0.6, hake_hoyde: 0.4, kinn_inn: -0.5, panne: 0.2, munn_bredde: 0.45 }, shapeK: { nese_hoyde: -0.45, nese_volum: -0.45, nese_dybde: -0.4, bryn_fram: -0.45, underbitt: -0.3 }, ears: 'lang', tusks: 1.9, skins: [0x5c84a4, 0x4a7090, 0x6a9a9a, 0x5a9a7a, 0x7a9a5a, 0x7a72a0, 0x9ab0b8], hair: [0xd8482a, 0xf07a28, 0x2a5ac0, 0x38b0a0, 0xe0e0e4, 0x8a3ab0, 0x1a1a20], eyes: [0xf0a030, 0xe04a28, 0xf0e060, 0xe8f0f0], beards: true },
  gjenganger: { name: 'Gjenganger', blurb: 'Døde en gang. Var ikke imponert.', size: 1.0, wide: 0.92, head: 1.0, heavy: 0, stoop: 0.12, shape: { fett: -1.0, kinn_inn: -1.0, kinn: -0.8, kinnbein: 0.7, tinning: -0.7, oye_pose: 0.7, alder: 0.35, underleppe: -0.6, overleppe: -0.6, nese_volum: -0.5, kjeve_ned: 0.25, hals: -0.5 }, shapeK: { alder: -0.2, kjeve_ned: -0.2 }, ears: 'person', skins: [0xb8bca4, 0x9aa890, 0xa8a0a4, 0x8a9a9c, 0xc4b8a0, 0x7a8a78], hair: [0x2a2a2c, 0x4a4a4c, 0x7a7a74, 0xd8d8d0, 0x3a5a4a, 0x5a3a5a, 0x3a2418], eyes: [0xf0e050, 0x9af060, 0x60e0f0, 0xf08040], glow: true, beards: true },
  hornfolk: { name: 'Hornfolk', blurb: 'Kom med stjernene og fant ikke parkering.', size: 1.1, wide: 1.06, head: 0.98, heavy: 0.2, stoop: 0, shape: { pannebule: 0.9, panne: 0.4, panne_fram: 0.5, kjeve: 0.35, kinnbein: 0.6, nese_rygg: 0.3, bryn_fram: 0.6, kantet: 0.4 }, shapeK: { pannebule: -0.5, panne_fram: -0.3, bryn_fram: -0.45, kjeve: -0.5 }, ears: 'lang', horns: true, skins: [0x7a9ae0, 0x5a7ac8, 0x9ab8ec, 0x6a5ab8, 0xa8a0dc, 0x4a5a9a, 0xb84a4a], hair: [0x18182a, 0x2a2a5a, 0xe8ecf8, 0x5a5a8a, 0x3a2418, 0xa0b0e0], eyes: [0xa8e8ff, 0xfff0a8, 0xc8b0ff], glow: true, beards: true },
  goblin: { name: 'Goblin', blurb: 'Alt er til salgs. Også denne teksten.', size: 0.7, wide: 1.0, head: 1.45, heavy: 0.1, stoop: 0.08, bones: { legs: 0.84, arms: 1.05, hands: 1.25, shoulders: 0.95 }, shape: { nese_hoyde: 0.7, nese_dybde: 1.0, nese_tipp: -0.6, nese_bue: 0.7, hake_fram: 1.0, hake_hoyde: 0.4, spiss: 0.6, oye: 0.7, munn_bredde: 0.9, smil: 0.6, kinn_inn: -0.4, bryn_vinkel: 0.7, kinnbein: 0.5 }, shapeK: { nese_dybde: -0.4, nese_hoyde: -0.35, hake_fram: -0.45 }, ears: 'stor', skins: [0x8ab84a, 0x74a03c, 0xa0c060, 0x5e8a3c, 0xb8c070], hair: [0x18141a, 0x2b1d15, 0xd8482a, 0x5a3a80, 0xe8e0d0, 0x2f6a4a], eyes: [0xf0c030, 0xe07028, 0xf0f0a0, 0xc03828], beards: true },
};

/** Hair styles, in the order shown. `sex`: who tends to get it by chance (anyone may pick it). */
export const HAIRS = [
  { id: 'skallet', name: 'Skallet', sex: 'm' },
  { id: 'snau', name: 'Snauklipt', sex: 'm' },
  { id: 'kort', name: 'Kort', sex: 'm' },
  { id: 'bakover', name: 'Strøket bakover', sex: 'm' },
  { id: 'lugg', name: 'Lugg', sex: 'b' },
  { id: 'rufsete', name: 'Rufsete', sex: 'b' },
  { id: 'halvlangt', name: 'Halvlangt', sex: 'b' },
  { id: 'langt', name: 'Langt', sex: 'k' },
  { id: 'bob', name: 'Bob', sex: 'k' },
  { id: 'hestehale', name: 'Hestehale', sex: 'k' },
  { id: 'hoyhale', name: 'Høy hale', sex: 'k' },
  { id: 'knute', name: 'Knute', sex: 'k' },
  { id: 'fletter', name: 'To fletter', sex: 'k' },
  { id: 'flette', name: 'Flette', sex: 'k' },
  { id: 'hanekam', name: 'Hanekam', sex: 'm' },
  { id: 'kriger', name: 'Krigertopp', sex: 'm' },
  { id: 'krone', name: 'Munkekrans', sex: 'm' },
  { id: 'krøller', name: 'Krøller', sex: 'b' },
] as const;
export const BEARDS = ['Uten', 'Skjeggstubb', 'Bart', 'Fippskjegg', 'Kort skjegg', 'Helskjegg', 'Langt skjegg', 'Flettet skjegg', 'Kinnskjegg'] as const;
export const BROWS = ['Rette', 'Buede', 'Tykke', 'Tynne', 'Strenge', 'Buskete'] as const;
export const MARKS = ['Ingen', 'Krigsstripe', 'Tårestriper', 'Halvmaske', 'Runer', 'Haketegn', 'Klomerker', 'Prikker', 'Øyering', 'Bladranke', 'Panneskjold'] as const;
export const SCARS = ['Ingen', 'Over øyet', 'Kinnet', 'Leppen', 'Nesen', 'Klør'] as const;
export const EXTRAS = ['Ingen', 'Øreringer', 'Nesering', 'Pannebånd', 'Lapp for øyet', 'Briller', 'Diadem', 'Monokkel'] as const;
export const MARK_COLORS = [0x2a4a8a, 0x8a2020, 0x1a1a20, 0x2a6a4a, 0xe8e4d8, 0x7a3a9a, 0x38c0d0, 0xd08a20] as const;
export const FACES = 12;

/** What the player may bend a little further. */
export const TUNES = [
  { id: 'nese', name: 'Nese', lo: { nese_volum: -0.7, nese_hoyde: -0.35, nese_dybde: -0.4 }, hi: { nese_volum: 0.8, nese_hoyde: 0.45, nese_dybde: 0.5 }, ends: ['liten', 'stor'] },
  { id: 'nesebue', name: 'Nesebue', lo: { nese_bue: -0.7, nese_tipp: 0.6 }, hi: { nese_kul: 0.8, nese_tipp: -0.4 }, ends: ['oppstopper', 'krum'] },
  { id: 'kjeve', name: 'Kjeve', lo: { kjeve: -0.7, spiss: 0.5, hake_bredde: -0.5 }, hi: { kjeve: 0.8, firkant: 0.4, hake_bredde: 0.6 }, ends: ['smal', 'bred'] },
  { id: 'hake', name: 'Hake', lo: { hake_fram: -0.6, hake_hoyde: -0.5 }, hi: { hake_fram: 0.8, hake_hoyde: 0.5 }, ends: ['liten', 'tydelig'] },
  { id: 'kinn', name: 'Kinn', lo: { kinn_inn: -0.8, kinnbein: 0.5, fett: -0.6 }, hi: { kinn: 0.9, fett: 0.7 }, ends: ['hule', 'runde'] },
  { id: 'oyne', name: 'Øyne', lo: { oye: -0.6, oye_apent: -0.4 }, hi: { oye: 0.7, oye_apent: 0.35 }, ends: ['smale', 'store'] },
  { id: 'avstand', name: 'Øyeavstand', lo: { oye_bredde: -0.7 }, hi: { oye_bredde: 0.7 }, ends: ['tett', 'vidt'] },
  { id: 'munn', name: 'Munn', lo: { munn_bredde: -0.6, overleppe: -0.5, underleppe: -0.5 }, hi: { munn_bredde: 0.4, overleppe: 0.7, underleppe: 0.7 }, ends: ['smal', 'fyldig'] },
  { id: 'mine', name: 'Mine', lo: { smil: -0.9, bryn_vinkel: -0.4 }, hi: { smil: 0.9, bryn_hoyde: 0.3 }, ends: ['mutt', 'blid'] },
  { id: 'alder', name: 'Alder', lo: { alder: -0.12 }, hi: { alder: 1.0, oye_pose: 0.4, furer: 0.5 }, ends: ['ung', 'gammel'] },
] as const satisfies readonly { id: string; name: string; lo: Shape; hi: Shape; ends: readonly [string, string] }[];

export interface Look {
  race: RaceId;
  sex: Sex;
  face: number;
  skin: number;
  hair: number;
  hairColor: number;
  brow: number;
  beard: number;
  eyes: number;
  mark: number;
  markColor: number;
  scar: number;
  extra: number;
  /** Wears the hat, hood or helmet that belongs to the class. */
  hat: boolean;
  /** One number per TUNES entry, −1…1. */
  tune: number[];
}

const DEFAULTS: Record<ClassId, Partial<Look>> = {
  warrior: { race: 'menneske', sex: 'm', face: 2, skin: 2, hair: 15, hairColor: 10, beard: 5, brow: 2 },
  paladin: { race: 'menneske', sex: 'm', face: 0, skin: 1, hair: 3, hairColor: 6, beard: 1 },
  deathknight: { race: 'gjenganger', sex: 'm', face: 3, skin: 3, hair: 6, hairColor: 3, eyes: 2, hat: true },
  shaman: { race: 'ork', sex: 'm', face: 1, skin: 0, hair: 12, hairColor: 0, beard: 3, mark: 1, markColor: 6 },
  hunter: { race: 'skogalv', sex: 'k', face: 4, skin: 1, hair: 10, hairColor: 1, mark: 9, markColor: 3 },
  rogue: { race: 'menneske', sex: 'k', face: 5, skin: 3, hair: 4, hairColor: 0, scar: 1, hat: true },
  druid: { race: 'troll', sex: 'm', face: 2, skin: 3, hair: 5, hairColor: 1, hat: true },
  priest: { race: 'menneske', sex: 'k', face: 7, skin: 1, hair: 7, hairColor: 7, hat: true },
  mage: { race: 'menneske', sex: 'm', face: 6, skin: 1, hair: 6, hairColor: 14, beard: 6, brow: 5, hat: true, tune: [0.3, 0.2, 0, 0, -0.2, 0, 0, 0, 0.2, 0.9] },
  warlock: { race: 'gnom', sex: 'm', face: 3, skin: 1, hair: 5, hairColor: 5, beard: 3, hat: true },
};
const PLAIN: Look = { race: 'menneske', sex: 'm', face: 0, skin: 1, hair: 2, hairColor: 2, brow: 0, beard: 0, eyes: 0, mark: 0, markColor: 0, scar: 0, extra: 0, hat: false, tune: TUNES.map(() => 0) };
export const defaultLook = (c: ClassId): Look => ({ ...PLAIN, tune: TUNES.map(() => 0), ...DEFAULTS[c] });

/** Reads a stored or received look; anything odd becomes something that exists. */
export function readLook(raw: unknown, c: ClassId): Look {
  const d = defaultLook(c);
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Partial<Look>;
  const race = RACE_IDS.find((r) => r === o.race) ?? d.race, R = RACES[race];
  const n = (v: unknown, count: number, or: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? Math.min(v, count - 1) : Math.min(or, count - 1));
  return {
    race,
    sex: o.sex === 'k' ? 'k' : o.sex === 'm' ? 'm' : d.sex,
    face: n(o.face, FACES, d.face), skin: n(o.skin, R.skins.length, 0), hair: n(o.hair, HAIRS.length, d.hair), hairColor: n(o.hairColor, R.hair.length, 0),
    brow: n(o.brow, BROWS.length, 0), beard: n(o.beard, BEARDS.length, 0), eyes: n(o.eyes, R.eyes.length, 0), mark: n(o.mark, MARKS.length, 0), markColor: n(o.markColor, MARK_COLORS.length, 0),
    scar: n(o.scar, SCARS.length, 0), extra: n(o.extra, EXTRAS.length, 0), hat: typeof o.hat === 'boolean' ? o.hat : d.hat,
    tune: TUNES.map((_, i) => { const v = Array.isArray(o.tune) ? o.tune[i] : 0; return typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0; }),
  };
}

/** Somebody nobody has met before. The same seed always gives the same person. */
export function randomLook(seed: number, keep: Partial<Look> = {}): Look {
  const rng = createRng(seed >>> 0), pick = (n: number) => Math.min(n - 1, Math.floor(rng.next() * n));
  const race = keep.race ?? RACE_IDS[pick(RACE_IDS.length)]!, sex = keep.sex ?? (rng.next() < 0.5 ? 'k' : 'm'), R = RACES[race];
  const styles = HAIRS.map((h, i) => [h.sex, i] as const).filter(([s]) => s === 'b' || s === sex);
  const old = rng.next() < 0.22 ? 0.4 + rng.next() * 0.6 : rng.next() * 0.25;
  const tune = TUNES.map((t) => (t.id === 'alder' ? old : (rng.next() + rng.next() - 1) * 0.8));
  let hairColor = pick(R.hair.length);
  if (race === 'menneske' || race === 'dverg') hairColor = old > 0.5 ? 12 + pick(3) : pick(12);
  return { race, sex, face: pick(FACES), skin: pick(R.skins.length), hair: styles[pick(styles.length)]![1], hairColor, brow: pick(BROWS.length), beard: sex === 'm' && rng.next() < 0.62 ? 1 + pick(BEARDS.length - 1) : 0, eyes: pick(R.eyes.length), mark: rng.next() < 0.15 ? 1 + pick(MARKS.length - 1) : 0, markColor: pick(MARK_COLORS.length), scar: rng.next() < 0.12 ? 1 + pick(SCARS.length - 1) : 0, extra: rng.next() < 0.2 ? 1 + pick(EXTRAS.length - 1) : 0, hat: false, tune, ...keep };
}

/** All slider values of a look put together. */
export function shapeOf(l: Look): Shape {
  const R = RACES[l.race], out: Shape = {};
  const add = (s: Shape, k = 1) => { for (const [n, v] of Object.entries(s)) out[n] = (out[n] ?? 0) + v * k; };
  add(R.shape);
  if (l.sex === 'k') { add({ kvinne: 1 }); if (R.shapeK) add(R.shapeK); add({ oye: 0.15, overleppe: 0.15, underleppe: 0.15 }); }
  else add({ bryn_fram: 0.15, kjeve: 0.15 });
  // Twelve different people in every race: the same twelve every time.
  const rng = createRng(7001 + l.face * 97 + RACE_IDS.indexOf(l.race) * 1009 + (l.sex === 'k' ? 50021 : 0)), r = (k: number) => (rng.next() + rng.next() - 1) * k;
  const kin = rng.next();
  add({ [(['oval', 'rund', 'firkant', 'kantet', 'spiss', 'diamant'] as const)[Math.min(5, Math.floor(rng.next() * 6))]!]: 0.15 + rng.next() * 0.45 });
  add({ african: kin < 0.25 ? 0.3 + rng.next() * 0.5 : 0, asian: kin > 0.75 ? 0.3 + rng.next() * 0.5 : 0 });
  add({ nese_hoyde: r(0.45), nese_bredde: r(0.55), nese_dybde: r(0.5), nese_kul: r(0.6), nese_tipp: r(0.6), nese_volum: r(0.5), nese_rygg: r(0.5), munn_bredde: r(0.5), overleppe: r(0.6), underleppe: r(0.6), munn_opp: r(0.4), kjeve: r(0.6), hake_bredde: r(0.5), hake_hoyde: r(0.45), hake_fram: r(0.5), kinnbein: r(0.6), kinn: r(0.4), kinn_inn: r(0.4), oye: r(0.35), oye_bredde: r(0.4), oye_krok: r(0.6), oye_hoyde: r(0.3), bryn_vinkel: r(0.6), bryn_hoyde: r(0.4), bryn_fram: r(0.4), panne: r(0.5), hoyde: r(0.35), bredde: r(0.35), ore_ut: r(0.5) });
  l.tune.forEach((v, i) => { const t = TUNES[i]; if (t && v) add(v > 0 ? t.hi : t.lo, Math.abs(v)); });
  return out;
}
export const skinOf = (l: Look): number => RACES[l.race].skins[l.skin] ?? 0xdba47c;
