/** What the globe needs to draw a world: the ground once, the peoples and states of all years once, names by the century. */
import { EPOCH_YEARS, SNAPSHOT_YEARS } from '../../history/types.ts';
import { dexp } from '../../kernel/index.ts';
import type { LandmarkKind } from '../../planet/types.ts';
import { DAWN, lectsOf } from '../../tongue/lects.ts';
import type { World } from '../../world.ts';
import { patient, query, type Quiet, type Steps } from './query.ts';
import { Teller } from './teller.ts';

export interface GroundModel {
  seed: string;
  radiusKm: number;
  freq: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  adjStart: Uint32Array;
  adj: Uint32Array;
  elevation: Float32Array;
  biome: Uint8Array;
  /** Cells of all rivers in a row, each river down to the cell where it ends in the sea, a lake or another river. */
  riverStart: Uint32Array;
  riverCells: Uint32Array;
  /** Cubic metres a second in each of these cells. */
  riverFlow: Float32Array;
  landmarks: { id: number; kind: LandmarkKind; centre: number; size: number; prominence: number }[];
}

const typed = <T extends Float32Array | Uint32Array | Uint8Array>(xs: ArrayLike<number>, Kind: new (xs: ArrayLike<number>) => T): T => new Kind(xs);

export const ground = query('planet', (w: World, _: Record<string, never>): GroundModel => {
  const { planet: p } = w;
  const g = p.grid;
  const start = [0];
  const cells: number[] = [];
  const flow: number[] = [];
  for (const r of p.rivers) {
    for (const c of r.cells) {
      cells.push(c);
      flow.push(p.discharge[c]!);
    }
    const end = r.cells[r.cells.length - 1]!;
    // One step further than the river itself, or tributaries would hang in the air.
    const next = p.downstream[end]!;
    if (next >= 0) {
      cells.push(next);
      flow.push(p.discharge[end]!);
    }
    start.push(cells.length);
  }
  return {
    seed: p.seed,
    radiusKm: g.radiusKm,
    freq: g.freq,
    x: typed(g.x, Float32Array),
    y: typed(g.y, Float32Array),
    z: typed(g.z, Float32Array),
    adjStart: typed(g.adjStart, Uint32Array),
    adj: typed(g.adj, Uint32Array),
    elevation: typed(p.elevation, Float32Array),
    biome: typed(p.biome, Uint8Array),
    riverStart: Uint32Array.from(start),
    riverCells: Uint32Array.from(cells),
    riverFlow: Float32Array.from(flow),
    landmarks: p.landmarks.map((l) => ({ id: l.id, kind: l.kind, centre: l.centre, size: l.cells.length, prominence: l.prominence })),
  };
}, (m) => [m.x, m.y, m.z, m.adjStart, m.adj, m.elevation, m.biome, m.riverStart, m.riverCells, m.riverFlow].map((a) => a.buffer));

type Spans = { from: number; id: number }[];

export interface FilmModel {
  dawn: number;
  end: number;
  present: number;
  /** Years between two pictures. */
  step: number;
  /** Cells that are land, ascending; the pictures below have one value for each of them, picture after picture. */
  land: Uint32Array;
  comm: Int16Array;
  polity: Int16Array;
  pop: Uint16Array;
  peoples: {
    /** The people whose language is the oldest known ancestor of theirs, by the year from which that holds. */
    family: Spans;
    born: number;
    /** Last year in which anybody spoke their own language, or the present. */
    silent: number;
    faith: Spans;
  }[];
  towns: { cell: number; founded: number; abandoned: number; population: number[]; rule: Spans; people: Spans }[];
  states: { founded: number; ended: number; capital: Spans; kind: { from: number; what: string }[]; writing: { from: number; to: number; id: number }[] }[];
  /** Two gods taken for one count as one. */
  gods: number[];
  /** Languages spoken, every `EPOCH_YEARS` from the dawn to the present. */
  spoken: Uint16Array;
  firstWriting: { year: number; town: number } | undefined;
  /** Mineral that gives this world its accent colour: the pigment mined nearest to where writing began. */
  pigment: string;
}

