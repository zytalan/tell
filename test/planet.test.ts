import { describe, expect, it } from 'vitest';
import {
  BIOMES,
  MINERALS,
  dehydratePlanet,
  distanceKm,
  hydratePlanet,
  makePlanet,
  neighbours,
  spacingKm,
  type Planet,
} from '../src/planet/index.ts';
import {
  biomeShares,
  continents,
  desertBelts,
  desertRivers,
  districts,
  drainageFaults,
  farthestFromColour,
  landShare,
} from '../src/planet/survey.ts';

/** FNV-1a over the bytes of every array and the text of everything else. */
function fingerprint(p: Planet): string {
  let h = 0x811c9dc5;
  const eat = (byte: number): void => {
    h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  };
  const visit = (v: unknown): void => {
    if (ArrayBuffer.isView(v)) new Uint8Array(v.buffer, v.byteOffset, v.byteLength).forEach(eat);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) [k, x].forEach(visit);
    else if (typeof v !== 'function') for (const c of String(v)) eat(c.charCodeAt(0));
  };
  visit(p);
  return h.toString(16);
}

const SEEDS = Array.from({ length: 20 }, (_, i) => `s${i}`);
/** Twenty coarse planets, made once: several tests ask what is true of all of them. */
const planets = SEEDS.map((s) => makePlanet(s, { freq: 16 }));
const biomeOf = (p: Planet, c: number): string => BIOMES[p.biome[c]!]!;

describe('makePlanet', () => {
  it('is a function of the seed', () => {
    const a = makePlanet('twice', { freq: 16 });
    const b = makePlanet('twice', { freq: 16 });
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(fingerprint(makePlanet('thrice', { freq: 16 }))).not.toBe(fingerprint(a));
  });

  it('draws the same geography at every resolution', () => {
    const coarse = makePlanet('scale', { freq: 16 });
    const fine = makePlanet('scale', { freq: 32 });
    let same = 0;
    // Every second vertex of the fine grid lies on the coarse one.
    const byPlace = new Map<string, number>();
    const key = (p: Planet, i: number): string => [p.grid.x[i]!, p.grid.y[i]!, p.grid.z[i]!].map((v) => v.toFixed(6)).join().replace(/-0\.000000/g, '0.000000');
    for (let i = 0; i < fine.grid.count; i++) byPlace.set(key(fine, i), i);
    for (let i = 0; i < coarse.grid.count; i++) if (coarse.land[i] === fine.land[byPlace.get(key(coarse, i))!]) same++;
    expect(same / coarse.grid.count).toBeGreaterThan(0.88);
  });

  it('survives structuredClone, sky and all', () => {
    const p = makePlanet('clone', { freq: 12 });
    const q = hydratePlanet(structuredClone(dehydratePlanet(p)));
    expect(fingerprint(q)).toBe(fingerprint(p));
    const seen = (x: Planet): number[][] => x.sky.eclipses(100, 130).map((e) => [e.year, e.day, e.magnitude, e.seenFrom(7), e.seenFrom(800)]);
    expect(seen(q)).toEqual(seen(p));
    expect(q.sky.apparitions(0, 900)).toEqual(p.sky.apparitions(0, 900));
    // And again from the copy, as a worker would hand it on.
    expect(fingerprint(hydratePlanet(structuredClone(dehydratePlanet(q))))).toBe(fingerprint(p));
  });

  it('reports its progress in order', () => {
    const fracs: number[] = [];
    makePlanet('report', { freq: 12 }, (e) => fracs.push(e.frac));
    expect(fracs).toEqual(fracs.slice().sort((a, b) => a - b));
    expect(fracs[0]).toBe(0);
    expect(fracs[fracs.length - 1]).toBe(1);
  });
});

