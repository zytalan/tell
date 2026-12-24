/**
 * The geodesic grid and everything one asks of it: neighbours, distances, nearest cell, interpolation, least-cost
 * spreading. Cells are the vertices of a subdivided icosahedron; their Voronoi polygons (hexagons and twelve
 * pentagons) tile the sphere.
 */
import { PI, dasin, datan, datan2, dcos, dsin } from '../kernel/index.ts';
import type { CellId, GeoGrid } from './types.ts';

/** Icosahedron edge as an angle: atan(2). */
const EDGE = datan(2);

/** Corners: 0 north pole, 1..5 upper ring, 6..10 lower ring, 11 south pole. */
function icosahedron(): { points: [number, number, number][]; faces: [number, number, number][] } {
  const z = 1 / Math.sqrt(5);
  const r = 2 * z;
  const points: [number, number, number][] = [[0, 0, 1]];
  for (let i = 0; i < 5; i++) points.push([r * dcos((2 * PI * i) / 5), r * dsin((2 * PI * i) / 5), z]);
  for (let i = 0; i < 5; i++) points.push([r * dcos((PI * (2 * i + 1)) / 5), r * dsin((PI * (2 * i + 1)) / 5), -z]);
  points.push([0, 0, -1]);
  const faces: [number, number, number][] = [];
  // Five strips from pole to pole, so that consecutive faces touch and ids stay close on the ground.
  for (let i = 0; i < 5; i++) {
    const u0 = 1 + i;
    const u1 = 1 + ((i + 1) % 5);
    const l0 = 6 + i;
    const l1 = 6 + ((i + 1) % 5);
    faces.push([0, u0, u1], [u0, l0, u1], [l0, l1, u1], [11, l1, l0]);
  }
  return { points, faces };
}

