/**
 * The languages of a world in numbers: how fast they part, how much they borrow, how long and how alike their words are,
 * what their grammars look like. The numbers that docs/spec/tongues.md and docs/spec/grammar.md ask for, measured in one
 * place, for the command `tongues` and for the tests.
 */
import { Circumstances } from '../src/tongue/circumstances.ts';
import type { Babel, LectId } from '../src/tongue/index.ts';
import { parting } from '../src/tongue/lects.ts';
import { SOUND, STRIDE, kindOf } from '../src/tongue/store.ts';
import { CORE_INDEX, FIELD, SIZE } from '../src/tongue/tables.ts';
import { sentences } from './tongues.ts';

const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

/** Laws of a lect of its own, with their years. */
export function ownLaws(t: Babel, lect: LectId): { year: number; law: number; from: number }[] {
  const log = t.archive.logs[lect]!;
  const out: { year: number; law: number; from: number }[] = [];
  for (let o = 0; o < log.length; o += STRIDE) if (kindOf(log[o + 1]!) === SOUND) out.push({ year: log[o]!, law: log[o + 2]!, from: log[o + 3]! });
  return out;
}

/**
 * How much of the basic vocabulary languages still share that went their own ways so many years ago, 0..1: words of the
 * same root for the same meaning. -1 when there are no such languages.
 */
export function kinship(t: Babel, year: number, years: number, most = 120): number {
  const lects = t.lexicon.spoken(year);
  const pairs: [LectId, LectId][] = [];
  lects.forEach((a, i) => {
    for (const b of lects.slice(i + 1)) if (t.lects[a]!.family === t.lects[b]!.family && Math.abs(year - parting(t.archive.infos, a, b) - years) <= 0.12 * years) pairs.push([a, b]);
  });
  if (pairs.length === 0) return -1;
  const step = Math.max(1, pairs.length / most);
  const some = Array.from({ length: Math.min(most, pairs.length) }, (_, i) => pairs[Math.floor(i * step)]!);
  return mean(some.map(([a, b]) => 1 - t.distance(a, b, year)));
}

/** Shares of the vocabulary of a lect. */
export function wordsOf(t: Babel, lect: LectId, year: number): { size: number; length: number; alike: number; coined: number; core: number; ruling: number } {
  const L = t.living(lect, year);
  const { words } = t.archive;
  const seen = new Set<number>();
  const by = new Map<string, number[]>();
  let [size, length, coined, core, ruling, all] = [0, 0, 0, 0, 0, 0];
  for (let c = 0; c < SIZE; c++) {
    const w = L.words[c]!;
    if (w < 0) continue;
    size++;
    const loan = t.lexicon.isLoan(w);
    if (loan && CORE_INDEX.includes(c)) core++;
    if (RULING.has(FIELD[c]!)) {
      all++;
      if (loan) ruling++;
    }
    if (seen.has(w)) continue;
    seen.add(w);
    const form = L.sound(w);
    length += form.length;
    if (words.origin(w).t === 'sound') coined++;
    by.set(form, [...(by.get(form) ?? []), words.root[w]!]);
  }
  // One word in two classes is not two words that sound alike.
  let alike = 0;
  for (const roots of by.values()) if (roots.some((r) => r !== roots[0])) alike += roots.length;
  const n = Math.max(1, seen.size);
  return { size, length: length / n, alike: alike / n, coined: coined / n, core: core / CORE_INDEX.length, ruling: ruling / Math.max(1, all) };
}
const RULING = new Set(['rule', 'trade', 'craft', 'war', 'writing', 'gods']);

/**
 * How many of their laws a mother and a daughter share in the first centuries after they parted, for daughters that went
 * on living next to her and for those that did not.
 */
