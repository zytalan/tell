/**
 * Reading with what the notebook says. Somebody has laid the rhyme under the row, or thinks for some other reason that they
 * know what thirty signs say; some words stand beside figures and pictures; and there are lists of words that people say
 * today. What is unknown is how each sound of the rhyme answers the sounds of words, what the other signs say, and which word
 * of the texts is which word that somebody has told.
 *
 * All of it hangs together like the words of a crossword, and it is worked out as one does a crossword in pencil. There is
 * always one full state of affairs: some words are taken for words that were told, and what those say of their signs is
 * written under the signs. Then one word after the other is rubbed out, with all it has said of its signs, looked at in the
 * light of all others, and written in again as what it may well be, by the chances of that (Gibbs sampling). What a word is in
 * most of the states that one passes through is what it is; what changes every time is not known. And because one gets caught
 * in one's own first guesses, one begins again from nothing a few times (`begin`) and counts what comes out every time.
 *
 *  - A word that hangs on nothing but itself falls out again, and so do two that only hold up each other.
 *  - The odds of a pair: how much more often the word would sound so today, if its signs say what they are taken for, than any
 *    word of that language does.
 *  - The meaning counts as well: what stands beside a picture of a sheep, what is written as often as "year".
 *  - The spellings of one word are one witness. What is told goes back to one of them.
 *  - A told word is one witness too, however many words of the texts are taken for it.
 *  - How the sounds have shifted is learnt from all pairs together, the same way under all signs.
 *
 * How well it all goes together (`evidence`) is the test of what was put in: with the right sounds under thirty signs it is
 * clearly higher than with the same sounds under the wrong ones.
 */
import { clamp01, dexp, dlog, dpow, type Rng } from '../kernel/index.ts';
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { FIRST, LAST, LATER, MORE, WITHIN, type EchoRow } from './echo-table.ts';

/** A word of the texts in one spelling. */
export interface KeyWord {
  signs: readonly number[];
  count: number;
  /** Spellings of one word have the same number. */
  clan: number;
  /** In which texts it stands. */
  texts: readonly number[];
  /** The chance that its first sign is not read. */
  mute: number;
}

/** The words of one language, as somebody has told them. Names of mounds are among them. */
export interface KeyList {
  words: readonly { form: Form; means: readonly number[] }[];
  /** The rhyme is said by those who speak this language: the sounds under the signs are theirs. */
  own: boolean;
}

/** What somebody thinks a sign says, and how sure of it one may be. */
export interface Given {
  sign: number;
  form: Form;
  sure: number;
}

export interface KeyBoard {
  signs: number;
  words: readonly KeyWord[];
  texts: number;
  lists: readonly KeyList[];
  /** How many meanings there are. */
  means: number;
  /** Per clan and meaning (`clan * means + meaning`) the chance that it means this, before anything is read. What is missing to 1 is anything else. */
  prior: Float64Array;
  /** Per meaning the chance that a language keeps its word for it so long. */
  keeps: Float64Array;
  /** What stands in the notebook of the signs; and words that somebody is sure of, by clan: what it means. */
  given?: readonly Given[];
  pins?: ReadonlyMap<number, number>;
}

/** One old word as it is told today: with one meaning, in one list or in several, where it is the same word in several mouths. */
export interface KeyRoot {
  means: number;
  of: readonly { list: number; item: number }[];
  /** Per pair of mouths (`a * of.length + b`) how much more often the one word goes with the other than any word does. */
  kin: Float64Array;
}

/** A word of the texts taken for a word that was told: in what share of the states. */
export interface KeyPair {
  clan: number;
  root: number;
  sure: number;
}

/** Sounds by quality: vowels without length and nasality. */
const quality = (c: number): number => { const id = c & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; };
/** Kinds of places: a consonant at the beginning of a word or later, a vowel within it or at its end. */
const TABLES = [FIRST, LATER, WITHIN, LAST] as const;
const KINDS = 4;
/** So many sounds a language may have here. */
const W = 64;
/** Signs behind the part of a word that lives on: endings. */
const TAIL = [0.6, 0.24, 0.11, 0.05] as const;
/** The chance that an opening sign does not belong to the word that is known, beside what is known of class signs. */
const BEFORE = 0.08;
/** So many lines of descent the shape of the sounds is worth beside what was counted. */
const SHAPE = 3;
/** For how many signs the general knowledge of sounds stands, and for how many words what is known of all signs. */
const LAW = 1.5;
const SIGN = 8;
/** No sound is excluded: hearing, spelling, sorting go wrong. */
const ASTRAY = 0.06;
/** What odds are not worth a look; and from which chance on a meaning is looked at whatever the odds are, for what is known to mean "two" is a word for two before one sign of it is read. */
const LEAST = 4;
const CLEAR = 0.1;
/** Words of more signs than this have something to say while the first order is made. The short ones, which would fit anything, are only looked at in the end. */
const SHORT = 3;
/** That another word is taken for the same told word already speaks against it. */
const TAKEN = 0.25;
/** From this chance on two words of one meaning in two languages are one word. */
const ONE = 0.5;
/** What a word that is told in several languages is worth, against what it is worth in one of them in the mean. */
const VOICES = 1.5;
/** How far a word that is told in two languages has to fit in both to teach something in both. */
const BOTH = 0.8;

/** The sounds of a language, from 1 on by quality, consonants and vowels in one count, and its words as a tree of sounds. */
interface Voice {
  n: number;
  at: Map<number, number>;
  ids: number[];
  vowel: boolean[];
  common: Float64Array;
  words: Uint8Array[];
  tree: Tree;
}

/** The words of a list by their sounds: words that begin alike share the beginning. In the order of a walk that goes down first. */
interface Tree {
  size: number;
  sound: Uint8Array;
  depth: Uint8Array;
  /** The first node that does not hang on this one. */
  skip: Int32Array;
  /** One over the chance of the sound after the one before it; and the chance that it is said although no sign writes it, over that. */
  one: Float64Array;
  more: Float64Array;
  /** One over the chance that the word is over here, 0 where no word ends; and the words that end here. */
  end: Float64Array;
  items: (readonly number[])[];
  /** What the best way down from here can still be worth. */
  best: Float64Array;
}

