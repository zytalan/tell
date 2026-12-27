/**
 * Clues: words of the texts of which something is known before a single sign can be read. All kinds come in one form, a
 * word with the things it may mean and the chance of each, so that the reader can weigh them together (`board.ts`).
 *
 *  - The name of a town stands in the texts found there. On maps of today the same mounds still have names, worn down by the
 *    same mouths, and a name is long: nothing else says so much about so many signs at once.
 *  - Pupils copied rows of numbers and lists of wares, a word in each line with its figure or its picture (`lessons.ts`).
 *  - Beside a picture stands the word for what it shows (`pictures.ts`).
 *  - Words that every archive has are known by their company: the day, the year, the sum, to and from (`roles.ts`).
 *
 * Words come in several spellings: with endings, with a slip, with a sign that the sorting has parted in two. They are taken
 * together first, for five spellings of one name are one clue and not five.
 */
import { clamp01, dexp, dlog } from '../kernel/index.ts';
import { drawn, isCounted, MEASURES, NUMBERS } from './common.ts';
import type { Entry } from './lexis.ts';
import type { Lesson, NumberWord } from './lessons.ts';
import { agreed, sameWord, type Shown } from './pictures.ts';
import { rolesOf } from './roles.ts';
import { ROLES } from './roles-table.ts';
import type { Evidence, Hand, MoundId, Notebook, Text, TypeId } from './types.ts';

export type ClueKind = 'mound' | 'number' | 'ware' | 'picture' | 'company' | 'notebook';

/** One word in all its spellings. */
export interface Clan {
  /** The spelling met most often. */
  key: string;
  types: TypeId[];
  members: Entry[];
  count: number;
  mounds: Map<MoundId, number>;
  pieces: Set<number>;
}

export interface Clue {
  clan: Clan;
  kinds: ClueKind[];
  /** What it may mean, by the key of the dictionary of meanings, with chances. What is missing to 1 is anything else. */
  means: Map<string, number>;
  /** Of which mound it may be the name. */
  names: Map<MoundId, number>;
  /** In plain words, the strongest first. */
  why: string[];
}

/** Spellings of one word taken together, the commonest first. */
export function clans(entries: readonly Entry[]): Clan[] {
  const out: Clan[] = [];
  const bySign = new Map<TypeId, Clan[]>();
  for (const x of entries) {
    let best: Clan | undefined;
    let most = 0;
    for (const c of new Set(x.types.flatMap((t) => bySign.get(t) ?? []))) {
      const a = sameWord(x.types, c.types);
      if (a > most) [best, most] = [c, a];
    }
    if (!best) {
      best = { key: x.key, types: x.types, members: [], count: 0, mounds: new Map(), pieces: new Set() };
      out.push(best);
      for (const t of new Set(x.types)) (bySign.get(t) ?? bySign.set(t, []).get(t)!).push(best);
    }
    best.members.push(x);
    best.count += x.count;
    for (const [m, n] of x.mounds) best.mounds.set(m, (best.mounds.get(m) ?? 0) + n);
    for (const p of x.pieces) best.pieces.add(p);
  }
  return out.sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
}

/**
 * Signs that open words and are not read: the sign for "town" before every name of a town, for "wood" before every thing of
 * wood. They stand at the beginning, before many different words, and hardly anywhere else.
 */
export function classSigns(entries: readonly Entry[]): Map<TypeId, number> {
  const use = new Map<TypeId, { all: number; first: number; next: Set<TypeId>; words: number }>();
  for (const x of entries)
    x.types.forEach((t, i) => {
      const u = use.get(t) ?? use.set(t, { all: 0, first: 0, next: new Set(), words: 0 }).get(t)!;
      u.all += x.count;
      if (i === 0 && x.types.length > 1) {
        u.first += x.count;
        u.words++;
        u.next.add(x.types[1]!);
      }
    });
  const out = new Map<TypeId, number>();
  for (const [t, u] of use) {
    if (u.words < 3) continue;
    const share = (u.first + 1) / (u.all + 2);
    const wide = u.next.size / (u.next.size + 4);
    const p = 1 / (1 + dexp(-(-7.5 + 8.5 * share + 3 * wide)));
    if (p > 0.05) out.set(t, p);
  }
  return out;
}

export interface Pool {
  e: Evidence;
  entries: readonly Entry[];
  texts: readonly Text[];
  shown: ReadonlyMap<string, Shown>;
  /** Mounds that have a name today. */
  named: ReadonlySet<MoundId>;
  /** Values of the figure signs, as far as they are known. */
  figures: ReadonlyMap<TypeId, number>;
  /** What pupils copied, and the words for numbers in it. */
  numbers: readonly NumberWord[];
  wares: readonly Lesson[];
  notebook?: Notebook;
}

/** What a clue rests on for one word: chances of meanings before they are put together. */
type Hint = { kind: ClueKind; means?: Map<string, number>; names?: Map<MoundId, number>; why: string };

