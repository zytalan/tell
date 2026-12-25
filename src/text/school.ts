/**
 * The school: rows of words, one line written until it is right, sums, sayings, copies of what kings once said, and letters
 * home. Pupils write badly and always the same things, which is why nobody is of more use to a decipherer.
 */
import type { SettlementId } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import { byField, type Field } from '../tongue/concepts/index.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, type House, type Small } from './folk.ts';
import { titles } from './gods.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import type { Clause, ConceptId, NP, Named } from './say.ts';
import {
  I, a, about, along, always, as, ask, asked, asks, at, c, can, cannot, did, do_, does, dont, ever, for_, from, gap, has, he, is, it, mayNot, much, my, named, not, of, on, our, pl, r, rel, since, some, that1, the, thepl, they,
  this1, this_, to, wants, was, we, when, who, will, you, your,
} from './say.ts';
import { LAST_COUNSEL, RIDDLES, counsels, sayings } from './sayings.ts';
import { crown, idOf, townName } from './tidings.ts';

const nobody = some('no', 'person');
const say = (p: Page, xs: readonly Line[]): void => void p.say(...xs);

// -- Rows of words ----------------------------------------------------------------------------------------------------

/** What schools make lists of. */
const FIELDS: readonly Field[] = ['beasts', 'herding', 'plants', 'trades', 'stone', 'body', 'food', 'vessels', 'cloth', 'kin', 'land', 'water', 'sky', 'war', 'farming', 'house', 'craft', 'time', 'writing', 'rule'];

/** The list of a school in its order, which is the same wherever the letters came from the same teachers. */
function wordsOf(s: Scene, field: Field): ConceptId[] {
  const { lore, eco } = s;
  return lore.rng
    .fork('lists', lore.lineage(s.f.tradition).pop()!.id, field)
    .shuffle(byField[field].filter((x) => x.pos === 'n').map((x) => x.id))
    .filter((id) => eco.known(id, s.year));
}

function wordList(p: Page, s: Scene, field: Field, part: number, n: number, two: boolean): void {
  const words = wordsOf(s, field);
  const start = Math.floor(part * Math.max(1, words.length - n));
  const mine = words.slice(start, start + n);
  p.title = `Word list${two ? ' in two languages' : ''}: ${field}, words ${start + 1} to ${start + mine.length} of ${words.length}`;
  for (const id of mine) p.line(c(id));
}

/** Gods in the order of their rank, with what they are called. A people's whole heaven on the palm of a hand. */
function godList(p: Page, s: Scene): void {
  p.title = 'List of the gods';
  p.line(s.f.one<NP>('gods-title', [thepl('god'), of('name', thepl('god'), { num: 'pl' }), the('list', { of: thepl('god') })]));
  for (const g of s.gods.slice(0, 9)) p.line(named(g, { appos: titles(g, s.lore.rng.fork('godlist', g.deity.id), 1) }));
}

/** From here to there so many days: what a merchant's son has to know by heart. */
function roads(p: Page, s: Scene): void {
  const { ch } = s.lore;
  const here = s.lore.cell(s.town);
  const far = ch
    .partnersOf(s.town, s.year)
    .map((id) => ({ id, km: ch.km(here, s.lore.cell(id)) }))
    .sort((q, r_) => q.km - r_.km || q.id - r_.id)
    .slice(0, 8);
  p.title = `List of roads from ${s.call(townName(s.town))}, with days`;
  p.line(s.f.one<NP>('roads-title', [thepl('road'), thepl('road', { of: thepl('merchant') }), the('list', { of: thepl('road') })]));
  for (const x of far) p.line(some(Math.max(1, Math.round(x.km / 26)), 'day'), from(townName(s.town)), to(townName(x.id))).true('quantity', { settlement: x.id });
}

/** So much for one man, so much for two. Whoever finds this can read numbers from then on. */
function table(p: Page, s: Scene, care: number): void {
  const { rng, eco } = s;
  const each = rng.pick([3, 4, 6, 7, 8, 9, 12, 15]);
  const thing = rng.fork('thing').pick<ConceptId>([eco.staple, eco.staple, 'flour', 'oil', eco.known('beer', s.year) ? 'beer' : 'milk', 'wool']);
  const unit = thing === 'wool' ? 'pound' : thing === 'oil' || thing === 'beer' || thing === 'milk' ? 'jar' : 'measure';
  p.title = `Exercise in sums: ${each} for each man`;
  const upto = rng.fork('upto').between(6, 11);
  // The slip comes late, when the pupil is tired, and what follows is built on it.
  const slip = rng.fork('slip').chance(0.55 - 0.4 * care) ? rng.fork('where').between(5, upto) : -1;
  const by_ = rng.fork('by').pick([-1, 1, 1, 10]);
  for (let k = 1; k <= upto; k++) {
    const right = k * each;
    const n = slip > 0 && k >= slip ? right + by_ : right;
    p.line(much(n, unit, thing), for_(some(k, 'man')));
    if (k === slip) p.claim('quantity', 'false', `The pupil has miscounted: ${k} times ${each} is ${right}. Every line after this one has the same mistake in it.`);
    else if (slip < 0 || k < slip) p.true('quantity');
  }
}

