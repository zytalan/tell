/**
 * What lies on the desk as a board for `key.ts`: the words of one script in all its spellings, everything that was told, by
 * list, what is known of each word before a sign is read, and what the notebook says. Of the words that is little, but it is
 * not nothing: how often it is written, what stands beside it, where it was found (`clues.ts`), and what archives talk about
 * anywhere (`common.ts`).
 */
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { bare } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { gather, type Pool } from './clues.ts';
import { chancesOf } from './common.ts';
import type { Whole } from './hands.ts';
import type { Given, KeyBoard, KeyList, KeyWord } from './key.ts';
import type { Entry } from './lexis.ts';
import type { Evidence, Hand, KnownId, MoundId, Notebook, TypeId } from './types.ts';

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
  const pins = new Map<number, number>(), wordAt = new Map([...whole.keys].flatMap(([key, own]) => own.map((x) => [x, key] as const)));
  for (const q of o.notebook?.equations ?? []) {
    const g = clanOf.get(wordAt.get(q.word) ?? q.word), k = meaningAt.get(q.known !== undefined ? e.words[q.known]!.means : `mound:${q.mound}`);
    if (g === undefined || k === undefined) continue;
    const own = prior.subarray(g * M, g * M + M), sure = q.hand === 'ink' ? 0.95 : PENCILLED;
    for (let i = 0; i < M; i++) own[i]! *= 1 - sure;
    own[k]! += sure;
    if (q.hand === 'ink') pins.set(g, k);
  }
  const board: KeyBoard = { signs: typeAt.size, words, texts: Math.max(1, running.length), lists: lists.map((l) => l.list), means: M, prior, keeps: Float64Array.from(meanings, keeps), given, pins };
  return { board, types: [...typeAt.keys()], entries, lists: lists.map(({ source, items }) => ({ source, items })), meanings, clans: clans.map((c) => c.members), why: clans.map((c) => clueOf.get(c)?.why ?? []) };
}
