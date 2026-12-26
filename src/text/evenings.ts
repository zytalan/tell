/**
 * The long story of the last speaker. It is told in winter, one part an evening, and it goes back to the end of the old world:
 * to the drought, the mountain, the strangers with their doors and the last man who could write. Two thousand years of telling
 * have made one girl of forty grandmothers and given her a jar, and in every town that falls she puts one thing into it.
 */
import type { CommId, HEvent, History, PersonId, PolityId, SettlementId } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import type { Names } from './english.ts';
import { GROUND, Memory, REASON, worn, wordsOf, wornKing, wornPeople, wornTown, type Legend } from './legend.ts';
import type { Line } from './letters.ts';
import { Lore } from './lore.ts';
import { plainNames } from './names.ts';
import type { Clause, ConceptId, NP } from './say.ts';
import {
  I, a, about, and, as, at, before, behind, between, both, c, can, could, cry, did, do_, does, during, ere, ever, for_, from, gap, has, he, is, isit, it, my, not, of, on, our, over, pl, r, rel, some, that, that1, the, the_, thepl, they, this1, this_,
  through, to, under, v_, was, we, when, where, who, will, with_, without, you, your,
} from './say.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

/** One evening. */
interface Evening {
  key: string;
  year: number;
  title: string;
  /** The last sentence of the evening before, so that everybody comes back. */
  teaser: Line;
  /** What she takes along from here. */
  gain?: NP;
  /** What becomes of it when the jar is opened. */
  unpack?: () => Line[];
  tell(m: Memory, H: NP, jar: readonly NP[]): void;
}

const she = he({ sex: 'f' });
const him = he({ sex: 'm' });
const nobody = some('no', 'person');
const nothing = some('no', 'thing');
const everyone = some('every', 'man');
const jar_ = the('jar');
const hers = (id: ConceptId, x: Partial<NP> = {}): NP => of(id, she, x);
const his = (id: ConceptId, x: Partial<NP> = {}): NP => of(id, him, x);
const says = (who_: NP, to_?: NP): Clause => did('say', who_, 'thus', ...(to_ ? [r(to_)] : []));
const asked_ = (who_: NP, whom?: NP): Clause => did('ask', who_, 'thus', ...(whom ? [r(whom)] : []));
const whatIn = (np: NP): Clause => ({ t: 'clause', v: 'be', pred: { t: 'where', at: at(np) }, tense: 'pres', mood: 'q', ask: 'what' });
const what = (x: Clause): Clause => ({ ...x, mood: 'q', ask: 'what' });
const whether = (x: Clause): Clause => ({ ...x, mood: 'q' });

/** Where the story turns from telling to somebody speaking. */
const talk = (m: Memory, who_: Clause, ...words: Line[]): Memory => m.say(who_).quote(...words);

// -- The quarrel ------------------------------------------------------------------------------------------------------

function sisters(e: Of<'split'>, hill: ConceptId): Evening {
  const old = the('sister', { adj: ['old'] });
  const young = the('sister', { adj: ['young'] });
  return {
    key: 'sisters',
    year: e.year,
    title: 'The two sisters',
    teaser: was(this_, 'long-ago'),
    gain: the('word', { adj: ['crooked'] }),
    unpack: () => [both(did('say', she, the('word', { adj: ['crooked'] })), did('laugh', the('child')))],
    tell(m, H) {
      m.say({ t: 'clause', v: 'be', s: this_, tense: 'past', sub: [ere(did('have', the(hill), a('name')))] });
      m.say(was(some(2, 'sister'), at(some(1, 'house')))).from(e, `${m.people(e.comm)} parted from ${m.people(e.from)} around the year ${e.year}. Two peoples have become two sisters, and what took generations takes one evening.`);
      m.say(did('have', they, and(some(1, 'fire'), some(1, 'dog'), some(1, 'language'))));
      m.say(did('say', young, a('word'), on(some(1, 'evening'))), was(the('word'), 'crooked'));
      m.say(did('laugh', old), did('laugh', young, not));
      m.say(did('divide', they, the('house'), on(the('morning'))), did('divide', they, and(thepl('pot'), thepl('goat'), the('fire'))));
      m.say({ ...could(they, 'divide', the('dog')), neg: true }, both(did('sit', the('dog'), at(the('threshold'))), did('weep', the('dog'))));
      m.say(did('go', old, over(the('river'))), did('stay', young));
      m.from(e, `Everybody who tells it stayed, and the others went. In truth it was ${m.people(e.comm)} themselves who left.`);
      m.say(ever('say', some('every', 'sister'), that(did('go', c('sister', { count: 'other', def: true, num: 'sg' })))));
      m.say(ever('need', they, a('interpreter'), when(ever('to-quarrel', they))));
      m.say(did('have', young, a('daughter')), did('give', young, a('jar'), r(the('daughter'))));
      talk(m, says(H), is(jar_, 'empty'));
      talk(m, says(the('mother')), is(jar_, 'full', 'not-yet'));
    },
  };
}

// -- The mud ----------------------------------------------------------------------------------------------------------

