/**
 * The solver. Everything that may be known of words of the texts is weighed together: the name of this mound may be that
 * word, "year" this other one. An equation lays the signs of an old word beside the sounds that the word has today. One
 * equation alone says nothing: whatever the signs meant, it can be so. Evidence begins where a sign stands in two of them,
 * for then both stretches of sound must go back to one.
 *
 * What is explained are the words of today, given the texts: each of them (`Item`) comes from one word of the texts or from
 * none of them. The other way round, asking for each word of the texts what it is today, goes wrong: texts are full of words
 * that resemble each other, and the best explanation of ten that begin alike would be that all are the name of one mound.
 *
 * What a sign says is never decided in the search. For every sign all values are kept that it may have, and the evidence of a
 * set of equations is the sum over all of them:
 *
 *     sum over signs of  ln sum over old values v of  P(v) times the product of K(stretch | v)
 *     less the chance of these words in the language of today by themselves
 *
 * K is what becomes of sounds in some thousand years (`drift.ts`), sharpened in two ways by regularity: what a sign has
 * become once it will mostly have become again, and what an old sound has become under one sign it has mostly become under
 * others. "From no word of these texts" is an answer like the others. The search goes from item to item and chooses anew, by
 * chance in proportion to the evidence, hot at first and cooler later (Gibbs), from many beginnings.
 */
import { dexp, dlog, dpow, Rng } from '../kernel/index.ts';
import { has, SEG_MASK, segs } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { consonants, vowels } from './drift.ts';
import type { ScriptGuess } from './solve.ts';

/** A word of the texts, in the signs of the board. */
export interface Old {
  signs: readonly number[];
  /** Words that begin with one class sign are of one kind. */
  kind?: number;
  /** Forms of one word (an ending more, a sign otherwise) carry one number. They can stand for one thing only. */
  same?: number;
}

/** A word somebody knows, or the name of a mound, as it is said today. */
export interface Item {
  list: number;
  form: Form;
  /** Words of the texts that it may come from, each with its chance before anything is read. What is missing to 1 is the chance that it is in no text. */
  options: readonly { word: number; p: number }[];
  /** The name of a town: such names tell each other by which class sign they are found. */
  name?: boolean;
  /** Words of one meaning in several lists may go back to one word. */
  means?: number;
  /** The same name as an item before it, which may stand in the texts in more than one form. */
  again?: boolean;
}

/** The row of signs beside a rhyme that may be the row as it was once said aloud, worn down in many mouths. */
export interface Song {
  /** In whose language it is said today. */
  list: number;
  /** Beat by beat, line by line. */
  lines: readonly (readonly Form[])[];
  /** The signs of the board in the order of the school, -1 where one is missing, and the places where a line begins. */
  row: readonly number[];
  breaks: readonly number[];
  /** Chance that the rhyme is this row at all, before anything is read. */
  sure: number;
}

export interface Board {
  signs: number;
  words: readonly Old[];
  items: readonly Item[];
  lists: number;
  kind: ScriptGuess;
  /** Per sign the chance that it is not read at all: a class sign. */
  silent?: ArrayLike<number>;
  songs?: readonly Song[];
  /** Per list words of the language, from which one sees how common each sound is in it. */
  voice?: readonly (readonly Form[])[];
}

/** What kinds of values signs have: whether there is a consonant before, a vowel, a consonant behind. */
const SHAPES: readonly [on: number, v: number, co: number][] = [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 0, 0], [1, 1, 1]];
const USUAL: Readonly<Record<ScriptGuess, readonly number[]>> = {
  syllabary: [0.7, 0.14, 0.08, 0.05, 0.03],
  'words-and-syllables': [0.7, 0.14, 0.08, 0.05, 0.03],
  marked: [0.45, 0.2, 0.03, 0.3, 0.02],
  letters: [0.03, 0.34, 0.01, 0.61, 0.01],
  consonants: [0.02, 0.05, 0.01, 0.91, 0.01],
};
/** A sign that is something else altogether: a word sign, two signs taken for one. */
const ODD = 0.04;
/** How firmly one sign keeps to what it has become once: so many words the general knowledge is worth against it. */
const FIRM = 1.3;
/** The same for one old sound under different signs. */
const LAWFUL = 5;
/** Signs before and behind the known word: beginnings, a first vowel that all words have lost, and endings. Names have few of these. */
const HEAD = [0.83, 0.15, 0.02];
const TAIL = [0.62, 0.22, 0.11, 0.04, 0.01];
const TAIL_NAME = [0.8, 0.13, 0.05, 0.015, 0.005];
/** Sounds of today that no sign answers: within the word, and before and behind it, the first and each further one. */
const INSIDE = 0.05;
const BEFORE = [0.05, 0.3] as const;
const BEHIND = [0.1, 0.45] as const;
/**
 * How a rhyme walks along the row. Within a line it goes from sign to sign; a beat may be lost, two may have changed places,
 * two or three have become a word. At the end of a line it goes on with the next one, but in two or three thousand years a
 * line is lost now and then, or two change places. The first line is hardly ever lost. Counted over rhymes of other worlds.
 */
const WALK = { next: 0.92, skip: [0.04, 0.014], back: 0.012, stray: 0.014, gap: 0.45 } as const;
const TURN = { next: 0.62, skip: [0.05, 0.02], line: 0.24, stray: 0.07, less: 0.55 } as const;
const START = { next: 0.8, line: 0.14, stray: 0.06 } as const;
/** A beat that means something today has mostly become it: then it says nothing of its sign. */
const NONSENSE = 0.05;

interface Seen {
  list: number;
  first: number;
  on: number;
  v: number;
  co: number;
}

interface Laid {
  length: number;
  /** Stretch that begins at j and has k sounds: its number, or -1. */
  raws: Int32Array;
  /** Per sound: its chance as an insertion. */
  loose: Float64Array;
  /** ln of the chance of the word by itself. */
  alone: number;
}

/** A beat of a rhyme: how it may come from the value of one sign. Each way a stretch of it, and the chance of the rest over the chance of the whole beat alone. */
interface Beat {
  /** Begins a line. */
  head: boolean;
  ways: { raw: number; first: number; p: number; from: number; to: number }[];
}

export interface Match {
  option: number;
  /** For each sign of the word the stretch of the item it stands for, or undefined where it answers nothing. */
  cut: ([from: number, to: number] | undefined)[];
}

