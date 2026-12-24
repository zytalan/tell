/**
 * The optics shared by both renderers: where the lamp hangs, how bright it is, how film turns light into tone, and the
 * height pyramid that makes shadow marching cheap. The software renderer calls this directly; the shader is written to
 * the same formulas and takes the same numbers as uniforms.
 */
import { clamp, dcos, DEG, dpow, dsin } from '../../kernel/index.ts';
import type { Fabric, Relief } from './types.ts';

export type Mode = 'photo' | 'gloss' | 'height' | 'infrared';

/** Height samples per pixel on the way to the lamp. */
export const STEPS = 24;
/** Distance of the lamp from the middle of the object in units of the object's half diagonal. */
export const LAMP_DISTANCE = 3.6;
/** Half the angle under which the lamp is seen, in radians: sets how soft shadows are. */
export const LAMP_RADIUS = 0.055;

/** Warm lamp, cool room. Linear RGB. */
export const LAMP: readonly [number, number, number] = [1.03, 1.0, 0.94];
export const ROOM: readonly [number, number, number] = [0.86, 0.96, 1.12];
export const ROOM_LEVEL = 0.07;
/** Metal shows the room itself instead of scattering it. */
export const METAL_ROOM = 2.5;

/** Where to look for a lit wall behind a shadow, in steps of the first shadow sample, and how much light it returns. */
export const BEHIND: readonly number[] = [2.5, 6, 14, 32];
export const BOUNCE = 0.2;

/** The photographer opens the aperture as the light gets lower, but not all the way. */
export const exposure = (sinElevation: number): number => 1.42 / (sinElevation + 0.34);

export interface Lamp {
  /** Position in object millimetres. */
  x: number;
  y: number;
  z: number;
  /** Brightness after exposure, at the middle of the object. */
  power: number;
  /** Distance from the middle of the object and half the object's diagonal, in mm. */
  reach: number;
  half: number;
}

/** Hang the lamp: `azimuth` in degrees clockwise from the top of the object, `elevation` in degrees above its face. */
export function hang(r: Relief, azimuth: number, elevation: number): Lamp {
  const el = clamp(elevation, 2, 90) * DEG;
  const az = azimuth * DEG;
  const spanX = r.w * r.mmPerPixel;
  const spanY = r.h * r.mmPerPixel;
  const half = 0.5 * Math.sqrt(spanX * spanX + spanY * spanY);
  const reach = half * LAMP_DISTANCE;
  return {
    x: r.x0 + spanX / 2 + reach * dcos(el) * dsin(az),
    y: r.y0 + spanY / 2 - reach * dcos(el) * dcos(az),
    z: faceLevel(r) + reach * dsin(el),
    power: exposure(dsin(el)),
    reach,
    half,
  };
}

/** Typical height of the face: what the lamp's elevation is measured from. */
function faceLevel(r: Relief): number {
  let s = 0;
  let n = 0;
  for (let p = 0; p < r.height.length; p += 97)
    if (r.mask[p]! > 0) {
      s += r.height[p]!;
      n++;
    }
  return n > 0 ? s / n : 0;
}

/** Distances at which the way to the lamp is sampled, growing geometrically: fine near by, coarse far off. */
export function stride(start: number, far: number): number[] {
  const ratio = dpow(far / start, 1 / (STEPS - 1));
  const out: number[] = [];
  for (let k = 0, t = start; k < STEPS; k++, t *= ratio) out.push(t);
  return out;
}

