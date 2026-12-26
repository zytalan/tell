/**
 * Lists of kings and years, and what was done in them. Clerks keep them because debts have to be reckoned; temples because
 * somebody will ask; and houses that have sat on the throne for eleven years because they would like it to have been longer.
 * Everything a chronology can be built from is here, and every error in it has somebody who wanted it.
 */
import type { HEvent, PersonId, PolityId, Reign, SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import { tally } from './accounts.ts';
import type { Desk, Note, Scene } from './desk.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import { before_, byname, doings, grand, hush, luckOf, relate, sonOf, yearsOf } from './past.ts';
import type { Clause, NP } from './say.ts';
import { I, a, and, as, at, both, by, c, did, does, during, from, gap, got, has, he, is, item, it, line, my, named, not, of, on, pl, pro, rel, some, that, the, thepl, this1, this_, to, was, when } from './say.ts';
import { crown, dark, stateName, tale, townName } from './tidings.ts';

// -- Which lists there are --------------------------------------------------------------------------------------------

/** Whose list it is: that of the clerks, of the house on the throne, of a temple that begins with the gods, or of heirs. */
type Interest = 'clerk' | 'house' | 'temple' | 'heirs';

interface ListPlan {
  key: string;
  polity: PolityId;
  at: SettlementId;
  year: number;
  day: number;
  interest: Interest;
}

const cache = new WeakMap<Lore, Map<PolityId, ListPlan[]>>();

/** The king lists ever made for a state. Worked out from the state alone, because its towns will ask for copies. */
function listsOf(d: Desk, polity: PolityId): ListPlan[] {
  const { lore } = d;
  let known = cache.get(lore);
  if (!known) cache.set(lore, (known = new Map()));
  let out = known.get(polity);
  if (out) return out;
  out = [];
  known.set(polity, out);
  const { ch } = lore;
  const st = ch.state(polity);
  if (st.writing.length === 0) return out;
  const rng = lore.rng.fork('kinglists', polity);
  const put = (key: string, year: number, interest: Interest): void => {
    const seat = ch.exists(polity, year) ? ch.capitalOf(polity, year) : -1;
    if (seat < 0 || ch.stateOf(seat, year) !== polity || !d.allows('king-list', year, seat)) return;
    if (ch.reignAt(polity, year) && out!.every((x) => Math.abs(x.year - year) > 12)) out!.push({ key: `${key}${polity}`, polity, at: seat, year, day: rng.fork('day', year).int(lore.yearDays), interest });
  };
  const start = st.writing[0]!.from;
  const end = st.ended < 0 ? lore.h.options.endYear : st.ended;
  if (rivals(lore, polity, end).length > 0) for (let k = 0; k < 4 && out.length === 0; k++) if (rng.fork('h?', k).chance(0.6)) put('kh', Math.max(start, st.founded) + 60 + 45 * k + rng.fork('h', k).int(30), 'heirs');
  st.reigns.forEach((r, i) => {
    if (r.how === 'usurped' && rng.fork('house', i).chance(0.3)) put(`ku${i}.`, r.from + rng.fork('house', i, 'y').between(2, 9), 'house');
  });
  for (let y = start + rng.between(50, 130), k = 0; y < end; y += rng.fork('gap', k++).between(140, 260)) put(`kc${k}.`, y, rng.fork('kind', k).chance(0.5) ? 'clerk' : 'temple');
  return out;
}

/**
 * States whose kings this one counts before its own: the one it broke away from, or one whose seat it took. Often they had
 * sat beside each other for a century, which is what the list does not say.
 */
function rivals(lore: Lore, polity: PolityId, year: number): PolityId[] {
  const { ch } = lore;
  const st = ch.state(polity);
  const out: PolityId[] = [];
  if (st.heirOf >= 0 && ch.state(st.heirOf).reigns.length > 2) out.push(st.heirOf);
  for (const e of ch.eventsOfState(polity)) if (e.t === 'state-end' && e.by === polity && e.polity !== polity && e.year < year && ch.state(e.polity).reigns.length > 3) out.push(e.polity);
  return [...new Set(out)];
}

/** One line of a list, and what was really the case. */
interface Entry {
  who: PersonId;
  polity: PolityId;
  reign: Reign;
  years: number;
  /** Years given in the list. */
  said: number;
  truth?: string;
  honesty: 'true' | 'false' | 'legend';
}

const count = (years: number): string => (years === 0 ? 'less than a year' : years === 1 ? 'one year' : `${years} years`);
const he_ = (lore: Lore, id: PersonId): string => (lore.h.persons[id]!.sex === 'f' ? 'She' : 'He');

/** The years between one accession and the next, which is how clerks count: they add up. */
const span = (rs: readonly Reign[], i: number, until: number): number => Math.max(0, (rs[i + 1]?.from ?? until) - rs[i]!.from);

function entries(s: Scene, polity: PolityId, until: number, rng: Rng, vague: boolean): Entry[] {
  const { lore } = s;
  const rs = lore.ch.state(polity).reigns.filter((r) => r.from <= until);
  const first = Math.min(...lore.ch.state(polity).writing.map((w) => w.from), Infinity);
  return rs.map((reign, i) => {
    const years = span(rs, i, until);
    // What was before the first scribe was told by grandmothers, and they were generous.
    const old = vague && reign.to < first - 25;
    const said = old ? grand(Math.max(4, years), rng.fork('old', i).range(1.4, 6), s.eco.base) : years;
    return { who: reign.person, polity, reign, years, said, honesty: old && said !== years ? 'legend' : 'true', ...(old && said !== years ? { truth: `${he_(lore, reign.person)} ${years === 0 ? 'did not reign for a whole year' : `reigned for ${count(years)}`}, before anybody here could write.` } : {}) } satisfies Entry;
  });
}

// -- How a list is written --------------------------------------------------------------------------------------------

function kinglist(p: Page, s: Scene, x: ListPlan): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const state = stateName(x.polity);
  const reigns = ch.state(x.polity).reigns.filter((r) => r.from <= x.year);
  const now = reigns[reigns.length - 1]!;
  const Now = lore.great(now.person);
  const vain = x.interest !== 'clerk';
  let all = entries(s, x.polity, x.year, rng, vain);
  const left: Entry[] = [];
  p.title = x.interest === 'house' ? `Kings of ${s.call(state)}, as the house of ${s.call(named(Now))} would have it` : `Kings of ${s.call(state)}`;

  // Names that must not be read. Their years have to go somewhere.
  const gone = (e: Entry): boolean => e.reign.erasedBy !== undefined && e.reign.erasedBy.year <= x.year;
  const hush_ = (test: (e: Entry, i: number) => boolean): void => {
    const kept: Entry[] = [];
    all.forEach((e, i) => {
      if (!test(e, i) || kept.length === 0 || i === all.length - 1) return void kept.push(e);
      left.push(e);
      const heir = kept[kept.length - 1]!;
      const said = heir.said + e.said;
      kept[kept.length - 1] = { ...heir, said, honesty: 'false', truth: `${he_(lore, heir.who)} reigned for ${count(heir.years)}. The other ${said - heir.years} were those of ${s.call(named(lore.great(e.who)))}${kept[kept.length - 1]!.truth?.includes('The other') ? ' and others' : ''}, whom the list leaves out.` };
    });
    all = kept;
  };
  hush_(gone);
  if (x.interest === 'house') {
    // The kings the house has thrown out count for nothing: their years are those of its own forefathers.
    const k = all.findIndex((e) => e.reign === now);
    const old = all[k - 1];
    if (old) hush_((e) => e.reign.dynasty === old.reign.dynasty && all.indexOf(e) > 0 && all.indexOf(e) >= k - 6);
  }

  // Which of them are named one by one.
  const most = x.interest === 'clerk' ? rng.fork('most').between(9, 18) : rng.fork('most').between(7, 13);
  const single = all.slice(-most);
  const early = all.slice(0, -most);

  p.say(
    ...s.f.one<() => Line[]>('kinglist-head', [
      () => [is(pro(3, 'pl', { dem: 'this' }), thepl('king', { rel: did('sit', gap(), at(the('throne', { of: state }))) }))],
      () => [item(thepl('king', { of: state }))],
      () => [item(the('list', { of: thepl('king', { of: state }) }))],
    ])(),
  );

  let kings = 0;
  let years = 0;
  const add = (e: Entry): void => {
    kings++;
    years += e.said;
  };
  const entry = (e: Entry, last: boolean): void => {
    const w = lore.great(e.who);
    const born = sonOf(lore, e.who);
    const full = named(w, born && s.f.one('kinglist-son', [true, false, true]) ? { appos: [born] } : last ? {} : byname(lore, e.who));
    const long = some(e.said, 'year');
    if (last) p.say(...s.f.one<() => Line[]>('kinglist-now', [() => [is(named(w), c('king'), 'now')], () => [line(during(long)), does('sit', named(w), at(the('throne')))].slice(1), () => [has('reign', named(w), during(long))]])());
    else if (e.said === 0) p.say(did('die', full, { sub: [{ link: 'before', c: did('sit', he(w), at(the('throne')), during(some(1, 'year'))) }] }));
    else p.say(...s.f.one<() => Line[]>('kinglist-entry', [() => [did('reign', full, during(long))], () => [item(full, during(long))], () => [both(did('become', full, as(crown(lore, e.who))), did('reign', he(w), during(long)))], () => [item(full, during(long))]])());
    p.claim('reign', e.honesty, e.truth, { person: e.who, polity: e.polity });
    add(e);
    remark(p, s, e, x.interest === 'clerk' ? 0.12 : 0.3);
  };

  if (x.interest === 'heirs') heirs(p, s, x, entry);
  if (x.interest === 'temple') {
    // Before men there were gods, and they had time.
    const g = s.gods[0]!;
    const long = grand(300, rng.fork('god').range(2, 12), s.eco.base);
    p.say(was(it, at(townName(x.at)), when(did('come', the('throne'), 'down', from(the('sky'))))));
    p.say(did('reign', named(g), during(some(long, 'year')))).claim('reign', 'legend', `The gods have never reigned anywhere. The state was founded ${x.year - ch.state(x.polity).founded} years before this list.`, { polity: x.polity });
    kings++;
    years += long;
  }

  // The old houses in one line each.
  const houses: Entry[][] = [];
  for (const e of early) {
    const h = houses[houses.length - 1];
    if (h && h[0]!.reign.dynasty === e.reign.dynasty) h.push(e);
    else houses.push([e]);
  }
  for (const h of houses.length > 7 ? [houses.slice(0, -6).flat(), ...houses.slice(-6)] : houses) {
    const long = h.reduce((n, e) => n + e.said, 0);
    const really = h.reduce((n, e) => n + e.years, 0);
    if (long === 0) continue;
    const first = named(lore.great(h[0]!.who));
    if (h.length === 1) p.line(first, during(some(long, 'year')));
    else p.line(the('house', { of: first, appos: [some(h.length, 'king'), some(long, 'year')] }));
    p.claim('reign', long === really ? 'true' : 'legend', long === really ? undefined : `Together they reigned for ${count(really)}.`, { person: h[0]!.who, polity: x.polity });
    kings += h.length;
    years += long;
  }

  single.forEach((e, i) => {
    const old = single[i - 1];
    if (old && old.reign.dynasty !== e.reign.dynasty && e.reign.how === 'usurped')
      p.say(
        ...s.f.one<() => Line[]>('kinglist-change', [
          () => [did('go', the('throne'), to(of('house', named(lore.great(e.who)))))],
          () => [did('end', of('house', named(lore.great(old.who))))].slice(1),
          () => [did('seize', named(lore.great(e.who)), the('throne'))],
        ])(),
      );
    entry(e, i === single.length - 1);
  });
  p.sum(some(kings, 'king'));
  tally(p, s, (n) => some(n, 'year'), years);
  // The scribe signs for his work.
  if (rng.fork('colophon').chance(0.6)) {
    const scribe = s.folk.officer(`${x.at}/palace`, 'scribe', x.at, x.year);
    p.say(both(did('write', named(scribe), this_), did('forget', he(scribe), some('no', 'king'))));
    if (left.length > 0) p.claim('reign', 'false', `Missing: ${left.map((e) => s.call(named(lore.great(e.who)))).join(', ')}.`, { polity: x.polity });
  } else for (const e of left.slice(0, 2)) p.claim('reign', 'omits', `Between the others reigned ${s.call(named(lore.great(e.who)))}, for ${count(e.years)}.`, { person: e.who, polity: x.polity });
  s.f.dated(p, x.year, x.day);
}

