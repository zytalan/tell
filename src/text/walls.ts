/**
 * What people write where they should not: on walls, on sherds, on the rock beside the road. Nobody ordered it, nobody read it
 * over, and so it says the opposite of the king's inscription round the corner.
 *
 * And the last notes of places that had only days left. Those who wrote them did not know that. It is never said in the text;
 * it stands in the date.
 */
import type { HEvent, PersonId, SettlementId, Work } from '../history/types.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, friends, rivalOf, type House, type Small } from './folk.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { ConceptId, NP } from './say.ts';
import {
  I, a, against, along, always, and, asks, at, before, behind, c, can, cannot, did, do_, does, dont, during, for_, from, gap, has, he, if_, is, it, may, more, much, my, named, not, of, on, our, over, pl, r, rel, some, that, the, thepl, they, this1, this_, to, under, until,
  wants, was, we, when, who, will, with_, you, your,
} from './say.ts';
import { MODELS } from './lessons.ts';
import { dated, ref, seen_, signsOver, type Sign } from './signs.ts';
import { crown, idOf, men, townName, work } from './tidings.ts';
import type { Support } from './types.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

const nobody = some('no', 'person');
const him = he({ sex: 'm' });
/** "I am not here." */
const here = (who_: NP): Line => ({ t: 'clause', v: 'be', s: who_, adv: ['here'], tense: 'pres', neg: true });
const that_: NP = { ...it, dem: 'that' };
/** "X was here." */
const stood = (who_: NP): Line => ({ t: 'clause', v: 'be', s: who_, adv: ['here'], tense: 'past' });

// -- In the street ----------------------------------------------------------------------------------------------------

/** Two neighbours, a wall between them and a sharp nail. */
function scratch(p: Page, s: Scene, w: Small, o: Small): void {
  const { rng, eco } = s;
  const W = named(w);
  const O = named(o);
  const drink = eco.drink(s.year);
  const n = rng.fork('n').between(2, 6);
  const lovers: readonly Line[][] = [
    [does('to-love', W, O), does('know', O, it, not)],
    [does('to-love', W, O), does('to-love', O, the('baker'))],
    [did('kiss', W, O, 'here', on(the('feast')))],
    [is(O, 'beautiful'), is(of('father', he(o)), 'big')],
    [did('write', W, this_, for_(O)), cannot(he(o), 'read')],
    [did('wait', I, O, 'here'), did('come', of('brother', he(o)))],
    [does('to-love', W, O), does('to-love', W, of('sister', O), 'also')],
  ];
  const others: readonly Line[][] = [
    [stood(W)],
    [stood(W), stood(O), did('see', nobody, we)],
    [is(O, a('donkey'))],
    [did('borrow', O, my('axe')), may('know', the('street', { adj: ['whole'] }), it)],
    [does('owe', O, r(I), some(n, 'jar', { of: c('oil') })), will('erase', I, this_, when(does('pay', he(o))))],
    [does('owe', the('man', rel(does('read', gap(), this_))), r(I), some(1, 'jar', { of: c(drink) }))],
    [is(the(drink), 'bad', 'here'), is(the('water'), 'good')],
    [did('drink', we, 'here'), does('know', we, not, asks('where', { t: 'clause', v: 'be', s: our('house'), tense: 'pres' }))],
    [may('remember', named(s.gods[0]!), W), may('forget', him, O)],
    [do_('say', my('name'), if_(does('read', you, this_))), is(my('name'), W)],
    [can(W, 'write'), has('see', my('mother'), this_, not)],
    [did('build', O, of('house', he(o)), against(my('wall'))), is(my('wall'), 'tired')],
    [dont('buy', c('fish'), from(O)), did('know', of('fish', he(o)), of('father', the('king')))],
    [is(of('nose', O), at(some('every', 'door')))],
    [was(we, some(n + 5, 'guest'), at(of('table', O))), did('eat', we, some(1, 'fish'))],
    [does('dwell', my('mother-in-law'), 'here'), does('sleep', I, at(the('gate')))],
    [more(of('dog', O), 'wise', O)],
    [did('write', I, this_, with_(my('hand', { adj: ['left'] })))],
    [has('flee', my('donkey')), is(my('donkey'), 'grey'), does('need', the('donkey'), I, not)],
    [did('fall', W, from(this1('roof'))), did('laugh', O)],
    [does('seek', the('teacher'), I), here(I)],
  ];
  const love = w.sex !== o.sex && rng.chance(0.45);
  p.title = 'Scratched on a wall';
  p.say(...rng.fork('what').pick(love ? lovers : others));
}

