// Kriger: sword (and shield), rage. Arms, Fury and Protection.

import type { ClassKit } from '../combat/types';
import { absorb, aoe, buff, control, gain, heal, spells, strike } from './kit';

export const WARRIOR_SPELLS = spells('warrior', [
  { id: 'w_heroic', name: 'Heltehogg', level: 1, icon: '⚔️', cost: { rage: 15 }, effects: [strike(1.5, { flat: 4 })], description: 'Et kraftig hogg. Gjør mer skade enn det ser ut som, og ser veldig farlig ut.' },
  { id: 'w_charge', name: 'Stormløp', level: 1, icon: '🐂', gain: { rage: 20 }, cooldown: 12, offGcd: true, range: 9, effects: [{ k: 'charge', stun: 1 }], description: 'Løp rett på målet og lam det i et sekund. Gir 20 raseri. Dørstokker teller ikke.' },
  { id: 'w_rend', name: 'Flenge', level: 2, icon: '🩸', cost: { rage: 10 }, effects: [{ k: 'dot', id: 'w_rend', amount: 24, seconds: 9, every: 3, school: 'physical' }], description: 'Et stygt kutt som blør i 9 sekunder.' },
  { id: 'w_thunder', name: 'Tordenbrak', level: 4, icon: '⚡', cost: { rage: 15 }, cooldown: 6, range: 'self', effects: [aoe({ at: 'self', radius: 2.3, amount: 8, weapon: 0.4, school: 'physical', slow: 3 })], description: 'Slå i bakken så alle rundt deg får skade og blir trege.' },
  { id: 'w_victory', name: 'Seiersrus', level: 6, icon: '🏆', cooldown: 20, effects: [strike(1), heal(0.18)], description: 'Et hogg som gir deg 18 % liv tilbake. Seieren smaker bedre enn drikken.' },
  { id: 'w_shout', name: 'Kampbrøl', level: 8, icon: '📣', cooldown: 30, range: 'self', gain: { rage: 15 }, effects: [buff('w_shout', { damage: 0.1 }, 30)], description: '+10 % skade i 30 sekunder og 15 raseri. Naboene klager.' },
  { id: 'w_execute', name: 'Henrettelse', level: 10, icon: '🪓', cost: { rage: 20 }, effects: [{ k: 'execute', below: 0.25, mult: 3 }, strike(1.2)], description: 'Tredobbel skade på mål under 25 % liv.' },
  { id: 'w_whirlwind', name: 'Virvelvind', level: 14, icon: '🌪️', cost: { rage: 25 }, cooldown: 8, range: 'self', effects: [aoe({ at: 'self', radius: 2.1, weapon: 1.2, school: 'physical' })], description: 'Snurr rundt og hogg alt i nærheten. Ikke spis rett før.' },
  { id: 'w_block', name: 'Skjoldblokk', level: 18, icon: '🛡️', cost: { rage: 10 }, cooldown: 14, offGcd: true, range: 'self', effects: [absorb(0.15, 6)], description: 'Ta imot slagene med skjoldet: et skjold som tar 15 % av livet ditt i skade.' },
  { id: 'w_hamstring', name: 'Haseneskutt', level: 24, icon: '🦵', cost: { rage: 10 }, effects: [strike(0.4), control({ slow: 6 })], description: 'Gjør målet tregt i 6 sekunder. Feigt, men effektivt.' },
  { id: 'w_cleave', name: 'Kløyve', level: 30, icon: '🔪', cost: { rage: 20 }, effects: [strike(1.3, { cleave: 2 })], description: 'Treffer målet og to til ved siden av.' },
  { id: 'w_recklessness', name: 'Hensynsløshet', level: 40, icon: '😤', cooldown: 90, offGcd: true, range: 'self', effects: [buff('w_reck', { crit: 0.3, damage: 0.1 }, 12)], description: '+30 % kritisk sjanse i 12 sekunder. Mamma ser bort.' },
  { id: 'w_intimidate', name: 'Skremmende brøl', level: 50, icon: '😱', cost: { rage: 10 }, cooldown: 35, range: 'self', effects: [aoe({ at: 'self', radius: 3, school: 'physical', stun: 2.5 })], description: 'Brøl så høyt at fiendene rundt deg står stille i 2,5 sekunder.' },
  // Talents.
  { id: 'w_mortal', name: 'Dødelig slag', level: 0, tree: 'warrior_arms', icon: '💀', cost: { rage: 25 }, cooldown: 6, effects: [strike(2.4)], description: 'Et enormt slag med våpenet.' },
  { id: 'w_bladestorm', name: 'Klingestorm', level: 0, tree: 'warrior_arms', icon: '🌀', cooldown: 60, range: 'self', cast: 4, channel: 8, mobile: true, effects: [aoe({ at: 'self', radius: 2.3, weapon: 0.9, school: 'physical' })], description: 'Bli en storm av stål i 4 sekunder. Du kan gå mens du snurrer.' },
  { id: 'w_bloodthirst', name: 'Blodtørst', level: 0, tree: 'warrior_fury', icon: '🧛', cost: { rage: 20 }, cooldown: 4, effects: [strike(1.5), heal(0.03)], description: 'Et raskt slag som gir deg litt liv tilbake.' },
  { id: 'w_rampage', name: 'Amok', level: 0, tree: 'warrior_fury', icon: '👹', cooldown: 45, offGcd: true, range: 'self', effects: [buff('w_rampage', { attackSpeed: 0.3, damage: 0.15 }, 15), gain({ rage: 30 })], description: '+30 % angrepsfart og +15 % skade i 15 sekunder.' },
  { id: 'w_shield_slam', name: 'Skjoldsmell', level: 0, tree: 'warrior_prot', icon: '🔰', cost: { rage: 15 }, cooldown: 6, effects: [strike(1.8), control({ stun: 0.8 })], description: 'Smell skjoldet i fjeset på målet.' },
  { id: 'w_last_stand', name: 'Siste skanse', level: 0, tree: 'warrior_prot', icon: '🏰', cooldown: 120, offGcd: true, range: 'self', effects: [heal(0.3), absorb(0.2, 10), buff('w_last', { armor: 0.15 }, 10)], description: 'Få 30 % liv, et skjold og mindre skade i 10 sekunder.' },
]);

export const WARRIOR: ClassKit = {
  id: 'warrior',
  name: 'Kriger',
  weapon: 'Sverd',
  resource: 'rage',
  gcd: 1.0,
  maxHp: 110,
  speed: 4.5,
  auto: { damage: 15, speed: 0.9, range: 1.25, ranged: false, school: 'physical' },
  shield: true,
  description: 'Bygger raseri ved å slå og bli slått. Jo surere, jo farligere.',
  spells: WARRIOR_SPELLS,
  trees: [],
};
