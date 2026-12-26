/**
 * Rows: what pupils had to know by heart. Whoever learns to write writes all the signs down in the order of the school, each
 * once, and does it again on the next sherd. Nothing else that is written looks like that: in a letter of thirty signs a
 * third of them stands twice.
 *
 * Whether a stretch of a text is a row is weighed against its being ordinary writing. Ordinary writing takes the common signs
 * again and again; a row takes each of those that are left, common or rare. What several pupils wrote is then laid together:
 * a sign stands only once in the row, so two pieces that have two signs in common lie beside each other in one way only.
 * Children make slips (a sign left out, two swapped, one twice, begun again), and most of them do not make the same.
 */
import { dlog, dpow } from '../kernel/index.ts';
import { describe, distance, type Look } from '../script/compare.ts';
import type { Glyph } from '../script/types.ts';
import { likeness } from './like.ts';
import type { Evidence, PieceId, Row, SpecimenId, Text, TypeId } from './types.ts';

/** A row with what else came out of laying the texts beside each other. */
export interface FullRow extends Row {
  /** Two types that stand in one place of the row in different texts: one sign in two hands. The first of the two stands in `signs`. */
  same: [TypeId, TypeId][];
  /** Per place in `signs`, how many texts have that sign there. */
  met: number[];
  /** Per place, how often a pupil begins a line there who has written other signs of the row before it, and how often he writes it behind the one before it. */
  lined?: [begins: number, goesOn: number][];
}

interface Sign {
  id: SpecimenId;
  type: TypeId;
  line: number;
  /** Signs that are lost before this one, as far as one can count them. */
  gap: number;
  /** It begins a line. */
  head: boolean;
  /** Between this one and the one before it lies an edge where the piece may be broken. */
  edge: boolean;
}

/** Signs that follow each other, none of them twice. */
interface Run {
  text: number;
  signs: Sign[];
  slips: number;
  /** It begins where the text begins. */
  first: boolean;
}

/** From here on, in nats, a stretch is taken for a row by itself. */
const ROW = 8;
/** How much sooner a row takes a common sign than a rare one, as a power of their use: hardly. */
const EVEN = 0.35;
/** What it costs that a pupil begins again, and a slip. */
const AGAIN = 3;
const SLIP = 3;
/** What it says against a row, and for one, that a sign met before is followed by another one than then, or by the same. */
const ASTRAY = 2.5;
const HOME = 0.8;
/** From here on, in nats, a text whose signs stand apart is a row of its own accord; the others are asked whether they go with one. */
const APART = 3.3;
/** The same for joining a row that is there. */
const JOINS = 5;

/** The signs of a text in reading order, without figures and pictures. */
export function signsOf(e: Evidence, t: Text): Sign[] {
  const { upright } = e.pieces[t.piece]!.blocks[t.block]!;
  const lines: { ids: SpecimenId[]; types: TypeId[]; line: number }[] = [];
  for (const w of t.words) {
    if (w.figure || w.picture) continue;
    if (lines.at(-1)?.line !== w.line) lines.push({ ids: [], types: [], line: w.line });
    lines.at(-1)!.ids.push(...w.signs);
    lines.at(-1)!.types.push(...w.types);
  }
  // Where the lines begin and end, on a scale that runs with the reading.
  const span = lines.map(({ ids }) => {
    const [a, b] = [e.specimens[ids[0]!]!.box, e.specimens[ids.at(-1)!]!.box];
    return upright ? [a.y0, b.y1] : a.x0 <= b.x0 ? [a.x0, b.x1] : [-a.x1, -b.x0];
  });
  const from = Math.min(...span.map((x) => x[0]!)), to = Math.max(...span.map((x) => x[1]!));
  const out: Sign[] = [];
  let gap = 0, broken = false;
  lines.forEach(({ ids, types, line }, k) => {
    // A line that begins far in, or whose first sign is damaged, may have lost what stood before it.
    let edge = broken || span[k]![0]! > from + 1.1 || e.specimens[ids[0]!]!.legibility < 0.9;
    types.forEach((type, i) => {
      if (type < 0) return void gap++;
      out.push({ id: ids[i]!, type, line, gap, head: i === 0, edge: i === 0 && edge && k > 0 });
      gap = 0;
    });
    broken = span[k]![1]! < to - 1.6 || e.specimens[ids.at(-1)!]!.legibility < 0.9;
    edge = false;
  });
  return out;
}