/** Notices, which show what people did there. */
const NOTICES: readonly ((g: NP) => Line[])[] = [
  (g) => [dont('urinate', 'here'), does('see', g, you)],
  () => [dont('throw', c('dung'), over(this1('wall'))), has('do', your('neighbour'), it, 'already')],
  () => [do_('close', the('door')), does('enter', the('goat'), the('house'))],
  () => [dont('sit', 'here'), is(the('wall'), 'old'), is(it, 'tired')],
  (g) => [is(this1('water'), of('property', g)), do_('drink', it), dont('wash', your('dog'))],
];

/** The other side of a building inscription. */
function builders(p: Page, s: Scene, e: Of<'building'>, who_: PersonId): void {
  const { lore, rng } = s;
  const K = named(lore.great(who_));
  const x = he(lore.great(who_));
  const w = lore.ch.town(e.settlement).works.find((y) => y.id === e.work);
  const W = work(lore, e.what, w?.deity, townName(e.settlement));
  const V = e.again ? 'repair' : 'build';
  const roofed = e.what === 'temple' || e.what === 'palace' || e.what === 'granary' || e.what === 'archive';
  p.title = `The builders on their work: ${s.tell(e)}`;
  const xs: Line[][] = [
    [did(V, we, W), did('see', K, it, 'once')],
    [will('say', K, that(did(V, x, W))), did('see', we, x, not)],
    [did(V, we, W), did('carry', K, the('brick', { ord: 1 })), did('carry', we, c('brick', { num: 'pl', count: 'other', def: true }))],
  ];
  if (roofed) xs.push([did(V, we, W), does('stand', of('name', K), over(the('door'))), does('stand', of('name', we, { num: 'pl' }), under(the('plaster')))], [did(V, we, W), is(the('roof'), 'good'), was(the('broth'), 'bad')]);
  p.say(...rng.fork('what').pick(xs)).true('event', { event: e.id });
}

/** Somebody who was there, and who has heard what the palace says about it. */
function veteran(p: Page, s: Scene, e: Of<'battle'>): void {
  const T = townName(e.near);
  p.title = `A soldier remembers: ${s.tell(e)}`;
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [was(I, at(T)), did('flee', men(e.winner), not), did('flee', we)],
      [was(I, at(T)), did('stand', the('man', rel(does('say', gap(), that(did('defeat', we, men(e.winner)))))), 'there', not)],
      [did('lose', I, and(my('shield'), my('brother')), at(T)), has('give', the(s.king?.sex === 'f' ? 'queen' : 'king'), a('shield'), r(I))],
      [did('stand', I, along(some('many', 'friend')), at(T)), does('stand', I, 'alone', 'here')],
    ]),
  ).true('event', { event: e.id });
}

/** From inside. */
function besieged(p: Page, s: Scene, e: Of<'siege'>, day: number): void {
  const K = the(s.king?.sex === 'f' ? 'queen' : 'king');
  p.title = `From inside the walls: ${s.tell(e)}`;
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [did('eat', we, thepl('donkey'), on(the('day', { ord: day }))), has('flee', thepl('cat'))],
      [does('say', K, that(will('come', c('help')))), did('say', K, it, 'yesterday', 'also')],
      [does('bake', thepl('enemy'), c('bread'), before(the('gate'))), does('blow', the('wind'), to(we))],
      [is(this_, the('day', { ord: day })), did('ask', my('son'), r(I), asks('where', { t: 'clause', v: 'be', s: thepl('sheep'), tense: 'pres' }))],
    ]),
  ).true('event', { event: e.id });
}