export function makeGrid(freq: number, radiusKm: number): GeoGrid {
  if (!Number.isInteger(freq) || freq < 2) throw new Error(`Grid frequency must be an integer of at least 2, got ${freq}`);
  const count = 10 * freq * freq + 2;
  const x = new Float64Array(count);
  const y = new Float64Array(count);
  const z = new Float64Array(count);
  const { points, faces } = icosahedron();

  // Subdividing by equal angles instead of equal chords keeps cell areas within about 20 % of each other.
  const weight = new Float64Array(freq + 1);
  for (let k = 0; k <= freq; k++) weight[k] = dsin((EDGE * k) / freq);

  let next = 0;
  const corner = new Int32Array(12).fill(-1);
  const edges = new Map<number, Int32Array>();
  /** Id of a cell on the edge between two corners, `t` steps from the lower-numbered one, as a shared slot. */
  const edgeSlots = (a: number, b: number): Int32Array => {
    const key = Math.min(a, b) * 12 + Math.max(a, b);
    let s = edges.get(key);
    if (!s) {
      s = new Int32Array(freq + 1).fill(-1);
      edges.set(key, s);
    }
    return s;
  };
  const triCount = 20 * freq * freq;
  const tri = new Uint32Array(triCount * 3);
  let ti = 0;
  let above = new Int32Array(freq + 1);
  let row = new Int32Array(freq + 1);

  for (const [A, B, C] of faces) {
    const pa = points[A]!;
    const pb = points[B]!;
    const pc = points[C]!;
    const ab = edgeSlots(A, B);
    const ac = edgeSlots(A, C);
    const bc = edgeSlots(B, C);
    for (let r = 0; r <= freq; r++) {
      for (let s = 0; s <= r; s++) {
        const wa = freq - r;
        const wb = r - s;
        const wc = s;
        let slots: Int32Array | undefined;
        let at = 0;
        if (wa === freq || wb === freq || wc === freq) {
          slots = corner;
          at = wa === freq ? A : wb === freq ? B : C;
        } else if (wc === 0) {
          slots = ab;
          at = A < B ? wb : wa;
        } else if (wb === 0) {
          slots = ac;
          at = A < C ? wc : wa;
        } else if (wa === 0) {
          slots = bc;
          at = B < C ? wc : wb;
        }
        let id = slots ? slots[at]! : -1;
        if (id < 0) {
          id = next++;
          if (slots) slots[at] = id;
          const fa = weight[wa]!;
          const fb = weight[wb]!;
          const fc = weight[wc]!;
          const px = fa * pa[0] + fb * pb[0] + fc * pc[0];
          const py = fa * pa[1] + fb * pb[1] + fc * pc[1];
          const pz = fa * pa[2] + fb * pb[2] + fc * pc[2];
          const l = Math.sqrt(px * px + py * py + pz * pz);
          x[id] = px / l;
          y[id] = py / l;
          z[id] = pz / l;
        }
        row[s] = id;
      }
      for (let s = 0; s < r; s++) {
        tri[ti++] = above[s]!;
        tri[ti++] = row[s]!;
        tri[ti++] = row[s + 1]!;
        if (s + 1 < r) {
          tri[ti++] = above[s]!;
          tri[ti++] = row[s + 1]!;
          tri[ti++] = above[s + 1]!;
        }
      }
      const t = above;
      above = row;
      row = t;
    }
  }

  // Around a corner of a counter-clockwise triangle the other two follow each other counter-clockwise, which is
  // enough to chain each cell's neighbours in order.
  const degree = new Uint8Array(count);
  const after = new Int32Array(count * 12);
  for (let t = 0; t < tri.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const c = tri[t + k]!;
      const p = c * 12 + degree[c]! * 2;
      after[p] = tri[t + ((k + 1) % 3)]!;
      after[p + 1] = tri[t + ((k + 2) % 3)]!;
      degree[c] = degree[c]! + 1;
    }
  }
  const adjStart = new Uint32Array(count + 1);
  for (let i = 0; i < count; i++) adjStart[i + 1] = adjStart[i]! + degree[i]!;
  const adj = new Uint32Array(adjStart[count]!);
  for (let i = 0; i < count; i++) {
    const n = degree[i]!;
    let cur = after[i * 12]!;
    for (let k = 1; k < n; k++) cur = Math.min(cur, after[i * 12 + k * 2]!);
    for (let k = 0; k < n; k++) {
      adj[adjStart[i]! + k] = cur;
      for (let m = 0; m < n; m++)
        if (after[i * 12 + m * 2]! === cur) {
          cur = after[i * 12 + m * 2 + 1]!;
          break;
        }
    }
  }

  const lat = new Float64Array(count);
  const lon = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    lat[i] = dasin(z[i]!);
    const l = datan2(y[i]!, x[i]!);
    lon[i] = l <= -PI ? PI : l;
  }

  const areaKm2 = new Float64Array(count);
  const grid: GeoGrid = { freq, count, radiusKm, x, y, z, lat, lon, areaKm2, adjStart, adj };
  const poly = new Float64Array(18);
  for (let i = 0; i < count; i++) {
    const n = writeCorners(grid, i, poly);
    let excess = 0;
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n;
      excess += triangleArea(
        x[i]!, y[i]!, z[i]!,
        poly[k * 3]!, poly[k * 3 + 1]!, poly[k * 3 + 2]!,
        poly[m * 3]!, poly[m * 3 + 1]!, poly[m * 3 + 2]!,
      );
    }
    areaKm2[i] = excess * radiusKm * radiusKm;
  }
  return grid;
}

/** Area of a spherical triangle on the unit sphere (van Oosterom and Strackee). */
function triangleArea(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): number {
  const det = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  const den = 1 + ax * bx + ay * by + az * bz + bx * cx + by * cy + bz * cz + cx * ax + cy * ay + cz * az;
  return 2 * datan2(Math.abs(det), den);
}