/** Cuts signs where one stands that was there before. A sign written twice by a slip does not cut: what comes behind it goes on with the row. */
function runs(signs: readonly Sign[], text: number): Run[] {
  const out: Run[] = [];
  let cur: Run = { text, signs: [], slips: 0, first: true };
  let at = new Map<TypeId, number>();
  signs.forEach((s, i) => {
    const k = at.get(s.type);
    if (k !== undefined) {
      const next = signs[i + 1];
      const doubled = signs[i - 1]!.type === s.type;
      if (next && !at.has(next.type) && (doubled || (cur.signs.length >= 8 && cur.slips < 1 + cur.signs.length / 15))) return void cur.slips++;
      out.push(cur);
      cur = { text, signs: [], slips: 0, first: false };
      at = new Map();
      // One that is written twice before the row begins again belongs to what is over.
      if (doubled && next && next.type !== s.type) return;
    }
    at.set(s.type, cur.signs.length);
    cur.signs.push(s);
  });
  if (cur.signs.length > 0) out.push(cur);
  return out;
}

/**
 * What the signs of a text that stand in it twice say of its being a row, in nats. Whoever begins the row again goes on as he did
 * the first time. In words set out sign by sign, which children write as well, a sign is followed now by this one and now by that.
 */
function homing(signs: readonly Sign[]): number {
  const after = new Map<TypeId, Set<TypeId>>();
  let sum = 0;
  signs.forEach(({ type }, i) => {
    const next = signs[i + 1];
    if (!next || next.gap > 0 || next.type === type) return;
    const had = after.get(type);
    if (had) sum += had.has(next.type) ? HOME : -ASTRAY;
    (had ?? after.set(type, new Set()).get(type)!).add(next.type);
  });
  return sum;
}

// ---------------------------------------------------------------------------------------------------------------
// One sign in the hands of several children
// ---------------------------------------------------------------------------------------------------------------

/** Signs that stand apart one by one, as nobody writes words: what a child does that learns them. */
function apart(t: Text): boolean {
  const words = t.words.filter((w) => !w.figure && !w.picture);
  return words.length >= 5 && words.filter((w) => w.types.length === 1).length >= 0.75 * words.length;
}

/** The texts that say something: without rows of signs, whose signs stand side by side and are no words. */
export function withoutRows(texts: readonly Text[], rows: readonly Row[]): Text[] {
  const inRow = new Set(rows.flatMap((r) => r.from.map((f) => `${f.piece}/${f.block}`)));
  return texts.filter((t) => !inRow.has(`${t.piece}/${t.block}`) && !apart(t));
}

const looks = new WeakMap<Glyph, Look>();
const lookOf = (g: Glyph): Look => looks.get(g) ?? (looks.set(g, describe(g)), looks.get(g)!);

/** From here on, in nats, two pieces are taken for pieces of one row by the look of what stands at the same places. */
const SAME_ROW = 7;

/**
 * The sorting takes the crooked signs of a child for signs that nobody else writes. But children write the row, and where two
 * pieces have the same row, it is the place that says which sign is meant, and the eye only has to agree. The pieces are
 * laid beside each other so, one after the other; types that come to stand at one place are one. By the type that stands for others.
 */