export class Joint {
  readonly b: Board;
  /** Old and new sounds: consonants and vowels by quality, from 1. */
  readonly cons: number[];
  readonly vows: number[];
  private readonly C: number;
  private readonly V: number;
  private readonly laid: Laid[];
  private readonly parses: [number, number, number][][] = [];
  private readonly prior: { c: Float64Array; v: Float64Array };
  private readonly share: { c: Float64Array; v: Float64Array }[];
  /** General knowledge fitted to each list, by place (first in the word or not), and as the equations have bent it. */
  private readonly general: { on: [Float64Array, Float64Array]; v: Float64Array; co: Float64Array }[];
  private laws: { on: [Float64Array, Float64Array]; v: Float64Array; co: Float64Array }[];
  private readonly usual: number[];
  private readonly slips: { vowel: number; coda: number; onset: number };
  /** What has been laid beside each sign. */
  private readonly seen: Seen[][];
  private readonly emission: (Float64Array | undefined)[];
  private readonly free: (Float64Array | undefined)[];
  readonly choice: Int32Array;
  /** What the laws have been bent by, in nats. */
  private price = 0;
  private readonly stretch: (Seen | undefined)[][];
  private readonly cuts: Match['cut'][];
  private readonly shape: Float64Array;
  private readonly prior_: Float64Array;
  /** Per kind of word how many names of towns have been found in it. */
  private readonly towns: Int32Array;
  private readonly kinds: number;
  /** Per word, all its forms together, the items that are laid beside it. */
  private readonly claims: number[][];
  private readonly beats: Beat[][];
  /** Per rhyme the chance of each turn at the end of a line, from place to place. */
  private readonly turns: Float64Array[];
  /** Per rhyme the place in the row for each beat, or nothing if it is not this row. */
  readonly walks: (Int32Array | undefined)[];
  /** What each beat says of the sign it stands for. Nothing if it has become a word. */
  private readonly heard: (Seen | undefined)[][];

  constructor(b: Board) {
    this.b = b;
    const c = new Set<number>(segs('p b t d k ɡ m n s l r w j')), v = new Set<number>(segs('a e i o u').map((x) => x & ~3));
    const songs = b.songs ?? [];
    for (const form of [...b.items.map((x) => x.form), ...songs.flatMap((x) => x.lines.flat()), ...(b.voice ?? []).flat()])
      for (let i = 0; i < form.length; i++) {
        const id = form.charCodeAt(i) & SEG_MASK;
        if (has(id, 'syllabic')) v.add(id & ~3);
        else c.add(id);
      }
    this.cons = [...c].sort((x, y) => x - y);
    this.vows = [...v].sort((x, y) => x - y);
    this.C = this.cons.length + 1;
    this.V = this.vows.length + 1;
    const conOf = new Map(this.cons.map((x, i) => [x, i + 1])), vowOf = new Map(this.vows.map((x, i) => [x, i + 1]));
    // How common sounds are in each list, and how consonants and vowels follow each other there.
    this.share = [];
    const step: Float64Array[] = [];
    const pc = new Float64Array(this.C), pv = new Float64Array(this.V);
    for (let l = 0; l < b.lists; l++) {
      const cs = new Float64Array(this.C), vs = new Float64Array(this.V), st = new Float64Array(9).fill(0.5);
      let nc = 0, nv = 0;
      const said = b.voice?.[l] ?? [];
      for (const form of said.length > 0 ? said : b.items.flatMap((x) => (x.list === l ? [x.form] : []))) {
        let was = 0;
        for (let i = 0; i < form.length; i++) {
          const id = form.charCodeAt(i) & SEG_MASK;
          const syl = has(id, 'syllabic');
          if (syl) [vs[vowOf.get(id & ~3)!]! += 1, nv++];
          else [cs[conOf.get(id)!]! += 1, nc++];
          st[was * 3 + (syl ? 2 : 1)]!++;
          was = syl ? 2 : 1;
        }
        st[was * 3]!++;
      }
      for (let i = 1; i < this.C; i++) [cs[i]! /= Math.max(1, nc), pc[i]! += cs[i]! / b.lists];
      for (let i = 1; i < this.V; i++) [vs[i]! /= Math.max(1, nv), pv[i]! += vs[i]! / b.lists];
      for (let i = 0; i < 3; i++) { const s = st[i * 3]! + st[i * 3 + 1]! + st[i * 3 + 2]!; for (let j = 0; j < 3; j++) st[i * 3 + j]! /= s; }
      this.share.push({ c: cs, v: vs });
      step.push(st);
    }
    const even = (p: Float64Array): Float64Array => { let s = 0; for (let i = 1; i < p.length; i++) s += p[i]! += 0.35 / p.length; for (let i = 1; i < p.length; i++) p[i]! /= s; return p; };
    this.prior = { c: even(pc), v: even(pv) };
    this.general = this.share.map((s) => {
      const later = consonants(this.cons, s.c, false);
      return { on: [consonants(this.cons, s.c, true), later], v: vowels(this.vows, s.v), co: later };
    });
    this.laws = this.general;
    this.usual = [...USUAL[b.kind]];
    this.slips = b.kind === 'consonants' ? { vowel: 0.7, coda: 0.03, onset: 0.02 } : { vowel: 0.07, coda: 0.12, onset: 0.03 };
    const rawOf = new Map<string, number>();
    const rawFor = (x: readonly number[]): number => {
      const parses = parse(x);
      if (parses.length === 0) return -1;
      const key = x.join();
      let r = rawOf.get(key);
      if (r === undefined) [rawOf.set(key, (r = this.parses.length)), this.parses.push(parses)];
      return r;
    };
    const inCode = (form: Form): number[] => Array.from({ length: form.length }, (_, i) => { const id = form.charCodeAt(i) & SEG_MASK; return has(id, 'syllabic') ? -vowOf.get(id & ~3)! : conOf.get(id)!; });
    /** ln of the chance of some sounds as the list has them, from the beginning to the end of a word. */
    const by = (list: number) => (x: readonly number[]): number => {
      const s = this.share[list]!, st = step[list]!;
      let sum = 0, was = 0;
      for (const y of x) {
        const now = y > 0 ? 1 : 2;
        sum += dlog(st[was * 3 + now]! * Math.max(1e-4, y > 0 ? s.c[y]! : s.v[-y]!));
        was = now;
      }
      return sum + dlog(st[was * 3]!);
    };
    const before = this.share.map(() => new Affixes());
    this.laid = b.items.map(({ list, form, again }) => {
      const m = form.length;
      const code = inCode(form);
      const raws = new Int32Array((m + 1) * 4).fill(-1);
      for (let j = 0; j <= m; j++)
        for (let k = 0; k <= 3 && j + k <= m; k++) raws[j * 4 + k] = rawFor(code.slice(j, j + k));
      const s = this.share[list]!, plain = by(list);
      const loose = Float64Array.from(code, (x) => (x > 0 ? 0.55 * s.c[x]! : 0.45 * s.v[-x]!));
      return { length: m, raws, loose, alone: again ? plain(code) : before[list]!.chance(code, plain) };
    });
    const letters = b.kind === 'letters' || b.kind === 'consonants';
    this.beats = songs.map(({ list, lines }) => lines.flatMap((line) => line.map((form, at): Beat => {
      const code = inCode(form), plain = by(list), alone = plain(code), s = this.share[list]!;
      const loose = code.map((x) => (x > 0 ? 0.55 * s.c[x]! : 0.45 * s.v[-x]!));
      const ways: Beat['ways'] = [];
      for (let from = 0; from < Math.min(3, code.length); from++) for (let to = from; to <= Math.min(code.length, from + 3); to++) {
        const raw = rawFor(code.slice(from, to));
        if (raw < 0 || (to === from && from > 0)) continue;
        // A syllable is said as it is, with a vowel before it or behind it where a language wants one. A letter is said with its name, and the name begins with it.
        let p = from === 0 ? 0.9 : from === 1 ? 0.08 * loose[0]! : 0.02 * loose[0]! * loose[1]!;
        const rest = code.length - to;
        if (letters) p *= (to - from === 1 ? 0.9 : 0.05) * (rest === 0 ? 1 : dexp(plain(code.slice(to))));
        else for (let i = to; i < code.length; i++) p *= loose[i]! * (i === to ? 0.12 : 0.35);
        if (!letters && rest === 0) p *= 0.85;
        ways.push({ raw, first: from === 0 ? 0 : 1, p: p * dexp(-alone), from, to });
      }
      return { head: at === 0, ways };
    })));
    this.turns = songs.map(turning);
    this.walks = songs.map(() => undefined);
    this.heard = this.beats.map((x) => x.map(() => undefined));
    this.seen = Array.from({ length: b.signs }, () => []);
    this.emission = new Array<Float64Array | undefined>(b.signs * b.lists * 2).fill(undefined);
    this.free = new Array<Float64Array | undefined>(b.lists * 2).fill(undefined);
    this.choice = new Int32Array(b.items.length).fill(-1);
    this.stretch = b.items.map(() => []);
    this.cuts = b.items.map(() => []);
    this.shape = new Float64Array(b.items.length);
    this.prior_ = new Float64Array(b.items.length);
    this.kinds = Math.max(0, ...b.words.map((r) => (r.kind ?? -1) + 1));
    this.towns = new Int32Array(this.kinds);
    const together = new Map<number, number[]>();
    this.claims = b.words.map((w) => (w.same === undefined ? [] : together.get(w.same) ?? (together.set(w.same, []), together.get(w.same)!)));
  }