interface Held {
  root: number;
  by: { list: number; item: number }[];
  /** Under this sign, at such a place, this sound: `((list * KINDS + kind) * signs + sign) * W + sound`. */
  lessons: number[];
}

export class Key {
  readonly b: KeyBoard;
  private rng!: Rng;
  /** Sounds of the rhyme and of the words of its language. The signs are thought of in these. */
  private readonly mine: Voice;
  private readonly voices: Voice[];
  private readonly base: Float64Array;
  private readonly n: number;
  /** Per list and kind of place: what a sound of the rhyme answers to in its words. General knowledge, and as the pairs have taught it. */
  private readonly general: Float64Array[];
  private readonly laws: Float64Array[];
  /** ln of the laws, with room for what goes astray. */
  private readonly nats: Float64Array[];
  /** Per list and kind: how many words have shown this sound under this sign (`sign * W + sound`). */
  private readonly found: Float64Array[];
  /** Per list and kind what each sign says in words, worked out when it is asked for. */
  private readonly rows: Float64Array[];
  private readonly fresh: Uint8Array[];
  /** Per sign the chances of the consonants and of the vowels of the rhyme. */
  private readonly on: Float64Array;
  private readonly vowel: Float64Array;
  private readonly known: Uint8Array;
  /** Per sign what it is given to say, consonant and vowel, and how surely: 0 where nothing is given. */
  private readonly givenOn: Uint8Array;
  private readonly givenVowel: Uint8Array;
  private readonly givenSure: Float64Array;
  private readonly clans: { words: number[]; texts: number[] }[] = [];
  private readonly held: (Held | undefined)[];
  /** Per root the told word that it is, whatever that means: words that mean two things are two roots and one witness. */
  private readonly witness: Int32Array;
  /** Per told word how many words of the texts are taken for it, and what it has said of the signs through any of them: `(table * signs + sign) * W + sound`. */
  private readonly taken: Int32Array;
  private readonly taught: Map<number, number>[];
  /** Per list and text the chance that the text is written in an older form of the language of the list. */
  readonly tongue: Float64Array[];
  readonly roots: KeyRoot[];
  /** Per list and item the roots that it belongs to, and per root its members' odds with the word at hand. */
  private readonly rootsOf: number[][][];
  private readonly member: Float64Array[];
  /** Per word of the texts the roots that mean what it must mean. */
  private readonly clear: number[][];
  private readonly long: boolean[];

  /** Sums over the states that count. */
  private states = 0;
  private readonly sums: Map<number, number>[];
  private readonly sumOn: Float64Array;
  private readonly sumVowel: Float64Array;
  /** ln of the odds of the present state against texts and lists that have nothing to do with each other, roughly. To be compared with that of other states of the same desk. */
  evidence = 0;

  private readonly column: Float64Array[] = Array.from({ length: 24 }, () => new Float64Array(2 * W));
  private readonly slot = new Float64Array(2 * W * W);
  private readonly over = new Float64Array(2 * W);
  private readonly odds: Float64Array[];
  private readonly touched: number[][];

  constructor(b: KeyBoard, rng: Rng) {
    this.b = b;
    const own = b.lists.find((l) => l.own) ?? b.lists[0]!;
    this.voices = b.lists.map((l) => voiceOf(l, l === own ? (b.given ?? []).map((x) => x.form) : []));
    this.mine = this.voices[b.lists.indexOf(own)]!;
    const { n, common, vowel } = this.mine;
    this.n = n;
    let c = 0, v = 0;
    for (let i = 1; i < n; i++) [vowel[i] ? (v += common[i]!) : (c += common[i]!)];
    this.base = Float64Array.from({ length: n }, (_, i) => (i === 0 ? 0 : vowel[i] ? (0.93 * common[i]!) / v : (0.86 * common[i]!) / c));
    const echo = TABLES.map((t, kind) => answers(this.mine, this.mine, t, kind, true));
    const kin = new Map<string, Kinship>();
    this.voices.forEach((x, i) => this.voices.forEach((y, j) => { if (i < j || (x === this.mine && i !== j)) kin.set(`${i} ${j}`, kinship(x, b.lists[i]!, y, b.lists[j]!)); }));
    const at = this.voices.indexOf(this.mine);
    // From the rhyme to the words of its language, and from those to the words of another one, as far as they have words in common.
    this.general = this.voices.flatMap((to, l) => (l === at ? echo : TABLES.map((_, kind) => through(echo[kind]!, kin.get(`${at} ${l}`)!.laws[kind]!, n, n, to.n))));
    this.roots = rootsOf(b.lists, kin);
    this.member = this.roots.map((r) => new Float64Array(r.of.length));
    this.rootsOf = b.lists.map((l) => l.words.map(() => []));
    this.roots.forEach((r, i) => { for (const x of r.of) this.rootsOf[x.list]![x.item]!.push(i); });
    this.laws = this.general.map((x) => x.slice());
    this.nats = this.general.map((x) => new Float64Array(x.length));
    this.found = this.general.map(() => new Float64Array(b.signs * W));
    this.rows = this.general.map(() => new Float64Array(b.signs * W));
    this.fresh = this.general.map(() => new Uint8Array(b.signs));
    [this.on, this.vowel, this.sumOn, this.sumVowel] = [0, 0, 0, 0].map(() => new Float64Array(b.signs * n)) as [Float64Array, Float64Array, Float64Array, Float64Array];
    this.known = new Uint8Array(b.signs);
    [this.givenOn, this.givenVowel, this.givenSure] = [new Uint8Array(b.signs), new Uint8Array(b.signs), new Float64Array(b.signs)];
    this.tongue = b.lists.map(() => new Float64Array(b.texts));
    b.words.forEach((w, i) => { const x = (this.clans[w.clan] ??= { words: [], texts: [] }); x.words.push(i); x.texts.push(...w.texts); });
    this.held = this.clans.map(() => undefined);
    this.clear = this.clans.map((_, g) => { const pin = b.pins?.get(g); return this.roots.flatMap((r, i) => ((pin === undefined ? b.prior[g * b.means + r.means]! >= CLEAR : r.means === pin) ? [i] : [])); });
    this.witness = witnesses(this.roots);
    this.taken = new Int32Array(this.roots.length);
    this.taught = this.roots.map(() => new Map());
    this.odds = b.lists.map((l) => new Float64Array(l.words.length));
    this.touched = b.lists.map(() => []);
    this.sums = this.clans.map(() => new Map());
    this.long = this.clans.map((c) => c.words.some((i) => b.words[i]!.signs.length > SHORT));
    this.begin(rng);
  }

