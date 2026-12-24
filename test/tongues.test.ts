import { describe, expect, it } from 'vitest';
import { makeHistory, type History, type NameRef } from '../src/history/index.ts';
import { makePlanet, type Planet } from '../src/planet/index.ts';
import { dehydrateTongues, hydrateTongues, makeTongues, type Babel, type LectId } from '../src/tongue/index.ts';
import { nameCase, scholar, syllableCount } from '../src/tongue/phon/index.ts';
import { SENTENCES, SENTENCE_NAMES } from '../src/tongue/sentences.ts';
import { CORE_INDEX, POS, RELIC_ROADS, SIZE, WHERE, at, idOf } from '../src/tongue/tables.ts';
import { census, kinship, type Census } from '../tools/census.ts';
import { castOf, sentences } from '../tools/tongues.ts';

/** The first few things that are wrong with a list, instead of ten thousand assertions. */
function faults<T>(things: Iterable<T>, what: (x: T) => string | false | undefined): string[] {
  const out: string[] = [];
  for (const x of things) {
    const bad = what(x);
    if (bad) out.push(bad);
    if (out.length >= 5) break;
  }
  return out;
}

function world(seed: string, endYear: number, presentYear: number, founders: number): { planet: Planet; history: History; t: Babel } {
  const planet = makePlanet(seed, { freq: 24 });
  const history = makeHistory(planet, { endYear, presentYear, founders });
  return { planet, history, t: makeTongues(planet, history) };
}

/** A small planet with three thousand years of history and six hundred of silence. */
const { planet, history, t } = world('small', 3000, 3600, 9);
const NOW = 2900;
const spoken = t.lexicon.spoken(NOW);
/** Some lects, spread evenly over all that are spoken. */
const some = (n: number, year = NOW): LectId[] => {
  const all = t.lexicon.spoken(year);
  return Array.from({ length: Math.min(n, all.length) }, (_, i) => all[Math.floor((i * all.length) / Math.min(n, all.length))]!);
};

let counted: Census | undefined;
const numbers = (): Census => (counted ??= census(t, NOW));

/** Everything that is kept of the languages of a world, as text. */
const print = (b: Babel): string => JSON.stringify(dehydrateTongues(b), (_, v: unknown) => (ArrayBuffer.isView(v) ? Array.from(v as unknown as ArrayLike<number>) : v));