  // -------------------------------------------------------------------------------------------------------------
  // What a sign may say
  // -------------------------------------------------------------------------------------------------------------

  /** ln of the evidence of a sign for each shape of value (then: silent, something else), and the weight of each sound in each slot. */
  private weigh(sign: number): { by: Float64Array; on: Float64Array; v: Float64Array; co: Float64Array } {
    const all = this.seen[sign]!;
    const on = this.slot(all, 0), v = this.slot(all, 1), co = this.slot(all, 2);
    const quiet = this.b.silent?.[sign] ?? 0.01;
    const by = new Float64Array(SHAPES.length + 2);
    SHAPES.forEach(([a, b, c], i) => (by[i] = dlog(this.usual[i]! * (1 - quiet - ODD)) + (a ? on.full : on.none) + (b ? v.full : v.none) + (c ? co.full : co.none)));
    let mute = 0, odd = 0;
    for (const s of all) {
      mute += s.on + s.v + s.co === 0 ? 0 : -60;
      odd += dlog(this.unknown(s));
    }
    by[SHAPES.length] = dlog(quiet) + mute;
    by[SHAPES.length + 1] = dlog(ODD) + odd;
    return { by, on: on.weight, v: v.weight, co: co.weight };
  }

  /** The chance of a stretch under a sign of which nothing is known. */
  private unknown(s: Seen): number {
    let p = 0;
    const g = this.priors(s.list, s.first);
    SHAPES.forEach(([a, b, c], i) => (p += this.usual[i]! * (a ? g.on[s.on]! : this.none(0, s.on, s.list)) * (b ? g.v[s.v]! : this.none(1, s.v, s.list)) * (c ? g.co[s.co]! : this.none(2, s.co, s.list))));
    return p;
  }

  private readonly known = new Map<number, { on: Float64Array; v: Float64Array; co: Float64Array }>();
  private priors(list: number, first: number): { on: Float64Array; v: Float64Array; co: Float64Array } {
    const key = list * 2 + first;
    let x = this.known.get(key);
    if (!x) {
      const mix = (p: Float64Array, k: Float64Array, n: number): Float64Array => {
        const out = new Float64Array(n);
        for (let a = 1; a < n; a++) for (let b = 0; b < n; b++) out[b]! += p[a]! * k[a * n + b]!;
        return out;
      };
      const l = this.laws[list]!;
      this.known.set(key, (x = { on: mix(this.prior.c, l.on[first]!, this.C), v: mix(this.prior.v, l.v, this.V), co: mix(this.prior.c, l.co, this.C) }));
    }
    return x;
  }

  /** The chance of a sound in a slot where the sign has none: somebody left it unwritten, or it grew. */
  private none(slot: 0 | 1 | 2, x: number, list: number): number {
    const p = slot === 0 ? this.slips.onset : slot === 1 ? this.slips.vowel : this.slips.coda;
    return x === 0 ? 1 - p : p * (slot === 1 ? this.share[list]!.v[x]! : this.share[list]!.c[x]!);
  }

  private slot(all: readonly Seen[], slot: 0 | 1 | 2): { full: number; none: number; weight: Float64Array } {
    const n = slot === 1 ? this.V : this.C;
    const p = slot === 1 ? this.prior.v : this.prior.c;
    const w = Float64Array.from(p);
    let none = 0;
    for (let i = 0; i < all.length; i++) {
      const s = all[i]!;
      const x = slot === 0 ? s.on : slot === 1 ? s.v : s.co;
      const k = this.kernel(slot, s.list, s.first);
      let same = 0, before = 0;
      for (let j = 0; j < i; j++) if (all[j]!.list === s.list) { before++; if ((slot === 0 ? all[j]!.on : slot === 1 ? all[j]!.v : all[j]!.co) === x) same++; }
      for (let a = 1; a < n; a++) w[a]! *= (FIRM * k[a * n + x]! + same) / (FIRM + before);
      none += dlog(this.none(slot, x, s.list));
    }
    let sum = 0;
    for (let a = 1; a < n; a++) sum += w[a]!;
    for (let a = 1; a < n; a++) w[a]! /= sum;
    return { full: dlog(sum), none, weight: w };
  }

  private kernel(slot: 0 | 1 | 2, list: number, first: number): Float64Array {
    const l = this.laws[list]!;
    return slot === 0 ? l.on[first]! : slot === 1 ? l.v : l.co;
  }

  /** The chance of each stretch under a sign, all things considered that have been laid beside it. */
  private emit(sign: number, list: number, first: number): Float64Array {
    const at = (sign * this.b.lists + list) * 2 + first;
    let e = this.emission[at];
    if (e) return e;
    if (this.seen[sign]!.length === 0 && (this.b.silent?.[sign] ?? 0.01) <= 0.011) e = this.bare(list, first as 0 | 1);
    else e = this.spread(this.weigh(sign), this.seen[sign]!, list, first);
    return (this.emission[at] = e);
  }