function mud(e: Of<'writing'>): Evening {
  return {
    key: 'mud',
    year: e.year,
    title: 'The man who taught the mud to speak',
    teaser: did('sit', a('man'), at(the('road')), without(pl('sandal'))),
    gain: the('footprint', { of: the('bird') }),
    unpack: () => [did('press', she, the('footprint', { of: the('bird') }), at(the('mud'))), can(nobody, 'read', the('footprint'))],
    tell(m, H) {
      const { lore } = m;
      const t = lore.tradition(e.tradition);
      const T = wornTown(m, e.settlement);
      const purpose = { accounts: 'for the accounts of a storehouse', display: 'for the names of kings on stone', ritual: 'for the gods', letters: 'for letters' }[t.purpose];
      const old = t.parent >= 0 ? `The signs came from ${m.people(lore.tradition(t.parent).comm)}, who had them long before` : `The first signs were made ${purpose}`;
      m.say(did('dwell', a('man'), at(T.np))).from(e, `Writing began in ${m.town(e.settlement)} in the year ${e.year}. ${old}. ${t.inventor === undefined ? 'Nobody has written down who thought of it.' : `${m.person(t.inventor)} made them; the name is forgotten, and that he forgot everything is a joke about it.`} ${T.how}`);
      m.say(did('forget', him, c('thing', { count: 'every' })), did('forget', him, and(his('sandal', { num: 'pl' }), of('name', his('wife')))));
      m.say(did('have', his('master'), some(40, 'sheep')), did('to-count', the('man'), thepl('sheep'), on(the('evening'))), did('know', him, the('number'), not, on(the('morning'))), did('strike', the('master'), him));
      m.say(both(did('sit', the('man'), at(the('bank', { of: the('river') }))), did('weep', him)));
      m.say(did('walk', a('bird'), over(the('mud'))), did('to-fly', the('bird'), to(the('sky'))));
      m.say(both(did('look', the('man'), the('mud')), did('laugh', him)));
      talk(m, says(him), both(has('go', the('bird')), { t: 'clause', v: 'be', s: the('bird'), tense: 'pres', adv: ['still', 'here'] }));
      m.say(did('take', him, a('reed')), did('make', him, a('footprint'), with_(the('reed')), for_(some('every', 'sheep'))));
      m.say(did('ask', the('master'), r(him), about(the('number')), on(the('morning'))), did('look', the('man'), the('mud')), did('know', the('mud'), the('number')));
      talk(m, asked_(the('master')), what(does('know', the('mud'), about(I))));
      m.say(did('answer', the('man'), 'thus')).page.line(your('debt', { num: 'pl', count: 'all' }));
      m.say(does('to-fear', the_('rich'), the('mud'), 'still'));
      talk(m, says(H), does('want', I, a('sign', rel(does('stay', gap())))));
    },
  };
}

// -- The king ---------------------------------------------------------------------------------------------------------

interface Conqueror {
  person: PersonId;
  polity: PolityId;
  /** What he took, the greatest first. */
  taken: Of<'conquest'>[];
}

function counting(one: Conqueror, lady: boolean, other: Conqueror | undefined, end: HEvent | undefined): Evening {
  const e = one.taken[0]!;
  return {
    key: 'counting',
    year: e.year,
    title: `The ${lady ? 'queen' : 'king'} who counted`,
    teaser: did('dwell', a(lady ? 'woman' : 'man', rel(did('to-count', gap()))), behind(the('river'))),
    gain: the('number', { adj: ['small'] }),
    unpack: () => [did('keep', she, the('number', { adj: ['small'] })), did('need', she, it, 'still')],
    tell(m, H, jar) {
      const K = wornKing(m, one.person);
      const who_ = m.lore.great(one.person);
      const x = he(who_);
      const crown: ConceptId = lady ? 'queen' : 'king';
      const king = the(crown);
      m.say(did('to-rule', K.np, the('land'))).from(e, `${K.how}${other ? ` Two kings have become one: ${m.person(one.person)} (around ${e.year}) and ${m.person(other.person)} (around ${other.taken[0]!.year}).` : ''}`);
      m.say(did('take', king, some(worn(one.taken.length), 'town'))).from(e, `${m.person(one.person)} took ${one.taken.length} towns${other ? `, ${m.person(other.person)} ${other.taken.length}` : ''}. ${worn(one.taken.length) === 3 ? 'Three' : worn(one.taken.length) === 7 ? 'Seven' : 'Forty'} is what one says.`);
      m.say(did('want', king, that(v_('to-count', king, c('thing', { count: 'every' })))));
      m.say(did('to-count', x, and(of('jar', x, { num: 'pl' }), of('son', x, { num: 'pl' }))), did('to-count', of('son', x, { num: 'pl' }), of('year', x, { num: 'pl' })));
      m.say(did('to-count', some(40, 'scribe'), thepl('tree')), did('to-count', they, thepl('bird')), both(did('to-fly', thepl('bird'), to(the('sky'))), did('to-count', some(40, 'scribe', { def: true }), they, 'again')));
      m.say(did('to-count', they, the('wind')), did('laugh', nobody));
      m.say(did('come', a('scribe'), to(H)));
      talk(m, asked_(the('scribe')), whatIn(jar_));
      m.say(did('answer', H, 'thus')).page.line(jar.length > 0 ? and(...jar) : nothing);
      m.say(did('write', the('scribe'), 'thus')).page.line(nothing);
      talk(m, asked_(H), who('to-count', 'pres', king));
      m.say(did('know', the('scribe'), not), did('ask', the('scribe'), r(the('overseer'))), did('ask', the('overseer'), r(king)));
      m.say(did('sleep', king, not), did('to-count', x, thepl(crown)), did('find', x, some(1, crown)));
      m.say(was(king, 'dead', on(the('morning')))).from(end ?? e, end ? `${m.fact(end)} It did not happen in one night.` : `${m.person(one.person)} died like other kings.`);
      m.say(did('divide', of('son', x, { num: 'pl' }), the('number')));
    },
  };
}

