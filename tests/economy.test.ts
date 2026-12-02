import { describe, expect, it } from 'vitest';
import { starterCastle } from '../src/core/building';
import { heartUpgradeProblem, grandfatheredUnlocks, lockedInCastle, mineAmount, mineCapacity, settleAiRaid, settlePlayerRaid, STARTER_UNLOCKS, unlockProblem } from '../src/core/economy';

describe('economy rules', () => {
  it('needs gold and a strong enough hero to grow the heart', () => {
    expect(heartUpgradeProblem(1, 400, 1)).toBeNull();
    expect(heartUpgradeProblem(1, 399, 1)).toContain('gull');
    expect(heartUpgradeProblem(4, 99999, 9)).toContain('heltenivå 10');
    expect(heartUpgradeProblem(4, 99999, 10)).toBeNull();
    expect(heartUpgradeProblem(10, 99999, 100)).toContain('toppnivå');
  });

  it('protects 30 % and the owner loses half of the plunder', () => {
    const s = settlePlayerRaid({ stars: 3, roomGold: 20, ownerGold: 1000, attackerHeart: 1, ownerHeart: 1 });
    expect(s.plunder).toBe(Math.floor(700 * 0.16));
    expect(s.attackerGold).toBe(20 + s.plunder);
    expect(s.ownerGoldLoss).toBe(Math.ceil(s.plunder / 2));
    expect(s.shield).toBe(true);
    expect(s.ownerCrowns).toBeLessThan(0);
  });

  it('caps plunder by the raider heart level and rewards a defence', () => {
    expect(settlePlayerRaid({ stars: 3, roomGold: 0, ownerGold: 1_000_000, attackerHeart: 2, ownerHeart: 5 }).plunder).toBe(800);
    const lost = settlePlayerRaid({ stars: 0, roomGold: 12, ownerGold: 500, attackerHeart: 1, ownerHeart: 3 });
    expect(lost).toMatchObject({ plunder: 0, attackerGold: 12, ownerGoldLoss: 0, ownerGoldGain: 45, shield: false, ownerCrowns: 4 });
  });

  it('pays AI castles for improvement only, then practice', () => {
    expect(settleAiRaid({ level: 1, stars: 2, prevBestStars: 0, roomGold: 10, triesBefore: 0 })).toEqual({ gold: 10 + 90, crowns: 2, practice: false });
    expect(settleAiRaid({ level: 1, stars: 3, prevBestStars: 2, roomGold: 10, triesBefore: 1 })).toEqual({ gold: 10 + 30, crowns: 1, practice: false });
    expect(settleAiRaid({ level: 1, stars: 1, prevBestStars: 3, roomGold: 10, triesBefore: 2 }).gold).toBe(10);
    expect(settleAiRaid({ level: 1, stars: 3, prevBestStars: 0, roomGold: 10, triesBefore: 3 })).toEqual({ gold: 0, crowns: 0, practice: true });
  });

  it('fills the mine up to its cap', () => {
    expect(mineAmount(0, 3600_000, 1)).toBe(30);
    expect(mineAmount(0, 100 * 3600_000, 1)).toBe(mineCapacity(1));
    expect(mineAmount(1000, 0, 1)).toBe(0);
  });

  it('knows what is unlocked', () => {
    const c = starterCastle('a', 'b');
    expect(lockedInCastle(c, STARTER_UNLOCKS)).toEqual([]);
    expect(unlockProblem('troll', 1, 9999, STARTER_UNLOCKS)).toBe('heart');
    expect(unlockProblem('skeleton_archer', 1, 10, STARTER_UNLOCKS)).toBe('gold');
    expect(unlockProblem('skeleton_archer', 1, 150, STARTER_UNLOCKS)).toBeNull();
    const withElite = { ...c, rooms: c.rooms.map((r) => ({ ...r, placements: r.placements.map((p) => (p.kind === 'monster' && p.type === 'snotling' ? { ...p, elite: true } : p)) })) };
    expect(grandfatheredUnlocks(withElite)).toContain('elite');
  });
});
