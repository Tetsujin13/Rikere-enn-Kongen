// The dungeons players have built: which are ready for others, and how a raid
// on one is set up. A dungeon opens for the family when its builder has
// cleared it as it stands; change it, and it has to be cleared again.

import { CLASSES } from '../core/content';
import { dungeonProblems, readDungeon, toCastle, type Dungeon } from '../core/dungeon/dungeon';
import { hashString } from '../core/rng';
import { practiceLoadout } from '../core/practice';
import type { ClassId } from '../core/types';
import type { RaidPlan } from '../ui/App';
import { store, type Profile, type RaidRecord } from './store';
import { isShielded } from './wallet';

export const builtBy = (p: Profile): Dungeon[] => (p.dungeons ?? []).map(readDungeon).filter((d): d is Dungeon => !!d);

/** Changes when anything that matters in play changes (the name doesn't). */
export const signature = (d: Dungeon): string => hashString(JSON.stringify([d.tileset, d.timeLimit, d.rooms, d.groups, d.mobs, d.traps, d.decor, d.start, d.vault])).toString(36);
export const clearedKey = (d: Dungeon): string => `klar:${d.id}:${signature(d)}`;
export const clearedBy = (p: Profile, d: Dungeon): RaidRecord | undefined => {
  const r = p.records?.[clearedKey(d)];
  return r && r.stars > 0 ? r : undefined;
};

/** A place played with a ready-made level 30 hero. */
export function dungeonPlan(d: Dungeon, classId: ClassId, returnTo: RaidPlan['returnTo'] = 'home'): RaidPlan {
  return { mode: 'raid', castle: toCastle(d), title: d.name, hint: `Øving · ${CLASSES[classId].name} nivå 30`, returnTo, recordKey: `bygg:${d.id}:${classId}`, loadouts: [practiceLoadout(classId)], timeLimitSeconds: d.timeLimit };
}

/** Your own dungeon with your own hero. */
export function ownPlan(d: Dungeon, returnTo: RaidPlan['returnTo'] = 'home'): RaidPlan {
  const castle = toCastle(d);
  delete castle.monsterLevel;
  return { mode: 'raid', castle, title: d.name, returnTo, recordKey: `bygg:${d.id}`, timeLimitSeconds: d.timeLimit };
}

export interface FamilyDungeon {
  key: string;
  owner: Profile;
  dungeon: Dungeon;
  timeMs: number;
}
/** What the others on this device have built and cleared themselves. */
export function familyDungeons(me: Profile): FamilyDungeon[] {
  return store.snapshot.profiles.flatMap((p) => {
    if (p.id === me.id || isShielded(p)) return [];
    return builtBy(p).flatMap((d) => {
      const rec = clearedBy(p, d);
      return rec && dungeonProblems(d).length === 0 ? [{ key: `bygd:${p.id}:${d.id}`, owner: p, dungeon: d, timeMs: rec.bestTimeMs ?? 270_000 }] : [];
    });
  });
}
export function familyPlan(f: FamilyDungeon): RaidPlan {
  const castle = toCastle(f.dungeon);
  delete castle.monsterLevel;
  castle.ownerId = f.owner.id;
  castle.validation = { castleVersion: 1, structureHash: '', bpAtValidation: 0, targetTimeMs: Math.max(45_000, f.timeMs), sleepingPlacementIds: [], schema: 3 };
  return { mode: 'raid', castle, title: f.dungeon.name, hint: `Bygd av ${f.owner.name}`, returnTo: 'home', recordKey: f.key, timeLimitSeconds: f.dungeon.timeLimit };
}
