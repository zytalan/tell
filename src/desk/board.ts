/**
 * What lies on the desk as a board for `key.ts`: the words of one script in all its spellings, everything that was told, by
 * list, what is known of each word before a sign is read, and what the notebook says. Of the words that is little, but it is
 * not nothing: how often it is written, what stands beside it, where it was found (`clues.ts`), and what archives talk about
 * anywhere (`common.ts`).
 */
import { dlog } from '../kernel/index.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { bare } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { gather, type Clan, type Clue, type Pool } from './clues.ts';
import { chancesOf, NUMBERS } from './common.ts';
import { companyOf, labelOf, plainly, type Company } from './company.ts';
import type { Whole } from './hands.ts';
import type { Given, KeyBoard, KeyList, KeyWord } from './key.ts';
import type { Entry } from './lexis.ts';
import type { Rows } from './neighbours.ts';
import type { Evidence, Hand, KnownId, MoundId, Notebook, Text, TypeId } from './types.ts';

/** What an item of a list is: words that were told, or the name of a mound. */
export interface Source {
  known: KnownId[];
  mound?: MoundId;
}

export interface Laid {
  board: KeyBoard;
  /** Sign types by number, the entries by number, and the entries of each clan. */
  types: TypeId[];
  entries: readonly Entry[];
  /** Per list whose it is, and what its items are. */
  lists: { source: number; items: Source[] }[];
  /** Meanings by number: keys of the dictionary, or `mound:3`. */
  meanings: string[];
  clans: readonly Entry[][];
  /** Per clan what speaks for a meaning before anything is read, in plain words. */
  why: readonly (readonly string[])[];
}

/** How much of what clues say is believed. */
const CLUE = 0.9;
/** How surely a sign says what somebody has written under it; and how surely a word is what somebody has pencilled in. */
const SAID: Readonly<Record<Hand, number>> = { ink: 0.92, pencil: 0.8 };
const PENCILLED = 0.6;

/** The chance that a language still has the word for this after two or three thousand years. */
const keeps = (means: string): number => (means.startsWith('mound:') ? 0.85 : hasConcept(means) ? 0.22 + 0.5 * concept(means).keep : 0.4);

