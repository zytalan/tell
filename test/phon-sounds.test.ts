import { describe, expect, it } from 'vitest';
import { Rng } from '../src/kernel/index.ts';
import {
  FLAVOUR_IDS,
  NotationError,
  SEGMENTS,
  SEG_MASK,
  adapt,
  assignStress,
  bare,
  coin,
  describeStress,
  distance,
  foundPhonology,
  has,
  inventoryOf,
  ipa,
  ipaOf,
  learn,
  listSounds,
  nameCase,
  nearest,
  parse,
  plain,
  scholar,
  seg,
  segs,
  stressIndex,
  syllableCount,
  syllables,
  type Phonology,
} from '../src/tongue/phon/index.ts';
import type { Form, StressRule } from '../src/tongue/types.ts';

const sounds = SEGMENTS.flatMap((s) => (s ? [s] : []));

function vocabulary(rng: Rng, p: Phonology, size: number): Form[] {
  const taken = new Set<Form>();
  while (taken.size < size) taken.add(coin(rng, p, { taken }));
  return [...taken];
}

describe('writing and reading words', () => {
  it('has a letter of its own for every sound', () => {
    expect(new Set(sounds.map((s) => s.ipa)).size).toBe(sounds.length);
    expect(sounds.length).toBeGreaterThan(140);
    for (const s of sounds) expect(parse(s.ipa), s.ipa).toBe(String.fromCharCode(s.id));
  });

  it.each(['ˈpatra', 'kʷaɲˈdʒaɾ', 'tʰiˈɬaŋːa', 'nàkʼá', 'mǎjŋ', 'ˈat.sa', 'ˈatsa', 'k͡paɡ͡bo', 'ʔaˈʔuː', 'ãdɛ̃ː', 'a\u0303\u0304be\u0302', 'ˈtsʰe'])('%s survives', (word) => {
    // Accents are written as signs of their own after the letter.
    expect(ipa(parse(word))).toBe(word.normalize('NFD'));
  });

  it('takes the letters people have on their keyboards', () => {
    expect(parse("'ga:gi")).toBe(parse('ˈɡaːɡi'));
    expect(parse("t'ak'a")).toBe(parse('tʼakʼa'));
    expect(parse('ka.ta-na')).toBe(parse('katana'));
    expect(parse('atta')).toBe(parse('atːa'));
  });

  it('says what it cannot read and where', () => {
    expect(() => parse('pa7a')).toThrow(NotationError);
    try {
      parse('pa7a');
    } catch (e) {
      expect(e).toMatchObject({ message: 'Unknown sound "7"', at: 2, length: 1 });
    }
  });

  it('writes a t beside an s differently from ts', () => {
    expect(ipa(String.fromCharCode(seg('t'), seg('s')))).toBe('t.s');
    expect(ipa(String.fromCharCode(seg('ts')))).toBe('ts');
  });

  it.each([
    ['ˈʃaːtʃim', 'šāčim', 'shachim'],
    ['qaˈtˤaħʕ', 'qaṭaḥʿ', 'qatah'],
    ['ʔaˈʔuː', 'ʾaʾū', "a'u"],
    ['nàkʼá', 'nàḳá', 'naka'],
    ['tʰiˈɬaŋːa', 'tʰiłaŋŋa', 'thihlanga'],
    ['kʷaɲˈdʒaɾ', 'kʷañǰaɾ', 'kwanjar'],
    ['xaˈrajŋka', 'ḫarayŋka', 'kharainka'],
  ])('%s is %s to scholars and %s in a sentence', (word, scholarly, simple) => {
    expect(scholar(parse(word))).toBe(scholarly);
    expect(plain(parse(word))).toBe(simple);
  });

  it('writes stress on request, names with a capital, and lists as people speak', () => {
    expect(scholar(parse('qaˈtal'), { stress: true })).toBe('qatál');
    expect(nameCase(parse('ˈʃaru'))).toBe('Sharu');
    expect(listSounds(segs('p t k'))).toBe('p, t and k');
    expect(listSounds(segs('p'))).toBe('p');
    expect(ipa(bare(parse('káˈtàna')))).toBe('katana');
  });

  it('uses nothing but plain letters in names', () => {
    const rng = Rng.of('names');
    for (const flavour of FLAVOUR_IDS) {
      const p = foundPhonology(rng.fork(flavour), { flavour });
      const r = rng.fork('words', flavour);
      for (let i = 0; i < 60; i++) {
        const name = nameCase(coin(r, p, { kind: 'name' }));
        expect(name).toMatch(/^[A-Z][a-z']*$/);
      }
    }
  });
});

describe('features and distance', () => {
  it('calls sounds near that turn into each other', () => {
    const near = (a: string, b: string): number => distance(seg(a), seg(b));
    expect(near('p', 'p')).toBe(0);
    expect(near('p', 'b')).toBeLessThan(near('p', 'k'));
    expect(near('kʷ', 'p')).toBeLessThan(near('k', 'p'));
    expect(near('s', 'h')).toBeLessThan(near('s', 'm'));
    expect(near('r', 'ʁ')).toBeLessThan(near('r', 'ɡ'));
    expect(near('i', 'e')).toBeLessThan(near('i', 'a'));
    for (const a of sounds) for (const b of sounds) expect(distance(a.id, b.id)).toBe(distance(b.id, a.id));
  });

  it('finds the closest sound a language has', () => {
    expect(ipaOf(nearest(seg('θ'), segs('p t k s m')))).toBe('s');
    expect(ipaOf(nearest(seg('ø'), segs('i e a o u')))).toBe('e');
  });
});

describe('syllables and stress', () => {
  const split = (word: string): string => {
    const f = parse(word);
    return syllables(f)
      .map((s) => ipa(f.slice(s.from, s.to)))
      .join('-');
  };

  it.each([
    ['patra', 'pa-tra'],
    ['kasta', 'kas-ta'],
    ['atːa', 'at-ta'],
    ['aia', 'a-i-a'],
    ['antra', 'an-tra'],
    ['strat', 'strat'],
    ['kalna', 'kal-na'],
    ['akwa', 'a-kwa'],
  ])('%s falls into %s', (word, parts) => {
    expect(split(word)).toBe(parts);
  });

  it.each<[string, StressRule, string]>([
    ['takana', { t: 'initial' }, 'ˈtakana'],
    ['takana', { t: 'final' }, 'takaˈna'],
    ['takana', { t: 'penult' }, 'taˈkana'],
    ['takana', { t: 'antepenult' }, 'ˈtakana'],
    ['ˈtakana', { t: 'none' }, 'takana'],
    ['takana', { t: 'weight', fallback: 'antepenult' }, 'ˈtakana'],
    ['takaːna', { t: 'weight', fallback: 'antepenult' }, 'taˈkaːna'],
    ['takanta', { t: 'weight', fallback: 'antepenult' }, 'taˈkanta'],
    ['takanat', { t: 'weight', fallback: 'initial' }, 'ˈtakanat'],
    ['takanaːt', { t: 'weight', fallback: 'initial' }, 'takaˈnaːt'],
    ['ˈtakana', { t: 'free', fallback: 'penult' }, 'ˈtakana'],
    ['takana', { t: 'free', fallback: 'penult' }, 'taˈkana'],
  ])('%s under %j is %s', (word, rule, stressed) => {
    expect(ipa(assignStress(parse(word), rule))).toBe(stressed);
  });

  it('finds out where a language has its accent once its ends have worn off', () => {
    const penult: StressRule = { t: 'penult' };
    const before = ['taˈkana', 'kaˈrisu', 'moˈlupa', 'saˈtinu', 'ˈmate'].map(parse);
    expect(describeStress(before, penult)).toEqual(penult);
    const after = ['taˈkan', 'kaˈris', 'moˈlup', 'saˈtin', 'ˈmat'].map(parse);
    expect(describeStress(after, penult)).toEqual({ t: 'final' });
    const mixed = ['taˈkan', 'ˈkaris', 'moˈlupa', 'ˈsatinu', 'maˈte'].map(parse);
    expect(describeStress(mixed, penult).t).toBe('free');
  });
});

describe('founder languages', () => {
  const words = new Map<string, { p: Phonology; list: Form[] }[]>();
  for (const flavour of FLAVOUR_IDS)
    words.set(
      flavour,
      [1, 2, 3].map((k) => {
        const rng = Rng.of('founders', flavour, k);
        const p = foundPhonology(rng.fork('sounds'), { flavour });
        return { p, list: vocabulary(rng.fork('words'), p, 300) };
      }),
    );
  const all = [...words.values()].flat();

  it('come in more than a dozen kinds, and none is like the other', () => {
    expect(FLAVOUR_IDS.length).toBeGreaterThanOrEqual(12);
    const inventories = all.map(({ list }) => inventoryOf(list));
    expect(new Set(inventories.map((v) => [...v.consonants].sort().join())).size).toBeGreaterThan(0.9 * all.length);
  });

  it('have inventories that exist on Earth', () => {
    for (const { p, list } of all) {
      const v = inventoryOf(list);
      const says = `${p.flavour}: ${listSounds([...v.consonants, ...v.vowels])}`;
      const total = v.consonants.length + v.vowels.length;
      expect(total, says).toBeGreaterThanOrEqual(11);
      expect(total, says).toBeLessThanOrEqual(55);
      expect(v.vowels.length, says).toBeGreaterThanOrEqual(3);
      // Every language has a stop, a nasal and an open vowel.
      expect(v.consonants.some((c) => has(c, 'stop')), says).toBe(true);
      expect(v.consonants.some((c) => has(c, 'nasal')), says).toBe(true);
      expect(v.vowels.some((c) => has(c, 'low')), says).toBe(true);
    }
  });

  it('have words of a reasonable length, each with a vowel, and stressed as the language does', () => {
    for (const { p, list } of all) {
      const mean = list.reduce((n, f) => n + f.length, 0) / list.length;
      expect(mean, p.flavour).toBeGreaterThan(3);
      expect(mean, p.flavour).toBeLessThan(8);
      for (const f of list) {
        expect(syllableCount(f)).toBeGreaterThan(0);
        expect(stressIndex(f) >= 0, `${p.flavour} ${ipa(f)}`).toBe(p.stress.t !== 'none');
        if (p.stress.t !== 'free') expect(assignStress(f, p.stress)).toBe(f);
      }
    }
  });

  it('are the same whenever the seed is the same', () => {
    const make = (): Form[] => {
      const rng = Rng.of('again');
      return vocabulary(rng.fork('words'), foundPhonology(rng.fork('sounds')), 50);
    };
    expect(make()).toEqual(make());
  });

  it('can be learnt from their words: new words have the old sounds and the old shapes', () => {
    for (const { p, list } of all) {
      const t = learn(list, p.stress);
      const known = new Set(list.flatMap((f) => [...bare(f)]));
      const rng = Rng.of('learnt', p.flavour);
      const fresh = Array.from({ length: 200 }, () => coin(rng, t));
      for (const f of fresh) for (const c of bare(f)) expect(known.has(c), `${p.flavour} ${ipa(f)}`).toBe(true);
      const mean = (l: readonly Form[]): number => l.reduce((n, f) => n + f.length, 0) / l.length;
      expect(Math.abs(mean(fresh) - mean(list)), p.flavour).toBeLessThan(0.8);
    }
  });

  it('keep new words apart from those they have', () => {
    const { p } = all[0]!;
    const taken = new Set<Form>();
    const rng = Rng.of('taken');
    for (let i = 0; i < 400; i++) {
      const f = coin(rng, p, { taken });
      expect(taken.has(f)).toBe(false);
      taken.add(f);
    }
  });
});

describe('foreign words', () => {
  it('end up with native sounds and a native accent', () => {
    const rng = Rng.of('loans');
    const kinds = ['atoll', 'oasis', 'savanna', 'steppe', 'bamboo', 'ridge'].filter((f) => FLAVOUR_IDS.includes(f));
    const systems = kinds.map((flavour) => foundPhonology(rng.fork(flavour), { flavour }));
    for (const from of systems)
      for (const to of systems) {
        const r = rng.fork(from.flavour, to.flavour);
        const native = new Set(vocabulary(r.fork('native'), to, 500).flatMap((f) => [...bare(f)]));
        for (let i = 0; i < 40; i++) {
          const word = coin(r, from);
          const taken = adapt(word, to);
          const says = `${ipa(word)} from ${from.flavour} to ${to.flavour}: ${ipa(taken)}`;
          expect(syllableCount(taken), says).toBeGreaterThan(0);
          for (const c of bare(taken)) expect(native.has(c), says).toBe(true);
          expect(stressIndex(taken) >= 0, says).toBe(to.stress.t !== 'none');
          expect(taken.length, says).toBeLessThanOrEqual(2 * word.length + 2);
        }
      }
  });

  it('are changed no more than necessary', () => {
    const own = learn(['ˈkatana', 'ˈmiru', 'ˈsotona', 'ˈpeku', 'ˈnasi', 'ˈlomu', 'ˈrato', 'ˈdabo', 'ˈɡuli'].map(parse), { t: 'initial' });
    expect(ipa(adapt(parse('ˈsatu'), own))).toBe('ˈsatu');
    expect(ipa(adapt(parse('sˈθaːtu'), own))).not.toContain('θ');
    expect([...adapt(parse('ʃoˈmar'), own)].every((c) => (c.charCodeAt(0) & SEG_MASK) !== seg('ʃ'))).toBe(true);
  });
});