function oneSign(e: Evidence, all: readonly (readonly Run[])[], may: readonly boolean[], uses: ReadonlyMap<TypeId, number>): Map<TypeId, TypeId> {
  const left = all.flatMap((rs, i) => (may[i] ? rs.filter((r) => r.signs.length >= 3) : [])).sort((a, b) => b.signs.length - a.signs.length);
  const out = new Map<TypeId, TypeId>();
  interface Place { types: Map<TypeId, Look> }
  const look = (s: Sign): Look => lookOf(e.specimens[s.id]!.glyph);
  const fits = (p: Place, s: Sign): number => {
    if (p.types.has(s.type)) return 5;
    let near = 0.7;
    const mine = look(s);
    for (const l of p.types.values()) near = Math.min(near, distance(l, mine, near));
    return Math.max(-1.8, Math.min(5, likeness(near)));
  };
  /**
   * The best way of laying a run along the places. Either may begin before the other and end after it, but where both have
   * something it has to lie side by side.
   */
  const lay = (row: readonly Place[], run: readonly Sign[]): { nats: number; at: number[] } => {
    const W = run.length + 1, H = row.length + 1, GAP = -1.6;
    const g = new Float64Array(H * W), from = new Uint8Array(H * W), fit = new Float64Array(H * W);
    let best = -Infinity, end = 0;
    for (let i = 1; i < H; i++) for (let j = 1; j < W; j++) {
      const x = i * W + j;
      fit[x] = fits(row[i - 1]!, run[j - 1]!);
      const a = g[x - W - 1]! + fit[x]!, b = g[x - W]! + GAP, c = g[x - 1]! + GAP;
      g[x] = Math.max(a, b, c);
      from[x] = g[x] === a ? 1 : g[x] === b ? 2 : 3;
      if ((i === H - 1 || j === W - 1) && g[x]! > best) [best, end] = [g[x]!, x];
    }
    const at: number[] = new Array(run.length).fill(-1);
    const seen: { j: number; i: number; fit: number }[] = [];
    for (let x = end; x % W > 0 && x >= W;) {
      const j = x % W, way = from[x]!;
      if (way === 1) [seen.push({ j: j - 1, i: (x - j) / W - 1, fit: fit[x]! }), x -= W + 1];
      else x -= way === 2 ? W : 1;
    }
    // What does not look alike may still be one, crooked as it is, if its neighbours are beyond doubt.
    for (const { j, i, fit: f } of seen) if (f > 0 || seen.some((y) => y.fit > 1.5 && Math.abs(y.j - j) <= 2 && y.j - j === y.i - i)) at[j] = i;
    return { nats: best, at };
  };
  while (left.length > 0) {
    const row: Place[] = left.shift()!.signs.map((s) => ({ types: new Map([[s.type, look(s)]]) }));
    for (;;) {
      let top: { k: number; at: number[]; nats: number } | undefined;
      left.forEach((r, k) => {
        const { nats, at } = lay(row, r.signs);
        if (nats < SAME_ROW || (top && nats <= top.nats)) return;
        // What the same signs would bring if they ran the other way is no more than chance.
        const plain = nats - lay(row, [...r.signs].reverse()).nats;
        if (plain >= SAME_ROW && (!top || plain > top.nats)) top = { k, at, nats: plain };
      });
      if (!top) break;
      const [r] = left.splice(top.k, 1);
      const { at } = top;
      // What the row does not have yet comes in behind the sign before it.
      let shift = 0;
      r!.signs.forEach((s, j) => {
        if (at[j]! >= 0) return void row[at[j]! + shift]!.types.set(s.type, look(s));
        const before = at.slice(0, j).reverse().find((x) => x >= 0), after = at.slice(j + 1).find((x) => x >= 0);
        if (before === undefined && after === undefined) return;
        const place = before !== undefined ? before + 1 + shift : after! + shift;
        row.splice(place, 0, { types: new Map([[s.type, look(s)]]) });
        // Signs that follow keep their order.
        for (let q = 0; q < at.length; q++) if (at[q]! >= 0 && at[q]! + shift >= place) at[q]!++;
        at[j] = place - shift;
      });
    }
    for (const { types } of row) {
      const [first, ...others] = [...types.keys()].sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0) || a - b);
      // Two signs that stand at places of their own elsewhere in the row are two.
      for (const t of others) if (!out.has(t) && !out.has(first!) && first !== t && row.filter((p) => p.types.has(t)).length === 1) out.set(t, first!);
    }
  }
  return out;
}

/** The order that the runs put into it agree on. */
class Order {
  signs: TypeId[] = [];
  readonly runs: Run[] = [];
  private readonly n = new Map<TypeId, number>();
  /** How often one sign stands somewhere before the other, and how often directly before it. */
  private readonly before = new Map<number, number>();
  private readonly next = new Map<number, number>();

  private key(a: TypeId, b: TypeId): number {
    return a * 65536 + b;
  }
  private count(m: Map<number, number>, a: TypeId, b: TypeId): number {
    return m.get(this.key(a, b)) ?? 0;
  }
  met(t: TypeId): number {
    return this.n.get(t) ?? 0;
  }