/** One dynasty after the other, though they reigned side by side. */
function heirs(p: Page, s: Scene, x: ListPlan, entry: (e: Entry, last: boolean) => void): void {
  const { lore } = s;
  const { ch } = lore;
  for (const q of rivals(lore, x.polity, x.year).slice(0, 2)) {
    const st = ch.state(q);
    const until = st.ended < 0 ? x.year : Math.min(x.year, st.ended);
    const list = entries(s, q, until, s.rng.fork('rival', q), true).slice(-6);
    const seat = townName(ch.capitalOf(q, until - 1));
    p.say(was(the('throne'), at(seat)));
    const mine = ch.state(x.polity).reigns.filter((r) => r.from < until && r.to > list[0]!.reign.from);
    if (mine.length > 0) p.claim('date', 'false', `The kings of ${s.call(stateName(q))} did not come before those of ${s.call(stateName(x.polity))}. They reigned at the same time for ${count(until - Math.max(list[0]!.reign.from, mine[0]!.from))}.`, { polity: q });
    for (const e of list) entry(e, false);
    const fallen = ch.capitalOf(q, until - 1);
    const heir = to(fallen === x.at ? of('house', named(lore.great(ch.state(x.polity).reigns[0]!.person))) : townName(x.at));
    p.say(
      ...s.f.one<() => Line[]>('kinglist-fall', [
        () => [got('strike', seat, { obl: [{ role: 'with', np: pl('weapon') }] }), fallen === x.at ? did('go', the('throne'), heir) : got('carry', the('throne'), heir)],
        () => [did('fall', seat), did('go', the('throne'), heir)],
        () => [did('leave', named(lore.patron(fallen)), seat), did('come', the('throne'), heir)],
      ])(),
    );
    const end = ch.eventsOfState(q).find((e) => e.t === 'state-end' && e.polity === q && e.year <= x.year);
    p.claim('event', end ? 'true' : 'false', end ? undefined : `${s.call(stateName(q))} was still there.`, { ...(end ? { event: end.id } : {}), polity: q });
  }
}

