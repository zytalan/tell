/**
 * How far a set of beliefs is supported, always beside what chance alone would give.
 *
 * Every number is computed twice: once for the notebook as it is and many times for notebooks in which the same values are
 * dealt out among the same signs at random. Nothing here says "right" or "wrong"; it says how surprised one should be. The
 * shuffles come from a stream with a name, so the same notebook gets the same answer.
 */
import { quantile, Rng } from '../kernel/index.ts';
import { similarity } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { carry } from './notebook.ts';
import { lexis } from './lexis.ts';
import { keyOf } from './texts.ts';
import type { Evidence, Fact, Notebook, Text, TypeId, Value, Weight } from './types.ts';

const SHUFFLES = 40;

function weight(what: string, of: number, count: (values: Notebook['values']) => number, n: Notebook, moved: (v: Value) => boolean): Weight {
  const found = count(n.values);
  const chance: number[] = [];
  const types = [...n.values.keys()].filter((t) => moved(n.values.get(t)!.value)).sort((a, b) => a - b);
  for (let k = 0; k < SHUFFLES; k++) {
    const dealt = Rng.of('weigh', what, k).shuffle(types.map((t) => n.values.get(t)!));
    const values = new Map(n.values);
    types.forEach((t, i) => values.set(t, dealt[i]!));
    chance.push(count(values));
  }
  return { what, found, of, chance: [quantile(chance, 0.05), quantile(chance, 0.95)], luck: chance.filter((x) => x >= found).length / SHUFFLES };
}

const isSound = (v: Value): boolean => v.t === 'sound';

/** The sounds of a word under some values, or undefined where a sign is silent or says a word. */
function soundOf(types: readonly TypeId[], values: Notebook['values']): Form | undefined {
  let out = '';
  for (const t of types) {
    const v = values.get(t)?.value;
    if (v === undefined || (v.t !== 'sound' && v.t !== 'class')) return undefined;
    if (v.t === 'sound') out += v.form;
  }
  return out;
}

/** How alike two words must sound to be taken for one. Short words are alike by chance all the time, so they must be nearly the same. */
const alike = (a: Form, b: Form): boolean => similarity(a, b) >= Math.min(0.96, 0.7 + 1 / Math.min(a.length, b.length));

/** Only so many words of the texts are looked at, the most frequent first: enough to tell, and it has to be done forty times over. */
const LOOKED = 240;

/**
 * How many different words of the texts sound like a word that is known. Endings are no hindrance: the known word may be
 * found at the beginning of the longer one.
 */
export function weighWords(e: Evidence, texts: readonly Text[], n: Notebook): Weight {
  const known = [...e.words.map((w) => w.form), ...e.mounds.flatMap((m) => (m.name ? [m.name] : []))].filter((f) => f.length >= 3 && f.length <= 14);
  const near = new Map<Form, boolean>();
  const sounds = (f: Form): boolean => {
    let hit = near.get(f);
    if (hit === undefined) {
      hit = f.length >= 3 && known.some((k) => (Math.abs(k.length - f.length) <= 3 && alike(f, k)) || (f.length > k.length + 1 && k.length >= 4 && alike(f.slice(0, k.length), k)));
      near.set(f, hit);
    }
    return hit;
  };
  const readable = lexis(texts).filter((x) => x.types.length >= 2 && soundOf(x.types, n.values) !== undefined).slice(0, LOOKED);
  return weight('words that sound like words you know', readable.length, (values) => readable.filter((x) => sounds(soundOf(x.types, values)!)).length, n, isSound);
}

/** Figures of a text in order, with their values under the notebook. */
const figuresOf = (t: Text): TypeId[][] => t.words.filter((w) => w.figure && !w.types.includes(-1)).map((w) => w.types);

/** How many texts end, or have somewhere, a figure that is the sum of those before it. */
export function addsUp(figures: readonly TypeId[][], n: (t: TypeId) => number): boolean {
  const v = figures.map((f) => f.reduce((a, t) => a + n(t), 0));
  let sum = v[0] ?? 0;
  for (let i = 1; i < v.length; i++) {
    if (i >= 2 && v[i] === sum) return true;
    sum += v[i]!;
  }
  return false;
}

export function weighSums(texts: readonly Text[], n: Notebook): Weight {
  const lists = texts.map(figuresOf).filter((f) => f.length >= 3);
  const isNum = (v: Value): boolean => v.t === 'num';
  return weight('lists whose total is the sum of the rest', lists.length, (values) => lists.filter((f) => addsUp(f, (t) => { const v = values.get(t)?.value; return v?.t === 'num' ? v.n : 0; })).length, n, isNum);
}

/**
 * Two words that differ in one sign and stand between the same neighbours are most likely two spellings of one word. How
 * many such pairs are read nearly alike?
 */
export function weighSpellings(texts: readonly Text[], n: Notebook): Weight {
  const byPlace = new Map<string, TypeId[][]>();
  for (const t of texts)
    t.words.forEach((w, i) => {
      if (w.figure || w.types.length < 2 || w.types.includes(-1)) return;
      const a = t.words[i - 1], b = t.words[i + 1];
      if (!a || !b || a.figure || b.figure) return;
      const key = `${keyOf(a.types)}_${keyOf(b.types)}`;
      const list = byPlace.get(key) ?? byPlace.set(key, []).get(key)!;
      if (!list.some((x) => keyOf(x) === keyOf(w.types))) list.push(w.types);
    });
  const pairs = new Map<string, [TypeId[], TypeId[]]>();
  for (const list of byPlace.values())
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i]!, list[j]!];
        if (a.length === b.length && a.length >= 3 && a.filter((t, k) => t !== b[k]).length === 1) pairs.set(`${keyOf(a)}/${keyOf(b)}`, [a, b]);
      }
  const all = [...pairs.values()];
  return weight('pairs of spellings that are read alike', all.length, (values) => all.filter(([a, b]) => {
    const x = soundOf(a, values), y = soundOf(b, values);
    return x !== undefined && y !== undefined && similarity(x, y) >= 0.88;
  }).length, n, isSound);
}

