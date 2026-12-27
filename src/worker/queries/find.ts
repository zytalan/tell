/**
 * Looking things up: by any name they ever had, words by how they sounded or by what they meant, texts by their titles.
 *
 * To read all names of all centuries, the words of a hundred languages and the titles of sixty thousand texts takes more
 * than a minute. So the register is written while somebody looks: every question writes on for a few steps, is answered
 * from what is there, and says what is still missing.
 */
import type { HEvent } from '../../history/types.ts';
import type { LexemeId } from '../../tongue/index.ts';
import { plain, scholar } from '../../tongue/phon/index.ts';
import { FREQ, SIZE, idOf } from '../../tongue/tables.ts';
import type { DocPlan, Genre } from '../../text/index.ts';
import { GENRE } from '../../text/kinds.ts';
import type { World } from '../../world.ts';
import { sentence, titleOf } from './events.ts';
import { bare, libraryOf } from './library.ts';
import { dated, grouped } from './prose.ts';
import { query } from './query.ts';
import { plainText, rich, type Kind, type Ref } from './rich.ts';
import { THING } from './sheets/document.ts';
import { neighbours, sizeOf } from './sheets/landmark.ts';
import { LIVED, titleOfGod } from './sheets/people.ts';
import { whatOf } from './sheets/person.ts';
import { familyOf, sortOfState, sortOfTown, whereabouts } from './sheets/places.ts';
import { kindOf } from './sheets/state.ts';
import { gloss, Teller, wordId, wordOf } from './teller.ts';

export interface Hit {
  /** What it is called where it was found. */
  ref: Ref;
  /** One line that says what it was. */
  line: string;
  /** For what happened, and for texts: the year to look at when one opens it. */
  year?: number;
}

export type Shelf = 'words' | 'sounds' | 'texts' | 'year' | 'meanings' | Exclude<Kind, 'world' | 'law' | 'word' | 'sign' | 'document'>;

export interface FoundGroup {
  shelf: Shelf;
  head: string;
  hits: Hit[];
  /** How many there are in all. */
  all: number;
  /** For the words of one meaning: which one it is. */
  concept?: string;
}

