/**
 * The history stage. `makeHistory` runs six thousand years over a planet: land and peoples in steps of 25 years, towns,
 * rulers, wars and weather year by year. How the parts work together is told in docs/notes/history.md.
 */
import { Rng, silent, type Report } from '../kernel/index.ts';
import type { Planet } from '../planet/types.ts';
import { growPeople } from './demography.ts';
import { bringGod, godsOf, reviewPantheon } from './faith.ts';
import { Sim } from './sim.ts';
import { EPOCH_YEARS, POP_UNIT, SNAPSHOT_YEARS, type History, type HistoryOptions, type Snapshot } from './types.ts';
import { World } from './world.ts';

export * from './types.ts';
export { Chronicle } from './query.ts';
export { namingConcepts } from './naming.ts';

export function historyDefaults(seed: string): HistoryOptions {
  const rng = Rng.of(seed, 'history', 'span');
  const endYear = rng.between(5700, 6300);
  return { endYear, presentYear: endYear + rng.between(1900, 2600), founders: rng.between(12, 18) };
}

export function makeHistory(planet: Planet, options: Partial<HistoryOptions> = {}, report: Report = silent): History {
  const chosen: HistoryOptions = { ...historyDefaults(planet.seed), ...options };
  if (options.endYear !== undefined && options.presentYear === undefined) chosen.presentYear = chosen.endYear + 2200;
  report({ stage: 'history', frac: 0, note: 'surveying the land' });
  const w = new World(planet, chosen);
  const s = new Sim(w);
  s.contacts.record(w);
  snap(w);
  for (let year = 1; year <= chosen.endYear; year++) {
    w.year = year;
    if (year % EPOCH_YEARS === 0) epoch(s);
    s.weather.yearly(w);
    s.plagues.yearly();
    s.towns.yearly(w);
    s.states.yearly();
    s.wars.yearly();
    s.hordes.yearly();
    s.sky.yearly();
    s.ending.yearly();
    if (year % 10 === 0) s.rulers.claimants();
    if (year % SNAPSHOT_YEARS === 0) report({ stage: 'history', frac: year / chosen.endYear, note: `year ${year}`, payload: w.snapshots[w.snapshots.length - 1] });
  }
  s.ending.finish();
  s.rulers.finish();
  closeBooks(w);
  const { silence, last } = s.ending.silence();
  report({ stage: 'history', frac: 1 });
  return {
    options: chosen,
    landCells: w.geo.cell.slice(),
    communities: w.communities,
    settlements: w.settlements,
    polities: w.polities,
    persons: w.persons,
    deities: w.deities,
    traditions: w.traditions,
    techs: w.techs,
    routes: w.routes,
    contacts: w.contacts,
    events: w.events,
    snapshots: w.snapshots,
    climate: w.climate,
    doom: w.doom,
    silence,
    last,
  };
}

/** What changes too slowly to be asked about every year. */
function epoch(s: Sim): void {
  const { w } = s;
  growPeople(w, s.weather);
  s.arts.epoch(w, s.peoples);
  s.peoples.epoch(w);
  s.towns.epoch(w);
  s.trade.epoch(w, s.towns);
  s.states.epoch();
  s.hordes.epoch();
  s.letters.epoch();
  s.contacts.record(w);
  for (const f of w.liveFolks) reviewPantheon(w, f);
  carryGods(w);
  if (w.year % SNAPSHOT_YEARS === 0) snap(w);
}

/** Merchants who live abroad set up an altar; after a while the neighbours come too. */
function carryGods(w: World): void {
  for (const t of w.liveTowns)
    for (const q of t.rec.quarters) {
      if (q.to >= 0 || q.comm === t.people || !w.folk(q.comm).alive || !w.chance(0.035, 'altar', t.id, q.home, w.year)) continue;
      const home = w.town(q.home);
      const gods = godsOf(w, q.comm);
      const god = gods.includes(home.rec.patron) ? home.rec.patron : gods[0];
      if (god !== undefined) bringGod(w, god, q.comm, t, [], 0.1);
    }
}

function snap(w: World): void {
  const pop = new Uint16Array(w.geo.n);
  for (let i = 0; i < w.geo.n; i++) pop[i] = Math.min(65_535, Math.ceil(w.pop[i]! / POP_UNIT));
  // Before there are states every map of states is the same empty map.
  const last = w.snapshots[w.snapshots.length - 1];
  const empty = w.polity.every((p) => p < 0);
  const shot: Snapshot = { year: w.year, comm: w.comm.slice(), polity: empty && last && last.polity.every((p) => p < 0) ? last.polity : w.polity.slice(), pop };
  w.snapshots.push(shot);
}

/** Close whatever is still open when the record stops. */
function closeBooks(w: World): void {
  const end = w.options.endYear;
  for (const p of w.polities) for (const x of p.writing) if (x.to < 0) x.to = p.ended >= 0 ? p.ended : end;
  for (const t of w.traditions) if (t.ended < 0) t.ended = end;
}
