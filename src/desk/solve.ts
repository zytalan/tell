/**
 * Values for the signs, found from words that somebody knows.
 *
 * The idea is that of every decipherment since Champollion: words of the texts must be words of some language we have,
 * grown old. So each word of the texts is either nothing we know, or a word from a list (the speaker's, a visitor's, the
 * name of the mound it was found on), with an ending perhaps, written with signs whose sounds nobody has told us, and
 * heard by us two thousand years later, when every sound has had its own fate. What is not known is estimated all at once
 * by expectation and maximisation:
 *
 *  - each sign has one value, a consonant with a vowel, one of them alone, or the two the other way round; the search
 *    keeps for each sign a distribution over all of them;
 *  - each list of words has its own table of what became of each old sound (`z` is now `ɾ` in this language), learnt from
 *    the matches and held near likely changes by a prior;
 *  - each word of the texts has a distribution over the words it may be, with "none of them" always among them.
 *
 * A match is worth its odds: how much likelier these signs are if this word was meant than if the signs stood there by
 * chance. A chance hit on a short word is worth next to nothing, a hit on a long name with rare sounds a great deal, and
 * what any one word can take is shared among all that claim it. That two signs seldom have the same value is a constraint
 * on the whole sign list (`balance`), as an alphabet is.
 */
