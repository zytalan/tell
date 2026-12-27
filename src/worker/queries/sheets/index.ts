/** The sheet about a thing: everything there is to say about it, as sentences and small drawings. */
import type { World } from '../../../world.ts';
import { query } from '../query.ts';
import type { Kind, SheetModel } from '../rich.ts';
import { Teller } from '../teller.ts';
import { documentSheet, hasDocument } from './document.ts';
import { eventSheet } from './event.ts';
import { godSheet } from './god.ts';
import { languageSheet } from './language.ts';
import { landmarkSheet } from './landmark.ts';
import { hasLaw, lawSheet } from './law.ts';
import { peopleSheet } from './people.ts';
import { personSheet } from './person.ts';
import { scriptSheet } from './script.ts';
import { signSheet } from './sign.ts';
import { stateSheet } from './state.ts';
import { townSheet } from './town.ts';
import { warOf, warSheet } from './war.ts';
import { hasWord, wordSheet } from './word.ts';
import { worldSheet } from './world.ts';

/** One line for every kind that has a sheet. `src/ui/router.ts` lists the same kinds: what is not there is no link. */
const SHEETS: Partial<Record<Kind, { has(w: World, id: number): boolean; make(t: Teller, id: number): SheetModel }>> = {
  world: { has: (_, id) => id === 0, make: worldSheet },
  people: { has: (w, id) => id < w.history.communities.length, make: peopleSheet },
  town: { has: (w, id) => id < w.history.settlements.length, make: townSheet },
  state: { has: (w, id) => id < w.history.polities.length, make: stateSheet },
  person: { has: (w, id) => id < w.history.persons.length, make: personSheet },
  event: { has: (w, id) => id < w.history.events.length, make: eventSheet },
  war: { has: (w, id) => warOf(w, id) !== undefined, make: warSheet },
  god: { has: (w, id) => id < w.history.deities.length, make: godSheet },
  landmark: { has: (w, id) => id < w.planet.landmarks.length, make: landmarkSheet },
  word: { has: hasWord, make: wordSheet },
  language: { has: (w, id) => id < w.tongues.archive.infos.length, make: languageSheet },
  law: { has: hasLaw, make: lawSheet },
  script: { has: (w, id) => id < w.scripts.scripts.length, make: scriptSheet },
  document: { has: hasDocument, make: documentSheet },
  sign: { has: (w, id) => w.scripts.sign(id) !== undefined, make: signSheet },
};

export interface About {
  kind: Kind;
  id: number;
  /** The year the reader looks at: names are those of its century, and one part of a sheet tells how things stand in it. */
  year: number;
}

/** Null when there is no such thing in this world: an address may have been written by hand. */
export const sheet = query(({ kind }: About) => (kind === 'script' || kind === 'sign' || kind === 'document' ? 'scripts' : 'tongues'), (w: World, { kind, id, year }: About): SheetModel | null => {
  const s = SHEETS[kind];
  return s?.has(w, id) ? s.make(new Teller(w, year), id) : null;
});