/** Writes the Voronoi corners of a cell into `out` as xyz triples and returns how many there are. */
function writeCorners(grid: GeoGrid, i: CellId, out: Float64Array): number {
  const { x, y, z, adj, adjStart } = grid;
  const s = adjStart[i]!;
  const n = adjStart[i + 1]! - s;
  for (let k = 0; k < n; k++) {
    let a = i;
    let b = adj[s + k]!;
    let c = adj[s + ((k + 1) % n)]!;
    // The three cells that share a corner must agree on it to the last bit, or meshes would show cracks.
    if (b < a && b < c) {
      const t = a;
      a = b;
      b = c;
      c = t;
    } else if (c < a && c < b) {
      const t = a;
      a = c;
      c = b;
      b = t;
    }
    const ux = x[b]! - x[a]!;
    const uy = y[b]! - y[a]!;
    const uz = z[b]! - z[a]!;
    const vx = x[c]! - x[a]!;
    const vy = y[c]! - y[a]!;
    const vz = z[c]! - z[a]!;
    const px = uy * vz - uz * vy;
    const py = uz * vx - ux * vz;
    const pz = ux * vy - uy * vx;
    const l = Math.sqrt(px * px + py * py + pz * pz);
    out[k * 3] = px / l;
    out[k * 3 + 1] = py / l;
    out[k * 3 + 2] = pz / l;
  }
  return n;
}

/** Neighbours of a cell, counter-clockwise seen from outside. */
export function neighbours(grid: GeoGrid, i: CellId): CellId[] {
  const out: CellId[] = [];
  for (let k = grid.adjStart[i]!; k < grid.adjStart[i + 1]!; k++) out.push(grid.adj[k]!);
  return out;
}

export function forNeighbours(grid: GeoGrid, i: CellId, visit: (n: CellId) => void): void {
  const end = grid.adjStart[i + 1]!;
  for (let k = grid.adjStart[i]!; k < end; k++) visit(grid.adj[k]!);
}

/** Mean distance between neighbouring cell centres, in km. */
export function spacingKm(grid: GeoGrid): number {
  // Area of a hexagon with inradius d/2 is d^2 * sqrt(3)/2.
  return grid.radiusKm * Math.sqrt((8 * PI) / (Math.sqrt(3) * grid.count));
}

/** Great-circle distance between two cell centres. */
export function distanceKm(grid: GeoGrid, a: CellId, b: CellId): number {
  const { x, y, z } = grid;
  const dx = x[a]! - x[b]!;
  const dy = y[a]! - y[b]!;
  const dz = z[a]! - z[b]!;
  // By way of the chord, because the arc cosine of a dot product is blind to short distances.
  return 2 * grid.radiusKm * dasin(0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz));
}

/** Direction in which a great circle leaves `a` for `b`: radians clockwise from north, in [0, 2 pi). */
export function bearing(grid: GeoGrid, a: CellId, b: CellId): number {
  const { x, y, z, lat, lon } = grid;
  const dx = x[b]! - x[a]!;
  const dy = y[b]! - y[a]!;
  const dz = z[b]! - z[a]!;
  const sl = dsin(lon[a]!);
  const cl = dcos(lon[a]!);
  const sp = dsin(lat[a]!);
  const cp = dcos(lat[a]!);
  const east = dy * cl - dx * sl;
  const north = dz * cp - (dx * cl + dy * sl) * sp;
  const t = datan2(east, north);
  return t < 0 ? t + 2 * PI : t;
}

/** Starting points for nearest-cell searches: the cells nearest to the middles of a cube-map's squares. */
const starts = new WeakMap<GeoGrid, { n: number; cells: Uint32Array }>();

function startTable(grid: GeoGrid): { n: number; cells: Uint32Array } {
  let t = starts.get(grid);
  if (t) return t;
  const n = Math.max(2, Math.ceil(grid.freq / 4));
  t = { n, cells: new Uint32Array(6 * n * n) };
  let hint = 0;
  for (let f = 0; f < 6; f++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = (2 * i + 1) / n - 1;
        const v = (2 * j + 1) / n - 1;
        const s = f & 1 ? -1 : 1;
        hint = f < 2 ? walk(grid, s, u, v, hint) : f < 4 ? walk(grid, u, s, v, hint) : walk(grid, u, v, s, hint);
        t.cells[(f * n + j) * n + i] = hint;
      }
  starts.set(grid, t);
  return t;
}

/** The mesh is a Delaunay triangulation, on which always stepping to the closest neighbour never gets stuck. */
function walk(grid: GeoGrid, px: number, py: number, pz: number, from: CellId): CellId {
  const { x, y, z, adj, adjStart } = grid;
  let c = from;
  let best = x[c]! * px + y[c]! * py + z[c]! * pz;
  for (;;) {
    const here = c;
    const end = adjStart[here + 1]!;
    for (let k = adjStart[here]!; k < end; k++) {
      const n = adj[k]!;
      const d = x[n]! * px + y[n]! * py + z[n]! * pz;
      if (d > best) {
        best = d;
        c = n;
      }
    }
    if (c === here) return c;
  }
}

