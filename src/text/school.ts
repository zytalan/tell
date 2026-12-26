/**
 * The school: what a class left on the floor of the house where it was taught, letters between school and home, and the
 * wisdom that is copied there. Pupils write on what costs nothing, clay that is kneaded again, sherds, bones; so nobody
 * keeps it, and nobody carries it away either.
 */
import { soundsFrom } from '../script/index.ts';
import type { SettlementId } from '../history/types.ts';
import { dpow, ramp, type Rng } from '../kernel/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, type House, type Small } from './folk.ts';
import { cut, copied, exercise, FIELDS, godList, numbers, riddles, roads, signRow, table, WARE_KINDS, wareList, wordList } from './lessons.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import type { Clause, Named } from './say.ts';
import {
  I, a, about, along, as, ask, asked, asks, at, c, can, cannot, did, do_, does, for_, from, gap, has, he, is, it, mayNot, my, named, not, of, on, our, pl, r, rel, since, some, that1, the, thepl, they, this1, this_, to, wants, was, we, when, who, will, you,
  your,
} from './say.ts';
import { LAST_COUNSEL, counsels } from './sayings.ts';
import { learning, schoolsOf, type SchoolHouse } from './schoolhouse.ts';
import { crown, idOf, townName } from './tidings.ts';
import type { Support } from './types.ts';

const nobody = some('no', 'person');
const say = (p: Page, xs: readonly Line[]): void => void p.say(...xs);

// -- Letters between school and home ----------------------------------------------------------------------------------

const he_ = he({ sex: 'm' });

/** From a boy who is away at school. What he wants comes at the end, as always. */
function homeLetter(p: Page, s: Scene, h: House, kid: Small, school: SettlementId): void {
  const { rng } = s;
  const n = rng.between(14, 90);
  p.title = `${s.call(named(kid))} writes home from the school in ${s.call(townName(school))}`;
  s.f.address(p, named(kid), named(h.head, { appos: [my('father')] }));
  s.f.greet(p, s.gods, 'equal');
  const blow = rng.fork('blow').pick<Clause>([did('speak', I), did('laugh', I), did('sleep', I), did('eat', I), did('look', I, a('bird')), was(my('hand'), 'dirty'), did('dance', I)]);
  const NEWS: readonly Line[][] = [
    [is(the('broth', { of: the('school') }), c('water')), has('see', a('fish'), the('broth'), 'once')],
    [did('strike', the('teacher'), I, 'yesterday', since(blow)), did('strike', he_, I, 'again', since(did('be-silent', I)))],
    [does('have', the('son', { of: the('judge') }), some(2, 'cloak')), cannot(he_, 'read')],
    [does('know', I, some(n, 'sign')), does('write', I, your('name'), 'daily')],
    [is(my('bed'), 'cold'), does('sleep', I, along(the('dog', { of: the('teacher') })))],
    [does('teach', the('teacher'), r(I), pl('word', rel(does('speak', nobody, gap())))), does('ask', I, asks('why', does('learn', we, they))), does('be-silent', he_)],
    [does('read', my('teacher'), some('every', 'letter')), is(he_, a('man', { adj: ['good'] }))],
    [has('to-count', I, thepl('brick', { of: the('wall') })), does('have', the('wall'), some(n * 7 + 3, 'brick'))],
  ];
  const HOME: readonly Line[][] = [
    [ask('seek', the('dog'), I)],
    [mayNot('touch', my('sister'), my('box'))],
    [{ ...does('come', the('feast')), mood: 'q', ask: 'when' }, does('to-count', I, thepl('day'))],
    [ask('have', the('cow'), a('calf'))],
    [who('sleep', 'pres', at(my('bed')), 'now')],
  ];
  const WANTS: readonly Line[][] = [
    [is(my('sandal', { num: 'pl' }), 'small', 'now'), do_('send', pl('sandal'), r(I))],
    [is(my('lamp'), 'empty'), do_('send', c('oil'), r(I))],
    [do_('send', c('bread'), r(I)), do_('send', the('bread'), 'secretly')],
    [wants(I, 'return', to(our('house'))), can(I, 'to-plough')],
    [does('ask', the('teacher'), r(I), 'daily', about(the('silver'))), do_('send', the('silver'), r(he_))],
  ];
  for (const xs of rng.fork('news').sample(NEWS, 2)) say(p, xs);
  say(p, rng.fork('home').pick(HOME));
  say(p, rng.fork('want').pick(WANTS));
  s.f.close(p, s.gods, 'equal');
}

