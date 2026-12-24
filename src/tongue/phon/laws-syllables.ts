/**
 * Sound laws that work on the shape of words: sounds that grow alike or unlike, ends of words, clusters, vowels put in and
 * vowels lost, length won and lost. See schema.ts for how to read an entry.
 */
import type { Rng } from '../../kernel/index.ts';
import { has, seg, segs } from './features.ts';
import { enumerate, ipaOf, listSounds } from './ipa.ts';
import { CONSONANTS, FRICATIVES, FRONT_VOWELS, GLIDES, LIQUIDS, LONG, NASALS, OBSTRUENTS, RHOTICS, STOPS, VOICED, VOICELESS, VOWELS, sum, type Profile } from './profile.ts';
import {
  AFTER_CONSONANT,
  BETWEEN,
  CODA,
  FINAL,
  INITIAL,
  atLeast,
  beside,
  custom,
  exchange,
  pairs,
  reach,
  row,
  rule,
  shift,
  upper,
  type Draft,
  type Pair,
  type Schema,
  type Where,
} from './schema.ts';
import { LONG_BIT, SEGMENTS } from './segments.ts';

const has1 = (p: Profile, x: string): boolean => p.has(seg(x));
const lengthy = (p: Profile): boolean => p.long > 0.04;

/** The plain vowels of a language paired with themselves, short and long in every order that occurs. */
function likeVowels(p: Profile): [number, number][] {
  const out: [number, number][] = [];
  for (const v of VOWELS) {
    if ((v & LONG_BIT) !== 0 || (p.count[v] === 0 && p.count[v | LONG_BIT] === 0)) continue;
    for (const a of [v, v | LONG_BIT]) for (const b of [v, v | LONG_BIT]) if (p.adjacent(a, b) > 0) out.push([a, b]);
  }
  return out;
}

/** The vowel people put in when they need one: the least audible of those they have. */
const FILLERS = segs('ə ɨ ɯ e i u a o');
function filler(rng: Rng, p: Profile): string {
  const own = p.own(FILLERS);
  const all = p.vowels.reduce((n, v) => n + p.count[v]!, 0);
  const weights = own.map((v) => ({ ə: 6, ɨ: 4, ɯ: 4, e: 3, i: 3, u: 1.4, a: 1.6, o: 0.5 })[ipaOf(v) as 'a']! * (p.count[v]! > 0.03 * all ? 1 : 0.2));
  const k = rng.weighted(weights);
  return k < 0 ? 'a' : ipaOf(own[k]!);
}

/** Sum over pairs of neighbours that a test accepts. The list of pairs is made once. */
function meeting(test: (a: number, b: number) => boolean, as: readonly number[], bs: readonly number[]): (p: Profile) => number {
  const list: [number, number][] = [];
  for (const a of as) for (const b of bs) if (test(a, b)) list.push([a, b]);
  return (p) => {
    let n = 0;
    for (const [a, b] of list) if (p.count[a]! > 0 && p.count[b]! > 0) n += p.adjacent(a, b);
    return n;
  };
}
const placeOf = (c: number): string => (SEGMENTS[c] as { place: string }).place;
const HOME: Record<string, string> = { labiodental: 'bilabial', dental: 'alveolar', postalveolar: 'alveolar', uvular: 'velar', labiovelar: 'velar' };
const homeOf = (c: number): string => HOME[placeOf(c)] ?? placeOf(c);

// ---------------------------------------------------------------------------------------------------------------
// Growing alike
// ---------------------------------------------------------------------------------------------------------------

const strangeNasal = meeting((a, b) => homeOf(a) !== homeOf(b) && !has(b, 'guttural'), segs('m n ɲ ŋ ɳ'), OBSTRUENTS);
const strangeVoice = meeting((a, b) => has(a, 'voice') !== has(b, 'voice') && !has(b, 'guttural') && !has(a, 'guttural'), OBSTRUENTS, OBSTRUENTS);
const unlikeStops = meeting((a, b) => a !== b && homeOf(a) !== homeOf(b), STOPS, STOPS);
const stopNasal = meeting(() => true, segs('p t k b d g'), segs('m n ŋ ɲ'));

/** Pairs of sonorants (or s) and what they melt into. */
const MELTING: [from: string, to: string, weight: number][] = [
  ['l n', 'll', 3], ['n l', 'll', 3], ['r l', 'll', 2], ['l r', 'rr', 1], ['r n', 'nn', 1.4], ['n r', 'rr', 1.4], ['r s', 'ss', 1.6], ['l s', 'ss', 0.8], ['n s', 'ss', 1],
  ['s n', 'nn', 0.8], ['s m', 'mm', 0.8], ['m n', 'nn', 1.4], ['n m', 'mm', 1.4], ['d n', 'nn', 1], ['t n', 'nn', 0.8], ['d l', 'll', 1.6], ['t l', 'll', 1], ['l d', 'll', 1.6], ['l t', 'll', 0.5],
  ['r d', 'rr', 0.5], ['n w', 'nn', 0.8], ['l w', 'll', 0.8], ['r w', 'rr', 0.5], ['l j', 'll', 0.6], ['n j', 'nn', 0.6], ['r j', 'rr', 0.4],
];