const PIGMENTS = ['malachite', 'lapis', 'cinnabar', 'orpiment', 'ochre', 'turquoise'];

/** Number of languages with speakers in a year. */
export function spokenIn(lects: readonly { born: number; died: number }[], year: number): number {
  let n = 0;
  for (const l of lects) if (l.born <= year && (l.died < 0 || year <= l.died)) n++;
  return n;
}

export const film = query('history', (w: World, _: Record<string, never>): FilmModel => {
  const { history: h, planet: p, chronicle: c } = w;
  const n = h.landCells.length;
  const comm = new Int16Array(n * h.snapshots.length);
  const polity = new Int16Array(comm.length);
  const pop = new Uint16Array(comm.length);
  h.snapshots.forEach((s, k) => {
    comm.set(s.comm, k * n);
    polity.set(s.polity, k * n);
    pop.set(s.pop, k * n);
  });
  const { infos, spoken: spokenBy } = lectsOf(h, h.options.presentYear);
  const spoken = new Uint16Array(Math.floor((h.options.presentYear - DAWN) / EPOCH_YEARS) + 1);
  for (let k = 0; k < spoken.length; k++) spoken[k] = spokenIn(infos, DAWN + k * EPOCH_YEARS);

  const god = (id: number): number => root(w, id);
  const first = h.traditions.filter((t) => t.parent < 0).sort((a, b) => a.year - b.year)[0];
  const at = first ? c.town(first.at).cell : h.settlements[0]!.cell;
  const pigment = p.deposits
    .filter((d) => PIGMENTS.includes(d.mineral))
    .map((d) => ({ m: d.mineral, far: c.km(d.cell, at) * dexp(-d.richness * 0.5) }))
    .sort((a, b) => a.far - b.far)[0];

  return {
    dawn: DAWN,
    end: h.options.endYear,
    present: h.options.presentYear,
    step: SNAPSHOT_YEARS,
    land: h.landCells.slice(),
    comm,
    polity,
    pop,
    peoples: h.communities.map((x) => ({
      family: spokenBy[x.id]!.map((s) => ({ from: s.from, id: infos[infos[s.lect]!.family]!.comm })),
      born: x.born,
      silent: Math.max(...spokenBy[x.id]!.map((s) => (infos[s.lect]!.died < 0 ? h.options.presentYear : infos[s.lect]!.died))),
      faith: x.pantheon.map((q) => ({ from: q.from, id: q.gods[0] === undefined ? -1 : god(q.gods[0]) })),
    })),
    towns: h.settlements.map((t) => ({
      cell: t.cell,
      founded: t.founded,
      abandoned: t.abandoned < 0 ? h.options.endYear + 1 : t.abandoned,
      population: t.population,
      rule: t.rule.map((r) => ({ from: r.from, id: r.polity })),
      people: t.people.map((r) => ({ from: r.from, id: r.comm })),
    })),
    states: h.polities.map((s) => ({
      founded: s.founded,
      ended: s.ended < 0 ? h.options.endYear + 1 : s.ended,
      capital: s.capital.map((r) => ({ from: r.from, id: r.settlement })),
      kind: s.kind,
      writing: s.writing.map((x) => ({ from: x.from, to: x.to, id: x.tradition })),
    })),
    gods: h.deities.map((d) => god(d.id)),
    spoken,
    firstWriting: first && { year: first.year, town: first.at },
    pigment: pigment?.m ?? 'ochre',
  };
}, (m) => [m.land, m.comm, m.polity, m.pop, m.spoken].map((a) => a.buffer));

export interface NamesModel {
  year: number;
  /** Names as they were in the language of the place in that century, by id. */
  peoples: [number, string][];
  towns: [number, string][];
  states: [number, string][];
  landmarks: [number, string][];
  /** Families of languages, by the people that spoke their oldest known ancestor. */
  families: [number, string][];
  /** Ways of writing, by where they arose; and the chief gods of the time. */
  scripts: [number, string][];
  gods: [number, string][];
}

