/**
 * Names in the texts: how the first signs of a syllabary are read, as Ventris read Knossos and Amnisos.
 *
 * Names are what a list of today and an old text have most surely in common: a god, a month, a town are called what they
 * were called, only worn by the years. And names stand together in the texts, so that they can be found before anything is
 * read:
 *
 * - Towns stand behind one class sign. Their names are longer than other words and a text hardly repeats them, and the one
 *   met most often on a mound is mostly the name of the mound itself. How that is called today is written on the map.
 * - Months stand in dates, near figures, and in many languages all of them end or begin alike, for "month" is part of the name.
 * - Gods stand behind one class sign as well, few and named often.
 *
 * Which group of words is which is not decided beforehand. Every group that could be the towns is tried with all names of
 * the map at once (`joint.ts`), and so with months and gods; what each group can make of the names speaks for it or against
 * it. In the end the groups that did best are laid side by side, and the same sign has to say the same in all of them.
 */
import { dexp, dlog, Rng } from '../kernel/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Clan, Pool } from './clues.ts';
import { type Board, type Item, Joint, type Old, type Song } from './joint.ts';
import type { ScriptGuess } from './solve.ts';
import type { MoundId, TypeId } from './types.ts';

/** A name of today. */
export interface Told {
  /** Names of one kind are looked for in one group of words. */
  of: 'mounds' | 'months' | 'gods';
  form: Form;
  /** The mound that is called so. */
  mound?: MoundId;
  /** Which month, whose god. */
  is?: string;
}

/** Words that have something in common that could make them names of one kind. */
export interface Group {
  of: Told['of'];
  /** The class sign before them, or the signs with which all of them begin or end. */
  mark: { t: 'class' | 'head' | 'tail'; signs: TypeId[] };
  /** Chance of it, before a name is laid beside them. */
  sure: number;
  words: Clan[];
}

/**
 * That a word is the name of the mound on which it is found, by its share of all the town words there. In worlds a, b, c: with
 * a quarter or more 7 of 8, with an eighth to a quarter 3 of 5, with less 2 of 13. Two words may both be: old and young forms
 * of a name, or the forms of two languages.
 */
const own = (n: number, all: number): number => { const r = n / (all + 0.7); return (0.93 * r * r) / (r * r + 0.028); };
/** That the name of another mound of the map, a month, a god is among the words. */
const OTHER: Readonly<Record<Told['of'], number>> = { mounds: 0.35, months: 0.6, gods: 0.4 };
/** That any of the groups found for a kind of name is the right one. */
const ANY: Readonly<Record<Told['of'], number>> = { mounds: 0.86, months: 0.8, gods: 0.8 };
/** By how much the evidence overstates itself. */
const HEAT = 2;

const mean = (xs: readonly Clan[], f: (c: Clan) => number): number => xs.reduce((n, c) => n + f(c), 0) / Math.max(1, xs.length);

/** Chances out of scores; what is missing to 1 is that none of them is it. */
function shares(rows: { g: Omit<Group, 'sure'>; score: number }[], any: number): Group[] {
  const top = rows.reduce((a, r) => Math.max(a, r.score), -Infinity);
  const sum = rows.reduce((a, r) => a + dexp(r.score - top), 0);
  return rows.map(({ g, score }) => ({ ...g, sure: (any * dexp(score - top)) / sum })).sort((a, b) => b.sure - a.sure || a.mark.signs[0]! - b.mark.signs[0]!);
}

/** The groups of words behind class signs. */
function classed(clans: readonly Clan[], classes: ReadonlyMap<TypeId, number>): Map<TypeId, Clan[]> {
  const groups = new Map<TypeId, Clan[]>();
  for (const c of clans) {
    const t = c.types[0]!;
    if ((classes.get(t) ?? 0) <= 0.2 || c.types.length < 3) continue;
    (groups.get(t) ?? groups.set(t, []).get(t)!).push(c);
  }
  for (const [t, g] of groups) if (g.length < 3) groups.delete(t);
  return groups;
}

/** Groups that could be the towns, the likeliest first. */
export function townWords(clans: readonly Clan[], classes: ReadonlyMap<TypeId, number>): Group[] {
  return shares([...classed(clans, classes)].map(([sign, words]) => {
    const signs = mean(words, (c) => c.types.length - 1);
    // Names of persons are as long now and then, but there are many more of them, and most are met once.
    const met = words.filter((c) => c.count > 1).length / words.length;
    const repeats = words.reduce((n, c) => n + c.count, 0) / words.reduce((n, c) => n + c.pieces.size, 0);
    const score = 2.2 * signs + 2 * met - 1.2 * Math.min(2, repeats - 1) - Math.max(0, words.length - 30) / 30 + 0.5 * Math.min(1, (words.length - 3) / 4);
    return { g: { of: 'mounds' as const, mark: { t: 'class' as const, signs: [sign] }, words }, score };
  }), ANY.mounds);
}