const ASSIMILATION: Schema[] = [
  custom({
    id: 'nasal-place', name: 'Nasals take the place of the next consonant', family: 'assimilation',
    seen: 'Latin, Spanish, Japanese, Yoruba and many more',
    weight: (p) => 3.4 * reach(p, strangeNasal(p)),
    instances: (rng) => {
      const all = { rules: ['N > [αplace] / _O[αplace]'], gloss: 'A nasal is made in the same place as the stop or fricative after it.' };
      const stops = { rules: ['N > [αplace] / _P[αplace]'], gloss: 'A nasal is made in the same place as the stop after it.' };
      const n = { rules: ['n > [αplace] / _P[αplace]'], gloss: 'n is made in the same place as the stop after it.' };
      return rng.chance(0.7) ? [all, stops] : [stops, n, all];
    },
  }),
  custom({
    id: 'voice-agreement', name: 'Neighbours agree in voice', family: 'assimilation',
    seen: 'Russian, Latin, Hungarian, Dutch',
    weight: (p) => 2.4 * reach(p, strangeVoice(p)),
    instances: (rng) => {
      const back = { rules: ['O > [αvoice] / _O[αvoice]'], gloss: 'Stops and fricatives take their voice from the one after them.' };
      const forth = { rules: ['O > [αvoice] / O[αvoice]_'], gloss: 'Stops and fricatives take their voice from the one before them.' };
      const down = { rules: ['O > [-voice] / _[+obstruent -voice], [+obstruent -voice]_'], gloss: 'Stops and fricatives become voiceless beside voiceless ones.' };
      return rng.chance(0.6) ? [back, down] : rng.chance(0.5) ? [down, back] : [forth, back];
    },
  }),
  custom({
    id: 'stop-assimilation', name: 'Two stops become one long stop', family: 'assimilation', drift: { twins: 1 },
    seen: 'Italian, Pali, Hungarian, Buginese',
    weight: (p) => 1.6 * reach(p, unlikeStops(p)),
    instances: (rng, p) => {
      const all = { rules: ['PP > 2 2'], gloss: 'The first of two stops becomes like the second.' };
      const some = p.own(segs('p k b g')).filter((c) => p.followed([c], STOPS) > 0);
      const part = some.length > 0 ? { rules: [`({${some.map(ipaOf).join(' ')}})(P) > 2 2`], gloss: `${listSounds(some)} ${some.length === 1 ? 'becomes' : 'become'} like a stop that follows.` } : all;
      return rng.chance(0.7) ? [all, part] : [part, all];
    },
  }),
  custom({
    id: 'sonorant-assimilation', name: 'Sonorants grow alike', family: 'assimilation', drift: { twins: 1 },
    seen: 'Latin, Old Norse, Finnish, Arabic',
    weight: (p) => {
      let n = 0;
      for (const [from] of MELTING) n += p.adjacent(seg(from.split(' ')[0]!), seg(from.split(' ')[1]!));
      return 2 * reach(p, 0.5 * n);
    },
    instances: (rng, p) => {
      const own = MELTING.filter(([from]) => p.adjacent(seg(from.split(' ')[0]!), seg(from.split(' ')[1]!)) > 0);
      const out: Draft[] = [];
      for (let k = 0; k < 3 && own.length > 0; k++) {
        const chosen = new Map<string, string>();
        const n = rng.between(1, 3);
        for (let i = 0; i < n; i++) {
          const x = rng.pickWeighted(own, ([from, , w]) => w * p.adjacent(seg(from.split(' ')[0]!), seg(from.split(' ')[1]!)))!;
          chosen.set(x[0].replace(' ', ''), `${x[1][0]}ː`);
        }
        out.push(exchange([...chosen]));
      }
      return out;
    },
  }),
  custom({
    id: 'nd-to-nn', name: 'Voiced stops vanish into the nasal before them', family: 'assimilation', drift: { strength: -1 },
    seen: 'English (lamb), Catalan, Old Norse, Oscan, Hindi',
    weight: (p) => 1.6 * reach(p, p.followed(segs('m'), segs('b')) + p.followed(segs('n'), segs('d')) + p.followed(segs('ŋ'), segs('g'))),
    instances: (rng, p) => {
      const own = (['mb', 'nd', 'ŋɡ'] as const).filter((x) => p.adjacent(seg(x[0]!), seg(x[1]!)) > 0);
      if (own.length === 0) return [];
      const some = rng.chance(0.55) ? own : [rng.pick(own)];
      const long = rng.chance(0.5) ? 'ː' : '';
      const all = exchange(some.map((x) => [x, x[0]! + long]));
      const last = exchange(some.map((x) => [x, x[0]!]), FINAL);
      return rng.chance(0.6) ? [all, last] : [last, all];
    },
  }),
  custom({
    id: 'nt-to-nn', name: 'Voiceless stops vanish into the nasal before them', family: 'assimilation', drift: { strength: -1 },
    seen: 'Indonesian prefixes, Bugis, American English (winter)',
    weight: (p) => 0.4 * reach(p, p.followed(segs('m'), segs('p')) + p.followed(segs('n'), segs('t')) + p.followed(segs('ŋ'), segs('k'))),
    instances: (rng, p) => {
      const own = (['mp', 'nt', 'ŋk'] as const).filter((x) => p.adjacent(seg(x[0]!), seg(x[1]!)) > 0);
      if (own.length === 0) return [];
      const long = rng.chance(0.5) ? 'ː' : '';
      return [{ rules: [`${own.join(' ')} > ${own.map((x) => x[0]! + long).join(' ')} / _V`], gloss: `Before vowels ${enumerate(own)} ${own.length === 1 ? 'loses its' : 'lose their'} stop.` }];
    },
  }),
  custom({
    id: 'stop-to-nasal', name: 'Stops become nasal before nasals', family: 'assimilation', drift: { nose: 1 },
    seen: 'Latin, Korean, Swedish',
    weight: (p) => 1.2 * reach(p, stopNasal(p)),
    instances: (rng, p) => {
      const list = pairs('p m b m t n d n k ŋ g ŋ').filter(([a]) => p.followed([a], NASALS) > 0);
      const voiced = list.filter(([a]) => has(a, 'voice'));
      const where = beside('_N', 'before nasals', [], NASALS);
      return voiced.length > 0 && rng.chance(0.3) ? [shift(voiced, where), shift(list, where)] : [shift(list, where)];
    },
  }),
  custom({
    id: 'hushing-harmony', name: 'Hissing sounds agree', family: 'assimilation', drift: { palate: 1 },
    seen: 'Navajo, Chumash, Amharic neighbours, Kinyarwanda',
    weight: (p) => (p.hasAny(segs('s ts')) && p.hasAny(segs('ʃ tʃ')) ? 0.7 * reach(p, (p.count[seg('s')]! * sum(p.count, segs('ʃ tʃ'))) / Math.max(1, p.words) / 2) : 0),
    instances: (rng, p) => {
      const list = pairs('s ʃ ts tʃ z ʒ dz dʒ').filter(([a]) => p.has(a));
      const hush = p.own(segs('ʃ tʃ ʒ dʒ')).map(ipaOf).join(' ');
      const back = { rules: [`${rule(list)} / _..{${hush}}`], gloss: `${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'becomes' : 'become'} ${listSounds(list.map((x) => x[1]))} when a hushing sound follows later in the word.` };
      const forth = { rules: [`${rule(list)} / {${hush}}.._`], gloss: `${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'becomes' : 'become'} ${listSounds(list.map((x) => x[1]))} when a hushing sound stands earlier in the word.` };
      return rng.chance(0.7) ? [back, forth] : [forth, back];
    },
  }),
  custom({
    id: 'labiovelar-harmony', name: 'p takes after a following kʷ', family: 'assimilation',
    seen: 'Latin (quinque), Celtic',
    weight: (p) => (has1(p, 'p') && has1(p, 'kʷ') ? 0.5 * reach(p, (p.count[seg('p')]! * p.count[seg('kʷ')]!) / Math.max(1, p.words)) : 0),
    instances: () => [{ rules: ['p > kʷ / _..kʷ'], gloss: 'p becomes kʷ when another kʷ follows later in the word.' }],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Growing unlike
// ---------------------------------------------------------------------------------------------------------------

/** Expected number of words in which one of `a` is followed, at some distance, by one of `b`. */
const twice = (p: Profile, a: readonly number[], b: readonly number[]): number => (0.45 * sum(p.count, a) * sum(p.count, b)) / Math.max(1, p.words);

const DISSIMILATION: Schema[] = [
  custom({
    id: 'grassmann', name: 'Of two aspirates the first loses its breath', family: 'dissimilation', drift: { strength: -1 },
    seen: 'Greek, Sanskrit, Salish of the coast',
    weight: (p) => (atLeast(p, segs('pʰ tʰ kʰ bʱ dʱ gʱ tsʰ tʃʰ kʷʰ gʷʱ'), 2) ? 2 * reach(p, twice(p, segs('pʰ tʰ kʰ bʱ dʱ gʱ tsʰ tʃʰ'), segs('pʰ tʰ kʰ bʱ dʱ gʱ tsʰ tʃʰ'))) : 0),
    instances: (_, p) => {
      const list = pairs('pʰ p tʰ t kʰ k kʷʰ kʷ tsʰ ts tʃʰ tʃ bʱ b dʱ d gʱ g gʷʱ gʷ').filter(([a]) => p.has(a));
      return [{ rules: [`${rule(list)} / _..[+aspirated]`], gloss: `${listSounds(list.map((x) => x[0]))} lose their breath when another aspirate follows in the word.` }];
    },
  }),
  custom({
    id: 'ejective-dissimilation', name: 'Of two ejectives one becomes plain', family: 'dissimilation', drift: { throat: -1 },
    seen: 'Akkadian (Geers), Salish, Quechua',
    weight: (p) => (atLeast(p, segs('pʼ tʼ kʼ qʼ tsʼ tʃʼ'), 2) ? 1.6 * reach(p, twice(p, segs('pʼ tʼ kʼ qʼ tsʼ tʃʼ'), segs('pʼ tʼ kʼ qʼ tsʼ tʃʼ'))) : 0),
    instances: (rng, p) => {
      const list = pairs('pʼ p tʼ t kʼ k qʼ q kʷʼ kʷ tsʼ ts tʃʼ tʃ tɬʼ tɬ').filter(([a]) => p.has(a));
      const first = rng.chance(0.5);
      return [{ rules: [`${rule(list)} / ${first ? '_..[+ejective]' : '[+ejective].._'}`], gloss: `Of two ejectives in a word the ${first ? 'first' : 'second'} becomes plain.` }];
    },
  }),
  custom({
    id: 'liquid-dissimilation', name: 'Of two like liquids one changes', family: 'dissimilation',
    seen: 'Latin, Spanish, Georgian, Sundanese',
    weight: (p) => (p.hasAny(segs('l')) && p.hasAny(RHOTICS) ? 1.3 * reach(p, twice(p, RHOTICS, RHOTICS) + twice(p, segs('l'), segs('l'))) : 0),
    instances: (rng, p) => {
      const r = p.own(segs('r ɾ ʀ ɹ ʁ'))[0];
      if (r === undefined) return [];
      const x = ipaOf(r);
      const draft = (from: string, to: string, before: boolean): Draft => ({ rules: [`${from} > ${to} / ${before ? `_..${from}` : `${from}.._`}`], gloss: `${from} becomes ${to} when another ${from} ${before ? 'follows' : 'came before'} in the word.` });
      return rng.sample([draft(x, 'l', true), draft(x, 'l', false), draft('l', x, true), draft('l', x, false), draft('l', 'n', true)], 4);
    },
  }),
  custom({
    id: 'dahl', name: 'Of two voiceless stops the first becomes voiced', family: 'dissimilation', drift: { voice: 1 },
    seen: 'Kikuyu, Kinyarwanda, Sukuma',
    weight: (p) => (p.hasAny(segs('b d g')) ? 0.45 * reach(p, twice(p, segs('p t k'), segs('p t k')) * 0.6) : 0),
    instances: (rng, p) => {
      const list = pairs('p b t d k g').filter(([a]) => p.first[a]! > 0);
      const only = list.filter(([a]) => a === seg('k'));
      const where: Where = { ...INITIAL, at: '#_VT', says: 'at the beginning of a word, before a syllable with a voiceless stop,' };
      return rng.chance(0.4) && only.length > 0 ? [shift(only, where), shift(list, where)] : [shift(list, where)];
    },
  }),
  custom({
    id: 'labial-dissimilation', name: 'm becomes n in words with another lip sound', family: 'dissimilation',
    seen: 'Akkadian (Barth), Berber, Cantonese',
    weight: (p) => (has1(p, 'm') && has1(p, 'n') ? 0.45 * reach(p, twice(p, segs('m'), segs('p b m f'))) : 0),
    instances: (rng) =>
      rng.chance(0.6)
        ? [{ rules: ['m > n / _..[+labial]'], gloss: 'm becomes n when another lip sound follows in the word.' }]
        : [{ rules: ['m > n / [+labial].._'], gloss: 'm becomes n when another lip sound came before in the word.' }],
  }),
  custom({
    id: 'nasal-pairs', name: 'Of two nasals side by side one changes', family: 'dissimilation',
    seen: 'Spanish (hombre), Basque, Old Irish',
    weight: (p) => 0.9 * reach(p, p.followed(segs('m n'), segs('m n'))),
    instances: (rng, p) => {
      const r = p.own(segs('r ɾ'))[0];
      const l = has1(p, 'l') ? 'l' : r !== undefined ? ipaOf(r) : 'l';
      const out: Draft[] = [];
      if (p.adjacent(seg('m'), seg('n')) > 0 && r !== undefined) out.push({ rules: [`n > ${ipaOf(r)} / m_`], gloss: `After m the sound n becomes ${ipaOf(r)}.` });
      if (p.adjacent(seg('n'), seg('m')) > 0) out.push({ rules: [`n > ${l} / _m`], gloss: `Before m the sound n becomes ${l}.` });
      return rng.shuffle(out);
    },
  }),
  custom({
    id: 'long-stop-splitting', name: 'Long stops become nasal and stop', family: 'dissimilation', drift: { twins: -1, nose: 1 },
    seen: 'Akkadian, Aramaic, Sardinian loans',
    weight: (p) => 0.5 * reach(p, segs('b d g').reduce((n, c) => n + p.adjacent(c, c), 0)),
    instances: (_, p) => {
      const list = (['b', 'd', 'ɡ'] as const).filter((x) => p.adjacent(seg(x), seg(x)) > 0);
      if (list.length === 0) return [];
      const nasal = { b: 'm', d: 'n', ɡ: 'ŋ' };
      return [exchange(list.map((x) => [`${x}ː`, nasal[x] + x]))];
    },
  }),
  custom({
    id: 'haplology', name: 'One of two like syllables is lost', family: 'dissimilation', drift: { length: -1 },
    seen: 'Latin (nutrix), Greek, English (Engla land)',
    weight: (p) => (p.length > 4.4 ? 0.35 : 0),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['(C)(V) > 0 / _12'], gloss: 'Where the same syllable is said twice, one of the two is lost.' },
        { rules: ['(V)(C) > 0 / C_12'], gloss: 'Where the same rhyme is said twice, one of the two is lost.' },
      ]),
  }),
  custom({
    id: 'like-consonant-syncope', name: 'Vowels between like consonants are lost', family: 'dissimilation', drift: { closure: 1, twins: 1 },
    seen: 'Afar, Arabic, Yapese',
    weight: (p) => (p.length > 4 ? 0.7 : 0),
    instances: (_, p) => [
      p.accent
        ? { rules: ['V[-stress -long] > 0 / V(C)_1V'], gloss: 'An unstressed short vowel between two like consonants is lost.' }
        : { rules: ['V[-long] > 0 / V(C)_1V'], gloss: 'A short vowel between two like consonants is lost.' },
    ],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Ends of words and syllables
// ---------------------------------------------------------------------------------------------------------------

const FINALS: Schema[] = [
  row({
    id: 'final-devoicing', name: 'Final devoicing', family: 'final consonants', share: 3,
    seen: 'German, Russian, Turkish, Catalan, Wolof',
    drift: { voice: -1 },
    maps: [['b p d t ɖ ʈ ɟ c g k ɢ q gʷ kʷ bʱ p dʱ t gʱ k dz ts dʒ tʃ dʑ tɕ z s v f ʒ ʃ ð θ β ɸ ɣ x ʁ χ ʐ ʂ ʑ ɕ ɗ t ɓ p', 1]],
    where: [[FINAL, 3], [CODA, 2]],
    parts: [['', 4], ['b d g ɖ ɟ ɢ gʷ bʱ dʱ gʱ ɗ ɓ', 1], ['z v ʒ ð β ɣ ʁ ʐ ʑ', 0.6]],
  }),
  row({
    id: 'final-stop-loss', name: 'Loss of final stops', family: 'final consonants', share: 1.6,
    seen: 'French, Greek, Slavic, Polynesian, Mandarin',
    drift: { closure: -1, strength: -1 },
    maps: [['p 0 t 0 k 0 q 0 kʷ 0 c 0 ʈ 0 b 0 d 0 g 0', 2], ['t 0 d 0', 1.6], ['k 0 g 0 q 0', 1], ['p 0 b 0', 0.6], ['b 0 d 0 g 0 ɖ 0', 1]],
    where: [[FINAL, 3], [CODA, 0.7]],
  }),
  row({
    id: 'final-stop-merger', name: 'Final stops fall together', family: 'final consonants', share: 0.7,
    seen: 'Burmese, Min, Vietnamese of the south',
    maps: [['t k p k', 1], ['p t', 0.8], ['t k', 1], ['p k', 0.8], ['k t', 0.6], ['k q', 0]],
    where: [[FINAL, 2], [CODA, 1]],
    when: (p) => (sum(p.last, segs('p t k')) > 0.1 * p.words ? 1 : 0),
  }),
  row({
    id: 'final-nasal-merger', name: 'Final nasals fall together', family: 'final consonants', share: 1.3,
    seen: 'Greek, Germanic, Finnish, Mandarin, Caribbean Spanish',
    maps: [['m n', 3], ['m n ŋ n ɲ n', 1.4], ['n ŋ', 0.8], ['m ŋ n ŋ ɲ ŋ', 0.6], ['ɲ n', 0.8], ['ŋ n', 0.8]],
    where: [[FINAL, 3], [CODA, 0.6]],
  }),
  row({
    id: 'final-nasal-loss', name: 'Loss of final nasals', family: 'final consonants', share: 1.2,
    seen: 'Latin, Dutch, Catalan, Old Norse',
    drift: { closure: -1 },
    maps: [['n 0', 2], ['m 0', 1.4], ['m 0 n 0 ŋ 0 ɲ 0', 1.4], ['ŋ 0', 0.5]],
    where: [[FINAL, 1]],
  }),
  row({
    id: 'final-s-loss', name: 'Loss of final fricatives', family: 'final consonants', share: 1.5,
    seen: 'French, Italian, Slavic, Andalusian',
    drift: { closure: -1, strength: -1 },
    maps: [['s 0 z 0', 3], ['s 0 z 0 ʃ 0', 1], ['s 0 f 0 x 0 θ 0 ʃ 0 ɸ 0', 0.6]],
    where: [[FINAL, 3], [{ ...CODA, at: 'V_{C #}', says: 'at the end of a syllable' }, 0.7]],
  }),
  row({
    id: 'final-liquid-loss', name: 'Loss of final liquids', family: 'final consonants', share: 1,
    seen: 'English, Catalan, Khmer, Ainu dialects',
    drift: { closure: -1 },
    maps: [['r 0 ɾ 0 ɹ 0 ɽ 0', 3], ['l 0 r 0 ɾ 0', 1], ['l 0', 0.4], ['ɹ 0', 2]],
    where: [[FINAL, 2], [CODA, 1.2]],
  }),
  row({
    id: 'final-breath', name: 'Final fricatives turn into breath', family: 'final consonants', share: 1.2,
    seen: 'Spanish dialects, Slave, Finnish, Toba Batak',
    drift: { strength: -1, throat: 1 },
    maps: [['s h ʃ h', 2], ['f h x h s h θ h ʃ h ɸ h χ h', 1], ['x h f h χ h ɸ h', 1.4]],
    where: [[FINAL, 2], [CODA, 1.4]],
  }),
  row({
    id: 'final-throat-loss', name: 'Loss of final h and glottal stop', family: 'final consonants', share: 1.8,
    seen: 'Greek, spoken Arabic, Cham, Sanskrit to Prakrit',
    drift: { closure: -1, throat: -1 },
    maps: [['h 0 ʔ 0', 2], ['h 0', 1.4], ['ʔ 0', 1.4]],
    where: [[FINAL, 2], [CODA, 2]],
  }),
  custom({
    id: 'final-cluster', name: 'Final clusters lose a consonant', family: 'final consonants', drift: { closure: -1 },
    seen: 'English, French, Akan loans, Old Norse',
    weight: (p) => 2 * reach(p, p.endClusters),
    instances: (rng) => {
      const last = { rules: ['C > 0 / C_#'], gloss: 'The last of two final consonants is lost.' };
      const stop = { rules: ['O > 0 / O_#'], gloss: 'At the end of a word a stop or fricative is lost after another.' };
      const first = { rules: ['O > 0 / V_O#'], gloss: 'The first of two final stops or fricatives is lost.' };
      const liquid = { rules: ['L > 0 / V_C#'], gloss: 'Liquids are lost before a final consonant.' };
      return [rng.chance(0.6) ? last : stop, ...rng.shuffle([first, liquid, stop])].slice(0, 3);
    },
  }),
  custom({
    id: 'open-syllables', name: 'Law of open syllables', family: 'final consonants', drift: { closure: -1 }, most: 0.7,
    seen: 'Slavic, Oceanic, Buli',
    weight: (p) => (p.closing.reduce((a, b) => a + b, 0) > 0 && p.length > 4 ? 0.6 * reach(p, sum(p.closing, OBSTRUENTS)) : 0),
    instances: (rng) => {
      const stops = { rules: ['P > 0 / V_.'], gloss: 'Stops at the end of a syllable are lost.' };
      const obstruents = { rules: ['O > 0 / V_.'], gloss: 'Stops and fricatives at the end of a syllable are lost.' };
      const medial = { rules: ['O > 0 / V_.C'], gloss: 'Stops and fricatives at the end of an inner syllable are lost.' };
      return rng.shuffle([stops, obstruents, medial]);
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Clusters
// ---------------------------------------------------------------------------------------------------------------

/** Stops that slip in between two sounds: mr > mbr. */
const EXCRESCENT = 'mr mbr ml mbl nr ndr nl ndl ms mps ns nts ŋs ŋks mt mpt lr ldr ls lts sr str zr zdr mn mpn sl stl mʃ mpʃ nʃ ntʃ mɾ mbɾ nɾ ndɾ sɾ stɾ';
const TURNED = 'tl lt dl ld dn nd tn nt tm mt dm md bl lb pl lp gl lg kl lk pn np kn nk gn ng tr rt dr rd pr rp br rb kr rk gr rg sr rs sl ls sm ms sn ns';

function pairList(text: string): [string, string][] {
  const w = text.split(' ');
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < w.length; i += 2) out.push([w[i]!.replace('g', 'ɡ'), w[i + 1]!.replace('g', 'ɡ')]);
  return out;
}
const EXCRESCENTS = pairList(EXCRESCENT);
const TURNS = pairList(TURNED);
const meets = (p: Profile, x: string): number => p.adjacent(seg(x[0]!), seg(x[1]!));

const CLUSTERS: Schema[] = [
  custom({
    id: 'initial-s-loss', name: 'Initial s is lost before consonants', family: 'clusters', drift: { closure: -1 },
    seen: 'Prakrit, Finnic in Germanic loans',
    weight: (p) => 1.1 * reach(p, p.starting(segs('s ʃ'), CONSONANTS)),
    instances: (rng) => {
      const all = { rules: ['s ʃ > 0 / #_C'], gloss: 'At the beginning of a word s is lost before a consonant.' };
      const stops = { rules: ['s ʃ > 0 / #_P'], gloss: 'At the beginning of a word s is lost before a stop.' };
      return rng.chance(0.6) ? [all, stops] : [stops, all];
    },
  }),
  custom({
    id: 'initial-stop-loss', name: 'Initial stops are lost before nasals', family: 'clusters', drift: { closure: -1 },
    seen: 'English (knee, gnat), French, Greek (pn)',
    weight: (p) => 1.3 * reach(p, p.starting(STOPS, NASALS) + p.starting(STOPS, OBSTRUENTS)),
    instances: (rng, p) => {
      const own = p.own(STOPS).filter((c) => p.starting([c], NASALS) > 0);
      const list: Draft[] = [{ rules: ['P > 0 / #_{N O}'], gloss: 'At the beginning of a word stops are lost before nasals, stops and fricatives.' }];
      if (own.length > 0) list.push({ rules: [`${own.map(ipaOf).join(' ')} > 0 / #_N`], gloss: `At the beginning of a word ${listSounds(own)} ${own.length === 1 ? 'is' : 'are'} lost before nasals.` });
      return rng.shuffle(list);
    },
  }),
  custom({
    id: 'liquid-loss-in-onsets', name: 'Liquids are lost after stops', family: 'clusters', drift: { closure: -1 },
    seen: 'Pali, Thai, Khmer dialects, Fijian loans',
    weight: (p) => 1 * reach(p, p.followed(STOPS.concat(FRICATIVES), LIQUIDS)),
    instances: (rng, p) => {
      const r = p.own(RHOTICS).map(ipaOf).join(' ');
      const first = { rules: ['L > 0 / #O_'], gloss: 'At the beginning of a word liquids are lost after another consonant.' };
      const all = { rules: ['L > 0 / O_V'], gloss: 'Liquids are lost between a consonant and a vowel.' };
      const only = r ? { rules: [`${r} > 0 / O_`], gloss: `${r.split(' ').join(' and ')} is lost after stops and fricatives.` } : first;
      return rng.shuffle([first, all, only]);
    },
  }),
  custom({
    id: 'middle-loss', name: 'The middle one of three consonants is lost', family: 'clusters', drift: { closure: -1 },
    seen: 'Latin, English (Christmas), Dutch, Persian',
    weight: (p) => 2.6 * reach(p, 1.4 * p.triples),
    instances: (rng) => {
      const mild = { rules: ['O > 0 / C_C ! _L, _G'], gloss: 'The middle one of three consonants is lost, unless a liquid or glide follows.' };
      const hard = { rules: ['C > 0 / C_C'], gloss: 'The middle one of three consonants is lost.' };
      const first = { rules: ['O > 0 / _CC'], gloss: 'The first of three consonants is lost if it is a stop or fricative.' };
      return rng.chance(0.65) ? [mild, hard, first] : [first, mild, hard];
    },
  }),
  custom({
    id: 'tl-to-kl', name: 'tl becomes kl', family: 'clusters',
    seen: 'Late Latin, Lithuanian, English dialects',
    weight: (p) => 1.2 * reach(p, p.adjacent(seg('t'), seg('l')) + p.adjacent(seg('d'), seg('l'))),
    instances: (_, p) => {
      const list = pairs('t k d g').filter(([a]) => p.adjacent(a, seg('l')) > 0);
      return list.length === 0 ? [] : [shift(list, beside('_l', 'before l', [], segs('l')))];
    },
  }),
  custom({
    id: 'excrescence', name: 'A stop slips in between two sounds', family: 'epenthesis', drift: { strength: 1, closure: 1 },
    seen: 'Greek (andros), French (chambre), English (thunder), Spanish',
    weight: (p) => 1.7 * reach(p, 0.6 * EXCRESCENTS.reduce((n, x) => n + meets(p, x[0]), 0)),
    instances: (rng, p) => {
      const own = EXCRESCENTS.filter((x) => meets(p, x[0]) > 0);
      if (own.length === 0) return [];
      const nasal = own.filter((x) => 'mnŋ'.includes(x[0][0]!));
      const liquid = own.filter((x) => 'rlɾ'.includes(x[0][1]!));
      const write = (list: [string, string][]): Draft => ({ rules: [`${list.map((x) => x[0]).join(' ')} > ${list.map((x) => x[1]).join(' ')}`], gloss: `A stop slips in: ${list.map((x) => `${x[0]} becomes ${x[1]}`).join(', ')}.` });
      return rng.shuffle([nasal, liquid, own].filter((l) => l.length > 0)).map(write);
    },
  }),
  custom({
    id: 'stop-before-s', name: 'Stops are lost before s', family: 'clusters', drift: { closure: -1 },
    seen: 'Italian, Lithuanian, Slavic, Ukrainian',
    weight: (p) => 1.4 * reach(p, p.followed(STOPS, segs('s ʃ z'))),
    instances: (rng, p) => {
      const drop = { rules: ['P > 0 / _{s ʃ z}'], gloss: 'Stops are lost before s.' };
      const twin = { rules: ['Ps > sː'], gloss: 'A stop and a following s become a long s.' };
      const list = ['k', 'p', 't'].filter((x) => p.adjacent(seg(x), seg('s')) > 0);
      const to: Record<string, string> = { k: rng.pick(['ʃ', 'tʃ', 'x']), p: 'f', t: 'ts' };
      const melt = list.length > 0 ? exchange(list.map((x) => [`${x}s`, to[x]!])) : drop;
      return rng.shuffle([drop, twin, melt]);
    },
  }),
  custom({
    id: 'liquid-metathesis', name: 'Liquids change places with the vowel', family: 'clusters',
    seen: 'Slavic, Breton, English (horse, bird), Romansh',
    weight: (p) => 1.2 * reach(p, 0.6 * sum(p.beforeC, LIQUIDS) + 0.2 * p.followed(OBSTRUENTS, LIQUIDS)),
    instances: (rng, p) => {
      const r = p.own(RHOTICS)[0];
      const only = r !== undefined && rng.chance(0.4) ? ipaOf(r) : 'L';
      const says = only === 'L' ? 'Liquids' : only;
      return rng.shuffle([
        { rules: [`(V)(${only}) > 2 1 / #(C)?_C`], gloss: `${says} before a consonant ${only === 'L' ? 'change' : 'changes'} places with the vowel in the first syllable.` },
        { rules: [`(V)(${only}) > 2 1 / {# O}_C`], gloss: `${says} before a consonant ${only === 'L' ? 'change' : 'changes'} places with the vowel.` },
        { rules: [`(${only})(V[-long]) > 2 1 / O_O`], gloss: `${says} after a consonant ${only === 'L' ? 'change' : 'changes'} places with a short vowel when another consonant follows.` },
      ]);
    },
  }),
  custom({
    id: 'contact-metathesis', name: 'Stops and sonorants change places', family: 'clusters',
    seen: 'Spanish (tilde), Greek dialects, Sidamo, Latin (fundus)',
    weight: (p) => 1.1 * reach(p, 0.6 * TURNS.reduce((n, x) => n + meets(p, x[0]), 0)),
    instances: (rng, p) => {
      const own = TURNS.filter((x) => meets(p, x[0]) > 0);
      if (own.length === 0) return [];
      const dental = own.filter((x) => 'td'.includes(x[0][0]!));
      const nasal = own.filter((x) => 'mn'.includes(x[0][1]!));
      const all = { rules: ['(P)(R) > 2 1 / V_V ! _G'], gloss: 'Between vowels a stop changes places with a following nasal or liquid.' };
      return rng.shuffle([...[dental, nasal].filter((list) => list.length > 0).map((list) => exchange(list, BETWEEN)), all]);
    },
  }),
  custom({
    id: 'sibilant-metathesis', name: 's and stop change places', family: 'clusters',
    seen: 'English (ask), Lithuanian, Hebrew, Faroese',
    weight: (p) => 0.8 * reach(p, p.followed(segs('s ʃ'), segs('p k t')) + p.followed(segs('p k t'), segs('s ʃ'))),
    instances: (rng, p) => {
      const forth = p.followed(segs('s ʃ'), segs('p k')) > 0 ? [{ rules: ['({s ʃ})({p k}) > 2 1 / V_'], gloss: 'After a vowel sp and sk become ps and ks.' }] : [];
      const back = p.followed(segs('p k t'), segs('s ʃ')) > 0 ? [{ rules: ['({p k t})({s ʃ}) > 2 1 / V_'], gloss: 'After a vowel ps, ks and ts become sp, sk and st.' }] : [];
      return rng.shuffle([...forth, ...back]);
    },
  }),
  custom({
    id: 'final-metathesis', name: 'The last consonant and vowel change places', family: 'clusters', rest: 4000, drift: { closure: 1 },
    seen: 'Rotuman, Leti, Kwara\u2019ae',
    weight: (p) => (p.endClusters < 0.05 * p.words ? 0.15 * reach(p, 0.8 * (sum(p.last, VOWELS) - p.hiatus.reduce((a, b) => a + b, 0))) : 0),
    instances: () => [
      { rules: ['(R)({i u}) > 2 1 / V_#'], gloss: 'Final i and u change places with a nasal or liquid before them.' },
      { rules: ['(C)({i u}) > 2 1 / V_#'], gloss: 'Final i and u change places with the consonant before them.' },
    ],
  }),
  custom({
    id: 'consonant-glide', name: 'Glides vanish into the consonant before them', family: 'clusters', drift: { twins: 1, closure: -1 },
    seen: 'Pali, West Germanic, Italian, Finnish of the east',
    weight: (p) => 1.3 * reach(p, sum(p.afterC, GLIDES)),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['Cj > C: / V_', 'j > 0 / C_'], gloss: 'j vanishes after a consonant; after a vowel the consonant becomes long.' },
        { rules: ['CG > C: / V_'], gloss: 'After a vowel, a consonant and a glide become a long consonant.' },
        { rules: ['C > C: / V[-long]_j'], gloss: 'After a short vowel consonants become long before j.' },
        { rules: ['G > 0 / C_'], gloss: 'Glides are lost after consonants.' },
      ]),
  }),
  row({
    id: 'initial-throat', name: 'Throat sounds are lost after consonants', family: 'clusters', share: 0.8,
    seen: 'Greek, Nahuatl dialects, English (Durham)',
    drift: { throat: -1 },
    maps: [['h 0 ʔ 0 ɦ 0', 1]],
    where: [[AFTER_CONSONANT, 1]],
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Sounds put in
// ---------------------------------------------------------------------------------------------------------------

const EPENTHESIS: Schema[] = [
  custom({
    id: 'prothesis', name: 'A vowel in front of clusters', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Spanish, Persian, Turkish, spoken Arabic',
    weight: (p) => 2 * reach(p, p.startClusters),
    instances: (rng, p) => {
      const v = filler(rng, p);
      const s = { rules: [`0 > ${v} / #_{s ʃ}C`], gloss: `Words that begin with s and a consonant get ${v} in front.` };
      const st = { rules: [`0 > ${v} / #_{s ʃ}P`], gloss: `Words that begin with s and a stop get ${v} in front.` };
      const all = { rules: [`0 > ${v} / #_CC`], gloss: `Words that begin with two consonants get ${v} in front.` };
      const other = { rules: [`0 > ${v} / #_C{O N}`], gloss: `Words that begin with two consonants, the second no liquid or glide, get ${v} in front.` };
      return p.followed(segs('s ʃ'), STOPS) > 0 && rng.chance(0.7) ? [st, s, other] : [other, all, s];
    },
  }),
  custom({
    id: 'prothesis-r', name: 'A vowel in front of r', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Greek, Armenian, Basque, Gascon',
    weight: (p) => (p.length < 5.5 ? 0.6 * reach(p, sum(p.first, RHOTICS)) : 0.2),
    instances: (rng, p) => {
      const r = p.own(RHOTICS).filter((x) => p.first[x]! > 0).map(ipaOf);
      if (r.length === 0) return [];
      const v = p.own(segs('a e i')).length > 0 ? ipaOf(rng.pick(p.own(segs('a e i')))) : 'a';
      return [{ rules: [`0 > ${v} / #_{${r.join(' ')}}`], gloss: `Words that begin with r get ${v} in front.` }];
    },
  }),
  custom({
    id: 'anaptyxis-start', name: 'A vowel breaks up initial clusters', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Persian, Punjabi, Hawaiian, Samoan loans',
    weight: (p) => 1.5 * reach(p, p.startClusters),
    instances: (rng, p) => {
      const v = filler(rng, p);
      return rng.shuffle([
        { rules: ['0 > 1 / #C_C(V)'], gloss: 'A copy of the next vowel breaks up two consonants at the beginning of a word.' },
        { rules: [`0 > ${v} / #C_C`], gloss: `${upper(v)} breaks up two consonants at the beginning of a word.` },
        { rules: [`0 > ${v} / #O_R`], gloss: `At the beginning of a word ${v} is put between a stop or fricative and a sonorant.` },
      ]);
    },
  }),
  custom({
    id: 'anaptyxis-end', name: 'A vowel breaks up final clusters', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Old English, Hebrew, Akkadian, Slavic, Dutch',
    weight: (p) => 2.4 * reach(p, p.endClusters + 0.5 * p.followed(OBSTRUENTS, LIQUIDS) * (sum(p.last, LIQUIDS) / Math.max(1, sum(p.count, LIQUIDS)))),
    instances: (rng, p) => {
      const v = filler(rng, p);
      const rising = { rules: [`0 > ${v} / O_{L N}#`], gloss: `At the end of a word ${v} is put before a liquid or nasal that follows a consonant.` };
      const all = { rules: [`0 > ${v} / C_C#`], gloss: `${upper(v)} breaks up two consonants at the end of a word.` };
      const liquid = { rules: [`0 > ${v} / L_{N K}#, L_[+labial]#`], gloss: `At the end of a word ${v} parts a liquid from a nasal, lip or velar sound.` };
      const echo = { rules: ['0 > 1 / (V)C_C#'], gloss: 'The vowel is echoed between two consonants at the end of a word.' };
      return [rising, ...rng.shuffle([all, liquid, echo])];
    },
  }),
  custom({
    id: 'svarabhakti', name: 'A vowel grows out of a liquid', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Irish, Old High German, Oscan, Slavic of the east',
    weight: (p) => 0.9 * reach(p, 0.7 * sum(p.beforeC, LIQUIDS)),
    instances: (rng, p) => {
      const v = filler(rng, p);
      return rng.shuffle([
        { rules: ['0 > 1 / (V)L_{K [+labial]}'], gloss: 'Between a liquid and a lip or velar sound the vowel before is echoed.' },
        { rules: [`0 > ${v} / L_{K [+labial]}`], gloss: `Between a liquid and a lip or velar sound ${v} is put in.` },
        { rules: ['0 > 1 / C(V)L_C'], gloss: 'Between a liquid and another consonant the vowel before is echoed.' },
      ]);
    },
  }),
  custom({
    id: 'anaptyxis-inside', name: 'A vowel breaks up heaps of consonants', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Arabic of Cairo, Turkish loans, Yokuts, Hindi',
    weight: (p) => 1.7 * reach(p, 1.4 * p.triples),
    instances: (rng, p) => {
      const v = filler(rng, p);
      return rng.shuffle([
        { rules: [`0 > ${v} / CC_C`], gloss: `Where three consonants meet, ${v} is put after the second.` },
        { rules: [`0 > ${v} / VC_CC`], gloss: `Where three consonants meet, ${v} is put after the first.` },
      ]);
    },
  }),
  custom({
    id: 'paragoge', name: 'A vowel after final consonants', family: 'epenthesis', drift: { closure: -1 },
    seen: 'Italian, Sardinian, Telugu, Japanese loans',
    weight: (p) => (p.length > 5.6 ? 0.15 : 1) * 1.2 * reach(p, sum(p.last, CONSONANTS)) * (sum(p.last, CONSONANTS) < 0.7 * p.words ? 1 : 0.3),
    instances: (rng, p) => {
      const v = rng.pick(p.own(segs('i e u a ə o')).map(ipaOf).slice(0, 4).concat('e'));
      return rng.shuffle([
        { rules: [`0 > ${v} / O_#`], gloss: `Words that end in a stop or fricative get ${v} at the end.` },
        { rules: ['0 > 1 / (V)C_#'], gloss: 'Words that end in a consonant get an echo of their last vowel.' },
        { rules: [`0 > ${v} / P_#`], gloss: `Words that end in a stop get ${v} at the end.` },
        { rules: [`0 > ${v} / CC_#`], gloss: `Words that end in two consonants get ${v} at the end.` },
      ]).slice(0, 3);
    },
  }),
  custom({
    id: 'hiatus-breaking', name: 'A glide parts two vowels', family: 'epenthesis', drift: { strength: 1 },
    seen: 'Slavic, Malay, Kannada, Finnish dialects',
    weight: (p) => 1.6 * reach(p, sum(p.hiatus, VOWELS)),
    instances: (rng, p) => {
      const glides = { rules: ['0 > j / [+syllabic +front]_V', '0 > w / [+syllabic +round]_V'], gloss: 'Between two vowels j is put in after front vowels and w after rounded ones.' };
      const before = { rules: ['0 > j / V_[+syllabic +front]', '0 > w / V_[+syllabic +round]'], gloss: 'Between two vowels j is put in before front vowels and w before rounded ones.' };
      const x = has1(p, 'ʔ') ? 'ʔ' : has1(p, 'h') ? 'h' : rng.pick(['j', 'w', 'ʔ', 'h']);
      const one = { rules: [`0 > ${x} / V_V`], gloss: `Two vowels in a row are parted by ${x}.` };
      return rng.chance(0.7) ? [glides, before, one] : [one, glides];
    },
  }),
  custom({
    id: 'initial-glides', name: 'A glide in front of initial vowels', family: 'epenthesis', drift: { strength: 1 },
    seen: 'Slavic, Belarusian, Venetic neighbours, Dravidian',
    weight: (p) => 1.2 * reach(p, sum(p.first, FRONT_VOWELS) + sum(p.first, segs('u o uː oː'))),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['0 > j / #_[+syllabic +front -round]', '0 > w / #_[+syllabic +round]'], gloss: 'Words that begin with a front vowel get j in front, those with a rounded vowel w.' },
        { rules: ['0 > j / #_[+syllabic +front -round]'], gloss: 'Words that begin with a front vowel get j in front.' },
        { rules: ['0 > w / #_[+syllabic +round]'], gloss: 'Words that begin with a rounded vowel get w in front.' },
      ]),
  }),
  custom({
    id: 'initial-onset', name: 'Words no longer begin with a vowel', family: 'epenthesis', drift: { throat: 1, strength: 1 },
    seen: 'German, Arabic, Cockney (h), Ilocano',
    weight: (p) => 0.8 * reach(p, sum(p.first, VOWELS)),
    instances: (rng, p) => {
      const x = has1(p, 'ʔ') ? 'ʔ' : has1(p, 'h') ? 'h' : rng.pick(['ʔ', 'ʔ', 'h', 'ŋ']);
      return [{ rules: [`0 > ${x} / #_V`], gloss: `Words that begin with a vowel get ${x} in front.` }];
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Vowels lost
// ---------------------------------------------------------------------------------------------------------------

/** Short vowels that may go, by how little they are heard. */
const FADING: [string, number][] = [
  ['ə 0', 4], ['ə 0 e 0 ɪ 0 ʊ 0', 2], ['i 0 u 0 ɪ 0 ʊ 0 ɨ 0 ɯ 0', 2.4], ['e 0 o 0 ə 0 ɛ 0 ɔ 0', 1], ['e 0 i 0 ə 0', 1], ['a 0 e 0 i 0 o 0 u 0 ə 0 ɛ 0 ɔ 0 æ 0 ɪ 0 ʊ 0 y 0 ø 0 ɯ 0 ɨ 0', 2.4], ['i 0', 0.6], ['u 0', 0.6],
  ['e 0 i 0 o 0 u 0 ə 0 ɪ 0 ʊ 0 y 0 ø 0', 1.4],
];
const weakLast = (p: Profile, v: number): number => (p.accent ? p.weakLast[v]! : p.last[v]!);
const weakInner = (p: Profile, v: number): number => p.weakInner[v]!;

/** Turn surroundings that need an unstressed vowel into ones for a language without accent. */
const free = (w: Where): Where => ({ ...w, accent: undefined, says: w.says.replace(', if unstressed,', ''), known: (p) => !p.accent });
const lossWhere = (w: Where, weight: number, unaccented: number): [Where, number | ((p: Profile) => number)][] => [
  [w, (p) => (p.accent ? weight : 0)],
  [free(w), (p) => (p.accent ? 0 : unaccented)],
];

const VOWEL_LOSS: Schema[] = [
  row({
    id: 'apocope', name: 'Loss of final vowels', family: 'vowel loss', share: 2.6,
    seen: 'English, French, Hindi, spoken Arabic, Estonian',
    drift: { closure: 1, length: -1 },
    maps: FADING,
    where: [
      ...lossWhere({ at: 'VC_#', says: 'at the end of a word after a single consonant, if unstressed,', accent: '-', count: (p, v) => 0.8 * weakLast(p, v) }, 3, 1),
      ...lossWhere({ at: 'VC_#, VRC_#', says: 'at the end of a word, if unstressed,', accent: '-', count: (p, v) => weakLast(p, v) }, 1.4, 0.4),
      ...lossWhere({ at: 'V:C_#, VCC_#', says: 'at the end of a word after a heavy syllable, if unstressed,', accent: '-', count: (p, v) => 0.4 * weakLast(p, v) }, 1, 0.3),
      ...lossWhere({ at: 'VR_#', says: 'at the end of a word after a sonorant, if unstressed,', accent: '-', count: (p, v) => 0.4 * weakLast(p, v) }, 1, 0.4),
    ],
    partners: 'none',
  }),
  row({
    id: 'syncope', name: 'Loss of inner vowels', family: 'vowel loss', share: 2.4,
    seen: 'Late Latin, Old Irish, Hindi, Arabic of Damascus, English',
    drift: { closure: 1, length: -1 },
    maps: FADING,
    where: [
      ...lossWhere({ at: 'VC_CV', says: 'between single consonants, if unstressed,', accent: '-', count: weakInner }, 3, 0.8),
      ...lossWhere({ at: 'V[+stress]C_CV', says: 'just after the stressed syllable', accent: '-', count: (p, v) => 0.6 * weakInner(p, v) }, 2, 0),
      ...lossWhere({ at: 'VO_RV, VR_OV', says: 'between a sonorant and another consonant, if unstressed,', accent: '-', count: (p, v) => 0.6 * weakInner(p, v) }, 1.4, 0.4),
    ],
    partners: 'none',
    when: (p) => (p.length > 3.6 ? 1 : 0.3),
  }),
  row({
    id: 'pretonic-loss', name: 'Loss of vowels before the accent', family: 'vowel loss', share: 1.2,
    seen: 'Khmer, French, Slavic, Portuguese',
    drift: { closure: 1, length: -1 },
    maps: FADING,
    where: [
      [{ at: '#O_RV[+stress]', says: 'in the first syllable, between a consonant and a sonorant, just before the stress,', accent: '-', count: (p, v) => 0.4 * p.weakFirst[v]!, known: (p) => p.accent }, 3],
      [{ at: '#C_C(C)?V[+stress]', says: 'in the first syllable, just before the stress,', accent: '-', count: (p, v) => 0.8 * p.weakFirst[v]!, known: (p) => p.accent }, 0.6],
      [{ at: '#{s ʃ}_CV[+stress]', says: 'after initial s, just before the stress,', accent: '-', count: (p, v) => 0.1 * p.weakFirst[v]!, known: (p) => p.accent }, 0.6],
    ],
    partners: 'none',
    when: (p) => (p.accent && p.stress.t !== 'initial' ? 1 : 0),
  }),
  row({
    id: 'aphaeresis', name: 'Loss of initial vowels', family: 'vowel loss', share: 0.9,
    seen: 'Modern Greek, Italian, Malay dialects',
    drift: { length: -1, closure: 1 },
    maps: [['a 0 e 0 i 0 o 0 u 0 ə 0', 2], ['i 0 u 0', 1.4], ['e 0 i 0', 1], ['ə 0', 3]],
    where: [...lossWhere({ at: '#_CV', says: 'at the beginning of a word, if unstressed,', accent: '-', count: (p, v) => p.first[v]! - 0.5 * p.stressed[v]! * (p.first[v]! / Math.max(1, p.count[v]!)) }, 1, 0.3)],
    partners: 'none',
    when: (p) => (p.stress.t === 'initial' ? 0 : 1),
  }),
  custom({
    id: 'whispered-vowels', name: 'High vowels are lost between voiceless consonants', family: 'vowel loss', drift: { closure: 1, length: -1 },
    seen: 'Japanese, Cheyenne, French of Quebec, Uzbek',
    weight: (p) => 0.9 * reach(p, 0.4 * sum(p.weak, segs('i u ɨ ɯ ɪ ʊ')) * (sum(p.count, VOICELESS) / Math.max(1, sum(p.count, CONSONANTS)))),
    instances: (_, p) => {
      const mark = p.accent ? 'V[+high -long -stress]' : 'V[+high -long]';
      const says = `${p.accent ? 'Unstressed short' : 'Short'} high vowels are lost`;
      return [
        { rules: [`${mark} > 0 / VO[-voice]_O[-voice]V, VO[-voice]_#`], gloss: `${says} between voiceless consonants and after them at the end of a word.` },
        { rules: [`${mark} > 0 / VO[-voice]_O[-voice]V`], gloss: `${says} between voiceless consonants.` },
        { rules: [`${mark} > 0 / VO[-voice]_#`], gloss: `${says} at the end of a word after voiceless consonants.` },
      ];
    },
  }),
  custom({
    id: 'like-contraction', name: 'Two like vowels become one', family: 'vowel loss', drift: { length: 1 },
    seen: 'Greek, Finnish, Swahili, Spanish',
    weight: (p) => 2.6 * reach(p, 1.6 * likeVowels(p).reduce((n, [a, b]) => n + p.adjacent(a, b), 0)),
    instances: (rng, p) => {
      const long = lengthy(p) || rng.chance(0.4);
      const uneven = likeVowels(p).filter(([a, b]) => a !== b);
      const rest = uneven.length === 0 ? [] : exchange(uneven.map(([a, b]) => [`${ipaOf(a)}${ipaOf(b)}`, ipaOf(a | LONG_BIT)])).rules;
      return [
        {
          rules: [long ? '(V)1 > 1:' : '(V)1 > 1', ...rest],
          gloss: `Two like vowels in a row become one${long ? ' long vowel' : ''}.`,
        },
      ];
    },
  }),
  custom({
    id: 'contraction', name: 'Two vowels melt into one', family: 'vowel loss', drift: { length: 1 },
    seen: 'Greek, Sanskrit, Rundi, Old Norse',
    weight: (p) => 1.9 * reach(p, sum(p.hiatus, VOWELS)),
    instances: (rng, p) => {
      const map: [string, string][] = [['ae', 'ɛː'], ['ai', 'eː'], ['ao', 'ɔː'], ['au', 'oː'], ['ea', 'aː'], ['oa', 'aː'], ['ia', 'eː'], ['ua', 'oː'], ['ei', 'iː'], ['ou', 'uː'], ['ie', 'eː'], ['uo', 'oː'], ['oe', 'eː'], ['eo', 'oː'], ['ue', 'uː'], ['io', 'oː']];
      const own = map.filter(([d]) => p.adjacent(seg(d[0]!), seg(d[1]!)) > 0);
      if (own.length === 0) return [];
      const long = lengthy(p) || rng.chance(0.2);
      const fit = (x: string): string => {
        const y = x === 'ɛː' && !p.hasAny(segs('ɛ ɛː')) ? 'eː' : x === 'ɔː' && !p.hasAny(segs('ɔ ɔː')) ? 'oː' : x;
        return long ? y : y[0]!;
      };
      const write = (list: [string, string][]): Draft => ({ rules: [`${list.map((x) => x[0]).join(' ')} > ${list.map((x) => fit(x[1])).join(' ')}`], gloss: `Vowels that touch melt into one: ${list.map((x) => `${x[0]} becomes ${fit(x[1])}`).join(', ')}.` });
      const withA = own.filter((x) => x[0].includes('a'));
      return [write(own), ...(withA.length > 0 && withA.length < own.length ? [write(withA)] : [])];
    },
  }),
  custom({
    id: 'elision', name: 'One of two touching vowels is lost', family: 'vowel loss', drift: { length: -1 },
    seen: 'Spanish, Yoruba, Greek, Maori to English loans',
    weight: (p) => 1.4 * reach(p, sum(p.hiatus, VOWELS)),
    instances: (rng, p) => {
      const mark = p.accent ? 'V[-stress]' : 'V';
      const un = p.accent ? 'An unstressed vowel' : 'A vowel';
      return rng.shuffle([
        { rules: [`${mark} > 0 / _V`], gloss: `${un} is lost before another vowel.` },
        { rules: [`${mark} > 0 / V_`], gloss: `${un} is lost after another vowel.` },
        { rules: [`${p.accent ? 'V[-stress -low]' : 'V[-low]'} > 0 / _V, V_`], gloss: `${un} other than a is lost beside another vowel.` },
      ]);
    },
  }),
];

// ---------------------------------------------------------------------------------------------------------------
// Length
// ---------------------------------------------------------------------------------------------------------------

const longTokens = (p: Profile): number => sum(p.count, LONG);
const twinCount = (p: Profile, ids: readonly number[]): number => ids.reduce((n, c) => n + p.adjacent(c, c), 0);

const LENGTH: Schema[] = [
  custom({
    id: 'throat-lengthening', name: 'Throat sounds are lost and the vowel becomes long', family: 'length', drift: { length: 1, closure: -1, throat: -1 },
    seen: 'Indo-European laryngeals, Akkadian, Turkish, Hebrew',
    weight: (p) => 2.4 * reach(p, sum(p.closing, segs('h ʔ ħ ʕ ɦ')) + 0.4 * sum(p.closing, segs('x ɣ χ ʁ'))),
    instances: (rng, p) => {
      const throat = p.own(segs('h ʔ ħ ʕ ɦ')).filter((c) => p.closing[c]! > 0);
      const back = p.own(segs('x ɣ χ ʁ')).filter((c) => p.closing[c]! > 0);
      const all = throat.length > 0 && rng.chance(0.75) ? throat : [...throat, ...back];
      if (all.length === 0) return [];
      const colour = has1(p, 'e') && p.hasAny(segs('ħ ʕ')) ? ['e i > a e / _{ħ ʕ}'] : [];
      const list = all.length === 1 ? ipaOf(all[0]!) : `{${all.map(ipaOf).join(' ')}}`;
      const where = rng.chance(0.7) ? '_{C #}' : '_C';
      return [{ rules: [...colour, `V${list} > V: / ${where}`], gloss: `${upper(listSounds(all))} ${all.length === 1 ? 'is' : 'are'} lost ${where === '_C' ? 'before a consonant' : 'at the end of a syllable'}, and the vowel before becomes long.` }];
    },
  }),
  custom({
    id: 'nasal-lengthening', name: 'Nasals are lost before fricatives', family: 'length', drift: { length: 1, closure: -1 },
    seen: 'Old English, Latin, Swedish of old, Lithuanian',
    weight: (p) => 1.8 * reach(p, p.followed(NASALS, FRICATIVES)),
    instances: (rng) =>
      rng.chance(0.75)
        ? [{ rules: ['VN > V: / _S'], gloss: 'A nasal is lost before a fricative, and the vowel before becomes long.' }]
        : [{ rules: ['N > 0 / V_S'], gloss: 'A nasal is lost before a fricative.' }],
  }),
  custom({
    id: 's-lengthening', name: 's is lost before consonants and the vowel becomes long', family: 'length', drift: { length: 1, closure: -1 },
    seen: 'French, Latin, Greek',
    weight: (p) => 1.3 * reach(p, sum(p.beforeC, segs('s z')) - p.first[seg('s')]! * 0.3),
    instances: (rng) => {
      const son = { rules: ['V{s z} > V: / _R'], gloss: 's is lost before nasals and liquids, and the vowel before becomes long.' };
      const all = { rules: ['V{s z} > V: / _C'], gloss: 's is lost before a consonant, and the vowel before becomes long.' };
      return rng.chance(0.5) ? [son, all] : [all, son];
    },
  }),
  custom({
    id: 'r-lengthening', name: 'r is lost and the vowel becomes long', family: 'length', drift: { length: 1, closure: -1 },
    seen: 'English, Turkish dialects, Swedish of the south, Onondaga',
    weight: (p) => 1.3 * reach(p, sum(p.closing, RHOTICS)),
    instances: (rng, p) => {
      const r = p.own(RHOTICS).filter((c) => p.closing[c]! > 0).map(ipaOf);
      if (r.length === 0) return [];
      const list = r.length === 1 ? r[0]! : `{${r.join(' ')}}`;
      const all = { rules: [`V${list} > V: / _{C #}`], gloss: 'r is lost at the end of a syllable, and the vowel before becomes long.' };
      const inner = { rules: [`V${list} > V: / _C`], gloss: 'r is lost before a consonant, and the vowel before becomes long.' };
      return rng.chance(0.65) ? [all, inner] : [inner, all];
    },
  }),
  custom({
    id: 'stop-lengthening', name: 'Stops are lost before sonorants and the vowel becomes long', family: 'length', drift: { length: 1, closure: -1 },
    seen: 'Old Irish, Welsh, Japanese of old',
    weight: (p) => 0.9 * reach(p, 0.7 * p.followed(STOPS, segs('n l r m ɾ'))),
    instances: (rng, p) => {
      const own = p.own(segs('t k d g b p')).filter((c) => p.followed([c], segs('n l r m ɾ')) > 0);
      if (own.length === 0) return [];
      const list = own.length === 1 ? ipaOf(own[0]!) : `{${own.map(ipaOf).join(' ')}}`;
      const n = rng.chance(0.5) ? '{n m}' : '{n l r m ɾ}';
      return [{ rules: [`V${list} > V: / _${n}`], gloss: `${upper(listSounds(own))} ${own.length === 1 ? 'is' : 'are'} lost before ${n.includes('l') ? 'nasals and liquids' : 'nasals'}, and the vowel before becomes long.` }];
    },
  }),
  custom({
    id: 'degemination', name: 'Long consonants become short', family: 'length', drift: { twins: -1 },
    seen: 'Western Romance, Hindi, English, Greek',
    weight: (p) => 1.7 * reach(p, twinCount(p, p.consonants)),
    instances: (rng, p) => {
      const all = { rules: ['C: > C'], gloss: 'Long consonants become short.' };
      const trade = { rules: ['VC: > V: C'], gloss: 'Long consonants become short, and the vowel before becomes long.' };
      const stops = { rules: ['P: > P'], gloss: 'Long stops become short.' };
      const heavy = { rules: ['C: > C / {V: C}_'], gloss: 'Long consonants become short after a long vowel or another consonant.' };
      return [rng.pick([all, all, trade, trade, stops]), ...(p.long > 0.03 ? [heavy] : []), all].slice(0, 3);
    },
  }),
  custom({
    id: 'gemination', name: 'Consonants become long after the stressed vowel', family: 'length', drift: { twins: 1, strength: 1 },
    seen: 'Italian, Finnish dialects, Greek of Cyprus, Swiss German',
    weight: (p) => (p.accent && p.stress.t !== 'final' && twinCount(p, p.consonants) < 0.12 * p.words ? 0.8 * reach(p, 0.4 * sum(p.between, CONSONANTS)) : 0),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['T > T: / V[+stress -long]_V'], gloss: 'Voiceless stops become long after a short stressed vowel.' },
        { rules: ['P > P: / V[+stress -long]_V'], gloss: 'Stops become long after a short stressed vowel.' },
        { rules: ['C > C: / V[+stress -long]_VC0V'], gloss: 'Consonants become long after a short stressed vowel in words of three and more syllables.' },
        { rules: ['T > T: / V[-long]_{r l j w}'], gloss: 'After a short vowel voiceless stops become long before liquids and glides.' },
        { rules: ['{m n l r s} > {mː nː lː rː sː} / V[+stress -long]_V'], gloss: '' },
      ]).filter((d) => d.gloss !== '').slice(0, 3),
  }),
  custom({
    id: 'shortening', name: 'Long vowels become short', family: 'length', drift: { length: -1 },
    seen: 'Late Latin, Greek, Latin (final), English (kept), Slavic',
    weight: (p) => 2.6 * reach(p, longTokens(p)) * (p.long > 0.45 ? 1.6 : 1),
    instances: (rng, p) => {
      const closed = { rules: ['V: > V / _CC, _C#'], gloss: 'Long vowels become short in closed syllables.' };
      const two = { rules: ['V: > V / _CC'], gloss: 'Long vowels become short before two consonants.' };
      const last = { rules: ['V: > V / _#'], gloss: 'Long vowels become short at the end of a word.' };
      const all = { rules: ['V: > V'], gloss: 'Long vowels become short everywhere.' };
      const weak = { rules: ['V:[-stress] > V'], gloss: 'Unstressed long vowels become short.' };
      const early = { rules: ['V: > V / _C0VC0V'], gloss: 'Long vowels become short when two more syllables follow.' };
      const high = { rules: ['V:[+high] > V'], gloss: 'Long high vowels become short.' };
      const list = p.accent ? [weak, weak, closed, two, last, early, high, all] : [closed, two, last, high, all];
      return [...new Set(rng.shuffle(list))].slice(0, 3);
    },
  }),
  custom({
    id: 'quantity-collapse', name: 'Length turns into quality', family: 'length', drift: { length: -1 }, most: 0.9, rest: 3000,
    seen: 'Late Latin, Icelandic, Persian, Dutch',
    weight: (p) => (p.long > 0.12 ? 0.8 : 0),
    instances: (rng, p) => {
      const lax = pairs('i ɪ u ʊ y ʏ').filter(([a]) => p.has(a) && p.has(a | 1));
      const down = pairs('i e u o').filter(([a]) => p.has(a) && p.has(a | 1));
      const open = pairs('e ɛ o ɔ').filter(([a]) => p.has(a) && p.has(a | 1));
      const back = pairs('aː ɑː').filter(([a]) => p.has(a));
      const out: Draft[] = [];
      const write = (list: Pair[], extra: Pair[]): void => {
        if (list.length === 0) return;
        out.push({ rules: [rule([...list, ...extra]), 'V: > V'], gloss: `Short ${listSounds(list.map((x) => x[0]))} ${list.length === 1 ? 'becomes' : 'become'} ${listSounds(list.map((x) => x[1]))}, and long vowels become short.` });
      };
      write([...(rng.chance(0.5) ? lax : down), ...open], rng.chance(0.4) ? back : []);
      write(down, []);
      write([...lax, ...open], []);
      return out;
    },
  }),
  custom({
    id: 'open-lengthening', name: 'Vowels become long in open stressed syllables', family: 'length', drift: { length: 1 },
    seen: 'Middle English, German, Italian, Icelandic',
    weight: (p) => (p.accent && p.stress.t !== 'final' ? 1.5 * reach(p, 0.5 * sum(p.open, VOWELS)) * (p.long > 0.4 ? 0.2 : 1) : 0),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['V[+stress] > V: / _.C'], gloss: 'Stressed vowels become long in open syllables.' },
        { rules: ['V[+stress -high] > V: / _.C'], gloss: 'Stressed vowels other than i and u become long in open syllables.' },
        { rules: ['V[+stress] > V: / #C0_.CVC0#'], gloss: 'Stressed vowels become long in the open first syllable of words of two syllables.' },
        { rules: ['V[+stress +low] > V: / _.C'], gloss: 'Stressed a becomes long in open syllables.' },
      ]),
  }),
  custom({
    id: 'monosyllable-lengthening', name: 'Vowels become long in words of one syllable', family: 'length', drift: { length: 1 },
    seen: 'Old High German, Icelandic, Ulster Scots, Ojibwe',
    weight: (p) => 1.1 * reach(p, 0.8 * p.syllables[1]!) * (p.long > 0.45 ? 0.2 : 1),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['V > V: / #C0_(C)?#'], gloss: 'Vowels become long in words of one syllable.' },
        { rules: ['V > V: / #C0_#'], gloss: 'Vowels become long at the end of words of one syllable.' },
        { rules: ['V > V: / #C0_R#, #C0_#'], gloss: 'In words of one syllable vowels become long before a sonorant and at the end.' },
      ]),
  }),
  custom({
    id: 'voice-lengthening', name: 'Vowels become long before voiced consonants', family: 'length', drift: { length: 1 },
    seen: 'Balto-Slavic (Winter), Friulian, English, Scots',
    weight: (p) => 0.9 * reach(p, sum(p.closing, VOICED)) * (p.long > 0.4 ? 0.3 : 1),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['V > V: / _[+obstruent +voice]{C #}'], gloss: 'Vowels become long before a voiced stop or fricative at the end of a syllable.' },
        { rules: ['V > V: / _[+obstruent +voice]#'], gloss: 'Vowels become long before a final voiced stop or fricative.' },
        { rules: ['V > V: / _D'], gloss: 'Vowels become long before voiced stops.' },
      ]),
  }),
  custom({
    id: 'sonorant-lengthening', name: 'Vowels become long before a sonorant and a consonant', family: 'length', drift: { length: 1 },
    seen: 'Old English (child), Irish, Lithuanian accents',
    weight: (p) => 1 * reach(p, 0.8 * sum(p.beforeC, segs('m n ŋ l r ɾ'))) * (p.long > 0.4 ? 0.3 : 1),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['V > V: / _RD'], gloss: 'Vowels become long before a sonorant and a voiced stop.' },
        { rules: ['V > V: / _LC'], gloss: 'Vowels become long before a liquid and a consonant.' },
        { rules: ['V > V: / _R{C #}'], gloss: 'Vowels become long before a sonorant that closes the syllable.' },
      ]),
  }),
  custom({
    id: 'final-lengthening', name: 'Final stressed vowels become long', family: 'length', drift: { length: 1 },
    seen: 'Icelandic, Old English, Ladin',
    weight: (p) => (p.accent ? 0.7 * reach(p, sum(p.last, VOWELS) - sum(p.weakLast, VOWELS)) : 0),
    instances: () => [{ rules: ['V[+stress] > V: / _#'], gloss: 'Stressed vowels become long at the end of a word.' }],
  }),
  custom({
    id: 'glide-gemination', name: 'Consonants become long before glides', family: 'length', drift: { twins: 1 },
    seen: 'West Germanic, Italian, Pali',
    weight: (p) => 0.9 * reach(p, sum(p.afterC, segs('j w'))),
    instances: (rng) =>
      rng.shuffle([
        { rules: ['C > C: / V[-long]_j'], gloss: 'After a short vowel consonants become long before j.' },
        { rules: ['O > O: / V[-long]_G'], gloss: 'After a short vowel stops and fricatives become long before glides.' },
      ]),
  }),
];

export const SYLLABLE_LAWS: readonly Schema[] = [...ASSIMILATION, ...DISSIMILATION, ...FINALS, ...CLUSTERS, ...EPENTHESIS, ...VOWEL_LOSS, ...LENGTH];