  /** The signs of a run that stand in this order already, in the order of both: the longest chain of them. */
  chain(r: Run): { known: number; places: number[] } {
    const pos = new Map(this.signs.map((t, i) => [t, i]));
    const at = r.signs.flatMap((s, i) => (pos.has(s.type) ? [{ i, p: pos.get(s.type)! }] : []));
    const length: number[] = [], from: number[] = [];
    let end = -1;
    at.forEach((x, k) => {
      [length[k], from[k]] = [1, -1];
      for (let j = 0; j < k; j++) if (at[j]!.p < x.p && length[j]! + 1 > length[k]!) [length[k], from[k]] = [length[j]! + 1, j];
      if (end < 0 || length[k]! > length[end]!) end = k;
    });
    const places: number[] = [];
    for (let k = end; k >= 0; k = from[k]!) places.push(at[k]!.i);
    return { known: at.length, places: places.reverse() };
  }

  add(r: Run, places: readonly number[]): void {
    this.runs.push(r);
    const fixed = new Set(places);
    const pos = new Set(this.signs);
    // What is new goes behind the last sign that both have, or before the first.
    let last: TypeId | undefined;
    const first = places.length > 0 ? r.signs[places[0]!]!.type : undefined;
    r.signs.forEach((s, i) => {
      if (fixed.has(i)) return void (last = s.type);
      if (pos.has(s.type)) return;
      const at = last !== undefined ? this.signs.indexOf(last) + 1 : first !== undefined ? this.signs.indexOf(first) : this.signs.length;
      this.signs.splice(at, 0, s.type);
      pos.add(s.type);
      last = s.type;
    });
    const add = (m: Map<number, number>, a: TypeId, b: TypeId): void => void m.set(this.key(a, b), (m.get(this.key(a, b)) ?? 0) + 1);
    r.signs.forEach((s, i) => {
      this.n.set(s.type, this.met(s.type) + 1);
      for (let j = 0; j < i; j++) add(this.before, r.signs[j]!.type, s.type);
      if (i > 0 && s.gap === 0) add(this.next, r.signs[i - 1]!.type, s.type);
    });
  }

  /** Puts each sign where most of the runs want it. */
  settle(): void {
    for (let sweep = 0; sweep < 6; sweep++) {
      let moved = false;
      for (const t of [...this.signs]) {
        const was = this.signs.indexOf(t);
        const rest = this.signs.filter((x) => x !== t);
        // Behind so many of the others: what is won and lost by each place, from the front.
        let sum = rest.reduce((a, u) => a + this.count(this.before, t, u) - this.count(this.before, u, t), 0);
        let best = -Infinity, place = was;
        for (let p = 0; p <= rest.length; p++) {
          if (p > 0) sum += 2 * (this.count(this.before, rest[p - 1]!, t) - this.count(this.before, t, rest[p - 1]!));
          const beside = (p > 0 ? this.count(this.next, rest[p - 1]!, t) : 0) + (p < rest.length ? this.count(this.next, t, rest[p]!) : 0);
          const x = sum + 0.5 * beside - (p === was ? 0 : 0.01 + 0.0001 * Math.abs(p - was));
          if (x > best) [best, place] = [x, p];
        }
        if (place === was) continue;
        rest.splice(place, 0, t);
        this.signs = rest;
        moved = true;
      }
      if (!moved) break;
    }
  }

  /** Signs that never stand together and have the same neighbours are one sign in two hands. */
  twins(): [TypeId, TypeId][] {
    const out: [TypeId, TypeId][] = [];
    for (let i = 0; i + 1 < this.signs.length; i++) {
      const [a, b] = [this.signs[i]!, this.signs[i + 1]!];
      if (this.count(this.before, a, b) + this.count(this.before, b, a) > 0) continue;
      const alike = (at: number, way: 1 | -1): boolean => {
        const u = this.signs[at];
        if (u === undefined) return false;
        return way > 0 ? this.count(this.next, a, u) > 0 && this.count(this.next, b, u) > 0 : this.count(this.next, u, a) > 0 && this.count(this.next, u, b) > 0;
      };
      if (!alike(i - 1, -1) && !alike(i + 2, 1)) continue;
      const [more, less] = this.met(b) > this.met(a) ? [b, a] : [a, b];
      out.push([more, less]);
      this.signs.splice(this.signs.indexOf(less), 1);
    }
    return out;
  }