  /** From nothing again, with what is given, or with something else that is given instead. What was counted stays. */
  begin(rng: Rng, given: readonly Given[] = this.b.given ?? []): void {
    const { b, taught, taken, held, found } = this;
    this.rng = rng;
    held.fill(undefined);
    taken.fill(0);
    for (const t of taught) t.clear();
    for (const f of found) f.fill(0);
    b.lists.forEach((l, i) => this.tongue[i]!.fill(l.own ? 0.5 : 0.3));
    this.laws.forEach((law, k) => law.set(this.general[k]!));
    this.givenSure.fill(0);
    for (const { sign, form, sure } of given) [[this.givenOn[sign], this.givenVowel[sign]], this.givenSure[sign]] = [said(form, this.mine), sure];
    this.settle();
  }

  /** So many times through the words that have something to say, or through all of them. `count`: the states count for what is known in the end. */
  run(sweeps: number, o: { all?: boolean; count?: boolean } = {}): void {
    for (let i = 0; i < sweeps; i++) this.sweep(o.all ?? o.count ?? false, o.count ?? false);
  }

  // --- What signs say ----------------------------------------------------------------------------------------------

  /** Something has changed under a sign. */
  private forget(t: number): void {
    this.known[t] = 0;
    for (const f of this.fresh) f[t] = 0;
  }

  /** The laws have changed. */
  private settle(): void {
    this.laws.forEach((law, k) => {
      const to = this.voices[Math.floor(k / KINDS)]!, out = this.nats[k]!;
      for (let i = 0; i < law.length; i++) { const x = i % to.n; out[i] = dlog((1 - ASTRAY) * law[i]! + ASTRAY * (x === 0 ? 0.15 : 0.85 * to.common[x]!) + 1e-9); }
    });
    for (let t = 0; t < this.b.signs; t++) this.forget(t);
  }

  /** The chances of what a sign says, in the sounds of the rhyme: what it is likely to say anyway, what words have shown under it, and what it is given to say. */
  private think(t: number, vowels: boolean, out: Float64Array): void {
    const { n, base } = this, { vowel } = this.mine;
    const sure = this.givenSure[t]!, says = (vowels ? this.givenVowel : this.givenOn)[t]!;
    for (let c = 0; c < n; c++) {
      const p = c === 0 ? (vowels ? 0.07 : 0.14) : vowel[c] === vowels ? base[c]! + 1e-6 : 0;
      out[c] = p === 0 ? -Infinity : dlog((c === says ? sure : 0) + (1 - sure) * p);
    }
    for (let l = 0; l < this.voices.length; l++) for (let k = vowels ? 2 : 0; k < (vowels ? 4 : 2); k++) {
      const to = this.voices[l]!, had = this.found[l * KINDS + k]!, nats = this.nats[l * KINDS + k]!;
      for (let x = 0; x < to.n; x++) {
        const m = had[t * W + x]!;
        if (m <= 0) continue;
        // The tenth word that shows the same under one sign says little more than the third.
        const w = Math.min(m, 1 + 0.5 * (m - 1), 4);
        for (let c = 0; c < n; c++) out[c]! += w * nats[c * to.n + x]!;
      }
    }
    let top = -Infinity, sum = 0;
    for (let c = 0; c < n; c++) if (out[c]! > top) top = out[c]!;
    for (let c = 0; c < n; c++) sum += out[c] = out[c]! < top - 14 ? 0 : dexp(out[c]! - top);
    for (let c = 0; c < n; c++) out[c]! /= sum;
  }

  /** What a sign says in the words of a list at such a place. */
  private row(k: number, t: number): Float64Array {
    const at = t * W, rows = this.rows[k]!;
    if (this.fresh[k]![t]) return rows.subarray(at, at + W);
    const { n } = this;
    if (!this.known[t]) {
      this.think(t, false, this.on.subarray(t * n, t * n + n) as Float64Array);
      this.think(t, true, this.vowel.subarray(t * n, t * n + n) as Float64Array);
      this.known[t] = 1;
    }
    const to = this.voices[Math.floor(k / KINDS)]!, vowels = k % KINDS > 1, law = this.laws[k]!, had = this.found[k]!, q = vowels ? this.vowel : this.on;
    const out = rows.subarray(at, at + W);
    out.fill(0);
    for (let c = 0; c < n; c++) {
      const s = q[t * n + c]!;
      if (s < 1e-3) continue;
      for (let x = 0; x < to.n; x++) out[x]! += s * law[c * to.n + x]!;
    }
    let sum = 0;
    for (let x = 0; x < to.n; x++) sum += had[at + x]!;
    for (let x = 0; x < to.n; x++) {
      const p = (SIGN * out[x]! + had[at + x]!) / (SIGN + sum);
      out[x] = x > 0 && to.vowel[x] !== vowels ? 0 : (1 - ASTRAY) * p + ASTRAY * (x === 0 ? 0.15 : 0.85 * to.common[x]!);
    }
    this.fresh[k]![t] = 1;
    return out;
  }

  /** How the sounds have shifted, by all pairs of the moment. Every sign has one voice, however many words it stands in. */
  private shift(): void {
    const { n } = this, { signs } = this.b;
    this.general.forEach((general, k) => {
      const to = this.voices[Math.floor(k / KINDS)]!, had = this.found[k]!, out = this.laws[k]!, vowels = k % KINDS > 1, q = vowels ? this.vowel : this.on;
      for (let i = 0; i < out.length; i++) out[i] = LAW * general[i]!;
      for (let t = 0; t < signs; t++) {
        let sum = 0;
        for (let x = 0; x < to.n; x++) sum += had[t * W + x]!;
        if (sum === 0) continue;
        this.row(k, t);
        const w = Math.min(2, sum) / sum;
        for (let c = 0; c < n; c++) {
          const s = q[t * n + c]!;
          if (s < 0.02) continue;
          for (let x = 0; x < to.n; x++) out[c * to.n + x]! += w * s * had[t * W + x]!;
        }
      }
      for (let c = 0; c < n; c++) {
        let sum = 0;
        for (let x = 0; x < to.n; x++) sum += out[c * to.n + x]!;
        if (sum > 0) for (let x = 0; x < to.n; x++) out[c * to.n + x]! /= sum;
      }
    });
    this.settle();
  }

