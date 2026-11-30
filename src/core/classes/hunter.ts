// Jeger: bow, focus, a wolf. Beast Mastery, Marksmanship, Survival.

import type { ClassKit } from '../combat/types';
import { ALLIES, aoe, arrow, buff, control, dmg, dot, spells, strike, summon } from './kit';

export const HUNTER_SPELLS = spells('hunter', [
  { id: 'h_arcane', name: 'Mystisk skudd', level: 1, icon: '🏹', cost: { focus: 25 }, cooldown: 3, range: 10, effects: [arrow([dmg(16, 'arcane')], 'arcane', 22)], description: 'En pil som glitrer litt. Og gjør vondt.' },
  { id: 'h_steady', name: 'Rolig skudd', level: 1, icon: '🎯', cast: 1.5, range: 10, gain: { focus: 15 }, effects: [arrow([strike(1.4)])], description: 'Ta deg tid og sikt. Gir 15 fokus.' },
  { id: 'h_pet', name: 'Kall på ulv', level: 2, icon: '🐺', cooldown: 30, range: 'self', effects: [summon(ALLIES.wolf, 0)], description: 'Din trofaste ulv. Biter det du skyter på.' },
  { id: 'h_serpent', name: 'Slangestikk', level: 4, icon: '🐍', cost: { focus: 15 }, range: 10, effects: [arrow([dot('h_serpent', 28, 12, 'nature')], 'nature')], description: 'Gift som virker i 12 sekunder.' },
  { id: 'h_concussive', name: 'Hjernerystende skudd', level: 6, icon: '💫', cost: { focus: 10 }, cooldown: 8, range: 10, effects: [arrow([strike(0.5), control({ slow: 5 })])], description: 'Gjør målet svimmelt og tregt i 5 sekunder.' },
  { id: 'h_disengage', name: 'Bakoverhopp', level: 8, icon: '🤸', cooldown: 16, offGcd: true, range: 'self', effects: [{ k: 'blink', distance: -4 }], description: 'Hopp baklengs unna. Jegere liker ikke klemmer.' },
  { id: 'h_multi', name: 'Flerskudd', level: 10, icon: '🎆', cost: { focus: 35 }, cooldown: 6, range: 10, effects: [arrow([aoe({ at: 'target', radius: 2.3, weapon: 0.9, school: 'physical' })])], description: 'Mange piler på en gang, rundt målet.' },
  { id: 'h_kill_command', name: 'Drepeordre', level: 14, icon: '🗯️', cost: { focus: 30 }, cooldown: 6, range: 10, effects: [dmg(28, 'physical')], description: 'Ulven gjør et ekstra kraftig angrep. Snill ulv.' },
  { id: 'h_trap', name: 'Frysefelle', level: 18, icon: '🪤', cooldown: 25, range: 10, effects: [aoe({ at: 'target', radius: 2, amount: 6, school: 'frost', root: 4 })], description: 'Fryser fiendene rundt målet fast i 4 sekunder.' },
  { id: 'h_rapid', name: 'Hurtigild', level: 24, icon: '🔥', cooldown: 90, offGcd: true, range: 'self', effects: [buff('h_rapid', { attackSpeed: 0.4 }, 15)], description: '+40 % angrepsfart i 15 sekunder.' },
  { id: 'h_kill_shot', name: 'Drapsskudd', level: 30, icon: '☠️', cost: { focus: 10 }, cooldown: 8, range: 10, effects: [{ k: 'execute', below: 0.2, mult: 3 }, arrow([strike(1.5)])], description: 'Tredobbel skade på mål under 20 % liv.' },
  { id: 'h_volley', name: 'Pileregn', level: 40, icon: '🌧️', cost: { focus: 40 }, cast: 4, channel: 6, cooldown: 30, range: 10, effects: [aoe({ at: 'target', radius: 3, weapon: 0.5, school: 'physical' })], description: 'Det regner piler rundt målet i 4 sekunder.' },
  { id: 'h_deterrence', name: 'Avskrekking', level: 50, icon: '🙅', cooldown: 120, offGcd: true, range: 'self', effects: [buff('h_det', { armor: 0.5 }, 6)], description: 'Halv skade i 6 sekunder.' },
  // Talents.
  { id: 'h_bestial', name: 'Dyrisk vrede', level: 0, tree: 'hunter_bm', icon: '😡', cooldown: 60, offGcd: true, range: 'self', effects: [buff('h_bestial', { damage: 0.25 }, 15)], description: 'Du og ulven blir rasende: +25 % skade i 15 sekunder.' },
  { id: 'h_spirit_beast', name: 'Åndedyr', level: 0, tree: 'hunter_bm', icon: '🦁', cooldown: 120, range: 'self', effects: [summon(ALLIES.spiritBeast, 25)], description: 'Et lysende åndedyr slåss for deg i 25 sekunder.' },
  { id: 'h_aimed', name: 'Sikteskudd', level: 0, tree: 'hunter_mm', icon: '🔭', cost: { focus: 40 }, cast: 2.5, cooldown: 4, range: 11, effects: [arrow([strike(3.2)], 'physical', 24)], description: 'Et langt, rolig skudd som treffer veldig hardt.' },
  { id: 'h_trueshot', name: 'Sannskudd', level: 0, tree: 'hunter_mm', icon: '🦅', cooldown: 90, offGcd: true, range: 'self', effects: [buff('h_true', { crit: 0.25, attackSpeed: 0.2 }, 15)], description: '+25 % kritisk sjanse og +20 % fart i 15 sekunder.' },
  { id: 'h_explosive', name: 'Eksplosivt skudd', level: 0, tree: 'hunter_sv', icon: '💣', cost: { focus: 25 }, cooldown: 6, range: 10, effects: [arrow([dmg(14, 'fire'), dot('h_explosive', 30, 3, 'fire', 1), aoe({ at: 'target', radius: 1.8, amount: 10, school: 'fire' })], 'fire')], description: 'En pil med krutt i. Smeller tre ganger.' },
  { id: 'h_wyvern', name: 'Wyvernstikk', level: 0, tree: 'hunter_sv', icon: '🐉', cost: { focus: 10 }, cooldown: 30, range: 10, effects: [arrow([control({ stun: 5 }), dot('h_wyvern', 30, 6, 'nature')], 'nature')], description: 'Målet sovner i 5 sekunder. Og så blir det kvalm.' },
]);

export const HUNTER: ClassKit = {
  id: 'hunter',
  name: 'Jeger',
  weapon: 'Bue',
  resource: 'focus',
  gcd: 1.0,
  maxHp: 85,
  speed: 4.7,
  auto: { damage: 12, speed: 0.8, range: 9, ranged: true, look: 'arrow', school: 'physical' },
  power: 1.1,
  shield: false,
  description: 'Skyter på avstand mens ulven tar seg av det nære. Fokus kommer av seg selv.',
  spells: HUNTER_SPELLS,
  trees: [],
};
