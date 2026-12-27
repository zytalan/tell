import { EPOCH_YEARS, POP_UNIT, SNAPSHOT_YEARS, type CommId, type Doom, type HEvent } from '../../../history/types.ts';
import { lectsOf } from '../../../tongue/lects.ts';
import { spokenIn } from '../atlas.ts';
import { annals, clause, sentence } from '../events.ts';
import { about, count, heads, inWords, upper } from '../prose.ts';
import { glue, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { familyOf } from './places.ts';

const DOOMS: Record<Doom, string> = {
  plague: 'a sickness that came back again and again', drought: 'years without rain', winter: 'long winters under a dark sky', empire: 'the fall of a state that had swallowed all the others', 'sea-peoples': 'peoples who came over the sea', silting: 'harbours and canals that filled with silt', 'slow-forgetting': 'nothing in particular: fewer and fewer people learnt to write',
};

/** What nobody needs to be told of on the first page. */
const SMALL: ReadonlySet<HEvent['t']> = new Set(['split', 'adoption', 'accession', 'death', 'marriage', 'tribute', 'eclipse', 'raid']);

export function worldSheet(t: Teller): SheetModel {
  const w = t.world;
  const h = w.history;
  const c = w.chronicle;
  const p = w.planet;
  const { endYear, presentYear } = h.options;
  const y = Math.min(Math.max(0, t.year), endYear - 1);
  const { infos } = lectsOf(h, presentYear);
  const founders = h.communities.filter((x) => x.parent < 0).length;
  let land = 0;
  for (let i = 0; i < p.land.length; i++) land += p.land[i]!;

  const opening: Rich[] = [
    [`A world with ${Math.round((land / p.land.length) * 100)} parts of land in a hundred, ${inWords(founders)} peoples to begin with, and six thousand years in which they parted, met, fought and wrote. The ${infos.length} languages ever spoken here all go back to those ${inWords(founders)}.`],
  ];
  const first = h.events.find((e) => e.t === 'writing');
  const last = h.events.findLast((e) => e.t === 'silence');
  if (first) opening.push(rich`In ${first.year} ${clause(t, first)}${last ? rich`; in ${last.year} ${clause(t, last)}` : ''}.`);
  opening.push(rich`What ended the written world, between ${h.doom.from} and ${h.doom.to}, was ${DOOMS[h.doom.kind]}. In ${presentYear} one language is left, that of the ${t.people(h.last)}.`);

  const parts: Part[] = [{ t: 'later', head: 'Where to begin', ask: { query: 'voices', args: { about: 'world', id: 0 } } }];
  // Counted at the same years as the curve under the map, or the two would not agree.
  const spoken = spokenIn(infos, Math.floor(t.year / EPOCH_YEARS) * EPOCH_YEARS);
  const alive = c.peoplesAt(y);
  const towns = c.townsAt(y);
  const states = c.statesAt(y);
  const shot = c.snapshotAt(y);
  const byPeople = new Map<CommId, number>();
  let total = 0;
  for (let i = 0; i < shot.pop.length; i++) {
    const n = shot.pop[i]! * POP_UNIT;
    total += n;
    const x = shot.comm[i]!;
    if (x >= 0) byPeople.set(x, (byPeople.get(x) ?? 0) + n);
  }
  parts.push({ t: 'prose', head: `In ${t.year}`, text: [t.year < endYear ? [`${upper(heads(total))} people live on it, in ${towns.length === 0 ? 'no town at all' : count(towns.length, 'town')}${states.length > 0 ? ` and ${count(states.length, 'state')}` : ''}. They speak ${spoken} languages.`] : [`Nobody writes any more. ${upper(inWords(spoken))} ${spoken === 1 ? 'language is' : 'languages are'} left.`]] });

  parts.push({
    t: 'curve', head: 'How many people there were', from: h.snapshots[0]!.year, step: SNAPSHOT_YEARS, unit: 'people',
    values: h.snapshots.map((s) => {
      let n = 0;
      for (let i = 0; i < s.pop.length; i++) n += s.pop[i]!;
      return n * POP_UNIT;
    }),
    marks: h.events.filter((e) => e.t === 'plague' || e.t === 'eruption').sort((a, b) => b.weight - a.weight).slice(0, 4).sort((a, b) => a.year - b.year).map((e) => ({ year: e.year, event: e.id, text: e.t === 'plague' ? 'sickness' : 'eruption' })),
  });

  parts.push(annals(t, 'What everybody had heard of', h.events.filter((e) => !SMALL.has(e.t) && e.weight > 0.45), 14, 0.06));

  const largest = [...towns].sort((a, b) => c.populationOf(b, y) - c.populationOf(a, y)).slice(0, 12);
  if (largest.length > 0)
    parts.push({
      t: 'list', head: `The largest towns in ${y}`, show: 6,
      rows: largest.map((x) => ({ left: about(c.populationOf(x, y)), text: glue(t.town(x), c.stateOf(x, y) >= 0 ? rich`, in ${t.state(c.stateOf(x, y))}` : '') })),
    });
  const wide = states.map((x) => ({ x, n: c.townsOf(x, y).length })).sort((a, b) => b.n - a.n || a.x - b.x).slice(0, 12);
  if (wide.length > 0) parts.push({ t: 'list', head: `The largest states in ${y}`, show: 6, rows: wide.map(({ x, n }) => ({ left: `${n} ${n === 1 ? 'town' : 'towns'}`, text: rich`${t.state(x)}, of the ${t.people(c.rulingPeopleOf(x, y))}` })) });

  const families = new Map<CommId, { peoples: number; heads: number }>();
  for (const x of alive) {
    const f = familyOf(w, x, y);
    const s = families.get(f) ?? { peoples: 0, heads: 0 };
    s.peoples++;
    s.heads += byPeople.get(x) ?? 0;
    families.set(f, s);
  }
  parts.push({
    t: 'list', head: `Families of languages in ${y}`, show: 14,
    rows: [...families].sort((a, b) => b[1].heads - a[1].heads).map(([f, s]) => ({ left: `${Math.max(1, Math.round((s.heads / Math.max(1, total)) * 100))} in 100`, text: rich`${t.people(f)}, ${count(s.peoples, 'people', 'peoples')}` })),
  });

  parts.push({ t: 'list', head: 'Where people began to write', show: 6, rows: h.events.filter((e) => e.t === 'writing').map((e) => ({ left: String(e.year), text: sentence(t, e) })) });
  return { kind: 'world', id: 0, title: `The world ${p.seed}`, opening, parts };
}