export interface FoundModel {
  text: string;
  groups: FoundGroup[];
  /** What the register does not know yet, in words. */
  missing?: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Letters
// ---------------------------------------------------------------------------------------------------------------

/** Letters that nobody has on the keyboard, by the one that one would type instead. */
const INSTEAD: Record<string, string> = {
  ə: 'e', ɛ: 'e', æ: 'a', ɔ: 'o', ɒ: 'o', ɪ: 'i', ı: 'i', ʊ: 'u', ʏ: 'y', ŋ: 'n', ɲ: 'n', ɾ: 'r', ɹ: 'r', ɢ: 'g', ɸ: 'f', β: 'b', ʋ: 'v', ʍ: 'w', ɦ: 'h', ƛ: 'l', ł: 'l', đ: 'd', ʰ: 'h', ʷ: 'w', ʲ: 'y',
};
const SILENT = /[\u0300-\u036f\u02be\u02bf\u02bc\u0294'\u2018\u2019"\u201c\u201d*,.()]/g;

/** As one would type it in a hurry: small letters, no accents, no marks for the throat. */
export const fold = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(SILENT, '').replace(/[^\u0000-\u007f]/g, (c) => INSTEAD[c] ?? c).replace(/[\s\u2009]+/g, ' ').trim();

/** Lines of folded text, each standing for a number. */
class Drawer {
  private readonly pages: { text: string; starts: number[]; things: number[] }[] = [];
  private lines: string[] = [];
  private things: number[] = [];

  add(line: string, thing: number): void {
    this.lines.push(line);
    this.things.push(thing);
  }

  /** Whatever was added since the last time can be searched from now on. */
  close(): void {
    if (this.lines.length === 0) return;
    const starts: number[] = [];
    let at = 1;
    for (const l of this.lines) {
      starts.push(at);
      at += l.length + 1;
    }
    this.pages.push({ text: `\n${this.lines.join('\n')}\n`, starts, things: this.things });
    this.lines = [];
    this.things = [];
  }

  /** Every line with the text in it: 3 when it is the whole line, 2 at its beginning, 1 at the beginning of a word, 0 within one. */
  search(text: string, found: (thing: number, rank: number) => void): void {
    for (const p of this.pages) {
      let line = -1;
      for (let i = p.text.indexOf(text); i >= 0; i = p.text.indexOf(text, i + 1)) {
        const before = p.text.charCodeAt(i - 1);
        const rank = before === 10 ? (p.text.charCodeAt(i + text.length) === 10 ? 3 : 2) : before === 32 || before === 45 ? 1 : 0;
        // Two letters somewhere within a word say nothing.
        if (rank === 0 && text.length < 3) continue;
        let [lo, hi] = [Math.max(0, line), p.starts.length - 1];
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (p.starts[mid]! <= i) lo = mid;
          else hi = mid - 1;
        }
        line = lo;
        found(p.things[lo]!, rank);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The register
// ---------------------------------------------------------------------------------------------------------------

type Named = Exclude<Shelf, 'words' | 'sounds' | 'texts' | 'year' | 'meanings'>;
interface Entry {
  kind: Named;
  id: number;
  name: string;
  /** Of what sort a thing with several names is told by the year in which it had this one. */
  year: number;
}

/** What one would rather find than the slips of the storehouse. */
const TELLING: ReadonlySet<Genre> = new Set<Genre>(['last-word', 'lament', 'royal-inscription', 'letter-private', 'letter-royal', 'treaty', 'king-list', 'curse', 'letter-merchant', 'law', 'myth', 'omen', 'epitaph', 'hymn', 'annals', 'proverb', 'recipe', 'graffito', 'prayer', 'dedication', 'boundary']);

const EVENTS_AT_ONCE = 1500;
const PERSONS_AT_ONCE = 300;
const TITLES_AT_ONCE = 50;

class Register {
  readonly entries: Entry[] = [];
  readonly names = new Drawer();
  /** First forms of all words, by lexeme. */
  readonly roots = new Drawer();
  /** Words as they are said in the year one looks at, by number of the word in its language. */
  sounds = new Drawer();
  readonly papers: { plan: DocPlan; title: string }[] = [];
  readonly titles = new Drawer();
  /** What is being read just now, or '' when everything has been. */
  reading = 'names';
  private readonly w: World;
  private year: number | undefined;
  private readonly rest: Generator<void>;
  private saying: Generator<void> | undefined;
  private readonly known = new Set<string>();

  constructor(w: World) {
    this.w = w;
    this.rest = this.read();
  }

  /** Reads on. What is said in the year one looks at comes as soon as the names of the time are known. */
  write(year: number, steps: number): void {
    if (this.year !== year) {
      this.year = year;
      this.sounds = new Drawer();
      this.saying = this.listen(year);
    }
    for (let i = 0; i < steps; i++) {
      const first = this.reading === 'names';
      if (!first && this.saying) {
        this.reading = 'words';
        if (!this.saying.next().done) continue;
        this.saying = undefined;
      }
      if (this.rest.next().done) {
        this.reading = '';
        return;
      }
    }
  }

  private put(kind: Named, id: number, name: string, year: number): void {
    const key = `${kind} ${id} ${name}`;
    if (this.known.has(key)) return;
    this.known.add(key);
    this.names.add(fold(name), this.entries.length);
    this.entries.push({ kind, id, name, year });
  }

  private *read(): Generator<void> {
    const { w } = this;
    const h = w.history;
    const end = h.options.endYear;
    const year = Math.max(0, Math.min(end - 1, this.year!));
    const there = (y: number, born: number, died: number): boolean => y >= Math.floor(born / 100) * 100 && (died < 0 || y < died);
    /** Everybody who was there in a year. To think up the names of a people takes a moment, but only once. */
    const time = function* (this: Register, y: number): Generator<void> {
      const t = new Teller(w, y);
      const lects = w.tongues.lects.filter((l) => l.born <= y && (l.died < 0 || l.died >= y));
      for (const [i, l] of lects.entries()) {
        this.put('language', l.id, t.language(l.id).text, y);
        if (i % 16 === 15) yield;
      }
      for (const x of h.communities) if (there(y, x.born, x.died)) this.put('people', x.id, t.people(x.id).text, y);
      yield;
      for (const [i, x] of h.settlements.filter((s) => there(y, s.founded, s.abandoned)).entries()) {
        this.put('town', x.id, t.town(x.id).text, y);
        if (i % 80 === 79) yield;
      }
      for (const x of h.polities) if (there(y, x.founded, x.ended)) this.put('state', x.id, t.state(x.id).text, y);
      yield;
    }.bind(this);
    const now = new Teller(w, year);
    for (const _ of time(year)) {
      this.names.close();
      yield;
    }
    for (const s of w.scripts.scripts) this.put('script', s.id, now.script(s.id).text, year);
    for (const x of h.deities) this.put('god', x.id, now.god(x.id).text, year);
    this.names.close();
    yield;
    for (const l of w.planet.landmarks) {
      for (const c of neighbours(w, l.id, year).slice(0, 4)) this.put('landmark', l.id, now.landmark(l.id, c).text, year);
      if (l.id % 150 === 149) {
        this.names.close();
        yield;
      }
    }
    this.names.close();
    yield;
    for (let i = 0; i < h.persons.length; i++) {
      this.put('person', i, now.person(i).text, Math.max(0, h.persons[i]!.died));
      if (i % PERSONS_AT_ONCE === PERSONS_AT_ONCE - 1) {
        this.names.close();
        yield;
      }
    }
    for (let i = 0; i < h.events.length; i++) {
      const e = h.events[i]!;
      const title = plainText(titleOf(now.in(e.year), e));
      if (e.t === 'war') this.put('war', e.war, title, e.year);
      else this.put('event', i, title, e.year);
      if (i % EVENTS_AT_ONCE === EVENTS_AT_ONCE - 1) {
        this.names.close();
        yield;
      }
    }
    this.names.close();
    // The names of other centuries, the nearest first.
    this.reading = 'the names of other centuries';
    const centuries = Array.from({ length: Math.ceil(end / 100) }, (_, i) => i * 100).sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || a - b);
    for (const y of centuries) {
      for (const _ of time(y)) this.names.close();
      yield;
    }
    for (const y of [...centuries.filter((c) => c > end), end + 500, end + 1000, end + 1500]) {
      const t = new Teller(w, y);
      for (const l of w.tongues.lects) if (l.died < 0 || l.died >= y) this.put('language', l.id, t.language(l.id).text, y);
    }
    for (const y of centuries.filter((c) => c % 500 === 0)) {
      const t = new Teller(w, y);
      for (const l of w.planet.landmarks) for (const c of neighbours(w, l.id, y).slice(0, 4)) this.put('landmark', l.id, t.landmark(l.id, c).text, y);
      this.names.close();
      yield;
    }
    const { words } = w.tongues.archive;
    for (let i = 0; i < words.length; i++) {
      this.roots.add(fold(scholar(words.form[i]!)), i);
      if (i % 20000 === 19999) {
        this.roots.close();
        yield;
      }
    }
    this.roots.close();
    // Texts: first which there are, town by town, and what each of the telling ones is called; then the slips of the storehouses.
    const library = libraryOf(w);
    const slips: DocPlan[] = [];
    let n = 0;
    const title = (plan: DocPlan): boolean => {
      const text = bare(library.title(plan));
      this.titles.add(fold(text), this.papers.length);
      this.papers.push({ plan, title: text });
      return ++n % TITLES_AT_ONCE === 0;
    };
    const towns = [...h.settlements].sort((a, b) => Math.max(...b.population) - Math.max(...a.population) || a.id - b.id);
    for (const [k, s] of towns.entries()) {
      this.reading = `the texts of ${grouped(towns.length - k)} towns`;
      for (const plan of library.plansOf(s.id)) {
        if (!TELLING.has(plan.genre)) slips.push(plan);
        else if (title(plan)) {
          this.titles.close();
          yield;
        }
      }
      this.titles.close();
      yield;
    }
    for (const [k, plan] of slips.entries())
      if (title(plan)) {
        this.titles.close();
        this.reading = `${grouped(slips.length - k)} lists and receipts`;
        yield;
      }
    this.titles.close();
  }

  /** All words of all languages of a year, those of many speakers first. */
  private *listen(year: number): Generator<void> {
    const { tongues } = this.w;
    const { annals, archive } = tongues;
    const { words } = archive;
    const mine = this.sounds;
    let n = 0;
    for (const lect of spokenIn(this.w, year)) {
      const seen = new Set<LexemeId>();
      for (let c = 0; c < SIZE; c++) {
        const x = annals.wordAt(lect, c, year);
        if (x < 0 || seen.has(x)) continue;
        seen.add(x);
        const form = tongues.evolve(words.form[x]!, lect, words.year[x]!, year);
        const [exact, easy] = [fold(scholar(form)), fold(plain(form))];
        mine.add(exact, wordId(x, lect));
        if (easy !== exact) mine.add(easy, wordId(x, lect));
      }
      mine.close();
      if (++n % 3 === 0) yield;
    }
  }
}

/** Languages with speakers in a year, by how many. After the last count by how many there were then. */
function spokenIn(w: World, year: number): number[] {
  const { lects } = w.tongues;
  const s = w.chronicle.snapshotAt(Math.max(0, year));
  const heads = new Map<number, number>();
  for (let i = 0; i < s.comm.length; i++) if (s.comm[i]! >= 0) heads.set(s.comm[i]!, (heads.get(s.comm[i]!) ?? 0) + s.pop[i]!);
  return lects.filter((l) => l.born <= year && (l.died < 0 || l.died >= year)).map((l) => l.id).sort((a, b) => (heads.get(lects[b]!.comm) ?? 0) - (heads.get(lects[a]!.comm) ?? 0) || a - b);
}

const registers = new WeakMap<World, Register>();
const registerOf = (w: World): Register => {
  let r = registers.get(w);
  if (!r) registers.set(w, (r = new Register(w)));
  return r;
};

// ---------------------------------------------------------------------------------------------------------------
// One line about everything
// ---------------------------------------------------------------------------------------------------------------

const span = (from: number, to: number, end: number): string => `${dated(from)} to ${to < 0 ? end : to}`;

/** What a thing was, in one line. */
export function lineOf(t: Teller, kind: Named, id: number): string {
  const w = t.world;
  const h = w.history;
  const end = h.options.endYear;
  switch (kind) {
    case 'language': {
      const l = w.tongues.lects[id]!;
      const family = l.family === l.id ? 'with it a family begins' : `one of the family of ${t.language(l.family).text}`;
      return `${l.died < 0 ? `spoken since ${dated(l.born)}, and still` : `spoken from ${dated(l.born)} to ${l.died}`}; ${family}`;
    }
    case 'people': {
      const c = h.communities[id]!;
      const lived = c.lifeways.at(-1);
      return `${lived ? LIVED[lived.way] : 'people'}, ${span(c.born, c.died, end)}, of the family of the ${t.people(familyOf(w, id, t.within(c.born, c.died))).text}`;
    }
    case 'town': {
      const s = h.settlements[id]!;
      const where = whereabouts(t, s.cell, s.founder);
      return `${sortOfTown(w, id, where.length > 1)} ${plainText(where)}, ${span(s.founded, s.abandoned, end)}`;
    }
    case 'state': {
      const s = h.polities[id]!;
      return `${sortOfState(kindOf(s))} of the ${t.people(s.people[0]!.comm).text}, ${span(s.founded, s.ended, end)}`;
    }
    case 'person':
      return plainText(whatOf(t, h.persons[id]!));
    case 'god': {
      const d = h.deities[id]!;
      return plainText(rich`${titleOfGod(d)}, first among the ${t.people(d.origin)}`);
    }
    case 'landmark':
      return sizeOf(w, id);
    case 'script': {
      const s = w.scripts.scripts[id]!;
      return `${s.kind.at(-1)!.kind === 'proto' ? 'signs for accounts' : `${SCRIPT[s.kind.at(-1)!.kind]}`}, ${span(s.born, s.died, end)}`;
    }
    case 'war': {
      const e = h.events.find((x): x is Extract<HEvent, { t: 'war' }> => x.t === 'war' && x.war === id)!;
      return e.endYear > e.year ? `${e.year} to ${e.endYear}` : `in ${e.year}`;
    }
    case 'event': {
      const e = h.events[id]!;
      return `${e.year}. ${plainText(sentence(t.in(e.year), e))}`;
    }
  }
}

const SCRIPT: Record<string, string> = { logosyllabic: 'signs for words and syllables', syllabary: 'signs for syllables', abjad: 'letters for consonants', abugida: 'letters for consonants with marks for vowels', alphabet: 'an alphabet' };

// ---------------------------------------------------------------------------------------------------------------
// The answer
// ---------------------------------------------------------------------------------------------------------------

const HEADS: Record<Named, string> = {
  language: 'Languages', people: 'Peoples', town: 'Towns', state: 'States', person: 'Persons', god: 'Gods', landmark: 'Rivers, mountains and seas', script: 'Ways of writing', war: 'Wars', event: 'What happened',
};
const ORDER = Object.keys(HEADS) as Named[];

const FEW = 5;
const MANY = 200;

/** What makes one thing better known than another of the same name. */
function weightOf(w: World, kind: Named, id: number): number {
  const h = w.history;
  switch (kind) {
    case 'town':
      return Math.max(...h.settlements[id]!.population) / 1e5;
    case 'state':
      return ((h.polities[id]!.ended < 0 ? h.options.endYear : h.polities[id]!.ended) - h.polities[id]!.founded) / 6000;
    case 'language':
      return ((w.tongues.lects[id]!.died < 0 ? h.options.presentYear : w.tongues.lects[id]!.died) - w.tongues.lects[id]!.born) / 1e4;
    case 'people':
      return ((h.communities[id]!.died < 0 ? h.options.endYear : h.communities[id]!.died) - h.communities[id]!.born) / 1e4;
    case 'person':
      return h.persons[id]!.roles.reduce((m, r) => Math.max(m, r.role === 'ruler' ? 0.6 : 0.2), 0);
    case 'landmark':
      return w.planet.landmarks[id]!.prominence;
    case 'event':
      return h.events[id]!.weight;
    default:
      return 0;
  }
}

export interface Looking {
  text: string;
  /** The year one looks at: its names and words come first. */
  year: number;
  /** How far the register is written on before the answer. */
  steps: number;
  /** The shelf of which one wants to see everything. */
  open?: Shelf;
}

export const find = query('scripts', (w: World, { text, year, steps, open }: Looking): FoundModel => {
  const register = registerOf(w);
  register.write(year, steps);
  const t = new Teller(w, year);
  const q = fold(text);
  const groups: FoundGroup[] = [];
  const out: FoundModel = { text, groups, ...(register.reading ? { missing: register.reading } : {}) };
  if (q === '') return out;
  const shown = (shelf: Shelf, few = FEW): number => (open === shelf ? MANY : few);

  // What it meant.
  const meant: { c: number; exact: boolean }[] = [];
  for (let c = 0; c < SIZE; c++) {
    const g = fold(gloss(idOf(c))).replace(/^to /, '');
    const asked = q.replace(/^to /, '');
    if (g === asked) meant.push({ c, exact: true });
    else if (asked.length > 1 && g.startsWith(asked)) meant.push({ c, exact: false });
  }
  const living = spokenIn(w, year);
  for (const { c } of meant.filter((x) => x.exact)) {
    const { annals } = w.tongues;
    const said = living.flatMap((lect) => {
      const lexeme = annals.wordAt(lect, c, year);
      return lexeme < 0 ? [] : [{ lect, lexeme }];
    });
    if (said.length === 0) continue;
    const hits = said.slice(0, shown('words', 8)).map(({ lect, lexeme }): Hit => ({ ref: t.word(lexeme, lect, t.spoken(lect), false, c), line: t.language(lect).text }));
    groups.push({ shelf: 'words', head: `Words for \u201c${gloss(idOf(c))}\u201d in ${dated(year)}`, hits, all: said.length, concept: idOf(c) });
  }
  // Meanings that begin so, for whoever has not finished typing.
  const more = meant.filter((x) => !x.exact).sort((a, b) => FREQ[b.c]! - FREQ[a.c]! || a.c - b.c);
  if (more.length > 0) groups.push({ shelf: 'meanings', head: 'Words that mean', all: more.length, hits: more.slice(0, shown('meanings', 8)).map(({ c }) => ({ ref: { to: 'word', id: -1, text: gloss(idOf(c)) }, line: '' })) });

  // What it is called: of all names of a thing the one that fits best.
  const best = new Map<string, { e: Entry; rank: number }>();
  register.names.search(q, (i, rank) => {
    const e = register.entries[i]!;
    const key = `${e.kind} ${e.id}`;
    const had = best.get(key);
    if (!had || rank > had.rank || (rank === had.rank && Math.abs(e.year - year) < Math.abs(had.e.year - year))) best.set(key, { e, rank });
  });
  const by = new Map<Named, { e: Entry; rank: number }[]>();
  for (const x of best.values()) by.set(x.e.kind, [...(by.get(x.e.kind) ?? []), x]);
  for (const kind of ORDER) {
    const all = by.get(kind);
    if (!all) continue;
    const sorted = all.map((x) => ({ ...x, weight: x.rank + weightOf(w, kind, x.e.id) * 0.9 })).sort((a, b) => b.weight - a.weight || a.e.year - b.e.year || a.e.id - b.e.id);
    const hits = sorted.slice(0, shown(kind)).map(({ e }): Hit => {
      const line = lineOf(t, kind, e.id);
      const now = kind === 'town' || kind === 'people' || kind === 'state' || kind === 'language' ? t[kind](e.id).text : e.name;
      const then = kind === 'event' ? { year: w.history.events[e.id]!.year } : kind === 'war' ? { year: e.year } : {};
      return { ...then, ref: { to: kind, id: e.id, text: e.name }, line: fold(now) === fold(e.name) ? line : `${now} in ${dated(year)}; ${line}` };
    });
    groups.push({ shelf: kind, head: HEADS[kind], hits, all: all.length });
  }

  // When it happened. Not every year has its event; then those of the years around it.
  if (/^\d{1,4}$/.test(q)) {
    const within = (years: number): HEvent[] => w.history.events.filter((e) => Math.abs(e.year - Number(q)) <= years);
    const exact = within(0);
    const happened = (exact.length > 0 ? exact : within(12)).sort((a, b) => b.weight - a.weight || a.id - b.id);
    if (happened.length > 0)
      groups.push({ shelf: 'year', head: `${exact.length > 0 ? 'In' : 'About'} ${q}`, all: happened.length, hits: happened.slice(0, shown('year', 8)).map((e) => ({ year: e.year, ref: t.event(e.id, plainText(titleOf(t.in(e.year), e))), line: plainText(sentence(t.in(e.year), e)) })) });
  }

  // How it sounds, in the languages of the year or in the oldest form of a word.
  const { words } = w.tongues.archive;
  const heard = new Map<number, { rank: number; year?: number }>();
  register.sounds.search(q, (id, rank) => rank > (heard.get(id)?.rank ?? -1) && heard.set(id, { rank }));
  register.roots.search(q, (x, rank) => {
    const id = wordId(x, words.lect[x]!);
    if (rank > 1 && !heard.has(id)) heard.set(id, { rank: rank - 0.5, year: words.year[x]! });
  });
  if (heard.size > 0) {
    const often = (id: number): number => FREQ[words.concept[wordOf(id).lexeme]!]!;
    const sorted = [...heard].sort(([a, x], [b, y]) => y.rank - x.rank || often(b) - often(a) || a - b);
    const hits = sorted.slice(0, shown('sounds')).map(([id, x]): Hit => {
      const { lexeme, lect } = wordOf(id);
      const ref = t.word(lexeme, lect, x.year ?? t.spoken(lect));
      return { ref, line: `${ref.means}, in ${t.language(lect).text}${x.year === undefined ? '' : ` in ${dated(x.year)}`}` };
    });
    groups.push({ shelf: 'sounds', head: 'Words that sound so', hits, all: heard.size });
  }

  const papers: { i: number; rank: number }[] = [];
  register.titles.search(q, (i, rank) => papers.at(-1)?.i !== i && papers.push({ i, rank }));
  if (papers.length > 0) {
    const far = (i: number): number => Math.abs(register.papers[i]!.plan.year - year);
    papers.sort((a, b) => b.rank - a.rank || far(a.i) - far(b.i) || a.i - b.i);
    const hits = papers.slice(0, shown('texts')).map(({ i }): Hit => {
      const { plan, title } = register.papers[i]!;
      return { year: plan.year, ref: { to: 'document', id: plan.id, text: title }, line: `${GENRE[plan.genre][0]}, ${THING[plan.support]}, ${plan.year}, ${t.in(plan.year).town(plan.at).text}` };
    });
    groups.push({ shelf: 'texts', head: 'Texts', hits, all: papers.length });
  }

  return out;
});
