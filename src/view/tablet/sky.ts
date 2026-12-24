/**
 * How much of an overcast sky each point sees, from horizons in eight directions at growing distances. In a shallow
 * hollow the loss goes with the square of the slope, as it does in nature: soft light hides worn signs just as frontal
 * light does.
 */
import { blur } from './field.ts';

const DIRS = 8;
/** Distances in half-size pixels, and the blur of the heights sampled there. */
const RINGS: readonly [number, number][] = [
  [1.5, 0.5],
  [3.4, 1.1],
  [7.5, 2.4],
  [16, 5],
];

export function skyOf(height: Float32Array, mask: Uint8Array, w: number, h: number, mm: number): Uint8Array {
  const lw = (w + 1) >> 1;
  const lh = (h + 1) >> 1;
  const low = new Float32Array(lw * lh);
  for (let j = 0; j < lh; j++) {
    const a = j * 2 * w;
    const b = Math.min(h - 1, j * 2 + 1) * w;
    for (let i = 0; i < lw; i++) {
      const l = i * 2;
      const r = Math.min(w - 1, l + 1);
      low[j * lw + i] = 0.25 * (height[a + l]! + height[a + r]! + height[b + l]! + height[b + r]!);
    }
  }
  const n = lw * lh;
  const seen = new Float32Array(n);
  const horizon = new Float32Array(n * DIRS);
  const soft = low.slice();
  let done = 0;
  const unit = 1 / (2 * mm);
  for (const [dist, sigma] of RINGS) {
    blur(soft, lw, lh, Math.sqrt(sigma * sigma - done * done));
    done = sigma;
    const k = unit / dist;
    for (let d = 0; d < DIRS; d++) {
      const di = Math.round(dist * COS[d]!);
      const dj = Math.round(dist * COS[(d + 6) % 8]!);
      const off = dj * lw + di;
      const i0 = Math.max(0, -di);
      const i1 = Math.min(lw, lw - di);
      const j0 = Math.max(0, -dj);
      const j1 = Math.min(lh, lh - dj);
      for (let j = j0; j < j1; j++)
        for (let p = j * lw + i0, e = j * lw + i1; p < e; p++) {
          const g = (soft[p + off]! - low[p]!) * k;
          const q = p * DIRS + d;
          if (g > horizon[q]!) horizon[q] = g;
        }
    }
  }
  for (let p = 0, q = 0; p < n; p++) {
    let s = 0;
    for (let d = 0; d < DIRS; d++, q++) {
      const g = horizon[q]!;
      s += (g * g) / (1 + g * g);
    }
    seen[p] = 1 - s / DIRS;
  }
  const out = new Uint8Array(w * h);
  for (let j = 0, p = 0; j < h; j++) {
    const v = Math.min(lh - 1.001, Math.max(0, (j + 0.5) * 0.5 - 0.5));
    const a = (v | 0) * lw;
    const fv = v - (v | 0);
    for (let i = 0; i < w; i++, p++) {
      if (mask[p] === 0) continue;
      const u = Math.min(lw - 1.001, Math.max(0, (i + 0.5) * 0.5 - 0.5));
      const c = u | 0;
      const fu = u - c;
      const q = a + c;
      const t = seen[q]! * (1 - fu) + seen[q + 1]! * fu;
      const b = seen[q + lw]! * (1 - fu) + seen[q + lw + 1]! * fu;
      out[p] = 255 * (t + (b - t) * fv) + 0.5;
    }
  }
  return out;
}

/** cos(k * 45 degrees); the sine is the same list turned by six places. */
const COS = [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1, -Math.SQRT1_2, 0, Math.SQRT1_2];
