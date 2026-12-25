/**
 * Verse. Hymns, in which a god hears what he is good at, where he came from and what is wanted of him; and laments, which count
 * what is gone. Both say things twice, the second time differently, and come back to one line that everybody can join in. The
 * line belongs to the god or the school, not to the poet, so that it is the same on every copy.
 */
import type { HEvent, Reign, Work } from '../history/types.ts';
import type { Desk, Note, Scene } from './desk.ts';
import { alive, type Small } from './folk.ts';
import { giftOf, praise, titles, usualCurse, type God } from './gods.ts';
import { kin, type Line } from './letters.ts';
import type { Page } from './page.ts';
import { grand } from './past.ts';
import type { NP } from './say.ts';
import {
  I, a, about, against, along, as, asks, at, before, behind, both, c, cry, did, do_, does, dont, during, ere, for_, from, gap, has, he, is, it, like, may, my, named, nm, not, of, our, over, pl, r, rel, some, the, the_, thepl, they,
  this1, to, voc, was, we, where, who, will, you, your,
} from './say.ts';
import { crown, feature, idOf, men, stateName, townName } from './tidings.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

const nobody = some('no', 'person');
const nothing = some('no', 'thing');
const the_dead = the_('dead');
const the_poor = the_('poor');

// -- Hymns ------------------------------------------------------------------------------------------------------------

/** Things a god can love or not forget. */
const DEAR: readonly NP[] = [
  the('bread', { of: the_poor }), the('vow', { of: the('sailor') }), the('name', { of: the('child', { adj: ['dead'] }) }), the('hand', rel(does('take', gap(), nothing))), the('smell', { of: c('rain') }), the('word', rel(did('hear', some('no', 'witness'), gap()))),
  the('song', { of: the('slave-woman') }), the('lamp', rel(does('burn', gap(), 'still'))), the('tear', rel(did('see', nobody, gap()))), the('scales', { adj: ['just'] }),
];

/** Who the other peoples say this god is. */
function aliases(s: Scene, g: God): God[] {
  const { lore } = s;
  const root = g.deity.sameAs >= 0 ? g.deity.sameAs : g.deity.id;
  return lore.h.deities.filter((x) => x.id !== g.deity.id && (x.id === root || x.sameAs === root)).map((x) => lore.god(x.id));
}

