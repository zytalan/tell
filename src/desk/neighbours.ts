/**
 * What the words of the texts may mean by what stands beside them. At every moment each word may be several things, with the
 * chance of each, whether somebody has told a word for them or not; and each text is of some kind, a receipt, a letter, a
 * hymn. A word is expected to mean what goes with its neighbours, with all that they may be, and what is talked about in the
 * texts in which it stands (`company.ts`).
 *
 * That is how one talks oneself into things. Five rules are against it.
 *  - What stands behind a word is one of the words that there are, and the chances of all of them sum to one. So a neighbour
 *    of which nothing is known says nothing, and a meaning that goes with everything gains nothing by it.
 *  - What a neighbour has only from the word that is asked for is not told back to it.
 *  - A word that is written with one sign may be several words. So no neighbour rules out anything for good.
 *  - What stands together again and again is a phrase, and says little more than what is met there twice.
 *  - The hundredth neighbour says little more than the tenth, for what is amiss with one is amiss with the next.
 */
import { dexp, dlog } from '../kernel/index.ts';

/** The texts as rows of words, and what is known of the company that meanings keep. */
export interface Rows {
  /** Per text its words in their order, by number, and -1 where a figure stands or something that cannot be read. */
  texts: readonly Int32Array[];
  /** So many things a word may mean, whether somebody has told a word for them or not. The first (0) stands for all that nothing is known of. */
  labels: number;
  /** Per word and label (`word * labels + label`) the chance of it before one looks at the neighbours. */
  usual: Float64Array;
  /** Per word the chance that it is the same word wherever it is written so. */
  same: Float64Array;
  /** Per distance, from the next word on: how much oftener b stands behind a than chance would have it (`a * labels + b`), and the same from the other side (`b * labels + a`). */
  behind: readonly Float32Array[];
  before: readonly Float32Array[];
  /** So many kinds of texts there are. How much oftener each label is met in texts of a kind than anywhere (`kind * labels + label`); and per text and kind ln of the chance that it is one of these, by what can be seen without reading. */
  kinds: number;
  said: Float32Array;
  first: Float64Array;
}

/** How much of what a neighbour says counts, in quarters, by how far off it stands; and what it says more when it is met there again. */
const BESIDE = [3, 2, 1] as const;
const AGAIN = 0.5;
/** How much of what the kind of text says counts. */
const KIND = 0.4;
/** So many words are looked at before the sums over all words are made anew. */
const STALE = 100;
/** So many of the things that a word may mean are told to its neighbours, if they are not less likely than this. */
const TOP = 6;
const HARDLY = 0.03;
/** What is less sure than this is not named when somebody asks for reasons. */
const KNOWN = 0.4;
/** What so many neighbours have said is worth half of what they would say if archives were all alike. */
const ENOUGH = 8;

/** Another word that stands beside a word, and where it does. */
interface Link {
  word: number;
  /** The chance that both are what they mostly are. */
  same: number;
  /** In which tables one looks what it says, two per distance, for what stands before and behind; and with how many quarters that counts. */
  at: { table: number; quarters: number }[];
  /** All of them together. */
  weight: number;
}

/** Something that speaks for a meaning: words beside the word that are all taken for the same, or the kind of its texts. */
export interface Voucher {
  /** ln of how much more it says for this meaning than for all others that the word may have. */
  nats: number;
  /** What the neighbours are taken for, how surely, how far behind them the word stands (before them: below 0), and how often. */
  beside?: { label: number; sure: number; far: number; times: number };
  /** The kind of texts, how many of the texts of the word are taken for that, and how many there are. */
  texts?: { kind: number; some: number; all: number };
}

