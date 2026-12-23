// Heksemester: grimoire, mana and soul shards, demons. Affliction,
// Demonology, Destruction.

import type { ClassKit } from '../combat/types';
import { ALLIES, aoe, bolt, buff, control, dmg, dot, gain, heal, spells, summon } from './kit';

export const WARLOCK_SPELLS = spells('warlock', [
  { id: 'wl_shadow_bolt', name: 'Skyggebolt', level: 1, icon: '🟣', cost: { mana: 0.06 }, cast: 1.7, range: 10, effects: [bolt('shadow', [dmg(46, 'shadow')], 12)], description: 'En bolt av ren skygge.' },
  { id: 'wl_corruption', name: 'Fordervelse', level: 1, icon: '🦠', cost: { mana: 0.05 }, range: 10, effects: [dot('wl_corruption', 44, 18, 'shadow')], description: 'Råtner målet innenfra i 18 sekunder.' },
  { id: 'wl_imp', name: 'Kall på imp', level: 2, icon: '😈', cooldown: 30, range: 'self', effects: [summon(ALLIES.imp, 0)], description: 'En frekk liten imp som kaster ildkuler. Vil ikke ta på seg sko.' },
  { id: 'wl_immolate', name: 'Brenne', level: 4, icon: '🔥', cost: { mana: 0.06 }, cast: 1.5, range: 10, effects: [dmg(12, 'fire'), dot('wl_immolate', 28, 15, 'fire')], description: 'Tenner på målet.' },
  { id: 'wl_drain_life', name: 'Livssug', level: 6, icon: '🩸', cost: { mana: 0.07 }, cast: 4, channel: 4, range: 10, effects: [dmg(9, 'shadow'), heal(0.04)], description: 'Sug liv fra målet til deg selv.' },
  { id: 'wl_life_tap', name: 'Livstapping', level: 8, icon: '💉', cooldown: 3, offGcd: true, range: 'self', effects: [{ k: 'selfDamage', fraction: 0.1 }, gain({ mana: 0.2 })], description: 'Bytt 10 % liv mot 20 % mana. Gode tilbud skal man ta.' },
  { id: 'wl_fear', name: 'Frykt', level: 10, icon: '👻', cost: { mana: 0.05 }, cast: 1.5, cooldown: 15, range: 9, effects: [control({ stun: 6 })], description: 'Målet blir så redd at det står stille i 6 sekunder.' },
  { id: 'wl_voidwalker', name: 'Kall på tomromsvandrer', level: 14, icon: '🌌', cooldown: 30, range: 'self', effects: [summon(ALLIES.voidwalker, 0)], description: 'En stor blå demon som slåss tett på. Sier aldri noe.' },
  { id: 'wl_drain_soul', name: 'Sjelesug', level: 18, icon: '👤', cost: { mana: 0.06 }, cast: 3, channel: 3, range: 10, gain: { shards: 1 }, effects: [{ k: 'execute', below: 0.25, mult: 2 }, dmg(11, 'shadow')], description: 'Sug ut sjelen: gir en sjelesplint, og gjør mer skade på svake mål.' },
  { id: 'wl_rain', name: 'Ildregn', level: 24, icon: '🌋', cost: { mana: 0.12 }, cast: 6, channel: 6, cooldown: 15, range: 10, effects: [aoe({ at: 'target', radius: 3, amount: 11, school: 'fire', slow: 2 })], description: 'Det regner ild rundt målet i 6 sekunder, og bakken blir så varm at alle løper sakte.' },
  { id: 'wl_soul_fire', name: 'Sjeleild', level: 30, icon: '🔥', cost: { mana: 0.06, shards: 1 }, cast: 2.5, range: 10, effects: [bolt('fire', [dmg(80, 'fire')], 14)], description: 'Brenn en sjelesplint for en enorm ildkule.' },
  { id: 'wl_shield', name: 'Mørk pakt', level: 40, icon: '🛡️', cooldown: 60, offGcd: true, range: 'self', effects: [{ k: 'absorb', fraction: 0.35, seconds: 10 }], description: 'En demon gir deg et skjold. Ingen spør hva det kostet.' },
  { id: 'wl_infernal', name: 'Kall på infernal', level: 50, icon: '☄️', cost: { mana: 0.1, shards: 1 }, cooldown: 180, range: 10, effects: [aoe({ at: 'target', radius: 2.5, amount: 30, school: 'fire', stun: 2 }), summon(ALLIES.infernal, 30)], description: 'En brennende kjempe faller ned fra himmelen og slåss i 30 sekunder.' },
  // Talents.
  { id: 'wl_unstable', name: 'Ustabil plage', level: 0, tree: 'warlock_aff', icon: '🧪', cost: { mana: 0.07 }, cast: 1.5, range: 10, effects: [dot('wl_ua', 60, 12, 'shadow', 2)], description: 'En voldsom plage som virker i 12 sekunder.' },
  { id: 'wl_haunt', name: 'Hjemsøke', level: 0, tree: 'warlock_aff', icon: '👻', cost: { mana: 0.06 }, cast: 1.5, cooldown: 8, range: 10, effects: [bolt('shadow', [dmg(30, 'shadow'), buff('wl_haunt', { spellPower: 0.15 }, 10)], 9)], description: 'En ånd hjemsøker målet: skade og sterkere plager i 10 sekunder.' },
  { id: 'wl_felguard', name: 'Kall på fryktvokter', level: 0, tree: 'warlock_demo', icon: '👹', cooldown: 30, range: 'self', effects: [summon(ALLIES.felguard, 0)], description: 'En diger demon med øks. Den beste kjæledyret du aldri ville ha.' },
  { id: 'wl_meta', name: 'Metamorfose', level: 0, tree: 'warlock_demo', icon: '🦇', cooldown: 120, offGcd: true, range: 'self', effects: [buff('wl_meta', { spellPower: 0.3, armor: 0.2, maxHp: 0 }, 20)], description: 'Bli en demon selv i 20 sekunder: sterkere og tøffere.' },
  { id: 'wl_conflagrate', name: 'Flammebrann', level: 0, tree: 'warlock_destro', icon: '🎇', cost: { mana: 0.06 }, cooldown: 8, range: 10, gain: { shards: 1 }, effects: [dmg(32, 'fire')], description: 'Øyeblikkelig ild. Gir en sjelesplint.' },
  { id: 'wl_chaos_bolt', name: 'Kaosbolt', level: 0, tree: 'warlock_destro', icon: '💥', cost: { mana: 0.08, shards: 1 }, cast: 2.5, range: 10, effects: [bolt('fire', [dmg(110, 'fire')], 11)], description: 'Ren kaos i boltform. Treffer alltid hardt.' },
]);

export const WARLOCK: ClassKit = {
  id: 'warlock',
  name: 'Heksemester',
  weapon: 'Svartebok',
  resource: 'mana',
  gcd: 1.5,
  maxHp: 88,
  speed: 4.5,
  auto: { damage: 7, speed: 1.0, range: 8, ranged: true, look: 'bolt', school: 'shadow' },
  procs: [{ on: 'kill', chance: 0.5, effect: { k: 'gain', gain: { shards: 1 } } }],
  power: 1.6,
  shield: false,
  description: 'Plager, demoner og sjelesplinter. Leser i boka si på bussen.',
  spells: WARLOCK_SPELLS,
  trees: [],
};
