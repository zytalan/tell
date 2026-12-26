/**
 * Pictures of what is counted. In accounts all over the world the clerk draws a cow beside the word for cows, before the
 * figure, and a cow stays a cow when nobody can read the word any more. So the signs that stand beside figures and look like
 * something are the first that can be understood, and the word written beside such a picture is the first whose meaning is known.
 */
import { clamp01, dexp, dlog } from '../kernel/index.ts';
import { COMES_AS, drawn, isCounted } from './common.ts';
import { looksLike, meaningsOf, toolsFor, type Sight } from './eye.ts';
import type { Glyph, Tool } from '../script/types.ts';
import type { Evidence, SignList, Text, TextWord, TypeId } from './types.ts';

export interface PictureSign {
  type: TypeId;
  /** Uses in all, and next to a figure on the side where these texts have their pictures. */
  count: number;
  beside: number;
  sight: Sight;
  /** How sure it is that it is a picture, and not a sign that is read. */
  sure: number;
}

/** So many drawings of a sign are looked at together. */
const LOOKED = 5;

const memory = new WeakMap<Glyph, Map<string, Sight>>();

/** How much a thing is to be expected beside a figure. */
const expected = (thing: string): number => (meansBeside(thing).length > 0 ? 1.5 : 0.1);

/** What a sign type looks like, from its clearest drawings on different pieces. */
export function sightOf(e: Evidence, list: SignList, type: TypeId, nothing = 1, beside = false): Sight {
  const t = list.types[type]!;
  const pieces = new Set<number>();
  const clear: number[] = [];
  for (const id of t.members) {
    const s = e.specimens[id]!;
    if (clear.length >= LOOKED || s.legibility < 0.95 || s.glyph.strokes.length === 0 || pieces.has(s.piece)) continue;
    pieces.add(s.piece);
    clear.push(id);
  }
  const chosen = clear.length > 0 ? clear : [t.best];
  const best = e.specimens[chosen[0]!]!.glyph;
  const known = memory.get(best) ?? memory.set(best, new Map()).get(best)!;
  const key = `${chosen.join()}/${nothing}/${beside}`;
  let s = known.get(key);
  if (!s) {
    const tools = new Set<Tool>(chosen.flatMap((id) => [...toolsFor(e.pieces[e.specimens[id]!.piece]!.support)]));
    known.set(key, (s = looksLike(chosen.map((id) => e.specimens[id]!.glyph), { tools: [...tools], nothing, most: 6, ...(beside ? { expect: expected } : {}) })));
  }
  return s;
}

const picked = new Map<string, readonly string[]>();

/** What a picture beside a figure may mean: only things one can have two of, and what comes in them. */
export function meansBeside(thing: string): readonly string[] {
  let m = picked.get(thing);
  if (!m) picked.set(thing, (m = [...new Set([...meaningsOf(thing), ...(COMES_AS[thing] ?? [])])].filter(isCounted)));
  return m;
}

/** Meanings of a picture beside figures with their chances; what is missing to 1 is nothing one knows. */
export function meaningOfPicture(s: Sight): Map<string, number> {
  const out = new Map<string, number>();
  let all = s.nothing * ORDINARY;
  for (const { thing, sure } of s.things) {
    const means = meansBeside(thing);
    if (means.length === 0) all += 0.5 * sure * ORDINARY;
    for (const m of means) {
      // The thing itself before what is only drawn like it, and what storehouses are full of before what is seldom in one.
      const x = sure * (m === thing ? 2 : 1) * (COMES_AS[thing]?.includes(m) ? 0.5 : 1) * drawn(m);
      out.set(m, (out.get(m) ?? 0) + x);
      all += x;
    }
  }
  for (const [m, x] of out) out.set(m, x / all);
  return out;
}

/** How much is drawn, in the measure of `drawn`, before one would think of it rather than of something that is on no list. */
const ORDINARY = 4;

/**
 * Meanings of all pictures of a script together: two signs that clerks use side by side do not stand for the same thing, so
 * what one of them plainly is, the other is not.
 */
