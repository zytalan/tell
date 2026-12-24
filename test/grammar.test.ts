import { describe, expect, it } from 'vitest';
import { Rng } from '../src/kernel/index.ts';
import { applyGrammarChange, foundGrammar, inflect, paradigm, realise, surprises } from '../src/tongue/grammar/index.ts';
import { toy } from '../src/tongue/grammar/toy.ts';
import { scholar, syllableCount } from '../src/tongue/phon/index.ts';
import { SENTENCES } from '../src/tongue/sentences.ts';
import type { Speech } from '../src/tongue/speech.ts';
import type { GrammarChange, Typology } from '../src/tongue/types.ts';

function faults<T>(things: Iterable<T>, what: (x: T) => string | false | undefined): string[] {
  const out: string[] = [];
  for (const x of things) {
    const bad = what(x);
    if (bad) out.push(bad);
    if (out.length >= 5) break;
  }
  return out;
}

/** Toy languages of different ages, each of them asked about once and for all. */
const lines = Array.from({ length: 40 }, (_, i) => ({ seed: `g${i}`, year: 600 + ((i * 700) % 4200) }));
const speeches = new Map<string, Speech>();
const speechOf = ({ seed, year }: (typeof lines)[number]): Speech => {
  let s = speeches.get(seed);
  if (!s) speeches.set(seed, (s = toy(seed, { years: year }).speech(year)));
  return s;
};
const text = (speech: Speech, i: number): string =>
  realise([SENTENCES[i]!.u], speech)
    .map((w) => w.form)
    .join(' ');

