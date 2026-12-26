/**
 * What becomes of papers. Every document is followed from the desk it was written at to the ground, or to the place where it
 * ends: in the water jug with other old tablets, in a melting pot, in the cart of a conqueror. Chance decides about one sheet,
 * the history of its house about all of them together, and so writing survives in clumps.
 *
 * Nothing here looks at the text except to see whose name was struck out.
 */
import { clamp, clamp01, dexp, type Rng } from '../kernel/index.ts';
import type { Chronicle } from '../history/query.ts';
import type { EventId, HEvent, PersonId, SettlementId } from '../history/types.ts';
import type { SchoolHouse } from '../text/schoolhouse.ts';
import type { DocId, DocPlan, Support, Writers } from '../text/types.ts';
import type { Mound } from './mound.ts';
import { bodyOutline, breakUp, partsOf, written, type Outline } from './pieces.ts';
import { atYear, levelOf, restsIn, schoolSquare } from './schoolroom.ts';
import type { Displacement, Fate, Find, QuarterKind, Square } from './types.ts';

export interface End {
  fate: Fate;
  finds: Find[];
}

const SHEETS: ReadonlySet<Support> = new Set(['tablet', 'papyrus', 'skin', 'leaf', 'wood', 'potsherd', 'bone']);
const ROTS: ReadonlySet<Support> = new Set(['papyrus', 'skin', 'leaf', 'wood']);
const STONE: ReadonlySet<Support> = new Set(['stela', 'wall', 'rock', 'statue', 'seal']);
const METAL: ReadonlySet<Support> = new Set(['bronze', 'lead', 'coin', 'ring']);
const SMALL: ReadonlySet<Support> = new Set(['seal', 'ring', 'coin']);

/** Where a document is at one moment. */
interface Here {
  m: Mound;
  square: Square;
  year: number;
  day: number;
  /** Metres from the corner of the square, if it is known where in the house it was kept. */
  spot?: Spot;
}
interface Spot {
  x: number;
  y: number;
}

/** Share of the small things just under the topsoil that something has brought up into it since. */
const CHURN = 0.22;

/** What the papers do not say themselves. */
export interface Asked {
  mound(id: SettlementId): Mound;
  /** The day of the year on which something happened, as the texts have it. */
  dayOf(e: HEvent): number;
  schools(town: SettlementId): readonly SchoolHouse[];
  /** Whether it was written with ink. */
  inked(p: DocPlan): boolean;
}

export class Papers {
  private readonly towns = new Map<SettlementId, Map<DocId, End>>();
  private readonly taken = new Map<SettlementId, End[]>();

  constructor(
    private readonly ch: Chronicle,
    private readonly writers: Writers,
    private readonly ask: Asked,
    private readonly rng: Rng,
  ) {}

  /** The ends of all documents of a town, wherever they came to lie. */
  ends(town: SettlementId): Map<DocId, End> {
    let out = this.towns.get(town);
    if (!out) {
      out = new Map();
      for (const p of this.writers.plansOf(town)) out.set(p.id, this.follow(p));
      this.towns.set(town, out);
    }
    return out;
  }

  /** Of a town's documents only those that an army might take home, for whoever asks where they went. */
  loot(town: SettlementId): Iterable<End> {
    const all = this.towns.get(town);
    if (all) return all.values();
    let out = this.taken.get(town);
    if (!out) {
      const last = this.ch.eventsOfTown(town).reduce((y, e) => (e.t === 'sack' && e.by >= 0 ? Math.max(y, e.year) : y), -1);
      this.taken.set(town, (out = this.writers.plansOf(town).filter((p) => p.year <= last && worthTaking(p) > 0).map((p) => this.follow(p))));
    }
    return out;
  }

  /** Towns whose things may lie in this one: those its kings sacked. */
  robbed(town: SettlementId): SettlementId[] {
    const out = new Set<SettlementId>();
    for (const p of this.ch.history.polities) {
      if (!p.capital.some((c) => c.settlement === town)) continue;
      for (const e of this.ch.eventsOfState(p.id)) if (e.t === 'sack' && e.by === p.id && e.settlement !== town && this.ch.capitalOf(p.id, e.year) === town) out.add(e.settlement);
    }
    return [...out].sort((a, b) => a - b);
  }

