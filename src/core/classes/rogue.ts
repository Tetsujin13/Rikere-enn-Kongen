// Tyv: daggers, energy and combo points. Assassination, Outlaw, Subtlety.

import type { ClassKit } from '../combat/types';
import { aoe, buff, control, dot, spells, strike } from './kit';

export const ROGUE_SPELLS = spells('rogue', [
  { id: 'r_sinister', name: 'Lumsk stikk', level: 1, icon: '🗡️', cost: { energy: 40 }, gain: { combo: 1 }, effects: [strike(1.5, { flat: 3 })], description: 'Et lumskt stikk. Gir et kombopoeng.' },
  { id: 'r_eviscerate', name: 'Sprette opp', level: 1, icon: '🔪', cost: { energy: 35 }, finisher: true, effects: [strike(0.8, { flat: 3 })], description: 'Avslutter: bruker alle kombopoeng. Fem poeng = fem ganger så vondt.' },
  { id: 'r_snd', name: 'Skjær og kutt', level: 2, icon: '✂️', cost: { energy: 25 }, finisher: true, range: 'self', effects: [buff('r_snd', { attackSpeed: 0.3 }, 18)], description: 'Avslutter: +30 % angrepsfart i 18 sekunder.' },
  { id: 'r_gouge', name: 'Øyestikk', level: 4, icon: '👁️', cost: { energy: 45 }, cooldown: 10, gain: { combo: 1 }, effects: [strike(0.5), control({ stun: 3 })], description: 'Målet står stille i 3 sekunder og lurer på hva som skjedde.' },
  { id: 'r_sprint', name: 'Sprint', level: 6, icon: '🏃', cooldown: 45, offGcd: true, range: 'self', effects: [buff('r_sprint', { speed: 0.6 }, 8)], description: '+60 % fart i 8 sekunder.' },
  { id: 'r_rupture', name: 'Blødende sår', level: 8, icon: '🩸', cost: { energy: 25 }, finisher: true, effects: [dot('r_rupture', 14, 12, 'physical', 2)], description: 'Avslutter: blødning i 12 sekunder.' },
  { id: 'r_evasion', name: 'Unnvikelse', level: 10, icon: '💨', cooldown: 90, offGcd: true, range: 'self', effects: [buff('r_evasion', { armor: 0.45 }, 10)], description: 'Unngå nesten alt i 10 sekunder.' },
  { id: 'r_shadowstep', name: 'Skyggesteg', level: 14, icon: '👣', cooldown: 20, offGcd: true, range: 9, effects: [{ k: 'charge' }], description: 'Steg gjennom skyggene rett bak målet.' },
  { id: 'r_fan', name: 'Knivvifte', level: 18, icon: '🌸', cost: { energy: 50 }, gain: { combo: 1 }, range: 'self', effects: [aoe({ at: 'self', radius: 2.4, weapon: 1, school: 'physical', slow: 4 })], description: 'Kast giftige kniver i alle retninger. De som treffes, løper sakte i 4 sekunder.' },
  { id: 'r_kidney', name: 'Nyreslag', level: 24, icon: '👊', cost: { energy: 25 }, finisher: true, cooldown: 20, effects: [strike(0.3), control({ stun: 4 })], description: 'Avslutter: målet står stille i 4 sekunder.' },
  { id: 'r_poison', name: 'Dødelig gift', level: 30, icon: '🧪', cooldown: 30, range: 'self', effects: [buff('r_poison', { damage: 0.12 }, 30)], description: 'Smør gift på dolkene: +12 % skade i 30 sekunder.' },
  { id: 'r_vanish', name: 'Forsvinne', level: 40, icon: '🫥', cooldown: 120, offGcd: true, range: 'self', effects: [buff('r_vanish', { armor: 0.75 }, 3), buff('r_vanish_crit', { crit: 0.5 }, 5)], description: 'Borte! Nesten ingen skade i 3 sekunder, og neste stikk blir ofte kritisk.' },
  { id: 'r_cloak', name: 'Skyggekappe', level: 50, icon: '🧥', cooldown: 90, offGcd: true, range: 'self', effects: [{ k: 'absorb', fraction: 0.4, seconds: 5 }], description: 'Kappa tar imot slag i 5 sekunder.' },
  // Talents.
  { id: 'r_mutilate', name: 'Lemlesting', level: 0, tree: 'rogue_assa', icon: '🗡️', cost: { energy: 50 }, gain: { combo: 2 }, effects: [strike(2.1)], description: 'To dolker på en gang. Gir to kombopoeng.' },
  { id: 'r_vendetta', name: 'Vendetta', level: 0, tree: 'rogue_assa', icon: '🎭', cooldown: 90, offGcd: true, range: 'self', effects: [buff('r_vendetta', { damage: 0.3 }, 15)], description: 'Det er personlig nå: +30 % skade i 15 sekunder.' },
  { id: 'r_flurry', name: 'Klingevirvel', level: 0, tree: 'rogue_outlaw', icon: '🌀', cost: { energy: 25 }, cooldown: 25, range: 'self', effects: [buff('r_flurry', { attackSpeed: 0.2 }, 12), aoe({ at: 'self', radius: 2, weapon: 1.2, school: 'physical' })], description: 'Snurr med dolkene og bli raskere.' },
  { id: 'r_killing_spree', name: 'Drapsrus', level: 0, tree: 'rogue_outlaw', icon: '⚡', cooldown: 90, cast: 2, channel: 6, mobile: true, effects: [strike(1.2)], description: 'Seks lynraske stikk på to sekunder.' },
  { id: 'r_hemorrhage', name: 'Blødning', level: 0, tree: 'rogue_sub', icon: '💉', cost: { energy: 30 }, gain: { combo: 1 }, effects: [strike(1.3), dot('r_hemo', 12, 9, 'physical')], description: 'Et stikk som blør. Gir et kombopoeng.' },
  { id: 'r_shadow_dance', name: 'Skyggedans', level: 0, tree: 'rogue_sub', icon: '💃', cooldown: 60, offGcd: true, range: 'self', effects: [buff('r_dance', { crit: 0.4, damage: 0.15 }, 8)], description: 'Dans i skyggene: +40 % kritisk sjanse i 8 sekunder.' },
]);

export const ROGUE: ClassKit = {
  id: 'rogue',
  name: 'Tyv',
  weapon: 'Dolker',
  resource: 'energy',
  gcd: 1.0,
  maxHp: 85,
  speed: 4.8,
  auto: { damage: 9, speed: 0.55, range: 1.25, ranged: false, school: 'physical', dual: true },
  power: 1.3,
  shield: false,
  description: 'Bygger kombopoeng og bruker dem på én stor finale. Har aldri betalt for noe.',
  spells: ROGUE_SPELLS,
  trees: [],
};