  /** Whether this order holds two signs of a run and most of what they say of each other fits. */
  takes(r: Run): number[] | undefined {
    const { known, places } = this.chain(r);
    return places.length >= 2 && places.length >= 0.6 * known ? places : undefined;
  }
}

/**
 * The runs of one text that together speak most strongly for a row, and how strongly, in nats. `worth` says it of one run,
 * after those before it.
 */
function stretch(all: readonly Run[], worth: (r: Run, before: Order) => number): { runs: Run[]; nats: number } {
  let best = { from: 0, to: 0, nats: 0 };
  for (let from = 0; from < all.length; from++) {
    const order = new Order();
    let sum = from > 0 ? -AGAIN : 0;
    for (let i = from; i < all.length && sum > -2 * ROW; i++) {
      const r = all[i]!;
      sum += worth(r, order) - SLIP * r.slips - (i > from ? AGAIN : 0);
      if (sum > best.nats) best = { from, to: i + 1, nats: sum };
      order.add(r, order.chain(r).places);
    }
  }
  return { runs: all.slice(best.from, best.to), nats: best.nats };
}

/**
 * The rows of a script, put together from all its texts: first the longest, or the one with which most texts begin; then
 * stretches of which the texts do not say where they belong. None, if nobody has written one down. `texts` are all texts of
 * the script, `script` is its number. Takes some milliseconds.
 */
