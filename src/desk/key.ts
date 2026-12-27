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
 *  - And the company: behind "king" stands a name, before "barley" a measure (`neighbours.ts`). So every word may mean this
 *    or that, whether somebody has told a word for it or not, and by all that it may mean it helps to tell its neighbours.
 *  - The spellings of one word are one witness. What is told goes back to one of them.
 *  - A told word is one witness too, however many words of the texts are taken for it.
 *  - How the sounds have shifted is learnt from all pairs together, the same way under all signs.
 *  - What kind of script it is comes out as well: whether signs say a vowel with their consonant, or leave it to whoever reads,
 *    and how many of them close with a second consonant.
 *
 * How well it all goes together (`evidence`) is the test of what was put in: with the right sounds under thirty signs it is
 * clearly higher than with the same sounds under the wrong ones.
 */
import { clamp01, dexp, dlog, dpow, type Rng } from '../kernel/index.ts';
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { FIRST, LAST, LATER, MORE, WITHIN, type EchoRow } from './echo-table.ts';
import { Neighbours, type Rows, type Voucher } from './neighbours.ts';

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
  /** What stands beside what; and per meaning which of the labels it is there. */
  rows?: Rows;
  labels?: Int32Array;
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

/** What was counted over some states. Plain data: runs that were made side by side are put together in the end. */
export interface Counts {
  states: number;
  /** Per clan how often it was taken for each root; per part of what a sign says the sums of the chances of its sounds; per clan the sums of its labels, and per text those of its kinds. */
  pairs: Map<number, number>[];
  said: Float64Array[];
  meant: Float64Array;
  kinds: Float64Array;
}

/** Sounds by quality: vowels without length and nasality. */
const quality = (c: number): number => { const id = c & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; };
/** Kinds of places: a consonant at the beginning of a word or later, a vowel within it or at its end, and a second consonant behind the vowel. */
const TABLES = [FIRST, LATER, WITHIN, LAST, LATER] as const;
const KINDS = TABLES.length;
const CLOSE = 4;
/** The parts of what a sign says: a consonant, a vowel, a consonant behind it. */
const PARTS = 3;
const PART_OF = [0, 0, 1, 1, 2] as const;
/** The place of a vowel that is in the word and that no sign writes. It teaches nothing. */
const OPEN = -1;
/** So many sounds a language may have here. */
const W = 64;
/** Words of more signs are not looked at, and so many places for sounds a word may have. */
const LONGEST = 12;
const SLOTS = 4 * LONGEST + 2;
/** A place where a sound is as unlikely as this is left out. */
const HARDLY = 0.015;
/** Before anything is known, the shares of signs that say nothing in this part, that leave it open, and that say something: in a script of syllables, and the vowels in one of letters. */
const SHARES = [[0.14, 0, 0.86], [0.07, 0.03, 0.9], [0.94, 0, 0.06]] as const;
const LETTERS = [0.2, 0.7, 0.1] as const;
/** For how many signs that knowledge stands. */
const SCRIPT = 6;
/** Signs behind the part of a word that lives on: endings. */
const TAIL = [0.6, 0.24, 0.11, 0.05] as const;
/** The chance that an opening sign does not belong to the word that is known, beside what is known of class signs. */
const BEFORE = 0.08;
/** So many lines of descent the shape of the sounds is worth beside what was counted. */
const SHAPE = 3;
/** For how many signs the general knowledge of sounds stands, and for how many words what is known of all signs. */
const LAW = 1.5;
const SIGN = 8;
/** How often a name that begins with a vowel, a consonant and a vowel has only got the first of them in the mouths of those who say it: *i-ru* for "ru". */
const GROWN = 0.7;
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
/** However much is told: a word that is known to mean this may be another one that nobody has told. */
const UNTOLD = 0.05;
/** Every so many rounds one looks closely at the signs of a word. In between one remembers what they said, and only looks at what stands beside it. */
const CLOSELY = 4;

/** The sounds of a language, from 1 on by quality, consonants and vowels in one count, and its words as a tree of sounds. */
interface Voice {
  n: number;
  at: Map<number, number>;
  ids: number[];
  vowel: boolean[];
  common: Float64Array;
  words: Uint8Array[];
  /** The share of its words that begin with a vowel; and what stands behind a consonant, within a word and at its end, where nobody has written a vowel. */
  starts: number;
  open: readonly [Open, Open];
  tree: Tree;
}

