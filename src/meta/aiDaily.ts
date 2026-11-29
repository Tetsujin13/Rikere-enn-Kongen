// Pure: builds the day's AI castles. Runs in a worker (aiWorker.ts) so the
// menus stay smooth while the autopilot measures target times.

import { aiKey, dailyAiSeeds, generateAiCastle } from '../core/ai/generator';
import type { PersonalityId } from '../core/ai/personalities';
import type { Castle } from '../core/types';

export interface DailyAi {
  key: string;
  castle: Castle;
  owner: string;
  personality: PersonalityId;
  level: number;
}

export function buildDaily(day: string, level: number): DailyAi[] {
  return dailyAiSeeds(day, level).map((opts, i) => {
    const ai = generateAiCastle(opts);
    return { key: aiKey(day, opts.level, i), castle: ai.castle, owner: ai.owner, personality: ai.personality.id, level: opts.level };
  });
}