  private follow(p: DocPlan): End {
    const r = this.rng.fork('fate', p.id);
    const m = this.ask.mound(p.at);
    const school = p.place === 'school' ? this.ask.schools(p.at).find((x) => x.key === household(p)) : undefined;
    if (school) {
      const s = levelOf(m, p.year);
      const square = schoolSquare(m, school.key, s);
      if (square !== undefined) {
        // The box is emptied under the next floor: only that of the last class was still full.
        const c = r.fork('rest');
        const x = c.float();
        const where = p.year < school.to ? (x < 0.55 ? 'bench' : 'floor') : x < 0.3 ? 'box' : x < 0.45 ? 'bench' : 'floor';
        const spot = restsIn(m, school.key, where, c);
        return this.use({ m, square, year: p.year, day: p.day, spot }, p, r, undefined, () => this.swept(m, s, square, p, r, where === 'bench', spot));
      }
    }
    const square = seat(m, p, r, atYear(m, p.year, this.doomed(m, p)));
    if (square < 0) return this.outside(m, p, r);
    const buried = p.support === 'lead' || (p.support === 'cylinder' && p.genre === 'royal-inscription');
    // Curses are put into graves and wells, the king's cylinders under the corner of his building, both on the day they are made.
    if (buried) return this.lay(m, p, r, { stratum: atYear(m, p.year, this.doomed(m, p)), square, how: 'no', burnt: p.support === 'cylinder', year: p.year, open: 0, hard: false });
    return this.use({ m, square, year: p.year, day: p.day }, p, r, undefined);
  }

  /** Whether the town was struck later in the very year in which this was written: then it lay in the rooms that fell. */
  private doomed(m: Mound, p: DocPlan): boolean {
    return m.site.strata.some((x) => {
      if (x.from !== p.year || (x.kind !== 'destruction' && x.kind !== 'flood' && x.kind !== 'ashfall')) return false;
      const e = x.event === undefined ? undefined : this.ch.event(x.event);
      return !e || this.ask.dayOf(e) >= p.day;
    });
  }

  /** Years of use, and what puts an end to them. `useless` is what becomes of things for which nobody has any use. */
  private use(at: Here, p: DocPlan, r: Rng, booty: EventId | undefined, useless?: () => End): End {
    const { m } = at;
    const { ch } = this;
    const { site } = m;
    const n = site.plan.w * site.plan.h;
    const until = useless ? at.year : at.year + Math.max(0, Math.round(booty === undefined ? r.fork('use').exponential(usefulFor(p)) : r.fork('kept').exponential(260)));
    const monument = STONE.has(p.support) && !SMALL.has(p.support);
    let { square } = at;
    for (let s = site.strata.length - 1; s >= 0; s--) {
      const x = site.strata[s]!;
      if (x.kind !== 'destruction' && x.kind !== 'flood' && x.kind !== 'ashfall') continue;
      if (x.from >= site.left && x.kind === 'flood') continue;
      const e = x.event === undefined ? undefined : ch.event(x.event);
      if (x.from < at.year || (x.from === at.year && (booty !== undefined || (e && this.ask.dayOf(e) < at.day)))) continue;
      if (x.from > until || x.from > site.left) break;
      const c = r.fork('blow', x.from, x.cause);
      const k = s * n + square;
      const met = site.thickness[k]! > 0 || m.gone[k]! > 0;
      const down = { stratum: s, square, year: x.from, open: monument ? x.from - p.year : 0, hard: true, ...(x.event !== undefined ? { event: x.event } : {}), ...(at.spot ? { spot: at.spot } : {}) };
      if (x.kind === 'destruction' && x.cause === 'sack' && e?.t === 'sack' && booty === undefined && e.by >= 0) {
        // What a king is proud to show at home goes home with him; metal goes anyway.
        if (c.chance(worthTaking(p))) return this.booty(m, p, r, e.id, e.by, x.from);
      }
      if (!met) continue;
      const fire = site.ash[k]! > 0.25;
      if (x.kind === 'destruction' && fire) {
        if (ROTS.has(p.support)) return gone(p, 'burnt', x.from, m, x.event);
        if (p.support === 'bronze' || p.support === 'lead') {
          if (c.chance(0.75)) return gone(p, 'melted', x.from, m, x.event);
        }
        const stays = monument ? 0.55 : p.support === 'bone' ? 0.4 : SMALL.has(p.support) ? 0.45 : 0.86;
        if (c.chance(stays)) return this.lay(m, p, r, { ...down, how: 'no', burnt: true });
        if (!monument) return gone(p, 'thrown away', x.from, m, x.event);
      } else if (x.kind === 'destruction') {
        if (c.chance(monument ? 0.3 : 0.4)) return this.lay(m, p, r, { ...down, how: 'no', burnt: false });
      } else if (x.kind === 'flood') {
        if (site.thickness[k]! > 0.2 && !monument && c.chance(0.35)) return this.lay(m, p, r, { ...down, how: 'no', burnt: false });
      } else if (site.thickness[k]! > 0.25 && c.chance(0.4)) return this.lay(m, p, r, { ...down, how: 'no', burnt: false });
    }
    if (useless) return useless();
    if (until >= site.left) return this.deserted(m, square, p, r, monument, booty);
    return this.discard(m, square, p, r, until, monument, booty);
  }