// -- The goose --------------------------------------------------------------------------------------------------------

function goose(e: Of<'sack'>, again: Of<'sack'> | undefined, war: HEvent | undefined): Evening {
  return {
    key: 'goose',
    year: e.year,
    title: 'The war about a goose',
    teaser: did('buy', a('king'), a('goose'), at(the('market'))),
    gain: the('ember'),
    unpack: () => [did('put', she, the('ember'), at(the('hearth'))), does('burn', the('fire'), 'still')],
    tell(m, H) {
      const T = wornTown(m, e.settlement);
      const K1 = the('king', { ord: 1 });
      const K2 = the('king', { ord: 2 });
      m.say(was(some(2, 'king'), at(the('land')))).from(war, war ? m.fact(war) : '');
      m.say(did('call', some('every', 'king'), c('king', { count: 'other', def: true, num: 'sg' }), as(c('brother'))));
      m.say(did('send', K1, a('goose'), to(K2), at(the('feast'))), was(the('goose'), 'old'));
      m.say(did('send', K2, the('goose'), to(K1), 'again'));
      talk(m, says(K1), where(the('egg')));
      m.say(has('see', nobody, a('egg'))).from(war, war ? `There was no egg and no goose. The chronicle gives another reason: ${war.t === 'war' ? REASON[war.why] : 'none'}.` : '');
      m.say(did('send', K1, some(40, 'man')), did('seek', they, the('egg')));
      m.say(did('send', K2, some(40, 'man')), did('seek', they, thepl('man', { of: K1 })));
      m.say(did('fight', they, during(some(7, 'year'))));
      m.say(did('burn-down', they, T.np, on(the('year', { ord: 7 })))).from(e, `${m.fact(e)}${again ? ` It was not the first time: ${m.fact(again)} Two fires have become one.` : ''} ${T.how}`);
      m.say(did('seek', they, the('egg'), under(the('ash'))));
      m.say(did('sit', H, at(the('ash'))));
      talk(m, asked_(a('soldier'), H), whether(has('see', you, a('egg'))));
      talk(m, says(H), has('see', I, a('town')));
      m.say(did('live', some(1, 'ember'), under(the('ash')), 'still'));
    },
  };
}

// -- The sun ----------------------------------------------------------------------------------------------------------

function twoNights(e: Of<'eclipse'>, seen: number): Evening {
  return {
    key: 'nights',
    year: e.year,
    title: 'The day that had two nights',
    teaser: both(did('see', the('sun'), c('thing', { count: 'every' })), was(the('sun'), 'tired')),
    gain: a('piece', { of: the('darkness') }),
    unpack: () => [did('spread', she, the('piece', { of: the('darkness') }), over(the('bed'))), does('sleep', we, 'rightly')],
    tell(m, H, _jar) {
      m.say(did('close', the('sun'), hers('eye'), on(c('noon')))).from(e, `The sun was darkened on day ${e.day + 1} of the year ${e.year}, ${seen > 0.97 ? 'completely' : 'almost completely'}, here as well. This is the only thing in the story that can be reckoned to the day.`);
      m.say(did('sleep', thepl('hen')), did('sit', the('king'), under(the('table'))));
      talk(m, says(the('priest')), is(I, 'innocent'));
      m.say(did('pay', everyone, his('debt', { num: 'pl' })), did('give-back', a('thief'), a('ox')));
      m.say(did('hold', a('man'), of('hand', his('enemy'))), did('think', him, that(was(this_, of('hand', his('wife'))))));
      m.say(did('speak', nobody, during(some(1, 'hour'))));
      m.say(did('open', the('sun'), hers('eye'), 'then'));
      m.say(did('look', everyone, his('hand', { num: 'pl' })));
      m.say(did('take', the('thief'), the('ox'), 'again'));
      talk(m, says(the('king')), has('defeat', I, the('night')));
      talk(m, says(the('priest')), does('need', I, a('sheep')));
      m.say(did('close', H, the('jar'), not), did('fall', a('piece', { of: the('darkness') }), at(the('jar'))));
    },
  };
}

// -- The rain ---------------------------------------------------------------------------------------------------------