import { dexp, dlog, Rng } from '../kernel/index.ts';
import { distance, has, segs, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';

export type ScriptGuess = 'syllabary' | 'consonants' | 'letters' | 'marked' | 'words-and-syllables';

export interface PuzzleWord {
  key: string;
  signs: number[];
  /** How often in how many texts. */
  count: number;
  /** Share of its uses found at each mound. */
  at: Map<number, number>;
  /** How many of its uses stand beside a figure. */
  counted?: number;
  /**
   * What is known of it from elsewhere, from the picture beside it for instance: the known words it may be and the chance of
   * each, all things weighed (that the picture means this, and that the word lived on in that language). What is missing to 1
   * is the chance that it is on no list.
   */
  meant?: readonly { known: number; p: number }[];
}

export interface PuzzleKnown {
  source: number;
  form: Form;
  /** Expected share of all words of the texts, for what it means; 0 for names. */
  share: number;
  /** For names of mounds: where. */
  mound?: number;
  /** How often a word of this meaning stands beside a figure, among its uses in archives: sheep and years do, "he" and "say" do not. */
  counted?: number;
  /** Words of the same meaning in several lists have the same number. */
  means?: number;
}

export interface Puzzle {
  signs: number;
  words: PuzzleWord[];
  known: PuzzleKnown[];
  sources: number;
  kind: ScriptGuess;
  /** What somebody is sure of: this word is that known one. */
  anchors?: { word: number; known: number }[];
  /** What signs are said to say, in ink. */
  fixed?: { sign: number; form: Form }[];
}

export interface SolveOptions {
  seed: string;
  /** A priori share of the different words of the texts that are on some list. */
  hope?: number;
  /** Equations tried as a beginning, how many of them are grown, in how many steps, how many are worked out in full, in how many rounds. */
  seeds?: number;
  sprouts?: number;
  steps?: number;
  starts?: number;
  rounds?: number;
  /** How certain a word must be before it says anything about its signs. */
  need?: number;
  /** Matches to begin with. They are held for the first rounds and then have to stand by themselves. */
  start?: readonly Seed[];
}

export interface Solution {
  /** Best value of each sign and how sure it is, and the next best. */
  values: { form: Form; sure: number; second: Form }[];
  /** For each word of the texts: what it is, with its odds against nothing. */
  matches: { word: number; known: number; sure: number }[];
  /** Per source: what became of each old sound, most certain first. */
  laws: { source: number; from: number; to: number; sure: number; n: number }[];
  /** Log-likelihood gained over signs that stand by chance, per word. */
  gain: number;
}

const EPS = 1e-12;

/** Sounds that vanish more easily than others. */
const WEAK = new Set(segs('h ɦ ʔ j w ɣ ʕ ħ'));

interface Lists {
  cons: number[];
  vows: number[];
  conOf: Map<number, number>;
  vowOf: Map<number, number>;
}

/** A vowel by quality alone. */
const quality = (id: number): number => (id & ~3) | 0;

function lists(known: readonly PuzzleKnown[]): Lists {
  const c = new Map<number, number>();
  const v = new Map<number, number>();
  for (const { form } of known)
    for (let i = 0; i < form.length; i++) {
      const id = form.charCodeAt(i) & SEG_MASK;
      if (has(id, 'syllabic')) v.set(quality(id), (v.get(quality(id)) ?? 0) + 1);
      else c.set(id, (c.get(id) ?? 0) + 1);
    }
  for (const id of segs('p b t d k ɡ m n s z l r w j ʔ h')) if (!c.has(id)) c.set(id, 0);
  for (const id of segs('a e i o u')) if (!v.has(quality(id))) v.set(quality(id), 0);
  const cons = [...c.keys()].sort((a, b) => a - b);
  const vows = [...v.keys()].sort((a, b) => a - b);
  return { cons, vows, conOf: new Map(cons.map((x, i) => [x, i])), vowOf: new Map(vows.map((x, i) => [x, i])) };
}

/**
 * What becomes of sounds when nothing is known of a language: they stay, or go to a neighbour, or fall. The shares are those
 * of four pairs of an old language and its descendant, 536 words (docs/notes/desk.md).
 */
function drift(ids: readonly number[], same: number, spread: number, lost: (id: number) => number): Float64Array {
  const n = ids.length;
  const t = new Float64Array(n * (n + 1));
  for (let a = 0; a < n; a++) {
    const gone = lost(ids[a]!);
    let sum = 0;
    for (let b = 0; b < n; b++) if (b !== a) sum += t[a * (n + 1) + b] = dexp(-distance(ids[a]!, ids[b]!) / spread) + 0.01;
    for (let b = 0; b < n; b++) t[a * (n + 1) + b]! *= (1 - gone - same * (1 - gone)) / sum;
    t[a * (n + 1) + a] = same * (1 - gone);
    t[a * (n + 1) + n] = gone;
  }
  return t;
}

/** Shares of the kinds of values a sign can have, by kind of script: consonant and vowel, vowel and consonant, vowel, consonant. */
const SHAPES: Record<ScriptGuess, readonly [cv: number, vc: number, v: number, c: number]> = {
  syllabary: [0.78, 0.1, 0.09, 0.03],
  consonants: [0.01, 0.005, 0.06, 0.925],
  letters: [0.02, 0.01, 0.3, 0.67],
  marked: [0.5, 0.01, 0.25, 0.24],
  'words-and-syllables': [0.72, 0.13, 0.08, 0.07],
};

/** How a known word is cut up for writing: chances at a consonant before a vowel, at one that closes a syllable, at a vowel. */
interface Cuts {
  cv: number;
  c: number;
  skipC: number;
  codaC: number;
  skipCoda: number;
  v: number;
  vc: number;
  skipV: number;
  /** A sign that answers nothing, or says the last vowel once more. */
  extra: number;
  echo: number;
}
const CUTS: Record<ScriptGuess, Cuts> = {
  syllabary: { cv: 0.8, c: 0.06, skipC: 0.09, codaC: 0.56, skipCoda: 0.24, v: 0.74, vc: 0.12, skipV: 0.06, extra: 0.016, echo: 0.03 },
  consonants: { cv: 0.01, c: 0.86, skipC: 0.1, codaC: 0.85, skipCoda: 0.12, v: 0.12, vc: 0.005, skipV: 0.86, extra: 0.02, echo: 0.002 },
  letters: { cv: 0.02, c: 0.84, skipC: 0.11, codaC: 0.82, skipCoda: 0.13, v: 0.8, vc: 0.01, skipV: 0.13, extra: 0.03, echo: 0.02 },
  marked: { cv: 0.45, c: 0.38, skipC: 0.12, codaC: 0.7, skipCoda: 0.22, v: 0.7, vc: 0.01, skipV: 0.24, extra: 0.03, echo: 0.02 },
  'words-and-syllables': { cv: 0.79, c: 0.07, skipC: 0.09, codaC: 0.56, skipCoda: 0.22, v: 0.74, vc: 0.13, skipV: 0.06, extra: 0.018, echo: 0.035 },
};

/** The chance of `c` uses out of `n` beside a figure for a word that has it so in `rate` of its uses, give or take: texts differ. */
function among(c: number, n: number, rate: number): number {
  const a = 2.5 * rate, b = 2.5 * (1 - rate);
  let x = 1;
  for (let i = 0; i < n; i++) x *= (i < c ? a + i : b + i - c) / (a + b + i) * (i < c ? n / (i + 1) : 1);
  // The number of ways is the same for all rates and only keeps the product from vanishing.
  return Math.max(1e-4, x);
}

/** What stands before and after the word one knows: chances of 0, 1, 2 ... signs, for a word as it stands in the table, however often it is used. */
const BEFORE = [0.87, 0.11, 0.02];
const AFTER = [0.74, 0.18, 0.06, 0.015, 0.005];
/**
 * In scripts with word signs a sign may stand before a word only to say what kind of thing it is. Such a sign begins many words
 * and stands nowhere else; it is then as likely silent as read.
 */
const SILENT = 0.55;
/** The word of today may have grown in its turn: chances of 0, 1, 2 ... sounds in front and behind that the old one had not. */
const FRONT = [0.87, 0.1, 0.03];
const TAIL = [0.85, 0.1, 0.04, 0.01];

/** How often a match or its alignment is wrong, for the weight of what it says about a sign. */
const DOUBT = 0.2;
/** Logs of a stretch of the wrong shape, of a vowel that is not read, and of one said again. */
const NONE = dlog(0.004);
const MUTE = dlog(0.12);
const AGAIN = dlog(0.45);
/** So much of a claim on a known word passes unnoticed. */
const SLACK = 0.5;
/** What is written in ink is held against so many nats of doubt for each step away from it. */
const INK = 14;
/** The share of words that lives on in a list, where nothing is known yet: what `meant` is reckoned with. */
export const LIVED = 0.35;
/** So many walks set out separately. */
const WALKS = 3;
/** For so many rounds a beginning is held. */
const HELD = 6;
/** So often the words of known meaning are gone through before any other is looked at. */
const SHOWN = 8;
/** Rows for the signs of the word in hand, as they are without that word. */
const SPARE = 16;

/** An equation taken on trust: this word of the texts is that known one. */
export interface Seed {
  word: number;
  known: number;
}

/**
 * The search. A climb from nowhere does not find the way: as long as no sign has a sound every wrong guess is as good as
 * the right one. So the search begins as people begin, with one equation taken on trust - this must be the name of the
 * mound, the commonest word must be "he" or "and" - and sees how far it carries. Its signs lend their sounds to other
 * words, these match or they do not, what matches lends more sounds. A wrong beginning soon stands still, a right one grows
 * like a crystal. The beginnings that carry farthest are then worked out in full.
 */
export function solve(p: Puzzle, o: SolveOptions): Solution {
  const run = new Search(p, o);
  if (p.words.some((w) => w.meant)) {
    if (o.need !== undefined) {
      run.grow([], 0);
      run.spread(o.rounds ?? 12, o.need);
    } else run.wander(o.rounds ?? 75, o.seed, o.start);
    return run.solution();
  }
  const seeds = run.seeds(o.seeds ?? 700);
  const steps = o.steps ?? 5;
  const top = (list: { s: Seed; gain: number }[], n: number): { s: Seed; gain: number }[] => list.sort((a, b) => b.gain - a.gain || a.s.word - b.s.word || a.s.known - b.s.known).slice(0, n);
  const tried = top(seeds.map((s) => ({ s, gain: run.sprout(s) })), o.sprouts ?? 50);
  const grown = top(tried.map(({ s }) => ({ s, gain: run.grow([s], steps) })), o.starts ?? 3);
  let best: Solution | undefined;
  // Where something is certain already, or known from pictures, that is a beginning too.
  for (const s of [...((p.anchors?.length ?? 0) > 0 || p.words.some((w) => w.meant) || grown.length === 0 ? [[]] : []), ...grown.map((g) => [g.s])]) {
    run.grow(s, steps);
    run.ripen(o.rounds ?? 16);
    const x = run.solution();
    if (!best || x.gain > best.gain) best = x;
  }
  return best!;
}

/**
 * What is known of a sign is kept as counts: how often it was found to answer each sound of today, by the kind of stretch
 * it covered (`D` numbers per sign and list). When a word of the texts is looked at, its own share and that of its near
 * kin (other forms and spellings of the same word) are taken out of the counts first, so that it is judged by what all
 * *other* words say about its signs. Without that every word would prove itself: four signs met nowhere else can be given
 * the sounds of any word there is.
 *
 * Odds are always against the signs standing there by chance: a sign that says `mo` is worth, where a known word has `mo`,
 * one divided by the share of all signs that say `mo`. So what a value gains for one sign it costs all others, and giving
 * a rare sign a common sound earns nothing.
 */
export class Search {
  private readonly p: Puzzle;
  private readonly cons: number[];
  private readonly vows: number[];
  private readonly C: number;
  private readonly V: number;
  /** Values a sign can have: C consonants, V vowels, C x V of consonant and vowel, C x V of vowel and consonant. */
  private readonly N: number;
  private readonly D: number;
  /** Stretches of two sounds (consonant and vowel, vowel and consonant) and of one. */
  private readonly T2: number;
  private readonly T1: number;
  private readonly logPrior: Float64Array;
  /** How well the places and the number of a sign agree with each value, a row per sign; 0 is no better than chance. */
  private readonly habit: Float64Array;
  /** What a word counts for: often said is more, one of many forms of the same word is less. */
  private readonly often: Float64Array;
  private readonly tc0: Float64Array;
  private readonly tv0: Float64Array;
  private tc: Float64Array[] = [];
  private tv: Float64Array[] = [];
  private logC: Float64Array[] = [];
  private logV: Float64Array[] = [];
  private readonly usualC: Float64Array;
  private readonly usualV: Float64Array;
  private readonly grownC: number;
  private readonly grownV: number;
  private readonly freq: Float64Array;
  private readonly hope: Float64Array;
  private readonly pair: Float64Array;
  private readonly long: Float64Array;
  private readonly kin: number[][];
  private readonly users: number[][];
  /** How strongly each known word is claimed, by all words of the texts together. */
  private readonly claimed: Float64Array;
  private readonly near: Float64Array;
  /** What each sign of each word is worth against its being there by habit: signs follow each other in every language as they like to. */
  private readonly news: Float64Array[];
  private now: Float64Array = new Float64Array(0);
  private readonly mix: Float64Array;
  private readonly stats: Float64Array;
  private readonly own: Float64Array[];
  /** What all signs together claim of each stretch before anything is known, by list: about how often it is to be written at all. */
  private readonly usual2: Float64Array[];
  private readonly usual1: Float64Array[];
  /** How often the words of a list really have each stretch, and that against the former: what a sign is worth less once its sound is known. */
  private readonly real2: Float64Array[];
  private readonly real1: Float64Array[];
  private readonly less2: Float64Array[];
  private readonly less1: Float64Array[];
  /** How much is known of a sign, 0..1, by what it was last judged by. */
  private knows = 0;
  /** The chance that a sign that begins a word is not read. */
  private readonly silent: Float64Array;
  private lead = BEFORE.slice();
  /** Words of which something is known beforehand. */
  private readonly shown: number[];
  /** Words that have said nothing about their signs. */
  private readonly quiet: Uint8Array;
  private readonly room: Float64Array;
  private readonly theta: Float64Array;
  /** What each sign says of each stretch, a row per sign and spare ones; and the same as it was when `den` was last summed up. */
  private readonly two: Float64Array[];
  private readonly one: Float64Array[];
  private readonly two0: Float64Array[];
  private readonly one0: Float64Array[];
  private readonly fresh: Uint8Array;
  private readonly den2: Float64Array[];
  private readonly den1: Float64Array[];
  // Known words laid out place by place: which stretch begins there, and what it is worth to have it written with one sign.
  private readonly from: Int32Array;
  private readonly size: Int32Array;
  private readonly i2: Int32Array;
  private readonly i1: Int32Array;
  private readonly ie: Int32Array;
  private readonly c2: Float64Array;
  private readonly c1: Float64Array;
  private readonly skip: Float64Array;
  private readonly w2: Float64Array;
  private readonly w1: Float64Array;
  private readonly we: Float64Array;
  private readonly extra: number;
  private readonly echo: number;
  /** Which known words come into question for a word of so many signs. */
  private readonly fits: Int32Array[];
  private readonly anchor: Map<number, number>;
  private post: { known: number; p: number }[][];
  /** What the lists explain of each word before anything is known, and words that stand for many alike in that. */
  private blank: Float64Array | undefined;
  private classes: { word: number; members: Set<number> }[] = [];
  private readonly F = new Float64Array(20 * 24);
  private readonly B = new Float64Array(20 * 24);
  private readonly row = new Int32Array(24);
  private readonly rest: Float64Array;
  private readonly here: Float64Array;
  private readonly score: Float64Array;
  private readonly gc: Float64Array;
  private readonly gv: Float64Array;
  private readonly tmp: Float64Array;
  private readonly odd: Float64Array;
  gain = -Infinity;

  constructor(p: Puzzle, o: SolveOptions) {
    this.p = p;
    const { cons, vows, conOf, vowOf } = lists(p.known);
    [this.cons, this.vows] = [cons, vows];
    const C = (this.C = cons.length), V = (this.V = vows.length);
    const N = (this.N = C + V + 2 * C * V);
    const D = (this.D = 3 * (C + V));
    const T2 = (this.T2 = 2 * C * V), T1 = (this.T1 = C + V);
    const S = p.signs, L = p.sources, K = p.known.length, W = p.words.length;
    this.tc0 = drift(cons, 0.63, 0.2, (id) => (WEAK.has(id) ? 0.2 : 0.04));
    this.tv0 = drift(vows, 0.58, 0.15, () => 0.14);
    this.grownC = dlog(0.05 / C);
    this.grownV = dlog(0.1 / V);

    // Known words, place by place.
    const cuts = CUTS[p.kind];
    this.extra = cuts.extra;
    this.echo = cuts.echo;
    this.from = new Int32Array(K);
    this.size = new Int32Array(K);
    let places = 0;
    p.known.forEach((k, j) => {
      this.from[j] = places;
      this.size[j] = k.form.length;
      places += k.form.length;
    });
    this.i2 = new Int32Array(places).fill(-1);
    this.i1 = new Int32Array(places);
    this.ie = new Int32Array(places).fill(-1);
    this.c2 = new Float64Array(places);
    this.c1 = new Float64Array(places);
    this.skip = new Float64Array(places);
    this.w2 = new Float64Array(places);
    this.w1 = new Float64Array(places);
    this.we = new Float64Array(places);
    // How common each sound is in the lists, for values that nothing else speaks for.
    const cf = new Float64Array(C).fill(1.5), vf = new Float64Array(V).fill(2);
    p.known.forEach(({ form }, j) => {
      const m = form.length;
      const vowel = (b: number): boolean => b < m && has(form.charCodeAt(b) & SEG_MASK, 'syllabic');
      const at = (b: number): number => { const id = form.charCodeAt(b) & SEG_MASK; return vowel(b) ? vowOf.get(quality(id))! : conOf.get(id)!; };
      for (let b = 0; b < m; b++) {
        const q = this.from[j]! + b;
        const x = at(b);
        if (vowel(b)) {
          vf[x]! += 0.3;
          this.i1[q] = C + x;
          this.c1[q] = cuts.v;
          this.skip[q] = cuts.skipV;
          // A consonant after a vowel belongs to it only where no vowel follows.
          if (b + 1 < m && !vowel(b + 1) && !vowel(b + 2)) [this.i2[q], this.c2[q]] = [C * V + at(b + 1) * V + x, cuts.vc];
        } else {
          cf[x]! += 0.3;
          const open = vowel(b + 1);
          this.i1[q] = x;
          this.c1[q] = open ? cuts.c : cuts.codaC;
          this.skip[q] = open ? cuts.skipC : cuts.skipCoda;
          if (open) [this.i2[q], this.c2[q]] = [x * V + at(b + 1), cuts.cv];
        }
        if (b > 0 && vowel(b - 1)) this.ie[q] = C + at(b - 1);
      }
    });
    this.usual2 = Array.from({ length: L }, () => new Float64Array(T2));
    this.usual1 = Array.from({ length: L }, () => new Float64Array(T1));
    this.less2 = Array.from({ length: L }, () => new Float64Array(T2).fill(1));
    this.less1 = Array.from({ length: L }, () => new Float64Array(T1).fill(1));
    this.real2 = Array.from({ length: L }, () => new Float64Array(T2).fill(0.03));
    this.real1 = Array.from({ length: L }, () => new Float64Array(T1).fill(0.03));
    p.known.forEach(({ form, source }, j) => {
      const u2 = this.real2[source]!, u1 = this.real1[source]!;
      for (let b = 0; b < form.length; b++) {
        const q = this.from[j]! + b;
        if (this.i2[q]! >= 0) u2[this.i2[q]!]! += this.c2[q]!;
        // A vowel after a consonant is written alone only where the consonant was.
        const after = b > 0 && this.i1[q]! >= C && this.i1[q - 1]! < C;
        u1[this.i1[q]!]! += this.c1[q]! * (after ? this.c1[q - 1]! + this.skip[q - 1]! : 1);
      }
    });
    for (let l = 0; l < L; l++) {
      const all = this.real2[l]!.reduce((a, b) => a + b, 0) + this.real1[l]!.reduce((a, b) => a + b, 0);
      for (const u of [this.real2[l]!, this.real1[l]!]) for (let k = 0; k < u.length; k++) u[k]! /= all;
    }
    const cs = cf.reduce((a, b) => a + b, 0), vs = vf.reduce((a, b) => a + b, 0);
    this.usualC = cf.map((x) => x / cs);
    this.usualV = vf.map((x) => x / vs);
    const [scv, svc, sv, sc] = SHAPES[p.kind];
    this.logPrior = new Float64Array(N);
    for (let c = 0; c < C; c++) this.logPrior[c] = dlog(sc * this.usualC[c]! + 1e-9);
    for (let v = 0; v < V; v++) this.logPrior[C + v] = dlog(sv * this.usualV[v]! + 1e-9);
    for (let c = 0; c < C; c++)
      for (let v = 0; v < V; v++) {
        this.logPrior[C + V + c * V + v] = dlog(scv * this.usualC[c]! * this.usualV[v]! + 1e-9);
        this.logPrior[C + V + C * V + c * V + v] = dlog(svc * this.usualC[c]! * this.usualV[v]! + 1e-9);
      }

    // The texts.
    this.kin = families(p.words);
    this.users = Array.from({ length: S }, () => []);
    p.words.forEach((w, i) => new Set(w.signs).forEach((x) => this.users[x]!.push(i)));
    this.silent = new Float64Array(S).fill(BEFORE[1]!);
    if (p.kind === 'words-and-syllables') {
      const firsts = Array.from({ length: S }, () => new Set<number>()), all = new Float64Array(S), first = new Float64Array(S);
      for (const { signs: w } of p.words)
        w.forEach((s, a) => {
          all[s]!++;
          if (a === 0 && w.length > 1) [first[s], firsts[s]] = [first[s]! + 1, firsts[s]!.add(w[1]!)];
        });
      for (let s = 0; s < S; s++) if (firsts[s]!.size >= 4 && first[s]! > 0.8 * all[s]!) this.silent[s] = SILENT;
    }
    this.long = new Float64Array(24).fill(0.004);
    for (const w of p.words) this.long[w.signs.length]! += 1 / W;
    this.freq = new Float64Array(S).fill(0.5);
    for (const w of p.words) for (const s of w.signs) this.freq[s]! += 1;
    const all = this.freq.reduce((a, b) => a + b, 0);
    for (let s = 0; s < S; s++) this.freq[s]! /= all;
    // How many of the words are on a list at all depends on how long the lists are: about every fourth listed word turns up
    // in the texts, in one spelling or another. Measured on four languages: of rare words one in ten, of the commonest one in
    // three. This number is the keel of the whole: words lend each other weight, so an error in it counts squared.
    const base = Math.min(0.3, (0.28 * K) / Math.max(1, W)) * ((o.hope ?? 0.3) / 0.3);
    this.hope = Float64Array.from(p.words, (w) => Math.min(0.5, base * (1 + 0.9 * dlog(Math.max(1, w.count / 9)))));

    // Before any sound is known: does it occur as often as its meaning lets one expect, and is it at home on the mound?
    const tokens = p.words.reduce((n, w) => n + w.count, 0);
    this.pair = new Float64Array(W * K);
    const byMound = new Map<number, number>();
    p.words.forEach((w) => w.at.forEach((share, m) => byMound.set(m, (byMound.get(m) ?? 0) + (w.signs.length >= 2 ? w.count * share * share * share : 0))));
    p.words.forEach((w, i) => {
      let sum = 0;
      p.known.forEach((k, j) => {
        if (k.mound === undefined) {
          // Within a factor of four or so of what its meaning lets one expect; inflected forms and spellings share it.
          const d = dlog(w.count + 0.5) - dlog(k.share * tokens * 0.5 + 0.5);
          sum += this.pair[i * K + j] = dexp((-d * d) / 3.4) + 0.02;
        } else {
          const share = w.at.get(k.mound) ?? 0;
          // Half of the mounds are named in their own texts; which of the words that are at home there it is, nobody knows.
          // Oftener still a town is spoken of elsewhere, in letters and lists: a long word anywhere may be its name.
          this.pair[i * K + j] = w.signs.length < 2 ? 1e-5 : (w.signs.length < 4 ? 0.004 : 0.02) + (share === 0 ? 0 : (0.3 * w.count * share * share * share) / byMound.get(k.mound)!);
        }
      });
      // Where it stands says something of what it means: figures stand beside what is counted, and beside years and days.
      if (w.counted !== undefined && w.count >= 2) {
        const n = Math.min(12, w.count), c = Math.round((n * w.counted) / w.count);
        sum = 0;
        p.known.forEach((k, j) => {
          if (k.mound !== undefined) return;
          sum += this.pair[i * K + j]! *= among(c, n, k.counted ?? 0.06);
        });
      }
      p.known.forEach((k, j) => {
        if (k.mound === undefined) this.pair[i * K + j]! /= sum;
      });
    });
    // Where the meaning is known, that is worth more than all guesses from how often it is said. A picture may deceive, though.
    p.words.forEach((w, i) => {
      if (!w.meant) return;
      const all = w.meant.reduce((n, m) => n + m.p, 0);
      const free = 0.03;
      const was = this.hope[i]!;
      this.hope[i] = Math.min(0.9, all + free * was);
      for (let j = 0; j < K; j++) this.pair[i * K + j]! *= (free * was) / this.hope[i]!;
      for (const m of w.meant) this.pair[i * K + m.known]! += m.p / this.hope[i]!;
    });
    this.shown = p.words.flatMap((w, i) => (w.meant && w.meant.length > 0 && w.signs.length > 1 ? [i] : []));
    this.often = Float64Array.from(p.words, (w, i) => Math.min(3, Math.sqrt(w.count)) / Math.sqrt(1 + this.kin[i]!.length));
    this.habit = this.habits();
    for (const { sign, form } of p.fixed ?? []) this.write(sign, form);
    // Three signs do not write twelve sounds, nor eight signs two.
    this.fits = Array.from({ length: 24 }, (_, n) => Int32Array.from(p.known.flatMap((k, j) => (k.form.length > 0 && n <= k.form.length + 5 && k.form.length <= 2.6 * n + 2.5 ? [j] : []))));

    this.claimed = new Float64Array(K);
    this.near = new Float64Array(K);
    this.news = this.unforeseen();
    this.mix = new Float64Array(L).fill(1);
    this.stats = new Float64Array(S * L * D);
    this.own = p.words.map((w) => new Float64Array(w.signs.length * L * D));
    this.quiet = new Uint8Array(W).fill(1);
    this.room = new Float64Array(N).fill(1);
    this.theta = new Float64Array(S * N);
    const table = (n: number): Float64Array[] => Array.from({ length: L }, () => new Float64Array(n));
    this.two = table((S + SPARE) * T2);
    this.one = table((S + SPARE) * T1);
    this.two0 = table(S * T2);
    this.one0 = table(S * T1);
    this.den2 = table(T2);
    this.den1 = table(T1);
    this.fresh = new Uint8Array(S);
    this.anchor = new Map(p.anchors?.map((a) => [a.word, a.known]) ?? []);
    this.post = p.words.map(() => []);
    this.rest = new Float64Array(L * D);
    this.here = new Float64Array(N);
    this.score = new Float64Array(N);
    this.gc = new Float64Array(2 * C);
    this.gv = new Float64Array(2 * V);
    this.tmp = new Float64Array(V);
    this.odd = new Float64Array(K);
  }

  /** Holds a sign to what is written in ink, or to what of the sounds of the lists comes nearest to it. */
  private write(s: number, form: Form): void {
    const { C, V, N, cons, vows, habit } = this;
    const ids = [...form].map((x) => x.charCodeAt(0) & SEG_MASK);
    const at = ids.findIndex((id) => has(id, 'syllabic'));
    const v = at < 0 ? undefined : quality(ids[at]!);
    const c = ids.find((id) => !has(id, 'syllabic'));
    const back = at === 0 && c !== undefined;
    const off = (x: number | undefined, y: number): number => (x === undefined ? 1 : distance(x, y));
    for (let k = 0; k < N; k++) {
      const pair = k - C - V;
      let d: number;
      if (k < C) d = off(c, cons[k]!) + (v === undefined ? 0 : 1);
      else if (k < C + V) d = off(v, vows[k - C]!) + (c === undefined ? 0 : 1);
      else d = off(c, cons[Math.floor((pair % (C * V)) / V)]!) + off(v, vows[pair % V]!) + (pair >= C * V === back ? 0 : 1);
      habit[s * N + k] = -INK * d;
    }
  }

  /**
   * How a sign is used before anybody can read it: some sounds begin words, some end them, some are everywhere. Compared
   * with the words of the lists, blurred by what time does to sounds. Weak for one sign, not weak for sixty.
   */
  private habits(): Float64Array {
    const { p, C, V, N, tc0, tv0 } = this;
    const S = p.signs;
    const now = [0, 1, 2].map(() => ({ two: new Float64Array(2 * C * V), one: new Float64Array(C + V) }));
    p.known.forEach((k, j) => {
      const m = this.size[j]!;
      const u = k.mound !== undefined ? 0.5 : 1;
      for (let b = 0; b < m; b++) {
        const q = this.from[j]! + b;
        const put = (t: 'two' | 'one', idx: number, x: number, end: number): void => {
          if (b === 0) return void (now[0]![t][idx]! += x);
          // Half of the words of a text have something behind them.
          const last = end === m ? AFTER[0]! : 0;
          now[2]![t][idx]! += x * last;
          now[1]![t][idx]! += x * (1 - last);
        };
        if (this.i2[q]! >= 0) put('two', this.i2[q]!, u * this.c2[q]!, b + 2);
        put('one', this.i1[q]!, u * this.c1[q]!, b + 1);
      }
    });
    // From sounds of today to old ones, for each place; a little of everything, since the lists are short.
    const old = now.map(({ two, one }) => {
      const r = new Float64Array(N);
      for (let way = 0; way < 2; way++) {
        const at = way * C * V, to = C + V + at;
        const mc = new Float64Array(C), mv = new Float64Array(V);
        let all = 0;
        for (let c = 0; c < C; c++) for (let v = 0; v < V; v++) {
          const x = two[at + c * V + v]!;
          mc[c]! += x;
          mv[v]! += x;
          all += x;
        }
        const half = new Float64Array(C * V);
        for (let c = 0; c < C; c++) for (let d = 0; d < C; d++) for (let v = 0; v < V; v++)
          half[c * V + v]! += tc0[c * (C + 1) + d]! * (0.6 * two[at + d * V + v]! + (0.4 * mc[d]! * mv[v]!) / (all + EPS));
        for (let c = 0; c < C; c++) for (let v = 0; v < V; v++) for (let w = 0; w < V; w++) r[to + c * V + v]! += tv0[v * (V + 1) + w]! * half[c * V + w]!;
      }
      for (let c = 0; c < C; c++) for (let d = 0; d < C; d++) r[c]! += tc0[c * (C + 1) + d]! * one[d]!;
      for (let v = 0; v < V; v++) for (let w = 0; w < V; w++) r[C + v]! += tv0[v * (V + 1) + w]! * one[C + w]!;
      return r;
    });
    const all = old.reduce((n, r) => n + r.reduce((a, b) => a + b, 0), 0);
    const shares = old.map((r) => r.reduce((a, b) => a + b, 0) / all);
    const used = [0, 1, 2].map(() => new Float64Array(S));
    let tokens = 0;
    p.words.forEach((w, i) => w.signs.forEach((s, a) => {
      const u = 1 / Math.sqrt(1 + this.kin[i]!.length);
      used[a === 0 ? 0 : a === w.signs.length - 1 ? 2 : 1]![s]! += u;
      tokens += u;
    }));
    const out = new Float64Array(S * N);
    for (let s = 0; s < S; s++) {
      const n = used[0]![s]! + used[1]![s]! + used[2]![s]!;
      let mean = 0, sum = 0;
      for (let k = 0; k < N; k++) {
        const mine = old[0]![k]! + old[1]![k]! + old[2]![k]!;
        const d = dlog(n + 0.7) - dlog((mine / all) * tokens + 0.7);
        let x = (-d * d) / 2.4;
        // Which end of the word it likes. Its places are not independent of each other, so they count for less.
        for (let q = 0; q < 3; q++) {
          const rate = (old[q]![k]! + 3 * shares[q]!) / (mine + 3) / shares[q]!;
          x += 0.4 * used[q]![s]! * Math.min(1, 12 / (n + EPS)) * dlog(0.1 + 0.9 * rate);
        }
        out[s * N + k] = x;
        const prior = dexp(this.logPrior[k]!);
        mean += prior * dexp(x);
        sum += prior;
      }
      const chance = dlog(mean / sum);
      for (let k = 0; k < N; k++) out[s * N + k]! -= chance;
    }
    return out;
  }

  /**
   * How much less likely each sign of a word is by its frequency alone than by its neighbours and its place in the word.
   * Every language has its favourite sequences and endings, and a match that rests on such a sequence is worth less.
   * Judged by words that are no kin of the one in hand: those repeat it because they are the same word.
   */
  private unforeseen(): Float64Array[] {
    const { p, freq, kin } = this;
    const S = p.signs;
    const next = new Float64Array(S * S), after = new Float64Array(S), at = [0, 1, 2].map(() => new Float64Array(S)), n = [0, 0, 0];
    const put = (i: number, f: number): void => {
      const w = p.words[i]!.signs;
      const x = f / Math.sqrt(1 + kin[i]!.length);
      w.forEach((s, a) => {
        const q = a === 0 ? 0 : a === w.length - 1 ? 2 : 1;
        at[q]![s]! += x;
        n[q]! += x;
        if (a > 0) {
          next[w[a - 1]! * S + s]! += x;
          after[w[a - 1]!]! += x;
        }
      });
    };
    p.words.forEach((_, i) => put(i, 1));
    return p.words.map(({ signs: w }, i) => {
      put(i, -1);
      for (const j of kin[i]!) put(j, -1);
      const out = Float64Array.from(w, (s, a) => {
        const q = a === 0 ? 0 : a === w.length - 1 ? 2 : 1;
        const place = (at[q]![s]! + 8 * freq[s]!) / (n[q]! + 8);
        const by = a === 0 ? place : 0.5 * place + 0.5 * ((next[w[a - 1]! * S + s]! + 6 * place) / (after[w[a - 1]!]! + 6));
        return Math.min(2, freq[s]! / by);
      });
      put(i, 1);
      for (const j of kin[i]!) put(j, 1);
      return out;
    });
  }

  /** What the habits of the signs say for the values they have now. */
  private fitting(): number {
    const { p, N, theta, habit } = this;
    let sum = 0;
    for (let s = 0; s < p.signs; s++) for (let k = 0; k < N; k++) sum += theta[s * N + k]! * habit[s * N + k]!;
    return sum;
  }

  // -- From counts to values, from values to odds ------------------------------------------------------------------------

  /** Log of how well each value explains what a sign was found to answer, into `score`. */
  private explain(stats: Float64Array, at: number): void {
    const { C, V, D, p, gc, gv, score: out } = this;
    out.fill(0);
    const oCV = C + V, oVC = C + V + C * V;
    for (let l = 0; l < p.sources; l++) {
      const q = at + l * D;
      const LC = this.logC[l]!, LV = this.logV[l]!;
      // Consonant and vowel: consonants at 0, vowels at C. Vowel and consonant: C + V, 2C + V. Alone: 2(C + V), 3C + 2V.
      const cvC = q, cvV = q + C, vcC = q + C + V, vcV = q + 2 * C + V, oneC = q + 2 * (C + V), oneV = q + 3 * C + 2 * V;
      let tCV = 0, tVC = 0, tC = 0, tV = 0;
      for (let d = 0; d < C; d++) {
        tCV += stats[cvC + d]!;
        tVC += stats[vcC + d]!;
        tC += stats[oneC + d]!;
      }
      for (let d = 0; d < V; d++) tV += stats[oneV + d]!;
      if (tCV + tVC + tC + tV < 1e-6) continue;
      for (let c = 0; c < C; c++) {
        const row = c * (C + 1);
        let a = 0, b = 0, m = 0;
        for (let d = 0; d < C; d++) {
          const x = LC[row + d]!;
          a += stats[cvC + d]! * x;
          b += stats[vcC + d]! * x;
          m += stats[oneC + d]! * x;
        }
        const gone = tV * LC[row + C]!;
        gc[c] = a + m + gone + tVC * NONE;
        gc[C + c] = b + m + gone + tCV * NONE;
        out[c]! += a + m + (tV + tVC) * NONE + tCV * this.grownV;
      }
      for (let v = 0; v < V; v++) {
        const row = v * (V + 1);
        let a = 0, b = 0, m = 0;
        for (let d = 0; d < V; d++) {
          const x = LV[row + d]!;
          a += stats[cvV + d]! * x;
          b += stats[vcV + d]! * x;
          m += stats[oneV + d]! * x;
        }
        gv[v] = a + m + tC * MUTE;
        gv[V + v] = b + m + tC * AGAIN;
        out[C + v]! += a + m + (tC + tVC) * NONE + tCV * this.grownC;
      }
      for (let c = 0; c < C; c++)
        for (let v = 0; v < V; v++) {
          out[oCV + c * V + v]! += gc[c]! + gv[v]!;
          out[oVC + c * V + v]! += gc[C + c]! + gv[V + v]!;
        }
    }
  }

  /** From counts to a distribution over values. */
  private believe(s: number, stats: Float64Array, at: number, out: Float64Array, to: number): void {
    const { N, score, logPrior, habit, room } = this;
    this.explain(stats, at);
    this.knows = this.told(stats, at);
    let most = -Infinity;
    for (let k = 0; k < N; k++) {
      score[k] = score[k]! + logPrior[k]! + habit[s * N + k]!;
      if (score[k]! > most) most = score[k]!;
    }
    let sum = 0;
    for (let k = 0; k < N; k++) sum += out[to + k] = score[k]! - most > -30 ? dexp(score[k]! - most) * room[k]! : 0;
    for (let k = 0; k < N; k++) out[to + k]! /= sum;
  }

  /** How much has been said about a sign, from nothing to everything one could wish. */
  private told(stats: Float64Array, at: number): number {
    const { C, V, D } = this;
    let sum = 0;
    for (let l = 0; l < this.p.sources; l++) {
      const q = at + l * D;
      for (let d = 0; d < C; d++) sum += stats[q + d]! + stats[q + C + V + d]! + stats[q + 2 * (C + V) + d]!;
      for (let d = 0; d < V; d++) sum += stats[q + 3 * C + 2 * V + d]!;
    }
    return sum / (sum + 0.35);
  }

  /**
   * Of a sign nobody knows nothing follows, whatever stands in its place. One that is known tells as much as its sound is rare
   * among the words of the list: a common syllable in the right place is no wonder. This is by how much that is less (or more)
   * than what `price` pays.
   */
  private floors(): void {
    for (let l = 0; l < this.p.sources; l++)
      for (const [x, den, blank, real] of [[this.less2[l]!, this.den2[l]!, this.usual2[l]!, this.real2[l]!], [this.less1[l]!, this.den1[l]!, this.usual1[l]!, this.real1[l]!]] as const)
        for (let k = 0; k < x.length; k++) x[k] = Math.min(1.6, Math.max(den[k]!, blank[k]!) / Math.max(den[k]!, real[k]!));
  }

  /** What a sign is worth in each place, as far as it is known. */
  private temper(l: number, row: number, knows: number): void {
    const { T2, T1 } = this;
    const two = this.two[l]!, one = this.one[l]!, x2 = this.less2[l]!, x1 = this.less1[l]!;
    for (let k = 0; k < T2; k++) two[row * T2 + k]! *= 1 - knows + knows * x2[k]!;
    for (let k = 0; k < T1; k++) one[row * T1 + k]! *= 1 - knows + knows * x1[k]!;
  }

  /** What a sign with this distribution over values says about the sounds of today, into a row. */
  private emit(theta: Float64Array, at: number, l: number, two: Float64Array, one: Float64Array, row: number): void {
    const { C, V, T2, T1, tmp } = this;
    const tc = this.tc[l]!, tv = this.tv[l]!;
    const r2 = row * T2, rC = row * T1, rV = row * T1 + C;
    two.fill(0, r2, r2 + T2);
    one.fill(0, rC, rC + T1);
    for (let way = 0; way < 2; way++) {
      const from = at + C + V + way * C * V;
      const into = r2 + way * C * V;
      for (let c = 0; c < C; c++) {
        let sum = 0, any = 0;
        tmp.fill(0);
        for (let v = 0; v < V; v++) {
          const x = theta[from + c * V + v]!;
          if (x < 1e-7) continue;
          any += x;
          const q = v * (V + 1);
          // A vowel that is not read, or one said again after the sign before.
          sum += x * (way === 0 ? tv[q + V]! + 0.05 : 0.45);
          for (let w = 0; w < V; w++) tmp[w]! += x * tv[q + w]!;
        }
        if (any < 1e-7) continue;
        const gone = tc[c * (C + 1) + C]!;
        for (let w = 0; w < V; w++) one[rV + w]! += gone * tmp[w]!;
        for (let d = 0; d < C; d++) {
          const t = tc[c * (C + 1) + d]!;
          one[rC + d]! += sum * t;
          if (t < 2e-4) continue;
          const o = into + d * V;
          for (let w = 0; w < V; w++) two[o + w]! += t * tmp[w]!;
        }
      }
    }
    for (let c = 0; c < C; c++) {
      const x = theta[at + c]!;
      if (x < 1e-7) continue;
      for (let d = 0; d < C; d++) {
        const t = x * tc[c * (C + 1) + d]!;
        one[rC + d]! += t;
        // A consonant alone may have had a vowel grown behind it since.
        for (let w = 0; w < V; w++) two[r2 + d * V + w]! += (t * 0.1) / V;
      }
    }
    for (let v = 0; v < V; v++) {
      const x = theta[at + C + v]!;
      if (x < 1e-7) continue;
      for (let w = 0; w < V; w++) {
        const t = x * tv[v * (V + 1) + w]!;
        one[rV + w]! += t;
        for (let d = 0; d < C; d++) two[r2 + d * V + w]! += (t * 0.05) / C;
      }
    }
  }

  /** Puts what a sign says into a row, measured against all signs including itself as it is now. */
  private voice(theta: Float64Array, at: number, s: number, row: number): void {
    const { T2, T1 } = this;
    const f = this.freq[s]!;
    for (let l = 0; l < this.p.sources; l++) {
      const two = this.two[l]!, one = this.one[l]!;
      this.emit(theta, at, l, two, one, row);
      const d2 = this.den2[l]!, d1 = this.den1[l]!, z2 = this.two0[l]!, z1 = this.one0[l]!;
      for (let k = 0; k < T2; k++) {
        const x = two[row * T2 + k]!;
        two[row * T2 + k] = (x * d2[k]!) / (d2[k]! + f * (x - z2[s * T2 + k]!));
      }
      for (let k = 0; k < T1; k++) {
        const x = one[row * T1 + k]!;
        one[row * T1 + k] = (x * d1[k]!) / (d1[k]! + f * (x - z1[s * T1 + k]!));
      }
      this.temper(l, row, this.knows);
    }
  }

  /** The row that holds what is known of a sign now. */
  private sounding(s: number): number {
    if (!this.fresh[s]) {
      this.believe(s, this.stats, s * this.p.sources * this.D, this.theta, s * this.N);
      this.voice(this.theta, s * this.N, s, s);
      this.fresh[s] = 1;
    }
    return s;
  }

  /** What every stretch of every known word is worth, after `den` has changed. */
  private price(): void {
    const { p, i1, i2, ie, c1, c2, w1, w2, we } = this;
    for (let j = 0; j < p.known.length; j++) {
      const l = p.known[j]!.source;
      const d2 = this.den2[l]!, d1 = this.den1[l]!, u2 = this.usual2[l]!, u1 = this.usual1[l]!;
      for (let q = this.from[j]!, end = q + this.size[j]!; q < end; q++) {
        if (i2[q]! >= 0) w2[q] = c2[q]! / Math.max(u2[i2[q]!]!, d2[i2[q]!]!);
        w1[q] = c1[q]! / Math.max(u1[i1[q]!]!, d1[i1[q]!]!);
        if (ie[q]! >= 0) we[q] = this.echo / Math.max(u1[ie[q]!]!, d1[ie[q]!]!);
      }
    }
  }

  // -- One word against one known word -------------------------------------------------------------------------------------

  /** Odds of `n` signs (rows in `row`) if the known word `j` was meant; the table stays in `F`, by signs and sounds used. */
  private forward(n: number, j: number, two: Float64Array, one: Float64Array): number {
    const { F, row, now, i1, i2, ie, w1, w2, we, skip, T2, T1, extra, lead } = this;
    const m = this.size[j]!, M = m + 1, base = this.from[j]!;
    F.fill(0, 0, (n + 1) * M);
    for (let a = 0; a < lead.length && a < n; a++) for (let b = 0; b < FRONT.length && 2 * b < m; b++) F[a * M + b] = lead[a]! * FRONT[b]!;
    let total = 0;
    for (let a = 0; a <= n; a++) {
      const r2 = a < n ? row[a]! * T2 : 0, r1 = a < n ? row[a]! * T1 : 0;
      const o = a * M;
      const g = a < n ? now[a]! : 0;
      for (let b = 0; b < m; b++) {
        const at = F[o + b]!;
        if (at === 0) continue;
        const q = base + b;
        F[o + b + 1]! += at * skip[q]!;
        if (a === n) continue;
        if (i2[q]! >= 0) F[o + M + b + 2]! += at * g * w2[q]! * two[r2 + i2[q]!]!;
        F[o + M + b + 1]! += at * g * w1[q]! * one[r1 + i1[q]!]!;
        if (a > 0 && b > 0) F[o + M + b]! += at * g * (ie[q]! >= 0 ? extra + we[q]! * one[r1 + ie[q]!]! : extra);
      }
      const rest = n - a;
      if (rest < AFTER.length) for (let t = 0; t < TAIL.length && 2 * t < m; t++) total += F[o + m - t]! * AFTER[rest]! * TAIL[t]!;
    }
    return total;
  }

  /** The same from the other end: what is still to come after so many signs and sounds. */
  private backward(n: number, j: number, two: Float64Array, one: Float64Array): void {
    const { B, row, now, i1, i2, ie, w1, w2, we, skip, T2, T1, extra } = this;
    const m = this.size[j]!, M = m + 1, base = this.from[j]!;
    B.fill(0, 0, (n + 2) * M + 2);
    for (let a = n; a >= 0; a--) {
      const r2 = a < n ? row[a]! * T2 : 0, r1 = a < n ? row[a]! * T1 : 0;
      const o = a * M;
      const rest = n - a;
      const end = rest < AFTER.length ? AFTER[rest]! : 0;
      B[o + m] = end * TAIL[0]!;
      for (let b = m - 1; b >= 0; b--) {
        const q = base + b;
        let sum = B[o + b + 1]! * skip[q]!;
        if (a < n) {
          let on = B[o + M + b + 1]! * w1[q]! * one[r1 + i1[q]!]!;
          if (i2[q]! >= 0) on += B[o + M + b + 2]! * w2[q]! * two[r2 + i2[q]!]!;
          if (a > 0 && b > 0) on += B[o + M + b]! * (ie[q]! >= 0 ? extra + we[q]! * one[r1 + ie[q]!]! : extra);
          sum += on * now[a]!;
        }
        const t = m - b;
        B[o + b] = t < TAIL.length && 2 * t < m ? sum + end * TAIL[t]! : sum;
      }
    }
  }

  /** Rows for the signs of a word as they are without what the word itself (if `self`) and its kin have said. */
  private hear(i: number, self: boolean, kin: readonly number[] = this.kin[i]!): void {
    const { p, D, stats, rest, row } = this;
    const { signs: w } = p.words[i]!;
    const size = p.sources * D;
    for (let a = 0; a < w.length; a++) {
      const s = w[a]!;
      const again = w.indexOf(s);
      if (again < a) {
        row[a] = row[again]!;
        continue;
      }
      let said = false;
      for (let x = self ? -1 : 0; x < kin.length; x++) {
        const other = x < 0 ? i : kin[x]!;
        if (this.quiet[other]) continue;
        const theirs = this.own[other]!;
        const signs = p.words[other]!.signs;
        for (let b = 0; b < signs.length; b++) {
          if (signs[b] !== s) continue;
          if (!said) for (let k = 0; k < size; k++) rest[k] = stats[s * size + k]!;
          said = true;
          for (let k = 0; k < size; k++) rest[k] = Math.max(0, rest[k]! - theirs[b * size + k]!);
        }
      }
      if (said) {
        this.believe(s, rest, 0, this.here, 0);
        this.voice(this.here, 0, s, p.signs + a);
        row[a] = p.signs + a;
      } else row[a] = this.sounding(s);
    }
  }

  /** The sum of all explanations of a word, the odds of each in `odd`. */
  private weigh(i: number): number {
    const { p, odd, near, claimed } = this;
    const K = p.known.length;
    const n = p.words[i]!.signs.length;
    this.now = this.news[i]!;
    const mute = this.silent[p.words[i]!.signs[0]!]!;
    [this.lead[0], this.lead[1]] = [1 - mute - BEFORE[2]!, mute];
    // A word of today goes back to one word of the past. What this word and its kin claim is theirs as far as nobody else does.
    const kin = this.kin[i]!;
    for (let x = -1; x < kin.length; x++) {
      const other = x < 0 ? i : kin[x]!;
      for (const c of this.post[other]!) near[c.known]! += c.p * this.often[other]!;
    }
    const hope = this.hope[i]!;
    const expect = hope / this.long[n]!;
    let sum = 1 - hope;
    const fits = this.fits[n]!;
    for (let x = 0; x < fits.length; x++) {
      const j = fits[x]!;
      const { source } = p.known[j]!;
      const ours = claimed[j]! <= near[j]! ? 1 : (near[j]! + SLACK) / (claimed[j]! + SLACK);
      sum += odd[j] = this.forward(n, j, this.two[source]!, this.one[source]!) * this.pair[i * K + j]! * ours * ours * this.mix[source]! * expect;
    }
    for (let x = -1; x < kin.length; x++) for (const c of this.post[x < 0 ? i : kin[x]!]!) near[c.known] = 0;
    return sum;
  }

  /** The log of what the lists explain of a word in the light of all others. Changes nothing. */
  private judge(i: number): number {
    this.hear(i, true);
    return this.often[i]! * dlog(this.weigh(i) / (1 - this.hope[i]!));
  }

  /** Looks at a word in the light of all others, and lets it say what it has to say about its signs. */
  private look(i: number): number {
    const { p, odd } = this;
    const { signs: w, count } = p.words[i]!;
    const n = w.length;
    this.unsay(i);
    this.hear(i, false);
    let sum = this.weigh(i);
    const gain = this.often[i]! * dlog(sum / (1 - this.hope[i]!));
    const fixed = this.anchor.get(i);
    const list: { known: number; p: number }[] = [];
    if (fixed !== undefined) list.push({ known: fixed, p: 1 });
    else {
      const fits = this.fits[n]!;
      for (let x = 0; x < fits.length; x++) if (odd[fits[x]!]! > 0.004 * sum) list.push({ known: fits[x]!, p: odd[fits[x]!]! / sum });
    }
    this.post[i] = list;
    if (list.length === 0) return gain;
    this.say(i, list, fixed !== undefined ? 3 : Math.min(1.8, 0.7 + 0.3 * Math.sqrt(count)));
    return gain;
  }

  /** What a word says about its signs if it is one of these known words. The rows for its signs must be in place. */
  private say(i: number, list: readonly { known: number; p: number }[], weight: number): void {
    const { p, C, V, D, F, B, row, i1, i2, w1, w2, T2, T1 } = this;
    const L = p.sources;
    const w = p.words[i]!.signs;
    const n = w.length;
    const own = this.own[i]!;
    for (const { known: j, p: q } of list) {
      const { source } = p.known[j]!;
      const two = this.two[source]!, one = this.one[source]!;
      const total = this.forward(n, j, two, one);
      if (!(total > 0)) continue;
      this.backward(n, j, two, one);
      const m = this.size[j]!, M = m + 1, base = this.from[j]!;
      const u = (q * weight) / total;
      for (let a = 0; a < n; a++) {
        const o = (a * L + source) * D;
        const r2 = row[a]! * T2, r1 = row[a]! * T1, z0 = this.now[a]!;
        for (let b = 0; b < m; b++) {
          const at = F[a * M + b]!;
          if (at === 0) continue;
          const y = base + b;
          const next = (a + 1) * M + b;
          const k = i2[y]!;
          if (k >= 0) {
            const g = at * z0 * w2[y]! * two[r2 + k]! * B[next + 2]! * u;
            const back = k >= C * V;
            const z = back ? k - C * V : k;
            const c = Math.floor(z / V);
            own[o + (back ? C + V : 0) + c]! += g;
            own[o + (back ? 2 * C + V : C) + (z - c * V)]! += g;
          }
          own[o + 2 * (C + V) + i1[y]!]! += at * z0 * w1[y]! * one[r1 + i1[y]!]! * B[next + 1]! * u;
        }
      }
    }
    const size = L * D;
    this.quiet[i] = 0;
    for (let a = 0; a < n; a++) {
      const s = w[a]!;
      for (let k = 0; k < size; k++) this.stats[s * size + k]! += own[a * size + k]!;
      this.fresh[s] = 0;
    }
  }

  /** Takes back what a word has said about its signs. */
  private unsay(i: number): void {
    if (this.quiet[i]) return;
    const { p, D, stats } = this;
    const own = this.own[i]!;
    const size = p.sources * D;
    p.words[i]!.signs.forEach((s, a) => {
      for (let k = 0; k < size; k++) stats[s * size + k] = Math.max(0, stats[s * size + k]! - own[a * size + k]!);
      this.fresh[s] = 0;
    });
    own.fill(0);
    this.quiet[i] = 1;
  }

  // -- All signs together --------------------------------------------------------------------------------------------------

  /** Takes stock: what became of the sounds, who claims what, how crowded each value is, what every stretch is worth. */
  private settle(learn: boolean): void {
    const { p, N, D, T2, T1, theta, freq } = this;
    const S = p.signs, L = p.sources, K = p.known.length, W = p.words.length;
    if (learn) {
      const byList = new Float64Array(L), count = new Float64Array(L);
      this.claimed.fill(0);
      this.post.forEach((list, i) => {
        for (const { known, p: q } of list) {
          this.claimed[known]! += q * this.often[i]!;
          byList[p.known[known]!.source]! += q;
        }
      });
      // Lists of related languages explain more than others.
      for (const k of p.known) count[k.source]! += 1;
      if (this.shown.length > 0) this.living();
      else if (L > 1) for (let l = 0; l < L; l++) this.mix[l] = Math.min(2, Math.max(0.35, 0.5 * this.mix[l]! + (0.5 * (byList[l]! + 4)) / (0.15 * W * (count[l]! / K) + 4)));
      this.fates();
    }
    // A match may be a wrong one, and then its sounds are any sounds. So no single match can prove or rule out a value.
    const wary = (t: Float64Array, common: Float64Array, n: number): Float64Array =>
      t.map((x, k) => (k % (n + 1) === n ? dlog(x + 1e-3) : dlog((1 - DOUBT) * x + DOUBT * common[k % (n + 1)]!)));
    this.logC = this.tc.map((t) => wary(t, this.usualC, this.C));
    this.logV = this.tv.map((t) => wary(t, this.usualV, this.V));
    // No value for more than about one sign: what is claimed twice is shared, and signs look elsewhere.
    const most = p.kind === 'words-and-syllables' ? 1.8 : 1.2;
    this.room.fill(1);
    for (let r = 0; r < (learn ? 4 : 1); r++) {
      for (let s = 0; s < S; s++) this.believe(s, this.stats, s * L * D, theta, s * N);
      if (!learn) break;
      for (let k = 0; k < N; k++) {
        let sum = 0;
        for (let s = 0; s < S; s++) sum += theta[s * N + k]!;
        this.room[k] = Math.max(1e-3, this.room[k]! * (sum > most ? most / sum : Math.min(1.5, 1 / this.room[k]!)));
      }
    }
    for (let l = 0; l < L; l++) {
      const d2 = this.den2[l]!.fill(EPS), d1 = this.den1[l]!.fill(EPS);
      const two = this.two[l]!, one = this.one[l]!;
      for (let s = 0; s < S; s++) {
        this.emit(theta, s * N, l, two, one, s);
        const f = freq[s]!;
        for (let k = 0; k < T2; k++) d2[k]! += f * two[s * T2 + k]!;
        for (let k = 0; k < T1; k++) d1[k]! += f * one[s * T1 + k]!;
      }
      this.two0[l]!.set(two.subarray(0, S * T2));
      this.one0[l]!.set(one.subarray(0, S * T1));
    }
    this.floors();
    for (let l = 0; l < L; l++) for (let s = 0; s < S; s++) this.temper(l, s, this.told(this.stats, s * L * D));
    this.fresh.fill(1);
    this.price();
  }

  /**
   * How much of the old language lives on in each list. The words beside pictures tell: their meaning is known, and either the
   * word of the list for it fits or it does not. A list that has hardly any of them will hardly have the others.
   */
  private living(): void {
    const { p } = this;
    const L = p.sources;
    const tried = new Float64Array(L), found = new Float64Array(L);
    for (const i of this.shown) {
      const w = p.words[i]!;
      // Spellings of one word are one witness.
      const u = 1 / (1 + this.kin[i]!.filter((k) => p.words[k]!.meant).length);
      const at = new Float64Array(L);
      for (const m of w.meant!) at[p.known[m.known]!.source]! += m.p;
      for (let l = 0; l < L; l++) tried[l]! += u * Math.min(1, at[l]! / LIVED);
      const got = new Float64Array(L);
      for (const c of this.post[i]!) got[p.known[c.known]!.source]! += c.p;
      for (let l = 0; l < L; l++) found[l]! += u * got[l]!;
    }
    for (let l = 0; l < L; l++) this.mix[l] = Math.min(2.2, Math.max(0.15, (3 + found[l]! / LIVED) / (3 + tried[l]!)));
  }

  /** What became of the old sounds in the language of each list, from the matches as they stand, held near what is likely. */
  private fates(): void {
    const { p, C, V, N, D, theta, stats } = this;
    const oCV = C + V, oVC = C + V + C * V;
    for (let l = 0; l < p.sources; l++) {
      const tc = this.tc0.map((x) => x * 8), tv = this.tv0.map((x) => x * 12);
      for (let s = 0; s < p.signs; s++) {
        const at = s * N;
        const q = (s * p.sources + l) * D;
        const cvC = q, cvV = q + C, vcC = q + C + V, vcV = q + 2 * C + V, oneC = q + 2 * (C + V), oneV = q + 3 * C + 2 * V;
        let loneC = 0, loneV = 0, any = 0;
        for (let d = 0; d < C; d++) [loneC, any] = [loneC + stats[oneC + d]!, any + stats[cvC + d]! + stats[vcC + d]!];
        for (let d = 0; d < V; d++) loneV += stats[oneV + d]!;
        if (any + loneC + loneV < 1e-3) continue;
        for (let c = 0; c < C; c++) {
          let two = 0, back = 0;
          for (let v = 0; v < V; v++) {
            two += theta[at + oCV + c * V + v]!;
            back += theta[at + oVC + c * V + v]!;
          }
          const one = theta[at + c]!;
          if (two + back + one < 1e-4) continue;
          const row = c * (C + 1);
          for (let d = 0; d < C; d++) tc[row + d]! += (two + one) * stats[cvC + d]! + back * stats[vcC + d]! + (two + back + one) * stats[oneC + d]!;
          tc[row + C]! += (two + back) * loneV;
        }
        for (let v = 0; v < V; v++) {
          let two = 0, back = 0;
          for (let c = 0; c < C; c++) {
            two += theta[at + oCV + c * V + v]!;
            back += theta[at + oVC + c * V + v]!;
          }
          const one = theta[at + C + v]!;
          const row = v * (V + 1);
          for (let d = 0; d < V; d++) tv[row + d]! += (two + one) * stats[cvV + d]! + back * stats[vcV + d]! + (two + back + one) * stats[oneV + d]!;
          tv[row + V]! += two * loneC;
        }
      }
      for (const [t, n] of [[tc, C], [tv, V]] as const)
        for (let a = 0; a < n; a++) {
          let sum = 0;
          for (let b = 0; b <= n; b++) sum += t[a * (n + 1) + b]!;
          for (let b = 0; b <= n; b++) t[a * (n + 1) + b]! /= sum;
        }
      this.tc[l] = tc;
      this.tv[l] = tv;
    }
  }

  // -- Beginnings ------------------------------------------------------------------------------------------------------------

  /** Everything as before the first guess, but for what is written in ink. */
  private clear(): void {
    const { p } = this;
    this.stats.fill(0);
    this.quiet.fill(1);
    for (const o of this.own) o.fill(0);
    this.tc = Array.from({ length: p.sources }, () => this.tc0.slice());
    this.tv = Array.from({ length: p.sources }, () => this.tv0.slice());
    this.claimed.fill(0);
    this.mix.fill(1);
    this.post = p.words.map(() => []);
    for (const u of [...this.usual2, ...this.usual1]) u.fill(0);
    this.settle(false);
    // A match cannot tell more than the sounds of the listed word are worth. Without this floor a rare sign that lays claim to
    // a common syllable would be paid as if nobody else could ever have written it.
    this.usual2.forEach((u, l) => u.set(this.den2[l]!));
    this.usual1.forEach((u, l) => u.set(this.den1[l]!));
    this.price();
    if (this.anchor.size === 0) return;
    // Twice, so that the signs of one help to divide up the other.
    for (let r = 0; r < 2; r++) {
      for (const i of this.anchor.keys()) this.look(i);
      this.settle(true);
    }
  }

  /** Before any sound is known words differ in length and number only: how the lists explain one of each kind stands for all. */
  private survey(): void {
    if (this.blank) return;
    this.clear();
    const { p } = this;
    this.blank = Float64Array.from(p.words, (_, i) => this.judge(i));
    const kinds = new Map<string, { word: number; members: Set<number> }>();
    p.words.forEach((w, i) => {
      const key = `${w.signs.length}/${w.count > 6 ? Math.round(3 * dlog(w.count)) : w.count}`;
      const k = kinds.get(key);
      if (k) k.members.add(i);
      else kinds.set(key, { word: i, members: new Set([i]) });
    });
    this.classes = [...kinds.values()];
  }

  /**
   * Equations worth trying first: for each mound the words at home there, for the common words what is as common, for the
   * long ones what is as long. How much a beginning promises before any sound is known is what the pair has for it times
   * how well the lengths agree.
   */
  seeds(most: number): Seed[] {
    const { p, row } = this;
    const K = p.known.length;
    this.survey();
    const out: (Seed & { mark: number })[] = [];
    p.words.forEach((w, i) => {
      const n = w.signs.length;
      if (n < 2 || this.anchor.has(i)) return;
      for (let a = 0; a < n; a++) row[a] = this.sounding(w.signs[a]!);
      this.now = this.news[i]!;
      p.known.forEach((k, j) => {
        const m = k.form.length;
        if (m < 3 || n > m + 1 || m > 2.6 * n + 1.5) return;
        const fit = this.forward(n, j, this.two[k.source]!, this.one[k.source]!);
        // A long word and a frequent one say more about the rest.
        const mark = this.pair[i * K + j]! * fit * Math.min(6, w.count) * Math.min(n, 5) * Math.min(n, 5) * (k.mound !== undefined ? 3 : 1);
        if (mark > 0) out.push({ word: i, known: j, mark });
      });
    });
    out.sort((a, b) => b.mark - a.mark || a.word - b.word || a.known - b.known);
    // Not all of them about the same few words.
    const byWord = new Map<number, number>(), byKnown = new Map<number, number>();
    return out
      .filter((s) => {
        const a = byWord.get(s.word) ?? 0, b = byKnown.get(s.known) ?? 0;
        if (a >= 14 || b >= 14) return false;
        byWord.set(s.word, a + 1);
        byKnown.set(s.known, b + 1);
        return true;
      })
      .slice(0, most)
      .map(({ word, known }) => ({ word, known }));
  }

  private plant(s: Seed): void {
    const ink = this.anchor.get(s.word);
    this.anchor.set(s.word, s.known);
    this.look(s.word);
    this.claimed[s.known]! += this.often[s.word]!;
    if (ink === undefined) this.anchor.delete(s.word);
    else this.anchor.set(s.word, ink);
  }

  /** How much better the texts are explained if one equation is taken on trust, and nothing else yet. */
  sprout(s: Seed): number {
    this.survey();
    const { p, T2, T1, blank } = this;
    this.plant(s);
    const signs = [...new Set(p.words[s.word]!.signs)];
    // What its signs now claim to say weakens the claim of all others.
    const was = this.den2.map((d) => d.slice()), was1 = this.den1.map((d) => d.slice());
    const kept = signs.map((t) => this.two0.map((z, l) => [z.slice(t * T2, (t + 1) * T2), this.one0[l]!.slice(t * T1, (t + 1) * T1)] as const));
    for (const t of signs) {
      this.believe(t, this.stats, t * p.sources * this.D, this.theta, t * this.N);
      for (let l = 0; l < p.sources; l++) {
        const two = this.two[l]!, one = this.one[l]!;
        this.emit(this.theta, t * this.N, l, two, one, t);
        const f = this.freq[t]!;
        for (let k = 0; k < T2; k++) this.den2[l]![k]! += f * (two[t * T2 + k]! - this.two0[l]![t * T2 + k]!);
        for (let k = 0; k < T1; k++) this.den1[l]![k]! += f * (one[t * T1 + k]! - this.one0[l]![t * T1 + k]!);
        this.two0[l]!.set(two.subarray(t * T2, (t + 1) * T2), t * T2);
        this.one0[l]!.set(one.subarray(t * T1, (t + 1) * T1), t * T1);
      }
      this.fresh[t] = 1;
    }
    this.price();
    const kin = new Set([s.word, ...this.kin[s.word]!]);
    const near = new Set<number>();
    for (const t of signs) for (const i of this.users[t]!) if (!kin.has(i)) near.add(i);
    let gain = 0;
    for (const i of near) gain += this.judge(i) - blank![i]!;
    // The words that have none of these signs all fare alike.
    for (const c of this.classes) {
      let n = 0;
      let i = -1;
      for (const m of c.members) if (!near.has(m) && !kin.has(m)) {
        n += this.often[m]!;
        if (i < 0) i = m;
      }
      if (i >= 0) gain += (n * (this.judge(i) - blank![i]!)) / this.often[i]!;
    }
    // All as it was.
    this.unsay(s.word);
    this.post[s.word] = [];
    this.claimed[s.known]! -= this.often[s.word]!;
    this.den2.forEach((d, l) => d.set(was[l]!));
    this.den1.forEach((d, l) => d.set(was1[l]!));
    signs.forEach((t, x) => {
      this.two0.forEach((z, l) => {
        z.set(kept[x]![l]![0], t * T2);
        this.one0[l]!.set(kept[x]![l]![1], t * T1);
      });
      this.fresh[t] = 0;
    });
    this.price();
    return gain;
  }

  /** Lets some equations work: words of which two signs or more have a sound are looked at, and lend theirs in turn. */
  grow(seeds: readonly Seed[], steps: number): number {
    this.survey();
    this.clear();
    const { p } = this;
    for (const s of seeds) this.plant(s);
    this.settle(true);
    const planted = new Set(seeds.map((s) => s.word));
    // The words of known meaning speak first and among themselves, until they agree on what their signs say.
    if (this.shown.length > 0)
      for (let r = 0; r < SHOWN; r++) {
        for (const i of this.shown) if (!planted.has(i) || r > 1) this.look(i);
        this.settle(true);
      }
    for (let r = 0; r < steps; r++) {
      const heard = Uint8Array.from({ length: p.signs }, (_, x) => (this.said(x) > 0.5 ? 1 : 0));
      p.words.forEach((w, i) => {
        if (planted.has(i) && r < steps - 1) return;
        let n = 0;
        for (const x of w.signs) n += heard[x]!;
        if (n >= Math.min(2, w.signs.length) && n >= w.signs.length * 0.5) this.look(i);
      });
      this.settle(true);
    }
    let gain = 0;
    for (let i = 0; i < p.words.length; i++) gain += this.judge(i) - this.blank![i]!;
    return gain + this.fitting();
  }

  /** How much has been said about a sign. */
  private said(s: number): number {
    const { C, V, D, stats, p } = this;
    let sum = 0;
    for (let l = 0; l < p.sources; l++) {
      const q = (s * p.sources + l) * D;
      for (let d = 0; d < C; d++) sum += stats[q + d]! + stats[q + C + V + d]! + stats[q + 2 * (C + V) + d]!;
      for (let d = 0; d < V; d++) sum += stats[q + 3 * C + 2 * V + d]!;
    }
    return sum;
  }

  /** All words together, over and over, until nothing moves. */
  ripen(rounds: number): void {
    const { words } = this.p;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < words.length; i++) this.look(i);
      this.settle(true);
    }
    let gain = 0;
    for (let i = 0; i < words.length; i++) gain += this.judge(i);
    this.gain = (gain + this.fitting()) / Math.max(1, words.length);
  }

  /**
   * Wanders through the possible states and counts. In each state every word either is one of the known words or is none, drawn
   * by how well it goes with what all others are at that moment. Right matches need the same sounds of their signs and hold each
   * other for good, wrong ones come and go; the share of states in which a word is matched so is how sure one may be of it.
   * Letting all words be a little of everything at once is faster, and counts every circle of favours twice.
   */
  wander(rounds: number, seed: string, start: readonly Seed[] = []): void {
    const { p } = this;
    const { words } = p;
    const seen = words.map(() => new Map<number, number>()), visits = new Float64Array(words.length);
    const sum = new Float64Array(this.theta.length);
    let kept = 0;
    // One walk may lose itself in a wrong place for good. What several find that set out separately is another matter.
    for (let walk = 0; walk < WALKS; walk++) {
      const rng = Rng.of('wander', seed, walk);
      this.grow([], 0);
      const idle = new Float64Array(words.length).fill(1);
      const order = words.map((_, i) => i);
      const held = new Map(start.map((x) => [x.word, x.known]));
      /** Who is matched with each known word at the moment. */
      const claims = new Map<number, Set<number>>();
      this.post.forEach((list, i) => {
        this.unsay(i);
        this.post[i] = [];
        void list;
      });
      const each = Math.ceil(rounds / WALKS), burn = Math.max(HELD + 2, Math.floor(0.4 * each));
      for (let r = 0; r < each; r++) {
        const on = rng.fork(r);
        if (r === HELD) held.clear();
        for (const i of on.shuffle(order)) {
          // What has never come into question is looked at now and then only.
          if (idle[i]! < 0.03 && !held.has(i) && !on.chance(0.25)) continue;
          const was = this.post[i]![0]?.known;
          if (was !== undefined) claims.get(was)?.delete(i);
          const known = this.draw(i, on.float(), claims, idle, r < burn ? undefined : seen[i]!);
          if (r >= burn) visits[i]!++;
          const now = this.anchor.get(i) ?? held.get(i) ?? known;
          this.post[i] = now < 0 ? [] : [{ known: now, p: 1 }];
          if (now < 0) continue;
          const others = claims.get(now) ?? claims.set(now, new Set()).get(now)!;
          // Spellings and forms of one word are not so many witnesses.
          this.say(i, this.post[i]!, this.anchor.has(i) ? 3 : 1.2 / (1 + 0.6 * others.size));
          others.add(i);
        }
        this.settle(true);
        if (r < burn) continue;
        kept++;
        for (let k = 0; k < sum.length; k++) sum[k]! += this.theta[k]!;
      }
    }
    // The state that remains is the mean of all that were visited.
    for (let k = 0; k < sum.length; k++) this.theta[k] = sum[k]! / kept;
    this.post = seen.map((m, i) => (this.anchor.has(i) ? [{ known: this.anchor.get(i)!, p: 1 }] : [...m].map(([known, q]) => ({ known, p: q / visits[i]! })).filter((c) => c.p > 0.01)));
    this.gain = this.post.reduce((n, list) => n + list.reduce((a, c) => Math.max(a, c.p), 0), 0) / Math.max(1, words.length);
  }

  /** Draws what a word is in the light of all others: a known word, or -1 for none. */
  private draw(i: number, luck: number, claims: ReadonlyMap<number, ReadonlySet<number>>, idle: Float64Array, seen?: Map<number, number>): number {
    const { p, odd } = this;
    const { signs: w } = p.words[i]!;
    this.unsay(i);
    this.hear(i, false);
    let all = this.weigh(i);
    const list = Array.from(this.fits[w.length]!).filter((j) => odd[j]! > 0.01 * all).map((j) => ({ j, q: odd[j]! }));
    // An equation is supported by other equations. Words that are matched with the same known word stand or fall with this
    // one, however they are spelled, so what they say of its signs does not count.
    for (const c of list) {
      const same = [...(claims.get(c.j) ?? [])].filter((k) => !this.kin[i]!.includes(k) && p.words[k]!.signs.some((s) => w.includes(s)));
      if (same.length === 0) continue;
      this.hear(i, false, [...this.kin[i]!, ...same]);
      const { source } = p.known[c.j]!;
      const plain = this.forward(w.length, c.j, this.two[source]!, this.one[source]!);
      this.hear(i, false);
      const with_ = this.forward(w.length, c.j, this.two[source]!, this.one[source]!);
      const q = with_ > 0 ? c.q * Math.min(1, plain / with_) : c.q;
      all += q - c.q;
      c.q = q;
    }
    let x = luck * all, known = -1, top = 0;
    for (const { j, q } of list) {
      if (q > top) top = q;
      if (known < 0 && (x -= q) < 0) known = j;
      seen?.set(j, (seen.get(j) ?? 0) + q / all);
    }
    idle[i] = top / all;
    return known;
  }

  /**
   * From what is certain to what follows from it. The words of known meaning are gone through again and again; any other
   * word speaks about its signs only once the rest make it nearly certain, and falls silent when they no longer do. A guess
   * that may prove itself will: let all words speak at once and they agree on something, and it is wrong.
   */
  spread(rounds: number, need: number): void {
    const { words } = this.p;
    const first = new Set([...this.shown, ...this.anchor.keys()]);
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < words.length; i++) {
        if (first.has(i)) {
          this.look(i);
          continue;
        }
        this.hear(i, true);
        const sum = this.weigh(i);
        const list: { known: number; p: number }[] = [];
        let top = 0;
        for (const j of this.fits[words[i]!.signs.length]!) {
          const q = this.odd[j]! / sum;
          if (q > 0.02) list.push({ known: j, p: q });
          if (q > top) top = q;
        }
        if (top >= need) this.look(i);
        else {
          this.unsay(i);
          this.post[i] = list;
        }
      }
      this.settle(true);
    }
    let gain = 0;
    for (let i = 0; i < words.length; i++) gain += this.judge(i);
    this.gain = (gain + this.fitting()) / Math.max(1, words.length);
  }

  private formOf(k: number): Form {
    const { C, V, cons, vows } = this;
    if (k < C) return String.fromCharCode(cons[k]!);
    if (k < C + V) return String.fromCharCode(vows[k - C]!);
    const back = k >= C + V + C * V;
    const x = k - C - V - (back ? C * V : 0);
    const c = String.fromCharCode(cons[Math.floor(x / V)]!), v = String.fromCharCode(vows[x % V]!);
    return back ? v + c : c + v;
  }

  solution(): Solution {
    const { p, N, theta, C } = this;
    const values = Array.from({ length: p.signs }, (_, s) => {
      let a = 0, b = 1;
      for (let k = 0; k < N; k++) {
        const x = theta[s * N + k]!;
        if (x > theta[s * N + a]!) [a, b] = [k, a];
        else if (k !== a && x > theta[s * N + b]!) b = k;
      }
      return { form: this.formOf(a), sure: theta[s * N + a]!, second: this.formOf(b) };
    });
    const matches = this.post.flatMap((list, word) => {
      const top = list.slice().sort((a, b) => b.p - a.p)[0];
      return top ? [{ word, known: top.known, sure: top.p }] : [];
    });
    const laws = this.tc.flatMap((t, source) =>
      this.cons.flatMap((from, a) => {
        let b = C;
        for (let d = 0; d < C; d++) if (t[a * (C + 1) + d]! > t[a * (C + 1) + b]!) b = d;
        const gained = t[a * (C + 1) + b]! - this.tc0[a * (C + 1) + b]!;
        return gained > 0.15 ? [{ source, from, to: b === C ? 0 : this.cons[b]!, sure: t[a * (C + 1) + b]!, n: gained }] : [];
      }),
    );
    return { values, matches, laws, gain: this.gain };
  }
}