  /**
   * What pupils have written lies in the box beside the door, in the benches and under foot, until the next floor is laid over
   * it. What was wetted and used again has not been planned at all, so little of the rest is lost.
   */
  private swept(m: Mound, s: number, square: Square, p: DocPlan, r: Rng, packed: boolean, spot: Spot): End {
    const c = r.fork('floor');
    const { year } = p;
    const lay = (how: Displacement, q: Square, open = 0): End => this.lay(m, p, r, { stratum: s, square: q, how, burnt: false, year, open, hard: c.chance(0.45), ...(open > 0 ? {} : { spot }) });
    const rough = p.support === 'potsherd' || p.support === 'bone';
    if (ROTS.has(p.support) && c.chance(0.5)) return gone(p, 'burnt', year, m);
    const x = c.float();
    // Sherds go out with the ashes, and a few drop on the way.
    if (x < (rough ? 0.06 : 0.1)) return gone(p, p.support === 'tablet' ? 'remade' : 'thrown away', year, m);
    if (x < (rough ? 0.32 : 0.18)) return lay('dump', pickOf(m.squaresOf(s, 'dump'), c) ?? square, 1);
    if (x < (rough ? 0.4 : 0.2)) return lay('no', pickOf(m.squaresOf(s, 'street', 'open'), c) ?? square, 1);
    return lay(packed ? 'fill' : 'no', square);
  }

  /** People went away. They took what they cared for and could carry. */
  private deserted(m: Mound, square: Square, p: DocPlan, r: Rng, monument: boolean, booty: EventId | undefined): End {
    const { site } = m;
    const c = r.fork('end');
    const s = site.strata.findIndex((x) => x.kind === 'abandonment');
    const e = this.ch.eventsOfTown(m.town.id).findLast((x) => x.t === 'abandonment')?.id;
    if (monument) {
      // Good stone does not lie about for long where there are people who burn lime or build byres.
      const later = 0.25 + 0.35 * clamp01(this.ch.headcountAt(m.town.cell, this.ch.history.options.endYear) / 3000);
      if (p.support !== 'rock' && c.chance(later)) return gone(p, c.chance(0.4) ? 'lime' : 'broken up', site.left + c.between(20, 900), m);
      return this.lay(m, p, r, { stratum: s, square, how: booty === undefined ? 'no' : 'booty', burnt: false, year: site.left, open: site.left - p.year + 600, hard: true, ...(e !== undefined ? { event: e } : {}) });
    }
    const light = SMALL.has(p.support) || METAL.has(p.support) ? 0.93 : 0.12 + 0.75 * p.care;
    if (c.chance(light)) return gone(p, 'taken along', site.left, m, e);
    return this.lay(m, p, r, { stratum: s, square, how: booty === undefined ? 'no' : 'booty', burnt: false, year: site.left, open: 0, hard: false, ...(e !== undefined ? { event: e } : {}) });
  }

