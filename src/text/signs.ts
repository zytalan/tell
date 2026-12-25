/**
 * People who watch. What they see is exact, because the sky does not lie and they have been taught to say on which night and how
 * much; what they make of it is another matter. From their books somebody who can reckon eclipses gets the year of everything
 * else: "in that year the king fell before Nemet".
 */
import type { EventId, HEvent, PolityId, SettlementId } from '../history/types.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import type { Small } from './folk.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { Clause, NP } from './say.ts';
import {
  I, a, as, asks, at, before, both, c, did, does, dont, during, from, gap, got, has, he, if_, is, it, like, may, mayNot, much, named, not, of, on, pl, price, rel, shall, some, the, they, thepl, this_, to, was, we, will,
} from './say.ts';
import { crown, dark, idOf, stateName, tale } from './tidings.ts';

const nobody = some('no', 'person');
const nothing = some('no', 'thing');

/** Something seen in the sky over a town. */
export interface Sign {
  t: 'solar' | 'lunar' | 'comet' | 'newstar';
  year: number;
  day: number;
  /** Part of the disc that was covered here. */
  seen: number;
  /** The entry in the chronicle, for the great ones. */
  event?: HEvent;
}

/** All signs over a town in some years, as exactly as the sky has them. */
export function signsOver(lore: Lore, town: SettlementId, from_: number, to_: number, least = 0.25): Sign[] {
  const cell = lore.cell(town);
  const known = lore.ch.eventsBetween(from_, to_);
  const out: Sign[] = [];
  for (const e of lore.planet.sky.eclipses(from_, to_)) {
    const seen = e.seenFrom(cell);
    if (seen < least) continue;
    const event = known.find((x) => x.t === 'eclipse' && x.year === e.year && x.day === e.day && x.kind === e.kind);
    out.push({ t: e.kind, year: e.year, day: e.day, seen, ...(event ? { event } : {}) });
  }
  for (const e of known) if (e.t === 'comet' || e.t === 'newstar') out.push({ t: e.t, year: e.year, day: e.day, seen: 1, event: e });
  return out.sort((x, y) => x.year - y.year || x.day - y.day);
}

export const ref = (x: Sign): { event?: EventId } => (x.event ? { event: x.event.id } : {});

/** What was seen, in one clause. */
export const seen_ = (x: Sign): Clause => (x.t === 'solar' || x.t === 'lunar' ? dark(x.t, x.seen) : did('appear', x.t === 'comet' ? a('comet') : a('star', { adj: ['new'] }), at(the('sky'))));

/** Year and day in front of a clause: "In year 3 of Orun, darkness covered the sun on day 14 of ...". */
export function dated(s: Scene, x: { year: number; day: number }, what: Clause, bare = false): Clause {
  const y = bare ? undefined : s.f.yearNP(x.year);
  return { ...what, obl: [...(what.obl ?? []), ...(y ? [on(y)] : []), on(s.f.dayNP(x.year, x.day))] };
}

/** How a comet looks, by what people compare it with. */
function looks(s: Scene, x: Sign): Line | undefined {
  if (x.event?.t !== 'comet') return undefined;
  const id = s.lore.planet.sky.comets[x.event.comet]?.look;
  if (!id) return undefined;
  return concept(id).pos === 'adj' ? was(it, id) : was(of('tail', it), like(a(id)));
}

const TALKED = new Set<HEvent['t']>(['battle', 'sack', 'siege', 'conquest', 'famine', 'plague', 'flood', 'quake', 'eruption', 'rebellion', 'accession', 'treaty', 'war', 'reform']);

/** What people would say came of it: the worst or the greatest thing of the twelve months after. */
function followed(lore: Lore, polity: PolityId, town: SettlementId, x: Sign): HEvent | undefined {
  const cell = lore.cell(town);
  const near = [...(polity >= 0 ? lore.ch.eventsOfState(polity) : []), ...lore.ch.eventsOfTown(town), ...lore.dearths().filter((e) => e.year >= x.year && e.year <= x.year + 1 && e.cells.includes(cell))];
  const n = lore.yearDays;
  const when_ = (e: HEvent): number => (e.year - x.year) * n + lore.dayOf(e) - x.day;
  return near.filter((e) => TALKED.has(e.t) && e.year >= x.year && e.year <= x.year + 1 && when_(e) > 0 && when_(e) <= n).sort((p, q) => Number(q.causes.includes(x.event?.id ?? -1)) - Number(p.causes.includes(x.event?.id ?? -1)) || q.weight - p.weight || p.id - q.id)[0];
}