  // --- The words ---------------------------------------------------------------------------------------------------

  /** Once through the words, in any order. */
  private sweep(all: boolean, count: boolean): void {
    const { lists, texts } = this.b;
    const perText = lists.map(() => new Float64Array(texts));
    this.evidence = 0;
    for (const g of this.rng.shuffle(this.clans.map((_, i) => i))) if (all || this.long[g] || this.clear[g]!.length > 0) this.look(g, count, perText);
    this.shift();
    // Each text is in one language, or its language is the mother of several.
    this.tongue.forEach((t, l) => {
      const first = lists[l]!.own ? 0.5 : 0.3;
      for (let x = 0; x < t.length; x++) t[x] = clamp01(0.03 + 0.94 / (1 + dexp(-(dlog(first / (1 - first)) + perText[l]![x]!))));
    });
    if (!count) return;
    this.states++;
    for (let t = 0; t < this.b.signs; t++) this.row(0, t);
    for (let i = 0; i < this.on.length; i++) [this.sumOn[i]! += this.on[i]!, this.sumVowel[i]! += this.vowel[i]!];
  }

  /** One word is rubbed out, looked at and written in again. */
  private look(g: number, count: boolean, perText: Float64Array[]): void {
    const { lists, prior, keeps, means: M, words } = this.b, L = lists.length, pin = this.b.pins?.get(g);
    const clan = this.clans[g]!, at = g * M;
    this.rub(g);
    // Its odds with every told word, over its spellings: the told one goes back to one of them.
    for (const i of clan.words) for (let l = 0; l < L; l++) this.weigh(l, words[i]!, clan.words.length);
    for (const r of this.clear[g]!) for (const { list, item } of this.roots[r]!.of) {
      if (this.odds[list]![item]! > 0) continue;
      let odds = 0;
      for (const i of clan.words) odds += this.one(list, words[i]!, item) / clan.words.length;
      if (odds > 0) [this.odds[list]![item], odds] = [odds, this.touched[list]!.push(item)];
    }
    const tongues = lists.map((_, l) => { let s = 0; for (const x of clan.texts) s += this.tongue[l]![x]!; return s / clan.texts.length; });
    const seen = new Set<number>();
    for (let l = 0; l < L; l++) for (const k of this.touched[l]!) for (const r of this.rootsOf[l]![k]!) if (pin === undefined ? prior[at + this.roots[r]!.means]! > 0 : this.roots[r]!.means === pin) seen.add(r);
    this.unheard(clan.words, seen);
    const which = [...seen], scores: number[] = [], pivots: number[] = [];
    // What remains if it is none of them: lost words, names, and words that live but do not fit.
    let sum = 1;
    const mine = new Float64Array(L);
    for (const r of which) {
      const root = this.roots[r]!, { of, kin } = root, R = of.length, odds = this.member[r]!;
      let p = 0;
      for (let i = 0; i < R; i++) { odds[i] = this.odds[of[i]!.list]![of[i]!.item]!; if (odds[i]! > odds[p]!) p = i; }
      let x = odds[p]!, live = 1;
      if (R > 1) {
        // Several mouths that say the same word are one witness and a half: they have worn it down in common for a while.
        let nats = 0;
        for (let i = 0; i < R; i++) nats += dlog(Math.max(0.05, odds[i]!));
        x = dexp((VOICES * nats) / R);
      }
      for (let i = 0; i < R; i++) live *= 1 - keeps[root.means]! * tongues[of[i]!.list]!;
      live = 1 - live;
      const y = prior[at + root.means]! * dpow(TAKEN, this.taken[this.witness[r]!]!), s = y * live * (x - 1);
      scores.push(Math.max(0, s + y * live));
      pivots.push(p);
      sum += s;
      for (const o of of) mine[o.list]! += y * keeps[root.means]! * (this.odds[o.list]![o.item]! - 1);
    }
    let all = 0;
    for (const s of scores) all += s;
    // What stands in the notebook in ink is not doubted.
    sum = pin !== undefined && all > 0 ? all : Math.max(sum, all + 0.02);
    this.evidence += dlog(Math.max(0.02, sum));
    for (let l = 0; l < L; l++) { const nats = dlog(Math.max(0.05, 1 + mine[l]!)); for (const x of clan.texts) perText[l]![x]! += nats; }
    if (count) for (let i = 0; i < which.length; i++) if (scores[i]! > 1e-3 * sum) this.sums[g]!.set(which[i]!, (this.sums[g]!.get(which[i]!) ?? 0) + scores[i]! / sum);
    // Written in again.
    let r = this.rng.float() * sum;
    for (let i = 0; i < scores.length; i++) {
      r -= scores[i]!;
      if (r >= 0) continue;
      const root = this.roots[which[i]!]!, { of, kin } = root, R = of.length, p = pivots[i]!, odds = this.member[which[i]!]!;
      this.write(g, which[i]!, of.filter((_, k) => { if (k === p) return true; const a = (BOTH * odds[k]!) / kin[p * R + k]!; return this.rng.float() < a / (1 - BOTH + a); }));
      break;
    }
    for (let l = 0; l < L; l++) { for (const k of this.touched[l]!) this.odds[l]![k] = 0; this.touched[l]!.length = 0; }
  }

