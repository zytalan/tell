import type { Rng } from './rng.ts';

/** Seeded 3-D simplex noise in roughly [-1, 1], plus the usual fractal sums. */
export class Noise3 {
  private readonly perm: Uint8Array;

  constructor(rng: Rng) {
    const p: number[] = [];
    for (let i = 0; i < 256; i++) p.push(i);
    rng.shuffle(p);
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255]!;
  }

  at(x: number, y: number, z: number): number {
    const perm = this.perm;
    const s = (x + y + z) / 3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) / 6;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);

    let i1 = 0, j1 = 0, k1 = 0, i2 = 0, j2 = 0, k2 = 0;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; i2 = 1; j2 = 1; }
      else if (x0 >= z0) { i1 = 1; i2 = 1; k2 = 1; }
      else { k1 = 1; i2 = 1; k2 = 1; }
    } else if (y0 < z0) { k1 = 1; j2 = 1; k2 = 1; }
    else if (x0 < z0) { j1 = 1; j2 = 1; k2 = 1; }
    else { j1 = 1; i2 = 1; j2 = 1; }

    const G = 1 / 6;
    const x1 = x0 - i1 + G, y1 = y0 - j1 + G, z1 = z0 - k1 + G;
    const x2 = x0 - i2 + 2 * G, y2 = y0 - j2 + 2 * G, z2 = z0 - k2 + 2 * G;
    const x3 = x0 - 0.5, y3 = y0 - 0.5, z3 = z0 - 0.5;
    const ii = i & 255, jj = j & 255, kk = k & 255;

    let n = 0;
    n += corner(perm[ii + perm[jj + perm[kk]!]!]!, x0, y0, z0);
    n += corner(perm[ii + i1 + perm[jj + j1 + perm[kk + k1]!]!]!, x1, y1, z1);
    n += corner(perm[ii + i2 + perm[jj + j2 + perm[kk + k2]!]!]!, x2, y2, z2);
    n += corner(perm[ii + 1 + perm[jj + 1 + perm[kk + 1]!]!]!, x3, y3, z3);
    return 32 * n;
  }

  /** Fractal Brownian motion normalised to about [-1, 1]. */
  fbm(x: number, y: number, z: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let a = 1, f = 1, s = 0, t = 0;
    for (let o = 0; o < octaves; o++) {
      s += a * this.at(x * f, y * f, z * f);
      t += a;
      a *= gain;
      f *= lacunarity;
    }
    return s / t;
  }

  /** Ridged multifractal in [0, 1], sharp along the ridges. */
  ridged(x: number, y: number, z: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let a = 1, f = 1, s = 0, t = 0, prev = 1;
    for (let o = 0; o < octaves; o++) {
      let v = 1 - Math.abs(this.at(x * f, y * f, z * f));
      v *= v;
      s += a * v * prev;
      t += a;
      prev = v;
      a *= gain;
      f *= lacunarity;
    }
    return s / t;
  }
}

function corner(hash: number, x: number, y: number, z: number): number {
  let t = 0.6 - x * x - y * y - z * z;
  if (t < 0) return 0;
  t *= t;
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return t * t * (((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v));
}
