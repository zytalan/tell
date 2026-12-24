/**
 * What people call things. A name is a word that somebody made once, out of the words there were, and that has aged since
 * like any other word. It goes with the thing it belongs to: a town that comes to be lived in by another people keeps its
 * name, fitted into the new language, and wears down with that one from then on. Everybody else has the name from
 * somebody: in the form it had when they first heard of the thing, from those who told them.
 *
 * Why something is called what it is called is decided by the history (`NameMotive`). Here the word is made, and nothing
 * is made that the makers could not have said.
 */
import { Lru, Rng, lastAtOrBefore } from '../kernel/index.ts';
import { describeLandmark } from '../history/naming.ts';
import { EPOCH_YEARS, type CommId, type ConceptId, type History, type NameMotive, type NameRef, type NameSeed } from '../history/types.ts';
import type { Landmark, Planet } from '../planet/types.ts';
import type { Annals } from './annals.ts';
import { Builds } from './builds.ts';
import { DAWN, type Spoken } from './lects.ts';
import { adapt, bare, coin, similarity, syllableCount } from './phon/index.ts';
import type { Replay } from './replay.ts';
import { clip, settle, worn } from './shape.ts';
import type { Archive } from './store.ts';
import { N, POS, ROADS_IN, ROADS_OUT, V, at, idOf, indexOf } from './tables.ts';
import type { Form, LectId, LexemeId, NameForm, SoundLaw } from './types.ts';
import { fuse, inOrder } from './words.ts';

/** Syllables of the longest names. */
const LONGEST = 5;

/** Who has a name for his own, over time: the people of a town, the line that worships a god. */
interface Holder {
  from: number;
  comm: CommId;
}

/** A form of the name that came into a language and aged there. */
interface Station {
  year: number;
  lect: LectId;
  form: Form;
  /** It came from another language. */
  foreign: boolean;
}

interface Track {
  seed: NameSeed;
  holders: Holder[];
  stations: Station[];
}

/** One step in the life of a name, for those who want to know where it comes from. */
export interface NameStep {
  year: number;
  lect: LectId;
  form: Form;
  what: 'made' | 'passed on' | 'heard' | 'law';
  law?: SoundLaw;
  /** For 'made': the words that went into it, as they were. For the others: from which lect it came. */
  parts?: { concept: ConceptId; lexeme: LexemeId; form: Form }[];
  from?: LectId;
}

/** Things that stand in a relation to a god: "servant of the god". All other words say what the god is or does. */
const BELONGS: ReadonlySet<ConceptId> = new Set(['servant', 'gift', 'son', 'hand', 'child', 'friend']);

/** What is told of from neighbour to neighbour in one step between two epochs. */
interface Ways {
  /** For each people the first station on the way there, or -1. */
  first: Int16Array;
  /** Number of steps; 0 for oneself and for those one has never heard of. */
  hops: Uint8Array;
}

export class Names {
  private readonly rng: Rng;
  private readonly planet: Planet;
  private readonly history: History;
  private readonly archive: Archive;
  private readonly replay: Replay;
  private readonly annals: Annals;
  private readonly builds: Builds;
  private readonly spoken: readonly (readonly Spoken[])[];

  private readonly tracks = new Map<string, Track>();
  private readonly given = new Lru<string, NameForm>(30_000);
  private readonly heard = new Map<string, Form>();
  private readonly ways = new Lru<number, Ways>(6000);
  private readonly meetings: (number[][] | undefined)[] = [];
  /** Names that are being made: one that would need itself has to do without. */
  private readonly making = new Set<string>();
  private depth = 0;

  constructor(planet: Planet, history: History, archive: Archive, replay: Replay, annals: Annals, spoken: readonly (readonly Spoken[])[]) {
    this.rng = Rng.of(planet.seed, 'names');
    this.planet = planet;
    this.history = history;
    this.archive = archive;
    this.replay = replay;
    this.annals = annals;
    this.builds = new Builds(archive, replay, annals);
    this.spoken = spoken;
  }