  /** Nobody needs it any more. */
  private discard(m: Mound, square: Square, p: DocPlan, r: Rng, year: number, monument: boolean, booty: EventId | undefined): End {
    const c = r.fork('discard');
    const s = atYear(m, year);
    const how = (d: Displacement): Displacement => (booty === undefined ? d : 'booty');
    const dump = (): End => {
      const heap = pickOf(m.squaresOf(s, 'dump'), c) ?? square;
      return this.lay(m, p, r, { stratum: s, square: heap, how: how('dump'), burnt: c.chance(0.05), year, open: 1, hard: false });
    };
    if (monument) {
      const x = c.float();
      if (p.support === 'rock') return this.lay(m, p, r, { stratum: 0, square, how: 'no', burnt: false, year, open: 2400, hard: false });
      if (x < 0.46) {
        // A flat stone makes a good doorstep; the next temple has one of its blocks in the wall.
        const into = pickOf(m.squaresOf(s, 'temple', 'palace', 'wall', 'gate', 'granary'), c) ?? pickOf(m.squaresOf(s, 'houses', 'street'), c) ?? square;
        return this.lay(m, p, r, { stratum: s, square: into, how: how('reused'), burnt: false, year, open: year - p.year, hard: true });
      }
      if (x < 0.56) return this.lay(m, p, r, { stratum: s, square, how: how('no'), burnt: false, year, open: year - p.year, hard: false });
      return gone(p, x < 0.72 ? 'lime' : 'broken up', year, m);
    }
    switch (p.support) {
      case 'tablet':
      case 'cylinder': {
        const x = c.float();
        if (x < 0.66) return gone(p, 'remade', year, m);
        if (x < 0.86) return dump();
        return this.lay(m, p, r, { stratum: s, square, how: how('fill'), burnt: c.chance(0.04), year, open: 0, hard: false });
      }
      case 'potsherd':
        return c.chance(0.72) ? dump() : this.lay(m, p, r, { stratum: s, square, how: how('dump'), burnt: false, year, open: 1, hard: false });
      case 'vessel':
        return dump();
      case 'bone':
        return dump();
      case 'bronze':
        return c.chance(0.93) ? gone(p, 'melted', year, m) : dump();
      case 'lead':
      case 'coin':
        return c.chance(0.85) ? gone(p, 'melted', year, m) : this.lay(m, p, r, { stratum: s, square: pickOf(m.squaresOf(s, 'street', 'market', 'houses'), c) ?? square, how: 'no', burnt: false, year, open: 0, hard: false });
      case 'ring':
      case 'seal': {
        // Handed down until somebody loses it or is buried with it.
        const x = c.float();
        const old: Displacement = year - p.year > 45 ? 'heirloom' : 'no';
        if (x < 0.3) return this.lay(m, p, r, { stratum: s, square: pickOf(m.squaresOf(s, 'cemetery'), c) ?? square, how: how(old), burnt: false, year, open: 0, hard: false });
        if (x < 0.62) return this.lay(m, p, r, { stratum: s, square, how: how(old), burnt: false, year, open: 0, hard: false });
        return gone(p, p.support === 'ring' ? 'melted' : 'thrown away', year, m);
      }
      default:
        return c.chance(0.82) ? gone(p, 'burnt', year, m) : dump();
    }
  }

  /** Off to the capital of whoever took the town. */
  private booty(m: Mound, p: DocPlan, r: Rng, event: EventId, by: number, year: number): End {
    const capital = this.ch.capitalOf(by, year);
    const metal = p.support === 'bronze' || p.support === 'ring';
    if (capital < 0 || capital === m.town.id || (metal && r.fork('pot').chance(0.75))) return gone(p, metal ? 'melted' : 'carried off', year, m, event);
    const there = this.ask.mound(capital);
    const s = atYear(there, year);
    const square = pickOf(there.squaresOf(s, 'palace', 'temple'), r.fork('trophy')) ?? there.squaresOf(s, 'houses')[0];
    if (square === undefined) return gone(p, 'carried off', year, m, event);
    const out = this.use({ m: there, square, year, day: 0 }, p, r.fork('abroad'), event);
    out.fate.taken = event;
    for (const f of out.finds) if (f.displaced === 'no' || f.displaced === 'dump') f.displaced = 'booty';
    return out;
  }

