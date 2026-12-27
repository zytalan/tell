import { EPOCH_YEARS, type HEvent, type SettlementId, type Work } from '../../../history/types.ts';
import type { World } from '../../../world.ts';
import { annals, goodName, LEFT } from '../events.ts';
import { about, an, count, heads, inWords, times, upper, WORKS } from '../prose.ts';
import { glue, listed, rich, type Part, type Rich, type SheetModel } from '../rich.ts';
import { meaningOf, type Teller } from '../teller.ts';
import { crown, placeOf, sortOfTown, whereabouts } from './places.ts';

export function townSheet(t: Teller, id: SettlementId): SheetModel {
  const w = t.world;
  const c = w.chronicle;
  const s = c.town(id);
  const last = s.abandoned < 0 ? w.history.options.endYear : s.abandoned;
  const form = t.townForm(id);
  const events = c.eventsOfTown(id);
  const peak = s.population.indexOf(Math.max(...s.population));
  const parts: Part[] = [];

  const where = whereabouts(t, s.cell, s.founder);
  const kind = sortOfTown(w, id, where.length > 1);
  const end: Rich = s.abandoned < 0 ? ['still lived in when the last chronicle breaks off'] : rich`left in ${s.abandoned}${LEFT[why(events)] ? ` ${LEFT[why(events)]}` : ''}`;
  const opening: Rich[] = [rich`${upper(an(kind))} ${where}, founded by the ${t.people(s.founder)} in ${s.founded} and ${end}.`];
  const life: Rich[] = [];
  const top = s.population[peak]!;
  life.push(rich`It was lived in for ${about(last - s.founded)} years and was at its greatest about ${s.founded + peak * EPOCH_YEARS}, with ${heads(top)} people.`);
  const sacks = events.filter((e): e is Extract<HEvent, { t: 'sack' }> => e.t === 'sack' && e.settlement === id);
  const burned = sacks.filter((e) => e.burned).length;
  if (sacks.length > 0) life.push(rich`It was sacked ${times(sacks.length)}${burned === 0 ? '' : burned === sacks.length ? ' and burned each time' : `, and burned ${times(burned)}`}.`);
  opening.push(life.flatMap((x, i) => (i ? [' ', ...x] : x)));

  parts.push({ t: 'prose', head: `In ${t.year}`, text: now(t, id) });

  parts.push({
    t: 'curve', head: 'People', from: s.founded, step: EPOCH_YEARS, values: s.population, unit: 'people',
    marks: events
      .filter((e) => (e.t === 'sack' && e.settlement === id) || e.t === 'plague' || e.t === 'famine' || e.t === 'quake' || e.t === 'eruption')
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5)
      .map((e) => ({ year: e.year, event: e.id, text: MARK[e.t] ?? '' }))
      .sort((a, b) => a.year - b.year),
  });

  const spans = <T extends { from: number }>(rows: readonly T[]): (T & { to: number })[] => rows.map((r, i) => ({ ...r, to: rows[i + 1]?.from ?? last })).filter((r) => r.to > r.from);
  parts.push({ t: 'spans', head: 'Who lived there', from: s.founded, to: last, rows: spans(s.people).map((r) => ({ from: r.from, to: r.to, ref: t.people(r.comm), text: '' })) });
  const rule = spans(s.rule);
  if (rule.some((r) => r.polity >= 0)) parts.push({ t: 'spans', head: 'Who ruled it', from: s.founded, to: last, rows: rule.map((r) => ({ from: r.from, to: r.to, ...(r.polity >= 0 ? { ref: t.state(r.polity) } : {}), text: r.polity < 0 ? 'nobody' : '' })) });

  if (wrote(w, id, last)) parts.push({ t: 'later', head: 'What was written here', ask: { query: 'papers', args: { town: id, year: Math.max(s.founded, Math.min(t.year, last - 1)) } } });

  const story = named(t, id);
  if (story.length > 0) parts.push({ t: 'prose', head: 'Its name', text: story });

  if (s.works.length > 0)
    parts.push({
      t: 'list', head: 'What was built', show: 6,
      rows: s.works.map((x) => ({
        left: String(x.built),
        text: glue(
          rich`${upper(x.kind === 'wall' ? 'a city wall' : an(WORKS[x.kind]))}${x.deity !== undefined && (x.kind === 'temple' || x.kind === 'stela') ? rich` for ${t.god(x.deity, c.peopleOf(id, x.built))}` : ''}${x.by >= 0 ? rich`, by ${t.person(x.by)}` : ''}`,
          x.history.length > 0 ? `; ${fate(x.history)}` : '',
        ),
      })),
    });

  parts.push(annals(t, 'What happened there', events, 9));
  if (s.abandoned >= 0) parts.push({ t: 'later', head: 'What is left of it', ask: { query: 'voices', args: { about: 'town', id } } });
  const place = placeOf(w, [s.cell], 1100);
  return { kind: 'town', id, title: t.town(id).text, said: t.ipa(form), ...(meaningOf(form) ? { means: meaningOf(form)! } : {}), opening, parts, ...(place ? { place } : {}), life: [s.founded, last] };
}

