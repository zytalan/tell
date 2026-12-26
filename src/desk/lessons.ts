/**
 * What pupils copied, taken for what it is. Two exercises say what their words mean, to anybody at any time: the row of
 * numbers, a word in each line with its figure beside it, and the list of wares, a word with the picture of the thing and a
 * figure. In accounts a word may stand beside a figure for ten reasons; here there is only one.
 *
 * The figures of a row of numbers go up evenly: one, two, three, or ten, twenty, thirty. Those of a list of wares may do the
 * same, for a tired teacher numbers the lines; so a list whose words end in pictures is one of wares, whatever its figures do.
 */
import { clamp01, dlog } from '../kernel/index.ts';
import { countOf, numberOf } from './figures.ts';
import { sightOf } from './pictures.ts';
import type { Evidence, SignList, Text, TextWord, TypeId } from './types.ts';

/** One line of a list: what stands beside one figure. */
export interface Item {
  /** Words, without pictures. */
  words: TextWord[];
  /** Words between this figure and the last that stand in other lines: the beginning of a word for which the line was too short, or those of a line that has lost its figure. */
  rest: TextWord[];
  /** Signs that stand for themselves as pictures do, the nearest to the word first. */
  pictures: TypeId[];
  figure: TextWord;
  /** The number, where all its signs are known and none is lost. */
  n?: number;
  /** All of it stands in one line, and nothing of it is lost. */
  whole: boolean;
  /** In a row of numbers: the figure is the one that should stand in this place. */
  right?: boolean;
}

export interface Lesson {
  kind: 'numbers' | 'wares';
  text: Text;
  items: Item[];
  /** The figure stands before the word. */
  first: boolean;
  /** How sure it is that it is such a list. */
  sure: number;
}

/** A text cut at its figures: each with the words on its side. */
export function itemsOf(text: Text, values: ReadonlyMap<TypeId, number>): Item[] {
  const lines = new Map<number, TextWord[]>();
  for (const w of text.words) (lines.get(w.line) ?? lines.set(w.line, []).get(w.line)!).push(w);
  let after = 0, before = 0;
  for (const l of lines.values()) {
    if (l.length < 2) continue;
    if (l.at(-1)!.figure && !l[0]!.figure) after++;
    if (l[0]!.figure && !l.at(-1)!.figure) before++;
  }
  const first = before > after;
  const at = text.words.flatMap((w, i) => (w.figure ? [i] : []));
  return at.map((i, k) => {
    const own = first ? text.words.slice(i + 1, at[k + 1]) : text.words.slice(k > 0 ? at[k - 1]! + 1 : 0, i);
    const figure = text.words[i]!;
    // A line without room for the figure is followed by one that begins with it; any other line without a figure has lost it.
    const same = own.filter((w) => w.line === figure.line);
    const mine = same.length > 0 || own.length === 0 ? same : own.filter((w) => w.line === (first ? own[0]! : own.at(-1)!).line);
    const n = numberOf(figure, values);
    return {
      words: mine.filter((w) => !w.picture), rest: own.filter((w) => !mine.includes(w) && !w.picture), pictures: mine.flatMap((w) => (w.picture ? [w.types[0]!] : [])), figure, ...(n === undefined ? {} : { n }),
      whole: mine.length === own.length && mine.every((w) => !w.types.includes(-1)),
    };
  });
}

/** What the sign for a bundle may stand for, where it does not say what it should. */
const BUNDLES = [10, 20, 12, 60, 100];

/** The numbers of a list with other values for its bundles, if it counts evenly by them and by nothing else. The same mark is ten for one people and twenty for its neighbours. */
function otherwise(items: readonly Item[], values: ReadonlyMap<TypeId, number>): Map<TypeId, number> | undefined {
  const types = [...new Set(items.flatMap((x) => x.figure.types))].filter((t) => t >= 0);
  const large = types.filter((t) => values.get(t) !== 1 && values.get(t) !== 0);
  if (large.length === 0 || large.length > 2 || types.length > 4) return undefined;
  let best: Map<TypeId, number> | undefined, most = 3;
  const go = (i: number, v: Map<TypeId, number>): void => {
    if (i < large.length) {
      for (const n of BUNDLES) if (![...v].some(([t, x]) => x === n && large.includes(t))) go(i + 1, new Map(v).set(large[i]!, n));
      return;
    }
    const c = countOf(items.map((x) => numberOf(x.figure, v)));
    if (c.right > most && c.right >= 0.8 * c.of && c.by >= 5) [best, most] = [v, c.right];
  };
  go(0, new Map([...values].filter(([, n]) => n <= 1)));
  return best;
}

/** How much a sign beside a figure looks like a thing, in nats. */
const thing = (e: Evidence, list: SignList, t: TypeId): number => {
  const { nothing } = sightOf(e, list, t, 1, true);
  return dlog((1.02 - nothing) / (0.02 + nothing));
};