/** What a teacher writes to a father, who after all pays for it. */
function schoolReport(p: Page, s: Scene, h: House, kid: Small, teacher: Small): void {
  const { rng } = s;
  const n = rng.between(20, 80);
  const son = your(kid.sex === 'f' ? 'daughter' : 'son');
  const x = he(kid);
  p.title = `${s.call(named(teacher))} the teacher writes about ${s.call(named(kid))}`;
  s.f.address(p, named(teacher, { appos: [c('teacher')] }), named(h.head));
  s.f.greet(p, s.gods, 'equal');
  const NEWS: readonly Line[][] = [
    [does('know', son, some(n, 'sign')), did('know', x, some(n + 1, 'sign'), 'yesterday')],
    [does('write', son, 'rightly'), does('write', x, 'often', not)],
    [has('bury', son, some(4, 'grandmother'), on(this1('year')))],
    [does('sing', son, 'rightly'), is(the('song'), about(my('beard')))],
    [did('strike', I, son), did('to-help', that1('stick'), x, not), did('give', I, c('honey'), r(x)), has('learn', x, the('list', { adj: ['whole'] }))],
    [did('ask', son, r(I), asks('why', does('learn', we, this_))), did('strike', I, x), does('know', I, it, not)],
  ];
  const LAST: readonly Line[][] = [
    [does('have', x, a('hand', { adj: ['strong'] })), ask('have', you, a('field'))],
    [has('come', the('silver', { of: this1('year') }), not)],
    [has('drink', x, the('ink')), do_('send', c('ink'), r(I))],
    [will('become', x, as(a('scribe'))), has('see', I, pl('scribe', { adj: ['bad'] }))],
    [do_('to-hide', the('cloak', { of: of('brother', x) })), does('come', x, along(it), not)],
  ];
  for (const xs of rng.fork('news').sample(NEWS, 2)) say(p, xs);
  say(p, rng.fork('last').pick(LAST));
  s.f.close(p, s.gods, 'equal');
}

// -- Wisdom -----------------------------------------------------------------------------------------------------------

function collection(p: Page, s: Scene, part: number, n: number): void {
  copied(p, s, part, n);
  p.title = 'A collection of sayings';
}

/** The words of a father, and if possible of a famous one. */
function wisdom(p: Page, s: Scene, who_: Named | undefined): void {
  const { lore } = s;
  const all = counsels(lore, s.eco, s.comm, s.year);
  const start = s.rng.int(all.length);
  if (who_) {
    p.title = `The words of ${s.call(named(who_))} to his son`;
    p.line(thepl('word', { of: named(who_, { appos: [crown(lore, idOf(who_))] }) }), to(of('son', he(who_))));
    p.claim('authority', 'legend', `Fathers said these things long before ${s.call(named(who_))} was born. Somebody has given them a better father.`, { person: idOf(who_) });
  } else {
    p.title = 'The words of a father to his son';
    p.line(thepl('word', { of: a('father') }), to(of('son', he_)));
  }
  for (let k = 0; k < Math.min(9, all.length); k++) say(p, all[(start + k) % all.length]!.say());
  say(p, s.f.one('counsel-end', LAST_COUNSEL)());
}

// -- What a class leaves behind -----------------------------------------------------------------------------------------

type Lesson = 'row' | 'numbers' | 'wares' | 'words' | 'gods' | 'roads' | 'sums' | 'line' | 'sayings' | 'riddles' | 'old';

/**
 * What is learnt, by whom (0 = beginners, 3 = the last class), and how much of a hundred pieces is that. Pupils drop out all
 * the way, so there is most of what comes first.
 */
const COURSE: readonly { what: Lesson; grade: number; share: number }[] = [
  { what: 'row', grade: 0, share: 30 }, { what: 'numbers', grade: 0, share: 13 }, { what: 'wares', grade: 1, share: 15 }, { what: 'words', grade: 1, share: 18 }, { what: 'gods', grade: 2, share: 2 }, { what: 'roads', grade: 2, share: 2 },
  { what: 'sums', grade: 2, share: 6 }, { what: 'line', grade: 2, share: 5 }, { what: 'sayings', grade: 2, share: 5 }, { what: 'riddles', grade: 3, share: 1 }, { what: 'old', grade: 3, share: 3 },
];
/** As long as there are only pictures nobody can write a sentence, and what has no picture not even by itself. */
const PICTURES: readonly Lesson[] = ['row', 'numbers', 'wares', 'sums'];

