/**
 * From sounds to signs by the cheapest path.
 *
 * Every sign covers a stretch of the word. What it says wrongly costs as much as it is wrong in the mouth, what is left out
 * costs what the habits of the script make of it, and every sign costs the scribe a little. Syllable signs, letters,
 * consonants alone and signs with vowel marks all go through the same path; only prices and stock differ.
 */
import { distance, has, seg } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { isLong, isVowel, plainForm, shapeOf, splitSound } from './sounds.ts';
import type { ScriptKind, SignId, SpellingHabits } from './types.ts';

/** A sound sign as somebody reads it. */
export interface Value {
  sign: SignId;
  /** Bare sounds; '' for a sign that only says that no vowel follows. */
  form: Form;
  /** How common it is in writing, 0..1. */
  weight: number;
  /** A vowel mark, which needs a sign to sit on. */
  mark?: boolean;
  /** What it said before, or to those from whom it was taken. */
  was?: Form;
}

/** One way to write a stretch of sounds: a sign, or two that belong together. */
export interface Entry {
  signs: readonly SignId[];
  form: Form;
  weight: number;
  /** Beyond what the signs cost anyway. */
  price: number;
}

/** Signs for the sounds [from, to) of a word. */
export interface Piece {
  entry: Entry;
  from: number;
  to: number;
  /** One of its vowels is not read here. */
  mute: boolean;
  /** A closing sign that says the vowel before `from` once more. */
  tail?: true;
}

/** What it costs to say a wrong sound, times the distance of the two. */
const WRONG = 4;
/** What it costs to write one sign. */
const SIGN = 0.3;
/** Dearer than this no single sound may be. */
const TOO_WRONG = 2.3;

/**
 * r, its tap and its glide are one and the same to the table of distances. A people that has two of them does not think so, and
 * where there is a letter for each the school keeps them apart: such twins count as far from each other as o from u.
 */
const TWINS = 0.16;
const unlike = (a: number, b: number): number => (a === b ? 0 : distance(a, b) || TWINS);

const LETTERS: ReadonlySet<ScriptKind> = new Set(['abjad', 'alphabet']);

/** Which consonant signs can stand for a vowel in a script that has none for it: w for u, j for i, the throat for a. */
const MOTHERS: [number, (v: number) => number][] = [
  [seg('w'), (v) => (has(v, 'back') && has(v, 'round') ? (has(v, 'high') ? 0.15 : 0.3) : 9)],
  [seg('j'), (v) => (has(v, 'front') && !has(v, 'low') ? (has(v, 'high') ? 0.15 : 0.3) : 9)],
  [seg('ʔ'), (v) => (has(v, 'low') ? 0.25 : 0.7)],
  [seg('h'), (v) => (has(v, 'low') ? 0.35 : 0.8)],
];

/** Everything that can be written with a stock of signs: the signs themselves, marked signs, pairs of letters. */
export function entriesOf(values: readonly Value[], kind: ScriptKind, consonants: readonly number[]): Entry[] {
  const out: Entry[] = values.filter((v) => !v.mark && v.form !== '').map((v) => ({ signs: [v.sign], form: v.form, weight: v.weight, price: 0 }));
  if (kind === 'abugida') {
    const marks = values.filter((v) => v.mark);
    for (const e of out.slice()) {
      const c = shapeOf(e.form) === 'cv' ? e.form[0]! : shapeOf(e.form) === 'v' ? '' : undefined;
      if (c === undefined) continue;
      for (const m of marks) if (c + m.form !== '' && m.form !== e.form.slice(c.length)) out.push({ signs: [e.signs[0]!, m.sign], form: c + m.form, weight: m.weight * e.weight, price: -0.15 });
    }
  }
  if (LETTERS.has(kind)) {
    const letter = new Map(out.filter((e) => e.form.length === 1).map((e) => [e.form.charCodeAt(0), e]));
    for (const c of consonants) {
      if ([...letter.keys()].some((x) => !isVowel(x) && distance(x, c) < 0.13)) continue;
      const [a, b] = splitSound(c) ?? [0, 0];
      const x = letter.get(a);
      const y = letter.get(b);
      if (x && y) out.push({ signs: [x.signs[0]!, y.signs[0]!], form: String.fromCharCode(c), weight: 0.3, price: 0.15 });
    }
  }
  return out;
}

interface Candidate {
  entry: Entry;
  /** Price of its first sound against the one it is tried on. */
  first: number;
  /** Entered at its closing consonant: the vowel before it repeats what has been written. */
  tail: boolean;
}

export class Speller {
  readonly entries: readonly Entry[];
  readonly habits: SpellingHabits;
  readonly kind: ScriptKind;
  private readonly candidates = new Map<number, Candidate[]>();

  constructor(entries: readonly Entry[], habits: SpellingHabits, kind: ScriptKind) {
    this.entries = entries;
    this.habits = habits;
    this.kind = kind;
  }

  private for(s: number): Candidate[] {
    let list = this.candidates.get(s);
    if (list) return list;
    list = [];
    const vowel = isVowel(s);
    for (const entry of this.entries) {
      const f = entry.form;
      const c = f.charCodeAt(0);
      let first = WRONG * unlike(s, c);
      if (vowel && !isVowel(c) && this.kind === 'abjad' && f.length === 1) for (const [m, price] of MOTHERS) if (m === c) first = Math.min(first, price(s));
      // A vowel is no consonant, whatever the mouth does.
      if (vowel !== isVowel(c) && this.kind !== 'abjad') first += 1.2;
      if (first <= TOO_WRONG) list.push({ entry, first, tail: false });
      if (!vowel && f.length === 2 && isVowel(c) && !isVowel(f.charCodeAt(1))) {
        const last = WRONG * unlike(s, f.charCodeAt(1));
        if (last <= TOO_WRONG) list.push({ entry, first: last, tail: true });
      }
    }
    this.candidates.set(s, list);
    return list;
  }