export function meaningsTogether(signs: ReadonlyMap<TypeId, PictureSign>): Map<TypeId, Map<string, number>> {
  const first = new Map([...signs].map(([t, p]) => [t, meaningOfPicture(p.sight)] as const));
  let now = first;
  for (let round = 0; round < 3; round++) {
    const said = new Map<string, number>();
    for (const [t, m] of now) for (const [x, p] of m) said.set(x, (said.get(x) ?? 0) + p * Math.min(1, signs.get(t)!.beside / 6));
    now = new Map([...first].map(([t, m]) => {
      const mine = now.get(t)!, n = Math.min(1, signs.get(t)!.beside / 6);
      const next = new Map([...m].map(([x, p]) => [x, p * (1 - 0.7 * Math.min(1, said.get(x)! - mine.get(x)! * n))] as const));
      const before = [...m.values()].reduce((a, b) => a + b, 0), after = [...next.values()].reduce((a, b) => a + b, 0);
      return [t, new Map([...next].map(([x, p]) => [x, after > 0 ? (p * before) / after : 0] as const))] as const;
    }));
  }
  return now;
}

/** Whether pictures stand before the figure (word, picture, figure) or behind it. */
export type Side = 'before' | 'behind';
const SIDES = ['before', 'behind'] as const;

/**
 * Signs that never stand in a word and always beside the same one, with figures not far away: the picture that a clerk draws
 * for itself behind the word for the thing. Nothing else in writing keeps so to one word: endings are written with their
 * words, and small words go with many. Given are the sign and the side of the word on which it stands. `thing`: how much a
 * sign looks like something that is counted; asked where the word itself is a single sign, for "day" and "the ...th" keep together too.
 */
export function standingApart(texts: readonly Text[], thing: (t: TypeId) => number): { signs: Map<TypeId, { side: 1 | -1; sure: number }>; ends: Set<TypeId> } {
  interface Use { all: number; alone: number; counted: number; beside: [Map<string, number>, Map<string, number>] }
  const uses = new Map<TypeId, Use>(), words = new Map<string, number>();
  const use = (t: TypeId): Use => uses.get(t) ?? uses.set(t, { all: 0, alone: 0, counted: 0, beside: [new Map(), new Map()] }).get(t)!;
  for (const { words: ws } of texts)
    ws.forEach((w, i) => {
      if (w.figure) return;
      for (const t of w.types) if (t >= 0) use(t).all++;
      const key = w.types.join('-');
      words.set(key, (words.get(key) ?? 0) + 1);
      if (w.types.length !== 1 || w.types[0]! < 0) return;
      const u = use(w.types[0]!);
      u.alone++;
      if (ws.slice(Math.max(0, i - 4), i + 5).some((x) => x.figure)) u.counted++;
      [ws[i - 1], ws[i + 1]].forEach((x, side) => {
        if (!x || x.figure || x.types.includes(-1)) return;
        const k = x.types.join('-');
        u.beside[side]!.set(k, (u.beside[side]!.get(k) ?? 0) + 1);
      });
    });
  const out = new Map<TypeId, { side: 1 | -1; sure: number }>();
  for (const [t, u] of uses) {
    if (u.alone < 2 || u.alone < 0.9 * u.all || u.counted < 0.3 * u.alone) continue;
    // Uses beside a word that hardly ever goes without the sign.
    const looks = thing(t) > 0.35;
    const [behind, before] = u.beside.map((m) => [...m].reduce((a, [k, n]) => (n >= 2 && n >= 0.5 * words.get(k)! && (looks || k.includes('-')) ? a + n : a), 0)) as [number, number];
    const best = Math.max(behind, before);
    if (best >= 2 && best >= 0.3 * u.alone) out.set(t, { side: behind >= before ? 1 : -1, sure: clamp01(0.75 + 0.05 * best) });
  }
  // Where two such signs follow a word, the second is the picture and the first the end of the word.
  const between = new Map<TypeId, number>();
  for (const { words: ws } of texts)
    ws.forEach((w, i) => {
      const next = ws[i + 1];
      if (w.figure || w.types.length !== 1 || !next || next.figure || next.types.length !== 1 || i === 0) return;
      const a = out.get(w.types[0]!), b = uses.get(next.types[0]!);
      if (a?.side === 1 && b && b.alone >= 0.9 * b.all && w.types[0] !== next.types[0] && thing(next.types[0]!) > thing(w.types[0]!)) between.set(w.types[0]!, (between.get(w.types[0]!) ?? 0) + 1);
    });
  const ends = new Set([...between].filter(([t, n]) => n >= 2 && n >= 0.4 * uses.get(t)!.alone).map(([t]) => t));
  for (const t of ends) out.delete(t);
  return { signs: out, ends };
}