export function sharing(t: Babel, years = 500): { near: number; far: number; pairs: [near: number, far: number] } {
  const circumstances = new Circumstances(t.planet, t.history);
  const near: number[] = [];
  const far: number[] = [];
  const lived = (lect: LectId, until: number): boolean => t.lects[lect]!.died < 0 || t.lects[lect]!.died >= until;
  for (const l of t.lects) {
    const until = l.born + years;
    if (l.parent < 0 || l.substrate || until > t.history.options.endYear || !lived(l.id, until) || !lived(l.parent, until)) continue;
    const within = (lect: LectId): Set<number> => new Set(ownLaws(t, lect).filter((x) => x.year > l.born && x.year <= until).map((x) => x.law));
    const [a, b] = [within(l.id), within(l.parent)];
    if (a.size + b.size === 0) continue;
    const share = (2 * [...a].filter((x) => b.has(x)).length) / (a.size + b.size);
    const touch = [100, 300, 480].filter((y) => (circumstances.linksAt(l.born + y).get(l.comm) ?? []).some((k) => k.other === t.lects[l.parent]!.comm && k.intensity >= 0.1)).length;
    (touch >= 2 ? near : far).push(share);
  }
  return { near: mean(near), far: mean(far), pairs: [near.length, far.length] };
}

/** What grammars look like, as shares of the lects. */
export function grammars(t: Babel, lects: readonly LectId[], year: number): Record<'case' | 'person' | 'plural' | 'tense' | 'article' | 'none' | 'prefixes', number> {
  const out = { case: 0, person: 0, plural: 0, tense: 0, article: 0, none: 0, prefixes: 0 };
  let [before, after] = [0, 0];
  for (const l of lects) {
    const { slots, typ } = t.living(l, year).grammar;
    const has = (pos: string, k: string): number => (slots.some((s) => s.pos === pos && s.exponents.some((e) => k in e.when)) ? 1 / lects.length : 0);
    out.case += has('n', 'case');
    out.person += has('v', 'subj');
    out.plural += has('n', 'num');
    out.tense += has('v', 'tense');
    out.article += typ.art === 'none' ? 0 : 1 / lects.length;
    out.none += slots.length === 0 ? 1 / lects.length : 0;
    for (const s of slots) s.side === 'prefix' ? (before += s.exponents.length) : (after += s.exponents.length);
  }
  out.prefixes = before / Math.max(1, before + after);
  return out;
}

/** Markers per word in running text. */
export function morphsPerWord(t: Babel, lect: LectId, year: number): number {
  const tokens = sentences(t, lect, year).flat();
  return mean(tokens.map((w) => w.morphs.length));
}

export interface Census {
  lects: number;
  spoken: number;
  words: number;
  laws: number;
  /** Laws in a thousand years of a lect's life, and the share of them that came from a neighbour. */
  pace: number;
  heard: number;
  /** Basic words that languages share which parted 1000, 3000 and 5000 years ago. */
  kin: [number, number, number];
  size: number;
  length: number;
  alike: number;
  coined: number;
  core: number;
  ruling: number;
  near: number;
  far: number;
  grammar: ReturnType<typeof grammars>;
}

export function census(t: Babel, year: number): Census {
  const lects = t.lexicon.spoken(year);
  const laws = t.lects.flatMap((l) => ownLaws(t, l.id));
  const life = t.lects.reduce((s, l) => s + (l.died < 0 ? t.presentYear : l.died) - l.born, 0);
  const shares = lects.map((l) => wordsOf(t, l, year));
  const col = (k: keyof (typeof shares)[number]): number => mean(shares.map((s) => s[k]));
  const { near, far } = sharing(t);
  const largest = shares.map((s) => s.size).sort((a, b) => b - a).slice(0, Math.ceil(shares.length / 4));
  return {
    lects: t.lects.length,
    spoken: lects.length,
    words: t.lexemes.length,
    laws: t.archive.laws.length,
    pace: (1000 * laws.length) / life,
    heard: laws.filter((l) => l.from >= 0).length / laws.length,
    kin: [1000, 3000, 5000].map((y) => kinship(t, year, y)) as Census['kin'],
    size: mean(largest),
    length: col('length'),
    alike: col('alike'),
    coined: col('coined'),
    core: col('core'),
    ruling: col('ruling'),
    near,
    far,
    grammar: grammars(t, lects, year),
  };
}
