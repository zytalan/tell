/** One word: how it came about, every change it went through, what it meant, and who else has it. */
import { DERIVATIONS } from '../../../tongue/concepts/index.ts';
import { glossOf, type LectId, type LexemeId } from '../../../tongue/index.ts';
import { parting } from '../../../tongue/lects.ts';
import { ipa, scholar } from '../../../tongue/phon/index.ts';
import { FORGET, LOAN, SENSE, STRIDE, kindOf } from '../../../tongue/store.ts';
import type { World } from '../../../world.ts';
import { grow, sources, type Row, type Strand } from '../descent.ts';
import { lettersOf, still } from '../letters.ts';
import { count, dated, inWords, upper } from '../prose.ts';
import { breadth, glue, listed, rich, type Part, type PathRow, type PathStrand, type Place, type Reflex, type Rich, type SheetModel } from '../rich.ts';
import { wordId, wordOf, type Teller } from '../teller.ts';
import { told } from './language.ts';
import { lawAt } from './law.ts';
import { countryOf } from './people.ts';
import { placeOf } from './places.ts';

/** Sounds beside each other in the drawing. */
const BROADEST = 17;

const PATTERN: ReadonlyMap<string, string> = new Map(DERIVATIONS.map((d) => [d.id, d.gloss]));

/** Whether an address leads to a word: it has to have come about in the language or in one of its forebears, before its end. */
export function hasWord(w: World, id: number): boolean {
  const { lexeme, lect } = wordOf(id);
  const { words, infos } = w.tongues.archive;
  const l = infos[lect];
  if (!l || lexeme >= words.length || (l.died >= 0 && words.year[lexeme]! > l.died)) return false;
  for (let a = lect; a >= 0; a = infos[a]!.parent) if (words.lect[lexeme] === a) return true;
  return false;
}

/** The last year in which a language said the word, for whatever it was. */
function lastUse(w: World, lexeme: LexemeId, lect: LectId): number {
  const { annals, archive, presentYear } = w.tongues;
  const { infos, words, logs } = archive;
  const end = infos[lect]!.died < 0 ? presentYear : infos[lect]!.died;
  if (annals.meaningsAt(lexeme, lect, end).length > 0) return end;
  const years: number[] = [];
  let until = end;
  for (let a = lect; a >= 0; a = infos[a]!.parent) {
    const log = logs[a]!;
    for (let i = 0; i < log.length && log[i]! <= until; i += STRIDE) {
      const kind = kindOf(log[i + 1]!);
      if ((kind === SENSE && log[i + 4] === lexeme) || kind === FORGET) years.push(log[i]!);
    }
    if (words.lect[lexeme] === a) break;
    until = infos[a]!.born;
  }
  for (const y of [...new Set(years)].sort((a, b) => b - a)) if (y - 1 >= words.year[lexeme]! && annals.meaningsAt(lexeme, lect, y - 1).length > 0) return y - 1;
  return end;
}

export function wordSheet(t: Teller, id: number): SheetModel {
  const w = t.world;
  const { lexeme, lect } = wordOf(id);
  const { tongues } = w;
  const { archive, lexicon, annals, presentYear } = tongues;
  const { words, infos } = archive;
  const l = infos[lect]!;
  const over = lastUse(w, lexeme, lect);
  const end = l.died < 0 ? presentYear : l.died;
  const when = Math.max(words.year[lexeme]!, l.born, Math.min(t.year, over));
  const now = t.word(lexeme, lect, when, true);
  // Words made of words that were made of words: as much of it as a page can hold.
  const strands = [2, 1, 0].map((parts) => grow(w, lexeme, lect, over, { parts })).find((s, i) => i === 2 || breadth(s) <= BROADEST)!;

  const senses = annals.meaningsAt(lexeme, lect, when);
  const meant = senses.length > 0 ? senses : [words.concept[lexeme]!];
  const kin = relatives(t, lexeme, lect, when);
  const parts: Part[] = [path(t, strands, over, end)];
  if (kin) parts.push(kin);
  const travels = wanderings(t, lexeme);
  if (travels) parts.push(travels.part);
  const made = offspring(t, lexeme, lect, when);
  if (made) parts.push(made);

  const comm = l.comm;
  const { endYear } = w.history.options;
  const place = placeOf(w, countryOf(w, comm, Math.min(when, endYear - 1)), 2400);
  return {
    kind: 'word', id, title: now.text, said: ipa(now.say!), means: listed(meant.slice(0, 4).map(glossOf), '').join('').replace(/ {2}/g, ', '), say: now.say!,
    opening: opening(t, lexeme, lect, when, strands, meant), parts,
    ...(place ? { place: { ...place, ...(travels ? { ways: travels.ways } : {}) } } : {}), outline: comm, life: [Math.max(0, words.year[lexeme]!), Math.min(over, presentYear)],
  };
}