/**
 * Cell nearest to a direction (need not be of unit length). Pass the previous answer as `hint` when asking for
 * points that lie close together, such as the pixels of a map.
 */
export function cellAt(grid: GeoGrid, px: number, py: number, pz: number, hint = -1): CellId {
  if (hint >= 0) return walk(grid, px, py, pz, hint);
  const { n, cells } = startTable(grid);
  const ax = Math.abs(px);
  const ay = Math.abs(py);
  const az = Math.abs(pz);
  let f: number;
  let u: number;
  let v: number;
  if (ax >= ay && ax >= az) {
    if (ax === 0) return 0;
    f = px > 0 ? 0 : 1;
    u = py / ax;
    v = pz / ax;
  } else if (ay >= az) {
    f = py > 0 ? 2 : 3;
    u = px / ay;
    v = pz / ay;
  } else {
    f = pz > 0 ? 4 : 5;
    u = px / az;
    v = py / az;
  }
  const i = Math.min(n - 1, Math.floor(((u + 1) / 2) * n));
  const j = Math.min(n - 1, Math.floor(((v + 1) / 2) * n));
  return walk(grid, px, py, pz, cells[(f * n + j) * n + i]!);
}

/** Cell nearest to a latitude and longitude in radians. */
export function cellAtLatLon(grid: GeoGrid, lat: number, lon: number, hint = -1): CellId {
  const c = dcos(lat);
  return cellAt(grid, c * dcos(lon), c * dsin(lon), dsin(lat), hint);
}

/**
 * The cell's polygon as unit vectors x0, y0, z0, x1, ..., counter-clockwise from outside. Corner k lies between
 * neighbour k and neighbour k + 1.
 */
export function corners(grid: GeoGrid, i: CellId): Float64Array {
  const out = new Float64Array((grid.adjStart[i + 1]! - grid.adjStart[i]!) * 3);
  writeCorners(grid, i, out);
  return out;
}

/** Triangles between cell centres, three ids each, counter-clockwise from outside. */
export function triangles(grid: GeoGrid): Uint32Array {
  const { adj, adjStart, count, freq } = grid;
  const out = new Uint32Array(60 * freq * freq);
  let t = 0;
  for (let i = 0; i < count; i++) {
    const s = adjStart[i]!;
    const n = adjStart[i + 1]! - s;
    for (let k = 0; k < n; k++) {
      const a = adj[s + k]!;
      const b = adj[s + ((k + 1) % n)]!;
      if (i < a && i < b) {
        out[t++] = i;
        out[t++] = a;
        out[t++] = b;
      }
    }
  }
  return out;
}

/** Where a point falls between three cells; `w` are barycentric weights that sum to 1. */
export interface Spot {
  a: CellId;
  b: CellId;
  c: CellId;
  wa: number;
  wb: number;
  wc: number;
}

/** Finds the triangle of cells around a point. `a` is the nearest cell; hand it back as `hint` for the next point. */
export function locate(grid: GeoGrid, px: number, py: number, pz: number, hint = -1, out?: Spot): Spot {
  const { x, y, z, adj, adjStart } = grid;
  const o = out ?? { a: 0, b: 0, c: 0, wa: 1, wb: 0, wc: 0 };
  const a = cellAt(grid, px, py, pz, hint);
  const s = adjStart[a]!;
  const n = adjStart[a + 1]! - s;
  const ax = x[a]!;
  const ay = y[a]!;
  const az = z[a]!;
  // Of the wedges around the nearest cell the point is in the one whose smallest weight is largest.
  let worst = -Infinity;
  for (let k = 0; k < n; k++) {
    const b = adj[s + k]!;
    const c = adj[s + ((k + 1) % n)]!;
    const bx = x[b]!;
    const by = y[b]!;
    const bz = z[b]!;
    const cx = x[c]!;
    const cy = y[c]!;
    const cz = z[c]!;
    const wa = px * (by * cz - bz * cy) + py * (bz * cx - bx * cz) + pz * (bx * cy - by * cx);
    const wb = px * (cy * az - cz * ay) + py * (cz * ax - cx * az) + pz * (cx * ay - cy * ax);
    const wc = px * (ay * bz - az * by) + py * (az * bx - ax * bz) + pz * (ax * by - ay * bx);
    const least = Math.min(wb, wc);
    if (least > worst) {
      worst = least;
      const ca = Math.max(0, wa);
      const cb = Math.max(0, wb);
      const cc = Math.max(0, wc);
      const t = ca + cb + cc;
      o.a = a;
      o.b = b;
      o.c = c;
      o.wa = t > 0 ? ca / t : 1;
      o.wb = t > 0 ? cb / t : 0;
      o.wc = t > 0 ? cc / t : 0;
      if (least >= 0) break;
    }
  }
  return o;
}