/** Share of the year in which a palm of clay does not dry on the sill: rain against what the sun can take away. */
function wetness(d: Desk): number {
  const { planet, h } = d.lore;
  const c = h.settlements[d.town]!.cell;
  return ramp(planet.rain[c]! / (300 + 55 * Math.max(0, planet.temp[c]!)), 0.25, 0.9);
}

/**
 * Clay is kneaded again and again, where it dries. In the rain, and wherever nobody writes on clay, there are sherds and bones on
 * every dump. Only the last class gets a proper leaf.
 */
function stuff(d: Desk, year: number, grade: number, rng: Rng): Support {
  const usual = d.lore.medium(d.tradition(year), year, rng.fork('medium'));
  if (usual === 'clay') return rng.chance(0.1 + 0.6 * wetness(d)) ? 'potsherd' : 'tablet';
  if (grade === 3 && rng.chance(0.3)) return usual;
  return rng.chance(0.85) ? 'potsherd' : 'bone';
}

/** Signs a child gets onto it: a tablet as large as a palm, a sherd as it has broken. */
const room = (on: Support, rng: Rng): number => (on === 'potsherd' ? rng.between(12, 38) : on === 'bone' ? rng.between(8, 18) : rng.between(22, 72));

/** Whatever has broken off a pot or a cow: whole texts have no room on it. */
const small = (on: Support): boolean => on === 'potsherd' || on === 'bone';

/** Another way of writing that somebody here has to know as well: that of the last generation, or that of the merchants from abroad. */
function otherWriting(d: Desk, year: number): number | undefined {
  const { lore, town } = d;
  const own = d.tradition(year);
  const spans = d.spans.filter((x) => x.tradition !== own && x.from <= year && year < x.to + 60).map((x) => x.tradition);
  const abroad = lore.ch.town(town).quarters.filter((q) => q.from <= year && year < q.to).map((q) => d.tradition(year, q.home));
  return [...spans, ...abroad].find((x) => {
    if (x < 0 || x === own) return false;
    const { ended } = lore.tradition(x);
    return soundsFrom(lore.planet, lore.h, x) <= year && (ended < 0 || year <= ended);
  });
}

