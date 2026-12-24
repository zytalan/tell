import { describe, expect, it } from 'vitest';
import { ipa, parse } from '../src/tongue/phon/ipa.ts';
import {
  apply,
  applyLaw,
  check,
  compile,
  format,
  NOTATION,
  pack,
  packedSpace,
  runLaw,
  unpack,
} from '../src/tongue/phon/sca.ts';

type Case = [rule: string, before: string, after: string];

/** Every line: a law, a word, and what must become of it. */
const CASES: Record<string, Case[]> = {
  'lists of sounds': [
    ['p t k > b d g / V_V', 'pataka', 'padaga'],
    ['p t k > b d g / V_V', 'patta', 'patta'],
    ['e o > a', 'keto', 'kata'],
    ['aj aw > e o', 'kajtaw', 'keto'],
    ['a aj > o e', 'kajta', 'keto'],
    ['s > 0 / _#', 'sosus', 'sosu'],
    ['s > ∅ / _#', 'sosus', 'sosu'],
    ['i > aj', 'kiti', 'kajtaj'],
    ['a: > o:', 'kaːta', 'koːta'],
    ['a > o', 'kaːta', 'kaːto'],
    ['tʃ > ʃ', 'tʃat', 'ʃat'],
    ['t > d', 'tsat', 'tsad'],
    ['t: > ts', 'attat', 'atsat'],
  ],
  'all at once': [
    ['p t k b d g > f θ x p t k', 'badapika', 'patafixa'],
    ['a e i > e i a', 'kateli', 'ketila'],
    ['t > d / t_', 'atta', 'atda'],
    ['t > 0 / t_', 'attta', 'ata'],
    ['a > e / _Ce', 'tatate', 'tatete'],
    ['V > 0 / VC_CV', 'tanalakama', 'tanlkma'],
    ['k > tʃ / _i', 'kikiki', 'tʃitʃitʃi'],
    ['i > a', 'kiki', 'kaka'],
    ['h > 0', 'hahaha', 'aaa'],
  ],
  'word edges and surroundings': [
    ['s > h / #_', 'sasas', 'hasas'],
    ['s > h / #_, V_V', 'sasas', 'hahas'],
    ['s > h / {# V}_V', 'sastas', 'hastas'],
    ['l > w / V_{C #}', 'alkalal', 'awkalaw'],
    ['k > tʃ / _i, _e ! s_', 'keski', 'tʃeski'],
    ['k > tʃ / _[+front] ! s_', 'kiske', 'tʃiske'],
    ['t > d ! #_, s_', 'tasta', 'tasta'],
    ['t > d ! #_, s_', 'tatasta', 'tadasta'],
    ['a > e / _C0i', 'kastri', 'kestri'],
    ['a > e / _C0i', 'kai', 'kei'],
    ['a > e / _C1i', 'kaimati', 'kaimeti'],
    ['o > u / _(N)?#', 'kono', 'konu'],
    ['o > u / _(N)?#', 'komon', 'komun'],
    ['o > u / _(N)?#', 'komot', 'komot'],
    ['r > l / _..r', 'pererar', 'pelelar'],
    ['V > V: / _.', 'kanta', 'kantaː'],
    ['V > V: / _.C', 'kapata', 'kaːpaːta'],
    ['V > V: / _.C', 'katla', 'katla'],
    ['V > V: / _.C', 'kapla', 'kaːpla'],
    ['k > 0 / _s#', 'raks', 'ras'],
    ['t > 0 / C_{s z}', 'antsat', 'antsat'],
    ['t > 0 / C_{s z}', 'antza', 'anza'],
    ['a > 0 / _{ti ku}', 'patimaku', 'ptimku'],
    ['a > o / {p(l)? s}_', 'plapasaka', 'ploposoka'],
  ],
  'classes and features': [
    ['T > D / V_V', 'pataka', 'padaga'],
    ['D > T / _#', 'kanad', 'kanat'],
    ['T > S / V_V', 'pataka', 'paθaxa'],
    ['K > 0 / _#', 'kakaɣ', 'kaka'],
    ['O > 0 / _#', 'kanas', 'kana'],
    ['N > 0 / _#', 'kaman', 'kama'],
    ['G > 0 / C_', 'kjawatwa', 'kawata'],
    ['R > 0 / C_', 'kralma', 'kala'],
    ['[+stop -voice] > [+voice] / V_[+sonorant]', 'patrikta', 'padrikta'],
    ['[+stop +voice] > [-voice] / _#', 'badag', 'badak'],
    ['V[+high] > [+mid]', 'pitu', 'peto'],
    ['V[+mid] > [+high] / _#', 'keto', 'ketu'],
    ['[+aspirated] > [-aspirated]', 'pʰatʰabʱa', 'pataba'],
    ['[+fricative] > [+voice] / V_V', 'asaxa', 'azaɣa'],
    ['V > [+nasal] / _N', 'tamta', 'tãmta'],
    ['V[+back] > [+front]', 'kutoma', 'kytøma'],
    ['T[-labial] > [+affricate] / _i', 'pitiki', 'pitsikxi'],
    ['C[+labial] > [+coronal]', 'pam', 'tan'],
    ['[+labialized] > [-labialized]', 'kʷagʷa', 'kaga'],
  ],
  'sequences and copies': [
    ['V h > V: / _C', 'tahta', 'taːta'],
    ['VN > V[+nasal] 0 / _{C #}', 'tamban', 'tãbã'],
    ['(V)(N) > 1[+nasal] 0 / _{C #}', 'kampan', 'kãpã'],
    ['(C)(L) > 2 1 / V_#', 'takr', 'tark'],
    ['(L)(V) > 2 1 / C_C', 'barda', 'barda'],
    ['(V)(L) > 2 1 / C_C', 'torta', 'trota'],
    ['PP > 2 2', 'akta', 'atta'],
    ['OO > 1', 'akta', 'aka'],
    ['C: > C', 'mitto', 'mito'],
    ['C > C: / V_j', 'satjan', 'sattjan'],
    ['Cj > C:', 'satjan', 'sattan'],
    ['VV > 1', 'taeka', 'taka'],
    ['(C)(V)(C)(V) > 1 2 / #_', 'pataka', 'paka'],
    ['(C)V > 1 / _#', 'mata', 'mat'],
    ['0 > 1 / (V)C_#', 'tanik', 'taniki'],
    ['0 > 1 / V_(C)V', 'pata', 'patta'],
    ['V > V: / _C#', 'kapan', 'kapaːn'],
    ['V: > V', 'kaːpan', 'kapan'],
    ['V: > VV', 'kaːpan', 'kaapan'],
    ['V:N > V:[+nasal] 0 / _C', 'kaːnta', 'kãːta'],
    ['VC: > V: C', 'katta', 'kaːta'],
    ['(V)(C)(V) > 3 2 1 / #C_#', 'kepo', 'kope'],
    ['{e o} > {i u} / _#', 'keto', 'ketu'],
    ['{e o}[-stress] > {i u}', 'keˈtoke', 'kiˈtoki'],
    ['{p t}[-voice]a > 1 e / {t k}[-voice]a_', 'tata', 'tate'],
    ['V > 1[+nasal]', 'pat', 'pãt'],
    ['(C)(V) > 0 / _12', 'tatata', 'ta'],
    ['(C)(V) > 0 / _12', 'tatita', 'tatita'],
    ['V[-stress] > 0 / (C)_1', 'ˈkasisu', 'ˈkassu'],
    ['T > T: / V[+stress -long]_V', 'ˈpataka', 'ˈpattaka'],
    ['V{h ʔ} > V: / _{C #}', 'tahtaʔ', 'taːtaː'],
    ['ln nl > l: l:', 'alnanla', 'allalla'],
  ],
  agreement: [
    ['N > [αplace] / _O[αplace]', 'inpa', 'impa'],
    ['N > [αplace] / _O[αplace]', 'amka', 'aŋka'],
    ['N > [αplace] / _O[αplace]', 'amla', 'amla'],
    ['O > [αvoice] / _O[αvoice]', 'atba', 'adba'],
    ['O > [αvoice] / _O[αvoice]', 'adpa', 'atpa'],
    ['V > 0 / C[αplace]_C[αplace]', 'tanata', 'tnta'],
    ['O[αvoice] > [-αvoice] / _VO[αvoice]', 'bada', 'pada'],
  ],
  'putting sounds in': [
    ['0 > e / #_s[+stop]', 'skala', 'eskala'],
    ['0 > e / #_s[+stop]', 'sala', 'sala'],
    ['0 > e / #_SP', 'stasta', 'estasta'],
    ['0 > ə / C_C', 'katla', 'katəla'],
    ['0 > ʔ / #_V', 'ata', 'ʔata'],
    ['0 > j / i_V', 'kia', 'kija'],
    ['0 > i / C_#', 'kat', 'kati'],
    ['0 > p / m_{t s}', 'amta', 'ampta'],
    ['0 > ə / C_{L N}#', 'takr', 'takər'],
  ],
  'stress and tone': [
    ['a > o', 'ˈkata', 'ˈkoto'],
    ['V[-stress] > 0 / C_C#', 'ˈkanat', 'ˈkant'],
    ['V[-stress] > 0 / C_C#', 'kaˈnat', 'kaˈnat'],
    ['V > 0 / _#', 'kaˈta', 'ˈkat'],
    ['V > 0 / #_', 'ˈataka', 'ˈtaka'],
    ['i u > j w / _V', 'ˈpiatu', 'ˈpjatu'],
    ['iV > j 2', 'ˈpiatu', 'ˈpjatu'],
    ['ˈe ˈo > je wo', 'peˈteno', 'peˈtjeno'],
    ['e > a / _C0V[+stress]', 'pepeˈpo', 'pepaˈpo'],
    ['V[+stress] > V:', 'kaˈpata', 'kaˈpaːta'],
    ['V[+stress] > V: / _.', 'ˈkapta', 'ˈkapta'],
    ['V > [+stress] / #C0_', 'kaˈpata', 'ˈkapata'],
    ['V[-stress -long] > ə', 'kaˈpatoː', 'kəˈpatoː'],
    ['a > o', 'kátà', 'kótò'],
    ['V > 0 / _#', 'kátà', 'kát'],
    ['V > [+H] / T_', 'pada', 'páda'],
    ['V[+H] > [+F] / _#', 'kátá', 'kátâ'],
    ['V > [-tone]', 'kátà', 'kata'],
    ['V[+heavy] > [+stress]', 'kaˈpalta', 'kaˈpalta'],
    ['V[+heavy] > [+stress]', 'ˈkapalta', 'kaˈpalta'],
    ['aj > e', 'ˈkajta', 'ˈketa'],
    ['e > aj', 'ˈketa', 'ˈkajta'],
    ['u > wi', 'ˈkuta', 'ˈkwita'],
  ],
  'step by step': [
    ['a o u >> æ ø y / V[+front]C0_', 'kitabaku', 'kitæbæky'],
    ['a o u > æ ø y / V[+front]C0_', 'kitabaku', 'kitæbaku'],
    ['V[-stress] >> 0 / VC_CV', 'ˈtanalakamana', 'ˈtanlakmana'],
    ['V[-stress] >> 0 / VC_CV (from the right)', 'ˈtanalakamana', 'ˈtanalkamna'],
    ['V >> [αback] / V[αback]C0_', 'kitato', 'kitætø'],
    ['l >> r / r.._', 'raralala', 'rararara'],
    ['r >> l / r.._', 'rararara', 'ralalala'],
    ['V >> 0 / _VV (from the left)', 'kaeio', 'kio'],
  ],
};

