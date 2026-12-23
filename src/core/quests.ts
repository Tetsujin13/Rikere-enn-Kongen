// Quests: three daily and two weekly from the quest board (the same for
// everyone that day/week), and a story told by Hubert the court jester, who
// would very much like someone to be richer than the King.

import { MAX_LEVEL } from './rules';
import { CLASSES, MONSTERS } from './content';
import { makeWeapon, MATERIALS, WEAPON_NODE_LIST, WEAPON_NODES } from './hero/weapons';
import { rollItem, type Item } from './hero/items';
import { hashString, createRng } from './rng';
import type { ClassId, MonsterId } from './types';

export type Goal =
  | { kind: 'wins' }
  | { kind: 'stars' }
  | { kind: 'threeStars' }
  | { kind: 'kills'; monster?: MonsterId }
  | { kind: 'bossKills'; boss?: MonsterId }
  | { kind: 'chests' }
  | { kind: 'friendRaids' }
  | { kind: 'aiWins' }
  | { kind: 'noDeathWins' }
  | { kind: 'classWins'; classId: ClassId }
  | { kind: 'mine' }
  | { kind: 'forge' }
  | { kind: 'validate' }
  | { kind: 'merchant' }
  | { kind: 'level' }
  | { kind: 'raidGold' };

export interface QuestReward {
  gold?: number;
  xp?: number;
  materials?: Record<string, number>;
  plan?: string;
  /** A weapon for the claimer's current class at this tier. */
  weaponTier?: 2 | 3;
  /** A piece of gear of this rarity. */
  gear?: 'rare' | 'epic';
}

export interface QuestDef {
  id: string;
  title: string;
  goal: Goal;
  target: number;
  reward: QuestReward;
  /** What Hubert says when he hands it out (story) / board text. */
  text: string;
  /** Story only: what he says when you're done. */
  done?: string;
}

const DAILY: QuestDef[] = [
  { id: 'd_wins', title: 'Plyndrerens frokost', goal: { kind: 'wins' }, target: 3, reward: { gold: 150, xp: 60 }, text: 'Vinn tre raid i dag.' },
  { id: 'd_stars', title: 'Stjernestøv', goal: { kind: 'stars' }, target: 6, reward: { gold: 120, xp: 60 }, text: 'Samle seks stjerner.' },
  { id: 'd_snot', title: 'Lommetørkle-tjeneste', goal: { kind: 'kills', monster: 'snotling' }, target: 15, reward: { gold: 80, materials: { snot: 4 } }, text: 'Rydd opp 15 av de små, i hvilken som helst dungeon.' },
  { id: 'd_bones', title: 'Kikkertsikte', goal: { kind: 'kills', monster: 'skeleton_archer' }, target: 6, reward: { gold: 100, materials: { bone: 4 } }, text: 'Pensjoner seks skyttere.' },
  { id: 'd_trolls', title: 'Kjempefelling', goal: { kind: 'kills', monster: 'troll' }, target: 3, reward: { gold: 120, materials: { hair: 3 } }, text: 'Fell tre kjemper. De er store, men treige.' },
  { id: 'd_boss', title: 'Hodejakt', goal: { kind: 'bossKills' }, target: 2, reward: { gold: 150, xp: 80 }, text: 'Beseir to bosser.' },
  { id: 'd_chests', title: 'Kistetyv', goal: { kind: 'chests' }, target: 2, reward: { gold: 120, materials: { crystal: 1 } }, text: 'Åpne to bonuskister.' },
  { id: 'd_nodeath', title: 'Uten en skramme', goal: { kind: 'noDeathWins' }, target: 2, reward: { gold: 150, xp: 70 }, text: 'Vinn to raid uten å dø.' },
  { id: 'd_mine', title: 'Gruvearbeider', goal: { kind: 'mine' }, target: 2, reward: { gold: 60, xp: 40 }, text: 'Samle fra gruva to ganger.' },
  { id: 'd_three', title: 'Perfeksjonist', goal: { kind: 'threeStars' }, target: 1, reward: { gold: 150, xp: 60 }, text: 'Få tre stjerner i ett raid.' },
  { id: 'd_ai', title: 'Rundreise', goal: { kind: 'aiWins' }, target: 2, reward: { gold: 130, xp: 60 }, text: 'Kom deg gjennom to av de ni dungeonene.' },
  { id: 'd_gold', title: 'Lommepenger', goal: { kind: 'raidGold' }, target: 150, reward: { gold: 100, xp: 50 }, text: 'Plukk opp 150 gull i rommene.' },
];