export function rowsOf(e: Evidence, texts: readonly Text[], script: number): FullRow[] {
  const met = new Map<TypeId, number>();
  const plain = texts.map((t) => signsOf(e, t));
  for (const signs of plain) for (const s of signs) met.set(s.type, (met.get(s.type) ?? 0) + 1);
  // Signs that stand apart are a row, or words that a child sets out sign by sign. In words signs come again before long, and go on otherwise.
  const loose = texts.map((t) => apart(t));
  let running = 0, pairs = 0;
  const common = new Map<TypeId, number>();
  plain.forEach((signs, i) => { if (!loose[i]) for (const s of signs) [common.set(s.type, (common.get(s.type) ?? 0) + 1), running++]; });
  for (const n of common.values()) pairs += dpow(n / Math.max(1, running), 2);
  const meet = running > 200 ? Math.min(0.05, Math.max(0.015, pairs)) : 0.025;
  const says = plain.map((signs, i) => {
    if (!loose[i]) return -Infinity;
    const n = Math.max(0, ...runs(signs, i).map((r) => r.signs.length));
    return homing(signs) + (meet * n * (n - 1)) / 2;
  });
  // Children's hands first: what stands at one place is one sign.
  const one = oneSign(e, plain.map((x, i) => runs(x, i)), says.map((x, i) => x >= APART || (loose[i]! && homing(plain[i]!) > -ASTRAY)), met);
  const all = plain.map((x, i) => runs(one.size === 0 ? x : x.map((s) => (one.has(s.type) ? { ...s, type: one.get(s.type)! } : s)), i));
  const uses = new Map<TypeId, number>();
  let sum = 0;
  for (const r of all.flat()) for (const s of r.signs) [uses.set(s.type, (uses.get(s.type) ?? 0) + 1), sum++];
  const kinds = uses.size;
  if (kinds < 10) return [];
  // How rare a sign is in the other texts. One that stands in no other says nothing.
  const own = all.map((rs) => {
    const m = new Map<TypeId, number>();
    let n = 0;
    for (const r of rs) for (const s of r.signs) [m.set(s.type, (m.get(s.type) ?? 0) + 1), n++];
    return { m, n };
  });
  const elsewhere = (r: Run, k: number): number => uses.get(r.signs[k]!.type)! - own[r.text]!.m.get(r.signs[k]!.type)!;
  const rare = (r: Run, k: number): number => -dlog((elsewhere(r, k) + 0.5) / (sum - own[r.text]!.n + 0.5 * kinds));
  // A row takes one of those that are left, the common ones hardly sooner than the others.
  const pull = (n: number): number => dpow(n + 0.5, EVEN);
  let force = 0;
  for (const n of uses.values()) force += pull(n);
  const left = new Map<Run, number[]>();
  for (const r of all.flat()) {
    let f = force;
    left.set(r, r.signs.map((s) => { const x = f; f = Math.max(1, f - pull(uses.get(s.type)!)); return x; }));
  }
  // Whoever begins again writes the same signs in the same order. That says nothing by itself, since other lines are written over
  // and over too; but in ordinary writing most of what comes again comes in another order.
  const alone = (r: Run, before: Order): number => {
    const chain = new Set(before.chain(r).places);
    return r.signs.reduce((n, s, k) => {
      if (chain.has(k)) return n;
      if (before.met(s.type) > 0) return n - SLIP;
      return elsewhere(r, k) === 0 ? n : n + rare(r, k) + dlog(pull(uses.get(s.type)!) / left.get(r)![k]!);
    }, 0);
  };

  // Texts that are rows by themselves. Then those that go the same way as what is known of the row, down to small sherds.
  const orders: Order[] = [];
  const taken = new Set<number>();
  const put = (rs: readonly Run[], least: number): void => {
    for (const r of [...rs].sort((a, b) => b.signs.length - a.signs.length)) {
      if (r.signs.length < 2) continue;
      const into = orders.map((o) => ({ o, places: o.takes(r) })).filter((x) => x.places).sort((a, b) => b.places!.length - a.places!.length);
      if (into.length === 0) {
        if (r.signs.length < least) continue;
        const o = new Order();
        o.add(r, []);
        orders.push(o);
        continue;
      }
      const { o, places } = into[0]!;
      o.add(r, places!);
      o.settle();
      // A run that fits two orders joins them.
      for (const { o: other } of into.slice(1)) {
        for (const x of other.runs.sort((a, b) => b.signs.length - a.signs.length)) o.add(x, o.takes(x) ?? []);
        orders.splice(orders.indexOf(other), 1);
        o.settle();
      }
    }
  };
  const longest = (rs: readonly Run[]): number => Math.max(0, ...rs.map((r) => r.signs.length));
  const seeds = all.map((rs, i) => {
    if (loose[i]) return { i, runs: rs.filter((r) => r.signs.length >= 3), sure: says[i]! >= APART };
    const s = stretch(rs, alone);
    return { i, runs: s.runs, sure: s.nats + Math.min(0, homing(plain[i]!)) >= ROW };
  }).filter((x) => x.sure);
  for (const s of seeds.sort((a, b) => longest(b.runs) - longest(a.runs) || a.i - b.i)) {
    taken.add(s.i);
    // One line of four signs, over and over, is the first line of the row.
    put(s.runs, loose[s.i] ? 3 : 5);
  }
  for (let round = 0; round < 3 && orders.length > 0; round++) {
    let more = 0;
    all.forEach((rs, i) => {
      if (taken.has(i) || (loose[i] && homing(plain[i]!) <= -2 * ASTRAY)) return;
      const { runs: mine, nats } = stretch(rs, (r) => Math.max(...orders.map((o) => {
        const { places } = o.chain(r);
        const at = new Map(o.signs.map((t, k) => [t, k]));
        const opens = r.first && r.signs[0]!.gap === 0 && r.signs[0]!.type === o.signs[0];
        if (places.length < 2) return -4;
        // What stands apart and goes on where the known part of the row ends, or begins before it, is only more of it.
        const strange = r.signs.filter((s, k) => !places.includes(k) && (!loose[i] || at.has(s.type) || (k > places[0]! && k < places.at(-1)!)));
        // The first sign may be any, if it is not the one with which the row begins; each further one that comes where the row has it is no surprise there.
        let n = -SLIP * strange.length + (opens ? Math.min(3, rare(r, 0)) : 0);
        for (let k = 1; k < places.length; k++) {
          const step = at.get(r.signs[places[k]!]!.type)! - at.get(r.signs[places[k - 1]!]!.type)!;
          n += step === 1 ? rare(r, places[k]!) - 0.15 : step === 2 ? 0 : -SLIP;
        }
        return n;
      })));
      if ((loose[i] ? nats + Math.min(APART, says[i]!) : nats) < (loose[i] ? JOINS : ROW) + dlog(Math.max(1, rs.length))) return;
      taken.add(i);
      put(loose[i] ? rs.filter((r) => r.signs.length >= 2) : mine, 5);
      more++;
    });
    if (more === 0) break;
  }

  const rows = orders.map((o) => {
    const r = written(o, texts, script);
    const has = new Set([...r.signs, ...r.same.flat()]);
    return { ...r, same: [...r.same, ...[...one].flatMap(([t, first]): [TypeId, TypeId][] => (has.has(first) ? [[r.same.find(([, b]) => b === first)?.[0] ?? first, t]] : []))] };
  });
  // Pupils begin at the beginning: where most of the texts set in, there the row does.
  const weight = (r: FullRow): number => r.signs.length + 6 * r.from.filter((f) => f.at <= 1).length;
  return rows.sort((a, b) => weight(b) - weight(a));
}

