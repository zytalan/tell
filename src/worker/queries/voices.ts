/**
 * What people wrote about a war, a flood, a god, or in their own name: a few sentences out of the middle of a few texts.
 * To find them the texts of several towns have to be known, and that takes seconds. So they are looked through one town
 * after the other, those first from which most is to be expected, and what has been found stands there at once and stays.
 */
import type { HEvent, PolityId, SettlementId } from '../../history/types.ts';
import type { DocPlan, Genre } from '../../text/index.ts';
import type { World } from '../../world.ts';
import { libraryOf, quote } from './library.ts';
import { grouped, inWords, upper } from './prose.ts';
import { patient, type Steps } from './query.ts';
import { afterFire, fateOf, gaps, mound } from './remains.ts';
import { rich, type Part, type Rich, type Told, type Voice } from './rich.ts';
import { paperRef, THING } from './sheets/document.ts';
import { stories } from './stories.ts';
import { Teller } from './teller.ts';

export interface AboutWhat {
  about: Told;
  id: number;
}

/** What is asked of the texts of the time, and not of what is left of them today. */
type Spoken = Exclude<Told, 'world' | 'town' | 'document'>;
interface Asked extends AboutWhat {
  about: Spoken;
}

/** So many towns are looked through at most, and no further ones when there are voices enough. */
const TOWNS = 14;
const SHRINES = 5;
const VOICES = 4;

/** What says most about the people who wrote it. */
const TELLING: Genre[] = ['lament', 'letter-private', 'royal-inscription', 'letter-royal', 'curse', 'hymn', 'prayer', 'omen', 'treaty', 'annals', 'last-word', 'epitaph', 'letter-merchant', 'myth', 'graffito', 'law', 'dedication', 'king-list', 'boundary', 'proverb', 'recipe', 'contract', 'school', 'inventory', 'ration-list', 'receipt', 'label'];

const size = (w: World, town: SettlementId): number => Math.max(...w.chronicle.town(town).population);

/** The states that had a hand in something. */
function statesIn(e: HEvent): PolityId[] {
  switch (e.t) {
    case 'war':
      return [e.attacker, e.defender];
    case 'battle':
      return [e.winner, e.loser];
    case 'siege':
    case 'sack':
    case 'deportation':
      return [e.by];
    case 'conquest':
      return [e.by, e.from];
    case 'treaty':
      return [e.a, e.b];
    case 'marriage':
      return [...e.between];
    case 'tribute':
      return [e.from, e.to];
    case 'rebellion':
    case 'reform':
    case 'accession':
      return [e.polity];
    default:
      return [];
  }
}

/** Towns in which somebody may have written about it: first where it was, then the seats of the states that had a hand in it, then their other towns. */
function townsOf(w: World, events: readonly HEvent[]): SettlementId[] {
  const c = w.chronicle;
  const rank = new Map<SettlementId, number>();
  const add = (x: SettlementId, r: number): void => void rank.set(x, Math.min(rank.get(x) ?? r, r));
  for (const e of events) {
    const year = Math.min(e.year, w.history.options.endYear - 1);
    const here = new Set(c.placesOf(e));
    for (const x of c.townsAt(year)) if (here.has(c.town(x).cell)) add(x, 0);
    for (const s of statesIn(e)) if (s >= 0) for (const x of c.townsOf(s, year)) add(x, x === c.capitalOf(s, year) ? 1 : 2);
  }
  return [...rank].sort(([a, x], [b, y]) => x - y || size(w, b) - size(w, a) || a - b).slice(0, TOWNS).map(([x]) => x);
}

interface Search {
  head: string;
  towns: SettlementId[];
  /** So many of the first town may speak, and of every other: what happened to several is told by several. */
  each: readonly [first: number, others: number];
  is(p: DocPlan): boolean;
  /** For things that happened: the events, by which one finds the sentence that speaks of it. */
  events: ReadonlySet<number>;
}

function searchFor(w: World, { about, id }: Asked): Search {
  const h = w.history;
  const c = w.chronicle;
  if (about === 'god') {
    const d = h.deities[id]!;
    const towns = h.settlements.filter((s) => s.patron === id || s.works.some((x) => x.deity === id)).sort((a, b) => size(w, b.id) - size(w, a.id) || a.id - b.id);
    return { head: `What was said to ${d.sex === 'f' ? 'her' : 'him'}`, towns: towns.slice(0, SHRINES).map((s) => s.id), each: [2, 1], is: (p) => p.to?.t === 'deity' && p.to.id === id, events: new Set() };
  }
  if (about === 'person') {
    const p = c.person(id);
    const seats = h.polities.flatMap((s) => s.reigns.filter((r) => r.person === id).flatMap((r) => [c.capitalOf(s.id, r.from), c.capitalOf(s.id, Math.max(r.from, r.to - 1))]));
    return { head: `In ${p.sex === 'f' ? 'her' : 'his'} own name`, towns: [...new Set([...seats, ...p.roles.map((r) => r.at)])].filter((x) => x >= 0).slice(0, TOWNS), each: [VOICES, VOICES], is: (x) => x.voice?.t === 'person' && x.voice.id === id, events: new Set() };
  }
  const events = about === 'war' ? c.eventsOfWar(id) : [c.event(id)];
  const ids = new Set(events.map((e) => e.id));
  return { head: 'What was written about it', towns: townsOf(w, events), each: [2, 1], is: (p) => p.events.some((x) => ids.has(x)), events: ids };
}