/** Groups that could be the gods: few words, named often. */
export function godWords(clans: readonly Clan[], classes: ReadonlyMap<TypeId, number>): Group[] {
  return shares([...classed(clans, classes)].map(([sign, words]) => {
    const often = dlog(mean(words, (c) => c.count));
    return { g: { of: 'gods' as const, mark: { t: 'class' as const, signs: [sign] }, words }, score: 0.8 * often - Math.max(0, words.length - 20) / 20 };
  }), ANY.gods);
}

/** Groups that could be the months: words that end or begin alike, or stand behind one class sign, and are met near figures. */
export function monthWords(clans: readonly Clan[], classes: ReadonlyMap<TypeId, number>, p: Pick<Pool, 'texts'>): Group[] {
  const near = new Map<string, number>();
  for (const t of p.texts) t.words.forEach((w, i) => {
    if (w.figure || w.picture) return;
    for (let k = Math.max(0, i - 3); k <= Math.min(t.words.length - 1, i + 3); k++) if (t.words[k]!.figure) {
      const key = w.types.join('-');
      near.set(key, (near.get(key) ?? 0) + 1);
      return;
    }
  });
  const beside = (c: Clan): number => c.members.reduce((n, m) => n + (near.get(m.key) ?? 0), 0);
  const groups = new Map<string, { mark: Group['mark']; words: Clan[] }>();
  const put = (t: 'head' | 'tail', signs: TypeId[], c: Clan): void => {
    if (signs.includes(-1)) return;
    const key = `${t}${signs.join('-')}`;
    (groups.get(key) ?? groups.set(key, { mark: { t, signs }, words: [] }).get(key)!).words.push(c);
  };
  for (const c of clans) for (const n of [2, 3]) if (c.types.length > n) [put('head', c.types.slice(0, n), c), put('tail', c.types.slice(-n), c)];
  for (const [sign, words] of classed(clans, classes)) groups.set(`class${sign}`, { mark: { t: 'class', signs: [sign] }, words });
  const all = clans.reduce((n, c) => n + beside(c), 0) / Math.max(1, clans.reduce((n, c) => n + c.count, 0));
  const rows = [...groups.values()].filter(({ words }) => words.length >= 4 && words.length <= 60).map((g) => {
    const uses = g.words.reduce((n, c) => n + c.count, 0), dates = g.words.reduce((n, c) => n + beside(c), 0);
    // Twelve names, each with a few spellings; how much oftener than other words they stand near a figure.
    const score = 2.5 * dlog((dates + 1) / (uses * all + 1)) + dlog(Math.min(12, g.words.length)) + (g.mark.t !== 'class' && g.mark.signs.length === 3 ? 0.3 : 0);
    return { g: { of: 'months' as const, ...g }, score };
  });
  return shares(rows, ANY.months);
}

/** Forms of one word: most of the signs in the same order. Numbers them. `skip`: signs at the head that say nothing. */
export function families(words: readonly Clan[], skip = 1): number[] {
  const of = words.map((_, i) => i);
  const root = (i: number): number => (of[i] === i ? i : (of[i] = root(of[i]!)));
  for (let i = 0; i < words.length; i++) for (let j = 0; j < i; j++) {
    const a = words[i]!.types.slice(skip), b = words[j]!.types.slice(skip);
    const n = common(a, b);
    if (n >= 3 && 2 * n >= 0.62 * (a.length + b.length)) of[root(i)] = root(j);
  }
  return of.map((_, i) => root(i));
}

/** Length of the longest row of signs that both have in the same order. */
function common(a: readonly number[], b: readonly number[]): number {
  let row = new Int32Array(b.length + 1);
  for (const x of a) {
    const next = new Int32Array(b.length + 1);
    for (let y = 1; y <= b.length; y++) next[y] = x === b[y - 1] && x >= 0 ? row[y - 1]! + 1 : Math.max(row[y]!, next[y - 1]!);
    row = next;
  }
  return row[b.length]!;
}