export class Neighbours {
  /** What each word may be at the moment: some labels and their chances, and the chance of all others together. */
  private readonly may: Int32Array;
  private readonly by: Float64Array;
  private readonly other: Float64Array;
  /** Per text the chances of its kinds. */
  readonly kind: Float64Array;
  /** Of the word that was asked for last: the chance of each label, and that over what it is before one looks at the neighbours. */
  readonly likely: Float64Array;
  readonly lift: Float64Array;
  private readonly rows: Rows;
  private readonly links: Link[][];
  private readonly tables: readonly Float32Array[];
  /** The words of each text, each once, and the texts of each word. */
  private readonly within: readonly Int32Array[];
  private readonly textsOf: number[][];
  /** Per distance: how much is said by what stands behind each word, and by what stands before it; and the sum of all. */
  private readonly out: Float64Array[];
  private readonly into: Float64Array[];
  private readonly all: number[];
  /** Per distance the chance that a word at the other end is the same everywhere; and the chances that occur among words, with the number of its own per word. */
  private readonly mean: number[];
  private readonly grades: number[];
  private readonly grade: Uint8Array;
  /** Per distance and label how much oftener than by chance any word of the desk stands behind it (as ln, per grade), and it behind any word; per kind and label how much oftener it is met there than on the whole desk. */
  private readonly open: Float64Array[][];
  private readonly met: Float64Array[];
  private readonly there: Float64Array;
  /** Per distance the pairs of labels that say something: `a * labels + b`, and how much more than others they are met. */
  private readonly telling: { at: Int32Array; more: Float32Array }[];
  /** Words of which one knows the same beforehand have the same number; and per number one of them. */
  private readonly alike: Int32Array;
  private readonly sample: number[];
  private stale = 0;
  private readonly tolls = new Map<string, Float64Array>();
  private readonly heard: Float64Array;

  constructor(rows: Rows) {
    this.rows = rows;
    const { texts, labels: V, same, kinds } = rows, G = same.length, D = BESIDE.length;
    this.may = new Int32Array(G * TOP);
    this.by = new Float64Array(G * TOP);
    this.other = new Float64Array(G);
    this.kind = new Float64Array(texts.length * kinds);
    this.likely = new Float64Array(V);
    this.lift = new Float64Array(V);
    this.heard = new Float64Array(V);
    this.tables = rows.behind.flatMap((x, d) => [x, rows.before[d]!]);
    this.within = texts.map((t) => Int32Array.from(new Set(t.filter((g) => g >= 0))));
    this.textsOf = Array.from({ length: G }, () => []);
    this.within.forEach((t, i) => { for (const g of t) this.textsOf[g]!.push(i); });
    [this.out, this.into] = [0, 0].map(() => BESIDE.map(() => new Float64Array(G))) as [Float64Array[], Float64Array[]];
    this.links = Array.from({ length: G }, () => []);
    const pairs = new Map<number, number>();
    for (const t of texts) t.forEach((g, i) => {
      if (g >= 0) for (let d = 0; d < D; d++) { const h = t[i + d + 1] ?? -1, key = (g * G + h) * D + d; if (h >= 0 && h !== g) pairs.set(key, (pairs.get(key) ?? 0) + 1); }
    });
    for (const [key, n] of pairs) {
      const d = key % D, h = ((key - d) / D) % G, g = ((key - d) / D - h) / G, quarters = Math.max(1, Math.round(BESIDE[d]! * (1 + AGAIN * dlog(n)))), both = same[g]! * same[h]!;
      const link = (of: number, word: number): Link => { const l = this.links[of]!; let x = l.find((y) => y.word === word); if (!x) l.push((x = { word, same: both, at: [], weight: 0 })); x.weight += quarters / 4; return x; };
      link(h, g).at.push({ table: 2 * d, quarters });
      link(g, h).at.push({ table: 2 * d + 1, quarters });
      this.out[d]![g]! += quarters / 4;
      this.into[d]![h]! += quarters / 4;
    }
    this.all = this.into.map((x) => Math.max(1e-9, x.reduce((n, y) => n + y, 0)));
    this.mean = this.into.map((x, d) => x.reduce((n, y, g) => n + y * same[g]!, 0) / this.all[d]!);
    this.grades = [...new Set(same)];
    this.grade = Uint8Array.from(same, (x) => this.grades.indexOf(x));
    this.open = BESIDE.map(() => this.grades.map(() => new Float64Array(V)));
    this.met = BESIDE.map(() => new Float64Array(V));
    this.there = new Float64Array(kinds * V);
    this.telling = rows.behind.map((x) => {
      const at = Int32Array.from(x.keys()).filter((i) => x[i] !== 1);
      return { at, more: Float32Array.from(at, (i) => x[i]! - 1) };
    });
    [this.alike, this.sample] = alikeOf(rows.usual, V);
  }

  /** From nothing: every word means what it may mean by itself, and every text is what it looks like. */
  begin(): void {
    const { labels: V, usual, kinds, first } = this.rows;
    for (let g = 0; g < this.other.length; g++) this.take(g, usual.subarray(g * V, g * V + V));
    for (let t = 0; t < this.within.length; t++) this.kind.set(chancesOf(first.slice(t * kinds, t * kinds + kinds)), t * kinds);
    this.stale = 0;
  }