/** A man of the other army. He writes as people write where he comes from. */
function foreignSoldier(p: Page, s: Scene, e: Of<'sack' | 'conquest' | 'siege'>, w: Small): void {
  const { lore, rng } = s;
  const K = e.by >= 0 ? lore.ruler(e.by, e.year) : undefined;
  p.title = `A soldier from ${s.call(townName(w.town))} writes on a wall in ${s.call(townName(e.settlement))}`;
  p.say(did('come', named(w, { appos: [c('soldier')] }), ...(K ? [along(named(K))] : []), from(townName(w.town)), to(townName(e.settlement)))).true('event', { event: e.id });
  p.say(
    ...rng.fork('what').pick<Line[]>([
      ...(e.t === 'sack' ? [[did('take', I, a('pot')), did('take', the('commander'), the('pot'))]] : []),
      [is(the('water'), 'bad', 'here'), wants(I, 'return', to(my('house')))],
      [does('follow', a('dog'), I), does('know', the('dog'), our('language'), not)],
      [does('march', we, 'tomorrow'), does('know', nobody, asks('where', does('march', we)))],
    ]),
  );
}

function survivor(p: Page, s: Scene, e: Of<'plague'>): void {
  const { rng } = s;
  const n = rng.fork('n').between(3, 8);
  p.title = `In the year of the plague: ${s.tell(e)}`;
  p.say(
    ...rng.fork('what').pick<Line[]>([
      [did('dig', I, some(n, 'grave')), who('dig', 'fut', the('grave', { ord: n + 1 }))],
      [did('weep', a('child'), at(of('house', the('neighbour'))), 'yesterday'), is(the('house'), 'quiet', 'today')],
      [has('flee', the('physician')), has('flee', the('priest')), does('sit', the('dog'), 'still', before(the('door')))],
    ]),
  ).true('event', { event: e.id });
}

/** On the day itself, and so with the best date a wall can have. */
function dayOfDarkness(p: Page, s: Scene, x: Sign, w: Small): void {
  p.title = `${s.call(named(w))} saw the eclipse`;
  p.say(dated(s, x, seen_(x))).true('date', ref(x));
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [did('see', named(w), it)],
      [did('weep', my('child')), did('sing', I)],
      [did('return', thepl('sheep'), to(the('fold'))), did('stay', I, 'outside')],
      ...(x.seen > 0.97 ? [[did('shout', everybody), did('to-count', I, thepl('star'))]] : []),
      [did('pay', I, my('debt')), did('return', the('sun'), 'afterwards')],
      [did('flee', the('priest')), did('eat', the('donkey'), 'still')],
      [did('pray', I, r(c('god', { count: 'every', rel: did('know', I, of('name', gap())) })))],
      [did('look', my('wife'), I), did('close', I, my('mouth'))],
    ]),
  );
}
const everybody = c('person', { count: 'every' });

/** People have always gone to look at old things. */
function visitor(p: Page, s: Scene, w: Work, who_: Small): void {
  const { lore, rng } = s;
  const G = named(lore.god(w.deity!));
  const T = the('temple', { of: G });
  const age = s.year - w.built;
  p.title = `A visitor in the old temple of ${s.call(G)}`;
  p.say(did('come', named(who_, { appos: [c(who_.trade)] }), from(townName(who_.town)), to(T)));
  const knows = w.by >= 0 && rng.fork('knows').chance(0.6);
  if (knows) p.say({ ...did('build', named(lore.great(w.by)), T), evid: 'heard' }).true('authority', { person: w.by });
  else p.say({ ...did('build', pl('giant'), T), evid: 'heard' }).claim('authority', 'legend', `${w.by >= 0 ? `${s.call(named(lore.great(w.by)))} built it` : 'People built it'}, ${age} years before this was written.`, w.by >= 0 ? { person: w.by } : {});
  p.say(...rng.fork('what').pick<Line[]>([[is(it, 'beautiful')], [did('sleep', the('priest'))], [is(the('roof'), 'crooked')], [did('pray', I, r(G)), did('answer', the('dove'), r(I))]]));
}