interface Open {
  /** Of nothing and of each vowel; and ln of that, with room for what goes astray. */
  chances: Float64Array;
  nats: Float64Array;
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

/** What a sign is given to say: per part the shares of the sounds, 0 for none. */
interface Told {
  parts: readonly Float64Array[];
  sure: number;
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
  /** Per part and sign the chances of the sounds of the rhyme: 0 says nothing, and the last one stands for a vowel that is left open. */
  private readonly says: Float64Array[];
  private readonly known: Uint8Array;
  /** Per sign what it is given to say. */
  private told: (Told | undefined)[] = [];
  /** Per part the shares of signs that say nothing, that leave it open, that say something: what kind of script it is. */
  private readonly shares: [number, number, number][] = [];
  private kindOfScript: readonly (readonly [number, number, number])[] = SHARES;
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

  /** The company of words, the roots of each label, and what is left of each label for words that nobody has told. */
  private readonly near: Neighbours | undefined;
  private readonly rootsBy: number[][];
  private readonly left: Float64Array;
  /** Per word of the texts the told words that its signs speak for, as they did when they were looked at last: list, item, odds, and so on. */
  private readonly spoke: (number[] | undefined)[];
  private round = 0;

  /** Of the states that count. */
  private tally: Counts;
  private recalled = false;
  /** ln of the odds of the present state against texts and lists that have nothing to do with each other, roughly. To be compared with that of other states of the same desk. */
  evidence = 0;

  private readonly column: Float64Array[] = Array.from({ length: 24 }, () => new Float64Array(SLOTS + 1));
  /** The places for sounds of the word at hand: per place the chances of the sounds, what kind of place it is, under which sign; and per sign behind which place it is over. */
  private readonly slot = new Float64Array(SLOTS * W);
  private readonly kindAt = new Int8Array(SLOTS);
  private readonly signAt = new Uint8Array(SLOTS);
  private readonly endAt = new Uint8Array(LONGEST + 1);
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
    this.base = Float64Array.from({ length: n }, (_, i) => (i === 0 ? 0 : common[i]! / (vowel[i] ? v : c)));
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
    this.says = Array.from({ length: PARTS }, () => new Float64Array(b.signs * (n + 1)));
    this.known = new Uint8Array(b.signs);
    this.tongue = b.lists.map(() => new Float64Array(b.texts));
    b.words.forEach((w, i) => { const x = (this.clans[w.clan] ??= { words: [], texts: [] }); x.words.push(i); x.texts.push(...w.texts); });
    this.held = this.clans.map(() => undefined);
    this.clear = this.clans.map((_, g) => { const pin = b.pins?.get(g); return this.roots.flatMap((r, i) => ((pin === undefined ? b.prior[g * b.means + r.means]! >= CLEAR : r.means === pin) ? [i] : [])); });
    this.witness = witnesses(this.roots);
    this.taken = new Int32Array(this.roots.length);
    this.taught = this.roots.map(() => new Map());
    this.odds = b.lists.map((l) => new Float64Array(l.words.length));
    this.touched = b.lists.map(() => []);
    this.long = this.clans.map((c) => c.words.some((i) => b.words[i]!.signs.length > SHORT));
    const V = b.rows?.labels ?? 0;
    this.near = b.rows && new Neighbours(b.rows);
    this.rootsBy = Array.from({ length: V }, () => []);
    if (b.labels) this.roots.forEach((r, i) => this.rootsBy[b.labels![r.means]!]!.push(i));
    this.left = new Float64Array(V);
    this.spoke = this.clans.map(() => undefined);
    this.tally = this.nothing();
    this.begin(rng);
  }