// -- One line, again and again ----------------------------------------------------------------------------------------

export const MODELS: readonly (() => Line[])[] = [
  () => [ever('eat', the('scribe'), the('bread', { of: the('palace') }))],
  () => [always(the('king'), 'great'), always(the('god'), 'great')],
  () => [always(the('ox'), 'strong'), always(the('donkey'), 'strong'), always(the('pen'), 'strong')],
  () => [do_('write', 'daily'), dont('speak')],
  () => [ever('bow-down', the('reed')), ever('stand', the('word'))],
  () => [ever('learn', the('pupil'), 'daily'), ever('sleep', the('teacher'), not)],
  () => [did('give', the('god'), thepl('sign'), to(thepl('man')))],
  () => [does('come', the('morning')), does('open', the('school'))],
];

/** What stands under the exercise when nobody was looking. */
const MARGINS: readonly ((friend: NP, teacher: NP, n: number) => Line[])[] = [
  () => [is(I, 'hungry')],
  (_, t) => [does('sleep', t)],
  (f) => [is(f, a('donkey'))],
  () => [is(the('room'), 'hot')],
  () => [does('sit', a('fly'), at(the('tablet')))],
  () => [will('come', the('feast'), 'tomorrow')],
  () => [does('sing', a('bird'), 'outside')],
  (f) => [did('write', f, this_, not), did('write', I, this_)],
  () => [does('to-hurt', my('hand'), I)],
  () => [will('become', I, as(a('scribe', { adj: ['great'] })))],
  () => [does('to-rain', undefined)],
  (_, _t, n) => [does('have', the('wall'), some(n, 'brick'))],
  () => [did('strike', the('teacher'), I, 'today', not)],
];

function exercise(p: Page, s: Scene, friend: NP, teacher: NP): void {
  const { rng } = s;
  const known = sayings(s.lore, s.eco, s.comm, s.year);
  const line_ = rng.chance(0.5) ? rng.fork('model').pick(MODELS)() : rng.fork('saying').pick(known.slice(0, 12)).say();
  p.title = 'Exercise: one line, written again and again';
  for (let k = rng.fork('times').between(3, 5); k > 0; k--) say(p, line_);
  if (rng.fork('margin').chance(0.7)) say(p, rng.fork('which').pick(MARGINS)(friend, teacher, rng.fork('bricks').between(140, 560)));
  else say(p, s.f.one<() => Line[]>('marked', [() => [is(this_, 'bad'), do_('write', it, 'again')], () => [is(this_, 'good')], () => [do_('erase', it), do_('write', it, 'again')]])());
}

/** So many sayings as the tablet holds, beginning where the last tablet ended. */
function copied(p: Page, s: Scene, part: number, n: number): void {
  const all = sayings(s.lore, s.eco, s.comm, s.year);
  p.title = 'School tablet: sayings';
  const start = Math.floor(part * all.length);
  for (let k = 0; k < n; k++) say(p, all[(start + k) % all.length]!.say());
}

function riddles(p: Page, s: Scene, part: number): void {
  const { lore } = s;
  const clay = lore.medium(s.f.tradition, s.year, lore.rng.fork('riddle-medium')) === 'clay';
  const all = lore.rng.fork('riddles', lore.root(s.comm)).shuffle(RIDDLES.filter((x) => !x.need || clay));
  p.title = 'Riddles, with the answers';
  for (let k = 0; k < 4; k++) {
    const x = all[(Math.floor(part * all.length) + k) % all.length]!;
    say(p, s.f.one<() => Line[]>('riddle', [() => [did('see', I, a('thing'))], () => [{ t: 'clause', v: 'be', s: this_, mood: 'q', ask: 'what', tense: 'pres' }], () => [does('know', I, a('thing'))]])());
    say(p, x.say());
    p.line(x.answer);
  }
}

/** Only the first lines of a long text fit on a pupil's tablet. */
function cut(p: Page, n: number): void {
  p.utterances.length = Math.min(p.utterances.length, n);
  for (let i = p.claims.length - 1; i >= 0; i--) if (p.claims[i]!.utt >= n) p.claims.splice(i, 1);
}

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

// -- When there is a school -------------------------------------------------------------------------------------------

/** How much of a place of learning a town is, 0..1. */
export function learning(d: Desk, year: number, town = d.town): number {
  const people = d.lore.ch.populationOf(town, year);
  if (d.lore.seat(town, year)) return 1;
  const t = d.tradition(year, town);
  if (t >= 0 && d.lore.tradition(t).purpose === 'ritual') return 0.7;
  return people > 6000 ? 0.75 : people > 2500 ? 0.3 : 0.06;
}

