// A small sculptor: solid shapes blended together, meshed on a grid and painted.
// Built by forge.py:  gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef float f;
#define MAXR 14
// One shape. World → local by a 3×4 matrix, then the formula for its type.
typedef struct {
  f m[12], scale;             // inverse transform, and what to multiply distances by
  f p[8];                     // shape numbers
  f lo[3], hi[3];             // world box
  f col[3], col2[3];          // colour at the bottom / top of the shape's own axis
  f y0, y1;                   // that axis' range in local space
  f k;                        // blending with the rest of its group
  f d1, d2, d3;               // relief: strength, scale, stretch
  f metal, glow;
  int type, op, group, relief, aux, naux, paintgroup, pad;
} Prim;
enum { CONE, ELL, BOX, TORUS, CYL, LATHE, PLATE, LOFT, VOL };
// Measured bodies: signed distances on a grid (x ≥ 0 half), handed over by flesh.
static struct { const f *d; int n[3]; f o[3], h; } vols[16];
void set_volume(int id, const f *d, int nx, int ny, int nz, const f *o, f h) { vols[id].d = d; vols[id].n[0] = nx; vols[id].n[1] = ny; vols[id].n[2] = nz; memcpy(vols[id].o, o, 12); vols[id].h = h; }
static inline f mx(f a, f b) { return a > b ? a : b; }
static inline f mn(f a, f b) { return a < b ? a : b; }
static inline f cl(f x, f a, f b) { return mx(a, mn(b, x)); }
static inline f ss(f a, f b, f x) { f t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline f hsh(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffffff) / 16777216.f; }
static f ns(f x, f y, f z) {
  int xi = (int)floorf(x), yi = (int)floorf(y), zi = (int)floorf(z); f u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
#define H(a, b, c) hsh(xi + a, yi + b, zi + c)
  f a = H(0,0,0) + u * (H(1,0,0) - H(0,0,0)), b = H(0,1,0) + u * (H(1,1,0) - H(0,1,0)), c = H(0,0,1) + u * (H(1,0,1) - H(0,0,1)), d = H(0,1,1) + u * (H(1,1,1) - H(0,1,1));
#undef H
  a += v * (b - a); c += v * (d - c); return (a + w * (c - a)) * 2 - 1;
}
static f fbm(f x, f y, f z) { return ns(x, y, z) * .55f + ns(x * 2.1f + 7, y * 2.1f, z * 2.1f) * .28f + ns(x * 4.3f, y * 4.3f + 3, z * 4.3f) * .17f; }
static f poly(const f *v, int n, f x, f y, int open) {
  f d = 1e9f, s = 1;
  for (int i = 0, j = n - 1; i < n; j = i++) {
    if (open && i == 0) continue;
    f ex = v[j * 2] - v[i * 2], ey = v[j * 2 + 1] - v[i * 2 + 1], wx = x - v[i * 2], wy = y - v[i * 2 + 1];
    f t = cl((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12f), 0, 1), bx = wx - ex * t, by = wy - ey * t;
    d = mn(d, bx * bx + by * by);
    int c1 = y >= v[i * 2 + 1], c2 = y < v[j * 2 + 1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return (open ? 1 : s) * sqrtf(d);
}
// Rings: y, rx, rz, cx, cz, fold, square
static f loft(const Prim *P, const f *A, f x, f y, f z) {
  const f *r = A + P->aux; int n = P->naux; f th = P->p[0], folds = P->p[1], a0 = P->p[2], a1 = P->p[3], rnd = P->p[4], swirl = P->p[5];
  f yy = cl(y, r[0], r[(n - 1) * 7]); int i = 0; while (i < n - 2 && yy > r[(i + 1) * 7]) i++;
  const f *q = r + i * 7, *w = q + 7; f h = w[0] - q[0], t = h > 1e-6f ? (yy - q[0]) / h : 0;
  // Smooth through the rings (Hermite with clamped slopes).
  f v[7];
  for (int c = 1; c < 7; c++) {
    f m0 = i > 0 ? (w[c] - r[(i - 1) * 7 + c]) / (w[0] - r[(i - 1) * 7] + 1e-9f) : (w[c] - q[c]) / (h + 1e-9f);
    f m1 = i < n - 2 ? (r[(i + 2) * 7 + c] - q[c]) / (r[(i + 2) * 7] - q[0] + 1e-9f) : (w[c] - q[c]) / (h + 1e-9f);
    f t2 = t * t, t3 = t2 * t; v[c] = (2 * t3 - 3 * t2 + 1) * q[c] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * w[c] + (t3 - t2) * h * m1;
  }
  f px = x - v[3], pz = z - v[4], a = atan2f(px, pz), l = sqrtf(px * px + pz * pz) + 1e-9f;
  f e = mx(v[6], 2.f), ux = fabsf(px / l) / mx(v[1], 1e-4f), uz = fabsf(pz / l) / mx(v[2], 1e-4f);
  f R = e < 2.02f ? 1 / sqrtf(ux * ux + uz * uz) : powf(powf(ux, e) + powf(uz, e), -1 / e);
  if (v[5] != 0) { f s = a * folds + swirl * y; f g = sinf(s + 1.3f * sinf(a * 3 + y * 2)); R *= 1 + v[5] * (g > 0 ? g : g * .55f); }
  f sl = h > 1e-6f ? (w[1] - q[1]) / h : 0, sl2 = h > 1e-6f ? (w[2] - q[2]) / h : 0; sl = mx(fabsf(sl), fabsf(sl2));
  f d = (l - R) / sqrtf(1 + mn(sl * sl, 9));
  if (th > 0) d = fabsf(d + th * .5f) - th * .5f;
  if (a1 > a0) { // only part of the way round; angle 0 is the front
    f c = (a0 + a1) * .5f, hw = (a1 - a0) * .5f, q2 = a - c; while (q2 > 3.14159265f) q2 -= 6.2831853f; while (q2 < -3.14159265f) q2 += 6.2831853f;
    d = mx(d, (fabsf(q2) - hw) * l);
  }
  f dy = mx(r[0] - y, y - r[(n - 1) * 7]) + rnd; d += rnd;
  return mn(mx(d, dy), 0) + sqrtf(mx(d, 0) * mx(d, 0) + mx(dy, 0) * mx(dy, 0)) - rnd;
}
static f vol(const Prim *P, const f *A, f x, f y, f z) {
  int id = (int)P->p[0]; const f *D = vols[id].d; const int *n = vols[id].n; f q[3] = { fabsf(x), y, z }, over = 0; int i[3]; f t[3];
  for (int c = 0; c < 3; c++) { f u = (q[c] - vols[id].o[c]) / vols[id].h, v = cl(u, 0, n[c] - 1.001f); over += (u - v) * (u - v); i[c] = (int)v; t[c] = v - i[c]; }
  long a = ((long)i[2] * n[1] + i[1]) * n[0] + i[0], dy = n[0], dz = (long)n[0] * n[1];
  #define LX(k) (D[k] + (D[(k) + 1] - D[k]) * t[0])
  f lo = LX(a) + (LX(a + dy) - LX(a)) * t[1], hi = LX(a + dz) + (LX(a + dz + dy) - LX(a + dz)) * t[1];
  #undef LX
  f d = lo + (hi - lo) * t[2] + sqrtf(over) * vols[id].h - P->p[1];
  if (P->p[3] != 0) { f g = atan2f(x, z), s = sinf(g * P->p[4] + 1.3f * sinf(g * 3 + y * 7)); d -= P->p[3] * (s > 0 ? s : s * .5f); }
  if (P->naux >= 6) { const f *b = A + P->aux; f rnd = P->p[2], e = mx(mx(b[0] - x, x - b[3]), mx(mx(b[1] - y, y - b[4]), mx(b[2] - z, z - b[5]))) + rnd; d += rnd; d = mn(mx(d, e), 0) + sqrtf(mx(d, 0) * mx(d, 0) + mx(e, 0) * mx(e, 0)) - rnd; }
  return d;
}
static f shape(const Prim *P, const f *A, f X, f Y, f Z, f *ly) {
  const f *m = P->m, *p = P->p; f x = m[0] * X + m[1] * Y + m[2] * Z + m[3], y = m[4] * X + m[5] * Y + m[6] * Z + m[7], z = m[8] * X + m[9] * Y + m[10] * Z + m[11], d = 0;
  *ly = y;
  switch (P->type) {
    case CONE: { // from the origin up to y = h, radii r1, r2
      f h = p[0], r1 = p[1], r2 = p[2], qx = sqrtf(x * x + z * z), b = (r1 - r2) / h, a = sqrtf(mx(0, 1 - b * b)), k = -b * qx + a * y;
      d = k < 0 ? sqrtf(qx * qx + y * y) - r1 : k > a * h ? sqrtf(qx * qx + (y - h) * (y - h)) - r2 : qx * a + y * b - r1; break; }
    case ELL: { f a = x / p[0], b = y / p[1], c = z / p[2], k0 = sqrtf(a * a + b * b + c * c), e = x / (p[0] * p[0]), g = y / (p[1] * p[1]), h = z / (p[2] * p[2]), k1 = sqrtf(e * e + g * g + h * h);
      d = k0 < 1e-3f ? -mn(p[0], mn(p[1], p[2])) : k0 * (k0 - 1) / k1; break; }
    case BOX: { f tp = 1 + p[4] * (y / (p[1] + 1e-6f)); f a = fabsf(x) - p[0] * tp + p[3], b = fabsf(y) - p[1] + p[3], c = fabsf(z) - p[2] * tp + p[3];
      d = sqrtf(mx(a, 0) * mx(a, 0) + mx(b, 0) * mx(b, 0) + mx(c, 0) * mx(c, 0)) + mn(mx(a, mx(b, c)), 0) - p[3]; break; }
    case TORUS: { f a = sqrtf(x * x + z * z); if (p[2] > 0) { // an arc open at the back
        f g = atan2f(x, z); if (fabsf(g) > p[2]) { f s = g > 0 ? p[2] : -p[2]; f dx = x - sinf(s) * p[0], dz = z - cosf(s) * p[0]; d = sqrtf(dx * dx + y * y + dz * dz) - p[1]; break; } }
      a -= p[0]; d = sqrtf(a * a + y * y * p[3]) - p[1]; break; }
    case CYL: { f h = p[0], t = cl(y / h, 0, 1), r = p[1] + (p[2] - p[1]) * t, a = (sqrtf(x * x + z * z) - r) / sqrtf(1 + (p[1] - p[2]) * (p[1] - p[2]) / (h * h)) + p[3], b = fabsf(y - h * .5f) - h * .5f + p[3];
      d = mn(mx(a, b), 0) + sqrtf(mx(a, 0) * mx(a, 0) + mx(b, 0) * mx(b, 0)) - p[3]; break; }
    case LATHE: { f a = sqrtf(x * x + z * z); if (p[2] > 0) { f g = atan2f(x, z); a *= 1 + p[3] * cosf(g * p[2]); }
      d = p[0] > 0 ? poly(A + P->aux, P->naux, a, y, 1) - p[0] : poly(A + P->aux, P->naux, a, y, 0) - p[1];
      break; }
    case PLATE: { // flat outline in x,y; thickness p0, thinning to an edge over p1; curve p2 bends it round the y axis
      f zz = z; if (p[2] != 0) zz += x * x * p[2]; if (p[4] != 0) zz += y * y * p[4];
      f q = poly(A + P->aux, P->naux, x, y, 0); f th = p[0]; if (p[1] > 0) th *= .12f + .88f * ss(0, 1, cl(-q / p[1], 0, 1));
      f a = q + p[3], b = fabsf(zz) - th + p[3]; d = mn(mx(a, b), 0) + sqrtf(mx(a, 0) * mx(a, 0) + mx(b, 0) * mx(b, 0)) - p[3];
      if (p[2] != 0 || p[4] != 0) d *= .8f; break; }
    case LOFT: d = loft(P, A, x, y, z); break;
    case VOL: d = vol(P, A, x, y, z); break;
  }
  d *= P->scale;
  if (P->relief && d < .06f + P->d1) {
    f s = P->d2, r = 0;
    switch (P->relief) {
      case 1: r = fbm(x * s, y * s, z * s); break;                                   // lumps
      case 2: r = 1 - 2 * fabsf(ns(x * s, y * s * P->d3, z * s)); r += .5f * ns(x * s * 2.3f, y * s * 2.3f * P->d3, z * s * 2.3f); break; // strands along y
      case 3: { f u = x * s, v = y * s * .8f, a = atan2f(x, z) * P->d3; int row = (int)floorf(v); f fx = a + (row & 1) * .5f; fx -= floorf(fx); fx -= .5f; f fy = v - row; r = 1 - 2 * fabsf(fx) - (1 - fy) * .9f; (void)u; break; } // scales
      case 4: r = sinf(y * s + 1.5f * ns(x * 9, y * 5, z * 9)); r = r > 0 ? r : r * .4f; break; // wrinkles across
      case 5: { f a = ns(x * s, y * s, z * s); r = a > .1f ? 1 : ss(-.1f, .1f, a); break; } // chips
      case 7: { f a = fabsf(ns(x * s, y * s, z * s) + .3f * ns(x * s * 3, y * s * 3, z * s * 3)), m = ss(.05f, .25f, ns(x * s * .6f + 9, y * s * .6f, z * s * .6f)); r = -(1 - ss(0, .07f, a)) * m + .45f * fbm(x * s * 1.4f, y * s * 1.4f, z * s * 1.4f); break; } // worn stone with a few cracks
      case 6: r = -powf(fabsf(sinf(y * s)), 24); break;                                // bands
    }
    d -= r * P->d1;
  }
  return d;
}
static inline f smin(f a, f b, f k, f *h) { if (k <= 1e-5f) { *h = b < a; return mn(a, b); } f e = mx(k - fabsf(a - b), 0) / k; *h = b < a ? 1 - e * e * .5f : e * e * .5f; return mn(a, b) - e * e * k * .25f; }
#define MAXG 64
typedef struct { f d, col[3], metal, glow; int group; } Hit;
static void eval(const Prim *P, const int *list, int n, const f *A, f X, f Y, f Z, Hit *out, int want) {
  f gd[MAXG]; f gc[MAXG][5]; unsigned long long used = 0; f ly;
  for (int q = 0; q < n; q++) {
    const Prim *p = P + list[q]; int g = p->group; unsigned long long bit = 1ull << g;
    if (p->op == 2) continue;
    f d = shape(p, A, X, Y, Z, &ly), h; f c[5];
    if (want) { f t = p->y1 > p->y0 ? cl((ly - p->y0) / (p->y1 - p->y0), 0, 1) : .5f; for (int i = 0; i < 3; i++) c[i] = p->col[i] + (p->col2[i] - p->col[i]) * t; c[3] = p->metal; c[4] = p->glow; }
    if (p->op == 0) {
      if (!(used & bit)) { used |= bit; gd[g] = d; if (want) memcpy(gc[g], c, sizeof c); continue; }
      gd[g] = smin(gd[g], d, p->k, &h); if (want) for (int i = 0; i < 5; i++) gc[g][i] += (c[i] - gc[g][i]) * h;
    } else if (used & bit) { // carve
      f s = -smin(-gd[g], d, p->k, &h); if (want && p->pad) for (int i = 0; i < 5; i++) gc[g][i] += (c[i] - gc[g][i]) * h; gd[g] = s;
    }
  }
  f best = 1e9f; int bg = -1; for (int g = 0; g < MAXG; g++) if (used >> g & 1 && gd[g] < best) { best = gd[g]; bg = g; }
  out->d = best; out->group = bg; if (!want || bg < 0) return;
  memcpy(out->col, gc[bg], 12); out->metal = gc[bg][3]; out->glow = gc[bg][4];
  for (int q = 0; q < n; q++) { const Prim *p = P + list[q]; if (p->op != 2 || (p->paintgroup >= 0 && p->paintgroup != bg)) continue;
    f d = shape(p, A, X, Y, Z, &ly), a = 1 - ss(-p->k, p->k, d), t = p->y1 > p->y0 ? cl((ly - p->y0) / (p->y1 - p->y0), 0, 1) : .5f; if (a <= 0) continue;
    for (int i = 0; i < 3; i++) out->col[i] += (p->col[i] + (p->col2[i] - p->col[i]) * t - out->col[i]) * a; if (p->metal >= 0) out->metal += (p->metal - out->metal) * a; if (p->glow >= 0) out->glow += (p->glow - out->glow) * a; }
}
int prim_size(void) { return sizeof(Prim); }
void grid(const Prim *P, int n, const f *A, const f *o, f h, int nx, int ny, int nz, f *out) {
  const int B = 8; f band = h * 3;
  #pragma omp parallel for schedule(dynamic) collapse(2)
  for (int bz = 0; bz < nz; bz += B) for (int by = 0; by < ny; by += B) for (int bx = 0; bx < nx; bx += B) {
    int list[1024], m = 0, solid = 0; f lo[3] = { o[0] + bx * h - band, o[1] + by * h - band, o[2] + bz * h - band }, hi[3]; for (int i = 0; i < 3; i++) hi[i] = lo[i] + (B - 1) * h + 2 * band;
    for (int i = 0; i < n && m < 1024; i++) { const Prim *p = P + i; if (p->op == 2) continue; int in = 1; for (int c = 0; c < 3; c++) if (p->lo[c] - p->k > hi[c] || p->hi[c] + p->k < lo[c]) in = 0; if (in) { list[m++] = i; solid |= p->op == 0; } }
    if (solid) { Hit c; eval(P, list, m, A, o[0] + (bx + 3.5f) * h, o[1] + (by + 3.5f) * h, o[2] + (bz + 3.5f) * h, &c, 0); if (c.d > h * 11 + .03f) solid = 0; }
    for (int z = bz; z < mn(nz, bz + B); z++) for (int y = by; y < mn(ny, by + B); y++) for (int x = bx; x < mn(nx, bx + B); x++) {
      f v = band * 4; if (solid) { Hit c; eval(P, list, m, A, o[0] + x * h, o[1] + y * h, o[2] + z * h, &c, 0); v = c.d; }
      out[((long)z * ny + y) * nx + x] = v;
    }
  }
}
static int near(const Prim *P, int n, f x, f y, f z, f r, int *list) { int m = 0; for (int i = 0; i < n && m < 1024; i++) { const Prim *p = P + i; f k = p->k + r; if (x > p->lo[0] - k && x < p->hi[0] + k && y > p->lo[1] - k && y < p->hi[1] + k && z > p->lo[2] - k && z < p->hi[2] + k) list[m++] = i; } return m; }
static f dist(const Prim *P, const int *l, int m, const f *A, f x, f y, f z) { Hit h; eval(P, l, m, A, x, y, z, &h, 0); return h.d; }
static void grad(const Prim *P, const int *l, int m, const f *A, const f *p, f e, f *g) {
  static const f T[4][3] = { { 1, -1, -1 }, { -1, -1, 1 }, { -1, 1, -1 }, { 1, 1, 1 } }; g[0] = g[1] = g[2] = 0;
  for (int i = 0; i < 4; i++) { f d = dist(P, l, m, A, p[0] + T[i][0] * e, p[1] + T[i][1] * e, p[2] + T[i][2] * e); for (int c = 0; c < 3; c++) g[c] += T[i][c] * d; }
  f q = 1 / sqrtf(g[0] * g[0] + g[1] * g[1] + g[2] * g[2] + 1e-20f); for (int c = 0; c < 3; c++) g[c] *= q;
}
// Points on (or near) the surface → pulled onto it, with normals. e = how fine.
void settle(const Prim *P, int n, const f *A, int N, f *pts, f *nor, f e, int steps) {
  #pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < N; i++) { int l[1024]; f *p = pts + i * 3, g[3]; int m = near(P, n, p[0], p[1], p[2], .05f, l);
    if (!m) continue;
    for (int s = 0; s < steps; s++) { f d = dist(P, l, m, A, p[0], p[1], p[2]); grad(P, l, m, A, p, e, g); d = cl(d, -.01f, .01f); for (int c = 0; c < 3; c++) p[c] -= g[c] * d * .8f; }
    grad(P, l, m, A, p, e, g); memcpy(nor + i * 3, g, 12); }
}
// out per point: r g b metal glow ao ao_wide curv nx ny nz group
void bake(const Prim *P, int n, const f *A, int N, const f *pts, const f *nor, f *out) {
  #pragma omp parallel for schedule(dynamic, 512)
  for (int i = 0; i < N; i++) { int l[1024]; f p[3] = { pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2] }, g[3]; const f *w = nor + i * 3; f *o = out + i * 12; int m = near(P, n, p[0], p[1], p[2], .16f, l);
    if (!m) { memset(o, 0, 48); continue; }
    // Find the surface along the mesh normal.
    for (int s = 0; s < 4; s++) { f d = dist(P, l, m, A, p[0], p[1], p[2]); d = cl(d, -.012f, .012f); for (int c = 0; c < 3; c++) p[c] -= w[c] * d * .85f; }
    grad(P, l, m, A, p, .0011f, g);
    Hit h; f q[3]; for (int c = 0; c < 3; c++) q[c] = p[c] - g[c] * .0008f; eval(P, l, m, A, q[0], q[1], q[2], &h, 1);
    memcpy(o, h.col, 12); o[3] = h.metal; o[4] = h.glow;
    f a = 0, wt = 0; static const f T1[5] = { .004f, .009f, .017f, .03f, .05f };
    for (int s = 0; s < 5; s++) { f t = T1[s], d = dist(P, l, m, A, p[0] + g[0] * t, p[1] + g[1] * t, p[2] + g[2] * t), k = 1.f / (s + 1.4f); a += k * cl(d / t, 0, 1); wt += k; }
    o[5] = a / wt;
    // Wide shadow: a few rays leaning out from the normal and up.
    f b = 0; static const f D[7][3] = { { 0, 1, 0 }, { .8f, .5f, .2f }, { -.8f, .5f, .2f }, { .2f, .5f, .8f }, { -.2f, .5f, -.8f }, { .1f, -.3f, .9f }, { 0, .9f, .4f } };
    for (int s = 0; s < 7; s++) { f v[3], q2 = 0; for (int c = 0; c < 3; c++) { v[c] = D[s][c] + g[c] * 1.1f; q2 += v[c] * v[c]; } q2 = 1 / sqrtf(q2 + 1e-9f); f r = 1, t = .012f;
      for (int k = 0; k < 7; k++) { f d = dist(P, l, m, A, p[0] + v[0] * q2 * t, p[1] + v[1] * q2 * t, p[2] + v[2] * q2 * t); r = mn(r, mx(0, d) * 5 / t); t += cl(d, .008f, .04f); if (r < .02f || t > .16f) break; } b += r; }
    o[6] = b / 7;
    f c0 = 0, e = .0045f; for (int c = 0; c < 3; c++) for (int s = -1; s <= 1; s += 2) { f v[3] = { p[0], p[1], p[2] }; v[c] += s * e; c0 += dist(P, l, m, A, v[0], v[1], v[2]); }
    o[7] = cl((c0 / 6 - dist(P, l, m, A, p[0], p[1], p[2])) / (e * e) * .02f, -1, 1);
    memcpy(o + 8, g, 12); o[11] = h.group;
  }
}
// Shadow from everything round about, for a piece that was meshed on its own.
void shadow(const Prim *P, int n, const f *A, int N, const f *pts, const f *nor, f *out) {
  #pragma omp parallel for schedule(dynamic, 512)
  for (int i = 0; i < N; i++) { int l[1024]; const f *p = pts + i * 3, *g = nor + i * 3; int m = near(P, n, p[0], p[1], p[2], .16f, l); f a = 0, wt = 0; static const f T1[5] = { .006f, .012f, .022f, .036f, .06f };
    for (int s = 0; s < 5; s++) { f t = T1[s], d = m ? dist(P, l, m, A, p[0] + g[0] * t, p[1] + g[1] * t, p[2] + g[2] * t) : t, k = 1.f / (s + 1.4f); a += k * cl(d / t, 0, 1); wt += k; }
    out[i] = a / wt; }
}
// Distance from each point to every shape, and where along the shape's axis it is.
void reach(const Prim *P, int n, const f *A, int N, const f *pts, f *d, f *t) {
  #pragma omp parallel for
  for (int i = 0; i < N; i++) for (int j = 0; j < n; j++) { f y; d[(long)i * n + j] = shape(P + j, A, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], &y); t[(long)i * n + j] = P[j].y1 > P[j].y0 ? cl((y - P[j].y0) / (P[j].y1 - P[j].y0), 0, 1) : .5f; }
}
// Texture space → surface: which point and normal belongs to each texel.
void raster(int nt, const int *tri, const f *uv, const f *pos, const f *nor, int S, f *P, f *N, unsigned char *mask, int *who) {
  for (int t = 0; t < nt; t++) { const int *v = tri + t * 3; f x[3], y[3]; for (int i = 0; i < 3; i++) { x[i] = uv[v[i] * 2] * S - .5f; y[i] = uv[v[i] * 2 + 1] * S - .5f; }
    f ar = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (fabsf(ar) < 1e-9f) continue;
    int x0 = floorf(mn(x[0], mn(x[1], x[2]))) - 1, x1 = ceilf(mx(x[0], mx(x[1], x[2]))) + 1, y0 = floorf(mn(y[0], mn(y[1], y[2]))) - 1, y1 = ceilf(mx(y[0], mx(y[1], y[2]))) + 1;
    for (int j = mx(0, y0); j <= mn(S - 1, y1); j++) for (int i = mx(0, x0); i <= mn(S - 1, x1); i++) {
      f a = ((x[1] - i) * (y[2] - j) - (x[2] - i) * (y[1] - j)) / ar, b = ((x[2] - i) * (y[0] - j) - (x[0] - i) * (y[2] - j)) / ar, c = 1 - a - b, m = mn(a, mn(b, c)); long q = (long)j * S + i;
      f lim = -1.2f / sqrtf(fabsf(ar)); if (m < lim) continue; int in = m >= -1e-4f; if (!in && mask[q]) continue; if (in && mask[q] == 2) continue;
      a = cl(a, 0, 1); b = cl(b, 0, 1); c = cl(c, 0, 1); f s = 1 / (a + b + c); a *= s; b *= s; c *= s; mask[q] = in ? 2 : 1; who[q] = t;
      for (int k = 0; k < 3; k++) { P[q * 3 + k] = a * pos[v[0] * 3 + k] + b * pos[v[1] * 3 + k] + c * pos[v[2] * 3 + k]; N[q * 3 + k] = a * nor[v[0] * 3 + k] + b * nor[v[1] * 3 + k] + c * nor[v[2] * 3 + k]; }
    } }
}
// Plain picture of a finished mesh: screen x,y,depth per corner, texture lookup, soft light.
void picture(int nt, const int *tri, const f *xyz, const f *uv, const f *nor, const unsigned char *tex, int S, const unsigned char *msk, int W, int H, unsigned char *out, f *zb) {
  for (int t = 0; t < nt; t++) { const int *v = tri + t * 3; const f *a = xyz + v[0] * 3, *b = xyz + v[1] * 3, *c = xyz + v[2] * 3; f ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (ar >= 0) continue; // y is down
    int x0 = mx(0, floorf(mn(a[0], mn(b[0], c[0])))), x1 = mn(W - 1, ceilf(mx(a[0], mx(b[0], c[0])))), y0 = mx(0, floorf(mn(a[1], mn(b[1], c[1])))), y1 = mn(H - 1, ceilf(mx(a[1], mx(b[1], c[1]))));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { f u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / ar, w = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / ar, q = 1 - u - w; if (u < 0 || w < 0 || q < 0) continue;
      f z = u * a[2] + w * b[2] + q * c[2]; long o = (long)y * W + x; if (z <= zb[o]) continue; zb[o] = z;
      f tu = u * uv[v[0] * 2] + w * uv[v[1] * 2] + q * uv[v[2] * 2], tv = u * uv[v[0] * 2 + 1] + w * uv[v[1] * 2 + 1] + q * uv[v[2] * 2 + 1]; int px = cl(tu * S, 0, S - 1), py = cl(tv * S, 0, S - 1); const unsigned char *k = tex + ((long)py * S + px) * 3;
      f n[3]; for (int i = 0; i < 3; i++) n[i] = u * nor[v[0] * 3 + i] + w * nor[v[1] * 3 + i] + q * nor[v[2] * 3 + i]; f l = .72f + .38f * mx(0, n[0] * -.35f + n[1] * .55f + n[2] * .75f); if (msk && msk[((long)py * S + px) * 3 + 1] > 90) l = 1.15f;
      for (int i = 0; i < 3; i++) out[o * 3 + i] = cl(k[i] * l, 0, 255); } }
}
// A closed mesh → signed distance on a grid, right within `band` of the surface (1e9 elsewhere).
static f tdist(const f *p, const f *a, const f *b, const f *c, f *w) { // closest point on a triangle; w: barycentric
  f ab[3], ac[3], ap[3]; for (int i = 0; i < 3; i++) { ab[i] = b[i] - a[i]; ac[i] = c[i] - a[i]; ap[i] = p[i] - a[i]; }
  #define D3(u, v) ((u)[0] * (v)[0] + (u)[1] * (v)[1] + (u)[2] * (v)[2])
  f d1 = D3(ab, ap), d2 = D3(ac, ap), v = 0, q = 0; f bp[3], cp[3]; for (int i = 0; i < 3; i++) { bp[i] = p[i] - b[i]; cp[i] = p[i] - c[i]; } f d3 = D3(ab, bp), d4 = D3(ac, bp), d5 = D3(ab, cp), d6 = D3(ac, cp);
  f vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  if (d1 <= 0 && d2 <= 0) {} else if (d3 >= 0 && d4 <= d3) v = 1; else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3); else if (d6 >= 0 && d5 <= d6) q = 1; else if (vb <= 0 && d2 >= 0 && d6 <= 0) q = d2 / (d2 - d6);
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { q = (d4 - d3) / ((d4 - d3) + (d5 - d6)); v = 1 - q; } else { f dn = 1 / (va + vb + vc); v = vb * dn; q = vc * dn; }
  f s = 0; for (int i = 0; i < 3; i++) { f e = p[i] - (a[i] + ab[i] * v + ac[i] * q); s += e * e; } w[0] = 1 - v - q; w[1] = v; w[2] = q; return s;
}
void mesh_volume(int nt, const int *tri, const f *V, const f *N, const f *o, f h, int nx, int ny, int nz, f band, f *out) {
  long total = (long)nx * ny * nz; f *best = malloc(total * sizeof(f)); for (long i = 0; i < total; i++) { best[i] = 1e18f; out[i] = 1e9f; }
  int n[3] = { nx, ny, nz };
  #pragma omp parallel
  { extern int omp_get_thread_num(void), omp_get_num_threads(void); int me = omp_get_thread_num(), all = omp_get_num_threads();
    for (int t = 0; t < nt; t++) { const f *a = V + tri[t * 3] * 3, *b = V + tri[t * 3 + 1] * 3, *c = V + tri[t * 3 + 2] * 3; int lo[3], hi[3], skip = 0;
      for (int k = 0; k < 3; k++) { lo[k] = mx(0, floorf((mn(a[k], mn(b[k], c[k])) - band - o[k]) / h)); hi[k] = mn(n[k] - 1, ceilf((mx(a[k], mx(b[k], c[k])) + band - o[k]) / h)); if (lo[k] > hi[k]) skip = 1; } if (skip) continue;
      for (int z = lo[2]; z <= hi[2]; z++) { if (z % all != me) continue; for (int y = lo[1]; y <= hi[1]; y++) for (int x = lo[0]; x <= hi[0]; x++) {
        f p[3] = { o[0] + x * h, o[1] + y * h, o[2] + z * h }, w[3], d = tdist(p, a, b, c, w); long i = ((long)z * ny + y) * nx + x; if (d > band * band || d >= best[i]) continue; best[i] = d;
        f s = 0; for (int k = 0; k < 3; k++) s += (p[k] - (w[0] * a[k] + w[1] * b[k] + w[2] * c[k])) * (w[0] * N[tri[t * 3] * 3 + k] + w[1] * N[tri[t * 3 + 1] * 3 + k] + w[2] * N[tri[t * 3 + 2] * 3 + k]); out[i] = (s < 0 ? -1 : 1) * sqrtf(d); } } } }
  free(best);
}