function rain(e: Of<'famine'>, dry: readonly Of<'famine'>[], here: string): Evening {
  const R = the('rain');
  return {
    key: 'rain',
    year: e.year,
    title: 'The rain who went away',
    teaser: did('come', the('springtime'), 'alone', on(that1('year'))),
    gain: the('drop'),
    unpack: () => [did('pour', she, the('drop'), over(the('threshold'))), is(this_, our('spring'))],
    tell(m, H) {
      m.say(was(R, a('woman'), on(that1('time')))).from(e, `${e.because === 'drought' ? 'The rains failed' : e.because === 'eruption' ? 'The harvest failed under ashes' : e.because === 'locusts' ? 'Locusts took the harvest' : 'The harvest failed'} in the year ${e.year}${dry.length > 0 ? `, and again in ${dry.map((x) => x.year).join(', ')}` : ''}. The story knows one drought, and it has a face.`);
      m.say(was(hers('hair'), 'wet', 'always'), did('ask', nobody, about(it)));
      m.say(did('come', she, on(some('every', 'springtime'))), did('request', she, some(1, 'cup', { of: c('milk') })));
      m.say(was(the('town'), 'rich'), ever('have', a('town', { adj: ['rich'] }), some('many', 'door')));
      m.say(did('stand', R, before(some(3, 'door'))));
      m.say(did('to-count', they, c('silver'), behind(the('door', { ord: 1 }))), did('hear', they, she, not));
      talk(m, did('say', they, 'thus', behind(the('door', { ord: 2 }))), do_('come', 'tomorrow'));
      m.say(did('give', they, c('water'), r(she), behind(the('door', { ord: 3 }))));
      m.say(did('look', R, the('water')), did('laugh', she));
      m.say(did('take', she, hers('cloak')), was(the('river'), under(hers('cloak'))));
      m.say({ ...did('to-rain', undefined, during(some(3, 'year'))), neg: true }).from(e, `The famine of ${e.year} ${e.severity > 0.7 ? 'was among the worst there were' : 'was one of many'}. ${here}`);
      m.say(did('die', the('grass')), did('die', the('ox')), did('die', the('king')));
      m.say(did('become', the('river'), as(a('road'))), did('walk', H, at(the('river'))));
      m.say(did('sit', R, at(a('hill'))), did('sew', she, hers('cloak')));
      talk(m, says(H), do_('return'));
      talk(m, asked_(R), whether(does('open', they, of('door', they, { num: 'pl' }), 'daily')));
      talk(m, says(H), cry('nay'));
      m.say(did('laugh', R, 'again'), did('give', she, some(1, 'drop'), to(H)));
      talk(m, says(R), do_('pour', it, before(a('door', rel(does('close', nobody, gap()))))));
    },
  };
}

// -- The mountain -----------------------------------------------------------------------------------------------------

function mountain(e: Of<'eruption'>, hunger: HEvent | undefined): Evening {
  const M = the('mountain');
  return {
    key: 'mountain',
    year: e.year,
    title: 'What the mountain said',
    teaser: was(the('ground'), 'warm', on(the('night'))),
    gain: the('ash'),
    unpack: () => [did('spread', she, the('ash'), over(the('field'))), is(the('field'), 'fertile')],
    tell(m, H) {
      m.say(was(a('mountain'), at(the('land'))), did('ask', nobody, r(M)));
      m.say(did('ask', thepl('man'), r(thepl('star'))), did('ask', they, r(thepl('liver', { of: thepl('sheep') }))));
      m.say(did('say', M, some(1, 'word'), on(some(1, 'night'))), was(the('word'), 'loud'), did('understand', nobody, the('word')));
      m.say(did('fall', the('ash'), during(some(3, 'day')))).from(e, `${m.fact(e)} The three days are right; everything else has grown.`);
      m.say(was(the('day'), 'grey'), was(the('bread'), 'grey'), did('have', thepl('child'), c('hair', { adj: ['white'] })));
      if (hunger) m.say(did('eat', thepl('goat'), thepl('roof'))).from(hunger, `${m.fact(hunger)} The goats and the roofs are all that is left of it.`);
      talk(m, asked_(thepl('man')), what(did('say', M)));
      talk(m, says(the('priest')), does('need', M, pl('sheep')));
      talk(m, says(the('king')), does('praise', M, I));
      talk(m, says(the('merchant')), does('sell', M, c('ash')));
      m.say(did('go-up', H, M), was(the('road'), 'warm'));
      talk(m, asked_(H, M), what(did('say', you)));
      m.say(did('be-silent', M, during(some(1, 'day'))));
      talk(m, did('answer', M, 'thus'), did('cough', I));
      m.say(did('say', H, it, r(nobody)));
    },
  };
}

// -- The broom --------------------------------------------------------------------------------------------------------

function broom(e: Of<'plague'>): Evening {
  const O = the('old-woman');
  return {
    key: 'broom',
    year: e.year,
    title: 'The old woman with the broom',
    teaser: did('stand', a('old-woman'), before(the('gate'))),
    gain: thepl('name'),
    unpack: () => [did('say', she, thepl('name')), does('wear', our('child', { num: 'pl' }), they)],
    tell(m, H) {
      m.say(did('come', a('old-woman'), with_(a('broom')), through(the('gate')))).from(e, `Plague came in the year ${e.year}. It went through ${e.settlements.length} ${e.settlements.length === 1 ? 'town' : 'towns'}. It has become an old woman, and the towns have become houses in one street.`);
      talk(m, asked_(the('guard')), what(does('want', you)));
      talk(m, says(O), does('sweep', I, the('street')));
      m.say(was(the('street'), 'dirty'), did('open', the('guard'), the('gate')));
      m.say(both(did('sweep', O, the('house', { ord: 1 })), was(the('house'), 'quiet')), both(did('sweep', she, the('house', { ord: 2 })), was(the('house'), 'quiet')));
      m.say(did('greet', the('physician'), O), did('sweep', she, his('house')));
      m.say(was(the('street'), 'clean', on(the('day', { ord: 7 })))).from(e, `${e.severity > 0.25 ? 'Whole streets died.' : 'Many died, though never everybody.'} Seven days are the story's; it lasted for months.`);
      m.say(did('sit', H, before(the('house', { adj: ['last'] }))));
      talk(m, says(H), is(you, 'tired'), do_('sit'));
      m.say(did('be-silent', O), was(this_, 'new'));
      m.say(both(did('sit', O), did('sleep', she)), did('break', H, the('broom')));
      m.say(does('have', O, a('broom', { adj: ['short'] }), 'now'), does('sweep', she, some('every', 'house'), not));
      m.say(does('put', we, a('broom'), before(our('door'))));
      m.say(did('go', H, through(the('street'))), did('gather', H, thepl('name')), was(thepl('name'), 'lightweight'));
    },
  };
}