/** Texts in which such an end stands at its word again. */
const mended = (texts: readonly Text[], ends: ReadonlySet<TypeId>): Text[] =>
  ends.size === 0 ? texts.slice() : texts.map((text) => {
    const words: TextWord[] = [];
    for (const w of text.words) {
      const before = words.at(-1);
      if (before && !before.figure && !before.picture && !w.figure && w.types.length === 1 && ends.has(w.types[0]!)) words[words.length - 1] = { ...before, signs: [...before.signs, ...w.signs], types: [...before.types, ...w.types] };
      else words.push(w);
    }
    return { ...text, words };
  });

/** The texts with these signs as pictures, and the words beside them as what they show. */
function drawnApart(texts: readonly Text[], signs: ReadonlyMap<TypeId, { side: 1 | -1 }>): Text[] {
  if (signs.size === 0) return texts.slice();
  return texts.map((text) => {
    const words = text.words.slice();
    text.words.forEach((w, i) => {
      const s = w.types.length === 1 && !w.figure ? signs.get(w.types[0]!) : undefined;
      if (!s) return;
      words[i] = { ...w, picture: true };
      const x = words[i - s.side];
      if (x && !x.figure && !x.picture) words[i - s.side] = { ...x, shown: w.types[0]! };
    });
    return { ...text, words };
  });
}

/**
 * The sign of a word that lies towards the figure it belongs to. The figure comes next, or a measure stands between, which may
 * have a picture of its own: "rice, a sheaf, measure, a jug, 306".
 */
function neighbour(words: readonly TextWord[], i: number, side: Side): TypeId | undefined {
  const w = words[i]!;
  if (w.figure || w.picture || w.shown !== undefined || w.types.length === 0) return undefined;
  const step = side === 'before' ? 1 : -1;
  const a = words[i + step], b = words[i + 2 * step];
  const near = (f: TextWord | undefined): boolean => f !== undefined && f.figure && Math.abs(f.line - w.line) <= 1;
  if (!near(a) && !(a && !a.figure && near(b))) return undefined;
  const t = side === 'before' ? w.types[w.types.length - 1]! : w.types[0]!;
  return t < 0 ? undefined : t;
}

const restOf = (w: TextWord, side: Side): TypeId[] => (side === 'before' ? w.types.slice(0, -1) : w.types.slice(1));

/** A sign beside figures with the word it is glued to ('' when it stands alone), and all that speaks for its being a picture. */
export interface Candidate {
  type: TypeId;
  rest: string;
  /** Signs of that word. */
  length: number;
  /** Uses together. */
  n: number;
  /** Uses of the sign beside figures among all its uses. */
  rate: number;
  /** Of those how many without a word. */
  alone: number;
  /** How sure the eye is that it is something people count. */
  eye: number;
  /** Whether the rest is found as a word by itself, 0..1; and whether it ends as words end that begin with the sign: "cow-s" beside "ko-wu-s, cow". */
  elsewhere: number;
  echo: number;
  /** Uses of the sign beside figures. */
  k: number;
  /** How much of the company it keeps there looks like this word: a picture stands beside one word and its forms, an ending beside any. */
  kin: number;
  /** How much oftener it stands at this edge of a word beside figures than elsewhere, as a logarithm. */
  lift: number;
  /** Away from figures: how often it begins a word or is one. Pictures used as words do, sounds stand anywhere. */
  head: number;
}

/** How alike two words are, by the signs they have in common in the same order, 0..1. */
export function alike(a: readonly TypeId[], b: readonly TypeId[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    b.forEach((y, j) => next.push(x === y ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!)));
    row = next;
  }
  return (2 * row[b.length]!) / (a.length + b.length);
}

/** From this likeness on two long words are one in two spellings. */
const ONE_WORD = 0.72;