  /** The chance of each stretch, given what a sign may say and what it has become already. */
  private spread(w: { by: Float64Array; on: Float64Array; v: Float64Array; co: Float64Array }, all: readonly Seen[], list: number, first: number): Float64Array {
    let top = -Infinity;
    for (const x of w.by) top = Math.max(top, x);
    let sum = 0;
    const post = w.by.map((x) => dexp(x - top));
    for (const x of post) sum += x;
    for (let i = 0; i < post.length; i++) post[i]! /= sum;
    const g = [this.C, this.V, this.C].map((n, slot) => {
      const k = this.kernel(slot as 0 | 1 | 2, list, first);
      const weight = slot === 0 ? w.on : slot === 1 ? w.v : w.co;
      const out = new Float64Array(n);
      let before = 0;
      const had = new Float64Array(n);
      for (const s of all) if (s.list === list) [before++, had[slot === 0 ? s.on : slot === 1 ? s.v : s.co]!++];
      for (let a = 1; a < n; a++) if (weight[a]! > 1e-9) for (let b = 0; b < n; b++) out[b]! += weight[a]! * k[a * n + b]!;
      for (let b = 0; b < n; b++) out[b] = (FIRM * out[b]! + had[b]!) / (FIRM + before);
      return out;
    }) as [Float64Array, Float64Array, Float64Array];
    const odd = post[SHAPES.length + 1]!, quiet = post[SHAPES.length]!;
    const [p0, p1, p2, p3, p4] = [post[0]!, post[1]!, post[2]!, post[3]!, post[4]!];
    const [g0, g1, g2] = g, [n0, n1, n2] = this.lacks(list), alien = this.strange(list, first);
    const { from, on, v, co } = this.flat();
    const e = new Float64Array(this.parses.length);
    for (let r = 0; r < e.length; r++) {
      let p = odd * alien[r]!;
      for (let q = from[r]!; q < from[r + 1]!; q++) {
        const a = on[q]!, b = v[q]!, c = co[q]!;
        const xa = n0[a]!, xb = n1[b]!, xc = n2[c]!, ga = g0[a]!, gb = g1[b]!, gc = g2[c]!;
        // One summand for each of `SHAPES`.
        p += gb * (xc * (p0 * ga + p1 * xa) + gc * (p2 * xa + p4 * ga)) + p3 * ga * xb * xc;
        if (a + b + c === 0) p += quiet;
      }
      e[r] = p;
    }
    return e;
  }

  private table?: { from: Int32Array; on: Uint8Array; v: Uint8Array; co: Uint8Array };
  /** All parses of all stretches one behind the other. */
  private flat(): { from: Int32Array; on: Uint8Array; v: Uint8Array; co: Uint8Array } {
    if (this.table) return this.table;
    const from = new Int32Array(this.parses.length + 1);
    this.parses.forEach((x, r) => (from[r + 1] = from[r]! + x.length));
    const all = this.parses.flat();
    return (this.table = { from, on: Uint8Array.from(all, (x) => x[0]), v: Uint8Array.from(all, (x) => x[1]), co: Uint8Array.from(all, (x) => x[2]) });
  }

  private readonly lacking: [Float64Array, Float64Array, Float64Array][] = [];
  /** `none` for every sound of a list. */
  private lacks(list: number): [Float64Array, Float64Array, Float64Array] {
    return (this.lacking[list] ??= [this.C, this.V, this.C].map((n, slot) => Float64Array.from({ length: n }, (_, x) => this.none(slot as 0 | 1 | 2, x, list))) as [Float64Array, Float64Array, Float64Array]);
  }

  private readonly foreign = new Map<number, Float64Array>();
  /** `unknown` for every stretch, all its parses together. */
  private strange(list: number, first: number): Float64Array {
    const key = list * 2 + first;
    const old = this.foreign.get(key);
    if (old) return old;
    const x = Float64Array.from(this.parses, (all) => all.reduce((n, [on, v, co]) => n + this.unknown({ list, first, on, v, co }), 0));
    this.foreign.set(key, x);
    return x;
  }

  private stale(sign: number): void {
    const at = sign * this.b.lists * 2;
    for (let i = 0; i < this.b.lists * 2; i++) this.emission[at + i] = undefined;
  }

  // -------------------------------------------------------------------------------------------------------------
  // One word beside one item
  // -------------------------------------------------------------------------------------------------------------

  private readonly grid = new Float64Array(17 * 24);
  /** The chance of an item given the signs, over all ways of dealing its sounds out to them, over its chance alone. */
  private odds(signs: readonly number[], item: number): number {
    const { length: m, raws, loose, alone } = this.laid[item]!;
    const n = signs.length;
    const { list } = this.b.items[item]!;
    if (n > 15 || m > 20) return 0;
    const W = m + 1;
    const g = this.grid;
    g.fill(0, 0, (n + 1) * W);
    for (let h = 0; h < HEAD.length && h < n; h++) {
      let p = HEAD[h]!;
      g[h * W]! += p;
      for (let j = 0; j < Math.min(3, m - 1); j++) g[h * W + j + 1]! += p *= loose[j]! * (j === 0 ? BEFORE[0] : BEFORE[1]);
    }
    for (let i = 0; i < n; i++) {
      const start = this.emit(signs[i]!, list, 0), later = this.emit(signs[i]!, list, 1);
      for (let j = 0; j <= m; j++) {
        const x = g[i * W + j]!;
        if (x === 0) continue;
        if (j > 0 && j < m && i > 0) g[i * W + j + 1]! += x * INSIDE * loose[j]!;
        const e = j === 0 ? start : later;
        for (let k = 0; k <= 3 && j + k <= m; k++) {
          const r = raws[j * 4 + k]!;
          if (r >= 0) g[(i + 1) * W + j + k]! += x * e[r]!;
        }
      }
    }
    let sum = 0;
    const tail = this.b.items[item]!.name ? TAIL_NAME : TAIL;
    for (let t = 0; t < tail.length && t < n; t++) sum += tail[t]! * this.rest((n - t) * W, m, loose);
    return sum * dexp(-alone);
  }

  /** What is reached with the last sounds of the item left over. */
  private rest(row: number, m: number, loose: Float64Array): number {
    let sum = this.grid[row + m]!, p = 1;
    for (let j = m - 1; j >= Math.max(1, m - 3); j--) {
      p *= loose[j]! * (j === m - 1 ? BEHIND[0] : BEHIND[1]);
      sum += this.grid[row + j]! * p;
    }
    return sum;
  }

  /** One way of dealing out the sounds, by chance in proportion to its worth, or the best. After `odds`. */
  private deal(signs: readonly number[], item: number, rng: Rng | undefined): { cut: Match['cut']; seen: (Seen | undefined)[]; shape: number } {
    this.odds(signs, item);
    const { length: m, raws, loose } = this.laid[item]!;
    const { list } = this.b.items[item]!;
    const n = signs.length, W = m + 1, g = this.grid;
    const pick = (w: number[]): number => { if (rng) return rng.weighted(w); let b = 0; w.forEach((x, i) => x > w[b]! && (b = i)); return b; };
    const ends: { i: number; j: number; p: number; s: number }[] = [];
    const tail = this.b.items[item]!.name ? TAIL_NAME : TAIL;
    for (let t = 0; t < tail.length && t < n; t++) {
      let p = tail[t]!;
      ends.push({ i: n - t, j: m, p: p * g[(n - t) * W + m]!, s: p });
      for (let j = m - 1; j >= Math.max(1, m - 3); j--) { p *= loose[j]! * (j === m - 1 ? BEHIND[0] : BEHIND[1]); ends.push({ i: n - t, j, p: p * g[(n - t) * W + j]!, s: p }); }
    }
    const end = ends[pick(ends.map((x) => x.p))]!;
    let { i, j } = end;
    let shape = dlog(end.s);
    const cut: Match['cut'] = new Array(n).fill(undefined);
    const seen: (Seen | undefined)[] = new Array(n).fill(undefined);
    while (i > 0 || j > 0) {
      const ways: { p: number; k: number }[] = [];
      let head = 0;
      if (i < HEAD.length) { head = HEAD[i]!; for (let q = 0; q < j; q++) head *= loose[q]! * (q === 0 ? BEFORE[0] : BEFORE[1]); if (j > 3 || j > m - 1) head = j === 0 ? head : 0; }
      ways.push({ p: head, k: -2 });
      if (j > 1 && i > 0) ways.push({ p: g[i * W + j - 1]! * INSIDE * loose[j - 1]!, k: -1 });
      if (i > 0) for (let k = 0; k <= 3 && k <= j; k++) {
        const r = raws[(j - k) * 4 + k]!;
        if (r >= 0) ways.push({ p: g[(i - 1) * W + j - k]! * this.emit(signs[i - 1]!, list, j === k ? 0 : 1)[r]!, k });
      }
      const { k } = ways[pick(ways.map((x) => x.p))]!;
      if (k === -2) { shape += dlog(head); break; }
      if (k === -1) { shape += dlog(INSIDE * loose[j - 1]!); j--; continue; }
      i--;
      j -= k;
      const first = j === 0 ? 0 : 1;
      const parses = this.parses[raws[j * 4 + k]!]!;
      const [on, v, co] = parses.length === 1 ? parses[0]! : parses[pick(parses.map(([a, b, c]) => this.triple(signs[i]!, { list, first, on: a, v: b, co: c })))]!;
      seen[i] = { list, first, on, v, co };
      cut[i] = [j, j + k];
    }
    return { cut, seen, shape };
  }

