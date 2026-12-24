import { describe, expect, it } from 'vitest';
import { DEG, PI, Rng } from '../src/kernel/index.ts';
import {
  bearing,
  blur,
  cellAt,
  cellAtLatLon,
  corners,
  distanceKm,
  forNeighbours,
  makeGrid,
  neighbours,
  patches,
  pathTo,
  sample,
  seaLevel,
  spacingKm,
  spread,
  triangles,
  within,
} from '../src/planet/grid.ts';

const R = 2900;
const grid = makeGrid(16, R);

/** Uniform points on the sphere. */
function points(n: number): [number, number, number][] {
  const r = Rng.of('points', 'grid');
  return Array.from({ length: n }, () => {
    const z = r.range(-1, 1);
    const a = r.range(-PI, PI);
    const s = Math.sqrt(1 - z * z);
    // Only a test: engine-dependent trigonometry is harmless here.
    return [s * Math.cos(a), s * Math.sin(a), z];
  });
}
const nearest = (x: number, y: number, z: number): number => {
  let best = 0;
  let bd = -Infinity;
  for (let i = 0; i < grid.count; i++) {
    const d = grid.x[i]! * x + grid.y[i]! * y + grid.z[i]! * z;
    if (d > bd) {
      bd = d;
      best = i;
    }
  }
  return best;
};

describe('geodesic grid', () => {
  it.each([2, 5, 16])('has the right number of cells and neighbours at freq %i', (freq) => {
    const g = makeGrid(freq, R);
    expect(g.count).toBe(10 * freq * freq + 2);
    const degrees = Array.from({ length: g.count }, (_, i) => g.adjStart[i + 1]! - g.adjStart[i]!);
    expect(degrees.filter((d) => d === 5)).toHaveLength(12);
    expect(degrees.every((d) => d === 5 || d === 6)).toBe(true);
    expect(triangles(g)).toHaveLength(20 * freq * freq * 3);
  });

  it('has symmetric adjacency without repeats', () => {
    for (let i = 0; i < grid.count; i++) {
      const ns = neighbours(grid, i);
      expect(new Set(ns).size).toBe(ns.length);
      expect(ns).not.toContain(i);
      for (const n of ns) expect(neighbours(grid, n)).toContain(i);
    }
  });

  it('lists neighbours counter-clockwise seen from outside, with corner k between k and k + 1', () => {
    for (let i = 0; i < grid.count; i += 7) {
      const ns = neighbours(grid, i);
      const c = corners(grid, i);
      expect(c).toHaveLength(ns.length * 3);
      ns.forEach((a, k) => {
        const b = ns[(k + 1) % ns.length]!;
        // (a - i) x (b - i) points outward.
        const u = [grid.x[a]! - grid.x[i]!, grid.y[a]! - grid.y[i]!, grid.z[a]! - grid.z[i]!];
        const v = [grid.x[b]! - grid.x[i]!, grid.y[b]! - grid.y[i]!, grid.z[b]! - grid.z[i]!];
        const out =
          (u[1]! * v[2]! - u[2]! * v[1]!) * grid.x[i]! + (u[2]! * v[0]! - u[0]! * v[2]!) * grid.y[i]! + (u[0]! * v[1]! - u[1]! * v[0]!) * grid.z[i]!;
        expect(out).toBeGreaterThan(0);
        const at = (j: number): number => grid.x[j]! * c[k * 3]! + grid.y[j]! * c[k * 3 + 1]! + grid.z[j]! * c[k * 3 + 2]!;
        expect(at(a)).toBeCloseTo(at(i), 9);
        expect(at(b)).toBeCloseTo(at(i), 9);
      });
    }
  });

  it('covers the sphere exactly once', () => {
    const total = grid.areaKm2.reduce((s, a) => s + a, 0);
    expect(total / (4 * PI * R * R)).toBeCloseTo(1, 9);
    const hexes = Array.from(grid.areaKm2);
    expect(Math.max(...hexes) / Math.min(...hexes)).toBeLessThan(2.1);
  });

  it('keeps neighbours close together in memory', () => {
    let near = 0;
    let all = 0;
    for (let i = 0; i < grid.count; i++)
      forNeighbours(grid, i, (n) => {
        all++;
        if (Math.abs(n - i) <= 2 * grid.freq + 2) near++;
      });
    expect(near / all).toBeGreaterThan(0.8);
  });

  it('finds the nearest cell to any point, from any start', () => {
    for (const [x, y, z] of points(400)) {
      const c = nearest(x, y, z);
      expect(cellAt(grid, x, y, z)).toBe(c);
      expect(cellAt(grid, x, y, z, 0)).toBe(c);
    }
    for (let i = 0; i < grid.count; i += 13) expect(cellAtLatLon(grid, grid.lat[i]!, grid.lon[i]!)).toBe(i);
  });

  it('interpolates a field that varies evenly almost without error', () => {
    const f = Float64Array.from({ length: grid.count }, (_, i) => 3 * grid.x[i]! - 2 * grid.y[i]! + grid.z[i]!);
    for (const [x, y, z] of points(300)) expect(Math.abs(sample(grid, f, x, y, z) - (3 * x - 2 * y + z))).toBeLessThan(0.02);
    for (let i = 0; i < grid.count; i += 17) expect(sample(grid, f, grid.x[i]!, grid.y[i]!, grid.z[i]!)).toBeCloseTo(f[i]!, 9);
  });

  it('measures distance and direction', () => {
    const at = (lat: number, lon: number): number => cellAtLatLon(grid, lat * DEG, lon * DEG);
    const pole = at(90, 0);
    const equator = at(0, 30);
    expect(distanceKm(grid, pole, equator) / (R * (PI / 2 - grid.lat[equator]!))).toBeCloseTo(1, 6);
    expect(distanceKm(grid, equator, equator)).toBe(0);
    expect(bearing(grid, equator, pole)).toBeCloseTo(0, 6);
    expect(Math.abs(bearing(grid, at(0, 0), at(0, 60)) - PI / 2)).toBeLessThan(0.12);
    expect(Math.abs(bearing(grid, at(0, 0), at(0, -60)) - (3 * PI) / 2)).toBeLessThan(0.12);
  });

  it('collects the cells in range, nearest first', () => {
    for (const c of [0, 100, 777]) {
      const got = within(grid, c, 900);
      const want = Array.from({ length: grid.count }, (_, i) => i).filter((i) => distanceKm(grid, i, c) <= 900);
      expect(got.slice().sort((a, b) => a - b)).toEqual(want);
      const d = got.map((i) => distanceKm(grid, i, c));
      expect(d).toEqual(d.slice().sort((a, b) => a - b));
    }
    expect(within(grid, 5, 100000)).toHaveLength(grid.count);
  });
});

