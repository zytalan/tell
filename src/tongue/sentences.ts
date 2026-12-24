/**
 * Sixty things to say: every construction of the interlingua at least once, as they turn up in letters, accounts, laws,
 * prayers and inscriptions, with the English they should come out as. The grammar is tried on them in every language
 * (`cli phrase`), the English renderer is tested against them, and the interface uses them to show what a language is like.
 * Names stand for persons 1 (a king, m.), 2 (his father, m.), 3 (a woman), 4 (a merchant, m.), town 1, town 2, people 1 and god 1.
 */
import type { NameRef, Utterance } from './meaning.ts';
import { c, cl, gap, item, nm, ob, pro, s } from './meaning.ts';

const person = (id: number): NameRef => ({ t: 'person', id });
const town = (id: number): NameRef => ({ t: 'settlement', id });
const people: NameRef = { t: 'people', id: 1 };
const god: NameRef = { t: 'deity', id: 1 };

/** How the names read in the English column. */
export const SENTENCE_NAMES: readonly [NameRef, string][] = [
  [person(1), 'Orun'],
  [person(2), 'Tabal'],
  [person(3), 'Isme'],
  [person(4), 'Karu'],
  [town(1), 'Nemet'],
  [town(2), 'Ashur-on-the-Hill'],
  [people, 'Lukka'],
  [god, 'Amash'],
];

