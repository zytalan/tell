/**
 * The texts of a script taken apart into cards, as Kober did it with scissors: every word with all places where it stands, every
 * sign with its neighbours. Made once for a sorting of the signs; nothing in it depends on what anybody believes.
 */
import type { MoundId, PieceId, SpecimenId, Text, TextWord, TypeId } from '../../../desk/types.ts';
import type { Entry } from '../../../desk/lexis.ts';
import type { ScriptView } from '../../../game/types.ts';

/** A place where a word stands: which text of the script, which word of it. */
export interface Use {
  text: number;
  word: number;
}

export interface WordCard extends Entry {
  uses: Use[];
  /** Uses straight before a figure and straight behind one, not counting a picture that stands between. */
  beforeFigure: number;
  behindFigure: number;
  /** Signs standing alone between this word and a figure: most likely pictures of what is counted. */
  beside: Map<TypeId, number>;
  /** Uses at the beginning and at the end of a line of more than one word. */
  lineFirst: number;
  lineLast: number;
}

export interface SignCard {
  type: TypeId;
  /** Drawings of it that stand in the texts. */
  count: number;
  /** In words of several signs: at the beginning, in the middle, at the end; and as a word by itself. */
  first: number;
  middle: number;
  last: number;
  alone: number;
  /** In figures, and alone beside one. */
  figure: number;
  picture: number;
  before: Map<TypeId, number>;
  after: Map<TypeId, number>;
  /** Words it stands in, by their keys. */
  words: Set<string>;
  pieces: Map<PieceId, SpecimenId[]>;
  mounds: Map<MoundId, SpecimenId[]>;
}

export interface Corpus {
  script: number;
  name: string;
  texts: readonly Text[];
  /** The most frequent first. */
  list: WordCard[];
  words: Map<string, WordCard>;
  signs: Map<TypeId, SignCard>;
}

export const keyOf = (types: readonly TypeId[]): string => types.join('-');
export const typesOf = (key: string): TypeId[] => key.split('-').map(Number);
/** Whether it can be asked for as a word: whole, and neither a figure nor a picture. */
export const isWord = (w: TextWord): boolean => !w.figure && !w.picture && w.types.length > 0 && !w.types.includes(-1);

const add = <K>(m: Map<K, number>, k: K, n = 1): void => void m.set(k, (m.get(k) ?? 0) + n);
const put = <K, V>(m: Map<K, V[]>, k: K, v: V): void => void (m.get(k) ?? m.set(k, []).get(k)!).push(v);