// -- The doors --------------------------------------------------------------------------------------------------------

function doors(e: Of<'migration'>, cause: HEvent | undefined): Evening {
  const word = the('word', { adj: ['foreign'] });
  return {
    key: 'doors',
    year: e.year,
    title: 'The people who carried their doors',
    teaser: did('walk', the('hill'), on(the('morning'))),
    gain: word,
    unpack: () => [both(did('say', she, word), did('sit', the('child')))],
    tell(m, H) {
      const P = wornPeople(m, e.comm);
      const why = { land: 'They needed land.', drought: 'No rain had fallen where they lived.', war: 'There was war where they lived.', pressure: 'Others had pushed them.', plague: 'They ran from the plague.' }[e.why];
      m.say(did('stand', P.np, before(the('gate')), on(the('morning')))).from(e, `In the year ${e.year} ${m.people(e.comm)} left their land, some ${Math.max(1, Math.round(e.people / 1000)) * 1000} people. ${why}${cause ? ` ${m.fact(cause)}` : ''} ${P.how}`);
      m.say(did('carry', they, pl('door'), at(of('back', they, { num: 'pl' }))));
      talk(m, asked_(the('guard')), where(your('house', { num: 'pl' })));
      talk(m, says(an_old_man), was(thepl('house'), 'bad'), is(thepl('door'), 'good'));
      m.say(did('request', they, a('wall')));
      talk(m, says(the('king')), does('have', we, some('no', 'place')));
      m.say(did('to-fly', a('crow'), over(of('land', the('king'))), during(some(3, 'day'))));
      m.say(did('close', the('king'), the('gate')), did('shoot', his('soldier', { num: 'pl' }), pl('arrow')), did('hold', thepl('door'), thepl('arrow')));
      m.say(did('thank', thepl('stranger'), the('king')), did('need', they, pl('nail')));
      m.say(did('have', the('town'), some('no', 'gate'), on(the('evening'))), did('have', it, some('no', 'king')), did('have', it, some(40, 'door')));
      m.say(did('open', H, some(1, 'door')), did('sit', a('young-man'), behind(the('door'))), did('eat', him, c('bread')));
      m.say(both(did('say', him, a('word')), did('know', H, the('word'), not)));
      m.say(did('give', him, c('bread'), r(H)), did('sit', H), did('know', H, the('word'), 'then'));
      m.say(is(this_, our('grandfather'))).from(e, 'People who came as strangers married in the towns that had shot at them, and their words stayed in the language. That part is true, but it was not one man.');
    },
  };
}
const an_old_man = a('old-man');

// -- The sea ----------------------------------------------------------------------------------------------------------

function harbour(e: Of<'abandonment'>): Evening {
  const S_ = the('sea');
  return {
    key: 'harbour',
    year: e.year,
    title: 'The sea that went home',
    teaser: both(did('to-smell', she, the('sea')), did('go', the('sea'))),
    gain: a('shell'),
    unpack: () => [did('give', she, the('shell'), to(the('child'))), did('hear', the('child'), the('sea')), has('see', nobody, the('sea'), 'here')],
    tell(m, H) {
      const T = wornTown(m, e.settlement);
      m.say(did('come', S_, to(the('stairs', { of: T.np })), on(some('every', 'evening')))).from(e, `${m.town(e.settlement)} had a harbour until the river filled it with mud. In the year ${e.year} the last people left. ${T.how}`);
      m.say(did('bring', S_, pl('ship')), did('have', some('every', 'ship'), a('smell', { count: 'other' })));
      m.say(did('throw', thepl('man'), and(pl('sherd'), pl('dog', { adj: ['dead'] }), pl('oath', { adj: ['old'] })), to(S_)));
      m.say(did('lift', S_, of('hem', it), on(some(1, 'evening'))), did('go', S_, from(the('stairs'))), did('greet', nobody, S_));
      m.say({ t: 'clause', v: 'be', s: the('road'), pred: { t: 'adj', id: 'long', degree: 'more' }, tense: 'past', obl: [on(some('every', 'year'))] });
      m.say(did('grow', c('grass'), at(the('harbour'))), did('eat', thepl('goat'), the('harbour')));
      m.say(did('sit', a('sailor', { adj: ['old'] }), at(his('ship')), at(the('grass'))));
      talk(m, asked_(thepl('child'), him), where(S_));
      talk(m, says(the('sailor')), will('return', S_));
      m.say(did('say', him, it, during(some(40, 'year')))).from(e, `For generations they waited for the harbour to be dug out again.`);
      m.say(did('follow', H, S_, during(some(1, 'day'))), did('find', H, a('shell')), was(S_, at(the('shell')), 'still'));
    },
  };
}

// -- The last letter --------------------------------------------------------------------------------------------------

