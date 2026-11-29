// Today's AI castles, cached per day and level (memory + localStorage).
// Generation runs in a worker; without workers it runs here.

import { todayKey } from '../core/ai/generator';
import { PERSONALITIES } from '../core/ai/personalities';
import { buildDaily, type DailyAi } from './aiDaily';
import AiWorker from './aiWorker?worker&inline';

export type { DailyAi };

const memory = new Map<string, DailyAi[]>();
const pending = new Map<string, Promise<DailyAi[]>>();
const STORAGE_PREFIX = 'rek-ai-';

function load(key: string): DailyAi[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? (JSON.parse(raw) as DailyAi[]) : null;
  } catch {
    return null;
  }
}

function save(key: string, list: DailyAi[]): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX) && !k.startsWith(STORAGE_PREFIX + key.slice(0, 10))) localStorage.removeItem(k);
    }
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(list));
  } catch {
    /* fine: generate again next time */
  }
}

/** Cached list right away, or null if it still has to be built. */
export function cachedDailyAi(level: number, now = new Date()): DailyAi[] | null {
  const key = `${todayKey(now)}-${level}`;
  const hit = memory.get(key) ?? load(key);
  if (hit) memory.set(key, hit);
  return hit;
}

export function dailyAiCastles(level: number, now = new Date()): Promise<DailyAi[]> {
  const day = todayKey(now);
  const key = `${day}-${level}`;
  const hit = cachedDailyAi(level, now);
  if (hit) return Promise.resolve(hit);
  const running = pending.get(key);
  if (running) return running;
  const job = new Promise<DailyAi[]>((resolve, reject) => {
    let worker: Worker | null = null;
    try {
      worker = new AiWorker();
    } catch {
      worker = null;
    }
    if (!worker) {
      try {
        resolve(buildDaily(day, level));
      } catch (e) {
        reject(e);
      }
      return;
    }
    worker.onmessage = (e: MessageEvent<{ ok: boolean; list?: DailyAi[]; error?: string }>) => {
      worker?.terminate();
      if (e.data.ok && e.data.list) resolve(e.data.list);
      else reject(new Error(e.data.error ?? 'AI-slottene feilet'));
    };
    worker.onerror = () => {
      worker?.terminate();
      try {
        resolve(buildDaily(day, level));
      } catch (err) {
        reject(err);
      }
    };
    worker.postMessage({ day, level });
  }).then((list) => {
    memory.set(key, list);
    save(key, list);
    pending.delete(key);
    return list;
  });
  pending.set(key, job);
  return job;
}

export function personalityOf(d: DailyAi) {
  return PERSONALITIES[d.personality];
}