const WEEKLY: QuestDef[] = [
  { id: 'w_wins', title: 'Ukens plyndrer', goal: { kind: 'wins' }, target: 15, reward: { gold: 800, xp: 300, gear: 'rare' }, text: 'Vinn 15 raid denne uken.' },
  { id: 'w_friends', title: 'Vennskapelig besøk', goal: { kind: 'friendRaids' }, target: 5, reward: { gold: 700, xp: 250 }, text: 'Raid venner eller familie fem ganger.' },
  { id: 'w_bosses', title: 'Bosskverna', goal: { kind: 'bossKills' }, target: 10, reward: { gold: 900, xp: 350, materials: { crystal: 2 } }, text: 'Beseir ti sluttbosser.' },
  { id: 'w_stars', title: 'Stjernehimmel', goal: { kind: 'stars' }, target: 30, reward: { gold: 800, xp: 300, gear: 'rare' }, text: 'Samle 30 stjerner.' },
  { id: 'w_forge', title: 'Smedens lærling', goal: { kind: 'forge' }, target: 1, reward: { gold: 500, materials: { scrap: 6, ember: 4 } }, text: 'Smi et våpen i Smia.' },
  { id: 'w_kills', title: 'Masseutryddelse', goal: { kind: 'kills' }, target: 120, reward: { gold: 700, xp: 300 }, text: 'Beseir 120 monstre.' },
];

/** The story: Hubert, the King's jester, has had enough of the King's money. */
export const STORY: QuestDef[] = [
  {
    id: 's1',
    title: 'Narren har en plan',
    goal: { kind: 'wins' },
    target: 1,
    reward: { gold: 200, xp: 100 },
    text: 'Pssst! Jeg er Hubert, Kongens hoffnarr. Kongen er rikest i landet, og han nevner det. Hver. Eneste. Middag. Hjelp meg å finne noen som kan bli rikere. Start med å vinne et raid.',
    done: 'Ikke verst! Kongen hostet i suppa da jeg fortalte det. Jeg tar det som et godt tegn.',
  },
  {
    id: 's2',
    title: 'Et ordentlig gjemmested',
    goal: { kind: 'validate' },
    target: 1,
    reward: { gold: 250, xp: 120, materials: { scrap: 4 } },
    text: 'Den som vil bli rik, må ha et sted å gjemme pengene. Bygg din egen dungeon, og klar den selv. Kongen gjorde aldri det. Han har folk til sånt.',
    done: 'En hel dungeon! Med feller! Kongen har bare en vaktmester som heter Ole.',
  },
  {
    id: 's3',
    title: 'Gull fra fjellet',
    goal: { kind: 'mine' },
    target: 3,
    reward: { gold: 300, xp: 120 },
    text: 'Gruva di graver gull mens du sover. Samle fra den tre ganger. Kongen har tolv gruver, men han vet ikke hvor de er.',
    done: 'Lyden av mynter! Det minner meg om lønningsdag. Den hadde jeg en gang.',
  },
  {
    id: 's4',
    title: 'Skjelv i kjelleren',
    goal: { kind: 'bossKills', boss: 'troll_chieftain' },
    target: 1,
    reward: { gold: 400, xp: 200, weaponTier: 2 },
    text: 'Rotkongen, abbed Malmklang og jotunkong Hrim skylder Kongen penger. Kongen skylder meg penger. Slår du en av dem, kansellerer vi hverandre ut. Matematikk!',
    done: 'Her, et våpen fra Kongens våpenkammer. Han merker det ikke. Han teller bare gull, ikke sverd.',
  },
  {
    id: 's5',
    title: 'Smedens tjeneste',
    goal: { kind: 'forge' },
    target: 1,
    reward: { gold: 400, xp: 200, materials: { ember: 4, hair: 3 } },
    text: 'Smeden i byen smir bedre våpen enn Kongens egne. Ikke si det til Kongen. Smi noe der.',
    done: 'Fint! Smeden sier du er hans nest beste kunde. Den beste er Kongen. Han betaler aldri.',
  },
  {
    id: 's6',
    title: 'De som roper på hjelp',
    goal: { kind: 'bossKills', boss: 'snot_king' },
    target: 1,
    reward: { gold: 600, xp: 250, materials: { crystal: 2 } },
    text: 'Storformann Knusk, Moder Morkel og Smimester Brannkjeft gjør ingenting selv. De roper på andre. Akkurat som Kongen. Beseir en av dem, for moralen.',
    done: 'Godt gjort. Vask hendene før du tar i gullet.',
  },
  {
    id: 's7',
    title: 'Venner og fiender',
    goal: { kind: 'friendRaids' },
    target: 3,
    reward: { gold: 700, xp: 300 },
    text: 'Ingen blir rik alene. Man blir rik av andre! Raid det familien har bygget, tre ganger. Det er tradisjon. Kongen kaller det skatt.',
    done: 'Hører jeg tenners gnissel fra vennene dine? Det er lyden av fremgang.',
  },
  {
    id: 's8',
    title: 'Regnskapet som brant',
    goal: { kind: 'bossKills', boss: 'fire_witch' },
    target: 1,
    reward: { gold: 900, xp: 400, weaponTier: 3 },
    text: 'Faraoen, Askedronningen og Tidevannsdronningen fører hver sin del av Kongens regnskap. Det brenner hver gang revisoren kommer. Beseir en av dem, så ser vi hva som står der.',
    done: 'Bøkene sier … Kongen har lånt penger av sin egen mor. Jeg visste det! Ta dette våpenet. Det var hans.',
  },
  {
    id: 's9',
    title: 'Stjerneglans',
    goal: { kind: 'threeStars' },
    target: 5,
    reward: { gold: 1200, xp: 500, gear: 'epic' },
    text: 'Kongen har aldri fått tre stjerner på noe som helst. Ikke engang på svømmekurs. Få tre stjerner fem ganger.',
    done: 'Fem ganger! Kongen fikk hikke. Han sier det er allergi. Det er misunnelse.',
  },
  {
    id: 's10',
    title: 'Rikere enn Kongen',
    goal: { kind: 'level' },
    target: 15,
    reward: { gold: 3000, xp: 1000, materials: { kings_gold: 1 } },
    text: 'Siste oppgave. Bli så sterk at Kongen hører om deg i sengen om natta. Nå nivå 15.',
    done: 'Det er gjort. Kongen gikk og la seg klokka sju og sa han hadde vondt i lommeboka. Du er offisielt rikere enn Kongen. Her, litt av gullet hans. Han savner det ikke. (Han savner det.)',
  },
];