const quoted = (c: number): string => `“${glossOf(c)}”`;

/** What it is, where it comes from, and how far it has come. */
function opening(t: Teller, lexeme: LexemeId, lect: LectId, when: number, strands: Strand[], meant: number[]): Rich[] {
  const { archive } = t.world.tongues;
  const main = strands.at(-1)!;
  const first = main.rows[0]!;
  /** Changes of sound after a point of its way. */
  const after = (row: Row): number => main.rows.slice(main.rows.indexOf(row)).filter((r) => r.kind === 'law' && r.year <= when).length;
  const loans = main.rows.filter((r) => r.kind === 'loan');
  const lead = rich`In ${t.language(lect)} it was the word for ${listed(meant.slice(0, 4).map(quoted))} in ${when}.`;
  let from: Rich;
  let laws = after(first);
  if (loans.length > 0) {
    const last = loans.at(-1)!;
    const heard = main.rows[main.rows.indexOf(last) - 1]!;
    laws = after(last);
    from = rich`${last.lexeme === lexeme && last.lect === lect ? 'It was' : 'Its forebears had it'} borrowed in ${dated(last.year)} from the ${t.people(archive.infos[heard.lect]!.comm)}, who said ${t.word(heard.lexeme, heard.lect, last.year, false)}`;
    if (loans.length > 1) from = rich`${from}, and they had it from others`;
    if (first.kind === 'root') from = rich`${from}; the oldest form that can be reached is ${t.word(first.lexeme, first.lect, first.year, false)}, in ${t.language(first.lect)}`;
  } else if (first.kind === 'root') from = rich`It has been there since before history begins, when it was ${t.word(first.lexeme, first.lect, first.year, false)}`;
  else if (first.kind === 'coined') from = rich`It was made up in ${dated(first.year)}, as a sound that seemed to fit`;
  else if (first.kind === 'named') from = rich`It goes back to a name`;
  else {
    const made = main.rows.findLast((r) => r.kind === 'made')!;
    laws = after(made);
    from = rich`${made.lexeme === lexeme ? 'It was made' : 'It goes back to a word made'} in ${dated(made.year)} ${howMade(t, made.lexeme)}`;
  }
  const since = laws === 0 ? '' : ` ${upper(inWords(laws))} ${laws === 1 ? 'change' : 'changes'} of sound ${laws === 1 ? 'has' : 'have'} gone over it since.`;
  return [lead, glue(from, '.', since)];
}