/** An event as the last word on a sign. A change on the throne is told as an end, not as a beginning. */
function came(s: Scene, e: HEvent): Line[] {
  const { lore } = s;
  if (e.t === 'accession') {
    const old = lore.ch.state(e.polity).reigns.find((r_) => r_.person === e.after && r_.to === e.year);
    const K = lore.great(e.person);
    const next = did('become', named(K), as(crown(lore, e.person)));
    if (!old) return [next];
    const O = named(lore.great(old.person));
    const end = old.end === 'killed' || old.end === 'assassinated' ? got('kill', O) : old.end === 'deposed' ? did('lose', O, the('throne')) : old.end === 'battle' ? did('fall', O, at(the('battle'))) : did('die', O);
    return [both(end, next)];
  }
  return tale(lore, e, { ours: s.polity, here: s.town, rng: lore.rng.fork('came', e.id) }) ?? [];
}

// -- Reports ----------------------------------------------------------------------------------------------------------

/** A diviner to his king, the morning after. It is always the neighbours who are meant. */
function report(p: Page, s: Scene, w: Small, x: Sign): void {
  const { lore, rng } = s;
  p.title = x.t === 'comet' ? 'A diviner reports a comet' : x.t === 'newstar' ? 'A diviner reports a new star' : `A diviner reports an eclipse of the ${x.t === 'solar' ? 'sun' : 'moon'}`;
  const king = s.king ? named(s.king, { appos: [crown(lore, idOf(s.king))] }) : thepl('elder');
  const K = the(s.king?.sex === 'f' ? 'queen' : 'king');
  s.f.address(p, named(w, { appos: [c('diviner')] }), king);
  p.say(dated(s, x, seen_(x), true)).true('date', ref(x));
  const look = looks(s, x);
  if (look) p.say(look);
  else if (x.seen > 0.97 && x.t === 'solar') p.say(rng.fork('dark').pick<Line>([did('appear', thepl('star')), did('be-silent', thepl('bird')), did('sleep', thepl('hen'))]));
  const foe = s.polity < 0 ? undefined : lore.ch.neighboursOf(s.polity, s.year, 600)[0];
  p.say(does('look', the('sign'), foe === undefined ? thepl('stranger') : stateName(foe)));
  p.say(...s.f.one<() => Line[]>('sign-calm', [() => [does('look', it, we, not)], () => [mayNot('to-fear', K)], () => []])());
  p.say(
    ...rng.fork('advice').pick<Line[]>([
      [mayNot('go-out', K, during(some(3, 'day')))],
      [may('sit', c('man', { count: 'other' }), at(the('throne')), during(some(7, 'day'))), does('know', I, a('man')), will('seek', nobody, he({ sex: 'm' }))],
      [does('need', I, a('sheep')), will('ask', I, of('liver', it))],
      [has('write', I, it, at(the('list'))), does('sleep', I, not)],
    ]),
  );
}

// -- Books ------------------------------------------------------------------------------------------------------------

/** Signs of the past with what came after them. No text is worth more to somebody who wants to know when things happened. */
function book(p: Page, s: Scene, back: number): void {
  const { lore, rng } = s;
  // Only years of this state can be dated by its kings.
  const since = Math.max(s.year - back, lore.ch.town(s.town).rule.filter((x) => x.polity === s.polity && x.from <= s.year).pop()?.from ?? s.year);
  const all = signsOver(lore, s.town, since, s.year - 1, 0.3);
  const great = all.filter((x) => x.event || (x.t === 'solar' && x.seen > 0.6) || (x.t === 'lunar' && x.seen > 0.9));
  // A sign that meant something is kept, and each event has one sign. Of the empty ones two are left in, for honesty.
  const told = new Set<EventId>();
  const met: { x: Sign; e: HEvent | undefined }[] = [];
  for (const x of [...(great.length >= 3 ? great : all)].reverse()) {
    const e = followed(lore, s.polity, s.town, x);
    if (e && told.has(e.id)) continue;
    if (e) told.add(e.id);
    met.push({ x, e });
  }
  const list = [...rng.fork('which').sample(met.filter((m) => m.e), 5), ...rng.fork('empty').sample(met.filter((m) => !m.e), 2)].sort((q, r_) => q.x.year - r_.x.year || q.x.day - r_.x.day);
  p.title = list.length > 0 ? `Signs in the sky and what came of them, ${list.length} entries` : 'Signs in the sky: a book without entries';
  p.line(s.f.one<NP>('sign-title', [the('list', { of: thepl('sign') }), thepl('sign', { of: the('sky') }), c('thing', { num: 'pl', def: true, rel: did('see', thepl('diviner'), gap()) })]));
  for (const { x, e } of list) {
    p.say(dated(s, x, seen_(x))).true('date', ref(x));
    if (e) p.say(...came(s, e)).true('event', { event: e.id });
    else p.say(did('follow', nothing, it));
  }
  p.say(...s.f.one<() => Line[]>('sign-end', [() => [is(this_, 'true')], () => [did('write', I, not, asks('why', did('come', they)))], () => []])());
}