/** Somebody with much time and a nail. */
function prisoner(p: Page, s: Scene): void {
  const n = s.rng.fork('n').between(90, 700);
  p.title = 'A prisoner counts';
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [has('to-count', I, thepl('stone', { of: the('wall') })), is(they, some(n, 'stone')), did('to-count', I, they, 'again'), is(they, some(n + 1, 'stone'))],
      [did('steal', I, the('ox'), not), was(it, 'lame')],
      [does('come', the('mouse'), on(some('every', 'evening'))), is(it, 'free')],
    ]),
  );
}

function sentry(p: Page, s: Scene): void {
  p.title = 'A guard on the wall';
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [did('stand', I, 'here', during(the('night', { adj: ['whole'] }))), did('come', nobody), was(the('night'), 'cold')],
      [did('shout', I, on(the('night'))), was(that_, a('sheep'))],
      [does('sleep', the('commander')), does('hear', the('wall', { adj: ['whole'] }), him)],
    ]),
  );
}

// -- The last notes ---------------------------------------------------------------------------------------------------

type End = Of<'sack'> | Of<'abandonment'>;

/** So many days before an event, which may be in the year before. */
function ahead(lore: Lore, e: End, days: number): { year: number; day: number } {
  const day = lore.dayOf(e) - days;
  return day >= 0 ? { year: e.year, day } : { year: e.year - 1, day: day + lore.yearDays };
}

/** What the writer did not know. */
function fate(s: Scene, e: End, days: number): string {
  const what = e.t === 'abandonment' ? 'nobody lived here any more' : e.burned ? 'the town was burned down' : 'the town was plundered';
  return `${days === 1 ? 'One day' : `${days} days`} later ${what}. ${s.tell(e)}`.trim();
}

function watch(p: Page, s: Scene, e: End, w: Small): void {
  const { lore, rng } = s;
  p.title = 'A commander reports what is to be seen from the wall';
  s.f.address(p, named(w, { appos: [c('commander')] }), s.king ? named(s.king, { appos: [crown(lore, idOf(s.king))] }) : thepl('elder'));
  s.f.greet(p, s.gods, 'up');
  // Whoever has already fallen in this war no longer lights a fire.
  const dark_ = e.t !== 'sack' ? undefined : lore.ch.eventsOfWar(e.war).find((x): x is Of<'sack' | 'conquest'> => (x.t === 'sack' || x.t === 'conquest') && x.settlement !== e.settlement && x.year <= e.year && x.year > e.year - 3 && (x.year < e.year || lore.dayOf(x) < lore.dayOf(e) - 14) && lore.ch.stateOf(x.settlement, x.year - 1) === s.polity);
  if (dark_) p.say(does('seek', we, the('signal-fire', { of: townName(dark_.settlement) }), on(some('every', 'night'))), does('see', we, it, not)).true('event', { event: dark_.id, settlement: dark_.settlement });
  else p.say(did('see', we, some(rng.between(3, 9), 'fire'), at(the('hill')), on(the('night'))), does('know', we, not, asks('who', did('kindle', it, they))));
  p.say(do_('send', some(rng.fork('men').pick([20, 50, 100]), 'man'), r(we)), do_('send', c('bread'), r(we), if_(does('have', you, some('no', 'man', { num: 'pl' })))));
  s.f.close(p, s.gods, 'up');
}

/** Bronze for spears, from wherever there still was some. */
function bronze(p: Page, s: Scene, h: House | undefined): void {
  const { rng } = s;
  p.title = 'Bronze collected for spears';
  p.line(c('bronze'), for_(pl('spear')));
  const from_ = [the('temple', { of: named(s.gods[0]!) }), the('palace'), thepl('door', { of: the('gate') }), ...(h ? [of('house', named(h.head))] : []), thepl('smith')];
  let n = 0;
  for (const x of from_) {
    const k = rng.between(2, 24);
    n += k;
    p.line(much(k, 'pound', 'bronze'), from(x)).true('quantity');
  }
  p.sum(much(n, 'pound', 'bronze')).true('quantity');
  p.say(dont('take', the('image', { of: the('god') })));
}

