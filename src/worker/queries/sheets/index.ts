/** The sheet about a thing: everything there is to say about it, as sentences and small drawings. */
import type { World } from '../../../world.ts';
import { query } from '../query.ts';
import type { Kind, SheetModel } from '../rich.ts';
import { Teller } from '../teller.ts';
import { eventSheet } from './event.ts';
import { landmarkSheet } from './landmark.ts';
import { peopleSheet } from './people.ts';
import { personSheet } from './person.ts';
import { stateSheet } from './state.ts';
import { townSheet } from './town.ts';
import { worldSheet } from './world.ts';

/** One line for every kind that has a sheet. `src/ui/router.ts` lists the same kinds: what is not there is no link. */
const SHEETS: Partial<Record<Kind, { many(w: World): number; make(t: Teller, id: number): SheetModel }>> = {
  world: { many: () => 1, make: worldSheet },
  people: { many: (w) => w.history.communities.length, make: peopleSheet },
  town: { many: (w) => w.history.settlements.length, make: townSheet },
  state: { many: (w) => w.history.polities.length, make: stateSheet },
  person: { many: (w) => w.history.persons.length, make: personSheet },
  event: { many: (w) => w.history.events.length, make: eventSheet },
  landmark: { many: (w) => w.planet.landmarks.length, make: landmarkSheet },
};

export interface About {
  kind: Kind;
  id: number;
  /** The year the reader looks at: names are those of its century, and one part of a sheet tells how things stand in it. */
  year: number;
}

/** Null when there is no such thing in this world: an address may have been written by hand. */
export const sheet = query('tongues', (w: World, { kind, id, year }: About): SheetModel | null => {
  const s = SHEETS[kind];
  return s && id < s.many(w) ? s.make(new Teller(w, year), id) : null;
});
