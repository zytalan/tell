import { EPOCH_YEARS, type HEvent, type Polity, type PolityId, type Reign } from '../../../history/types.ts';
import { annals } from '../events.ts';
import { an, count, heads, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import { meaningOf, type Teller } from '../teller.ts';
import { crown, placeOf, sortOfState } from './places.ts';

const CAME: Record<Reign['how'], string> = { inherited: '', elected: 'chosen', usurped: 'seized the throne', installed: 'put there by the masters of the state', founded: 'the founder', regency: 'for an heir who was still a child' };
const WENT: Record<Reign['end'], string> = { died: '', killed: 'killed', deposed: 'driven out', abdicated: 'gave up the throne', battle: 'fell in battle', plague: 'died of the sickness', assassinated: 'murdered', 'end-of-state': 'the last' };

/** The greatest it ever was: a kingdom that was a chiefdom once is a kingdom. */
export function kindOf(s: Polity): string {
  const kinds = [...new Set(s.kind.map((k) => k.what))];
  return ORDER.findLast((k) => kinds.includes(k)) ?? s.kind[0]!.what;
}

export function stateSheet(t: Teller, id: PolityId): SheetModel {
  const w = t.world;
  const h = w.history;
  const c = w.chronicle;
  const s = c.state(id);
  const last = s.ended < 0 ? h.options.endYear : s.ended;
  const form = t.stateForm(id);
  const events = c.eventsOfState(id);
  const seat = s.capital[0]!.settlement;
  const people = s.people[0]!.comm;

  const sizes: number[] = [];
  for (let y = s.founded; y < last; y += EPOCH_YEARS) sizes.push(c.townsOf(id, y).length);
  const most = Math.max(1, ...sizes);
  const best = s.founded + sizes.indexOf(most) * EPOCH_YEARS;
  const greatest = kindOf(s);

  const born = events.find((e): e is Extract<HEvent, { t: 'state' }> => e.t === 'state' && e.polity === id);
  const founder = born && born.person >= 0 ? born.person : s.reigns[0]?.person;
  const opening: Rich[] = [
    rich`${upper(an(sortOfState(greatest)))} of the ${t.people(people)}, founded in ${s.founded} at ${t.town(seat)}${founder !== undefined && founder >= 0 ? rich` by ${t.person(founder)}` : ''}${s.heirOf >= 0 ? rich`, who broke away from ${t.state(s.heirOf)}` : ''}. ${
      most > 1 ? rich`About ${best} it ruled ${inWords(most)} towns` : 'It never ruled more than its own town'
    }${s.ended < 0 ? '; it was still there when the last chronicle breaks off' : rich`; it ${ended(t, id)} in ${s.ended}`}.`,
  ];

  const parts: Part[] = [{ t: 'prose', head: `In ${t.year}`, text: now(t, id) }];
  if (most > 2)
    parts.push({
      t: 'curve', head: 'Its towns', from: s.founded, step: EPOCH_YEARS, values: sizes, unit: 'towns',
      marks: events.filter((e) => e.t === 'war').sort((a, b) => b.weight - a.weight).slice(0, 4).sort((a, b) => a.year - b.year).map((e) => ({ year: e.year, event: e.id, text: 'war' })),
    });

  if (s.capital.length > 1)
    parts.push({ t: 'spans', head: 'Its capitals', from: s.founded, to: last, rows: s.capital.map((x, i) => ({ from: x.from, to: s.capital[i + 1]?.from ?? last, ref: t.town(x.settlement), text: '' })) });

  if (s.reigns.length > 0) {
    const houses = new Set(s.reigns.map((r) => r.dynasty)).size;
    parts.push({
      t: 'list', head: `${count(new Set(s.reigns.map((r) => r.person)).size, 'ruler').replace(/^./, (x) => x.toUpperCase())}${houses > 1 ? ` of ${inWords(houses)} families` : ''}`, show: 8,
      rows: s.reigns.map((r) => ({
        left: r.from === r.to ? String(r.from) : `${r.from}–${r.to}`,
        text: glue(t.person(r.person), ...[CAME[r.how], WENT[r.end], r.erasedBy ? 'the name struck out later' : ''].filter(Boolean).map((x) => `, ${x}`)),
      })),
    });
  }

  parts.push(annals(t, 'What happened', events.filter((e) => e.t !== 'accession' && e.t !== 'death'), 9));
  const seen = Math.min(Math.max(t.year, s.founded), last - 1);
  const towns = c.townsOf(id, seen).map((x) => c.town(x).cell);
  const place = placeOf(w, towns.length > 0 ? towns : [c.town(seat).cell], 1600);
  return { kind: 'state', id, title: t.state(id).text, said: t.ipa(form), ...(meaningOf(form) ? { means: meaningOf(form)! } : {}), opening, parts, ...(place ? { place } : {}), life: [s.founded, last] };
}

const ORDER = ['chiefdom', 'city-state', 'league', 'confederation', 'kingdom', 'empire'] as const;

function ended(t: Teller, id: PolityId): Rich {
  const s = t.world.chronicle.state(id);
  const by = s.end?.by;
  switch (s.end?.cause) {
    case 'conquest':
      return by !== undefined && by >= 0 ? rich`was conquered by ${t.state(by)}` : ['was conquered'];
    case 'union':
      return by !== undefined && by >= 0 ? rich`was united with ${t.state(by)}` : ['was united with a neighbour'];
    case 'famine':
      return ['ended in hunger'];
    case 'plague':
      return ['ended in a sickness'];
    default:
      return ['fell apart'];
  }
}

function now(t: Teller, id: PolityId): Rich[] {
  const w = t.world;
  const c = w.chronicle;
  const s = c.state(id);
  const y = t.year;
  if (y < s.founded) return [[`The state will be founded ${inWords(s.founded - y)} years from now.`]];
  if (s.ended >= 0 && y >= s.ended) return [[`The state has been gone for ${inWords(y - s.ended)} years.`]];
  if (y >= w.history.options.endYear) return [['Nobody writes of it any more.']];
  const out: Rich[] = [];
  const towns = c.townsOf(id, y).sort((a, b) => c.populationOf(b, y) - c.populationOf(a, y));
  const seat = c.capitalOf(id, y);
  const others = towns.filter((x) => x !== seat);
  let n = 0;
  const shot = c.snapshotAt(y);
  for (let i = 0; i < shot.polity.length; i++) if (shot.polity[i] === id) n += c.headcountAt(w.history.landCells[i]!, y);
  const kind = sortOfState(c.kindOf(id, y));
  out.push(rich`${upper(an(kind))} of ${heads(n)} people, ruled from ${t.town(seat)}${others.length > 0 ? rich`, with ${count(others.length, 'other town')}${others.length > 3 ? ', among them ' : ': '}${listed(others.slice(0, 3).map((x) => t.town(x)))}` : ''}.`);
  const reign = c.reignAt(id, y);
  if (reign) {
    const p = c.person(reign.person);
    const nth = y - reign.from + 1;
    out.push(rich`Its ${crown(w, id, y, p.sex)} is ${t.person(reign.person)}, in the ${ordinal(nth)} year of ${p.sex === 'f' ? 'her' : 'his'} rule.`);
  }
  const lord = c.overlordOf(id, y);
  const vassals = c.vassalsOf(id, y);
  if (lord >= 0) out.push(rich`It bows to ${t.state(lord)}.`);
  if (vassals.length > 0) out.push(rich`${upper(inWords(vassals.length))} smaller ${vassals.length === 1 ? 'state bows' : 'states bow'} to it: ${listed(vassals.slice(0, 5).map((x) => t.state(x)))}.`);
  const writing = c.writingOf(id, y);
  if (writing >= 0) {
    const x = w.history.traditions[writing]!;
    out.push(x.at === seat ? rich`Its scribes use ${t.script(writing)}, which was made in this very town in ${x.year}.` : rich`Its scribes use ${t.script(writing)}.`);
  } else out.push(['Nobody writes here.']);
  const near = c.neighboursOf(id, y).filter((x) => x !== lord && !vassals.includes(x)).slice(0, 4);
  if (near.length > 0) out.push(rich`Its neighbours are ${listed(near.map((x) => t.state(x)))}.`);
  return out;
}

export function ordinal(n: number): string {
  const words = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  if (words[n]) return words[n];
  const tail = n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${tail}`;
}