  /** What speakers of a lect call something in a year. Things that are not there yet have the name they will get. */
  name(ref: NameRef, lect: LectId, year: number): NameForm {
    const key = keyOf(ref);
    const track = this.track(ref, key);
    const y = Math.max(year, track.seed.year);
    const l = this.replay.ancestorAt(lect, y);
    return this.given.getOrCompute(`${key} ${l} ${y}`, () => {
      const own = this.inherited(track, l, y);
      const root = own ?? this.abroad(ref, key, track, l, y);
      const form = this.replay.evolve(root.form, l, root.year, y);
      return this.spell(track, l, y, form, own ? own.foreign : true);
    });
  }

  /** The meaning takes longer to work out than the name, and is not always wanted. */
  private spell(track: Track, lect: LectId, year: number, form: Form, foreign: boolean): NameForm {
    let meaning: NameForm['meaning'] | null = null;
    const read = (): NameForm['meaning'] => (meaning === null ? (meaning = this.meaning(track.seed.motive, lect, year, form)) : meaning);
    return {
      form,
      foreign,
      get meaning() {
        return read();
      },
    } as NameForm;
  }

  /** Where the name comes from, oldest first, down to the form it has in a lect and year. */
  story(ref: NameRef, lect: LectId, year: number): NameStep[] {
    const key = keyOf(ref);
    const track = this.track(ref, key);
    const y = Math.max(year, track.seed.year);
    const l = this.replay.ancestorAt(lect, y);
    const own = this.inherited(track, l, y);
    const laws = (form: Form, line: LectId, from: number, to: number): NameStep[] =>
      this.replay.steps(form, line, from, to).map((s) => ({ year: s.year, lect: s.lect, form: s.form, what: 'law' as const, law: this.archive.laws[s.law]! }));
    if (!own) {
      const x = this.abroad(ref, key, track, l, y);
      const from = this.lectOf(x.donor, x.year);
      return [...this.story(ref, from, x.year), { year: x.year, lect: this.replay.ancestorAt(l, x.year), form: x.form, what: 'heard', from }, ...laws(x.form, l, x.year, y)];
    }
    const out: NameStep[] = [];
    const last = track.stations.indexOf(own);
    for (let i = 0; i <= last; i++) {
      const s = track.stations[i]!;
      const before = track.stations[i - 1];
      if (!before) out.push({ year: s.year, lect: s.lect, form: s.form, what: 'made', parts: this.partsOf(track.seed.motive, s.lect, s.year) });
      else out.push({ year: s.year, lect: s.lect, form: s.form, what: 'passed on', from: before.lect });
      const next = track.stations[i + 1];
      out.push(...(i < last ? laws(s.form, s.lect, s.year, next!.year) : laws(s.form, l, s.year, y)));
    }
    return out;
  }

