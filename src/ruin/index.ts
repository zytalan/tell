/** The ruin stage: what is left, where, and in what state. See docs/notes/ruin.md. */
import { Lru, Rng } from '../kernel/index.ts';
import { Chronicle } from '../history/query.ts';
import type { History, SettlementId } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { toolOf } from '../text/corpus.ts';
import { Lore } from '../text/lore.ts';
import { schoolsOf, type SchoolHouse } from '../text/schoolhouse.ts';
import type { Corpus, DocId } from '../text/types.ts';
import { Papers } from './fate.ts';
import { soilOf, thingsOn } from './floors.ts';
import { ObjectMaker } from './object.ts';
import { makeMound, VIRGIN, type Mound } from './mound.ts';
import { withInk } from '../script/medium.ts';
import type { Scripts } from '../script/types.ts';
import type { ObjectSpec } from '../view/tablet/types.ts';
import type { Fate, Find, FindId, Layer, Ruins, SeenSign, Site, SiteId, Square, Trench, Ware, WareId } from './types.ts';
import { schoolrooms, type Schoolroom } from './schoolroom.ts';
import { Potters } from './wares.ts';

export * from './types.ts';

/** Mounds without their papers: cheap, and all that a look at the country needs. */
export class Country {
  readonly ch: Chronicle;
  readonly potters: Potters;
  /** The history as the texts ask it: which writing a town used, on which day of the year of a sack the town fell. */
  readonly lore: Lore;
  private readonly rng: Rng;
  private readonly mounds = new Lru<SettlementId, Mound>(80);
  private readonly houses = new Lru<SettlementId, readonly SchoolHouse[]>(200);
  private readonly rooms = new Lru<SettlementId, readonly Schoolroom[]>(80);

  constructor(planet: Planet, history: History) {
    this.ch = new Chronicle(planet, history);
    this.lore = new Lore(planet, history);
    this.rng = Rng.of(planet.seed, 'ruin');
    this.potters = new Potters(this.ch, this.rng.fork('wares'));
  }

  mound(id: SiteId): Mound {
    return this.mounds.getOrCompute(id, () => makeMound(this.ch, this.potters, id, this.rng.fork('site', id)));
  }

  schools(id: SiteId): readonly SchoolHouse[] {
    return this.houses.getOrCompute(id, () => schoolsOf(this.lore, id));
  }

  /** Where in the mound they were, level by level. */
  schoolrooms(id: SiteId): readonly Schoolroom[] {
    return this.rooms.getOrCompute(id, () => schoolrooms(this.mound(id), this.schools(id)));
  }

  trench(id: SiteId, q: Square): Trench {
    const m = this.mound(id);
    const { site } = m;
    const n = site.plan.w * site.plan.h;
    const rng = this.rng.fork('site', id);
    const taught = this.schoolrooms(id).filter((x) => x.square === q);
    const layers: Layer[] = [];
    let depth = 0;
    site.strata.forEach((x, s) => {
      const d = x.kind === 'natural' ? VIRGIN : site.thickness[s * n + q]!;
      if (d < 0.01) return;
      const quarter = site.plan.squares[s * n + q]!;
      const kind = quarter < 0 ? undefined : site.plan.quarters[quarter]!.kind;
      const built = x.kind === 'occupation' && kind !== undefined && kind !== 'dump' && kind !== 'cemetery';
      layers.push({
        stratum: s,
        top: depth,
        bottom: depth + d,
        soil: soilOf(m, s, q),
        ash: site.ash[s * n + q]!,
        quarter,
        floors: built ? Math.max(1, Math.round((x.to - x.from) / 28)) : 0,
        things: thingsOn(this.ch, m, s, q, rng, taught),
        sherds: this.sherds(m, s, q, rng),
        finds: [],
      });
      depth += d;
    });
    return { site: id, square: q, layers, cuts: m.cuts(q) };
  }

