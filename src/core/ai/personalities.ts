// AI castle owners: each personality has a style of building (rooms,
// encounters, boss) and a few self-important nobles to own the castles.

import type { BossId, MonsterId, RoomTemplateId, TrapId } from '../types';

export type Where = 'front' | 'mid' | 'back' | 'any';

export type EncounterItem =
  | { kind: 'monster'; type: MonsterId; count?: number; where?: Where; elite?: boolean; optional?: boolean }
  | { kind: 'trap'; type: TrapId; count?: number; where?: Where; optional?: boolean };

export interface Encounter {
  name: string;
  items: EncounterItem[];
  weight?: number;
}

export type PersonalityId = 'snot' | 'archers' | 'brutes' | 'trapper' | 'fire';

export interface Personality {
  id: PersonalityId;
  /** Shown on the raid list. */
  title: string;
  tagline: string;
  owners: string[];
  castleNames: string[];
  bosses: BossId[];
  roomWeights: Partial<Record<RoomTemplateId, number>>;
  /** Normal rooms on the way to the treasure. */
  encounters: Encounter[];
  /** Extra guards for the treasure room (besides the boss). */
  guards: Encounter[];
  /** Mid-way boss: an elite guarding bonus chests. */
  elites: Encounter[];
  filler: Encounter;
}

const m = (type: MonsterId, count = 1, where: Where = 'any', extra: { elite?: boolean; optional?: boolean } = {}): EncounterItem => ({ kind: 'monster', type, count, where, ...extra });
const t = (type: TrapId, count = 1, where: Where = 'any', optional = false): EncounterItem => ({ kind: 'trap', type, count, where, optional });
const chest = (count = 1): EncounterItem => t('bonus_chest', count, 'back');

const FILLER: Encounter = { name: 'Småplukk', items: [m('snotling', 1, 'any', { optional: true }), t('spikes', 1, 'any', true)] };