  private triple(sign: number, s: Seen): number {
    const w = this.weigh(sign);
    let top = -Infinity;
    for (const x of w.by) top = Math.max(top, x);
    this.seen[sign]!.push(s);
    const after = this.weigh(sign);
    this.seen[sign]!.pop();
    let p = 0;
    for (const x of after.by) p += dexp(x - top);
    return p;
  }

  // -------------------------------------------------------------------------------------------------------------
  // A rhyme beside the row
  // -------------------------------------------------------------------------------------------------------------

  /** What each beat is worth at each place of the row, over what it is worth at a sign of which nothing is known. */
  private fitting(k: number): { fit: Float64Array; base: Float64Array } {
    const { row, list } = this.b.songs![k]!;
    const beats = this.beats[k]!, P = row.length;
    const free = [this.bare(list, 0), this.bare(list, 1)];
    const base = Float64Array.from(beats, ({ ways }) => Math.max(1e-300, ways.reduce((n, w) => n + w.p * free[w.first]![w.raw]!, 0)));
    const fit = new Float64Array(beats.length * P);
    row.forEach((sign, j) => {
      // A sign without anything beside it says nothing, nor does one that is missing.
      if (sign < 0 || (this.seen[sign]!.length === 0 && (this.b.silent?.[sign] ?? 0.01) <= 0.011)) {
        for (let i = 0; i < beats.length; i++) fit[i * P + j] = 1;
        return;
      }
      const e = [this.emit(sign, list, 0), this.emit(sign, list, 1)];
      beats.forEach(({ ways }, i) => {
        let p = 0;
        for (const w of ways) p += w.p * e[w.first]![w.raw]!;
        fit[i * P + j] = NONSENSE + ((1 - NONSENSE) * p) / base[i]!;
      });
    });
    return { fit, base };
  }

  private bare(list: number, first: 0 | 1): Float64Array {
    const at = list * 2 + first;
    return (this.free[at] ??= this.spread({ by: Float64Array.from([...this.usual.map((x) => dlog(x * (1 - 0.01 - ODD))), dlog(0.01), dlog(ODD)]), on: this.prior.c, v: this.prior.v, co: this.prior.c }, [], list, first));
  }

  /**
   * All ways of walking along the row at once: per beat and place their sum, or the best of them. `total` is ln of the odds
   * against a rhyme that has nothing to do with these signs.
   */
  private forward(k: number, heat: number, best: boolean): { ways: Float64Array; total: number } {
    const { row } = this.b.songs![k]!;
    const beats = this.beats[k]!, P = row.length, N = beats.length;
    const { fit } = this.fitting(k);
    if (heat !== 1) for (let i = 0; i < fit.length; i++) fit[i] = dpow(fit[i]!, 1 / heat);
    const turn = this.turns[k]!;
    const a = new Float64Array(N * P);
    let total = 0;
    for (let i = 0; i < N; i++) {
      const now = i * P, was = now - P;
      if (i === 0) for (let q = 0; q < P; q++) a[q] = turn[P * P + q]!;
      else if (beats[i]!.head) {
        for (let j = 0; j < P; j++) {
          const x = a[was + j]!;
          if (x < 1e-12) continue;
          for (let q = 0; q < P; q++) { const y = x * turn[j * P + q]!; if (best) a[now + q] = Math.max(a[now + q]!, y); else a[now + q]! += y; }
        }
      } else {
        let all = 0;
        for (let j = 0; j < P; j++) all = best ? Math.max(all, a[was + j]!) : all + a[was + j]!;
        for (let q = 0; q < P; q++) {
          let y = (WALK.stray / P) * all;
          for (let j = Math.max(0, q - 3); j <= Math.min(P - 1, q + 1); j++) { const x = a[was + j]! * walking(row, j, q); y = best ? Math.max(y, x) : y + x; }
          a[now + q] = y;
        }
      }
      let sum = 0;
      for (let q = 0; q < P; q++) sum += a[now + q]! *= fit[now + q]!;
      for (let q = 0; q < P; q++) a[now + q]! /= sum;
      total += dlog(sum);
    }
    return { ways: a, total };
  }

  /** Takes a rhyme away from its row. */
  private hush(k: number): void {
    const walk = this.walks[k];
    if (!walk) return;
    const { row } = this.b.songs![k]!;
    this.heard[k]!.forEach((s, i) => {
      if (!s) return;
      const sign = row[walk[i]!]!, list = this.seen[sign]!;
      list.splice(list.lastIndexOf(s), 1);
      this.stale(sign);
    });
    this.walks[k] = undefined;
    this.heard[k]!.fill(undefined);
  }

  /** Lays a rhyme along its row anew, by chance in proportion to what speaks for each way, or in the best way. `sung`: it is taken for the row, whatever speaks against it. */
  private chant(k: number, heat: number, rng: Rng | undefined, sung = false): void {
    this.hush(k);
    const { row, list, sure } = this.b.songs![k]!;
    const beats = this.beats[k]!, P = row.length, N = beats.length, turn = this.turns[k]!;
    const { ways, total } = this.forward(k, heat, !rng);
    const odds = dlog(sure / (1 - sure)) + total / heat;
    if (!sung && (rng ? !rng.chance(1 / (1 + dexp(-odds))) : odds < 0)) return;
    const pick = (w: ArrayLike<number>): number => { if (rng) return rng.weighted(Array.from(w)); let b = 0; for (let i = 1; i < w.length; i++) if (w[i]! > w[b]!) b = i; return b; };
    const walk = new Int32Array(N);
    walk[N - 1] = pick(ways.subarray((N - 1) * P));
    for (let i = N - 1; i > 0; i--) {
      const q = walk[i]!, was = ways.subarray((i - 1) * P, i * P);
      walk[i - 1] = pick(was.map((x, j) => x * (beats[i]!.head ? turn[j * P + q]! : WALK.stray / P + walking(row, j, q))));
    }
    this.walks[k] = walk;
    walk.forEach((q, i) => {
      const sign = row[q]!;
      if (sign < 0) return;
      const e = [this.emit(sign, list, 0), this.emit(sign, list, 1)], free = [this.bare(list, 0), this.bare(list, 1)];
      const own = beats[i]!.ways;
      const base = own.reduce((n, w) => n + w.p * free[w.first]![w.raw]!, 0);
      const x = pick([NONSENSE * base, ...own.map((w) => (1 - NONSENSE) * w.p * e[w.first]![w.raw]!)]);
      if (x === 0) return;
      const { raw, first } = own[x - 1]!;
      const parses = this.parses[raw]!;
      const [on, v, co] = parses.length === 1 ? parses[0]! : parses[pick(parses.map(([a, b, c]) => this.triple(sign, { list, first, on: a, v: b, co: c })))]!;
      const s = { list, first, on, v, co };
      this.heard[k]![i] = s;
      this.seen[sign]!.push(s);
      this.stale(sign);
    });
  }