/** A year of the watchers: the sky, the river, the price of bread, and between them now and then a king. */
function diary(p: Page, s: Scene, year: number): void {
  const { lore, eco } = s;
  const { ch } = lore;
  p.title = 'Diary of a year: the sky, the river and the price of bread';
  const y = s.f.yearNP(year);
  if (y) p.line(y).true('date');
  const lines: { day: number; say(): void }[] = [];
  for (const x of signsOver(lore, s.town, year, year, 0.08)) lines.push({ day: x.day, say: () => p.say(dated(s, x, seen_(x), true)).true('date', ref(x)) });
  for (const w of lore.planet.sky.wanderers.slice(0, 2)) {
    // A wandering star comes back into the morning sky once in each of its turns.
    const day = Math.floor((((Math.floor((year * lore.planet.sky.yearDays) / w.synodicDays) + 1) * w.synodicDays) % lore.planet.sky.yearDays));
    const clause = did('appear', the('wandering-star', { adj: [w.colour] }), at(the('morning')));
    if (concept(w.colour).pos === 'adj') lines.push({ day, say: () => p.say(dated(s, { year, day }, clause, true)) });
  }
  const events = [...(s.polity >= 0 ? ch.eventsOfState(s.polity) : []), ...ch.eventsOfTown(s.town).filter((e) => e.t === 'plague' || e.t === 'flood' || e.t === 'quake' || e.t === 'building')].filter((e, i, xs) => e.year === year && (TALKED.has(e.t) || e.t === 'building') && xs.indexOf(e) === i);
  for (const e of events.sort((q, r_) => r_.weight - q.weight || q.id - r_.id).slice(0, 4)) {
    const day = lore.dayOf(e);
    const [first, ...rest] = came(s, e);
    if (first) lines.push({ day, say: () => p.say('cs' in first ? first : dated(s, { year, day }, first as Clause, true), ...rest).true('event', { event: e.id }) });
  }
  const reap = lore.dayIn(lore.cell(s.town), 0.6);
  const money = eco.money(year);
  const one = some(1, money === 'coin' ? 'coin' : 'ounce', money === 'coin' ? {} : { of: c('silver') });
  // Bread is dear before the harvest and cheap after it; how dear depends on the year.
  const bread = (day: number, dear: number): void => {
    const n = Math.max(1, Math.round(1 / eco.worth(eco.staple, year) / (money === 'coin' ? 2 : 1) / dear));
    lines.push({ day, say: () => p.say(dated(s, { year, day }, did('buy', one_, much(n, 'measure', eco.staple), price(one)), true)).true('quantity') });
  };
  if (money === 'silver' || money === 'coin') {
    bread(Math.max(0, reap - 40 - s.rng.fork('dear').int(20)), 1.25);
    bread(Math.min(lore.yearDays - 1, reap + 10 + s.rng.fork('cheap').int(20)), 0.9);
  }
  if (lore.river(s.town)) {
    const day = lore.dayIn(lore.cell(s.town), 0.15);
    const hands = Math.max(1, Math.round(13 * (1 - eco.dearth(year)) + s.rng.fork('river').int(3)));
    lines.push({ day, say: () => p.say(dated(s, { year, day }, did('rise', the('river'), some(hands, 'hand')), true)).true('quantity') });
  }
  if (eco.dearth(year) > 0.1) lines.push({ day: Math.min(lore.yearDays - 1, reap + 30), say: () => p.say(was(the('harvest'), 'small')) });
  lines.sort((q, r_) => q.day - r_.day).forEach((x) => x.say());
  if (lines.length < 6) p.say(did('see', we, pl('cloud'), during(some('many', 'night'))));
}
const one_: NP = pl('person');

