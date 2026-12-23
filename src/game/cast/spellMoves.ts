// Which movement goes with which ability. A cast has a pose while it is being
// made and a movement when it lets go; an instant blow only the movement.

import type { Style } from '../actors';
import type { MoveId } from './moves';

export interface SpellMove {
  /** The movement as it goes off (list: takes turns). */
  go: MoveId | readonly MoveId[];
  /** While casting or channelling. */
  hold?: MoveId;
}
const s = (go: MoveId | readonly MoveId[], hold?: MoveId): SpellMove => (hold ? { go, hold } : { go });

export const SPELL_MOVES: Record<string, SpellMove> = {
  // Kriger: a great axe in both hands.
  w_heroic: s('chop'), w_charge: s('shoulder'), w_rend: s('rise'), w_thunder: s('groundslam'), w_victory: s('backsweep'), w_shout: s('roar'), w_execute: s('leapchop'), w_whirlwind: s('spinblow'), w_block: s('guard2'), w_hamstring: s('lowsweep'), w_cleave: s('sweep'), w_recklessness: s('roar'), w_intimidate: s('roar'), w_mortal: s('mortal'), w_bladestorm: s('whirl', 'whirl'), w_bloodthirst: s('rise'), w_rampage: s('roar'), w_shield_slam: s('shoulder'), w_last_stand: s('plant'),
  // Paladin: hammer and shield.
  p_crusader: s('overhead'), p_judgment: s('hurl'), p_holy_light: s('hammerup', 'prayer'), p_consecration: s('hammerdown'), p_hammer: s('hurl'), p_flash: s('hammerup', 'prayer'), p_exorcism: s('point', 'prayer'), p_divine_shield: s('hammerup'), p_seal: s('hammerup'), p_divine_storm: s('spincut'), p_wrath: s('stormcall'), p_lay_on_hands: s('prayer1'), p_holy_shock: s('point'), p_beacon: s('hammerup'), p_avenger: s('shieldhurl'), p_ardent: s('block'), p_verdict: s('hammerdown'), p_ashes: s('hammerdown'),
  // Dødsridder: a runesword in both hands, the left one free for cold and shadow.
  dk_icy_touch: s('handcast'), dk_plague: s('lowsweep'), dk_coil: s('handcast'), dk_death_strike: s('mortal'), dk_blood_boil: s('plant'), dk_decay: s('plant'), dk_obliterate: s('leapchop'), dk_ams: s('guard2'), dk_raise_dead: s('handraise'), dk_icebound: s('plant'), dk_chains: s('grab'), dk_army: s('handraise'), dk_heart_strike: s('sweep'), dk_rune_weapon: s('roar'), dk_howling: s('roar'), dk_pillar: s('plant'), dk_scourge: s('rise'), dk_gargoyle: s('handraise'),
  // Sjaman: axe, shield and the weather.
  s_lightning: s('point', 'stormcall'), s_earth_shock: s('overhead'), s_healing_wave: s('hammerup', 'stormcall'), s_flame_shock: s('point'), s_searing: s('totem'), s_lightning_shield: s('stormcall1'), s_frost_shock: s('point'), s_chain: s('point', 'stormcall'), s_healing_totem: s('totem'), s_earthbind: s('totem'), s_magma: s('totem'), s_bloodlust: s('stormcall1'), s_fire_elemental: s('totem'), s_lava_burst: s('hurl', 'stormcall'), s_earthquake: s('hammerdown', 'stormcall'), s_stormstrike: s('overhead'), s_feral_spirit: s('stormcall1'), s_riptide: s('hammerup'), s_healing_rain: s('hammerup', 'stormcall'),
  // Jeger: the bow.
  h_arcane: s('quickshot'), h_steady: s('loose', 'drawhold'), h_pet: s('whistle'), h_serpent: s('quickshot'), h_concussive: s('quickshot'), h_disengage: s('backflip'), h_multi: s('shot'), h_kill_command: s('whistle'), h_trap: s('trapdrop'), h_rapid: s('nockup'), h_kill_shot: s('shot'), h_volley: s('skyshot', 'skyshot'), h_deterrence: s('guardbow'), h_bestial: s('whistle'), h_spirit_beast: s('whistle'), h_aimed: s('loose', 'drawhold'), h_trueshot: s('nockup'), h_explosive: s('shot'), h_wyvern: s('quickshot'),
  // Snik: two daggers.
  r_sinister: s(['stabR', 'stabL']), r_eviscerate: s('lunge'), r_snd: s('cross'), r_gouge: s('gouge'), r_sprint: s('shroud'), r_rupture: s('slashR'), r_evasion: s('guardX'), r_shadowstep: s('lunge'), r_fan: s('fan'), r_kidney: s('gouge'), r_poison: s('guardX'), r_vanish: s('shroud'), r_cloak: s('shroud'), r_mutilate: s('cross'), r_vendetta: s('guardX'), r_flurry: s('fan'), r_killing_spree: s('flurry', 'flurry'), r_hemorrhage: s('slashR'), r_shadow_dance: s('shroud'),
  // Druide.
  d_wrath: s('bolt', 'gather'), d_moonfire: s('skyburst'), d_rejuv: s('bless'), d_cat: s('burst'), d_claw: s('hook'), d_rip: s('punch'), d_bear: s('burst'), d_maul: s('hook'), d_swipe: s('punch'), d_healing_touch: s('bless', 'gather'), d_roots: s('staffslam', 'gather'), d_starfire: s('skyburst', 'skyward'), d_hurricane: s('skyward', 'skyward'), d_dash: s('burst'), d_barkskin: s('staffslam'), d_starfall: s('skyburst'), d_treants: s('staffslam'), d_mangle: s('hook'), d_berserk: s('burst'), d_swiftmend: s('bless'), d_tranquility: s('skyward', 'skyward'),
  // Prest.
  pr_smite: s('bolt', 'gather'), pr_swp: s('bolt'), pr_shield: s('bless'), pr_renew: s('bless'), pr_mind_blast: s('bolt', 'gather'), pr_flash: s('bless', 'gather'), pr_scream: s('burst'), pr_mind_flay: s('beam', 'beam'), pr_holy_fire: s('skyburst', 'skyward'), pr_greater_heal: s('bless', 'skyward'), pr_shadowfiend: s('staffslam'), pr_nova: s('burst'), pr_dispersion: s('burst'), pr_penance: s('beam', 'beam'), pr_power_infusion: s('bless'), pr_guardian: s('skyburst'), pr_hymn: s('skyward', 'skyward'), pr_vampiric: s('bolt', 'gather'), pr_void: s('bigbolt'),
  // Magiker.
  m_fireball: s('bolt', 'gather'), m_frostbolt: s('staffbolt', 'gather'), m_missiles: s('beam', 'beam'), m_nova: s('staffslam'), m_blink: s('burst'), m_fire_blast: s('bolt'), m_explosion: s('burst'), m_polymorph: s('staffbolt', 'gather'), m_blizzard: s('skyward', 'skyward'), m_ice_barrier: s('burst'), m_mirror: s('burst'), m_ice_block: s('staffslam'), m_meteor: s('skyburst'), m_barrage: s('staffbolt'), m_arcane_power: s('bless'), m_pyroblast: s('bigbolt', 'skyward'), m_combustion: s('bless'), m_water_elemental: s('staffslam'), m_frozen_orb: s('bigbolt'),
  // Heksemester: a book in the left hand, so the staff does the pointing.
  wl_shadow_bolt: s('staffbolt', 'chant'), wl_corruption: s('staffbolt'), wl_imp: s('staffslam'), wl_immolate: s('staffbolt', 'chant'), wl_drain_life: s('staffbeam', 'staffbeam'), wl_life_tap: s('staffslam'), wl_fear: s('staffbolt', 'chant'), wl_voidwalker: s('staffslam'), wl_drain_soul: s('staffbeam', 'staffbeam'), wl_rain: s('staffsky', 'staffsky'), wl_soul_fire: s('staffbolt', 'chant'), wl_shield: s('staffslam'), wl_infernal: s('staffslam'), wl_unstable: s('staffbolt', 'chant'), wl_haunt: s('staffbolt', 'chant'), wl_felguard: s('staffslam'), wl_meta: s('staffslam'), wl_conflagrate: s('staffbolt'), wl_chaos_bolt: s('staffbolt', 'chant'),
};

const BY_STYLE: Record<Style, SpellMove> = {
  twohand: s('mortal'), onehand: s('overhead'), dual: s('cross'), ranged: s('quickshot'), caster: s('staffbolt', 'gather'), unarmed: s('hook'),
};
let turn = 0;
export function spellMove(id: string | undefined, style: Style): { go: MoveId; hold: MoveId | undefined } {
  const m = (id && SPELL_MOVES[id]) || BY_STYLE[style];
  const go = typeof m.go === 'string' ? m.go : m.go[turn++ % m.go.length]!;
  return { go, hold: m.hold ?? BY_STYLE[style].hold };
}
