/**
 * Sound laws of vowels: shifts of the whole system, diphthongs, nasal vowels, and vowels that take after one another
 * (umlaut and harmony). See schema.ts for how to read an entry. Vowels that are lost or change their length are in
 * laws-syllables.ts, because there it is the shape of the word that matters.
 */
import type { Rng } from '../../kernel/index.ts';
import { distance, seg, segs } from './features.ts';
import { enumerate, ipaOf, listSounds } from './ipa.ts';
import { CONSONANTS, FRONT_VOWELS, HIGH, HIGH_FRONT, LOW, NASALS, NASAL_VOWELS, ROUND, VOWELS, sum, type Profile } from './profile.ts';
import {
  BEFORE_NASAL,
  BEFORE_NASAL_CODA,
  CLOSED,
  EVERYWHERE,
  LAST_OPEN,
  OPEN,
  STRESSED,
  UNSTRESSED,
  WEAK_END,
  WEAK_END_CLOSED,
  beside,
  custom,
  exchange,
  pairs,
  reach,
  room,
  row,
  rule,
  shift,
  withPartners,
  type Draft,
  type Pair,
  type Schema,
  type Where,
} from './schema.ts';

const J = seg('j');
const W = seg('w');
const LONG_BIT = 1;
const lengthy = (p: Profile): boolean => p.long > 0.04;
const vowelRoom = (p: Profile): number => (p.qualities.length >= 11 ? 0.1 : p.qualities.length >= 9 ? 0.5 : 1);

const BESIDE_THROAT = beside('_{q χ ʁ ħ ʕ qʼ tˤ sˤ dˤ}, {q χ ʁ ħ ʕ qʼ tˤ sˤ dˤ}_', 'beside sounds made far back', segs('q χ ʁ ħ ʕ qʼ tˤ sˤ dˤ'), segs('q χ ʁ ħ ʕ qʼ tˤ sˤ dˤ'));
const BEFORE_R = beside('_{r ɾ ʀ ʁ ɹ}', 'before r', [], segs('r ɾ ʀ ʁ ɹ'));
const BEFORE_RH = beside('_{r ɾ h x χ ħ}', 'before r and h', [], segs('r ɾ h x χ ħ'));
const PALATALS = 'j ɲ ʎ ʃ ʒ tʃ dʒ ɕ tɕ dʑ c ɟ nʲ lʲ';
const BEFORE_PALATAL = beside(`_{${PALATALS}}`, 'before palatal sounds', [], segs(PALATALS));
const AFTER_PALATAL = beside(`{${PALATALS}}_`, 'after palatal sounds', segs(PALATALS), []);
const AFTER_HUSHING = beside('{ʂ ʐ ʈʂ ɖʐ ʃ ʒ ʈ ɖ}_', 'after hushing and curled sounds', segs('ʂ ʐ ʈʂ ɖʐ ʃ ʒ ʈ ɖ'), []);
const BESIDE_LIPS = beside('{p b m f v w}_', 'after lip sounds', segs('p b m f v w'), []);
const BESIDE_W = beside('_w, w_', 'beside w', [W], [W]);
const BEFORE_L = beside('_{l ɫ w}{C #}', 'before l and w at the end of a syllable', [], segs('l ɫ w'));

