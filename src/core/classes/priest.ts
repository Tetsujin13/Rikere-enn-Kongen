// Prest: sceptre, mana. Discipline, Holy, Shadow.

import type { ClassKit } from '../combat/types';
import { absorb, ALLIES, aoe, bolt, buff, dmg, dot, gain, heal, hot, spells, summon } from './kit';

export const PRIEST_SPELLS = spells('priest', [
  { id: 'pr_smite', name: 'Straff', level: 1, icon: '☀️', cost: { mana: 0.05 }, cast: 1.4, range: 10, effects: [bolt('holy', [dmg(29, 'holy')], 15)], description: 'Hellig straff. Ingen tilgivelse.' },
  { id: 'pr_swp', name: 'Skyggeord: Smerte', level: 1, icon: '🌑', cost: { mana: 0.05 }, range: 10, effects: [dot('pr_swp', 30, 15, 'shadow')], description: 'Smerte i 15 sekunder. Høres verre ut enn det er. Nei, det er like ille.' },
  { id: 'pr_shield', name: 'Maktord: Skjold', level: 2, icon: '🛡️', cost: { mana: 0.08 }, cooldown: 6, range: 'self', effects: [absorb(0.25, 15)], description: 'Et skjold som tar 25 % av livet ditt i skade.' },
  { id: 'pr_renew', name: 'Fornyelse', level: 4, icon: '🌿', cost: { mana: 0.07 }, range: 'self', effects: [hot('pr_renew', 0.3, 12)], description: 'Helbreder deg sakte i 12 sekunder.' },
  { id: 'pr_mind_blast', name: 'Sinnssprengning', level: 6, icon: '🧠', cost: { mana: 0.07 }, cast: 1.5, cooldown: 8, range: 10, effects: [dmg(36, 'shadow')], description: 'Blås opp tankene til målet. Bokstavelig talt.' },
  { id: 'pr_flash', name: 'Raskt helbred', level: 8, icon: '✨', cost: { mana: 0.1 }, cast: 1.5, range: 'self', effects: [heal(0.25)], description: 'Rask helbredelse.' },
  { id: 'pr_scream', name: 'Psykisk skrik', level: 10, icon: '😱', cost: { mana: 0.06 }, cooldown: 30, range: 'self', effects: [aoe({ at: 'self', radius: 3, school: 'shadow', stun: 3 })], description: 'Skrik så alle rundt deg står stive av skrekk i 3 sekunder.' },
  { id: 'pr_mind_flay', name: 'Sinnspisk', level: 14, icon: '🌀', cost: { mana: 0.06 }, cast: 3, channel: 3, range: 10, effects: [dmg(13, 'shadow'), { k: 'debuff', slow: 1.5 }], description: 'Pisker sinnet til målet i 3 sekunder, og gjør det tregt.' },
  { id: 'pr_holy_fire', name: 'Hellig ild', level: 18, icon: '🔥', cost: { mana: 0.08 }, cast: 2, cooldown: 10, range: 10, effects: [bolt('holy', [dmg(30, 'holy'), dot('pr_holy_fire', 14, 7, 'holy')], 15)], description: 'Ild fra himmelen som brenner en stund.' },
  { id: 'pr_greater_heal', name: 'Stort helbred', level: 24, icon: '💛', cost: { mana: 0.14 }, cast: 2.5, range: 'self', effects: [heal(0.5)], description: 'Halve livet tilbake.' },
  { id: 'pr_shadowfiend', name: 'Skyggeånd', level: 30, icon: '👻', cooldown: 120, range: 'self', effects: [summon(ALLIES.shadowfiend, 15), gain({ mana: 0.3 })], description: 'En skyggeånd slåss for deg og gir deg 30 % mana.' },
  { id: 'pr_nova', name: 'Hellig nova', level: 40, icon: '💫', cost: { mana: 0.1 }, range: 'self', effects: [aoe({ at: 'self', radius: 2.6, amount: 16, school: 'holy' }), heal(0.06)], description: 'En bølge av lys rundt deg: skader fiender og helbreder deg.' },
  { id: 'pr_dispersion', name: 'Spredning', level: 50, icon: '🌫️', cooldown: 120, offGcd: true, range: 'self', effects: [buff('pr_disp', { armor: 0.6 }, 6), gain({ mana: 0.2 })], description: 'Bli tåke: 60 % mindre skade i 6 sekunder.' },
  // Talents.
  { id: 'pr_penance', name: 'Bot', level: 0, tree: 'priest_disc', icon: '📿', cost: { mana: 0.08 }, cooldown: 9, cast: 2, channel: 3, range: 10, effects: [dmg(15, 'holy'), heal(0.04)], description: 'Tre hellige lysstråler som skader målet og helbreder deg.' },
  { id: 'pr_power_infusion', name: 'Kraftinfusjon', level: 0, tree: 'priest_disc', icon: '💪', cooldown: 90, offGcd: true, range: 'self', effects: [buff('pr_pi', { attackSpeed: 0.25, spellPower: 0.2 }, 15)], description: 'Raskere og sterkere trolldom i 15 sekunder.' },
  { id: 'pr_guardian', name: 'Vokterengel', level: 0, tree: 'priest_holy', icon: '👼', cooldown: 180, offGcd: true, range: 'self', effects: [heal(0.5), absorb(0.5, 8)], description: 'En engel helbreder deg og holder skjold over deg.' },
  { id: 'pr_hymn', name: 'Guddommelig hymne', level: 0, tree: 'priest_holy', icon: '🎶', cost: { mana: 0.12 }, cast: 4, channel: 4, cooldown: 90, range: 'self', effects: [heal(0.15), aoe({ at: 'self', radius: 2.6, amount: 10, school: 'holy' })], description: 'Syng en hymne som helbreder deg og brenner fiender rundt deg.' },
  { id: 'pr_vampiric', name: 'Vampyrberøring', level: 0, tree: 'priest_shadow', icon: '🧛', cost: { mana: 0.07 }, cast: 1.5, range: 10, effects: [dot('pr_vt', 42, 15, 'shadow'), { k: 'hot', id: 'pr_vt_heal', fraction: 0.1, seconds: 15, every: 3 }], description: 'Suger livet ut av målet i 15 sekunder, og gir deg litt av det.' },
  { id: 'pr_void', name: 'Tomromsutbrudd', level: 0, tree: 'priest_shadow', icon: '🕳️', cooldown: 90, range: 10, effects: [dmg(40, 'shadow'), aoe({ at: 'target', radius: 2.5, amount: 20, school: 'shadow' }), buff('pr_void', { spellPower: 0.25 }, 15)], description: 'Tomrommet bryter ut: stor skade og sterkere skygger i 15 sekunder.' },
]);

export const PRIEST: ClassKit = {
  id: 'priest',
  name: 'Prest',
  weapon: 'Septer',
  resource: 'mana',
  gcd: 1.5,
  maxHp: 85,
  speed: 4.5,
  auto: { damage: 7, speed: 1.0, range: 8, ranged: true, look: 'bolt', school: 'holy' },
  power: 1.5,
  shield: false,
  description: 'Lys eller skygge, du velger. Helbreder seg selv og ber pent før hun slår.',
  spells: PRIEST_SPELLS,
  trees: [],
};