  // -------------------------------------------------------------------------------------------------------------
  // The search
  // -------------------------------------------------------------------------------------------------------------

  private take(t: number, way: 1 | -1): void {
    const { options, name } = this.b.items[t]!;
    const o = this.choice[t]!;
    if (o < 0) return;
    const { word } = options[o]!;
    const { signs, kind } = this.b.words[word]!;
    if (name && kind !== undefined) this.towns[kind]! += way;
    const claims = this.claims[word]!;
    if (way > 0) claims.push(t);
    else claims.splice(claims.indexOf(t), 1);
    this.stretch[t]!.forEach((s, i) => {
      if (!s) return;
      const list = this.seen[signs[i]!]!;
      if (way > 0) list.push(s);
      else list.splice(list.lastIndexOf(s), 1);
      this.stale(signs[i]!);
    });
  }

  /** The chance of an option before anything is read, as the other names of towns and those that claim the same word have it. */
  private before(t: number, o: number): number {
    const { options, name, means, list } = this.b.items[t]!;
    let { p } = options[o]!;
    const { word } = options[o]!;
    const { kind } = this.b.words[word]!;
    if (name && this.kinds > 0) {
      // Found so far under this class sign, among all names found: two or three under one sign, and the next one is there too.
      let all = 0;
      for (const n of this.towns) all += n;
      const here = kind === undefined ? 0 : this.towns[kind]!;
      p *= (1 + 3 * here) / (1 + all);
    }
    // One word is one thing. Cognates in several lists may well come from it together.
    for (const c of this.claims[word]!) {
      const x = this.b.items[c]!;
      // A word names one town, never two.
      if (name && x.name) p *= 1e-5;
      else if (x.list === list || x.means === undefined || x.means !== means) p *= 0.05;
      else p *= 2;
    }
    return Math.min(0.97, p);
  }

  /** Chooses anew what one item comes from. */
  /** ln of what speaks for each answer to an item that has none now: "in no text", then the options. */
  private answers(t: number): number[] {
    const w = [0];
    let known = 0;
    this.b.items[t]!.options.forEach((o, i) => {
      const p = this.before(t, i);
      known += p;
      w.push(dlog(Math.max(1e-300, p * this.odds(this.b.words[o.word]!.signs, t))));
    });
    w[0] = dlog(Math.max(0.03, 1 - known));
    return w;
  }

  /**
   * ln of how much more all readings near this one are worth than this one alone: where several answers would do for an item,
   * the evidence is that of all of them.
   */
  breadth(): number {
    const was = this.choice.slice();
    let sum = 0;
    for (let t = 0; t < was.length; t++) {
      const o = was[t]!;
      this.take(t, -1);
      this.choice[t] = -1;
      const w = this.answers(t);
      let top = -Infinity, all = 0;
      for (const x of w) top = Math.max(top, x);
      for (const x of w) all += dexp(x - top);
      sum += top + dlog(all) - w[o + 1]!;
      this.choice[t] = o;
      this.take(t, 1);
    }
    return Math.max(0, sum);
  }

  private again(t: number, heat: number, rng: Rng | undefined): void {
    this.take(t, -1);
    this.choice[t] = -1;
    const w = this.answers(t);
    let top = -Infinity;
    for (const x of w) top = Math.max(top, x);
    const x = w.map((y) => dexp((y - top) / heat));
    let pick = 0;
    if (rng) pick = rng.weighted(x);
    else x.forEach((y, i) => y > x[pick]! && (pick = i));
    if (pick > 0) this.set(t, pick - 1, rng);
  }

  private set(t: number, option: number, rng: Rng | undefined): void {
    const { cut, seen, shape } = this.deal(this.b.words[this.b.items[t]!.options[option]!.word]!.signs, t, rng);
    this.prior_[t] = dlog(this.before(t, option));
    this.choice[t] = option;
    this.stretch[t] = seen;
    this.cuts[t] = cut;
    this.shape[t] = shape;
    this.take(t, 1);
  }

  /** What an old sound has become under some signs it has mostly become under the others. */
  learn(): void {
    const add = this.b.items.length === 0 ? [] : this.general.map(() => ({ on: [new Float64Array(this.C * this.C), new Float64Array(this.C * this.C)] as [Float64Array, Float64Array], v: new Float64Array(this.V * this.V), co: new Float64Array(this.C * this.C) }));
    for (let s = 0; s < this.b.signs; s++) {
      if (this.seen[s]!.length === 0) continue;
      const w = this.weigh(s);
      let top = -Infinity, sum = 0;
      for (const x of w.by) top = Math.max(top, x);
      const post = w.by.map((x) => dexp(x - top));
      for (const x of post) sum += x;
      const has_ = [0, 0, 0];
      SHAPES.forEach((sh, i) => sh.forEach((x, slot) => x && (has_[slot]! += post[i]! / sum)));
      for (const o of this.seen[s]!) {
        const t = add[o.list]!;
        for (let a = 1; a < this.C; a++) {
          // The place in the word matters, but a law seldom stops there.
          if (w.on[a]! > 1e-4) for (const f of [0, 1] as const) t.on[f][a * this.C + o.on]! += has_[0]! * w.on[a]! * (f === o.first ? 1 : 0.4);
          if (w.co[a]! > 1e-4) t.co[a * this.C + o.co]! += has_[2]! * w.co[a]!;
        }
        for (let a = 1; a < this.V; a++) if (w.v[a]! > 1e-4) t.v[a * this.V + o.v]! += has_[1]! * w.v[a]!;
      }
    }
    this.price = 0;
    const bend = (k: Float64Array, n: Float64Array, size: number): Float64Array => {
      const out = new Float64Array(k.length);
      for (let a = 1; a < size; a++) {
        let all = 0;
        for (let b = 0; b < size; b++) all += n[a * size + b]!;
        for (let b = 0; b < size; b++) {
          const was = k[a * size + b]!, now = (LAWFUL * was + n[a * size + b]!) / (LAWFUL + all);
          out[a * size + b] = now;
          // Laws fitted to the equations explain them too well. What the general knowledge says against such laws is the price.
          if (all > 0 && was > 0) this.price += LAWFUL * was * dlog(was / now);
        }
      }
      return out;
    };
    this.laws = this.general.map((g, l) => ({ on: [bend(g.on[0], add[l]!.on[0], this.C), bend(g.on[1], add[l]!.on[1], this.C)], v: bend(g.v, add[l]!.v, this.V), co: bend(g.co, add[l]!.co, this.C) }));
    this.forget();
  }

