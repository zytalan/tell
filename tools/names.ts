/** What the speaker would answer if asked for the names of months and gods: the desk of a player who asks that too. */
import type { Evidence, KnownName, Student } from '../src/desk/index.ts';
import { distanceKm } from '../src/planet/grid.ts';
import type { NameRef } from '../src/history/types.ts';
import type { Form } from '../src/tongue/types.ts';
import { tokenOf, type Kept } from './evidence.ts';
import { loadTongues } from './tongues.ts';

export interface Asked { months?: number; gods?: number; /** Names of so many more towns around, as a map of the wider country would have them. */ towns?: number }

/** `asked`: how many names of each kind, in the order in which the speaker tells them (seven months an evening, five gods). */
export function withNames(seed: string, k: Kept, asked: Asked): Evidence {
  const e = k.evidence;
  const { planet, tongues, history: h } = loadTonguesOnce(seed);
  const now = h.options.presentYear;
  const speech = tongues.speech(tongues.lectOf(h.last, now), now);
  const source = Math.max(0, e.sources.findIndex((s) => s.kind === 'speaker'));
  const form = (r: NameRef): Form => speech.name(r).form;
  const last = h.communities[h.last]!;
  const names: KnownName[] = [
    ...last.calendar.monthNames.slice(0, asked.months ?? 0).map((_, id) => ({ source, form: form({ t: 'month', id, comm: h.last }), of: 'months' as const, is: `month ${id + 1}` })),
    ...(last.pantheon.at(-1)?.gods ?? []).slice(0, asked.gods ?? 0).map((id) => ({ source, form: form({ t: 'deity', id }), of: 'gods' as const, is: `for ${h.deities[id]!.domains.join(' and ')}` })),
  ];
  if (asked.towns) {
    // The nearest places that are not on the map of the concession yet.
    const here = h.settlements[k.truth.open().mounds[0]!]!.cell;
    const have = new Set(k.truth.open().mounds);
    const near = h.settlements.filter((s) => !have.has(s.id)).map((s) => ({ s, km: distanceKm(planet.grid, here, s.cell) })).sort((a, b) => a.km - b.km || a.s.id - b.s.id);
    for (const { s, km } of near.slice(0, asked.towns)) names.push({ source, form: form({ t: 'settlement', id: s.id }), of: 'mounds', is: `a place ${Math.round(km)} km away` });
  }
  return { ...e, names: names.filter((n, i) => names.findIndex((x) => x.of === n.of && x.form === n.form) === i) };
}

/** Whether a spelling in the texts is the name that is said so today. */
export function sameName(seed: string, k: Kept, texts: Student['texts'], key: string, today: Form): boolean {
  const { tongues, history: h } = loadTonguesOnce(seed);
  const now = h.options.presentYear;
  const speech = tongues.speech(tongues.lectOf(h.last, now), now);
  let yes = 0, no = 0;
  for (const t of texts) for (const w of t.words) {
    if (w.figure || w.picture || w.types.join('-') !== key) continue;
    const x = tokenOf(k, w);
    if (!x || x.share < 0.5) continue;
    if (x.token.name && speech.name(x.token.name).form === today) yes++;
    else no++;
  }
  return yes > no;
}

const kept = new Map<string, ReturnType<typeof loadTongues>>();
const loadTonguesOnce = (seed: string): ReturnType<typeof loadTongues> => kept.get(seed) ?? (kept.set(seed, loadTongues(seed)), kept.get(seed)!);