/** A per-cell field at any point of the sphere, interpolated between the three cells around it. */
export function sample(grid: GeoGrid, field: ArrayLike<number>, px: number, py: number, pz: number, hint = -1): number {
  const s = locate(grid, px, py, pz, hint);
  return field[s.a]! * s.wa + field[s.b]! * s.wb + field[s.c]! * s.wc;
}

/** All cells whose centre lies within `km` of the centre of `centre` (which comes first), nearest first. */
export function within(grid: GeoGrid, centre: CellId, km: number): CellId[] {
  const { x, y, z, adj, adjStart } = grid;
  const cx = x[centre]!;
  const cy = y[centre]!;
  const cz = z[centre]!;
  const angle = Math.min(PI, km / grid.radiusKm);
  const limit = angle >= PI ? 4.000001 : 2 - 2 * dcos(angle);
  const found: CellId[] = [centre];
  const dist = new Map<CellId, number>([[centre, 0]]);
  // Every cell has a neighbour that is closer to the centre, so the ones in range hang together.
  for (let head = 0; head < found.length; head++) {
    const i = found[head]!;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const n = adj[k]!;
      if (dist.has(n)) continue;
      const dx = x[n]! - cx;
      const dy = y[n]! - cy;
      const dz = z[n]! - cz;
      const d = dx * dx + dy * dy + dz * dz;
      dist.set(n, d);
      if (d <= limit) found.push(n);
    }
  }
  return found.sort((a, b) => dist.get(a)! - dist.get(b)! || a - b);
}

/** Groups of touching cells for which `member` holds, largest first. */
export function patches(grid: GeoGrid, member: (i: CellId) => boolean): CellId[][] {
  const { adj, adjStart, count } = grid;
  const seen = new Uint8Array(count);
  const out: CellId[][] = [];
  for (let s = 0; s < count; s++) {
    if (seen[s] || !member(s)) continue;
    const cells = [s];
    seen[s] = 1;
    for (let head = 0; head < cells.length; head++) {
      const c = cells[head]!;
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (seen[n] || !member(n)) continue;
        seen[n] = 1;
        cells.push(n);
      }
    }
    out.push(cells);
  }
  return out.sort((a, b) => b.length - a.length || a[0]! - b[0]!);
}

export interface Spread {
  /** Least total cost from any source; Infinity where nothing reaches. */
  cost: Float64Array;
  /** Previous cell on the best path; -1 for sources and unreached cells. */
  from: Int32Array;
  /** The source each cell is reached from, -1 where nothing reaches. */
  source: Int32Array;
}

export interface SpreadOptions {
  /** Do not go beyond this cost. */
  limit?: number;
  /** Head start (or handicap) of each source, parallel to `sources`. */
  initial?: ArrayLike<number>;
  /** Stop as soon as this cell is reached; costs beyond it are then not final. */
  until?: CellId;
}

/**
 * Multi-source Dijkstra over the grid. `cost(from, to)` prices the step between two neighbours; Infinity forbids it.
 * Ties go to the lower cell id, so the result does not depend on the order of `sources`.
 */
