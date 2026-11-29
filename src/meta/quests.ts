// Quest progress and rewards. Progress is counted on the device; claiming
// online goes through the server, which hands out each reward once.

import { todayKey } from '../core/ai/generator';
import { heroLevel } from '../core/hero/hero';
import { activeQuests, progressFor, QUESTS, rewardItems, type ActiveQuest, type QuestEvent } from '../core/quests';
import { online } from '../net/online';
import { activeClass, store, type Profile } from './store';

const latest = (p: Profile) => store.snapshot.profiles.find((x) => x.id === p.id) ?? p;

export function currentQuests(profile: Profile, now = new Date()): ActiveQuest[] {
  return activeQuests(todayKey(now), latest(profile).quests.claimed);
}

export function questProgress(profile: Profile, key: string): number {
  return latest(profile).quests.progress[key] ?? 0;
}

/** Counts an event towards every active quest. Returns quests that just got done. */
export function recordQuestEvent(profile: Profile, e: QuestEvent): ActiveQuest[] {
  const p = latest(profile);
  const finished: ActiveQuest[] = [];
  const progress = { ...p.quests.progress };
  for (const q of activeQuests(todayKey(new Date()), p.quests.claimed)) {
    const step = progressFor(q.def.goal, e);
    if (step <= 0) continue;
    const before = progress[q.key] ?? 0;
    const after = Math.min(q.def.target, q.def.goal.kind === 'level' ? Math.max(before, step) : before + step);
    progress[q.key] = after;
    if (before < q.def.target && after >= q.def.target) finished.push(q);
  }
  store.update(p.id, (x) => ({ ...x, quests: { ...x.quests, progress } }));
  return finished;
}

export async function claimQuest(profile: Profile, q: ActiveQuest): Promise<void> {
  const p = latest(profile);
  if (p.quests.claimed.includes(q.key)) throw new Error('Allerede hentet.');
  if ((p.quests.progress[q.key] ?? 0) < q.def.target) throw new Error('Ikke ferdig ennå.');
  const r = q.def.reward;
  if (online.on && p.remoteId) {
    await online.town(p, { action: 'claim-quest', key: q.key, classId: activeClass(p) });
    store.update(p.id, (x) => ({ ...x, quests: { ...x.quests, claimed: [...x.quests.claimed, q.key] } }));
    return;
  }
  const items = rewardItems(r, q.key, activeClass(p), heroLevel(p.hero));
  store.update(p.id, (x) => {
    const materials = { ...x.materials };
    for (const [k, v] of Object.entries(r.materials ?? {})) materials[k] = (materials[k] ?? 0) + v;
    return {
      ...x,
      gold: x.gold + (r.gold ?? 0),
      materials,
      plans: r.plan && !x.plans.includes(r.plan) ? [...x.plans, r.plan] : x.plans,
      hero: { ...x.hero, xp: x.hero.xp + (r.xp ?? 0), items: [...x.hero.items, ...items.filter((i) => !x.hero.items.some((h) => h.uid === i.uid))] },
      quests: { ...x.quests, claimed: [...x.quests.claimed, q.key] },
    };
  });
}

export { QUESTS };