/** Forms of one word within a group: what all have in common does not count. */
function forms(g: Group): number[] {
  const { t, signs } = g.mark;
  if (t === 'class') return families(g.words);
  const bare = g.words.map((c) => ({ ...c, types: t === 'head' ? c.types.slice(signs.length) : c.types.slice(0, -signs.length) }));
  const of = bare.map((_, i) => i);
  const root = (i: number): number => (of[i] === i ? i : (of[i] = root(of[i]!)));
  for (let i = 0; i < bare.length; i++) for (let j = 0; j < i; j++) {
    const a = bare[i]!.types, b = bare[j]!.types;
    if (3 * common(a, b) >= a.length + b.length + 1) of[root(i)] = root(j);
  }
  return of.map((_, i) => root(i));
}

/**
 * For each name the words of the group it may be, each with its chance. The name of a mound that has town words of its own is
 * asked of each of them in turn, so that it may be found in several forms.
 */
export function namesAmong(g: Group, names: readonly Told[], kin: readonly number[]): { name: Told; options: { word: number; p: number }[] }[] {
  const { words } = g;
  const out: { name: Told; options: { word: number; p: number }[] }[] = [];
  // What is once taken for the name of its own mound is hardly the name of another one.
  const taken = new Float64Array(words.length);
  const home = new Set<Told>();
  for (const name of names) {
    if (name.mound === undefined) continue;
    const n = words.map((c) => c.mounds.get(name.mound!) ?? 0);
    const all = n.reduce((a, b) => a + b, 0);
    if (all === 0) continue;
    home.add(name);
    for (const k of new Set(kin)) {
      const here = words.flatMap((_, i) => (kin[i] === k && n[i]! > 0 ? [i] : []));
      const sum = here.reduce((a, i) => a + n[i]!, 0);
      const p = sum === 0 ? 0 : own(sum, all);
      if (p < 0.08) continue;
      kin.forEach((x, i) => x === k && (taken[i] = Math.max(taken[i]!, p)));
      out.push({ name, options: here.map((i) => ({ word: i, p: (p * n[i]!) / sum })) });
    }
  }
  // A word that is met often is more likely one of the names than one met once.
  const free = words.map((c, i) => Math.max(0.02, 1 - taken[i]!) * (g.of === 'mounds' ? 1 : Math.sqrt(c.count)));
  const sum = free.reduce((a, b) => a + b, 0);
  for (const name of names) if (!home.has(name)) out.push({ name, options: words.map((_, i) => ({ word: i, p: (OTHER[g.of] * free[i]!) / sum })) });
  return out;
}

export interface NameReading {
  /** ln of the odds against "none of these is one of the names". */
  evidence: number;
  groups: Group[];
  /** Per name its word. */
  found: { name: Told; group: Group; clan: Clan; forms: Clan[]; sure: number; cut: ([number, number] | undefined)[]; from: number }[];
  /** What the signs say then. */
  values: Map<TypeId, { form: Form; sure: number; second: Form }>;
  board: Board;
  joint: Joint;
  signOf: Map<TypeId, number>;
  table: Table;
}

/** What is known beside the names: the row of signs with the rhyme that may be the same row, and words of the language of today. */
export interface Beside {
  row?: Omit<Song, 'list' | 'row'> & { row: readonly TypeId[] };
  voice?: readonly Form[];
}

/** Lays names beside the words of groups, one group for each kind of name. */
export class Table {
  readonly board: Board;
  readonly joint: Joint;
  readonly signOf = new Map<TypeId, number>();
  /** Per item its name and group, per word its clan. */
  readonly items: { name: Told; group: Group }[] = [];
  readonly words: { clan: Clan; from: number }[] = [];

  constructor(readonly groups: readonly Group[], names: readonly Told[], kind: ScriptGuess, beside: Beside = {}) {
    const items: Item[] = [], words: Old[] = [];
    const sign = (t: TypeId): number => this.signOf.get(t) ?? (this.signOf.set(t, this.signOf.size), this.signOf.size - 1);
    for (const g of groups) {
      const mine = names.filter((n) => n.of === g.of);
      const kin = forms(g);
      const base = words.length, from = g.mark.t === 'class' ? 1 : 0;
      g.words.forEach((c, i) => {
        words.push({ signs: c.types.slice(from).map(sign), same: base + kin[i]! });
        this.words.push({ clan: c, from });
      });
      for (const { name, options } of namesAmong(g, mine, kin)) {
        const again = this.items.some((x) => x.name === name);
        items.push({ list: 0, form: name.form, name: true, ...(again ? { again } : {}), options: options.map((o) => ({ word: o.word + base, p: o.p })) });
        this.items.push({ name, group: g });
      }
    }
    const { row, voice } = beside;
    const songs: Song[] = row ? [{ ...row, list: 0, row: row.row.map((t) => (t < 0 ? -1 : sign(t))) }] : [];
    this.board = { signs: this.signOf.size, words, items, lists: 1, kind, songs, ...(voice ? { voice: [voice] } : {}) };
    this.joint = new Joint(this.board);
  }

