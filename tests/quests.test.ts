import { describe, expect, it } from 'vitest';
import { activeQuests, dailyQuests, progressFor, rewardItems, STORY, storyQuest, weekKey, weeklyQuests, type QuestEvent } from '../src/core/quests';
import { weaponProblem } from '../src/core/hero/weapons';
import { itemProblem } from '../src/core/hero/items';

const raid = (over: Partial<Extract<QuestEvent, { kind: 'raid' }>> = {}): QuestEvent => ({
  kind: 'raid',
  won: true,
  stars: 3,
  deaths: 0,
  classId: 'warrior',
  killedTypes: { snotling: 4, troll_chieftain: 1 },
  bossKilled: true,
  chestsOpened: 1,
  friend: false,
  ai: true,
  roomGold: 40,
  merchantMet: false,
  ...over,
});

describe('quests', () => {
  it('gives everyone the same three dailies and two weeklies', () => {
    const d = dailyQuests('2026-11-29');
    expect(d).toHaveLength(3);
    expect(new Set(d.map((q) => q.def.id)).size).toBe(3);
    expect(dailyQuests('2026-11-29')).toEqual(d);
    expect(weeklyQuests('2026-11-29')).toEqual(weeklyQuests('2026-11-24'));
    expect(weekKey('2026-11-29')).toBe('2026-11-23');
  });

  it('tells the story in order', () => {
    expect(storyQuest([])?.def.id).toBe('s1');
    expect(storyQuest(['s:s1', 's:s2'])?.def.id).toBe('s3');
    expect(storyQuest(STORY.map((s) => `s:${s.id}`))).toBeNull();
    expect(activeQuests('2026-11-29', [])).toHaveLength(6);
  });

  it('counts progress from events', () => {
    expect(progressFor({ kind: 'kills', monster: 'snotling' }, raid())).toBe(4);
    expect(progressFor({ kind: 'kills' }, raid())).toBe(5);
    expect(progressFor({ kind: 'bossKills', boss: 'snot_king' }, raid())).toBe(0);
    expect(progressFor({ kind: 'bossKills', boss: 'troll_chieftain' }, raid())).toBe(1);
    expect(progressFor({ kind: 'noDeathWins' }, raid({ deaths: 1 }))).toBe(0);
    expect(progressFor({ kind: 'friendRaids' }, raid({ friend: true }))).toBe(1);
    expect(progressFor({ kind: 'mine' }, { kind: 'mine' })).toBe(1);
    expect(progressFor({ kind: 'level' }, { kind: 'level', level: 7 })).toBe(7);
    expect(progressFor({ kind: 'wins' }, { kind: 'forge' })).toBe(0);
  });

  it('makes reward items the same way every time, within the rules', () => {
    for (const ch of STORY) {
      const items = rewardItems(ch.reward, `s:${ch.id}`, 'mage', 10);
      expect(rewardItems(ch.reward, `s:${ch.id}`, 'mage', 10)).toEqual(items);
      for (const it of items) expect(it.slot === 'weapon' ? weaponProblem(it) : itemProblem(it, 10)).toBeNull();
    }
  });
});