export function corpusOf(s: Pick<ScriptView, 'script' | 'name' | 'texts'>): Corpus {
  const words = new Map<string, WordCard>();
  const signs = new Map<TypeId, SignCard>();
  const signOf = (type: TypeId): SignCard => {
    let c = signs.get(type);
    if (!c) signs.set(type, (c = { type, count: 0, first: 0, middle: 0, last: 0, alone: 0, figure: 0, picture: 0, before: new Map(), after: new Map(), words: new Set(), pieces: new Map(), mounds: new Map() }));
    return c;
  };
  s.texts.forEach((t, text) => {
    t.words.forEach((w, i) => {
      const [a, b, c, d] = [t.words[i - 2], t.words[i - 1], t.words[i + 1], t.words[i + 2]];
      const here = (x: TextWord | undefined): x is TextWord => x !== undefined && x.line === w.line;
      const single = (x: TextWord | undefined): boolean => x !== undefined && !x.figure && x.types.length === 1 && x.types[0]! >= 0;
      const word = isWord(w);
      const key = word ? keyOf(w.types) : '';
      w.types.forEach((type, k) => {
        if (type < 0) return;
        const g = signOf(type);
        g.count++;
        put(g.pieces, t.piece, w.signs[k]!);
        put(g.mounds, t.mound, w.signs[k]!);
        if (w.figure) g.figure++;
        else if (w.types.length === 1) g[w.picture || (here(b) && b.figure) || (here(c) && c.figure) ? 'picture' : 'alone']++;
        else g[k === 0 ? 'first' : k === w.types.length - 1 ? 'last' : 'middle']++;
        if (w.figure) return;
        const [l, r] = [w.types[k - 1], w.types[k + 1]];
        if (l !== undefined && l >= 0) add(g.before, l);
        if (r !== undefined && r >= 0) add(g.after, r);
        if (word) g.words.add(key);
      });
      if (!word) return;
      let e = words.get(key);
      if (!e) words.set(key, (e = { key, types: w.types, count: 0, mounds: new Map(), pieces: new Set(), counted: 0, first: 0, last: 0, uses: [], beforeFigure: 0, behindFigure: 0, beside: new Map(), lineFirst: 0, lineLast: 0 }));
      e.count++;
      e.uses.push({ text, word: i });
      add(e.mounds, t.mound);
      e.pieces.add(t.piece);
      if (i === 0) e.first++;
      if (i === t.words.length - 1) e.last++;
      const lone = !(here(b) || here(c));
      if (!lone && !here(b)) e.lineFirst++;
      if (!lone && !here(c)) e.lineLast++;
      if ((here(b) && b.figure) || (here(c) && c.figure)) e.counted++;
      // Word, picture, figure: the picture belongs to the word, and so does the figure behind it.
      const ahead = here(c) && (c.figure || (single(c) && here(d) && d.figure));
      const behind = here(b) && (b.figure || (single(b) && here(a) && a.figure));
      if (ahead) e.beforeFigure++;
      else if (behind) e.behindFigure++;
      const picture = w.shown ?? (here(c) && !c.figure && single(c) && here(d) && d.figure ? c.types[0] : here(b) && !b.figure && single(b) && here(a) && a.figure ? b.types[0] : undefined);
      if (picture !== undefined && picture >= 0 && picture !== w.types[0]) add(e.beside, picture);
    });
  });
  const list = [...words.values()].sort((a, b) => b.count - a.count || a.types.length - b.types.length || (a.key < b.key ? -1 : 1));
  return { script: s.script, name: s.name, texts: s.texts, list, words, signs };
}

// ---------------------------------------------------------------------------------------------------------------
// Forms of a word
// ---------------------------------------------------------------------------------------------------------------

export interface Forms {
  /** The signs all of them begin with. */
  stem: TypeId[];
  /** What comes after them: an empty end is the bare beginning. */
  forms: { key: string; end: TypeId[]; count: number }[];
}

/** An ending has at most so many signs. */
const END = 2;

/**
 * Words with the same beginning and another end. Two signs in common are the least; the word itself may be the longer or the
 * shorter form. Of the possible beginnings the one with the most forms is taken, and among equals the longest.
 */
export function formsOf(c: Corpus, key: string): Forms | undefined {
  const types = typesOf(key);
  let best: Forms | undefined;
  for (let n = types.length; n >= Math.max(2, types.length - END); n--) {
    const stem = types.slice(0, n);
    const head = keyOf(stem);
    const forms = c.list.flatMap((w) => (w.types.length <= n + END && (w.key === head || w.key.startsWith(`${head}-`)) ? [{ key: w.key, end: w.types.slice(n), count: w.count }] : []));
    if (forms.length >= 2 && forms.length > (best?.forms.length ?? 1)) best = { stem, forms };
  }
  if (best && !best.forms.some((f) => f.key === key)) best.forms.push({ key, end: types.slice(best.stem.length), count: 0 });
  best?.forms.sort((a, b) => b.count - a.count || a.end.length - b.end.length || (a.key < b.key ? -1 : 1));
  return best;
}

/** Other words with the same end, the longest end that several have, the most frequent words first. */
export function sameEnd(c: Corpus, key: string): { end: TypeId[]; words: WordCard[] } | undefined {
  const types = typesOf(key);
  for (let n = Math.min(END, types.length - 1); n >= 1; n--) {
    const end = types.slice(-n);
    const words = c.list.filter((w) => w.key !== key && w.types.length > n && end.every((t, i) => w.types[w.types.length - n + i] === t));
    if (words.length >= 3) return { end, words };
  }
  return undefined;
}

