/**
 * The ground as an engraver needs it: the triangles between the cells, on which side of the water every cell is, how steep
 * it is and which way down. The planet is known at one point every 55 km; whatever is drawn between these points is the
 * hand of the engraver. It wavers, but it never moves a cell to the other side of a coast or a river out of its valley.
 */
import type { GroundModel } from '../../worker/queries/atlas.ts';

const LAKE = 2;
const ICE = 3;
const DESERT = 10;
const COLD_DESERT = 11;
const WETLAND = 16;

export type Cover = 'ice' | 'desert' | 'marsh' | undefined;
export const coverOf = (biome: number): Cover => (biome === ICE ? 'ice' : biome === DESERT || biome === COLD_DESERT ? 'desert' : biome === WETLAND ? 'marsh' : undefined);

export interface Terrain {
  readonly ground: GroundModel;
  readonly count: number;
  /** Three cells for each triangle, counter-clockwise from outside. */
  readonly triangles: Uint32Array;
  /** Above 0 on land, below 0 on water, about 1 far from the shore. */
  readonly shore: Float32Array;
  /** Metres per kilometre, pointing uphill along the ground: x, y, z for each cell. */
  readonly climb: Float32Array;
  /** Where things that belong to a cell are drawn: a little off its centre, so that nothing betrays the grid. */
  readonly place: Float32Array;
}

/** Repeatable number in 0..1 for a pair of whole numbers. */
export function chance(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function corner(ix: number, iy: number, iz: number, x: number, y: number, z: number): number {
  let h = Math.imul(ix, 0x1b873593) ^ Math.imul(iy, 0x5bd1e995) ^ Math.imul(iz, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 12;
  // Twelve directions, as Perlin had them.
  switch (h & 15) {
    case 0: case 12: return x + y;
    case 1: case 13: return -x + y;
    case 2: return x - y;
    case 3: return -x - y;
    case 4: return x + z;
    case 5: return -x + z;
    case 6: return x - z;
    case 7: return -x - z;
    case 8: return y + z;
    case 9: case 14: return -y + z;
    case 10: return y - z;
    default: return -y - z;
  }
}

/** Smooth noise, about -1..1, one feature per unit. */
export function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  return mix(
    mix(mix(corner(ix, iy, iz, fx, fy, fz), corner(ix + 1, iy, iz, fx - 1, fy, fz), u), mix(corner(ix, iy + 1, iz, fx, fy - 1, fz), corner(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz), u), v),
    mix(mix(corner(ix, iy, iz + 1, fx, fy, fz - 1), corner(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1), u), mix(corner(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), corner(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1), u), v),
    w,
  );
}

export function survey(ground: GroundModel): Terrain {
  const { x, y, z, adj, adjStart, elevation, biome, radiusKm } = ground;
  const count = x.length;

  const triangles = new Uint32Array((count - 2) * 2 * 3);
  let t = 0;
  for (let i = 0; i < count; i++) {
    const from = adjStart[i]!;
    const n = adjStart[i + 1]! - from;
    for (let k = 0; k < n; k++) {
      const a = adj[from + k]!;
      const b = adj[from + ((k + 1) % n)]!;
      if (i < a && i < b) {
        triangles[t++] = i;
        triangles[t++] = a;
        triangles[t++] = b;
      }
    }
  }

  const wet = (i: number): boolean => elevation[i]! < 0 || biome[i] === LAKE;
  const shore = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // A lake of one cell would drown a third of its neighbours if it counted as much as the sea.
    const far = Math.min(1, 0.36 + Math.abs(elevation[i]!) / 420);
    shore[i] = biome[i] === LAKE ? -0.36 : wet(i) ? -far : far;
  }

  const climb = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (wet(i)) continue;
    const from = adjStart[i]!;
    const to = adjStart[i + 1]!;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let k = from; k < to; k++) {
      const j = adj[k]!;
      const dx = x[j]! - x[i]!;
      const dy = y[j]! - y[i]!;
      const dz = z[j]! - z[i]!;
      const d2 = dx * dx + dy * dy + dz * dz;
      // The sea floor is nobody's business: a coast is not a cliff because the water is deep.
      const rise = (Math.max(0, elevation[j]!) - Math.max(0, elevation[i]!)) / (d2 * radiusKm);
      gx += dx * rise;
      gy += dy * rise;
      gz += dz * rise;
    }
    const share = 2 / (to - from);
    climb[i * 3] = gx * share;
    climb[i * 3 + 1] = gy * share;
    climb[i * 3 + 2] = gz * share;
  }

  const place = new Float32Array(count * 3);
  const cell = Math.sqrt((4 * Math.PI) / count);
  for (let i = 0; i < count; i++) {
    let coast = false;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) if (wet(adj[k]!) !== wet(i)) coast = true;
    const far = cell * (coast ? 0.13 : 0.27) * Math.sqrt(chance(i, 1));
    const turn = 2 * Math.PI * chance(i, 2);
    const [e, n] = frameAt(x[i]!, y[i]!, z[i]!);
    const c = Math.cos(turn) * far;
    const s = Math.sin(turn) * far;
    const px = x[i]! + e[0] * c + n[0] * s;
    const py = y[i]! + e[1] * c + n[1] * s;
    const pz = z[i]! + e[2] * c + n[2] * s;
    const l = Math.hypot(px, py, pz);
    place[i * 3] = px / l;
    place[i * 3 + 1] = py / l;
    place[i * 3 + 2] = pz / l;
  }
  return { ground, count, triangles, shore, climb, place };
}

type Vec = [number, number, number];

/** East and north at a point of the unit sphere. At the poles any east will do. */
export function frameAt(x: number, y: number, z: number): [Vec, Vec] {
  const l = Math.hypot(x, y);
  const e: Vec = l < 1e-9 ? [0, 1, 0] : [-y / l, x / l, 0];
  return [e, [y * 0 - z * e[1], z * e[0], x * e[1] - y * e[0]]];
}

/** The cell a point belongs to, walking from a cell nearby. */
export function cellUnder(g: GroundModel, px: number, py: number, pz: number, from = 0): number {
  let here = from;
  let best = g.x[here]! * px + g.y[here]! * py + g.z[here]! * pz;
  for (;;) {
    let next = here;
    for (let k = g.adjStart[here]!; k < g.adjStart[here + 1]!; k++) {
      const j = g.adj[k]!;
      const d = g.x[j]! * px + g.y[j]! * py + g.z[j]! * pz;
      if (d > best) {
        best = d;
        next = j;
      }
    }
    if (next === here) return here;
    here = next;
  }
}