export function spread(
  grid: GeoGrid,
  sources: ArrayLike<CellId>,
  cost: (from: CellId, to: CellId) => number,
  options: SpreadOptions = {},
): Spread {
  const { adj, adjStart, count } = grid;
  const limit = options.limit ?? Infinity;
  const until = options.until ?? -1;
  const total = new Float64Array(count).fill(Infinity);
  const from = new Int32Array(count).fill(-1);
  const source = new Int32Array(count).fill(-1);
  // Indexed binary heap: each cell is in it at most once.
  const heap = new Int32Array(count);
  const place = new Int32Array(count).fill(-1);
  let size = 0;

  const before = (a: number, b: number): boolean => {
    const ca = total[a]!;
    const cb = total[b]!;
    return ca < cb || (ca === cb && a < b);
  };
  const rise = (at: number): void => {
    const c = heap[at]!;
    while (at > 0) {
      const p = (at - 1) >> 1;
      const q = heap[p]!;
      if (!before(c, q)) break;
      heap[at] = q;
      place[q] = at;
      at = p;
    }
    heap[at] = c;
    place[c] = at;
  };
  const offer = (c: CellId, value: number, prev: CellId, root: CellId): void => {
    if (!(value < total[c]!) || value > limit) return;
    total[c] = value;
    from[c] = prev;
    source[c] = root;
    if (place[c]! < 0) {
      place[c] = size;
      heap[size++] = c;
    }
    rise(place[c]!);
  };

  for (let s = 0; s < sources.length; s++) offer(sources[s]!, options.initial ? options.initial[s]! : 0, -1, sources[s]!);
  while (size > 0) {
    const c = heap[0]!;
    place[c] = -2;
    const last = heap[--size]!;
    if (size > 0) {
      let at = 0;
      for (;;) {
        let child = 2 * at + 1;
        if (child >= size) break;
        if (child + 1 < size && before(heap[child + 1]!, heap[child]!)) child++;
        if (!before(heap[child]!, last)) break;
        heap[at] = heap[child]!;
        place[heap[at]!] = at;
        at = child;
      }
      heap[at] = last;
      place[last] = at;
    }
    if (c === until) break;
    const base = total[c]!;
    const root = source[c]!;
    const end = adjStart[c + 1]!;
    for (let k = adjStart[c]!; k < end; k++) {
      const n = adj[k]!;
      if (place[n]! === -2) continue;
      offer(n, base + cost(c, n), c, root);
    }
  }
  return { cost: total, from, source };
}

/** The best path that `spread` found to a cell, from its source to the cell itself. Empty if it was not reached. */
export function pathTo(s: Spread, to: CellId): CellId[] {
  if (s.source[to]! < 0) return [];
  const out: CellId[] = [];
  for (let c = to; c >= 0; c = s.from[c]!) out.push(c);
  return out.reverse();
}

/** Level that leaves the given share of the surface above it, by halving the interval until it is certain. */
export function seaLevel(grid: GeoGrid, height: ArrayLike<number>, landFraction: number): number {
  const { areaKm2, count } = grid;
  let total = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < count; i++) {
    total += areaKm2[i]!;
    lo = Math.min(lo, height[i]!);
    hi = Math.max(hi, height[i]!);
  }
  while (hi - lo > 0.01) {
    const mid = (lo + hi) / 2;
    let above = 0;
    for (let i = 0; i < count; i++) if (height[i]! >= mid) above += areaKm2[i]!;
    if (above > total * landFraction) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Averages a field with its surroundings over roughly `km`. */
export function blur(grid: GeoGrid, field: Float64Array, km: number): Float64Array {
  const { adj, adjStart, count } = grid;
  const step = spacingKm(grid);
  // One pass of the six-neighbour mean spreads a spot by about 0.85 cells (standard deviation).
  const passes = Math.max(0, Math.round((km / step) * (km / step) * 1.4));
  let a: Float64Array = field;
  let b: Float64Array = new Float64Array(count);
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i < count; i++) {
      let s = a[i]!;
      const from = adjStart[i]!;
      const to = adjStart[i + 1]!;
      for (let k = from; k < to; k++) s += a[adj[k]!]!;
      b[i] = s / (to - from + 1);
    }
    if (a === field) {
      a = b;
      b = new Float64Array(count);
    } else {
      const t = a;
      a = b;
      b = t;
    }
  }
  return a;
}