  /** From now on a word may be this, by these chances, until it is looked at again. */
  take(g: number, chances: Float64Array): void {
    const { may, by } = this, at = g * TOP, last = at + TOP - 1;
    let sum = 0;
    for (let i = at; i <= last; i++) [may[i], by[i]] = [0, 0];
    for (let a = 0; a < chances.length; a++) {
      const p = chances[a]!;
      sum += p;
      if (p <= by[last]!) continue;
      let i = last;
      for (; i > at && by[i - 1]! < p; i--) [may[i], by[i]] = [may[i - 1]!, by[i - 1]!];
      [may[i], by[i]] = [a, p];
    }
    let told = 0;
    for (let i = at; i <= last; i++) { by[i]! /= sum; if (by[i]! < HARDLY) by[i] = 0; told += by[i]!; }
    this.other[g] = Math.max(0, 1 - told);
  }

  /** The label that a word most likely has at the moment, and its chance. */
  best(g: number): [label: number, sure: number] {
    return [this.may[g * TOP]!, this.by[g * TOP]!];
  }

  /** What a word may mean, as the others are read at the moment: into `likely` and `lift`. */
  expect(g: number): void {
    if (this.stale-- <= 0) this.count();
    const { labels: V, usual, same, kinds } = this.rows, { likely, lift, there, kind } = this, at = g * V, own = same[g]!;
    likely.fill(1);
    let n = 0, spoken = 0;
    for (const link of this.links[g]!) {
      if (this.other[link.word]! > 0.97 || !this.hear(g, link)) continue;
      const { heard } = this;
      for (let a = 0; a < V; a++) likely[a]! *= heard[a]!;
      spoken += (1 - this.other[link.word]!) * link.weight;
      if (++n % 8 === 0) even(likely);
    }
    const about = new Float64Array(kinds);
    for (const t of this.textsOf[g]!) for (let k = 0; k < kinds; k++) about[k]! += kind[t * kinds + k]!;
    for (let k = 0; k < kinds; k++) {
      if (about[k]! < 0.1) continue;
      const from = k * V, quarters = Math.round(4 * KIND * (about[k]! <= 1 ? about[k]! : 1 + AGAIN * dlog(about[k]!)));
      if (quarters > 0) for (let a = 0; a < V; a++) likely[a]! *= raised(1 - own + own * there[from + a]!, quarters);
    }
    even(likely);
    const toll = this.tollOf(g), much = ENOUGH / (ENOUGH + spoken);
    for (let a = 0; a < V; a++) likely[a] = (usual[at + a]! + 1e-9) * (much > 0.9 ? likely[a]! * toll[a]! : dexp(much * dlog(likely[a]! * toll[a]! + 1e-300)));
    even(likely);
    for (let a = 0; a < V; a++) lift[a] = likely[a]! / (usual[at + a]! + 1e-9);
  }

  /** Every word and every text is taken for what it was in the mean of many states, of which these are the sums. */
  recall(words: Float64Array, texts: Float64Array): void {
    const { labels: V, kinds } = this.rows;
    for (let g = 0; g < this.other.length; g++) this.take(g, words.subarray(g * V, g * V + V));
    for (let t = 0; t < this.within.length; t++) { this.kind.set(texts.subarray(t * kinds, t * kinds + kinds), t * kinds); even(this.kind.subarray(t * kinds, t * kinds + kinds)); }
    this.stale = 0;
  }

