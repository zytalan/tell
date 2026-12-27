import type { HEvent, Person, PersonId, PolityId, Reign } from '../../../history/types.ts';
import { nameCase } from '../../../tongue/phon/index.ts';
import { annals } from '../events.ts';
import { an, upper } from '../prose.ts';
import { glue, listed, rich, type Part, type Ref, type Rich, type SheetModel } from '../rich.ts';
import { meaningOf, type Teller } from '../teller.ts';
import { crown, epithetOf, marked, office } from './places.ts';
import { ordinal } from './state.ts';

/** What somebody was like, told by what stood out in him. */
function temper(p: Person): string {
  const { martial, pious, builder, just, vain, learned } = p.traits;
  const out: string[] = [];
  if (martial > 0.75) out.push('warlike');
  if (pious > 0.75) out.push('devout');
  if (learned > 0.75) out.push('learned');
  if (just > 0.75) out.push('just');
  if (just < 0.2) out.push('hard');
  if (vain > 0.78) out.push('vain');
  if (builder > 0.8) out.push('fond of building');
  return out.length === 0 ? '' : listed(out.slice(0, 3)).join('');
}

const DIED: Partial<Record<Reign['end'] | 'natural', string>> = { assassinated: 'was murdered', killed: 'was killed', battle: 'fell in battle', plague: 'died of the sickness' };

/** Every time somebody ruled, the longest first. */
const reignsOf = (t: Teller, id: PersonId): { s: PolityId; r: Reign }[] =>
  t.world.history.polities.flatMap((s) => s.reigns.filter((r) => r.person === id).map((r) => ({ s: s.id, r }))).sort((a, b) => b.r.to - b.r.from - (a.r.to - a.r.from));

/** How many had ruled before somebody did for the first time. */
const before = (reigns: readonly Reign[], id: PersonId): number => new Set(reigns.slice(0, reigns.findIndex((r) => r.person === id)).map((r) => r.person)).size;

/** What somebody was first of all: a ruler, or whatever office lasted longest. */
export function whatOf(t: Teller, p: Person): Rich {
  const w = t.world;
  const reign = p.roles.some((r) => r.role === 'ruler') ? reignsOf(t, p.id)[0] : undefined;
  if (reign) {
    // Some were driven out and came back.
    const times = w.chronicle.state(reign.s).reigns.filter((r) => r.person === p.id);
    return rich`${upper(crown(w, reign.s, reign.r.from, p.sex))} of ${t.state(reign.s)} ${listed(times.map((r, i) => `${i > 0 ? 'again ' : ''}from ${r.from} to ${r.to}`))}`;
  }
  const o = p.roles.filter((r) => r.role !== 'ruler' && r.role !== 'consort').sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  if (o) return rich`${upper(office(o.role, p.sex))}${o.at >= 0 ? rich`${o.role === 'governor' ? ' of ' : ' at '}${t.town(o.at)}` : ''}${o.polity >= 0 ? rich` in the state of ${t.state(o.polity)}` : ''}${o.to > o.from ? ` from ${o.from} to ${o.to}` : ` in ${o.from}`}`;
  const spouse = p.spouses[0];
  return spouse !== undefined ? rich`${p.sex === 'f' ? 'Wife' : 'Husband'} of ${t.person(spouse)}` : rich`${upper(an(p.sex === 'f' ? 'woman' : 'man'))} of the ${t.people(p.comm)}`;
}

