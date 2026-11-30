// Druide: nature staff, mana; bear form (rage) and cat form (energy, combo
// points). Balance, Feral, Restoration.

import type { ClassKit } from '../combat/types';
import { ALLIES, aoe, bolt, buff, control, dmg, dot, gain, heal, hot, spells, strike, summon } from './kit';

export const DRUID_SPELLS = spells('druid', [
  { id: 'd_wrath', name: 'Naturvrede', level: 1, icon: '🍃', cost: { mana: 0.05 }, cast: 1.5, range: 10, forms: ['caster'], effects: [bolt('nature', [dmg(30, 'nature')], 14)], description: 'Naturen er sint, og den sikter godt.' },
  { id: 'd_moonfire', name: 'Måneild', level: 1, icon: '🌙', cost: { mana: 0.05 }, range: 10, forms: ['caster'], effects: [dmg(9, 'arcane'), dot('d_moonfire', 22, 12, 'arcane')], description: 'Månelys som brenner i 12 sekunder.' },
  { id: 'd_rejuv', name: 'Foryngelse', level: 2, icon: '🌱', cost: { mana: 0.08 }, range: 'self', forms: ['caster'], effects: [hot('d_rejuv', 0.3, 12)], description: 'Helbreder deg sakte i 12 sekunder.' },
  { id: 'd_cat', name: 'Katteham', level: 4, icon: '🐈', cooldown: 1, offGcd: true, range: 'self', effects: [{ k: 'form', form: 'cat' }], description: 'Bli en kjapp katt med klør. Bruker energi og kombopoeng. Mjau.' },
  { id: 'd_claw', name: 'Klo', level: 4, icon: '🐾', cost: { energy: 40 }, gain: { combo: 1 }, forms: ['cat'], effects: [strike(1.6)], description: 'Et klor. Gir et kombopoeng.' },
  { id: 'd_rip', name: 'Flerre', level: 6, icon: '🩸', cost: { energy: 30 }, finisher: true, forms: ['cat'], effects: [dot('d_rip', 12, 12, 'physical')], description: 'Avslutter: blødning i 12 sekunder, sterkere jo flere kombopoeng.' },
  { id: 'd_bear', name: 'Bjørneham', level: 8, icon: '🐻', cooldown: 1, offGcd: true, range: 'self', effects: [{ k: 'form', form: 'bear' }, gain({ rage: 10 })], description: 'Bli en stor, tykk bjørn som tåler mye. Bruker raseri.' },
  { id: 'd_maul', name: 'Knuse', level: 8, icon: '🐻', cost: { rage: 15 }, forms: ['bear'], effects: [strike(1.8)], description: 'Et bjørneslag.' },
  { id: 'd_swipe', name: 'Feie', level: 10, icon: '🌀', cost: { rage: 15 }, forms: ['bear'], range: 'self', effects: [aoe({ at: 'self', radius: 2, weapon: 1, school: 'physical' })], description: 'Feie labbene rundt deg.' },
  { id: 'd_healing_touch', name: 'Helbredende berøring', level: 14, icon: '💚', cost: { mana: 0.12 }, cast: 2.5, range: 'self', forms: ['caster'], effects: [heal(0.4)], description: 'Stor helbredelse. Ta deg tid.' },
  { id: 'd_roots', name: 'Slyngrøtter', level: 18, icon: '🌿', cost: { mana: 0.06 }, cast: 1.5, range: 10, forms: ['caster'], effects: [control({ root: 5 })], description: 'Røtter holder målet fast i 5 sekunder.' },
  { id: 'd_starfire', name: 'Stjerneild', level: 24, icon: '⭐', cost: { mana: 0.1 }, cast: 3, range: 10, forms: ['caster'], effects: [bolt('arcane', [dmg(58, 'arcane')], 14)], description: 'En stjerne faller på målet. Ganske tregt, veldig vondt.' },
  { id: 'd_hurricane', name: 'Orkan', level: 30, icon: '🌪️', cost: { mana: 0.14 }, cast: 5, channel: 5, cooldown: 20, range: 10, forms: ['caster'], effects: [aoe({ at: 'target', radius: 3, amount: 12, school: 'nature', slow: 2 })], description: 'En orkan rundt målet i 5 sekunder.' },
  { id: 'd_dash', name: 'Spurt', level: 40, icon: '💨', cooldown: 60, offGcd: true, range: 'self', effects: [buff('d_dash', { speed: 0.5 }, 8)], description: '+50 % fart i 8 sekunder.' },
  { id: 'd_barkskin', name: 'Barkhud', level: 50, icon: '🌳', cooldown: 60, offGcd: true, range: 'self', effects: [buff('d_bark', { armor: 0.3 }, 12)], description: 'Huden blir bark: 30 % mindre skade i 12 sekunder.' },
  // Talents.
  { id: 'd_starfall', name: 'Stjernefall', level: 0, tree: 'druid_balance', icon: '🌠', cost: { mana: 0.14 }, cooldown: 60, range: 'self', forms: ['caster'], effects: [summon(ALLIES.starfall, 10)], description: 'Stjerner regner ned på fiendene rundt deg i 10 sekunder.' },
  { id: 'd_treants', name: 'Naturens kraft', level: 0, tree: 'druid_balance', icon: '🌲', cooldown: 120, range: 'self', effects: [summon(ALLIES.treant, 20, 3)], description: 'Tre trebukker hjelper deg i 20 sekunder.' },
  { id: 'd_mangle', name: 'Lemleste', level: 0, tree: 'druid_feral', icon: '🦷', cost: { energy: 35 }, gain: { combo: 1 }, cooldown: 4, forms: ['cat'], effects: [strike(2.2)], description: 'Et voldsomt bitt. Gir et kombopoeng.' },
  { id: 'd_berserk', name: 'Berserk', level: 0, tree: 'druid_feral', icon: '😾', cooldown: 90, offGcd: true, range: 'self', effects: [buff('d_berserk', { damage: 0.2, attackSpeed: 0.2 }, 15), gain({ energy: 100, rage: 50 })], description: 'Full energi og +20 % skade og fart i 15 sekunder.' },
  { id: 'd_swiftmend', name: 'Rask leging', level: 0, tree: 'druid_resto', icon: '🌸', cost: { mana: 0.08 }, cooldown: 12, range: 'self', forms: ['caster'], effects: [heal(0.3)], description: 'Øyeblikkelig stor helbredelse.' },
  { id: 'd_tranquility', name: 'Ro', level: 0, tree: 'druid_resto', icon: '☮️', cost: { mana: 0.15 }, cast: 4, channel: 4, cooldown: 120, range: 'self', forms: ['caster'], effects: [heal(0.15), aoe({ at: 'self', radius: 3, school: 'nature', slow: 2 })], description: 'Fred og ro: helbreder deg mye og gjør fiendene trege.' },
]);

export const DRUID: ClassKit = {
  id: 'druid',
  name: 'Druide',
  weapon: 'Naturstav',
  resource: 'mana',
  formResources: { bear: 'rage', cat: 'energy' },
  gcd: 1.5,
  maxHp: 95,
  speed: 4.5,
  auto: { damage: 7, speed: 1.0, range: 7, ranged: true, look: 'bolt', school: 'nature' },
  formAuto: {
    cat: { damage: 10, speed: 0.6, range: 1.25, ranged: false, school: 'physical' },
    bear: { damage: 14, speed: 1.0, range: 1.25, ranged: false, school: 'physical' },
  },
  formMods: { bear: { armor: 0.25, maxHp: 0 }, cat: { speed: 0.15, crit: 0.05 } },
  power: 1.35,
  shield: false,
  description: 'Katt, bjørn eller trehugger med stjerner. Bestemmer seg underveis.',
  spells: DRUID_SPELLS,
  trees: [],
};