/** What everybody knows about an old king: one thing. Signs in the sky are remembered with the year, and that is worth gold. */
function remark(p: Page, s: Scene, e: Entry, chance: number): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const x = rng.fork('remark', e.reign.from, e.polity);
  const seat = ch.capitalOf(e.polity, e.reign.from);
  const w = he(lore.great(e.who));
  const sky = ch.eventsOfTown(seat).find((y): y is Extract<HEvent, { t: 'eclipse' }> => y.t === 'eclipse' && y.year > e.reign.from && y.year < e.reign.from + e.years);
  if (sky && x.fork('sky').chance(0.4)) {
    const n = sky.year - e.reign.from;
    p.say({ ...dark(sky.kind, seenFrom(lore, seat, sky)), obl: [on(c('year', { ord: n, of: w }))] });
    p.true('date', { event: sky.id, person: e.who, polity: e.polity });
    return;
  }
  if (!x.fork('deed').chance(chance)) return;
  const big = ch
    .eventsOfState(e.polity)
    .filter((y) => y.year >= e.reign.from && y.year < e.reign.from + Math.max(1, e.years) && ['conquest', 'sack', 'reform', 'battle'].includes(y.t) && luckOf(lore, y, e.polity) >= 0)
    .concat(ch.eventsOfPerson(e.who).filter((y) => y.t === 'building' && y.year <= s.year))
    .sort((p_, q) => q.weight - p_.weight || p_.id - q.id)[0];
  const t = big && tale(lore, big, { him: e.who, ours: e.polity, rng: x });
  if (t) p.say(t[0]).true('event', { event: big.id, person: e.who });
}

