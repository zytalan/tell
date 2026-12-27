/**
 * Peoples: the units that share a language. They fill the world at the start, split when their country is too large,
 * too rough or too divided for daily contact, give up their language under pressure, are absorbed, and die out.
 */
import { clamp01, dlog10, maxBy, ramp, type Rng } from '../kernel/index.ts';
import { TECHS, EPOCH_YEARS, type Calendar, type CommId, type Community, type Customs, type EventId, type Lifeway, type SpeechSpan } from './types.ts';
import { blend, capacity, usesOf } from './demography.ts';
import { firstPantheon, godsOf, inheritPantheon } from './faith.ts';
import { LandSearch } from './geo.ts';
import { nameMonths, namePeople } from './naming.ts';
import { note, TECH, type Folk, type Town, type World } from './world.ts';

/** Country, in km2 of easy going, beyond which daily contact fails and dialects become languages. */
const SPAN: Record<Lifeway, number> = { forager: 1_250_000, fisher: 900_000, farmer: 760_000, herder: 3_400_000 };

/** A detached or divided part smaller than this does not become a people of its own. */
const LEAST_PEOPLE = 600;

export class Peoples {
  private readonly search: LandSearch;
  /** Cells of each people in the current epoch. */
  private members = new Map<CommId, number[]>();
  private readonly label: Int32Array;

  constructor(w: World) {
    this.search = new LandSearch(w.geo);
    this.label = new Int32Array(w.geo.n);
  }

  cellsOf(comm: CommId): readonly number[] {
    return this.members.get(comm) ?? [];
  }

  /** Year 0: hunters and fishers everywhere people could walk to, a dozen or more stocks of them. */
  settle(w: World): void {
    const { geo } = w;
    const rng = w.rng.fork('founders');
    const gatherer = { forage: 1, farm: 0, flood: 0, herd: 0, fish: 0.5 };
    const feeds = new Float64Array(geo.n);
    for (let i = 0; i < geo.n; i++) feeds[i] = capacity(geo, gatherer, i);
    const livable = (i: number): boolean => feeds[i]! >= 22;
    // Mainlands and what can be seen from them. Far islands stay empty until somebody has boats and a reason.
    const main = geo.massCells.map((c) => c * (geo.spacing * geo.spacing * 0.87) > 350_000);
    const walk = (_i: number, j: number, km: number): number => (livable(j) ? (0.3 + geo.rough[j]!) * (geo.spacing / 50) + (km > 0 ? 2 + km / 40 : 0) : Infinity);

    const starts: number[] = [];
    let best = -1;
    let score = -1;
    for (let i = 0; i < geo.n; i++) {
      if (!main[geo.mass[i]!] || !livable(i)) continue;
      const s = w.roll('first', geo.cell[i]!) * feeds[i]!;
      if (s > score) {
        score = s;
        best = i;
      }
    }
    if (best < 0) throw new Error('Nowhere on this planet could people live');
    starts.push(best);
    for (let k = 1; k < w.options.founders; k++) {
      this.search.flood(starts, walk);
      best = -1;
      score = 0;
      for (let i = 0; i < geo.n; i++) {
        if (!livable(i) || !main[geo.mass[i]!]) continue;
        const d = this.search.cost(i);
        const s = (d === Infinity ? 90 : Math.min(d, 90)) * (0.55 + 0.45 * w.roll('founder', k, geo.cell[i]!)) * ramp(feeds[i]!, 0, 300);
        if (s > score) {
          score = s;
          best = i;
        }
      }
      if (best < 0) break;
      starts.push(best);
    }
    this.search.flood(starts, walk);
    const owner = new Map(starts.map((s, k) => [s, k]));
    for (let i = 0; i < geo.n; i++) {
      const s = this.search.source(i);
      if (s < 0) continue;
      w.comm[i] = owner.get(s)!;
      w.pop[i] = feeds[i]! * 0.7;
    }
    for (let k = 0; k < starts.length; k++) {
      const r = rng.fork(k);
      const rec: Community = {
        id: k,
        parent: -1,
        born: 0,
        died: -1,
        fate: 'alive',
        origin: geo.cell[starts[k]!]!,
        lifeways: [{ from: 0, way: 'forager' }],
        speech: [{ from: 0, t: 'own' }],
        name: { by: k, year: 0, motive: { t: 'opaque' } },
        pantheon: [],
        calendar: { dating: 'event', months: 12, newYear: 'spring', monthNames: [] },
        customs: firstCustoms(r.fork('customs')),
      };
      this.register(w, rec, 'forager', new Int16Array(TECHS.length).fill(-1));
    }
    this.count(w);
    for (const f of w.liveFolks) {
      const r = rng.fork(f.id, 'culture');
      if (f.shore > 0.62) setWay(w, f, 'fisher');
      firstPantheon(w, f, r.fork('gods'));
      f.rec.name = namePeople(w, { id: f.id, way: f.way, parent: -1 }, starts[f.id]!, r.fork('name'));
      f.rec.calendar = firstCalendar(w, f, r.fork('calendar'));
    }
  }

