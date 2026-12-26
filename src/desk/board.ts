/**
 * What lies on the desk as a board for `key.ts`: the words of one script in all its spellings, everything that was told, by
 * list, and what is known of each word before a sign is read. That is little, but it is not nothing: how often it is
 * written, what stands beside it, where it was found (`clues.ts`), and what archives talk about anywhere (`common.ts`).
 */
import { dexp, dlog, dpow } from '../kernel/index.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { bare } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { gather, type Pool } from './clues.ts';
import { commonness } from './common.ts';
import type { Whole } from './hands.ts';
import type { KeyBoard, KeyList, KeyWord } from './key.ts';
import type { Entry } from './lexis.ts';
import { rowHeard } from './rhyme.ts';
import { OWN, openings, placesOf, verseOf } from './song.ts';
import type { Evidence, KnownId, MoundId, TypeId } from './types.ts';

/** What an item of a list is: words that were told, or the name of a mound. */
export interface Source {
  known: KnownId[];
  mound?: MoundId;
}

export interface Laid {
  board: KeyBoard;
  /** Sign types by number, and the entries by number. */
  types: TypeId[];
  entries: readonly Entry[];
  /** Per list whose it is, and what its items are. */
  lists: { source: number; items: Source[] }[];
  /** Meanings by number: keys of the dictionary, or `mound:3`. */
  meanings: string[];
  clans: readonly Entry[][];
}

/** How far the number of uses of a word may be from what one expects of its meaning, in e-folds. */
const SPREAD = 1.4;
/** How much of what clues say is believed. */
const CLUE = 0.9;

/** The chance that a language still has the word for this after two or three thousand years. */
const keeps = (means: string): number => (means.startsWith('mound:') ? 0.85 : hasConcept(means) ? 0.22 + 0.5 * concept(means).keep : 0.4);

export function boardOf(e: Evidence, whole: Whole, pool: Pool, o: { sources?: readonly number[] } = {}): Laid {
  const { entries, running, rows } = whole;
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
  const heard = rowHeard(e);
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
  const prior = new Float64Array(words.length * M);
  const N = clans.reduce((n, c) => n + c.count, 0);
  const long = clans.map((c) => c.types.length - (classes.get(c.types[0]!) ?? 0) >= 2.5);
  const share = new Float64Array(clans.length * M);
  meanings.forEach((m, k) => {
    if (m.startsWith('mound:')) {
      const n = long.reduce((a, x) => a + Number(x), 0);
      long.forEach((x, g) => { if (x) share[g * M + k] = 0.5 / Math.max(1, n); });
      return;
    }
    const expected = N * commonness(m);
    const weight = clans.map((c) => dexp(-dpow(dlog(c.count + 0.5) - dlog(expected + 0.5), 2) / (2 * SPREAD * SPREAD)));
    const all = weight.reduce((a, b) => a + b, 0);
    const met = 1 - dexp(-0.8 * expected);
    weight.forEach((x, g) => { share[g * M + k] = (met * x) / all; });
  });
  const clueOf = new Map(clues.map((c) => [clans.indexOf(c.clan), c]));
  clans.forEach((_, g) => {
    const own = share.subarray(g * M, g * M + M);
    let sum = own.reduce((a, b) => a + b, 0);
    // Persons, titles, and all that nobody told: at least so much is left.
    if (sum > 0.75) { for (let k = 0; k < M; k++) own[k]! *= 0.75 / sum; sum = 0.75; }
    const clue = clueOf.get(g);
    if (!clue) return;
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
  words.forEach((w, i) => prior.set(share.subarray(w.clan * M, w.clan * M + M), i * M));

  const spoken = heard && lists.some((l) => l.source === heard.source) ? heard : undefined;
  const good = rows.filter((r) => r.signs.length >= 4);
  let song: KeyBoard['song'];
  if (spoken && good.length > 0) {
    const verse = verseOf(spoken.lines, e.words.filter((w) => w.source === spoken.source).map((w) => w.form));
    const places = placesOf(good);
    const signs = Int32Array.from(places.row, (r, p) => (r < 0 ? -1 : good[r]!.signs[places.at[p]!]! < 0 ? -1 : sign(good[r]!.signs[places.at[p]!]!)));
    song = { beats: spoken.lines.flat().map(bare), verse, places, signs, opens: openings(good), ways: OWN };
  }
  const board: KeyBoard = { signs: typeAt.size, words, texts: Math.max(1, running.length), lists: lists.map((l) => l.list), means: M, prior, keeps: Float64Array.from(meanings, keeps), ...(song ? { song } : {}) };
  return { board, types: [...typeAt.keys()], entries, lists: lists.map(({ source, items }) => ({ source, items })), meanings, clans: clans.map((c) => c.members) };
}