/** How much of the sun was covered as seen from a town. */
export function seenFrom(lore: Lore, town: SettlementId, e: Extract<HEvent, { t: 'eclipse' }>): number {
  return lore.eclipses(town, e.year).find((x) => x.kind === e.kind && x.day === e.day)?.seen ?? e.magnitude;
}

// -- Years --------------------------------------------------------------------------------------------------------------

/** The sky over a town in a year: what a chronicle notes with the day. */
function signs(s: Scene, town: SettlementId, year: number): { day: number; x: Clause; e: HEvent }[] {
  const { lore } = s;
  const out: { day: number; x: Clause; e: HEvent }[] = [];
  for (const e of lore.ch.eventsBetween(year, year)) {
    if (e.t === 'eclipse' && e.settlements.includes(town)) out.push({ day: e.day, x: dark(e.kind, seenFrom(lore, town, e)), e });
    else if (e.t === 'comet' || e.t === 'newstar') out.push({ day: e.day, x: tale(lore, e, { rng: s.rng })![0], e });
  }
  return out;
}

/** A king tells his years himself, and some of them he does not tell. */
function annals(p: Page, s: Scene, r_: Reign, polity: PolityId, until: number): void {
  const { lore, rng } = s;
  const { traits } = lore.h.persons[r_.person]!;
  const vain = Math.min(1, 0.2 + 0.8 * traits.vain);
  const met = new Set<string>();
  p.title = `Annals of ${s.call(named(lore.great(r_.person)))}`;
  p.say(is(I, s.f.titled(r_.person, s.gods, 4))).true('reign', { person: r_.person, polity });
  p.say(...s.f.one<() => Line[]>('annals-open', [() => [did('give', named(s.gods[0]!), the('throne'), { r: I })], () => [did('call', named(s.gods[0]!), I, by(my('name')))], () => [did('sit', I, at(of('throne', my('father')))), did('put', named(s.gods[0]!), thepl('weapon'), at(my('hand')))]])());
  // In one of the years when nothing happened he went hunting. The scribes liked the number.
  const quiet: number[] = [];
  for (let y = r_.from + 1; y <= until; y++) if (doings(lore, polity, s.town, y, y).length === 0) quiet.push(y);
  const hunt = quiet.length > 0 && rng.fork('hunt').chance(0.3 + 0.5 * traits.vain) ? rng.fork('hunt', 'year').pick(quiet) : -1;
  const said = quiet.filter((y) => y !== hunt);
  const idle = said.length > 0 && rng.fork('idle').chance(0.5) ? rng.fork('idle', 'year').pick(said) : -1;
  let told = 0;
  for (let y = r_.from; y <= until && told < 10; y++) {
    const year = y === r_.from ? the('year', { rel: did('become', I, as(c('king')), on(gap())) }) : c('year', { ord: y - r_.from, of: I });
    const start = p.length;
    const eye = { me: r_.person, ours: polity, rng: rng.fork('eye', y) };
    for (const x of signs(s, s.town, y)) {
      if (!rng.fork('sky', y).chance(0.75)) continue;
      p.say({ ...x.x, obl: [...(p.length === start ? [on(year)] : []), ...(x.x.obl ?? []), on(s.f.dayNP(y, x.day))] }).true('date', { event: x.e.id });
      if (rng.fork('meaning', y).chance(0.7)) p.say(did('say', thepl('diviner'), that(is(it, c('sign', { of: my('victory') })))));
    }
    const shown = doings(lore, polity, s.town, y, y).filter((e) => e.t !== 'raid' && (e.t === 'building' ? e.by === r_.person : true) && !(e.t === 'treaty' && luckOf(lore, e, polity) < 0));
    relate(p, s, shown, { eye, vain, bold: vain > 0.6, met }, 4);
    if (y === hunt) {
      const n = rng.fork('prey').between(4, 70);
      const real = Math.max(1, Math.round(n / rng.fork('cage').range(4, 12)));
      p.say(both(did('to-hunt', I, pl(s.eco.beast)), did('kill', I, some(n, s.eco.beast)))).claim('quantity', 'inflated', real === 1 ? 'There was one. It came out of a cage.' : `There were ${s.call(some(real, s.eco.beast))}. They came out of a cage.`);
    } else if (y === idle) p.say(both(did('march', I, not), did('rest', my('army'))));
    if (p.length === start) continue;
    // The year stands before its first sentence.
    const u = p.utterances[start]!;
    if (u.t === 's' && !(u.cs[0]!.obl ?? []).some((o) => o.role === 'in-time')) p.utterances[start] = { ...u, cs: [{ ...u.cs[0]!, obl: [on(year), ...(u.cs[0]!.obl ?? [])] }, ...u.cs.slice(1)] };
    told++;
  }
  p.say(...s.f.one<() => Line[]>('annals-end', [() => [did('write', the('scribe'), this_, from(of('mouth', I)))], () => [is(some('every', 'word'), 'true')], () => [], () => [did('see', named(s.gods[0]!), it)]])());
}