  /** ln of the chance of this choice of groups against that of none. */
  get prior(): number {
    return this.groups.reduce((n, g) => n + dlog(g.sure / (1 - ANY[g.of])), 0);
  }

  /**
   * ln of the odds of a group of readings, of which this is the best, against words that have nothing to do with the names. A
   * group that promises many names and holds few loses by it (`Joint.nothing`). The evidence is worth less than it says,
   * since words of one language are more alike than the model knows: hence the heat.
   */
  worth(best: { evidence: number; choice: Int32Array }): number {
    this.joint.put(best.choice);
    return this.prior + (this.joint.nothing + best.evidence + this.joint.breadth()) / HEAT;
  }

  search(seed: string, starts: number, sweeps: number): { evidence: number; choice: Int32Array }[] {
    const seen = new Set<string>();
    return this.joint.search({ seed: `${seed}/${this.groups.map((g) => g.mark.signs.join('-')).join('/')}`, starts, sweeps })
      .filter((s) => { const k = s.choice.join(); return !seen.has(k) && seen.add(k); });
  }
}

export interface Names { names: readonly Told[]; groups: Partial<Record<Told['of'], readonly Group[]>>; beside?: Beside }

/** Lays the names of today beside the words of each group that could be theirs. The best reading; its chances take the others into account. */
export function readNames(q: Names, kind: ScriptGuess, o: { seed: string; starts?: number; sweeps?: number; stop?: () => boolean }): NameReading | undefined {
  // Each kind of name by itself: which groups come into question at all.
  const best: { of: Told['of']; rows: { group: Group; worth: number }[] }[] = [];
  for (const of of ['mounds', 'months', 'gods'] as const) {
    if (!q.names.some((n) => n.of === of)) continue;
    const rows = (q.groups[of] ?? []).filter((g) => g.sure >= (of === 'months' ? 0.008 : 0.02)).slice(0, of === 'months' ? 18 : 5).flatMap((group) => {
      if (o.stop?.()) return [];
      const t = new Table([group], q.names, kind, q.beside);
      const s = t.search(o.seed, 3, 18)[0];
      return s ? [{ group, worth: t.worth(s) }] : [];
    });
    if (rows.length > 0) best.push({ of, rows: rows.sort((a, b) => b.worth - a.worth) });
  }
  if (best.length === 0) return undefined;
  // All kinds together, for the likeliest groups of each: at most three ways of choosing them.
  const ways: Group[][] = [best.map((b) => b.rows[0]!.group)];
  const next = best.flatMap((b, k) => (b.rows[1] ? [{ k, group: b.rows[1].group, less: b.rows[0]!.worth - b.rows[1].worth }] : [])).sort((a, b) => a.less - b.less);
  for (const { k, group } of next.slice(0, 2)) ways.push(ways[0]!.map((g, i) => (i === k ? group : g)));
  const all = ways.flatMap((groups) => {
    if (o.stop?.()) return [];
    const table = new Table(groups, q.names, kind, q.beside);
    return [{ table, states: table.search(o.seed, o.starts ?? 8, o.sweeps ?? 30) }];
  });
  return reading(all.filter((x) => x.states.length > 0), o.seed);
}

/**
 * All readings together. They are weighed against each other and against "no names here", and what most of the weight agrees
 * on is said. The evidence is worth less than it says, since words of one language are more alike than the model knows: hence
 * the heat.
 */