describe('land and sea', () => {
  it('has the land that was asked for', () => {
    for (const p of planets) expect(Math.abs(landShare(p) - 0.38)).toBeLessThan(0.008);
    expect(Math.abs(landShare(makePlanet('dry', { freq: 16, landFraction: 0.55 })) - 0.55)).toBeLessThan(0.015);
  });

  it('is cut into continents, usually two to five', () => {
    const n = planets.map((p) => continents(p).length);
    expect(Math.max(...n)).toBeLessThanOrEqual(7);
    expect(n.filter((k) => k >= 2 && k <= 5).length).toBeGreaterThanOrEqual(17);
  });

  it('agrees with itself about what is water', () => {
    for (const p of planets)
      for (let i = 0; i < p.grid.count; i++) {
        const b = biomeOf(p, i);
        const afloat = b === 'ocean' || b === 'shelf' || (b === 'ice' && !p.land[i]);
        expect(afloat).toBe(p.land[i] === 0);
        if (p.land[i] === 0) expect(p.elevation[i]!).toBeLessThan(0);
        else expect(p.elevation[i]!).toBeGreaterThanOrEqual(0);
        const shore = p.land[i] === 1 && b !== 'lake' && neighbours(p.grid, i).some((n) => !p.land[n]);
        expect(p.coastal[i] === 1).toBe(shore);
      }
  });
});

describe('climate and country', () => {
  it('mixes biomes: none above 30 % of the land, most kinds present', () => {
    for (const p of planets) {
      const shares = biomeShares(p);
      expect(shares[0]!.share).toBeLessThan(0.3);
      expect(shares.length).toBeGreaterThanOrEqual(12);
      expect(shares.reduce((s, b) => s + b.share, 0)).toBeCloseTo(1, 9);
    }
  });

  it('puts deserts under the trade winds or behind mountains', () => {
    const belts = planets.map(desertBelts);
    for (const d of belts) expect(d.explained).toBeGreaterThan(0.75);
    const all = belts.reduce((s, d) => s + d.km2, 0);
    expect(belts.reduce((s, d) => s + d.belt * d.km2, 0) / all).toBeGreaterThan(0.7);
  });

  it('is warm at the equator, cold at the poles and on heights, and wettest in the rain belt', () => {
    const mean = (f: (p: Planet) => Float32Array, where: (p: Planet, i: number) => boolean): number => {
      let s = 0;
      let n = 0;
      for (const p of planets)
        for (let i = 0; i < p.grid.count; i++)
          if (where(p, i)) {
            s += f(p)[i]!;
            n++;
          }
      return s / n;
    };
    const lat = (p: Planet, i: number): number => Math.abs(p.grid.lat[i]!) * (180 / Math.PI);
    const low = (p: Planet, i: number): boolean => p.land[i] === 1 && p.elevation[i]! < 400;
    expect(mean((p) => p.temp, (p, i) => low(p, i) && lat(p, i) < 10)).toBeGreaterThan(23);
    expect(mean((p) => p.temp, (p, i) => low(p, i) && lat(p, i) > 65)).toBeLessThan(-3);
    expect(mean((p) => p.temp, (p, i) => p.elevation[i]! > 3000 && lat(p, i) < 20)).toBeLessThan(12);
    const rain = (a: number, b: number): number => mean((p) => p.rain, (p, i) => p.land[i] === 1 && lat(p, i) >= a && lat(p, i) < b);
    expect(rain(0, 10)).toBeGreaterThan(2 * rain(20, 32));
    expect(rain(40, 55)).toBeGreaterThan(rain(65, 90));
    // Dry-summer coasts exist, and so do countries with dry winters.
    const seasons = planets.flatMap((p) => Array.from(p.rainSeason).filter((_, i) => p.land[i]));
    expect(Math.min(...seasons)).toBeLessThan(-0.3);
    expect(Math.max(...seasons)).toBeGreaterThan(0.5);
  });

  it('keeps soils, clay and travel costs within their scales', () => {
    for (const p of planets)
      for (let i = 0; i < p.grid.count; i++) {
        for (const f of [p.fertility, p.clay, p.seismic]) if (!(f[i]! >= 0 && f[i]! <= 1)) expect(f[i]).toBe('within 0..1');
        const r = p.roughness[i]!;
        if (!p.land[i]) expect([0.35, 0.45, 0.6, 10].some((v) => Math.abs(v - r) < 1e-6)).toBe(true);
        else if (biomeOf(p, i) === 'lake') expect(r).toBeLessThan(1);
        else expect(r >= 1 && r <= 10).toBe(true);
      }
    // Good soil is the exception, and it is found where rivers are.
    const p = planets[0]!;
    const by = (f: (i: number) => boolean): number => {
      const v = Array.from(p.fertility).filter((_, i) => p.land[i] && f(i));
      return v.reduce((s, x) => s + x, 0) / v.length;
    };
    expect(by((i) => p.discharge[i]! > 1500 && p.temp[i]! > 8)).toBeGreaterThan(2 * by((i) => p.discharge[i]! < 50));
  });
});