/** `ended` is the year of the last text in the signs of that town, where anybody could write there. */
function scribe(e: HEvent, town: SettlementId, ended: number | undefined): Evening {
  const C = the('scribe');
  return {
    key: 'scribe',
    year: 1e6,
    title: 'The man who wrote to himself',
    teaser: did('burn', some(1, 'lamp'), 'still', at(the('town', { adj: ['last'] }))),
    gain: the('word', { adj: ['last'] }),
    unpack: () => [],
    tell(m, H) {
      m.say(did('dwell', a('scribe'), at(the('town', { adj: ['last'] })))).from(e, `${m.fact(e)} ${m.town(town)} was one of the last places here.${ended === undefined ? '' : ` The last text that anybody wrote in the signs of that town is of the year ${ended}.`}`);
      m.say(did('write', him, pl('letter')), did('come', some(40, 'man'), to(him)), did('come', some(7, 'man'), 'afterwards'), did('come', some(1, 'man'), 'afterwards'));
      m.say(both(did('ask', the('man'), about(the('price'))), did('go', him)));
      m.say(did('write', C, a('letter'), to(his('house', { adj: undefined }))));
      m.say(did('carry', him, the('letter'), through(the('town'))), did('arrive', the('letter'), on(the('day', { ord: 3 }))));
      m.say(was(C, 'glad'), did('read', him, the('letter'), to(his('dog'))));
      m.say(did('stand', H, behind(the('wall'))));
      talk(m, asked_(H), what(does('say', the('letter'))));
      talk(m, says(C), is(we, 'healthy'));
      talk(m, asked_(H), isit(this_, 'true'));
      talk(m, says(C), is(this_, a('letter')));
      m.say(did('learn', H, some(3, 'sign'), from(him)), was(the('lamp'), 'empty', 'then'));
      m.say(was(C, 'dead', on(the('springtime'))));
      m.say(did('build', thepl('man'), a('wall'), from(of('tablet', him, { num: 'pl' }))), does('stand', pl('king'), between(thepl('brick'))), does('sleep', thepl('goat'), before(they)));
      m.from(e, 'When nobody could read any more, tablets were as good as bricks. They are still in the walls.');
    },
  };
}

// -- Here -------------------------------------------------------------------------------------------------------------

/** In this order the things come out of the jar. */
const ORDER = ['rain', 'goose', 'mountain', 'mud', 'counting', 'nights', 'broom', 'harbour', 'sisters', 'doors'];

function arrival(m: Memory, hill: ConceptId, evenings: readonly Evening[], e: HEvent | undefined, sisters_: number, years: number): Legend {
  const O = the('old-woman');
  m.say(did('come', the('road'), to(the(hill))), both(was(the('road'), 'tired'), did('lie-down', the('road'))));
  m.say(was(the('woman'), 'old'), did('walk', she, during(some(7, 'life')))).from(evenings[0] && e ? e : undefined, `Between the first evening and the last lie ${years} years. She was not one woman; there were some ${Math.max(2, Math.round(years / 28 / 10) * 10)} of them, each the daughter of the one before.`);
  m.say(did('stand', a('house'), 'there'), did('close', nobody, the('door')), did('sit', a('child'), at(the('threshold'))));
  talk(m, asked_(the('child')), whatIn(jar_));
  m.say(did('open', O, jar_));
  for (const key of ORDER) {
    const x = evenings.find((y) => y.key === key);
    if (x?.unpack) m.say(...x.unpack());
  }
  talk(m, says(O), is(we, 'healthy'));
  talk(m, asked_(the('child')), isit(this_, 'true'));
  talk(m, says(O), is(this_, a('story')));
  m.say(did('give', O, a('name'), to(the(hill))));
  m.say(was(the('child'), the('grandmother', { of: my('grandmother') }))).from(e, e ? `${m.fact(e)} Between that child and the one who is telling this lie some seventy generations, not four.` : '');
  m.say(did('know', some(worn(sisters_), 'house'), this1('story')), does('know', some(1, 'house'), it, 'today')).from(e, `${sisters_} languages that were still alive after the end have fallen silent since. This is the last.`);
  m.say(does('stand', jar_, before(my('door'))));
  m.quote(is(jar_, 'full', 'not-yet'));
  return m.done('Here');
}

/** The evening that belongs to an event, told by itself, or nothing if no story has grown there. */
export function eveningOf(m: Memory, e: HEvent): Legend | undefined {
  const { h, ch, planet } = m.lore;
  const find = (): Evening | undefined => {
    switch (e.t) {
      case 'split':
        return sisters(e, 'hill');
      case 'writing':
        return mud(e);
      case 'conquest': {
        const reign = h.polities[e.by]?.reigns.find((x) => x.from <= e.year && x.to >= e.year);
        const taken = reign && h.events.filter((x): x is Of<'conquest'> => x.t === 'conquest' && x.by === e.by && x.year >= reign.from && x.year <= reign.to && x.id !== e.id);
        return reign && counting({ person: reign.person, polity: e.by, taken: [e, ...(taken ?? [])] }, h.persons[reign.person]!.sex === 'f', undefined, h.events.find((x) => x.t === 'death' && x.person === reign.person));
      }
      case 'sack':
        return goose(e, undefined, h.events.find((x) => x.t === 'war' && x.war === e.war));
      case 'eclipse':
        return e.kind === 'solar' ? twoNights(e, seenAt(planet, e, ch.placesOf(e)[0] ?? 0)) : undefined;
      case 'famine':
        return rain(e, [], '');
      case 'eruption':
        return mountain(e, h.events.find((x) => x.t === 'famine' && x.causes.includes(e.id)));
      case 'plague':
        return broom(e);
      case 'migration':
        return doors(e, ch.causesOf(e.id, 1)[0]);
      case 'abandonment':
        return e.why === 'silt' ? harbour(e) : undefined;
      default:
        return undefined;
    }
  };
  const x = find();
  if (!x) return undefined;
  x.tell(m, the('girl'), []);
  return m.done(x.title);
}