function hymn(p: Page, s: Scene, g: God, temple: Work | undefined): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const G = named(g);
  const T = townName(s.town);
  const home = lore.patron(s.town).deity.id === g.deity.id;
  p.title = `Hymn to ${s.call(G)}`;
  const [first, ...more] = titles(g, rng.fork('titles'), 3, home ? T : undefined);
  // Some schools speak to the god, some about him; those say "he" and then his name.
  const direct = s.f.one('hymn-person', [true, true, false]);
  const x = direct ? you : he(g);
  const y = direct ? you : G;
  p.say(
    ...s.f.one<() => Line[]>('hymn-open', [
      () => [voc(named(g, { appos: [first!] })), voc({ ...more[0]!, appos: more.slice(1) })],
      () => [will('sing', I, the('song', { of: named(g, { appos: [first!, ...more] }) }))],
      () => [do_('praise', named(g, { appos: [first!, ...more] }))],
      () => [voc(more[0]!), voc(named(g, { appos: [first!, ...more.slice(1)] }))],
    ])(),
  );
  const refrain = s.f.one<Line>(`hymn-refrain/${g.deity.id}`, [
    { t: 'clause', v: 'be', s: it, pred: { t: 'where', at: like(x) }, mood: 'q', ask: 'who', tense: 'pres' },
    is(G, 'great'),
    will('praise', we, y),
    is(of('name', y), 'sweet', at(the('mouth'))),
    does('know', we, of('name', y)),
  ]);
  const stanza = (...xs: Line[]): void => void p.say(...xs, refrain);
  const verses = praise(g, rng.fork('praise'), rng.fork('n').between(2, 4), x, y);
  stanza(...verses[0]!);

  const came = ch.eventsOfTown(s.town).find((e): e is Of<'cult'> => e.t === 'cult' && e.deity === g.deity.id && e.year <= s.year);
  const names = aliases(s, g).filter((n) => s.call(named(n)) !== s.call(G));
  if (came) {
    p.say(did('come', x, from(the('land', { of: nm({ t: 'people', id: came.from }) })))).true('event', { event: came.id, settlement: s.town });
    stanza(did('know', we, of('name', y), not), did('know', y, our('name', { num: 'pl' })));
  } else if (names.length > 0) {
    for (const n of names.slice(0, 3)) p.say(does('call', nm({ t: 'people', id: n.deity.origin }), x, as(named(n)))).true('authority', {}, 'They did pray to the same god.');
    stanza(does('hear', y, some('every', 'name')));
  }
  if (verses[1]) stanza(...verses[1]);
  if (rng.fork('count').chance(0.5)) {
    p.say(does('to-love', x, some(2, 'thing')), does('forget', y, some(3, 'thing'), 'never'));
    for (const z of rng.fork('dear').sample(DEAR, 3)) p.line(z);
    p.say(refrain);
  } else stanza(is(the(g.deity.symbol), of('sign', x)), does('bow-down', the('king'), before(it)));
  if (verses[2]) stanza(...verses[2]);

  const works = new Set(ch.worksOf(s.town, s.year).filter((w) => w.state === 'standing').map((w) => w.work.kind));
  const river = lore.river(s.town);
  const lines: Line[] = [is(T, of('seat', x))];
  if (works.has('wall')) lines.push(is(of('wall', it), of('belt', x)));
  else if (river) lines.push(is(feature(river), of('cup', x)));
  if (home && lines.length > 1) stanza(...lines);
  const built = temple && ch.eventsOfTown(s.town).filter((e): e is Of<'building'> => e.t === 'building' && e.work === temple.id && e.year <= s.year && e.by >= 0).pop();
  if (built && rng.fork('built').chance(0.7)) {
    const K = lore.great(built.by);
    p.say(did(built.again ? 'repair' : 'build', named(K), of('house', x))).true('event', { event: built.id, person: built.by, settlement: s.town });
    stanza(did('enter', y, it, ere(did('hang', the('door')))));
  }
  if (verses[3]) stanza(...verses[3]);

  // Praise is not given for nothing.
  if (direct) p.say(do_('give', giftOf(g), r(we)));
  else p.say(may('give', G, giftOf(g), r(we)));
  if (s.king && rng.fork('king').chance(0.55)) {
    const K = named(s.king, { appos: [crown(lore, idOf(s.king))] });
    if (direct) p.say(do_('give', pl('year'), r(K)), do_('take', they, from(of('enemy', he(s.king), { num: 'pl' }))));
    else p.say(may('live', K, 'forever'));
    p.true('reign', { person: idOf(s.king), ...(s.polity >= 0 ? { polity: s.polity } : {}) });
  }
  p.say(...s.f.one<() => Line[]>('hymn-end', [() => [cry('hail', G)], () => [cry('amen')], () => [refrain], () => []])());
}

// -- Laments ----------------------------------------------------------------------------------------------------------

/** What has become of the things a town was proud of. */
const GONE: Partial<Record<Work['kind'], readonly Line[]>> = {
  temple: [does('sleep', a('dog'), at(the('altar')))],
  palace: [does('sleep', a('owl'), at(the('bed', { of: the('king') }))), does('praise', nobody, it)],
  wall: [was(the('wall'), 'high'), does('leap', the('goat'), over(it), 'now')],
  market: [does('sell', the('wind'), c('dust'), at(the('market')))],
  canal: [does('grow', c('grass'), at(the('canal'))), does('drink', nobody)],
  harbour: [does('seek', pl('ship'), the('harbour')), both(does('see', they, c('smoke')), does('pass-by', they))],
  archive: [did('read', the('fire'), thepl('tablet')), did('understand', it, they, not)],
  granary: [does('sit', the('mouse'), at(the('granary'))), does('weep', it)],
  workshop: [is(the('hammer'), 'quiet'), does('ask', nobody, about(it))],
  tomb: [does('sit', thepl('ghost'), before(the('tomb'))), does('pour', nobody, c('water'), for_(they))],
  stela: [did('fall', the('stela')), does('read', the('rain'), it)],
};
const GONE_ANYWAY: readonly (readonly Line[])[] = [
  [is(the('oven'), 'cold'), is(the('bread'), at(it), 'still')],
  [does('to-guard', the('dog'), the('door')), is(some('no', 'house'), behind(it))],
  [who('to-quarrel', 'fut', along(I)), is(my('neighbour'), 'dead')],
  [does('seek', the('mother'), the('child'), at(the('smoke'))), does('seek', the('child'), the('mother'), at(the('well')))],
  [did('to-count', the('old-man'), thepl('lamb')), does('to-count', he({ sex: 'm' }), the_dead, 'now')],
  [did('dance', pl('girl'), at(this1('street'))), does('dance', the('ash'), at(it), 'now')],
];

