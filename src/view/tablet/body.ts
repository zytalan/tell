/**
 * What each kind of object looked like when it was whole: silhouette, curvature, thickness, and the substance it is
 * made of. Shapes are given as four slow quantities that are evaluated on a coarse grid and spread over the raster.
 */
import { clamp01, dcos, dpow, dsin, lerp, Rng, smoothstep, TAU } from '../../kernel/index.ts';
import type { Tool } from '../../script/types.ts';
import type { Support } from '../../text/types.ts';
import { node, seedOf, spreadMany, type Frame } from './field.ts';
import type { Fabric, ObjectSpec } from './types.ts';

export interface Shape {
  /** Millimetres inside the silhouette of the whole object; large where the object has no edge of its own. */
  edge: number;
  /** 0 at the silhouette, 1 where the rounding of the edge ends and the face begins. */
  round: number;
  /** Height of the face relative to its own top, without the rounding of the edge. */
  crown: number;
  /** How far the edge falls below the face. */
  rise: number;
}

export interface Body {
  fabric: Fabric;
  at(x: number, y: number, out: Shape): void;
  /** Roundness of the edge: 1 a bevel, 2 an ellipse, more a box. */
  power: number;
  /** Height of the silhouette above the cloth. */
  base: number;
  /** Thickness at a break. */
  thickness: number;
  /** Spacing in mm of the grid on which the shape may be sampled. */
  cell: number;
}

/** Usual size of things, for layout and for sample objects: millimetres, and the size and depth of signs on them. */
export const USUAL: Record<Support, { width: number; height: number; sign: number; depth: number; tool: Tool }> = {
  tablet: { width: 66, height: 92, sign: 6.2, depth: 0.85, tool: 'reed-clay' },
  cylinder: { width: 210, height: 96, sign: 6.4, depth: 0.85, tool: 'reed-clay' },
  potsherd: { width: 112, height: 90, sign: 9, depth: 0.8, tool: 'brush' },
  vessel: { width: 230, height: 270, sign: 17, depth: 1.1, tool: 'point-clay' },
  stela: { width: 430, height: 700, sign: 34, depth: 3.4, tool: 'chisel' },
  wall: { width: 620, height: 340, sign: 46, depth: 4.4, tool: 'chisel' },
  rock: { width: 1100, height: 760, sign: 70, depth: 6.5, tool: 'chisel' },
  statue: { width: 300, height: 380, sign: 21, depth: 1.9, tool: 'chisel' },
  seal: { width: 26, height: 21, sign: 5.4, depth: 0.75, tool: 'chisel' },
  bronze: { width: 190, height: 125, sign: 9.5, depth: 0.75, tool: 'chisel' },
  lead: { width: 128, height: 82, sign: 6.6, depth: 0.32, tool: 'point-clay' },
  bone: { width: 190, height: 112, sign: 10.5, depth: 0.55, tool: 'knife-wood' },
  wood: { width: 230, height: 66, sign: 13, depth: 1.3, tool: 'knife-wood' },
  papyrus: { width: 210, height: 140, sign: 9.5, depth: 0, tool: 'pen' },
  skin: { width: 210, height: 150, sign: 9, depth: 0, tool: 'pen' },
  leaf: { width: 290, height: 40, sign: 7, depth: 0.12, tool: 'leaf-stylus' },
  coin: { width: 25, height: 24.5, sign: 3.4, depth: -0.42, tool: 'chisel' },
  ring: { width: 27, height: 19, sign: 4.2, depth: 0.42, tool: 'chisel' },
};

const FABRICS: Record<Support, [Fabric, number][]> = {
  tablet: [['clay', 1]],
  cylinder: [['clay', 1]],
  potsherd: [['pottery', 1]],
  vessel: [['pottery', 1]],
  stela: [['limestone', 4], ['basalt', 3], ['sandstone', 3]],
  wall: [['limestone', 5], ['sandstone', 4]],
  rock: [['sandstone', 4], ['limestone', 4], ['basalt', 2]],
  statue: [['diorite', 5], ['limestone', 2]],
  seal: [['carnelian', 3], ['lapis', 2], ['chalcedony', 3], ['haematite', 2], ['steatite', 2]],
  bronze: [['bronze', 1]],
  lead: [['lead', 1]],
  bone: [['bone', 1]],
  wood: [['wood', 1]],
  papyrus: [['papyrus', 1]],
  skin: [['skin', 1]],
  leaf: [['leaf', 1]],
  coin: [['silver', 5], ['bronze', 4], ['gold', 1]],
  ring: [['gold', 4], ['silver', 2], ['bronze', 2]],
};