  /** Boundary stones and what is cut into living rock stand in the country. */
  private outside(m: Mound, p: DocPlan, r: Rng): End {
    const c = r.fork('field');
    const { site } = m;
    if (p.support === 'rock') {
      const edge = pickOf(rim(m), c);
      if (edge !== undefined) return this.lay(m, p, r, { stratum: 0, square: edge, how: 'no', burnt: false, year: site.left, open: 2500, hard: false });
    }
    if (p.support === 'stela' && c.chance(0.3)) {
      // Dragged in when the boundary had moved: a threshold.
      const year = p.year + Math.round(c.exponential(180));
      if (year < site.left) {
        const s = atYear(m, year);
        const into = pickOf(m.squaresOf(s, 'gate', 'houses', 'wall'), c);
        if (into !== undefined) return this.lay(m, p, r, { stratum: s, square: into, how: 'reused', burnt: false, year, open: year - p.year, hard: true });
      }
    }
    return gone(p, 'under the plough', p.year, m);
  }

  /** It comes to lie in a layer. What the ground did to it since then decides what an excavator can find. */
  private lay(
    m: Mound,
    p: DocPlan,
    r: Rng,
    at: { stratum: number; square: Square; how: Displacement; burnt: boolean; year: number; open: number; hard: boolean; event?: EventId; spot?: Spot },
  ): End {
    const { site, country } = m;
    const { w, h } = site.plan;
    const n = w * h;
    const c = r.fork('ground');
    const lost = (end: Fate['end']): End => gone(p, end, at.year, m, at.event);
    let { stratum: s, square: q, how } = at;
    // Of some small places the rain has left nothing at all.
    if (s < 0 || m.bitten[q]) return lost('washed away');
    const share = m.gone[s * n + q]!;
    if (site.thickness[s * n + q]! < 0.01 && share === 0) {
      // Nothing of that time lay in this very square: it is in the next one where people walked.
      const beside = nearest(m, s, q);
      if (beside === undefined) return lost('thrown away');
      q = beside;
    }
    const hardy = at.burnt || STONE.has(p.support) || METAL.has(p.support) || p.support === 'potsherd' || p.support === 'vessel';
    let washed = false;
    if (share > 0 && c.fork('rain').chance(share)) {
      const foot = hardy && c.fork('slope').chance(0.35) ? downhill(m, q) : undefined;
      if (foot === undefined) return lost('washed away');
      [q, s, how, washed] = [foot.square, foot.stratum, 'fallen', true];
    }
    let depth = 0;
    for (let k = 0; k < s; k++) depth += site.thickness[k * n + q]!;
    if (!washed && s > 0) {
      for (const cut of m.cuts(q)) {
        if (cut.from >= s || cut.to < s || !c.fork('cut', cut.year, cut.kind).chance(Math.min(0.5, cut.share * 1.4))) continue;
        if (site.thickness[cut.from * n + q]! < 0.01) continue;
        [s, how] = [cut.from, 'pit'];
        break;
      }
    }
    const keeps = this.keeps(p.support, at.burnt, m, depth) * (p.support === 'potsherd' && this.ask.inked(p) ? inkLasts(m, depth) : 1);
    if (!c.fork('keeps').chance(keeps)) return lost(p.support === 'tablet' || p.support === 'cylinder' ? 'dissolved' : STONE.has(p.support) ? 'lime' : METAL.has(p.support) ? 'melted' : p.support === 'potsherd' ? 'washed away' : 'rotted');

    const b = r.fork('break');
    const parts = SMALL.has(p.support) ? 1 : partsOf(p.support, at.hard, b.fork('parts'));
    const shapes = breakUp(bodyOutline(p.support, b), parts, p.support, b);
    const { x: x0, y: y0 } = how === at.how && at.spot ? at.spot : { x: c.range(1.5, 18.5), y: c.range(1.5, 18.5) };
    // Rain and lamplight, feet and frost: what lay open or shallow has lost most of its skin.
    // Who writes on a rock looks for a wall that hangs over, where there is one; there it is as on the first day, and beside it all is gone.
    const cliff = c.fork('cliff'), bare = p.support !== 'rock' ? 1 : cliff.chance(0.55) ? cliff.range(0.04, 0.35) : cliff.range(0.5, 1);
    const shallow = bare * clamp01(1 - depth / 1.2);
    const weather = STONE.has(p.support) && !SMALL.has(p.support) ? clamp01((bare * at.open) / (900 + 900 * (1 - country.damp))) : at.open > 0 ? 0.12 : 0;
    const soft = p.support === 'tablet' && !at.burnt ? 0.12 : 0;
    // A wet thumb, and room for the next line.
    const wiped = p.place === 'school' && p.genre === 'school' && b.fork('thumb').chance(0.45) ? b.fork('wiped').range(0.08, 0.34) : 0;
    const finds: Find[] = [];
    const erased = STONE.has(p.support) || p.support === 'bronze' ? this.erasures(m, p, at.year) : [];
    shapes.forEach((outline, part) => {
      if (written(outline, p.support) < (p.support === 'vessel' ? 0.14 : 0.06)) return;
      const f = r.fork('piece', part);
      const stays = how === 'reused' ? 0.4 : how === 'dump' || how === 'fallen' ? 0.4 : at.hard ? 0.62 : 0.74;
      if (parts > 1 && !f.chance(stays * (p.support === 'papyrus' || p.support === 'leaf' ? 0.7 : 1))) return;
      // Whatever digs, grows or ploughs brings small things up, the more the less deep they lie: raw clay does not outlive it.
      const small = !STONE.has(p.support) || SMALL.has(p.support);
      const up = small && !washed && s > 0 && site.thickness[q]! >= 0.05 && (hardy || SMALL.has(p.support)) && f.fork('up').chance(CHURN * dexp(-depth / 0.9));
      const wear = clamp(0.06 + 0.42 * weather + 0.3 * (up ? 1 : shallow) + soft + (how === 'fallen' || up ? 0.22 : how === 'dump' || how === 'pit' ? 0.09 : 0) + 0.12 * country.sour * (STONE.has(p.support) ? 1 : 0) + wiped + f.gauss(0, 0.05), 0.03, 0.92);
      const far = parts > 1 ? 1.4 : 0;
      finds.push({
        id: p.id * 32 + part,
        doc: p.id,
        site: m.town.id,
        stratum: up ? 0 : s,
        displaced: up ? 'burrow' : how,
        square: q,
        x: clamp(x0 + f.gauss(0, far), 0.1, 19.9),
        y: clamp(y0 + f.gauss(0, far), 0.1, 19.9),
        support: p.support,
        part,
        parts: shapes.length,
        outline,
        burnt: at.burnt,
        wear,
        scars: this.scars(m, p.support, outline, at.burnt, wear, up ? 0.1 : depth, f.fork('scars')),
        erased,
      });
    });
    if (finds.length === 0) return lost(at.how === 'reused' ? 'broken up' : 'thrown away');
    return { fate: { doc: p.id, end: 'found', year: at.year, at: m.town.id, ...(at.event !== undefined ? { event: at.event } : {}), pieces: finds.map((x) => x.id) }, finds };
  }