/** What the class of one summer left on the floor: the same exercise in several hands, most of it by those who had just begun. */
function classroom(d: Desk, house: SchoolHouse, key: string, year: number, n: number, teacher: Small, rng: Rng): void {
  const { lore, town, folk } = d;
  const comm = d.chancery(year);
  const tradition = d.tradition(year);
  const old = lore.classical(tradition, year);
  const other = otherWriting(d, year);
  const signs = soundsFrom(lore.planet, lore.h, tradition) <= year;
  const size = rng.fork('size').between(5, 10);
  const pupils = Array.from({ length: size }, (_, k) => folk.make({ id: `${town}/${key}/pupil${k}`, town, comm, sex: rng.fork('sex', k).chance(0.12) ? 'f' : 'm', born: year - 8 - Math.round((6 * k) / size) - rng.fork('age', k).int(2), trade: 'pupil' }));
  /** Whoever has got so far. The benches of the beginners are the full ones. */
  const grade = (g: number): Small[] => pupils.slice(Math.floor(size * [0, 0.4, 0.66, 0.85][g]!), Math.max(Math.ceil(size * [0.45, 0.7, 0.9, 1][g]!), 1));
  // The town burned after the last lesson, so that lesson was before the fire.
  const fire = house.end !== undefined && year === house.to ? lore.dayOf(lore.h.events[house.end]!) : lore.yearDays;
  const days = (r_: Rng): number => r_.int(Math.max(1, fire));

  /** One exercise, set to so many. Each writes on what he has picked up himself. */
  const set = (id: string, g: number, hands: number, write: (on: Support, r_: Rng) => Note['write'], x: Partial<Note> & { own?: boolean } = {}): void => {
    const { own, ...more } = x;
    const r = rng.fork(id);
    const day = days(r.fork('day'));
    const class_ = r.fork('who').shuffle(grade(g));
    const master = !own && hands > 1 && r.fork('model').chance(0.3);
    for (let k = 0; k < hands; k++) {
      const model = master && k === 0;
      const who_ = class_[k % class_.length]!;
      const on = stuff(d, year, g, r.fork('stuff', k));
      d.add({
        key: `${key}/${id}.${k}`, genre: 'school', year, day, place: 'school', support: on, care: 0.1,
        ...(model ? { voice: teacher, scribe: d.hand({ ...teacher, trade: 'scribe' }, year) } : { voice: who_, scribe: pen(d, who_, year, g) }),
        write: write(on, r.fork('piece', k)), ...(k > 0 && !own ? { copy: { at: town, key: `${key}/${id}.0` } } : {}), ...more,
      });
    }
  };

  for (const { what, grade: g, share } of COURSE) {
    if (!signs && !PICTURES.includes(what)) continue;
    const r = rng.fork(what);
    const want = (n * share) / (signs ? 100 : 64);
    let left = Math.floor(want) + (r.chance(want % 1) ? 1 : 0);
    for (let i = 0; left > 0; i++) {
      const id = `${what}${i}`;
      const q = r.fork(i);
      const hands = Math.min(left, grade(g).length + 1, 1 + [0.7, 0.55, 0.4, 0.3].findIndex((x, k) => !q.fork('hands', k).chance(x)) || 5);
      left -= hands;
      const part = q.fork('part').float();
      switch (what) {
        case 'row': {
          const way = other !== undefined && q.fork('two').chance(0.3) ? 3 : q.fork('way').weighted([0.28, 0.44, 0.2, 0, 0.08]);
          set(id, way === 3 ? 2 : g, hands, (on, x) => {
            const most = room(on, x);
            const row = way === 0 ? { from: 0, most, times: x.between(3, 6) } : way === 1 ? { from: 0, most: on !== 'potsherd' && on !== 'bone' && x.chance(0.25) ? 130 : most } : way === 2 ? { from: 0.15 + 0.85 * part, most } : way === 3 ? { from: 0, most, beside: other! } : { from: 0, most, names: true };
            return (p) => signRow(p, row);
          }, { own: true });
          break;
        }
        case 'numbers':
          set(id, g, hands, (on) => (p, s) => numbers(p, s, part < 0.6 ? 0 : 1, on === 'bone' ? 5 : on === 'potsherd' ? (part < 0.3 ? 10 : 6) : part < 0.3 ? 20 : 10), { own: true });
          break;
        case 'wares': {
          const kind = q.fork('kind').pickWeighted(WARE_KINDS, ([, w]) => w)![0];
          set(id, g, hands, (on, x) => (p, s) => wareList(p, s, kind, part, on === 'bone' ? 3 : on === 'potsherd' ? x.fork('n').between(3, 6) : x.fork('n').between(6, 11)));
          break;
        }
        case 'words': {
          const field = q.fork('field').pick(FIELDS);
          const two = signs && old !== undefined && q.fork('two').chance(0.25);
          set(id, two ? 2 : g, hands, (on, x) => (p, s) => wordList(p, s, field, part, on === 'bone' ? 4 : on === 'potsherd' ? x.fork('n').between(4, 8) : x.fork('n').between(8, 14), two), two ? { also: [old!] } : {});
          break;
        }
        case 'gods':
          set(id, g, hands, (on) => (p, s) => godList(p, s, small(on) ? 4 : 9));
          break;
        case 'roads':
          if (lore.ch.partnersOf(town, year).length > 2) set(id, g, hands, (on) => (p, s) => roads(p, s, small(on) ? 3 : 8));
          break;
        case 'sums':
          set(id, g, hands, (on) => (p, s) => table(p, s, q.fork('care').range(0.1, 0.6), small(on) ? 6 : 11));
          break;
        case 'line':
          for (let k = 0; k < hands; k++) set(`${id}/${k}`, g, 1, (on) => (p, s) => exercise(p, s, named(pupils[size - 1]!), named(teacher), small(on) ? 3 : 5));
          break;
        case 'sayings':
          set(id, g, hands, (on, x) => (p, s) => copied(p, s, part, on === 'tablet' ? x.fork('n').between(4, 7) : 3));
          break;
        case 'riddles':
          set(id, g, hands, (on) => (p, s) => riddles(p, s, part, small(on) ? 2 : 4));
          break;
        case 'old':
          oldKings(d, year, q, (write, x) => set(id, g, hands, (on) => write(small(on) ? 3 : 9), { own: true, ...x }));
          break;
      }
    }
  }
}

/** The hand of a pupil who has come so far. */
function pen(d: Desk, w: Small, year: number, grade: number): Note['scribe'] {
  const x = d.hand(w, year);
  return { ...x, training: Math.min(0.75, x.training + 0.13 * grade) };
}