function reading(all: readonly { table: Table; states: readonly { evidence: number; choice: Int32Array }[] }[], seed: string): NameReading | undefined {
  if (all.length === 0) return undefined;
  // Per table its worth against "nothing", and within it the weight of each state.
  const worth = all.map(({ table, states }) => table.worth(states[0]!));
  const top = Math.max(0, ...worth);
  const sum = worth.reduce((n, x) => n + dexp(x - top), dexp(-top));
  const weights = all.map(({ states }, k) => {
    const w = states.map((s) => dexp((s.evidence - states[0]!.evidence) / HEAT));
    const full = w.reduce((n, x) => n + x, 0);
    return w.map((x) => (x / full) * (dexp(worth[k]! - top) / sum));
  });
  // Per name the weight of each word, all its forms as one: the first of them stands for it.
  const share = new Map<Told, Map<Clan, number>>();
  const head = (t: Table, word: number): Clan => { const { same } = t.board.words[word]!; return t.words[t.board.words.findIndex((x) => x.same === same)]!.clan; };
  // What a sign says is asked of all readings that come into question, not of the best alone: twelve months may be dealt out
  // to twelve words in many ways, and "month" at the end of each says the same in all of them.
  const said = new Map<TypeId, Map<string, number>>();
  const rounds = 24;
  all.forEach(({ table, states }, k0) => {
    const { joint, board, signOf } = table;
    const rng = Rng.of('shake', seed, table.groups.map((g) => g.mark.signs.join('-')).join('/'));
    states.slice(0, 5).forEach((s, i) => {
      const w = weights[k0]![i]!;
      if (w < 0.01) return;
      joint.put(s.choice);
      const count = joint.shake(rng.fork(i), rounds, HEAT, () => {
        for (const [type, sign] of signOf) {
          if (!joint.stands(sign)) continue;
          const { form, sure } = joint.value(sign);
          const m = said.get(type) ?? said.set(type, new Map()).get(type)!;
          m.set(form, (m.get(form) ?? 0) + (w * sure) / rounds);
        }
      });
      count.forEach((c, k) => c.forEach((n, q) => {
        if (n === 0) return;
        const { name } = table.items[k]!, clan = head(table, board.items[k]!.options[q]!.word);
        const m = share.get(name) ?? share.set(name, new Map()).get(name)!;
        m.set(clan, (m.get(clan) ?? 0) + n * w);
      }));
    });
  });
  const first = worth.indexOf(Math.max(...worth));
  const { table: t, states } = all[first]!;
  const { board, joint, signOf } = t;
  const best = states[0]!;
  joint.put(best.choice);
  const found: NameReading['found'] = [];
  board.items.forEach(({ options }, i) => {
    const c = best.choice[i]!;
    if (c < 0) return;
    const { word } = options[c]!, { same } = board.words[word]!;
    const sure = Math.min(0.99, share.get(t.items[i]!.name)?.get(head(t, word)) ?? 0);
    const { clan, from } = t.words[word]!;
    found.push({ ...t.items[i]!, clan, forms: t.words.filter((_, j) => board.words[j]!.same === same).map((x) => x.clan), sure, cut: joint.match(i)!.cut, from });
  });
  const values: NameReading['values'] = new Map();
  for (const [type, m] of said) {
    const [first, second] = [...m].filter(([f]) => f !== '').sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
    // The value is guessed from one or two names mostly, and the model is surer of it than experience bears out.
    if (first) values.set(type, { form: first[0], sure: 0.75 * Math.min(1, first[1]), second: second?.[0] ?? '' });
  }
  otherForms(t, found, values);
  return { evidence: worth[first]!, groups: [...t.groups], found: found.sort((a, b) => b.sure - a.sure), values, board, joint, signOf, table: t };
}

/** What is known of a name in one form is laid beside its other forms, and their signs are read as well. */
function otherForms(t: Table, found: NameReading['found'], values: NameReading['values']): void {
  const sure = new Map<number, number>();
  const items: Item[] = [];
  for (const f of found) {
    if (f.sure < 0.35) continue;
    for (const c of f.forms) {
      const word = t.words.findIndex((x) => x.clan === c);
      if (word < 0 || sure.has(word)) continue;
      sure.set(word, f.sure * (c === f.clan ? 1 : 0.9));
      items.push({ list: 0, form: f.name.form, name: true, again: items.some((x) => x.form === f.name.form), options: [{ word, p: 0.9 }] });
    }
  }
  if (items.length <= found.length) return;
  const joint = new Joint({ ...t.board, words: t.board.words.map((w, i) => ({ signs: w.signs, same: i })), items });
  joint.put(items.map(() => 0));
  const at = new Map([...t.signOf].map(([type, sign]) => [sign, type]));
  const best = new Map<number, number>();
  items.forEach((it, i) => {
    const { word } = it.options[0]!;
    joint.match(i)!.cut.forEach((q, k) => { const s = t.board.words[word]!.signs[k]!; if (q) best.set(s, Math.max(best.get(s) ?? 0, sure.get(word)!)); });
  });
  for (const [sign, p] of best) {
    const v = joint.value(sign), type = at.get(sign)!, x = 0.75 * v.sure * p;
    if (v.form !== '' && x > (values.get(type)?.sure ?? 0)) values.set(type, { form: v.form, sure: x, second: values.get(type)?.form ?? '' });
  }
}
