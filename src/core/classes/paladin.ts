// Paladin: hammer (and shield), mana. Holy, Protection, Retribution.

import type { ClassKit } from '../combat/types';
import { absorb, ALLIES, aoe, bolt, buff, control, dmg, heal, spells, strike, summon } from './kit';

export const PALADIN_SPELLS = spells('paladin', [
  { id: 'p_crusader', name: 'Korsfarerslag', level: 1, icon: '✝️', cost: { mana: 0.05 }, cooldown: 4, effects: [strike(1.4, { school: 'holy' })], description: 'Et hellig hammerslag.' },
  { id: 'p_judgment', name: 'Dom', level: 1, icon: '⚖️', cost: { mana: 0.04 }, cooldown: 8, range: 9, effects: [dmg(18, 'holy')], description: 'Dømmer målet på avstand. Ingen ankemulighet.' },
  { id: 'p_holy_light', name: 'Hellig lys', level: 2, icon: '🌟', cost: { mana: 0.12 }, cast: 2, range: 'self', effects: [heal(0.35)], description: 'Helbred 35 % av livet ditt. Tar litt tid, men lyset kommer.' },
  { id: 'p_consecration', name: 'Innvielse', level: 4, icon: '🔆', cost: { mana: 0.08 }, cooldown: 10, range: 'self', effects: [summon(ALLIES.consecration, 8)], description: 'Gjør bakken under deg hellig: brenner og bremser fiender i 8 sekunder.' },
  { id: 'p_hammer', name: 'Rettferdighetens hammer', level: 6, icon: '🔨', cost: { mana: 0.05 }, cooldown: 30, range: 7, effects: [dmg(6, 'holy'), control({ stun: 4 })], description: 'Kast hammeren og lam målet i 4 sekunder.' },
  { id: 'p_flash', name: 'Lysglimt', level: 8, icon: '✨', cost: { mana: 0.1 }, cast: 1.2, range: 'self', effects: [heal(0.18)], description: 'Rask, liten helbredelse.' },
  { id: 'p_exorcism', name: 'Eksorsisme', level: 10, icon: '📿', cost: { mana: 0.08 }, cast: 1.5, cooldown: 12, range: 9, effects: [bolt('holy', [dmg(34, 'holy')], 14)], description: 'Driv ut det onde. Eller i det minste mye av livet dets.' },
  { id: 'p_divine_shield', name: 'Guddommelig skjold', level: 14, icon: '🫧', cost: { mana: 0.08 }, cooldown: 180, offGcd: true, range: 'self', effects: [absorb(1, 8)], description: 'Et skjold som tar like mye skade som du har liv. Kalles "boble" av kritikere.' },
  { id: 'p_seal', name: 'Rettferdighetens segl', level: 18, icon: '🔏', cost: { mana: 0.06 }, cooldown: 30, range: 'self', effects: [buff('p_seal', { damage: 0.12, attackSpeed: 0.1 }, 30)], description: '+12 % skade og +10 % angrepsfart i 30 sekunder.' },
  { id: 'p_divine_storm', name: 'Guddommelig storm', level: 24, icon: '🌩️', cost: { mana: 0.08 }, cooldown: 10, range: 'self', effects: [aoe({ at: 'self', radius: 2.2, weapon: 1.1, school: 'holy' })], description: 'Hellig hammerstorm rundt deg.' },
  { id: 'p_wrath', name: 'Hevnende vrede', level: 40, icon: '😇', cooldown: 120, offGcd: true, range: 'self', effects: [buff('p_wrath', { damage: 0.2, spellPower: 0.2, crit: 0.1 }, 20)], description: 'Vinger av lys: +20 % skade i 20 sekunder.' },
  { id: 'p_lay_on_hands', name: 'Håndspåleggelse', level: 50, icon: '🙌', cooldown: 300, offGcd: true, range: 'self', effects: [heal(1)], description: 'Fullt liv. Én gang i blant.' },
  // Talents.
  { id: 'p_holy_shock', name: 'Hellig sjokk', level: 0, tree: 'paladin_holy', icon: '💥', cost: { mana: 0.07 }, cooldown: 6, range: 9, effects: [dmg(22, 'holy'), heal(0.1)], description: 'Skader målet og helbreder deg samtidig.' },
  { id: 'p_beacon', name: 'Lysfyr', level: 0, tree: 'paladin_holy', icon: '🗼', cost: { mana: 0.15 }, cooldown: 90, range: 'self', effects: [{ k: 'hot', id: 'p_beacon', fraction: 0.6, seconds: 20, every: 2 }, buff('p_beacon', { spellPower: 0.15 }, 20)], description: 'Lyser opp i 20 sekunder: helbreder deg hele tiden og gjør trolldom sterkere.' },
  { id: 'p_avenger', name: 'Hevnerens skjold', level: 0, tree: 'paladin_prot', icon: '🥏', cost: { mana: 0.07 }, cooldown: 12, range: 9, effects: [bolt('holy', [dmg(26, 'holy'), control({ stun: 1.5 }), { k: 'aoe', at: 'target', radius: 2, amount: 12, school: 'holy' }], 16)], description: 'Kast skjoldet: treffer målet, lammer det og spretter til de rundt.' },
  { id: 'p_ardent', name: 'Ivrig forsvarer', level: 0, tree: 'paladin_prot', icon: '🛡️', cooldown: 120, offGcd: true, range: 'self', effects: [buff('p_ardent', { armor: 0.3 }, 10), absorb(0.25, 10)], description: '30 % mindre skade og et skjold i 10 sekunder.' },
  { id: 'p_verdict', name: 'Tempelherrens dom', level: 0, tree: 'paladin_ret', icon: '⚜️', cost: { mana: 0.07 }, cooldown: 5, effects: [strike(2.3, { school: 'holy' })], description: 'Et knusende hellig slag.' },
  { id: 'p_ashes', name: 'Askens kjølvann', level: 0, tree: 'paladin_ret', icon: '🔥', cost: { mana: 0.08 }, cooldown: 30, range: 'self', effects: [aoe({ at: 'self', radius: 3.5, amount: 30, school: 'holy', stun: 2 })], description: 'En bølge av hellig ild som lammer alt rundt deg.' },
]);

export const PALADIN: ClassKit = {
  id: 'paladin',
  name: 'Paladin',
  weapon: 'Hammer',
  resource: 'mana',
  gcd: 1.5,
  maxHp: 105,
  speed: 4.5,
  auto: { damage: 17, speed: 1.1, range: 1.25, ranged: false, school: 'physical' },
  shield: true,
  description: 'Hellig hammer, tykk rustning, og alltid et lys å helbrede seg med.',
  spells: PALADIN_SPELLS,
  trees: [],
};
