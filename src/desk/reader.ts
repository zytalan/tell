/**
 * A night with all lists: which words of the texts may be which words that somebody has told, if the signs say what the
 * notebook thinks they say; and what words may mean for which nobody has told a word, by what stands beside them (`key.ts`).
 * One begins from nothing a few times, for one always gets caught in one's first guesses, and counts what comes out again and
 * again. That makes the numbers honest: of the words said to be so with 0.5 and more, seven in ten are (docs/notes/desk.md).
 *
 * And whether the notebook is right shows by how well everything goes together. So the same sounds are dealt out among the
 * same signs at random once or twice, and read with that as well.
 *
 * Each beginning is a run of its own, and they can be made side by side: `nightOf` says what there is to do, `runsOn` does
 * one piece of it, anywhere, and `morning` puts together what has come of it.
 */
import { Rng } from '../kernel/index.ts';
import { scholar } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { aText, GENRE } from '../text/kinds.ts';
import type { Genre } from '../text/types.ts';
import { boardOf, type Laid } from './board.ts';
import type { Pool } from './clues.ts';
import { companyOf, labelOf, plainly } from './company.ts';
import type { Whole } from './hands.ts';
import { Key, type Counts, type KeyBoard } from './key.ts';
import type { Voucher } from './neighbours.ts';
import { called } from './plain.ts';
import type { Evidence, KnownId, MoundId, Notebook, PieceId, TypeId } from './types.ts';

export interface Equation {
  word: string;
  known?: KnownId;
  mound?: MoundId;
  sure: number;
  /** In plain words, the strongest first. */
  why: string[];
}

/** What a word means as far as its company tells, whether somebody has told a word for it or not. */
export interface Meaning {
  word: string;
  /** A key of the dictionary of meanings, or what kind of word it is: "name:person", "number" (`plain.ts`). */
  means: string;
  sure: number;
  why: string[];
}

/** What kind of text it seems to be. */
export interface Sort {
  piece: PieceId;
  block: number;
  kind: Genre;
  sure: number;
}

export interface Reading {
  /** What signs say, in the sounds of the rhyme, that is of the speaker's language today. */
  values: Map<TypeId, { form: Form; sure: number; second: Form }>;
  /** Words by what they may be, the surest first. A word that is written in several ways is there with each of them. */
  equations: Equation[];
  /** What words mean where no equation says as much, the surest first. */
  meanings: Meaning[];
  texts: Sort[];
  /** Of so many signs the notebook said something. */
  given: number;
  /** How well texts, lists and signs go together, in nats, each time one began from nothing; and with the same sounds dealt out among the same signs. */
  fits: number[];
  dealt: number[];
}

/** Once from nothing: with what the notebook says, or with the same sounds dealt out at random. */
export interface Run {
  seed: string;
  no: number;
  dealt: boolean;
}

/** What has come of a run. Plain data. */
export interface Outcome {
  fit: number;
  counts?: Counts;
}

/** What there is to do in a night: a board, and the runs on it. */
export interface Night {
  laid: Laid;
  runs: readonly Run[];
}

export interface ReaderOptions {
  seed: string;
  /** What the desk calls a sign. */
  name: (t: TypeId) => string;
  notebook?: Notebook;
  /** So many times from nothing, and so many times with the sounds dealt out. */
  chains?: number;
  dealt?: number;
  /** What is less sure is not told. */
  least?: number;
}

/** So many rounds until things have found their places, and so many that count; for the mere fit fewer will do. */
const FIRST = 11;
const THEN = 6;
const BRIEFLY = 3;
/** However often it comes out: nobody is surer than this of a word that he knows only from its likeness. */
const SUREST = 0.85;
/** Under so many signs nothing can be told from chance. */
const FEW = 6;
/** So many signs say the same, all told: measured on the desks of seven worlds, where the certainties hold best so. */
const SIGNS_FOR_A_SOUND = 1.2;
/** An equation is as good as a meaning if it is hardly less sure. */
const AS_GOOD = 0.8;
/** The company tells wool from a sheep, but not always from the pound in which it is weighed. */
const NEARLY = 0.9;
/** What has to be said for a meaning before it is worth a line, in nats; and so many lines. */
const WORTH = 0.3;
const LINES = 3;

export function readTexts(e: Evidence, whole: Whole, pool: Pool, o: ReaderOptions): Reading | undefined {
  const night = nightOf(e, whole, pool, o);
  if (!night) return undefined;
  const run = runsOn(night.laid.board);
  return morning(e, whole, night, night.runs.map(run), o);
}

