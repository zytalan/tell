/**
 * What each substance does of its own accord: clay cracks and peels, wood shows its years, bronze blooms green, papyrus
 * frays along its fibres. Geometry first; pigments only where the substance itself carries them.
 */
import { clamp, clamp01, datan2, dcos, dsin, smoothstep, TAU } from '../../kernel/index.ts';
import { wobble } from './body.ts';
import { addNoise, addSpeckle, addStreaks, blurred, field, node, seedOf, spread } from './field.ts';
import { crack, patch, pits, pixelAt, scatter, wander, type Ground } from './ground.ts';

export function behave(g: Ground, unit: number): void {
  const { spec } = g;
  const S = Math.min(spec.width, spec.height);
  switch (g.body.fabric) {
    case 'clay':
      if (spec.wear > 0.05) peel(g, 9, 9, 0.16, 3.1, 0.75);
      pocks(g, 'fine', 0.42, 0.07, 2.05, 1.35, 0.5, 0.35);
      pocks(g, 'coarse', 1.5, 0.3, 2.9, 1.75, 0.55, 0.45);
      // Chaff that burnt or rotted out of the clay.
      pits(g, 'chaff', { fresh: 0.25, worn: 0.6, min: 0.1, max: 0.2, depth: 1.1, dirt: 0.5, long: 6 });
      cracks(g, 0.7 + spec.wear * 2.6, [0.05, 0.15], unit);
      strain(g, S, 0.14, unit);
      chips(g, unit, 0.12);
      break;
    case 'pottery':
      pottery(g, unit);
      break;
    case 'limestone':
    case 'sandstone':
    case 'basalt':
    case 'diorite':
      stone(g, unit);
      break;
    case 'carnelian':
    case 'lapis':
    case 'chalcedony':
    case 'haematite':
    case 'steatite':
      gem(g, unit);
      break;
    case 'bronze':
      if (spec.support === 'coin' || spec.support === 'ring') coin(g, unit);
      else bronze(g, unit);
      break;
    case 'silver':
    case 'gold':
      coin(g, unit);
      break;
    case 'lead':
      lead(g, unit);
      break;
    case 'bone':
      bone(g, unit);
      break;
    case 'wood':
      wood(g, unit);
      break;
    case 'papyrus':
      papyrus(g);
      break;
    case 'skin':
      skin(g);
      break;
    case 'leaf':
      leaf(g);
      break;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Shared habits
// ---------------------------------------------------------------------------------------------------------------

/** Three octaves with about unit spread: the raw material of everything decided by a threshold. */
function lumps(g: Ground, name: string, across: number, down: number): Float32Array {
  const v = field(g.f);
  const s = seedOf(g.rng, 'lumps', name);
  addNoise(v, g.f, s, across, down, 0.8);
  addNoise(v, g.f, s + 1, across * 0.42, down * 0.42, 0.52);
  addNoise(v, g.f, s + 2, across * 0.17, down * 0.17, 0.26);
  return v;
}

/** Holes where noise rises above a threshold that wear lowers: irregular, of all sizes, never round. Negative depth makes warts. */
function pocks(g: Ground, name: string, cell: number, depth: number, fresh: number, worn: number, sharp: number, dirt: number, pigment?: Float32Array): void {
  const { tex, wear } = g;
  const v = lumps(g, name, cell, cell);
  const slope = 1 / sharp;
  for (let p = 0; p < v.length; p++) {
    const w = wear[p]!;
    const t = (v[p]! - fresh + (fresh - worn) * (w < 1 ? w : 1)) * slope;
    if (t <= 0) continue;
    const k = t >= 1 ? 1 + 0.25 * (t - 1) : t * t * (3 - 2 * t);
    tex[p] = tex[p]! - depth * k;
    const d = k > 1 ? 1 : k;
    if (dirt * d > g.dirt[p]!) g.dirt[p] = dirt * d;
    if (pigment && d > pigment[p]!) pigment[p] = d;
  }
}

/** The outer skin comes off in scales: a step down with a sharp, ragged rim, and other ground inside. */
function peel(g: Ground, across: number, down: number, step: number, fresh: number, worn: number, pigment?: Float32Array): void {
  const { f, tex, wear, bare } = g;
  const v = lumps(g, 'peel', across, down);
  addNoise(v, f, seedOf(g.rng, 'peel rim'), across * 0.06, down * 0.06, 0.16);
  const rim = 0.07 + (0.35 * f.mm) / Math.min(across, down);
  for (let p = 0; p < v.length; p++) {
    const w = wear[p]!;
    const t = (v[p]! - fresh + (fresh - worn) * (w < 1 ? w : 1)) / rim;
    if (t <= 0) continue;
    const k = t >= 1 ? 1 : t * t * (3 - 2 * t);
    tex[p] = tex[p]! - step * k * (1 + 0.03 * t);
    if (k > bare[p]!) bare[p] = k;
    if (pigment && k > pigment[p]!) pigment[p] = k;
  }
}

/** Fine lines along the zero crossings of noise: wrinkles, veins, craquelure. */
function creases(g: Ground, name: string, across: number, down: number, width: number, depth: number, pigment?: Float32Array): void {
  const { tex } = g;
  const v = lumps(g, name, across, down);
  const k = 1 / width;
  for (let p = 0; p < v.length; p++) {
    const t = 1 - Math.abs(v[p]!) * k;
    if (t <= 0) continue;
    tex[p] = tex[p]! - depth * t * t;
    if (pigment && t > pigment[p]!) pigment[p] = t;
  }
}

/** Patches of a pigment with ragged borders. `level` is the threshold in standard deviations. */
function bloom(g: Ground, name: string, pigment: Float32Array, across: number, down: number, level: number, soft: number, most: number): void {
  const v = lumps(g, name, across, down);
  for (let p = 0; p < v.length; p++) {
    const t = clamp01((v[p]! - level) / soft) * most;
    if (t > pigment[p]!) pigment[p] = t;
  }
}

function cracks(g: Ground, expected: number, width: [number, number], unit: number, heading?: number): void {
  const { spec, rng } = g;
  const S = Math.min(spec.width, spec.height);
  const stream = rng.fork('cracks');
  const count = stream.poisson(expected);
  for (let k = 0; k < count; k++) {
    const c = stream.fork(k);
    const a = c.float() * TAU;
    let x = spec.width * (0.5 + 0.56 * dcos(a));
    let y = spec.height * (0.5 + 0.56 * dsin(a));
    let turn = a + TAU / 2 + c.range(-0.7, 0.7);
    if (heading !== undefined) {
      // Substances with a grain split along it, from either end.
      const left = c.chance(0.5);
      x = left ? spec.width * c.range(-0.02, 0.3) : spec.width * c.range(0.7, 1.02);
      y = spec.height * c.range(0.08, 0.92);
      turn = heading + (left ? 0 : TAU / 2);
    }
    const step = Math.max(0.7, S * 0.01);
    const pts = wander(c, x, y, turn, S * c.range(0.3, 1.0) * (heading === undefined ? 1 : 2), step, heading === undefined ? 0.24 : 0.035);
    crack(g, pts, c.range(width[0], width[1]) * (0.6 + spec.wear), 0.5 * unit + 0.25, k);
  }
}

/** Whatever broke the object also ran a few cracks into what is left. */
function strain(g: Ground, S: number, width: number, unit: number): void {
  const { poly, broken } = g.piece;
  const n = broken.length;
  if (n === 0) return;
  const rng = g.rng.fork('strain');
  const base = 1.2 + 2.5 * g.spec.wear;
  const step = Math.max(0.7, S * 0.01);
  // Candidate places are fixed points of the plane, so the neighbour across the break cracks at the same spots.
  for (let k = 3; k + 3 < n; k++) {
    if (!broken[k]) continue;
    const x = poly[k * 2]!;
    const y = poly[k * 2 + 1]!;
    const c = rng.fork(Math.round(x * 8), Math.round(y * 8));
    if (!c.chance((base * 2.2) / n)) continue;
    const dx = poly[k * 2 + 4]! - poly[k * 2 - 4]!;
    const dy = poly[k * 2 + 5]! - poly[k * 2 - 3]!;
    const side = c.chance(0.5) ? 1 : -1;
    const pts = wander(c, x, y, datan2(side * dx, -side * dy) + c.range(-0.8, 0.8), S * c.range(0.12, 0.6), step, 0.26);
    crack(g, pts, width * c.range(0.5, 1.2), 0.5 * unit + 0.25, 900 + k);
  }
}

/** Bites out of the object's own edge, where it was dropped, stacked and packed. */
function chips(g: Ground, unit: number, spacing: number): void {
  const { spec, f } = g;
  const w = spec.wear;
  const S = Math.min(spec.width, spec.height);
  if (w <= 0) return;
  scatter(
    g,
    'chips',
    S * spacing,
    (x, y, rng) => {
      const p = pixelAt(f, x, y);
      if (p < 0) return;
      const e = g.edge[p]!;
      const size = unit * rng.range(0.8, 2.2) * (1 + rng.exponential(0.6));
      if (e < size * 0.1 || e > size * 0.9 || rng.float() > 0.25 + w) return;
      patch(g, x, y, size, 0.5, 0.45, seedOf(rng, 'shape'), (q, weight) => {
        const z = -weight * size * 0.36;
        if (z < g.r[q]!) {
          g.r[q] = z;
          g.bare[q] = Math.max(g.bare[q]!, Math.min(1, weight * 1.6));
        }
      });
    },
    0.9,
  );
}

/** Hairline scratches from handling, digging and cleaning. */
function scratches(g: Ground, perCm2: number, long: number, half: number, depth: number, shine: number): void {
  const { f, tex } = g;
  const cell = Math.max(4, long);
  scatter(
    g,
    'scratches',
    cell,
    (x, y, rng) => {
      const a = rng.float() * TAU;
      const l = long * rng.range(0.3, 1.3);
      const pts = [x, y, x + (l / 2) * dcos(a) + rng.gauss(0, l * 0.02), y + (l / 2) * dsin(a) + rng.gauss(0, l * 0.02), x + l * dcos(a), y + l * dsin(a)];
      const deep = depth * rng.range(0.3, 1.2);
      const n = Math.ceil(l / (f.mm * 0.7));
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * 2;
        const q = t < 1 ? 0 : 2;
        const u = t < 1 ? t : t - 1;
        const p = pixelAt(f, pts[q]! + (pts[q + 2]! - pts[q]!) * u, pts[q + 1]! + (pts[q + 3]! - pts[q + 1]!) * u);
        if (p < 0) continue;
        const v = deep * (1 - (t - 1) * (t - 1)) * Math.min(1, half / f.mm);
        tex[p] = tex[p]! - v;
        if (shine > 0) g.metal[p] = Math.max(g.metal[p]!, shine);
      }
    },
    (perCm2 * cell * cell) / 100,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Fired clay, stone
// ---------------------------------------------------------------------------------------------------------------

function pottery(g: Ground, unit: number): void {
  const { spec } = g;
  const S = Math.min(spec.width, spec.height);
  // Crushed lime and sand worked into the clay show as pale and dark grits; some have dropped out.
  const grit = field(g.f);
  addNoise(grit, g.f, seedOf(g.rng, 'grit'), 0.62, 0.62, 1);
  for (let p = 0; p < grit.length; p++) {
    const v = grit[p]!;
    if (v > 2.05) g.first[p] = Math.min(0.85, (v - 2.05) * 3.2);
    else if (v < -2.25) g.second[p] = Math.min(0.8, (-2.25 - v) * 3.2);
  }
  pocks(g, 'fine', 0.5, 0.09, 2.3, 1.6, 0.5, 0.4);
  pocks(g, 'coarse', 1.3, 0.24, 3.0, 2.1, 0.5, 0.4);
  if (spec.wear > 0.1) peel(g, 14, 9, 0.12, 3.4, 1.2);
  if (spec.support === 'vessel') cracks(g, 0.4 + spec.wear * 1.6, [0.08, 0.2], unit);
  strain(g, S, 0.1, unit * 0.7);
  if (spec.support === 'vessel') chips(g, 1.6, 0.05);
}

function stone(g: Ground, unit: number): void {
  const { spec, f, tex, rng } = g;
  const S = Math.min(spec.width, spec.height);
  const fabric = g.body.fabric;
  const w = spec.wear;
  const outdoors = spec.support !== 'statue';
  const pick = rng.fork('stone');
  const k = S / 430;
  // The mason's last pass over the face, still there where weather has not reached.
  const slant = pick.range(0.7, 1.15) * (pick.chance(0.5) ? 1 : -1);
  const dressed = field(f);
  if (spec.support === 'rock') addStreaks(dressed, f, seedOf(rng, 'dressing'), slant, 60, 7, 0.4);
  else if (fabric !== 'diorite') {
    addStreaks(dressed, f, seedOf(rng, 'dressing'), slant, 26 * k, 2.4 * k, 0.085 * k);
    addStreaks(dressed, f, seedOf(rng, 'dressing', 2), slant + 0.35, 17 * k, 3.4 * k, 0.05 * k);
  } else addStreaks(dressed, f, seedOf(rng, 'polish'), slant, 30, 1.2, 0.005);
  for (let p = 0; p < dressed.length; p++) tex[p] = tex[p]! + dressed[p]! * Math.max(0, 1 - 1.25 * g.wear[p]!);

  if (fabric === 'limestone') {
    pocks(g, 'fine', 2.2 * k + 0.6, 0.35, 2.4, 1.15, 0.6, 0.4);
    pocks(g, 'solution', 8 * k + 2, 1.1, 3.4, 1.7, 0.7, 0.45);
    if (w > 0.15) peel(g, 60 * k + 10, 44 * k + 8, 0.9 * k + 0.2, 3.6, 1.15);
  } else if (fabric === 'sandstone') {
    // Laid down in beds: colour in bands, and with time the softer beds stand back.
    bloom(g, 'beds', g.first, 420, 13, 0.5, 1.6, 0.5);
    pocks(g, 'fine', 1.8, 0.24, 2.3, 1.3, 0.6, 0.25);
    if (w > 0.1) peel(g, 90 * k + 10, 26 * k + 5, 1.2 * k + 0.2, 3.3, 0.95);
  } else if (fabric === 'basalt') {
    pocks(g, 'bubbles', 2.7, 0.75, 1.95, 1.75, 0.34, 0.7);
    pocks(g, 'big bubbles', 7, 1.3, 3.0, 2.6, 0.4, 0.7);
    const fleck = field(f);
    addNoise(fleck, f, seedOf(rng, 'fleck'), 1.25, 1.25, 1);
    addSpeckle(fleck, f, seedOf(rng, 'fleck fine'), 0.6, 0.5);
    for (let p = 0; p < fleck.length; p++) if (fleck[p]! > 1.7) g.first[p] = Math.min(0.55, (fleck[p]! - 1.7) * 0.9);
  } else {
    // Interlocked pale and black crystals.
    const c = field(f);
    addNoise(c, f, seedOf(rng, 'crystal'), 1.9, 1.9, 0.8);
    addNoise(c, f, seedOf(rng, 'crystal fine'), 0.9, 0.9, 0.6);
    for (let p = 0; p < c.length; p++) {
      if (c[p]! > 0.55) g.first[p] = Math.min(0.5, (c[p]! - 0.55) * 1.1);
      else if (c[p]! < -0.6) g.second[p] = Math.min(0.75, (-0.6 - c[p]!) * 1.3);
    }
    if (w > 0.2) pocks(g, 'fine', 2.4, 0.12, 3, 1.7, 0.6, 0.2);
  }
  if (outdoors && fabric !== 'diorite') {
    // Lichen: black crusts and small orange rosettes that like the upper parts of old stone.
    const many = w * (spec.support === 'rock' ? 1 : 0.7);
    if (fabric !== 'sandstone') bloom(g, 'black lichen', g.first, 34 * k + 6, 30 * k + 6, 2.9 - 1.7 * many, 0.8, 0.62);
    bloom(g, 'orange lichen', g.second, 20 * k + 5, 20 * k + 5, 3.3 - 1.2 * many, 0.5, 0.55);
  }
  cracks(g, 0.5 + w * 2.2, [0.25 * k + 0.05, 0.8 * k + 0.1], unit * 1.4);
  strain(g, S, 0.6 * k + 0.1, unit);
  if (spec.support !== 'rock') chips(g, unit * 1.3, 0.055);
}

/** Small hard stones, cut and polished. */
function gem(g: Ground, unit: number): void {
  const { f, rng, spec } = g;
  const w = spec.wear;
  switch (g.body.fabric) {
    case 'carnelian':
      bloom(g, 'cloud', g.first, 13, 9, 0.3, 2.2, 0.55);
      bloom(g, 'flaw', g.second, 3, 2, 2.3, 0.8, 0.6);
      break;
    case 'chalcedony': {
      // Agate: bands laid down one after another inside a hollow in the rock.
      const s = seedOf(rng, 'bands');
      const turn = rng.fork('bands').range(-0.6, 0.6);
      const depth = spread(f, 0.6, (x, y) => (x * dsin(turn) + y * dcos(turn)) / 2.6 + 1.5 * wobble(s, x / 11, y / 11) + 0.4 * wobble(s + 1, x / 4, y / 4));
      for (let p = 0; p < depth.length; p++) {
        const k = Math.floor(depth[p]!);
        const t = depth[p]! - k;
        const a = 0.5 + 0.5 * node(s, k, 1);
        const b = 0.5 + 0.5 * node(s, k + 1, 1);
        const v = a + (b - a) * smoothstep(t, 0.3, 0.7);
        g.first[p] = v * 0.6;
        g.second[p] = Math.max(0, 0.5 - v) * 0.9;
      }
      break;
    }
    case 'lapis': {
      creases(g, 'vein', 9, 5, 0.09, 0.002, g.first);
      for (let p = 0; p < g.first.length; p++) g.first[p] = g.first[p]! * 0.5;
      const gold = field(f);
      addNoise(gold, f, seedOf(rng, 'pyrite'), 0.32, 0.32, 0.8);
      addNoise(gold, f, seedOf(rng, 'pyrite drift'), 5, 5, 0.6);
      for (let p = 0; p < gold.length; p++)
        if (gold[p]! > 2.1) {
          g.second[p] = 1;
          g.metal[p] = 0.8;
        }
      break;
    }
    case 'haematite':
      for (let p = 0; p < g.metal.length; p++) g.metal[p] = 0.35;
      bloom(g, 'rust', g.first, 6, 5, 1.6, 0.7, 0.5);
      break;
    default:
      bloom(g, 'mottle', g.first, 5, 4, 0.3, 1.5, 0.6);
      bloom(g, 'mottle dark', g.second, 4, 3, 0.8, 1.2, 0.6);
  }
  scratches(g, 5 + 22 * w, 4, 0.02, 0.012 + 0.02 * w, 0);
  if (w > 0.1) pocks(g, 'fine', 0.5, 0.05, 3, 1.7, 0.4, 0.3);
  chips(g, unit * 0.55, 0.07);
  strain(g, 20, 0.05, unit * 0.3);
}

// ---------------------------------------------------------------------------------------------------------------
// Metal
// ---------------------------------------------------------------------------------------------------------------

function bronze(g: Ground, unit: number): void {
  const { f, tex, wear, spec } = g;
  const w = spec.wear;
  // Patina first: a smooth green skin over most of it, with redder oxide where that has gone.
  bloom(g, 'verdigris', g.first, 26, 20, 0.35 - 0.9 * w, 0.9, 0.85);
  bloom(g, 'cuprite', g.second, 12, 9, 1.7 - 0.5 * w, 0.35, 0.8);
  peel(g, 15, 11, 0.1, 2.7, 0.9);
  // Then the active corrosion, warts of pale green powder that burst and leave pits.
  const warts = field(f);
  pocks(g, 'warts', 2.6, -0.26, 2.7, 1.25, 0.6, 0, warts);
  pocks(g, 'pits', 1.4, 0.32, 2.6, 1.5, 0.5, 0.5);
  for (let p = 0; p < warts.length; p++) g.crust[p] = Math.max(g.crust[p]!, warts[p]! * 0.75);
  scratches(g, 1.6, 9, 0.05, 0.03, 0);
  // Edges and high places that hands or picks have rubbed show the metal.
  const shine = field(f);
  addNoise(shine, f, seedOf(g.rng, 'shine'), 5, 5, 1);
  for (let p = 0; p < shine.length; p++) {
    const e = 1 - smoothstep(g.edge[p]!, 0.2, 1.6);
    const t = clamp01((shine[p]! + 1.6 * e - 1.9 - wear[p]!) * 1.6) * (tex[p]! > -0.05 ? 1 : 0);
    if (t > 0) g.metal[p] = t * 0.8;
  }
  cracks(g, 0.3 + w, [0.06, 0.16], unit);
  strain(g, 100, 0.1, unit);
  chips(g, unit * 1.1, 0.06);
}

function lead(g: Ground, unit: number): void {
  const w = g.spec.wear;
  bloom(g, 'white', g.first, 17, 12, 0.6 - 0.9 * w, 1.1, 0.75);
  bloom(g, 'earth', g.second, 14, 9, 1.4 - 0.5 * w, 0.9, 0.4);
  peel(g, 11, 8, 0.05, 2.6, 0.6);
  pocks(g, 'pits', 1.1, 0.12, 2.7, 1.3, 0.6, 0.35);
  scratches(g, 4, 8, 0.05, 0.03, 0.18);
  cracks(g, 0.8 + 2 * w, [0.06, 0.2], unit);
  strain(g, 82, 0.12, unit);
}

/** Struck or engraved metal that has been through many hands. Hollows keep their tarnish, whatever stands up is bright. */
function coin(g: Ground, unit: number): void {
  const { f, r, spec, metal, dirt } = g;
  const w = spec.wear;
  scratches(g, 24 + 60 * w, 3.2, 0.025, 0.012 + 0.012 * w, 0);
  pocks(g, 'porous', 0.36, 0.035, 2.7, 1.7, 0.5, 0.3);
  chips(g, unit * 0.8, 0.08);
  const level = blurred(r, f.w, f.h, 0.55 / f.mm);
  const tarnish = lumps(g, 'tarnish', 6, 6);
  const gold = g.body.fabric === 'gold';
  const patina = g.body.fabric === 'bronze';
  for (let p = 0; p < r.length; p++) {
    const up = (r[p]! - level[p]!) / (0.35 * unit);
    const t = clamp01(0.42 - up * 0.75 + 0.22 * tarnish[p]!) * (gold ? 0.35 : 1);
    dirt[p] = Math.max(dirt[p]!, t * 0.85);
    metal[p] = clamp01((patina ? 0.55 : 1.15) - t * (patina ? 1.5 : 0.75));
    if (patina) g.first[p] = clamp01(0.5 + 0.35 * tarnish[p]! + t * 0.4 - metal[p]!);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Things that grew
// ---------------------------------------------------------------------------------------------------------------

function bone(g: Ground, unit: number): void {
  const w = g.spec.wear;
  // Vessels ran along the bone: fine pores and later cracks follow them.
  pits(g, 'pores', { fresh: 2.4, worn: 9, min: 0.07, max: 0.2, depth: 1.2, dirt: 0.7, long: 3.2 });
  bloom(g, 'stain', g.first, 60, 26, 0.6 - 0.7 * w, 1.5, 0.6);
  bloom(g, 'roots', g.second, 9, 5, 2.0 - 0.5 * w, 0.5, 0.5);
  if (w > 0.05) peel(g, 26, 7, 0.16, 3.0, 0.8);
  pocks(g, 'fine', 0.5, 0.05, 2.7, 1.7, 0.5, 0.3);
  cracks(g, 3 + 7 * w, [0.05, 0.22], unit * 1.2, 0);
  strain(g, 100, 0.12, unit);
  chips(g, unit * 1.6, 0.07);
}

function wood(g: Ground, unit: number): void {
  const { f, tex, wear, spec, first, second, rng } = g;
  const s = seedOf(rng, 'years');
  const pick = rng.fork('years');
  const heart = spec.width * pick.range(0.2, 0.8);
  const bow = pick.range(0.4, 1.1) * (pick.chance(0.5) ? 1 : -1);
  const pitch = pick.range(1.7, 2.9);
  const knot: [number, number, number] = [spec.width * pick.range(0.12, 0.88), spec.height * pick.range(0.25, 0.75), pick.range(2.2, 4)];
  const rings = spread(f, 1.6, (x, y) => {
    const dx = (x - heart) / spec.width;
    let v = (y + bow * 26 * dx * dx * 4) / pitch + 0.9 * wobble(s, x / 60, y / 14) + 0.25 * wobble(s + 1, x / 18, y / 5);
    // Years flow around a knot like water around a stone.
    const kx = (x - knot[0]) / (knot[2] * 3.4);
    const ky = (y - knot[1]) / (knot[2] * 1.5);
    const d = kx * kx + ky * ky;
    v += ((ky < 0 ? -1 : 1) * 2.4) / (1 + d * 1.6);
    return v;
  });
  for (let p = 0; p < rings.length; p++) {
    const v = rings[p]!;
    const k = Math.floor(v);
    const t = v - k;
    const strong = 0.6 + 0.4 * node(s, k, 5);
    const late = t < 0.9 ? t * t * t * 1.25 : (1 - t) * 9.1;
    first[p] = Math.min(0.85, late * strong * 0.75);
    // Soft early wood goes first; the hard late wood is left standing.
    tex[p] = tex[p]! + (late * strong - 0.35) * (0.02 + 0.3 * wear[p]!);
  }
  patch(g, knot[0], knot[1], knot[2], 0.25, 0.4, s, (p, w) => {
    second[p] = w * 0.8;
  });
  cracks(g, 3 + 6 * spec.wear, [0.07, 0.3], unit, 0);
  crack(g, wander(pick, knot[0] - knot[2], knot[1], 0.2, knot[2] * 2, 0.4, 0.1), 0.14, 0.6, 77);
  pits(g, 'worm', { fresh: 0.05, worn: 0.5, min: 0.5, max: 0.85, depth: 1.6, dirt: 0.9 });
  strain(g, 60, 0.1, unit);
  chips(g, unit * 1.2, 0.12);
}

function papyrus(g: Ground): void {
  const { f, edge, first, second, tex, rng, bare, wear } = g;
  const w = g.spec.wear;
  const s = seedOf(rng, 'fibre');
  // Strips of pith laid side by side, crossed by a second layer below; every fibre has its own shade.
  const fibre = field(f);
  addNoise(fibre, f, s, 110, 0.75, 0.75);
  addNoise(fibre, f, s + 1, 70, 0.3, 0.6);
  addNoise(fibre, f, s + 2, 300, 17, 0.55);
  addNoise(fibre, f, s + 3, 0.7, 90, 0.35);
  for (let p = 0; p < fibre.length; p++) {
    const v = fibre[p]!;
    if (v > 0.2) first[p] = Math.min(0.8, (v - 0.2) * 0.42);
    else second[p] = Math.min(0.6, (0.2 - v) * 0.3);
  }
  // Where the upper layer has gone, the lower one runs the other way.
  const v = lumps(g, 'layer', 9, 2.4);
  addNoise(v, f, s + 4, 14, 0.4, 0.3);
  const down = field(f);
  addNoise(down, f, s + 5, 0.8, 70, 1);
  for (let p = 0; p < v.length; p++) {
    const t = clamp01((v[p]! - 2.9 + 1.7 * Math.min(1, wear[p]!)) / 0.12);
    if (t === 0) continue;
    tex[p] = tex[p]! - 0.075 * t + 0.022 * t * down[p]!;
    bare[p] = Math.max(bare[p]!, t);
    first[p] = first[p]! * (1 - t) + t * clamp01(0.4 + 0.3 * down[p]!);
    g.ink[p] = g.ink[p]! * (1 - t);
  }
  fray(g, 1.5 + 2.5 * w, 14, 0.5);
  holes(g, 7, 3.2, 3.3 - 1.5 * w);
  for (let p = 0; p < edge.length; p++) {
    const e = edge[p]!;
    if (e < 5) g.dirt[p] = Math.max(g.dirt[p]!, 0.35 * (1 - Math.max(0, e) / 5));
  }
}

/** Fibres break at different places, so the edge is a comb. */
function fray(g: Ground, long: number, along: number, thick: number): void {
  const { f, edge } = g;
  const v = field(f);
  const s = seedOf(g.rng, 'fray');
  addNoise(v, f, s, along, thick, 0.7);
  addNoise(v, f, s + 1, along * 0.5, thick * 0.45, 0.6);
  addNoise(v, f, s + 2, 9, 9, 0.6);
  for (let p = 0; p < v.length; p++) if (edge[p]! < long * 3) edge[p] = edge[p]! + long * (0.34 * v[p]! - 0.4);
}

/** Holes right through: worms, mould, and the folds of two thousand years. */
function holes(g: Ground, across: number, down: number, level: number): void {
  const { f, edge, tex } = g;
  const v = lumps(g, 'holes', across, down);
  addNoise(v, f, seedOf(g.rng, 'hole rim'), across * 0.5, 0.45, 0.22);
  for (let p = 0; p < v.length; p++) {
    const t = (level - v[p]!) * Math.min(across, down) * 0.5;
    if (t < edge[p]!) edge[p] = t;
    if (t < 1 && t > 0) tex[p] = tex[p]! - 0.03 * (1 - t);
  }
}

function skin(g: Ground): void {
  const { f, edge, first, second, rng } = g;
  const w = g.spec.wear;
  // Pores where the hair grew, in drifts; wrinkles; the edges are darker from handling and glue.
  const hair = field(f);
  addNoise(hair, f, seedOf(rng, 'hair'), 0.75, 0.75, 0.9);
  addNoise(hair, f, seedOf(rng, 'hair drift'), 22, 22, 0.6);
  for (let p = 0; p < hair.length; p++) {
    const t = hair[p]! - 1.55;
    if (t <= 0) continue;
    first[p] = Math.min(0.5, t * 0.9);
    g.tex[p] = g.tex[p]! - Math.min(0.03, t * 0.05);
  }
  creases(g, 'wrinkle', 26, 17, 0.045, 0.09 + 0.1 * w, first);
  creases(g, 'fine wrinkle', 6, 4, 0.05, 0.02 + 0.03 * w);
  bloom(g, 'damp', second, 40, 34, 1.1 - 0.9 * w, 1.6, 0.6);
  holes(g, 9, 8, 3.7 - 1.3 * w);
  const v = field(f);
  addNoise(v, f, seedOf(rng, 'rim'), 7, 7, 1);
  for (let p = 0; p < edge.length; p++) {
    const e = edge[p]! + v[p]! * 1.4;
    if (e < 7) second[p] = Math.max(second[p]!, 0.62 * (1 - clamp(e, 0, 7) / 7));
  }
  cracks(g, 1 + 3 * w, [0.05, 0.12], 0.2);
}

function leaf(g: Ground): void {
  const { f, first, second, edge, rng } = g;
  const w = g.spec.wear;
  const s = seedOf(rng, 'vein');
  const v = field(f);
  addNoise(v, f, s, 240, 1.25, 0.8);
  addNoise(v, f, s + 1, 160, 0.42, 0.6);
  for (let p = 0; p < v.length; p++) if (v[p]! > 0.3) first[p] = Math.min(0.75, (v[p]! - 0.3) * 0.5);
  bloom(g, 'damp', second, 46, 10, 1.3 - 0.8 * w, 1.4, 0.6);
  fray(g, 0.7 + 1.6 * w, 7, 0.9);
  holes(g, 8, 2.6, 3.7 - 1.3 * w);
  for (let p = 0; p < edge.length; p++) if (edge[p]! < 2.5) second[p] = Math.max(second[p]!, 0.55 * (1 - Math.max(0, edge[p]!) / 2.5));
  cracks(g, 1.5 + 4 * w, [0.04, 0.12], 0.15, 0);
}
