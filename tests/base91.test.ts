import { expect, it } from 'vitest';
import { decode91, encode91 } from '../src/game/base91';

it('bytes survive being text, whatever they are and however many', () => {
  let s = 7;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) >> 16;
  for (const n of [0, 1, 2, 3, 13, 14, 255, 4096, 65537]) for (const f of [() => 0, () => 255, rnd]) {
    const b = Uint8Array.from({ length: n }, () => f() & 255), t = encode91(b);
    expect([...decode91(t)]).toEqual([...b]);
    expect(t).not.toMatch(/["\\<]/);
    if (n > 4000) expect(t.length / n).toBeLessThan(1.24);
  }
});
