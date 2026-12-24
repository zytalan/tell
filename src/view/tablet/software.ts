/**
 * The photograph, computed on the CPU. Tools and tests use it in Node, and the browser falls back to it when there is no
 * WebGL2. Same formulas as the shader.
 */
import { clamp, clamp01 } from '../../kernel/index.ts';
import { node } from './field.ts';
import {
  BOUNCE, COAT, datum, film, hang, HEIGHT_GAIN, HEIGHT_GREY, infrared, LAMP, LAMP_RADIUS, looksAt, METAL_ROOM, OPTICS, pyramid, ROOM, ROOM_LEVEL, slopes, SRGB, STEPS,
  type Level, type Mode,
} from './shade.ts';
import type { Solid } from './solid.ts';
import type { Relief } from './types.ts';

export interface Shot {
  /** Size of the picture in pixels. */
  width: number;
  height: number;
  /** Where the lamp stands: degrees clockwise from the top of the object, and degrees above its face. */
  azimuth: number;
  elevation: number;
  /** Object coordinates at the middle of the picture; the middle of the piece by default. */
  centre?: [number, number];
  /** Millimetres per picture pixel; fits the piece with a margin by default. */
  scale?: number;
  mode?: Mode;
}

export interface Picture {
  width: number;
  height: number;
  /** RGBA, 0..255. */
  data: Uint8ClampedArray;
}

/** Everything derived from a relief that does not depend on the light. Plain data, so a worker can make it. */
export interface Plate {
  relief: Relief;
  height: Level[];
  slope: Level[];
  /** Nothing on the object is higher than this, in mm. */
  top: number;
  /** For the graphics card only; made when it is first needed. */
  solid?: Solid;
}

export function plateOf(relief: Relief): Plate {
  const height = pyramid(relief.height, relief.w, relief.h, 1);
  let top = 0;
  for (const v of height[Math.min(2, height.length - 1)]!.data) if (v > top) top = v;
  return { relief, height, slope: pyramid(slopes(relief), relief.w, relief.h, 2), top: top + 0.05 };
}