/** The names of the towns. */
function townNames(all: readonly Clan[], p: Pool, classes: ReadonlyMap<TypeId, number>): Map<Clan, Hint> {
  const pieces = new Map<MoundId, Set<number>>();
  for (const t of p.texts) (pieces.get(t.mound) ?? pieces.set(t.mound, new Set()).get(t.mound)!).add(t.piece);
  // How much a word looks at home on a mound: found there oftener than elsewhere, on many pieces, and long.
  const rows = all.flatMap((c) => {
    const long = c.types.length - (classes.get(c.types[0]!) ?? 0);
    if (long < 2.5) return [];
    return [...c.mounds].flatMap(([mound, here]) => {
      const texts = pieces.get(mound)!.size;
      const elsewhere = p.texts.length - texts;
      // Against a word that is used everywhere alike.
      const even = (c.count * texts) / Math.max(1, texts + elsewhere);
      const lift = dlog((here + 0.5) / (even + 0.5));
      const spread = Math.min(1, c.pieces.size / Math.max(4, 0.4 * texts));
      return [{ c, mound, here, lift, spread, long, first: c.types[0]! }];
    });
  });
  // The names share a class sign where the script has one; which it is comes out by looking at which sign the best ones have in common.
  const town = new Map<TypeId, number>([...classes].map(([t, x]) => [t, 0.2 * x]));
  const mark = (r: (typeof rows)[number]): number => 1.1 * Math.min(3, r.lift) + 1.6 * r.spread + 0.9 * dlog(1 + r.here) + 0.25 * Math.min(4, r.long - 3);
  const sure = new Map<(typeof rows)[number], number>();
  for (let round = 0; round < 12; round++) {
    for (const r of rows) {
      const t = town.get(r.first) ?? 0;
      sure.set(r, 1 / (1 + dexp(-(-6.2 + mark(r) + 5 * t))));
    }
    const votes = new Map<TypeId, [number, number]>();
    for (const r of rows) {
      const v = votes.get(r.first) ?? votes.set(r.first, [0, 0]).get(r.first)!;
      v[0] += sure.get(r)!;
      v[1] += 1;
    }
    for (const [t, x] of classes) {
      const v = votes.get(t) ?? [0, 0];
      town.set(t, clamp01(x * (v[0] / (v[0] + 1.5)) * Math.min(1, (3 * v[0]) / Math.max(1, v[1]))));
    }
  }
  const out = new Map<Clan, Hint>();
  const best = new Map<Clan, (typeof rows)[number][]>();
  for (const r of rows) (best.get(r.c) ?? best.set(r.c, []).get(r.c)!).push(r);
  for (const [c, rs] of best) {
    const marked = town.get(c.types[0]!) ?? 0;
    const top = rs.sort((a, b) => sure.get(b)! - sure.get(a)! || a.mound - b.mound)[0]!;
    const all_ = Math.max(sure.get(top)!, 0.75 * marked);
    if (all_ < 0.08) continue;
    const names = new Map<MoundId, number>();
    // A town is also spoken of elsewhere: a name found on one mound may be that of another one on the map, or of none.
    const weight = new Map<MoundId, number>([...p.named].map((m) => [m, 0.05]));
    for (const r of rs) if (p.named.has(r.mound)) weight.set(r.mound, 0.05 + dexp(Math.min(3, r.lift)) * r.spread * Math.min(3, r.here));
    const sum = [...weight.values()].reduce((a, b) => a + b, 0.6);
    for (const [m, w] of weight) names.set(m, (all_ * w) / sum);
    out.set(c, { kind: 'mound', names, why: `${top.here} of its ${c.count} uses are from one mound${marked > 0.4 ? ', and it begins with the sign that stands before names of towns' : ''}` });
  }
  return out;
}

/** The key of a number in the dictionary of meanings; larger numbers are told in figures. */
const numberKey = (n: number): string => NUMBERS.get(n) ?? `#${n}`;

/** What a word of this class may mean, each meaning by how common it is. */
const within = (is: string): Map<string, number> => {
  if (is !== 'measure') return new Map(is.includes(':') && !is.startsWith('f:') || is === 'goods' || is === 'other' || is === 'small word' || is === 'number' ? [] : [[is, 1]]);
  const all = [...MEASURES].reduce((a, m) => a + drawn(m), 0);
  return new Map([...MEASURES].map((m) => [m, drawn(m) / all]));
};

/** The class to which a meaning belongs in the table of roles. */
const classOf = (means: string): string => (MEASURES.has(means) ? 'measure' : ROLES.classes.includes(means) ? means : isCounted(means) ? 'goods' : 'other');

/** How far the notebook is believed when it says what a word means. */
const SAID: Readonly<Record<Hand, number>> = { ink: 0.95, pencil: 0.6 };
/** The chance that a town of which one only knows that it is one still has a name on the map. */
const ON_THE_MAP = 0.4;