/** "iː ej uː ow" as [iː, ej] and [uː, ow], as far as the language has the first ones. */
function couples(text: string, p: Profile): [string, string][] {
  const w = text.split(' ');
  const out: [string, string][] = [];
  for (let i = 0; i < w.length; i += 2) if (p.has(seg(w[i]!))) out.push([w[i]!, w[i + 1]!]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Shifts
// ---------------------------------------------------------------------------------------------------------------

const SHIFTS: Schema[] = [
  custom({
    id: 'great-shift', most: 0.9, rest: 3000, name: 'Shift of the long vowels', family: 'vowel shift', drift: { height: 1, glide: 1 },
    seen: 'English, Dutch',
    weight: (p) => (p.long > 0.09 && p.count[seg('iː')]! + p.count[seg('uː')]! > 0.03 * p.words ? 2.6 : 0),
    instances: (rng, p) => {
      const top = rng.pick(['iː ej uː ow yː øj', 'iː aj uː aw yː oj', 'iː əj uː əw yː øj']);
      const rest = ['eː iː oː uː øː yː', 'eː iː oː uː øː yː ɛː eː ɔː oː aː ɛː', 'eː iː oː uː ɛː eː ɔː oː aː ɔː'];
      const chains = [...rest.map((x) => `${top} ${x}`), rest[2]!, 'iː ej eː iː ɛː eː aː ɛː'];
      return rng.sample(chains, 3).map((c) => {
        const list = couples(c, p);
        return { ...exchange(list), gloss: `The long vowels move up one step: ${list.map(([a, b]) => `${a} becomes ${b}`).join(', ')}.` };
      });
    },
  }),
  custom({
    id: 'high-diphthongs', name: 'High long vowels break', family: 'diphthongs', drift: { glide: 1 },
    seen: 'German, English, Dutch, Czech',
    weight: (p) => 1.1 * reach(p, sum(p.count, segs('iː uː yː'))),
    instances: (rng, p) =>
      rng
        .sample(['iː ej uː ow yː øj', 'iː aj uː aw yː oj', 'iː əj uː əw', 'iː ej', 'uː ow'], 4)
        .map((x) => couples(x, p))
        .filter((list) => list.length > 0)
        .map((list) => exchange(list, p.accent && rng.chance(0.4) ? STRESSED : EVERYWHERE)),
  }),
  row({
    id: 'mid-raising', name: 'Mid vowels rise', family: 'vowel shift', share: 1.7,
    seen: 'Sicilian, Greek, Inuit, English',
    drift: { height: 1 },
    maps: [['eː iː oː uː', 2], ['oː uː', 1], ['eː iː', 1], ['e i o u', 1.2], ['o u', 0.8], ['e i', 0.6], ['eː iː oː uː øː yː', 0.6]],
    where: [[EVERYWHERE, 1.6], [LAST_OPEN, 1.4], [BEFORE_NASAL, 1], [CLOSED, 0.5], [beside('_{ŋ ɲ n m}{C #}', 'before a nasal that closes the syllable', [], NASALS), 0.6]],
    partners: 'none',
  }),
  row({
    id: 'high-lowering', name: 'Short high vowels fall', family: 'vowel shift', share: 1.4,
    seen: 'Late Latin, Slavic yers',
    drift: { height: -1 },
    maps: [['i e u o', (p) => (lengthy(p) ? 1.4 : 0.5)], ['ɪ e ʊ o ʏ ø', 4], ['i e', 0.3], ['u o', 0.4]],
    where: [[EVERYWHERE, 1.4], [CLOSED, 1.6], [BEFORE_RH, 1], [LAST_OPEN, 0.8]],
    partners: 'none',
  }),
  row({
    id: 'laxing', name: 'Short vowels lose their edge', family: 'vowel shift', share: 0.6,
    seen: 'English, German, Icelandic',
    maps: [['i ɪ u ʊ y ʏ', 2], ['e ɛ o ɔ', 1]],
    where: [[EVERYWHERE, 1], [CLOSED, 2]],
    partners: 'none',
    when: (p) => (lengthy(p) || p.accent ? vowelRoom(p) : 0),
  }),
  row({
    id: 'lax-merger', name: 'Lax vowels tense again', family: 'vowel shift', share: 1.6,
    seen: 'Slavic yers, Yiddish',
    maps: [['ɪ i ʊ u ʏ y', 2], ['ɪ e ʊ o ʏ ø', 2], ['ʊ u ɪ e', 0.4]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'a-fronting', name: 'a moves to the front', family: 'vowel shift', share: 1.3,
    seen: 'Attic Greek, Old English, spoken Arabic, Persian',
    drift: { front: 1, height: 1 },
    maps: [['a æ aː æː', 1.6], ['aː ɛː', 1.4], ['aː eː', 0.5], ['a ɛ', 0.7], ['a e', 0.7]],
    where: [[EVERYWHERE, 1.8], [CLOSED, 1], [OPEN, 0.8], [LAST_OPEN, 1], [{ at: '', not: '_w, w_, _[+uvular], _[+pharyngeal]', says: 'except beside w and sounds made far back', count: (p, v) => p.count[v]! }, 1]],
    partners: 'none',
    when: (p) => (p.hasAny(segs('æ æː')) ? 0.4 : 1),
  }),
  row({
    id: 'a-backing', name: 'a moves to the back', family: 'vowel shift', share: 1.3,
    seen: 'Canaanite, English, Danish, Persian',
    drift: { front: -1, height: 1 },
    maps: [['aː ɔː', 2], ['aː oː', 1.4], ['aː ɑː', 0.6], ['ɑː ɔː', 1.4], ['ɑ ɔ ɑː ɔː', 0.8], ['a o', (p) => (lengthy(p) ? 0.8 : 0.1)], ['a ɔ', 0.4]],
    where: [[EVERYWHERE, 2], [STRESSED, 1], [LAST_OPEN, 0.6]],
    partners: 'none',
  }),
  custom({
    id: 'u-fronting', name: 'u moves to the front', family: 'vowel shift', drift: { front: 1 },
    seen: 'French, Attic Greek, Swedish, Occitan',
    weight: (p) => (p.hasAny(segs('y yː')) ? 0 : 0.35 * vowelRoom(p) * reach(p, sum(p.count, segs('u uː')))),
    instances: (rng, p) => {
      const onlyLong = p.has(seg('uː')) && rng.chance(0.4);
      const plain = onlyLong ? pairs('uː yː') : withPartners(p, pairs('u y'));
      const pull = onlyLong ? pairs('uː yː oː uː').filter(([a]) => p.has(a)) : withPartners(p, pairs('u y o u'));
      return rng.chance(0.6) ? [shift(pull), shift(plain)] : [shift(plain), shift(pull)];
    },
  }),
  row({
    id: 'unrounding', name: 'Front vowels lose their rounding', family: 'vowel shift', share: 2.6,
    seen: 'English, Greek, Yiddish, Bavarian',
    maps: [['y i ø e œ ɛ ʏ ɪ', 4], ['y i', 1], ['ø e œ ɛ', 0.8], ['y u ø o', 0.6]],
    where: [[EVERYWHERE, 1], [UNSTRESSED, 0.8]],
  }),
  row({
    id: 'open-mid', name: 'Open mid vowels merge upwards', family: 'vowel shift', share: 1.6,
    seen: 'Spanish, Greek',
    drift: { height: 1 },
    maps: [['ɛ e ɔ o', 3], ['ɛ e', 0.8], ['ɔ o', 1], ['œ ø', 1]],
    where: [[EVERYWHERE, 1.6], [OPEN, 1], [UNSTRESSED, 1.4], [BEFORE_NASAL, 0.6]],
  }),
  row({
    id: 'open-lowering', name: 'Open mid vowels fall', family: 'vowel shift', share: 1.1,
    seen: 'Bulgarian, Swedish',
    drift: { height: -1 },
    maps: [['ɛ a', 1], ['ɛ æ', 1], ['ɔ a', 0.8], ['ɔ ɒ', 0.5], ['ə a', 0.7], ['œ a', 0.3]],
    where: [[EVERYWHERE, 1.4], [BEFORE_R, 1], [CLOSED, 1], [LAST_OPEN, 0.6]],
  }),
  row({
    id: 'ash', name: 'æ gives way', family: 'vowel shift', share: 1.8,
    seen: 'Middle English, Frisian',
    maps: [['æ a', 2], ['æ ɛ', 1.6], ['æ e', 1.4]],
    where: [[EVERYWHERE, 3], [UNSTRESSED, 1]],
  }),
  row({
    id: 'back-a', name: 'The back a gives way', family: 'vowel shift', share: 1.4,
    seen: 'French, Tajik',
    maps: [['ɑ a', (p) => (p.has(seg('a')) ? 1.6 : 0.2)], ['ɑ ɔ', 1], ['ɑ o', 0.5], ['ɒ ɔ', 2], ['ɒ a', 1], ['ɒ o', 1]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'o-a-merger', name: 'o falls in with a', family: 'vowel shift', share: 0.5,
    seen: 'Germanic, Baltic, Indo-Iranian, Hittite',
    drift: { height: -1 },
    maps: [['o a', 2], ['o a e a', 0.6], ['ɔ a', 1], ['oː aː', 0.6]],
    where: [[EVERYWHERE, 1.4], [UNSTRESSED, 1.4]],
    partners: 'none',
    when: (p) => (p.qualities.length > 4 ? 1 : 0),
  }),
  row({
    id: 'schwa', name: 'ə takes on a colour', family: 'vowel shift', share: 2.2,
    seen: 'Tagalog, Ilokano, Slovene',
    maps: [['ə e', 1.6], ['ə a', 1.6], ['ə o', 0.7], ['ə i', 0.9], ['ə u', 0.5], ['ə ɨ', 0.3]],
    where: [[EVERYWHERE, 1], [STRESSED, 3], [CLOSED, 0.8], [LAST_OPEN, 0.6]],
  }),
  row({
    id: 'central-high', name: 'High central vowels give way', family: 'vowel shift', share: 1.5,
    seen: 'South Slavic, Uyghur',
    maps: [['ɨ i ɯ i', 2], ['ɨ u ɯ u', 0.8], ['ɨ ə ɯ ə', 0.8], ['ʉ u', 1], ['ʉ y', 0.7]],
    where: [[EVERYWHERE, 2], [UNSTRESSED, 0.6]],
  }),
  row({
    id: 'i-retraction', name: 'i draws back after hushing sounds', family: 'vowel shift', share: 0.7,
    seen: 'Polish, Mandarin, Romanian',
    drift: { front: -1 },
    maps: [['i ɨ', 1]],
    where: [[AFTER_HUSHING, 1]],
    when: vowelRoom,
  }),
  row({
    id: 'lip-rounding', name: 'Vowels take rounding from the lips', family: 'vowel shift', share: 0.6,
    seen: 'Turkish, German (fünf, Löffel)',
    maps: [['ɯ u ɨ u ə o', 3], ['i y e ø', 0.15], ['i u', 0.4], ['a o', 0.8], ['e o', 0.5]],
    where: [[BESIDE_LIPS, 1.4], [BESIDE_W, 1.4]],
    when: vowelRoom,
  }),
  row({
    id: 'a-before-l', name: 'a darkens before l and w', family: 'vowel shift', share: 0.8,
    seen: 'English (all, law), Dutch, Provençal',
    drift: { front: -1 },
    maps: [['a ɔ', 1.6], ['a o', 1.4], ['a ɔ e ə', 0.3]],
    where: [[BEFORE_L, 1]],
  }),
  row({
    id: 'throat-lowering', name: 'Vowels fall beside sounds made far back', family: 'vowel shift', share: 1.4,
    seen: 'Quechua, Greenlandic, Arabic, Hebrew',
    drift: { height: -1 },
    maps: [['i e u o', 3], ['i ɛ u ɔ', 0.6], ['e a i e u o', 0.6], ['e a', 0.8]],
    where: [[BESIDE_THROAT, 1]],
    partners: 'long',
  }),
  row({
    id: 'r-lowering', name: 'Vowels open before r', family: 'vowel shift', share: 1.1,
    seen: 'Latin, Gothic, English, French of Paris',
    drift: { height: -1 },
    maps: [['i e u o', 2], ['e a', 1.6], ['e ɛ o ɔ', 0.5], ['ɪ ɛ ʊ ɔ', 0.5]],
    where: [[BEFORE_R, 1.6], [beside('_{r ɾ ʀ ʁ ɹ}{C #}', 'before r at the end of a syllable', [], segs('r ɾ ʀ ʁ ɹ')), 1]],
    partners: 'none',
  }),
  row({
    id: 'palatal-raising', name: 'Vowels close before palatal sounds', family: 'vowel shift', share: 0.7,
    seen: 'Spanish, Irish',
    drift: { height: 1, front: 1 },
    maps: [['a e e i', 1.2], ['a e', 1.2], ['a ɛ', 0.5], ['o u e i', 0.8]],
    where: [[BEFORE_PALATAL, 1]],
    partners: 'none',
  }),
  row({
    id: 'palatal-fronting', name: 'Vowels move forward after palatal sounds', family: 'vowel shift', share: 1.1,
    seen: 'Slavic, French, Old Frisian',
    drift: { front: 1 },
    maps: [['o e u i a e', 1], ['o ø u y a æ', (p) => (p.hasAny(segs('y ø')) ? 1.4 : 0.4)], ['o e', 1], ['a e', 1.4], ['u i', 0.5]],
    where: [[AFTER_PALATAL, 1]],
    partners: 'none',
  }),
  row({
    id: 'final-a', name: 'The last a changes its colour', family: 'vowel shift', share: 0.7,
    seen: 'Lebanese Arabic, Romanian, Valencian',
    maps: [['a e', 1.4], ['a o', 0.7], ['a ɛ', 0.6], ['a ə', 1], ['a i', 0.2]],
    where: [[LAST_OPEN, 1], [WEAK_END, 1.4]],
    partners: 'none',
  }),
  custom({
    id: 'rare-vowel', name: 'A rare vowel falls in with its neighbour', family: 'vowel shift',
    seen: 'French (œ̃), English (ø), Hebrew and many more',
    weight: (p) => (p.qualities.length > 5 ? 0.7 + 0.25 * (p.qualities.length - 5) : 0),
    instances: (_, p) => {
      const all = p.vowels.reduce((n, v) => n + p.count[v]!, 0);
      const tokens = (q: number): number => p.count[q]! + p.count[q | 1]! + p.count[q | 2]! + p.count[q | 3]!;
      const rare = p.qualities.filter((q) => tokens(q) < 0.09 * all).sort((a, b) => tokens(a) - tokens(b) || a - b);
      return rare.slice(0, 3).map((q) => {
        const to = p.qualities.filter((x) => x !== q && tokens(x) > tokens(q)).sort((a, b) => distance(a, q) - distance(b, q) || a - b)[0];
        if (to === undefined) return { rules: [], gloss: '' };
        const list = [0, 1, 2, 3].filter((bits) => p.has(q | bits)).map((bits): Pair => [q | bits, to | bits]);
        return shift(list);
      });
    },
  }),
  row({
    id: 'northern-cities', name: 'The low vowels turn', family: 'vowel shift', share: 0.35, most: 0.8, rest: 3000,
    seen: 'English of the Great Lakes, Frisian',
    drift: { front: 1 },
    maps: [['o a a æ', 1], ['ɔ a a æ', 1.4], ['ɔ ɑ ɑ a a æ', 0.6]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'long-a-e', name: 'Long open vowels close', family: 'vowel shift', share: 1,
    seen: 'English, Ionic Greek, Hungarian',
    drift: { height: 1 },
    maps: [['ɛː eː ɔː oː', 3], ['æː ɛː', 1], ['æː eː', 1], ['ɑː oː', 0.6]],
    where: [[EVERYWHERE, 1]],
    partners: 'none',
  }),
  row({
    id: 'dissimilation-a', name: 'Of two a the first changes', family: 'dissimilation', share: 0.3,
    seen: 'Marshallese, languages of Vanuatu, Russian dialects',
    maps: [['a e', 2], ['a ə', 1.4], ['a i', 0.4]],
    where: [[{ at: '_Ca', says: 'before another a in the next syllable', count: (p, v) => p.ahead([v], [seg('a')]) }, 1]],
    partners: 'none',
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Vowels without stress
// ---------------------------------------------------------------------------------------------------------------

const INNER_WEAK: Where = {
  at: 'C_C',
  says: 'between consonants, if unstressed,',
  accent: '-',
  count: (p, v) => p.weakInner[v]! + 0.3 * p.weak[v]!,
  known: (p) => p.accent,
};
const BEFORE_ACCENT: Where = {
  at: '_C0V[+stress]',
  says: 'just before the stressed syllable',
  accent: '-',
  count: (p, v) => p.weakFirst[v]!,
  known: (p) => p.accent && p.stress.t !== 'initial',
};

const REDUCTION: Schema[] = [
  row({
    id: 'reduction', name: 'Unstressed vowels fade', family: 'vowel loss', share: 2.2,
    seen: 'English, German, Dutch, Catalan, Hebrew',
    drift: { length: -1 },
    maps: [['a ə e ə o ə', 2], ['e ə o ə ɛ ə ɔ ə ø ə', 2], ['a ə', 1], ['e ə', 1], ['i ə u ə', 1], ['ɪ ə ʊ ə', 2], ['a ə e ə i ə o ə u ə', 0.8]],
    where: [[WEAK_END, 2.4], [INNER_WEAK, 2], [BEFORE_ACCENT, 1.6], [WEAK_END_CLOSED, 1.4], [UNSTRESSED, 0.6]],
    partners: 'none',
    when: (p) => (p.accent ? 1 : 0),
  }),
  row({
    id: 'weak-raising', name: 'Unstressed mid vowels rise', family: 'vowel loss', share: 1.5,
    seen: 'Portuguese, Bulgarian, Catalan, Russian',
    drift: { height: 1 },
    maps: [['e i o u', 3], ['o u', 1.4], ['e i', 1], ['ɛ e ɔ o', 0.6]],
    where: [[UNSTRESSED, 2], [WEAK_END, 1.6], [BEFORE_ACCENT, 1], [WEAK_END_CLOSED, 1]],
    when: (p) => (p.accent ? 1 : 0),
  }),
  row({
    id: 'weak-lowering', name: 'Unstressed vowels open', family: 'vowel loss', share: 1,
    seen: 'Russian, Italian, Belarusian, Middle High German',
    drift: { height: -1 },
    maps: [['o a', 1.4], ['i e u o', 2], ['u o', 1], ['i e', 0.6], ['e a', 0.4], ['ə a', 0.5]],
    where: [[WEAK_END, 1.6], [UNSTRESSED, 1], [BEFORE_ACCENT, 1], [WEAK_END_CLOSED, 1.2]],
    partners: 'none',
    when: (p) => (p.accent ? 1 : 0),
  }),
  row({
    id: 'weak-high', name: 'Unstressed high vowels slacken', family: 'vowel loss', share: 0.7,
    seen: 'Slavic, Icelandic',
    drift: { length: -1 },
    maps: [['i ɪ u ʊ', 2], ['i ɨ u ɨ', 0.7]],
    where: [[UNSTRESSED, 1.4], [WEAK_END, 1], [INNER_WEAK, 1]],
    partners: 'none',
    when: (p) => (p.accent ? vowelRoom(p) : 0),
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Diphthongs
// ---------------------------------------------------------------------------------------------------------------

/** Vowels that stand before a glide which closes the syllable. */
const diphthongs = (p: Profile, vowels: string, glide: number): number => {
  const all = p.followed(VOWELS, [glide]);
  return all === 0 ? 0 : p.followed(segs(vowels), [glide]) * Math.min(1, p.closing[glide]! / all);
};

/** What diphthongs melt into: with length where the language knows it, in rough order of naturalness. */
const MELT: Record<string, string[]> = {
  aj: ['ɛː', 'eː', 'eː', 'aː'], aw: ['ɔː', 'oː', 'oː', 'aː'], ej: ['eː', 'iː'], ow: ['oː', 'uː'], oj: ['øː', 'eː', 'iː', 'oː'], ew: ['øː', 'oː', 'yː', 'uː', 'eː'],
  uj: ['yː', 'iː', 'uː'], iw: ['yː', 'uː', 'iː'], əj: ['iː', 'eː'], əw: ['uː', 'oː'], ɛj: ['ɛː', 'eː'], ɔw: ['ɔː', 'oː'], æj: ['ɛː', 'eː'], æw: ['ɔː', 'oː'],
  ɑj: ['ɛː', 'eː'], ɑw: ['ɔː', 'oː'], øj: ['øː', 'yː'], ɔj: ['øː', 'eː', 'oː'], ɛw: ['øː', 'oː'], yj: ['yː'], ɨj: ['iː'], ɯj: ['iː'], ɨw: ['uː'], ɯw: ['uː'],
};
const FRONT_ROUND = /[øyœ]/;
const isDiphthong = (p: Profile, d: string): boolean => p.followed([seg(d[0]!)], [d[1] === 'j' ? J : W]) > 0;
const CLOSING = '_{C #}';

function monophthongs(rng: Rng, p: Profile, which: string[]): Draft {
  const long = lengthy(p) || rng.chance(0.15);
  const own = which.filter((d) => isDiphthong(p, d));
  const chosen = own.map((d): [string, string] => {
    const options = MELT[d]!.filter((x) => !FRONT_ROUND.test(x) || p.hasAny(segs('y ø yː øː')) || rng.chance(0.3));
    const known = options.filter((x) => p.has(seg(x)) || p.has(seg(x) & ~LONG_BIT));
    const out = known.length > 0 && rng.chance(0.75) ? rng.pick(known) : (options[0] ?? 'eː');
    return [d, long ? out : out.slice(0, -1)];
  });
  if (chosen.length === 0) return { rules: [], gloss: '' };
  const to = chosen.map((x) => x[1]);
  return {
    rules: [`${chosen.map((x) => x[0]).join(' ')} > ${to.join(' ')} / ${CLOSING}`],
    gloss: `The ${chosen.length === 1 ? 'diphthong' : 'diphthongs'} ${chosen.map((x) => x[0]).join(' and ')} ${chosen.length === 1 ? 'becomes' : 'become'} ${listSounds([...new Set(to)].map(seg))}.`,
  };
}

/** A law that rewrites whole diphthongs. */
function rewrite(p: Profile, list: string[]): Draft {
  const own = list.map((x) => x.split('>') as [string, string]).filter(([a]) => isDiphthong(p, a));
  if (own.length === 0) return { rules: [], gloss: '' };
  return {
    rules: [`${own.map((x) => x[0]).join(' ')} > ${own.map((x) => x[1]).join(' ')} / ${CLOSING}`],
    gloss: `The ${own.length === 1 ? 'diphthong' : 'diphthongs'} ${own.map((x) => x[0]).join(' and ')} ${own.length === 1 ? 'becomes' : 'become'} ${own.map((x) => x[1]).join(' and ')}.`,
  };
}

const DIPHTHONGS: Schema[] = [
  custom({
    id: 'monophthongisation', name: 'Diphthongs become simple vowels', family: 'diphthongs', drift: { glide: -1 },
    seen: 'Latin, Sanskrit, spoken Arabic, Japanese, French',
    weight: (p) => 2.4 * reach(p, 0.7 * (diphthongs(p, 'a e o ə ɛ ɔ æ ɑ u', J) + diphthongs(p, 'a e o ə ɛ ɔ æ ɑ i', W))),
    instances: (rng, p) => {
      const sets = [['aj', 'aw'], ['aj', 'aw'], ['aj'], ['aw'], ['ej', 'ow'], ['oj', 'ew'], ['aj', 'aw', 'ej', 'ow', 'oj', 'ew'], ['uj', 'iw'], ['əj', 'əw'], ['ɑj', 'ɑw', 'æj', 'æw'], ['ɛj', 'ɔw', 'ɛw', 'ɔj']];
      return rng.sample(sets, 5).map((x) => monophthongs(rng, p, x)).filter((d) => d.rules.length > 0).slice(0, 3);
    },
  }),
  custom({
    id: 'smoothing', name: 'Glides vanish into vowels like them', family: 'diphthongs', drift: { glide: -1, length: 1 },
    seen: 'Old English, Hebrew, Finnish',
    weight: (p) => 2 * reach(p, diphthongs(p, 'i iː e eː y', J) + diphthongs(p, 'u uː o oː', W) + p.followed(segs('aː ɛː eː iː oː ɔː uː'), [J, W])),
    instances: (_, p) => {
      const long = lengthy(p) ? 'ː' : '';
      const close = ['ij', 'uw', 'yj', 'ɨj', 'ɯj'].filter((d) => isDiphthong(p, d));
      const out: Draft[] = [];
      const to: Record<string, string> = { ij: 'i', uw: 'u', yj: 'y', ɨj: 'i', ɯj: 'i' };
      const rules: string[] = [];
      if (close.length > 0) rules.push(`${close.join(' ')} > ${close.map((d) => to[d] + long).join(' ')} / ${CLOSING}`);
      if (p.followed(segs('aː ɛː eː iː oː ɔː uː'), [J, W]) > 0) rules.push(`j w > 0 / V:_${'{C #}'}`);
      if (rules.length > 0) out.push({ rules, gloss: rules.length === 1 && close.length === 0 ? 'After a long vowel j and w are lost at the end of a syllable.' : 'A glide at the end of a syllable is lost in the vowel before it when the two are alike.' });
      return out;
    },
  }),
  custom({
    id: 'mid-diphthongs', name: 'Mid vowels break under stress', family: 'diphthongs', drift: { glide: 1 },
    seen: 'Spanish, Italian, Old High German, Finnish, Lithuanian',
    weight: (p) => 1.5 * reach(p, p.accent ? sum(p.stressed, segs('e o ɛ ɔ eː oː ɛː ɔː')) : sum(p.count, segs('eː oː'))),
    instances: (rng, p) => {
      const open = rng.chance(0.45);
      const mark = p.accent ? 'ˈ' : '';
      const sets = ['ɛ je ɔ wo', 'ɛ je ɔ we', 'e je o wo', 'eː je oː wo', 'eː ja oː wa', 'ɛː je ɔː wo', 'e je', 'o wo', 'o we'];
      const where = open && p.accent ? ' / _.' : '';
      const out: Draft[] = [];
      for (const s of rng.shuffle(sets.slice())) {
        const w = s.split(' ');
        const list: [string, string][] = [];
        for (let i = 0; i < w.length; i += 2) if (p.has(seg(w[i]!)) && (p.accent || w[i]!.endsWith('ː'))) list.push([w[i]!, w[i + 1]!]);
        if (list.length === 0) continue;
        out.push({
          rules: [`${list.map((x) => mark + x[0]).join(' ')} > ${list.map((x) => x[1]).join(' ')}${where} ! G_`],
          gloss: `${p.accent ? (open ? 'In stressed open syllables ' : 'Under stress ') : ''}${list.map((x) => x[0]).join(' and ')} ${list.length === 1 ? 'breaks' : 'break'} into ${list.map((x) => x[1]).join(' and ')}.`,
        });
      }
      return out.slice(0, 3);
    },
  }),
  custom({
    id: 'gliding-off', name: 'Vowels glide off under stress', family: 'diphthongs', drift: { glide: 1 },
    seen: 'Old French, Vegliote, English',
    weight: (p) => (p.accent ? 0.8 * reach(p, sum(p.stressed, segs('e o eː oː a'))) : 0.5 * reach(p, sum(p.count, segs('eː oː')))),
    instances: (rng, p) => {
      const sets = ['e ej o ow', 'eː ej oː ow', 'e ej o ow a aj', 'eː aj oː aw', 'o ow', 'e ej', 'øː øj eː ej oː ow'];
      const out: Draft[] = [];
      for (const s of rng.shuffle(sets.slice())) {
        const w = s.split(' ');
        const list: [string, string][] = [];
        for (let i = 0; i < w.length; i += 2) if (p.has(seg(w[i]!)) && (p.accent || w[i]!.endsWith('ː'))) list.push([w[i]!, w[i + 1]!]);
        if (list.length === 0) continue;
        const long = list.every((x) => x[0].endsWith('ː'));
        out.push({
          rules: [`${list.map((x) => (long ? x[0] : `ˈ${x[0]}`)).join(' ')} > ${list.map((x) => x[1]).join(' ')}${long ? '' : ' / _.'} ! _G`],
          gloss: `${long ? '' : 'In stressed open syllables '}${enumerate(list.map((x) => x[0]))} ${list.length === 1 ? 'becomes' : 'become'} ${enumerate(list.map((x) => x[1]))}.`,
        });
      }
      return out.slice(0, 3);
    },
  }),
  custom({
    id: 'diphthong-turning', name: 'Diphthongs change their colour', family: 'diphthongs',
    seen: 'English, German, French, Yiddish',
    weight: (p) => 1.4 * reach(p, 0.8 * (diphthongs(p, 'a e o ə', J) + diphthongs(p, 'a e o ə', W))),
    instances: (rng, p) =>
      rng
        .shuffle([['ej>aj', 'ow>aw', 'əj>aj', 'əw>aw'], ['aj>ej', 'aw>ow'], ['ej>oj', 'ow>ew'], ['aj>oj'], ['aw>ew'], ['oj>uj', 'ow>uw'], ['øj>oj', 'ew>ow'], ['oj>aj', 'øj>aj'], ['ew>aw', 'ow>aw']])
        .map((x) => rewrite(p, x))
        .filter((d) => d.rules.length > 0)
        .slice(0, 3),
  }),
  custom({
    id: 'diphthong-inversion', name: 'Diphthongs turn over', family: 'diphthongs',
    seen: 'French (oi), English (new), Icelandic',
    weight: (p) => 0.8 * reach(p, diphthongs(p, 'o u ɔ', J) + diphthongs(p, 'e i', W)),
    instances: (rng, p) =>
      rng
        .shuffle([['oj>we', 'uj>wi'], ['oj>wa'], ['ew>jo', 'iw>ju'], ['iw>ju', 'ew>ju'], ['uj>wi', 'iw>ju']])
        .map((x) => rewrite(p, x))
        .filter((d) => d.rules.length > 0)
        .slice(0, 2),
  }),
  custom({
    id: 'glide-hardening', name: 'Glides harden at the end of syllables', family: 'diphthongs', drift: { strength: 1, glide: -1 },
    seen: 'Greek, Romansh',
    weight: (p) => 0.6 * reach(p, p.closing[W]!),
    instances: () => [{ rules: ['w > f / V_{T #}', 'w > v / V_C'], gloss: 'After a vowel w becomes v, and f before voiceless stops and at the end of a word.' }],
  }),
  custom({
    id: 'hiatus-diphthongs', name: 'Two vowels close up into a diphthong', family: 'diphthongs', drift: { glide: 1, closure: 1 },
    seen: 'Greek, Portuguese',
    weight: (p) => 1.8 * reach(p, p.followed(VOWELS, segs('i u'))),
    instances: (rng, p) => {
      const weak = p.accent && rng.chance(0.6);
      return [
        {
          rules: [`${weak ? '{i u}[-stress] > {j w}' : 'i u > j w'} / [+syllabic -high]_`],
          gloss: `${weak ? 'Unstressed i and u' : 'i and u'} after another vowel become j and w.`,
        },
      ];
    },
  }),
  custom({
    id: 'glide-formation', name: 'Vowels become glides before vowels', family: 'diphthongs', drift: { closure: 1 },
    seen: 'Late Latin, Ganda, Icelandic, Spanish',
    weight: (p) => 2 * reach(p, sum(p.hiatus, segs('i u e o iː uː'))),
    instances: (rng, p) => {
      const list = pairs(rng.chance(0.4) ? 'i j u w e j o w' : 'i j u w').filter(([a]) => p.hiatus[a]! > 0);
      if (list.length === 0) return [];
      return [{ rules: [`${rule(list)} / {# V}(C)?_V`], gloss: `Before another vowel ${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'becomes' : 'become'} ${listSounds([...new Set(list.map((x) => x[1]))])}.` }];
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Nasal vowels
// ---------------------------------------------------------------------------------------------------------------

const NASALITY: Schema[] = [
  custom({
    id: 'nasalisation', name: 'Vowel and nasal become a nasal vowel', family: 'nasality', drift: { nose: 1, closure: -1 },
    seen: 'French, Portuguese, Polish, Hindi, Mandarin dialects',
    weight: (p) => 1.5 * (p.nasal > 0.02 ? 1 : room(p)) * reach(p, sum(p.closing, NASALS)),
    instances: (rng, p) => {
      const options: [string, string, number][] = [
        ['_#', 'at the end of a word', 2],
        ['_{C #}', 'before a consonant and at the end of a word', 2],
        ['_{S #}', 'before a fricative and at the end of a word', 1.4],
        ['_{T S}', 'before a voiceless consonant', 0.8],
      ];
      const n = p.has(seg('ŋ')) && rng.chance(0.3) ? '{m n}' : 'N';
      return rng.sample(options, 3).map(([at, says]) => ({ rules: [`V${n} > V[+nasal] 0 / ${at}`], gloss: `${says.charAt(0).toUpperCase() + says.slice(1)} a nasal melts into the vowel before it, which becomes nasal.` }));
    },
  }),
  custom({
    id: 'nasality-loss', name: 'Nasal vowels become plain', family: 'nasality', drift: { nose: -1 },
    seen: 'Slavic, Occitan, Icelandic',
    weight: (p) => (p.nasal > 0 ? 1.3 * reach(p, sum(p.count, NASAL_VOWELS)) : 0),
    instances: (rng, p) => {
      const all = { rules: ['V[+nasal] > [-nasal]'], gloss: 'Nasal vowels lose their nasality.' };
      const weak = { rules: ['V[+nasal -stress] > [-nasal]'], gloss: 'Unstressed nasal vowels lose their nasality.' };
      const last = { rules: ['V[+nasal] > [-nasal] / _#'], gloss: 'At the end of a word nasal vowels lose their nasality.' };
      return p.accent && rng.chance(0.5) ? [weak, last, all] : rng.chance(0.4) ? [last, all] : [all, last];
    },
  }),
  custom({
    id: 'nasality-unpacked', name: 'Nasal vowels split into vowel and nasal', family: 'nasality', drift: { nose: -1, closure: 1 },
    seen: 'Polish, Hindi',
    weight: (p) => (p.nasal > 0 ? 0.8 * reach(p, p.followed(NASAL_VOWELS, segs('p t k b d g q ts tʃ dz dʒ'))) : 0),
    instances: () => [
      { rules: ['(V[+nasal])(P) > 1[-nasal]n 2', '(V[+nasal])([+affricate]) > 1[-nasal]n 2', 'n > [αplace] / _P[αplace]'], gloss: 'Before a stop the nasality of a vowel becomes a nasal consonant of its own.' },
    ],
  }),
  row({
    id: 'nasal-lowering', name: 'Nasal vowels open', family: 'nasality', share: 1.3,
    seen: 'French',
    drift: { height: -1 },
    maps: [['ĩ ẽ ũ õ', 2], ['ĩ ẽ ũ õ ẽ ɛ̃ õ ɔ̃', 1], ['ẽ ã', 1], ['õ ɔ̃ ẽ ɛ̃', 1], ['ẽ ɛ̃', 0.6]],
    where: [[EVERYWHERE, 1]],
  }),
  row({
    id: 'before-nasals', name: 'Vowels change before nasals', family: 'nasality', share: 1.1,
    seen: 'Germanic, Latin, English of the American South, Armenian',
    drift: { height: 1 },
    maps: [['e i o u', 2.4], ['e i', 1.4], ['a ə', 0.4], ['a e', 0.3], ['a o', 0.7], ['ɛ e ɔ o', 0.7]],
    where: [[BEFORE_NASAL, 1.4], [BEFORE_NASAL_CODA, 2]],
    partners: 'none',
  }),
  custom({
    id: 'nasal-spreading', name: 'Vowels after nasals become nasal', family: 'nasality', drift: { nose: 1 },
    seen: 'Guarani, Sundanese, Yoruba',
    weight: (p) => (p.nasal > 0.02 ? 0.5 : 0.25 * room(p)) * reach(p, p.followed(NASALS, VOWELS)),
    instances: (rng) => (rng.chance(0.5) ? [{ rules: ['V > V[+nasal] / N_#'], gloss: 'At the end of a word vowels become nasal after nasals.' }] : [{ rules: ['V[-high] > [+nasal] / N_'], gloss: 'Vowels other than i and u become nasal after nasals.' }]),
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Umlaut and harmony
// ---------------------------------------------------------------------------------------------------------------

const I_AHEAD: Where = {
  at: '_C0[+front +high]',
  says: 'when i or j follows in the next syllable',
  count: (p, v) => p.ahead([v], HIGH_FRONT) + 0.6 * p.followed([v], CONSONANTS) * (p.followed(CONSONANTS, [J]) / Math.max(1, p.sounds)),
};
const LOW_VOWELS = segs('a aː ɑ ɑː æ æː ɛ ɔ o oː');
const A_AHEAD: Where = { at: '_C0{a aː ɑ ɑː o oː ɔ}', says: 'when a or o follows in the next syllable', count: (p, v) => p.ahead([v], LOW_VOWELS) };
const U_AHEAD: Where = { at: '_C0{u uː w}', says: 'when u or w follows in the next syllable', count: (p, v) => p.ahead([v], segs('u uː')) };
const HIGH_AHEAD: Where = { at: '_C0V[+high]', says: 'when i or u follows in the next syllable', count: (p, v) => p.ahead([v], HIGH) };

const UMLAUT: Schema[] = [
  row({
    id: 'i-umlaut', name: 'Vowels move forward before i', family: 'umlaut', share: 1.8, rest: 2200,
    seen: 'Germanic, Korean, Chamorro, Rotuman',
    drift: { front: 1 },
    maps: [
      ['a e', 2],
      ['a ɛ', 0.8],
      ['a æ', 0.8],
      ['a e o ø u y', (p) => 0.6 * vowelRoom(p)],
      ['a æ o ø u y', (p) => 0.35 * vowelRoom(p)],
      ['a e o e u i', 0.8],
      ['ɔ œ o ø u y', (p) => 0.5 * vowelRoom(p)],
      ['e i', 0.4],
    ],
    where: [[I_AHEAD, 1]],
  }),
  row({
    id: 'a-umlaut', name: 'High vowels fall before a', family: 'umlaut', share: 1.2, rest: 2200,
    seen: 'Germanic, Romanian, Old Irish',
    drift: { height: -1 },
    maps: [['i e u o', 3], ['u o', 1.2], ['i e', 0.6]],
    where: [[A_AHEAD, 1]],
    partners: 'none',
  }),
  row({
    id: 'u-umlaut', name: 'Vowels take rounding from a following u', family: 'umlaut', share: 0.8, rest: 2200,
    seen: 'Old Norse, Old English',
    maps: [['a ɔ', 1.4], ['a o', 1.6], ['a ɔ e ø i y', (p) => 0.2 * vowelRoom(p)], ['i u', 0.4], ['i y e ø', (p) => 0.1 * vowelRoom(p)]],
    where: [[U_AHEAD, 1]],
    partners: 'none',
  }),
  row({
    id: 'metaphony', name: 'Mid vowels rise before high ones', family: 'umlaut', share: 1.2, rest: 2200,
    seen: 'Neapolitan, Asturian, Old Irish, Bantu',
    drift: { height: 1 },
    maps: [['e i o u', 2.4], ['ɛ e ɔ o', 1.6], ['ɛ e ɔ o e i o u', 0.6]],
    where: [[HIGH_AHEAD, 1.6], [I_AHEAD, 1], [U_AHEAD, 0.8]],
  }),
  custom({
    id: 'a-breaking', name: 'e breaks before a', family: 'umlaut', drift: { glide: 1 },
    seen: 'Old Norse, Romanian',
    weight: (p) => 0.6 * reach(p, p.ahead(segs('e ɛ'), LOW)),
    instances: (rng, p) => {
      const e = p.own(segs('e ɛ'))[0];
      if (e === undefined) return [];
      const x = ipaOf(e);
      const o = p.has(seg('o')) && rng.chance(0.4);
      return [{ rules: [o ? `${x} o > ja wa / _C0a ! G_` : `${x} > ja / _C0a ! G_`], gloss: `${o ? `${x} and o break into ja and wa` : `${x} breaks into ja`} when a follows in the next syllable.` }];
    },
  }),
  custom({
    id: 'front-harmony', name: 'Vowels agree in front and back', family: 'umlaut',
    seen: 'Turkic, Finnic, Hungarian, Mongolic',
    weight: (p) => (p.syllables[2]! + p.syllables[3]! + p.syllables[4]! > 0.5 * p.words ? 0.55 * vowelRoom(p) * reach(p, p.ahead(FRONT_VOWELS, segs('a o u')) * 0.8) : 0),
    instances: (rng, p) => {
      const a = p.has(seg('æ')) ? 'æ' : rng.pick(['æ', 'e']);
      const front = withPartners(p, pairs(`a ${a} o ø u y`));
      const some = withPartners(p, pairs(`a ${a}`));
      const back = withPartners(p, pairs(p.has(seg('ɯ')) || p.has(seg('ɨ')) ? `i ${p.has(seg('ɯ')) ? 'ɯ' : 'ɨ'} e a` : 'e a')).filter(([v]) => p.has(v));
      const forward = (list: Pair[]): string => rule(list, { ...EVERYWHERE, at: 'V[+front]C0_' }).replace(' > ', ' >> ');
      const g = 'the following vowels take after it';
      return [
        ...(front.length > 0 ? [{ rules: [forward(front)], gloss: `After a front vowel ${g} and move to the front.` }] : []),
        ...(some.length > 0 ? [{ rules: [forward(some)], gloss: `After a front vowel a becomes ${a}.` }] : []),
        ...(back.length > 0 ? [{ rules: [rule(back, { ...EVERYWHERE, at: '{a aː o oː u uː ɑ ɔ}C0_' }).replace(' > ', ' >> ')], gloss: `After a back vowel ${g} and move to the back.` }] : []),
      ];
    },
  }),
  custom({
    id: 'round-harmony', name: 'Vowels take rounding from the one before', family: 'umlaut',
    seen: 'Turkish, Kyrgyz, Hungarian, Yokuts',
    weight: (p) => 0.6 * reach(p, 0.7 * p.ahead(ROUND, segs('i ɯ ɨ ə'))),
    instances: (_, p) => {
      const rules: string[] = [];
      if (p.hasAny(segs('ɯ ɨ ə'))) rules.push(`${['ɯ', 'ɨ', 'ə'].filter((x) => p.has(seg(x))).join(' ')} >> u / {u uː o oː}C0_`);
      if (p.hasAny(segs('y ø'))) rules.push('i >> y / {y yː ø øː}C0_');
      if (rules.length === 0) rules.push('i >> u / {u uː o}C0_');
      return [{ rules, gloss: 'After a rounded vowel the high vowels of the following syllables are rounded too.' }];
    },
  }),
  custom({
    id: 'height-harmony', name: 'Vowels agree in height', family: 'umlaut', rest: 2200,
    seen: 'Bantu, Buchan Scots',
    weight: (p) => 0.8 * reach(p, 0.8 * (p.ahead(segs('e o ɛ ɔ eː oː'), segs('i u')) + 0.6 * p.ahead(segs('i u iː uː'), segs('e o')))),
    instances: (rng, p) => {
      if (!p.hasAny(segs('e')) || !p.hasAny(segs('o'))) return [];
      const down = { rules: ['i u >> e o / V[+mid]C0_'], gloss: 'After a mid vowel i and u become e and o.' };
      const up = { rules: ['e o >> i u / V[+high]C0_'], gloss: 'After i and u the vowels e and o become i and u.' };
      const near = { rules: ['i > e / eC0_', 'u > o / oC0_'], gloss: 'After e the vowel i becomes e, and after o the vowel u becomes o.' };
      return rng.shuffle([down, up, near]);
    },
  }),
  custom({
    id: 'echo', name: 'Vowels echo across the throat', family: 'umlaut', rest: 3000,
    seen: 'Mayan, Arabic, Salish, Tiberian Hebrew',
    weight: (p) => 0.6 * reach(p, 0.7 * sum(p.between, segs('h ʔ ħ ʕ ɦ'))),
    instances: (_, p) => {
      const throat = p.own(segs('h ʔ ħ ʕ ɦ')).map(ipaOf);
      return [{ rules: [`V[-long] > 1 / (V[-long]){${throat.join(' ')}}_`], gloss: `Across ${listSounds(p.own(segs('h ʔ ħ ʕ ɦ')))} a vowel becomes like the one before.` }];
    },
  }),
];

/** The vowel part of the catalogue. */
export const VOWEL_LAWS: readonly Schema[] = [...SHIFTS, ...REDUCTION, ...DIPHTHONGS, ...NASALITY, ...UMLAUT];