/** What one class left on the floor in one summer. The same lines in three hands, one of which could write. */
function room(d: Desk, key: string, year: number, rng: Rng): void {
  const { lore, town, folk } = d;
  const comm = d.chancery(year);
  const teacher = folk.officer(`${town}/school`, 'teacher', town, comm, year);
  const pupils = [0, 1, 2].map((k) => folk.make({ id: `${key}/pupil${k}`, town, comm, sex: rng.fork('sex', k).chance(0.12) ? 'f' : 'm', born: year - rng.fork('age', k).between(9, 14), trade: 'pupil' }));
  const t = d.tradition(year);
  const old = lore.classical(t, year);
  const day = rng.int(lore.yearDays);
  const add = (k: string, who_: number, write: Note['write'], x: Partial<Note> = {}): void => d.add({ key: `${key}/${k}`, genre: 'school', year, day, place: 'school', voice: pupils[who_]!, scribe: d.hand(pupils[who_]!, year), care: 0.15, write, ...x });
  const twice = (k: string, write: Note['write'], x: Partial<Note> = {}): void => {
    add(k, 0, write, x);
    if (rng.fork(k).chance(0.6)) add(`${k}/2`, 1 + rng.fork(k, 'who').int(2), write, { ...x, copy: { at: town, key: `${key}/${k}` } });
  };

  const field = rng.fork('field').pick(FIELDS);
  const [part, saying] = [rng.fork('part').float(), rng.fork('saying').float()];
  const [n, m] = [rng.fork('n').between(8, 14), rng.fork('m').between(4, 7)];
  const two = old !== undefined && rng.fork('two').chance(0.6);
  twice('list', (p, s) => wordList(p, s, field, part, n, two), two ? { also: [old] } : {});
  if (rng.fork('sayings').chance(0.75)) twice('sayings', (p, s) => copied(p, s, saying, m));
  if (rng.fork('line').chance(0.7)) add('line', 2, (p, s) => exercise(p, s, named(pupils[1]!), named(teacher)));
  if (rng.fork('sums').chance(0.55)) add('sums', 1, (p, s) => table(p, s, d.hand(pupils[1]!, year).training));
  if (rng.fork('riddles').chance(0.3)) add('riddles', 0, (p, s) => riddles(p, s, part));
  if (rng.fork('gods').chance(0.25)) add('gods', 0, godList);
  if (lore.ch.partnersOf(town, year).length > 2 && rng.fork('roads').chance(0.3)) add('roads', 1, roads);

  // The words of dead kings are good practice, and the king cannot see the mistakes.
  const stone = rng.fork('stone').shuffle(d.notes.filter((x) => x.year < year - 25 && !x.copy && (x.genre === 'royal-inscription' || x.genre === 'letter-royal' || x.genre === 'king-list' || x.genre === 'law' || x.genre === 'hymn')))[0];
  if (stone && rng.fork('old').chance(0.7)) {
    const lines = rng.fork('lines').between(5, 11);
    const write: Note['write'] = (p, s) => {
      stone.write(p, s);
      cut(p, lines);
      p.title = `School copy. ${p.title}`;
    };
    add('old', 0, write, { copy: { at: town, key: stone.key }, model: { at: town, year: stone.year, day: stone.day }, comm: stone.comm ?? d.chancery(stone.year), asOf: stone.asOf ?? stone.year, events: stone.events ?? [] });
  }
}

export function school(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  for (const span of d.spans) {
    for (let block = Math.floor(span.from / 200); block * 200 < span.to; block++) {
      const rng = d.rng('class', block);
      const year = block * 200 + rng.int(200);
      if (year >= span.from && year < span.to && d.allows('school', year) && rng.fork('kept').chance(0.6 * learning(d, year))) room(d, `class${block}`, year, rng);

      const wise = d.rng('wisdom', block);
      const then_ = block * 200 + wise.int(200);
      if (then_ < span.from || then_ >= span.to || !d.allows('proverb', then_) || !wise.fork('kept').chance(0.7 * learning(d, then_))) continue;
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
    if (!alive(kid, year, 9)) continue;
    const polity = ch.stateOf(town, year);
    const capital = polity < 0 ? town : ch.capitalOf(polity, year);
    const day = rng.fork('day').int(lore.yearDays);
    if (capital !== town && capital >= 0) d.add({ key: `${h.key}/pupil`, genre: 'school', year, day, place: 'house', from: capital, voice: kid, to: h.head, comm: h.comm, scribe: d.hand({ ...kid, trade: 'pupil' }, year), care: 0.25, write: (p, s) => homeLetter(p, s, h, kid, capital) });
    else if (d.isSeat(year)) {
      const teacher = d.folk.officer(`${town}/school`, 'teacher', town, d.chancery(year), year);
      d.add({ key: `${h.key}/report`, genre: 'school', year, day, place: 'house', voice: teacher, to: h.head, comm: h.comm, scribe: d.hand({ ...teacher, trade: 'scribe' }, year), care: 0.5, write: (p, s) => schoolReport(p, s, h, kid, teacher) });
    }
  }
}