/** How alike two words are if they may be one word in two spellings, else 0. Two short words are easily alike by chance: they must begin alike and differ in the end only. */
export function sameWord(a: readonly TypeId[], b: readonly TypeId[]): number {
  const short = Math.min(a.length, b.length);
  if (short < 4) {
    if (short < 2 || Math.abs(a.length - b.length) > 1) return 0;
    for (let i = 0; i < Math.max(2, short); i++) if (a[i] !== b[i]) return 0;
    return alike(a, b);
  }
  const x = alike(a, b);
  return x >= ONE_WORD ? x : 0;
}

/** On which side of the figures the texts have their pictures. One people counts "two sheep", another "sheep two"; both may use the same script. */
export function sidesOf(texts: readonly Text[], likely: (t: TypeId) => number): Side[] {
  const each = texts.map(({ words }) => {
    const n = { before: 0, behind: 0 };
    words.forEach((_, i) => {
      for (const side of SIDES) {
        const t = neighbour(words, i, side);
        if (t !== undefined) n[side] += likely(t);
      }
    });
    return n;
  });
  const all = each.reduce((a, b) => ({ before: a.before + b.before, behind: a.behind + b.behind }), { before: 1, behind: 0.7 });
  const lean = (2 * all.before) / (all.before + all.behind) - 1;
  return each.map((n) => (n.before - n.behind + lean >= 0 ? 'before' : 'behind'));
}

/** Signs beside figures, with what speaks for and against their being pictures. */
export function candidates(e: Evidence, list: SignList, texts: readonly Text[]): { sides: Side[]; found: Candidate[] } {
  const count = new Map<TypeId, number>(), near = new Map<TypeId, number>();
  const words = new Map<string, number>();
  /** What follows a sign at the beginning of a word. */
  const tails = new Map<TypeId, Set<string>>();
  for (const t of texts)
    t.words.forEach((w, i) => {
      if (w.figure) return;
      for (const x of w.types) if (x >= 0) count.set(x, (count.get(x) ?? 0) + 1);
      if (w.types.includes(-1)) return;
      const key = w.types.join('-');
      words.set(key, (words.get(key) ?? 0) + 1);
      if (w.types.length > 1) (tails.get(w.types[0]!) ?? tails.set(w.types[0]!, new Set()).get(w.types[0]!)!).add(key.slice(key.indexOf('-') + 1));
      const beside = new Set(SIDES.map((side) => neighbour(t.words, i, side)));
      for (const x of beside) if (x !== undefined) near.set(x, (near.get(x) ?? 0) + 1);
    });
  // At first only what stands nowhere else, or is plainly something.
  const eye = new Map<TypeId, number>();
  for (const [t, k] of near) {
    const rate = k / count.get(t)!;
    if (rate > 0.12) eye.set(t, 1 - sightOf(e, list, t, 1, true).nothing);
  }
  const sides = sidesOf(texts, (t) => {
    const rate = near.get(t)! / count.get(t)!;
    const x = eye.get(t);
    return x === undefined ? 0 : Math.max(0, 1.6 * rate - 0.5) + (rate > 0.3 ? 0.5 * x : 0);
  });
  // How often a sign stands at each edge of a word when no figure is near, and how often at the head.
  const edge = new Map<TypeId, number>(), head = new Map<TypeId, number>(), far = new Map<TypeId, number>();
  const add = (m: Map<TypeId, number>, t: TypeId): void => void m.set(t, (m.get(t) ?? 0) + 1);
  let inside = 1, close = 1;
  texts.forEach((t, x) =>
    t.words.forEach((w, i) => {
      if (w.figure || w.types.length === 0) return;
      if (neighbour(t.words, i, sides[x]!) !== undefined) return void close++;
      inside++;
      add(edge, sides[x] === 'before' ? w.types[w.types.length - 1]! : w.types[0]!);
      add(head, w.types[0]!);
      for (const y of w.types) add(far, y);
    }),
  );
  interface Company { k: number; alone: number; rests: Map<string, { types: TypeId[]; n: number }> }
  const company = new Map<TypeId, Company>();
  texts.forEach((t, x) =>
    t.words.forEach((w, i) => {
      const side = sides[x]!;
      const type = neighbour(t.words, i, side);
      if (type === undefined || !eye.has(type) || w.types.includes(-1)) return;
      const all = company.get(type) ?? company.set(type, { k: 0, alone: 0, rests: new Map() }).get(type)!;
      const types = restOf(w, side);
      all.k++;
      if (types.length === 0) all.alone++;
      const r = all.rests.get(types.join('-')) ?? all.rests.set(types.join('-'), { types, n: 0 }).get(types.join('-'))!;
      r.n++;
    }),
  );
  const found: Candidate[] = [];
  for (const [type, all] of company)
    for (const [rest, { types, n }] of all.rests) {
      const own = words.get(rest) ?? 0;
      let echo = 0;
      for (let m = 1; m <= Math.min(3, types.length - 1); m++) if (tails.get(type)?.has(types.slice(-m).join('-'))) echo = m;
      let same = 0, other = 0;
      for (const r of all.rests.values()) {
        if (r.types.length === 0) continue;
        const l = alike(types, r.types);
        if (l >= 0.5) same += r.n;
        else other += r.n;
      }
      found.push({
        type, rest, length: types.length, n, rate: all.k / count.get(type)!, alone: all.alone / all.k, k: all.k, eye: eye.get(type)!,
        elsewhere: types.length === 0 ? 0 : own / (own + n), echo, kin: same / (same + other + 1),
        lift: dlog(((all.k + 0.5) / close) / (((edge.get(type) ?? 0) + 0.5) / inside)),
        head: ((head.get(type) ?? 0) + 0.5) / ((far.get(type) ?? 0) + 1),
      });
    }
  return { sides, found };
}

