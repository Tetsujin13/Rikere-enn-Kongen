// The game's own cast: three factions, each with its own bodies, gear and
// names. A mob is a look on top of one of the fighting styles in content.ts,
// so new faces never change how a raid is simulated.

import type { MonsterId } from './types';
import type { TilesetId } from './dungeon/tilesets';

export interface MobDef {
  name: string;
  /** What it does, in one line, for the builder. */
  blurb: string;
  /** Fights like this. */
  type: MonsterId;
  faction: TilesetId;
  boss?: boolean;
}

export const MOBS = {
  // Klokkeordenen: monks who guard the sun bell.
  novise: { name: 'Klokkenovise', blurb: 'Rask og ivrig nærkjemper. Farlig i flokk.', type: 'snotling', faction: 'solkloster' },
  klostervakt: { name: 'Klostervakt', blurb: 'Skjold foran: angrip bakfra.', type: 'shield_guard', faction: 'solkloster' },
  lysskytter: { name: 'Lysskytter', blurb: 'Skyter piler på lang avstand.', type: 'skeleton_archer', faction: 'solkloster' },
  korleder: { name: 'Korleder', blurb: 'Synger liv i de andre. Ta henne først.', type: 'shaman', faction: 'solkloster' },
  fakkelmunk: { name: 'Fakkelmunk', blurb: 'Kaster ild dit du står.', type: 'fire_imp', faction: 'solkloster' },
  klokkeloefter: { name: 'Klokkeløfter', blurb: 'Kjempe med klokkehammer. Treg, men hard.', type: 'troll', faction: 'solkloster' },
  abbed: { name: 'Abbed Malmklang', blurb: 'Boss: skjelv, storm og hammerslag.', type: 'troll_chieftain', faction: 'solkloster', boss: true },
  // Gråhakkene: stout grey miners with a taste for powder.
  hakkefant: { name: 'Hakkefant', blurb: 'Liten gruvearbeider med hakke. Kommer i flokk.', type: 'snotling', faction: 'gruve' },
  gruvevakt: { name: 'Gruvevakt', blurb: 'Bærer en vogndør som skjold.', type: 'shield_guard', faction: 'gruve' },
  boltskytter: { name: 'Boltskytter', blurb: 'Armbrøst på lang avstand.', type: 'skeleton_archer', faction: 'gruve' },
  lampekone: { name: 'Lampekone', blurb: 'Lyset hennes leger de andre.', type: 'shaman', faction: 'gruve' },
  kruttkaster: { name: 'Kruttkaster', blurb: 'Kaster krutt med kort lunte.', type: 'fire_imp', faction: 'gruve' },
  sprengbille: { name: 'Sprengbille', blurb: 'Raskere enn deg. Eksploderer.', type: 'bomb_beetle', faction: 'gruve' },
  malmknuser: { name: 'Malmknuser', blurb: 'Stein på skuldrene og null tålmodighet.', type: 'troll', faction: 'gruve' },
  storformann: { name: 'Storformann Knusk', blurb: 'Boss: roper på arbeiderne sine.', type: 'snot_king', faction: 'gruve', boss: true },
  // De uhvilende: what the ash crypt would not keep.
  gravgast: { name: 'Gravgast', blurb: 'Krumbøyd og sulten. Kommer i flokk.', type: 'snotling', faction: 'krypt' },
  beinvakt: { name: 'Beinvakt', blurb: 'Skjelett med tårnskjold.', type: 'shield_guard', faction: 'krypt' },
  beinskytter: { name: 'Beinskytter', blurb: 'Skjelett med bue.', type: 'skeleton_archer', faction: 'krypt' },
  likprest: { name: 'Likprest', blurb: 'Lapper sammen de døde.', type: 'shaman', faction: 'krypt' },
  askeaand: { name: 'Askeånd', blurb: 'Svever og kaster kald ild.', type: 'fire_imp', faction: 'krypt' },
  likkoloss: { name: 'Likkoloss', blurb: 'Sydd sammen av flere. Slår deg overende.', type: 'troll', faction: 'krypt' },
  askedronning: { name: 'Askedronningen', blurb: 'Boss: ildregn, og borte når du kommer nær.', type: 'fire_witch', faction: 'krypt', boss: true },
  // Soppfolket: soft, round and not at all harmless.
  sporling: { name: 'Sporling', blurb: 'Liten sopp med stor klubbe. Kommer i flokk.', type: 'snotling', faction: 'grotte' },
  skallvakt: { name: 'Skallvakt', blurb: 'Bærer huset sitt på ryggen og skjoldet foran.', type: 'shield_guard', faction: 'grotte' },
  dryppskytter: { name: 'Dryppskytter', blurb: 'Gekko med bue. Sitter høyt, sikter lavt.', type: 'skeleton_archer', faction: 'grotte' },
  sporeprest: { name: 'Sporeprest', blurb: 'Puster ut sporer som leger de andre.', type: 'shaman', faction: 'grotte' },
  lysmanet: { name: 'Lysmanet', blurb: 'Svever og kaster kaldt lys.', type: 'fire_imp', faction: 'grotte' },
  grottetroll: { name: 'Grottetroll', blurb: 'Sopp på skuldrene, kampestein i neven.', type: 'troll', faction: 'grotte' },
  modermorkel: { name: 'Moder Morkel', blurb: 'Boss: roper på barna sine. Hun har mange.', type: 'snot_king', faction: 'grotte', boss: true },
  // De grønne: the wood itself, and those it likes better than you.
  barkling: { name: 'Barkling', blurb: 'Kvist med humør. Kommer i flokk.', type: 'snotling', faction: 'skog' },
  eikevakt: { name: 'Eikevakt', blurb: 'Levende eik med skjold av kjerneved.', type: 'shield_guard', faction: 'skog' },
  tornskytter: { name: 'Tornskytter', blurb: 'Skyter torner fra buskene.', type: 'skeleton_archer', faction: 'skog' },
  hjorteseer: { name: 'Hjorteseer', blurb: 'Kaller på skogen, og skogen leger.', type: 'shaman', faction: 'skog' },
  vettelys: { name: 'Vettelys', blurb: 'Lokker deg vill. Kaster grønn ild.', type: 'fire_imp', faction: 'skog' },
  villsvin: { name: 'Raggalt', blurb: 'Villsvin på to bein, med tømmerstokk.', type: 'troll', faction: 'skog' },
  rotkongen: { name: 'Rotkongen', blurb: 'Boss: røttene hans er overalt.', type: 'troll_chieftain', faction: 'skog', boss: true },
  // Solkongens hoff: court protocol, still in force.
  sandrotte: { name: 'Sandrotte', blurb: 'Rask gravrøver med krum kniv.', type: 'snotling', faction: 'pyramide' },
  gravsoldat: { name: 'Gravsoldat', blurb: 'Pakket inn for lenge siden. Skjold foran.', type: 'shield_guard', faction: 'pyramide' },
  sjakalskytter: { name: 'Sjakalskytter', blurb: 'Bommer sjelden, og aldri på gull.', type: 'skeleton_archer', faction: 'pyramide' },
  balsamerer: { name: 'Hoffbalsamerer', blurb: 'Setter de andre sammen igjen.', type: 'shaman', faction: 'pyramide' },
  sandaand: { name: 'Sandånd', blurb: 'En virvel med ansikt. Kaster glødende sand.', type: 'fire_imp', faction: 'pyramide' },
  skarabe: { name: 'Gullskarabé', blurb: 'Raskere enn deg. Eksploderer i gullstøv.', type: 'bomb_beetle', faction: 'pyramide' },
  steinvokter: { name: 'Steinvokter', blurb: 'Hugget for å stå vakt. Lei av å stå.', type: 'troll', faction: 'pyramide' },
  solfarao: { name: 'Farao Nesten-Evig', blurb: 'Boss: solregn, og borte når du kommer nær.', type: 'fire_witch', faction: 'pyramide', boss: true },
  // Det druknede hoffet.
  dypling: { name: 'Dypling', blurb: 'Fiskefolk med treforker. Kommer i stim.', type: 'snotling', faction: 'hav' },
  krabbevakt: { name: 'Krabbevakt', blurb: 'Skjell foran, klo bak. Gå rundt.', type: 'shield_guard', faction: 'hav' },
  harpunist: { name: 'Harpunist', blurb: 'Harpun på lang avstand.', type: 'skeleton_archer', faction: 'hav' },
  perleprest: { name: 'Perleprest', blurb: 'Perlene hennes leger de andre.', type: 'shaman', faction: 'hav' },
  manetaand: { name: 'Brannmanet', blurb: 'Svever. Brenner. Ikke klapp den.', type: 'fire_imp', faction: 'hav' },
  dyphavsbrute: { name: 'Dyphavsbrute', blurb: 'Har lampe foran og anker i neven.', type: 'troll', faction: 'hav' },
  tidedronning: { name: 'Tidevannsdronning Maren', blurb: 'Boss: kokende regn, og borte med strømmen.', type: 'fire_witch', faction: 'hav', boss: true },
  // Frostfolket.
  rimnisse: { name: 'Rimnisse', blurb: 'Sur nisse med istapp. Har ikke fått grøt.', type: 'snotling', faction: 'isen' },
  isvakt: { name: 'Isvakt', blurb: 'Skjold av is, humør av is.', type: 'shield_guard', faction: 'isen' },
  snoskytter: { name: 'Snøskytter', blurb: 'Frosne piler på lang avstand.', type: 'skeleton_archer', faction: 'isen' },
  runemor: { name: 'Runemor', blurb: 'Synger runer som leger.', type: 'shaman', faction: 'isen' },
  frostaand: { name: 'Frostånd', blurb: 'Svever og kaster rim.', type: 'fire_imp', faction: 'isen' },
  yeti: { name: 'Snømann, ekte', blurb: 'Stor, hvit og ikke laget av barn.', type: 'troll', faction: 'isen' },
  jotunkong: { name: 'Jotunkong Hrim', blurb: 'Boss: skjelv, storm og øksehogg.', type: 'troll_chieftain', faction: 'isen', boss: true },
  // Smiefolket.
  gloding: { name: 'Gløding', blurb: 'Liten, varm og ivrig. Kommer i flokk.', type: 'snotling', faction: 'slagg' },
  slaggvakt: { name: 'Slaggvakt', blurb: 'Støpt rustning og tårnskjold.', type: 'shield_guard', faction: 'slagg' },
  glorskytter: { name: 'Glørskytter', blurb: 'Piler rett fra essa.', type: 'skeleton_archer', faction: 'slagg' },
  smiprest: { name: 'Smiprest', blurb: 'Lapper de andre med varme naglehoder.', type: 'shaman', faction: 'slagg' },
  flammeaand: { name: 'Flammeånd', blurb: 'Svever og kaster det den er laget av.', type: 'fire_imp', faction: 'slagg' },
  globille: { name: 'Globille', blurb: 'Raskere enn deg. Eksploderer.', type: 'bomb_beetle', faction: 'slagg' },
  magmagolem: { name: 'Magmagolem', blurb: 'Stein utenpå, lava inni.', type: 'troll', faction: 'slagg' },
  smimester: { name: 'Smimester Brannkjeft', blurb: 'Boss: roper på svennene sine.', type: 'snot_king', faction: 'slagg', boss: true },
} as const satisfies Record<string, MobDef>;

export type MobId = keyof typeof MOBS;
export const MOB_IDS = Object.keys(MOBS) as MobId[];
export const isMobId = (v: unknown): v is MobId => typeof v === 'string' && v in MOBS;
/** Everyone in the catalogue, with the optional fields readable. */
export const mobDef = (id: MobId): MobDef => MOBS[id];

/** What a monster is called: its own name if it has one. */
export function monsterName(m: { type: MonsterId; skin?: MobId; elite?: boolean }, plain: Record<MonsterId, { name: string }>, elite = 'Mektig'): string {
  const name = m.skin ? MOBS[m.skin].name : plain[m.type].name;
  return m.elite ? `${elite} ${name.toLowerCase()}` : name;
}
