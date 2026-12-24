/**
 * What a graphics card needs besides the height field: the colours packed for it, and the object as a body in space for
 * looking at it from the side. That is a net of heights which carries the picture, and a wall from the outline down to the
 * cloth. Straight from above neither can be told from the flat picture.
 */
import { contours } from './contour.ts';
import { blurred } from './field.ts';
import { pyramid, SRGB, type Level } from './shade.ts';
import type { Relief } from './types.ts';

export interface Solid {
  /** Colour (sRGB) and coverage, four bytes per pixel. Colours are weighted by coverage, so that blends stay clean at the outline. */
  coat: Uint8Array;
  /** Roughness, open sky, bare metal and ink, weighted in the same way. */
  stuff: Uint8Array;
  /** Heights at half the resolution of the relief and below, carried on a little way beyond the outline. */
  net: Level[];
  /**
   * Pieces of the outline: two ends, each with x, y and height of the rim (mm), the direction out of the object, and how
   * far the rim juts out there (mm) beyond the outline without its small teeth.
   */
  wall: Float32Array;
}

/** Numbers per piece of wall. */
export const WALL = 12;
/** Teeth smaller than about this many half-size pixels do not go on down the side. */
const TEETH = 5;
/** How far beyond the outline the net goes on, in its own cells. */
const HEM = 7;

export function solidOf(r: Relief): Solid {
  const w = (r.w + 1) >> 1;
  const h = (r.h + 1) >> 1;
  const high = new Float32Array(w * h);
  const cover = new Float32Array(w * h);
  for (let j = 0, p = 0; j < h; j++) {
    const a = j * 2 * r.w;
    const b = Math.min(r.h - 1, j * 2 + 1) * r.w;
    for (let i = 0; i < w; i++, p++) {
      const l = i * 2;
      const e = Math.min(r.w - 1, l + 1);
      const m = r.mask[a + l]! + r.mask[a + e]! + r.mask[b + l]! + r.mask[b + e]!;
      if (m === 0) continue;
      cover[p] = m / 1020;
      high[p] = (r.height[a + l]! * r.mask[a + l]! + r.height[a + e]! * r.mask[a + e]! + r.height[b + l]! * r.mask[b + l]! + r.height[b + e]! * r.mask[b + e]!) / m;
    }
  }
  hem(high, cover, w, h);
  return { ...skinOf(r), net: pyramid(high, w, h, 1), wall: wallOf(r, high, cover, w, h) };
}

function skinOf(r: Relief): { coat: Uint8Array; stuff: Uint8Array } {
  const n = r.w * r.h;
  const coat = new Uint8Array(n * 4);
  const stuff = new Uint8Array(n * 4);
  // Coverage weighs light, not its sRGB number.
  const thin = (v: number, m: number): number => {
    const c = SRGB[v]! * m;
    return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) + 0.5;
  };
  for (let p = 0, q = 0; p < n; p++, q += 4) {
    const m = r.mask[p]!;
    if (m === 0) continue;
    coat[q + 3] = m;
    if (m === 255) {
      coat[q] = r.albedo[p * 3]!;
      coat[q + 1] = r.albedo[p * 3 + 1]!;
      coat[q + 2] = r.albedo[p * 3 + 2]!;
      stuff[q] = r.roughness[p]!;
      stuff[q + 1] = r.sky[p]!;
      stuff[q + 2] = r.metal[p]!;
      stuff[q + 3] = r.ink[p]!;
      continue;
    }
    const k = m / 255;
    coat[q] = thin(r.albedo[p * 3]!, k);
    coat[q + 1] = thin(r.albedo[p * 3 + 1]!, k);
    coat[q + 2] = thin(r.albedo[p * 3 + 2]!, k);
    stuff[q] = r.roughness[p]! * k + 0.5;
    stuff[q + 1] = r.sky[p]! * k + 0.5;
    stuff[q + 2] = r.metal[p]! * k + 0.5;
    stuff[q + 3] = r.ink[p]! * k + 0.5;
  }
  return { coat, stuff };
}

/** Carry heights outwards ring by ring, so that the net does not dip at the outline. */
function hem(high: Float32Array, cover: Float32Array, w: number, h: number): void {
  const known = new Uint8Array(w * h);
  for (let p = 0; p < known.length; p++) if (cover[p]! > 0) known[p] = 1;
  let edge: number[] = [];
  const around = (p: number, visit: (q: number) => void): void => {
    const i = p % w;
    const j = (p - i) / w;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const x = i + di;
        const y = j + dj;
        if ((di !== 0 || dj !== 0) && x >= 0 && y >= 0 && x < w && y < h) visit(y * w + x);
      }
  };
  for (let p = 0; p < known.length; p++)
    if (known[p])
      around(p, (q) => {
        if (known[q] === 0) {
          known[q] = 2;
          edge.push(q);
        }
      });
  for (let ring = 0; ring < HEM && edge.length > 0; ring++) {
    const next: number[] = [];
    const found = edge.map((p) => {
      let s = 0;
      let n = 0;
      around(p, (q) => {
        if (known[q] === 1) {
          s += high[q]!;
          n++;
        }
      });
      return n > 0 ? s / n : 0;
    });
    edge.forEach((p, k) => {
      high[p] = found[k]!;
      known[p] = 1;
    });
    for (const p of edge)
      around(p, (q) => {
        if (known[q] === 0) {
          known[q] = 2;
          next.push(q);
        }
      });
    edge = next;
  }
}

/** The outline cut into short pieces. Ends that meet compute the same height and direction. */
function wallOf(r: Relief, high: Float32Array, cover: Float32Array, w: number, h: number): Float32Array {
  const mm = r.mmPerPixel;
  if (w < 2 || h < 2) return new Float32Array(0);
  const inHalf = (a: Float32Array, x: number, y: number): number => {
    const u = Math.min(w - 1.001, Math.max(0, x / 2 - 0.5));
    const v = Math.min(h - 1.001, Math.max(0, y / 2 - 0.5));
    const i = u | 0;
    const j = v | 0;
    const p = j * w + i;
    const top = a[p]! + (a[p + 1]! - a[p]!) * (u - i);
    const low = a[p + w]! + (a[p + w + 1]! - a[p + w]!) * (u - i);
    return top + (low - top) * (v - j);
  };
  const soft = blurred(cover, w, h, TEETH);
  const softer = blurred(cover, w, h, TEETH * 3);
  const end = (x: number, y: number): number[] => {
    // The way out is where coverage falls, on the whole and not tooth by tooth.
    const gx = inHalf(softer, x - 8, y) - inHalf(softer, x + 8, y);
    const gy = inHalf(softer, x, y - 8) - inHalf(softer, x, y + 8);
    const g = Math.max(1e-6, Math.sqrt(gx * gx + gy * gy));
    // Beside a blurred straight edge coverage is one half; more is a notch and less a tooth.
    const juts = (0.5 - inHalf(soft, x, y)) * TEETH * 2.5 * 2 * mm;
    return [r.x0 + x * mm, r.y0 + y * mm, inHalf(high, x, y), gx / g, gy / g, juts];
  };
  const out: number[] = [];
  for (const loop of contours(r.mask, r.w, r.h, 127.5)) {
    const n = loop.length >> 1;
    let from = end(loop[n * 2 - 2]!, loop[n * 2 - 1]!);
    for (let k = 0; k < n; k++) {
      const to = end(loop[k * 2]!, loop[k * 2 + 1]!);
      out.push(...from, ...to);
      from = to;
    }
  }
  return Float32Array.from(out);
}