function unsent(p: Page, s: Scene, h: House, e: End, days: number): void {
  const fruit = s.eco.fruit[0]!;
  p.title = `${s.call(named(h.head))} writes to ${s.call(named(h.brother))}. The letter was never sent`;
  s.f.address(p, named(h.head), named(h.brother, { appos: [my('brother')] }));
  s.f.greet(p, s.gods, 'equal');
  p.say(is(we, 'healthy'), dont('believe', the('news'))).claim('event', 'false', fate(s, e, days), { event: e.id });
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [do_('come', to(we), when(is(thepl(fruit), 'ripe')))],
      [has('buy', I, a('field')), will('sow', we, it, on(the('springtime')))],
      [has('repair', I, the('roof')), will('stand', it, during(some(20, 'year')))],
    ]),
  );
  s.f.close(p, s.gods, 'equal');
}

function feast(p: Page, s: Scene, h: House, year: number, day: number, e: End, days: number): void {
  const { rng, eco, lore } = s;
  const son = h.sons[0] ?? h.brother;
  const later = day + days + rng.between(6, 30);
  p.title = `List for the wedding of ${s.call(named(son))}`;
  p.line(undefined, for_(the('marriage', { of: and(named(son), named(h.bride)) })));
  p.line(some(rng.fork('cakes').between(3, 12) * 10, 'cake'));
  p.line(some(rng.fork('jars').between(3, 12), 'jar', { of: c(eco.drink(year)) }));
  p.line(some(rng.fork('sheep').between(1, 4), 'sheep'));
  p.say(will('come', thepl('guest'), on(s.f.dayNP(year + Math.floor(later / lore.yearDays), later % lore.yearDays)))).claim('date', 'false', fate(s, e, days), { event: e.id });
}

function lastLesson(p: Page, s: Scene): void {
  p.title = 'A school exercise that was not finished';
  const x = s.rng.fork('line').pick(MODELS)();
  p.say(...x, ...x, x[0]);
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [is(the('teacher'), at(the('gate')))],
      [does('say', the('teacher'), that(does('come', the('smoke'), from(the('oven')))))],
      [may('stay', we, 'here', until(does('return', the('teacher'))))],
    ]),
  );
}

function loan(p: Page, s: Scene, h: House, year: number, day: number, e: End, days: number): void {
  const { eco, rng } = s;
  const near = friends(h, year);
  const x = near[0] ?? h.brother;
  p.title = `Loan of ${eco.staple} to ${s.call(named(x))}, to be repaid at the harvest`;
  p.say(did('borrow', named(x), much(rng.between(3, 30), 'measure', eco.staple), from(named(h.head))));
  p.say(will('give-back', he(x), it, on(the('harvest')))).claim('event', 'false', fate(s, e, days), { event: e.id });
  s.f.witnesses(p, near.slice(1, 3));
  s.f.dated(p, year, day);
}

function patrol(p: Page, s: Scene): void {
  const n = s.rng.between(6, 30);
  p.title = `Bread for ${n} men who have not come back`;
  p.line(some(n, 'ration', { of: c('bread') }), for_(some(n, 'soldier'))).true('quantity');
  const where_ = s.rng.fork('where').pick<ConceptId>([s.lore.river(s.town) ? 'river' : 'road', 'hill', 'bridge', 'pasture']);
  p.say(did('go', they, to(the(where_)), 'yesterday'), has('return', they, not), do_('keep', of('bread', they)));
}

function order(p: Page, s: Scene): void {
  p.title = 'An order for the town';
  p.line(the('word', { of: s.king ? named(s.king, { appos: [crown(s.lore, idOf(s.king))] }) : thepl('elder') }));
  p.say(will('leave', nobody, the('town')), may('give', some('every', 'house'), and(some(1, 'jar', { of: c('grain') }), some(1, 'man'))));
  p.say(...s.f.one<() => Line[]>('last-order', [() => [has('protect', named(s.gods[0]!), we, 'always')], () => [dont('to-fear')], () => [did('hear', some('every', 'house'), it)]])());
}