  /** A basket of sherds from one layer. Where foreigners lived it holds what they brought from home. */
  private sherds(m: Mound, s: number, q: Square, rng: Rng): Layer['sherds'] {
    const { site } = m;
    const x = site.strata[s]!;
    if (x.wares.length === 0) return [];
    const n = site.plan.w * site.plan.h;
    const quarter = site.plan.quarters[site.plan.squares[s * n + q]!];
    const much = quarter === undefined ? 0.4 : ({ dump: 3, houses: 1, merchants: 1.2, palace: 1.3, temple: 0.7, cemetery: 0.3, street: 0.6, open: 0.3 } as Partial<Record<string, number>>)[quarter.kind] ?? 0.6;
    // Pots break by the year, however thin the earth is that a year leaves; what fell or was washed in is counted by its volume.
    const lived = x.kind === 'occupation' ? 1.4 * (x.to - x.from) : 0;
    const total = Math.min(420, (lived + (x.kind === 'destruction' ? 450 : 130) * site.thickness[s * n + q]!) * much);
    const share = new Map(x.wares.map((w) => [w.ware, w.share]));
    if (quarter?.kind === 'merchants' && quarter.people !== undefined && x.kind === 'occupation') {
      const year = Math.floor((x.from + x.to) / 2);
      for (const [k, v] of share) share.set(k, v * 0.45);
      for (const [k, v] of this.potters.inUse(m.town.id, year, quarter.people)) share.set(k, (share.get(k) ?? 0) + v * 0.55);
    }
    const r = rng.fork('sherds', x.from, x.to, x.cause, q);
    return [...share]
      .map(([ware, v]) => ({ ware, count: r.fork(ware).poisson(v * total) }))
      .filter((w) => w.count > 0)
      .sort((a, b) => b.count - a.count || a.ware - b.ware);
  }
}

/** Numbers of documents: town * 65536 + number within the town. */
const TOWN = 65536;

export class Tells implements Ruins {
  readonly country: Country;
  readonly corpus: Corpus;
  readonly papers: Papers;
  private readonly objects: ObjectMaker;
  private readonly lists = new Lru<SiteId, readonly Find[]>(120);
  private readonly sites = new Lru<SiteId, Site>(120);

  constructor(planet: Planet, history: History, corpus: Corpus, scripts: Scripts) {
    this.country = new Country(planet, history);
    this.corpus = corpus;
    this.objects = new ObjectMaker(corpus, scripts);
    const { country } = this;
    this.papers = new Papers(
      country.ch,
      corpus.writers,
      {
        mound: (id) => country.mound(id),
        // The chronicle knows the year of a sack; on which day of it the texts believe it came is for the texts to say.
        dayOf: (e) => country.lore.dayOf(e),
        schools: (id) => country.schools(id),
        inked: (p) => {
          const script = scripts.current(p.versions[0]!.tradition, p.year);
          return script !== undefined && withInk(toolOf(p, script));
        },
      },
      Rng.of(planet.seed, 'ruin', 'papers'),
    );
  }

  site(id: SiteId): Site {
    return this.sites.getOrCompute(id, () => {
      const { site } = this.country.mound(id);
      // Scratched stones and sherds that the rain has washed out, or that never were covered.
      const n = site.plan.w * site.plan.h;
      const glyphs = this.finds(id).some((f) => {
        let depth = 0;
        for (let s = 0; s < f.stratum; s++) depth += site.thickness[s * n + f.square]!;
        return depth < 0.3;
      });
      return { ...site, surface: { ...site.surface, glyphs } };
    });
  }

  trench(id: SiteId, square: Square): Trench {
    const t = this.country.trench(id, square);
    const here = this.finds(id).filter((f) => f.square === square);
    return { ...t, layers: t.layers.map((l) => ({ ...l, finds: here.filter((f) => f.stratum === l.stratum).map((f) => f.id) })) };
  }

  finds(id: SiteId): readonly Find[] {
    return this.lists.getOrCompute(id, () => {
      const out: Find[] = [];
      const take = (ends: Iterable<{ finds: Find[] }>): void => {
        for (const end of ends) for (const f of end.finds) if (f.site === id) out.push(f);
      };
      take(this.papers.ends(id).values());
      for (const town of this.papers.robbed(id)) take(this.papers.loot(town));
      return out.sort((a, b) => a.id - b.id);
    });
  }

  find(id: FindId): Find | undefined {
    const doc = Math.floor(id / 32);
    return this.end(doc)?.finds.find((f) => f.id === id);
  }

  fate(doc: DocId): Fate {
    const end = this.end(doc);
    if (!end) throw new Error(`no such document: ${doc}`);
    return end.fate;
  }

  private end(doc: DocId): { fate: Fate; finds: Find[] } | undefined {
    return this.papers.ends(Math.floor(doc / TOWN)).get(doc);
  }

  ware(id: WareId): Ware {
    return this.country.potters.ware(id);
  }

  objectSpec(find: Find): ObjectSpec {
    return this.objects.spec(find);
  }

  signs(find: Find): SeenSign[] {
    return this.objects.signs(find);
  }
}

/** Ruins of a whole world. Nothing is made before somebody asks. */
export const makeRuins = (planet: Planet, history: History, corpus: Corpus, scripts: Scripts): Tells => new Tells(planet, history, corpus, scripts);
