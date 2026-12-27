import type { EventId, HEvent } from '../../../history/types.ts';
import { causes, effects, sentence, titleOf, townNear } from '../events.ts';
import { about, toward } from '../prose.ts';
import { glue, plainText, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import { repaid } from '../remains.ts';
import type { Teller } from '../teller.ts';
import { marked } from './places.ts';
import { warOf, warSheet } from './war.ts';

/** What somebody may have written about: the rest is known only to whoever sees the whole of a world. */
const TOLD: ReadonlySet<HEvent['t']> = new Set(['battle', 'siege', 'sack', 'conquest', 'treaty', 'raid', 'rebellion', 'marriage', 'reform', 'accession', 'building', 'founding', 'flood', 'famine', 'plague', 'quake', 'eclipse', 'comet', 'newstar', 'cult', 'deportation', 'tribute']);

export function eventSheet(t: Teller, id: EventId): SheetModel {
  const w = t.world;
  const c = w.chronicle;
  const e = c.event(id);
  // A war and its beginning are one page, whichever of the two one asks about.
  if (e.t === 'war') return { ...warSheet(t, e.war), kind: 'event', id };
  const cells = c.placesOf(e);
  const title = plainText(titleOf(t, e));

  const opening: Rich[] = [glue(`${e.year}. `, sentence(t, e))];
  const where = whereWas(t, e);
  if (where) opening.push(where);
  const war = 'war' in e && e.war >= 0 ? warOf(w, e.war) : undefined;
  if (war) opening.push(rich`It belongs to ${{ to: 'war', id: war.war, text: `the war of ${plainText(titleOf(t, war)).replace('The war of ', '')}` }}, which began in ${war.year}.`);

  const parts: Part[] = [];
  if (e.t === 'erasure') {
    const back = repaid(t, e);
    if (back.length > 0) opening.push(back);
    parts.push({ t: 'later', head: 'Where the gap can still be seen', ask: { query: 'voices', args: { about: 'event', id } } });
  }
  if (TOLD.has(e.t) && w.history.traditions.some((x) => x.year <= e.year)) parts.push({ t: 'later', head: 'What was written about it', ask: { query: 'voices', args: { about: 'event', id } } });
  parts.push(causes(t, e), effects(t, e));

  const place = marked(w, cells, 1300);
  return { kind: 'event', id, title, opening, parts, ...(place ? { place } : {}), life: [e.year, e.year] };
}

/** Where it was, for events whose sentence names no town. */
function whereWas(t: Teller, e: HEvent): Rich | undefined {
  const w = t.world;
  if (e.t !== 'migration') return undefined;
  const a = townNear(w, e.from, e.year);
  const b = townNear(w, e.to, e.year);
  const spot = (n: NonNullable<typeof a>, cell: number): Rich => (n.km < 40 ? rich`near ${t.town(n.town)}` : rich`${about(n.km)} km ${toward(w, w.chronicle.town(n.town).cell, cell)} of ${t.town(n.town)}`);
  if (!a || !b || a.km > 1500 || b.km > 1500) return undefined;
  return rich`They had lived ${spot(a, e.from)}; they settled ${spot(b, e.to)}.`;
}