/** What the notebook says that a word means: outright, or because it is written with one sign and that stands for a word. */
function saidOf(x: Entry, { notebook: n, named }: Pool): Hint | undefined {
  const sign = x.types.length === 1 ? n?.values.get(x.types[0]!) : undefined;
  const said = n?.meanings.get(x.key) ?? (sign?.value.t === 'word' ? { means: sign.value.means, hand: sign.hand } : undefined);
  if (!said) return undefined;
  const sure = SAID[said.hand], hint: Hint = { kind: 'notebook', means: new Map([[said.means, sure]]), why: 'the notebook says so' };
  // "A number" is any of those that have a word of their own, and "the name of a town" may be the name of a mound.
  if (said.means === 'number') hint.means = new Map([...NUMBERS.values()].map((m) => [m, sure / NUMBERS.size]));
  if (said.means === 'name:settlement' && named.size > 0) {
    hint.means = new Map([[said.means, sure * (1 - ON_THE_MAP)]]);
    hint.names = new Map([...named].map((m) => [m, (sure * ON_THE_MAP) / named.size]));
  }
  return hint;
}

/** All that is known of words before anything can be read. */
export function gather(p: Pool): { clues: Clue[]; clans: Clan[]; classes: Map<TypeId, number>; roles: ReadonlyMap<Clan, readonly { is: string; sure: number }[]> } {
  const all = clans(p.entries);
  const classes = classSigns(p.entries);
  const hints = new Map<Clan, Hint[]>();
  const add = (c: Clan, h: Hint): void => void (hints.get(c) ?? hints.set(c, []).get(c)!).push(h);
  for (const [c, h] of townNames(all, p, classes)) add(c, h);
  const clanOf = new Map(all.flatMap((c) => c.members.map((x) => [x.key, c] as const)));
  for (const w of p.numbers) {
    const c = clanOf.get(w.types.join('-'));
    // The neighbours write with the same signs and speak otherwise: what a word means it means where the list was written.
    if (c) add(c, { kind: 'number', means: new Map([[numberKey(w.n), (w.sure * ((c.mounds.get(w.text.mound) ?? 0) + 0.5)) / (c.count + 0.5)]]), why: w.part ? `is what is left of a larger number without its tens, in a row of numbers` : `stands beside the figure ${w.n} in a row of numbers` });
  }
  const roles = rolesOf(p.e, p.texts, all, p.figures, ROLES);
  for (const c of all) {
    const drawings = c.members.flatMap((x) => p.shown.get(x.key)?.each ?? []);
    const uses = drawings.reduce((a, d) => a + d.n, 0);
    const role = roles.get(c)!;
    const by = new Map(role.map((r) => [r.is, r.sure] as const));
    if (uses > 0) {
      // What the picture shows, held against what a word in such company is.
      const seen = agreed(drawings);
      const means = new Map([...seen].map(([m, q]) => [m, q * (0.08 + (by.get(classOf(m)) ?? 0))] as const));
      const none = Math.max(0.02, 1 - [...seen.values()].reduce((a, b) => a + b, 0)) * (0.08 + role.reduce((a, r) => a + (r.is === 'goods' || r.is === 'measure' ? 0 : r.sure), 0));
      const sum = [...means.values()].reduce((a, b) => a + b, none);
      for (const [m, q] of means) means.set(m, q / sum);
      add(c, { kind: 'picture', means, why: `stands before the same picture ${uses === 1 ? 'once' : `${uses} times`}` });
    }
    const means = new Map<string, number>();
    for (const r of role) for (const [m, q] of within(r.is)) means.set(m, (means.get(m) ?? 0) + q * r.sure);
    if ([...means.values()].some((x) => x > 0.05)) add(c, { kind: 'company', means, why: 'keeps the company that such a word keeps in all archives' });
    for (const x of c.members) {
      const said = saidOf(x, p);
      if (said) add(c, said);
    }
  }
  const clues: Clue[] = [];
  for (const [clan, hs] of hints) {
    // One word has one meaning: what is said of it from two sides shares the certainty, the surer side taking most.
    hs.sort((a, b) => strength(b) - strength(a));
    const means = new Map<string, number>(), names = new Map<MoundId, number>();
    let left = 1;
    for (const h of hs) {
      const s = strength(h);
      for (const [m, q] of h.means ?? []) means.set(m, (means.get(m) ?? 0) + left * q);
      for (const [m, q] of h.names ?? []) names.set(m, (names.get(m) ?? 0) + left * q);
      left *= 1 - Math.min(0.97, s);
    }
    clues.push({ clan, kinds: hs.map((h) => h.kind), means, names, why: hs.map((h) => h.why) });
  }
  const worth = (c: Clue): number => [...c.means.values(), ...c.names.values()].reduce((a, b) => Math.max(a, b), 0) * c.clan.types.length;
  clues.sort((a, b) => worth(b) - worth(a) || (a.clan.key < b.clan.key ? -1 : 1));
  return { clues, clans: all, classes, roles };
}

const strength = (h: Hint): number => [...(h.means?.values() ?? []), ...(h.names?.values() ?? [])].reduce((a, b) => a + b, 0);
