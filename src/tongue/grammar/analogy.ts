/**
 * Analogy: "dog : dogs = x : ?".
 *
 * Nobody learns the forms of a rare or new word one by one. People take a word that sounds like it, look at what is done to
 * that one, and do the same. So whenever a word is given an ending that has been bound for a long time, the change is read
 * off words that have inherited it, with everything the sound laws have made of it, and carried over: an ending, a changed
 * vowel, a consonant that has come back. Many old words vote, the more alike they sound to the new one the louder.
 */
import { dexp } from '../../kernel/index.ts';
import { STRESS_BIT, distance, stressIndex } from '../phon/index.ts';
import type { Form } from '../types.ts';
import { isVowel, meet } from './join.ts';

const chr = (code: number): string => String.fromCharCode(code);
const plain = (code: number): number => code & ~STRESS_BIT;

// ---------------------------------------------------------------------------------------------------------------
// Lining up a word with its inflected form
// ---------------------------------------------------------------------------------------------------------------

const SIZE = 64;
const cost = new Float64Array(SIZE * SIZE);

/** Price of one sound for another within the forms of one word. Vowels do not turn into consonants, except next door. */
function swap(a: number, b: number): number {
  const x = plain(a);
  const y = plain(b);
  if (x === y) return 0;
  const d = distance(x, y);
  if (d === 0) return 0.1;
  if (isVowel(x) !== isVowel(y)) return d < 0.5 ? 0.5 + d : 9;
  return 0.35 + (isVowel(x) ? 0.7 : 1) * d;
}

/** Fills the table of costs of turning the first i sounds of `a` into the first j of `b`; read backwards with `back`. */
function measure(a: Form, b: Form, back = false): void {
  const n = Math.min(a.length, SIZE - 1);
  const m = Math.min(b.length, SIZE - 1);
  for (let j = 0; j <= m; j++) cost[j] = j;
  for (let i = 1; i <= n; i++) {
    cost[i * SIZE] = i;
    const x = a.charCodeAt(back ? a.length - i : i - 1);
    for (let j = 1; j <= m; j++) {
      const diagonal = cost[(i - 1) * SIZE + j - 1]! + swap(x, b.charCodeAt(back ? b.length - j : j - 1));
      const gone = cost[(i - 1) * SIZE + j]! + 1;
      const come = cost[i * SIZE + j - 1]! + 1;
      cost[i * SIZE + j] = Math.min(diagonal, gone, come);
    }
  }
}

/**
 * For each sound of `a` the position in `b` that continues it, or -1. When there are two ways, new sounds are taken to
 * stand at the end, or with `front` at the beginning.
 */
export function continued(a: Form, b: Form, front = false): Int16Array {
  measure(a, b);
  const out = new Int16Array(a.length).fill(-1);
  let i = Math.min(a.length, SIZE - 1);
  let j = Math.min(b.length, SIZE - 1);
  while (i > 0 && j > 0) {
    const here = cost[i * SIZE + j]!;
    const come = Math.abs(cost[i * SIZE + j - 1]! + 1 - here) < 1e-9;
    const diagonal = Math.abs(cost[(i - 1) * SIZE + j - 1]! + swap(a.charCodeAt(i - 1), b.charCodeAt(j - 1)) - here) < 1e-9;
    if (come && !(front && diagonal)) j--;
    else if (diagonal) {
      out[i - 1] = j - 1;
      i--;
      j--;
    } else i--;
  }
  return out;
}

/**
 * Where an ending begins in a word: the cut that leaves on one side what looks most like the word without the ending and
 * on the other what looks most like one of the shapes of the ending. The length of the word when nothing is left of it.
 * For a prefix, the place where it stops.
 */
export function seam(word: Form, made: Form, affix: readonly Form[], front: boolean): number {
  const m = Math.min(made.length, SIZE - 1);
  measure(word, made, front);
  const row = Math.min(word.length, SIZE - 1) * SIZE;
  const stem: number[] = [];
  for (let j = 0; j <= m; j++) stem.push(cost[row + j]!);
  const rest = new Array<number>(m + 1).fill(Infinity);
  for (const f of affix) {
    measure(f, made, !front);
    const last = Math.min(f.length, SIZE - 1) * SIZE;
    for (let j = 0; j <= m; j++) rest[j] = Math.min(rest[j]!, cost[last + j]!);
  }
  let best = m;
  let least = Infinity;
  // Of two equally good cuts the one that leaves the stem whole.
  for (let j = m; j >= 0; j--) {
    const c = stem[j]! + rest[m - j]!;
    if (c < least - 1e-9) {
      least = c;
      best = j;
    }
  }
  return front ? made.length - best : best;
}