/** What has been chosen, so that nothing is chosen that says the same once more. */
class Chosen {
  private readonly titles = new Set<string>();
  private readonly kinds = new Set<Genre>();

  constructor(private readonly title: (p: DocPlan) => string) {}

  private take(p: DocPlan): boolean {
    const title = this.title(p);
    if (this.titles.has(title)) return false;
    this.titles.add(title);
    this.kinds.add(p.genre);
    return true;
  }

  /** So many more out of these: of kinds that have not spoken yet, and where two letters went to the same house, both of them. */
  add(found: readonly DocPlan[], most: number): DocPlan[] {
    const own: DocPlan[] = [];
    const take = (p: DocPlan | undefined): void => {
      if (p && own.length < most && !own.includes(p) && this.take(p)) own.push(p);
    };
    const letters = found.filter((p) => p.genre === 'letter-private');
    if (letters.length > 0 && !this.kinds.has('letter-private')) for (const p of (most > 1 && this.pair(letters)) || letters.slice(0, 1)) take(p);
    const kinds = TELLING.map((g) => found.filter((p) => p.genre === g)).filter((x) => x.length > 0);
    for (const kind of kinds) if (!this.kinds.has(kind[0]!.genre)) take(kind[0]);
    for (let k = 0; own.length < most && k < 3; k++) for (const kind of kinds) take(kind[k]);
    return own.sort((a, b) => a.year - b.year || a.day - b.day || a.id - b.id);
  }

  private pair(letters: readonly DocPlan[]): DocPlan[] | undefined {
    const to = new Map<string, DocPlan[]>();
    for (const p of letters) {
      const same = to.get(JSON.stringify(p.to));
      if (!same) to.set(JSON.stringify(p.to), [p]);
      else if (this.title(same[0]!) !== this.title(p)) return [same[0]!, p];
    }
    return undefined;
  }
}

/** What the texts of a world have to say about a thing, and what became of them: all that has to be read before it can be told. */
export const voices = patient('scripts', function* (w: World, { about, id }: AboutWhat): Steps<Part[]> {
  switch (about) {
    case 'world':
      return yield* stories(w);
    case 'town':
      return yield* mound(w, id);
    case 'document':
      return yield* fateOf(w, id);
    case 'event': {
      const e = w.chronicle.event(id);
      if (e.t === 'erasure') return yield* gaps(w, e);
      const said = yield* spoken(w, { about, id });
      if (e.t !== 'sack' || !e.burned) return said;
      // The voices stay where they are while the ashes are looked through.
      const fire = afterFire(w, e);
      for (;;) {
        const { value, done } = fire.next();
        if (done) return [...said, ...value];
        yield value && { ...value, value: [...said, ...value.value] };
      }
    }
    default:
      return yield* spoken(w, { about, id });
  }
});

function* spoken(w: World, ask: Asked): Steps<Part[]> {
  const library = libraryOf(w);
  const { head, towns, each, is, events } = searchFor(w, ask);
  const chosen = new Chosen(library.title);
  const rows: Voice[] = [];
  const speak = (p: DocPlan): void => void rows.push({ says: quote(library.doc(p.id), events), ref: { ...paperRef(w, p), text: upper(paperRef(w, p).text) }, year: p.year, what: rich`${upper(THING[p.support])}, ${new Teller(w, p.year).town(p.at)}` });
  const part = (text: Rich[] = []): Part[] => (rows.length === 0 ? [] : [{ t: 'voices', head, text, rows: [...rows] }]);

  const then = new Teller(w, yearOf(w, ask));
  const found: DocPlan[] = [];
  let read = 0;
  for (const town of towns) {
    if (rows.length >= VOICES) break;
    const doing = `What was written at ${then.town(town).text} is being read.`;
    yield { value: part(), doing };
    const here = library.plansOf(town).filter((p) => p.copyOf === undefined && is(p));
    found.push(...here);
    read++;
    yield;
    for (const p of chosen.add(here, Math.min(VOICES - rows.length, each[read === 1 ? 0 : 1]))) {
      speak(p);
      yield { value: part(), doing };
    }
  }
  if (found.length === 0) return ask.about === 'war' || ask.about === 'event' ? [{ t: 'prose', head, text: [[read === 0 ? 'Nobody wrote in any town that had a part in it.' : 'No text speaks of it.']] }] : [];
  for (const p of chosen.add(found, VOICES - rows.length)) {
    speak(p);
    yield { value: part(), doing: 'One more is being read.' };
  }
  const more = found.length - rows.length;
  const rest = `${upper(more < 13 ? inWords(more) : grouped(more))} more ${more === 1 ? 'text' : 'texts'}`;
  const where = read === 1 ? 'in this town' : 'in the towns that were looked through';
  return part(more <= 0 ? [] : [[ask.about === 'god' ? `${rest} of this kind ${more === 1 ? 'was' : 'were'} written ${where}.` : ask.about === 'person' ? `${rest} ${more === 1 ? 'was' : 'were'} written in the same name.` : `${rest} ${where} ${more === 1 ? 'speaks' : 'speak'} of it.`]]);
}

/** The year in which the towns that are looked through had the names one knows them by. */
function yearOf(w: World, { about, id }: Asked): number {
  switch (about) {
    case 'god':
      return w.history.options.endYear;
    case 'person': {
      const p = w.chronicle.person(id);
      return p.died < 0 ? w.history.options.endYear : p.died;
    }
    case 'war':
      return w.chronicle.eventsOfWar(id)[0]?.year ?? 0;
    case 'event':
      return w.chronicle.event(id).year;
  }
}