describe('spread', () => {
  const walk = (a: number, b: number): number => distanceKm(grid, a, b);

  it('finds least costs, and the way back', () => {
    const s = spread(grid, [40, 1200], walk);
    for (let i = 0; i < grid.count; i++) {
      const direct = Math.min(distanceKm(grid, 40, i), distanceKm(grid, 1200, i));
      expect(s.cost[i]!).toBeGreaterThanOrEqual(direct - 1e-6);
      // 2 / sqrt(3) on a flat honeycomb, a little more where the grid is stretched.
      expect(s.cost[i]!).toBeLessThan(direct * 1.25 + 1e-6);
      for (const n of neighbours(grid, i)) expect(s.cost[i]!).toBeLessThanOrEqual(s.cost[n]! + walk(n, i) + 1e-9);
      const path = pathTo(s, i);
      expect(path[0]).toBe(s.source[i]);
      expect(path[path.length - 1]).toBe(i);
    }
  });

  it('does not depend on the order of the sources, and respects limits, walls and head starts', () => {
    const a = spread(grid, [3, 900, 2000], walk);
    const b = spread(grid, [2000, 3, 900], walk);
    expect(a.source).toEqual(b.source);
    expect(a.cost).toEqual(b.cost);

    const short = spread(grid, [3], walk, { limit: 1000 });
    expect(short.cost.every((c) => c <= 1000 || c === Infinity)).toBe(true);
    expect(short.cost.some((c) => c === Infinity)).toBe(true);
    expect(pathTo(short, short.cost.indexOf(Infinity))).toEqual([]);

    const north = spread(grid, [cellAtLatLon(grid, 1, 0)], (_from, to) => (grid.lat[to]! > 0.2 ? 1 : Infinity));
    for (let i = 0; i < grid.count; i++) expect(north.cost[i] === Infinity).toBe(grid.lat[i]! <= 0.2);

    const start = spread(grid, [3, 900], walk, { initial: [0, 1e6] });
    expect(start.source.every((s) => s === 3)).toBe(true);
  });
});

describe('fields', () => {
  it('blurs without moving the mean, and finds the level that leaves a given share dry', () => {
    const r = Rng.of('field', 'grid');
    const f = Float64Array.from({ length: grid.count }, () => r.range(-1, 1));
    const mean = (g: ArrayLike<number>): number => Array.from(g).reduce((s, v) => s + v, 0) / grid.count;
    const soft = blur(grid, f, 3 * spacingKm(grid));
    expect(mean(soft)).toBeCloseTo(mean(f), 2);
    expect(Math.max(...soft)).toBeLessThan(0.5);

    const level = seaLevel(grid, f, 0.3);
    let dry = 0;
    for (let i = 0; i < grid.count; i++) if (f[i]! >= level) dry += grid.areaKm2[i]!;
    expect(dry / (4 * PI * R * R)).toBeCloseTo(0.3, 1);
  });

  it('groups touching cells, largest group first', () => {
    const caps = patches(grid, (i) => grid.z[i]! > 0.6 || grid.z[i]! < -0.8);
    expect(caps).toHaveLength(2);
    expect(caps[0]!.length).toBeGreaterThan(caps[1]!.length);
    expect(caps[0]!.every((i) => grid.z[i]! > 0.6)).toBe(true);
  });
});