/** How a god goes when he has given a town up. */
const LEAVING: readonly ((g: God) => Line)[] = [
  (g) => did('close', he(g), the('door'), not),
  (g) => did('go', he(g), like(a('guest', rel(did('feed', nobody, gap()))))),
  (g) => did('take', he(g), of('lamp', he(g)), along(he(g))),
  (g) => did('say', he(g), nothing),
  (g) => did('touch', he(g), the('bread'), not),
];

function lament(p: Page, s: Scene, e: Of<'sack'>): void {
  const { lore, rng } = s;
  const { ch } = lore;
  const T = townName(e.settlement);
  const G = lore.patron(e.settlement);
  const before_ = e.year - 1;
  const home = e.settlement === s.town;
  p.title = `Lament over ${s.call(T)}`;
  const refrain = s.f.one<Line>('lament-refrain', [cry('woe', T), does('weep', I, for_(T)), where(T), has('fall', T), is(T, 'quiet')]);
  p.say(...s.f.one<() => Line[]>('lament-open', [() => [cry('woe', T)], () => [voc(T), where(your('people'))], () => [do_('sit', at(the('dust'))), do_('sing', the('lament', { of: T }))]])());

  // First the gods go: a town that still had them could not have fallen.
  const gods: God[] = [];
  for (const w of ch.worksOf(e.settlement, before_)) if (w.state === 'standing' && w.work.kind === 'temple' && w.work.deity !== undefined && w.work.deity !== G.deity.id && !gods.some((x) => x.deity.id === w.work.deity)) gods.push(lore.god(w.work.deity));
  const ways = rng.fork('ways').shuffle(LEAVING.map((_, i) => i));
  gods.slice(0, 2).forEach((g, i) => p.say(did('leave', named(g), of('house', he(g))), LEAVING[ways[i]!]!(g)));
  p.say(did('leave', named(G), of('house', he(G))), did('ask', I, he(G), asks('why', did('go', he(G)))), did('be-silent', he(G)), refrain);

  // Then the enemy comes, and here the song says who and how, because everybody still knows.
  const foe = e.by >= 0 ? men(e.by) : pl('stranger');
  const siege = ch.eventsOfTown(e.settlement).find((x): x is Of<'siege'> => x.t === 'siege' && x.year === e.year && x.by === e.by && x.taken);
  if (siege) {
    p.say(did('stand', foe, before(the('wall')), during(some(Math.max(1, siege.months), 'month')))).true('event', { event: siege.id, settlement: e.settlement });
    p.say(did('eat', we, c('grass')), did('eat', we, thepl('sandal')));
  } else p.say(did('come', foe, like(rng.fork('like').pick([pl('locust'), the('flood'), pl('wolf')]))));
  p.say(did(e.burned ? 'burn-down' : 'plunder', they, T)).true('event', { event: e.id, settlement: e.settlement });
  if (e.dead >= 20) {
    const more = rng.fork('grief').range(1.5, 6);
    const n = grand(e.dead, more, s.eco.base);
    p.say(did('die', some(n, 'person', { num: 'pl' }))).claim('quantity', 'inflated', `There were ${e.dead} dead.`, { event: e.id });
  }
  const leader = e.by >= 0 ? lore.ruler(e.by, e.year) : undefined;
  if (leader && rng.fork('leader').chance(0.6)) p.say(was(named(leader), of('king', they)), dont('forget', it)).true('reign', { person: idOf(leader), polity: e.by });
  p.say(refrain);

  // What there was, and what there is instead.
  const works = [...new Set(ch.worksOf(e.settlement, before_).filter((w) => w.state === 'standing').map((w) => w.work.kind))].filter((k) => GONE[k]);
  const lost = [...rng.fork('works').sample(works, 3).map((k) => GONE[k]!), ...rng.fork('street').sample(GONE_ANYWAY, 2)];
  rng.fork('order')
    .shuffle(lost.slice())
    .forEach((x, i) => p.say(...x, i % 2 === 1 ? refrain : undefined));

  const war = e.war < 0 ? undefined : ch.eventsOfWar(e.war).find((x): x is Of<'war'> => x.t === 'war');
  const ours = ch.stateOf(e.settlement, before_);
  if (war && war.attacker === ours && ours >= 0) {
    const K = lore.ruler(ours, war.year);
    p.say(did('march', K ? named(K, { appos: [our(K.sex === 'f' ? 'queen' : 'king')] }) : we, against(stateName(war.defender)))).true('event', { event: war.id, polity: war.defender });
    p.say(did('pay', we, for_(it)));
  }
  const again_ = home ? ch.eventsOfTown(e.settlement).find((x): x is Of<'building'> => x.t === 'building' && x.by >= 0 && x.year > e.year && x.year <= s.year && x.what !== 'stela' && x.what !== 'tomb') : undefined;
  if (again_) {
    p.say(did(again_.again ? 'repair' : 'build', named(lore.great(again_.by)), the(again_.what))).true('event', { event: again_.id, person: again_.by, settlement: e.settlement });
    p.say(does('find', I, the('street', rel(did('be-born', I, at(gap())))), not));
  }
  p.say(
    ...s.f.one<() => Line[]>('lament-end', [
      () => [voc(named(G)), do_('return'), is(your('bed'), 'cold')],
      () => [usualCurse(G, e.by >= 0 ? stateName(e.by) : they)],
      () => [may('dance', pl('girl'), at(the('street')), 'again')],
      () => [may('return', the_('living')), may('sleep', the_dead)],
    ])(),
  );
}