const WHY: Record<Of<'abandonment'>['why'], () => Line[]> = {
  famine: () => [does('give', the('well'), c('mud')), has('eat', we, the('seed'))],
  silt: () => [did('come', some('no', 'ship'), on(this1('year'))), does('grow', c('grass'), at(the('harbour')))],
  plague: () => [is(the('street'), 'empty'), does('answer', nobody, when(does('shout', I)))],
  flood: () => [does('stand', the('water'), at(the('temple'))), does('sing', pl('frog'), 'there')],
  quake: () => [did('shake', the('earth'), 'again', on(the('night'))), does('sleep', we, at(the('field')))],
  eruption: () => [is(the('water', { of: the('well') }), 'warm'), does('say', the('priest'), that(is(this_, 'good')))],
  decline: () => [did('go', the('baker'), on(the('springtime'))), did('go', the('priest'), on(the('summer')))],
  war: () => [did('return', thepl('soldier'), not), will('reap', nobody, the('field'))],
};

/** On a door, for whoever comes. */
function farewell(p: Page, s: Scene, e: Of<'abandonment'>, to_: SettlementId | undefined, days: number): void {
  p.title = `Written on a door in ${s.call(townName(e.settlement))}`;
  p.say(...WHY[e.why]()).claim('event', 'true', fate(s, e, days), { event: e.id });
  if (e.why !== 'eruption') p.say(does('go', we, 'tomorrow', ...(to_ === undefined ? [] : [to(townName(to_))])));
  p.say(
    ...s.rng.fork('what').pick<Line[]>([
      [dont('break', the('door')), does('close', nobody, it)],
      [do_('feed', the('cat')), did('refuse', the('cat'), that({ t: 'clause', v: 'come', s: it }))],
      [do_('give', c('water'), r(the('tree'))), did('to-plant', my('father'), it)],
      [does('stay', my('mother'), 'here'), is(of('grave', she), behind(the('house')))],
    ]),
  );
}
const she = he({ sex: 'f' });

// -- Who writes where -------------------------------------------------------------------------------------------------