export const QUESTS: Record<string, QuestDef> = Object.fromEntries([...DAILY, ...WEEKLY, ...STORY].map((q) => [q.id, q]));

// ------------------------------------------------------------ the board

/** ISO-ish week key: the Monday of the week. */
export function weekKey(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

function pickN<T>(items: readonly T[], n: number, seed: string): T[] {
  const rng = createRng(hashString(seed));
  const pool = [...items];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) out.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]!);
  return out;
}

export interface ActiveQuest {
  key: string;
  def: QuestDef;
  kind: 'daily' | 'weekly' | 'story';
}

export function dailyQuests(day: string): ActiveQuest[] {
  return pickN(DAILY, 3, `daily-quests:${day}`).map((def) => ({ key: `d:${day}:${def.id}`, def, kind: 'daily' }));
}

export function weeklyQuests(day: string): ActiveQuest[] {
  const w = weekKey(day);
  return pickN(WEEKLY, 2, `weekly-quests:${w}`).map((def) => ({ key: `w:${w}:${def.id}`, def, kind: 'weekly' }));
}

/** The next story chapter not yet claimed. */
export function storyQuest(claimed: readonly string[]): ActiveQuest | null {
  const i = STORY.findIndex((q) => !claimed.includes(`s:${q.id}`));
  return i < 0 ? null : { key: `s:${STORY[i]!.id}`, def: STORY[i]!, kind: 'story' };
}

export function activeQuests(day: string, claimed: readonly string[]): ActiveQuest[] {
  const story = storyQuest(claimed);
  return [...(story ? [story] : []), ...dailyQuests(day), ...weeklyQuests(day)];
}

// ------------------------------------------------------------ progress

export type QuestEvent =
  | {
      kind: 'raid';
      won: boolean;
      stars: number;
      deaths: number;
      classId: ClassId;
      killedTypes: Partial<Record<MonsterId, number>>;
      bossKilled: boolean;
      chestsOpened: number;
      friend: boolean;
      ai: boolean;
      roomGold: number;
      merchantMet: boolean;
    }
  | { kind: 'mine' }
  | { kind: 'forge' }
  | { kind: 'validate' }
  | { kind: 'level'; level: number };

/** How much an event moves a goal forward (level goals report the level). */
export function progressFor(goal: Goal, e: QuestEvent): number {
  switch (goal.kind) {
    case 'mine':
    case 'forge':
    case 'validate':
      return e.kind === goal.kind ? 1 : 0;
    case 'level':
      return e.kind === 'level' ? e.level : 0;
    default:
      break;
  }
  if (e.kind !== 'raid') return 0;
  switch (goal.kind) {
    case 'wins':
      return e.won ? 1 : 0;
    case 'stars':
      return e.stars;
    case 'threeStars':
      return e.stars >= 3 ? 1 : 0;
    case 'kills':
      return goal.monster ? (e.killedTypes[goal.monster] ?? 0) : Object.values(e.killedTypes).reduce((a, b) => a + (b ?? 0), 0);
    case 'bossKills':
      if (!e.bossKilled) return 0;
      return !goal.boss || (e.killedTypes[goal.boss] ?? 0) > 0 ? 1 : 0;
    case 'chests':
      return e.chestsOpened;
    case 'friendRaids':
      return e.friend ? 1 : 0;
    case 'aiWins':
      return e.ai && e.won ? 1 : 0;
    case 'noDeathWins':
      return e.won && e.deaths === 0 ? 1 : 0;
    case 'classWins':
      return e.won && e.classId === goal.classId ? 1 : 0;
    case 'merchant':
      return e.merchantMet ? 1 : 0;
    case 'raidGold':
      return e.roomGold;
    default:
      return 0;
  }
}