/** An order as a row: with gaps where signs are lost and nobody else has them, and with the lines on which the texts agree. */
function written(o: Order, texts: readonly Text[], script: number): FullRow {
  const same = o.twins();
  const as = new Map(same.map(([a, b]) => [b, a]));
  const pos = new Map(o.signs.map((t, i) => [t, i]));
  const place = (t: TypeId): number | undefined => pos.get(as.get(t) ?? t);
  // For each place: how often the sign before it is seen directly before it, how many are lost between them, and how often a line begins there.
  const sure = new Int32Array(o.signs.length), heads = new Int32Array(o.signs.length), inside = new Int32Array(o.signs.length), turns = new Int32Array(o.signs.length);
  const lost: number[][] = o.signs.map(() => []);
  for (const r of o.runs) r.signs.forEach((s, i) => {
    const p = place(s.type)!;
    if (s.head) heads[p]!++;
    else inside[p]!++;
    if (s.head && i > 0) turns[p]!++;
    const q = i > 0 ? place(r.signs[i - 1]!.type)! : -2;
    if (q !== p - 1) return;
    if (s.gap > 0) lost[p]!.push(s.gap);
    else if (s.edge) lost[p]!.push(1);
    else sure[p]!++;
  });
  const signs: TypeId[] = [], met: number[] = [], breaks: number[] = [], lined: [number, number][] = [];
  const shift = o.signs.map((t, p) => {
    // Somebody has the two side by side, or nothing is known to be missing.
    const gap = p > 0 && sure[p] === 0 && lost[p]!.length > 0 ? lost[p]!.sort((a, b) => a - b)[lost[p]!.length >> 1]! : 0;
    for (let k = 0; k < gap; k++) [signs.push(-1), met.push(0), lined.push([0, 0])];
    if (heads[p]! >= 1 && heads[p]! > 1.5 * inside[p]!) breaks.push(signs.length);
    signs.push(t);
    met.push(o.met(t));
    lined.push([turns[p]!, inside[p]!]);
    return signs.length - 1;
  });
  const from = new Map<number, number>();
  for (const r of o.runs) {
    const at = shift[place(r.signs[0]!.type)!]!;
    from.set(r.text, Math.min(from.get(r.text) ?? Infinity, at));
  }
  return { script, signs, breaks, from: [...from].sort((a, b) => a[0] - b[0]).map(([t, at]) => ({ piece: texts[t]!.piece, block: texts[t]!.block, at })), same, met, lined };
}

// ---------------------------------------------------------------------------------------------------------------
// What is odd about a text
// ---------------------------------------------------------------------------------------------------------------