/**
 * Two words are kin when they have most of their signs in common in the same order, or when they stand beside pictures of the
 * same thing: forms and spellings of one word, right or wrong together. They must not vouch for each other.
 */
function families(words: readonly PuzzleWord[]): number[][] {
  const users = new Map<number, number[]>();
  words.forEach((w, i) => { for (const s of new Set(w.signs)) (users.get(s) ?? users.set(s, []).get(s)!).push(i); });
  const about = new Map<number, number[]>();
  words.forEach((w, i) => { for (const m of w.meant ?? []) if (m.p > 0.04) (about.get(m.known) ?? about.set(m.known, []).get(m.known)!).push(i); });
  const met = new Uint8Array(words.length);
  const row = new Uint8Array(24);
  return words.map((w, i) => {
    met.fill(0);
    const n = w.signs.length;
    for (const s of new Set(w.signs)) for (const j of users.get(s)!) met[j]!++;
    const near: number[] = [];
    const same = new Set((w.meant ?? []).filter((m) => m.p > 0.04).flatMap((m) => about.get(m.known)!));
    for (let j = 0; j < words.length; j++) {
      if (j === i) continue;
      if (same.has(j)) {
        near.push(j);
        continue;
      }
      const u = words[j]!.signs;
      const need = Math.max(2, Math.ceil(0.31 * (n + u.length)));
      if (met[j]! < 2 || Math.min(n, u.length) < need) continue;
      // The longest row of signs they have in common, in the same order, others in between allowed.
      row.fill(0);
      for (let a = 0; a < n; a++) {
        let last = 0;
        for (let b = 0; b < u.length; b++) {
          const was = row[b + 1]!;
          row[b + 1] = w.signs[a] === u[b] ? last + 1 : Math.max(was, row[b]!);
          last = was;
        }
      }
      if (row[u.length]! >= need) near.push(j);
    }
    return near;
  });
}
