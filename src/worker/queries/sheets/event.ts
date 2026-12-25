import type { EventId, HEvent } from '../../../history/types.ts';
import { annals, effectsOf, sentence, titleOf, townNear } from '../events.ts';
import { about, toward } from '../prose.ts';
import { glue, plainText, rich, type Link, type Part, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { marked } from './places.ts';

/** What happened together with a war, and under it. */
const COURSE: ReadonlySet<HEvent['t']> = new Set(['battle', 'siege', 'sack', 'conquest', 'treaty', 'deportation', 'tribute', 'raid', 'erasure']);

export function eventSheet(t: Teller, id: EventId): SheetModel {
  const w = t.world;
  const c = w.chronicle;
  const e = c.event(id);
  const cells = c.placesOf(e);
  const title = plainText(titleOf(t, e));

  const opening: Rich[] = [glue(`${e.year}. `, sentence(t, e))];
  const where = whereWas(t, e);
  if (where) opening.push(where);
  const war = 'war' in e && e.t !== 'war' && e.war >= 0 ? c.eventsOfWar(e.war).find((x) => x.t === 'war') : undefined;
  if (war) opening.push(rich`It belongs to ${t.event(war.id, `the war of ${plainText(titleOf(t, war)).replace('The war of ', '')}`)}, which began in ${war.year}.`);

  const parts: Part[] = [];
  if (e.t === 'war') {
    const course = c.eventsOfWar(e.war).filter((x) => x.id !== id && COURSE.has(x.t));
    if (course.length > 0) parts.push(annals(t, 'How it went', course, 12, 0));
  }

  // Causes: the event's own first, then what lay behind them.
  const own = new Set(e.causes);
  const depth = new Map<number, number>();
  let edge = [...e.causes];
  for (let k = 1; k <= 3 && edge.length > 0; k++) {
    const next: number[] = [];
    for (const x of edge)
      if (!depth.has(x)) {
        depth.set(x, k);
        next.push(...c.event(x).causes);
      }
    edge = next;
  }
  const link = (x: HEvent, d: number): Link => ({ year: x.year, event: x.id, text: sentence(t, x), depth: d });
  const behind = [...depth].map(([x, d]) => ({ x: c.event(x), d })).sort((a, b) => (own.has(b.x.id) ? 1 : 0) - (own.has(a.x.id) ? 1 : 0) || b.x.weight - a.x.weight).slice(0, 9);
  if (behind.length > 0) parts.push({ t: 'chain', head: 'What led to it', links: behind.sort((a, b) => a.x.year - b.x.year || a.x.id - b.x.id).map(({ x, d }) => link(x, d)) });
  else parts.push({ t: 'prose', head: 'What led to it', text: [[UNCAUSED[e.t] ?? 'Nothing that a chronicle would name.']] });

  const after = effectsOf(w, id);
  if (after.length > 0) {
    const chosen = [...after].sort((a, b) => b.weight - a.weight || a.id - b.id).slice(0, 10).sort((a, b) => a.year - b.year || a.id - b.id);
    parts.push({ t: 'chain', head: after.length > chosen.length ? `What came of it, the ${chosen.length} weightiest of ${after.length}` : 'What came of it', links: chosen.map((x) => link(x, 1)) });
  } else parts.push({ t: 'prose', head: 'What came of it', text: [['Nothing further that anybody could have pointed to.']] });

  const place = marked(w, cells, 1300);
  return { kind: 'event', id, title, opening, parts, ...(place ? { place } : {}), life: [e.year, e.t === 'war' ? e.endYear : e.year] };
}

const UNCAUSED: Partial<Record<HEvent['t'], string>> = {
  quake: 'Nothing anybody did. The ground is restless there.', eruption: 'Nothing anybody did.', eclipse: 'Nothing anybody did: the moon and the sun keep their own time.', comet: 'Nothing anybody did.', newstar: 'Nothing anybody did.', death: 'Age, or a sickness that no chronicle names.',
};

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

