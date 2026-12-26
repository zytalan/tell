/**
 * The signs in the order in which pupils learnt them, and what can be laid along them: a rhyme, line by line, or the row of another
 * script. Which signs follow each other the pieces say (`rowsOf` in `src/desk/rows.ts`); where a beat lies only the hand says.
 */
import { alikeSounds } from '../../../desk/follow.ts';
import { signsOf, type FullRow } from '../../../desk/rows.ts';
import type { Evidence, Notebook, PieceId, Text, TypeId } from '../../../desk/types.ts';
import { Rng } from '../../../kernel/index.ts';
import { bare } from '../../../tongue/phon/index.ts';
import { SEG_MASK, SEGMENTS } from '../../../tongue/phon/segments.ts';
import type { Form } from '../../../tongue/types.ts';

// ---------------------------------------------------------------------------------------------------------------
// The row
// ---------------------------------------------------------------------------------------------------------------

/** What one piece has of the row. */
export interface Witness {
  piece: PieceId;
  block: number;
  /** Places of its signs, in the order in which they stand on it. */
  places: number[];
}

/** The rows of a script one after the other, as one course of places: first the long one, then stretches that may belong anywhere. */
export interface Course {
  /** -1 where a sign is lost. */
  signs: readonly TypeId[];
  /** Places where a line begins, the first of them 0. */
  lines: readonly number[];
  /** Places where a stretch begins, the first of them 0. */
  stretches: readonly number[];
  /** Other signs of the list that stand at the same place on other pieces. */
  also: ReadonlyMap<number, readonly TypeId[]>;
  /** On how many pieces the sign at this place stands directly before that at the next. */
  joints: readonly number[];
  witnesses: readonly Witness[];
}

/** Nobody can say of fewer signs that they are a row. */
const LEAST = 5;

export function courseOf(e: Evidence, texts: readonly Text[], rows: readonly FullRow[]): Course | undefined {
  const all = rows.filter((r) => r.signs.filter((t) => t >= 0).length >= LEAST);
  if (all.length === 0) return undefined;
  const signs: TypeId[] = [];
  const lines: number[] = [];
  const stretches: number[] = [];
  const also = new Map<number, TypeId[]>();
  const by = new Map<string, Witness>();
  const joints: number[] = [];
  for (const r of all) {
    const from = signs.length;
    stretches.push(from);
    lines.push(from, ...r.breaks.filter((b) => b > 0 && b < r.signs.length).map((b) => from + b));
    signs.push(...r.signs);
    joints.push(...r.signs.map(() => 0));
    const at = new Map<TypeId, number>();
    r.signs.forEach((t, i) => t >= 0 && at.set(t, from + i));
    // The first of two is not always the one that stands in the row: a third may stand for both.
    for (let more = true; more; ) {
      more = false;
      for (const [a, b] of r.same)
        for (const [x, y] of [[a, b], [b, a]] as const)
          if (at.has(x) && !at.has(y)) {
            const p = at.get(x)!;
            at.set(y, p);
            (also.get(p) ?? also.set(p, []).get(p)!).push(y);
            more = true;
          }
    }
    for (const f of r.from) {
      const t = texts.find((x) => x.piece === f.piece && x.block === f.block);
      if (!t) continue;
      const w = by.get(`${f.piece}/${f.block}`) ?? { piece: f.piece, block: f.block, places: [] };
      by.set(`${f.piece}/${f.block}`, w);
      let last = -2;
      for (const s of signsOf(e, t)) {
        const p = at.get(s.type);
        if (p === undefined) {
          last = -2;
          continue;
        }
        if (last === p - 1 && s.gap === 0) joints[last]!++;
        w.places.push(p);
        last = p;
      }
    }
  }
  const first = (w: Witness): number => Math.min(...w.places);
  return { signs, lines, stretches, also, joints, witnesses: [...by.values()].filter((w) => w.places.length > 0).sort((a, b) => first(a) - first(b) || b.places.length - a.places.length || a.piece - b.piece) };
}

/** From where to where each line goes. */
export const linesOf = (c: Pick<Course, 'signs' | 'lines'>): [from: number, to: number][] => c.lines.map((from, i) => [from, c.lines[i + 1] ?? c.signs.length]);

/** All signs of the list that stand at a place. */
export const typesAt = (c: Course, place: number): TypeId[] => {
  const t = c.signs[place];
  return t === undefined || t < 0 ? [] : [t, ...(c.also.get(place) ?? [])];
};

// ---------------------------------------------------------------------------------------------------------------
// Something laid along it
// ---------------------------------------------------------------------------------------------------------------