/** The lists of numbers and wares among some texts. `values` are those of the figure signs. */
export function lessonsOf(e: Evidence, list: SignList, texts: readonly Text[], values: ReadonlyMap<TypeId, number>): Lesson[] {
  const out: Lesson[] = [];
  for (const text of texts) {
    const lines = new Set(text.words.map((w) => w.line)).size;
    let items = itemsOf(text, values);
    if (items.length < 3 || items.length < 0.5 * lines) continue;
    // A line has one word, or a word and its measure; an account has a dozen between two figures.
    if (items.filter((x) => x.words.length > 3).length > 0.34 * items.length) continue;
    let count = countOf(items.map((x) => x.n));
    if (count.right < 0.8 * items.length) {
      const other = otherwise(items, values);
      if (other) {
        items = items.map(({ n: _, ...x }) => { const n = numberOf(x.figure, other); return { ...x, ...(n === undefined ? {} : { n }) }; });
        count = countOf(items.map((x) => x.n));
      }
    }
    const share = (f: (x: Item) => boolean): number => items.filter(f).length / items.length;
    const drawn = share((x) => x.pictures.length > 0 || (x.words.length > 1 && x.words.some((w) => w.types.length === 1)));
    const wordy = share((x) => x.words.filter((w) => w.types.length > 1).length > 1);
    // Signs at the edge towards the figure: pictures all of them, or ends of words.
    const first = text.words.indexOf(items[0]!.figure) < text.words.indexOf(items[0]!.words[0]!);
    const edge = items.flatMap((x) => { const w = x.words.at(first ? 0 : -1); return x.pictures.length > 0 || !w || w.types.length < 2 ? [] : [w.types.at(first ? 0 : -1)!]; }).filter((t) => t >= 0);
    const looks = edge.length === 0 ? 0 : edge.reduce((a, t) => a + thing(e, list, t), 0) / edge.length;
    const even = count.run >= 3 && count.right >= 0.4 * count.of ? Math.min(3, 0.6 * count.right + 0.4 * (count.right / count.of)) : -3;
    // Tens are counted in rows of numbers only; ones by everybody who numbers the lines of a list.
    const number = count.by > 1 ? even + 1.5 - 6 * Math.max(0, drawn - 0.4) : even - 14 * Math.max(0, drawn - 0.2) - 4 * wordy - 0.6 * looks;
    if (number > 0) {
      out.push({ kind: 'numbers', text, first, items: items.map((x, i) => ({ ...x, right: x.n === count.from + count.by * i })), sure: clamp01(0.5 + 0.15 * number) });
    } else if (drawn >= 0.34) out.push({ kind: 'wares', text, first, items, sure: clamp01(0.4 + 0.6 * drawn) });
  }
  return out;
}

/** A word that says a number. */
export interface NumberWord {
  types: TypeId[];
  n: number;
  sure: number;
  /** The list it is from; words of one list are of one language. */
  text: Text;
  /** It is not written by itself: what is left of a larger number when the ten is taken off. */
  part: boolean;
}

/** Whether a word ends or begins with another one, but for a sign that may have changed where the two meet. Gives what is left. */
function without(word: readonly TypeId[], part: readonly TypeId[]): { rest: TypeId[]; end: boolean }[] {
  const m = part.length, n = word.length;
  if (n <= m) return [];
  const same = (at: number): boolean => {
    let off = 0;
    for (let i = 0; i < m; i++) if (word[at + i] !== part[i]) off++;
    return off === 0 || (off === 1 && m >= 3);
  };
  return [...(same(n - m) ? [{ rest: word.slice(0, n - m), end: true }] : []), ...(same(0) ? [{ rest: word.slice(m), end: false }] : [])];
}

/** The words for numbers in the lists of pupils, and those that can be taken out of them: forty is four and ten. */
export function numberWords(lessons: readonly Lesson[]): NumberWord[] {
  const out: NumberWord[] = [];
  for (const l of lessons) {
    if (l.kind !== 'numbers') continue;
    const own: NumberWord[] = [];
    l.items.forEach((x, i) => {
      if (x.n === undefined || !x.right || x.words.length === 0) return;
      // Where the numbers follow each other no line is missing: what stands before the line of the figure belongs to its word.
      const follows = i > 0 && l.items[i - 1]!.right;
      if (x.rest.length > 0 && !follows) return;
      const types = (l.first ? [...x.words, ...x.rest] : [...x.rest, ...x.words]).flatMap((w) => w.types);
      if (types.includes(-1)) return;
      own.push({ types, n: x.n, sure: l.sure * (x.rest.length === 0 ? 0.97 : 0.8), text: l.text, part: false });
    });
    const known = new Map(own.map((w) => [w.n, w.types.join('-')]));
    for (const w of own)
      for (const v of own) {
        if (v.n >= w.n) continue;
        for (const { rest } of without(w.types, v.types)) {
          const key = rest.join('-');
          // Forty is four times ten, or thirty and ten; which, is seen by the word for thirty.
          const times = w.n % v.n === 0 && v.n >= 10 ? w.n / v.n : 0, more = w.n - v.n;
          const n = times >= 2 && times < 20 && known.get(more) !== key && known.get(times) === undefined ? times : 0;
          if (n > 0 && !own.some((x) => x.part && x.n === n)) own.push({ types: rest, n, sure: 0.85 * w.sure, text: l.text, part: true });
        }
      }
    out.push(...own);
  }
  return out;
}