export function nightOf(e: Evidence, whole: Whole, pool: Pool, { seed, notebook, chains = 3, dealt = 2 }: ReaderOptions): Night | undefined {
  const laid = boardOf(e, whole, pool, notebook ? { notebook } : {}), { lists, words, given = [] } = laid.board;
  if (lists.length === 0 || words.length === 0) return undefined;
  const runs = (n: number, dealt: boolean): Run[] => Array.from({ length: n }, (_, no) => ({ seed, no, dealt }));
  return { laid, runs: [...runs(chains, false), ...runs(given.length < FEW ? 0 : dealt, true)] };
}

/** Makes runs on a board. What comes of one is the same whatever was run before it, and wherever. */
export function runsOn(board: KeyBoard): (run: Run) => Outcome {
  const key = new Key(board, Rng.of('reader')), given = board.given ?? [];
  return ({ seed, no, dealt }) => {
    const rng = Rng.of('reader', seed).fork(dealt ? 'dealt' : 'from nothing', no), rounds = dealt ? BRIEFLY : THEN;
    const forms = dealt ? rng.shuffle(given.map((g) => g.form)) : [];
    key.begin(rng, dealt ? given.map((g, i) => ({ ...g, form: forms[i]! })) : given);
    key.run(FIRST);
    let fit = 0;
    for (let i = 0; i < rounds; i++) {
      key.run(1, dealt ? { all: true } : { count: true });
      fit += key.evidence / rounds;
    }
    return dealt ? { fit } : { fit, counts: key.counted() };
  };
}

