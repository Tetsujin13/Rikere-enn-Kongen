// Dødsridder: runeblade, runes and runic power. Blood, Frost, Unholy.

import type { ClassKit } from '../combat/types';
import { absorb, ALLIES, aoe, bolt, buff, control, dmg, dot, heal, spells, strike, summon } from './kit';

export const DEATHKNIGHT_SPELLS = spells('deathknight', [
  { id: 'dk_icy_touch', name: 'Isberøring', level: 1, icon: '🧊', cost: { runes: 1 }, range: 9, effects: [dmg(10, 'frost'), dot('dk_frost_fever', 18, 12, 'frost'), control({ slow: 4 })], description: 'Frostfeber: skade over tid og et tregt mål.' },
  { id: 'dk_plague', name: 'Pestslag', level: 1, icon: '🦠', cost: { runes: 1 }, effects: [strike(1), dot('dk_blood_plague', 22, 12, 'shadow')], description: 'Et slag som smitter målet med blodpest.' },
  { id: 'dk_coil', name: 'Dødsspiral', level: 2, icon: '🌀', cost: { runic: 35 }, range: 9, effects: [bolt('shadow', [dmg(30, 'shadow')], 13)], description: 'Kast mørk kraft på målet. Bruker runekraft.' },
  { id: 'dk_death_strike', name: 'Dødsslag', level: 4, icon: '⚰️', cost: { runes: 2 }, effects: [strike(1.4), heal(0.12)], description: 'Et slag som stjeler liv tilbake.' },
  { id: 'dk_blood_boil', name: 'Blodkoking', level: 6, icon: '♨️', cost: { runes: 1 }, range: 'self', effects: [aoe({ at: 'self', radius: 2.6, amount: 14, school: 'shadow' })], description: 'Får blodet til alt rundt deg til å koke. Ekkelt.' },
  { id: 'dk_decay', name: 'Død og forråtnelse', level: 8, icon: '☠️', cost: { runes: 1 }, cooldown: 20, range: 'self', effects: [summon(ALLIES.deathAndDecay, 8)], description: 'Råtten bakke under deg som skader fiender i 8 sekunder.' },
  { id: 'dk_obliterate', name: 'Utslette', level: 10, icon: '💢', cost: { runes: 2 }, effects: [strike(2)], description: 'Et voldsomt slag med runebladet.' },
  { id: 'dk_ams', name: 'Antimagisk skall', level: 14, icon: '🟢', cooldown: 45, offGcd: true, range: 'self', effects: [absorb(0.3, 5)], description: 'Et skall som tar mye skade i 5 sekunder.' },
  { id: 'dk_raise_dead', name: 'Vekk de døde', level: 18, icon: '🧟', cooldown: 90, range: 'self', effects: [summon(ALLIES.ghoul, 60)], description: 'En ghoul kryper opp av gulvet og slåss for deg i ett minutt.' },
  { id: 'dk_icebound', name: 'Isbundet styrke', level: 24, icon: '🥶', cooldown: 120, offGcd: true, range: 'self', effects: [buff('dk_icebound', { armor: 0.35 }, 10)], description: '35 % mindre skade i 10 sekunder.' },
  { id: 'dk_chains', name: 'Islenker', level: 30, icon: '⛓️', cost: { runes: 1 }, range: 9, effects: [control({ slow: 8, root: 2 })], description: 'Lenker av is holder målet fast.' },
  { id: 'dk_army', name: 'De dødes hær', level: 50, icon: '💀', cost: { runes: 2 }, cooldown: 300, range: 'self', effects: [summon(ALLIES.armyGhoul, 30, 4)], description: 'Fire ghouler i 30 sekunder. De sier ikke så mye.' },
  // Talents.
  { id: 'dk_heart_strike', name: 'Hjerteslag', level: 0, tree: 'dk_blood', icon: '❤️‍🔥', cost: { runes: 1 }, effects: [strike(1.5, { cleave: 2 })], description: 'Treffer målet og to til. Gir runekraft som alle runer.' },
  { id: 'dk_rune_weapon', name: 'Dansende runevåpen', level: 0, tree: 'dk_blood', icon: '🗡️', cooldown: 90, range: 'self', effects: [summon({ id: 'rune_weapon', name: 'Runevåpen', kind: 'guardian', damage: 16, attackEvery: 1.3, range: 1.2, school: 'physical', speed: 6, look: 'spirit' }, 12), buff('dk_drw', { armor: 0.1 }, 12)], description: 'Et spøkelsessverd slåss ved siden av deg i 12 sekunder.' },
  { id: 'dk_howling', name: 'Hylende storm', level: 0, tree: 'dk_frost', icon: '🌨️', cost: { runes: 1 }, range: 9, effects: [aoe({ at: 'target', radius: 2.5, amount: 22, school: 'frost', slow: 3 })], description: 'En iskald storm rundt målet.' },
  { id: 'dk_pillar', name: 'Frostpilaren', level: 0, tree: 'dk_frost', icon: '🏛️', cooldown: 60, offGcd: true, range: 'self', effects: [buff('dk_pillar', { damage: 0.25, str: 10 }, 15)], description: '+25 % skade i 15 sekunder.' },
  { id: 'dk_scourge', name: 'Svøpeslag', level: 0, tree: 'dk_unholy', icon: '🪦', cost: { runes: 1 }, effects: [strike(1.3), dmg(14, 'shadow')], description: 'Våpen og skygge i samme slag.' },
  { id: 'dk_gargoyle', name: 'Kall på gargoyl', level: 0, tree: 'dk_unholy', icon: '🦇', cost: { runic: 60 }, cooldown: 180, range: 'self', effects: [summon(ALLIES.gargoyle, 25)], description: 'En gargoyl skyter skyggekraft på fiendene i 25 sekunder.' },
]);

export const DEATHKNIGHT: ClassKit = {
  id: 'deathknight',
  name: 'Dødsridder',
  weapon: 'Runeblad',
  resource: 'runic',
  gcd: 1.0,
  maxHp: 110,
  speed: 4.5,
  auto: { damage: 16, speed: 1.0, range: 1.25, ranged: false, school: 'physical' },
  shield: false,
  description: 'Seks runer og et sverd som hvisker. Bruk runene, bygg runekraft, gjenta.',
  spells: DEATHKNIGHT_SPELLS,
  trees: [],
};
