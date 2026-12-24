/**
 * Two thousand years. Wear is something that happens to the height field: the skin is lost unevenly, what is left creeps
 * towards smooth, grit and holes that were inside come to the surface. Shallow strokes vanish because they were shallow.
 */
import { clamp, clamp01, dcos, dpow, dsin, lerp, smoothstep, TAU } from '../../kernel/index.ts';
import { USUAL, wobble } from './body.ts';
import { furrow } from './cut.ts';
import { MATTER } from './fabric.ts';
import { addNoise, addSpeckle, blur, blurred, field, node, seedOf, spread } from './field.ts';
import { crack, dent, patch, pixelAt, wander, type Ground } from './ground.ts';
import type { Fabric, ObjectSpec, Scar } from './types.ts';

/** Deep enough to matter on this object: the usual depth of its signs, in mm. */
export function unitOf(spec: ObjectSpec): number {
  const u = USUAL[spec.support];
  return Math.max(0.12, Math.abs(u.depth));
}

/**
 * Local wear. Some of the face lay against stone and some against silt, and edges take more than hollows. A pure function
 * of place, so that the hand copy can ask how much of a stroke is left without building the relief.
 */
export function wearAt(spec: ObjectSpec, seed: number, x: number, y: number, edge: number): number {
  if (spec.wear <= 0) return 0;
  const S = Math.min(spec.width, spec.height);
  const c = Math.max(6, S * 0.28);
  const patchy = 0.3 * wobble(seed, x / c, y / c) + 0.18 * wobble(seed + 1, x / (c * 0.42), y / (c * 0.42));
  const rim = 0.32 * (1 - smoothstep(edge, 0, S * 0.13));
  return clamp(spec.wear * (0.92 + patchy + rim), 0, 1.3);
}

/** Wear hardly shows at first and then runs away: x to the power 1.75, in exact arithmetic. */
const onset = (x: number): number => x * Math.sqrt(x * Math.sqrt(x));

/** Depth of skin lost at a given local wear, in mm. */
export const lossAt = (fabric: Fabric, unit: number, wear: number): number => MATTER[fabric].loss * unit * onset(wear);

export function weather(g: Ground): void {
  const { f, r, wear, spec, rng, tex } = g;
  const matter = MATTER[g.body.fabric];
  const unit = unitOf(spec);
  const S = Math.min(spec.width, spec.height);
  const n = f.w * f.h;

  // Even a sharp tool leaves edges that are a little round.
  blur(r, f.w, f.h, Math.min(0.9, (0.05 * unit + 0.03) / f.mm + 0.35));

  if (spec.wear > 0) {
    const seed = seedOf(rng, 'wear');
    g.wear = spread(f, Math.max(1.5, S / 36), (x, y) => wearAt(spec, seed, x, y, g.edge[Math.max(0, pixelAt(f, x, y))] ?? 0));
    const uneven = field(f);
    addNoise(uneven, f, seed + 10, unit * 3.4, unit * 3.4, 0.17);
    addNoise(uneven, f, seed + 11, unit * 1.5, unit * 1.5, 0.12);
    // Letters that stand up are the first to go: the wear starts from their tops, and every hand and pocket helps it along.
    const crest = spec.marks.reduce((m, k) => Math.max(m, -k.depth), 0);
    const loss = Math.max(matter.loss * unit, crest * 1.1);
    for (let p = 0; p < n; p++) {
      const lost = crest - loss * onset(g.wear[p]!) * Math.max(0, 1 + uneven[p]!);
      if (r[p]! > lost) r[p] = lost;
    }
    const wide = (matter.melt * unit * dpow(Math.min(1.2, spec.wear * 1.25), 1.35)) / f.mm;
    if (wide > 0.3) {
      const soft = blurred(r, f.w, f.h, wide);
      const half = blurred(r, f.w, f.h, wide * 0.42);
      const most = spec.wear * 1.45;
      for (let p = 0; p < n; p++) {
        // Variances add, so the blend between the two blurs follows the square of the local radius.
        const k = clamp01(g.wear[p]! / most);
        const v = k * k * Math.sqrt(k);
        r[p] = v < 0.176 ? lerp(r[p]!, half[p]!, v / 0.176) : lerp(half[p]!, soft[p]!, (v - 0.176) / 0.824);
      }
    }
  }

  for (const [k, [across, along, fresh, worn]] of matter.grain.entries()) {
    const s = seedOf(rng, 'grain', k);
    const mean = clamp01(spec.wear);
    addNoise(tex, f, s, across, along, fresh + (worn - fresh) * mean);
  }
  addSpeckle(tex, f, seedOf(rng, 'sand'), matter.sand[0], lerp(matter.sand[1], matter.sand[2], clamp01(spec.wear)));
  spec.scars.forEach((s, i) => scar(g, s, i, unit));
}

