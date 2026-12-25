import type { CommId } from '../../../history/types.ts';
import type { LandmarkKind } from '../../../planet/types.ts';
import { about, an, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Part, type Ref, type Rich, type SheetModel } from '../rich.ts';
import { gloss, meaningOf, type Teller } from '../teller.ts';
import { placeOf } from './places.ts';

const SORT: Record<LandmarkKind, string> = {
  river: 'river', lake: 'lake', range: 'range of mountains', peak: 'mountain', volcano: 'burning mountain', desert: 'desert', plain: 'plain', plateau: 'high plain', forest: 'forest', marsh: 'marsh', sea: 'sea', gulf: 'gulf', strait: 'strait', island: 'island', cape: 'cape', valley: 'valley',
};

export function landmarkSheet(t: Teller, id: number): SheetModel {
  const w = t.world;
  const c = w.chronicle;
  const p = w.planet;
  const l = p.landmarks[id]!;
  const when = Math.min(Math.max(0, t.year), w.history.options.endYear - 1);

  // Who lives along it, and how many cells of it are theirs.
  const share = new Map<CommId, number>();
  const { adj, adjStart } = p.grid;
  for (const cell of l.cells)
    for (const x of new Set([cell, ...(p.land[cell] ? [] : adj.subarray(adjStart[cell]!, adjStart[cell + 1]!))])) {
      const comm = c.peopleAt(x, when);
      if (comm >= 0) share.set(comm, (share.get(comm) ?? 0) + 1);
    }
  const peoples = [...share].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([x]) => x);
  const main = peoples[0] ?? c.peoplesAt(when)[0]!;
  const lect = (x: CommId): ReturnType<Teller['form']> => t.form({ t: 'landmark', id }, x, t.within(w.history.communities[x]!.born, w.history.communities[x]!.died));
  const form = lect(main);

  const opening: Rich[] = [];
  const river = l.river !== undefined ? p.rivers[l.river] : undefined;
  if (river) {
    const mouth = river.cells.at(-1)!;
    const into = river.endsIn === 'river' && river.joins >= 0 ? p.landmarks.find((x) => x.river === river.joins) : p.landmarks.find((x) => (river.endsIn === 'lake' ? x.kind === 'lake' : x.kind === 'sea' || x.kind === 'gulf') && x.cells.includes(p.downstream[mouth]!));
    const ends: Rich = river.endsIn === 'sink' ? ['dries up in the plain'] : into ? rich`runs into the ${river.endsIn === 'river' ? '' : river.endsIn === 'lake' ? 'lake ' : `${into.kind} of `}${t.landmark(into.id, main)}` : [`runs into ${river.endsIn === 'river' ? 'another river' : `the ${river.endsIn}`}`];
    opening.push(rich`A river ${about(river.lengthKm)} km long. It rises ${about(Math.max(0, p.elevation[river.cells[0]!]!))} m above the sea and ${ends}.`);
  } else {
    const traits = l.traits.map(gloss).filter((x) => x !== 'big');
    const size = l.cells.length * ((4 * Math.PI * p.grid.radiusKm ** 2) / p.grid.count);
    const wide = l.kind === 'peak' || l.kind === 'volcano' ? `, ${about(Math.max(0, p.elevation[l.centre]!))} m high` : l.kind === 'cape' || l.kind === 'strait' ? '' : `, ${about(2 * Math.sqrt(size / Math.PI))} km across`;
    opening.push(rich`${upper(an(SORT[l.kind]))}${wide}${traits.length > 0 ? `; what people saw first was ${listed(traits.slice(0, 3)).join('')}` : ''}.`);
  }
  if (peoples.length > 0) opening.push(rich`In ${when} the ${listed([...peoples.slice(0, 5).map((x) => t.people(x)), ...(peoples.length > 5 ? [`${inWords(peoples.length - 5)} other ${peoples.length === 6 ? 'people' : 'peoples'}`] : [])])} live ${l.kind === 'river' || l.kind === 'valley' || l.kind === 'strait' ? 'along it' : p.land[l.centre] ? 'there' : 'on its shores'}.`);
  else opening.push([`Nobody lives there in ${when}; the name is that of the nearest people.`]);

  const parts: Part[] = [];
  if (peoples.length > 1)
    parts.push({
      t: 'list', head: 'What it is called', show: 8,
      rows: peoples.map((x) => {
        const n = lect(x);
        const means = meaningOf(n);
        const ref: Ref = t.landmark(id, x);
        return { left: ref.text, text: glue('by the ', t.people(x), means && n.meaning!.transparent ? `, “${means}”` : n.foreign ? ', a borrowed name' : '') };
      }),
    });
  const near = new Set<number>();
  const cells = new Set(l.cells);
  for (const x of c.townsAt(when)) {
    const cell = c.town(x).cell;
    if (cells.has(cell) || (!p.land[l.centre] && [...adj.subarray(adjStart[cell]!, adjStart[cell + 1]!)].some((y) => cells.has(y)))) near.add(x);
  }
  if (near.size > 0) {
    const towns = [...near].sort((a, b) => c.populationOf(b, when) - c.populationOf(a, when));
    parts.push({ t: 'list', head: `Towns in ${when}`, show: 8, rows: towns.map((x) => ({ left: about(c.populationOf(x, when)), text: [t.town(x)] })) });
  }
  const place = placeOf(w, l.cells, 1600);
  return { kind: 'landmark', id, title: t.landmark(id, main).text, said: t.ipa(form), ...(meaningOf(form) ? { means: meaningOf(form)! } : {}), opening, parts, ...(place ? { place } : {}) };
}