  private forget(): void {
    this.known.clear();
    this.foreign.clear();
    this.free.fill(undefined);
    this.emission.fill(undefined);
  }

  clear(): void {
    for (let r = 0; r < this.choice.length; r++) { this.take(r, -1); this.choice[r] = -1; }
    for (let k = 0; k < this.walks.length; k++) this.hush(k);
    this.laws = this.general;
    this.price = 0;
    this.forget();
  }

  /** Lays the rhymes along their rows, before anything else is known. */
  sing(rng: Rng): void {
    for (let k = 0; k < this.walks.length; k++) this.chant(k, 1, rng, true);
  }

  /** The chances of all answers to an item that has none: "in no text" first, then the options. */
  chances(t: number, heat = 1): { p: Float64Array; best: number } {
    const w = this.answers(t);
    let top = -Infinity, sum = 0, best = 0;
    for (const x of w) top = Math.max(top, x);
    const p = Float64Array.from(w, (x) => dexp((x - top) / heat));
    for (const x of p) sum += x;
    for (let i = 0; i < p.length; i++) { p[i]! /= sum; if (i > 0) best = Math.max(best, p[i]!); }
    return { p, best };
  }

  /** Every item chooses anew, or `only` some of them, and every rhyme. `sung`: rhymes are not to be given up. */
  sweep(heat: number, rng: Rng | undefined, only?: readonly number[], sung = false): void {
    const order = only ? [...only] : Array.from(this.choice.keys());
    if (rng) rng.shuffle(order);
    for (const r of order) {
      // Two names may each hold the word of the other, and neither can let go first. So now and then two of them choose together.
      if (rng && order.length > 1 && rng.chance(0.35)) {
        const q = order[rng.int(order.length)]!;
        if (q !== r && this.choice[q]! >= 0) {
          this.take(q, -1);
          this.choice[q] = -1;
          this.again(r, heat, rng);
          this.again(q, heat, rng);
          continue;
        }
      }
      this.again(r, heat, rng);
    }
    for (let k = 0; k < this.walks.length; k++) this.chant(k, heat, rng, sung);
  }

  /** Takes these equations for right and lets the rest go, to see what the evidence says of them. */
  put(options: ArrayLike<number>, rounds = 6): number {
    this.lay(options, rounds, false);
    const without = this.evidence();
    if (this.walks.length === 0) return without;
    // A rhyme that contradicts the first alignments may be right and they wrong. So it is tried once from the beginning.
    this.lay(options, rounds, true);
    const heard = this.evidence();
    if (heard >= without) return heard;
    this.lay(options, rounds, false);
    return without;
  }

  private lay(options: ArrayLike<number>, rounds: number, sung: boolean): void {
    this.clear();
    if (sung) for (let k = 0; k < this.walks.length; k++) this.chant(k, 1, undefined, true);
    for (let round = 0; round < rounds; round++) {
      for (let r = 0; r < this.choice.length; r++) {
        this.take(r, -1);
        this.choice[r] = -1;
        if (options[r]! >= 0) this.set(r, options[r]!, undefined);
      }
      if (sung) for (let k = 0; k < this.walks.length; k++) this.chant(k, 1, undefined, true);
      this.learn();
    }
  }

  /** ln of the chance that nothing at all is found, if the options are what they claim to be. What `evidence` says is said over that. */
  get nothing(): number {
    return this.b.items.reduce((n, x) => n + dlog(1 - Math.min(0.97, x.options.reduce((a, o) => a + o.p, 0))), 0);
  }

  /** ln of the odds of the present state against "nothing here is anything we know". */
  evidence(): number {
    let sum = -this.price;
    // A rhyme is weighed over all ways of walking along the row, not only over the one that it has taken.
    const walks = this.walks.map((w) => w?.slice()), heard = this.heard.map((h) => h.slice());
    this.walks.forEach((_, k) => this.hush(k));
    this.walks.forEach((_, k) => {
      const { sure } = this.b.songs![k]!;
      const x = this.forward(k, 1, false).total;
      sum += Math.max(x, 0) + dlog(sure * dexp(Math.min(0, x)) + (1 - sure) * dexp(Math.min(0, -x))) - dlog(1 - sure);
    });
    for (let s = 0; s < this.b.signs; s++) {
      if (this.seen[s]!.length === 0) continue;
      const { by } = this.weigh(s);
      let top = -Infinity, all = 0;
      for (const x of by) top = Math.max(top, x);
      for (const x of by) all += dexp(x - top);
      sum += top + dlog(all);
    }
    for (let t = 0; t < this.choice.length; t++) {
      const known = Math.min(0.97, this.b.items[t]!.options.reduce((a, x) => a + x.p, 0));
      if (this.choice[t]! >= 0) sum += this.prior_[t]! - dlog(1 - known) + this.shape[t]! - this.laid[t]!.alone;
    }
    walks.forEach((walk, k) => {
      if (!walk) return;
      this.walks[k] = walk;
      heard[k]!.forEach((s, i) => {
        if (!s) return;
        const sign = this.b.songs![k]!.row[walk[i]!]!;
        this.heard[k]![i] = s;
        this.seen[sign]!.push(s);
        this.stale(sign);
      });
    });
    return sum;
  }

  /** The best state found from many beginnings. */
  search(o: { seed: string; starts?: number; sweeps?: number }): { evidence: number; choice: Int32Array }[] {
    const rng = Rng.of('joint', o.seed);
    const found: { evidence: number; choice: Int32Array }[] = [];
    const sweeps = o.sweeps ?? 24;
    for (let start = 0; start < (o.starts ?? 20); start++) {
      const mine = rng.fork(start);
      this.clear();
      // A rhyme comes first: it gives values to many signs at once, and the names find their places by them.
      const sung = this.walks.length > 0 && start % 4 !== 3;
      if (sung) for (let k = 0; k < this.walks.length; k++) this.chant(k, 1, mine, true);
      for (let k = 0; k < sweeps; k++) {
        const heat = Math.max(0.35, 2.2 * (1 - k / (0.7 * sweeps)));
        this.sweep(heat, mine, undefined, sung && k < 0.8 * sweeps);
        if (k % 3 === 2) this.learn();
      }
      for (let k = 0; k < 3; k++) { this.sweep(1, undefined); this.learn(); }
      found.push({ evidence: this.evidence(), choice: this.choice.slice() });
    }
    return found.sort((a, b) => b.evidence - a.evidence);
  }

  /**
   * How firmly each equation of a state stands: the state is shaken for some rounds, and each answer counted. Gives per item
   * the share of each option. The state is left as it was found.
   */
  shake(rng: Rng, rounds: number, heat: number, each?: () => void): Float64Array[] {
    const was = this.choice.slice();
    const count = this.b.items.map((x) => new Float64Array(x.options.length));
    for (let k = 0; k < rounds; k++) {
      this.sweep(heat, rng);
      if (k % 5 === 4) this.learn();
      this.choice.forEach((o, t) => o >= 0 && (count[t]![o]! += 1 / rounds));
      each?.();
    }
    this.put(was);
    return count;
  }