export function personSheet(t: Teller, id: PersonId): SheetModel {
  const w = t.world;
  const h = w.history;
  const c = w.chronicle;
  const p = c.person(id);
  const form = t.personForm(id);
  const he = p.sex === 'f' ? 'She' : 'He';
  const events = c.eventsOfPerson(id);
  const reigns = reignsOf(t, id);
  const offices = p.roles.filter((r) => r.role !== 'ruler' && r.role !== 'consort');
  const reign = reigns[0];
  const child = parents(t, p);
  const what = reign ? glue(whatOf(t, p), `, the ${ordinal(before(c.state(reign.s).reigns, id) + 1)} to rule there`) : whatOf(t, p);
  const nick = epithetOf(p);
  const like = temper(p);
  const death = events.findLast((e): e is Extract<HEvent, { t: 'death' }> => e.t === 'death' && e.person === id);
  const age = p.died - p.born;
  const died = p.died < 0 || p.died >= h.options.endYear ? '' : `${DIED[death?.how ?? 'natural'] ?? 'died'} in ${p.died}, at the age of ${age}`;
  const was = [like && `was ${like}`, died].filter(Boolean).join(', and ');
  const opening: Rich[] = [
    glue(what, child.length > 0 ? rich`, ${p.sex === 'f' ? 'daughter' : 'son'} of ${listed(child)}` : '', '.', nick ? ` People called ${p.sex === 'f' ? 'her' : 'him'} ${nick}.` : '', was ? ` ${he} ${was}.` : ''),
  ];

  const parts: Part[] = [];
  const kids = c.childrenOf(id);
  if (child.length + p.spouses.length + kids.length > 0) {
    const siblings = p.father >= 0 ? c.childrenOf(p.father).length - 1 : p.mother >= 0 ? c.childrenOf(p.mother).length - 1 : 0;
    parts.push({ t: 'kin', head: 'Kin', parents: child, self: t.person(id).text, spouses: p.spouses.map((x) => t.person(x)), children: kids.map((x) => t.person(x)), siblings });
  }
  if (p.roles.length > 1 || (reigns.length > 0 && offices.length > 0))
    parts.push({
      t: 'list', head: 'Offices', show: 6,
      rows: [...p.roles].sort((a, b) => a.from - b.from).map((r) => ({
        left: r.from === r.to ? String(r.from) : `${r.from}–${r.to}`,
        text: r.role === 'ruler' && r.polity >= 0
          ? rich`${upper(crown(w, r.polity, r.from, p.sex))} of ${t.state(r.polity)}`
          : r.role === 'consort'
            ? rich`${p.sex === 'f' ? 'Wife' : 'Husband'} of the ruler${r.polity >= 0 ? rich` of ${t.state(r.polity)}` : ''}`
            : rich`${upper(office(r.role, p.sex))}${r.at >= 0 ? rich`${r.role === 'governor' ? ' of ' : ' at '}${t.town(r.at)}` : r.polity >= 0 ? rich` in ${t.state(r.polity)}` : ''}`,
      })),
    });
  for (const { s, r } of reigns)
    if (r.erasedBy) parts.push({ t: 'prose', head: 'The name', text: [rich`In ${r.erasedBy.year} ${t.person(r.erasedBy.person)} had it struck from the monuments of ${t.state(s)}.`] });

  // A reign is more than what its ruler is named in: wars, sieges, hunger and floods of the state belong to it.
  const mine = new Set(events.map((e) => e.id));
  const reigned = reigns.flatMap(({ s, r }) => c.eventsOfState(s).filter((e) => e.year >= r.from && e.year <= r.to && !mine.has(e.id) && e.t !== 'accession' && e.t !== 'death' && e.weight > 0.3));
  const all = [...events, ...reigned].sort((a, b) => a.year - b.year || a.id - b.id);
  if (all.length > 0) parts.push(annals(t, reigns.length > 0 ? `${p.sex === 'f' ? 'Her' : 'His'} life and rule` : `${p.sex === 'f' ? 'Her' : 'His'} life`, all, 10));

  if (p.roles.length > 0 && h.traditions.some((x) => x.year <= p.died || p.died < 0)) parts.push({ t: 'later', head: `In ${p.sex === 'f' ? 'her' : 'his'} own name`, ask: { query: 'voices', args: { about: 'person', id } } });

  const home = reign ? c.capitalOf(reign.s, reign.r.from) : (p.roles.find((r) => r.at >= 0)?.at ?? -1);
  const place = home >= 0 ? marked(w, [c.town(home).cell], 1400) : undefined;
  if (p.throneName) {
    const first = nameCase(t.form({ t: 'person', id }, p.comm, Math.min(p.died < 0 ? h.options.endYear - 1 : p.died, h.options.endYear - 1)).form);
    parts.unshift({ t: 'prose', text: [[`The name given at birth was ${first}; ${nameCase(form.form)} was the name taken with the throne.`]] });
  }
  const means = meaningOf(form);
  return { kind: 'person', id, title: t.person(id).text, said: t.ipa(form), ...(means ? { means } : {}), opening, parts, ...(place ? { place } : {}), life: [p.born, p.died < 0 ? h.options.endYear : p.died] };
}

function parents(t: Teller, p: Person): Ref[] {
  return [p.father, p.mother].filter((x): x is PersonId => x >= 0).map((x) => t.person(x));
}
