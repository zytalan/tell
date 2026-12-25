import type { CommId, Customs, Deity, HEvent, Lifeway } from '../../../history/types.ts';
import { POP_UNIT, SNAPSHOT_YEARS } from '../../../history/types.ts';
import type { CellId } from '../../../planet/types.ts';
import { lectsOf } from '../../../tongue/lects.ts';
import type { World } from '../../../world.ts';
import { annals, learnt } from '../events.ts';
import { country, DOMAINS, heads, inWords } from '../prose.ts';
import { glue, listed, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import { meaningOf, type Teller } from '../teller.ts';
import { familyOf, landmarkBy, placeOf } from './places.ts';

export const LIVED: Record<Lifeway, string> = { forager: 'hunters and gatherers', farmer: 'farmers', herder: 'herders', fisher: 'fishers' };
const BURIED: Record<Customs['burial'], string> = { inhumation: 'laid their dead in the earth', cremation: 'burned their dead', jar: 'buried their dead in jars', mound: 'raised mounds over their dead', exposure: 'left their dead to the birds' };
const HOUSES: Record<Customs['house'], string> = { round: 'round houses', rectangular: 'square houses', courtyard: 'houses around a courtyard', longhouse: 'long houses' };
const DESCENT: Record<Customs['descent'], string> = { patrilineal: 'counted descent through the father', matrilineal: 'counted descent through the mother', bilateral: 'counted descent through both parents' };
const RULED: Record<Customs['kingship'], string> = { dynastic: 'Rule went from parent to child', elective: 'They chose their rulers', divine: 'Their rulers were held to be gods', council: 'A council ruled them' };

/** The cells a people lived in at the picture nearest to a year. */
export function countryOf(w: World, comm: CommId, year: number): CellId[] {
  const s = w.chronicle.snapshotAt(year);
  const out: CellId[] = [];
  for (let i = 0; i < s.comm.length; i++) if (s.comm[i] === comm) out.push(w.history.landCells[i]!);
  return out;
}

/** Heads at every picture between two years. */
export function numbers(w: World, comm: CommId, from: number, to: number): { from: number; values: number[] } {
  const shots = w.history.snapshots.filter((s) => s.year >= from && s.year <= to);
  return {
    from: shots[0]?.year ?? from,
    values: shots.map((s) => {
      let n = 0;
      for (let i = 0; i < s.comm.length; i++) if (s.comm[i] === comm) n += s.pop[i]!;
      return n * POP_UNIT;
    }),
  };
}

/** The country most of these cells are. */
export function commonest(w: World, cells: readonly CellId[]): string {
  const n = new Map<string, number>();
  for (const c of cells) {
    const k = country(w.planet.biome[c]!);
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'the land';
}

/** Last year in which anybody spoke the language of a people, or undefined if somebody still does. */
function silent(w: World, comm: CommId): number | undefined {
  const { infos, spoken } = lectsOf(w.history, w.history.options.presentYear);
  const last = infos[spoken[comm]!.at(-1)!.lect]!;
  return last.died < 0 ? undefined : last.died;
}

export const HOW: Record<string, string> = { conquest: 'after they had been conquered', prestige: 'because it was the language of the great', assimilation: 'little by little', settlers: 'when settlers came among them' };

export function peopleSheet(t: Teller, id: CommId): SheetModel {
  const w = t.world;
  const h = w.history;
  const c = w.chronicle;
  const p = h.communities[id]!;
  const last = p.died < 0 ? h.options.endYear : p.died;
  const when = t.within(p.born, p.died);
  const seen = Math.min(Math.max(t.year, p.born), last - 1);
  const form = t.peopleForm(id);
  const cells = countryOf(w, id, seen);
  const events = c.eventsOfPeople(id);

  // Who they were.
  const way = p.lifeways.findLast((x) => x.from <= seen)?.way ?? p.lifeways[0]!.way;
  const family = familyOf(w, id, when);
  const beside = cells.length > 0 ? landmarkBy(w, middleCell(w, cells)) : undefined;
  const first: Rich = rich`${LIVED[way].charAt(0).toUpperCase()}${LIVED[way].slice(1)} of ${commonest(w, cells)}${beside ? rich` about ${NEAR[beside.kind] ?? ''}${t.landmark(beside.id, id)}` : ''}${p.parent >= 0 ? rich`, who parted from the ${t.people(p.parent)} in ${p.born}` : ', one of the peoples with whom history begins'}${family !== id && family !== p.parent ? rich` and spoke a language of the family of the ${t.people(family)}` : ''}.`;
  const gone = silent(w, id);
  const second: Rich =
    p.fate === 'absorbed' && p.absorbedBy !== undefined
      ? rich`By ${p.died} the last of them had become ${t.people(p.absorbedBy)}.`
      : p.died >= 0
        ? rich`They were gone by ${p.died}.`
        : gone === undefined
          ? rich`Theirs is the only language still spoken in ${h.options.presentYear}.`
          : rich`They outlived the last of the written world; their language fell silent in ${gone}.`;
  const opening: Rich[] = [glue(first, ' ', second)];

  const parts: Part[] = [{ t: 'prose', head: `In ${t.year}`, text: now(t, id, cells) }];
  const curve = numbers(w, id, p.born, last);
  if (curve.values.length > 2) parts.push({ t: 'curve', head: 'Their number', from: curve.from, step: SNAPSHOT_YEARS, values: curve.values, unit: 'people', marks: [] });

  const { customs } = p;
  const habits: Rich[] = [rich`They ${DESCENT[customs.descent]}, ${BURIED[customs.burial]}, lived in ${HOUSES[customs.house]} and counted by ${customs.numeralBase === 60 ? 'sixties' : `${inWords(customs.numeralBase)}s`}. ${RULED[customs.kingship]}.`];
  const gods = c.godsOf(id, seen).slice(0, 4);
  if (gods.length > 0) {
    const [first, ...others] = gods.map((g) => rich`${t.god(g, id)}, ${titleOfGod(h.deities[g]!)}`);
    habits.push(rich`${gods.length === 1 ? 'Their god was' : 'First among their gods was'} ${first}${others.length > 0 ? rich`; after ${h.deities[gods[0]!]!.sex === 'f' ? 'her' : 'him'} came ${others.flatMap((g, i) => (i === 0 ? g : [i === others.length - 1 ? ', and ' : ', ', ...g]))}` : ''}.`);
  }
  parts.push({ t: 'prose', head: 'Their ways', text: habits });

  // Speech.
  const shifts = p.speech.filter((s) => s.t === 'shift' && s.of !== undefined);
  const lect = w.tongues.lectOf(id, seen);
  const speech: Rich[] = [rich`${t.year >= p.born && (p.died < 0 || t.year < p.died) ? 'They speak' : 'They spoke'} ${t.language(lect)}${counted(w, lect)}.`];
  speech.push(...shifts.map((s) => rich`In ${s.from} they gave up ${t.language(w.tongues.lectOf(id, s.from - 1))} for the language of the ${t.people(s.of!)}${s.cause && HOW[s.cause] ? `, ${HOW[s.cause]}` : ''}.`));
  parts.push({ t: 'prose', head: 'Their language', text: speech });

  const daughters = h.communities.filter((x) => x.parent === id);
  if (p.parent >= 0 || daughters.length > 0)
    parts.push({
      t: 'kin', head: 'Mother and daughters', parents: p.parent >= 0 ? [t.people(p.parent)] : [], self: t.people(id).text, spouses: [],
      children: daughters.map((d) => t.people(d.id)), siblings: p.parent >= 0 ? h.communities.filter((x) => x.parent === p.parent).length - 1 : 0,
    });

  const techs = h.techs.filter((x) => x.comm === id).sort((a, b) => a.year - b.year);
  if (techs.length > 0)
    parts.push({ t: 'list', head: 'What they learnt', show: 6, rows: techs.map((x) => ({ left: String(x.year), text: x.from >= 0 ? rich`${learnt(x.tech)}, from the ${t.people(x.from)}` : rich`${learnt(x.tech)}, by themselves` })) });

  const skip: HEvent['t'][] = ['adoption', 'invention', 'split', 'shift'];
  const rest = events.filter((e) => !skip.includes(e.t));
  if (rest.length > 0) parts.push(annals(t, 'What happened to them', rest, 9));
  const place = placeOf(w, cells, 2400);
  return { kind: 'people', id, title: t.people(id).text, said: t.ipa(form), ...(meaningOf(form) ? { means: meaningOf(form)! } : {}), opening, parts, ...(place ? { place } : {}), life: [p.born, gone ?? h.options.presentYear] };
}

/** ", one of forty languages of its family" */
function counted(w: World, lect: number): string {
  const { infos } = w.tongues.archive;
  const n = infos.filter((x) => x.family === infos[lect]!.family).length;
  return n === 1 ? ', which has no relatives' : `, one of the ${inWords(n)} languages of its family`;
}

export const NEAR: Record<string, string> = { river: 'the river ', lake: 'the lake ', sea: 'the sea of ', gulf: 'the gulf of ', strait: 'the strait of ', island: 'the island of ', peak: 'the mountain ', volcano: 'the burning mountain ', range: 'the mountains of ', desert: 'the desert of ', plain: 'the plain of ', plateau: 'the high plain of ', forest: 'the forest of ', marsh: 'the marshes of ', cape: 'the cape of ', valley: 'the valley of ' };

/** "goddess of storm and rivers" */
export const titleOfGod = (d: Deity): string => `${d.sex === 'f' ? 'goddess' : 'god'} of ${listed(d.domains.map((x) => DOMAINS[x] ?? x)).join('')}`;

export function middleCell(w: World, cells: readonly CellId[]): CellId {
  const at = placeOf(w, cells)!.at;
  const g = w.planet.grid;
  let best = cells[0]!;
  let near = -2;
  for (const c of cells) {
    const d = at[0] * g.x[c]! + at[1] * g.y[c]! + at[2] * g.z[c]!;
    if (d > near) [near, best] = [d, c];
  }
  return best;
}

function now(t: Teller, id: CommId, cells: readonly CellId[]): Rich[] {
  const w = t.world;
  const c = w.chronicle;
  const p = w.history.communities[id]!;
  const y = t.year;
  if (y < p.born) return [[`They are not yet a people of their own.`]];
  if (p.died >= 0 && y >= p.died) return [[`Nobody calls himself one of them any more.`]];
  if (y >= w.history.options.endYear) return [[`Nobody writes of them any more.`]];
  let n = 0;
  for (const cell of cells) n += c.headcountAt(cell, y);
  const towns = c.townsAt(y).filter((x) => c.peopleOf(x, y) === id).sort((a, b) => c.populationOf(b, y) - c.populationOf(a, y));
  const states = c.statesAt(y).filter((x) => c.rulingPeopleOf(x, y) === id).sort((a, b) => c.townsOf(b, y).length - c.townsOf(a, y).length);
  const out: Rich[] = [];
  const where: Rich = towns.length === 0 ? [' and have no towns'] : towns.length === 1 ? rich` and have one town, ${t.town(towns[0]!)}` : rich` and live in ${inWords(towns.length)} towns, the largest of them ${listed(towns.slice(0, 3).map((x) => t.town(x)))}`;
  out.push(rich`They number ${heads(n)}${where}.`);
  if (states.length > 0) out.push(states.length === 1 ? rich`They rule the state of ${t.state(states[0]!)}.` : rich`They rule ${inWords(states.length)} states: ${listed(states.slice(0, 5).map((x) => t.state(x)))}${states.length > 5 ? ' among them' : ''}.`);
  const lords = [...new Set(towns.map((x) => c.stateOf(x, y)).filter((x) => x >= 0 && c.rulingPeopleOf(x, y) !== id))];
  if (lords.length > 0) out.push(rich`${states.length > 0 ? 'Some of them obey' : 'They obey'} ${listed(lords.slice(0, 3).map((x) => t.state(x)))}, where others rule.`);
  const around = c.contactsOf(id, y).filter((x) => x.kind === 'neighbour').sort((a, b) => b.intensity - a.intensity).map((x) => (x.a === id ? x.b : x.a));
  const near = [...new Set(around)].slice(0, 4);
  if (near.length > 0) out.push(rich`Their neighbours are the ${listed(near.map((x) => t.people(x)))}.`);
  return out;
}