  /**
   * A told word is one witness. What it has said of the signs through another word of the texts does not speak for it a second
   * time: its odds with these spellings are worked out anew as if it had said nothing yet.
   */
  private unheard(words: readonly number[], roots: Iterable<number>): void {
    const signs = new Set(words.flatMap((i) => this.b.words[i]!.signs)), done = new Set<number>();
    for (const r of roots) {
      const id = this.witness[r]!, said = this.taught[id]!;
      if (said.size === 0) continue;
      if (!done.has(id)) {
        done.add(id);
        const mine = [...said.keys()].filter((x) => signs.has(Math.floor(x / W) % this.b.signs));
        if (mine.length === 0) continue;
        for (const x of mine) this.say(x, -1);
        for (const q of roots) if (this.witness[q] === id) for (const { list, item } of this.roots[q]!.of) {
          let odds = 0;
          for (const i of words) odds += this.one(list, this.b.words[i]!, item) / words.length;
          this.odds[list]![item] = Math.max(1e-9, odds);
        }
        for (const x of mine) this.say(x, 1);
      }
    }
  }

  /** Writes under a sign what a word has shown there, or rubs it out. */
  private say(lesson: number, n: 1 | -1): void {
    const sound = lesson % W, rest = Math.floor(lesson / W), sign = rest % this.b.signs;
    this.found[Math.floor(rest / this.b.signs)]![sign * W + sound]! += n;
    this.forget(sign);
  }

  private rub(g: number): void {
    const h = this.held[g];
    if (!h) return;
    this.held[g] = undefined;
    const id = this.witness[h.root]!, said = this.taught[id]!;
    this.taken[id]!--;
    for (const x of h.lessons) {
      const n = said.get(x)! - 1;
      if (n > 0) said.set(x, n);
      else [said.delete(x), this.say(x, -1)];
    }
  }

  /** The word is taken for this one, and says of its signs what follows from that. */
  private write(g: number, root: number, by: Held['by']): void {
    const lessons = new Set<number>();
    for (const { list, item } of by) {
      // The spelling that it goes back to, by its chances, and how that lies on the sounds.
      const mine = this.clans[g]!.words, odds = mine.map((i) => this.one(list, this.b.words[i]!, item));
      if (odds.every((x) => !(x > 0))) continue;
      const w = this.b.words[mine[this.rng.weighted(odds)]!]!;
      this.teach(list, w, item, (at, kind, sound) => void lessons.add(((list * KINDS + kind) * this.b.signs + w.signs[at]!) * W + sound), (x) => this.rng.weighted(x));
    }
    this.held[g] = { root, by, lessons: [...lessons] };
    const id = this.witness[root]!, said = this.taught[id]!;
    this.taken[id]!++;
    for (const x of lessons) {
      const n = said.get(x) ?? 0;
      if (n === 0) this.say(x, 1);
      said.set(x, n + 1);
    }
  }

  /** The signs of a word as slots, a consonant and a vowel each, from `head` on: chances of each sound, 0 for none. */
  private slots(l: number, w: KeyWord, head: number): number {
    const S = w.signs.length;
    let k = 0;
    for (let i = head; i < S; i++) {
      this.slot.set(this.row(l * KINDS + (i === head ? 0 : 1), w.signs[i]!), k++ * W);
      this.slot.set(this.row(l * KINDS + (i === S - 1 ? 3 : 2), w.signs[i]!), k++ * W);
    }
    return k;
  }

  /** Where the word may be over: how likely, per slot that has been used up. */
  private ends(K: number): void {
    this.over.fill(0, 0, K + 1);
    for (let left = 0; left < TAIL.length && K - 2 * left > 0; left++) this.over[K - 2 * left] = TAIL[left]!;
  }

  private heads(w: KeyWord): [number, number][] {
    const S = w.signs.length, second = S < 2 ? 0 : BEFORE + w.mute * (1 - BEFORE);
    return [[0, 1 - second], [1, second]].filter((x) => x[1]! > 1e-3) as [number, number][];
  }

  /** The odds of one spelling with all words of a list, a share of them added to the odds of the word. */
  private weigh(l: number, w: KeyWord, spellings: number): void {
    const { tree } = this.voices[l]!, { size, sound, depth, skip, one, more, end, items, best } = tree;
    const odds = this.odds[l]!, touched = this.touched[l]!, { slot, over, column } = this;
    if (w.signs.length > 12) return;
    for (const [head, h] of this.heads(w)) {
      const K = this.slots(l, w, head), scale = h / spellings;
      this.ends(K);
      const first = column[0]!;
      first[0] = 1;
      for (let k = 1; k <= K; k++) first[k] = first[k - 1]! * slot[(k - 1) * W]!;
      for (let q = 1; q < size; ) {
        const d = depth[q]!, was = column[d - 1]!, now = column[d]!, x = sound[q]!, o = one[q]!, m = more[q]!;
        let left = (now[0] = 0), top = 0;
        for (let k = 1; k <= K; k++) {
          const at = (k - 1) * W;
          left = now[k] = left * slot[at]! + was[k - 1]! * slot[at + x]! * o + was[k]! * m;
          if (left > top) top = left;
        }
        // Down here nothing can come of it any more.
        if (top * best[q]! < LEAST) { q = skip[q]!; continue; }
        if (end[q]! > 0) {
          let s = 0;
          for (let k = K; k > 0 && k > K - 2 * TAIL.length; k -= 2) s += over[k]! * now[k]!;
          s *= end[q]! * scale;
          if (s > 0.05) for (const i of items[q]!) {
            if (odds[i] === 0) touched.push(i);
            odds[i]! += s;
          }
        }
        q++;
      }
    }
  }

  /** The odds of one spelling with one told word. */
  private one(l: number, w: KeyWord, item: number): number {
    let sum = 0;
    for (const [head, h] of this.heads(w)) { const c = this.lattice(l, w, item, head); sum += h * c.total; }
    return sum;
  }

  private lattice(l: number, w: KeyWord, item: number, head: number): { f: Float64Array; K: number; m: number; total: number; one: Float64Array; more: Float64Array; ends: Float64Array } {
    const v = this.voices[l]!, x = v.words[item]!, m = x.length, K = this.slots(l, w, head), { slot } = this;
    this.ends(K);
    const [one, more, end] = steps(v, x), f = new Float64Array((m + 1) * (K + 1));
    f[0] = 1;
    for (let j = 0; j <= m; j++) for (let k = j === 0 ? 1 : 0; k <= K; k++) {
      let s = 0;
      if (k > 0) s += f[j * (K + 1) + k - 1]! * slot[(k - 1) * W]!;
      if (k > 0 && j > 0) s += f[(j - 1) * (K + 1) + k - 1]! * slot[(k - 1) * W + x[j - 1]!]! * one[j - 1]!;
      if (k > 0 && j > 0) s += f[(j - 1) * (K + 1) + k]! * more[j - 1]!;
      f[j * (K + 1) + k] = s;
    }
    const ends = this.over.slice(0, K + 1);
    let total = 0;
    for (let k = 1; k <= K; k++) total += ends[k]! * f[m * (K + 1) + k]!;
    return { f, K, m, total: total * end, one, more, ends };
  }