describe('sentences', () => {
  it('are complete in every language, and their pieces add up', { timeout: 60_000 }, () => {
    const wrong = faults(lines, (line) => {
      const speech = speechOf(line);
      for (const [i, { u, en }] of SENTENCES.entries()) {
        const tokens = realise([u], speech);
        const said = tokens.map((w) => w.morphs.map((m) => m.gloss).join('-')).join(' ');
        if (tokens.length === 0) return `${line.seed}: nothing for "${en}"`;
        if (tokens.length > 30) return `${line.seed}: ${tokens.length} words for "${en}": ${said}`;
        for (const w of tokens) {
          if (w.form === '' || w.morphs.length === 0) return `${line.seed}: an empty word in "${en}": ${said}`;
          if (w.morphs.map((m) => m.form).join('') !== w.form) return `${line.seed}: ${scholar(w.form)} is not the sum of its pieces`;
          if (w.lexeme < 0 && !w.name && w.num === undefined && !w.morphs.some((m) => m.lexeme >= 0)) return `${line.seed}: a word that nobody knows in "${en}": ${said}`;
        }
        if (!tokens.at(-1)!.end) return `${line.seed}: "${en}" ${i} does not end`;
      }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('tell who did what to whom', () => {
    const wrong = faults(lines, (line) => {
      const speech = speechOf(line);
      return text(speech, 1) === text(speech, 2) && `${line.seed} (${speech.grammar.typ.order}): ${SENTENCES[1]!.en} = ${SENTENCES[2]!.en}`;
    });
    expect(wrong).toEqual([]);
  });

  it('are the same every time', () => {
    const speech = speechOf(lines[5]!);
    const again = toy(lines[5]!.seed, { years: lines[5]!.year }).speech(lines[5]!.year);
    expect(SENTENCES.map((_, i) => text(again, i))).toEqual(SENTENCES.map((_, i) => text(speech, i)));
  });

  it('put verb and object where the language puts them', () => {
    const wrong = faults(lines, (line) => {
      const speech = speechOf(line);
      const { order } = speech.grammar.typ;
      const tokens = realise([SENTENCES[1]!.u], speech);
      const place = (id: string): number => tokens.findIndex((w) => w.concept === id && w.lexeme >= 0);
      const [s, v, o] = [place('man'), place('see'), place('woman')];
      if (s < 0 || v < 0 || o < 0) return false;
      const found = [['S', s], ['V', v], ['O', o]].sort((a, b) => Number(a[1]) - Number(b[1])).map((x) => x[0]).join('');
      return found !== order && `${line.seed}: ${found} in a language that is ${order}`;
    });
    expect(wrong).toEqual([]);
  });
});

describe('endings', () => {
  const all = (): { line: (typeof lines)[number]; speech: Speech }[] => lines.map((line) => ({ line, speech: speechOf(line) }));

  it('are nothing but words that were bound in known years', () => {
    const wrong = faults(all(), ({ line, speech }) => {
      for (const s of speech.grammar.slots)
        for (const e of s.exponents) {
          if (e.morph < 0) continue;
          const morph = speech.lexeme(e.morph);
          if (e.fused > line.year || morph.pos !== 'affix') return `${line.seed}: ${s.id} ${JSON.stringify(e.when)} since ${e.fused}`;
        }
      return false;
    });
    expect(wrong).toEqual([]);
  });

  it('come in believable numbers', () => {
    const slots = all().map(({ speech }) => speech.grammar.slots);
    const share = (test: (s: (typeof slots)[number]) => boolean): number => slots.filter(test).length / slots.length;
    const marks = (pos: string, key: string) => (s: (typeof slots)[number]): boolean => s.some((x) => x.pos === pos && x.exponents.some((e) => key in e.when));
    expect(share(marks('n', 'num'))).toBeGreaterThan(0.45);
    expect(share(marks('v', 'subj'))).toBeGreaterThan(0.35);
    expect(share(marks('n', 'case'))).toBeGreaterThan(0.15);
    expect(share(marks('n', 'case'))).toBeLessThan(0.85);
    const sides = slots.flat().flatMap((s) => s.exponents.map(() => s.side));
    const front = sides.filter((s) => s === 'prefix').length / Math.max(1, sides.length);
    expect(front).toBeGreaterThan(0.02);
    expect(front).toBeLessThan(0.45);
  });

  it('make tables with oddities in some languages, and longer words in none than people can say', () => {
    let odd = 0;
    const wrong = faults(all(), ({ line, speech }) => {
      const nouns = speech.living('n').slice(0, 12);
      for (const id of nouns)
        for (const f of [{}, { num: 'pl' }, { num: 'pl', case: 'gen' }] as const) {
          const { form, morphs } = inflect(speech, id, f);
          if (form === '' || morphs.map((m) => m.form).join('') !== form) return `${line.seed}: ${scholar(form)} from ${id}`;
          if (syllableCount(form) > 9) return `${line.seed}: ${scholar(form)} is a mouthful`;
        }
      for (const row of paradigm(speech, nouns[0]!, 'n').rows) if (row.cells.some((c) => c.form === '')) return `${line.seed}: a hole in the table of ${nouns[0]}`;
      if ([...nouns.map((id) => surprises(speech, id, 'n')), ...speech.living('v').slice(0, 12).map((id) => surprises(speech, id, 'v'))].some((x) => x.length > 0)) odd++;
      return false;
    });
    expect(wrong).toEqual([]);
    expect(odd).toBeGreaterThan(8);
  });
});

describe('grammars', () => {
  it('begin with habits that go together', () => {
    const typs = Array.from({ length: 300 }, (_, i): Typology => foundGrammar(Rng.of('founders', i), '10').typ);
    const of = (order: Typology['order'], test: (t: Typology) => boolean): number => typs.filter((t) => t.order === order && test(t)).length / typs.filter((t) => t.order === order).length;
    expect(of('SOV', (t) => t.adp === 'post')).toBeGreaterThan(0.7);
    expect(of('VSO', (t) => t.adp === 'pre')).toBeGreaterThan(0.7);
    expect(typs.filter((t) => t.order === 'SOV' || t.order === 'SVO').length / typs.length).toBeGreaterThan(0.7);
  });

  it('are left alone by the changes made from them', () => {
    const g = foundGrammar(Rng.of('founders', 1), '10');
    const before = JSON.stringify(g);
    const changes: GrammarChange[] = [
      { t: 'param', key: 'art', value: 'both' },
      { t: 'level', pos: 'n', keep: 12 },
    ];
    const after = changes.reduce((x, c) => applyGrammarChange(x, c, 300), g);
    expect(JSON.stringify(g)).toBe(before);
    expect(after.typ.art).toBe('both');
    expect(after.levellings.at(-1)).toEqual({ year: 300, pos: 'n', keep: 12 });
  });
});