/** Something about a text that is not so in others, in plain words. What it means is for the reader to find. */
export interface Oddity {
  what: string;
  /** The other texts it speaks of. */
  with?: { piece: PieceId; block: number }[];
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (n: number): string => COUNT[n] ?? String(n);
const times = (n: number): string => (n === 2 ? 'twice' : `${inWords(n)} times`);

/** Length of the longest chain of signs that both have in the same order. */
function shared(a: readonly TypeId[], b: readonly TypeId[]): number {
  let row = new Int32Array(b.length + 1);
  for (const x of a) {
    const next = new Int32Array(b.length + 1);
    for (let y = 1; y <= b.length; y++) next[y] = x === b[y - 1] ? row[y - 1]! + 1 : Math.max(row[y]!, next[y - 1]!);
    row = next;
  }
  return row[b.length]!;
}

/** What is odd about a text beside the others of its script. `figures`: what the signs of figures are worth, as far as somebody knows. */
export function odd(text: Text, others: readonly Text[] = [], figures?: ReadonlyMap<TypeId, number>): Oddity[] {
  const out: Oddity[] = [];
  const read = (t: Text): TypeId[] => t.words.flatMap((w) => (w.figure || w.picture ? [] : w.types.filter((x) => x >= 0)));
  const mine = read(text);
  const rest = others.filter((t) => t.piece !== text.piece || t.block !== text.block);

  // How often two signs of an ordinary text are the same one.
  const uses = new Map<TypeId, number>();
  let all = 0;
  for (const t of rest) for (const x of read(t)) [uses.set(x, (uses.get(x) ?? 0) + 1), all++];
  const meet = all > 200 ? [...uses.values()].reduce((n, x) => n + (x / all) * (x / all), 0) : 0.025;
  const twice = mine.length - new Set(mine).size;
  const expected = ((mine.length * (mine.length - 1)) / 2) * meet;
  if (expected > 2.5) {
    if (twice === 0) out.push({ what: 'No sign stands twice in this text.' });
    else if (twice === 1 && expected > 5) out.push({ what: 'Only one sign stands twice in this text.' });
    else if (twice <= mine.length / 12) out.push({ what: 'Hardly a sign stands twice in this text.' });
  }

  // Line by line.
  const lines = new Map<number, Text['words']>();
  for (const w of text.words) (lines.get(w.line) ?? lines.set(w.line, []).get(w.line)!).push(w);
  const rows = [...lines.values()].filter((l) => l.length > 0);
  const spelled = rows.map((l) => l.flatMap((w) => (w.figure || w.picture ? [] : w.types)));
  let most = 0;
  for (const a of spelled) if (a.length >= 4) most = Math.max(most, spelled.filter((b) => Math.abs(a.length - b.length) <= 1 && shared(a, b) >= Math.max(3, a.length - 1)).length);
  if (most >= 2) out.push({ what: most === rows.length ? `It is one line, ${times(most)} over.` : `One line stands here ${times(most)}.` });

  const kinds = rows.map((l) => ({ words: l.filter((w) => !w.figure && !w.picture).length, figures: l.filter((w) => w.figure), pictures: l.filter((w) => w.picture).length }));
  const nearly = (f: (k: (typeof kinds)[number]) => boolean): boolean => kinds.length >= 4 && kinds.filter(f).length >= 0.8 * kinds.length;
  if (nearly((k) => k.words === 1 && k.figures.length === 1)) {
    const what = nearly((k) => k.pictures === 1) ? 'one word, one picture and one figure' : 'one word and one figure';
    const values = kinds.flatMap((k) => (k.figures.length === 1 ? [k.figures[0]!.types.reduce<number | undefined>((n, t) => (n === undefined ? n : (figures?.get(t) ?? (figures ? NaN : 1)) + n), 0)] : []));
    // Without knowing the figures one still sees that each has a stroke more than the last.
    const known = values.filter((x): x is number => x !== undefined && !Number.isNaN(x));
    const up = known.length >= 4 && known.every((x, i) => i === 0 || x > known[i - 1]!);
    out.push({ what: `Each line has ${what}${up ? ', and the figures go up' : ''}.` });
  } else if (nearly((k) => k.words === 1 && k.figures.length === 0 && k.pictures === 1)) out.push({ what: 'Each line has one word and one picture.' });
  else if (twice > 0 && mine.length <= 7 * rows.length && nearly((k) => k.words === 1 && k.figures.length === 0 && k.pictures === 0)) out.push({ what: 'Each line is a single word.' });
  const heads = new Map<TypeId, number>();
  for (const l of spelled) if (l.length > 1 && l[0]! >= 0) heads.set(l[0]!, (heads.get(l[0]!) ?? 0) + 1);
  const head = Math.max(0, ...heads.values());
  if (most < 2 && spelled.length >= 4 && head >= 4 && head >= 0.8 * spelled.length) out.push({ what: head === spelled.length ? 'Every line begins with the same sign.' : 'Nearly every line begins with the same sign.' });

  // The same signs in the same order.
  if (mine.length >= 6) {
    const have = new Set(mine);
    const like = rest.filter((t) => {
      const theirs = read(t);
      const short = Math.min(mine.length, theirs.length);
      if (short < 6 || theirs.filter((x) => have.has(x)).length < 0.75 * Math.min(theirs.length, short)) return false;
      return shared(mine, theirs) >= 0.75 * short;
    });
    if (like.length > 0) out.push({ what: `${like.length === 1 ? 'These two texts have' : `This text and ${inWords(like.length)} others have`} the same signs in the same order.`, with: like.map((t) => ({ piece: t.piece, block: t.block })) });
  }
  return out;
}