function bilinear(l: Level, n: number, k: number, x: number, y: number): number {
  const fx = clamp(x - 0.5, 0, l.w - 1);
  const fy = clamp(y - 0.5, 0, l.h - 1);
  const i = Math.min(l.w - 1, fx | 0);
  const j = Math.min(l.h - 1, fy | 0);
  const i1 = i + 1 < l.w ? i + 1 : i;
  const j1 = j + 1 < l.h ? j + 1 : j;
  const u = fx - i;
  const v = fy - j;
  const d = l.data;
  const a = d[(j * l.w + i) * n + k]!;
  const b = d[(j * l.w + i1) * n + k]!;
  const c = d[(j1 * l.w + i) * n + k]!;
  const e = d[(j1 * l.w + i1) * n + k]!;
  return (a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v;
}

/** The whole picture, or only its rows `from` to `to`, for whoever has to do other things in between. */
export function render(plate: Plate, shot: Shot, from = 0, to = shot.height): Picture {
  const { relief: r, top } = plate;
  const { width, height } = shot;
  const mode = shot.mode ?? 'photo';
  const out = new Uint8ClampedArray(width * (to - from) * 4);
  const mm = r.mmPerPixel;
  const spanX = r.w * mm;
  const spanY = r.h * mm;
  const scale = shot.scale ?? Math.max(spanX / (width * 0.96), spanY / (height * 0.96));
  const [ox, oy] = shot.centre ?? [r.x0 + spanX / 2, r.y0 + spanY / 2];
  const optics = OPTICS[r.fabric];
  const metallic = r.metal.some((v) => v > 0);
  const { glow } = optics;

  const lamp = hang(r, shot.azimuth, shot.elevation);
  const { x: lx, y: ly, z: lz, power: E, reach: D } = lamp;
  const looks = looksAt(plate.height.length, scale, mm, lamp.half);
  const { base } = looks;
  const walk = looks.ahead.map((l) => l.at);
  const ahead = looks.ahead.map((l) => sampler(plate.height, l.level));
  const behind = looks.behind.map((l) => l.at);
  const back = looks.behind.map((l) => sampler(plate.height, l.level));
  const field0 = sampler(plate.height, base);
  const sl = plate.slope[base]!;
  const k0 = 1 / (1 << base);
  // Enlarged, colours are blended from the four nearest texels; reduced, averaged over all under the picture pixel.
  const enlarged = scale < mm * 0.75;
  const box = enlarged ? 2 : Math.max(1, Math.round(scale / mm));
  const share = enlarged ? 1 : 1 / (box * box);
  const heights = mode === 'height' ? surroundings(plate) : undefined;
  const gloss = mode === 'gloss';

  for (let j = from, q = 0; j < to; j++) {
    const y = oy + (j + 0.5 - height / 2) * scale;
    for (let i = 0; i < width; i++, q += 4) {
      const x = ox + (i + 0.5 - width / 2) * scale;
      const u = (x - r.x0) / mm;
      const v = (y - r.y0) / mm;
      out[q + 3] = 255;
      let red = 0;
      let green = 0;
      let blue = 0;
      if (u > 0 && v > 0 && u < r.w && v < r.h) {
        // Coverage and colour: average the texels under the picture pixel.
        let cover = 0;
        let cr = 0;
        let cg = 0;
        let cb = 0;
        let rough = 0;
        let sky = 0;
        let metal = 0;
        let ink = 0;
        const i0 = Math.floor(u - (box - 1) / 2);
        const j0 = Math.floor(v - (box - 1) / 2);
        const fu = u - 0.5 - i0;
        const fv = v - 0.5 - j0;
        for (let b = 0; b < box; b++) {
          const row = clamp(j0 + b, 0, r.h - 1) * r.w;
          for (let a = 0; a < box; a++) {
            const p = row + clamp(i0 + a, 0, r.w - 1);
            const m = enlarged ? (r.mask[p]! / 255) * (a === 0 ? 1 - fu : fu) * (b === 0 ? 1 - fv : fv) : r.mask[p]! / 255;
            if (m === 0) continue;
            cover += m;
            cr += m * SRGB[r.albedo[p * 3]!]!;
            cg += m * SRGB[r.albedo[p * 3 + 1]!]!;
            cb += m * SRGB[r.albedo[p * 3 + 2]!]!;
            rough += m * r.roughness[p]!;
            sky += m * r.sky[p]!;
            if (metallic) metal += m * r.metal[p]!;
            if (mode === 'infrared') ink += m * r.ink[p]!;
          }
        }
        if (heights && cover > 0) {
          const grey = 255 * cover * share * clamp01(heights(u, v)) + 1.1 * node(77, i, j) + 5;
          out[q] = out[q + 1] = out[q + 2] = grey;
          continue;
        }
        if (cover > 0) {
          const inv = 1 / cover;
          cr *= inv;
          cg *= inv;
          cb *= inv;
          rough *= inv / 255;
          sky *= inv / 255;
          metal *= inv / 255;
          cover *= share;
          if (gloss) {
            cr = cg = cb = COAT.scatter;
            rough = COAT.rough;
            metal = 0;
          } else if (mode === 'infrared') cr = cg = cb = infrared(0.21 * cr + 0.72 * cg + 0.07 * cb, (ink * inv) / 255);
          const sx = bilinear(sl, 2, 0, u * k0, v * k0);
          const sy = bilinear(sl, 2, 1, u * k0, v * k0);
          const z = field0(u, v);

          let dx = lx - x;
          let dy = ly - y;
          let dz = lz - z;
          const flat = Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
          const dist = Math.sqrt(flat * flat + dz * dz);
          const fall = (D * D) / (dist * dist);
          const hx = dx / flat;
          const hy = dy / flat;
          const tan = dz / flat;
          dx /= dist;
          dy /= dist;
          dz /= dist;

          // Horizon towards the lamp.
          let horizon = -1e9;
          const soft = LAMP_RADIUS * (1 + tan * tan);
          for (let s = 0; s < STEPS; s++) {
            const t = walk[s]!;
            const run = t * mm;
            // Nothing on this object is high enough to reach the ray any more.
            if (z + run * (tan - soft) > top) break;
            const su = u + hx * t;
            const sv = v + hy * t;
            if (su < 0 || sv < 0 || su > r.w || sv > r.h) break;
            const g = (ahead[s]!(su, sv) - z) / run;
            if (g > horizon) {
              horizon = g;
              if (horizon > tan + soft) break;
            }
          }
          const a = clamp01((tan - horizon) / (2 * soft) + 0.5);
          const vis = a * a * (3 - 2 * a);

          const nz = 1 / Math.sqrt(1 + sx * sx + sy * sy);
          const nx = -sx * nz;
          const ny = -sy * nz;
          const nl = nx * dx + ny * dy + nz * dz;
          const E1 = E * fall * vis;
          let diff = 0;
          let spec = 0;
          let rim = 0;
          if (nl > 0 && vis > 0) {
            // Rough diffuse reflection (Fujii's form of Oren-Nayar): flatter than theory's chalk, like dry clay.
            const s = dz - nl * nz;
            const t = s > 0 ? Math.max(nl, nz) : 1;
            const sg = optics.rough;
            diff = (nl * (1 + (0.6 * sg * s) / t)) / (1 + 0.29 * sg);
            const il = 1 / Math.sqrt(dx * dx + dy * dy + (dz + 1) * (dz + 1));
            const hv = (dz + 1) * il;
            const nh = Math.max(0, (nx * dx + ny * dy + nz * (dz + 1)) * il);
            spec = lobe(rough, nl, nz, nh);
            // Metal also mirrors the pale walls around the lamp.
            if (metal > 0) spec = 0.55 * spec + 0.45 * lobe(Math.min(1, rough + 0.32), nl, nz, nh);
            const w = 1 - hv;
            rim = w * w * w * w * w;
          }
          if (glow > 0) diff += glow * (Math.max(0, nl + 0.45) * 0.55 * (0.35 + 0.65 * vis) - diff * vis * 0.6);
          // Light thrown back by a wall that faces the lamp, onto what lies in its shadow.
          let bounce = 0;
          if (vis < 1 || nl < 0.2) {
            let wall = 0;
            for (let s = 0; s < back.length; s++) {
              const t = behind[s]!;
              const su = u - hx * t;
              const sv = v - hy * t;
              if (su < 0 || sv < 0 || su > r.w || sv > r.h) break;
              const g = (back[s]!(su, sv) - z) / (t * mm);
              if (g > wall) wall = g;
            }
            const facing = 0.35 + 0.65 * Math.max(0, -(nx * hx + ny * hy));
            bounce = E * fall * BOUNCE * facing * (wall / Math.sqrt(1 + wall * wall)) * (1 - diff * vis);
          }
          const amb = ROOM_LEVEL * sky * (0.6 + 0.4 * nz) * Math.sqrt(E) * (1 + METAL_ROOM * metal);
          const lit = (glow > 0 ? E * fall : E1) * diff * (1 - metal);
          const shine = E1 * spec;
          const f0 = gloss ? COAT.shine : mode === 'infrared' ? 0 : optics.f0 * (1 - metal);
          red = cover * (cr * (LAMP[0] * (lit + bounce * cr) + ROOM[0] * amb) + LAMP[0] * shine * fresnel(f0 + cr * metal, rim));
          green = cover * (cg * (LAMP[1] * (lit + bounce * cg) + ROOM[1] * amb) + LAMP[1] * shine * fresnel(f0 + cg * metal, rim));
          blue = cover * (cb * (LAMP[2] * (lit + bounce * cb) + ROOM[2] * amb) + LAMP[2] * shine * fresnel(f0 + cb * metal, rim));
        }
      }
      const grain = 1.1 * node(77, i, j) + 5;
      out[q] = 255 * film(red) + grain;
      out[q + 1] = 255 * film(green) + grain;
      out[q + 2] = 255 * film(blue) + grain;
    }
  }
  return { width, height: to - from, data: out };
}

const covers = new WeakMap<Plate, Level[]>();

/** Height above the surroundings at a raster position, as a grey. The surroundings are the size of half a sign and end at the outline. */
function surroundings(plate: Plate): (u: number, v: number) => number {
  const { relief: r } = plate;
  const { unit, level } = datum(r);
  const n = Math.min(level, plate.height.length - 1);
  let cover = covers.get(plate);
  if (!cover) covers.set(plate, (cover = pyramid(Float32Array.from(r.mask, (m) => m / 255), r.w, r.h, 1)));
  const at = sampler(plate.height, 0);
  const wide = sampler(plate.height, n);
  const inside = sampler(cover, n);
  const d = 0.5 * (1 << n);
  return (u, v) => {
    const s = wide(u - d, v - d) + wide(u + d, v - d) + wide(u - d, v + d) + wide(u + d, v + d);
    const m = inside(u - d, v - d) + inside(u + d, v - d) + inside(u - d, v + d) + inside(u + d, v + d);
    return HEIGHT_GREY + (HEIGHT_GAIN * (at(u, v) - s / Math.max(1e-3, m))) / unit;
  };
}

/** Microfacet highlight (GGX with Schlick's shadowing), scaled like the diffuse term and without Fresnel. */
function lobe(rough: number, nl: number, nv: number, nh: number): number {
  const a2 = rough * rough * rough * rough + 1e-4;
  const den = nh * nh * (a2 - 1) + 1;
  const k = (rough + 1) * (rough + 1) * 0.125;
  return (a2 * nl) / (4 * den * den * (nl * (1 - k) + k) * (nv * (1 - k) + k));
}

const fresnel = (f0: number, rim: number): number => f0 + (1 - f0) * rim;

/** Bilinear lookup into one level of a height pyramid, in level 0 pixels. The caller keeps inside the raster. */
function sampler(levels: Level[], n: number): (u: number, v: number) => number {
  const { w, h, data } = levels[n]!;
  const k = 1 / (1 << n);
  const maxX = Math.max(0, w - 1.001);
  const maxY = Math.max(0, h - 1.001);
  if (w < 2 || h < 2) return () => data[0]!;
  return (u, v) => {
    let x = u * k - 0.5;
    let y = v * k - 0.5;
    x = x < 0 ? 0 : x > maxX ? maxX : x;
    y = y < 0 ? 0 : y > maxY ? maxY : y;
    const i = x | 0;
    const j = y | 0;
    const p = j * w + i;
    const a = x - i;
    const b = y - j;
    const top = data[p]! + (data[p + 1]! - data[p]!) * a;
    const low = data[p + w]! + (data[p + w + 1]! - data[p + w]!) * a;
    return top + (low - top) * b;
  };
}

