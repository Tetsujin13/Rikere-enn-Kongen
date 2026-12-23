// The building sets: what a dungeon is made of. How each looks is drawn by
// src/game/world/; here is only what both the simulation and the builder need.

export const TILESET_IDS = ['solkloster', 'gruve', 'krypt', 'grotte', 'skog', 'pyramide', 'hav', 'isen', 'slagg'] as const;
export type TilesetId = (typeof TILESET_IDS)[number];

export const TILESETS: Record<TilesetId, { name: string; blurb: string }> = {
  solkloster: { name: 'Solklosteret', blurb: 'Lys kalkstein, steinhvelv, glassvinduer og blå faner.' },
  gruve: { name: 'Gråhakkgruva', blurb: 'Fjellvegger, tømmer, skinner og blå krystaller.' },
  krypt: { name: 'Askekrypten', blurb: 'Mørk stein, gravnisjer og grønne flammer.' },
  grotte: { name: 'Lysgrotta', blurb: 'Dyp grotte med lysende sopp, tjern og dryppstein.' },
  skog: { name: 'Tåkeskogen', blurb: 'Ute under åpen himmel: gress, gamle trær og mosegrodde klipper.' },
  pyramide: { name: 'Solkongens pyramide', blurb: 'Sandstein, malte søyler, gull og sand som siver inn.' },
  hav: { name: 'Det druknede palasset', blurb: 'På havets bunn: mosaikk, koraller og lys ovenfra.' },
  isen: { name: 'Frostborgen', blurb: 'Is og snø under nordlyset.' },
  slagg: { name: 'Slaggsmia', blurb: 'Basalt, jern og elver av lava.' },
};

/** Ready room sizes. Every room can be stretched afterwards. */
export interface PieceDef {
  name: string;
  w: number;
  h: number;
  /** Ceiling height in metres. */
  ceiling: number;
  /** Two rows of pillars along the long side. */
  pillars?: boolean;
  /** Climbs this many metres from one end to the other; everything beyond it is lifted. */
  rise?: number;
  steps?: boolean;
}

export const PIECES = {
  gang: { name: 'Gang', w: 8, h: 16, ceiling: 6 },
  forrom: { name: 'Forrom', w: 16, h: 14, ceiling: 7 },
  kammer: { name: 'Kammer', w: 26, h: 26, ceiling: 9 },
  trapp: { name: 'Trapp', w: 8, h: 12, ceiling: 7, rise: 5, steps: true },
  bakke: { name: 'Bakke', w: 12, h: 20, ceiling: 8, rise: 5 },
  soylesal: { name: 'Søylesal', w: 40, h: 46, ceiling: 13, pillars: true },
  storsal: { name: 'Storsal', w: 46, h: 66, ceiling: 15, pillars: true },
  bossrom: { name: 'Bossrom', w: 48, h: 48, ceiling: 16 },
  skattkammer: { name: 'Skattkammer', w: 16, h: 10, ceiling: 7 },
} as const satisfies Record<string, PieceDef>;
export type PieceId = keyof typeof PIECES;
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];

/** Decoration the builder can place; each set has its own version. `solid` things block the way. */
export const DECOR = {
  tre: { name: 'Tre', solid: true },
  busk: { name: 'Busk', solid: false },
  stein: { name: 'Stein', solid: true },
  ruin: { name: 'Ruin', solid: true },
  statue: { name: 'Statue', solid: true },
  merke: { name: 'Kjennemerke', solid: true },
  merke2: { name: 'Kjennemerke 2', solid: true },
  fakkel: { name: 'Bål', solid: true },
  lykt: { name: 'Lys', solid: true },
  krystall: { name: 'Krystall', solid: true },
  kasser: { name: 'Kasser', solid: true },
  toenner: { name: 'Tønner', solid: true },
  krukke: { name: 'Krukker', solid: true },
  vaapen: { name: 'Våpenstativ', solid: true },
  benk: { name: 'Benk', solid: true },
  bord: { name: 'Bord', solid: true },
  kiste: { name: 'Grav', solid: true },
  bein: { name: 'Knokler', solid: false },
  teppe: { name: 'Teppe', solid: false },
  bod: { name: 'Markedsbod', solid: true },
  esse: { name: 'Esse og ambolt', solid: true },
} as const satisfies Record<string, { name: string; solid: boolean }>;
export type DecorId = keyof typeof DECOR;
export const DECOR_IDS = Object.keys(DECOR) as DecorId[];