/** What a night has brought, when all its runs are done. */
export function morning(e: Evidence, whole: Whole, { laid, runs }: Night, outcomes: readonly Outcome[], o: ReaderOptions): Reading {
  const { board } = laid, key = new Key(board, Rng.of('reader', o.seed)), dealt = outcomes.filter((_, i) => runs[i]!.dealt), real = outcomes.filter((_, i) => !runs[i]!.dealt);
  for (const x of real) key.add(x.counts!);
  const { roots } = key, { given = [] } = board, least = o.least ?? 0.1;
  const best = new Map<number, { root: number; sure: number }>();
  for (const p of key.pairs(least)) if (!best.has(p.clan)) best.set(p.clan, p);
  const found = [...best].map(([clan, { root, sure }]) => ({ clan, no: root, root: roots[root]!, sure: Math.min(board.pins?.has(clan) ? 0.98 : SUREST, sure) }));
  const signsOf = (clan: number): Set<number> => new Set(board.words.flatMap((w) => (w.clan === clan ? w.signs : [])));
  const likely = found.filter((f) => f.sure >= 0.3).map((f) => ({ ...f, signs: signsOf(f.clan) }));
  const at = new Map(laid.entries.map((x, i) => [x.key, i]));
  // How the told words lie along the signs is seen with what may be known in place.
  key.hold(likely.map((f) => ({ clan: f.clan, root: f.no })));

  const equations = found.flatMap((f) => {
    const members = laid.clans[f.clan]!, first = at.get(members[0]!.key)!;
    // The list in which it was told, that of the speaker before the others.
    const of = [...f.root.of].sort((a, b) => Number(board.lists[b.list]!.own) - Number(board.lists[a.list]!.own))[0]!;
    const item = laid.lists[of.list]!.items[of.item]!;
    const known = item.known.find((k) => laid.meanings[f.root.means] === e.words[k]!.means);
    const why: string[] = [];
    if (board.prior[f.clan * board.means + f.root.means]! >= 0.1) why.push(...laid.why[f.clan]!.slice(0, 1));
    for (const { list, item: k } of f.root.of.slice(0, 2)) {
      const source = e.sources.find((s) => s.id === laid.lists[list]!.source)!;
      why.push(`${source.kind === 'speaker' ? (known === undefined ? 'the mound is called' : 'the speaker says') : `${source.title} has`} ${scholar(board.lists[list]!.words[k]!.form)}`);
    }
    const lies = key.along(first, of.list, of.item);
    if (lies.some((x) => x !== '')) why.push(`sign by sign: ${laid.entries[first]!.types.map((t, i) => `${o.name(t)} ${lies[i] === '' ? 'nothing' : scholar(lies[i]!)}`).join(', ')}`);
    const mine = signsOf(f.clan), others = likely.filter((x) => x.clan !== f.clan && x.root !== f.root && [...x.signs].some((s) => mine.has(s))).length;
    if (others > 0) why.push(`its signs stand in ${others} other ${others === 1 ? 'word' : 'words'} that may be known`);
    const what = known !== undefined ? { known } : { mound: item.mound! };
    return members.flatMap((m) => (whole.keys.get(m.key) ?? [m.key]).map((word) => ({ word, ...what, sure: f.sure, why })));
  });

  const { labels, kinds } = companyOf(), as = Int32Array.from(labels, (l) => labels.indexOf(plainly(l)));
  const equated = new Map(found.map((f) => [f.clan, { label: board.labels![f.root.means]!, sure: f.sure }])), met = new Set<number>();
  const meanings = key.meanings(least, as).flatMap(({ clan, label, sure: x }): Meaning[] => {
    if (met.has(clan)) return [];
    met.add(clan);
    // Which number it is may be known although nobody has told a word for it, from a figure beside it.
    const row = board.prior.subarray(clan * board.means, clan * board.means + board.means), number = labels[label] === 'number' ? row.reduce((b, p, m) => (labelOf(laid.meanings[m]!) === 'number' && p > (row[b] ?? 0) ? m : b), -1) : -1;
    const exact = number >= 0 && row[number]! > 0.5, sure = Math.min(SUREST, exact ? row[number]! : NEARLY * x), q = equated.get(clan);
    if (sure < least || (q && as[q.label] === label && q.sure >= AS_GOOD * sure)) return [];
    const said = laid.why[clan]!.slice(0, 1), beside = exact ? [] : key.because(clan, label).filter((v) => v.nats >= WORTH).slice(0, LINES).map((v) => inWords(v, labels, kinds));
    const why = beside.length > 0 ? beside : said.length > 0 ? said : ['many small things speak for it, none of which would do alone'];
    return laid.clans[clan]!.flatMap((m) => (whole.keys.get(m.key) ?? [m.key]).map((word) => ({ word, means: exact ? laid.meanings[number]! : labels[label]!, sure, why })));
  });
  const texts = key.kinds(least).flatMap(([first], i): Sort[] => (first ? [{ piece: whole.running[i]!.piece, block: whole.running[i]!.block, kind: kinds[first.kind] as Genre, sure: first.sure }] : []));

  // A sound has one sign, seldom two. Where several would say the same they have to share it, with those too that are known to say
  // it; signs that were taken for one count singly, for not all of them are. And where hardly any is known the sounds only suit
  // each other: of them nothing is told.
  const stands = (t: number): boolean => o.notebook?.values.get(t)?.value.t === 'sound', claimed = new Map<Form, number>();
  const says = laid.types.map((t, sign) => ({ own: whole.types.get(t) ?? [t], said: key.today(sign) }));
  for (const { own, said: [a] } of says) if (a) claimed.set(a.form, (claimed.get(a.form) ?? 0) + a.sure * own.length);
  const values: Reading['values'] = new Map();
  for (const { own, said: [a, b] } of says) if (a) for (const t of own)
    if (stands(t)) values.set(t, { form: a.form, sure: a.sure, second: b?.form ?? ('' as Form) });
    else if (given.length >= FEW) values.set(t, { form: a.form, sure: a.sure / Math.max(1, claimed.get(a.form)! / SIGNS_FOR_A_SOUND), second: b?.form ?? ('' as Form) });

  return { values, equations, meanings, texts, given: given.length, fits: real.map((x) => x.fit), dealt: dealt.map((x) => x.fit) };
}

/** So many times. */
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What speaks for a meaning, in plain words. */
function inWords({ beside, texts }: Voucher, labels: readonly string[], kinds: readonly string[]): string {
  if (beside) {
    const far = Math.abs(beside.far), what = called(plainly(labels[beside.label]!));
    return `stands ${times(beside.times)} ${far === 1 ? 'right' : far === 2 ? 'two words' : 'three words'} ${beside.far > 0 ? 'behind' : 'before'} ${beside.sure < 0.6 ? 'what may be ' : ''}${what}`;
  }
  const { kind, some, all } = texts!, is = kinds[kind] as Genre, many = GENRE[is][1];
  return all === 1 ? `its only text looks like ${aText(is)}` : some >= all ? `its texts look like ${many}` : `${some} of its ${all} texts look like ${some === 1 ? aText(is) : many}`;
}