/** Smooth value noise in [-1, 1] at one point, features about one unit wide. */
export function wobble(seed: number, x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * u * (u * (u * 6 - 15) + 10);
  const b = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(node(seed, i, j), node(seed, i + 1, j), a), lerp(node(seed, i, j + 1), node(seed, i + 1, j + 1), a), b);
}

/** Signed distance to a box with rounded corners, positive inside. */
function roundBox(x: number, y: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(x) - hx + r;
  const qy = Math.abs(y) - hy + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return r - Math.sqrt(ox * ox + oy * oy) - Math.min(Math.max(qx, qy), 0);
}

const NO_EDGE = 1e3;

export function bodyOf(spec: ObjectSpec): Body {
  const { support, width: W, height: H } = spec;
  const rng = Rng.of('object', spec.seed);
  const pick = rng.fork('body');
  const seed = seedOf(rng, 'shape');
  const options = FABRICS[support];
  const fabric = spec.fabric ?? rng.fork('fabric').pickWeighted(options, (o) => o[1])![0];
  const S = Math.min(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const body: Body = { fabric, at: () => {}, power: 2, base: 0, thickness: S * 0.2, cell: S / 80 };
  const plate = (o: { corner: number; round: number; rise: number; uneven: number; bulge?: number; crown?: (x: number, y: number) => number }): void => {
    const bulge = o.bulge ?? 0;
    body.at = (x, y, out) => {
      const nx = (x - cx) / cx;
      const ny = (y - cy) / cy;
      const hx = cx * (1 - bulge * ny * ny);
      const hy = cy * (1 - bulge * nx * nx);
      const u = (o.uneven * wobble(seed, x / (S * 0.24), y / (S * 0.24)) + o.uneven * 0.45 * wobble(seed + 1, x / (S * 0.1), y / (S * 0.1)) - o.uneven) * 0.7;
      out.edge = roundBox(x - cx, y - cy, hx, hy, o.corner) + u;
      out.round = out.edge / o.round;
      out.rise = o.rise;
      out.crown = o.crown ? o.crown(x, y) : 0;
    };
  };

  switch (support) {
    case 'tablet': {
      const dome = S * pick.range(0.014, 0.03);
      plate({
        corner: S * pick.range(0.15, 0.22),
        round: S * pick.range(0.28, 0.36),
        rise: S * 0.16,
        uneven: S * 0.009,
        bulge: pick.range(0.02, 0.05),
        crown: (x, y) => {
          const nx = (x - cx) / cx;
          const ny = (y - cy) / cy;
          return -dome * (0.62 * nx * nx + 0.5 * ny * ny) + S * 0.0035 * wobble(seed + 2, x / (S * 0.3), y / (S * 0.3));
        },
      });
      body.power = 2.15;
      body.base = S * 0.17;
      body.thickness = S * 0.34;
      break;
    }
    case 'cylinder': {
      const belly = pick.range(0.07, 0.14);
      const corner = S * 0.05;
      body.at = (x, y, out) => {
        const nx = (x - cx) / cx;
        const end = cx - Math.abs(x - cx);
        const round = end < corner ? corner - Math.sqrt(Math.max(0, corner * corner - (corner - Math.max(end, 0)) * (corner - Math.max(end, 0)))) : 0;
        const r = cy * (1 - belly * nx * nx) - round + 0.4 * wobble(seed, x / 30, y / 30);
        const d = r - Math.abs(y - cy);
        out.edge = Math.min(d, end);
        out.round = d / r;
        out.rise = r * 0.92;
        out.crown = r * 0.92 - cy * 0.92;
      };
      body.power = 2;
      body.base = cy * 0.6;
      body.thickness = S * 0.4;
      break;
    }
    case 'potsherd': {
      // A piece of a larger pot, turned on the wheel about the vertical: strongly bent across, a little bent down.
      const rx = Math.max(pick.range(75, 130), W * 0.72);
      const ry = Math.max(pick.range(190, 380), H * 1.6);
      body.at = (x, y, out) => {
        out.edge = y;
        out.round = y / 3.2;
        out.rise = 3;
        out.crown = -((x - cx) * (x - cx)) / (2 * rx) - ((y - cy) * (y - cy)) / (2 * ry) + 0.18 * wobble(seed, x / 34, y / 34);
      };
      body.power = 2;
      body.base = ((cx * cx) / (2 * rx) + (cy * cy) / (2 * ry)) * 1.05 + 3;
      body.thickness = pick.range(5.5, 8.5);
      body.cell = 1.6;
      break;
    }
    case 'vessel': {
      const neck = pick.range(0.3, 0.42);
      const foot = pick.range(0.3, 0.42);
      const shoulder = pick.range(0.3, 0.4);
      // Radius by height from rim to foot, as shares of the widest radius.
      const knots = [neck * 1.16, neck * 1.08, neck * 0.92, neck * 0.98, lerp(neck, 1, 0.78), 1, 0.95, 0.78, lerp(foot, 0.78, 0.35), foot * 1.02];
      const where = [0, 0.03, 0.08, 0.13, shoulder * 0.72, shoulder * 1.22, 0.62, 0.8, 0.93, 1];
      const radius = (t: number): number => {
        let k = 0;
        while (k + 2 < where.length && where[k + 1]! < t) k++;
        const u = clamp01((t - where[k]!) / (where[k + 1]! - where[k]!));
        const m = (q: number): number => {
          const a = Math.max(0, q - 1);
          const b = Math.min(where.length - 1, q + 1);
          return (knots[b]! - knots[a]!) / (where[b]! - where[a]!);
        };
        const L = where[k + 1]! - where[k]!;
        const u2 = u * u;
        const u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * knots[k]! + (u3 - 2 * u2 + u) * L * m(k) + (3 * u2 - 2 * u3) * knots[k + 1]! + (u3 - u2) * L * m(k + 1);
      };
      body.at = (x, y, out) => {
        const r = cx * 0.985 * radius(clamp01(y / H)) + S * 0.002 * wobble(seed, y / 40, 0);
        const d = r - Math.abs(x - cx);
        const ends = Math.min(y, H - y);
        out.edge = Math.min(d, ends);
        out.round = d / r;
        out.rise = r * 0.96;
        out.crown = r * 0.96 - cx * 0.96;
      };
      body.power = 2;
      body.base = cx * 0.96;
      body.thickness = pick.range(6, 9);
      body.cell = H / 170;
      break;
    }
    case 'stela': {
      const arch = W * (pick.chance(0.72) ? pick.range(0.2, 0.42) : 0.02);
      const taper = pick.range(0, 0.05);
      body.at = (x, y, out) => {
        const hx = cx * (1 - taper * (1 - y / H));
        const u = (wobble(seed, x / (S * 0.2), y / (S * 0.2)) - 1) * S * 0.0035;
        const side = hx - Math.abs(x - cx);
        const nx = (x - cx) / hx;
        const top = y - arch * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx))));
        // Distance to the arch, corrected for its slope.
        const slope = (arch * nx) / Math.sqrt(Math.max(0.04, 1 - nx * nx)) / hx;
        out.edge = Math.min(side, top / Math.sqrt(1 + slope * slope), H - y) + u;
        out.round = out.edge / (S * 0.018);
        out.rise = S * 0.016;
        out.crown = S * 0.0022 * wobble(seed + 2, x / (S * 0.4), y / (S * 0.4)) - S * 0.004 * nx * nx;
      };
      body.base = S * 0.2;
      body.thickness = S * 0.22;
      body.cell = S / 130;
      break;
    }
    case 'wall':
      plate({
        corner: S * 0.012,
        round: S * 0.02,
        rise: S * 0.018,
        uneven: S * 0.0035,
        crown: (x, y) => S * 0.002 * wobble(seed + 2, x / (S * 0.45), y / (S * 0.45)),
      });
      body.base = S * 0.25;
      body.thickness = S * 0.27;
      body.cell = S / 130;
      break;
    case 'rock':
      body.at = (x, y, out) => {
        out.edge = NO_EDGE;
        out.round = 1;
        out.rise = 0;
        const nx = (x - cx) / cx;
        const ny = (y - cy) / cy;
        out.crown =
          S * 0.017 * wobble(seed, x / (S * 0.5), y / (S * 0.5)) +
          S * 0.007 * wobble(seed + 1, x / (S * 0.21), y / (S * 0.21)) -
          S * 0.05 * (nx * nx * nx * nx + ny * ny * ny * ny);
      };
      body.base = S * 0.2;
      body.thickness = S * 0.2;
      break;
    case 'statue': {
      // The lap and robe of a standing or seated figure below the belt.
      const flare = pick.range(0.7, 0.84);
      body.at = (x, y, out) => {
        const t = clamp01(y / H);
        const waist = 1 - 0.1 * smoothstep(t, 0.2, 0);
        const r = cx * lerp(flare, 1, smoothstep(t, 0, 0.95)) * waist;
        const d = r - Math.abs(x - cx);
        const hem = smoothstep(t, 0.93, 0.945) * S * 0.01;
        const ends = Math.min(y, H - y);
        const tip = Math.min(1, Math.max(0, ends) / (S * 0.05));
        out.edge = Math.min(d, ends);
        out.round = (d / r) * (0.25 + 0.75 * Math.sqrt(tip * (2 - tip)));
        out.rise = r * 0.62;
        out.crown = r * 0.62 - cx * 0.62 + hem;
      };
      body.power = 2.5;
      body.base = cx * 0.4;
      body.thickness = S * 0.4;
      body.cell = S / 110;
      break;
    }
    case 'seal': {
      const box = pick.chance(0.4);
      const dome = S * 0.03;
      body.at = (x, y, out) => {
        const nx = (x - cx) / cx;
        const ny = (y - cy) / cy;
        const m = Math.sqrt(nx * nx + ny * ny);
        out.edge = box ? roundBox(x - cx, y - cy, cx, cy, S * 0.2) : (1 - m) * S * 0.5;
        out.round = out.edge / (S * 0.13);
        out.rise = S * 0.16;
        out.crown = -dome * (nx * nx + ny * ny);
      };
      body.power = 2;
      body.base = S * 0.16;
      body.thickness = S * 0.4;
      break;
    }
    case 'bronze': {
      const bend = pick.range(-1, 1);
      const holes = [0.045, 0.955].flatMap((a) => [0.07, 0.93].map((b) => [a * W, b * H] as const));
      const drilled = pick.chance(0.7);
      plate({
        corner: S * 0.03,
        round: S * 0.014,
        rise: 1.3,
        uneven: S * 0.006,
        crown: (x, y) => bend * S * 0.012 * wobble(seed + 2, x / (S * 0.8), y / (S * 0.8)) + S * 0.002 * wobble(seed + 3, x / (S * 0.2), y / (S * 0.2)),
      });
      const flat = body.at;
      if (drilled)
        body.at = (x, y, out) => {
          flat(x, y, out);
          for (const [hx, hy] of holes) {
            const d = Math.sqrt((x - hx) * (x - hx) + (y - hy) * (y - hy)) - S * 0.018;
            if (d < out.edge) {
              out.edge = d;
              out.round = d / (S * 0.012);
            }
          }
        };
      body.base = 2;
      body.thickness = 3;
      body.cell = S / 160;
      break;
    }
    case 'lead': {
      const folds = pick.between(2, 4);
      const nail: [number, number] = [W * pick.range(0.35, 0.65), H * pick.range(0.35, 0.65)];
      const nailed = pick.chance(0.6);
      plate({
        corner: S * 0.05,
        round: 0.8,
        rise: 0.5,
        uneven: S * 0.022,
        crown: (x, y) => {
          // Opened out again after two thousand years, but it remembers how it was folded.
          let z = 0;
          for (let k = 1; k <= folds; k++) {
            const at = (W * k) / (folds + 1) + 2.2 * wobble(seed + 5, y / 26, k * 7.3);
            const d = Math.abs(x - at) / 7;
            z += (k % 2 ? 1 : -1) * 1.25 * Math.max(0, 1 - Math.sqrt(d * d + 0.012));
          }
          return z + 0.75 * wobble(seed + 2, x / 24, y / 24) + 0.25 * wobble(seed + 3, x / 9, y / 9);
        },
      });
      const sheet = body.at;
      if (nailed)
        body.at = (x, y, out) => {
          sheet(x, y, out);
          const d = Math.sqrt((x - nail[0]) * (x - nail[0]) + (y - nail[1]) * (y - nail[1])) - 2.1 - 0.5 * wobble(seed + 9, x / 1.6, y / 1.6);
          out.edge = Math.min(out.edge, d);
          if (d > 0 && d < 4) out.crown += 0.9 * (1 - d / 4) * (1 - d / 4);
        };
      body.base = 3;
      body.thickness = 1.2;
      body.cell = S / 150;
      break;
    }
    case 'bone': {
      // The blade of a shoulder bone, neck to the left.
      const neck = pick.range(0.2, 0.28);
      body.at = (x, y, out) => {
        const t = clamp01(x / W);
        const open = smoothstep(t, 0.04, 0.8);
        const half = H * lerp(neck, 0.5, open) * (1 - 0.06 * smoothstep(t, 0.8, 1));
        const mid = cy + H * 0.05 * (1 - open);
        const u = 0.8 * wobble(seed, x / 22, y / 22);
        const dy = half - Math.abs(y - mid);
        const ends = Math.min(x + 2 * wobble(seed + 1, y / 14, 0) - 2, W - x - 5 + 5 * wobble(seed + 1, y / 17, 9));
        out.edge = Math.min(dy * 0.96, ends) + u;
        const spine = (y - (mid - half * 0.42)) / (H * 0.09);
        out.round = out.edge / 6.5;
        out.rise = 3.6;
        out.crown = (H * 0.035 * (1 - open * 0.7)) / (1 + spine * spine) - (H * 0.03 * (y - mid) * (y - mid)) / (half * half) + 0.3 * wobble(seed + 2, x / 20, y / 12);
      };
      body.base = 4;
      body.thickness = 5;
      break;
    }
    case 'wood': {
      const cup = pick.range(-0.7, 0.9);
      plate({
        corner: 2.5,
        round: 2.6,
        rise: 2.4,
        uneven: 0.5,
        crown: (x, y) => cup * ((y - cy) / cy) * ((y - cy) / cy) * 1.6 + 0.9 * wobble(seed + 2, x / 90, 0.5),
      });
      body.base = 5;
      body.thickness = 8;
      break;
    }
    case 'papyrus':
    case 'skin': {
      const cockle = support === 'skin' ? 1.5 : 0.8;
      plate({
        corner: support === 'skin' ? 7 : 1,
        round: support === 'skin' ? 3 : 0.7,
        rise: support === 'skin' ? 0.7 : 0.22,
        uneven: support === 'skin' ? 3.2 : 1.1,
        crown: (x, y) => cockle * wobble(seed + 2, x / 46, y / 34) + cockle * 0.35 * wobble(seed + 3, x / 17, y / 15),
      });
      body.base = 1.6;
      body.thickness = 0.4;
      break;
    }
    case 'leaf': {
      const holes = W > 180 ? [W * 0.3, W * 0.7] : [W * 0.5];
      plate({ corner: 2, round: 0.6, rise: 0.25, uneven: 0.45, crown: (x, y) => 0.55 * wobble(seed + 2, x / 50, y / 60) - (0.35 * Math.abs(y - cy)) / cy });
      const strip = body.at;
      body.at = (x, y, out) => {
        strip(x, y, out);
        for (const hx of holes) out.edge = Math.min(out.edge, Math.sqrt((x - hx) * (x - hx) + (y - cy) * (y - cy)) - 1.9);
      };
      body.base = 0.9;
      body.thickness = 0.5;
      body.cell = 0.5;
      break;
    }
    case 'coin': {
      const squash = pick.range(0, 0.035);
      const turn = pick.range(0, TAU);
      const c = dcos(turn);
      const s = dsin(turn);
      body.at = (x, y, out) => {
        const dx = (x - cx) / cx;
        const dy = (y - cy) / cy;
        const a = dx * c + dy * s;
        const m = Math.sqrt(dx * dx + dy * dy) * (1 + squash * a * a) + 0.018 * (1 + wobble(seed, dx * 2.2 + 9, dy * 2.2));
        out.edge = (1 - m) * S * 0.5;
        out.round = out.edge / (S * 0.035);
        out.rise = S * 0.03;
        const rim = (m - 0.9) / 0.035;
        out.crown = (S * 0.011) / (1 + rim * rim * rim * rim) - S * 0.012 * (1 - m * m) + S * 0.004 * wobble(seed + 2, dx * 1.6, dy * 1.6);
      };
      body.base = S * 0.05;
      body.thickness = S * 0.1;
      body.cell = S / 110;
      break;
    }
    case 'ring': {
      const ax = cx * pick.range(0.6, 0.68);
      body.at = (x, y, out) => {
        const dx = x - cx;
        const dy = y - cy;
        const m = Math.sqrt((dx * dx) / (ax * ax) + (dy * dy) / (cy * cy));
        const bezel = (1 - m) * Math.min(ax, cy);
        // The hoop drops away behind the bezel on both sides.
        const t = clamp01((Math.abs(dx) - ax * 0.8) / (cx - ax * 0.8));
        const half = cy * lerp(0.46, 0.3, t);
        const hoop = Math.min(half - Math.abs(dy), cx - Math.abs(dx));
        const drop = 1 - Math.sqrt(Math.max(0, 1 - t * t * 0.97));
        if (bezel > 0) {
          out.edge = bezel + 1;
          out.round = bezel / (S * 0.055);
          out.rise = S * 0.07;
          out.crown = 0;
        } else {
          out.edge = hoop;
          out.round = hoop / half;
          out.rise = S * 0.08;
          out.crown = -S * 0.1 - drop * cx * 0.8;
        }
      };
      body.base = cx * 0.8 + S * 0.12;
      body.thickness = S * 0.2;
      body.cell = S / 200;
      break;
    }
  }
  return body;
}

