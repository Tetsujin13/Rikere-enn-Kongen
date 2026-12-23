// Local save: several player profiles on one device (a family can share a
// tablet). Kept in localStorage; everything still works if storage is
// blocked, it just isn't remembered. The online backend (M5) syncs the same
// shapes.

import { migrateCastle } from '../core/castleMap';
import { starterCastle } from '../core/building';
import { grandfatheredUnlocks, STARTER_UNLOCKS } from '../core/economy';
import { migrateHero, newHero, specClass, type HeroData } from '../core/hero/hero';
import { toClassId, type Castle, type ClassId, type ProfileType } from '../core/types';

export interface RaidRecord {
  stars: number;
  bestTimeMs: number | null;
  tries: number;
}

export interface Profile {
  id: string;
  name: string;
  type: ProfileType;
  classId: ClassId;
  castle: Castle;
  createdAt: number;
  /** Best result per raided castle (castle key → record). */
  records?: Record<string, RaidRecord>;
  /** Dungeons built with the dungeon builder (read back with readDungeon). */
  dungeons?: unknown[];
  /** Online: the player's id on the server and friend code. */
  remoteId?: string | undefined;
  friendCode?: string | undefined;
  // Economy (M6). Online, the server's values are mirrored here.
  gold: number;
  crowns: number;
  unlocks: string[];
  mineCollectedAt: number;
  shieldUntil: number | null;
  /** Onboarding steps done. */
  tutorial: string[];
  /** Level, equipment, abilities, talents, specs (M7). */
  hero: HeroData;
  /** Gold found at home today. */
  finds?: { day: string; gold: number };
  // Town (M8): materials, known weapon plans, smithy level.
  materials: Record<string, number>;
  plans: string[];
  smithyLevel: number;
  forgeCounter: number;
  /** Quest progress by quest key, and claimed keys (M9). */
  quests: { progress: Record<string, number>; claimed: string[] };
}

/** The class follows the weapon in the active spec. */
export function activeClass(p: Profile): Profile['classId'] {
  const spec = p.hero.specs[p.hero.activeSpec] ?? p.hero.specs[0];
  return spec ? specClass(p.hero, spec) : p.classId;
}

/** Fills in fields added after a profile was saved. */
function upgradeProfile(p: Partial<Profile> & Pick<Profile, 'id' | 'name' | 'type' | 'castle'>): Profile {
  return {
    createdAt: Date.now(),
    gold: 0,
    crowns: 0,
    unlocks: grandfatheredUnlocks(p.castle),
    mineCollectedAt: Date.now(),
    shieldUntil: null,
    tutorial: [],
    materials: {},
    plans: [],
    smithyLevel: 1,
    forgeCounter: 0,
    quests: { progress: {}, claimed: [] },
    ...p,
    castle: migrateCastle(p.castle),
    classId: toClassId(p.classId),
    // Heroes from before ten classes are reset (weapons and talents); the rest is kept.
    hero: p.hero ? migrateHero(p.hero) : newHero(toClassId(p.classId)),
  } as Profile;
}

export interface SaveData {
  version: 1;
  profiles: Profile[];
  activeId: string | null;
}

const KEY = 'rek-save-v1';
type Listener = (data: SaveData) => void;

function emptySave(): SaveData {
  return { version: 1, profiles: [], activeId: null };
}

class Store {
  private data: SaveData;
  private listeners = new Set<Listener>();

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return emptySave();
      const parsed = JSON.parse(raw) as SaveData;
      if (parsed.version !== 1 || !Array.isArray(parsed.profiles)) return emptySave();
      return { ...parsed, profiles: parsed.profiles.map(upgradeProfile) };
    } catch {
      return emptySave();
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage blocked or full: keep playing from memory */
    }
    for (const l of this.listeners) l(this.data);
  }

  get snapshot(): SaveData {
    return this.data;
  }

  get active(): Profile | null {
    return this.data.profiles.find((p) => p.id === this.data.activeId) ?? null;
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  createProfile(name: string, type: ProfileType, classId: ClassId = 'warrior'): Profile {
    const id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const profile: Profile = {
      id,
      name,
      type,
      classId,
      castle: starterCastle(id, `${name}s borg`),
      createdAt: Date.now(),
      gold: 150,
      crowns: 0,
      unlocks: [...STARTER_UNLOCKS],
      mineCollectedAt: Date.now(),
      shieldUntil: null,
      tutorial: [],
      hero: newHero(classId),
      materials: {},
      plans: [],
      smithyLevel: 1,
      forgeCounter: 0,
      quests: { progress: {}, claimed: [] },
    };
    this.data = { ...this.data, profiles: [...this.data.profiles, profile], activeId: id };
    this.persist();
    return profile;
  }

  setActive(id: string): void {
    this.data = { ...this.data, activeId: id };
    this.persist();
  }

  update(id: string, change: (p: Profile) => Profile): void {
    this.data = {
      ...this.data,
      profiles: this.data.profiles.map((p) => {
        if (p.id !== id) return p;
        const next = change(p);
        // Keep classId in step with the weapon.
        return { ...next, classId: activeClass(next) };
      }),
    };
    this.persist();
  }

  recordRaid(id: string, castleKey: string, stars: number, timeMs: number, won: boolean): void {
    this.update(id, (p) => {
      const prev = p.records?.[castleKey];
      const rec: RaidRecord = {
        stars: Math.max(prev?.stars ?? 0, stars),
        bestTimeMs: won ? Math.min(prev?.bestTimeMs ?? Infinity, timeMs) : (prev?.bestTimeMs ?? null),
        tries: (prev?.tries ?? 0) + 1,
      };
      return { ...p, records: { ...p.records, [castleKey]: rec } };
    });
  }

  deleteProfile(id: string): void {
    const profiles = this.data.profiles.filter((p) => p.id !== id);
    this.data = { ...this.data, profiles, activeId: profiles[0]?.id ?? null };
    this.persist();
  }
}

export const store = new Store();