/**
 * How sure it is that a sign glued to a word beside a figure is a picture and not its last sound. The weights were fitted on the
 * accounts of three worlds (docs/notes/desk.md); left out in turn, each world was judged well by the other two.
 */
export function pictured(c: Candidate): number {
  const long = c.length > 1 ? 1 : 0;
  const x = -6.25 + 4.4 * c.rate + 0.5 * c.eye - 0.73 * c.elsewhere + 1.41 * Math.min(1, c.k / 10) + 0.79 * c.head
    + (long ? (1.82 * Math.min(6, c.length)) / 6 + 0.37 * Math.max(-3, Math.min(5, c.lift)) + 2.9 * c.kin : 1.14 + (c.rate > 0.85 ? 0.73 : 0));
  // A word sign with its last sound behind it looks just like a word of one sign with its picture.
  return 1 / (1 + dexp(-Math.max(-30, Math.min(30, long || c.rate > 0.85 ? x : x - 1.5))));
}

/** The signs that are pictures, and the texts with the pictures standing for themselves, no longer part of the word beside them. */
export function setApart(e: Evidence, list: SignList, all: readonly Text[]): { signs: Map<TypeId, PictureSign>; apart: Text[] } {
  const thing = (t: TypeId): number => Math.max(0, ...meaningOfPicture(sightOf(e, list, t, 1, true)).values());
  const { ends } = standingApart(all, thing);
  const whole = mended(all, ends);
  const { signs: alone } = standingApart(whole, thing);
  const texts = drawnApart(whole, alone);
  const { sides, found } = candidates(e, list, texts);
  const sure = new Map(found.filter((c) => c.length > 0).map((c) => [`${c.type}/${c.rest}`, pictured(c)]));
  // A sign alone before a figure is what it is beside words; without any, what stands nowhere else is a picture.
  for (const c of found) {
    if (c.length > 0) continue;
    const with_ = found.filter((d) => d.type === c.type && d.length > 0).map((d) => sure.get(`${d.type}/${d.rest}`)!);
    sure.set(`${c.type}/`, Math.max(c.rate > 0.5 ? c.rate * 0.9 : 0, ...with_));
  }
  const signs = new Map<TypeId, PictureSign>();
  for (const [t, { sure }] of alone) {
    const n = texts.reduce((a, x) => a + x.words.filter((w) => w.picture && w.types[0] === t).length, 0);
    signs.set(t, { type: t, count: n, beside: n, sight: sightOf(e, list, t, 0.3, true), sure });
  }
  for (const c of found) {
    const p = sure.get(`${c.type}/${c.rest}`)!;
    if (p <= 0.5) continue;
    const old = signs.get(c.type);
    if (old) [old.beside, old.sure] = [old.beside + c.n, Math.max(old.sure, p)];
    // Now that it is known to be a picture, the question is only of what.
    else signs.set(c.type, { type: c.type, count: Math.round(c.k / c.rate), beside: c.n, sight: sightOf(e, list, c.type, 0.3, true), sure: p });
  }
  const apart = texts.map((text, x) => {
    const side = sides[x]!;
    const words = text.words.flatMap((w, i): TextWord[] => {
      const t = neighbour(text.words, i, side);
      if (t === undefined || (sure.get(`${t}/${restOf(w, side).join('-')}`) ?? 0) <= 0.5) return [w];
      const at = side === 'before' ? w.types.length - 1 : 0;
      const picture: TextWord = { signs: [w.signs[at]!], types: [t], line: w.line, figure: false, picture: true };
      if (w.types.length === 1) return [picture];
      const word: TextWord = { ...w, signs: w.signs.filter((_, k) => k !== at), types: restOf(w, side), shown: t };
      return side === 'before' ? [word, picture] : [picture, word];
    });
    return { ...text, words };
  });
  return { signs, apart };
}