describe('the languages of a world', () => {
  it('can be replayed: every living word is its first form carried through the laws since', { timeout: 30_000 }, () => {
    const cases = t.lects.flatMap((l) => {
      const last = l.died < 0 ? t.presentYear : l.died;
      return [Math.floor((l.born + last) / 2), last].map((year) => ({ lect: l.id, year }));
    });
    let words = 0;
    const wrong = faults(cases.filter((_, i) => i % 3 === 0), ({ lect, year }) => {
      const { forms } = t.state(lect, year);
      for (const [id, form] of forms) {
        const w = t.lexemes.get(id);
        words++;
        if (t.evolve(w.form, lect, w.year, year) !== form) return `${lect}@${year}: ${id} is ${scholar(form)} but comes out as ${scholar(t.evolve(w.form, lect, w.year, year))}`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
    expect(words).toBeGreaterThan(20_000);
  });

  it('are the same every time, and different for another seed', { timeout: 60_000 }, () => {
    const a = world('twice', 700, 800, 4);
    const again = print(makeTongues(a.planet, a.history));
    expect(print(a.t) === again).toBe(true);
    expect(again.length).toBeGreaterThan(100_000);
    expect(print(world('other', 700, 800, 4).t) === again).toBe(false);
  });

  it('survive being packed and unpacked', { timeout: 30_000 }, () => {
    const b = hydrateTongues(structuredClone(dehydrateTongues(t)), planet, history);
    expect(print(b) === print(t)).toBe(true);
    for (const lect of some(4)) {
      expect([...b.state(lect, NOW).forms]).toEqual([...t.state(lect, NOW).forms]);
      expect(b.state(lect, NOW).grammar).toEqual(t.state(lect, NOW).grammar);
      for (const ref of castOf(t, lect, NOW)) expect(b.name(ref, lect, NOW)).toEqual(t.name(ref, lect, NOW));
      expect(sentences(b, lect, NOW)).toEqual(sentences(t, lect, NOW));
    }
  });

  it('cover every community as long as it lives', () => {
    const wrong = faults(history.communities, (c) => {
      const until = c.died < 0 ? history.options.endYear : c.died - 1;
      for (const year of [c.born, Math.floor((c.born + until) / 2), until]) {
        const lect = t.lects[t.lectOf(c.id, year)];
        if (!lect || lect.born > year || (lect.died >= 0 && lect.died < year)) return `community ${c.id} has no speech in ${year}`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('change at the pace of real ones', { timeout: 30_000 }, () => {
    const c = numbers();
    expect(c.pace).toBeGreaterThan(9);
    expect(c.pace).toBeLessThan(16);
    // Two languages after a thousand years apart, and after nearly three thousand.
    expect(c.kin[0]).toBeGreaterThan(0.62);
    expect(c.kin[0]).toBeLessThan(0.84);
    const old = kinship(t, NOW, 2800);
    expect(old).toBeGreaterThan(0.3);
    expect(old).toBeLessThan(0.56);
    expect(c.core).toBeLessThan(0.1);
    expect(c.ruling).toBeGreaterThan(0.12);
    expect(c.ruling).toBeLessThan(0.55);
    // Daughters that stay where they are go on changing with their mother for a while.
    expect(c.near).toBeGreaterThan(0.3);
    expect(c.near).toBeGreaterThan(2 * c.far);
  });

  it('have words of a size that people can say and tell apart', { timeout: 30_000 }, () => {
    const c = numbers();
    expect(c.length).toBeGreaterThan(4);
    expect(c.length).toBeLessThan(6.9);
    expect(c.alike).toBeLessThan(0.05);
    expect(c.coined).toBeLessThan(0.06);
    expect(c.size).toBeGreaterThan(900);
    expect(c.size).toBeLessThan(1400);
    const wrong = faults(spoken, (lect) => {
      const L = t.living(lect, NOW);
      const long = L.forms.filter((f) => syllableCount(f) > 6);
      if (long.length > L.forms.length / 50) return `${lect}: ${long.slice(0, 3).map((f) => scholar(f)).join(', ')}`;
      return L.forms.some((f) => syllableCount(f) === 0 && f.length > 2) && L.forms.filter((f) => syllableCount(f) === 0).length > 6 ? `${lect}: words without vowels` : false;
    });
    expect(wrong).toEqual([]);
  });

  it('always have a word for what everybody talks about', () => {
    // Snow and the sea are known only where they are.
    const everywhere = [...CORE_INDEX].filter((c) => WHERE[c] === 0);
    expect(everywhere.length).toBeGreaterThan(150);
    const wrong = faults(spoken, (lect) => {
      const { words } = t.living(lect, NOW);
      const none = everywhere.filter((c) => words[c]! < 0);
      return none.length > 0 && `${lect} has no word for ${none.map(idOf).join(', ')}`;
    });
    expect(wrong).toEqual([]);
  });

  it('borrow words with the sounds they had at the time', () => {
    const { words } = t.archive;
    const loans: number[] = [];
    for (let id = 0; id < words.length; id++) if (words.get(id).origin.t === 'loan') loans.push(id);
    expect(loans.length).toBeGreaterThan(1000);
    const wrong = faults(loans.filter((_, i) => i % 7 === 0), (id) => {
      const w = t.lexemes.get(id);
      if (w.origin.t !== 'loan') return false;
      const source = t.lexemes.get(w.origin.of);
      const then = t.evolve(source.form, w.origin.from, source.year, w.year);
      return then !== w.origin.form && `${scholar(w.form)} was taken from ${scholar(w.origin.form)}, but they said ${scholar(then)}`;
    });
    expect(wrong).toEqual([]);
  });

  it('can tell where a word comes from, step by step', () => {
    const wrong = faults(some(12), (lect) => {
      const { words } = t.living(lect, NOW);
      for (let c = 0; c < SIZE; c += 11) {
        if (words[c]! < 0) continue;
        const story = t.etymology(words[c]!, lect, NOW);
        if (story.length === 0) return `${lect}: nothing about ${c}`;
        if (story.some((s, i) => i > 0 && s.year < story[i - 1]!.year)) return `${lect}: ${c} goes back and forth in time`;
        if (story.some((s) => s.what === '' || /undefined|NaN/.test(s.what))) return `${lect}: ${JSON.stringify(story)}`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });
});

describe('names', () => {
  /** Everything that can have a name. */
  const refs = (): NameRef[] => {
    const of = (kind: Exclude<NameRef['t'], 'small' | 'month'>, n: number): NameRef[] => Array.from({ length: Math.min(n, 40) }, (_, i) => ({ t: kind, id: Math.floor((i * n) / Math.min(n, 40)) }));
    const comm = history.communities[history.communities.length - 1]!.id;
    return [
      ...of('person', history.persons.length),
      ...of('settlement', history.settlements.length),
      ...of('polity', history.polities.length),
      ...of('people', history.communities.length),
      ...of('deity', history.deities.length),
      ...of('landmark', planet.landmarks.length),
      ...Array.from({ length: 12 }, (_, id): NameRef => ({ t: 'month', id, comm })),
      ...history.persons.slice(0, 200).filter((_, i) => i % 10 === 0).map((p, i): NameRef => ({ t: 'small', id: `wet nurse ${i}`, seed: p.name })),
    ];
  };

  it('exist for everything, in every language, and can be said', () => {
    const all = refs();
    expect(new Set(all.map((r) => r.t)).size).toBe(8);
    const wrong = faults(some(6), (lect) => {
      for (const ref of all) {
        const { form } = t.name(ref, lect, NOW);
        const n = syllableCount(form);
        if (n < 1 || n > 9 || form.length > 24) return `${lect}: ${JSON.stringify(ref)} is ${scholar(form)}`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('do not change while nothing else does, and differ from person to person', () => {
    const lect = spoken[3]!;
    const ref: NameRef = { t: 'person', id: Math.floor(history.persons.length / 2) };
    expect(t.name(ref, lect, NOW)).toEqual(t.name(ref, lect, NOW));
    const kings = history.polities.flatMap((p) => p.reigns).map((r) => nameCase(t.name({ t: 'person', id: r.person }, lect, NOW).form));
    expect(new Set(kings).size).toBeGreaterThan(kings.length * 0.4);
  });

  it('tell their story', () => {
    const towns = history.settlements.filter((s) => s.founded < NOW - 500);
    const wrong = faults(towns.filter((_, i) => i % 9 === 0), (s) => {
      const story = t.nameStory({ t: 'settlement', id: s.id }, spoken[0]!, NOW);
      return (story.length === 0 || story.some((x) => /undefined|NaN/.test(JSON.stringify(x)))) && JSON.stringify(story);
    });
    expect(wrong).toEqual([]);
  });
});

describe('sentences in real languages', () => {
  const lects = [...some(22).map((l) => [l, NOW] as const), ...some(8, 1200).map((l) => [l, 1200] as const), [t.lectOf(history.last, t.presentYear), t.presentYear] as const];

  it('are complete, without a word missing or one in English', () => {
    const wrong = faults(lects, ([lect, year]) => {
      const all = sentences(t, lect, year);
      for (const [i, tokens] of all.entries()) {
        const bad = tokens.find((w) => w.form === '' || w.morphs.length === 0 || w.morphs.some((m) => /undefined|\?\?|MISSING/.test(m.gloss)));
        if (tokens.length === 0 || bad) return `${lect}@${year}, sentence ${i + 1}: ${tokens.map((w) => w.morphs.map((m) => m.gloss).join('-')).join(' ')}`;
        if (tokens.some((w) => w.lexeme < 0 && !w.name && !w.func && !w.concept && w.num === undefined)) return `${lect}@${year}, sentence ${i + 1}: a word that nobody knows`;
        if (tokens.length > 30) return `${lect}@${year}, sentence ${i + 1}: ${tokens.length} words`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('are made of pieces that add up to the words', () => {
    const wrong = faults(lects, ([lect, year]) => {
      const w = sentences(t, lect, year).flat().find((x) => x.morphs.map((m) => m.form).join('') !== x.form);
      return w && `${lect}@${year}: ${scholar(w.form)} is not ${w.morphs.map((m) => scholar(m.form)).join('-')}`;
    });
    expect(wrong).toEqual([]);
  });

  it('tell who did what to whom', () => {
    const wrong = faults(lects, ([lect, year]) => {
      const [a, b] = [1, 2].map((i) => sentences(t, lect, year)[i]!.map((w) => w.form).join(' '));
      return a === b && `${lect}@${year}: ${SENTENCES[1]!.en} = ${SENTENCES[2]!.en}`;
    });
    expect(wrong).toEqual([]);
  });

  it('speak of people by their names', () => {
    const [lect, year] = lects[0]!;
    const cast = castOf(t, lect, year);
    expect(cast.length).toBe(SENTENCE_NAMES.length);
    const king = t.name(cast[0]!, lect, year).form;
    expect(sentences(t, lect, year)[5]!.some((w) => w.name !== undefined)).toBe(true);
    expect(king.length).toBeGreaterThan(1);
  });
});

describe('the words for things that are gone', () => {
  it('find other meanings of the same class of words', () => {
    const wrong = faults(RELIC_ROADS, ([from, roads]) => {
      const odd = roads.find((r) => POS[r.other] !== POS[from]);
      return odd && `${idOf(from)} cannot come to mean ${idOf(odd.other)}`;
    });
    expect(wrong).toEqual([]);
    expect(RELIC_ROADS.size).toBeGreaterThan(40);
  });
});

describe('the last language', () => {
  const lect = t.lectOf(history.last, t.presentYear);
  const words = t.living(lect, t.presentYear).words;

  it('is rich in what its speaker lives with', () => {
    const daily = ['mother', 'story', 'fire', 'dog', 'rain', 'bird', 'song', 'grandmother', 'hungry', 'remember'];
    expect(daily.filter((id) => words[at(id)]! < 0)).toEqual([]);
  });

  it('has no word of its own any more for what went with the towns', () => {
    const gone = ['tax', 'army', 'treaty', 'scribe', 'king', 'temple', 'seal', 'write', 'tablet'].filter((id) => words[at(id)]! >= 0);
    expect(gone).toEqual([]);
  });
});
