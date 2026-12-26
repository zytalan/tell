/**
 * Everything a game rests on, made once from a world: ruins, concession, questions, notebooks, the speaker, and the country
 * between the mounds. This is where the truth lives; what of it may be seen is decided in `seen.ts`.
 */
import { Rng, clamp, Lru, silent, type Report } from '../kernel/index.ts';
import { bearing, distanceKm, spread } from '../planet/index.ts';
import { dcos, dsin } from '../kernel/dmath.ts';
import { Assay } from '../ruin/assay.ts';
import { makeConcession } from '../ruin/concession.ts';
import { makeRuins, type Tells } from '../ruin/index.ts';
import { makeNotebooks } from '../ruin/notebooks.ts';
import { makeQuestions } from '../ruin/questions.ts';
import type { Concession, FieldNotebook, Find, Layer, Question, Site, SiteId, Trench } from '../ruin/types.ts';
import { makeSpeaker, relicsOf } from '../speaker/index.ts';
import type { Speaker } from '../speaker/types.ts';
import { makeCorpus } from '../text/corpus.ts';
import { makeWriters } from '../text/index.ts';
import type { Corpus } from '../text/types.ts';
import type { Form } from '../tongue/types.ts';
import type { World } from '../world.ts';
import { ashIn, LEAST_ROAD, MARCHING_DAYS, MOST_ROAD, SEAM, SOUNDING } from './rules.ts';

/** What was chosen for this world, as plain data: worth keeping, since choosing takes most of the time. */
export interface Chosen {
  concession: Concession;
  notebooks: FieldNotebook[];
  questions: Question[];
}

export interface Mound {
  /** Number in the game: by distance from the speaker's house. */
  id: number;
  site: SiteId;
  name: Form;
  km: number;
  x: number;
  y: number;
  at: Site;
}

/** An inscribed piece with the depth at which it lies. */
export interface Lying {
  find: Find;
  /** Metres below the surface. */
  depth: number;
  /** Inside the hole of a sounding. */
  sounded: boolean;
}

/** What a pick can tell apart in one square: a layer of the ground, or several thin ones of one earth, taken together. */
export interface Phase extends Layer {
  /** All that are in it, the uppermost first. `stratum` is the thickest of them. */
  strata: number[];
}

/** A square as it can be dug. */
export interface Opened extends Trench {
  layers: Phase[];
}

/** Nobody draws a line where the earth above it and the earth below it look the same, unless both are thick. */
function together(trench: Trench): Opened {
  const layers: Phase[] = [];
  const now = new Map<number, Phase>();
  let thickest = 0;
  for (const l of trench.layers) {
    const last = layers.at(-1);
    const thick = l.bottom - l.top;
    if (!last || last.soil !== l.soil || last.quarter !== l.quarter || ashIn(last.ash) !== ashIn(l.ash) || l.bottom - last.top > SEAM) {
      layers.push({ ...l, strata: [l.stratum] });
      thickest = thick;
    } else {
      last.ash = (last.ash * (last.bottom - last.top) + l.ash * thick) / Math.max(1e-6, l.bottom - last.top);
      last.bottom = l.bottom;
      last.floors += l.floors;
      last.things = [...last.things, ...l.things];
      last.finds = [...last.finds, ...l.finds];
      const sherds = new Map(last.sherds.map((x) => [x.ware, x.count]));
      for (const x of l.sherds) sherds.set(x.ware, (sherds.get(x.ware) ?? 0) + x.count);
      last.sherds = [...sherds].map(([ware, count]) => ({ ware, count }));
      last.strata.push(l.stratum);
      if (thick > thickest) [last.stratum, thickest] = [l.stratum, thick];
    }
    now.set(l.stratum, layers.at(-1)!);
  }
  const of = (stratum: number): number => now.get(stratum)?.stratum ?? stratum;
  return { ...trench, layers, cuts: trench.cuts.map((c) => ({ ...c, from: of(c.from), to: of(c.to) })) };
}

export class Table {
  readonly seed: string;
  readonly mounds: readonly Mound[];
  readonly moundOf: ReadonlyMap<SiteId, number>;
  /** Weeks from mound to mound. */
  readonly roads: readonly (readonly number[])[];
  readonly ruins: Tells;
  readonly corpus: Corpus;
  readonly assay: Assay;
  readonly rng: Rng;
  private readonly kept = new Map<string, unknown>();
  private readonly trenches = new Lru<string, { trench: Opened; pieces: Lying[] }>(400);

