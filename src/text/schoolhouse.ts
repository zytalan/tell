/**
 * Schools as houses: where somebody taught, for how long, and when a new floor was laid over what the pupils had left on the
 * old one. The texts plan the lessons by it, and whoever digs there finds the benches in the same place, so it depends on
 * nothing but the history.
 */
import { dpow } from '../kernel/index.ts';
import type { EventId, SettlementId } from '../history/types.ts';
import { ripe } from './desk.ts';
import type { Lore, Span } from './lore.ts';

export interface SchoolHouse {
  /** Unique in the town. The names of its teacher and its pupils begin with it. */
  key: string;
  tradition: number;
  from: number;
  /** The year of the last lesson. */
  to: number;
  /** Years at the end of which the floor was full of sherds and a new one was laid; the last of them is `to`. */
  floors: number[];
  /** The town burned over the last class. */
  end?: EventId;
}

/** Years in which one teacher follows another. */
const GENERATION = 40;
/** Teachers who may work side by side in a capital. */
const SIDE_BY_SIDE = 3;
/** Share of all schools that were not swept out in the end. Of the others nothing is left, and nothing is said. */
const LEFT = 0.07;

/** Whose writing a town uses in a year. */
const writing = (lore: Lore, town: SettlementId, year: number): Span | undefined => lore.spans(town).filter((x) => x.from <= year && year < x.to).pop();

/** How much of a place of learning a town is, 0..1. */
export function learning(lore: Lore, town: SettlementId, year: number): number {
  if (lore.seat(town, year)) return 1;
  const people = lore.ch.populationOf(town, year);
  const span = writing(lore, town, year);
  if (span && lore.tradition(span.tradition).purpose === 'ritual') return 0.7;
  return people > 6000 ? 0.75 : people > 2500 ? 0.3 : 0.06;
}

/** The schools of a town whose floors stayed as they were, in the order in which they opened. */
export function schoolsOf(lore: Lore, town: SettlementId): SchoolHouse[] {
  const out: SchoolHouse[] = [];
  const fires = lore.ch.eventsOfTown(town).filter((e) => e.t === 'sack' && e.burned);
  const { abandoned } = lore.ch.town(town);
  for (const span of lore.spans(town))
    for (let block = Math.floor(span.from / GENERATION); block * GENERATION < span.to; block++)
      for (let k = 0; k < SIDE_BY_SIDE; k++) {
        const rng = lore.rng.fork('school', town, block, k);
        const from = block * GENERATION + rng.int(GENERATION);
        // Where one tradition follows another the new one has the school.
        if (from < span.from || from > span.to - 4 || writing(lore, town, from) !== span || !ripe(lore, span.tradition, 'school', from)) continue;
        const use = learning(lore, town, from);
        if (!rng.fork('kept').chance(LEFT * (k === 0 ? use : use < 1 ? 0 : dpow(0.5, k)))) continue;
        const last = Math.min(from + rng.fork('years').between(17, 45), span.to - 1, abandoned < 0 ? Infinity : abandoned - 1);
        const fire = fires.find((e) => e.year > from + 2 && e.year <= last);
        const to = fire?.year ?? last;
        const floors: number[] = [];
        for (let y = to; y > from; y -= rng.fork('floor', floors.length).between(8, 16)) floors.unshift(y);
        out.push({ key: `school${block * GENERATION}.${k}`, tradition: span.tradition, from, to, floors: floors.slice(-4), ...(fire ? { end: fire.id } : {}) });
      }
  return out.sort((a, b) => a.from - b.from || (a.key < b.key ? -1 : 1));
}
