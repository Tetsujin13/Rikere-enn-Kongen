// Forge trees: one per weapon type (ten, one per class) and one for shields.
// Like a WoW talent tree laid on its side: three basic variants on top,
// arrows down to stronger versions. Tier 1 is smithed from scratch (the
// first of them is the free starter), every tier below from a weapon above.
// Tiers 3–5 mostly need a plan; one tier-3 weapon per tree doesn't.
//
// Some ids are kept from the first forge (M8) so weapons people own still work.

import type { ClassId } from '../types';
import type { StatKey } from './stats';
import type { WeaponNode } from './weapons';

/** Gold to forge, by tier. */
export const TIER_GOLD: Record<number, number> = { 1: 60, 2: 350, 3: 1500, 4: 5000, 5: 15000 };

type Row = [
  id: string,
  name: string,
  tier: 1 | 2 | 3 | 4 | 5,
  col: number,
  from: string[],
  materials: Record<string, number>,
  teaches: string[],
  stats: Partial<Record<StatKey, number>>,
  description: string,
  plan?: boolean,
];

function forgeTree(kind: 'weapon' | 'shield', classId: ClassId | undefined, rows: Row[]): WeaponNode[] {
  return rows.map(([id, name, tier, col, from, materials, teaches, stats, description, plan], i) => ({
    id,
    kind,
    ...(classId ? { classId } : {}),
    name,
    tier,
    col,
    from,
    materials,
    // The first row is the free starter.
    gold: i === 0 && kind === 'weapon' ? 0 : TIER_GOLD[tier]!,
    plan: plan ?? tier >= 3,
    teaches,
    stats,
    description,
  })) as WeaponNode[];
}

// Material shorthands per tier (each tree adds its own flavour).
const c = (a: string, b = 'scrap', k = 3) => ({ [a]: k, [b]: 2 });
const u = (common: string, uncommon: string) => ({ [common]: 4, [uncommon]: 3 });
const r = (uncommon: string, extra: Record<string, number> = {}) => ({ [uncommon]: 4, crystal: 1, ...extra });
const e = (epic: string) => ({ crystal: 3, [epic]: 1 });
const l = (a: string, b: string) => ({ [a]: 2, [b]: 1, kings_gold: 1 });