  constructor(
    readonly world: World,
    readonly chosen: Chosen,
    parts: { ruins: Tells; corpus: Corpus; assay: Assay },
    readonly speaker: Speaker,
  ) {
    this.seed = world.seed;
    this.ruins = parts.ruins;
    this.corpus = parts.corpus;
    this.assay = parts.assay;
    this.rng = Rng.of(world.seed, 'game');
    const { planet, history } = world;
    const { home } = this.assay;
    // Numbered by the way one has to ride. Any other order (the numbers of the towns, say) would tell which is the oldest.
    this.mounds = chosen.concession.sites
      .map((site) => ({ site, km: this.assay.km(site) }))
      .sort((a, b) => a.km - b.km || a.site - b.site)
      .map(({ site, km }, id) => {
        const angle = km > 0 ? bearing(planet.grid, home, history.settlements[site]!.cell) : 0;
        return { id, site, km, x: km * dsin(angle), y: km * dcos(angle), name: this.assay.present({ t: 'settlement', id: site }), at: this.ruins.country.mound(site).site };
      });
    this.moundOf = new Map(this.mounds.map((m) => [m.site, m.id]));
    const cells = this.mounds.map((m) => history.settlements[m.site]!.cell);
    this.roads = cells.map((from) => {
      const days = spread(planet.grid, [from], (a, b) => ((planet.roughness[a]! + planet.roughness[b]!) / 2) * (distanceKm(planet.grid, a, b) / 50), { limit: 60 }).cost;
      // In half weeks, and never quicker than it takes to strike a camp and set it up again.
      return cells.map((to) => (from === to ? 0 : clamp(Math.round((2 * days[to]!) / MARCHING_DAYS) / 2, LEAST_ROAD, MOST_ROAD)));
    });
  }

  /** Something that follows from the world alone and is asked for again and again. */
  keep<T>(key: string, make: () => T): T {
    if (!this.kept.has(key)) this.kept.set(key, make());
    return this.kept.get(key) as T;
  }

  mound(id: number): Mound {
    return this.mounds[id]!;
  }

  /**
   * How deep in its layer a piece lies, 0 at the top and 1 at the bottom. Where people lived the ground rose from year to year, so
   * what was dropped later lies higher; what fell with a house lies on its floor, under the roof and the walls.
   */
  private lies(find: Find): number {
    const x = this.ruins.country.mound(find.site).site.strata[find.stratum]!;
    const r = this.rng.fork('lies', find.id);
    const { year } = this.ruins.fate(find.doc);
    const kept = find.displaced !== 'pit' && find.displaced !== 'burrow' && find.displaced !== 'fallen';
    if (kept && x.kind === 'occupation' && x.to > x.from && year >= x.from && year <= x.to) return clamp((x.to - year) / (x.to - x.from) + r.gauss(0, 0.02), 0, 0.999);
    if (kept && (x.kind === 'destruction' || x.kind === 'abandonment')) return 0.999 - 0.45 * r.float() * r.float();
    return r.float();
  }

  /** What lies in a square, and at what depth each inscribed piece will turn up. */
  square(mound: number, square: number): { trench: Opened; pieces: Lying[] } {
    return this.trenches.getOrCompute(`${mound}/${square}`, () => {
      const { site } = this.mounds[mound]!;
      const trench = this.ruins.trench(site, square);
      const near = (20 - SOUNDING) / 2;
      const pieces = trench.layers.flatMap((l) =>
        l.finds.map((id) => {
          const find = this.ruins.find(id)!;
          const inside = (v: number): boolean => v >= near && v < near + SOUNDING;
          return { find, depth: l.top + (l.bottom - l.top) * this.lies(find), sounded: inside(find.x) && inside(find.y) };
        }),
      );
      return { trench: together(trench), pieces: pieces.sort((a, b) => a.depth - b.depth || a.find.id - b.find.id) };
    });
  }
}

export interface TableOptions {
  chosen?: Chosen;
  /** The person, if it is not the one that the world would have. */
  speaker?: (world: World, assay: Assay) => Speaker;
}

/** Some ten seconds: for choosing the concession and the questions, or, when they are given, for laying down the ruins alone. */
export function makeTable(world: World, o: TableOptions = {}, report: Report = silent): Table {
  const { planet, history, tongues, scripts } = world;
  const corpus = makeCorpus(makeWriters(planet, history), tongues, scripts);
  const ruins = makeRuins(planet, history, corpus, scripts);
  const assay = new Assay(planet, history, tongues, scripts, corpus, ruins);
  let { chosen } = o;
  if (!chosen) {
    report({ stage: 'table', frac: 0, note: 'Reading what is left' });
    const notebooks = makeNotebooks(assay);
    const concession = makeConcession(assay, notebooks, relicsOf(world));
    report({ stage: 'table', frac: 0.6, note: 'Asking the questions' });
    chosen = { notebooks, concession, questions: makeQuestions(assay, concession, notebooks) };
  }
  // Now rather than in the first week of digging: no click of the player should wait for a town to fall down.
  chosen.concession.sites.forEach((site, i, all) => {
    report({ stage: 'table', frac: 0.7 + (0.3 * i) / all.length, note: 'Letting the towns fall down' });
    ruins.finds(site);
  });
  report({ stage: 'table', frac: 1, note: 'Packing the carts' });
  return new Table(world, chosen, { ruins, corpus, assay }, o.speaker ? o.speaker(world, assay) : makeSpeaker(world, world.seed, { sites: chosen.concession.sites, visits: chosen.notebooks.map((n) => n.year) }));
}