/** For a king who did not come back. */
function fallen(p: Page, s: Scene, r_: Reign, e: Of<'battle'>): void {
  const { lore, rng } = s;
  const K = lore.great(r_.person);
  const him = he(K);
  p.title = `Lament for ${s.call(named(K))}, who fell in battle`;
  const refrain = where(named(K));
  const facts = { event: e.id, person: r_.person };
  p.say(did('go', named(K), to(townName(e.near)), along(the('army')))).true('event', facts);
  p.say(did('return', the('horse')), did('return', it, 'alone'), refrain);
  const heir = lore.ch.reignAt(s.polity, s.year);
  const son = heir && heir.person !== r_.person && lore.h.persons[heir.person]!.father === r_.person ? lore.great(heir.person) : undefined;
  if (son) p.say(does('wear', of('son', him, { appos: [named(son)] }), of('cloak', him)), is(the('cloak'), 'long'), refrain).true('kinship', { person: idOf(son) });
  const pool: Line[][] = [
    [does('know', pl('crow'), of('name', him))],
    [does('stand', of('spear', him), behind(the('door'))), does('lift', nobody, it)],
    [does('wait', of('dog', him), before(the('gate')))],
    [does('praise', the('enemy'), him), is(it, 'bitter')],
  ];
  p.say(...rng.fork('pool').pick(pool), refrain);
  if (e.dead >= 20) p.say(did('fall', some(e.dead, 'man'), along(him))).true('quantity', { event: e.id });
  p.say(does('to-name', nobody, they), refrain);
  p.say(may('find', of('ghost', him), the('road')));
}
/** What a mother sings when there is nobody left to sing to. */
function cradle(p: Page, s: Scene, kid: Small): void {
  p.title = `Song for a dead child, ${s.call(named(kid))}`;
  const refrain = do_('sleep');
  p.say(voc(kin(kid.sex === 'f' ? 'daughter' : 'son', kid)), refrain);
  const xs: Line[] = [has('close', I, the('door')), is(the('night'), 'long'), is(the('bread'), 'warm', 'still'), does('seek', the('dog'), you), did('give', I, of('cloak', you), r(nobody)), is(the('street'), 'quiet')];
  for (const x of s.rng.fork('cradle').sample(xs, 3)) p.say(x, refrain);
  p.say(is(the('earth'), 'heavy'), refrain, will('come', I), refrain);
}

// -- What is sung where -----------------------------------------------------------------------------------------------

