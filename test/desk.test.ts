import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyNotebook, inWords, jot, literal, read, sortSigns, Student, textsOf, weighAll, weighOrder, weighSums, weighWords, withValue, type Notebook } from '../src/desk/index.ts';
import { apply, parse, scholar } from '../src/tongue/phon/index.ts';
import { LAWS, SYLLABLES, toyDig } from './fixtures/desk.ts';

const toy = toyDig('one', 36);
const list = sortSigns(toy.evidence);
const student = new Student(toy.evidence, list, 0);
/** What most drawings of a type really are. */
const truly = list.types.map((t) => {
  const n = new Map<number, number>();
  for (const m of t.members) n.set(toy.sign[m]!, (n.get(toy.sign[m]!) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]!;
});
const right: Notebook['values'] = new Map(truly.map(([s], t) => [t, { value: s < 0 ? { t: 'num', n: s === -1 ? 1 : 10 } : { t: 'sound', form: parse(SYLLABLES[s]!) }, hand: 'pencil' }]));

describe('the wall between evidence and truth', () => {
  it('nobody who works out readings can open the truth, or a stage of the simulation that knows it', () => {
    const dir = join(import.meta.dirname, '..', 'src', 'desk');
    for (const f of readdirSync(dir).filter((x) => !['truth.ts', 'score.ts'].includes(x))) {
      const src = readFileSync(join(dir, f), 'utf8');
      for (const m of src.matchAll(/import (type )?[^;]*? from '([^']+)'/g)) {
        const [, type, from] = m;
        expect(from, `${f} imports ${from}`).not.toMatch(/truth|score/);
        // Of the scripts only how shapes are compared, what things look like when drawn, and what a tool makes of a line.
        if (!type) expect(from, `${f} imports ${from}`).toMatch(/^(\.\/|\.\.\/kernel\/|\.\.\/tongue\/phon\/|\.\.\/tongue\/concepts\/|\.\.\/script\/(compare|draw|pictograms|tools))/);
      }
    }
  });
});

describe('sorting signs', () => {
  it('puts the drawings of several hands into the signs they are', () => {
    const pure = truly.reduce((n, [, k]) => n + k, 0) / toy.sign.length;
    expect(pure).toBeGreaterThan(0.93);
    expect(list.types.length).toBeLessThan(80);
    expect(list.scripts.length).toBe(1);
  });
  it('gives the same list every time', () => {
    expect(sortSigns(toy.evidence).typeOf).toEqual(list.typeOf);
  });
});

describe('texts', () => {
  it('run from left to right, parted by space, with figures', () => {
    expect(student.layout.dir).toBe('ltr');
    expect(student.layout.space).toBeGreaterThan(0.13);
    expect(student.layout.space).toBeLessThan(0.3);
    const figures = [...student.layout.figures].map((t) => truly[t]![0]);
    expect(figures).toContain(-1);
    expect(figures).toContain(-2);
  });
  it('are read at once when one value changes', () => {
    const texts = Array.from({ length: 300 }, (_, i) => student.texts[i % student.texts.length]!);
    let n: Notebook = { ...emptyNotebook(), values: right };
    const at = performance.now();
    n = withValue(n, 5, { t: 'sound', form: parse('ba') });
    for (const t of texts) read(t, n, toy.evidence);
    expect(performance.now() - at).toBeLessThan(50);
  });
  it('stand in the notebook as they are meant', () => {
    const n: Notebook = { ...emptyNotebook(), values: right };
    const line = read(student.texts[0]!, n, toy.evidence)[0]!;
    const said = line.words.filter((w) => w.complete).map((w) => scholar(w.sound));
    const meant = toy.words[student.texts[0]!.piece]!.map((w) => w.key.split('-').map((s) => SYLLABLES[Number(s)]).join(''));
    expect(said.filter((x) => meant.includes(x)).length).toBeGreaterThan(0.6 * said.length);
    expect(literal(line, scholar)).not.toBe('');
  });
});

describe('the notebook', () => {
  it('does not let pencil go over ink', () => {
    const inked = withValue(emptyNotebook(), 3, { t: 'sound', form: 'x' }, 'ink');
    expect(withValue(inked, 3, { t: 'sound', form: 'y' }, 'pencil')).toBe(inked);
    expect(withValue(inked, 3, { t: 'sound', form: 'y' }, 'ink').values.get(3)!.value).toEqual({ t: 'sound', form: 'y' });
  });
});