  private register(w: World, rec: Community, way: Lifeway, tech: Int16Array): Folk {
    const f: Folk = {
      id: rec.id,
      rec,
      way,
      tech,
      uses: { forage: 0, farm: 0, flood: 0, herd: 0, fish: 0 },
      cells: 0,
      km2: 0,
      pop: 0,
      core: -1,
      rough: 1,
      refuge: 0,
      shore: 0,
      valley: 0,
      grass: 0,
      under: new Map(),
      beside: new Map(),
      prestige: 0,
      letters: -1,
      pull: new Map(),
      divided: 0,
      shock: -1,
      alive: true,
    };
    f.uses = usesOf(f);
    w.communities.push(rec);
    w.folks.push(f);
    w.liveFolks.push(f);
    return f;
  }

  /** Take stock of every people: numbers, country, neighbours, rulers. */
  count(w: World): void {
    const { geo, comm, pop, polity } = w;
    this.members = new Map();
    const middle = new Map<CommId, [number, number, number]>();
    for (const f of w.liveFolks) {
      f.cells = 0;
      f.km2 = 0;
      f.pop = 0;
      f.rough = 0;
      f.refuge = 0;
      f.shore = 0;
      f.valley = 0;
      f.grass = 0;
      f.core = -1;
      f.under = new Map();
      f.beside = new Map();
      this.members.set(f.id, []);
      middle.set(f.id, [0, 0, 0]);
    }
    const { x, y, z, areaKm2 } = geo.grid;
    for (let i = 0; i < geo.n; i++) {
      const c = comm[i]!;
      if (c < 0) continue;
      const f = w.folks[c]!;
      const p = pop[i]!;
      const q = geo.cell[i]!;
      this.members.get(c)!.push(i);
      f.cells++;
      f.km2 += areaKm2[q]!;
      f.pop += p;
      f.rough += p * geo.rough[i]!;
      f.refuge += p * geo.refuge[i]!;
      if (w.planet.coastal[q]) f.shore += p;
      if (geo.river[i]! > 0.12) f.valley += p;
      if (geo.herd[i]! > 0.35 * areaKm2[q]!) f.grass += p;
      const m = middle.get(c)!;
      m[0] += p * x[q]!;
      m[1] += p * y[q]!;
      m[2] += p * z[q]!;
      if (polity[i]! >= 0) f.under.set(polity[i]!, (f.under.get(polity[i]!) ?? 0) + p);
      for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) {
        const j = geo.adj[k]!;
        const d = comm[j]!;
        if (d < 0 || d === c) continue;
        const open = 2 / (1 + 0.5 * (geo.rough[i]! + geo.rough[j]!));
        f.beside.set(d, (f.beside.get(d) ?? 0) + open);
      }
      for (let k = geo.hopStart[i]!; k < geo.hopStart[i + 1]!; k++) {
        const d = comm[geo.hopTo[k]!]!;
        if (d < 0 || d === c) continue;
        f.beside.set(d, (f.beside.get(d) ?? 0) + (f.shore > 0.3 ? 0.35 : 0.15));
      }
    }
    for (const f of w.liveFolks) {
      const p = Math.max(1, f.pop);
      f.rough /= p;
      f.refuge /= p;
      f.shore /= p;
      f.valley /= p;
      f.grass /= p;
      const m = middle.get(f.id)!;
      let near = -2;
      for (const i of this.members.get(f.id)!) {
        const q = geo.cell[i]!;
        const s = m[0] * x[q]! + m[1] * y[q]! + m[2] * z[q]!;
        if (s > near || f.core < 0) {
          near = s;
          f.core = i;
        }
      }
    }
    this.judge(w);
  }

  /** Standing in the eyes of others: towns, letters, rule over strangers, useful arts. Changes slowly. */
  private judge(w: World): void {
    const largest = new Map<CommId, number>();
    for (const t of w.liveTowns) largest.set(t.people, Math.max(largest.get(t.people) ?? 0, t.pop));
    const ruled = new Map<CommId, number>();
    for (const f of w.liveFolks)
      for (const [r, p] of f.under) {
        const lord = w.realm(r).people;
        if (lord !== f.id) ruled.set(lord, (ruled.get(lord) ?? 0) + p);
      }
    for (const f of w.liveFolks) {
      const town = largest.get(f.id) ?? 0;
      const arts = f.tech.reduce((n, y) => n + (y >= 0 ? 1 : 0), 0) / f.tech.length;
      const now = clamp01(
        0.3 * ramp(dlog10(Math.max(1, town)), 3, 5) + 0.2 * (f.letters >= 0 ? 1 : 0) + 0.22 * ramp((ruled.get(f.id) ?? 0) / Math.max(1, f.pop), 0, 1.5) + 0.3 * arts,
      );
      f.prestige += (now - f.prestige) * (f.prestige === 0 ? 1 : 0.4);
    }
  }

  /** One epoch in the life of peoples. */
  epoch(w: World): void {
    this.count(w);
    for (const f of w.liveFolks.slice()) this.vanish(w, f);
    for (const f of w.liveFolks.slice()) this.reconsider(w, f);
    for (const f of w.liveFolks.slice()) if (f.alive) this.part(w, f);
    for (const f of w.liveFolks.slice()) if (f.alive) this.yieldTo(w, f);
    this.scraps(w);
    this.count(w);
  }

  private vanish(w: World, f: Folk): void {
    if (f.cells > 0 && f.pop >= 150) return;
    const heir = this.nearest(w, f);
    this.end(w, f, heir >= 0 || f.cells > 0 ? heir : this.lastTaker(w, f));
  }

  /** The living people with whom `f` shares most of its border, or -1. */
  private nearest(w: World, f: Folk): CommId {
    return strongest(new Map([...f.beside].filter(([id]) => w.folk(id).alive)));
  }

  /** Who took in most of a people that has lost its last land. */
  private lastTaker(w: World, f: Folk): CommId {
    let best = -1;
    let most = 0;
    for (const [key, people] of w.blended) {
      if (key % 65536 !== f.id || people <= most) continue;
      const taker = Math.floor(key / 65536);
      if (!w.folk(taker).alive) continue;
      most = people;
      best = taker;
    }
    return best;
  }

  private end(w: World, f: Folk, heir: CommId): void {
    for (const i of this.cellsOf(f.id)) {
      if (w.comm[i] !== f.id) continue;
      w.comm[i] = heir;
      if (heir < 0) w.pop[i] = 0;
      else {
        blend(w, heir, f.id, w.pop[i]!);
        this.members.get(heir)?.push(i);
      }
    }
    f.alive = false;
    f.rec.died = w.year;
    w.liveFolks = w.liveFolks.filter((g) => g !== f);
    if (heir >= 0) {
      f.rec.fate = 'absorbed';
      f.rec.absorbedBy = heir;
      w.log({ t: 'absorbed', comm: f.id, by: heir }, 0.15 + 0.25 * ramp(f.pop, 2000, 200_000), [f.shock]);
      this.renameOwners(w, f.id, heir, undefined);
    } else {
      f.rec.fate = 'extinct';
      this.orphans(w, f);
    }
  }

  /**
   * A people can die out on its own land and still have lords elsewhere, who took a foreign town long ago. Nobody is left whose
   * name they could give to a new one, so they become what those around them are.
   */
  private orphans(w: World, f: Folk): void {
    const around = (t: Town): CommId => {
      const c = w.comm[t.li]!;
      return c >= 0 && w.folk(c).alive ? c : -1;
    };
    for (const t of w.liveTowns) {
      const to = t.people === f.id ? around(t) : -1;
      if (to < 0) continue;
      t.people = to;
      note(t.rec.people, { from: w.year, comm: to });
    }
    for (const r of w.liveRealms) {
      const to = r.people === f.id ? around(w.town(r.capital)) : -1;
      if (to < 0) continue;
      r.people = to;
      note(r.rec.people, { from: w.year, comm: to });
    }
  }

  /** Towns and thrones follow when (part of) a people counts itself to another. */
  private renameOwners(w: World, from: CommId, to: CommId, only: ReadonlySet<number> | undefined): void {
    for (const t of w.liveTowns) {
      if (t.people === from && (!only || only.has(t.li))) {
        t.people = to;
        note(t.rec.people, { from: w.year, comm: to });
      }
      for (const q of t.rec.quarters) if (!only && q.to < 0 && q.comm === from) q.to = w.year;
    }
    for (const r of w.liveRealms) {
      if (r.people !== from || (only && !only.has(w.town(r.capital).li))) continue;
      r.people = to;
      note(r.rec.people, { from: w.year, comm: to });
    }
  }

  /** Change of livelihood: a people takes to what feeds it best with what it now knows. */
  private reconsider(w: World, f: Folk): void {
    if (!f.alive) return;
    const { geo } = w;
    const sum = { forage: 0, farm: 0, flood: 0, herd: 0, fish: 0 };
    for (const i of this.cellsOf(f.id)) {
      sum.forage += geo.forage[i]!;
      sum.farm += geo.farm[i]!;
      sum.flood += geo.flood[i]!;
      sum.herd += geo.herd[i]!;
      sum.fish += geo.fish[i]!;
    }
    const feeds = (way: Lifeway): number => {
      const u = usesOf({ ...f, way });
      return u.forage * sum.forage + u.farm * sum.farm + u.flood * sum.flood + u.herd * sum.herd + u.fish * sum.fish;
    };
    const open: Lifeway[] = ['forager'];
    if (f.shore > 0.62) open.push('fisher');
    if (f.tech[TECH.farming]! >= 0) open.push('farmer');
    if (f.tech[TECH.herding]! >= 0 && f.grass > 0.3) open.push('herder');
    const best = maxBy(open, feeds)!;
    if (best !== f.way && feeds(best) > 1.25 * feeds(f.way)) setWay(w, f, best);
  }

  /** Splits, for whichever reason applies first. */
  private part(w: World, f: Folk): void {
    const { geo } = w;
    const cells = this.cellsOf(f.id);
    if (cells.length < 2) return;
    const rng = w.rng.fork('part', f.id, w.year);

    // Overseas or cut-off parts drift away even when they are small.
    const boats = f.way === 'fisher' || f.tech[TECH.sail]! >= 0;
    const parts = this.components(w, f, boats);
    if (parts.length > 1 && rng.chance(0.12)) {
      // Six cells on a mainland are a district, two on an island a world.
      const off = parts.slice(1).filter((p) => people(w, p) >= LEAST_PEOPLE && (p.length >= 7 || (p.length >= 2 && geo.massCells[geo.mass[p[0]!]!]! < 60)));
      if (off.length > 0) {
        this.branch(w, f, off[0]!, f.way, [f.shock]);
        return;
      }
    }

    // Herds and fields want different lives.
    if (f.way === 'farmer' && f.tech[TECH.herding]! >= 0 && f.grass > 0.1 && rng.chance(0.07)) {
      const drover = usesOf({ ...f, way: 'herder' });
      const range = parts[0]!.filter((i) => capacity(geo, drover, i) > 1.25 * capacity(geo, f.uses, i) && geo.herd[i]! > 100);
      const wide = this.largestPatch(w, range);
      if (wide.length * geo.grid.areaKm2[0]! > 150_000 && wide.length < 0.8 * cells.length && people(w, wide) >= LEAST_PEOPLE) {
        this.branch(w, f, wide, 'herder', [f.shock]);
        return;
      }
    }

    // A border that has stood for generations becomes a border between languages.
    let eff = 0;
    for (const i of cells) eff += geo.grid.areaKm2[geo.cell[i]!]! * (0.65 + 0.35 * Math.min(6, geo.rough[i]!));
    const states = [...f.under].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const first = states[0]?.[1] ?? 0;
    const second = states[1]?.[1] ?? 0;
    f.divided = second > 0.22 * f.pop ? f.divided + EPOCH_YEARS : Math.max(0, f.divided - 2 * EPOCH_YEARS);
    if (f.divided >= 250 && states.length > 1 && eff > 0.3 * SPAN[f.way] && rng.chance(0.1)) {
      const r = states[1]![0];
      const theirs = this.largestPatch(w, cells.filter((i) => w.polity[i] === r));
      if (people(w, theirs) >= 0.18 * f.pop) {
        this.branch(w, f, theirs, f.way, []);
        f.divided = 0;
        return;
      }
    }

    // Too far to walk to a wedding. One state, one school and good horses stretch what holds together.
    const own = states.length > 0 && w.realm(states[0]![0]).people === f.id ? first / Math.max(1, f.pop) : 0;
    const stretch = 1 + 0.8 * own + (f.letters >= 0 ? 0.3 : 0) + (f.way === 'herder' && f.tech[TECH.horse]! >= 0 ? 0.3 : 0);
    const over = eff / (SPAN[f.way] * stretch);
    if (over > 1 && rng.chance(0.3 * ramp(over, 1, 2.4))) {
      const away = this.divide(w, f, parts[0]!, rng);
      if (away) this.branch(w, f, away, f.way, [f.shock]);
    }
  }

  /** Connected parts of a people's country, most populous first. */
  private components(w: World, f: Folk, boats: boolean): number[][] {
    const { geo } = w;
    const { label } = this;
    const cells = this.cellsOf(f.id);
    for (const i of cells) label[i] = -1;
    const out: number[][] = [];
    for (const s of cells) {
      if (label[s]! >= 0 || w.comm[s] !== f.id) continue;
      const part = [s];
      label[s] = out.length;
      for (let h = 0; h < part.length; h++) {
        const i = part[h]!;
        for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) {
          const j = geo.adj[k]!;
          if (w.comm[j] === f.id && label[j]! < 0) {
            label[j] = out.length;
            part.push(j);
          }
        }
        for (let k = geo.hopStart[i]!; k < geo.hopStart[i + 1]!; k++) {
          const j = geo.hopTo[k]!;
          if (w.comm[j] === f.id && label[j]! < 0 && geo.hopKm[k]! < (boats ? 170 : 90)) {
            label[j] = out.length;
            part.push(j);
          }
        }
      }
      out.push(part);
    }
    const size = new Map(out.map((p) => [p, people(w, p)]));
    return out.sort((a, b) => size.get(b)! - size.get(a)! || a[0]! - b[0]!);
  }

  private largestPatch(w: World, cells: number[]): number[] {
    const { geo } = w;
    const open = new Set(cells);
    let best: number[] = [];
    let most = -1;
    for (const s of cells) {
      if (!open.delete(s)) continue;
      const patch = [s];
      for (let h = 0; h < patch.length; h++)
        for (let k = geo.start[patch[h]!]!; k < geo.start[patch[h]! + 1]!; k++) if (open.delete(geo.adj[k]!)) patch.push(geo.adj[k]!);
      const p = people(w, patch);
      if (p > most) {
        most = p;
        best = patch;
      }
    }
    return best;
  }

  /**
   * Cut a country in two where it is hardest to cross: spread from its two far ends at a price that rises steeply with
   * the roughness of the ground, so that the halves meet in the mountains.
   */
  private divide(w: World, f: Folk, cells: number[], rng: Rng): number[] | undefined {
    const { geo } = w;
    const step = (i: number, j: number, km: number): number => {
      if (w.comm[j] !== f.id) return Infinity;
      const r = 0.5 * (geo.rough[i]! + geo.rough[j]!);
      return 0.25 + 0.75 * r * r + (km > 0 ? 3 + km / 30 : 0);
    };
    const farthest = (): number => this.search.settled[this.search.settled.length - 1]!;
    this.search.flood([cells[rng.int(cells.length)]!], step);
    const a = farthest();
    this.search.flood([a], step);
    const b = farthest();
    if (a === b) return undefined;
    this.search.flood([a, b], step);
    const sides: [number[], number[]] = [[], []];
    for (const i of this.search.settled) sides[this.search.source(i) === a ? 0 : 1].push(i);
    const pa = people(w, sides[0]);
    const pb = people(w, sides[1]);
    if (Math.min(pa, pb) < Math.max(LEAST_PEOPLE, 0.12 * (pa + pb))) return undefined;
    // The part that holds the old heartland keeps the name.
    const home = sides[0].includes(f.core) ? 1 : 0;
    return sides[home];
  }

  /** A part of a people becomes a people. */
  branch(w: World, mother: Folk, cells: readonly number[], way: Lifeway, causes: EventId[]): Folk {
    const id = w.communities.length;
    const rng = w.rng.fork('people', id);
    const at = maxBy(cells, (i) => w.pop[i]! + 1e-6 * i)!;
    const rec: Community = {
      id,
      parent: mother.id,
      born: w.year,
      died: -1,
      fate: 'alive',
      origin: w.geo.cell[at]!,
      lifeways: [{ from: w.year, way }],
      speech: [{ from: w.year, t: 'own' }],
      name: { by: id, year: w.year, motive: { t: 'opaque' } },
      pantheon: [],
      calendar: { ...mother.rec.calendar },
      customs: driftCustoms(mother.rec.customs, rng.fork('customs')),
    };
    const f = this.register(w, rec, way, mother.tech.slice());
    f.prestige = mother.prestige * 0.8;
    f.letters = -1;
    f.shock = mother.shock;
    for (const [y, p] of mother.pull) f.pull.set(y, p * 0.7);
    rec.name = namePeople(w, { id, way, parent: mother.id }, at, rng.fork('name'));
    inheritPantheon(w, f, mother.id, rng.fork('gods'));
    if (rng.chance(0.2)) rec.calendar = firstCalendar(w, f, rng.fork('calendar'));
    const taken = new Set(cells);
    for (const i of cells) w.comm[i] = id;
    this.members.set(id, cells.slice());
    this.members.set(mother.id, this.cellsOf(mother.id).filter((i) => !taken.has(i)));
    f.cells = cells.length;
    f.pop = people(w, cells);
    f.core = at;
    this.renameOwners(w, mother.id, id, taken);
    w.log({ t: 'split', comm: id, from: mother.id }, 0.12 + 0.2 * ramp(f.pop, 2000, 300_000), causes);
    return f;
  }

  /** Pressure to speak as others do, and what comes of it. */
  private yieldTo(w: World, x: Folk): void {
    if (x.pop < 1) return;
    let border = 0;
    for (const v of x.beside.values()) border += v;
    const suitors = new Set<CommId>(x.beside.keys());
    for (const r of x.under.keys()) suitors.add(w.realm(r).people);
    // Rulers who live among their subjects: the subjects' language is all around them.
    const crowd = new Map<CommId, number>();
    for (const r of w.liveRealms) {
      if (r.people !== x.id) continue;
      for (const g of w.liveFolks) {
        if (g === x || !g.alive) continue;
        const p = g.under.get(r.id) ?? 0;
        if (p > 6 * x.pop) crowd.set(g.id, Math.max(crowd.get(g.id) ?? 0, clamp01(p / (20 * x.pop))));
      }
    }
    for (const y of crowd.keys()) suitors.add(y);
    const frail = 1 / (1 + x.pop / 60_000);
    const shelter = 1 - 0.8 * x.refuge;
    const guard = x.letters >= 0 ? 0.6 : 1;
    for (const id of [...suitors].sort((a, b) => a - b)) {
      if (id === x.id || !w.folk(id).alive) continue;
      const y = w.folk(id);
      // Nobody with full granaries starts to speak like the hunters outside.
      if (y.way === 'forager' && x.way !== 'forager') continue;
      let ruled = 0;
      for (const [r, p] of x.under) if (w.realm(r).people === id) ruled += p;
      ruled /= x.pop;
      const share = border > 0 ? (x.beside.get(id) ?? 0) / border : 0;
      const weight = y.pop / (y.pop + x.pop);
      const awe = Math.max(0, y.prestige - x.prestige);
      const rate =
        0.3 * ruled * (0.35 * weight + 0.6 * awe + (y.letters >= 0 && x.letters < 0 ? 0.22 : 0)) +
        0.42 * share * weight * (0.25 + awe) * frail +
        0.26 * (crowd.get(id) ?? 0);
      const p = (x.pull.get(id) ?? 0) * 0.95 + rate * shelter * guard;
      if (p < 0.01) x.pull.delete(id);
      else x.pull.set(id, p);
    }
    for (const id of [...x.pull.keys()]) if (!suitors.has(id) || !w.folk(id).alive) {
      const p = w.folk(id).alive ? x.pull.get(id)! * 0.85 : 0;
      if (p < 0.01) x.pull.delete(id);
      else x.pull.set(id, p);
    }

    const suitor = strongest(x.pull);
    if (suitor >= 0 && x.pull.get(suitor)! >= 1) {
      const y = w.folk(suitor);
      // Where the two still understand each other nobody changes his language; one day it is simply the same people.
      if (w.kinship(x.id, suitor) < 0.4) this.shift(w, x, y, crowd.has(suitor));
      else if (x.pop < 1.5 * y.pop) this.end(w, x, suitor);
      else x.pull.set(suitor, 0.6);
      return;
    }
    // Small neighbours of the same tongue and under the same rule stop being a people apart.
    const near = this.nearest(w, x);
    if (near < 0) return;
    const y = w.folk(near);
    if (y.way === 'forager' && x.way !== 'forager') return;
    const years = w.apart(x.id, near);
    if (years < 0 || years > 700 || x.pop > 0.45 * y.pop) return;
    const together = [...x.under.keys()].some((r) => (y.under.get(r) ?? 0) > 0);
    const surrounded = border > 0 ? x.beside.get(near)! / border : 0;
    const p = (together ? 0.24 : 0.12) * surrounded * (1 - 0.7 * x.refuge);
    if (w.chance(p, 'merge', w.year, x.id)) this.end(w, x, near);
  }

  private shift(w: World, x: Folk, y: Folk, rulers: boolean): void {
    let ruled = 0;
    for (const [r, p] of x.under) if (w.realm(r).people === y.id) ruled += p;
    const share = x.pop / (x.pop + y.pop);
    const cause: SpeechSpan['cause'] = rulers ? 'assimilation' : ruled > 0.5 * x.pop ? (y.prestige - x.prestige > 0.2 ? 'prestige' : 'conquest') : y.cells > 2 * x.cells ? 'settlers' : 'assimilation';
    // Many people shifting at once keep more of their old habits of speech than a few who dissolve in a crowd.
    const substrate = Math.round(100 * clamp01(0.12 + 0.75 * share - (rulers ? 0.08 : 0))) / 100;
    x.rec.speech.push({ from: w.year, t: 'shift', of: y.id, substrate, cause });
    x.pull.clear();
    x.letters = -1;
    w.log({ t: 'shift', comm: x.id, to: y.id }, 0.2 + 0.4 * ramp(x.pop, 3000, 500_000), [x.shock]);
  }

  /** Single cells of one people deep inside another do not stay what they are. */
  private scraps(w: World): void {
    const { geo, comm } = w;
    const flips: number[] = [];
    for (let i = 0; i < geo.n; i++) {
      const c = comm[i]!;
      if (c < 0) continue;
      const deg = geo.start[i + 1]! - geo.start[i]!;
      if (deg < 4) continue;
      const tally = new Map<CommId, number>();
      for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) {
        const d = comm[geo.adj[k]!]!;
        if (d >= 0) tally.set(d, (tally.get(d) ?? 0) + 1);
      }
      const same = tally.get(c) ?? 0;
      if (same > 2) continue;
      const d = strongest(tally);
      if (d < 0 || d === c || tally.get(d)! < Math.max(3, deg - 1 - same) || w.folk(c).cells <= 3) continue;
      if (w.folk(d).way === 'forager' && w.folk(c).way !== 'forager') continue;
      if (w.chance(0.22 * (1 - 0.8 * geo.refuge[i]!), 'scrap', w.year, geo.cell[i]!)) flips.push(i, d);
    }
    for (let k = 0; k < flips.length; k += 2) {
      const i = flips[k]!;
      const d = flips[k + 1]!;
      const c = comm[i]!;
      if (c === d || !w.folk(d).alive) continue;
      blend(w, d, c, w.pop[i]!);
      comm[i] = d;
      for (const t of w.liveTowns)
        if (t.li === i && t.people === c) {
          t.people = d;
          note(t.rec.people, { from: w.year, comm: d });
        }
    }
  }
}