/** Reflection of each substance straight down, and how much light it lets in and out again sideways. */
export const OPTICS: Record<Fabric, { f0: number; rough: number; glow: number }> = {
  clay: { f0: 0.03, rough: 0.55, glow: 0 },
  pottery: { f0: 0.035, rough: 0.5, glow: 0 },
  limestone: { f0: 0.03, rough: 0.55, glow: 0 },
  sandstone: { f0: 0.03, rough: 0.6, glow: 0 },
  basalt: { f0: 0.04, rough: 0.5, glow: 0 },
  diorite: { f0: 0.05, rough: 0.3, glow: 0 },
  carnelian: { f0: 0.05, rough: 0.1, glow: 0.5 },
  lapis: { f0: 0.05, rough: 0.15, glow: 0.08 },
  chalcedony: { f0: 0.05, rough: 0.1, glow: 0.5 },
  haematite: { f0: 0.14, rough: 0.12, glow: 0 },
  steatite: { f0: 0.045, rough: 0.25, glow: 0.06 },
  bronze: { f0: 0.04, rough: 0.45, glow: 0 },
  lead: { f0: 0.06, rough: 0.45, glow: 0 },
  silver: { f0: 0.05, rough: 0.35, glow: 0 },
  gold: { f0: 0.05, rough: 0.3, glow: 0 },
  bone: { f0: 0.045, rough: 0.4, glow: 0.12 },
  wood: { f0: 0.035, rough: 0.5, glow: 0 },
  papyrus: { f0: 0.03, rough: 0.5, glow: 0 },
  skin: { f0: 0.04, rough: 0.45, glow: 0.1 },
  leaf: { f0: 0.04, rough: 0.4, glow: 0 },
};

export const SRGB = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Scene light to display value 0..1, with the toe and shoulder of a slow film. */
export function film(x: number): number {
  const v = Math.max(0, x);
  const y = (v * (2.35 * v + 0.05)) / (v * (2.3 * v + 0.72) + 0.12);
  return y >= 1 ? 1 : y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055;
}

/** Mean-value pyramid of a raster with `n` interleaved channels. Level 0 is the raster itself. */
export interface Level {
  w: number;
  h: number;
  data: Float32Array;
}

export function pyramid(data: Float32Array, w: number, h: number, n: number): Level[] {
  const levels: Level[] = [{ w, h, data }];
  while (w > 1 || h > 1) {
    const src = levels[levels.length - 1]!.data;
    const sw = w;
    const sh = h;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    const dst = new Float32Array(w * h * n);
    for (let j = 0; j < h; j++) {
      const a = Math.min(sh - 1, j * 2) * sw;
      const b = Math.min(sh - 1, j * 2 + 1) * sw;
      for (let i = 0; i < w; i++) {
        const l = Math.min(sw - 1, i * 2);
        const r = Math.min(sw - 1, i * 2 + 1);
        for (let k = 0; k < n; k++)
          dst[(j * w + i) * n + k] = 0.25 * (src[(a + l) * n + k]! + src[(a + r) * n + k]! + src[(b + l) * n + k]! + src[(b + r) * n + k]!);
      }
    }
    levels.push({ w, h, data: dst });
  }
  return levels;
}

/** Slopes dz/dx and dz/dy, interleaved. Differences never reach across the silhouette onto the cloth. */
export function slopes(r: Relief): Float32Array {
  const { w, h, height, mask, mmPerPixel } = r;
  const out = new Float32Array(w * h * 2);
  const k = 1 / mmPerPixel;
  for (let j = 0, p = 0; j < h; j++) {
    const up = j > 0 ? -w : 0;
    const down = j < h - 1 ? w : 0;
    for (let i = 0; i < w; i++, p++) {
      if (mask[p]! === 0) continue;
      const z = height[p]!;
      const l = i > 0 && mask[p - 1]! > 0;
      const e = i < w - 1 && mask[p + 1]! > 0;
      const u = up !== 0 && mask[p + up]! > 0;
      const d = down !== 0 && mask[p + down]! > 0;
      const a = l ? height[p - 1]! : z;
      const b = e ? height[p + 1]! : z;
      const c = u ? height[p + up]! : z;
      const g = d ? height[p + down]! : z;
      out[p * 2] = (b - a) * (l && e ? 0.5 * k : k);
      out[p * 2 + 1] = (g - c) * (u && d ? 0.5 * k : k);
    }
  }
  return out;
}
