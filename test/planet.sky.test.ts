import { describe, expect, it } from 'vitest';
import { DEG, Rng } from '../src/kernel/index.ts';
import { cellAtLatLon, distanceKm, makeGrid } from '../src/planet/grid.ts';
import { makeSky, planSky } from '../src/planet/sky.ts';
import type { Eclipse, Sky } from '../src/planet/types.ts';

const grid = makeGrid(24, 2900);
const skyOf = (seed: string): Sky => makeSky(grid, planSky(Rng.of(seed, 'sky')));
const skies = Array.from({ length: 40 }, (_, i) => skyOf(`sky ${i}`));
const cells = Array.from({ length: grid.count }, (_, i) => i);
const town = (lat: number, lon: number): number => cellAtLatLon(grid, lat * DEG, lon * DEG);
const day = (sky: Sky, e: { year: number; day: number }): number => e.year * sky.yearDays + e.day;

describe('calendar', () => {
  it('has years and months of believable, uneven length', () => {
    for (const s of skies) {
      expect(s.yearDays).toBeGreaterThan(330);
      expect(s.yearDays).toBeLessThan(420);
      expect(Math.abs(s.yearDays - Math.round(s.yearDays))).toBeGreaterThan(1e-6);
      expect(s.monthDays).toBeGreaterThan(24);
      expect(s.monthDays).toBeLessThan(34);
      expect(s.axialTilt / DEG).toBeGreaterThan(15);
      expect(s.axialTilt / DEG).toBeLessThan(30);
    }
  });

  it('puts solar eclipses at new moon and lunar ones half a month later', () => {
    for (const s of skies.slice(0, 5)) {
      const all = s.eclipses(0, 120);
      const first = all.find((e) => e.kind === 'solar')!;
      for (const e of all) {
        const months = (day(s, e) - day(s, first)) / s.monthDays - (e.kind === 'solar' ? 0 : 0.5);
        // The moon runs fast and slow by turns, and days are whole.
        expect(Math.abs(months - Math.round(months)) * s.monthDays).toBeLessThan(2.2);
      }
    }
  });
});

describe('eclipses', () => {
  it('come at the stated rates to a given town', () => {
    const towns = [50, 35, 20, 5, -10, -25, -40].flatMap((lat) => [town(lat, 10), town(lat, 130), town(lat, -110)]);
    const years = 5000;
    let totals = 0;
    for (const s of skies.slice(0, 5)) {
      const n = { total: 0, partial: 0, lunar: 0 };
      for (const e of s.eclipses(0, years - 1))
        for (const t of towns) {
          const v = e.seenFrom(t);
          if (e.kind === 'lunar') n.lunar += v >= 1 / 3 ? 1 : 0;
          else {
            n.total += v >= 1 ? 1 : 0;
            n.partial += v >= 0.4 ? 1 : 0;
          }
        }
      const every = (k: number): number => (years * towns.length) / k;
      expect(every(n.total)).toBeGreaterThan(200);
      expect(every(n.total)).toBeLessThan(400);
      expect(every(n.partial)).toBeGreaterThan(3);
      expect(every(n.partial)).toBeLessThan(9);
      expect(every(n.lunar)).toBeGreaterThan(1);
      expect(every(n.lunar)).toBeLessThan(3);
      totals += n.total;
    }
    const mean = (5 * years * towns.length) / totals;
    expect(mean).toBeGreaterThan(240);
    expect(mean).toBeLessThan(340);
  }, 30_000);

  it('are the same whether asked for by the year or by the century, and in order', () => {
    const s = skies[7]!;
    const flat = (es: Eclipse[]): number[][] => es.map((e) => [e.year, e.day, e.magnitude, e.kind === 'solar' ? 1 : 0, e.seenFrom(1234)]);
    const whole = s.eclipses(1000, 1099);
    const parts: Eclipse[] = [];
    for (let y = 1000; y < 1100; y++) parts.push(...s.eclipses(y, y));
    expect(flat(parts)).toEqual(flat(whole));
    for (let k = 1; k < whole.length; k++) expect(day(s, whole[k]!)).toBeGreaterThanOrEqual(day(s, whole[k - 1]!));
    for (const e of whole) {
      expect(e.day).toBeGreaterThanOrEqual(0);
      expect(e.day).toBeLessThanOrEqual(s.yearDays);
      expect(e.magnitude).toBeGreaterThan(0);
      expect(e.magnitude).toBeLessThanOrEqual(1);
    }
  });

  it('darken the sun less and less with distance from the path of the shadow', () => {
    const total: { e: Eclipse; seen: number[] }[] = [];
    for (const s of skies.slice(0, 3)) {
      for (const e of s.eclipses(0, 60)) {
        if (e.kind === 'lunar' || e.magnitude < 1) continue;
        const seen = cells.map((c) => e.seenFrom(c));
        // Where the shadow only grazes the globe there is too little of a path to measure from.
        if (seen.filter((v) => v >= 1).length < 12) continue;
        total.push({ e, seen });
        break;
      }
    }
    expect(total).toHaveLength(3);
    for (const { e, seen } of total) {
      const path = cells.filter((c) => seen[c]! >= 1);
      // A narrow track, not a blot.
      expect(path.length).toBeLessThan(0.04 * grid.count);
      const bins: number[][] = [];
      for (const c of cells) {
        const km = Math.min(...path.map((p) => distanceKm(grid, p, c)));
        (bins[Math.floor(km / 400)] ??= []).push(seen[c]!);
        expect(seen[c]!).toBeLessThanOrEqual(e.magnitude);
        if (km > 4500) expect(seen[c]).toBe(0);
      }
      const typical = bins.map((b) => b.slice().sort((x, y) => x - y)[Math.floor(b.length / 2)]!);
      expect(typical[0]!).toBeGreaterThan(0.8);
      for (let k = 1; k < 6; k++) expect(typical[k]!).toBeLessThanOrEqual(typical[k - 1]!);
      // Not everybody is awake to it: the far side has night.
      expect(seen.filter((v) => v === 0).length / grid.count).toBeGreaterThan(0.4);
    }
  });

  it('let two towns share a chronology: the nearer to the path sees the deeper eclipse', () => {
    const s = skies[3]!;
    const a = town(35, 20);
    const b = town(42, 28);
    const apart = distanceKm(grid, a, b);
    expect(apart).toBeGreaterThan(300);
    expect(apart).toBeLessThan(700);
    const solar = s.eclipses(0, 1500).filter((e) => e.kind === 'solar');
    const both = solar.map((e) => [e.seenFrom(a), e.seenFrom(b)] as const).filter(([x, y]) => x > 0 || y > 0);
    expect(both.length).toBeGreaterThan(200);
    // Five hundred kilometres change what is seen, but not beyond recognition, unless the sun is just rising or setting.
    const gaps = both.map(([x, y]) => Math.abs(x - y)).sort((x, y) => x - y);
    expect(gaps[Math.floor(0.9 * gaps.length)]!).toBeLessThan(0.3);
    const deeperAtA = both.filter(([x, y]) => x > y).length / both.length;
    expect(deeperAtA).toBeGreaterThan(0.25);
    expect(deeperAtA).toBeLessThan(0.75);
    // A total eclipse in one is a deep one in the other.
    for (const [x, y] of both) if (x >= 1 || y >= 1) expect(Math.min(x, y)).toBeGreaterThan(0.45);
  });

  it('show a darkened moon to everyone who has the moon in the sky', () => {
    const deep = skies[2]!.eclipses(0, 40).filter((e) => e.kind === 'lunar' && e.magnitude > 0.5);
    expect(deep.length).toBeGreaterThan(5);
    for (const e of deep) {
      const seen = cells.map((c) => e.seenFrom(c));
      const awake = seen.filter((v) => v > 0).length / grid.count;
      expect(awake).toBeGreaterThan(0.45);
      expect(awake).toBeLessThan(0.75);
      expect(Math.max(...seen)).toBeCloseTo(e.magnitude, 2);
      // Nearly all who see it at all see it at its deepest.
      expect(seen.filter((v) => v > 0.95 * e.magnitude).length / grid.count).toBeGreaterThan(0.4);
    }
  });
});