// -- If this, then that -----------------------------------------------------------------------------------------------

const lamb = (n: number, part: string): Clause => does('have', a('lamb'), some(n, part));

/** What a birth or an animal means. The meaning is in the thing: two heads are two kings. */
const BIRTHS: readonly (readonly [Clause, Clause])[] = [
  [does('give-birth', a('ewe'), a('lion')), will('sit', a('king', { adj: ['strong'] }), at(the('throne')))],
  [lamb(2, 'head'), will('sit', some(2, 'king'), at(some(1, 'throne')))],
  [lamb(5, 'leg'), will('flee', the('army'), 'quickly')],
  [lamb(1, 'eye'), will('see', the('judge'), some(1, 'side'))],
  [does('have', a('child'), some('no', 'ear')), will('hear', the('king'), some('no', 'advice'))],
  [does('give-birth', a('woman'), some(3, 'son')), will('need', the('army'), they)],
  [does('give-birth', a('woman'), some(2, 'daughter')), will('pay', of('father', they), some(2, 'dowry'))],
  [does('enter', a('fox'), the('temple')), will('to-count', the('priest'), of('silver', the('god')))],
  [does('build', a('swallow-bird'), of('nest', it), at(the('palace'))), will('marry', of('daughter', the('king')), a('stranger'))],
  [does('weep', the('image', { of: a('god') })), will('leave', the('god'), the('town'))],
  [does('speak', a('dog')), dont('answer')],
  [is(the('river'), 'red'), will('fight', thepl('brother'))],
  [does('fight', pl('ant'), at(the('threshold'))), will('to-quarrel', thepl('neighbour'))],
  [does('fall', a('snake'), from(the('roof'))), will('die', the('man', rel(does('see', gap(), it))))],
  [does('sing', a('hen')), will('to-rule', a('woman'), the('house'))],
  [does('sleep', a('cat'), at(the('altar'))), shall(the('year'), 'quiet')],
];

const LIVERS: readonly (readonly [Clause, Clause])[] = [
  [is(a('hole'), at(the('side', { adj: ['right'], of: the('liver') }))), will('fall', a('wall'))],
  [is(a('hole'), at(the('side', { adj: ['left'], of: the('liver') }))), will('fall', the('wall', { of: the('enemy') }))],
  [does('have', the('liver'), some('no', 'gall')), will('have', the('army'), some('no', 'bread'))],
  [is(the('liver'), 'small'), shall(the('harvest'), 'small')],
  [does('touch', the('gall'), the('liver')), will('come', a('guest'))],
  [is(the('lung'), 'black'), will('come', a('fever'), to(the('palace')))],
  [is(the('heart'), 'big'), will('find', the('man'), c('silver'))],
];

/** What a kind of event is in the mouth of an omen. */
function foretold(e: HEvent, ours: PolityId): Clause {
  switch (e.t) {
    case 'accession':
      return e.how === 'usurped' ? will('sit', a('stranger'), at(the('throne'))) : will('die', the('king'));
    case 'battle':
      return e.loser === ours ? will('fall', the('army')) : will('defeat', the('king'), of('enemy', he({ sex: 'm' })));
    case 'sack':
    case 'siege':
      return will('stand', the('enemy'), before(the('gate')));
    case 'conquest':
      return e.by === ours ? will('take', the('king'), a('town')) : will('lose', the('king'), a('town'));
    case 'famine':
      return shall(c('famine'), { role: 'at', np: the('land') });
    case 'plague':
      return will('come', the('plague'));
    case 'flood':
      return will('come', the('river'), to(the('street')));
    case 'quake':
      return will('shake', the('earth'));
    case 'eruption':
      return will('fall', the('ash'));
    case 'rebellion':
      return will('to-rebel', a('town'));
    case 'treaty':
      return shall(c('peace'), { role: 'at', np: the('land') });
    default:
      return shall(c('war'), { role: 'at', np: the('land') });
  }
}