// -- Which evenings ---------------------------------------------------------------------------------------------------

export interface LastStory {
  comm: CommId;
  /** One for each evening. */
  parts: Legend[];
}

/** What the last people remember of the end of the world, two thousand years later. */
export function lastStory(planet: Planet, h: History, names: Names = plainNames(planet, h)): LastStory {
  const lore = new Lore(planet, h);
  const { ch } = lore;
  const words = wordsOf(lore, names);
  const me = h.last;
  const end = h.options.endYear;
  const rng = lore.rng.fork('last-story', me);
  const memory = (key: string): Memory => new Memory(lore, words, rng.fork(key), h.options.presentYear - end, me);

  // Home is where they live at the end; the story grew around it.
  const homes = h.settlements.filter((t) => t.abandoned < 0 && ch.peopleOf(t.id, end) === me).sort((p, q) => ch.populationOf(q.id, end) - ch.populationOf(p.id, end) || p.id - q.id);
  const home = homes[0]?.cell ?? h.communities[me]!.origin;
  const far = (e: HEvent): number => Math.min(...ch.placesOf(e).map((x) => ch.km(x, home)), 20000);
  const near = (e: HEvent): number => 1 / (1 + far(e) / 500);
  const since = h.doom.from - 500;
  const late = h.events.filter((e) => e.year >= since);
  const of_ = <T extends HEvent['t']>(t: T): Of<T>[] => late.filter((e): e is Of<T> => e.t === t);
  const best = <T extends HEvent>(xs: readonly T[], worth: (e: T) => number): T | undefined => xs.map((e) => ({ e, w: worth(e) })).sort((p, q) => q.w - p.w || p.e.id - q.e.id)[0]?.e;

  // The longest chain of causes that ends near home is the backbone: the mountain, the hunger after it, the people who came.
  const KINDS = new Set<HEvent['t']>(['eruption', 'famine', 'plague', 'migration', 'sack', 'abandonment', 'war']);
  const chains = late.filter((e) => (e.t === 'migration' || e.t === 'abandonment' || e.t === 'sack' || e.t === 'plague') && far(e) < 2500).map((e) => {
    const all = [e as HEvent, ...ch.causesOf(e.id, 5)].filter((x) => KINDS.has(x.t));
    return { all, w: new Set(all.map((x) => x.t)).size * near(e) * (1 + e.weight) };
  });
  const chain = new Set((chains.sort((p, q) => q.w - p.w || p.all[0]!.id - q.all[0]!.id)[0]?.all ?? []).map((e) => e.id));
  const linked = (e: HEvent): number => (chain.has(e.id) ? 3 : 1);
  const doom: Partial<Record<typeof h.doom.kind, HEvent['t']>> = { plague: 'plague', drought: 'famine', winter: 'famine', 'sea-peoples': 'migration', silting: 'abandonment', empire: 'conquest' };
  const fatal = (e: HEvent): number => (doom[h.doom.kind] === e.t && e.year >= h.doom.from ? 2 : 1);
  const score = (e: HEvent): number => e.weight * near(e) * linked(e) * fatal(e);

  const rows: { x: Evening; w: number }[] = [];
  const add = (x: Evening, w: number): void => void rows.push({ x, w });

  const famines = of_('famine');
  const dry = best(famines, (e) => score(e) * (e.because === 'drought' ? 1.5 : 1) * (1 + e.severity));
  if (dry) add(rain(dry, famines.filter((x) => x.id !== dry.id && x.because === dry.because && far(x) < 800).slice(-3), far(dry) < 200 ? 'It was here.' : 'It was not here but further away; the story has brought it home.'), score(dry) * 1.3);
  const fire = best(of_('eruption'), score);
  if (fire) add(mountain(fire, famines.find((x) => x.causes.includes(fire.id))), score(fire) * 1.3);
  const sick = best(of_('plague'), (e) => score(e) * (0.4 + e.severity));
  if (sick) add(broom(sick), score(sick));
  const walkers = best(of_('migration'), score);
  if (walkers) add(doors(walkers, ch.causesOf(walkers.id, 1)[0]), score(walkers) * 1.2);
  const silt = best(of_('abandonment').filter((e) => e.why === 'silt'), score);
  if (silt) add(harbour(silt), score(silt) * 1.4);
  const sacks = of_('sack').filter((e) => e.burned);
  const burned = best(sacks, (e) => score(e) * (sacks.some((x) => x.id !== e.id && x.settlement === e.settlement) ? 1.5 : 1));
  if (burned) add(goose(burned, sacks.find((x) => x.id !== burned.id && x.settlement === burned.settlement), h.events.find((x) => x.t === 'war' && x.war === burned.war)), score(burned));
  // Only a night at noon is remembered.
  const dark = best(of_('eclipse').filter((e) => e.kind === 'solar'), (e) => seenAt(planet, e, home) + e.year / 1e5);
  if (dark && seenAt(planet, dark, home) > 0.9) add(twoNights(dark, seenAt(planet, dark, home)), 0.4);
  const kings = conquerors(h, (id) => ch.km(h.settlements[id]!.cell, home));
  if (kings[0]) {
    const [one, other] = kings as [Conqueror, Conqueror?];
    const reign = h.polities[one.polity]!.reigns.find((r_) => r_.person === one.person);
    add(counting(one, h.persons[one.person]!.sex === 'f', other, h.events.find((e) => e.t === 'death' && e.person === one.person) ?? h.events.find((e) => e.t === 'accession' && e.after === one.person && e.year === reign?.to)), 0.45 * (h.doom.kind === 'empire' ? 2 : 1));
  }
  const middle = rows.sort((p, q) => q.w - p.w || (p.x.key < q.x.key ? -1 : 1)).slice(0, rng.fork('length').between(5, 6)).map((y) => y.x);

  const split = h.events.find((e): e is Of<'split'> => e.t === 'split' && e.comm === me) ?? [...h.events].reverse().find((e): e is Of<'split'> => e.t === 'split' && lore.root(e.comm) === lore.root(me));
  const script = h.traditions.filter((t) => t.year < end).map((t) => ({ t, km: ch.km(h.settlements[t.at]!.cell, home) })).sort((p, q) => p.km - q.km || p.t.id - q.t.id)[0]?.t;
  const wrote = script && h.events.find((e): e is Of<'writing'> => e.t === 'writing' && e.tradition === script.id);
  const ends = late.filter((e): e is Of<'abandonment'> | Of<'state-end'> => (e.t === 'abandonment' && e.why !== 'silt') || e.t === 'state-end');
  const lastTown = (e: Of<'abandonment'> | Of<'state-end'>): SettlementId => (e.t === 'abandonment' ? e.settlement : ch.capitalOf(e.polity, e.year - 1));
  const signsOf = (town: SettlementId): number | undefined => {
    const span = town < 0 ? undefined : lore.spans(town).at(-1);
    const ended = span ? lore.tradition(span.tradition).ended : -1;
    return ended > 0 ? ended : undefined;
  };
  // Somebody could write there within the memory of its last people, or the story would not have a scribe in it.
  const literate = ends.filter((e) => lastTown(e) >= 0 && lore.spans(lastTown(e)).some((x) => x.to >= e.year - 60));
  const last = best(literate.length > 0 ? literate : ends, (e) => near(e) * (e.year - since));
  const hill: ConceptId = GROUND[lore.features(home, 150, ['peak', 'range', 'river', 'lake', 'forest', 'marsh', 'valley', 'plateau', 'plain', 'sea', 'gulf', 'desert', 'volcano'])[0]?.kind ?? 'peak'] ?? 'hill';

  const all: Evening[] = [
    ...(split ? [sisters(split, hill)] : []),
    ...[...(wrote ? [mud(wrote)] : []), ...middle].sort((p, q) => p.year - q.year),
    ...(last ? [scribe(last, lastTown(last), signsOf(lastTown(last)))] : []),
  ];
  const parts: Legend[] = [];
  const jar: NP[] = [];
  all.forEach((x, i) => {
    const m = memory(x.key);
    const H = the(i < all.length / 2 ? 'girl' : 'woman');
    x.tell(m, H, jar);
    if (x.gain) {
      m.say(x.key === 'nights' ? both(did('close', H, jar_), did('follow', she, the('road'))) : both(did('put', H, x.gain, at(jar_)), did('follow', she, the('road'))));
      jar.push(x.gain);
    }
    const next = all[i + 1];
    m.say(next ? next.teaser : was(the('road'), 'narrow', 'then'));
    parts.push(m.done(x.title));
  });
  const founded = h.events.filter((e): e is Of<'founding'> => e.t === 'founding' && e.by === me).pop() ?? split;
  const kin = h.silence.filter((x) => lore.root(x.comm) === lore.root(me)).length;
  parts.push(arrival(memory('here'), hill, all, founded, Math.max(2, kin), end - Math.min(...all.map((x) => x.year))));
  return { comm: me, parts };
}