/** Whether a year has something in it that a temple writes down. */
function eventful(lore: Lore, town: SettlementId, polity: PolityId, seat: SettlementId, year: number): boolean {
  const { ch } = lore;
  if (ch.eventsBetween(year, year).some((e) => (e.t === 'eclipse' && e.settlements.includes(town)) || e.t === 'comet' || e.t === 'newstar')) return true;
  return ch.state(polity).reigns.some((r) => r.from === year) || doings(lore, polity, seat, year, year).some((e) => worth(e));
}
const worth = (e: HEvent): boolean => (e.weight > 0.16 && e.t !== 'treaty' && e.t !== 'marriage') || e.t === 'famine' || e.t === 'plague' || e.t === 'flood' || e.t === 'quake';

/** What a temple wrote down year by year for itself. It had no reason to lie, and it says so by not saying so. */
function chronicle(p: Page, s: Scene, polity: PolityId, years: readonly number[]): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const seat = ch.capitalOf(polity, years[0]!);
  const met = new Set<string>();
  const { dating } = lore.comm(s.comm).calendar;
  p.title = `Chronicle of ${s.call(townName(s.town))}`;
  p.hearsay = true;
  for (const y of years) {
    const eye = { ours: polity, rng: rng.fork('eye', y) };
    const reign = ch.state(polity).reigns.find((r) => r.from === y);
    p.line(s.f.yearNP(y) ?? c('year', { count: 'other', num: 'sg' }));
    const start = p.length;
    if (reign) {
      const old = before_(lore, polity, reign);
      if (old) {
        const O = named(lore.great(old.person));
        const xs: Record<Reign['end'], () => Line> = {
          died: () => did('die', O), killed: () => got('kill', O), assassinated: () => got('kill', O, at(of('bed', he(lore.great(old.person))))), deposed: () => did('flee', O), battle: () => did('fall', O, at(the('battle'))), plague: () => did('die', O, from(c('plague'))), abdicated: () => did('leave', O, the('throne')), 'end-of-state': () => did('fall', the('throne')),
        };
        p.say(xs[old.end]()).true('event', { person: old.person, polity });
      }
      // Where years are called after their kings, the first line has said it already.
      const N = named(lore.great(reign.person));
      if (reign.how === 'usurped') p.say(did('seize', N, the('throne'))).true('reign', { person: reign.person, polity });
      else if (dating !== 'regnal' || !old) p.say(did('take', N, the('throne'))).true('reign', { person: reign.person, polity });
    }
    for (const x of signs(s, s.town, y)) {
      p.say({ ...x.x, obl: [...(x.x.obl ?? []), on(s.f.dayNP(y, x.day))] }).true('date', { event: x.e.id });
      if (x.e.t === 'eclipse' && rng.fork('omen', y).chance(0.4)) p.say(s.rng.fork('fear', y).pick([did('strike', the('people'), thepl('drum')), did('weep', pl('woman'), at(the('street'))), did('stay', the('king'), at(of('house', it)), during(some(3, 'day'))), did('give', the('king'), some(7, 'sheep'), { r: named(s.gods[0]!) })]));
    }
    relate(p, s, doings(lore, polity, seat, y, y).filter(worth), { eye, vain: 0, met }, 3);
    if (p.length > start && s.eco.dearth(y) > 0.3 && rng.fork('price', y).chance(0.7)) {
      const n = Math.max(1, Math.round(1 / s.eco.worth(s.eco.staple, y)));
      p.say(did('buy', some(1, 'ounce', { of: c('silver') }), s.eco.amount(s.eco.staple, n), 'only')).true('quantity');
    }
  }
}