/** What stands at the end of words: endings with how many different beginnings are also found without them or with another end. */
export function endingsOf(c: Corpus, most = 24): { end: TypeId[]; words: string[]; also: number }[] {
  const by = new Map<string, string[]>();
  for (const w of c.list) for (let n = 1; n <= END && w.types.length - n >= 2; n++) put(by, keyOf(w.types.slice(-n)), w.key);
  const stems = new Map<string, number>();
  for (const w of c.list) for (let n = 0; n <= END && w.types.length - n >= 2; n++) add(stems, keyOf(w.types.slice(0, w.types.length - n)));
  return [...by]
    .map(([end, words]) => {
      const n = typesOf(end).length;
      return { end: typesOf(end), words, also: words.filter((k) => stems.get(keyOf(typesOf(k).slice(0, -n)))! > 1).length };
    })
    .filter((x) => x.words.length >= 3 && x.also >= 2)
    .sort((a, b) => b.also - a.also || b.words.length - a.words.length)
    .slice(0, most);
}

// ---------------------------------------------------------------------------------------------------------------
// Concordance and company
// ---------------------------------------------------------------------------------------------------------------

export interface Context extends Use {
  piece: PieceId;
  block: number;
  mound: MoundId;
  line: number;
  left: TextWord[];
  here: TextWord;
  right: TextWord[];
}

/** Every place where a word stands, with what stands around it, by mound and piece. Words of the next line count as neighbours. */
export function concordance(c: Corpus, key: string, wide = 5): Context[] {
  const w = c.words.get(key);
  if (!w) return [];
  return w.uses
    .map(({ text, word }): Context => {
      const t = c.texts[text]!;
      const here = t.words[word]!;
      return { text, word, piece: t.piece, block: t.block, mound: t.mound, line: here.line, left: t.words.slice(Math.max(0, word - wide), word), here, right: t.words.slice(word + 1, word + 1 + wide) };
    })
    .sort((a, b) => a.mound - b.mound || a.piece - b.piece || a.block - b.block || a.word - b.word);
}

const TIMES = ['never', 'once', 'twice'];
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const number = (n: number): string => SMALL[n] ?? String(n);
export const times = (n: number): string => TIMES[n] ?? `${number(n)} times`;
const inPlaces = (n: number, all: number): string => (n === all ? (all === 1 ? 'in its only place' : all === 2 ? 'in both places' : `in all ${number(all)} places`) : `in ${number(n)} of ${number(all)} places`);

const parts = new WeakMap<Corpus, Map<MoundId, number>>();
/** What part of all words was written at each mound. */
export function partsOf(c: Corpus): ReadonlyMap<MoundId, number> {
  let out = parts.get(c);
  if (!out) {
    parts.set(c, (out = new Map()));
    let all = 0;
    for (const w of c.list) for (const [m, n] of w.mounds) [all] = [all + n, add(out, m, n)];
    for (const [m, n] of out) out.set(m, n / all);
  }
  return out;
}

/**
 * How much it tells that a word stands so often at a mound. Where nearly all texts come from one mound every word is at home there;
 * what tells is a word that is written at a mound much oftener than the mound has part in the texts.
 */
export function telling(c: Corpus, w: WordCard, mound: MoundId): number {
  const n = w.mounds.get(mound) ?? 0;
  return n === 0 ? 0 : n * Math.log(n / w.count / partsOf(c).get(mound)!);
}