/** Every people has its own names; quests ask for the kind. */
const KIND_NAMES: Partial<Record<MonsterId, string>> = { snotling: 'av de små', skeleton_archer: 'skyttere', troll: 'kjemper', shaman: 'av dem som leger', shield_guard: 'skjoldbærere', fire_imp: 'ildkastere', bomb_beetle: 'biller' };
const BOSS_NAMES: Partial<Record<MonsterId, string>> = { troll_chieftain: 'Rotkongen, abbed Malmklang eller jotunkong Hrim', snot_king: 'Storformann Knusk, Moder Morkel eller Smimester Brannkjeft', fire_witch: 'faraoen, Askedronningen eller Tidevannsdronningen' };

export function goalText(q: QuestDef): string {
  const g = q.goal;
  const t = q.target;
  switch (g.kind) {
    case 'wins':
      return t === 1 ? 'Vinn et raid.' : `Vinn ${t} raid.`;
    case 'stars':
      return `Samle ${t} stjerner.`;
    case 'threeStars':
      return t === 1 ? 'Få tre stjerner i et raid.' : `Få tre stjerner ${t} ganger.`;
    case 'kills':
      return g.monster ? `Beseir ${t} ${KIND_NAMES[g.monster] ?? 'fiender'}.` : `Beseir ${t} monstre.`;
    case 'bossKills':
      return g.boss ? `Beseir ${BOSS_NAMES[g.boss] ?? 'sjefen'}.` : `Beseir ${t} bosser.`;
    case 'chests':
      return `Åpne ${t} bonuskister.`;
    case 'friendRaids':
      return `Raid venner eller familie ${t} ganger.`;
    case 'aiWins':
      return `Vinn i ${t} dungeons.`;
    case 'noDeathWins':
      return `Vinn ${t} raid uten å dø.`;
    case 'classWins':
      return `Vinn ${t} raid som ${CLASSES[g.classId].name.toLowerCase()}.`;
    case 'mine':
      return t === 1 ? 'Samle fra gruva.' : `Samle fra gruva ${t} ganger.`;
    case 'forge':
      return 'Smi et våpen i Smia.';
    case 'validate':
      return 'Bygg en dungeon og klar den selv.';
    case 'merchant':
      return 'Finn Gubben Gnom i et raid.';
    case 'level':
      return `Nå nivå ${t}.`;
    case 'raidGold':
      return `Plukk opp ${t} gull i rommene.`;
  }
}

/** Items a reward gives, made the same way on the server (uid from the quest key). */
export function rewardItems(r: QuestReward, questKey: string, classId: ClassId, level: number): Item[] {
  const rng = createRng(hashString(`reward:${questKey}`));
  const out: Item[] = [];
  if (r.weaponTier) {
    const options = WEAPON_NODE_LIST.filter((n) => n.classId === classId && n.tier === r.weaponTier);
    const node = options[Math.floor(rng.next() * options.length)] ?? WEAPON_NODES.k_iron!;
    out.push({ ...makeWeapon(rng, node, { level: Math.max(1, Math.min(MAX_LEVEL, level)) }), uid: `q-${questKey}-w` });
  }
  if (r.gear) out.push({ ...rollItem(rng, Math.max(1, Math.min(MAX_LEVEL, level)), r.gear), uid: `q-${questKey}-g` });
  return out;
}

export function rewardText(r: QuestReward): string {
  const parts: string[] = [];
  if (r.gold) parts.push(`${r.gold} gull`);
  if (r.xp) parts.push(`${r.xp} erfaring`);
  for (const [k, v] of Object.entries(r.materials ?? {})) parts.push(`${v} × ${MATERIALS[k]?.name ?? k}`);
  if (r.weaponTier) parts.push(`et våpen (trinn ${r.weaponTier})`);
  if (r.gear) parts.push(r.gear === 'epic' ? 'episk utstyr' : 'sjeldent utstyr');
  if (r.plan) parts.push('en tegning');
  return parts.join(' · ');
}