  /** The seed of a name, also of those the history leaves to us. */
  seedOf(ref: NameRef): NameSeed {
    return this.track(ref, keyOf(ref)).seed;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Whose name it is
  // -------------------------------------------------------------------------------------------------------------

  private lectOf(comm: CommId, year: number): LectId {
    const list = this.spoken[comm]!;
    return list[Math.max(0, lastAtOrBefore(list, year, (s) => s.from))]!.lect;
  }

  private commAt(lect: LectId, year: number): CommId {
    return this.archive.infos[this.replay.ancestorAt(lect, year)]!.comm;
  }

  private track(ref: NameRef, key: string): Track {
    const known = this.tracks.get(key);
    if (known) return known;
    const { seed, holders } = this.holders(ref);
    const track: Track = { seed, holders, stations: [] };
    const lect = this.lectOf(seed.by, seed.year);
    const looped = this.making.has(key);
    this.making.add(key);
    const form = looped ? this.opaque(key, lect, seed.year) : this.make(seed.motive, lect, seed.year, key);
    track.stations.push({ year: seed.year, lect, form, foreign: false });
    if (looped) return track;
    this.making.delete(key);
    this.tracks.set(key, track);
    holders.forEach((h, i) => {
      const until = holders[i + 1]?.from ?? Infinity;
      const line = this.spoken[h.comm]!;
      line.forEach((s, k) => {
        const year = Math.max(s.from, h.from, seed.year);
        if (year < until && year < (line[k + 1]?.from ?? Infinity)) this.pass(track, s.lect, year);
      });
    });
    return track;
  }

  /** The thing is now in the hands of people who speak otherwise. If their mothers knew the name, so do they. */
  private pass(track: Track, lect: LectId, year: number): void {
    if (this.inherited(track, lect, year)) return;
    const last = track.stations[track.stations.length - 1]!;
    const foreign = this.replay.evolve(last.form, last.lect, last.year, year);
    track.stations.push({ year, lect, form: this.fit(foreign, lect, year), foreign: true });
  }

  /** The latest form of the name that came down to a lect from its own past. */
  private inherited(track: Track, lect: LectId, year: number): Station | undefined {
    const { infos } = this.archive;
    for (let i = track.stations.length - 1; i >= 0; i--) {
      const s = track.stations[i]!;
      if (s.year > year) continue;
      for (let l = lect; l >= 0; l = infos[l]!.parent) {
        if (l === s.lect) return s;
        if (infos[l]!.born < s.year) break;
      }
    }
    return undefined;
  }

  private holders(ref: NameRef): { seed: NameSeed; holders: Holder[] } {
    const { persons, settlements, polities, communities, deities } = this.history;
    const alone = (seed: NameSeed): { seed: NameSeed; holders: Holder[] } => ({ seed, holders: [{ from: seed.year, comm: seed.by }] });
    switch (ref.t) {
      case 'person':
        return alone(persons[ref.id]!.name);
      case 'settlement':
        return { seed: settlements[ref.id]!.name, holders: settlements[ref.id]!.people };
      case 'polity':
        return { seed: polities[ref.id]!.name, holders: polities[ref.id]!.people };
      case 'people':
        return alone(communities[ref.id]!.name);
      case 'deity':
        return alone(deities[ref.id]!.name);
      case 'month': {
        const c = communities[ref.comm]!;
        const seed = c.calendar.monthNames[ref.id]!;
        const holders = [{ from: seed.year, comm: seed.by }];
        if (seed.by !== c.id) holders.push({ from: Math.max(seed.year, c.born), comm: c.id });
        return { seed, holders };
      }
      case 'landmark':
        return this.dwellers(this.planet.landmarks[ref.id]!);
      case 'small':
        return alone(ref.seed);
    }
  }

  /**
   * Who lives by a river or a mountain. Its name is given by the first who see it; whoever comes after them hears it from
   * those he finds there.
   */
  private dwellers(m: Landmark): { seed: NameSeed; holders: Holder[] } {
    const { landCells, snapshots } = this.history;
    const rng = this.rng.fork('landmark', m.id);
    const cells = this.around(m);
    const holders: Holder[] = [];
    for (const s of snapshots) {
      const count = new Map<CommId, number>();
      for (const k of cells) if (s.comm[k]! >= 0) count.set(s.comm[k]!, (count.get(s.comm[k]!) ?? 0) + 1);
      const now = holders[holders.length - 1];
      let most: CommId = -1;
      for (const [comm, n] of count) if (n > (count.get(most) ?? 0) || (n === count.get(most) && comm < most)) most = comm;
      if (most < 0 || most === now?.comm) continue;
      // Those who were there before give the name as long as some of them are left.
      if (now && (count.get(now.comm) ?? 0) > 0.2 * cells.length) continue;
      holders.push({ from: s.year, comm: most });
    }
    // Where nobody ever lived the nearest people have a name for it.
    if (holders.length === 0) holders.push({ from: 0, comm: this.nearest(m.centre, landCells, snapshots[0]!.comm) });
    const first = holders[0]!;
    // The peoples of the first year have been there for long.
    const year = first.from > 0 ? first.from : -rng.fork('since').between(50, 1300);
    first.from = year;
    return { seed: describeLandmark(m, rng.fork('motive'), first.comm, year), holders };
  }

  /** Land cells of a landmark, or on its shores, by their place among the land cells. */
  private around(m: Landmark): number[] {
    const { landCells } = this.history;
    const { adj, adjStart } = this.planet.grid;
    const place = (cell: number): number => {
      let lo = 0;
      let hi = landCells.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (landCells[mid]! < cell) lo = mid + 1;
        else hi = mid;
      }
      return landCells[lo] === cell ? lo : -1;
    };
    const own = m.cells.map(place).filter((k) => k >= 0);
    if (own.length > 0) return own;
    const shore = new Set<number>();
    for (const c of m.cells) for (let i = adjStart[c]!; i < adjStart[c + 1]!; i++) shore.add(place(adj[i]!));
    shore.delete(-1);
    return [...shore].sort((a, b) => a - b);
  }