  /** One way in which the sounds of the told word lie on the signs, from the end on, as `pick` says. `tell`: which sign of the word, kind of place, sound (0 for none). */
  private teach(l: number, w: KeyWord, item: number, tell: (at: number, kind: number, sound: number) => void, pick: (chances: number[]) => number): void {
    const heads = this.heads(w), S = w.signs.length;
    const [head] = heads[pick(heads.map(([d, h]) => h * this.lattice(l, w, item, d).total))]!;
    const { f, K, m, one, more, ends } = this.lattice(l, w, item, head);
    const x = this.voices[l]!.words[item]!, { slot } = this, Y = K + 1;
    let j = m, k = pick(Array.from({ length: Y }, (_, i) => ends[i]! * f[m * Y + i]!));
    while (k > 0) {
      const none = f[j * Y + k - 1]! * slot[(k - 1) * W]!;
      const here = j > 0 ? f[(j - 1) * Y + k - 1]! * slot[(k - 1) * W + x[j - 1]!]! * one[j - 1]! : 0;
      const extra = j > 0 ? f[(j - 1) * Y + k]! * more[j - 1]! : 0;
      const way = pick([none, here, extra]);
      if (way === 2) { j--; continue; }
      const i = head + ((k - 1) >> 1), kind = (k - 1) % 2 === 1 ? (i === S - 1 ? 3 : 2) : k === 1 ? 0 : 1;
      tell(i, kind, way === 1 ? x[j - 1]! : 0);
      if (way === 1) j--;
      k--;
    }
  }

  // --- What has come of it -----------------------------------------------------------------------------------------

  /** All pairs that were met in more than so many of the states, the surest first. */
  pairs(least = 0.02): KeyPair[] {
    return this.sums.flatMap((s, clan) => [...s].flatMap(([root, n]) => (n > least * this.states ? [{ clan, root, sure: n / this.states }] : []))).sort((a, b) => b.sure - a.sure || a.clan - b.clan || a.root - b.root);
  }

  /** What a sign says today, the likeliest first. */
  says(sign: number, most = 3): { on: number; vowel: number; sure: number }[] {
    const { n } = this, { ids } = this.mine, N = Math.max(1, this.states);
    const top = (q: Float64Array): [number, number][] => Array.from({ length: n }, (_, c): [number, number] => [c, q[sign * n + c]! / N]).sort((a, b) => b[1] - a[1]).slice(0, most);
    const out = top(this.sumOn).flatMap(([c, p]) => top(this.sumVowel).map(([v, q]) => ({ on: c === 0 ? 0 : ids[c]!, vowel: v === 0 ? 0 : ids[v]!, sure: p * q })));
    return out.sort((a, b) => b.sure - a.sure).slice(0, most);
  }

  /** How a told word lies along the signs of a word of the texts: per sign the sounds that come from it, in the likeliest way as things stand now. */
  along(word: number, list: number, item: number): Form[] {
    const w = this.b.words[word]!, { ids } = this.voices[list]!, out = w.signs.map(() => '');
    if (this.one(list, w, item) > 0) this.teach(list, w, item, (at, _, sound) => { if (sound > 0) out[at] = String.fromCharCode(ids[sound]!) + out[at]!; }, (x) => x.reduce((b, y, i) => (y > x[b]! ? i : b), 0));
    return out as Form[];
  }

  /** For experiments beside the truth: begins with these pairs. */
  hold(pairs: readonly { clan: number; root: number }[]): void {
    for (let round = 0; round < 2; round++) {
      for (const p of pairs) {
        this.rub(p.clan);
        this.write(p.clan, p.root, [...this.roots[p.root]!.of]);
      }
      this.shift();
    }
  }
}

/** Per sound of a word one over its chance after the one before it, the chance that nobody writes it over that, and one over the chance that the word ends there. */
function steps(v: Voice & { step?: Float64Array }, x: Uint8Array): [one: Float64Array, more: Float64Array, end: number] {
  const step = v.step!, { n, common } = v;
  const one = Float64Array.from(x, (s, j) => 1 / step[(j === 0 ? 0 : x[j - 1]!) * n + s]!);
  return [one, one.map((o, j) => MORE * 0.5 * common[x[j]!]! * o), 1 / step[(x.at(-1) ?? 0) * n]!];
}

/** The sounds of a language and how its words go, from the words that were told. */
function voiceOf(l: KeyList, more: readonly Form[]): Voice {
  const at = new Map<number, number>(), ids = [0], vowel = [false];
  for (const f of [...l.words.map((w) => w.form), ...more]) for (let i = 0; i < f.length; i++) {
    const id = quality(f.charCodeAt(i));
    if (!at.has(id)) [at.set(id, ids.length), ids.push(id), vowel.push(has(id, 'syllabic'))];
  }
  const n = ids.length;
  if (n >= W) throw new Error('more sounds than fit');
  const words = l.words.map((w) => Uint8Array.from(w.form, (c) => at.get(quality(c.charCodeAt(0)))!));
  const step = new Float64Array(n * n), share = new Float64Array(n), sum = [0, 0];
  for (const w of words) {
    let was = 0;
    for (const x of w) [step[was * n + x]!++, (was = x), share[x]!++, sum[Number(vowel[x])]!++];
    step[was * n]!++;
  }
  const common = share.map((x, b) => (b === 0 ? 0 : (x + 0.2) / (sum[Number(vowel[b])]! + 1)));
  // What follows a consonant or a vowel in general, where a pair was hardly met.
  for (let a = 0; a < n; a++) {
    let all = 0;
    for (let b = 0; b < n; b++) all += step[a * n + b]!;
    for (let b = 0; b < n; b++) {
      const kin = b === 0 ? (vowel[a] ? 0.3 : 0.1) : (vowel[b] ? (a > 0 && vowel[a] ? 0.05 : 0.7) : a > 0 && !vowel[a] ? 0.15 : 0.65) * common[b]!;
      step[a * n + b] = (step[a * n + b]! + 6 * Math.max(kin, 1e-5)) / (all + 6);
    }
  }
  const v = { n, at, ids, vowel, common, words, step, tree: undefined as unknown as Tree };
  v.tree = treeOf(v);
  return v;
}