  /** From nothing again, with what is given, or with something else that is given instead. What was counted stays. */
  begin(rng: Rng, given: readonly Given[] = this.b.given ?? []): void {
    const { b, taught, taken, held, found } = this;
    this.rng = rng;
    held.fill(undefined);
    taken.fill(0);
    this.near?.begin();
    this.recalled = false;
    this.spoke.fill(undefined);
    this.round = 0;
    for (const t of taught) t.clear();
    for (const f of found) f.fill(0);
    b.lists.forEach((l, i) => this.tongue[i]!.fill(l.own ? 0.5 : 0.3));
    this.laws.forEach((law, k) => law.set(this.general[k]!));
    this.told = [];
    for (const { sign, form, sure } of given) this.told[sign] = { parts: partsOf(form, this.mine), sure };
    const letters = lettersBy(given, this.mine);
    this.kindOfScript = SHARES.map((x, part) => (part === 1 ? (x.map((y, i) => (1 - letters) * y + letters * LETTERS[i]!) as [number, number, number]) : x));
    this.kindOfScript.forEach((x, part) => (this.shares[part] = [...x]));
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
      for (let i = 0; i < law.length; i++) out[i] = dlog((1 - ASTRAY) * law[i]! + astray(to, k % KINDS, i % to.n) + 1e-9);
    });
    for (let t = 0; t < this.b.signs; t++) this.forget(t);
  }

  /**
   * The chances of what a sign says in one part, in the sounds of the rhyme: what signs of this script say anyway, what words
   * have shown under it, and what it is given to say.
   */
  private think(t: number, part: number, out: Float64Array): void {
    const { n, base } = this, { vowel } = this.mine, vowels = part === 1, [none, open, some] = this.shares[part]!;
    const told = this.told[t], sure = told?.sure ?? 0, says = told?.parts[part];
    // Nobody can say a consonant without a vowel. So the vowel of a name tells as much as vowels tell in this script, unless the sign is that of a vowel.
    const plain = vowels && told ? (says![0]! > 0.5 ? 1 : told.parts[0]![0]!) : 1;
    for (let c = 0; c <= n; c++) {
      const usual = c === 0 ? none : c === n ? open : vowel[c] === vowels ? some * base[c]! + 1e-6 : 0;
      let p = usual;
      if (told) {
        const s = c < n ? says![c]! : 0;
        p = plain * (sure * s + (1 - sure) * usual) + (1 - plain) * (c === 0 || c === n ? usual : some * sure * s + (1 - sure) * usual);
      }
      out[c] = p > 0 ? dlog(p) : -Infinity;
    }
    for (let k = 0; k < this.found.length; k++) {
      if (PART_OF[k % KINDS] !== part) continue;
      const to = this.voices[Math.floor(k / KINDS)]!, had = this.found[k]!, nats = this.nats[k]!, free = vowels ? to.open[k % KINDS === 3 ? 1 : 0]! : undefined;
      for (let x = 0; x < to.n; x++) {
        const m = had[t * W + x]!;
        if (m <= 0) continue;
        // The tenth word that shows the same under one sign says little more than the third.
        const w = Math.min(m, 1 + 0.5 * (m - 1), 4);
        for (let c = 0; c < n; c++) out[c]! += w * nats[c * to.n + x]!;
        if (free) out[n]! += w * free.nats[x]!;
      }
    }
    let top = -Infinity, sum = 0;
    for (let c = 0; c <= n; c++) if (out[c]! > top) top = out[c]!;
    for (let c = 0; c <= n; c++) sum += out[c] = out[c]! < top - 14 ? 0 : dexp(out[c]! - top);
    for (let c = 0; c <= n; c++) out[c]! /= sum;
  }

  /** What a sign says in the words of a list at such a place. */
  private row(k: number, t: number): Float64Array {
    const at = t * W, rows = this.rows[k]!;
    if (this.fresh[k]![t]) return rows.subarray(at, at + W);
    const { n } = this, Y = n + 1;
    if (!this.known[t]) {
      this.says.forEach((q, part) => this.think(t, part, q.subarray(t * Y, t * Y + Y) as Float64Array));
      this.known[t] = 1;
    }
    const to = this.voices[Math.floor(k / KINDS)]!, kind = k % KINDS, vowels = PART_OF[kind] === 1, law = this.laws[k]!, had = this.found[k]!, q = this.says[PART_OF[kind]!]!;
    const out = rows.subarray(at, at + W);
    out.fill(0);
    for (let c = 0; c < n; c++) {
      const s = q[t * Y + c]!;
      if (s < 1e-3) continue;
      for (let x = 0; x < to.n; x++) out[x]! += s * law[c * to.n + x]!;
    }
    const open = q[t * Y + n]!;
    if (open > 1e-3) { const { chances } = to.open[kind === 3 ? 1 : 0]!; for (let x = 0; x < to.n; x++) out[x]! += open * chances[x]!; }
    let sum = 0;
    for (let x = 0; x < to.n; x++) sum += had[at + x]!;
    for (let x = 0; x < to.n; x++) {
      const p = (SIGN * out[x]! + had[at + x]!) / (SIGN + sum);
      out[x] = x > 0 && to.vowel[x] !== vowels ? 0 : (1 - ASTRAY) * p + astray(to, kind, x);
    }
    this.fresh[k]![t] = 1;
    return out;
  }

  /** How the sounds have shifted, by all pairs of the moment, and what kind of script it is. Every sign has one voice, however many words it stands in. */
  private shift(): void {
    const { n } = this, { signs } = this.b, Y = n + 1, met = new Uint8Array(signs);
    this.general.forEach((general, k) => {
      const to = this.voices[Math.floor(k / KINDS)]!, had = this.found[k]!, out = this.laws[k]!, q = this.says[PART_OF[k % KINDS]!]!;
      for (let i = 0; i < out.length; i++) out[i] = LAW * general[i]!;
      for (let t = 0; t < signs; t++) {
        let sum = 0;
        for (let x = 0; x < to.n; x++) sum += had[t * W + x]!;
        if (sum === 0) continue;
        this.row(k, t);
        met[t] = 1;
        const w = Math.min(2, sum) / sum;
        for (let c = 0; c < n; c++) {
          const s = q[t * Y + c]!;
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
    this.shares.forEach((share, part) => {
      const usual = this.kindOfScript[part]!, q = this.says[part]!;
      let [none, open, all] = [SCRIPT * usual[0], SCRIPT * usual[1], SCRIPT];
      for (let t = 0; t < signs; t++) if (met[t]) [none, open, all] = [none + q[t * Y]!, open + q[t * Y + n]!, all + 1];
      [share[0], share[1], share[2]] = [none / all, open / all, 1 - (none + open) / all];
    });
    this.settle();
  }

  // --- The words ---------------------------------------------------------------------------------------------------

  /** Once through the words, in any order. */
  private sweep(all: boolean, count: boolean): void {
    const { lists, texts } = this.b, { near } = this;
    const perText = lists.map(() => new Float64Array(texts));
    this.evidence = 0;
    this.round++;
    for (const g of this.rng.shuffle(this.clans.map((_, i) => i))) {
      if (all || this.long[g] || this.clear[g]!.length > 0) this.look(g, count, perText, !near || (g + this.round) % CLOSELY === 0);
      else if (near) [near.expect(g), near.take(g, near.likely)];
    }
    near?.sort(count ? this.tally.kinds : undefined);
    this.shift();
    // Each text is in one language, or its language is the mother of several.
    this.tongue.forEach((t, l) => {
      const first = lists[l]!.own ? 0.5 : 0.3;
      for (let x = 0; x < t.length; x++) t[x] = clamp01(0.03 + 0.94 / (1 + dexp(-(dlog(first / (1 - first)) + perText[l]![x]!))));
    });
    if (!count) return;
    this.tally.states++;
    for (let t = 0; t < this.b.signs; t++) this.row(0, t);
    this.says.forEach((q, part) => { const sum = this.tally.said[part]!; for (let i = 0; i < q.length; i++) sum[i]! += q[i]!; });
  }

  /** The chance that a word is this root, by its meaning alone. */
  private chance(g: number, r: number): number {
    const { prior, means, labels } = this.b, m = this.roots[r]!.means;
    return prior[g * means + m]! * (this.near ? this.near.lift[labels![m]!]! : 1);
  }

  /** The roots that mean what the word most likely means. */
  private asked(g: number): number[] {
    if (!this.near || this.b.pins?.has(g)) return this.clear[g]!;
    const out: number[] = [], { likely } = this.near;
    for (let a = 1; a < likely.length; a++) if (likely[a]! >= CLEAR) for (const r of this.rootsBy[a]!) if (this.chance(g, r) >= CLEAR / 2) out.push(r);
    return out;
  }

  /** One word is rubbed out, looked at and written in again. */
  private look(g: number, count: boolean, perText: Float64Array[], closely: boolean): void {
    const { lists, keeps, words, labels } = this.b, { near } = this, L = lists.length, pin = this.b.pins?.get(g);
    const clan = this.clans[g]!;
    this.rub(g);
    near?.expect(g);
    // Its odds with every told word, over its spellings: the told one goes back to one of them.
    const spoke = closely ? undefined : this.spoke[g];
    if (spoke) for (let i = 0; i < spoke.length; i += 3) [this.odds[spoke[i]!]![spoke[i + 1]!]] = [spoke[i + 2]!, this.touched[spoke[i]!]!.push(spoke[i + 1]!)];
    else for (const i of clan.words) for (let l = 0; l < L; l++) this.weigh(l, words[i]!, clan.words.length);
    for (const r of this.asked(g)) for (const { list, item } of this.roots[r]!.of) {
      if (this.odds[list]![item]! > 0) continue;
      let odds = 0;
      for (const i of clan.words) odds += this.one(list, words[i]!, item) / clan.words.length;
      if (odds > 0) [this.odds[list]![item], odds] = [odds, this.touched[list]!.push(item)];
    }
    const tongues = lists.map((_, l) => { let s = 0; for (const x of clan.texts) s += this.tongue[l]![x]!; return s / clan.texts.length; });
    const seen = new Set<number>();
    for (let l = 0; l < L; l++) for (const k of this.touched[l]!) for (const r of this.rootsOf[l]![k]!) if (pin === undefined ? this.chance(g, r) > 0 : this.roots[r]!.means === pin) seen.add(r);
    if (!spoke) this.unheard(clan.words, seen);
    const which = [...seen], scores: number[] = [], pivots: number[] = [];
    // What remains if it is none of them: lost words, names, and words that live but do not fit.
    let sum = 1;
    const mine = new Float64Array(L), { left } = this;
    if (near) left.set(near.likely);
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
      const y = this.chance(g, r) * dpow(TAKEN, this.taken[this.witness[r]!]!), s = y * live * (x - 1);
      scores.push(Math.max(0, s + y * live));
      pivots.push(p);
      sum += s;
      if (near) left[labels![root.means]!]! -= y * live;
      for (const o of of) mine[o.list]! += y * keeps[root.means]! * (this.odds[o.list]![o.item]! - 1);
    }
    let all = 0;
    for (const s of scores) all += s;
    // What it may mean although none of the told words is it.
    let rest = 0;
    if (near) for (let a = 0; a < left.length; a++) rest += left[a] = Math.max(UNTOLD * near.likely[a]!, left[a]!);
    // What stands in the notebook in ink is not doubted.
    sum = pin !== undefined && all > 0 ? all : near ? all + rest : Math.max(sum, all + 0.02);
    this.evidence += dlog(Math.max(0.02, sum));
    for (let l = 0; l < L; l++) { const nats = dlog(Math.max(0.05, 1 + mine[l]!)); for (const x of clan.texts) perText[l]![x]! += nats; }
    if (count) { const met = this.tally.pairs[g]!; for (let i = 0; i < which.length; i++) if (scores[i]! > 1e-3 * sum) met.set(which[i]!, (met.get(which[i]!) ?? 0) + scores[i]! / sum); }
    if (near) {
      // What it means, by its sounds and its company together.
      if (sum <= all) left.fill(0);
      for (let i = 0; i < which.length; i++) left[labels![this.roots[which[i]!]!.means]!]! += scores[i]!;
      near.take(g, left);
      if (count) for (let a = 0, at = g * left.length; a < left.length; a++) this.tally.meant[at + a]! += left[a]! / sum;
    }
    // Written in again.
    let r = this.rng.float() * sum;
    for (let i = 0; i < scores.length; i++) {
      r -= scores[i]!;
      if (r >= 0) continue;
      const root = this.roots[which[i]!]!, { of, kin } = root, R = of.length, p = pivots[i]!, odds = this.member[which[i]!]!;
      this.write(g, which[i]!, of.filter((_, k) => { if (k === p) return true; const a = (BOTH * odds[k]!) / kin[p * R + k]!; return this.rng.float() < a / (1 - BOTH + a); }));
      break;
    }
    if (near) {
      const kept: number[] = [];
      for (let l = 0; l < L; l++) for (const k of this.touched[l]!) kept.push(l, k, this.odds[l]![k]!);
      this.spoke[g] = kept;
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
      this.teach(list, w, item, (at, kind, sound) => { if (kind !== OPEN) lessons.add(((list * KINDS + kind) * this.b.signs + w.signs[at]!) * W + sound); }, (x) => this.rng.weighted(x));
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

  /** The places for sounds under the signs of a word, from `head` on: how many there are. Those behind which a sign is over are in `endAt`. */
  private slots(l: number, w: KeyWord, head: number): number {
    const S = w.signs.length, { slot } = this, { starts, open } = this.voices[l]!, vowels = this.says[1]!, Y = this.n + 1;
    let k = 0;
    const put = (row: Float64Array, kind: number, i: number): void => { slot.set(row, k * W); this.kindAt[k] = kind; this.signAt[k++] = i; };
    const free = (chance: number, i: number): void => {
      if (chance * (1 - open[0]!.chances[0]!) < HARDLY) return;
      const { chances } = open[0]!, at = k * W;
      slot.fill(0, at, at + W);
      for (let x = 0; x < chances.length; x++) slot[at + x] = chance * chances[x]! + (x === 0 ? 1 - chance : 0);
      this.kindAt[k] = OPEN;
      this.signAt[k++] = i;
    };
    // Where vowels are not written, words may begin with one all the same.
    free(this.shares[1]![1] * starts, head);
    this.endAt[0] = 0;
    for (let i = head; i < S; i++) {
      const t = w.signs[i]!;
      put(this.row(l * KINDS + (i === head ? 0 : 1), t), i === head ? 0 : 1, i);
      put(this.row(l * KINDS + (i === S - 1 ? 3 : 2), t), i === S - 1 ? 3 : 2, i);
      const close = this.row(l * KINDS + CLOSE, t), second = 1 - close[0]!;
      if (second > HARDLY) {
        put(close, CLOSE, i);
        free(second * vowels[t * Y + Y - 1]!, i);
      }
      this.endAt[i - head + 1] = k;
    }
    return k;
  }

  private heads(w: KeyWord): [number, number][] {
    const S = w.signs.length, second = S < 2 ? 0 : BEFORE + w.mute * (1 - BEFORE);
    return [[0, 1 - second], [1, second]].filter((x) => x[1]! > 1e-3) as [number, number][];
  }

  /** The odds of one spelling with all words of a list, a share of them added to the odds of the word. */
  private weigh(l: number, w: KeyWord, spellings: number): void {
    const { tree } = this.voices[l]!, { size, sound, depth, skip, one, more, end, items, best } = tree;
    const odds = this.odds[l]!, touched = this.touched[l]!, { slot, endAt, column } = this;
    if (w.signs.length > LONGEST) return;
    for (const [head, h] of this.heads(w)) {
      const K = this.slots(l, w, head), S = w.signs.length - head, scale = h / spellings;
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
          for (let over = 0; over < TAIL.length && over < S; over++) s += TAIL[over]! * now[endAt[S - over]!]!;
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
    if (w.signs.length > LONGEST) return 0;
    let sum = 0;
    for (const [head, h] of this.heads(w)) { const c = this.lattice(l, w, item, head); sum += h * c.total; }
    return sum;
  }

  private lattice(l: number, w: KeyWord, item: number, head: number): { f: Float64Array; K: number; m: number; total: number; one: Float64Array; more: Float64Array; ends: Float64Array } {
    const v = this.voices[l]!, x = v.words[item]!, m = x.length, K = this.slots(l, w, head), S = w.signs.length - head, { slot } = this;
    const ends = new Float64Array(K + 1);
    for (let over = 0; over < TAIL.length && over < S; over++) ends[this.endAt[S - over]!] = TAIL[over]!;
    const [one, more, end] = steps(v, x), f = new Float64Array((m + 1) * (K + 1));
    f[0] = 1;
    for (let j = 0; j <= m; j++) for (let k = j === 0 ? 1 : 0; k <= K; k++) {
      let s = 0;
      if (k > 0) s += f[j * (K + 1) + k - 1]! * slot[(k - 1) * W]!;
      if (k > 0 && j > 0) s += f[(j - 1) * (K + 1) + k - 1]! * slot[(k - 1) * W + x[j - 1]!]! * one[j - 1]!;
      if (k > 0 && j > 0) s += f[(j - 1) * (K + 1) + k]! * more[j - 1]!;
      f[j * (K + 1) + k] = s;
    }
    let total = 0;
    for (let k = 1; k <= K; k++) total += ends[k]! * f[m * (K + 1) + k]!;
    return { f, K, m, total: total * end, one, more, ends };
  }

  /** One way in which the sounds of the told word lie on the signs, from the end on, as `pick` says. `tell`: which sign of the word, kind of place, sound (0 for none). */
  private teach(l: number, w: KeyWord, item: number, tell: (at: number, kind: number, sound: number) => void, pick: (chances: number[]) => number): void {
    const heads = this.heads(w);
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
      tell(this.signAt[k - 1]!, this.kindAt[k - 1]!, way === 1 ? x[j - 1]! : 0);
      if (way === 1) j--;
      k--;
    }
  }

  // --- What has come of it -----------------------------------------------------------------------------------------

  private nothing(): Counts {
    const { rows, signs } = this.b;
    return {
      states: 0, pairs: this.clans.map(() => new Map()), said: Array.from({ length: PARTS }, () => new Float64Array(signs * (this.n + 1))),
      meant: new Float64Array((rows?.labels ?? 0) * this.clans.length), kinds: new Float64Array((rows?.kinds ?? 0) * (rows?.texts.length ?? 0)),
    };
  }

  /** What has been counted. From now on it is counted anew. */
  counted(): Counts {
    const { tally } = this;
    this.tally = this.nothing();
    this.recalled = false;
    return tally;
  }

  /** Puts to it what was counted in another run on the same board. */
  add(c: Counts): void {
    const { tally } = this, plus = (a: Float64Array, b: Float64Array): void => { for (let i = 0; i < a.length; i++) a[i]! += b[i]!; };
    tally.states += c.states;
    c.pairs.forEach((from, g) => { const to = tally.pairs[g]!; for (const [root, n] of from) to.set(root, (to.get(root) ?? 0) + n); });
    tally.said.forEach((x, part) => plus(x, c.said[part]!));
    plus(tally.meant, c.meant);
    plus(tally.kinds, c.kinds);
    this.recalled = false;
  }

  /** All pairs that were met in more than so many of the states, the surest first. */
  pairs(least = 0.02): KeyPair[] {
    const { states, pairs } = this.tally;
    return pairs.flatMap((s, clan) => [...s].flatMap(([root, n]) => (n > least * states ? [{ clan, root, sure: n / states }] : []))).sort((a, b) => b.sure - a.sure || a.clan - b.clan || a.root - b.root);
  }

  /** What words mean, whether somebody has told a word for it or not: per clan the labels that it had in more than so many of the states, the surest first. `as`: per label the one under which it is told. */
  meanings(least = 0.1, as?: ArrayLike<number>): { clan: number; label: number; sure: number }[] {
    const V = this.b.rows?.labels ?? 0, N = Math.max(1, this.tally.states), { meant } = this.tally, by = new Float64Array(V);
    return this.clans.flatMap((_, clan) => {
      const out: { clan: number; label: number; sure: number }[] = [];
      by.fill(0);
      for (let label = 1; label < V; label++) by[as?.[label] ?? label]! += meant[clan * V + label]! / N;
      by.forEach((sure, label) => { if (sure > least) out.push({ clan, label, sure }); });
      return out;
    }).sort((a, b) => b.sure - a.sure || a.clan - b.clan || a.label - b.label);
  }

  /** What stands beside a word and speaks for it that it means this, if every other word is what it was in the mean of all states that counted. */
  because(clan: number, label: number): Voucher[] {
    if (!this.near || this.tally.states === 0) return [];
    if (!this.recalled) [this.recalled] = [true, this.near.recall(this.tally.meant, this.tally.kinds)];
    return this.near.why(clan, label);
  }

  /** What kind of text each text is, the likeliest first. */
  kinds(least = 0.1): { kind: number; sure: number }[][] {
    const { rows } = this.b, { kinds } = this.tally, K = rows?.kinds ?? 0, N = Math.max(1, this.tally.states);
    return (rows?.texts ?? []).map((_, t) => Array.from({ length: K }, (_, kind) => ({ kind, sure: kinds[t * K + kind]! / N })).filter((x) => x.sure > least).sort((a, b) => b.sure - a.sure || a.kind - b.kind));
  }

  /** What a sign says today, the likeliest first. A vowel that the sign leaves open is not said. */
  today(sign: number, most = 3): { form: Form; sure: number }[] {
    const { n } = this, { said, states } = this.tally, { ids } = this.mine, Y = n + 1, N = Math.max(1, states);
    const top = (part: number): [string, number][] => {
      const by = new Map<string, number>();
      for (let c = 0; c < Y; c++) { const s = c > 0 && c < n ? String.fromCharCode(ids[c]!) : ''; by.set(s, (by.get(s) ?? 0) + said[part]![sign * Y + c]! / N); }
      return [...by].sort((a, b) => b[1] - a[1]).slice(0, most);
    };
    const [on, vowel, close] = [top(0), top(1), top(2)], by = new Map<string, number>();
    for (const [a, p] of on) for (const [b, q] of vowel) for (const [c, r] of close) by.set(a + b + c, (by.get(a + b + c) ?? 0) + p * q * r);
    return [...by].map(([form, sure]) => ({ form: form as Form, sure })).sort((a, b) => b.sure - a.sure).slice(0, most);
  }

  /** How a told word lies along the signs of a word of the texts: per sign the sounds that come from it, in the likeliest way as things stand now. */
  along(word: number, list: number, item: number): Form[] {
    const w = this.b.words[word]!, { ids } = this.voices[list]!, out = w.signs.map(() => '');
    if (this.one(list, w, item) > 0) this.teach(list, w, item, (at, _, sound) => { if (sound > 0) out[at] = String.fromCharCode(ids[sound]!) + out[at]!; }, (x) => x.reduce((b, y, i) => (y > x[b]! ? i : b), 0));
    return out as Form[];
  }

  /** Takes it that these pairs hold: what the signs say is then learnt from them alone. */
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
  const v = { n, at, ids, vowel, common, words, step, starts: (words.filter((w) => vowel[w[0]!]).length + 1) / (words.length + 4), open: [openOf(words, vowel, common, false), openOf(words, vowel, common, true)] as const, tree: undefined as unknown as Tree };
  v.tree = treeOf(v);
  return v;
}

/** What follows a consonant in the words of a list: within them, or behind the last consonant. */
function openOf(words: readonly Uint8Array[], vowel: readonly boolean[], common: Float64Array, last: boolean): Open {
  const n = common.length;
  let none = 1, all = 3;
  for (const w of words) {
    let end = w.length - 1;
    while (end >= 0 && vowel[w[end]!]) end--;
    for (let i = last ? Math.max(0, end) : 0; last ? i === end : i < end; i++) if (!vowel[w[i]!]) { all++; if (i + 1 >= w.length || !vowel[w[i + 1]!]) none++; }
  }
  let sum = 0;
  for (let x = 1; x < n; x++) if (vowel[x]) sum += common[x]!;
  const chances = Float64Array.from({ length: n }, (_, x) => (x === 0 ? none / all : vowel[x] ? ((1 - none / all) * common[x]!) / sum : 0));
  return { chances, nats: chances.map((p, x) => dlog((1 - ASTRAY) * p + ASTRAY * (x === 0 ? 0.15 : 0.85 * common[x]!) + 1e-9)) };
}

/** Where hearing, spelling or sorting have gone wrong: any sound of the language, or none. */
const astray = (to: Voice, kind: number, x: number): number => { const none = kind === CLOSE ? 0.9 : 0.15; return ASTRAY * (x === 0 ? none : (1 - none) * to.common[x]!); };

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

/**
 * What a syllable, or the name of a letter, says of its sign: a consonant, the vowel behind it, and a second consonant. A name
 * that begins with a vowel and goes on may be that of a sign for "ir"; more often it is "ru", to which a vowel has grown.
 */
function partsOf(f: Form, v: Voice): Float64Array[] {
  const xs = Array.from(f, (c) => v.at.get(quality(c.charCodeAt(0))) ?? 0).filter((x) => x > 0), out = Array.from({ length: PARTS }, () => new Float64Array(v.n));
  const read = (from: number, share: number): void => {
    let i = from;
    while (i < xs.length && !v.vowel[xs[i]!]) i++;
    let c = i + 1;
    while (c < xs.length && v.vowel[xs[c]!]) c++;
    const on = i > from ? xs[from]! : 0, close = xs[c] ?? 0;
    const grown = on === 0 && close > 0 && xs.slice(c + 1).some((x) => v.vowel[x]) ? share * GROWN : 0;
    if (grown > 0) read(c, grown);
    for (const [part, x] of [on, xs[i] ?? 0, close].entries()) out[part]![x]! += share - grown;
  };
  read(0, 1);
  return out;
}

/**
 * How likely it is that a script leaves its vowels open, by the names of its signs. Where a sign says "ka" and another "ki",
 * their names do too. Letters are called by whatever vowel one says with a consonant, and that is the same one for all.
 */
function lettersBy(given: readonly Given[], v: Voice): number {
  const n = new Map<number, number>();
  let all = 0, usual = 0, sum = 0;
  for (let x = 1; x < v.n; x++) if (v.vowel[x]) sum += v.common[x]!;
  for (const { form } of given) {
    const i = Array.from(form).findIndex((c) => has(c.charCodeAt(0), 'syllabic')), x = i > 0 ? (v.at.get(quality(form.charCodeAt(i))) ?? 0) : 0;
    if (x > 0) [all, usual] = [n.set(x, (n.get(x) ?? 0) + 1) && all + 1, usual + dlog(v.common[x]! / sum)];
  }
  const [x, most] = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [0, 0];
  if (x === 0) return 0.25;
  const same = most * dlog(0.9 + (0.1 * v.common[x]!) / sum) + (all - most) * dlog(0.05) - dlog(n.size + 1);
  return 1 / (1 + 3 * dexp(usual - same));
}

/** What a sound of the rhyme answers to in the words of a list, before anything has been found: as counted over other languages if both are said by the same people, by likeness if not. */
function answers(from: Voice, to: Voice, counted: readonly EchoRow[], kind: number, own: boolean): Float64Array {
  const vowels = PART_OF[kind] === 1, out = new Float64Array(from.n * to.n);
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