  /** Chance that the ground gives it back after two thousand years. */
  private keeps(support: Support, burnt: boolean, m: Mound, depth: number): number {
    const { damp, sour, mud, salt } = m.country;
    const drowned = m.site.state === 'under-sea' ? 0.25 : 1;
    const deep = clamp01(depth / 1.5);
    const dry = clamp01(1 - damp / 0.16);
    switch (support) {
      case 'tablet':
      case 'cylinder':
        // Fire is kind to clay. Rain turns an unburnt tablet back into mud.
        return drowned * (burnt ? 0.94 : 0.8 * (1 - damp) * (1 - damp) * (1 - damp) * (0.35 + 0.65 * deep) * (1 - 0.35 * salt));
      case 'potsherd':
        return drowned * 0.94;
      case 'vessel':
        return drowned * 0.94;
      case 'papyrus':
      case 'skin':
      case 'leaf':
        return Math.max(0.42 * dry * (0.4 + 0.6 * deep), 0.1 * mud * deep);
      case 'wood':
        return Math.max(0.5 * dry, 0.3 * mud * deep);
      case 'bone':
        return drowned * 0.75 * (1 - 0.92 * sour);
      case 'bronze':
        return 0.75 - 0.35 * salt;
      case 'lead':
        return 0.9;
      case 'coin':
      case 'ring':
      case 'seal':
        return 0.95;
      default:
        return drowned * (0.96 - 0.35 * sour);
    }
  }