/** The line one has in hand, from one of its beats on. */
export interface Grip {
  line: number;
  beat: number;
}

export interface Laying {
  /** Per line the place of each of its beats. A place may be before the first sign and behind the last. */
  at: readonly (readonly number[])[];
  /** The lines in the order in which they lie. */
  order: readonly number[];
  /** Lines that lie beside the row and not along it. */
  aside: readonly number[];
  grip?: Grip;
}

/** One line after the other, from the first sign on. */
export function layDown(beats: readonly number[]): Laying {
  let p = 0;
  return { at: beats.map((n) => Array.from({ length: n }, () => p++)), order: beats.map((_, i) => i), aside: [], ...(beats.some((n) => n > 0) ? { grip: { line: beats.findIndex((n) => n > 0), beat: 0 } } : {}) };
}

/** Beats in the order in which they lie. What lies aside is not among them. */
const string = (l: Laying): (Grip & { place: number })[] => l.order.flatMap((line) => (l.aside.includes(line) ? [] : l.at[line]!.map((place, beat) => ({ line, beat, place }))));

/**
 * Moves what one has in hand by so many places, and with it all that comes behind it, as a string moves of which one holds a bead.
 * It can come to lie on the beat before it, but not pass it, and cannot leave the row, which has `end` places. Moves as far as it can.
 */
export function slide(l: Laying, by: number, end: number): Laying {
  if (!l.grip || by === 0) return l;
  const all = string(l);
  const k = all.findIndex((b) => b.line === l.grip!.line && b.beat === l.grip!.beat);
  if (k < 0) return l;
  const now = all[k]!.place;
  const least = k > 0 ? all[k - 1]!.place : l.grip.beat + 1 - l.at[l.grip.line]!.length;
  const d = by < 0 ? Math.min(0, Math.max(by, least - now)) : Math.max(0, Math.min(by, end - 1 - now));
  if (d === 0) return l;
  const at = l.at.map((x) => x.slice());
  for (const b of all.slice(k)) at[b.line]![b.beat]! += d;
  return { ...l, at };
}

/** The line in hand changes places with the one before it or behind it. */
export function exchange(l: Laying, by: 1 | -1): Laying {
  if (!l.grip) return l;
  const lying = l.order.filter((x) => !l.aside.includes(x));
  const i = lying.indexOf(l.grip.line);
  const j = i + by;
  if (i < 0 || j < 0 || j >= lying.length) return l;
  const [a, b] = by > 0 ? [lying[i]!, lying[j]!] : [lying[j]!, lying[i]!];
  const [A, B] = [l.at[a]!, l.at[b]!];
  // The one behind begins where the other began, and that one ends where the one behind ended.
  const to = A[0]! - B[0]!;
  const back = B.at(-1)! - A.at(-1)!;
  const at = l.at.map((x, k) => (k === a ? x.map((p) => p + back) : k === b ? x.map((p) => p + to) : x));
  const order = l.order.map((x) => (x === a ? b : x === b ? a : x));
  return { ...l, at, order, grip: { line: l.grip.line, beat: 0 } };
}

/** Lays a line aside, or back to where it was. If that place is taken it lies behind the line before it, and the others make room. */
export function lift(l: Laying, line: number): Laying {
  const lying = l.order.filter((x) => !l.aside.includes(x) && x !== line);
  const place = l.order.indexOf(line);
  const behind = lying.filter((x) => l.order.indexOf(x) > place);
  if (!l.aside.includes(line)) {
    const { grip: _, ...rest } = l;
    const next = behind[0] ?? lying.at(-1);
    return { ...rest, aside: [...l.aside, line], ...(next === undefined ? {} : { grip: { line: next, beat: 0 } }) };
  }
  const before = lying.filter((x) => l.order.indexOf(x) < place).at(-1);
  const from = before === undefined ? -Infinity : l.at[before]!.at(-1)!;
  const to = behind[0] === undefined ? Infinity : l.at[behind[0]]![0]!;
  const own = l.at[line]!;
  const free = own[0]! > from && own.at(-1)! < to;
  const start = free ? own[0]! : before === undefined ? Math.min(own[0]!, to - 1) : from + 1;
  const push = Math.max(0, start + own.at(-1)! - own[0]! + 1 - to);
  return {
    ...l,
    at: l.at.map((x, i) => (i === line ? own.map((p) => p - own[0]! + start) : behind.includes(i) ? x.map((p) => p + push) : x)),
    aside: l.aside.filter((x) => x !== line),
    grip: { line, beat: 0 },
  };
}