export function boardOf(e: Evidence, whole: Whole, pool: Pool, o: { sources?: readonly number[]; notebook?: Notebook } = {}): Laid {
  const { entries, running } = whole;
  const { clues, clans, classes } = gather(pool);
  const typeAt = new Map<TypeId, number>();
  const sign = (t: TypeId): number => typeAt.get(t) ?? (typeAt.set(t, typeAt.size), typeAt.size - 1);
  const clanOf = new Map(clans.flatMap((c, i) => c.members.map((x) => [x.key, i] as const)));
  const textsWith = new Map<string, Set<number>>();
  running.forEach((t, i) => { for (const w of t.words) { const key = w.types.join('-'); (textsWith.get(key) ?? textsWith.set(key, new Set()).get(key)!).add(i); } });
  const words: KeyWord[] = entries.map((x) => ({ signs: x.types.map(sign), count: x.count, clan: clanOf.get(x.key)!, texts: [...(textsWith.get(x.key) ?? [0])], mute: x.types.length > 1 ? (classes.get(x.types[0]!) ?? 0) : 0 }));

  // The lists: one item for each form, with all its meanings.
  const meaningAt = new Map<string, number>();
  const meaning = (m: string): number => meaningAt.get(m) ?? (meaningAt.set(m, meaningAt.size), meaningAt.size - 1);
  const speaker = e.sources.find((s) => s.kind === 'speaker')?.id;
  const lists: { source: number; items: Source[]; list: KeyList }[] = [];
  for (const s of e.sources) {
    if (o.sources && !o.sources.includes(s.id)) continue;
    const by = new Map<Form, { means: Set<number>; known: KnownId[]; mound?: MoundId }>();
    for (const w of e.words) if (w.source === s.id && bare(w.form).length > 0) {
      const f = bare(w.form), x = by.get(f) ?? by.set(f, { means: new Set(), known: [] }).get(f)!;
      x.means.add(meaning(w.means));
      x.known.push(w.id);
    }
    const items = [...by].map(([form, x]) => ({ form, means: [...x.means], source: { known: x.known } as Source }));
    if (s.id === speaker) for (const m of e.mounds) if (m.name !== undefined && bare(m.name).length > 1) items.push({ form: bare(m.name), means: [meaning(`mound:${m.id}`)], source: { known: [], mound: m.id } });
    if (items.length < 20) continue;
    lists.push({ source: s.id, items: items.map((x) => x.source), list: { words: items.map(({ form, means }) => ({ form, means })), own: s.id === speaker } });
  }
  const meanings = [...meaningAt.keys()], M = meanings.length;

  // How likely each word means each of these things.
  const prior = new Float64Array(clans.length * M);
  const long = clans.map((c) => c.types.length - (classes.get(c.types[0]!) ?? 0) >= 2.5), names = long.filter(Boolean).length;
  const chances = chancesOf(meanings, clans.reduce((n, c) => n + c.count, 0));
  const clueOf = new Map(clues.map((c) => [c.clan, c]));
  clans.forEach((c, g) => {
    const own = prior.subarray(g * M, g * M + M);
    own.set(chances(c.count));
    meanings.forEach((m, k) => { if (m.startsWith('mound:')) own[k] = long[g] ? 0.5 / names : 0; });
    const clue = clueOf.get(c);
    if (!clue) return;
    // What stands beside it says more than how often it is written.
    const said = new Map<number, number>();
    let known = 0;
    for (const [m, p] of [...clue.means, ...[...clue.names].map(([x, p]) => [`mound:${x}`, p] as const)]) {
      known += CLUE * p;
      const k = meaningAt.get(m);
      if (k !== undefined) said.set(k, CLUE * p);
    }
    const left = Math.max(0.05, 1 - known);
    for (let k = 0; k < M; k++) own[k] = own[k]! * left + (said.get(k) ?? 0);
  });

  // What somebody has written down: of signs what they say, of words what they are. A sign may be written in several hands.
  const given: Given[] = [], had = new Set<number>();
  for (const [t, { value, hand }] of [...(o.notebook?.values ?? [])].sort((a, b) => Number(a[1].hand === 'pencil') - Number(b[1].hand === 'pencil'))) {
    const at = typeAt.get(whole.as.get(t) ?? t);
    if (value.t !== 'sound' || at === undefined || had.has(at) || bare(value.form) === '') continue;
    had.add(at);
    given.push({ sign: at, form: bare(value.form), sure: SAID[hand] });
  }
  const pins = new Map<number, number>(), pencilled = new Map<number, number>(), wordAt = new Map([...whole.keys].flatMap(([key, own]) => own.map((x) => [x, key] as const)));
  for (const q of o.notebook?.equations ?? []) {
    const g = clanOf.get(wordAt.get(q.word) ?? q.word), k = meaningAt.get(q.known !== undefined ? e.words[q.known]!.means : `mound:${q.mound}`);
    if (g === undefined || k === undefined) continue;
    const own = prior.subarray(g * M, g * M + M), sure = q.hand === 'ink' ? 0.95 : PENCILLED;
    for (let i = 0; i < M; i++) own[i]! *= 1 - sure;
    own[k]! += sure;
    (q.hand === 'ink' ? pins : pencilled).set(g, k);
  }
  const board: KeyBoard = {
    signs: typeAt.size, words, texts: Math.max(1, running.length), lists: lists.map((l) => l.list), means: M, prior, keeps: Float64Array.from(meanings, keeps), given, pins,
    rows: rowsOf(e, companyOf(), running, clanOf, clans, clueOf, pins, pencilled, meanings), labels: Int32Array.from(meanings, (m) => companyOf().at.get(labelOf(m)) ?? 0),
  };
  return { board, types: [...typeAt.keys()], entries, lists: lists.map(({ source, items }) => ({ source, items })), meanings, clans: clans.map((c) => c.members), why: clans.map((c) => clueOf.get(c)?.why ?? []) };
}

/** By how often a word is written, once, up to 3 times, up to 11 times, or oftener: the share of names, and of words that are too rare to be known by their company. */
const often = (count: number): 0 | 1 | 2 | 3 => (count === 1 ? 0 : count < 4 ? 1 : count < 12 ? 2 : 3);
const NAMES = [0.21, 0.19, 0.18, 0.06] as const;
const RARE = [0.05, 0.015, 0.005, 0.001] as const;
/** By how many signs it has, up to four: the chance that a word is the same word wherever it is written so. */
const SAME = [0.77, 0.77, 0.84, 0.87] as const;