/** The clerks' own list of years, without which nobody can say how old a debt is. One line a year, nothing left out. */
function yearList(p: Page, s: Scene, polity: PolityId, from_: number, to_: number): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const seat = ch.capitalOf(polity, from_);
  p.title = `List of ${to_ - from_ + 1} years`;
  p.say(...s.f.one<() => Line[]>('years-head', [() => [item(thepl('year'))], () => [is(pro(3, 'pl', { dem: 'this' }), thepl('year'))], () => [item(thepl('year', { of: stateName(polity) }))]])());
  const eponyms = lore.comm(s.comm).calendar.dating === 'eponym';
  for (let y = from_; y <= to_; y++) {
    const np = s.f.yearNP(y);
    if (!np) continue;
    p.line(np).true('date');
    if (!eponyms) continue;
    const eye = { ours: polity, rng: rng.fork('eye', y) };
    const [sign] = signs(s, s.town, y);
    if (sign) {
      p.say({ ...sign.x, obl: [...(sign.x.obl ?? []), on(s.f.dayNP(y, sign.day))] }).true('date', { event: sign.e.id });
      continue;
    }
    const big = doings(lore, polity, seat, y, y).filter((e) => e.t !== 'treaty' && e.t !== 'raid').sort((x, z) => z.weight - x.weight || x.id - z.id)[0];
    if (!big) {
      if (rng.fork('home', y).chance(0.35)) p.say(did('stay', the('king'), at(the('land'))));
      continue;
    }
    const t = big.t === 'war' || big.t === 'battle' || big.t === 'siege' ? undefined : tale(lore, big, eye);
    if (t) p.say(t[0]).true('event', { event: big.id });
    else if (big.t === 'war') p.line(undefined, { role: 'against', np: stateName(big.attacker === polity ? big.defender : big.attacker) }).true('event', { event: big.id });
    else if (big.t === 'siege') p.line(undefined, { role: 'against', np: townName(big.settlement) }).true('event', { event: big.id });
    else if (big.t === 'battle') p.line(undefined, { role: 'against', np: stateName(big.winner === polity ? big.loser : big.winner) }).true('event', { event: big.id });
  }
  tally(p, s, (n) => some(n, 'year'), to_ - from_ + 1);
}