export const people = (w: World, cells: readonly number[]): number => {
  let p = 0;
  for (const i of cells) p += w.pop[i]!;
  return p;
};

/** Key with the largest value; the lowest key wins ties. -1 for an empty map. */
export function strongest(m: ReadonlyMap<number, number>): number {
  let best = -1;
  let most = -Infinity;
  for (const [k, v] of m)
    if (v > most || (v === most && k < best)) {
      most = v;
      best = k;
    }
  return best;
}

export function setWay(w: World, f: Folk, way: Lifeway): void {
  if (f.way === way) return;
  f.way = way;
  f.uses = usesOf(f);
  const last = f.rec.lifeways[f.rec.lifeways.length - 1]!;
  if (last.from === w.year) last.way = way;
  else f.rec.lifeways.push({ from: w.year, way });
}

function firstCustoms(rng: Rng): Customs {
  return {
    burial: rng.pickWeighted(['inhumation', 'cremation', 'jar', 'mound', 'exposure'] as const, (_, i) => [5, 3, 2, 3, 1][i]!)!,
    descent: rng.pickWeighted(['patrilineal', 'matrilineal', 'bilateral'] as const, (_, i) => [6, 2, 3][i]!)!,
    kingship: rng.pickWeighted(['dynastic', 'elective', 'divine', 'council'] as const, (_, i) => [7, 2, 3, 1.2][i]!)!,
    house: rng.pick(['round', 'rectangular', 'courtyard', 'longhouse'] as const),
    numeralBase: rng.pickWeighted([10, 12, 20, 60, 5] as const, (_, i) => [11, 2, 4, 2, 2][i]!)!,
  };
}

function driftCustoms(old: Customs, rng: Rng): Customs {
  const fresh = firstCustoms(rng.fork('fresh'));
  const out: Customs = { ...old };
  if (rng.chance(0.14)) out.burial = fresh.burial;
  if (rng.chance(0.08)) out.descent = fresh.descent;
  if (rng.chance(0.16)) out.kingship = fresh.kingship;
  if (rng.chance(0.14)) out.house = fresh.house;
  if (rng.chance(0.03)) out.numeralBase = fresh.numeralBase;
  return out;
}

function firstCalendar(w: World, f: Folk, rng: Rng): Calendar {
  const { yearDays, monthDays } = w.planet.sky;
  const moons = Math.round(yearDays / monthDays);
  const months = rng.chance(0.82) ? moons : rng.pick([10, 12, 18]);
  const k = f.rec.customs.kingship;
  const dating: Calendar['dating'] = k === 'dynastic' || k === 'divine' ? (rng.chance(0.8) ? 'regnal' : 'event') : rng.chance(0.65) ? 'eponym' : 'event';
  return { dating, months, newYear: rng.pick(['spring', 'summer', 'autumn', 'winter'] as const), monthNames: nameMonths(w, f.id, months, godsOf(w, f.id), rng.fork('months')) };
}
