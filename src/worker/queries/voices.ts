/**
 * What people wrote about a war, a flood, a god, or in their own name: a few sentences out of the middle of a few texts.
 * To find them the texts of several towns have to be known, so these questions go to the second worker.
 */
import type { HEvent, PolityId, SettlementId } from '../../history/types.ts';
import type { Doc, DocPlan, Genre } from '../../text/index.ts';
import type { World } from '../../world.ts';
import { libraryOf, linked } from './library.ts';
import { grouped, inWords, upper } from './prose.ts';
import { query } from './query.ts';
import { glue, rich, type Part, type Rich, type Voice } from './rich.ts';
import { paperRef, THING } from './sheets/document.ts';
import { Teller } from './teller.ts';

export interface AboutWhat {
  about: 'event' | 'war' | 'god' | 'person';
  id: number;
}

/** So many towns are looked through at most, and no further ones when so many texts of several kinds have been found. */
const TOWNS = 14;
const SHRINES = 5;
const ENOUGH = 24;
const VOICES = 4;
const SENTENCES = 5;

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
  is(p: DocPlan): boolean;
  /** For things that happened: the events, by which one finds the sentence that speaks of it. */
  events: ReadonlySet<number>;
}

function searchFor(w: World, { about, id }: AboutWhat): Search {
  const h = w.history;
  const c = w.chronicle;
  if (about === 'god') {
    const d = h.deities[id]!;
    const towns = h.settlements.filter((s) => s.patron === id || s.works.some((x) => x.deity === id)).sort((a, b) => size(w, b.id) - size(w, a.id) || a.id - b.id);
    return { head: `What was said to ${d.sex === 'f' ? 'her' : 'him'}`, towns: towns.slice(0, SHRINES).map((s) => s.id), is: (p) => p.to?.t === 'deity' && p.to.id === id, events: new Set() };
  }
  if (about === 'person') {
    const p = c.person(id);
    const seats = h.polities.flatMap((s) => s.reigns.filter((r) => r.person === id).flatMap((r) => [c.capitalOf(s.id, r.from), c.capitalOf(s.id, Math.max(r.from, r.to - 1))]));
    return { head: `In ${p.sex === 'f' ? 'her' : 'his'} own name`, towns: [...new Set([...seats, ...p.roles.map((r) => r.at)])].filter((x) => x >= 0).slice(0, TOWNS), is: (x) => x.voice?.t === 'person' && x.voice.id === id, events: new Set() };
  }
  const events = about === 'war' ? c.eventsOfWar(id) : [c.event(id)];
  const ids = new Set(events.map((e) => e.id));
  return { head: 'What was written about it', towns: townsOf(w, events), is: (p) => p.events.some((x) => ids.has(x)), events: ids };
}

/** Different kinds of text, and where two letters went to the same house, both of them. */
function choose(found: readonly DocPlan[], title: (p: DocPlan) => string): DocPlan[] {
  const kinds = TELLING.map((g) => found.filter((p) => p.genre === g)).filter((x) => x.length > 0);
  const out: DocPlan[] = [];
  const seen = new Set<string>();
  const take = (p: DocPlan | undefined): void => {
    if (!p || out.length >= VOICES || seen.has(title(p))) return;
    seen.add(title(p));
    out.push(p);
  };
  const letters = kinds.find((k) => k[0]!.genre === 'letter-private');
  if (letters) {
    const to = new Map<string, DocPlan[]>();
    for (const p of letters) to.set(JSON.stringify(p.to), [...(to.get(JSON.stringify(p.to)) ?? []), p]);
    const pair = [...to.values()].map((ps) => ps.filter((p, i) => ps.findIndex((q) => title(q) === title(p)) === i)).find((ps) => ps.length > 1);
    (pair ?? letters.slice(0, 1)).slice(0, 2).forEach(take);
  }
  for (let k = 0; out.length < VOICES && k < 3; k++) for (const kind of kinds) if (kind !== letters || k > 0) take(kind.find((p) => !out.includes(p) && !seen.has(title(p))));
  return out.sort((a, b) => a.year - b.year || a.day - b.day || a.id - b.id);
}

/** Some sentences on end: from the first that speaks of the thing, or from the first behind the address. */
function quote(doc: Doc, events: ReadonlySet<number>): Rich {
  const said = doc.english;
  const spoken = doc.claims.filter((c) => c.event !== undefined && events.has(c.event)).map((c) => c.utt);
  let at = spoken.length > 0 ? Math.min(...spoken) : said.findIndex((s) => !s.endsWith(','));
  if (at < 0 || at >= said.length) at = 0;
  const out: string[] = [];
  let i = at;
  for (; i < said.length && out.length < SENTENCES; i++) if (!out.includes(said[i]!)) out.push(said[i]!);
  // Too short to say anything: then what stands before it belongs to it.
  while (out.length < 3 && at > 0) out.unshift(said[--at]!);
  return glue('\u201c', ...linked(out.join(' ').replace(/,$/, '')), i < said.length ? '\u00a0\u2026\u201d' : '\u201d');
}

export const voices = query('scripts', (w: World, ask: AboutWhat): Part[] => {
  const library = libraryOf(w);
  const { head, towns, is, events } = searchFor(w, ask);
  const found: DocPlan[] = [];
  let read = 0;
  for (const town of towns) {
    if (found.length >= ENOUGH && new Set(found.map((p) => p.genre)).size >= VOICES) break;
    read++;
    for (const p of library.plansOf(town)) if (p.copyOf === undefined && is(p)) found.push(p);
  }
  if (found.length === 0) return ask.about === 'war' || ask.about === 'event' ? [{ t: 'prose', head, text: [['No text speaks of it.']] }] : [];
  const chosen = choose(found, library.title);
  const rows = chosen.map((p): Voice => ({ says: quote(library.doc(p.id), events), ref: { ...paperRef(w, p), text: upper(paperRef(w, p).text) }, year: p.year, what: rich`${upper(THING[p.support])}, ${new Teller(w, p.year).town(p.at)}` }));
  const more = found.length - rows.length;
  const rest = `${upper(more < 13 ? inWords(more) : grouped(more))} more ${more === 1 ? 'text' : 'texts'}`;
  const where = read === 1 ? 'in this town' : 'in the towns that were looked through';
  const text: Rich[] = more <= 0 ? [] : [[ask.about === 'god' ? `${rest} of this kind ${more === 1 ? 'was' : 'were'} written ${where}.` : ask.about === 'person' ? `${rest} ${more === 1 ? 'was' : 'were'} written in the same name.` : `${rest} ${where} ${more === 1 ? 'speaks' : 'speak'} of it.`]];
  return [{ t: 'voices', head, text, rows }];
});