describe('guests in the sky', () => {
  it('has one to three comets that keep their periods', () => {
    for (const s of skies) {
      expect(s.comets.length).toBeGreaterThanOrEqual(1);
      expect(s.comets.length).toBeLessThanOrEqual(3);
      const seen = s.apparitions(0, 3000);
      for (let k = 1; k < seen.length; k++) expect(day(s, seen[k]!)).toBeGreaterThanOrEqual(day(s, seen[k - 1]!));
      for (const c of s.comets) {
        expect(c.periodYears).toBeGreaterThanOrEqual(40);
        expect(c.periodYears).toBeLessThanOrEqual(180);
        const years = seen.filter((a) => a.comet.id === c.id).map((a) => a.year);
        expect(years[0]).toBe(c.firstYear);
        for (let k = 1; k < years.length; k++) expect(Math.abs(years[k]! - years[k - 1]! - c.periodYears)).toBeLessThan(1);
        expect(years.length).toBeGreaterThanOrEqual(Math.floor(3000 / c.periodYears));
      }
      const parts = Array.from({ length: 30 }, (_, k) => s.apparitions(k * 100, k * 100 + 99)).flat();
      expect(parts).toEqual(s.apparitions(0, 2999));
    }
  });

  it('has at most three new stars in 8000 years, and two to five wanderers', () => {
    for (const s of skies) {
      expect(s.newStars.length).toBeLessThanOrEqual(3);
      for (const n of s.newStars) {
        expect(n.year).toBeGreaterThanOrEqual(0);
        expect(n.year).toBeLessThan(8000);
        expect(n.day).toBeLessThan(s.yearDays);
        expect(Math.abs(n.declination)).toBeLessThanOrEqual(90 * DEG);
      }
      expect(s.wanderers.length).toBeGreaterThanOrEqual(2);
      expect(s.wanderers.length).toBeLessThanOrEqual(5);
      expect(new Set(s.wanderers.map((w) => w.colour)).size).toBe(s.wanderers.length);
    }
    expect(skies.some((s) => s.newStars.length === 0)).toBe(true);
    expect(skies.some((s) => s.newStars.length === 3)).toBe(true);
  });
});