/** Names on the map in a year. They are those of the century: a name does not change between two years of a ruler. */
export const names = patient('tongues', function* (w: World, { year }: { year: number }): Steps<NamesModel> {
  const { chronicle: c, history: h, planet: p } = w;
  const t = new Teller(w, year);
  const when = Math.min(Math.max(0, year), h.options.endYear - 1);
  const speakers = (cell: number): number => c.peopleAt(cell, when);
  const alive = c.peoplesAt(when);
  const founders = new Set(alive.map((id) => w.tongues.lects[w.tongues.lects[w.tongues.lectOf(id, when)]!.family]!.comm));
  const chief = new Map<number, number>();
  for (const id of alive) {
    const [god] = c.godsOf(id, when);
    if (god !== undefined && !chief.has(root(w, god))) chief.set(root(w, god), id);
  }
  // The first time a century is asked about, each of these names has to be led through its sound laws: some hundred at a time.
  const called = function* (ids: readonly number[], ref: (id: number) => { text: string }): Quiet<[number, string][]> {
    const out: [number, string][] = [];
    for (const id of ids) {
      out.push([id, ref(id).text]);
      yield;
    }
    return out;
  };
  const peoples = yield* called(alive, (id) => t.people(id));
  const towns = yield* called(c.townsAt(when), (id) => t.town(id));
  const states = yield* called(c.statesAt(when), (id) => t.state(id));
  // What nobody lives near has no name.
  const beside = new Map<number, number>();
  for (const l of p.landmarks) {
    if (l.kind === 'river' && l.prominence < 0.35) continue;
    const comm = [l.centre, ...l.cells].map(speakers).find((x) => x >= 0) ?? nearestSpeakers(w, l.centre, when);
    if (comm >= 0) beside.set(l.id, comm);
  }
  const landmarks = yield* called([...beside.keys()], (id) => t.landmark(id, beside.get(id)!));
  return {
    year, peoples, towns, states, landmarks,
    families: [...founders].map((id) => [id, t.people(id).text]),
    scripts: h.traditions.filter((x) => x.year <= when && (x.ended < 0 || when <= x.ended)).map((x) => [x.id, t.script(x.id).text.replace(/^the /, '')]),
    gods: [...chief].map(([god, comm]) => [god, t.god(god, comm).text]),
  };
});

/** The god that others were taken for. */
function root(w: World, god: number): number {
  let x = god;
  for (let k = 0; k < 8 && w.history.deities[x]!.sameAs >= 0; k++) x = w.history.deities[x]!.sameAs;
  return x;
}

/** The people on the coast nearest to a place at sea, -1 when there is nobody for a long way. */
function nearestSpeakers(w: World, cell: number, year: number): number {
  const { adj, adjStart } = w.planet.grid;
  const seen = new Set([cell]);
  let edge = [cell];
  for (let ring = 0; ring < 14 && edge.length > 0; ring++) {
    const next: number[] = [];
    for (const c of edge)
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const n = adj[k]!;
        if (seen.has(n)) continue;
        seen.add(n);
        const comm = w.chronicle.peopleAt(n, year);
        if (comm >= 0) return comm;
        next.push(n);
      }
    edge = next;
  }
  return -1;
}

export interface RoutesModel {
  year: number;
  routes: { id: number; a: number; b: number; path: number[]; volume: number; goods: string[] }[];
}

export const routes = query('history', (w: World, { year }: { year: number }): RoutesModel => ({
  year,
  routes: w.history.routes
    .filter((r) => r.from <= year && year <= r.to)
    .map((r) => ({ id: r.id, a: r.a, b: r.b, path: r.path, volume: r.volume, goods: [...new Set(r.goods.map((g) => g.good))] })),
}));