/**
 * Whether endings are endings: of the stems found with one of them, how many are found with another as well. Chance is
 * the same count for words cut at the same places and put together anew.
 */
export function weighEndings(texts: readonly Text[], n: Notebook): Weight {
  const words = lexis(texts).filter((x) => x.types.length >= 2).map((x) => x.key);
  const endings = [...n.endings.keys()];
  const count = (list: readonly string[]): number => {
    const stems = new Map<string, Set<string>>();
    for (const w of list) for (const x of ['', ...endings]) if (x === '' || w.endsWith(`-${x}`)) {
      const stem = x === '' ? w : w.slice(0, w.length - x.length - 1);
      (stems.get(stem) ?? stems.set(stem, new Set()).get(stem)!).add(x);
    }
    return [...stems.values()].filter((s) => s.size >= 2).length;
  };
  const found = count(words);
  const cut = words.map((w) => { const k = w.lastIndexOf('-'); return [w.slice(0, k), w.slice(k + 1)] as const; });
  const chance: number[] = [];
  for (let k = 0; k < SHUFFLES; k++) {
    const last = Rng.of('weigh', 'endings', k).shuffle(cut.map((c) => c[1]));
    chance.push(count(cut.map(([a], i) => `${a}-${last[i]!}`)));
  }
  return { what: 'stems that take more than one of the endings', found, of: words.length, chance: [quantile(chance, 0.05), quantile(chance, 0.95)], luck: chance.filter((x) => x >= found).length / SHUFFLES };
}

/** How many equations the sound laws of the notebook explain; chance pairs the words anew. */
export function weighLaws(e: Evidence, texts: readonly Text[], n: Notebook, from: number, to: number): Weight {
  const words = new Map(lexis(texts).map((x) => [x.key, x.types]));
  const laws = n.laws.filter((l) => l.from === from && l.to === to);
  const pairs = n.equations.flatMap((q) => {
    const a = words.get(q.word);
    const b = q.known !== undefined ? e.words[q.known] : undefined;
    const sound = a && soundOf(a, n.values);
    return sound && b && b.source === to ? [[carry(sound, laws), b.form] as const] : [];
  });
  const same = (a: Form, b: Form): boolean => similarity(a, b) > 0.93;
  const chance = Array.from({ length: SHUFFLES }, (_, k) => {
    const other = Rng.of('weigh', 'laws', k).shuffle(pairs.map((p) => p[1]));
    return pairs.filter(([a], i) => same(a, other[i]!)).length;
  });
  const found = pairs.filter(([a, b]) => same(a, b)).length;
  return { what: 'equations that the sound laws explain', found, of: pairs.length, chance: [quantile(chance, 0.05), quantile(chance, 0.95)], luck: chance.filter((x) => x >= found).length / SHUFFLES };
}

/** How many of the statements "this before that" can stand in one order; chance turns each of them round or not. */
export function weighOrder(facts: readonly Fact[]): Weight {
  const pairs = facts.flatMap((f) => (f.t === 'before' ? [[f.a, f.b] as const] : []));
  const count = (list: readonly (readonly [string, string])[]): number => {
    // As many as go together, taken one after the other: a statement that closes a circle is left out.
    const after = new Map<string, Set<string>>();
    const reaches = (a: string, b: string, seen = new Set<string>()): boolean => {
      if (a === b) return true;
      if (seen.has(a)) return false;
      seen.add(a);
      return [...(after.get(a) ?? [])].some((x) => reaches(x, b, seen));
    };
    let n = 0;
    for (const [a, b] of list) {
      if (reaches(b, a)) continue;
      (after.get(a) ?? after.set(a, new Set()).get(a)!).add(b);
      n++;
    }
    return n;
  };
  const found = count(pairs);
  const chance = Array.from({ length: SHUFFLES }, (_, k) => {
    const rng = Rng.of('weigh', 'order', k);
    return count(pairs.map(([a, b]) => (rng.chance(0.5) ? [a, b] : [b, a])));
  });
  return { what: 'statements of what came before what that fit one order', found, of: pairs.length, chance: [quantile(chance, 0.05), quantile(chance, 0.95)], luck: chance.filter((x) => x >= found).length / SHUFFLES };
}

/** All of it, for the margin of the page. Kept apart from reading, which has to be quick. */
export const weighAll = (e: Evidence, texts: readonly Text[], n: Notebook): Weight[] =>
  [weighWords(e, texts, n), weighSums(texts, n), weighSpellings(texts, n), weighEndings(texts, n), weighOrder(n.facts)].filter((w) => w.of > 0);

/** One line, as the interface would say it. */
export const inWords = (w: Weight): string => `${w.found} of ${w.of} ${w.what}; dealt out at random ${Math.round(w.chance[0])} to ${Math.round(w.chance[1])}`;

