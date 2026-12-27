/** A god: what he was god of, what the peoples that had him in common came to call him, where he had his houses, who was named after him. */
import { SNAPSHOT_YEARS, POP_UNIT, type CommId, type Community, type Deity, type DeityId, type HEvent, type Person } from '../../../history/types.ts';
import type { World } from '../../../world.ts';
import { annals } from '../events.ts';
import { count, dated, DOMAINS, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import { gloss, meaningOf, type Teller } from '../teller.ts';
import { marked } from './places.ts';
import { fate } from './town.ts';

/** How long a people prayed to a god, and how high he stood with them at his best: 0 is the first of all. */
interface Faith {
  comm: CommId;
  from: number;
  to: number;
  rank: number;
}

export function faithsIn(w: World, id: DeityId): Faith[] {
  const { communities, options } = w.history;
  return communities.flatMap((c: Community) => {
    const end = c.died < 0 ? options.endYear : c.died;
    const own = c.pantheon.map((p, i) => ({ from: Math.max(p.from, c.born), to: Math.min(end, c.pantheon[i + 1]?.from ?? end), rank: p.gods.indexOf(id) })).filter((p) => p.rank >= 0 && p.to > p.from);
    return own.length === 0 ? [] : [{ comm: c.id, from: own[0]!.from, to: own.at(-1)!.to, rank: Math.min(...own.map((p) => p.rank)) }];
  });
}

/** How many people prayed to him, at every picture of the history. */
function crowd(w: World, faiths: readonly Faith[]): { from: number; values: number[] } {
  const of = new Map(faiths.map((f) => [f.comm, f]));
  const from = Math.min(...faiths.map((f) => f.from));
  const to = Math.max(...faiths.map((f) => f.to));
  const shots = w.history.snapshots.filter((s) => s.year >= from && s.year <= to);
  return {
    from: shots[0]?.year ?? from,
    values: shots.map((s) => {
      let n = 0;
      for (let i = 0; i < s.comm.length; i++) {
        const f = of.get(s.comm[i]!);
        if (f && s.year >= f.from && s.year <= f.to) n += s.pop[i]!;
      }
      return n * POP_UNIT;
    }),
  };
}

const HE = { f: { they: 'she', them: 'her', their: 'her' }, m: { they: 'he', them: 'him', their: 'his' }, both: { they: 'he', them: 'him', their: 'his' } } as const;

const patronage = (d: Deity): Rich => listed(d.domains.map((x) => DOMAINS[x] ?? x));

export function godSheet(t: Teller, id: DeityId): SheetModel {
  const w = t.world;
  const h = w.history;
  const d = h.deities[id]!;
  const { they, them, their } = HE[d.sex];
  const faiths = faithsIn(w, id);
  const from = Math.min(...faiths.map((f) => f.from));
  const to = Math.max(...faiths.map((f) => f.to));
  const outlived = to >= h.options.endYear;
  const first = h.communities[d.origin]!;
  const form = t.form({ t: 'deity', id }, d.origin, t.within(first.born, first.died));
  const own = t.god(id);

  const opening: Rich[] = [
    rich`${d.sex === 'f' ? 'The goddess' : 'The god'} of ${patronage(d)}${d.sex === 'both' ? ', man and woman at once' : ''}. The ${t.people(d.origin)} had ${them} first, ${d.name.year <= first.born && first.parent < 0 ? 'since before history begins' : `since ${dated(Math.max(from, d.name.year))}`}, and ${their} sign was the ${gloss(d.symbol)}.`,
  ];
  opening.push(glue(following(t, d, faiths), ' ', outlived ? 'Somebody still did when the last chronicle breaks off.' : rich`The last who did were the ${t.people(faiths.find((f) => f.to === to)!.comm)}, until ${to}.`));
  const other = d.sameAs >= 0 ? h.deities[d.sameAs]! : undefined;
  const same = h.deities.filter((x) => x.sameAs === id);
  if (other) opening.push(rich`Where peoples met ${they} was held to be the same as ${t.god(other.id)}, ${other.sex === 'f' ? 'the goddess' : 'the god'} of ${patronage(other)} with the ${t.people(other.origin)}.`);
  if (same.length > 0) opening.push(rich`Where peoples met ${listed(same.map((x) => rich`${t.god(x.id)}, a ${x.sex === 'f' ? 'goddess' : 'god'} of the ${t.people(x.origin)},`))} ${same.length === 1 ? 'was' : 'were'} held to be the same as ${them}.`);

  const parts: Part[] = [];
  const { from: begin, values } = crowd(w, faiths);
  if (values.length > 2) parts.push({ t: 'curve', head: `Those who prayed to ${them}`, from: begin, step: SNAPSHOT_YEARS, values, unit: 'people', marks: [] });

  // One name in as many mouths as there were peoples: it went through all their sound laws.
  if (faiths.length > 1)
    parts.push({
      t: 'list', head: `What ${they} was called`, show: 9,
      note: outlasted(t, id, faiths),
      rows: faiths.map((f) => ({ left: t.god(id, f.comm).text, text: rich`by the ${t.people(f.comm)}, ${dated(f.from)} to ${f.to}${f.rank === 0 ? ', first of all' : ''}` })),
    });

  const houses = h.settlements.flatMap((s) => s.works.filter((x) => x.deity === id && x.kind === 'temple').map((x) => ({ s, x }))).sort((a, b) => a.x.built - b.x.built || a.s.id - b.s.id);
  const kept = h.settlements.filter((s) => s.patron === id);
  if (houses.length > 0)
    parts.push({
      t: 'list', head: houses.length === 1 ? `${upper(their)} temple` : `${upper(their)} ${inWords(houses.length)} temples`, show: 6,
      ...(kept.length > 0 ? { note: rich`${upper(they)} was the patron of ${patrons(t, kept.map((s) => s.id))}.` } : {}),
      rows: houses.map(({ s, x }) => ({ left: String(x.built), text: glue(rich`at ${t.town(s.id)}`, x.by >= 0 ? rich`, by ${t.person(x.by)}` : '', x.history.length > 0 ? `; ${fate(x.history)}` : '') })),
    });
  if (w.scripts.scripts.length > 0 && (houses.length > 0 || kept.length > 0)) parts.push({ t: 'later', head: `What was said to ${them}`, ask: { query: 'voices', args: { about: 'god', id } } });

  const named = after(t, id);
  if (named) parts.push(named);

  const came = h.events.filter((e): e is Extract<HEvent, { t: 'cult' }> => e.t === 'cult' && (e.deity === id || e.identifiedWith === id));
  if (came.length > 0) parts.push(annals(t, `Where ${they} came to others, and others to ${them}`, came, 8, 0));

  const cells = houses.length > 0 ? houses.map(({ s }) => s.cell) : kept.length > 0 ? kept.map((s) => s.cell) : [first.origin];
  const place = marked(w, cells, 1600);
  const means = meaningOf(form);
  return { kind: 'god', id, title: own.text, said: t.ipa(form), ...(means ? { means } : {}), opening, parts, ...(place ? { place } : {}), life: [from, to] };
}

/** How many peoples prayed to a god, and how high he stood with them. */
function following(t: Teller, d: Deity, faiths: readonly Faith[]): Rich {
  const { they, them } = HE[d.sex];
  const n = faiths.length;
  const chief = faiths.filter((f) => f.rank === 0);
  if (n === 1) return [`Only they ever prayed to ${them}, and ${they} was ${chief.length > 0 ? 'at some time the first' : 'never the first'} among their gods.`];
  const all = `${upper(count(n, 'people'))} prayed to ${them}`;
  if (chief.length === 0) return [`${all}, and nowhere was ${they} the first among the gods.`];
  if (chief.length === n) return [`${all}, and with ${n === 2 ? 'both' : 'all'} of them ${they} was at some time the first among the gods.`];
  const some = chief.slice(0, 3).map((f) => rich`the ${t.people(f.comm)}`);
  return rich`${all}; with ${chief.length > 3 ? `${inWords(chief.length)} of them ${they} was at some time the first among the gods, ` : ''}${listed(some)}${chief.length > 3 ? ' among them' : ` ${they} was at some time the first among the gods`}.`;
}

/** What the name had been, and whether anybody still understood it. */
function outlasted(t: Teller, id: DeityId, faiths: readonly Faith[]): Rich {
  const names = new Set(faiths.map((f) => t.god(id, f.comm).text)).size;
  const { motive } = t.world.history.deities[id]!.name;
  const about = motive.t === 'opaque' ? 'Nobody ever knew what the name had meant.' : motive.t === 'epithet' ? `At first the name was only a word: \u201c${motive.concepts.map(gloss).join(' ')}\u201d.` : '';
  return [`${about}${about ? ' ' : ''}${names === 1 ? 'Everybody said it alike.' : names === faiths.length ? 'No two peoples said it alike.' : `${upper(inWords(names))} forms of it are known.`}`];
}

function patrons(t: Teller, towns: readonly number[]): Rich {
  const great = [...towns].sort((a, b) => Math.max(...t.world.chronicle.town(b).population) - Math.max(...t.world.chronicle.town(a).population) || a - b);
  return great.length > 5 ? listed([...great.slice(0, 3).map((x) => t.town(x)), `${inWords(great.length - 3)} other towns`]) : listed(great.map((x) => t.town(x)));
}

const fame = (p: Person): number => (p.roles.some((r) => r.role === 'ruler') ? 1 : 0);

/** Children and towns that bore the name. */
function after(t: Teller, id: DeityId): Part | undefined {
  const h = t.world.history;
  const by = new Map<string, number[]>();
  for (const p of h.persons) {
    const m = (p.throneName ?? p.name).motive;
    if (m.t === 'theophoric' && m.deity === id) by.set(m.concept, [...(by.get(m.concept) ?? []), p.id]);
  }
  const towns = h.settlements.filter((s) => s.name.motive.t === 'after' && s.name.motive.name.t === 'deity' && s.name.motive.name.id === id);
  const people = [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  const all = people.reduce((n, [, ids]) => n + ids.length, 0);
  if (all + towns.length === 0) return undefined;
  const rows = people.map(([concept, ids]) => {
    // A name goes from grandfather to grandson: each is told once, by whoever made the most of it.
    const known = [...ids].sort((a, b) => fame(h.persons[b]!) - fame(h.persons[a]!) || a - b).slice(0, 24).map((x) => t.person(x));
    const shown = known.filter((x, i) => known.findIndex((y) => y.text === x.text) === i).slice(0, 4);
    return { left: gloss(concept).replace(/^to /, ''), text: listed([...shown, ...(ids.length > shown.length ? [`${inWords(ids.length - shown.length)} more`] : [])]) };
  });
  if (towns.length > 0) rows.push({ left: 'towns', text: listed(towns.map((s) => t.town(s.id))) });
  const name = t.god(id);
  return {
    t: 'list', head: 'Who bore the name', show: 6, rows,
    note: all > 0 ? rich`Parents gave it to their children together with another word. ${all === 1 ? 'One bearer is' : `${upper(inWords(all))} bearers are`} known by name; the word stands at the left, ${{ to: 'god', id, text: name.text }} beside it.` : [`No child is known that was named after ${HE[h.deities[id]!.sex].them}.`],
  };
}
