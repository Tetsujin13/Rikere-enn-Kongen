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