  /** What an equation brings, given all others: ln of its odds against "in no text". */
  worth(t: number): number {
    const o = this.choice[t]!;
    if (o < 0) return 0;
    this.take(t, -1);
    this.choice[t] = -1;
    const { options } = this.b.items[t]!;
    const p = this.before(t, o);
    const x = dlog(Math.max(1e-300, (p / (1 - Math.min(0.97, p))) * this.odds(this.b.words[options[o]!.word]!.signs, t)));
    this.choice[t] = o;
    this.take(t, 1);
    return x;
  }

  /** What it would bring to lay an item that has no word yet beside one of its options. */
  gain(t: number, o: number): number {
    const p = this.before(t, o);
    return dlog(Math.max(1e-300, (p / (1 - Math.min(0.97, p))) * this.odds(this.b.words[this.b.items[t]!.options[o]!.word]!.signs, t)));
  }

  match(r: number): Match | undefined {
    return this.choice[r]! < 0 ? undefined : { option: this.choice[r]!, cut: this.cuts[r]! };
  }

  /** Whether anything is laid beside a sign. */
  stands(sign: number): boolean {
    return this.seen[sign]!.length > 0;
  }

  /** What a sign most likely says, slot by slot, with the chances of consonant, vowel and closing consonant. */
  value(sign: number): { on: number; v: number; co: number; sure: number; form: Form } {
    const w = this.weigh(sign);
    let top = 0;
    for (let i = 1; i < w.by.length; i++) if (w.by[i]! > w.by[top]!) top = i;
    let sum = 0;
    for (const x of w.by) sum += dexp(x - w.by[top]!);
    const best = (p: Float64Array): number => { let b = 1; for (let i = 2; i < p.length; i++) if (p[i]! > p[b]!) b = i; return b; };
    const sh = SHAPES[top];
    if (!sh) return { on: 0, v: 0, co: 0, sure: 1 / sum, form: '' };
    const on = sh[0] ? best(w.on) : 0, v = sh[1] ? best(w.v) : 0, co = sh[2] ? best(w.co) : 0;
    const sure = (1 / sum) * (on ? w.on[on]! : 1) * (v ? w.v[v]! : 1) * (co ? w.co[co]! : 1);
    return { on, v, co, sure, form: (on ? String.fromCharCode(this.cons[on - 1]!) : '') + (v ? String.fromCharCode(this.vows[v - 1]!) : '') + (co ? String.fromCharCode(this.cons[co - 1]!) : '') };
  }
}

/**
 * Words of one list have beginnings and endings in common: twelve months that all end in "month", towns in "ford". That is so
 * in the language of today, whatever the texts say, and a reading must not take credit for it. So the chance of a word by
 * itself is that of a list in which words may take over the beginning or the end of those before them, as they have been seen
 * to do so far.
 */
class Affixes {
  private readonly met = new Map<string, number>();
  private readonly used = new Map<string, number>();
  private n = 0;

  /** ln of the chance of a word after those before it. Then it is one of them. */
  chance(code: readonly number[], plain: (x: readonly number[]) => number): number {
    const rules: { key: string; rule: string; rest: readonly number[] }[] = [];
    for (let l = 2; l <= 7 && l < code.length; l++) {
      rules.push({ key: `<${code.slice(0, l).join()}`, rule: `<${l}`, rest: code.slice(l) });
      rules.push({ key: `>${code.slice(-l).join()}`, rule: `>${l}`, rest: code.slice(0, -l) });
    }
    const all = this.n + 1.95;
    let best = plain(code) + dlog(((this.used.get('') ?? 0) + 1) / all), by = '';
    let sum = dexp(0), top = best;
    for (const { key, rule, rest } of rules) {
      const had = this.met.get(key) ?? 0;
      if (had === 0) continue;
      const x = plain(rest) + dlog(had / (this.n + 1)) + dlog(((this.used.get(rule) ?? 0) + 0.15) / all);
      if (x > best) [best, by] = [x, rule];
      if (x > top) [sum, top] = [sum * dexp(top - x) + 1, x];
      else sum += dexp(x - top);
    }
    for (const { key } of rules) this.met.set(key, (this.met.get(key) ?? 0) + 1);
    this.used.set(by, (this.used.get(by) ?? 0) + 1);
    this.n++;
    return top + dlog(sum);
  }
}

/** The chance of going from one place of the row to another within a line, apart from straying. */
function walking(row: readonly number[], from: number, to: number): number {
  const d = to - from;
  // One gap may stand for several signs.
  const stay = row[from]! < 0 ? WALK.gap : 0;
  return d === 0 ? stay : (1 - stay) * (d === 1 ? WALK.next : d === 2 ? WALK.skip[0] : d === 3 ? WALK.skip[1] : d === -1 ? WALK.back : 0);
}

/** The chances of going from place to place at the end of a line, and in the last row of the table those of the first beat. */
function turning({ row, breaks }: Song): Float64Array {
  const P = row.length;
  const out = new Float64Array((P + 1) * P);
  const heads = breaks.includes(0) ? breaks : [0, ...breaks];
  const line = Int32Array.from({ length: P }, (_, p) => heads.filter((b) => b <= p).length - 1);
  const put = (from: number, next: number, t: { next: number; skip?: readonly number[]; line: number; stray: number }): void => {
    const at = from * P;
    const stay = from < P && row[from]! < 0 ? WALK.gap : 0;
    if (stay > 0) out[at + from]! += stay;
    if (next < P) out[at + next]! += (1 - stay) * t.next;
    t.skip?.forEach((x, i) => next + 1 + i < P && (out[at + next + 1 + i]! += (1 - stay) * x));
    // Another line: mostly one that the school texts begin as well, but they may have had other lines.
    const own = next < P ? line[next]! : heads.length;
    const lines = heads.map((b, l) => (b === next ? 0 : dpow(TURN.less, Math.abs(l - own))));
    const places = Array.from({ length: P }, (_, q) => (q === next ? 0 : dpow(TURN.less, Math.abs(q - next) / 5)));
    // Where the school texts show few beginnings, those that are known do not have to stand for all others.
    const all = Math.max((2 * TURN.less) / (1 - TURN.less), lines.reduce((a, b) => a + b, 0)), any = places.reduce((a, b) => a + b, 0);
    heads.forEach((b, l) => (out[at + b]! += ((1 - stay) * 0.65 * t.line * lines[l]!) / all));
    places.forEach((x, q) => any > 0 && (out[at + q]! += ((1 - stay) * 0.35 * t.line * x) / any + ((1 - stay) * t.stray) / P));
  };
  for (let j = 0; j < P; j++) put(j, j + 1, TURN);
  put(P, 0, START);
  return out;
}

/** The ways of taking a stretch as consonant, vowel, consonant; vowels are given as negative numbers. */
function parse(x: readonly number[]): [number, number, number][] {
  const c = (i: number): boolean => x[i]! > 0;
  switch (x.length) {
    case 0:
      return [[0, 0, 0]];
    case 1:
      return c(0) ? [[x[0]!, 0, 0], [0, 0, x[0]!]] : [[0, -x[0]!, 0]];
    case 2:
      return c(0) && !c(1) ? [[x[0]!, -x[1]!, 0]] : !c(0) && c(1) ? [[0, -x[0]!, x[1]!]] : [];
    default:
      return c(0) && !c(1) && c(2) ? [[x[0]!, -x[1]!, x[2]!]] : [];
  }
}