/** The handbook. Some of its lines remember something that once happened; the rest is older than anybody's memory. */
function handbook(p: Page, s: Scene): void {
  const { lore, rng } = s;
  p.title = 'Omens: if this is so, that will happen';
  const past = signsOver(lore, s.town, s.year - 160, s.year - 5, 0.6).filter((x) => x.event || x.t === 'solar' || x.seen > 0.9);
  let n = 0;
  const met = new Set<string>();
  for (const x of rng.fork('past').sample(past, 8)) {
    const e = followed(lore, s.polity, s.town, x);
    if (!e || n >= 3) continue;
    const month = s.f.monthNP(x.year, x.day);
    const cond: Clause = { ...seen_(x), tense: 'pres', ...(x.t === 'solar' || x.t === 'lunar' ? { obl: [on(month)] } : {}) };
    const key = `${x.t}${JSON.stringify(month)}`;
    if (met.has(key)) continue;
    met.add(key);
    p.say(foretelling(cond, foretold(e, s.polity)));
    p.claim('event', 'legend', `It remembers one case: ${s.tell(e)} That was ${s.year - e.year} years before, after such a sign.`, { event: e.id });
    n++;
  }
  // One school copies the same dozen for centuries.
  const canon = lore.rng.fork('omens', lore.lineage(s.f.tradition).pop()!.id);
  const births = canon.fork('births').sample(BIRTHS, 11);
  const livers = canon.fork('livers').sample(LIVERS, 5);
  const start = rng.fork('start').int(births.length);
  for (let k = 0; k < 5; k++) p.say(foretelling(...births[(start + k) % births.length]!));
  for (const x of rng.fork('livers').sample(livers, 2)) p.say(foretelling(...x));
}
const foretelling = (cond: Clause, then: Clause): Clause => ({ ...then, sub: [if_(cond)] });

// -- Who watches ------------------------------------------------------------------------------------------------------

export function signs(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const add = (n: Omit<Note, 'genre'>): void => d.add({ genre: 'omen', ...n });
  const learned = (year: number): boolean => d.allows('omen', year) && (d.isSeat(year) || ch.populationOf(town, year) > 5000 || lore.tradition(d.tradition(year)).purpose === 'ritual');
  const diviner = (year: number): Small => d.folk.officer(`${town}/temple`, 'diviner', town, d.chancery(year), year);

  for (const span of d.spans) {
    for (let year = span.from; year < span.to; year++) {
      if (!d.isSeat(year)) continue;
      const rng = d.rng('sky', year);
      // Great signs are always reported, shadows on the moon now and then.
      const great = ch.eventsBetween(year, year).some((e) => e.t === 'comet' || e.t === 'newstar' || (e.t === 'eclipse' && e.settlements.includes(town)));
      if (!(great ? rng.chance(0.4) : rng.chance(0.01)) || !learned(year)) continue;
      const seen = signsOver(lore, town, year, year, 0.3);
      const x = seen.find((y) => y.event) ?? seen[0];
      if (!x) continue;
      const w = diviner(year);
      add({ key: `sign${year}`, year, day: Math.min(lore.yearDays - 1, x.day + 1), place: 'palace', voice: w, ...(lore.ruler(ch.stateOf(town, year), year) ? { to: lore.ruler(ch.stateOf(town, year), year)! } : {}), events: x.event ? [x.event.id] : [], write: (p, s) => report(p, s, w, x) });
    }
    for (let block = Math.floor(span.from / 60); block * 60 < span.to; block++) {
      const rng = d.rng('watch', block);
      const year = block * 60 + rng.int(60);
      if (year < span.from + 12 || year >= span.to || !learned(year)) continue;
      const day = rng.fork('day').int(lore.yearDays);
      if (rng.fork('book').chance(0.5)) {
        const back = rng.fork('back').between(40, 170);
        add({ key: `book${block}`, year, day, place: 'temple', voice: diviner(year), care: 0.8, write: (p, s) => book(p, s, back) });
      }
      if (rng.fork('diary').chance(0.45)) add({ key: `diary${block}`, year, day: lore.yearDays - 1, place: 'temple', voice: diviner(year), care: 0.7, write: (p, s) => diary(p, s, year) });
      if (rng.fork('handbook').chance(0.35)) {
        const old = rng.fork('old').chance(0.4) ? lore.classical(d.tradition(year), year) : undefined;
        const key = `handbook${block}`;
        add({ key, year, day, place: 'school', write: handbook, care: 0.6, ...(old ?? {}) });
        const later = year + rng.fork('copy').between(15, 160);
        if (rng.fork('copied').chance(0.4)) add({ key: `${key}/copy`, year: later, day, place: 'school', copy: { at: town, key }, model: { at: town, year, day }, write: handbook, care: 0.4, ...(old ?? { comm: d.chancery(year) }) });
      }
    }
  }
}