  private scars(m: Mound, support: Support, outline: Outline, burnt: boolean, wear: number, depth: number, r: Rng): Find['scars'] {
    const { country } = m;
    const out: Find['scars'] = [];
    const n = outline.length >> 1;
    /** A place on the piece, near its rim when asked for. */
    const spot = (rim: boolean): [number, number] => {
      const k = r.int(n);
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < n; i++) {
        cx += outline[i * 2]! / n;
        cy += outline[i * 2 + 1]! / n;
      }
      const t = rim ? r.range(0.75, 1) : Math.sqrt(r.float()) * 0.85;
      return [cx + (outline[k * 2]! - cx) * t, cy + (outline[k * 2 + 1]! - cy) * t];
    };
    const add = (cause: Find['scars'][number]['cause'], rim: boolean, lo: number, hi: number, severity: number): void => {
      const [x, y] = spot(rim);
      out.push({ x, y, r: r.range(lo, hi), severity: clamp(severity, 0.1, 1), cause });
    };
    const organic = ROTS.has(support);
    for (let i = r.poisson(0.35 + 1.5 * wear); i > 0; i--) add('flake', r.chance(0.55), 0.03, 0.12, r.range(0.35, 1));
    // One side lay towards the fire.
    if (burnt) add('burn', true, 0.22, 0.5, r.range(0.3, 0.8));
    if (country.forest && depth < 1.6 && r.chance(0.5)) add('root', false, 0.12, 0.3, r.range(0.3, 0.9));
    if (!organic && r.chance(0.55 * country.salt)) add('salt', true, 0.1, 0.3, r.range(0.3, 0.9));
    if (depth < 0.35 && !country.forest && country.damp > 0.12 && r.chance(0.3)) add('plough', false, 0.15, 0.35, r.range(0.4, 0.9));
    return out;
  }

  /** Whose name somebody had struck out while the stone was standing. */
  private erasures(m: Mound, p: DocPlan, until: number): Find['erased'] {
    const out: Find['erased'] = [];
    let named: Set<PersonId> | undefined;
    for (const r of m.town.rule) {
      if (r.polity < 0) continue;
      for (const e of this.ch.eventsOfState(r.polity)) {
        if (e.t !== 'erasure' || e.polity !== r.polity || e.year <= p.year || e.year > until || this.ch.stateOf(m.town.id, e.year) !== e.polity) continue;
        named ??= this.named(p);
        if (named.has(e.of) && !out.some((x) => x.person === e.of)) out.push({ person: e.of, by: e.by, year: e.year });
      }
    }
    return out;
  }

  private named(p: DocPlan): Set<PersonId> {
    const out = new Set<PersonId>();
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x !== null && typeof x === 'object') {
        const o = x as Record<string, unknown>;
        if (o['t'] === 'person' && typeof o['id'] === 'number') out.add(o['id']);
        for (const k in o) walk(o[k]);
      }
    };
    walk(this.writers.compose(p).utterances);
    return out;
  }
}

/** Chance that a conqueror has it loaded on a cart. */
function worthTaking(p: DocPlan): number {
  if (p.support === 'statue') return 0.45;
  if (p.support === 'stela') return p.genre === 'royal-inscription' ? 0.22 : 0;
  if (p.support === 'bronze') return 0.7;
  if (p.support === 'ring') return 0.5;
  return p.genre === 'treaty' ? 0.15 : 0;
}

const gone = (p: DocPlan, end: Fate['end'], year: number, m: Mound, event?: EventId): End => ({ fate: { doc: p.id, end, year, at: m.town.id, ...(event !== undefined ? { event } : {}), pieces: [] }, finds: [] });

const pickOf = (list: readonly Square[], r: Rng): Square | undefined => (list.length ? list[r.int(list.length)] : undefined);

/** Chance that ink is still on a sherd. It stays where the ground was always dry or always wet, and goes where the two take turns. */
function inkLasts(m: Mound, depth: number): number {
  const { damp, mud } = m.country;
  return Math.max(0.3, clamp01(1.15 - damp / 0.4), 0.85 * mud * clamp01(depth / 1.5));
}

/** Mean years for which somebody has a use for it. */
function usefulFor(p: DocPlan): number {
  if (STONE.has(p.support) && !SMALL.has(p.support)) return 120 + 330 * p.care;
  if (SMALL.has(p.support)) return 55;
  if (p.support === 'bronze') return 60 + 160 * p.care;
  if (p.support === 'vessel') return 12;
  const years = 2 + 220 * p.care * p.care * p.care;
  // Palaces and temples keep what private people throw away.
  return SHEETS.has(p.support) && (p.place === 'palace' || p.place === 'temple') ? years * 1.7 : years;
}

