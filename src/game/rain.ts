/**
 * What a winter does to the mounds. Water cuts gullies where it is steep, the plough and the goats open the turf where it is flat,
 * trees keep out all three, and what lay a hand or two under the turf lies bare in spring. Nothing is put there: a piece lies where
 * it has lain since it was lost, and the earth over it has gone. So a mound that has been walked is worth another walk some winters
 * later, and what lies in a gully says what is behind its walls.
 */
import { BURST, CLOUDBURST, GULLIES, GULLY_DEEP, GULLY_WIDE, ON_THE_SURFACE, PLOUGH, ROOTS, USUAL_FALL } from './rules.ts';
import type { Mound, Table } from './table.ts';

/** How much it rained in the winter before a summer: 1 is what people call usual. */
export const rain = (t: Table, year: number): number => t.rng.fork('rain', year).range(0.4, 1.6);

/** A cloudburst comes down on one mound and leaves the next one dry. The foreman sees where. */
export const cloudburst = (t: Table, m: Mound, year: number): boolean => t.rng.fork('cloudburst', m.id, year).chance(CLOUDBURST);
/** What came down on one mound. Over the years every mound has the same. */
const water = (t: Table, m: Mound, year: number): number => rain(t, year) * (cloudburst(t, m, year) ? BURST : (1 - CLOUDBURST * BURST) / (1 - CLOUDBURST));

/** Height of the mound over the ground around it, square by square, as a level and a staff give it. */
export const relief = (t: Table, m: Mound): number[] =>
  t.keep(`relief ${m.id}`, () => {
    const { plan, thickness, strata, ground } = m.at;
    const n = plan.w * plan.h;
    let least = Infinity;
    for (let q = 0; q < n; q++) if (!plan.water[q]) least = Math.min(least, ground[q]!);
    return Array.from({ length: n }, (_, q) => {
      let sum = ground[q]! - (Number.isFinite(least) ? least : 0);
      for (let s = 0; s < strata.length; s++) sum += thickness[s * n + q]!;
      return Math.round(Math.max(0, sum) * 10) / 10;
    });
  });

/** Metres from a square down to the lowest beside it. */
const falls = (t: Table, m: Mound): number[] =>
  t.keep(`falls ${m.id}`, () => {
    const high = relief(t, m);
    const { w, h } = m.at.plan;
    return high.map((x, q) => {
      let low = x;
      if (q % w > 0) low = Math.min(low, high[q - 1]!);
      if (q % w < w - 1) low = Math.min(low, high[q + 1]!);
      if (q >= w) low = Math.min(low, high[q - w]!);
      if (q < w * (h - 1)) low = Math.min(low, high[q + w]!);
      return x - low;
    });
  });

/** How deep the winter before a summer has cut into a square, in metres, or 0. */
export function gully(t: Table, m: Mound, square: number, year: number): number {
  const fall = Math.max(PLOUGH, Math.min(2.5, falls(t, m)[square]! / USUAL_FALL));
  const r = t.rng.fork('gully', m.id, square, year);
  return r.chance(GULLIES * water(t, m, year) * fall * (m.at.state === 'in-forest' ? ROOTS : 1)) ? r.range(GULLY_DEEP[0], GULLY_DEEP[1]) : 0;
}

/** Down to which depth the spot where a piece lies is open in a summer: the turf is thin everywhere, and gullies stay. */
export function open(t: Table, m: Mound, square: number, find: number, year: number): number {
  let deep = ON_THE_SURFACE;
  for (let y = 2; y <= year; y++) {
    const cut = gully(t, m, square, y);
    // A gully is narrower than a square.
    if (cut > deep && t.rng.fork('in its way', find, y).chance(GULLY_WIDE)) deep = cut;
  }
  return deep;
}