describe('rivers', () => {
  it('never run uphill and always arrive', () => {
    for (const p of [...planets, makePlanet('fine', { freq: 40 })]) {
      const { uphill, lost } = drainageFaults(p);
      expect(uphill).toEqual([]);
      expect(lost).toEqual([]);
    }
  });

  it('are courses of neighbouring cells that end as they say', () => {
    for (const p of planets) {
      const step = spacingKm(p.grid);
      p.rivers.forEach((r, id) => {
        expect(r.id).toBe(id);
        for (let k = 1; k < r.cells.length; k++) expect(p.downstream[r.cells[k - 1]!]).toBe(r.cells[k]);
        expect(r.lengthKm).toBeLessThan(r.cells.length * step * 1.4);
        for (const c of r.cells) expect(p.riverAt[c]).toBe(id);
        const mouth = r.cells[r.cells.length - 1]!;
        const next = p.downstream[mouth]!;
        expect(r.discharge).toBe(p.discharge[mouth]);
        expect(r.joins >= 0).toBe(r.endsIn === 'river');
        if (r.endsIn === 'sea') expect(p.land[next]).toBe(0);
        if (r.endsIn === 'lake') expect(biomeOf(p, next)).toBe('lake');
        if (r.endsIn === 'river') expect(p.rivers[r.joins]!.cells).toContain(next);
      });
    }
  });

  it('carry water through dry country on most planets', () => {
    const great = planets.map((p) => desertRivers(p).filter((km) => km > 450).length);
    expect(great.filter((n) => n >= 1).length).toBeGreaterThanOrEqual(16);
    expect(great.reduce((s, n) => s + n, 0) / great.length).toBeGreaterThan(1.5);
  });
});

describe('landmarks', () => {
  const VOCABULARY = new Set(
    ('white black red green blue big small long broad deep cold warm swift slow salt sweet reed fish smoke fire snow stone sand mud eagle wolf bear tree ' +
      'forest bright dark high low old two three horn tooth back head mouth hand').split(' '),
  );

  it('are describable, and there are many kinds', () => {
    for (const p of planets) {
      expect(new Set(p.landmarks.map((l) => l.kind)).size).toBeGreaterThanOrEqual(12);
      p.landmarks.forEach((l, id) => {
        expect(l.id).toBe(id);
        expect(l.cells).toContain(l.centre);
        expect(l.prominence >= 0 && l.prominence <= 1).toBe(true);
        expect(l.traits.length).toBeGreaterThan(0);
        for (const t of l.traits) expect(VOCABULARY.has(t) ? t : `unknown trait ${t}`).toBe(t);
        if (l.kind === 'river') expect(p.rivers[l.river!]!.cells).toEqual(l.cells);
      });
      expect(p.landmarks.filter((l) => l.kind === 'river')).toHaveLength(p.rivers.length);
    }
  });
});

describe('minerals', () => {
  it('are on land, and every kind occurs somewhere', () => {
    const found = new Set<string>();
    for (const p of planets)
      for (const d of p.deposits) {
        found.add(d.mineral);
        expect(p.land[d.cell]).toBe(1);
        expect(d.richness > 0 && d.richness <= 1).toBe(true);
      }
    expect([...found].sort()).toEqual([...MINERALS].sort());
  });

  it('keep tin scarce and away from the great copper, and lapis scarcer still', () => {
    for (const p of planets) {
      const tin = districts(p, 'tin');
      expect(tin.length).toBeGreaterThanOrEqual(2);
      expect(tin.length).toBeLessThanOrEqual(5);
      for (const t of tin) expect(t.length).toBeLessThanOrEqual(3);
      const copper = districts(p, 'copper');
      expect(copper.length).toBeGreaterThanOrEqual(3);
      for (const t of tin.flat()) for (const c of copper[0]!) expect(distanceKm(p.grid, t, c)).toBeGreaterThan(700);
      const lapis = p.deposits.filter((d) => d.mineral === 'lapis').length;
      expect(lapis).toBeGreaterThanOrEqual(1);
      expect(lapis).toBeLessThanOrEqual(2);
    }
  });

  it('leave no farmer without a colour', () => {
    for (const p of planets) expect(farthestFromColour(p)).toBeLessThan(750);
  });
});