/** The family or the office whose papers lie together: the names of people of no importance begin with that of their house. */
function household(p: DocPlan): string {
  const at = `${p.at}/`;
  for (const x of [p.scribe.hand, p.voice?.t === 'small' ? p.voice.id : '', p.to?.t === 'small' ? p.to.id : ''])
    if (x.startsWith(at)) {
      const key = x.slice(at.length).split('/')[0]!;
      if (key !== 'street') return key;
    }
  return p.scribe.hand;
}

/** The square where it was kept, or -1 for what stood outside the town. */
function seat(m: Mound, p: DocPlan, r: Rng, s: number): Square {
  const key = household(p);
  const h = m.rngOf('room', key);
  const of = (...kinds: QuarterKind[]): Square | undefined => {
    const list = m.squaresOf(s, ...kinds);
    return list.length ? list[h.int(list.length)] : undefined;
  };
  switch (p.place) {
    case 'palace': {
      const shelf = SHEETS.has(p.support) && h.fork('archive').chance(0.6) ? of('archive') : undefined;
      return shelf ?? of('palace') ?? of('temple') ?? m.squaresOf(s, 'houses')[0] ?? -1;
    }
    case 'temple':
      return of('temple') ?? of('open') ?? m.squaresOf(s, 'houses')[0] ?? -1;
    case 'school':
      return schoolSquare(m, key, s) ?? -1;
    case 'market':
      return of('market') ?? of('street') ?? of('houses') ?? -1;
    case 'gate':
      return of('gate') ?? of('street') ?? -1;
    case 'tomb':
      return p.support === 'rock' ? -1 : (pickOf(m.squaresOf(s, 'cemetery'), r.fork('grave')) ?? -1);
    case 'workshop':
      return of('workshops') ?? of('houses') ?? -1;
    case 'open':
      return p.genre === 'boundary' || p.support === 'rock' ? -1 : (of('market', 'gate', 'open') ?? of('street') ?? -1);
    case 'house': {
      if (/^q\d/.test(key)) {
        const strangers = of('merchants');
        if (strangers !== undefined) return strangers;
      }
      return m.homeOf(key, s) ?? -1;
    }
  }
}

function nearest(m: Mound, s: number, q: Square): Square | undefined {
  const { w, h } = m.site.plan;
  const n = w * h;
  const x = q % w;
  const y = Math.floor(q / w);
  let best: Square | undefined;
  let least = 26;
  for (let j = -5; j <= 5; j++)
    for (let k = -5; k <= 5; k++) {
      const p = (y + j) * w + x + k;
      if (x + k < 0 || x + k >= w || y + j < 0 || y + j >= h || m.bitten[p] || m.site.thickness[s * n + p]! < 0.03) continue;
      const d = j * j + k * k;
      if (d < least) [best, least] = [p, d];
    }
  return best;
}

/** Where what the rain has carried down comes to rest. */
function downhill(m: Mound, q: Square): { square: Square; stratum: number } | undefined {
  const { site } = m;
  const { w, h } = site.plan;
  const n = w * h;
  const wash = site.strata.findIndex((s) => s.kind === 'drift');
  if (wash < 0) return undefined;
  const top = (p: Square): number => {
    let z = site.ground[p]!;
    for (let s = 0; s < site.strata.length; s++) z += site.thickness[s * n + p]!;
    return z;
  };
  let at = q;
  for (let step = 0; step < 6; step++) {
    const x = at % w;
    const y = Math.floor(at / w);
    let low = top(at);
    let next = at;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
      const p = (y + dy) * w + x + dx;
      if (m.bitten[p] || site.plan.water[p]) continue;
      const z = top(p);
      if (z < low) [low, next] = [z, p];
    }
    if (next === at) break;
    at = next;
    if (site.thickness[wash * n + at]! >= 0.1) return { square: at, stratum: wash };
  }
  return site.thickness[wash * n + at]! >= 0.02 ? { square: at, stratum: wash } : undefined;
}

/** Squares just outside the town, where the rocks begin. */
function rim(m: Mound): Square[] {
  const { order } = m.ground;
  const out: Square[] = [];
  for (let i = Math.floor(m.most * 1.5 + 20); i < Math.min(order.length, m.most * 1.9 + 60); i++) if (m.ground.bank[order[i]!]! >= 0 && !m.bitten[order[i]!]) out.push(order[i]!);
  return out;
}