export const FORGE_TREES: Record<string, WeaponNode[]> = {
  // --------------------------------------------------------------- Kriger: sverd
  sword: forgeTree('weapon', 'warrior', [
    ['w_sword', 'Treningssverd', 1, 1, [], {}, ['sharp_edges'], { str: 3, sta: 1 }, 'Litt sløvt, men sverd er sverd.'],
    ['sw_short', 'Kortsverd', 1, 2, [], c('bone'), ['quick_hands'], { str: 2, attackSpeed: 2 }, 'Kort og kjapt. Passer i en trang korridor.'],
    ['sw_broad', 'Bredsverd', 1, 3, [], c('scrap', 'snot'), ['brute'], { str: 3, damage: 1 }, 'Bredt nok til å servere kake på.'],
    ['k_iron', 'Jernsverd', 2, 1, ['w_sword'], u('scrap', 'hair'), ['sharp_edges'], { str: 3, sta: 2, crit: 1 }, 'Ærlig jern. Biter godt.'],
    ['sw_sabre', 'Sabel', 2, 2, ['sw_short'], u('bone', 'hair'), ['quick_hands'], { str: 2, attackSpeed: 2, crit: 1 }, 'Krum og elegant. Svinger seg nesten selv.'],
    ['sw_claymore', 'Tohåndssverd', 2, 3, ['sw_broad'], u('scrap', 'hair'), ['brute'], { str: 4, damage: 2 }, 'Så tungt at du må gå på treningsstudio for å løfte det.'],
    ['k_flame', 'Flammeegg', 3, 1, ['k_iron', 'sw_claymore'], r('ember'), ['sharp_edges', 'lifesteal'], { str: 3, damage: 2, crit: 1 }, 'Eggen gløder. Grillmat på kjøpet.'],
    ['k_swift', 'Snartsverd', 3, 2, ['sw_sabre', 'k_iron'], r('hair'), ['quick_hands', 'light_feet'], { str: 2, attackSpeed: 3, speed: 1 }, 'Lett som en fjær, rask som en vits.', false],
    ['k_guard', 'Vokterens sverd', 3, 3, ['sw_claymore'], r('hair', { scrap: 4 }), ['thick_skin'], { str: 3, sta: 3, armor: 1 }, 'Laget for den som står igjen sist.'],
    ['k_dragon', 'Dragetann', 4, 1, ['k_flame', 'k_swift'], e('crown_shard'), ['sharp_edges', 'lifesteal'], { str: 4, damage: 2, crit: 2 }, 'Laget av en ekte dragetann. Dragen vil ha den tilbake.'],
    ['k_bulwark', 'Bastionen', 4, 3, ['k_guard', 'k_flame'], e('crown_shard'), ['thick_skin', 'brute'], { str: 4, sta: 3, armor: 2 }, 'Halvt sverd, halvt festningsmur.'],
    ['k_kings', 'Kongens Glemte Sverd', 5, 2, ['k_dragon', 'k_bulwark'], l('crown_shard', 'ash_heart'), ['sharp_edges', 'brute'], { str: 5, damage: 3, crit: 2, sta: 2 }, 'Kongen la det fra seg i 1347 og har lett siden.'],
  ]),
  // --------------------------------------------------------------- Paladin: hammer
  hammer: forgeTree('weapon', 'paladin', [
    ['w_hammer', 'Treningshammer', 1, 1, [], {}, ['thick_skin'], { str: 3, sta: 1 }, 'Laget for å slå inn spiker. Og troll.'],
    ['ha_mace', 'Morgenstjerne', 1, 2, [], c('scrap', 'bone'), ['sharp_edges'], { str: 2, crit: 2 }, 'Pigger på alle kanter. God morgen!'],
    ['ha_maul', 'Slegge', 1, 3, [], c('scrap', 'snot'), ['brute'], { str: 3, damage: 1 }, 'Stor, tung og overbevisende.'],
    ['ha_war', 'Stridshammer', 2, 1, ['w_hammer'], u('scrap', 'hair'), ['thick_skin'], { str: 3, sta: 2, spellPower: 1 }, 'En hammer med meninger.'],
    ['ha_flanged', 'Flensklubbe', 2, 2, ['ha_mace'], u('bone', 'hair'), ['sharp_edges'], { str: 2, crit: 2, attackSpeed: 1 }, 'Flensene gjør hvert slag litt verre.'],
    ['ha_great', 'Storslegge', 2, 3, ['ha_maul'], u('scrap', 'hair'), ['brute'], { str: 4, damage: 2 }, 'Krever to hender og et sterkt ryggsøyle.'],
    ['ha_holy', 'Hellig hammer', 3, 1, ['ha_war', 'ha_flanged'], r('herb'), ['thick_skin', 'potion_master'], { str: 3, spellPower: 2, sta: 2 }, 'Synger en liten hymne hver gang den treffer.'],
    ['ha_judge', 'Dommerens klubbe', 3, 2, ['ha_flanged'], r('hair'), ['sharp_edges', 'quick_hands'], { str: 3, crit: 2, attackSpeed: 1 }, 'Saken er avgjort. Bank bank.', false],
    ['ha_quake', 'Skjelvhammer', 3, 3, ['ha_great', 'ha_war'], r('powder'), ['brute'], { str: 4, damage: 2, sta: 1 }, 'Gulvet rister når du løfter den.'],
    ['ha_light', 'Lysbringer', 4, 1, ['ha_holy', 'ha_judge'], e('crown_shard'), ['thick_skin', 'potion_master'], { str: 4, spellPower: 3, crit: 1 }, 'Lyser så sterkt at monstrene tar på seg solbriller.'],
    ['ha_titan', 'Titanhammer', 4, 3, ['ha_quake', 'ha_holy'], e('crown_shard'), ['brute', 'thick_skin'], { str: 5, damage: 2, sta: 2 }, 'Laget av en kjempe som ville ha noe mindre.'],
    ['ha_kings', 'Kongens Rettferdighet', 5, 2, ['ha_light', 'ha_titan'], l('crown_shard', 'slime_core'), ['thick_skin', 'sharp_edges'], { str: 5, spellPower: 3, damage: 2, sta: 2 }, 'Kongen brukte den til å åpne syltetøyglass.'],
  ]),
  // --------------------------------------------------------------- Dødsridder: runeblad
  runeblade: forgeTree('weapon', 'deathknight', [
    ['w_runeblade', 'Rustent runeblad', 1, 1, [], {}, ['lifesteal'], { str: 3, sta: 1 }, 'Runene glør svakt. Det hvisker om lekser.'],
    ['rb_bone', 'Beinblad', 1, 2, [], c('bone'), ['sharp_edges'], { str: 2, crit: 2 }, 'Laget av bein. Ikke spør hvem sine.'],
    ['rb_frost', 'Rimblad', 1, 3, [], c('scrap', 'snot'), ['thick_skin'], { str: 3, sta: 1 }, 'Alltid kaldt. Fint om sommeren.'],
    ['rb_iron', 'Runejern', 2, 1, ['w_runeblade'], u('scrap', 'hair'), ['lifesteal'], { str: 3, sta: 2, lifesteal: 1 }, 'Runene er blitt tydeligere, og frekkere.'],
    ['rb_grave', 'Gravblad', 2, 2, ['rb_bone'], u('bone', 'herb'), ['sharp_edges'], { str: 3, crit: 2 }, 'Funnet på en kirkegård. Lånt, sier vi.'],
    ['rb_ice', 'Isegg', 2, 3, ['rb_frost'], u('scrap', 'hair'), ['thick_skin'], { str: 3, sta: 2, armor: 1 }, 'Eggen er is. Ikke slikk på den.'],
    ['rb_blood', 'Blodrune', 3, 1, ['rb_iron', 'rb_grave'], r('herb'), ['lifesteal', 'thick_skin'], { str: 3, lifesteal: 2, sta: 2 }, 'Tørster. Alltid.'],
    ['rb_plague', 'Pestblad', 3, 2, ['rb_grave'], r('herb'), ['sharp_edges', 'quick_hands'], { str: 3, crit: 2, spellPower: 1 }, 'Lukter som en gammel gymbag.', false],
    ['rb_glacier', 'Breblad', 3, 3, ['rb_ice', 'rb_iron'], r('hair'), ['thick_skin'], { str: 4, sta: 2, armor: 1 }, 'Tungt som en isbre, og like sakte å smelte.'],
    ['rb_soul', 'Sjelehøster', 4, 1, ['rb_blood', 'rb_plague'], e('slime_core'), ['lifesteal', 'sharp_edges'], { str: 4, lifesteal: 2, crit: 2 }, 'Samler sjeler. Har en egen hylle for dem.'],
    ['rb_winter', 'Vinterens bitt', 4, 3, ['rb_glacier', 'rb_blood'], e('crown_shard'), ['thick_skin', 'brute'], { str: 5, damage: 2, sta: 2 }, 'Når det biter, blir det vinter.'],
    ['rb_kings', 'Kongens Siste Ord', 5, 2, ['rb_soul', 'rb_winter'], l('slime_core', 'crown_shard'), ['lifesteal', 'brute'], { str: 5, damage: 3, lifesteal: 2, sta: 2 }, 'Kongens siste ord var visstnok «Hvem tok sverdet mitt?».'],
  ]),
  // --------------------------------------------------------------- Sjaman: øks
  axe: forgeTree('weapon', 'shaman', [
    ['w_axe', 'Vedøks', 1, 1, [], {}, ['brute'], { int: 2, str: 1, sta: 1 }, 'Har hogget mer ved enn troll. Så langt.'],
    ['ax_hand', 'Håndøks', 1, 2, [], c('bone'), ['quick_hands'], { int: 2, attackSpeed: 2 }, 'Liten, lett og lett å kaste bort.'],
    ['ax_bearded', 'Skjeggøks', 1, 3, [], c('scrap', 'hair', 2), ['thick_skin'], { int: 2, sta: 2 }, 'Har mer skjegg enn eieren.'],
    ['b_war', 'Stridsøks', 2, 1, ['w_axe'], u('scrap', 'herb'), ['brute'], { int: 3, spellPower: 1, sta: 1 }, 'Laget for strid, brukt til alt.'],
    ['ax_storm', 'Stormøks', 2, 2, ['ax_hand'], u('bone', 'herb'), ['quick_hands'], { int: 3, attackSpeed: 1, crit: 1 }, 'Det knitrer når du svinger den.'],
    ['ax_bone', 'Beinøks', 2, 3, ['ax_bearded'], u('bone', 'hair'), ['thick_skin'], { int: 2, sta: 3, armor: 1 }, 'Skaftet er et lårbein. Trollet trengte det ikke lenger.'],
    ['b_skull', 'Hodeskalleknuser', 3, 1, ['b_war', 'ax_bone'], r('hair'), ['brute', 'thick_skin'], { int: 3, damage: 2, sta: 2 }, 'Navnet sier det meste.'],
    ['b_boom', 'Kruttøksa', 3, 2, ['ax_storm', 'b_war'], r('powder'), ['quick_hands', 'sharp_edges'], { int: 3, crit: 2, spellPower: 1 }, 'Smeller litt hver gang. Hold for ørene.', false],
    ['b_hide', 'Bjørneøksa', 3, 3, ['ax_bone'], r('hair', { herb: 2 }), ['thick_skin', 'potion_master'], { int: 3, sta: 3, kraftRegen: 1 }, 'Varm og lodden. Sover gjerne om vinteren.'],
    ['b_quake', 'Fjellkløyver', 4, 1, ['b_skull', 'b_hide'], e('crown_shard'), ['brute', 'thick_skin'], { int: 4, damage: 2, sta: 2, spellPower: 1 }, 'Kløyver fjell. Og dører. Og middagsplaner.'],
    ['b_blaze', 'Brannøks', 4, 3, ['b_boom', 'b_skull'], e('ash_heart'), ['sharp_edges', 'kraft_well'], { int: 4, spellPower: 3, crit: 1 }, 'Alltid i brann, aldri brent opp.'],
    ['b_kings', 'Kongens Vedøks', 5, 2, ['b_quake', 'b_blaze'], l('ash_heart', 'crown_shard'), ['brute', 'kraft_well'], { int: 5, spellPower: 3, damage: 2, sta: 2 }, 'Kongen hogget aldri ved selv. Øksa er derfor som ny.'],
  ]),
  // --------------------------------------------------------------- Jeger: bue
  bow: forgeTree('weapon', 'hunter', [
    ['w_bow', 'Jaktbue', 1, 1, [], {}, ['light_feet'], { agi: 3, sta: 1 }, 'En helt vanlig bue. Med en helt vanlig streng.'],
    ['bo_short', 'Kortbue', 1, 2, [], c('bone'), ['quick_hands'], { agi: 2, attackSpeed: 2 }, 'Rask å spenne, lett å bære.'],
    ['bo_cross', 'Armbrøst', 1, 3, [], c('scrap', 'bone'), ['sharp_edges'], { agi: 3, damage: 1 }, 'Treg, men den som treffer, merker det.'],
    ['h_long', 'Langbue', 2, 1, ['w_bow'], u('bone', 'hair'), ['light_feet'], { agi: 3, crit: 1, sta: 1 }, 'Lang rekkevidde, lang ventetid i flykøen.'],
    ['bo_recurve', 'Krumbue', 2, 2, ['bo_short'], u('bone', 'herb'), ['quick_hands'], { agi: 3, attackSpeed: 2 }, 'Bøyd to ganger for ekstra fart.'],
    ['bo_heavy', 'Tung armbrøst', 2, 3, ['bo_cross'], u('scrap', 'powder'), ['sharp_edges'], { agi: 3, damage: 2 }, 'Må lades med fot og vilje.'],
    ['h_storm', 'Stormbue', 3, 1, ['h_long', 'bo_recurve'], r('ember'), ['light_feet', 'quick_hands'], { agi: 3, attackSpeed: 2, crit: 1 }, 'Pilene suser som vinden.'],
    ['h_venom', 'Klisterbue', 3, 2, ['bo_recurve'], r('snot'), ['quick_hands', 'gold_nose'], { agi: 3, crit: 2, goldFind: 1 }, 'Strengen er laget av snørr. Overraskende god.', false],
    ['h_eagle', 'Ørnebue', 3, 3, ['bo_heavy', 'h_long'], r('hair'), ['sharp_edges', 'light_feet'], { agi: 4, crit: 2 }, 'Ser alt, bommer på lite.'],
    ['h_thunder', 'Tordenbue', 4, 1, ['h_storm', 'h_eagle'], e('crown_shard'), ['quick_hands', 'sharp_edges'], { agi: 4, attackSpeed: 2, crit: 2 }, 'Hver pil kommer med lyden av torden.'],
    ['h_wild', 'Villmarksbue', 4, 3, ['h_venom', 'h_storm'], e('slime_core'), ['light_feet', 'lifesteal'], { agi: 4, crit: 2, lifesteal: 1 }, 'Villmarken lever i den. Noen ganger kvitrer den.'],
    ['h_kings', 'Kongens Jaktbue', 5, 2, ['h_thunder', 'h_wild'], l('crown_shard', 'slime_core'), ['sharp_edges', 'quick_hands'], { agi: 5, crit: 3, attackSpeed: 2, damage: 1 }, 'Kongen traff aldri noe med den, men du kommer til å gjøre det.'],
  ]),
  // --------------------------------------------------------------- Tyv: dolker
  daggers: forgeTree('weapon', 'rogue', [
    ['w_daggers', 'Smørkniver', 1, 1, [], {}, ['sharp_edges'], { agi: 3, sta: 1 }, 'Lånt fra kjøkkenet. Ingen har merket det ennå.'],
    ['dg_stiletto', 'Stiletter', 1, 2, [], c('bone'), ['quick_hands'], { agi: 2, attackSpeed: 2 }, 'Tynne og spisse som en sur kommentar.'],
    ['dg_kris', 'Bølgedolker', 1, 3, [], c('scrap', 'snot'), ['gold_nose'], { agi: 2, crit: 2 }, 'Bølgete blad. Ser kult ut, er kult.'],
    ['dg_steel', 'Ståldolker', 2, 1, ['w_daggers'], u('scrap', 'hair'), ['sharp_edges'], { agi: 3, crit: 1, sta: 1 }, 'Ekte stål. Kjøkkenet fikk smørknivene tilbake.'],
    ['dg_needle', 'Nålestikk', 2, 2, ['dg_stiletto'], u('bone', 'herb'), ['quick_hands'], { agi: 3, attackSpeed: 2 }, 'Stikker før noen rekker å si au.'],
    ['dg_serpent', 'Slangedolker', 2, 3, ['dg_kris'], u('snot', 'herb'), ['gold_nose'], { agi: 3, crit: 2, goldFind: 1 }, 'Hveser litt når de er sultne.'],
    ['dg_shadow', 'Skyggeklinger', 3, 1, ['dg_steel', 'dg_needle'], r('herb'), ['sharp_edges', 'light_feet'], { agi: 4, crit: 2 }, 'Kaster ingen skygge. Litt skummelt.'],
    ['dg_venom', 'Giftdolker', 3, 2, ['dg_serpent', 'dg_needle'], r('herb'), ['quick_hands', 'gold_nose'], { agi: 3, crit: 2, attackSpeed: 1 }, 'Grønne på bladet. Ikke bruk dem til smørbrød.', false],
    ['dg_twin', 'Tvillingtenner', 3, 3, ['dg_steel'], r('hair'), ['sharp_edges', 'brute'], { agi: 3, damage: 2, crit: 1 }, 'To dolker som krangler om hvem som er best.'],
    ['dg_night', 'Nattens klør', 4, 1, ['dg_shadow', 'dg_twin'], e('crown_shard'), ['sharp_edges', 'light_feet'], { agi: 4, crit: 3, damage: 1 }, 'Laget om natten, av noen som ikke fikk sove.'],
    ['dg_widow', 'Enkens kyss', 4, 3, ['dg_venom', 'dg_shadow'], e('slime_core'), ['quick_hands', 'lifesteal'], { agi: 4, attackSpeed: 2, lifesteal: 1 }, 'Et lite kyss. Et stort problem.'],
    ['dg_kings', 'Kongens Brevkniver', 5, 2, ['dg_night', 'dg_widow'], l('slime_core', 'crown_shard'), ['sharp_edges', 'gold_nose'], { agi: 5, crit: 3, attackSpeed: 2, goldFind: 1 }, 'Kongen brukte dem til å åpne regninger. Han åpnet aldri noen.'],
  ]),
  // --------------------------------------------------------------- Druide: naturstav
  nature: forgeTree('weapon', 'druid', [
    ['w_nature', 'Grenstav', 1, 1, [], {}, ['kraft_well'], { int: 3, sta: 1 }, 'Det vokser fortsatt blader på den.'],
    ['ns_root', 'Rotstav', 1, 2, [], c('herb', 'snot', 2), ['potion_master'], { int: 2, kraftRegen: 1, sta: 1 }, 'Prøver å slå rot hver gang du står stille.'],
    ['ns_antler', 'Gevirstav', 1, 3, [], c('bone'), ['sharp_edges'], { int: 2, agi: 1, crit: 1 }, 'En hjort har lånt den ut. Den vil ha den tilbake.'],
    ['ns_oak', 'Eikegren', 2, 1, ['w_nature'], u('herb', 'hair'), ['kraft_well'], { int: 3, spellPower: 1, sta: 1 }, 'Hard som eik, for det er eik.'],
    ['ns_vine', 'Slyngstav', 2, 2, ['ns_root'], u('herb', 'snot'), ['potion_master'], { int: 3, kraftRegen: 1, cooldown: 1 }, 'Slynger seg rundt hånden din. Koselig.'],
    ['ns_bone', 'Ville horn', 2, 3, ['ns_antler'], u('bone', 'hair'), ['sharp_edges'], { int: 2, agi: 2, crit: 1 }, 'For druider som liker å være katt.'],
    ['ns_moon', 'Månestav', 3, 1, ['ns_oak', 'ns_vine'], r('herb'), ['kraft_well', 'fast_learner'], { int: 4, spellPower: 2 }, 'Lyser svakt om natten. Perfekt nattlys.'],
    ['ns_thorn', 'Tornestav', 3, 2, ['ns_vine'], r('herb'), ['potion_master', 'thick_skin'], { int: 3, sta: 2, kraftRegen: 1 }, 'Stikker alle som tar i den, unntatt deg.', false],
    ['ns_claw', 'Klostav', 3, 3, ['ns_bone', 'ns_oak'], r('hair'), ['sharp_edges', 'quick_hands'], { int: 3, agi: 2, attackSpeed: 1 }, 'Kloa på toppen klorer for deg.'],
    ['ns_star', 'Stjernegren', 4, 1, ['ns_moon', 'ns_thorn'], e('ash_heart'), ['kraft_well', 'fast_learner'], { int: 4, spellPower: 3, crit: 1 }, 'En gren som har vokst helt opp til stjernene.'],
    ['ns_wild', 'Villmarkens hjerte', 4, 3, ['ns_claw', 'ns_moon'], e('slime_core'), ['sharp_edges', 'thick_skin'], { int: 4, agi: 2, sta: 2 }, 'Banker i takt med skogen.'],
    ['ns_kings', 'Verdenstreets gren', 5, 2, ['ns_star', 'ns_wild'], l('ash_heart', 'slime_core'), ['kraft_well', 'potion_master'], { int: 5, spellPower: 3, kraftRegen: 2, sta: 2 }, 'Kongen prøvde å bruke den som flaggstang. Den nektet.'],
  ]),
  // --------------------------------------------------------------- Prest: septer
  sceptre: forgeTree('weapon', 'priest', [
    ['w_sceptre', 'Lysesepter', 1, 1, [], {}, ['potion_master'], { int: 3, sta: 1 }, 'Lyser opp rommet og humøret.'],
    ['sc_bell', 'Klokkesepter', 1, 2, [], c('scrap', 'bone'), ['kraft_well'], { int: 2, kraftRegen: 1, sta: 1 }, 'Kimer når du går. Snik deg aldri med den.'],
    ['sc_skull', 'Hodeskallesepter', 1, 3, [], c('bone'), ['sharp_edges'], { int: 3, crit: 1 }, 'Hodeskallen smiler. Hele tiden.'],
    ['sc_silver', 'Sølvsepter', 2, 1, ['w_sceptre'], u('scrap', 'herb'), ['potion_master'], { int: 3, spellPower: 1, sta: 1 }, 'Pusset til det skinner. Hver dag.'],
    ['sc_chime', 'Kimesepter', 2, 2, ['sc_bell'], u('scrap', 'herb'), ['kraft_well'], { int: 3, kraftRegen: 1, cooldown: 1 }, 'Spiller en liten melodi når du helbreder.'],
    ['sc_bone', 'Beinsepter', 2, 3, ['sc_skull'], u('bone', 'hair'), ['sharp_edges'], { int: 3, crit: 2 }, 'For prester med en mørk side.'],
    ['sc_dawn', 'Morgengry', 3, 1, ['sc_silver', 'sc_chime'], r('herb'), ['potion_master', 'fast_learner'], { int: 4, spellPower: 2 }, 'Lyser som en soloppgang. Også klokka tre om natta.'],
    ['sc_hymn', 'Hymnesepter', 3, 2, ['sc_chime'], r('herb'), ['kraft_well', 'thick_skin'], { int: 3, kraftRegen: 2, sta: 1 }, 'Nynner salmer når du sover.', false],
    ['sc_void', 'Tomromssepter', 3, 3, ['sc_bone', 'sc_silver'], r('ember'), ['sharp_edges', 'lifesteal'], { int: 4, crit: 1, lifesteal: 1 }, 'Det er noe som ser tilbake når du ser inn i det.'],
    ['sc_halo', 'Glorie', 4, 1, ['sc_dawn', 'sc_hymn'], e('crown_shard'), ['potion_master', 'kraft_well'], { int: 4, spellPower: 3, kraftRegen: 1 }, 'Kommer med en liten glorie over hodet. Kun til pynt.'],
    ['sc_abyss', 'Avgrunnen', 4, 3, ['sc_void', 'sc_dawn'], e('ash_heart'), ['sharp_edges', 'lifesteal'], { int: 5, crit: 2, spellPower: 1 }, 'Septeret som stirrer tilbake.'],
    ['sc_kings', 'Kongens Velsignelse', 5, 2, ['sc_halo', 'sc_abyss'], l('crown_shard', 'ash_heart'), ['potion_master', 'fast_learner'], { int: 5, spellPower: 3, crit: 2, sta: 2 }, 'Kongen velsignet bare seg selv med den. Nå er det din tur.'],
  ]),
  // --------------------------------------------------------------- Magiker: tryllestav
  staff: forgeTree('weapon', 'mage', [
    ['w_staff', 'Bjørkestav', 1, 1, [], {}, ['kraft_well'], { int: 3, sta: 1 }, 'Bjørk. Klassisk, rimelig, brennbar.'],
    ['mg_wand', 'Tryllestav', 1, 2, [], c('bone'), ['quick_hands'], { int: 2, attackSpeed: 1, cooldown: 1 }, 'Kort og presis. Abrakadabra.'],
    ['mg_crystal', 'Krystallstav', 1, 3, [], c('scrap', 'snot'), ['fast_learner'], { int: 3, kraftMax: 2 }, 'Glitrer litt. Mest for show.'],
    ['m_oak', 'Eikestav', 2, 1, ['w_staff'], u('herb', 'hair'), ['kraft_well'], { int: 3, spellPower: 1, sta: 1 }, 'Solid eik. Brenner saktere.'],
    ['mg_arcane', 'Mystisk stav', 2, 2, ['mg_wand'], u('bone', 'herb'), ['quick_hands'], { int: 3, cooldown: 1, crit: 1 }, 'Lilla og mystisk. Litt for fornøyd med seg selv.'],
    ['mg_shard', 'Skårstav', 2, 3, ['mg_crystal'], u('scrap', 'hair'), ['fast_learner'], { int: 3, kraftMax: 3, kraftRegen: 1 }, 'Skår av krystall, satt sammen med lim og håp.'],
    ['m_ember', 'Glørstav', 3, 1, ['m_oak', 'mg_arcane'], r('ember'), ['kraft_well', 'sharp_edges'], { int: 4, spellPower: 2, crit: 1 }, 'Varmer hendene og brenner fiendene.'],
    ['m_star', 'Stjernestav', 3, 2, ['mg_arcane'], r('herb'), ['quick_hands', 'fast_learner'], { int: 3, cooldown: 2, crit: 1 }, 'Lyser som en stjerne. Små stjerner, men likevel.', false],
    ['m_frost', 'Isstav', 3, 3, ['mg_shard', 'm_oak'], r('hair'), ['thick_skin', 'kraft_well'], { int: 4, kraftMax: 3, sta: 1 }, 'Alltid kald. Ikke ta den med i senga.'],
    ['m_phoenix', 'Føniksstav', 4, 1, ['m_ember', 'm_star'], e('ash_heart'), ['kraft_well', 'sharp_edges'], { int: 4, spellPower: 3, crit: 2 }, 'Brenner opp og blir født på nytt. Hver tirsdag.'],
    ['m_glacier', 'Brestav', 4, 3, ['m_frost', 'm_star'], e('slime_core'), ['thick_skin', 'fast_learner'], { int: 5, kraftMax: 4, cooldown: 1 }, 'Tung som en isbre, klok som en isbjørn.'],
    ['m_kings', 'Kongens Tryllestav', 5, 2, ['m_phoenix', 'm_glacier'], l('ash_heart', 'slime_core'), ['kraft_well', 'quick_hands'], { int: 5, spellPower: 3, crit: 2, cooldown: 1 }, 'Kongen brukte den til å trylle frem kaker. Det var alt han kunne.'],
  ]),
  // --------------------------------------------------------------- Heksemester: svartebok
  grimoire: forgeTree('weapon', 'warlock', [
    ['w_grimoire', 'Støvete svartebok', 1, 1, [], {}, ['kraft_well'], { int: 3, sta: 1 }, 'Noen har skrevet «IKKE LES» på forsiden.'],
    ['gr_diary', 'Dagbok med lås', 1, 2, [], c('scrap', 'bone'), ['fast_learner'], { int: 2, kraftMax: 2, sta: 1 }, 'Kjære dagbok, i dag kalte jeg på en demon.'],
    ['gr_cookbook', 'Heksens kokebok', 1, 3, [], c('snot', 'herb', 2), ['potion_master'], { int: 3, kraftRegen: 1 }, 'Kapittel 1: Snørrsuppe.'],
    ['gr_leather', 'Skinninnbundet bok', 2, 1, ['w_grimoire'], u('hair', 'herb'), ['kraft_well'], { int: 3, spellPower: 1, sta: 1 }, 'Innbundet i noe som en gang var en trollsofa.'],
    ['gr_secret', 'Hemmelig dagbok', 2, 2, ['gr_diary'], u('bone', 'herb'), ['fast_learner'], { int: 3, crit: 1, kraftMax: 2 }, 'Låsen er brutt opp. Av deg.'],
    ['gr_brew', 'Brygghåndboka', 2, 3, ['gr_cookbook'], u('snot', 'herb'), ['potion_master'], { int: 3, kraftRegen: 1, lifesteal: 1 }, 'Oppskrifter på drikker du aldri bør drikke.'],
    ['gr_demon', 'Demonologi for nybegynnere', 3, 1, ['gr_leather', 'gr_secret'], r('ember'), ['kraft_well', 'fast_learner'], { int: 4, spellPower: 2 }, 'Kapittel 7: Hvordan få demonen til å gå hjem igjen.'],
    ['gr_curse', 'Forbannelsenes bok', 3, 2, ['gr_secret'], r('herb'), ['sharp_edges', 'lifesteal'], { int: 3, crit: 2, lifesteal: 1 }, 'Hver side er en ny forbannelse. Pluss et register.', false],
    ['gr_fire', 'Ildboka', 3, 3, ['gr_brew', 'gr_leather'], r('ember', { powder: 2 }), ['potion_master', 'sharp_edges'], { int: 4, crit: 1, spellPower: 1 }, 'Sidene er brannsikre. Leseren er det ikke.'],
    ['gr_necro', 'Nekronomikonet', 4, 1, ['gr_demon', 'gr_curse'], e('slime_core'), ['kraft_well', 'lifesteal'], { int: 5, spellPower: 2, lifesteal: 1 }, 'Den skumleste boka i biblioteket. Har purring fra 1600-tallet.'],
    ['gr_inferno', 'Infernoboka', 4, 3, ['gr_fire', 'gr_demon'], e('ash_heart'), ['sharp_edges', 'fast_learner'], { int: 4, spellPower: 3, crit: 2 }, 'Varm å holde. For varm.'],
    ['gr_kings', 'Kongens Glemte Regnskap', 5, 2, ['gr_necro', 'gr_inferno'], l('slime_core', 'ash_heart'), ['kraft_well', 'gold_nose'], { int: 5, spellPower: 3, crit: 2, goldFind: 1 }, 'Viser at Kongen skylder alle penger. Det forklarer mye.'],
  ]),
  // --------------------------------------------------------------- Skjold (kriger, paladin, sjaman)
  shield: forgeTree('shield', undefined, [
    ['sh_buckler', 'Buklerskjold', 1, 1, [], c('scrap', 'bone', 2), ['thick_skin'], { armor: 1, sta: 2 }, 'Lite og rundt. Bedre enn ingenting.'],
    ['sh_round', 'Rundskjold', 1, 2, [], c('scrap', 'hair', 2), ['light_feet'], { sta: 2, maxHp: 2 }, 'Klassisk vikingmodell. Hjelm med horn selges separat.'],
    ['sh_tower', 'Tårnskjold', 1, 3, [], c('scrap'), ['brute'], { armor: 2, sta: 1 }, 'Du kan gjemme deg bak det. Og ta en lur.'],
    ['sh_iron', 'Jernbukler', 2, 1, ['sh_buckler'], u('scrap', 'hair'), ['thick_skin'], { armor: 1, sta: 3 }, 'Fortsatt lite, men nå i jern.'],
    ['sh_oak', 'Eikeskjold', 2, 2, ['sh_round'], u('scrap', 'herb'), ['potion_master'], { sta: 3, maxHp: 3 }, 'Lukter skog. Monstrene blir litt forvirret.'],
    ['sh_wall', 'Murskjold', 2, 3, ['sh_tower'], u('scrap', 'hair'), ['brute'], { armor: 2, sta: 2 }, 'En liten bit av en bymur.'],
    ['sh_spiked', 'Piggskjold', 3, 1, ['sh_iron', 'sh_oak'], r('hair'), ['thick_skin', 'sharp_edges'], { armor: 2, sta: 2, damage: 1 }, 'Den beste klemmen du aldri vil ha.'],
    ['sh_ward', 'Vernskjold', 3, 2, ['sh_oak'], r('herb'), ['potion_master', 'thick_skin'], { sta: 3, maxHp: 4, armor: 1 }, 'Runene på det sier «nei takk».', false],
    ['sh_bastion', 'Bastionskjold', 3, 3, ['sh_wall', 'sh_oak'], r('hair', { scrap: 4 }), ['brute', 'thick_skin'], { armor: 3, sta: 2 }, 'Tungt som en dør, men en veldig god dør.'],
    ['sh_dragon', 'Drageskjell', 4, 1, ['sh_spiked', 'sh_ward'], e('crown_shard'), ['thick_skin', 'lifesteal'], { armor: 2, sta: 3, maxHp: 4 }, 'En ekte drageskjell. Dragen fikk et plaster.'],
    ['sh_aegis', 'Aegis', 4, 3, ['sh_bastion', 'sh_ward'], e('slime_core'), ['brute', 'potion_master'], { armor: 3, sta: 3 }, 'Gudenes skjold. Eller i hvert fall en god kopi.'],
    ['sh_kings', 'Kongens Grytelokk', 5, 2, ['sh_dragon', 'sh_aegis'], l('crown_shard', 'slime_core'), ['thick_skin', 'brute'], { armor: 4, sta: 4, maxHp: 4 }, 'Det er egentlig et grytelokk. Det beste grytelokket i riket.'],
  ]),
};

/** Which tree each class forges in. */
export const CLASS_FORGE_TREE: Record<ClassId, string> = {
  warrior: 'sword',
  paladin: 'hammer',
  deathknight: 'runeblade',
  shaman: 'axe',
  hunter: 'bow',
  rogue: 'daggers',
  druid: 'nature',
  priest: 'sceptre',
  mage: 'staff',
  warlock: 'grimoire',
};

export const FORGE_TREE_NAMES: Record<string, string> = {
  sword: 'Sverd',
  hammer: 'Hammer',
  runeblade: 'Runeblad',
  axe: 'Øks',
  bow: 'Bue',
  daggers: 'Dolker',
  nature: 'Naturstav',
  sceptre: 'Septer',
  staff: 'Tryllestav',
  grimoire: 'Svartebok',
  shield: 'Skjold',
};

/** Old node ids (first forge) that no longer exist, and what they became. */
export const LEGACY_NODES: Record<string, string> = {};