/** The hand goes to the line before or behind, or along the line to another beat of it. */
export function grasp(l: Laying, step: { line?: 1 | -1; beat?: 1 | -1 }): Laying {
  const lying = l.order.filter((x) => !l.aside.includes(x));
  if (lying.length === 0) return l;
  if (!l.grip) return { ...l, grip: { line: lying[0]!, beat: 0 } };
  if (step.line) {
    const to = lying[lying.indexOf(l.grip.line) + step.line];
    return to === undefined ? l : { ...l, grip: { line: to, beat: 0 } };
  }
  const beat = Math.max(0, Math.min(l.at[l.grip.line]!.length - 1, l.grip.beat + (step.beat ?? 0)));
  return beat === l.grip.beat ? l : { ...l, grip: { line: l.grip.line, beat } };
}

/** What lies at each place, in the order of the string. */
export function lying(l: Laying): Map<number, Grip[]> {
  const out = new Map<number, Grip[]>();
  for (const { line, beat, place } of string(l)) (out.get(place) ?? out.set(place, []).get(place)!).push({ line, beat });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// What would follow
// ---------------------------------------------------------------------------------------------------------------

/** What a sign gets of a beat: all of it, or what it begins with, as a letter does of its name. */
export type Share = 'whole' | 'first';
export const shareOf = (form: Form, share: Share): Form => (share === 'whole' ? bare(form) : bare(form).slice(0, 1));

export interface Given {
  /** What each sign would say. */
  gets: Map<TypeId, Form>;
  /** Signs that would have to say two things. */
  double: Map<TypeId, Form[]>;
}

/** What the signs would say if the rhyme were theirs. */
export function given(c: Course, l: Laying, lines: readonly (readonly Form[])[], share: Share): Given {
  const all = new Map<TypeId, Form[]>();
  for (const [place, beats] of lying(l))
    for (const t of typesAt(c, place))
      for (const { line, beat } of beats) {
        const f = shareOf(lines[line]![beat]!, share);
        const list = all.get(t) ?? all.set(t, []).get(t)!;
        if (f !== '' && !list.includes(f)) list.push(f);
      }
  const out: Given = { gets: new Map(), double: new Map() };
  for (const [t, forms] of all) if (forms.length === 1) out.gets.set(t, forms[0]!);
  else if (forms.length > 1) out.double.set(t, forms);
  return out;
}

/** From here on two sounds are taken for the same one. */
const SAME = 0.6;

export interface Agreement {
  /** Signs that would say what they say already, and those that would say something else. */
  same: TypeId[];
  other: TypeId[];
  /** Signs that would say something for the first time. */
  fresh: TypeId[];
  /** How many would agree if the same beats were dealt out among the same signs at random: from, to. */
  chance: [number, number];
}

const sound = (n: Pick<Notebook, 'values'>, t: TypeId): Form | undefined => {
  const v = n.values.get(t)?.value;
  return v?.t === 'sound' ? v.form : undefined;
};

/** Beside what is written already. */
export function agreement(n: Pick<Notebook, 'values'>, gets: ReadonlyMap<TypeId, Form>): Agreement {
  const out: Agreement = { same: [], other: [], fresh: [], chance: [0, 0] };
  for (const [t, f] of gets) {
    const had = sound(n, t);
    (had === undefined ? out.fresh : alikeSounds(f, had) >= SAME ? out.same : out.other).push(t);
  }
  const old = [...out.same, ...out.other].map((t) => sound(n, t)!);
  if (old.length > 0) {
    const forms = [...gets.values()];
    const counts = Array.from({ length: 40 }, (_, k) => {
      const dealt = Rng.of('laying', k).shuffle(forms);
      return old.filter((had, i) => alikeSounds(dealt[i]!, had) >= SAME).length;
    }).sort((a, b) => a - b);
    out.chance = [counts[2]!, counts[37]!];
  }
  return out;
}

const vowel = (id: number): boolean => SEGMENTS[id]?.kind === 'V';
/** The consonant a sign begins with, 0 if with a vowel. */
const begins = (f: Form): number => {
  const id = f.charCodeAt(0) & SEG_MASK;
  return vowel(id) ? 0 : id;
};

/** The consonant with which the signs of a line begin, if at least three have a sound and hardly one begins otherwise. */
export function headOf(signs: readonly TypeId[], says: (t: TypeId) => Form | undefined): number | undefined {
  const count = new Map<number, number>();
  let n = 0;
  for (const t of signs) {
    const f = t < 0 ? undefined : says(t);
    if (f === undefined || f === '') continue;
    n++;
    count.set(begins(f), (count.get(begins(f)) ?? 0) + 1);
  }
  const [id, most] = [...count].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  return n >= 3 && id > 0 && most >= Math.max(3, 0.75 * n) ? id : undefined;
}