describe('the weight of evidence', () => {
  const n: Notebook = { ...emptyNotebook(), values: right };
  it('is high for the true values and low for others', { timeout: 20000 }, () => {
    const w = weighWords(toy.evidence, student.texts, n);
    expect(w.found).toBeGreaterThan(w.chance[1]);
    expect(w.luck).toBe(0);
    const types = [...right.keys()].filter((t) => right.get(t)!.value.t === 'sound');
    const turned = new Map(right);
    types.forEach((t, i) => turned.set(t, right.get(types[(i * 7 + 3) % types.length]!)!));
    const wrong = weighWords(toy.evidence, student.texts, { ...n, values: turned });
    expect(wrong.found).toBeLessThan(w.found / 2);
    expect(wrong.luck).toBeGreaterThan(0.01);
  });
  it('is the same every time', { timeout: 20000 }, () => {
    expect(weighAll(toy.evidence, student.texts, n)).toEqual(weighAll(toy.evidence, student.texts, n));
  });
  it('knows sums', () => {
    const w = weighSums(student.texts, n);
    expect(w.found).toBe(w.of);
    expect(inWords(w)).toMatch(/^\d+ of \d+ lists/);
  });
  it('finds circles in what came before what', () => {
    const before = (a: string, b: string) => ({ t: 'before' as const, a, b, why: '' });
    expect(weighOrder([before('a', 'b'), before('b', 'c'), before('c', 'a')]).found).toBe(2);
    expect(weighOrder([before('a', 'b'), before('b', 'c'), before('a', 'c')]).found).toBe(3);
  });
});

describe('the student', () => {
  it('guesses a syllabary from the number of signs', () => {
    expect(student.kind().data.kind).toBe('syllabary');
  });
  it('solves the figures from totals', () => {
    const { values, sums, of } = student.numbers().data;
    expect(sums).toBe(of);
    for (const [t, n] of values) expect(truly[t]![0] === -1 ? 1 : 10).toBe(n);
    expect(values.size).toBe(2);
  });
  it('sees endings', () => {
    const real = new Set(['17', '20', '26']);
    const found = student.endings().data.slice(0, 3).map((d) => d.ending.split('-').map((t) => String(truly[Number(t)]![0])).join('-'));
    expect(found.filter((x) => real.has(x)).length).toBeGreaterThanOrEqual(2);
  });
  it('has the name of a mound among its candidates', () => {
    const by = student.names().data;
    let hits = 0;
    for (const m of [0, 1, 2]) {
      const name = toy.words.flat().find((w) => w.known === 160 - 1 - m)!.key;
      if (by.filter((x) => x.mound === m).some((x) => x.key.split('-').map((t) => truly[Number(t)]![0]).join('-') === name)) hits++;
    }
    expect(hits).toBe(3);
  });
  it('says that nothing would hold where no sign has a sound yet', () => {
    const t = student.tryThis({ chains: 2 });
    expect(t.data.equations.length).toBe(0);
    expect(t.sure).toBe(0);
  });
  it('reads words once two signs in three have a sound, and sees that the sounds are where they belong', () => {
    // Every syllable as the rhyme has it, that is as it is spoken today.
    const today = (s: number): string => LAWS.reduce((f, l) => apply(l, f), parse(SYLLABLES[s]!));
    const values: Notebook['values'] = new Map(truly.flatMap(([s], t) => (s < 0 || s % 3 === 0 ? [] : [[t, { value: { t: 'sound', form: today(s) }, hand: 'ink' }] as const])));
    const { data, why } = student.tryThis({ notebook: { ...emptyNotebook(), values }, chains: 2 });
    const really = new Map(toy.words.flat().map((w) => [w.key, w.known] as const));
    const right = data.equations.filter((q) => {
      const known = really.get(q.word.split('-').map((t) => truly[Number(t)]![0]).join('-'));
      return q.known === undefined ? known === 160 - 1 - q.mound! : known === q.known;
    });
    expect(data.equations.length).toBeGreaterThan(20);
    expect(right.length).toBeGreaterThan(0.8 * data.equations.length);
    expect(data.fit).toBeGreaterThan(Math.max(...data.dealt) + 30);
    expect(why[0]).toMatch(/goes together much better/);
    // What the student writes is in pencil, and what stands in ink stays.
    const n = jot({ ...emptyNotebook(), values }, data);
    for (const [t, v] of n.values) expect(v.hand).toBe(values.has(t) ? 'ink' : 'pencil');
    expect(n.equations.every((q) => q.hand === 'pencil')).toBe(true);
  });
  it('can say where to dig', () => {
    expect(student.whereNext().data.length).toBe(3);
    expect(textsOf(toy.evidence, list, 0).length).toBe(36);
  });
});
