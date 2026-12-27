/** One law of sounds in one language: what it did to which words, whose mouths it came from, and who took it over from there. */
import { glossOf, type LectId, type LexemeId } from '../../../tongue/index.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import { SOUND, STRIDE, kindOf } from '../../../tongue/store.ts';
import { FREQ, SIZE } from '../../../tongue/tables.ts';
import type { Form } from '../../../tongue/types.ts';
import type { World } from '../../../world.ts';
import { count, dated, grouped, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Part, type Place, type Ref, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { told } from './language.ts';
import { countryOf } from './people.ts';
import { placeOf } from './places.ts';

/** A law as a language went through it: the same one is another event in the neighbour that took it over. */
export interface Turn {
  id: number;
  lect: LectId;
  year: number;
  /** Its number in the archive. */
  law: number;
  /** The neighbour it came from, or -1. */
  from: LectId | -1;
}

/** An address has the language in it, and which of its laws. */
const LAWS = 4096;
const turns = new WeakMap<World, Map<LectId, Turn[]>>();

/** The laws of a language since it was one of its own, in the order of time. */
export function turnsOf(w: World, lect: LectId): readonly Turn[] {
  let all = turns.get(w);
  if (!all) turns.set(w, (all = new Map()));
  let own = all.get(lect);
  if (!own) {
    all.set(lect, (own = []));
    const log = w.tongues.archive.logs[lect]!;
    for (let o = 0; o < log.length; o += STRIDE) if (kindOf(log[o + 1]!) === SOUND) own.push({ id: lect * LAWS + own.length, lect, year: log[o]!, law: log[o + 2]!, from: log[o + 3]! });
  }
  return own;
}

export const turnOf = (w: World, id: number): Turn | undefined => (Math.floor(id / LAWS) < w.tongues.archive.infos.length ? turnsOf(w, Math.floor(id / LAWS))[id % LAWS] : undefined);

/** The address of a law that a word or a list has come by. */
export const lawAt = (w: World, lect: LectId, year: number, law: number): number | undefined => turnsOf(w, lect).find((x) => x.year === year && x.law === law)?.id;

export const hasLaw = (w: World, id: number): boolean => turnOf(w, id) !== undefined;

/** Called after what it did. */
export const lawRef = (w: World, x: Turn, text = w.tongues.archive.laws[x.law]!.name): Ref => ({ to: 'law', id: x.id, text, year: Math.max(0, x.year) });

export interface Went {
  lexeme: LexemeId;
  concept: number;
  before: Form;
  after: Form;
}

/** The words of a language, as it was in a year, that a law had changed; `lect` may be a daughter of the one that went through it. */
export function through(w: World, x: Turn, lect = x.lect, year = x.year): { went: Went[]; words: number; alike: Went[][] } {
  const { archive, annals, replay } = w.tongues;
  const { words } = archive;
  const seen = new Set<LexemeId>();
  const went: Went[] = [];
  const all: Went[] = [];
  for (let c = 0; c < SIZE; c++) {
    const lexeme = annals.wordAt(lect, c, year);
    if (lexeme < 0 || seen.has(lexeme)) continue;
    seen.add(lexeme);
    const born = words.year[lexeme]!;
    if (born >= x.year) continue;
    const concept = annals.meaningsAt(lexeme, lect, year)[0] ?? c;
    let before = replay.evolve(words.form[lexeme]!, lect, born, x.year - 1);
    let done: Went | undefined;
    // Several laws may have fallen into one year.
    for (const s of replay.steps(before, lect, x.year - 1, x.year)) {
      if (s.law === x.law) done = { lexeme, concept, before, after: s.form };
      else if (done) done.after = s.form;
      before = s.form;
    }
    if (done) went.push(done);
    all.push(done ?? { lexeme, concept, before, after: before });
  }
  // Words that had been two and were one from then on.
  const by = new Map<Form, Went[]>();
  for (const a of all) {
    const same = by.get(a.after);
    if (same) same.push(a);
    else by.set(a.after, [a]);
  }
  const alike = [...by.values()].filter((g) => new Set(g.map((a) => a.before)).size > 1 && g.some((a) => went.includes(a)));
  const often = (a: Went, b: Went): number => FREQ[b.concept]! - FREQ[a.concept]! || a.lexeme - b.lexeme;
  return { went: went.sort(often), words: seen.size, alike: alike.map((g) => g.sort(often)).sort((a, b) => FREQ[b[1]!.concept]! - FREQ[a[1]!.concept]!) };
}

const quoted = (c: number): string => `\u201c${glossOf(c)}\u201d`;

export function lawSheet(reader: Teller, id: number): SheetModel {
  const w = reader.world;
  const { archive, presentYear } = w.tongues;
  const { infos } = archive;
  const x = turnOf(w, id)!;
  const { lect, year, from } = x;
  const { name, gloss } = archive.laws[x.law]!;
  const t = reader.in(Math.max(0, year));
  const { went, words, alike } = through(w, x);

  const opening: Rich[] = [[told(gloss)]];
  const whose = from >= 0 ? rich`It came to ${t.language(lect)} in ${dated(year)}, from its neighbour ${t.language(from)}` : rich`It began in ${t.language(lect)}, in ${dated(year)}`;
  opening.push(rich`${whose}. Of the ${grouped(words)} words it had, ${went.length === 0 ? 'none was touched by it' : `${inWords(went.length)} ${went.length === 1 ? 'was' : 'were'} no longer said as before`}.`);

  const parts: Part[] = [];
  if (went.length > 0) {
    const shown = went.slice(0, 14);
    parts.push({
      t: 'table', head: 'What it did to the words', columns: [['before'], ['after']],
      rows: shown.map((a) => ({ label: glossOf(a.concept), cells: [[{ cite: scholar(a.before) }], [t.word(a.lexeme, lect, year, false, a.concept)]] })),
      ...(went.length > shown.length ? { note: [`These are the commonest of them; ${inWords(went.length - shown.length)} more went the same way.`] } : {}),
    });
  }
  if (alike.length > 0) parts.push(together(t, x, alike));

  // Where it went from here, as far as anybody has heard.
  const takers = infos.flatMap((l) => turnsOf(w, l.id).filter((y) => y.law === x.law && y.from === lect && y.year >= year)).sort((a, b) => a.year - b.year || a.lect - b.lect);
  const origin = from >= 0 ? turnsOf(w, from).findLast((y) => y.law === x.law && y.year <= year) : undefined;
  if (origin || takers.length > 0)
    parts.push({
      t: 'list', head: 'From mouth to mouth', show: 8,
      note: [takers.length === 0 ? 'Here it came to a stop: nobody took it over.' : `${upper(count(takers.length, 'neighbour'))} took it over from there.`],
      rows: [...(origin ? [origin] : []), ...takers].map((y) => ({ left: dated(y.year), text: rich`${lawRef(w, y, y === origin ? 'the same' : 'it reached')}${y === origin ? ' in' : ''} ${t.language(y.lect)}` })),
    });

  parts.push({ t: 'prose', head: 'What is left of it', text: left(t, x) });

  const own = turnsOf(w, lect);
  const at = own.indexOf(x);
  const [before, after] = [own[at - 1], own[at + 1]];
  const daughters = infos.filter((l) => l.parent === lect && l.born >= year);
  const line: Rich[] = [];
  if (before) line.push(rich`Before it, in ${dated(before.year)}: ${lawRef(w, before)}.`);
  if (after) line.push(rich`After it, in ${dated(after.year)}: ${lawRef(w, after)}.`);
  if (daughters.length > 0) line.push(rich`${upper(count(daughters.length, 'language'))} grew out of this one later and had it from ${daughters.length === 1 ? 'its' : 'their'} mother: ${listed([...daughters.slice(0, 4).map((l) => t.language(l.id)), ...(daughters.length > 4 ? [`${inWords(daughters.length - 4)} more`] : [])])}.`);
  if (line.length > 0) parts.push({ t: 'prose', head: 'Before and after', text: line });

  const where = (l: LectId): Place['at'] | undefined => placeOf(w, countryOf(w, infos[l]!.comm, Math.min(Math.max(year, 0), w.history.options.endYear - 1)))?.at;
  const place = placeOf(w, countryOf(w, infos[lect]!.comm, Math.min(Math.max(year, 0), w.history.options.endYear - 1)), 2400);
  const here = where(lect);
  const ways: NonNullable<Place['ways']> = [];
  if (here) {
    const there = from >= 0 ? where(from) : undefined;
    if (there) ways.push({ from: there, to: here });
    for (const y of takers.slice(0, 20)) {
      const to = where(y.lect);
      if (to) ways.push({ from: here, to });
    }
  }
  return { kind: 'law', id, title: name, opening, parts, ...(place ? { place: { ...place, ...(ways.length > 0 ? { ways } : {}) } } : {}), outline: infos[lect]!.comm, life: [Math.max(0, year), Math.min(presentYear, Math.max(0, year))] };
}

/** Pairs of words that nobody could tell apart from then on, and what people did about it. */
function together(t: Teller, x: Turn, alike: Went[][]): Part {
  const w = t.world;
  const { annals, archive } = w.tongues;
  const l = archive.infos[x.lect]!;
  const later = Math.min(x.year + 300, l.died < 0 ? w.tongues.presentYear : l.died);
  const rows = alike.slice(0, 12).map((g) => {
    const [a, b] = [g[0]!, g[1]!];
    // One of the two had to go, or people lived with it.
    const other = [b, a].map((y) => ({ y, now: annals.wordAt(x.lect, y.concept, later) })).find(({ y, now }) => now >= 0 && now !== y.lexeme);
    const since = other ? rich`; by ${later} people said ${t.word(other.now, x.lect, later, false, other.y.concept)} for ${quoted(other.y.concept)}` : '';
    const was = (y: Went): Rich => rich`${{ ...t.word(y.lexeme, x.lect, x.year, false, y.concept), text: scholar(y.before) }} ${quoted(y.concept)}`;
    return { left: scholar(a.after), text: glue(listed([a, b].map(was)), since) };
  });
  return { t: 'list', head: 'Words that it made alike', show: 6, note: [`${upper(count(alike.length, 'pair'))} of words could no longer be told apart by ear. At the left what they had become, beside it what they had been.`], rows };
}

/** Whether the last speaker of the world still bears its mark. */
function left(t: Teller, x: Turn): Rich[] {
  const w = t.world;
  const { archive, presentYear, replay } = w.tongues;
  const last = archive.infos.find((l) => l.died < 0);
  if (!last) return [['Nobody speaks any more.']];
  const line = replay.line(last.id);
  const here = line.years.findIndex((y, i) => y === x.year && line.laws[i] === x.law && line.lects[i] === x.lect);
  if (here < 0) return [rich`Nothing that is still said has gone through it here: ${t.language(last.id)}, the last language, comes from elsewhere.`];
  const { went } = through(w, x, last.id, presentYear);
  if (went.length === 0) return [rich`${t.language(last.id)}, the last language, comes out of this one, but none of the words it went over is still said.`];
  const shown = went.slice(0, 5).map((a) => glue(t.word(a.lexeme, last.id, presentYear, false, a.concept), ` ${quoted(a.concept)}`));
  return [rich`${t.language(last.id)}, the last language, comes out of this one. ${upper(count(went.length, 'word'))} that ${went.length === 1 ? 'is' : 'are'} still said in ${presentYear} went through it: ${listed(shown)}.`];
}