function treeOf(v: Voice & { step: Float64Array }): Tree {
  interface Node { sound: number; depth: number; next: Map<number, Node>; items: number[] }
  const root: Node = { sound: 0, depth: 0, next: new Map(), items: [] };
  let size = 1;
  v.words.forEach((w, i) => {
    let at = root;
    for (const x of w) {
      let to = at.next.get(x);
      if (!to) [at.next.set(x, (to = { sound: x, depth: at.depth + 1, next: new Map(), items: [] })), size++];
      at = to;
    }
    at.items.push(i);
  });
  const t: Tree = { size, sound: new Uint8Array(size), depth: new Uint8Array(size), skip: new Int32Array(size), one: new Float64Array(size), more: new Float64Array(size), end: new Float64Array(size), items: [], best: new Float64Array(size) };
  let q = 0;
  const { step, n, common } = v;
  const down = (x: Node, was: number): number => {
    const me = q++;
    t.sound[me] = x.sound;
    t.depth[me] = x.depth;
    t.items[me] = x.items;
    if (me > 0) {
      t.one[me] = 1 / step[was * n + x.sound]!;
      t.more[me] = MORE * 0.5 * common[x.sound]! * t.one[me]!;
    }
    t.end[me] = x.items.length > 0 && me > 0 ? 1 / step[x.sound * n]! : 0;
    // A sound that fits is hardly ever sure: what lies below is worth what it may bring, not more.
    let best = t.end[me]! * 0.6;
    for (const y of [...x.next.values()].sort((a, b) => a.sound - b.sound)) best = Math.max(best, down(y, x.sound));
    t.skip[me] = q;
    t.best[me] = best;
    return best * (me > 0 ? t.one[me]! * 0.8 : 1);
  };
  down(root, 0);
  return t;
}

interface Kinship {
  laws: Float64Array[];
  /** Pairs of words of one meaning that are one word: their numbers in both lists, how surely, and by which odds. */
  pairs: { from: number; to: number; sure: number; odds: number }[];
}

/** Roots that have a told word in common are one witness: per root the first of its kind. */
function witnesses(roots: readonly KeyRoot[]): Int32Array {
  const first = Int32Array.from(roots, (_, i) => i), by = new Map<number, number>();
  const of = (i: number): number => { while (first[i] !== i) i = first[i]!; return i; };
  roots.forEach((r, i) => {
    for (const { list, item } of r.of) {
      const key = list * 8192 + item, was = by.get(key);
      if (was === undefined) by.set(key, i);
      else { const [a, b] = [of(was), of(i)]; first[Math.max(a, b)] = Math.min(a, b); }
    }
  });
  return first.map((_, i) => of(i));
}

/** The words of the lists put together where they are one word in several mouths. */
function rootsOf(lists: readonly KeyList[], kin: ReadonlyMap<string, Kinship>): KeyRoot[] {
  const links = new Map<number, { to: number; odds: number; sure: number }[]>();
  const id = (l: number, i: number): number => l * 8192 + i;
  const link = (a: number, b: number, odds: number, sure: number): void => void (links.get(a) ?? links.set(a, []).get(a)!).push({ to: b, odds, sure });
  for (const [key, k] of kin) {
    const [i, j] = key.split(' ').map(Number) as [number, number];
    if (i > j) continue;
    for (const p of k.pairs) if (p.sure >= ONE) [link(id(i, p.from), id(j, p.to), p.odds, p.sure), link(id(j, p.to), id(i, p.from), p.odds, p.sure)];
  }
  const out: KeyRoot[] = [], done = new Set<number>();
  lists.forEach((l, list) => l.words.forEach((w, item) => {
    for (const m of w.means) {
      if (done.has(id(list, item) * 4096 + m)) continue;
      // From the first list on: in every further list the word that goes with it best.
      const of = [{ list, item }];
      for (let o = list + 1; o < lists.length; o++) {
        let best = -1, most = 0;
        for (const x of links.get(id(list, item)) ?? []) if (Math.floor(x.to / 8192) === o && x.odds > most && lists[o]!.words[x.to % 8192]!.means.includes(m) && !done.has(x.to * 4096 + m)) [best, most] = [x.to % 8192, x.odds];
        if (best >= 0) of.push({ list: o, item: best });
      }
      for (const x of of) done.add(id(x.list, x.item) * 4096 + m);
      const R = of.length, kin_ = new Float64Array(R * R).fill(1);
      of.forEach((a, i) => of.forEach((b, j) => { if (i !== j) kin_[i * R + j] = Math.max(1, links.get(id(a.list, a.item))?.find((x) => x.to === id(b.list, b.item))?.odds ?? 1); }));
      out.push({ means: m, of, kin: kin_ });
    }
  }));
  return out;
}

/**
 * What the sounds of one language answer to in another, by kind of place, learnt from the words of both that mean the same.
 * Which of them are one word in two mouths comes out by the same reckoning.
 */