/** A word that stands beside pictures. */
export interface Shown {
  key: string;
  /** Pictures beside it, the commonest first, and how often. */
  beside: { type: TypeId; n: number }[];
  /** What it means, with chances; what is missing to 1 is nothing one knows. */
  means: Map<string, number>;
  /** The same for each picture by itself. */
  each: { n: number; means: ReadonlyMap<string, number> }[];
}

/**
 * One thing drawn in several ways, by clerks with a reed and clerks with a brush: what all the drawings may be, it is. Each
 * drawing is held against what storehouses are full of, so that this is not counted twice.
 */
export function agreed(each: readonly { n: number; means: ReadonlyMap<string, number> }[]): Map<string, number> {
  if (each.length === 1) return new Map(each[0]!.means);
  const all = new Set(each.flatMap((x) => [...x.means.keys()]));
  const most = Math.max(...each.map((x) => x.n));
  const left = (m: ReadonlyMap<string, number>): number => Math.max(0.02, 1 - [...m.values()].reduce((a, b) => a + b, 0));
  // Of a drawing met once beside a word that has another one thirty times not much is held.
  const say = (f: (m: ReadonlyMap<string, number>) => number): number => each.reduce((a, x) => a + 0.8 * Math.min(1, (3 * x.n) / most) * dlog(f(x.means)), 0);
  const lead = say((m) => left(m) / 4);
  const score = new Map([...all].map((x) => [x, dlog(drawn(x)) + say((m) => ((m.get(x) ?? 0) + 0.004) / drawn(x))] as const));
  const top = Math.max(dlog(4) + lead, ...score.values());
  const sum = dexp(dlog(4) + lead - top) + [...score.values()].reduce((a, x) => a + dexp(x - top), 0);
  return new Map([...score].map(([x, v]) => [x, dexp(v - top) / sum] as const));
}

/**
 * How sure it is that a word says what is drawn beside it, when the drawing alone says so with `p`. Half of that is lost where the
 * sign may be no picture at all, and most of it where it stands beside many different words: the sign of a measure goes
 * with barley and flour and the names of those who get it, and is none of them. The weights were fitted on the desks of seven worlds
 * (docs/notes/desk.md).
 */
export function saysIt(p: number, sure: number, words: number): number {
  const x = Math.min(0.97, Math.max(0.005, p));
  return 1 / (1 + dexp(4.9 - 0.83 * dlog(x / (1 - x)) - 4.35 * sure + 1.94 * Math.max(0, dlog(words / 4))));
}

/** What is measured by the vessel it comes in. */
const COMES_IN = new Map<string, readonly string[]>([['jar', ['oil', 'beer', 'wine', 'honey']], ['sack', ['flour', 'salt', 'grain']], ['basket', ['fish', 'date', 'fig', 'onion']], ['jug', ['oil', 'wine', 'honey']]]);