/** The words of dead kings are good practice, and the king cannot see the mistakes. */
function oldKings(d: Desk, year: number, rng: Rng, set: (write: (most: number) => Note['write'], x: Partial<Note>) => void): void {
  const stone = rng.fork('stone').shuffle(d.notes.filter((x) => x.year < year - 25 && !x.copy && (x.genre === 'royal-inscription' || x.genre === 'letter-royal' || x.genre === 'king-list' || x.genre === 'law' || x.genre === 'hymn')))[0];
  if (!stone) return;
  const lines = rng.fork('lines').between(4, 9);
  const write = (most: number): Note['write'] => (p, s) => {
    stone.write(p, s);
    cut(p, Math.min(most, lines));
    p.title = `School copy. ${p.title}`;
  };
  set(write, { copy: { at: d.town, key: stone.key }, model: { at: stone.from ?? d.town, year: stone.year, day: stone.day }, comm: stone.comm ?? d.chancery(stone.year, stone.from ?? d.town), asOf: stone.asOf ?? stone.year, events: stone.events ?? [] });
}

/** A school and everything of it that was not kneaded again: most is of the last class, the rest from under older floors. */
function schoolhouse(d: Desk, house: SchoolHouse): void {
  const { town, folk } = d;
  const rng = d.rng('school', house.key);
  const all = 15 + Math.round(45 * dpow(rng.fork('n').float(), 1.7));
  const teacher = folk.make({ id: `${town}/${house.key}/teacher`, town, comm: d.chancery(house.from), sex: 'm', born: house.from - rng.fork('born').between(24, 40), trade: 'teacher', lives: 75 });
  const older = house.floors.length > 1 ? Math.round(all * rng.fork('older').range(0.25, 0.45)) : 0;
  house.floors.forEach((year, i) => {
    const last = i === house.floors.length - 1;
    const n = last ? all - older : Math.floor(older / (house.floors.length - 1));
    if (n > 0) classroom(d, house, `${house.key}/${i}`, year, n, teacher, rng.fork('class', i));
  });
}

export function school(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  for (const house of schoolsOf(lore, town)) schoolhouse(d, house);

  for (const span of d.spans) {
    for (let block = Math.floor(span.from / 200); block * 200 < span.to; block++) {
      const wise = d.rng('wisdom', block);
      const then_ = block * 200 + wise.int(200);
      if (then_ < span.from || then_ >= span.to || !d.allows('proverb', then_) || !wise.fork('kept').chance(0.7 * learning(lore, town, then_))) continue;
      const polity = ch.stateOf(town, then_);
      // The longest reign of old times has the most sayings.
      const sage = polity < 0 ? undefined : ch.state(polity).reigns.filter((x) => x.to < then_ - 60 && lore.great(x.person).sex === 'm').sort((q, r_) => r_.to - r_.from - (q.to - q.from) || q.from - r_.from)[0];
      const [part, n] = [wise.fork('part').float(), wise.fork('n').between(8, 13)];
      const father = wise.fork('father').chance(0.45);
      d.add({ key: `wisdom${block}`, genre: 'proverb', year: then_, day: wise.fork('day').int(lore.yearDays), place: 'school', write: father ? (p, s) => wisdom(p, s, sage && lore.great(sage.person)) : (p, s) => collection(p, s, part, n) });
    }
  }

  for (const h of d.folk.houses(town)) {
    if (h.wealth < 0.35) continue;
    const rng = d.rng('boy', h.key);
    const kid = [...h.sons, ...h.daughters.slice(0, 1)].find((x, k) => x.born + 9 >= h.from && x.born + 9 <= h.to && rng.fork('sent', k).chance(x.sex === 'm' ? 0.16 : 0.05));
    if (!kid) continue;
    const year = Math.min(h.to, kid.born + 9 + rng.fork('age').int(5));
    if (!alive(kid, year, 9) || !alive(h.head, year)) continue;
    const polity = ch.stateOf(town, year);
    const capital = polity < 0 ? town : ch.capitalOf(polity, year);
    const day = rng.fork('day').int(lore.yearDays);
    if (capital !== town && capital >= 0) d.add({ key: `${h.key}/pupil`, genre: 'school', year, day, place: 'house', from: capital, voice: kid, to: h.head, comm: h.comm, scribe: d.hand({ ...kid, trade: 'pupil' }, year), care: 0.25, write: (p, s) => homeLetter(p, s, h, kid, capital) });
    else if (d.isSeat(year)) {
      const teacher = d.folk.officer(`${town}/school`, 'teacher', town, year);
      d.add({ key: `${h.key}/report`, genre: 'school', year, day, place: 'house', voice: teacher, to: h.head, comm: h.comm, scribe: d.hand({ ...teacher, trade: 'scribe' }, year), care: 0.5, write: (p, s) => schoolReport(p, s, h, kid, teacher) });
    }
  }
}