/** What company a word keeps, in the order of what it tells. Only counts, and only those that are worth a word. */
export function company(c: Corpus, w: WordCard, moundName: (m: MoundId) => string): { text: string; picture?: TypeId }[] {
  const out: { text: string; picture?: TypeId; worth: number }[] = [];
  const say = (n: number, what: string, worth: number): void => {
    if (n > 0 && (n * 3 >= w.count || n >= 4)) out.push({ text: `${what} ${inPlaces(n, w.count)}`, worth: worth * (n / w.count) });
  };
  say(w.beforeFigure, 'before a figure', 3);
  say(w.behindFigure, 'behind a figure', 2.4);
  for (const [type, n] of [...w.beside].sort((a, b) => b[1] - a[1]).slice(0, 2)) out.push({ text: `${times(n)} beside this sign`, picture: type, worth: 2.5 });
  if (w.first >= 2 || (w.first === 1 && w.count === 1)) say(w.first, 'first word of the text', 1.6);
  if (w.last >= 2) say(w.last, 'last word of the text', 1.6);
  if (w.lineFirst > w.first) say(w.lineFirst, 'at the beginning of the line', 0.8);
  if (w.lineLast > w.last) say(w.lineLast, 'at the end of the line', 0.7);
  const [mound, n] = [...w.mounds].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  if (n >= 3 && telling(c, w, mound) > 2) {
    if (w.mounds.size === 1) out.push({ text: `found only at ${moundName(mound)}`, worth: 1.2 });
    else if (n * 4 >= w.count * 3) out.push({ text: `${times(n)} at ${moundName(mound)}`, worth: 1.1 });
  }
  return out
    .sort((a, b) => b.worth - a.worth)
    .slice(0, 4)
    .map(({ worth: _, ...x }) => x);
}

/** Mounds at which a word may be a name of the place: it stands there most of the time, and not only once. */
export function homes(w: WordCard): MoundId[] {
  return [...w.mounds].flatMap(([m, n]) => (n >= 2 && n * 5 >= w.count * 3 ? [m] : []));
}

/** Words that may be the name of the place, the most telling first. */
export function placeNames(c: Corpus, most = 5): { w: WordCard; mound: MoundId; times: number }[] {
  return c.list
    .flatMap((w) => (w.types.length < 2 || w.count < 3 ? [] : homes(w).map((mound) => ({ w, mound, times: w.mounds.get(mound)! }))))
    .map((x) => ({ x, worth: telling(c, x.w, x.mound) }))
    .filter(({ worth }) => worth > 2)
    .sort((a, b) => b.worth - a.worth || (a.x.w.key < b.x.w.key ? -1 : 1))
    .slice(0, most)
    .map(({ x }) => x);
}

// ---------------------------------------------------------------------------------------------------------------
// Sums
// ---------------------------------------------------------------------------------------------------------------

export interface Sum {
  /** The word with the total, and the figures it is the sum of, as places in the text. */
  at: number;
  of: number[];
  total: number;
  /** What is missing to it or too much, where it nearly adds up. */
  off: number;
}

/** What a figure says, if all its strokes have a number. */
export function figureOf(w: TextWord, says: (t: TypeId) => number | undefined): number | undefined {
  let n = 0;
  for (const t of w.types) {
    const x = t < 0 ? undefined : says(t);
    if (x === undefined) return undefined;
    n += x;
  }
  return n;
}

/**
 * Figures that are the sum of the ones before them. A total closes its list: what comes after begins another. Where nothing adds
 * up but the last figure comes within a tenth of all before it, that is told too: scribes err, and pieces are broken.
 */
export function sumsOf(t: Text, says: (t: TypeId) => number | undefined): Sum[] {
  const figures = t.words.flatMap((w, at) => (w.figure ? [{ at, n: figureOf(w, says) }] : []));
  const out: Sum[] = [];
  let from = 0;
  for (let k = 2; k < figures.length; k++) {
    const { n, at } = figures[k]!;
    if (n === undefined || k - from < 2) continue;
    // The list may begin later than thought: a date stands before it, or a lost figure.
    let sum = 0;
    for (let i = k - 1; i >= from; i--) {
      const x = figures[i]!.n;
      if (x === undefined || (sum += x) > n) break;
      if (sum === n && k - i >= 2) {
        out.push({ at, of: figures.slice(i, k).map((f) => f.at), total: n, off: 0 });
        from = k + 1;
        break;
      }
    }
  }
  const last = figures.at(-1);
  if (out.length === 0 && figures.length >= 4 && last?.n !== undefined && figures.every((f) => f.n !== undefined)) {
    const sum = figures.slice(0, -1).reduce((a, f) => a + f.n!, 0);
    if (Math.abs(sum - last.n) * 10 <= last.n) out.push({ at: last.at, of: figures.slice(0, -1).map((f) => f.at), total: last.n, off: last.n - sum });
  }
  return out;
}