  /** What it costs not to write the sound at `i`. */
  private skip(b: Form, form: Form, i: number): number {
    const c = b.charCodeAt(i);
    const next = i + 1 < b.length ? b.charCodeAt(i + 1) : 0;
    const { habits, kind } = this;
    if (isVowel(c)) {
      if (habits.vowels === 'all') return kind === 'abugida' ? 1.4 : 3.4;
      const edge = i === 0 ? 0.55 : next === 0 ? 0.5 : 0;
      if (habits.vowels === 'none') return i === 0 ? 0.35 : 0.03;
      return Math.max(edge, isLong(form.charCodeAt(i)) ? 0.5 : 0.04);
    }
    if (c === next) return habits.doubled === 'twice' ? 1.3 : 0.04;
    const weak = has(c, 'guttural');
    if (next !== 0 && isVowel(next)) return weak ? 0.9 : 3.4;
    if (kind !== 'abjad' && kind !== 'alphabet') {
      const soft = has(c, 'sonorant') || has(c, 'sibilant') || weak;
      if (habits.coda === 'left-out') return soft ? 0.2 : 0.75;
      return soft ? 1.5 : 1.9;
    }
    return weak ? 1 : 3.4;
  }

  /** Price of writing a bare consonant with a sign that has the vowel `v`. */
  private dummy(b: Form, i: number, v: number): number {
    const { dummy, coda } = this.habits;
    let want = typeof dummy === 'number' ? dummy : 0;
    if (dummy === 'after') for (let k = i + 1; k < b.length && want === 0; k++) if (isVowel(b.charCodeAt(k))) want = b.charCodeAt(k);
    if (want === 0) for (let k = i - 1; k >= 0 && want === 0; k--) if (isVowel(b.charCodeAt(k))) want = b.charCodeAt(k);
    for (let k = i + 1; k < b.length && want === 0; k++) if (isVowel(b.charCodeAt(k))) want = b.charCodeAt(k);
    return (coda === 'borrowed-vowel' ? 0.25 : 0.6) + Math.min(0.5, 1.5 * distance(want || v, v));
  }

  /**
   * The signs for `form` from the sound `start` on. `taste` decides between signs that do equally well: what is usual in
   * this word, what this scribe likes. After a word sign the first syllable sign may take up its last consonant again:
   * `again` allows it.
   */
  spell(form: Form, taste: (e: Entry) => number, start = 0, again = false): Piece[] {
    const b = plainForm(form);
    const n = b.length;
    const cost = new Float64Array(n + 1).fill(Infinity);
    const back: (Piece | number | undefined)[] = new Array(n + 1);
    cost[start] = 0;
    let first = start;
    if (again && start > 0 && start < n && isVowel(b.charCodeAt(start)) && !isVowel(b.charCodeAt(start - 1))) {
      cost[--first] = -0.2;
    }
    const reach = (to: number, c: number, how: Piece | number): void => {
      if (c < cost[to]! - 1e-9) {
        cost[to] = c;
        back[to] = how;
      }
    };
    for (let i = first; i < n; i++) {
      const c0 = cost[i]!;
      if (c0 === Infinity) continue;
      if (i >= start) reach(i + 1, c0 + this.skip(b, form, i), i);
      for (const { entry, first: price, tail } of this.for(b.charCodeAt(i))) {
        const f = entry.form;
        let c = c0 + price + entry.price + SIGN * entry.signs.length + taste(entry);
        if (tail) {
          // ka-ak for kak: the second sign says the vowel again.
          if (i === 0 || !isVowel(b.charCodeAt(i - 1))) continue;
          c += 0.02 + WRONG * distance(f.charCodeAt(0), b.charCodeAt(i - 1));
          reach(i + 1, c, { entry, from: i, to: i + 1, mute: false, tail: true });
          continue;
        }
        let p = i + 1;
        let ok = true;
        for (let k = 1; k < f.length && ok; k++) {
          const want = f.charCodeAt(k);
          if (!isVowel(want) && !isVowel(f.charCodeAt(k - 1))) while (p < n && isVowel(b.charCodeAt(p))) c += this.skip(b, form, p++);
          const got = p < n ? b.charCodeAt(p) : 0;
          if (got !== 0 && isVowel(got) === isVowel(want)) {
            const d = WRONG * unlike(got, want);
            if (d > TOO_WRONG) ok = false;
            c += d;
            p++;
          } else if (k === f.length - 1 && k === 1 && isVowel(want)) {
            // The sign has a vowel where the word has none.
            reach(p, c + this.dummy(b, i, want), { entry, from: i, to: p, mute: true });
            ok = false;
          } else ok = false;
        }
        if (ok) reach(p, c, { entry, from: i, to: p, mute: false });
      }
    }
    const out: Piece[] = [];
    for (let i = n; i > first; ) {
      const how = back[i];
      if (how === undefined) break;
      if (typeof how === 'number') i = how;
      else {
        out.push(how);
        i = how.from;
      }
    }
    return out.reverse();
  }
}