/** How much of the sun was gone over a place. */
function seenAt(planet: Planet, e: Of<'eclipse'>, cell: number): number {
  return planet.sky.eclipses(e.year, e.year).find((x) => x.kind === e.kind && x.day === e.day)?.seenFrom(cell) ?? 0;
}

/** Kings by how much they took, the nearer the better remembered. */
function conquerors(h: History, km: (id: SettlementId) => number): Conqueror[] {
  const by = new Map<PersonId, Conqueror>();
  for (const e of h.events) {
    if (e.t !== 'conquest') continue;
    const reign = h.polities[e.by]?.reigns.find((r_) => r_.from <= e.year && r_.to >= e.year);
    if (!reign) continue;
    let x = by.get(reign.person);
    if (!x) by.set(reign.person, (x = { person: reign.person, polity: e.by, taken: [] }));
    x.taken.push(e);
  }
  const worth = (x: Conqueror): number => x.taken.reduce((n, e) => n + 1 / (1 + km(e.settlement) / 700), 0);
  const all = [...by.values()].map((x) => ({ x, w: worth(x) })).sort((p, q) => q.w - p.w || p.x.person - q.x.person).map((y) => y.x);
  for (const x of all) x.taken.sort((p, q) => q.weight - p.weight || p.id - q.id);
  return all.slice(0, 2);
}
