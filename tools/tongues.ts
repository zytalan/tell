/** Languages for commands, kept on disk like planet and history, and what the commands about them have in common. */
import { dehydrateTongues, hydrateTongues, makeTongues, type Babel } from '../src/tongue/index.ts';
import { realise } from '../src/tongue/grammar/index.ts';
import type { LectId, WordToken } from '../src/tongue/index.ts';
import { SENTENCES, SENTENCE_NAMES } from '../src/tongue/sentences.ts';
import type { History, NameRef } from '../src/history/index.ts';
import type { Planet } from '../src/planet/index.ts';
import { cached, loadHistory } from './world.ts';

export function loadTongues(seed: string): { planet: Planet; history: History; tongues: Babel } {
  const { planet, history } = loadHistory(seed);
  const dry = cached(`tongues-${seed}`, ['kernel', 'planet', 'history', 'tongue'], () => dehydrateTongues(makeTongues(planet, history)));
  return { planet, history, tongues: hydrateTongues(dry, planet, history) };
}

/** "Tarami 31": the people that speaks it and the number of the lect. */
export const lectName = (t: Babel, lect: LectId): string => `${t.peopleName(t.lects[lect]!.comm)} ${lect}`;

/** How the speech of a people came to its end. */
export function fate(t: Babel, lect: LectId): string {
  const { comm, died } = t.lects[lect]!;
  if (died < 0) return 'still spoken';
  const c = t.history.communities[comm]!;
  const next = t.archive.infos.find((i) => i.comm === comm && i.substrate?.lect === lect);
  if (next) return `given up in ${died} for that of the ${t.peopleName(t.lects[next.parent]!.comm)}`;
  if (c.died >= 0 && c.died - 1 <= died) return c.fate === 'absorbed' ? `gone in ${died}, its speakers now among the ${t.peopleName(c.absorbedBy ?? comm)}` : `gone with its people in ${died}`;
  return `last spoken in ${died}`;
}

/** Text in columns: the widest entry of each decides, combining marks do not count. */
export function columns(rows: readonly (readonly string[])[], gap = 2): string {
  const width = (s: string): number => [...s.normalize('NFD').replace(/[\u0300-\u036f\u1dc4-\u1dff\u0361]/g, '')].length;
  const widths: number[] = [];
  for (const r of rows) r.forEach((x, i) => (widths[i] = Math.max(widths[i] ?? 0, width(x))));
  return rows.map((r) => r.map((x, i) => (i === r.length - 1 ? x : x + ' '.repeat(widths[i]! - width(x) + gap))).join('')).join('\n');
}

/**
 * Who is who in the sentences of `src/tongue/sentences.ts` when they are said in a real language: a king of that people
 * and his father, a woman, a merchant, two of its towns, a people next door and the first of its gods, as near to the
 * year as there are any. In the order of `SENTENCE_NAMES`.
 */
export function castOf(t: Babel, lect: LectId, year: number): NameRef[] {
  const { communities, persons, polities, settlements, contacts } = t.history;
  const line: number[] = [];
  for (let l: number = lect; l >= 0; l = t.lects[l]!.parent) line.push(t.lects[l]!.comm);
  /** The best of a list by a mark; the lowest number wins among equals. */
  const best = <T>(list: readonly T[], mark: (x: T) => number): T | undefined => {
    let out: T | undefined;
    let most = -Infinity;
    for (const x of list) {
      const m = mark(x);
      if (m > most) [out, most] = [x, m];
    }
    return out;
  };
  const last = <T extends { from: number }>(list: readonly T[]): T | undefined => list.filter((x) => x.from <= year).at(-1);
  // One's own people first, then those one comes from; of these the ones that lived last.
  const mine = (comm: number, when: number): number => (line.includes(comm) && when <= year ? when - 20_000 * line.indexOf(comm) : -Infinity);
  const person = (mark: (p: (typeof persons)[number]) => number): number | undefined => best(persons, (p) => mark(p) + mine(p.comm, p.born))?.id;

  const reigns = polities.flatMap((p) => p.reigns.filter((r) => persons[r.person]!.sex === 'm').map((r) => ({ ...r, comm: persons[r.person]!.comm })));
  const king = best(reigns, (r) => mine(r.comm, r.from) + (persons[r.person]!.father >= 0 ? 300 : 0))?.person ?? person((p) => (p.sex === 'm' ? 0 : -Infinity)) ?? 0;
  const father = persons[king]!.father >= 0 ? persons[king]!.father : (person((p) => (p.sex === 'm' && p.id !== king ? 0 : -Infinity)) ?? king);
  const woman = person((p) => (p.sex === 'f' ? 0 : -Infinity)) ?? king;
  const merchant = person((p) => (p.sex === 'm' && p.id !== king && p.id !== father ? (p.roles.some((r) => r.role === 'merchant') ? 400 : 0) : -Infinity)) ?? king;
  const towns = settlements
    .map((s) => ({ id: s.id, mark: mine(last(s.people)?.comm ?? -1, s.founded) + 20 * Math.log2(1 + (s.population[Math.min(s.population.length - 1, Math.floor((year - s.founded) / 25))] ?? 0)) }))
    .filter((s) => s.mark > -Infinity)
    .sort((a, b) => b.mark - a.mark || a.id - b.id);
  const next = contacts[Math.max(0, Math.min(contacts.length - 1, Math.floor(year / 25)))]!.contacts.filter((c) => c.kind === 'neighbour' && (c.a === line[0] || c.b === line[0]));
  const near = best(next, (c) => c.intensity);
  const own = communities[line[0]!]!;
  return [
    { t: 'person', id: king },
    { t: 'person', id: father },
    { t: 'person', id: woman },
    { t: 'person', id: merchant },
    { t: 'settlement', id: towns[0]?.id ?? 0 },
    { t: 'settlement', id: towns[1]?.id ?? towns[0]?.id ?? 0 },
    { t: 'people', id: near ? (near.a === line[0] ? near.b : near.a) : own.id },
    { t: 'deity', id: last(own.pantheon)?.gods[0] ?? own.pantheon[0]?.gods[0] ?? 0 },
  ];
}

/** The same sentence about others: every name replaced by the one that stands beside it in `cast`. */
export function recast<T>(u: T, cast: readonly (readonly [NameRef, NameRef])[]): T {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (x === null || typeof x !== 'object') return x;
    const o = x as Record<string, unknown>;
    if (o.t === 'name' && o.ref) {
      const ref = o.ref as NameRef & { id: number };
      return { ...o, ref: cast.find(([a]) => a.t === ref.t && (a as { id: number }).id === ref.id)?.[1] ?? ref };
    }
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
  };
  return walk(u) as T;
}

/** All example sentences as they are said in a language, about people and places it knows. */
export function sentences(t: Babel, lect: LectId, year: number): WordToken[][] {
  const cast = castOf(t, lect, year);
  const names = SENTENCE_NAMES.map(([ref], i) => [ref, cast[i]!] as const);
  const speech = t.speech(lect, year);
  return SENTENCES.map(({ u }) => realise([recast(u, names)], speech));
}
