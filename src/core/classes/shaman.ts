// Sjaman: axe (and shield), mana and totems. Elemental, Enhancement, Restoration.

import type { ClassKit } from '../combat/types';
import { absorb, ALLIES, aoe, bolt, buff, control, dmg, dot, heal, hot, spells, strike, summon } from './kit';

export const SHAMAN_SPELLS = spells('shaman', [
  { id: 's_lightning', name: 'Lynnedslag', level: 1, icon: '⚡', cost: { mana: 0.06 }, cast: 1.6, range: 10, effects: [bolt('nature', [dmg(32, 'nature')], 18)], description: 'Et lyn rett i målet. Håret ditt reiser seg litt.' },
  { id: 's_earth_shock', name: 'Jordsjokk', level: 1, icon: '🪨', cost: { mana: 0.05 }, cooldown: 6, range: 9, effects: [dmg(18, 'nature')], description: 'Rist bakken under målet. Øyeblikkelig.' },
  { id: 's_healing_wave', name: 'Helbredende bølge', level: 2, icon: '🌊', cost: { mana: 0.12 }, cast: 2, range: 'self', effects: [heal(0.33)], description: 'En bølge av liv. Litt våt.' },
  { id: 's_flame_shock', name: 'Flammesjokk', level: 4, icon: '🔥', cost: { mana: 0.05 }, cooldown: 6, range: 9, effects: [dmg(8, 'fire'), dot('s_flame_shock', 24, 12, 'fire')], description: 'Setter fyr på målet i 12 sekunder.' },
  { id: 's_searing', name: 'Brennende totem', level: 6, icon: '🗿', cost: { mana: 0.05 }, cooldown: 10, range: 'self', effects: [summon(ALLIES.searingTotem, 20)], description: 'En totem som skyter ild på fiendene i 20 sekunder.' },
  { id: 's_lightning_shield', name: 'Lynskjold', level: 8, icon: '🔵', cost: { mana: 0.06 }, cooldown: 20, range: 'self', effects: [absorb(0.15, 15)], description: 'Kulelyn rundt deg som tar imot slag.' },
  { id: 's_frost_shock', name: 'Frostsjokk', level: 10, icon: '❄️', cost: { mana: 0.05 }, cooldown: 6, range: 9, effects: [dmg(14, 'frost'), control({ slow: 5 })], description: 'Skade og et tregt mål.' },
  { id: 's_chain', name: 'Kjedelyn', level: 14, icon: '🔗', cost: { mana: 0.1 }, cast: 2, cooldown: 6, range: 10, effects: [bolt('nature', [dmg(24, 'nature'), { k: 'aoe', at: 'target', radius: 2.5, amount: 14, school: 'nature' }], 18)], description: 'Et lyn som hopper videre til fiendene rundt målet.' },
  { id: 's_healing_totem', name: 'Helbredende totem', level: 18, icon: '💧', cost: { mana: 0.06 }, cooldown: 30, range: 'self', effects: [summon(ALLIES.healingTotem, 15)], description: 'Helbreder deg når du står nær den.' },
  { id: 's_earthbind', name: 'Jordbindingstotem', level: 24, icon: '🌍', cost: { mana: 0.04 }, cooldown: 30, range: 'self', effects: [summon(ALLIES.earthbind, 15)], description: 'Gjør fiender rundt totemen trege.' },
  { id: 's_magma', name: 'Magmatotem', level: 30, icon: '🌋', cost: { mana: 0.07 }, cooldown: 15, range: 'self', effects: [summon(ALLIES.magma, 12)], description: 'Spruter lava på alt som kommer nær.' },
  { id: 's_bloodlust', name: 'Blodtørst', level: 40, icon: '🥁', cooldown: 300, offGcd: true, range: 'self', effects: [buff('s_bloodlust', { attackSpeed: 0.3 }, 40)], description: '+30 % fart på alt i 40 sekunder. Trommene slår.' },
  { id: 's_fire_elemental', name: 'Ildelementar', level: 50, icon: '👺', cost: { mana: 0.1 }, cooldown: 180, range: 'self', effects: [summon(ALLIES.fireElemental, 30)], description: 'En brennende hjelper i 30 sekunder.' },
  // Talents.
  { id: 's_lava_burst', name: 'Lavautbrudd', level: 0, tree: 'shaman_elem', icon: '🌋', cost: { mana: 0.08 }, cast: 2, cooldown: 8, range: 10, effects: [bolt('fire', [dmg(48, 'fire')], 16)], description: 'Et utbrudd av lava. Varmt.' },
  { id: 's_earthquake', name: 'Jordskjelv', level: 0, tree: 'shaman_elem', icon: '🫨', cost: { mana: 0.12 }, cooldown: 25, range: 10, cast: 4, channel: 4, effects: [aoe({ at: 'target', radius: 3, amount: 16, school: 'nature', stun: 0.5 })], description: 'Rist rommet rundt målet i 4 sekunder.' },
  { id: 's_stormstrike', name: 'Stormslag', level: 0, tree: 'shaman_enh', icon: '🌩️', cost: { mana: 0.05 }, cooldown: 7, effects: [strike(1.6, { school: 'nature' }), buff('s_storm', { spellPower: 0.2 }, 8)], description: 'Et elektrisk økseslag som gjør neste trolldom sterkere.' },
  { id: 's_feral_spirit', name: 'Villånd', level: 0, tree: 'shaman_enh', icon: '🐺', cooldown: 90, range: 'self', effects: [summon(ALLIES.spiritWolf, 20, 2)], description: 'To åndeulver slåss for deg i 20 sekunder.' },
  { id: 's_riptide', name: 'Strømkantring', level: 0, tree: 'shaman_resto', icon: '🌀', cost: { mana: 0.07 }, cooldown: 6, range: 'self', effects: [heal(0.12), hot('s_riptide', 0.2, 12)], description: 'Øyeblikkelig helbredelse og mer over tid.' },
  { id: 's_healing_rain', name: 'Helbredende regn', level: 0, tree: 'shaman_resto', icon: '🌧️', cost: { mana: 0.12 }, cooldown: 30, range: 'self', cast: 1.5, effects: [summon(ALLIES.healingRain, 10)], description: 'Et lite regnvær som helbreder deg når du står i det.' },
]);

export const SHAMAN: ClassKit = {
  id: 'shaman',
  name: 'Sjaman',
  weapon: 'Øks',
  resource: 'mana',
  gcd: 1.5,
  maxHp: 100,
  speed: 4.5,
  auto: { damage: 16, speed: 1.0, range: 1.25, ranged: false, school: 'physical' },
  power: 1.2,
  shield: true,
  description: 'Lyn, lava og totemer. Snakker med elementene, og noen ganger svarer de.',
  spells: SHAMAN_SPELLS,
  trees: [],
};
