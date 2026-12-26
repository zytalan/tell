/** A war: who fought and for what, how it went, what people wrote while it lasted, and what came of it. */
import type { HEvent, PolityId } from '../../../history/types.ts';
import type { World } from '../../../world.ts';
import { annals, causes, effects, sentence, titleOf } from '../events.ts';
import { about, count, heads, inWords, upper } from '../prose.ts';
import { glue, listed, plainText, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import type { Teller } from '../teller.ts';
import { crown, marked, sortOfState } from './places.ts';

export type War = Extract<HEvent, { t: 'war' }>;

/** What happened together with a war, and under it. */
const COURSE: ReadonlySet<HEvent['t']> = new Set(['battle', 'siege', 'sack', 'conquest', 'treaty', 'deportation', 'tribute', 'raid', 'erasure']);

export const warOf = (w: World, war: number): War | undefined => w.chronicle.eventsOfWar(war).find((e): e is War => e.t === 'war');

export function warSheet(t: Teller, war: number): SheetModel {
  const w = t.world;
  const e = warOf(w, war)!;
  // Names as they were then: a war is over long before the reader's year, or far ahead of it.
  const then = t.in(e.year);
  const course = w.chronicle.eventsOfWar(war).filter((x) => x.id !== e.id && COURSE.has(x.t));

  const opening: Rich[] = [glue(`${e.year}. `, sentence(then, e)), price(then, e, course)];
  const parts: Part[] = [sides(then, e)];
  if (course.length > 0) parts.push(annals(then, 'How it went', course, 12, 0));
  if (w.history.traditions.some((x) => x.year <= e.endYear)) parts.push({ t: 'later', head: 'What was written about it', ask: { query: 'voices', args: { about: 'war', id: war } } });
  parts.push(causes(then, e), effects(then, e, course));

  const place = marked(w, [...new Set([e, ...course].flatMap((x) => w.chronicle.placesOf(x)))], 1300);
  return { kind: 'war', id: war, title: plainText(titleOf(then, e)), opening, parts, ...(place ? { place } : {}), life: [e.year, Math.max(e.year + 1, e.endYear)] };
}

/** What it cost, as far as anybody counted. */
function price(t: Teller, e: War, course: readonly HEvent[]): Rich {
  const fell = course.reduce((n, x) => n + (x.t === 'battle' ? x.dead : 0), 0);
  const killed = course.reduce((n, x) => n + (x.t === 'sack' ? x.dead : 0), 0);
  const battles = course.filter((x) => x.t === 'battle').length;
  const taken = [...new Set(course.flatMap((x) => (x.t === 'conquest' ? [x.settlement] : [])))];
  const out: Rich[] = [];
  if (fell + killed > 0) out.push([`${upper(about(fell + killed))} people were killed${battles > 0 && fell > 0 ? `, ${killed > 0 ? `${about(fell)} of them ` : ''}in ${count(battles, 'battle')}${killed > 0 ? ' and the others when towns were sacked' : ''}` : ' when towns were sacked'}`]);
  else if (battles === 0) out.push(['No battle was fought that anybody remembered']);
  if (taken.length > 0) out.push(rich`${taken.length > 4 ? `${inWords(taken.length)} towns` : listed(taken.map((x) => t.town(x)))} changed ${taken.length === 1 ? 'its master' : 'masters'}`);
  const [first, ...rest] = out;
  if (!first) return ['It changed nothing that could be counted.'];
  return glue(typeof first[0] === 'string' ? [upper(first[0]), ...first.slice(1)] : first, ...rest.flatMap((x) => ['; ', ...x]), '.');
}

/** Both sides as they were in the year in which it began. */
function sides(t: Teller, e: War): Part {
  const w = t.world;
  const c = w.chronicle;
  const both: [PolityId, PolityId] = [e.attacker, e.defender];
  const shot = c.snapshotAt(e.year);
  const heading = (id: PolityId): Rich => rich`${t.state(id)}${e.outcome !== 'draw' && id === (e.outcome === 'attacker' ? e.attacker : e.defender) ? ', which won' : ''}`;
  const people = both.map((id) => c.rulingPeopleOf(id, e.year));
  const lects = people.map((p) => w.tongues.lectOf(p, e.year));
  const size = (id: PolityId): number => {
    let n = 0;
    for (let i = 0; i < shot.polity.length; i++) if (shot.polity[i] === id) n += c.headcountAt(w.history.landCells[i]!, e.year);
    return n;
  };
  const rows: { label: string; cells: Rich[] }[] = [
    { label: 'What it was', cells: both.map((id) => [`${sortOfState(c.kindOf(id, e.year))} of ${count(Math.max(1, c.townsOf(id, e.year).length), 'town')}`]) },
    { label: 'People', cells: both.map((id) => [heads(size(id))]) },
    { label: 'Ruled from', cells: both.map((id) => [t.town(c.capitalOf(id, e.year))]) },
    {
      label: 'Ruled by',
      cells: both.map((id) => {
        const r = c.reignAt(id, e.year);
        return r ? rich`${t.person(r.person)}, ${crown(w, id, e.year, c.person(r.person).sex)}` : ['nobody'];
      }),
    },
    { label: 'Spoke', cells: lects.map((l) => [t.language(l)]) },
  ];
  const since = parted(w, lects[0]!, lects[1]!);
  const gods = both.map((_, i) => c.godsOf(people[i]!, e.year)[0]);
  if (gods.every((g) => g !== undefined)) rows.push({ label: 'Prayed to', cells: gods.map((g, i) => [t.god(g!, people[i]!)]) });
  const kin = lects[0] === lects[1] ? 'Both sides spoke the same language.' : since === undefined ? 'Neither side understood the other: their languages had nothing in common.' : `Their languages had been one until ${since}.`;
  return { t: 'table', head: 'The two sides', columns: both.map(heading), rows, note: [kin] };
}

/** The year until which two languages were the same one; undefined if they never were. */
function parted(w: World, a: number, b: number): number | undefined {
  const { lects } = w.tongues;
  const line = (l: number): number[] => (l < 0 ? [] : [l, ...line(lects[l]!.parent)]);
  const [up, down] = [line(a), line(b)];
  const at = up.find((x) => down.includes(x));
  if (at === undefined) return undefined;
  const child = (path: readonly number[]): number => (path[0] === at ? Infinity : lects[path[path.indexOf(at) - 1]!]!.born);
  return Math.min(child(up), child(down));
}