describe('sound laws applied to words', () => {
  for (const [what, cases] of Object.entries(CASES)) {
    it(what, () => {
      const wrong: string[] = [];
      for (const [rule, before, after] of cases) {
        const got = ipa(apply(rule, parse(before)));
        const want = ipa(parse(after));
        if (got !== want) wrong.push(`${rule}: ${before} > ${got}, not ${want}`);
      }
      expect(wrong).toEqual([]);
    });
  }

  it('has at least eighty cases', () => {
    expect(Object.values(CASES).flat().length).toBeGreaterThan(80);
  });

  it('keeps every promise of the examples shown to players', () => {
    for (const { rule, words } of NOTATION)
      for (const [before, after] of words) expect(`${rule}: ${ipa(apply(rule, parse(before)))}`).toBe(`${rule}: ${ipa(parse(after))}`);
  });

  it('gives a word whose only vowels are gone no accent, and never two', () => {
    expect(ipa(apply('V > 0', parse('ˈka')))).toBe('k');
    expect(ipa(apply('V > 0 / _#', parse('kaˈta')))).toBe('ˈkat');
    expect(ipa(apply('V > 0 / _#', parse('patkˈta')))).toBe('ˈpatkt');
    expect(ipa(apply('V > 0 / #_', parse('ˈata')))).toBe('ˈta');
    expect(ipa(apply('V[+heavy] > [+stress] / _C', parse('ˈkapalta')))).toBe('kaˈpalta');
  });

  it('stops a law that feeds itself', () => {
    expect(apply('a >> aa', parse('ka')).length).toBeLessThan(200);
    expect(apply('0 >> a / a_', parse('ka')).length).toBeLessThan(200);
  });
});