/** Height of the rounded edge as a share of its rise, by the square root of `round` (0..1). */
export function edgeProfile(power: number): Float32Array {
  const n = 1024;
  const lut = new Float32Array(n + 2);
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    lut[i] = dpow(1 - dpow(1 - s * s, power), 1 / power);
  }
  lut[n + 1] = lut[n]!;
  return lut;
}

/** The whole object before anything was written on it: height of its skin in mm, and how far inside the silhouette each pixel lies. */
export function skinOf(body: Body, f: Frame): { skin: Float32Array; edge: Float32Array } {
  const shape: Shape = { edge: 0, round: 0, crown: 0, rise: 0 };
  const [edge, round, crown, rise] = spreadMany(f, Math.max(body.cell, f.mm * 2), 4, (x, y, v) => {
    body.at(x, y, shape);
    v[0] = shape.edge;
    v[1] = shape.round;
    v[2] = shape.crown;
    v[3] = shape.rise;
  }) as [Float32Array, Float32Array, Float32Array, Float32Array];
  const lut = edgeProfile(body.power);
  const skin = new Float32Array(edge.length);
  for (let p = 0; p < skin.length; p++) {
    const t = Math.sqrt(clamp01(round[p]!)) * 1024;
    const k = t | 0;
    skin[p] = body.base + crown[p]! + rise[p]! * (lut[k]! + (lut[k + 1]! - lut[k]!) * (t - k));
  }
  return { skin, edge };
}