/** The texts as rows of words, and per word the chances of everything that it may mean, whether somebody has told a word for that or not: by how often it is written, by what is known of it (`clues.ts`), and by what somebody has written down. */
function rowsOf(e: Evidence, c: Company, running: readonly Text[], clanOf: ReadonlyMap<string, number>, clans: readonly Clan[], clueOf: ReadonlyMap<Clan, Clue>, pins: ReadonlyMap<number, number>, pencilled: ReadonlyMap<number, number>, meanings: readonly string[]): Rows {
  const V = c.labels.length, K = c.kinds.length, usual = new Float64Array(clans.length * V), label = (m: string): number => c.at.get(labelOf(m)) ?? 0, number = label('number');
  const plain = c.labels.flatMap((m, a) => (a > 0 && a !== number && !m.startsWith('name:') ? [a] : [])), names = c.labels.flatMap((m, a) => (m.startsWith('name:') ? [a] : []));
  const numbers = [...NUMBERS.values()], all = clans.reduce((n, x) => n + x.count, 0), chances = chancesOf([...plain.map((a) => c.labels[a]!), ...numbers], all);
  const named = names.reduce((n, a) => n + c.share[a]!, 0);
  // Somebody's name may be that of a king or that of a shepherd.
  const under = new Map<string, [label: number, share: number][]>();
  c.labels.forEach((l, a) => { if (a > 0) (under.get(plainly(l)) ?? under.set(plainly(l), []).get(plainly(l))!).push([a, c.share[a]!]); });
  for (const x of under.values()) { const sum = x.reduce((n, [, share]) => n + share, 0); for (const y of x) y[1] /= sum; }
  const among = (m: string): readonly (readonly [label: number, share: number])[] => under.get(plainly(labelOf(m))) ?? [[0, 1]];
  clans.forEach((x, g) => {
    const own = usual.subarray(g * V, g * V + V), ps = chances(x.count), k = often(x.count), rest = (1 - NAMES[k] - RARE[k]) / ps.reduce((n, p) => n + p, 0);
    plain.forEach((a, i) => (own[a] = rest * ps[i]!));
    numbers.forEach((_, i) => (own[number]! += rest * ps[plain.length + i]!));
    for (const a of names) own[a] = (NAMES[k] * c.share[a]!) / named;
    own[0] = RARE[k];
    const clue = clueOf.get(x), said = [...(clue?.means ?? []), ...[...(clue?.names ?? [])].map(([m, p]) => [`mound:${m}`, p] as const)];
    const left = Math.max(0.05, 1 - said.reduce((n, [, p]) => n + CLUE * p, 0));
    for (let a = 0; a < V; a++) own[a]! *= left;
    for (const [m, p] of said) for (const [a, share] of among(m)) own[a]! += CLUE * p * share;
    const pin = pins.get(g) ?? pencilled.get(g), sure = pins.has(g) ? 1 : PENCILLED;
    if (pin !== undefined) { for (let a = 0; a < V; a++) own[a]! *= 1 - sure; for (const [a, share] of among(meanings[pin]!)) own[a]! += sure * share; }
    const sum = own.reduce((n, p) => n + p, 0);
    for (let a = 0; a < V; a++) own[a]! /= sum;
  });
  const first = new Float64Array(running.length * K);
  running.forEach((t, i) => {
    const figures = Math.min(3, t.words.filter((w) => w.figure).length), on = c.on(e.pieces[t.piece]!.support);
    for (let k = 0; k < K; k++) first[i * K + k] = on[k]! + 0.7 * figures * dlog(c.said[k * V + number]!);
  });
  return {
    texts: running.map((t) => Int32Array.from(t.words.filter((w) => !w.picture), (w) => (w.figure ? -1 : (clanOf.get(w.types.join('-')) ?? -1)))),
    labels: V, usual, same: Float64Array.from(clans, (x) => SAME[Math.min(SAME.length, x.types.length) - 1]!), behind: c.behind, before: c.before, kinds: K, said: c.said, first,
  };
}