export const PERSONALITIES: Record<PersonalityId, Personality> = {
  snot: {
    id: 'snot',
    title: 'Snørrklanen',
    tagline: 'Mange, små og klissete.',
    owners: ['Baron Snørr von Nese', 'Tante Gørr', 'Hertug Hakkebakke av Slimdalen', 'Fyrst Atsjo III'],
    castleNames: ['Slimslottet', 'Nysehuset', 'Borgen Atsjo', 'Lommetørkleets Siste Skanse'],
    bosses: ['snot_king', 'snot_king', 'troll_chieftain'],
    roomWeights: { hall: 2, cross: 2, maze: 1.5, tjunction: 1.5 },
    encounters: [
      { name: 'Flokken', items: [m('snotling', 3, 'front'), m('shaman', 1, 'back')], weight: 3 },
      { name: 'Piggløpet', items: [t('spikes', 2, 'mid'), m('snotling', 2, 'back')], weight: 2 },
      { name: 'Billeslipp', items: [m('bomb_beetle', 2, 'back'), t('slime', 1, 'mid')], weight: 1.5 },
      { name: 'Snørrstorm', items: [m('snotling', 4, 'any')], weight: 2 },
      { name: 'Helbredergjengen', items: [m('shaman', 2, 'back'), m('snotling', 2, 'front')], weight: 1 },
    ],
    guards: [{ name: 'Livvakter', items: [m('snotling', 2, 'front')] }],
    elites: [
      { name: 'Den Mektige Snørrlingen', items: [m('snotling', 1, 'mid', { elite: true }), m('snotling', 2, 'front'), chest()] },
      { name: 'Overprest Slim', items: [m('shaman', 1, 'mid', { elite: true }), chest()] },
    ],
    filler: FILLER,
  },
  archers: {
    id: 'archers',
    title: 'Skyttergildet',
    tagline: 'Hold deg i bevegelse. De bommer sjelden.',
    owners: ['Grevinne Pilegrim', 'Ridder Bom (pensjonert)', 'Lady Langbue', 'Sir Treff-av-og-til'],
    castleNames: ['Pilegrimstårnet', 'Bom & Treff', 'Skyteskiveslottet', 'Kvasse Kvisters Borg'],
    bosses: ['fire_witch', 'troll_chieftain'],
    roomWeights: { longhall: 3, pillarhall: 2, dining: 1.5, bridge: 1.2 },
    encounters: [
      { name: 'Skjoldmur', items: [m('shield_guard', 1, 'front'), m('skeleton_archer', 2, 'back')], weight: 3 },
      { name: 'Kryssild', items: [m('skeleton_archer', 1, 'back'), t('arrow_trap', 1, 'mid')], weight: 2 },
      { name: 'Skytebanen', items: [m('skeleton_archer', 3, 'back'), t('bear_trap', 1, 'front', true)], weight: 1.5 },
      { name: 'Vaktpost', items: [m('skeleton_archer', 1, 'back'), m('snotling', 2, 'front')], weight: 2 },
    ],
    guards: [{ name: 'Tårnskyttere', items: [m('skeleton_archer', 2, 'front')] }],
    elites: [
      { name: 'Mesterskytteren', items: [m('skeleton_archer', 1, 'back', { elite: true }), chest()] },
      { name: 'Vaktkapteinen', items: [m('shield_guard', 1, 'mid', { elite: true }), chest()] },
    ],
    filler: FILLER,
  },
  brutes: {
    id: 'brutes',
    title: 'Trollhula',
    tagline: 'Store never, små hjerner.',
    owners: ['Storkar Knut Knuskeknoke', 'Fru Trollheim', 'Onkel Klubbe', 'Bestemor Bauta'],
    castleNames: ['Knuseborgen', 'Trollhula', 'Klubbegården', 'Det Ganske Store Huset'],
    bosses: ['troll_chieftain'],
    roomWeights: { arena: 2, hall: 2, bridge: 1.5, pillarhall: 1.2 },
    encounters: [
      { name: 'Trollvakt', items: [m('troll', 1, 'mid'), t('barricade', 1, 'front', true)], weight: 3 },
      { name: 'Skjoldvegg', items: [m('shield_guard', 2, 'mid'), t('bear_trap', 1, 'front')], weight: 2 },
      { name: 'Trolltreningen', items: [m('troll', 1, 'back'), m('snotling', 3, 'front')], weight: 2 },
      { name: 'Fella', items: [t('bear_trap', 2, 'mid'), m('troll', 1, 'back')], weight: 1 },
    ],
    guards: [{ name: 'Dørvakt', items: [m('shield_guard', 1, 'front')] }],
    elites: [
      { name: 'Den Mektige Skjoldvakta', items: [m('shield_guard', 1, 'mid', { elite: true }), chest()] },
      { name: 'Kjempetrollet', items: [m('troll', 1, 'mid', { elite: true }), chest(2)] },
    ],
    filler: FILLER,
  },
  trapper: {
    id: 'trapper',
    title: 'Fellemesteren',
    tagline: 'Se deg for. Overalt.',
    owners: ['Professor Klikk-Klakk', 'Mester Fjærkraft', 'Frøken Fallem', 'Ingeniør Oops'],
    castleNames: ['Klikk-Klakk-borgen', 'Ingeniørens Mareritt', 'Huset med Mange Knapper', 'Ikke Tråkk Der'],
    bosses: ['troll_chieftain', 'snot_king', 'fire_witch'],
    roomWeights: { maze: 2, bridge: 2, corridor: 1.5, corner: 1.5 },
    encounters: [
      { name: 'Piggteppet', items: [t('spikes', 3, 'mid'), t('flamethrower', 1, 'back')], weight: 3 },
      { name: 'Hjulgalskap', items: [t('hamster_wheel', 1, 'mid'), t('slime', 1, 'front')], weight: 1.5 },
      { name: 'Kruttkjelleren', items: [t('powder_barrel', 2, 'mid'), m('bomb_beetle', 1, 'back')], weight: 2 },
      { name: 'Skattejakten', items: [m('mimic', 1, 'back'), t('spikes', 2, 'front')], weight: 1.5 },
      { name: 'Pilgangen', items: [t('arrow_trap', 2, 'back'), t('bear_trap', 1, 'mid')], weight: 2 },
    ],
    guards: [{ name: 'Siste felle', items: [t('spikes', 2, 'front')] }],
    elites: [
      { name: 'Den Mektige Mimiken', items: [m('mimic', 1, 'back', { elite: true }), chest()] },
      { name: 'Superbillen', items: [m('bomb_beetle', 1, 'mid', { elite: true }), t('powder_barrel', 1, 'front'), chest()] },
    ],
    filler: { name: 'Pigger', items: [t('spikes', 1, 'any', true)] },
  },
  fire: {
    id: 'fire',
    title: 'Ildkulten',
    tagline: 'Varmt, varmere, svidd.',
    owners: ['Madam Svidd', 'Brannmester Glød', 'Biskop Bål', 'Grillmester Gunnar'],
    castleNames: ['Glødeslottet', 'Peisen', 'Brente Mandlers Borg', 'Grillfesten'],
    bosses: ['fire_witch'],
    roomWeights: { arena: 1.5, dining: 1.5, cross: 1.5, longhall: 1.2 },
    encounters: [
      { name: 'Kruttlageret', items: [m('fire_imp', 1, 'back'), t('powder_barrel', 2, 'mid')], weight: 2 },
      { name: 'Flammekorridoren', items: [t('flamethrower', 2, 'mid'), m('snotling', 2, 'back')], weight: 2 },
      { name: 'Imp og vakt', items: [m('fire_imp', 1, 'back'), m('shield_guard', 1, 'front')], weight: 2 },
      { name: 'Bålet', items: [m('fire_imp', 2, 'back'), t('slime', 1, 'front', true)], weight: 1 },
    ],
    guards: [{ name: 'Fakkelbærere', items: [m('fire_imp', 1, 'front')] }],
    elites: [
      { name: 'Overimpen', items: [m('fire_imp', 1, 'back', { elite: true }), chest()] },
      { name: 'Den Mektige Billen', items: [m('bomb_beetle', 1, 'mid', { elite: true }), chest()] },
    ],
    filler: FILLER,
  },
};