/** "from x “bed” and y “place”" */
function howMade(t: Teller, lexeme: LexemeId): Rich {
  const { archive, lexicon } = t.world.tongues;
  const { words } = archive;
  const [year, lect] = [words.year[lexeme]!, words.lect[lexeme]!];
  const cite = (x: LexemeId): Rich => rich`${t.word(x, lect, year, false)} “${glossOf(lexicon.meaning(x, lect, year))}”`;
  const o = words.origin(lexeme);
  switch (o.t) {
    case 'derived':
      return o.by === -1 ? rich`from ${cite(o.base)}, without any change` : rich`from ${cite(o.base)}, with an addition that means “${PATTERN.get(o.pattern) ?? 'belonging to it'}”`;
    case 'compound':
      return rich`from ${listed(o.parts.map(cite))}`;
    case 'calque':
      return rich`from ${listed(o.parts.map(cite))}, after the model of the ${t.people(archive.infos[o.from]!.comm)}`;
    case 'redup':
      return rich`by saying ${cite(o.base)} twice`;
    case 'grammaticalised':
      return rich`from ${cite(o.of)}, worn down in a new service`;
    case 'remade':
      return o.why === 'clipping' ? rich`by cutting ${cite(o.of)} short` : rich`from ${cite(o.of)}, which had become too short`;
    default:
      return ['anew'];
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Its way through time
// ---------------------------------------------------------------------------------------------------------------

function path(t: Teller, strands: Strand[], over: number, end: number): Part {
  const { archive, lexicon } = t.world.tongues;
  const drawn: PathStrand[] = strands.map((s, k) => {
    const main = k === strands.length - 1;
    const rows: PathRow[] = [];
    // What the word means at each point, to say what it no longer means.
    s.rows.forEach((r, i) => {
      const last = i === s.rows.length - 1;
      const row = {
        year: r.year, letters: r.letters, word: scholar(r.form), say: r.form,
        full: i === 0 || (last && !(main && r.year < over)) || r.kind === 'lect' || r.kind === 'heard' || r.kind === 'loan' || r.kind === 'made',
      };
      const means = (): string => `“${glossOf(lexicon.meaning(r.lexeme, r.lect, r.year))}”`;
      switch (r.kind) {
        case 'root':
          rows.push({ ...row, border: t.language(r.lect), text: [means()], more: [`${means()}, the oldest form that can be reached`] });
          break;
        case 'coined':
          rows.push({ ...row, border: t.language(r.lect), text: rich`${means()}, a sound that seemed to fit` });
          break;
        case 'named':
          rows.push({ ...row, border: t.language(r.lect), text: rich`${means()}, from a name` });
          break;
        case 'part': {
          if (main && i === 0) {
            rows.push({ ...row, border: t.language(r.lect), text: rich`${means()}, and older than that` });
            break;
          }
          const pattern = [...strands].flatMap((x) => x.rows).map((x) => archive.words.origin(x.lexeme)).find((o) => o.t === 'derived' && o.by === r.lexeme);
          rows.push({ ...row, text: [pattern?.t === 'derived' ? `“${PATTERN.get(pattern.pattern) ?? 'belonging to it'}”` : means()] });
          break;
        }
        case 'law': {
          const law = archive.laws[r.law!]!;
          const own = lawAt(t.world, r.lect, r.year, r.law!);
          rows.push({ ...row, ...(own !== undefined ? { law: own } : {}), text: [law.name], more: [told(law.gloss)] });
          break;
        }
        case 'lect':
          rows.push({ ...row, border: t.language(r.lect), text: ['inherited it'], more: ['inherited it from its mother'] });
          break;
        case 'heard':
          rows.push({ ...row, text: ['as the lenders said it'] });
          break;
        case 'loan':
          rows.push({ ...row, border: t.language(r.lect), text: [`borrowed it${lexicon.meaning(r.lexeme, r.lect, r.year) === lexicon.meaning(s.rows[i - 1]!.lexeme, s.rows[i - 1]!.lect, r.year) ? '' : ` for ${means()}`}`] });
          break;
        case 'made':
          rows.push({ ...row, text: rich`${means()}, made ${howMade(t, r.lexeme)}` });
          break;
        case 'sense':
          rows.push({ ...row, text: rich`comes to mean “${glossOf(r.concept!)}”` });
          break;
        case 'yields':
          rows.push({ ...row, text: rich`“${glossOf(r.concept!)}” is now ${t.word(r.other!, r.lect, r.year, false)}` });
          break;
      }
    });
    if (main) {
      const r: Row = s.rows.at(-1)!;
      const gone = over < end;
      if (r.year < over) rows.push({ year: over, letters: still(r.form), word: scholar(r.form), say: r.form, full: true, text: [gone ? 'the last to say it' : over === t.world.tongues.presentYear ? 'as it is still said' : 'as the last speakers said it'] });
    }
    return { rows, joins: s.joins };
  });
  return { t: 'path', head: 'Its way through time', strands: drawn, text: [['Every sound is a thread. Where it changes it is written in colour, where it was lost the thread ends in a bar; the strongest thread is the vowel that bears the stress.']] };
}

// ---------------------------------------------------------------------------------------------------------------
// The same word elsewhere
// ---------------------------------------------------------------------------------------------------------------

function relatives(t: Teller, lexeme: LexemeId, lect: LectId, when: number): Part | undefined {
  const w = t.world;
  const { archive, lexicon } = w.tongues;
  const { words, infos } = archive;
  const source = lexicon.etymon(lexeme);
  const old = lettersOf(words.form[source]!);
  // One entry for each word of each language, under its commonest meaning.
  const found = new Map<number, { lexeme: LexemeId; lect: LectId; concept: number }>();
  for (const r of lexicon.relatives(lexeme, when)) if (!found.has(wordId(r.lexeme, r.lect))) found.set(wordId(r.lexeme, r.lect), { lexeme: r.lexeme, lect: r.lect, concept: lexicon.meaning(r.lexeme, r.lect, when) });
  if (!found.has(wordId(lexeme, lect))) found.set(wordId(lexeme, lect), { lexeme, lect, concept: lexicon.meaning(lexeme, lect, when) });
  if (found.size < 2) return undefined;
  const concept = lexicon.meaning(lexeme, lect, when);
  const near = (x: LectId): number => (x === lect ? Infinity : infos[x]!.family === infos[lect]!.family ? parting(infos, lect, x) : -Infinity);
  const all = [...found.values()].map((x) => ({ ...x, own: x.lexeme === lexeme && x.lect === lect, loan: borrowed(w, x.lexeme, lexeme) }));
  all.sort((a, b) => Number(b.own) - Number(a.own) || Number(a.loan) - Number(b.loan) || near(b.lect) - near(a.lect) || a.lect - b.lect || a.lexeme - b.lexeme);
  // Words made from it with something added belong here only if the word itself is one of them.
  const simple = grow(w, lexeme, lect, when, { sounds: true }).length === 1;
  const paths = all.map((x) => ({ ...x, strands: grow(w, x.lexeme, x.lect, when, { sounds: true }) })).filter((x) => x.own || (x.strands.length === 1) === simple || x.concept === concept);
  if (paths.length < 2) return undefined;
  const rows: Reflex[] = paths.slice(0, 40).map((x) => {
    const { strands } = x;
    const letters = strands.at(-1)!.rows.at(-1)!.letters;
    const cells = Array.from({ length: old.length + 2 }, () => '');
    let at = 0;
    const from = sources(strands).map((s) => (s && s.lexeme === source ? s.at : -1));
    const lastKnown = from.findLastIndex((i) => i >= 0);
    letters.forEach((s, i) => {
      if (from[i]! >= 0) at = from[i]! + 1;
      else if (i > lastKnown && letters.length - lastKnown > 2) at = old.length + 1;
      cells[at] += (s.stress ? 'ˈ' : '') + s.ipa;
    });
    return {
      language: t.language(x.lect), word: t.word(x.lexeme, x.lect, when, true, x.concept), cells,
      ...(x.concept === concept ? {} : { means: glossOf(x.concept) }), how: x.own ? 'own' : x.loan ? 'borrowed' : 'inherited',
    };
  });
  const text: Rich[] = [];
  const rest = all.length - rows.length;
  if (rest > 0) text.push([`${upper(count(rest, 'more word'))} in these languages ${rest === 1 ? 'goes' : 'go'} back to it, with something added.`]);
  return { t: 'reflexes', head: `The same word elsewhere in ${when}`, from: t.word(source, words.lect[source]!, words.year[source]!, true), letters: old.map((x) => (x.stress ? 'ˈ' : '') + x.ipa), rows, show: 12, text };
}

/** Whether one word came to its language by borrowing where the other did not go the same way. */
function borrowed(w: World, a: LexemeId, b: LexemeId): boolean {
  const { root, kind, a: from } = w.tongues.archive.words;
  const loans = (x: LexemeId): LexemeId[] => {
    const out: LexemeId[] = [];
    for (let r = root[x]!; kind[r] === LOAN; r = root[from[r]!]!) out.push(r);
    return out;
  };
  const same = new Set(loans(b));
  return loans(a).some((x) => !same.has(x));
}

/** Every time the word went from one people to another. */
function wanderings(t: Teller, lexeme: LexemeId): { part: Part; ways: NonNullable<Place['ways']> } | undefined {
  const w = t.world;
  const { archive, lexicon } = w.tongues;
  const { words, infos } = archive;
  const source = lexicon.etymon(lexeme);
  const loans = lexicon.descendants(source).filter((x) => words.kind[x] === LOAN).sort((a, b) => words.year[a]! - words.year[b]! || a - b);
  if (loans.length === 0) return undefined;
  const middle = new Map<string, Place['at'] | undefined>();
  const at = (lect: LectId, year: number): Place['at'] | undefined => {
    const key = `${lect} ${Math.floor(year / 200)}`;
    if (!middle.has(key)) middle.set(key, placeOf(w, countryOf(w, infos[lect]!.comm, Math.min(Math.max(year, 0), w.history.options.endYear - 1)))?.at);
    return middle.get(key);
  };
  const ways: NonNullable<Place['ways']> = [];
  const rows = loans.map((x) => {
    const [year, from, to] = [words.year[x]!, words.b[x]!, words.lect[x]!];
    const [a, b] = [at(from, year), at(to, year)];
    if (a && b && ways.length < 60) ways.push({ from: a, to: b });
    return { left: dated(year), text: rich`from ${t.language(from)} to ${t.language(to)}: ${t.word(x, to, year, false)} “${glossOf(words.concept[x]!)}”` };
  });
  return { part: { t: 'list', head: 'How it travelled', show: 6, rows }, ways };
}

// ---------------------------------------------------------------------------------------------------------------
// Words made from it
// ---------------------------------------------------------------------------------------------------------------

/** For every word the words of which it is a part. */
const uses = new WeakMap<World, Map<LexemeId, LexemeId[]>>();
export function madeFrom(w: World, lexeme: LexemeId): LexemeId[] {
  let all = uses.get(w);
  if (!all) {
    uses.set(w, (all = new Map()));
    const { words } = w.tongues.archive;
    for (let i = 0; i < words.length; i++) {
      const o = words.origin(i);
      const parts = o.t === 'derived' || o.t === 'redup' ? [o.base] : o.t === 'compound' || o.t === 'calque' ? o.parts : [];
      for (const p of new Set(parts)) {
        const list = all.get(p);
        if (list) list.push(i);
        else all.set(p, [i]);
      }
    }
  }
  return all.get(lexeme) ?? [];
}

function offspring(t: Teller, lexeme: LexemeId, lect: LectId, when: number): Part | undefined {
  const { annals, archive } = t.world.tongues;
  const { words } = archive;
  const line = new Set<LectId>();
  for (let a = lect; a >= 0; a = archive.infos[a]!.parent) line.add(a);
  const alive = madeFrom(t.world, lexeme).filter((x) => line.has(words.lect[x]!) && words.year[x]! <= when && annals.meaningsAt(x, lect, when).length > 0);
  if (alive.length === 0) return undefined;
  return { t: 'list', head: 'What was made from it', show: 6, rows: alive.sort((a, b) => words.year[a]! - words.year[b]!).map((x) => ({ left: dated(words.year[x]!), text: rich`${t.word(x, lect, when, false)} “${glossOf(annals.meaningsAt(x, lect, when)[0]!)}”, ${howMade(t, x)}` })) };
}