  /** What speaks for it that a word means this, as the others are read at the moment, the strongest first. */
  why(g: number, label: number): Voucher[] {
    if (this.stale <= 0) this.count();
    const { texts, labels: V, usual, kinds, same } = this.rows, { heard, there, kind } = this, at = g * V, by = new Map<string, Voucher>();
    const against = (x: (a: number) => number): number => { let mean = 0; for (let a = 0; a < V; a++) mean += usual[at + a]! * x(a); return dlog(x(label) / mean); };
    for (const link of this.links[g]!) {
      const [is, sure] = this.best(link.word);
      if (is === 0 || sure < KNOWN || !this.hear(g, link)) continue;
      // Where it mostly stands from here, and how often.
      const places = new Map<number, number>();
      for (const t of this.textsOf[g]!) texts[t]!.forEach((x, i) => { if (x === g) for (let d = 1; d <= BESIDE.length; d++) for (const far of [d, -d]) if (texts[t]![i - far] === link.word) places.set(far, (places.get(far) ?? 0) + 1); });
      const [far, times] = [...places].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]) || b[0] - a[0])[0]!, nats = against((a) => heard[a]!);
      const had = by.get(`${is} ${far}`);
      if (had) [had.nats, had.beside!.sure, had.beside!.times] = [had.nats + nats, Math.max(had.beside!.sure, sure), had.beside!.times + times];
      else by.set(`${is} ${far}`, { nats, beside: { label: is, sure, far, times } });
    }
    const own = this.textsOf[g]!, out = [...by.values()];
    for (let k = 0; k < kinds; k++) {
      let some = 0;
      for (const t of own) some += kind[t * kinds + k]!;
      if (some >= KNOWN) out.push({ nats: KIND * Math.min(1, some) * against((a) => 1 - same[g]! + same[g]! * there[k * V + a]!), texts: { kind: k, some: Math.round(some), all: own.length } });
    }
    return out.sort((a, b) => b.nats - a.nats);
  }

  /** What a neighbour says of a word, into `heard`. What it has from this word itself is taken off before it speaks: two that know nothing do not make each other sure. */
  private hear(g: number, { word, same: both, at }: Link): boolean {
    const { labels: V } = this.rows, { may, by, other, tables, heard } = this, else_ = 1 - both;
    let sum = other[word]!, any = false;
    heard.fill(sum);
    for (let i = word * TOP, end = i + TOP; i < end && by[i]! > 0; i++) {
      const l = may[i]! * V;
      let back = other[g]!;
      for (let j = g * TOP, last = j + TOP; j < last && by[j]! > 0; j++) {
        let x = by[j]!;
        for (const { table, quarters } of at) x *= raised(else_ + both * tables[table]![l + may[j]!]!, quarters);
        back += x;
      }
      const p = by[i]! / Math.max(0.02, back);
      sum += p;
      any = true;
      if (at.length === 1 && at[0]!.quarters === 4) { const says = tables[at[0]!.table]!, x = p * else_, y = p * both; for (let a = 0; a < V; a++) heard[a]! += x + y * says[l + a]!; continue; }
      const [{ table, quarters }, second, third] = at as [Link['at'][number], Link['at'][number]?, Link['at'][number]?], one = tables[table]!;
      if (!second) for (let a = 0; a < V; a++) heard[a]! += p * raised(else_ + both * one[l + a]!, quarters);
      else {
        const two = tables[second.table]!, three = third && tables[third.table]!;
        for (let a = 0; a < V; a++) heard[a]! += p * raised(else_ + both * one[l + a]!, quarters) * raised(else_ + both * two[l + a]!, second.quarters) * (three ? raised(else_ + both * three[l + a]!, third!.quarters) : 1);
      }
    }
    if (any) for (let a = 0; a < V; a++) heard[a]! /= sum;
    return any;
  }

  /** Any word stands behind this one as often as it stands behind what this one is taken for; that has to be paid for. */
  private tollOf(g: number): Float64Array {
    const V = this.rows.labels, own = this.rows.same[g]!, out = this.out.map((x) => x[g]!), into = this.into.map((x) => x[g]!), key = `${this.grade[g]} ${out.join(' ')} ${into.join(' ')}`;
    const had = this.tolls.get(key);
    if (had) return had;
    const toll = new Float64Array(V);
    for (let d = 0; d < BESIDE.length; d++) {
      const open = this.open[d]![this.grade[g]!]!, met = this.met[d]!;
      for (let a = 0; a < V; a++) toll[a]! += into[d]! * own * (1 - met[a]!) - out[d]! * open[a]!;
    }
    for (let a = 0; a < V; a++) toll[a] = dexp(toll[a]!);
    this.tolls.set(key, toll);
    return toll;
  }

  /** What kind of text each text is, by the words that are in it as they are read at the moment. */
  sort(count?: Float64Array): void {
    const { labels: V, kinds, first, same } = this.rows, { there, may, by, other } = this;
    this.within.forEach((words, t) => {
      const nats = first.slice(t * kinds, t * kinds + kinds);
      for (const g of words) {
        if (other[g]! > 0.97) continue;
        for (let k = 0; k < kinds; k++) {
          let x = other[g]!;
          for (let i = g * TOP, end = i + TOP; i < end && by[i]! > 0; i++) x += by[i]! * there[k * V + may[i]!]!;
          nats[k]! += KIND * dlog(1 - same[g]! + same[g]! * x);
        }
      }
      this.kind.set(chancesOf(nats), t * kinds);
    });
    if (count) for (let i = 0; i < count.length; i++) count[i]! += this.kind[i]!;
  }

  /** What is met behind each label, and before it, if it stands anywhere on the desk as that is read at the moment; and what the texts are about. */
  private count(): void {
    const { labels: V, same, kinds, said, usual } = this.rows, { may, by, other, there, kind, alike, sample } = this;
    this.stale = STALE;
    this.tolls.clear();
    for (let d = 0; d < BESIDE.length; d++) {
      const { at, more } = this.telling[d]!, met = this.met[d]!, all = this.all[d]!, from = new Float64Array(V), to = new Float64Array(V);
      const restFrom = new Float64Array(sample.length), restTo = new Float64Array(sample.length);
      for (let g = 0; g < other.length; g++) {
        const out = this.out[d]![g]! * same[g]!, into = this.into[d]![g]!, rest = other[g]!;
        for (let i = g * TOP, end = i + TOP; i < end && by[i]! > 0; i++) [from[may[i]!]! += out * by[i]!, to[may[i]!]! += into * by[i]!];
        restFrom[alike[g]!]! += out * rest;
        restTo[alike[g]!]! += into * rest;
      }
      // What nothing is known of is what such words usually are.
      sample.forEach((g, k) => { const x = restFrom[k]!, y = restTo[k]!; for (let a = 0, u = g * V; a < V; a++) [from[a]! += x * usual[u + a]!, to[a]! += y * usual[u + a]!]; });
      const any = new Float64Array(V).fill(to.reduce((n, x) => n + x, 0) / all);
      for (let i = 0; i < at.length; i++) { const a = Math.floor(at[i]! / V); any[a]! += (to[at[i]! - a * V]! / all) * more[i]!; }
      // Where words are not always the same, what is said of them counts less.
      const share = from.map((x, a) => x / any[a]! / all);
      met.fill(share.reduce((n, x) => n + x, 0) + 1 - from.reduce((n, x) => n + x, 0) / all);
      for (let i = 0; i < at.length; i++) { const a = Math.floor(at[i]! / V); met[at[i]! - a * V]! += share[a]! * more[i]!; }
      this.grades.forEach((x, i) => { const open = this.open[d]![i]!, both = x * this.mean[d]!; for (let a = 0; a < V; a++) open[a] = dlog(1 - both + both * any[a]!); });
    }
    const texts = new Float64Array(kinds), here = new Float64Array(V);
    let all = 0;
    this.within.forEach((words, t) => { for (let k = 0; k < kinds; k++) texts[k]! += words.length * kind[t * kinds + k]!; all += words.length; });
    for (let k = 0; k < kinds; k++) if (texts[k]! > 0) for (let a = 0; a < V; a++) here[a]! += (texts[k]! / all) * said[k * V + a]!;
    for (let k = 0; k < kinds; k++) for (let a = 0; a < V; a++) there[k * V + a] = said[k * V + a]! / here[a]!;
  }
}

