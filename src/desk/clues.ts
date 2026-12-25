/**
 * Clues: words of the texts of which something is known before a single sign can be read. All kinds come in one form, a
 * word with the things it may mean and the chance of each, so that one solver can weigh them together (`joint.ts`).
 *
 *  - The name of a town stands in the texts found there. On maps of today the same mounds still have names, worn down by the
 *    same mouths, and a name is long: nothing else says so much about so many signs at once.
 *  - Beside a figure stand the number in words, the measure, the day, the month and the year.
 *  - Beside a picture stands the word for what it shows (`pictures.ts`).
 *
 * Words come in several spellings: with endings, with a slip, with a sign that the sorting has parted in two. They are taken
 * together first, for five spellings of one name are one clue and not five.
 */
import { clamp01, dexp, dlog } from '../kernel/index.ts';
import { commonness, isCounted } from './common.ts';
import type { Entry } from './lexis.ts';
import { alike, type Shown } from './pictures.ts';
import type { MoundId, Notebook, Text, TypeId } from './types.ts';

export type ClueKind = 'mound' | 'number' | 'date' | 'measure' | 'total' | 'picture' | 'title' | 'notebook';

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

/** From this likeness on two long words are one in two spellings. */
const ONE_WORD = 0.72;

/** Spellings of one word taken together, the commonest first. Two short words are easily alike by chance: they must begin alike and differ in the end only. */
export function clans(entries: readonly Entry[]): Clan[] {
  const out: Clan[] = [];
  const bySign = new Map<TypeId, Clan[]>();
  for (const x of entries) {
    let best: Clan | undefined;
    let most = 0;
    for (const c of new Set(x.types.flatMap((t) => bySign.get(t) ?? []))) {
      const a = alike(x.types, c.types);
      const short = Math.min(x.types.length, c.types.length) < 4;
      const same = short ? x.types.length >= 2 && c.types.length >= 2 && Math.abs(x.types.length - c.types.length) <= 1 && begins(x.types, c.types) >= Math.max(2, Math.min(x.types.length, c.types.length)) : a >= ONE_WORD;
      if (same && a > most) [best, most] = [c, a];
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

const begins = (a: readonly TypeId[], b: readonly TypeId[]): number => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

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
  entries: readonly Entry[];
  texts: readonly Text[];
  shown: ReadonlyMap<string, Shown>;
  /** Mounds that have a name today. */
  named: ReadonlySet<MoundId>;
  /** Values of the figure signs, as far as they are known. */
  figures: ReadonlyMap<TypeId, number>;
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

/** Words beside figures: number, measure, total, day, month, year. What each of these stands beside is known from archives everywhere. */
function besideFigures(all: readonly Clan[], p: Pool): Map<Clan, Hint[]> {
  const clanOf = new Map<string, Clan>(all.flatMap((c) => c.members.map((x) => [x.key, c] as const)));
  interface Use { n: number | undefined; side: -1 | 1; piece: number; between: boolean; last: boolean; pictured: boolean }
  const uses = new Map<Clan, Use[]>();
  for (const { words, piece } of p.texts) {
    const figures = words.flatMap((w, i) => (w.figure ? [i] : []));
    words.forEach((w, i) => {
      if (w.figure || w.picture || w.types.includes(-1)) return;
      const c = clanOf.get(w.types.join('-'));
      if (!c) return;
      for (const side of [1, -1] as const) {
        const f = words[i + side];
        if (!f?.figure || Math.abs(f.line - w.line) > 1) continue;
        const n = f.types.reduce<number | undefined>((a, t) => (a === undefined || !p.figures.has(t) ? undefined : a + p.figures.get(t)!), 0);
        const before = words[i - side];
        (uses.get(c) ?? uses.set(c, []).get(c)!).push({ n, side, piece, between: before !== undefined && !before.figure, last: i + side === figures.at(-1), pictured: before?.picture === true });
        break;
      }
    });
  }
  const out = new Map<Clan, Hint[]>();
  for (const [c, us] of uses) {
    const pieces = new Set(us.map((u) => u.piece)).size;
    const rate = us.length / Math.max(1, c.count);
    if (pieces < 2 || rate < 0.2) continue;
    const hints: Hint[] = [];
    const known = us.flatMap((u) => (u.n === undefined || u.n <= 0 ? [] : [u.n]));
    const different = new Set(known).size;
    // The same number every time: the number itself in words.
    if (known.length >= 2 && different === 1 && known[0]! <= 20) hints.push({ kind: 'number', means: new Map([[NUMBERS[known[0]!]!, clamp01(0.5 + 0.15 * known.length)]]), why: `stands beside the figure ${known[0]} ${known.length} times and beside no other` });
    // What stands beside figures of every size, on many pieces: words of dates, measures, the sum.
    const wide = clamp01((pieces - 1) / 5) * clamp01(rate * 1.6);
    const most = known.length > 0 ? Math.max(...known) : undefined;
    const small = (limit: number): number => (most === undefined ? 0.6 : most > limit ? 0.03 : clamp01(0.4 + 0.1 * known.length));
    const last = us.filter((u) => u.last).length / us.length;
    const weight = new Map<string, number>([
      ['year', 21 * (most !== undefined && most <= 30 && known.length > 6 ? 0.4 : 1)], ['day', 13 * small(30)], ['month', 7 * small(13)],
      ['measure', 25 * us.filter((u) => u.between).length / us.length], ['pound', 5], ['ounce', 3.5], ['f:total', 7 * (0.3 + 2 * last)], ['f:adp:in-time', 6], ['f:ord', 4],
    ]);
    const all_ = [...weight.values()].reduce((a, b) => a + b, 0) + 22;
    const means = new Map<string, number>();
    for (const [m, w] of weight) if ((w / all_) * wide > 0.02) means.set(m, (w / all_) * wide);
    if (means.size > 0) hints.push({ kind: 'date', means, why: `stands beside figures in ${pieces} texts` });
    if (hints.length > 0) out.set(c, hints);
  }
  return out;
}

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', '', '', '', '', '', '', '', '', '', 'twenty'];

/** All that is known of words before anything can be read. */
export function gather(p: Pool): { clues: Clue[]; clans: Clan[]; classes: Map<TypeId, number> } {
  const all = clans(p.entries);
  const classes = classSigns(p.entries);
  const hints = new Map<Clan, Hint[]>();
  const add = (c: Clan, h: Hint): void => void (hints.get(c) ?? hints.set(c, []).get(c)!).push(h);
  for (const [c, h] of townNames(all, p, classes)) add(c, h);
  for (const [c, hs] of besideFigures(all, p)) for (const h of hs) add(c, h);
  for (const c of all) {
    const means = new Map<string, number>();
    let uses = 0;
    for (const x of c.members) {
      const s = p.shown.get(x.key);
      if (!s) continue;
      const n = s.beside.reduce((a, b) => a + b.n, 0);
      for (const [m, q] of s.means) means.set(m, (means.get(m) ?? 0) + q * n);
      uses += n;
    }
    for (const [m, q] of means) means.set(m, (0.85 * q) / uses);
    if (uses > 0) add(c, { kind: 'picture', means, why: `stands before the same picture ${uses === 1 ? 'once' : `${uses} times`}` });
    for (const x of c.members) {
      const said = p.notebook?.meanings.get(x.key);
      if (said) add(c, { kind: 'notebook', means: new Map([[said.means, said.hand === 'ink' ? 0.95 : 0.6]]), why: 'the notebook says so' });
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
  return { clues, clans: all, classes };
}

const strength = (h: Hint): number => [...(h.means?.values() ?? []), ...(h.names?.values() ?? [])].reduce((a, b) => a + b, 0);

/** Whether a storehouse would count it, for the words of accounts that have no clue of their own. */
export const inAccounts = (means: string): number => (isCounted(means) ? 0.5 : 0.05) * Math.min(1, 200 * commonness(means));