export function walls(d: Desk): void {
  const { lore, folk, town } = d;
  const { ch } = lore;
  const day = (key: string): number => d.rng('wallday', key).int(lore.yearDays);
  const add = (key: string, year: number, support: Support, write: Note['write'], x: Partial<Note> = {}): void => d.add({ key, genre: 'graffito', year, day: day(key), place: 'open', support, write, ...x });
  const someone = (id: string, trade: ConceptId, year: number, x: { town?: SettlementId; comm?: number; age?: number } = {}): Small =>
    folk.make({ id: `${town}/${id}`, town: x.town ?? town, comm: x.comm ?? ch.peopleOf(x.town ?? town, year), sex: 'm', born: year - (x.age ?? 20 + d.rng('age', id).int(25)), trade, lives: (x.age ?? 45) + 1 });
  const by = (w: Small, year: number): Partial<Note> => ({ voice: w, comm: w.comm, scribe: d.hand(w, year) });

  for (const h of folk.houses(town)) {
    const rng = d.rng('nail', h.key);
    if (!rng.chance(0.11)) continue;
    const year = rng.between(h.from, h.to);
    const young = [...h.sons, ...h.daughters, h.brother, h.sister, h.head].filter((w) => alive(w, year, 11));
    const w = young.length > 0 ? rng.fork('who').pick(young) : undefined;
    const o = rng.fork('whom').pick([...h.circle.filter((x) => alive(x, year, 11)), rivalOf(h, year), rivalOf(h, year)]);
    if (w) add(`${h.key}/wall`, year, rng.fork('on').chance(0.75) ? 'wall' : 'potsherd', (p, s) => scratch(p, s, w, o), by(w, year));
  }

  for (const e of ch.eventsOfTown(town)) {
    const rng = d.rng('wall', e.id);
    const key = `wall${e.id}`;
    const size = ch.populationOf(town, e.year);
    const x: Partial<Note> = { events: [e.id] };
    if (e.t === 'building' && e.by >= 0 && e.what !== 'stela' && e.what !== 'tomb' && rng.chance(0.11)) add(key, e.year, 'wall', (p, s) => builders(p, s, e, e.by as PersonId), { ...x, ...by(someone(key, 'builder', e.year), e.year), place: e.what === 'temple' ? 'temple' : e.what === 'palace' ? 'palace' : 'open' });
    if (e.t === 'siege' && size > 800 && rng.chance(0.35)) {
      const n = rng.fork('day').between(20, Math.max(24, e.months * 29));
      add(key, e.year, 'wall', (p, s) => besieged(p, s, e, n), { ...x, ...by(someone(key, 'worker', e.year), e.year), day: Math.min(lore.yearDays - 1, lore.dayOf(e) + n), place: 'gate' });
    }
    if ((e.t === 'sack' || e.t === 'conquest' || e.t === 'siege') && e.by >= 0 && rng.fork('foreign').chance(0.14)) {
      const home = ch.capitalOf(e.by, e.year);
      if (home >= 0 && home !== town) {
        const w = someone(`${key}/soldier`, 'soldier', e.year, { town: home });
        add(`${key}/soldier`, e.year, 'wall', (p, s) => foreignSoldier(p, s, e, w), { ...x, ...by(w, e.year), schooled: home, day: Math.min(lore.yearDays - 1, lore.dayOf(e) + 1), place: 'gate' });
      }
    }
    if (e.t === 'plague' && e.severity > 0.08 && size > 1500 && rng.fork('plague').chance(0.2)) {
      const w = someone(key, 'potter', e.year);
      add(key, e.year, 'wall', (p, s) => survivor(p, s, e), { ...x, ...by(w, e.year), day: Math.min(lore.yearDays - 1, lore.dayOf(e) + 20 + rng.fork('later').int(50)) });
    }
  }

  for (const span of d.spans) {
    for (let block = Math.floor(span.from / 60); block * 60 < span.to; block++) {
      const rng = d.rng('street', block);
      const year = block * 60 + rng.int(60);
      if (year < span.from || year >= span.to || !d.allows('graffito', year)) continue;
      const size = ch.populationOf(town, year);
      const often = Math.min(1, size / 8000);
      if (rng.fork('notice').chance(0.1 * often)) {
        const said = rng.fork('said').pick(NOTICES);
        add(`notice${block}`, year, 'wall', (p, s) => { p.title = 'A notice on a wall'; p.say(...said(named(s.gods[0]!))); }, { place: 'gate' });
      }
      if (rng.fork('sky').chance(0.13)) {
        const dark_ = signsOver(lore, town, year, Math.min(span.to - 1, year + 59), 0.93).find((x) => x.t === 'solar');
        if (dark_ && d.allows('graffito', dark_.year)) {
          const w = someone(`dark${block}`, 'shepherd', dark_.year);
          add(`dark${block}`, dark_.year, 'rock', (p, s) => dayOfDarkness(p, s, dark_, w), { ...by(w, dark_.year), day: dark_.day, ...(dark_.event ? { events: [dark_.event.id] } : {}) });
        }
      }
      if (rng.fork('cell').chance(d.isSeat(year) ? 0.07 : 0)) add(`cell${block}`, year, 'wall', prisoner, { ...by(someone(`cell${block}`, 'thief', year), year), place: 'palace' });
      if (rng.fork('guard').chance(0.08 * often)) add(`guard${block}`, year, 'wall', sentry, { ...by(someone(`guard${block}`, 'guard', year), year), place: 'gate' });
    }
  }

  // Old temples draw people from far away, who write their names on them.
  for (const w of ch.town(town).works) {
    if (w.kind !== 'temple' || w.deity === undefined) continue;
    for (let block = Math.ceil((w.built + 250) / 120); block * 120 < lore.h.options.endYear; block++) {
      const rng = d.rng('visitor', w.id, block);
      const year = block * 120 + rng.int(120);
      if (!rng.fork('came').chance(0.12) || !ch.worksOf(town, year).some((x) => x.work.id === w.id && x.state === 'standing')) continue;
      const homes = ch.partnersOf(town, year);
      if (homes.length === 0) continue;
      const home = rng.fork('home').pick(homes);
      const key = `visitor${w.id}.${block}`;
      const who_ = someone(key, rng.fork('trade').pick<ConceptId>(['scribe', 'merchant', 'physician', 'sailor', 'potter']), year, { town: home });
      if (d.allows('graffito', year, home)) add(key, year, 'wall', (p, s) => visitor(p, s, w, who_), { ...by(who_, year), schooled: home, place: 'temple' });
    }
  }

  // Those who came home from a battle that was lost.
  for (const polity of new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0)))
    for (const e of ch.eventsOfState(polity)) {
      if (e.t !== 'battle' || e.loser !== polity || ch.stateOf(town, e.year) !== polity) continue;
      const rng = d.rng('veteran', e.id);
      if (!rng.chance(ch.capitalOf(polity, e.year) === town ? 0.12 : 0.015)) continue;
      const year = e.year + rng.between(0, 12);
      const w = someone(`veteran${e.id}`, 'soldier', year);
      add(`veteran${e.id}`, year, 'potsherd', (p, s) => veteran(p, s, e), { ...by(w, year), events: [e.id] });
    }

  lastNotes(d);
}