export const SENTENCES: readonly { u: Utterance; en: string }[] = [
  // Plain clauses
  { u: s(cl('sleep', { s: c('dog', { def: true }), tense: 'pres' })), en: 'The dog sleeps.' },
  { u: s(cl('see', { a: c('man', { def: true }), p: c('woman', { def: true }), tense: 'past' })), en: 'The man saw the woman.' },
  { u: s(cl('see', { a: c('woman', { def: true }), p: c('man', { def: true }), tense: 'past' })), en: 'The woman saw the man.' },
  { u: s(cl('eat', { a: c('wolf', { num: 'pl', def: false }), p: c('sheep', { num: 'pl', def: true }), tense: 'past' })), en: 'Wolves ate the sheep.' },
  { u: s(cl('give', { a: c('king', { def: true }), p: c('silver'), r: c('messenger', { def: true }), tense: 'past' })), en: 'The king gave silver to the messenger.' },
  { u: s(cl('build', { a: nm(person(1), { appos: [c('king', { of: nm(town(1)) }), c('son', { of: nm(person(2)) })] }), p: c('wall', { dem: 'this' }), tense: 'past' })), en: 'Orun, king of Nemet, son of Tabal, built this wall.' },
  { u: s(cl('go', { s: pro(1), obl: [ob('to', nm(town(1)))], tense: 'past' })), en: 'I went to Nemet.' },
  { u: s(cl('come', { s: pro(3, 'pl'), obl: [ob('from', c('mountain', { num: 'pl', def: true })), ob('along', c('sheep', { of: pro(3, 'pl'), num: 'pl' }))], tense: 'past' })), en: 'They came from the mountains with their sheep.' },
  { u: s(cl('to-rain', { tense: 'past', aspect: 'ongoing', adv: ['today'] })), en: 'It was raining today.' },
  // Being and having
  { u: s(cl('be', { s: pro(1), pred: c('king', { of: nm(town(1)) }), tense: 'pres' })), en: 'I am the king of Nemet.' },
  { u: s(cl('be', { s: c('river', { def: true }), pred: { t: 'adj', id: 'deep' }, tense: 'pres' })), en: 'The river is deep.' },
  { u: s(cl('be', { s: c('house', { of: pro(1) }), pred: { t: 'where', at: ob('at', nm(town(2))) }, tense: 'pres' })), en: 'My house is in Ashur-on-the-Hill.' },
  { u: s(cl('be', { s: c('wall', { of: nm(town(1)) }), pred: { t: 'adj', id: 'high', degree: 'more' }, obl: [ob('like', c('wall', { of: nm(town(2)) }))], tense: 'pres' })), en: 'The wall of Nemet is higher than the wall of Ashur-on-the-Hill.' },
  { u: s(cl('have', { a: nm(person(4)), p: c('donkey', { count: 3 }), tense: 'pres' })), en: 'Karu has three donkeys.' },
  // Persons
  { u: s(cl('hear', { a: pro(1), p: pro(2), tense: 'pres' })), en: 'I hear you.' },
  { u: s(cl('hear', { a: pro(2), p: pro(1), tense: 'fut' })), en: 'You will hear me.' },
  { u: s(cl('strike', { a: pro(3, 'pl'), p: pro(1, 'pl'), tense: 'past' })), en: 'They struck us.' },
  { u: s(cl('send', { a: pro(2, 'pl'), p: c('messenger', { of: pro(1, 'pl') }), neg: true, tense: 'past' })), en: 'You did not send our messenger.' },
  // Negation, questions, commands, wishes
  { u: s(cl('know', { a: pro(1), p: c('name', { of: pro(3, 'sg', { head: { t: 'pro', p: 3, sex: 'f' } }) }), neg: true, tense: 'pres' })), en: 'I do not know her name.' },
  { u: s(cl('see', { a: pro(2), p: c('sea', { def: true }), mood: 'q', tense: 'past' })), en: 'Did you see the sea?' },
  { u: s(cl('take', { a: pro(3), p: c('silver', { of: pro(1) }), mood: 'q', ask: 'who', tense: 'past' })), en: 'Who took my silver?' },
  { u: s(cl('dwell', { s: c('father', { of: pro(2) }), mood: 'q', ask: 'where', tense: 'pres' })), en: 'Where does your father live?' },
  { u: s(cl('open', { a: pro(2), p: c('gate', { def: true }), mood: 'imp' })), en: 'Open the gate.' },
  { u: s(cl('open', { a: pro(2), p: c('letter', { dem: 'this' }), mood: 'proh' })), en: 'Do not open this letter.' },
  { u: s(cl('eat', { a: c('worm', { num: 'pl', def: false }), p: c('flesh', { of: pro(3) }), mood: 'opt' })), en: 'May worms eat his flesh.' },
  { u: s(cl('see', { a: pro(3), p: c('sun', { def: true }), neg: true, mood: 'opt', adv: ['again'] })), en: 'May he not see the sun again.' },
  // Nouns with company
  { u: s(cl('bring', { a: nm(people), p: c('horse', { count: 40, adj: ['white'] }), adv: ['daily'], tense: 'past', aspect: 'habitual' })), en: 'The Lukka used to bring forty white horses daily.' },
  { u: s(cl('buy', { a: nm(person(4)), p: c('field', { adj: ['big'], of: c('widow', { def: true }) }), obl: [ob('price', c('silver', { count: 12, unit: 'ounce' }))], tense: 'past' })), en: 'Karu bought the big field of the widow for twelve ounces of silver.' },
  { u: s(cl('die', { s: c('person', { count: 'all', num: 'pl' }), tense: 'fut' })), en: 'All people will die.' },
  { u: s(cl('return', { s: c('man', { count: 'few', num: 'pl' }), obl: [ob('from', c('war', { def: true }))], tense: 'past' })), en: 'Few men returned from the war.' },
  { u: s(cl('reign', { s: nm(person(2)), obl: [ob('during', c('year', { count: 27 }))], tense: 'past' })), en: 'Tabal reigned for twenty-seven years.' },
  { u: s(cl('take', { a: pro(1), p: c('town', { dem: 'that' }), obl: [ob('in-time', c('year', { ord: 3, of: pro(1) }))], tense: 'past' })), en: 'In my third year I took that town.' },
  { u: s(cl('come', { s: nm(person(3), { and: [nm(person(4)), c('daughter', { of: pro(3, 'pl'), count: 2 })] }), tense: 'past' })), en: 'Isme, Karu and their two daughters came.' },
  // Relative clauses
  { u: s(cl('die', { s: c('man', { def: true, rel: cl('build', { a: gap(), p: c('gate', { dem: 'this' }), tense: 'past' }) }), tense: 'past' })), en: 'The man who built this gate died.' },
  { u: s(cl('read', { a: pro(1), p: c('letter', { def: true, rel: cl('send', { a: nm(person(3)), p: gap(), tense: 'past' }) }), tense: 'past', aspect: 'done' })), en: 'I have read the letter that Isme sent.' },
  { u: s(cl('erase', { a: { t: 'np', head: { t: 'c', id: 'person' }, count: 'every', rel: cl('erase', { a: gap(), p: c('name', { of: pro(1) }), tense: 'fut' }) }, p: c('name', { of: pro(3) }), mood: 'opt', voice: 'pass' })), en: 'May the name of everyone who erases my name be erased.' },
  // Clauses joined and nested
  { u: s(cl('fall', { s: c('wall', { def: true }), tense: 'past', sub: [{ link: 'when', c: cl('rise', { s: c('river', { def: true }), tense: 'past' }) }] })), en: 'When the river rose, the wall fell.' },
  { u: s(cl('flee', { s: pro(1, 'pl'), tense: 'past', sub: [{ link: 'because', c: cl('come', { s: c('enemy', { def: true }), tense: 'past' }) }] })), en: 'We fled because the enemy came.' },
  { u: s(cl('pay', { a: pro(3), p: c('silver', { count: 5, unit: 'ounce' }), tense: 'fut', sub: [{ link: 'if', c: cl('strike', { a: c('man', { def: false }), p: c('slave', { def: false }), tense: 'pres' }) }] })), en: 'If a man strikes a slave, he will pay five ounces of silver.' },
  { u: s(cl('say', { a: c('priest', { def: true }), tense: 'past', comp: cl('be', { s: c('god', { def: true }), pred: { t: 'adj', id: 'angry' }, tense: 'pres' }) })), en: 'The priest said that the god was angry.' },
  { u: s(cl('want', { a: pro(1), tense: 'pres', comp: cl('see', { a: pro(1), p: c('mother', { of: pro(1) }) }) })), en: 'I want to see my mother.' },
  { u: s(cl('can', { a: pro(3, 'pl'), neg: true, tense: 'past', comp: cl('cross', { a: pro(3, 'pl'), p: c('river', { def: true }) }) })), en: 'They could not cross the river.' },
  { u: { t: 's', join: 'then', cs: [cl('take', { a: pro(1), p: c('town', { def: true }), tense: 'past' }), cl('burn', { a: pro(1), p: c('house', { of: pro(3), num: 'pl' }), tense: 'past' }), cl('carry', { a: pro(1), p: c('god', { of: pro(3), num: 'pl' }), obl: [ob('to', c('house', { of: pro(1) }))], tense: 'past' })] }, en: 'I took the town, burned its houses and carried its gods to my house.' },
  { u: { t: 's', join: 'but', cs: [cl('write', { a: pro(1), p: c('letter', { count: 3 }), obl: [ob('to', pro(2))], tense: 'past' }), cl('answer', { a: pro(2), neg: true, tense: 'past' })] }, en: 'I wrote three letters to you, but you did not answer.' },
  // Voice, evidence
  { u: s(cl('kill', { p: c('king', { def: true }), voice: 'pass', obl: [ob('by', c('brother', { of: pro(3) }))], tense: 'past' })), en: 'The king was killed by his brother.' },
  { u: s(cl('weep', { s: c('woman', { num: 'pl', def: true }), voice: 'caus', causer: c('song', { def: true }), tense: 'past' })), en: 'The song made the women weep.' },
  { u: s(cl('burn-down', { s: nm(town(2)), tense: 'past', evid: 'heard' })), en: 'Ashur-on-the-Hill burned down, they say.' },
  // Oaths, prayers, headings, accounts
  { u: s(cl('swear', { a: pro(1), obl: [ob('by', nm(god))], tense: 'pres' })), en: 'I swear by Amash.' },
  { u: { t: 'voc', np: nm(god, { appos: [c('lord', { of: c('sky', { def: true }) })] }) }, en: 'O Amash, lord of the sky,' },
  { u: { t: 'voc', np: c('brother', { of: pro(1) }) }, en: 'O my brother,' },
  { u: item(c('grain', { count: 30, unit: 'measure' }), ob('for', nm(person(4)))), en: '30 measures of grain for Karu.' },
  { u: item(c('sheep', { count: 113 }), ob('from', nm(town(1)))), en: '113 sheep from Nemet.' },
  { u: item(c('seal', { of: nm(person(3), { appos: [c('servant', { of: nm(god) })] }) })), en: 'Seal of Isme, servant of Amash.' },
  { u: { t: 'sum', np: c('sheep', { count: 148 }) }, en: 'Total: 148 sheep.' },
  { u: { t: 'cry', id: 'woe' }, en: 'Woe.' },
  { u: s(cl('be', { s: c('love', { of: c('god', { num: 'pl', def: true }) }), pred: { t: 'adj', id: 'good', degree: 'most' }, tense: 'timeless' })), en: 'The love of the gods is best.' },
  { u: s(cl('do', { a: pro(3), p: c('evil'), tense: 'past', adv: ['never'] })), en: 'He never did evil.' },
  { u: s(cl('see', { a: pro(1), p: { t: 'np', head: { t: 'adj', id: 'dead' }, num: 'pl', def: true }, obl: [ob('at', c('dream', { def: false }))], tense: 'past' })), en: 'I saw the dead in a dream.' },
];