/** Ink lies on the surface: it goes where the surface is rubbed or lifts off, first from whatever stands highest. */
export function wearInk(g: Ground): void {
  const { f, ink, wear, tex, bare, rng } = g;
  const v = field(f);
  const s = seedOf(rng, 'ink');
  addNoise(v, f, s, 5, 5, 0.5);
  addNoise(v, f, s + 1, 1.1, 0.8, 0.5);
  addNoise(v, f, s + 2, 0.36, 0.26, 0.45);
  for (let p = 0; p < ink.length; p++) {
    const d = ink[p]!;
    if (d === 0) continue;
    const w = wear[p]!;
    const left = 1.35 - 1.55 * w + (0.16 + 0.5 * w) * v[p]! - 2.5 * w * tex[p]!;
    ink[p] = d * clamp01(left) * (1 - bare[p]!);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Local damage
// ---------------------------------------------------------------------------------------------------------------

function scar(g: Ground, s: Scar, i: number, unit: number): void {
  const { spec, f, r, tex, bare, dirt, crust, fire } = g;
  const S = Math.min(spec.width, spec.height);
  const x = s.x * spec.width;
  const y = s.y * spec.height;
  const R = s.r * S;
  const sev = clamp01(s.severity);
  const rng = g.rng.fork('scar', i, s.cause);
  const seed = seedOf(rng, 'rim');
  switch (s.cause) {
    case 'flake': {
      // A shell of the surface has come away: a sharp rim, one or two steps down, coarse floor.
      const depth = unit * (0.35 + 1.05 * sev);
      const rim = Math.min(0.4, (0.35 * unit) / R + 0.02);
      patch(g, x, y, R * (0.6 + 0.4 * sev), 0.55, 0, seed, (p, _w, inside) => {
        const step = Math.min(1, inside / rim) * 0.62 + Math.min(1, Math.max(0, inside - 0.34) / rim) * 0.38;
        const z = -depth * step;
        if (z < r[p]!) {
          r[p] = z;
          bare[p] = Math.max(bare[p]!, Math.min(1, inside / rim));
        }
      });
      break;
    }
    case 'chisel': {
      // Struck out, blow by blow, all from one side: a rough hollow. Whatever was cut deeper than the blows is still there.
      const turn = rng.range(0, TAU);
      const sunk = unit * sev * 0.5;
      patch(g, x, y, R, 0.3, 0.3, seed, (p, w) => {
        if (-sunk * w < r[p]!) r[p] = -sunk * w;
        bare[p] = Math.max(bare[p]!, w * 0.4 * sev);
      });
      const long = unit * 3.2 + S * 0.012;
      const n = Math.min(900, Math.ceil(((R * R * 3.14) / (long * long * 0.32)) * (0.8 + 1.4 * sev)));
      const pts: number[] = [];
      for (let k = 0; k < n; k++) {
        const a = rng.float() * TAU;
        const d = R * Math.sqrt(rng.float()) * (0.94 + 0.12 * rng.float());
        pts.push(x + d * dcos(a), y + d * dsin(a));
      }
      for (let k = 0; k < n; k++)
        gouge(g, pts[k * 2]!, pts[k * 2 + 1]!, turn + rng.gauss(0, 0.16), long * rng.range(0.6, 1.2), long * rng.range(0.22, 0.34), sunk * 0.7 + unit * sev * rng.range(0.2, 0.85));
      break;
    }
    case 'plough': {
      const turn = rng.range(-0.5, 0.5) + (rng.chance(0.5) ? TAU / 2 : 0);
      const c = dcos(turn);
      const t = dsin(turn);
      const n = 2 + rng.int(4);
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * R * rng.range(0.16, 0.3);
        const from = -R * rng.range(0.8, 1.15);
        const to = R * rng.range(0.7, 1.15);
        const line = wander(rng.fork(k), x + c * from - t * off, y + t * from + c * off, turn, to - from, S * 0.01, 0.02);
        furrow({ f, r, ink: g.ink, seed }, line, unit * rng.range(0.35, 1.0), unit * sev * rng.range(0.5, 1.3), 0.12, 70000 + k);
      }
      patch(g, x, y, R, 0.4, 0.5, seed, (p, w) => {
        bare[p] = Math.max(bare[p]!, w * 0.35 * sev);
      });
      break;
    }
    case 'root': {
      const n = 2 + rng.int(3) + Math.round(sev * 3);
      for (let k = 0; k < n; k++) {
        const c = rng.fork(k);
        const a = c.float() * TAU;
        const line = wander(c, x + R * 0.9 * dcos(a), y + R * 0.9 * dsin(a), a + TAU / 2 + c.range(-0.8, 0.8), R * c.range(0.9, 2), Math.max(0.5, R * 0.05), 0.34);
        rootlet(g, line, unit * c.range(0.16, 0.34) + 0.1, unit * 0.28 * sev, seed + k);
        const m = Math.floor(line.length / 4) * 2;
        rootlet(g, wander(c, line[m]!, line[m + 1]!, a + c.range(1.6, 4.4), R * c.range(0.3, 0.8), Math.max(0.5, R * 0.05), 0.4), unit * 0.14 + 0.06, unit * 0.2 * sev, seed + k + 50);
      }
      break;
    }
    case 'salt': {
      // Crystals grow under the skin and push it off in scales; a white bloom stays.
      const n = Math.min(260, Math.ceil(26 + ((R * R) / (unit * unit)) * 0.5 * sev));
      for (let k = 0; k < n; k++) {
        const a = rng.float() * TAU;
        const d = R * dpow(rng.float(), 0.6);
        const size = Math.min(R * 0.3, unit * rng.range(0.4, 1.7));
        const px = x + d * dcos(a);
        const py = y + d * dsin(a);
        const lift = unit * rng.range(0.15, 0.6) * sev;
        patch(g, px, py, size, 0.6, 0.25, seed + k * 5, (p, w) => {
          if (-lift * w < r[p]!) r[p] = -lift * w;
          bare[p] = Math.max(bare[p]!, w * 0.7);
        });
      }
      patch(g, x, y, R, 0.7, 0.8, seed + 9001, (p, w) => {
        const v = node(seed, (p % f.w) >> 1, (p / f.w) >> 1);
        const c = w * sev * smoothstep(v + 0.6 * w, 0.05, 0.9);
        crust[p] = Math.max(crust[p]!, c);
        tex[p] = tex[p]! + c * unit * 0.07 * (1 + v);
      });
      break;
    }
    case 'burn': {
      patch(g, x, y, R * 1.15, 0.5, 0.75, seed, (p, w, inside) => {
        const core = smoothstep(inside, 0.18, 0.62);
        const v = w * sev * (1 - core) - core * sev;
        if (Math.abs(v) > Math.abs(fire[p]!)) fire[p] = v;
        dirt[p] = Math.max(dirt[p]!, 0.25 * core * sev);
      });
      if (sev > 0.6)
        for (let k = 0; k < 26 * sev; k++) {
          const a = rng.float() * TAU;
          const d = R * 0.6 * Math.sqrt(rng.float());
          dent(g, x + d * dcos(a), y + d * dsin(a), unit * rng.range(0.2, 0.7), unit * rng.range(0.2, 0.7), 0, unit * rng.range(-0.25, 0.3), 0);
        }
      for (let k = 0; k < 3 + 4 * sev; k++) {
        const c = rng.fork('craze', k);
        const a = c.float() * TAU;
        crack(g, wander(c, x + R * 0.8 * dcos(a), y + R * 0.8 * dsin(a), a + TAU / 2 + c.range(-1, 1), R * c.range(0.6, 1.5), 0.8, 0.3), 0.1 * unit + 0.04, 0.35 * unit, 300 + k);
      }
      break;
    }
  }
}

/** One blow of a flat chisel: drops in steeply, runs out shallow. */
function gouge(g: Ground, x: number, y: number, turn: number, long: number, half: number, depth: number): void {
  const { f, r } = g;
  const c = dcos(turn);
  const s = dsin(turn);
  const i0 = Math.max(0, Math.floor((x - long - f.x0) / f.mm));
  const i1 = Math.min(f.w, Math.ceil((x + long - f.x0) / f.mm));
  const j0 = Math.max(0, Math.floor((y - long - f.y0) / f.mm));
  const j1 = Math.min(f.h, Math.ceil((y + long - f.y0) / f.mm));
  for (let j = j0; j < j1; j++) {
    const dy = f.y0 + (j + 0.5) * f.mm - y;
    let p = j * f.w + i0;
    for (let i = i0; i < i1; i++, p++) {
      const dx = f.x0 + (i + 0.5) * f.mm - x;
      const u = (dx * c + dy * s) / long + 0.5;
      const v = Math.abs(dy * c - dx * s) / half;
      if (u < 0 || u > 1 || v > 1) continue;
      const z = -depth * Math.min(1, u * 5) * (1 - u) * Math.min(1, (1 - v) * 3.5);
      if (z < r[p]!) {
        r[p] = z;
        g.bare[p] = Math.max(g.bare[p]!, 0.5);
      }
    }
  }
}

/** Acid from a root etches a shallow, dark, branching track. */
function rootlet(g: Ground, line: number[], half: number, depth: number, seed: number): void {
  const len = line.length >> 1;
  for (let k = 0; k < len; k++) {
    const w = half * (1 - (0.6 * k) / len) * (0.85 + 0.3 * node(seed, k, 3));
    patch(g, line[k * 2]!, line[k * 2 + 1]!, w * 1.6, 0.25, 0.8, seed, (p, weight) => {
      const z = -depth * weight;
      if (z < g.r[p]!) g.r[p] = z;
      g.dirt[p] = Math.max(g.dirt[p]!, 0.6 * weight);
    });
  }
}