describe('the text of a law', () => {
  it('has one canonical spelling that means the same', () => {
    for (const [rule, before] of Object.values(CASES).flat()) {
      const text = format(rule);
      expect(format(text)).toBe(text);
      expect(apply(text, parse(before))).toBe(apply(rule, parse(before)));
    }
  });

  it('accepts what people type', () => {
    expect(format('p  t   k>b d g/V _ V')).toBe('p t k > b d ɡ / V_V');
    expect(format('s → ∅ / _#')).toBe('s > 0 / _#');
    expect(format('t͡ʃ > ʃ')).toBe('tʃ > ʃ');
    expect(format('[+Voiced, +STOP] > [-voi]')).toBe('[+voice +stop] > [-voice]');
    expect(format('V[+long] > V')).toBe('V: > V');
    expect(format('a ⇒ e / _C0e')).toBe('a >> e / _C0e');
  });

  it('is compiled once', () => {
    expect(compile('p > b / V_V')).toBe(compile('p > b / V_V'));
  });

  const faults: [source: string, message: string, at: number, length: number][] = [
    ['', 'Write a law, for example  p t k > b d g / V_V', 0, 1],
    ['p t k', 'There is no > between what changes and what it becomes', 0, 5],
    ['> b', 'Nothing stands to the left of >', 0, 1],
    ['p > / V_V', 'Nothing stands to the right of >. Write 0 if the sound is lost', 2, 1],
    ['p t > b d g', '2 sounds on the left but 3 on the right', 6, 5],
    ['p > x y', '1 sound on the left but 2 on the right. Write them together if you mean a sequence', 4, 3],
    ['p > b /', 'An environment is missing here', 6, 1],
    ['a > b / V', 'The environment needs a _ to show where the change happens', 7, 2],
    ['s > z / V_V_', 'There can be only one _ in an environment', 11, 1],
    ['a > e / _#C', 'Nothing can stand beyond the word edge #', 9, 1],
    ['s > h ! #_ / V_V', 'The exceptions after ! come last', 6, 1],
    ['[+foo] > b', 'Unknown feature "foo"', 2, 3],
    ['V[-stres] > 0', 'Unknown feature "stres". Did you mean "stress"?', 3, 5],
    ['[voice] > b', 'Write + or - before "voice"', 1, 5],
    ['X > b', 'Unknown class "X". The classes are V C N L G R T D P S O K', 0, 1],
    ['p > ß', 'Unknown sound "ß"', 4, 1],
    ['V > [+sonorant]', '"sonorant" can be asked for but not given. Write the sounds themselves', 4, 11],
    ['S[+stop] > 0', 'No sound has all of these features', 0, 8],
    ['0 > e', 'To put in a sound, say where: 0 > e / #_sC', 0, 1],
    ['p > 3', 'There is no piece 3 on the left', 4, 1],
    ['{p t}[+voice] > 0', 'No sound has all of these features', 0, 13],
    ['C0 > e', 'An open number of sounds can only stand in the environment', 0, 2],
    ['# > e', 'The word edge # belongs after the slash', 0, 1],
    ['p > L', 'L on the right repeats a sound, but there is no L on the left', 4, 1],
    ['e > o / _C (from the right)', 'A direction only makes sense for laws written with >>', 11, 16],
    ['[+stop > b', 'This [ is never closed', 0, 1],
    ['a > b / _C]', 'This ] was never opened', 10, 1],
    ['a > b / _{C #', 'This { is never closed', 9, 1],
    ['a > b / _(C', 'This ( is never closed', 9, 1],
    ['ˈt > d', 'Only a vowel can bear the stress', 0, 1],
  ];
  it('is faulted in plain words and at the right place', () => {
    for (const [source, message, at, length] of faults) {
      const e = check(source);
      expect([source, e?.message, e?.at, e?.length]).toEqual([source, message, at, length]);
    }
    expect(check('p > b')).toBeNull();
    expect(() => compile('p >')).toThrow('Nothing stands to the right');
  });
});