// ---------------------------------------------------------------------------------------------------------------
// Where a sound stands
// ---------------------------------------------------------------------------------------------------------------

/**
 * Places in a word that can be found again in another word: the last vowel, the first of two consonants before it.
 * Counted from the end for endings, from the beginning for prefixes.
 */
function places(form: Form, fromEnd: boolean): Int32Array {
  const n = form.length;
  const out = new Int32Array(n);
  let vowels = 0;
  const at = (k: number): number => (fromEnd ? n - 1 - k : k);
  for (let k = 0; k < n; ) {
    if (isVowel(form.charCodeAt(at(k)))) {
      out[at(k)] = vowels++ << 8;
      k++;
      continue;
    }
    let size = 0;
    while (k + size < n && !isVowel(form.charCodeAt(at(k + size)))) size++;
    for (let m = 0; m < size; m++) out[at(k + m)] = 0x10000 | (vowels << 8) | (Math.min(size, 15) << 4) | Math.min(m, 15);
    k += size;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// What happens to a word
// ---------------------------------------------------------------------------------------------------------------

/** A sound that is changed, lost, or gets something put before it. */
interface Touch {
  place: number;
  code: number;
  to: string;
  before: string;
}

type Accent = { t: 'stays' } | { t: 'none' } | { t: 'place'; place: number } | { t: 'tail'; k: number } | { t: 'head'; k: number };

/** The difference between a word and one of its inflected forms, in terms that apply to other words. */
class Change {
  readonly touches: Touch[] = [];
  readonly head: string;
  readonly tail: string;
  private readonly accent: Accent;

  constructor(
    readonly base: Form,
    made: Form,
    private readonly fromEnd: boolean,
  ) {
    const to = continued(base, made, !fromEnd);
    const where = places(base, fromEnd);
    const first = to.findIndex((j) => j >= 0);
    let last = -1;
    for (let i = 0; i < to.length; i++) if (to[i]! >= 0) last = i;
    const strip = (s: string): string => [...s].map((ch) => chr(plain(ch.charCodeAt(0)))).join('');
    // Nothing of the old word is left to line up: the new one stands as a whole.
    this.head = first < 0 ? '' : strip(made.slice(0, to[first]!));
    this.tail = first < 0 ? strip(made) : strip(made.slice(to[last]! + 1));
    let next = first < 0 ? made.length : to[first]!;
    for (let i = 0; i < base.length; i++) {
      const j = to[i]!;
      const code = base.charCodeAt(i);
      if (j < 0) {
        this.touches.push({ place: where[i]!, code, to: '', before: '' });
        continue;
      }
      const before = strip(made.slice(next, j));
      next = j + 1;
      const now = plain(made.charCodeAt(j));
      if (now !== plain(code) || before !== '') this.touches.push({ place: where[i]!, code, to: chr(now), before });
    }
    this.accent = accentOf(base, made, to, where, this.head.length, this.tail.length);
  }

  /** The same done to another word, or null when it has nothing in the place where the change happens. */
  apply(form: Form, where: Int32Array): Form | null {
    const n = form.length;
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(chr(plain(form.charCodeAt(i))));
    let accent = stressIndex(form);
    const starts: number[] = [];
    for (const t of this.touches) {
      const i = where.indexOf(t.place);
      if (i < 0) return null;
      const code = form.charCodeAt(i);
      if (t.to !== chr(plain(t.code))) {
        // Whether a vowel weakens or is lost depends on the accent, so the accent has to agree too.
        if (code !== t.code) return null;
        out[i] = t.to;
      } else if (isVowel(code) !== isVowel(t.code)) return null;
      if (t.before !== '') out[i] = t.before + out[i]!;
    }
    let s = this.head;
    for (let i = 0; i < n; i++) {
      starts.push(s.length + out[i]!.length - 1);
      s += out[i]!;
    }
    const tail = s.length;
    s += this.tail;
    if (accent >= 0) accent = out[accent]! === '' ? -1 : starts[accent]!;
    const a = this.accent;
    if (a.t === 'none') return s;
    if (a.t === 'tail') accent = tail + a.k;
    else if (a.t === 'head') accent = a.k;
    else if (a.t === 'place') {
      const i = where.indexOf(a.place);
      if (i >= 0 && out[i] !== '') accent = starts[i]!;
    }
    if (accent < 0 || accent >= s.length || !isVowel(s.charCodeAt(accent))) return s;
    return s.slice(0, accent) + chr(s.charCodeAt(accent) | STRESS_BIT) + s.slice(accent + 1);
  }

  /** What is simply added, when nothing else happens. */
  get addition(): string | null {
    return this.touches.length === 0 && (this.head !== '' || this.tail !== '') ? `${this.head}\0${this.tail}` : null;
  }
}

function accentOf(base: Form, made: Form, to: Int16Array, where: Int32Array, head: number, tail: number): Accent {
  const j = stressIndex(made);
  if (j < 0) return { t: 'none' };
  const i = stressIndex(base);
  if (i >= 0 && to[i] === j) return { t: 'stays' };
  if (j < head) return { t: 'head', k: j };
  if (j >= made.length - tail) return { t: 'tail', k: j - (made.length - tail) };
  const k = to.indexOf(j);
  return k < 0 ? { t: 'stays' } : { t: 'place', place: where[k]! };
}

// ---------------------------------------------------------------------------------------------------------------
// Voting
// ---------------------------------------------------------------------------------------------------------------

/** How much two words sound alike at the end that matters. About 6 for the same last three sounds, below 0 for strangers. */
function alike(a: Form, b: Form, fromEnd: boolean): number {
  let s = 0;
  const reach = Math.min(3, a.length, b.length);
  for (let k = 0; k < reach; k++) {
    const x = plain(a.charCodeAt(fromEnd ? a.length - 1 - k : k));
    const y = plain(b.charCodeAt(fromEnd ? b.length - 1 - k : k));
    const weight = k === 0 ? 3 : k === 1 ? 1.4 : 0.6;
    if (x === y) s += weight;
    else if (isVowel(x) !== isVowel(y)) {
      // An ending that goes on a vowel is not the one that goes on a consonant.
      s -= k === 0 ? 4 : 0;
      break;
    } else s += weight * 0.55 * (1 - Math.min(1, 2 * distance(x, y)));
  }
  const va = vowels(a);
  const vb = vowels(b);
  if (Math.min(va, 3) === Math.min(vb, 3)) s += 0.6;
  return s;
}

function vowels(f: Form): number {
  let n = 0;
  for (let i = 0; i < f.length; i++) if (isVowel(f.charCodeAt(i))) n++;
  return n;
}

export interface Example {
  base: Form;
  made: Form;
  weight: number;
}

/** How many of the words that sound most like a new one are asked what is done to them. */
const NEAREST = 10;

/** What a marker does to words, as old words show it. */
export class Pattern {
  private readonly examples: readonly Example[];
  /** What happens to each of the examples, found out when somebody asks. Most markers are put on one or two new words. */
  private readonly changes: Change[] = [];
  private readonly fromEnd: boolean;
  private readonly known = new Map<Form, Form>();
  private readonly alone: [head: string, tail: string];

  /** `usual`: the marker by itself, for the case that no old word is left to show what to do. */
  constructor(examples: readonly Example[], side: 'prefix' | 'suffix', usual: [head: string, tail: string]) {
    this.fromEnd = side === 'suffix';
    this.examples = examples;
    this.alone = usual;
  }

  apply(form: Form): Form {
    let out = this.known.get(form);
    if (out === undefined) this.known.set(form, (out = this.work(form, 1.25, NEAREST)));
    return out;
  }

  /** What a learner would expect, who goes by what most words do and has no ear yet for the few that are like this one. */
  regular(form: Form): Form {
    return this.work(form, 0.4, Infinity);
  }

  private change(i: number): Change {
    return (this.changes[i] ??= new Change(this.examples[i]!.base, this.examples[i]!.made, this.fromEnd));
  }

  private work(form: Form, closeness: number, most: number): Form {
    const near = this.examples.map((e, i) => ({ i, near: alike(form, e.base, this.fromEnd) })).filter((x) => x.near >= 0);
    if (near.length > most) near.sort((a, b) => b.near - a.near || a.i - b.i).splice(most);
    const where = places(form, this.fromEnd);
    const votes = new Map<Form, number>();
    let best: Form | null = null;
    let least = 0;
    for (const { i, near: n } of near) {
      const made = this.change(i).apply(form, where);
      if (made === null) continue;
      const v = (votes.get(made) ?? 0) + this.examples[i]!.weight * dexp(closeness * n);
      votes.set(made, v);
      if (v > least) {
        least = v;
        best = made;
      }
    }
    if (best !== null) return best;
    const [head, tail] = this.plain();
    return meet(head, meet(form, tail));
  }

  /** What is simply added to most words. */
  private plain(): [head: string, tail: string] {
    const added = new Map<string, number>();
    let best = '';
    let most = 0;
    this.examples.forEach((e, i) => {
      const a = this.change(i).addition;
      if (a === null) return;
      const w = (added.get(a) ?? 0) + e.weight;
      added.set(a, w);
      if (w > most) [best, most] = [a, w];
    });
    return most > 0 ? (best.split('\0') as [string, string]) : this.alone;
  }
}