/** Whether anybody ever kept clerks there. */
function wrote(w: World, id: SettlementId, last: number): boolean {
  const { rule } = w.chronicle.town(id);
  return rule.some((r, i) => r.polity >= 0 && w.history.polities[r.polity]!.writing.some((x) => x.from < (rule[i + 1]?.from ?? last) && Math.max(x.to < 0 ? last : x.to, x.from + 1) > r.from));
}

const why = (events: readonly HEvent[]): string => {
  const e = events.findLast((x) => x.t === 'abandonment');
  return e?.t === 'abandonment' ? e.why : '';
};

const MARK: Partial<Record<HEvent['t'], string>> = { sack: 'sacked', plague: 'sickness', famine: 'hunger', quake: 'earthquake', eruption: 'eruption' };

/** "burned 2310 and 2544, rebuilt 2560" */
export function fate(history: { year: number; what: string }[]): string {
  const by = new Map<string, number[]>();
  for (const h of history) by.set(h.what, [...(by.get(h.what) ?? []), h.year]);
  return [...by]
    .map(([what, years]) => (years.length > 3 ? `${what} ${times(years.length)}, last in ${years.at(-1)}` : `${what} in ${years.length === 1 ? years[0] : `${years.slice(0, -1).join(', ')} and ${years.at(-1)}`}`))
    .join(', ');
}

/** The town in the year one looks at. */
function now(t: Teller, id: SettlementId): Rich[] {
  const w = t.world;
  const c = w.chronicle;
  const s = c.town(id);
  const y = t.year;
  if (y < s.founded) return [[`Nobody has built here yet. That will be ${inWords(s.founded - y)} years from now.`]];
  if (s.abandoned >= 0 && y >= s.abandoned) return [[`The place has been empty for ${inWords(y - s.abandoned)} years.`]];
  if (y > w.history.options.endYear) return [['Nobody writes any more, and nothing is known of the place.']];
  const out: Rich[] = [];
  const state = c.stateOf(id, y);
  const n = c.populationOf(id, y);
  const line: Rich[] = [rich`${heads(n)} people live here, most of them ${t.people(c.peopleOf(id, y))}`];
  if (state >= 0) {
    const capital = c.capitalOf(state, y) === id;
    const ruler = c.reignAt(state, y);
    const rule = ruler ? rich`, under the ${crown(w, state, y, c.person(ruler.person).sex)} ${t.person(ruler.person)}` : [];
    line.push(capital ? rich`; it is the capital of ${t.state(state)}${rule}` : rich`; it belongs to ${t.state(state)}${rule}`);
  } else line.push(['; it obeys nobody']);
  out.push(glue(...line, '.'));

  const routes = c.routesOf(id, y).sort((a, b) => b.volume - a.volume || a.id - b.id);
  if (routes.length > 0) {
    const trade = routes.slice(0, 4).map((r) => {
      const here = r.a === id ? 'a' : 'b';
      const other = r.a === id ? r.b : r.a;
      const into = [...new Set(r.goods.filter((g) => g.toward === here).map((g) => goodName(g.good)))].slice(0, 3);
      return into.length > 0 ? rich`${listed(into)} from ${t.town(other)}` : rich`traders from ${t.town(other)}`;
    });
    out.push(rich`By road and water come ${listed(trade)}.`);
  }
  const kinds = new Map<Work['kind'], number>();
  for (const { work, state } of c.worksOf(id, y)) if (state === 'standing' && work.kind !== 'tomb' && work.kind !== 'stela') kinds.set(work.kind, (kinds.get(work.kind) ?? 0) + 1);
  if (kinds.size > 0) out.push(rich`One can see ${listed([...kinds].map(([k, m]) => (k === 'wall' ? 'a city wall' : m === 1 ? an(WORKS[k]) : count(m, WORKS[k]))))}.`);
  return out;
}

/** Who made the name, what it said, and how it wore down. */
function named(t: Teller, id: SettlementId): Rich[] {
  const w = t.world;
  const s = w.chronicle.town(id);
  const first = w.tongues.name({ t: 'settlement', id }, w.tongues.lectOf(s.founder, s.founded), s.founded);
  const means = meaningOf(first);
  const forms: { year: number; text: string }[] = [];
  const last = s.abandoned < 0 ? w.history.options.endYear : s.abandoned;
  for (let year = s.founded; year < last; year = Math.floor(year / 100 + 1) * 100) {
    const text = t.town(id, year).text;
    if (forms.at(-1)?.text !== text) forms.push({ year, text });
  }
  const begin = means ? rich`The ${t.people(s.name.by)} called it ${forms[0]!.text}, “${means}”` : rich`At first it was called ${forms[0]!.text}`;
  if (forms.length === 1) return [glue(begin, ', and so it stayed.')];
  const steps = thin(forms.slice(1), 5)
    .filter((f, i, all) => f.text !== (i === 0 ? forms[0]! : all[i - 1]!).text)
    .map((f) => `${f.text} by ${f.year}`);
  if (steps.length === 0) return [glue(begin, ', and so it stayed.')];
  return [glue(begin, '; the name became ', listed(steps), '.')];
}

/** A few of many, evenly, with the last among them. */
function thin<T>(xs: readonly T[], most: number): T[] {
  if (xs.length <= most) return [...xs];
  return Array.from({ length: most }, (_, i) => xs[Math.round(((i + 1) * xs.length) / most) - 1]!);
}
