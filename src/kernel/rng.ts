/**
 * Deterministic randomness.
 *
 * Two rules make worlds reproducible *and* stable under change:
 *
 *  1. Nothing in the simulation may use Math.random, Date, or engine-dependent maths (see dmath.ts).
 *  2. Streams are forked by *identity*, never by consumption. `rng.fork('river', 12)` always yields the
 *     same stream no matter how many numbers the parent has already produced, so adding a draw in one
 *     system does not reshuffle the rest of the world.
 */

import { dexp, dlog } from './dmath.ts';

export type PathPart = string | number;

/** 128-bit identity of a stream. */
export type RngKey = readonly [number, number, number, number];

function mix(h: number, k: number): number {
  k = Math.imul(k, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  k = Math.imul(k, 0x1b873593);
  h ^= k;
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
}

function fmix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Absorb a path into a 128-bit key. Strings and numbers hash into disjoint domains. */
export function deriveKey(base: RngKey, path: readonly PathPart[]): RngKey {
  let a = base[0] | 0;
  let b = base[1] | 0;
  let c = base[2] | 0;
  let d = base[3] | 0;
  let len = 0;
  const absorb = (k: number): void => {
    a = mix(a, k ^ b);
    b = mix(b, k + c);
    c = mix(c, k ^ d);
    d = mix(d, k + a);
    len++;
  };
  for (const p of path) {
    if (typeof p === 'number') {
      absorb(0x6e756d21);
      if (Number.isInteger(p) && p >= -2147483648 && p <= 4294967295) {
        absorb(p | 0);
        absorb(p < 0 ? 1 : 0);
      } else {
        F64[0] = p;
        absorb(U32[0]!);
        absorb(U32[1]!);
      }
    } else {
      absorb(0x73747221);
      for (let i = 0; i < p.length; i++) absorb(p.charCodeAt(i));
      absorb(p.length);
    }
  }
  a ^= len;
  b ^= len;
  c ^= len;
  d ^= len;
  a = (a + b + c + d) | 0;
  b = (b + a) | 0;
  c = (c + a) | 0;
  d = (d + a) | 0;
  a = fmix(a);
  b = fmix(b ^ 0x9e3779b9);
  c = fmix(c ^ 0x7f4a7c15);
  d = fmix(d ^ 0xf39cc060);
  return [a, b, c, d];
}

const F64 = new Float64Array(1);
const U32 = new Uint32Array(F64.buffer);

const ROOT: RngKey = [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344];

/** xoshiro128** with a stable identity that can be forked. */
export class Rng {
  readonly key: RngKey;
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  private spare = NaN;

  constructor(key: RngKey) {
    this.key = key;
    this.a = key[0] | 0;
    this.b = key[1] | 0;
    this.c = key[2] | 0;
    this.d = key[3] | 0;
    if ((this.a | this.b | this.c | this.d) === 0) this.a = 1;
    for (let i = 0; i < 8; i++) this.u32();
  }

  static of(seed: PathPart, ...path: PathPart[]): Rng {
    return new Rng(deriveKey(ROOT, [seed, ...path]));
  }

  /** A child stream identified by `path`. Independent of how much of this stream has been consumed. */
  fork(...path: PathPart[]): Rng {
    return new Rng(deriveKey(this.key, path));
  }

  /** Uniform unsigned 32-bit integer. */
  u32(): number {
    const b = this.b;
    let r = Math.imul(b, 5);
    r = (r << 7) | (r >>> 25);
    r = Math.imul(r, 9);
    const t = b << 9;
    this.c ^= this.a;
    this.d ^= this.b;
    this.b ^= this.c;
    this.a ^= this.d;
    this.c ^= t;
    this.d = (this.d << 11) | (this.d >>> 21);
    return r >>> 0;
  }

  /** Uniform in [0, 1). */
  float(): number {
    return this.u32() / 4294967296;
  }

  /** Uniform integer in [0, n). Returns 0 when n <= 1. */
  int(n: number): number {
    if (n <= 1) return 0;
    return Math.floor((this.u32() / 4294967296) * n);
  }

  /** Uniform integer in [lo, hi], both ends included. */
  between(lo: number, hi: number): number {
    return lo + this.int(hi - lo + 1);
  }

  /** Uniform float in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + this.float() * (hi - lo);
  }

  chance(p: number): boolean {
    return this.float() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Rng.pick on an empty array');
    return items[this.int(items.length)]!;
  }

  /** Index drawn in proportion to weight. Returns -1 when every weight is zero or the list is empty. */
  weighted(weights: ArrayLike<number>): number {
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += Math.max(0, weights[i]!);
    if (!(total > 0)) return -1;
    let r = this.float() * total;
    let last = -1;
    for (let i = 0; i < weights.length; i++) {
      const w = Math.max(0, weights[i]!);
      if (w === 0) continue;
      last = i;
      r -= w;
      if (r < 0) return i;
    }
    return last;
  }

  pickWeighted<T>(items: readonly T[], weight: (item: T, i: number) => number): T | undefined {
    const i = this.weighted(items.map(weight));
    return i < 0 ? undefined : items[i];
  }

  /** In-place Fisher–Yates shuffle. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = items[i]!;
      items[i] = items[j]!;
      items[j] = t;
    }
    return items;
  }

  /** k distinct items in random order. */
  sample<T>(items: readonly T[], k: number): T[] {
    const copy = items.slice();
    const n = Math.min(k, copy.length);
    for (let i = 0; i < n; i++) {
      const j = i + this.int(copy.length - i);
      const t = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = t;
    }
    copy.length = n;
    return copy;
  }

  /** Standard normal by the Marsaglia polar method, using only exactly-specified arithmetic plus dlog. */
  gauss(mean = 0, sd = 1): number {
    if (!Number.isNaN(this.spare)) {
      const v = this.spare;
      this.spare = NaN;
      return mean + sd * v;
    }
    let u = 0;
    let v = 0;
    let s = 0;
    do {
      u = this.float() * 2 - 1;
      v = this.float() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    const m = Math.sqrt((-2 * dlog(s)) / s);
    this.spare = v * m;
    return mean + sd * u * m;
  }

  /** Exponential with the given mean. */
  exponential(mean: number): number {
    return -mean * dlog(1 - this.float());
  }

  /** Poisson count; Knuth's method below 30, normal approximation above. */
  poisson(lambda: number): number {
    if (lambda <= 0) return 0;
    if (lambda > 30) return Math.max(0, Math.round(this.gauss(lambda, Math.sqrt(lambda))));
    const limit = dexp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= this.float();
    } while (p > limit);
    return k - 1;
  }
}

/** One-shot uniform in [0,1) from an identity, for when a whole stream would be wasteful. */
export function hash01(base: RngKey, ...path: PathPart[]): number {
  return deriveKey(base, path)[0] / 4294967296;
}
