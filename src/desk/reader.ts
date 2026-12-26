/**
 * A night with all lists: which words of the texts may be which words that somebody has told, if the signs say what the
 * notebook thinks they say (`key.ts`). One begins from nothing a few times, for one always gets caught in one's first guesses,
 * and counts what comes out again and again. That makes the numbers honest: of the words said to be so with 0.5 and more,
 * seven in ten are (docs/notes/desk.md).
 *
 * And whether the notebook is right shows by how well everything goes together. So the same sounds are dealt out among the
 * same signs at random once or twice, and read with that as well.
 */
import { Rng } from '../kernel/index.ts';
import { scholar } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { boardOf } from './board.ts';
import type { Pool } from './clues.ts';
import type { Whole } from './hands.ts';
import { Key } from './key.ts';
import type { Evidence, KnownId, MoundId, Notebook, TypeId } from './types.ts';

export interface Equation {
  word: string;
  known?: KnownId;
  mound?: MoundId;
  sure: number;
  /** In plain words, the strongest first. */
  why: string[];
}

export interface Reading {
  /** What signs say, in the sounds of the rhyme, that is of the speaker's language today. */
  values: Map<TypeId, { form: Form; sure: number; second: Form }>;
  /** Words by what they may be, the surest first. A word that is written in several ways is there with each of them. */
  equations: Equation[];
  /** Of so many signs the notebook said something. */
  given: number;
  /** How well texts, lists and signs go together, in nats, as they stand; and with the same sounds dealt out among the same signs. */
  fit: number;
  dealt: number[];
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

/** So many rounds until things have found their places, and so many that count. */
const FIRST = 14;
const THEN = 6;
/** However often it comes out: nobody is surer than this of a word that he knows only from its likeness. */
const SUREST = 0.85;
/** Under so many signs nothing can be told from chance. */
const FEW = 6;

export function readTexts(e: Evidence, whole: Whole, pool: Pool, o: ReaderOptions): Reading | undefined {
  const laid = boardOf(e, whole, pool, o.notebook ? { notebook: o.notebook } : {});
  const { board } = laid, given = board.given ?? [];
  if (board.lists.length === 0 || board.words.length === 0) return undefined;
  const rng = Rng.of('reader', o.seed), key = new Key(board, rng);
  const chains = o.chains ?? 4;
  let fit = 0;
  for (let c = 0; c < chains; c++) {
    key.begin(rng.fork('from nothing', c));
    key.run(FIRST);
    for (let i = 0; i < THEN; i++) {
      key.run(1, { count: true });
      fit += key.evidence / (chains * THEN);
    }
  }
  const { roots } = key;
  const best = new Map<number, { root: number; sure: number }>();
  for (const p of key.pairs(o.least ?? 0.1)) if (!best.has(p.clan)) best.set(p.clan, p);
  const found = [...best].map(([clan, { root, sure }]) => ({ clan, root: roots[root]!, sure: Math.min(board.pins?.has(clan) ? 0.98 : SUREST, sure) }));
  const signsOf = (clan: number): Set<number> => new Set(board.words.flatMap((w) => (w.clan === clan ? w.signs : [])));
  const likely = found.filter((f) => f.sure >= 0.3).map((f) => ({ ...f, signs: signsOf(f.clan) }));
  const at = new Map(laid.entries.map((x, i) => [x.key, i]));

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

  const values: Reading['values'] = new Map();
  laid.types.forEach((t, sign) => {
    const [a, b] = key.says(sign);
    if (!a) return;
    const form = (x: { on: number; vowel: number }): Form => [x.on, x.vowel].filter((c) => c > 0).map((c) => String.fromCharCode(c)).join('') as Form;
    for (const own of whole.types.get(t) ?? [t]) values.set(own, { form: form(a), sure: a.sure, second: b ? form(b) : ('' as Form) });
  });

  // The same sounds under other signs.
  const dealt: number[] = [];
  if (given.length >= FEW) for (let d = 0; d < (o.dealt ?? 2); d++) {
    const other = rng.fork('dealt', d), forms = other.shuffle(given.map((g) => g.form));
    key.begin(other, given.map((g, i) => ({ ...g, form: forms[i]! })));
    key.run(FIRST);
    let sum = 0;
    for (let i = 0; i < THEN; i++) { key.run(1, { all: true }); sum += key.evidence / THEN; }
    dealt.push(sum);
  }
  return { values, equations, given: given.length, fit, dealt };
}