function kinship(from: Voice, theirs: KeyList, to: Voice, mine: KeyList): Kinship {
  const general = TABLES.map((_, kind) => answers(from, to, [], kind, false));
  const byMeaning = new Map<number, number[]>();
  theirs.words.forEach((w, i) => { for (const m of w.means) (byMeaning.get(m) ?? byMeaning.set(m, []).get(m)!).push(i); });
  const pairs: [number, number][] = [], seen = new Set<number>();
  mine.words.forEach((w, j) => { for (const m of w.means) for (const i of byMeaning.get(m) ?? []) if (!seen.has(i * 8192 + j)) [seen.add(i * 8192 + j), pairs.push([i, j])]; });
  let laws = general, same = 0.35;
  let found: Kinship['pairs'] = [];
  for (let round = 0; round < 7; round++) {
    const next = general.map((g) => g.map((x) => x * 3));
    let kin = 0;
    found = [];
    for (const [i, j] of pairs) {
      const a = from.words[i]!, b = to.words[j]!, N = a.length, M = b.length;
      if (N === 0 || M === 0 || N > 16 || M > 16) continue;
      const kinds = Array.from(a, (x, k) => (from.vowel[x] ? (k === N - 1 ? 3 : 2) : k === 0 ? 0 : 1));
      const [one, more, end] = steps(to, b), Y = M + 1;
      const f = new Float64Array((N + 1) * Y), r = new Float64Array((N + 1) * Y);
      const at = (k: number, x: number): number => laws[kinds[k]!]![a[k]! * to.n + x]!;
      f[0] = 1;
      for (let k = 0; k <= N; k++) for (let y = 0; y <= M; y++) {
        if (k > 0) f[k * Y + y]! += f[(k - 1) * Y + y]! * at(k - 1, 0);
        if (k > 0 && y > 0) f[k * Y + y]! += f[(k - 1) * Y + y - 1]! * at(k - 1, b[y - 1]!) * one[y - 1]!;
        if (y > 0) f[k * Y + y]! += f[k * Y + y - 1]! * more[y - 1]!;
      }
      const odds = f[N * Y + M]! * end * 0.5, p = (same * odds) / (same * odds + 1 - same);
      kin += p;
      if (p < 0.05) continue;
      found.push({ from: i, to: j, sure: p, odds });
      r[N * Y + M] = 1;
      for (let k = N; k >= 0; k--) for (let y = M; y >= 0; y--) {
        if (k < N) r[k * Y + y]! += at(k, 0) * r[(k + 1) * Y + y]!;
        if (k < N && y < M) r[k * Y + y]! += at(k, b[y]!) * one[y]! * r[(k + 1) * Y + y + 1]!;
        if (y < M) r[k * Y + y]! += more[y]! * r[k * Y + y + 1]!;
      }
      const all = f[N * Y + M]!;
      for (let k = 0; k < N; k++) {
        const row = a[k]! * to.n, out = next[kinds[k]!]!;
        let none = 0;
        for (let y = 0; y <= M; y++) {
          none += f[k * Y + y]! * at(k, 0) * r[(k + 1) * Y + y]!;
          if (y < M) out[row + b[y]!]! += (p * f[k * Y + y]! * at(k, b[y]!) * one[y]! * r[(k + 1) * Y + y + 1]!) / all;
        }
        out[row]! += (p * none) / all;
      }
    }
    same = Math.min(0.9, Math.max(0.03, (kin + 1) / (pairs.length + 3)));
    for (const x of next) for (let c = 0; c < from.n; c++) {
      let sum = 0;
      for (let y = 0; y < to.n; y++) sum += x[c * to.n + y]!;
      if (sum > 0) for (let y = 0; y < to.n; y++) x[c * to.n + y]! /= sum;
    }
    laws = next;
  }
  return { laws, pairs: found };
}

/** One table after the other. */
function through(a: Float64Array, b: Float64Array, from: number, by: number, to: number): Float64Array {
  const out = new Float64Array(from * to);
  for (let x = 0; x < from; x++) for (let y = 0; y < by; y++) {
    const p = a[x * by + y]!;
    if (p > 0) for (let z = 0; z < to; z++) out[x * to + z]! += p * b[y * to + z]!;
  }
  return out;
}

/** What a syllable, or the name of a letter, says of its sign: the first vowel, and the consonant before it. */
function said(f: Form, v: Voice): [on: number, vowel: number] {
  let on = 0;
  for (let i = 0; i < f.length; i++) {
    const x = v.at.get(quality(f.charCodeAt(i))) ?? 0;
    if (x > 0 && v.vowel[x]) return [on, x];
    on ||= x;
  }
  return [on, 0];
}

/** What a sound of the rhyme answers to in the words of a list, before anything has been found: as counted over other languages if both are said by the same people, by likeness if not. */
function answers(from: Voice, to: Voice, counted: readonly EchoRow[], kind: number, own: boolean): Float64Array {
  const vowels = kind > 1, out = new Float64Array(from.n * to.n);
  const rows = new Map(counted.map((r) => [r[0], r]));
  const same = own ? (kind === 0 ? 0.95 : kind === 3 ? 0.85 : 0.74) : kind === 0 ? 0.62 : 0.5;
  const gone = own ? (kind === 0 ? 0.01 : 0.08) : kind === 0 ? 0.04 : 0.12;
  for (let a = 0; a < from.n; a++) {
    if (a > 0 && from.vowel[a] !== vowels) continue;
    const row = out.subarray(a * to.n, a * to.n + to.n);
    const id = from.ids[a]!, at = a === 0 ? 0 : (to.at.get(id) ?? -1);
    let near = 0;
    for (let b = 1; b < to.n; b++) if (b !== at && to.vowel[b] === vowels) near += row[b] = a === 0 ? to.common[b]! : dexp(-distance(id, to.ids[b]!) / (own ? 0.08 : 0.11)) + 0.004;
    const stays = a === 0 ? 0.95 : at < 0 ? 0 : same, lost = a === 0 ? 0.95 : gone, others = a === 0 ? 0.05 : 1 - stays - gone;
    for (let b = 1; b < to.n; b++) if (near > 0) row[b]! *= others / near;
    row[0] = lost;
    if (a > 0 && at > 0) row[at] = stays;
    const seen = rows.get(id), lines = seen?.[1] ?? 0;
    if (a > 0 && seen) {
      for (let b = 0; b < to.n; b++) row[b]! *= SHAPE / (SHAPE + lines);
      for (let k = 0; k < seen[2].length; k += 2) {
        const b = seen[2][k] === 0 ? 0 : to.at.get(seen[2][k]!);
        if (b !== undefined) row[b]! += ((seen[2][k + 1]! / 1000) * lines) / (SHAPE + lines);
      }
    }
    let sum = 0;
    for (let b = 0; b < to.n; b++) sum += row[b]!;
    for (let b = 0; b < to.n; b++) row[b]! /= sum;
  }
  return out;
}