/** Rows of a table that are the same: per row the number of its like, and per number the first of them. */
function alikeOf(table: Float64Array, V: number): [Int32Array, number[]] {
  const by = new Map<number, number[]>(), first: number[] = [];
  return [Int32Array.from({ length: table.length / V }, (_, g) => {
    const row = table.subarray(g * V, g * V + V), key = row.reduce((n, x, a) => n + x * (a % 97), 0), seen = by.get(key) ?? by.set(key, []).get(key)!;
    const had = seen.find((k) => row.every((x, a) => x === table[first[k]! * V + a]));
    return had ?? (seen.push(first.length), first.push(g) - 1);
  }), first];
}

/** Odds to the power of so many quarters. */
function raised(x: number, quarters: number): number {
  let out = 1;
  for (let q = quarters >> 2; q > 0; q--) out *= x;
  if ((quarters & 3) === 0) return out;
  const half = Math.sqrt(x);
  return quarters & 2 ? (quarters & 1 ? out * half * Math.sqrt(half) : out * half) : out * Math.sqrt(half);
}

/** Chances that sum to 1. */
function even(x: Float64Array): void {
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i]!;
  for (let i = 0; i < x.length; i++) x[i]! /= sum;
}

/** The chances behind these, which are ln of them. */
function chancesOf(nats: Float64Array): Float64Array {
  let top = -Infinity;
  for (const x of nats) if (x > top) top = x;
  for (let i = 0; i < nats.length; i++) nats[i] = dexp(nats[i]! - top);
  even(nats);
  return nats;
}
