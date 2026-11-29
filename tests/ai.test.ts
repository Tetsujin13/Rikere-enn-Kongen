import { describe, expect, it } from 'vitest';
import { castleBuildPoints, castleProblems, heartLimits } from '../src/core/building';
import { dailyAiSeeds, generateAiCastle, generateLayout } from '../src/core/ai/generator';
import { PERSONALITIES, type PersonalityId } from '../src/core/ai/personalities';

describe('AI castle generator', () => {
  it('makes valid castles within the limits for 1000 seeds', () => {
    let rooms = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const level = (seed % 5) + 1;
      const ai = generateLayout({ seed, level });
      expect(castleProblems(ai.castle)).toEqual([]);
      const limits = heartLimits(level);
      expect(ai.castle.rooms.length).toBeLessThanOrEqual(limits.maxRooms);
      expect(castleBuildPoints(ai.castle)).toBeLessThanOrEqual(limits.buildPoints);
      rooms += ai.castle.rooms.length;
    }
    console.log(`average rooms: ${(rooms / 1000).toFixed(1)}`);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(generateLayout({ seed: 42, level: 3 }))).toBe(JSON.stringify(generateLayout({ seed: 42, level: 3 })));
  });

  it('uses every personality', () => {
    for (const id of Object.keys(PERSONALITIES) as PersonalityId[]) {
      const ai = generateLayout({ seed: 7, level: 4, personality: id });
      expect(ai.personality.id).toBe(id);
      expect(castleProblems(ai.castle)).toEqual([]);
    }
  });

  it('measures a target time the autopilot can beat at every level', () => {
    for (let level = 1; level <= 5; level++) {
      const times: number[] = [];
      for (let seed = 0; seed < 6; seed++) {
        const ai = generateAiCastle({ seed: seed * 101 + level, level });
        expect(ai.castle.validation).not.toBeNull();
        times.push(ai.castle.validation!.targetTimeMs / 1000);
      }
      console.log(`level ${level}: targets ${times.map((t) => t.toFixed(1)).join(', ')} s`);
    }
  }, 120_000);

  it('gives four daily castles spread around the player level', () => {
    const seeds = dailyAiSeeds('2026-11-29', 3);
    expect(seeds.map((s) => s.level)).toEqual([2, 3, 3, 4]);
    expect(new Set(seeds.map((s) => s.seed)).size).toBe(4);
  });
});