describe('laws over a vocabulary', () => {
  const words = ['ˈpater', 'ˈmaːter', 'ˈdekm̥', 'okˈtoː', 'ˈanus', ''].map((w) => parse(w));
  const law = (...rules: string[]) => ({ schema: '', name: '', gloss: '', rules });

  it('gives the same result word by word and in one go', () => {
    const l = law('p t k > f θ x', 'V[-stress] > 0 / _C#', 'k > tʃ / _e');
    const want = words.map((w) => l.rules.reduce((f, r) => apply(r, f), w));
    expect(applyLaw(l, words)).toEqual(want);
    const [a, b] = [pack(words), packedSpace(400)];
    expect(unpack(runLaw(l, a, b)).slice(0, 5)).toEqual(want.slice(0, 5));
  });

  it('returns untouched words as they were', () => {
    const out = applyLaw(law('p > f'), words);
    expect(out[0]).not.toBe(words[0]);
    expect(out[1]).toBe(words[1]);
  });

  it('applies the rules of a law one after the other', () => {
    expect(applyLaw(law('b > p', 'p > f'), [parse('bapa')]).map(ipa)).toEqual(['fafa']);
  });
});

/** Follow words through a list of laws. */
function derive(rules: string[], word: string): string {
  return ipa(rules.reduce((f, r) => apply(r, f), parse(word)));
}