function lastNotes(d: Desk): void {
  const { lore, folk, town } = d;
  const { ch } = lore;
  const ends: End[] = [
    ...lore.ashes().filter((e) => e.settlement === town && (e.burned || e.dead > 900)),
    ...ch.eventsOfTown(town).filter((e): e is Of<'abandonment'> => e.t === 'abandonment'),
  ];
  for (const e of ends) {
    const rng = d.rng('last', e.id);
    const kind: Record<string, (key: string, days: number, year: number, day: number) => Partial<Note> & { write: Note['write'] }> = {};
    const h = folk.houses(town).find((x) => x.from <= e.year - 1 && x.to >= e.year - 1 && alive(x.head, e.year));
    if (e.t === 'abandonment') {
      const to_ = ch.partnersOf(town, e.year - 1).filter((x) => ch.inhabited(x, e.year + 3)).sort((q, r_) => ch.km(lore.cell(town), lore.cell(q)) - ch.km(lore.cell(town), lore.cell(r_)) || q - r_)[0];
      kind.door = (_, days) => ({ place: 'house', support: 'wood', ...(h ? { voice: h.head } : {}), comm: h?.comm ?? ch.peopleOf(town, e.year - 1), write: (p, s) => farewell(p, s, e, to_, days) });
    } else {
      const seat = d.isSeat(e.year - 1);
      kind.watch = (_, days, year) => {
        void days;
        const w = folk.officer(`${town}/gate`, 'commander', town, year);
        const king = lore.ruler(ch.stateOf(town, year), year);
        return { place: 'gate', voice: w, ...(king ? { to: king } : {}), write: (p, s) => watch(p, s, e, w) };
      };
      kind.bronze = () => ({ place: seat ? 'palace' : 'temple', write: (p, s) => bronze(p, s, h) });
      kind.patrol = () => ({ place: 'gate', write: patrol });
      kind.order = () => ({ place: seat ? 'palace' : 'gate', write: order });
      kind.lesson = (key, _, year) => ({ place: 'school', scribe: d.hand(folk.make({ id: `${town}/${key}/pupil`, town, comm: d.chancery(year), sex: 'm', born: year - 11, trade: 'pupil' }), year), write: lastLesson });
      if (h) {
        const own = { place: 'house', comm: h.comm, voice: h.head, scribe: d.hand(h.head, e.year) } as const;
        if (alive(h.brother, e.year)) kind.letter = (_, days) => ({ ...own, to: h.brother, write: (p, s) => unsent(p, s, h, e, days) });
        kind.wedding = (_, days, year, day) => ({ ...own, write: (p, s) => feast(p, s, h, year, day, e, days) });
        kind.loan = (_, days, year, day) => ({ ...own, write: (p, s) => loan(p, s, h, year, day, e, days) });
      }
    }
    const n = e.t === 'abandonment' ? (rng.chance(0.75) ? 1 : 0) : Math.min(5, 1 + Math.floor(ch.populationOf(town, e.year - 1) / 2500) + rng.int(2));
    for (const what of rng.fork('kinds').sample(Object.keys(kind), n)) {
      const key = `last${e.id}/${what}`;
      const days = rng.fork(what).between(1, 12);
      const { year, day } = ahead(lore, e, days);
      d.add({ key, genre: 'last-word', year, day, events: [e.id], ...{ place: 'house' as const }, ...kind[what]!(key, days, year, day) });
    }
  }
}