  private nearest(cell: number, landCells: Uint32Array, comm: Int16Array): CommId {
    const { x, y, z } = this.planet.grid;
    let best = 0;
    let most = -2;
    for (let k = 0; k < landCells.length; k++) {
      if (comm[k]! < 0) continue;
      const c = landCells[k]!;
      const dot = x[c]! * x[cell]! + y[c]! * y[cell]! + z[c]! * z[cell]!;
      if (dot > most) [best, most] = [comm[k]!, dot];
    }
    return best;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Making names
  // -------------------------------------------------------------------------------------------------------------

  /** The name that speakers of a lect would make from a motive in a year. */
  private make(m: NameMotive, lect: LectId, year: number, key: string): Form {
    const typ = this.annals.grammarAt(lect, year).typ;
    const join = (...forms: Form[]): Form => {
      const parts = forms.filter((f) => f !== '');
      return parts.length === 0 ? this.opaque(key, lect, year) : fuse(this.annals.stressAt(lect, year), parts, LONGEST);
    };
    switch (m.t) {
      case 'describe':
      case 'epithet': {
        const parts = this.partsOf(m, lect, year);
        return parts.length === 0 ? this.opaque(key, lect, year) : join(...parts.map((p) => p.form));
      }
      case 'after': {
        const name = this.name(m.name, lect, year).form;
        if (!m.generic) return name;
        const kind = this.say(m.generic, lect, year)?.form ?? '';
        return typ.gen === 'GN' ? join(name, worn(kind)) : join(worn(kind), name);
      }
      case 'transfer': {
        const name = this.name(m.of, lect, year).form;
        const mod = this.say(m.mod, lect, year)?.form ?? '';
        return typ.adj === 'AN' ? join(mod, name) : join(name, mod);
      }
      case 'theophoric': {
        const god = this.name({ t: 'deity', id: m.deity }, lect, year).form;
        const word = this.say(m.concept, lect, year)?.form ?? '';
        // "God gives", "servant of God", "God is great", each as people say it there.
        const godFirst = BELONGS.has(m.concept) ? typ.gen === 'GN' : typ.order === 'SOV' || typ.order === 'SVO';
        return godFirst ? join(god, word) : join(word, god);
      }
      case 'namesake':
      case 'inherited':
        return this.name(m.of, lect, year).form;
      case 'opaque':
        return this.opaque(key, lect, year);
    }
  }

  /** The words of a descriptive name, in the order in which that language puts them. */
  private partsOf(m: NameMotive, lect: LectId, year: number): { concept: ConceptId; lexeme: LexemeId; form: Form }[] {
    let concepts = conceptsOf(m);
    // "Take land" is somebody who takes land, not a taking kind of land; heads come last, as in the tables of the dictionary.
    if (concepts.length === 2) {
      const [p, q] = concepts.map(indexOf) as [number, number];
      if (p >= 0 && q >= 0 && POS[p] === V && POS[q] === N && !HEADS.has(concepts[1]!)) concepts = [concepts[1]!, concepts[0]!];
    }
    const said = concepts.map((c) => this.say(c, lect, year)).filter((x) => x !== null);
    const distinct = said.filter((x, i) => said.findIndex((y) => y.lexeme === x.lexeme) === i);
    return inOrder(distinct, distinct.map((x) => at(x.concept)), this.annals.grammarAt(lect, year).typ);
  }

  /** The word for something, or if there is none the word for the next best thing. */
  private say(concept: ConceptId, lect: LectId, year: number): { concept: ConceptId; lexeme: LexemeId; form: Form } | null {
    const c = indexOf(concept);
    if (c < 0) return null;
    const near = [...ROADS_IN[c]!, ...ROADS_OUT[c]!].sort((a, b) => b.weight - a.weight || a.other - b.other).map((r) => r.other);
    for (const k of [c, ...near]) {
      const lexeme = this.annals.wordAt(lect, k, year);
      if (lexeme < 0) continue;
      const { form, year: born } = this.archive.words;
      return { concept: idOf(k), lexeme, form: this.replay.evolve(form[lexeme]!, lect, born[lexeme]!, year) };
    }
    return null;
  }

  /**
   * A name nobody can explain. It is a word like others that was made long before, was lost as a word, and lives on in the
   * name: so it sounds like the language, but like no word in it.
   */
  private opaque(key: string, lect: LectId, year: number): Form {
    const rng = this.rng.fork('opaque', key);
    const since = Math.max(DAWN, year - rng.between(300, 1500));
    const old = coin(rng, this.builds.at(lect, since), { syllables: rng.between(2, 4) });
    const form = this.replay.evolve(old, lect, since, year);
    if (syllableCount(form) > 1 || form.length > 3) return form;
    return coin(rng, this.builds.at(lect, year), { syllables: 2 });
  }

  /** A foreign name in the mouths of a people. */
  private fit(foreign: Form, lect: LectId, year: number): Form {
    let form = adapt(foreign, this.builds.at(lect, year));
    if (syllableCount(form) > LONGEST) form = clip(form, LONGEST);
    form = settle(form, this.annals.stressAt(lect, year));
    return form === '' ? foreign : form;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Hearing of things
  // -------------------------------------------------------------------------------------------------------------

  /** The name of a thing that belongs to others, as it came to a people: when, from whom, and how it was taken over. */
  private abroad(ref: NameRef, key: string, track: Track, lect: LectId, year: number): { year: number; donor: CommId; form: Form } {
    let { when, donor } = this.firstHeard(ref, track, lect, year);
    // Those who meet all the time do not stick to what their great-grandparents said.
    for (let c = Math.floor(year / 100); c * 100 > when; c--) {
      const y = c * 100;
      const comm = this.commAt(lect, y);
      if (!this.rng.fork('renew', key, comm, c).chance(ref.t === 'deity' ? 0.03 : 0.12)) continue;
      const { first, hops } = this.waysOf(comm, y);
      const home = this.home(track, y);
      if (home < 0 || home === comm || hops[home] !== 1) continue;
      [when, donor] = [y, first[home]!];
      break;
    }
    const l = this.replay.ancestorAt(lect, when);
    const id = `${key} ${l} ${when}`;
    let form = this.heard.get(id);
    if (form === undefined) {
      const theirs = this.lectOf(donor, when);
      // Hearsay goes from the people of the place outwards; should it ever run in a circle, the source is asked itself.
      const last = track.stations.filter((s) => s.year <= when).at(-1) ?? track.stations[0]!;
      const straight = this.depth > 60;
      this.depth++;
      const foreign = straight ? this.replay.evolve(last.form, last.lect, last.year, when) : this.name(ref, theirs, when).form;
      this.depth--;
      form = this.fit(foreign, l, when);
      this.heard.set(id, form);
    }
    return { year: when, donor, form };
  }

  /** The people that has the name in a year, or whoever took them in when they were gone; -1 if they left nobody. */
  private home(track: Track, year: number): CommId {
    const { communities } = this.history;
    let c = track.holders[Math.max(0, lastAtOrBefore(track.holders, year, (h) => h.from))]!.comm;
    for (let k = 0; k < 20; k++) {
      const { died, absorbedBy } = communities[c]!;
      if (died < 0 || died > year) return c;
      if (absorbedBy === undefined || absorbedBy < 0) return -1;
      c = absorbedBy;
    }
    return -1;
  }

  private firstHeard(ref: NameRef, track: Track, lect: LectId, year: number): { when: number; donor: CommId } {
    if (ref.t === 'deity')
      for (const c of this.cults(ref.id)) if (c.year <= year && c.from !== c.by && this.commAt(lect, c.year) === c.by) return { when: c.year, donor: c.from };
    const born = track.seed.year;
    for (let y = Math.max(0, Math.ceil(born / EPOCH_YEARS) * EPOCH_YEARS); y <= year; y += EPOCH_YEARS) {
      const home = this.home(track, y);
      const comm = this.commAt(lect, y);
      if (home < 0 || home === comm) continue;
      const { first, hops } = this.waysOf(comm, y);
      if (hops[home] === 0) continue;
      // News needs a generation from one people to the next.
      const when = Math.min(year, y + EPOCH_YEARS * (hops[home]! - 1));
      const later = this.waysOf(this.commAt(lect, when), when).first[Math.max(0, this.home(track, when))]!;
      return { when, donor: later >= 0 ? later : first[home]! };
    }
    // Nobody has told them of it yet. If they have to name it all the same, they say what is said there.
    const holder = track.holders[Math.max(0, lastAtOrBefore(track.holders, year, (h) => h.from))]!.comm;
    return { when: year, donor: holder };
  }

  /** Who brought the worship of a god to whom, in the order of time. */
  private cults(deity: number): readonly { year: number; by: CommId; from: CommId }[] {
    if (!this.missions) {
      this.missions = new Map();
      for (const e of this.history.events) {
        if (e.t !== 'cult') continue;
        const people = this.history.settlements[e.settlement]!.people;
        const by = people[Math.max(0, lastAtOrBefore(people, e.year, (p) => p.from))]!.comm;
        const list = this.missions.get(e.deity);
        if (list) list.push({ year: e.year, by, from: e.from });
        else this.missions.set(e.deity, [{ year: e.year, by, from: e.from }]);
      }
    }
    return this.missions.get(deity) ?? [];
  }
  private missions: Map<number, { year: number; by: CommId; from: CommId }[]> | null = null;

  /** From whom a people hears of all the others in an epoch: by the fewest steps, and among equals from those it knows best. */
  private waysOf(comm: CommId, year: number): Ways {
    const { contacts, communities } = this.history;
    const e = Math.max(0, Math.min(contacts.length - 1, Math.floor(year / EPOCH_YEARS)));
    return this.ways.getOrCompute(e * communities.length + comm, () => {
      const known = this.known(e);
      const first = new Int16Array(communities.length).fill(-1);
      const hops = new Uint8Array(communities.length);
      let wave: CommId[] = [comm];
      for (let n = 1; wave.length > 0; n++) {
        const next: CommId[] = [];
        for (const c of wave)
          for (const o of known[c]!) {
            if (o === comm || hops[o] !== 0) continue;
            hops[o] = n;
            first[o] = c === comm ? o : first[c]!;
            next.push(o);
          }
        wave = next;
      }
      return { first, hops };
    });
  }

  /** Whom each people meets in an epoch, those it has most to do with first. */
  private known(epoch: number): number[][] {
    let known = this.meetings[epoch];
    if (!known) {
      const ties: Map<number, number>[] = this.history.communities.map(() => new Map());
      for (const { a, b, intensity } of this.history.contacts[epoch]!.contacts) {
        ties[a]!.set(b, (ties[a]!.get(b) ?? 0) + intensity);
        ties[b]!.set(a, (ties[b]!.get(a) ?? 0) + intensity);
      }
      known = ties.map((t) => [...t].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map(([c]) => c));
      this.meetings[epoch] = known;
    }
    return known;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Understanding names
  // -------------------------------------------------------------------------------------------------------------

  /** What the words in a name mean, and whether people can still hear them: whether they would say it much the same today. */
  private meaning(m: NameMotive, lect: LectId, year: number, form: Form): NameForm['meaning'] {
    const own = m.t === 'namesake' || m.t === 'inherited' ? this.seedOf(m.of).motive : m;
    if (own !== m) return this.meaning(own, lect, year, form);
    const concepts = conceptsOf(m);
    if (concepts.length === 0) return undefined;
    const now = this.make(m, lect, year, 'today');
    return { concepts: [...concepts], transparent: similarity(bare(form), bare(now)) > 0.75 };
  }
}

/** Nouns that say what somebody or something is, so that a verb before them tells which one. */
const HEADS: ReadonlySet<ConceptId> = new Set(['person', 'man', 'woman', 'child', 'people', 'lady', 'lord', 'place', 'town', 'month']);

function conceptsOf(m: NameMotive): readonly ConceptId[] {
  switch (m.t) {
    case 'describe':
    case 'epithet':
      return m.concepts;
    case 'after':
      return m.generic ? [m.generic] : [];
    case 'transfer':
      return [m.mod];
    case 'theophoric':
      return [m.concept];
    default:
      return [];
  }
}

function keyOf(ref: NameRef): string {
  switch (ref.t) {
    case 'month':
      return `month ${ref.comm}.${ref.id}`;
    default:
      return `${ref.t} ${ref.id}`;
  }
}
