/** The text stage, first half: who wrote what, when and why, and what it says. See docs/notes/text.md. */
import type { History, SettlementId } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { accounts } from './accounts.ts';
import { courts } from './courts.ts';
import { orders } from './orders.ts';
import { treaties } from './treaties.ts';
import { laws } from './laws.ts';
import { chronicles } from './chronicles.ts';
import { Desk, type Note } from './desk.ts';
import { translate, type Names } from './english.ts';
import { Folk } from './folk.ts';
import { Usage } from './formulary.ts';
import { gifts } from './gifts.ts';
import { households } from './households.ts';
import { kings } from './kings.ts';
import { Lore } from './lore.ts';
import { merchants } from './merchants.ts';
import { myths } from './myths.ts';
import { plainNames } from './names.ts';
import { recipes } from './recipes.ts';
import { school } from './school.ts';
import { signs } from './signs.ts';
import { songs } from './songs.ts';
import { spells } from './spells.ts';
import { tombs } from './tombs.ts';
import { Page } from './page.ts';
import { walls } from './walls.ts';
import type { Composition, DocId, DocPlan, Writers } from './types.ts';

export { english, newContext, phrase, translate, type Context, type Names } from './english.ts';
export { lastStory, type LastStory } from './evenings.ts';
export { type Legend, type Motif } from './legend.ts';
export { legendOf } from './myths.ts';
export { plainNames } from './names.ts';
export * from './types.ts';

const TOWN = 65536;
const CHAPTERS = [accounts, households, merchants, kings, chronicles, courts, orders, treaties, laws, gifts, tombs, spells, songs, signs, school, recipes, walls, myths];

interface Shelf {
  desk: Desk;
  notes: Note[];
  numbers: Map<string, number>;
}

/**
 * Everybody who ever wrote anything. `names` says how names look in English; without it they are translated where they
 * mean something ("Salt-Hill").
 */
export function makeWriters(planet: Planet, history: History, names: Names = plainNames(planet, history)): Writers {
  const lore = new Lore(planet, history);
  const folk = new Folk(lore);
  const usage = new Usage(lore);
  const shelves = new Map<SettlementId, Shelf>();
  const plans = new Map<SettlementId, DocPlan[]>();

  const shelf = (town: SettlementId): Shelf => {
    let x = shelves.get(town);
    if (!x) {
      const desk = new Desk(lore, folk, usage, names, town);
      for (const chapter of CHAPTERS) chapter(desk);
      const notes = desk.notes.sort((a, b) => a.year - b.year || a.day - b.day || (a.key < b.key ? -1 : 1));
      x = { desk, notes, numbers: new Map(notes.map((n, i) => [n.key, i])) };
      shelves.set(town, x);
    }
    return x;
  };

  const plansOf = (town: SettlementId): DocPlan[] => {
    let out = plans.get(town);
    if (!out) {
      const { desk, notes } = shelf(town);
      out = notes.map((n, i) => {
        // The other town's shelf is made without looking at ours, so two treaties can point at each other.
        const twin = n.copy && shelf(n.copy.at).numbers.get(n.copy.key);
        return desk.plan(n, town * TOWN + i, twin === undefined ? undefined : n.copy!.at * TOWN + twin);
      });
      plans.set(town, out);
    }
    return out;
  };

  const compose = (plan: DocPlan): Composition => {
    const { desk, notes } = shelf(plan.at);
    const note = notes[plan.id % TOWN]!;
    const page = new Page();
    note.write(page, desk.scene(note));
    page.finish();
    return { utterances: page.utterances, english: translate(page.utterances, names, page.hearsay), title: page.title.charAt(0).toUpperCase() + page.title.slice(1), claims: page.claims, ...(page.lesson ? { lesson: true as const } : {}) };
  };

  return { plansOf, plan: (id: DocId) => plansOf(Math.floor(id / TOWN))[id % TOWN]!, compose };
}
