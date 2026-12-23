// Bytes as text, 8 % smaller than base64: thirteen bits (or fourteen) in every
// two signs. The signs are the printable ones that need no care inside a
// quoted string in a page. (vite.config.ts writes, figures.ts reads.)

const SIGNS = [...Array(94).keys()].map((i) => String.fromCharCode(33 + i)).filter((c) => c !== '"' && c !== '\\' && c !== '<').join('');

export function encode91(b: Uint8Array): string {
  const out: string[] = [];
  let q = 0, n = 0;
  for (const v of b) {
    q |= v << n;
    n += 8;
    if (n > 13) {
      let x = q & 8191;
      if (x > 88) {
        q >>= 13;
        n -= 13;
      } else {
        x = q & 16383;
        q >>= 14;
        n -= 14;
      }
      out.push(SIGNS[x % 91]! + SIGNS[Math.floor(x / 91)]!);
    }
  }
  if (n > 0) out.push(SIGNS[q % 91]! + (n > 7 || q > 90 ? SIGNS[Math.floor(q / 91)]! : ''));
  return out.join('');
}

const VALUE = new Uint8Array(128).fill(255);
[...SIGNS].forEach((c, i) => (VALUE[c.charCodeAt(0)] = i));
export function decode91(s: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(Math.ceil((s.length * 14) / 16) + 2);
  let q = 0, n = 0, v = -1, o = 0;
  for (let i = 0; i < s.length; i++) {
    const c = VALUE[s.charCodeAt(i)]!;
    if (v < 0) {
      v = c;
      continue;
    }
    v += c * 91;
    q |= v << n;
    n += (v & 8191) > 88 ? 13 : 14;
    do {
      out[o++] = q & 255;
      q >>= 8;
      n -= 8;
    } while (n > 7);
    v = -1;
  }
  if (v >= 0) out[o++] = (q | (v << n)) & 255;
  return out.slice(0, o);
}