describe('known histories', () => {
  it('Proto-Indo-European to Proto-Germanic: Grimm, Verner, and the stress that hid the reason', () => {
    const rules = [
      // Grimm's law. Obstruents after an obstruent are spared.
      'p t k kʷ > f θ x xʷ ! O_',
      'b d g gʷ > p t k kʷ',
      'bʱ dʱ gʱ gʷʱ > b d g gʷ',
      // Verner's law: fricatives after an unstressed vowel become voiced, except beside a voiceless sound.
      'f θ x xʷ s > v ð ɣ ɣʷ z / V[-stress]C0[+sonorant]_ ! _T, _#, O_',
      'f θ x xʷ s > v ð ɣ ɣʷ z / V[-stress]_[+voice]',
      // Afterwards every word is stressed on the first syllable.
      'V > [+stress] / #C0_',
      'o a: > a o:',
      'm > n / _#',
    ];
    const cases: [string, string][] = [
      ['paˈteːr', 'ˈfaðeːr'], // father, with ð
      ['ˈbʱraːteːr', 'ˈbroːθeːr'], // brother, with θ
      ['ˈtrejes', 'ˈθrejes'],
      ['ˈdekumt', 'ˈtexumθ'],
      ['ˈswekuros', 'ˈswexuras'],
      ['sweˈkruːs', 'ˈsweɣruːs'],
      ['ˈgonu', 'ˈkanu'],
      ['ˈnokts', 'ˈnaxts'],
      ['ˈster', 'ˈster'],
      ['ˈkʷod', 'ˈxʷat'],
    ];
    expect(cases.map(([a]) => derive(rules, a))).toEqual(cases.map(([, b]) => b));
  });

  it('Latin to Spanish', () => {
    const rules = [
      'm > 0 / _#',
      '0 > e / #_sT',
      'V[-stress] > 0 / k_l',
      'k > j / V_t',
      'kl lj > ʎ / V_',
      'pl > ʎ / #_',
      'n: > ɲ',
      'ɛ ɔ > e o / _C0{j ʎ}',
      'ˈɛ ˈɔ > je we',
      'iː uː > i u',
      'u > o / _#',
      'jt > tʃ',
      'ɛ ɔ > e o',
      'eː oː aː > e o a',
      'p t k > b d g / V_{V r}',
      'b d g > β ð ɣ / V_{V r}',
      'f > h / #_V',
      'h > 0',
      'ʎ > ʒ / V_',
      'ʒ > x',
    ];
    const latin: [string, string][] = [
      ['ˈlopum', 'ˈloβo'],
      ['ˈfɔkum', 'ˈfweɣo'],
      ['ˈnɔktem', 'ˈnotʃe'],
      ['ˈfiːlja', 'ˈixa'],
      ['ˈɔkulum', 'ˈoxo'],
      ['ˈpleːnum', 'ˈʎeno'],
      ['ˈannum', 'ˈaɲo'],
      ['ˈsɛptem', 'ˈsjepte'],
      ['ˈskɔla', 'esˈkwela'],
      ['ˈpɔrtam', 'ˈpwerta'],
      ['ˈmaːtrem', 'ˈmaðre'],
    ];
    expect(latin.map(([a]) => derive(rules, a))).toEqual(latin.map(([, b]) => b));
  });
});
