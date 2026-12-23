// Your own castle between raids: a courtyard under the open sky, a market
// street, a builders' yard, the great hall with the treasure, and the gate you
// ride out through. You walk about in it with your own hero.

import type { Dungeon, DungeonDecor, DungeonRoom } from './dungeon';
import type { Rotation } from '../types';
import type { DecorId } from './tilesets';

let n = 0;
const at = (piece: DecorId, x: number, y: number, rotation: Rotation = 0): DungeonDecor => ({ id: `b${n++}`, piece, x, y, rotation });
const room = (id: string, x: number, y: number, w: number, h: number, ceiling: number, open: boolean, form: DungeonRoom['form'] = 'rekt', kind: DungeonRoom['kind'] = 'kammer'): DungeonRoom => ({ id, kind, x, y, w, h, ceiling, pillars: false, form, ...(open ? { open } : {}) });

/** Where the hero stands when you open a page: room for the camera to the south. */
export const HUB_STAGE = { x: 80.5, y: 85.5 };

export type HubPage = 'raid' | 'hero' | 'town' | 'build' | 'quests' | 'friends';
export interface HubPlace {
  id: 'smed' | 'kjopmann' | 'gruvesjef' | 'byggmester' | 'vaapenmester' | 'skriver' | 'herold' | 'port';
  name: string;
  /** What you do there. */
  does: string;
  x: number;
  y: number;
  /** Which way they look (0 = south, counted towards the east), in radians. */
  yaw: number;
  page: HubPage;
  tab?: string;
  /** Something they say as you come up. */
  lines: readonly string[];
}
export const HUB_PLACES: readonly HubPlace[] = [
  { id: 'port', name: 'Porten', does: 'Dra på raid', x: 75, y: 107, yaw: Math.PI, page: 'raid', lines: ['Hulene venter.'] },
  { id: 'smed', name: 'Smeden', does: 'Smi våpen og rustning', x: 108.72, y: 69.42, yaw: 0, page: 'town', tab: 'smithy', lines: ['Jeg er Smeden. Jeg smir ting.', 'Har du skrap? Jeg har ild.', 'Ikke rør den. Den er varm.'] },
  { id: 'kjopmann', name: 'Kjøpmannen', does: 'Kjøp og selg', x: 119, y: 74, yaw: -0.3, page: 'town', tab: 'shop', lines: ['Sjeldne varer til sjeldne priser!', 'Ingen pruting. Jeg teller penger.', 'Den der? Helt ekte. Nesten.'] },
  { id: 'gruvesjef', name: 'Gruvesjefen', does: 'Hent gull fra gruva', x: 25.5, y: 73.6, yaw: -1.25, page: 'town', tab: 'mine', lines: ['Gullet graver seg ikke opp selv. Jo, det gjør det faktisk.', 'Pass hodet. Mitt er vant til det.'] },
  { id: 'byggmester', name: 'Byggmesteren', does: 'Bygg din egen dungeon', x: 40, y: 72, yaw: 0, page: 'build', lines: ['En felle til? Det er alltid plass til en felle til.', 'Jeg har tegnet den i tre utgaver.'] },
  { id: 'vaapenmester', name: 'Våpenmesteren', does: 'Utstyr, talenter og evner', x: 63, y: 71, yaw: 0.6, page: 'hero', lines: ['Rull først. Slå etterpå.', 'Hold pusten til du trenger den.'] },
  { id: 'skriver', name: 'Skriveren', does: 'Oppdrag', x: 88, y: 71, yaw: -0.6, page: 'quests', lines: ['Jeg har skrevet ned alt du har lovet.', 'Tre oppdrag til, så får du belønning.'] },
  { id: 'herold', name: 'Herolden', does: 'Venner og toppliste', x: 88, y: 92, yaw: Math.PI + 0.7, page: 'friends', lines: ['Hør! Hør! Noen er rikere enn deg!', 'Jeg roper bare ut gode nyheter. Det har vært stille.'] },
];

export const HUB: Dungeon = {
  schema: 1,
  id: 'borg',
  name: 'Borgen din',
  tileset: 'solkloster',
  level: 1,
  timeLimit: 600,
  rooms: [
    room('gaard', 55, 63, 41, 36, 8, true, 'aatte'),
    room('gate', 96, 77, 6, 9, 8, true, 'rekt', 'gang'),
    room('marked', 102, 65, 28, 31, 8, true, 'rekt'),
    room('smau', 49, 77, 6, 9, 8, true, 'rekt', 'gang'),
    room('verksted', 21, 66, 28, 28, 8, true, 'spiss'),
    room('forhall', 70, 55, 11, 8, 7, false, 'rekt', 'gang'),
    room('hall', 59, 27, 33, 28, 8, false, 'apsis'),
    room('porthus', 70, 99, 11, 11, 7, true, 'rekt', 'gang'),
  ],
  groups: [],
  mobs: [],
  traps: [],
  decor: [
    // The yard: a statue in the middle, trees in the corners, braziers by the ways out.
    at('statue', 75, 74, 0), at('tre', 59, 67), at('tre', 92, 67, 90), at('tre', 59, 94, 180), at('tre', 91, 95, 90), at('busk', 61, 66), at('busk', 90, 66), at('busk', 61, 95), at('busk', 58, 69),
    at('fakkel', 68, 65), at('fakkel', 82, 65), at('fakkel', 68, 97), at('fakkel', 82, 97), at('fakkel', 57, 75), at('fakkel', 57, 88), at('fakkel', 94, 75), at('fakkel', 94, 88),
    at('vaapen', 60, 70, 90), at('vaapen', 60, 74, 90), at('benk', 66, 78, 90), at('benk', 85, 78, 270), at('benk', 85, 87, 270), at('benk', 66, 87, 90), at('merke2', 91, 70, 270), at('kasser', 92, 92, 180),
    // The market: stalls on both sides, the smithy in the north-west corner.
    at('esse', 106, 68, 0), at('vaapen', 111, 67), at('toenner', 104, 74, 90), at('bod', 119, 71, 0), at('bod', 126, 78, 270), at('bod', 126, 87, 270), at('bod', 109, 92, 180), at('bod', 118, 92, 180), at('kasser', 124, 68, 270), at('krukke', 114, 69), at('toenner', 113, 92, 180), at('krukke', 104, 90), at('lykt', 116, 81), at('tre', 127, 93), at('busk', 104, 94),
    // The builders' yard and the way down to the mine.
    at('stein', 25, 70), at('krystall', 24, 74, 90), at('kasser', 33, 69), at('bord', 40, 69, 0), at('kasser', 45, 69, 90), at('toenner', 46, 73), at('ruin', 26, 88, 90), at('ruin', 33, 90), at('krukke', 44, 90), at('fakkel', 24, 80), at('fakkel', 36, 68), at('tre', 45, 90, 90), at('stein', 23, 85),
    // The great hall.
    at('teppe', 75, 45), at('teppe', 75, 40), at('teppe', 75, 35), at('lykt', 69, 33), at('lykt', 81, 33), at('statue', 65, 32), at('statue', 85, 32), at('benk', 66, 44, 90), at('benk', 84, 44, 270), at('bord', 63, 49, 90), at('bord', 87, 49, 270), at('vaapen', 61, 40, 90), at('vaapen', 89, 40, 270), at('kiste', 70, 30), at('krukke', 80, 30),
  ],
  start: { x: 75, y: 90 },
  vault: { x: 75, y: 31 },
};