/** Words written beside pictures, and what they mean by them. `sight`: what a sign looks like, for signs that stand in the place of the word itself, as the head of a cow does for a cow. */
export function wordsShown(texts: readonly Text[], pictures: ReadonlyMap<TypeId, PictureSign>, sight?: (t: TypeId) => Sight): Map<string, Shown> {
  const by = new Map<string, Map<TypeId, number>>(), uses = new Map<string, number>();
  for (const { words } of texts)
    for (const w of words) {
      if (w.figure || w.picture || w.types.includes(-1)) continue;
      const key = w.types.join('-');
      uses.set(key, (uses.get(key) ?? 0) + 1);
      if (w.shown === undefined) continue;
      const m = by.get(key) ?? by.set(key, new Map()).get(key)!;
      m.set(w.shown, (m.get(w.shown) ?? 0) + 1);
    }
  const out = new Map<string, Shown>();
  // Signs that stand for the thing themselves are pictures too, and are not the thing that another picture is.
  const own = new Map([...(sight ? standingFor(texts) : [])].flatMap(([type, n]) => (pictures.has(type) ? [] : [[type, { type, count: n, beside: n, sight: sight!(type), sure: 0.7 }] as const])));
  const meant = meaningsTogether(new Map([...pictures, ...own]));
  const main = new Map<TypeId, { key: string; n: number }>();
  // Beside how many different words each picture stands, a word in two spellings being one.
  const words = new Map<TypeId, TypeId[][]>();
  for (const [key, m] of by) {
    const types = key.split('-').map(Number);
    for (const [t, n] of m) {
      if (n > (main.get(t)?.n ?? 0)) main.set(t, { key, n });
      const met = words.get(t) ?? words.set(t, []).get(t)!;
      if (!met.some((x) => sameWord(x, types) > 0)) met.push(types);
    }
  }
  for (const [key, m] of by) {
    const beside = [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([type, n]) => ({ type, n }));
    const all = beside.reduce((a, b) => a + b.n, 0);
    // A word that mostly goes without a picture has only been standing where another one should be. Once may be a slip; the same picture twice is no accident.
    const trust = Math.min(1, (1.6 * all) / uses.get(key)!) * (all === 1 ? 0.8 : 0.95);
    const each = beside.map(({ type, n }) => {
      // The word beside which it mostly stands is what it shows. Before a jar that has its word may also stand what is in it.
      const other = main.get(type)!;
      const means = new Map<string, number>();
      for (const [c, x] of meant.get(type) ?? []) {
        const inside = other.key === key || other.n < 3 * n || other.n < 6 ? [] : COMES_IN.get(c) ?? [];
        means.set(c, (means.get(c) ?? 0) + trust * x * (inside.length > 0 ? 0.25 : 1));
        const sum = inside.reduce((a, y) => a + drawn(y), 0);
        for (const y of inside) means.set(y, (means.get(y) ?? 0) + (0.65 * trust * x * drawn(y)) / sum);
      }
      const p = Math.max(0, ...means.values());
      const rightly = p > 0 ? saysIt(p, pictures.get(type)!.sure, words.get(type)!.length) / p : 1;
      return { n, means: new Map([...means].map(([c, x]) => [c, x * rightly])) };
    });
    out.set(key, { key, beside, means: agreed(each), each });
  }
  for (const [t, { beside: n }] of own) {
    const means = meant.get(t)!;
    if (![...means.values()].some((x) => x > 0.35)) continue;
    const mine = new Map([...means].map(([m, x]) => [m, 0.85 * x]));
    out.set(String(t), { key: String(t), beside: [{ type: t, n }], means: mine, each: [{ n, means: mine }] });
  }
  return out;
}

/** Signs that are words of their own in accounts, with the number of such uses. */
function standingFor(texts: readonly Text[]): Map<TypeId, number> {
  const uses = new Map<TypeId, [all: number, alone: number, counted: number]>();
  for (const { words } of texts)
    words.forEach((w, i) => {
      if (w.figure || w.picture) return;
      for (const t of w.types) if (t >= 0) {
        const u = uses.get(t) ?? uses.set(t, [0, 0, 0]).get(t)!;
        u[0]++;
        if (w.types.length > 1) continue;
        u[1]++;
        if (words.slice(i + 1, i + 5).some((x) => x.figure) || words[i - 1]?.figure) u[2]++;
      }
    });
  return new Map([...uses].filter(([, [all, alone, counted]]) => alone >= 2 && alone >= 0.8 * all && counted >= 0.6 * alone).map(([t, u]) => [t, u[1]]));
}
