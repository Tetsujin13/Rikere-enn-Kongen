// Magiker: wand, mana. Arcane, Fire, Frost.

import type { ClassKit } from '../combat/types';
import { absorb, ALLIES, aoe, bolt, buff, control, dmg, dot, spells, summon } from './kit';

export const MAGE_SPELLS = spells('mage', [
  { id: 'm_fireball', name: 'Ildkule', level: 1, icon: '🔥', cost: { mana: 0.06 }, cast: 1.7, range: 10, effects: [bolt('fire', [dmg(46, 'fire'), dot('m_ignite', 8, 4, 'fire', 2)], 13)], description: 'Den klassiske. Brenner litt etterpå.' },
  { id: 'm_frostbolt', name: 'Frostspyd', level: 4, icon: '❄️', cost: { mana: 0.06 }, cast: 1.5, range: 10, effects: [bolt('frost', [dmg(26, 'frost'), control({ slow: 4 })], 13)], description: 'Iskaldt, og målet blir tregt.' },
  { id: 'm_missiles', name: 'Mystiske prosjektiler', level: 2, icon: '🔮', cost: { mana: 0.07 }, cast: 2.5, channel: 5, range: 10, effects: [bolt('arcane', [dmg(9, 'arcane')], 16)], description: 'Fem små lilla kuler. Siktes automatisk.' },
  { id: 'm_nova', name: 'Frostring', level: 2, icon: '🧊', cost: { mana: 0.06 }, cooldown: 20, range: 'self', effects: [aoe({ at: 'self', radius: 2.6, amount: 6, school: 'frost', root: 4 })], description: 'Fryser alle rundt deg fast i 4 sekunder.' },
  { id: 'm_blink', name: 'Lynsteg', level: 8, icon: '💫', cost: { mana: 0.03 }, cooldown: 12, offGcd: true, range: 'self', effects: [{ k: 'blink', distance: 5 }], description: 'Teleporter 5 meter fremover. Ikke gjennom vegger.' },
  { id: 'm_fire_blast', name: 'Ildsprut', level: 1, icon: '💥', cost: { mana: 0.05 }, cooldown: 8, range: 9, effects: [dmg(28, 'fire')], description: 'Øyeblikkelig ild i fjeset.' },
  { id: 'm_explosion', name: 'Mystisk eksplosjon', level: 10, icon: '🟣', cost: { mana: 0.08 }, range: 'self', effects: [aoe({ at: 'self', radius: 2.4, amount: 14, school: 'arcane' })], description: 'Alt rundt deg får en lilla overraskelse.' },
  { id: 'm_polymorph', name: 'Forvandling', level: 14, icon: '🐑', cost: { mana: 0.06 }, cast: 1.5, cooldown: 10, range: 9, effects: [control({ stun: 8 })], description: 'Gjør målet om til en sau i 8 sekunder. Virker ikke på sjefer, de er for sure.' },
  { id: 'm_blizzard', name: 'Snøstorm', level: 18, icon: '🌨️', cost: { mana: 0.12 }, cast: 6, channel: 6, cooldown: 15, range: 10, effects: [aoe({ at: 'target', radius: 3, amount: 11, school: 'frost', slow: 2 })], description: 'En snøstorm rundt målet i 6 sekunder.' },
  { id: 'm_ice_barrier', name: 'Isbarriere', level: 24, icon: '🧱', cost: { mana: 0.08 }, cooldown: 25, range: 'self', effects: [absorb(0.3, 20)], description: 'Et skjold av is.' },
  { id: 'm_mirror', name: 'Speilbilder', level: 30, icon: '🪞', cost: { mana: 0.05 }, cooldown: 120, range: 'self', effects: [summon(ALLIES.mirror, 20, 3)], description: 'Tre kopier av deg skyter frostspyder. Ingen av dem rydder rommet sitt.' },
  { id: 'm_ice_block', name: 'Isblokk', level: 40, icon: '🧊', cooldown: 180, offGcd: true, range: 'self', effects: [absorb(1.5, 6)], description: 'Frys deg selv inne. Nesten ingenting kommer gjennom.' },
  { id: 'm_meteor', name: 'Meteor', level: 50, icon: '☄️', cost: { mana: 0.12 }, cooldown: 45, range: 10, effects: [{ k: 'meteor', radius: 2.4, amount: 70, delay: 1.2, school: 'fire' }], description: 'En meteor lander på målet etter litt. Flytt deg selv.' },
  // Talents.
  { id: 'm_barrage', name: 'Mystisk byge', level: 0, tree: 'mage_arcane', icon: '🌌', cost: { mana: 0.06 }, cooldown: 3, range: 10, effects: [bolt('arcane', [dmg(28, 'arcane'), aoe({ at: 'target', radius: 1.8, amount: 10, school: 'arcane' })], 18)], description: 'En øyeblikkelig byge av lilla kraft.' },
  { id: 'm_arcane_power', name: 'Mystisk kraft', level: 0, tree: 'mage_arcane', icon: '⚜️', cooldown: 90, offGcd: true, range: 'self', effects: [buff('m_ap', { spellPower: 0.3 }, 15)], description: '+30 % trolldomskraft i 15 sekunder.' },
  { id: 'm_pyroblast', name: 'Pyroblast', level: 0, tree: 'mage_fire', icon: '🌞', cost: { mana: 0.1 }, cast: 3.5, cooldown: 4, range: 10, effects: [bolt('fire', [dmg(80, 'fire'), dot('m_pyro', 20, 12, 'fire')], 12)], description: 'En gigantisk ildkule. Tar tid. Verdt det.' },
  { id: 'm_combustion', name: 'Forbrenning', level: 0, tree: 'mage_fire', icon: '🔥', cooldown: 90, offGcd: true, range: 'self', effects: [buff('m_comb', { crit: 0.5 }, 10)], description: '+50 % kritisk sjanse i 10 sekunder.' },
  { id: 'm_water_elemental', name: 'Vannelementar', level: 0, tree: 'mage_frost', icon: '💧', cooldown: 60, range: 'self', effects: [summon(ALLIES.waterElemental, 45)], description: 'En vennlig vannklump som skyter frostspyder i 45 sekunder.' },
  { id: 'm_frozen_orb', name: 'Frossen kule', level: 0, tree: 'mage_frost', icon: '🔵', cost: { mana: 0.1 }, cooldown: 45, range: 10, effects: [bolt('frost', [aoe({ at: 'target', radius: 3, amount: 40, school: 'frost', slow: 4 })], 7)], description: 'En kjempestor iskule ruller mot målet og fryser alt rundt.' },
]);

export const MAGE: ClassKit = {
  id: 'mage',
  name: 'Magiker',
  weapon: 'Tryllestav',
  resource: 'mana',
  gcd: 1.5,
  maxHp: 85,
  speed: 4.6,
  auto: { damage: 7, speed: 1.0, range: 8, ranged: true, look: 'bolt', school: 'arcane' },
  power: 1.5,
  shield: false,
  description: 'Ild, is eller lilla greier. Skjør, men alt hun peker på, angrer.',
  spells: MAGE_SPELLS,
  trees: [],
};