export function songs(d: Desk): void {
  const { lore, town } = d;
  const { ch } = lore;
  const add = (n: Note): void => d.add(n);
  const day = (key: string): number => d.rng('songday', key).int(lore.yearDays);

  for (const w of ch.town(town).works) {
    if (w.kind !== 'temple' || w.deity === undefined) continue;
    const g = lore.god(w.deity, w.deity === lore.patron(town).deity.id ? 0 : 1);
    for (let block = Math.floor(w.built / 150); block * 150 < lore.h.options.endYear; block++) {
      const rng = d.rng('hymn', w.id, block);
      const year = Math.max(w.built, block * 150 + rng.int(150));
      if (!ch.worksOf(town, year).some((x) => x.work.id === w.id && x.state === 'standing')) continue;
      const learned = d.allows('hymn', year) && (lore.tradition(d.tradition(year)).purpose === 'ritual' || ch.populationOf(town, year) > 2500);
      if (!learned || !rng.chance(0.5)) continue;
      const old = rng.fork('old').chance(0.5) ? lore.classical(d.tradition(year), year) : undefined;
      const key = `hymn${w.id}.${block}`;
      const write = (p: Page, s: Scene): void => hymn(p, s, g, w);
      add({ key, genre: 'hymn', year, day: day(key), place: 'temple', to: g, write, ...(old ?? {}) });
      // Pupils copy what their teachers sing.
      const later = year + rng.fork('copy').between(20, 240);
      if (rng.fork('copied').chance(0.45)) add({ key: `${key}/copy`, genre: 'hymn', year: later, day: day(`${key}/copy`), place: 'school', to: g, copy: { at: town, key }, model: { at: town, year, day: day(key) }, write, care: 0.3, ...(old ?? { comm: d.chancery(year) }) });
    }
  }

  const mourn = (e: Of<'sack'>, year: number, place: 'temple' | 'school'): void => add({ key: `lament${e.id}`, genre: 'lament', year, day: day(`lament${e.id}`), place, to: lore.patron(e.settlement), events: [e.id], write: (p, s) => lament(p, s, e) });
  for (const e of lore.ashes()) {
    const rng = d.rng('lament', e.id);
    const there = ch.peopleOf(e.settlement, e.year - 1);
    const size = ch.populationOf(e.settlement, e.year - 1);
    if (size < 1200) continue;
    if (e.settlement === town) {
      const year = e.year + rng.between(2, 45);
      if (rng.fork('home').chance(0.5) && ch.inhabited(town, year) && ch.peopleOf(town, year) === there) mourn(e, year, 'temple');
      continue;
    }
    // Those who got away sing about it in the next town where people understand them.
    const year = e.year + rng.between(1, 60);
    if (size > 2500 && rng.fork('away').chance(0.08) && ch.inhabited(town, year) && ch.peopleOf(town, year) === there && ch.km(lore.cell(town), lore.cell(e.settlement)) < 450) mourn(e, year, rng.fork('place').chance(0.5) ? 'temple' : 'school');
  }

  for (const polity of new Set(ch.town(town).rule.map((x) => x.polity).filter((x) => x >= 0)))
    for (const r_ of ch.state(polity).reigns) {
      if (r_.end !== 'battle' || ch.capitalOf(polity, r_.to) !== town || ch.stateOf(town, r_.to) !== polity) continue;
      const rng = d.rng('fallen', polity, r_.person);
      const e = ch.eventsOfState(polity).find((x): x is Of<'battle'> => x.t === 'battle' && x.year === r_.to && x.commanders.includes(r_.person));
      if (e && rng.chance(0.4)) add({ key: `fallen${polity}.${r_.person}`, genre: 'lament', year: r_.to, day: Math.min(lore.yearDays - 1, lore.dayOf(e) + rng.between(8, 40)), place: 'palace', events: [e.id], write: (p, s) => fallen(p, s, r_, e) });
    }

  for (const h of d.folk.houses(town)) {
    const rng = d.rng('cradle', h.key);
    if (h.wife.sex !== 'f' || !rng.chance(0.014)) continue;
    const year = rng.between(h.from, h.to);
    if (!alive(h.wife, year, 17)) continue;
    const kid = d.folk.make({ id: `${h.key}/cradle`, town, comm: h.comm, sex: rng.fork('sex').chance(0.5) ? 'm' : 'f', born: year - rng.fork('age').between(0, 6), trade: 'child', father: h.head });
    add({ key: `${h.key}/cradle`, genre: 'lament', year, day: day(h.key), place: 'house', voice: h.wife, comm: h.comm, scribe: d.hand(h.wife, year), write: (p, s) => cradle(p, s, kid) });
  }
}
