import { buildDaily } from './aiDaily';

self.onmessage = (e: MessageEvent<{ day: string; level: number }>) => {
  const { day, level } = e.data;
  try {
    self.postMessage({ ok: true, list: buildDaily(day, level) });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};
