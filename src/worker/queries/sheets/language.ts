/** A language: whose it was, what it came from, how it sounded and changed, what it took and gave, and how it ended. */
import { SNAPSHOT_YEARS } from '../../../history/types.ts';
import { lectsOf, parting } from '../../../tongue/lects.ts';
import type { LectId, LexemeId } from '../../../tongue/index.ts';
import { ipaOf, segment } from '../../../tongue/phon/index.ts';
import { LOAN, SOUND, STRIDE, kindOf, type LectInfo } from '../../../tongue/store.ts';
import { at, CORE_INDEX, counts, FREQ, SIZE } from '../../../tongue/tables.ts';
import type { StressRule } from '../../../tongue/types.ts';
import type { World } from '../../../world.ts';
import { change } from '../letters.ts';
import { count, dated, grouped, heads, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Beside, type Letter, type LawRow, type Line, type Part, type Ref, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { commonest, countryOf, HOW, LIVED, middleCell, NEAR, numbers } from './people.ts';
import { lawAt } from './law.ts';
import { landmarkBy, placeOf } from './places.ts';

/** The last year in which a language had speakers. */
const lastYear = (w: World, l: LectInfo): number => (l.died < 0 ? w.tongues.presentYear : l.died);

export function languageSheet(t: Teller, id: LectId): SheetModel {
  const w = t.world;
  const { archive, presentYear } = w.tongues;
  const h = w.history;
  const l = archive.infos[id]!;
  const when = t.spoken(id);
  const end = lastYear(w, l);
  const daughters = archive.infos.filter((x) => x.parent === id);

  const people = h.communities[l.comm]!;
  // A people that has just come about is not yet on the picture of its year.
  const seen = [0, 1, 2, 3].map((k) => Math.max(people.born, Math.min(when, h.options.endYear - 1)) + k * SNAPSHOT_YEARS).find((y) => countryOf(w, l.comm, y).length > 0) ?? people.born;
  const cells = countryOf(w, l.comm, seen);
  const way = people.lifeways.findLast((x) => x.from <= seen)?.way ?? people.lifeways[0]!.way;
  const beside = cells.length > 0 ? landmarkBy(w, middleCell(w, cells)) : undefined;
  const crowd = numbers(w, l.comm, Math.max(l.born, 0), Math.min(end, h.options.endYear));
  const most = Math.max(0, ...crowd.values);
  const height = crowd.from + crowd.values.indexOf(most) * SNAPSHOT_YEARS;

  const who = rich`The ${t.people(l.comm)}, ${LIVED[way]} of ${commonest(w, cells)}${beside ? rich` about ${NEAR[beside.kind] ?? ''}${t.landmark(beside.id, l.comm)}` : ''},`;
  const since = l.parent < 0 ? 'before history begins' : String(l.born);
  const spoke = l.died < 0 ? ` have spoken it since ${since} and speak it still` : l.parent < 0 ? ` spoke it when history begins and until ${end}` : ` spoke it from ${since} to ${end}`;
  const opening: Rich[] = [glue(who, spoke, most > 0 ? `; in ${height}, when they were most, there were ${heads(most)} of them.` : '.')];
  opening.push(descent(t, l, daughters));

  const parts: Part[] = [family(t, l)];
  parts.push(sounds(t, id, when));
  parts.push({ t: 'later', head: 'How a sentence is said', ask: { query: 'grammar', args: { lect: id, year: when } } });
  const laws = lawsOf(t, l);
  if (laws) parts.push(laws);
  parts.push(oneToTen(t, l, when));
  parts.push(...trade(t, l, when));
  parts.push(basics(t, id, when));
  if (l.died < 0) parts.push({ t: 'later', head: 'What is said and no longer understood', ask: { query: 'relics', args: {} } });
  parts.push({ t: 'prose', head: l.died < 0 ? 'What became of it' : 'How it ended', text: ending(t, l, daughters) });

  const place = placeOf(w, cells, 2400);
  const own = t.language(id);
  return {
    kind: 'language', id, title: `The ${own.text.replace(/^Late(r|st) /, (x) => x.toLowerCase())} language`, said: t.ipa(t.form({ t: 'people', id: l.comm }, l.comm, Math.min(h.options.endYear - 1, when))),
    opening, parts, ...(place ? { place } : {}), outline: l.comm, life: [Math.max(0, l.born), Math.min(end, presentYear)],
  };
}

/** Where it came from and what came out of it. */
function descent(t: Teller, l: LectInfo, daughters: LectInfo[]): Rich {
  const { infos } = t.world.tongues.archive;
  let first: Rich;
  if (l.parent < 0) {
    const founders = infos.filter((x) => x.parent < 0).length;
    first = rich`It is one of the ${inWords(founders)} with which history begins`;
  } else if (l.substrate) {
    const from = t.world.history.communities[l.comm]!.speech.find((s) => s.from === l.born);
    first = rich`They took it over from the ${t.people(infos[l.parent]!.comm)}${from?.cause && HOW[from.cause] ? `, ${HOW[from.cause]}` : ''}; before that they had spoken ${t.language(l.substrate.lect)}`;
  } else first = rich`It grew out of ${t.language(l.parent)} when the two peoples had parted`;
  if (daughters.length === 0) return glue(first, '.');
  const named = daughters.slice(0, 5).map((d) => t.language(d.id));
  return daughters.length <= 5 ? rich`${first}. Out of it grew ${listed(named)}.` : rich`${first}. Out of it grew ${inWords(daughters.length)} others, ${listed(named.slice(0, 3))} among them.`;
}

// ---------------------------------------------------------------------------------------------------------------
// The family as lines
// ---------------------------------------------------------------------------------------------------------------

const KIN = 13;

/** Its forebears, its sisters and its daughters; of a large family only the nearest. */
function family(t: Teller, l: LectInfo): Part {
  const w = t.world;
  const { infos } = w.tongues.archive;
  const line: LectInfo[] = [];
  for (let x: LectInfo | undefined = l; x; x = infos[x.parent]) line.unshift(x);
  const chosen = new Set(line.map((x) => x.id));
  const near = [...infos.filter((x) => x.parent === l.id), ...infos.filter((x) => x.parent === l.parent && l.parent >= 0 && x !== l).sort((a, b) => Math.abs(a.born - l.born) - Math.abs(b.born - l.born) || a.id - b.id)];
  for (const x of near) if (chosen.size < KIN) chosen.add(x.id);
  // From the top down the later branches come first: then no line has to cross another.
  const rows: Line[] = [];
  const put = (x: LectInfo, up: number): void => {
    const row = rows.length;
    const ended = x.died < 0 ? 'spoken' : infos.some((y) => y.comm === x.comm && y.substrate?.lect === x.id) ? 'given-up' : 'silent';
    rows.push({ ref: t.language(x.id), from: x.born, to: lastYear(w, x), up, role: x === l ? 'own' : line.includes(x) ? 'line' : 'kin', end: ended });
    for (const d of infos.filter((y) => y.parent === x.id && chosen.has(y.id)).sort((a, b) => b.born - a.born || b.id - a.id)) put(d, row);
  };
  put(line[0]!, -1);
  const all = infos.filter((x) => x.family === l.family).length;
  const text: Rich[] = all === 1 ? [['It has no relatives that anybody knows of.']] : all > rows.length ? [[`These are the nearest of ${inWords(all)} languages of one family.`]] : [];
  return { t: 'lines', head: 'Its family', from: Math.min(...rows.map((r) => r.from)), to: Math.max(...rows.map((r) => r.to)), rows, text };
}

// ---------------------------------------------------------------------------------------------------------------
// Sounds
// ---------------------------------------------------------------------------------------------------------------

const PLACES: [string, string[]][] = [
  ['lips', ['bilabial', 'labiodental', 'labiovelar']],
  ['teeth', ['dental', 'alveolar', 'retroflex']],
  ['palate', ['postalveolar', 'palatal', 'alveolopalatal']],
  ['velum', ['velar']],
  ['throat', ['uvular', 'pharyngeal', 'glottal', 'epiglottal']],
];
const MANNERS: [string, string[]][] = [
  ['stops', ['stop']],
  ['affricates', ['affricate']],
  ['fricatives', ['fricative']],
  ['nasals', ['nasal']],
  ['others', []],
];
const STRESS: Record<StressRule['t'], string> = {
  none: 'No syllable is said more strongly than the others.',
  initial: 'The first syllable of a word is said most strongly.',
  final: 'The last syllable of a word is said most strongly.',
  penult: 'The last syllable but one is said most strongly.',
  antepenult: 'The last syllable but two is said most strongly.',
  weight: 'A heavy syllable near the end of the word is said most strongly.',
  free: 'Which syllable is said most strongly has to be learnt with every word.',
};

function sounds(t: Teller, id: LectId, year: number): Part {
  const { inventory, stress } = t.world.tongues.state(id, year);
  const { consonants, vowels, tones } = inventory;
  // A consonant cannot be heard alone: it is said with the most open vowel there is.
  const open = [...vowels].sort((a, b) => heightOf(a) - heightOf(b) || a - b)[0];
  const letter = (code: number): Letter => ({ ipa: ipaOf(code), say: String.fromCharCode(code) + (segment(code).kind === 'C' && open !== undefined ? String.fromCharCode(open) : '') });
  const named = new Set(MANNERS.flatMap(([, m]) => m));
  const rows = MANNERS.map(([name, manners]) => ({
    name,
    cells: PLACES.map(([, places]) =>
      consonants
        .filter((code) => {
          const s = segment(code);
          return s.kind === 'C' && places.includes(s.place) && (manners.length > 0 ? manners.includes(s.manner) : !named.has(s.manner));
        })
        .map(letter),
    ),
  })).filter((r) => r.cells.some((x) => x.length > 0));
  const drawn = vowels.flatMap((code) => {
    const s = segment(code);
    return s.kind === 'V' ? [{ ...letter(code), height: s.height, back: s.back, round: s.round }] : [];
  });
  const text: Rich[] = [[STRESS[stress.t] + (tones.length > 1 ? ` ${upper(inWords(tones.length))} tones tell words apart.` : '')]];
  return { t: 'sounds', head: `Its sounds in ${year}`, places: PLACES.map(([p]) => p), rows, vowels: drawn, text };
}

function heightOf(code: number): number {
  const s = segment(code);
  return s.kind === 'V' ? s.height + (s.long ? 0.1 : 0) + (s.nasal ? 0.2 : 0) : 99;
}

// ---------------------------------------------------------------------------------------------------------------
// Sound laws
// ---------------------------------------------------------------------------------------------------------------

/** Meanings whose words may serve as examples: the basic ones and the commonest of the others. */
const TELLING: readonly number[] = (() => {
  const chosen = new Set<number>(CORE_INDEX);
  for (const c of Array.from({ length: SIZE }, (_, i) => i).sort((a, b) => FREQ[b]! - FREQ[a]!)) if (chosen.size < 330) chosen.add(c);
  return [...chosen];
})();

/** The laws of its whole line of descent. Its own come last; those before belong to its forebears. */
function lawsOf(t: Teller, l: LectInfo): Part | undefined {
  const { tongues } = t.world;
  const { archive, annals, replay } = tongues;
  const end = lastYear(t.world, l);
  const { years, laws, lects } = replay.line(l.id);
  if (years.length === 0) return undefined;

  // Every word that went through a law, and what it was before and after.
  const seen = new Map<string, { lexeme: LexemeId; concept: number; before: string; after: string }[]>();
  const done = new Set<LexemeId>();
  for (const year of [end, l.born, archive.infos[l.family]!.born])
    for (const concept of TELLING) {
      const lexeme = annals.wordAt(l.id, concept, year);
      if (lexeme < 0 || done.has(lexeme)) continue;
      done.add(lexeme);
      let before = archive.words.form[lexeme]!;
      for (const s of replay.steps(before, l.id, archive.words.year[lexeme]!, end)) {
        const key = `${s.year} ${s.law}`;
        const list = seen.get(key) ?? [];
        list.push({ lexeme, concept, before, after: s.form });
        seen.set(key, list);
        before = s.form;
      }
    }

  // A word serves once, if others can take its place: short ones first, for in them the change is easy to see.
  const used = new Set<LexemeId>();
  const groups = new Map<LectId, LawRow[]>();
  for (let i = 0; i < years.length; i++) {
    const law = archive.laws[laws[i]!]!;
    const went = seen.get(`${years[i]} ${laws[i]}`) ?? [];
    const best = went.sort((a, b) => Number(used.has(a.lexeme)) - Number(used.has(b.lexeme)) || Math.max(4, a.before.length) - Math.max(4, b.before.length) || FREQ[b.concept]! - FREQ[a.concept]!)[0];
    if (best) used.add(best.lexeme);
    const from = lender(archive.logs[lects[i]!]!, years[i]!, laws[i]!);
    const own = lawAt(t.world, lects[i]!, years[i]!, laws[i]!);
    const row: LawRow = {
      year: years[i]!, name: law.name, gloss: told(law.gloss), ...(own !== undefined ? { law: own } : {}),
      ...(from >= 0 ? { from: t.language(from) } : {}),
      ...(best ? { example: { ...change(best.before, best.after), ref: t.word(best.lexeme, lects[i]!, years[i]!, false) } } : {}),
      ...(went.length > 1 ? { others: true as const } : {}),
    };
    const list = groups.get(lects[i]!);
    if (list) list.push(row);
    else groups.set(lects[i]!, [row]);
  }
  const { infos } = archive;
  return {
    t: 'laws', head: 'How its sounds changed',
    groups: [...groups].map(([lect, rows]) => {
      const next = [...groups.keys()].find((x) => infos[x]!.parent === lect);
      return { as: t.language(lect), from: infos[lect]!.born, to: next === undefined ? end : infos[next]!.born, rows };
    }),
  };
}

/** A sentence may begin with a sound, and a sound has no capital. */
export function told(gloss: string): string {
  const first = /^[^\s,]+/.exec(gloss)?.[0] ?? '';
  const sound = first.length === 1 || (first.length < 4 && !/^(at|in|if|on|an|as|the|all|two|to|by|any)$/.test(first));
  return `${sound ? gloss : upper(gloss)}${gloss.endsWith('.') ? '' : '.'}`;
}

/** The neighbour a law was taken over from, or -1. */
function lender(log: ArrayLike<number>, year: number, law: number): LectId | -1 {
  for (let o = 0; o < log.length && log[o]! <= year; o += STRIDE) if (log[o] === year && kindOf(log[o + 1]!) === SOUND && log[o + 2] === law) return log[o + 3]!;
  return -1;
}

// ---------------------------------------------------------------------------------------------------------------
// Numbers, beside those of its relatives
// ---------------------------------------------------------------------------------------------------------------

const COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** The words of a number: its own, or five and what is missing where people count by fives. */
function numeral(w: World, lect: LectId, n: number, year: number): number[] {
  const { annals } = w.tongues;
  const { base, sums } = annals.grammarAt(lect, year).typ;
  const concept = at(COUNT[n - 1]!);
  if (counts(concept, base) && annals.wordAt(lect, concept, year) >= 0) return [concept];
  if (n <= 5) return [];
  const five = at('five');
  if (n === 10) return [at('two'), five];
  return sums === 'small-first' ? [at(COUNT[n - 6]!), five] : [five, at(COUNT[n - 6]!)];
}

function oneToTen(t: Teller, l: LectInfo, year: number): Part {
  const w = t.world;
  const { archive, annals, lexicon } = w.tongues;
  const { infos, words } = archive;
  const living = infos.filter((x) => x.family === l.family && x !== l && x.born <= year && (x.died < 0 || x.died >= year)).map((x) => ({ id: x.id, since: parting(infos, l.id, x.id) })).sort((a, b) => b.since - a.since || a.id - b.id);
  // The nearest, the most distant, and one from between them.
  const kin = living.length <= 3 ? living : [living[0]!, living[Math.floor((living.length - 1) / 2)]!, living.at(-1)!];
  const columns: { lect: LectId; year: number; ref: Ref; note: string }[] = [
    { lect: l.id, year, ref: t.language(l.id), note: `in ${year}` },
    ...kin.map((k) => ({ lect: k.id, year, ref: t.language(k.id), note: `parted ${dated(k.since)}` })),
  ];
  // Where nobody is left to compare with, the language is laid beside itself as it once was.
  const old = infos[l.family]!.born;
  if (kin.length < 2 && year - old > 900) columns.push({ lect: l.id, year: old, ref: t.language(l.family), note: `in ${dated(old)}` });
  const rows = COUNT.map((_, i) => {
    const model = numeral(w, l.id, i + 1, year);
    const roots = new Set(model.map((c) => lexicon.etymon(annals.wordAt(l.id, c, year))));
    return {
      left: String(i + 1),
      cells: columns.map((k): Beside | null => {
        const said = numeral(w, k.lect, i + 1, k.year);
        if (said.length === 0) return null;
        const lexemes = said.map((c) => annals.wordAt(k.lect, c, k.year));
        return { refs: lexemes.map((x, n) => t.word(x, w.tongues.replay.ancestorAt(k.lect, k.year), k.year, true, said[n]!)), kin: lexemes.some((x) => roots.has(lexicon.etymon(x))), loan: lexemes.some((x) => words.kind[words.root[x]!] === LOAN) };
      }),
    };
  });
  const text: Rich[] = [];
  const paler = rows.some((r) => r.cells.some((c) => c && !c.kin));
  if (paler) text.push(['Paler words are of another origin.']);
  return { t: 'compare', head: kin.length > 0 ? 'One to ten, beside its relatives' : 'One to ten', columns: columns.map(({ ref, note }) => ({ ref, note })), rows, text };
}

// ---------------------------------------------------------------------------------------------------------------
// Words taken and given
// ---------------------------------------------------------------------------------------------------------------

interface Trade {
  lect: LectId;
  words: { lexeme: LexemeId; concept: number; year: number }[];
}

/** Sorted by the number of words that went one way. */
const byBulk = (m: Map<LectId, Trade['words']>): Trade[] => [...m].map(([lect, words]) => ({ lect, words })).sort((a, b) => b.words.length - a.words.length || a.lect - b.lect);

function trade(t: Teller, l: LectInfo, year: number): Part[] {
  const w = t.world;
  const { archive, annals } = w.tongues;
  const { words, infos } = archive;
  const out: Part[] = [];

  // What it had taken from others, itself or before it was a language of its own.
  const taken = new Map<LectId, Trade['words']>();
  const seen = new Set<LexemeId>();
  let total = 0;
  for (let c = 0; c < SIZE; c++) {
    const lexeme = annals.wordAt(l.id, c, year);
    if (lexeme < 0 || seen.has(lexeme)) continue;
    seen.add(lexeme);
    total++;
    const root = words.root[lexeme]!;
    if (words.kind[root] !== LOAN) continue;
    const from = words.b[root]!;
    const list = taken.get(from) ?? [];
    list.push({ lexeme, concept: annals.meaningsAt(lexeme, l.id, year)[0] ?? c, year: words.year[root]! });
    taken.set(from, list);
  }
  const sum = [...taken.values()].reduce((n, x) => n + x.length, 0);
  if (sum > 0) {
    const lenders = byBulk(taken);
    out.push({
      t: 'list', head: 'What it borrowed', show: 5, note: [`Of its ${grouped(total)} words in ${year}, ${share(sum, total)} had come from another language.`],
      rows: lenders.map((x) => ({
        left: String(x.words.length),
        text: rich`from ${t.language(x.lect)} ${span(x.words)}: ${listed(best(x.words, 4).map((y) => glue(t.word(y.lexeme, l.id, year, false, y.concept), ` “${gloss(t, y, l.id, year)}”`)))}`,
      })),
    });

  }

  // What others took from it.
  const given = new Map<LectId, Trade['words']>();
  for (let i = 0; i < words.length; i++)
    if (words.kind[i] === LOAN && words.b[i] === l.id) {
      const to = words.lect[i]!;
      const list = given.get(to) ?? [];
      list.push({ lexeme: i, concept: words.concept[i]!, year: words.year[i]! });
      given.set(to, list);
    }
  if (given.size > 0)
    out.push({
      t: 'list', head: 'What others took from it', show: 5,
      rows: byBulk(given).map((x) => ({
        left: String(x.words.length),
        text: rich`to ${t.language(x.lect)} ${span(x.words)}: ${listed(best(x.words, 4).map((y) => glue(t.word(y.lexeme, x.lect, Math.min(y.year + 1, lastYear(w, infos[x.lect]!)), false, y.concept), ` “${gloss(t, y, x.lect, y.year)}”`)))}`,
      })),
    });
  return out;
}

const gloss = (t: Teller, y: Trade['words'][number], lect: LectId, year: number): string => t.word(y.lexeme, lect, year, false, y.concept).means!;

const span = (words: Trade['words']): string => {
  const years = words.map((x) => x.year);
  const [a, b] = [Math.min(...years), Math.max(...years)];
  return a === b ? `in ${dated(a)}` : `between ${dated(a)} and ${b}`;
};

/** The words one would use most, no two for the same thing. */
function best(words: Trade['words'], n: number): Trade['words'] {
  const sorted = [...words].sort((a, b) => FREQ[b.concept]! - FREQ[a.concept]! || a.lexeme - b.lexeme);
  return sorted.filter((x, i) => sorted.findIndex((y) => y.concept === x.concept) === i).slice(0, n);
}

/** "one in five", as one would say it. */
function share(n: number, all: number): string {
  if (n * 2 >= all) return 'more than half';
  const k = Math.round(all / n);
  return k <= 12 ? `one in ${inWords(k)}` : count(n, 'word');
}

// ---------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------

const BASIC = ['water', 'fire', 'sun', 'moon', 'star', 'stone', 'earth', 'tree', 'bird', 'fish', 'dog', 'mother', 'father', 'man', 'woman', 'house', 'hand', 'eye', 'heart', 'name', 'night', 'day', 'eat', 'drink', 'see', 'come', 'die', 'good', 'big', 'new'];

function basics(t: Teller, lect: LectId, year: number): Part {
  const { annals } = t.world.tongues;
  const words: Ref[] = [];
  for (const id of BASIC) {
    const concept = at(id);
    const lexeme = annals.wordAt(lect, concept, year);
    if (lexeme >= 0) words.push(t.word(lexeme, lect, year, true, concept));
  }
  let n = 0;
  for (let c = 0; c < SIZE; c++) if (annals.wordAt(lect, c, year) >= 0) n++;
  return { t: 'glossary', head: `Its words in ${year}`, words, all: { lect, year, count: n } };
}

// ---------------------------------------------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------------------------------------------

/** Words of the last language of the world that went through each of the others, by borrowing, on their way there. */
const relics = new WeakMap<World, Map<LectId, { lexeme: LexemeId; concept: number }[]>>();
export function relicsOf(w: World, lect: LectId): { lexeme: LexemeId; concept: number }[] {
  let all = relics.get(w);
  if (!all) {
    relics.set(w, (all = new Map()));
    const { archive, annals, presentYear, lexicon } = w.tongues;
    const { words } = archive;
    const last = archive.infos.find((x) => x.died < 0)!.id;
    const seen = new Set<LexemeId>();
    for (let c = 0; c < SIZE; c++) {
      const lexeme = annals.wordAt(last, c, presentYear);
      if (lexeme < 0 || seen.has(lexeme)) continue;
      seen.add(lexeme);
      const concept = lexicon.meaning(lexeme, last, presentYear);
      for (let x = words.root[lexeme]!; words.kind[x] === LOAN; x = words.root[words.a[x]!]!) {
        const list = all.get(words.b[x]!) ?? [];
        list.push({ lexeme, concept });
        all.set(words.b[x]!, list);
      }
    }
  }
  return all.get(lect) ?? [];
}

function ending(t: Teller, l: LectInfo, daughters: LectInfo[]): Rich[] {
  const w = t.world;
  const h = w.history;
  const { archive, presentYear } = w.tongues;
  const people = h.communities[l.comm]!;
  const out: Rich[] = [];
  if (l.died < 0) return [[`Of all the languages of this world it is the only one still spoken in ${presentYear}.`]];
  const next = archive.infos.find((x) => x.comm === l.comm && x.substrate?.lect === l.id);
  const { spoken } = lectsOf(h, presentYear);
  if (next) {
    const cause = people.speech.find((s) => s.from === next.born)?.cause;
    out.push(rich`After ${l.died} the ${t.people(l.comm)} spoke to their children in the language of the ${t.people(archive.infos[next.parent]!.comm)}${cause && HOW[cause] ? `, ${HOW[cause]}` : ''}, and it was forgotten.`);
  } else if (people.died >= 0) {
    out.push(people.absorbedBy !== undefined ? rich`It was gone by ${people.died}, when the last of the ${t.people(l.comm)} had become ${t.people(people.absorbedBy)}.` : rich`It died with the last of the ${t.people(l.comm)}, before ${people.died}.`);
  } else {
    const left = spoken.filter((x) => {
      const last = archive.infos[x.at(-1)!.lect]!;
      return last.died < 0 || last.died > l.died;
    }).length;
    out.push(rich`The last who spoke it died in ${l.died}. ${left === 1 ? 'One language outlived it.' : `${upper(inWords(left))} languages outlived it.`}`);
  }
  const alive = daughters.filter((d) => lastYear(w, d) > l.died).map((d) => t.language(d.id));
  if (alive.length > 0) out.push(rich`${alive.length === 1 ? 'Its daughter' : 'Its daughters'} ${listed(alive.slice(0, 4))}${alive.length > 4 ? ` and ${inWords(alive.length - 4)} more` : ''} went on.`);
  const left = relicsOf(w, l.id);
  const last = archive.infos.find((x) => x.died < 0)!;
  if (left.length > 0) {
    const shown = [...left].sort((a, b) => FREQ[b.concept]! - FREQ[a.concept]!).slice(0, 5).map((x) => glue(t.word(x.lexeme, last.id, presentYear, false, x.concept), ` “${t.word(x.lexeme, last.id, presentYear, false, x.concept).means!}”`));
    out.push(rich`${upper(count(left.length, 'word'))} that ${left.length === 1 ? 'was' : 'were'} once borrowed from it ${left.length === 1 ? 'is' : 'are'} still in use in ${presentYear}, in ${t.language(last.id)}: ${listed(shown)}.`);
  }
  return out;
}