// -- What is kept where -------------------------------------------------------------------------------------------------

export function chronicles(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const states = [...new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0))];
  for (const polity of states) {
    for (const x of listsOf(d, polity)) {
      const write: Note['write'] = (p, s) => kinglist(p, s, x);
      const base = { genre: 'king-list' as const, events: [], write };
      if (x.at === town) {
        d.add({ ...base, key: x.key, year: x.year, day: x.day, place: x.interest === 'clerk' ? 'palace' : 'temple', support: x.interest === 'house' ? 'stela' : undefined });
        continue;
      }
      // A pupil in another town copies it, a lifetime later as a rule, word for word.
      const rng = d.rng('listcopy', x.key);
      const year = x.year + rng.between(4, 90);
      if (rng.chance(0.05) && ch.stateOf(town, year) === polity) d.add({ ...base, key: `${x.key}/copy`, year, day: rng.int(lore.yearDays), place: 'school', care: 0.6, copy: { at: x.at, key: x.key }, model: { at: x.at, year: x.year, day: x.day } });
    }
    const seat = (y: number): boolean => ch.capitalOf(polity, y) === town && ch.stateOf(town, y) === polity;
    const st = ch.state(polity);
    st.reigns.forEach((r_, i) => {
      const next = st.reigns[i + 1]?.from ?? r_.to;
      const until = Math.max(r_.from, next - 1);
      if (yearsOf({ ...r_, to: until }) < 4 || !seat(until)) return;
      const rng = d.rng('annals', polity, i);
      const busy = ch.eventsOfState(polity).filter((e) => e.t === 'war' && e.attacker === polity && e.year >= r_.from && e.year <= until).length;
      const { traits } = lore.h.persons[r_.person]!;
      if (busy > 0 && rng.chance(0.2 + 0.3 * traits.vain + 0.25 * traits.learned)) d.add({ key: `y${polity}.${i}`, genre: 'annals', year: until, day: rng.int(lore.yearDays), place: 'palace', voice: lore.great(r_.person), support: rng.fork('on').pick(['cylinder', 'cylinder', 'wall', 'rock', undefined]), write: (p, s) => annals(p, s, r_, polity, until) });
    });
  }
  // Chronicles of the temple and the year lists of the clerks, one after the other through the whole life of the town.
  for (const span_ of d.spans) {
    const rng = d.rng('years', span_.from);
    for (let y = span_.from + rng.between(20, 60), k = 0; y < span_.to; y += rng.fork('gap', k++).between(45, 90)) {
      const polity = ch.stateOf(town, y);
      if (polity < 0 || ch.capitalOf(polity, y) !== town) continue;
      const x = rng.fork('k', k);
      const back = (n: number): number => Math.max(span_.from, ch.state(polity).founded, y - n);
      if (x.fork('temple').chance(0.65)) {
        // It goes back until it has filled its column.
        const years: number[] = [];
        const most = x.fork('len').between(6, 11);
        for (let z = y; z >= back(90) && years.length < most; z--) if (eventful(lore, town, polity, town, z)) years.unshift(z);
        if (years.length >= 4) d.add({ key: `t${y}`, genre: 'annals', year: y, day: x.int(lore.yearDays), place: 'temple', write: (p, s) => chronicle(p, s, polity, years) });
      }
      const dating = lore.comm(d.chancery(y)).calendar.dating;
      if ((dating === 'eponym' || dating === 'event') && x.fork('list').chance(0.7)) d.add({ key: `l${y}`, genre: 'annals', year: y, day: x.fork('ld').int(lore.yearDays), place: 'palace', write: (p, s) => yearList(p, s, polity, back(x.fork('llen').between(9, 22)), y) });
    }
  }
}
