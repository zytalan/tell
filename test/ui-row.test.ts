/** The signs as pupils learnt them, and what is laid along them. */
import { describe, expect, it } from 'vitest';
import type { Evidence, Piece, Specimen, Text, TypeId } from '../src/desk/types.ts';
import type { FullRow } from '../src/desk/rows.ts';
import type { DeskView } from '../src/game/types.ts';
import { Rng } from '../src/kernel/index.ts';
import { parse } from '../src/tongue/phon/ipa.ts';
import { similarity } from '../src/tongue/phon/index.ts';
import type { Form } from '../src/tongue/types.ts';
import { appearing, Ear } from '../src/ui/expedition/desk/ear.ts';
import { agreement, courseOf, exchange, given, grasp, headOf, layDown, lift, linesOf, lying, slide, type Course, type Laying } from '../src/ui/expedition/desk/laying.ts';
import { noted } from '../src/ui/expedition/desk/state.ts';
import { linesBack, wayDown } from '../src/ui/expedition/end/truth.ts';
import { onTheBeat } from '../src/ui/expedition/house/voice.ts';
import { byHeart } from '../src/ui/expedition/words.tsx';

/** Texts written by hand: a list per line, -1 for a sign that is gone. */
function desk(texts: TypeId[][][]): { e: Evidence; texts: Text[] } {
  const [specimens, pieces, out]: [Specimen[], Piece[], Text[]] = [[], [], []];
  texts.forEach((lines, piece) => {
    const text: Text = { piece, block: 0, mound: 0, words: [] };
    const ids = lines.map((types, line) => {
      const signs = types.map((t, i) => {
        const id = specimens.length;
        specimens.push({ id, piece, block: 0, line, place: i, glyph: { width: 0.8, strokes: [] }, legibility: t < 0 ? 0 : 1, box: { x0: i, y0: line, x1: i + 0.8, y1: line + 0.8 } });
        return id;
      });
      text.words.push({ signs, types, line, figure: false });
      return signs;
    });
    pieces.push({ id: piece, mound: 0, layer: 0, support: 'tablet', blocks: [{ upright: false, lines: ids }] });
    out.push(text);
  });
  return { e: { pieces, specimens, mounds: [{ id: 0 }], sources: [], words: [] }, texts: out };
}
const row = (signs: TypeId[], more: Partial<FullRow> = {}): FullRow => ({ script: 0, signs, breaks: [], from: [], same: [], met: signs.map(() => 1), ...more });
const forms = (line: string): Form[] => line.split(' ').map(parse);
const places = (l: Laying): string => l.at.map((x) => x.join('.')).join(' ');

describe('the row of a script', () => {
  const { e, texts } = desk([[[1, 2, 3], [4, 5]], [[2, 3, 4], [6]], [[9, 5, 6, 7]]]);
  const c = courseOf(e, texts, [row([1, 2, 3, 4, 5, 6, 7], { breaks: [3], same: [[4, 9]], from: [{ piece: 0, block: 0, at: 0 }, { piece: 1, block: 0, at: 1 }, { piece: 2, block: 0, at: 3 }] }), row([20, 21, 22, 23, 24]), row([30, 31])])!;

  it('has its lines, and stretches of which nobody knows where they belong', () => {
    expect(linesOf(c)).toEqual([[0, 3], [3, 7], [7, 12]]);
    expect(c.stretches).toEqual([0, 7]);
    // Two signs are no row.
    expect(c.signs).not.toContain(30);
  });

  it('says of each piece which of its signs it has', () => {
    expect(c.witnesses.map((w) => [w.piece, w.places])).toEqual([[0, [0, 1, 2, 3, 4]], [1, [1, 2, 3, 5]], [2, [3, 4, 5, 6]]]);
    expect(c.also.get(3)).toEqual([9]);
  });

  it('holds together where signs follow each other on pieces', () => {
    // 2 and 3 on two pieces; 4 and 5 on one, and on another with the other sign for 4.
    expect(c.joints.slice(0, 7)).toEqual([1, 2, 2, 2, 1, 1, 0]);
  });

  it('needs a row', () => expect(courseOf(e, texts, [row([1, 2, 3, -1, -1])])).toBeUndefined());
});

describe('a rhyme along the row', () => {
  const l = layDown([3, 2, 3]);

  it('begins with the first sign, one line after the other', () => {
    expect(places(l)).toBe('0.1.2 3.4 5.6.7');
    expect(l.grip).toEqual({ line: 0, beat: 0 });
  });

  it('is slid from the hand on, like a string', () => {
    const held = grasp(l, { line: 1 });
    expect(places(slide(held, 1, 20))).toBe('0.1.2 4.5 6.7.8');
    const beat = grasp(held, { beat: 1 });
    expect(places(slide(beat, 2, 20))).toBe('0.1.2 3.6 7.8.9');
    // Two beats may lie on one sign, but none passes another.
    expect(places(slide(beat, -5, 20))).toBe('0.1.2 3.3 4.5.6');
  });

  it('may hang over either end, but not leave the row', () => {
    expect(places(slide(l, -9, 20))).toBe('-2.-1.0 1.2 3.4.5');
    expect(places(slide(l, 50, 6))).toBe('5.6.7 8.9 10.11.12');
    expect(slide(l, 0, 6)).toBe(l);
  });

  it('comes back to where it was', () => {
    const held = grasp(l, { line: 1 });
    expect(places(slide(slide(held, 3, 20), -3, 20))).toBe(places(l));
  });

  it('lets lines change places within what they took up', () => {
    const x = exchange(l, 1);
    expect(places(x)).toBe('2.3.4 0.1 5.6.7');
    expect(x.order).toEqual([1, 0, 2]);
    expect(places(exchange(x, -1))).toBe(places(l));
    expect(exchange(l, -1)).toBe(l);
  });

  it('may miss a line, and gets it back', () => {
    const without = lift(l, 1);
    expect(without.aside).toEqual([1]);
    expect([...lying(without).keys()]).toEqual([0, 1, 2, 5, 6, 7]);
    expect(places(lift(without, 1))).toBe(places(l));
    // Meanwhile the last line has been moved to where it was: now there is room for it behind the first.
    const moved = slide(grasp({ ...without, grip: { line: 0, beat: 0 } }, { line: 1 }), -2, 20);
    expect(places(moved)).toBe('0.1.2 3.4 3.4.5');
    expect(places(lift(moved, 1))).toBe('0.1.2 3.4 5.6.7');
  });
});

describe('what would follow', () => {
  const c: Course = { signs: [1, 2, 3, -1, 5, 6, 1], lines: [0, 4], stretches: [0], also: new Map([[1, [12]]]), joints: [], witnesses: [] };
  const lines = [forms('ka ki'), forms('ku ke'), forms('ta ti na')];

  it('gives each sign its beat, and says which would have two', () => {
    const { gets, double } = given(c, layDown([2, 2, 3]), lines, 'whole');
    expect([...gets]).toEqual([[2, parse('ki')], [12, parse('ki')], [3, parse('ku')], [5, parse('ta')], [6, parse('ti')]]);
    expect([...double]).toEqual([[1, [parse('ka'), parse('na')]]]);
  });

  it('may take of a beat only what it begins with, as letters do of their names', () => {
    expect(given(c, layDown([2, 2, 3]), lines, 'first').gets.get(3)).toBe(parse('k'));
  });

  it('is laid beside what is written', () => {
    const { gets } = given(c, layDown([2, 2, 3]), lines, 'whole');
    const a = agreement({ values: new Map([[2, { value: { t: 'sound', form: parse('ki') }, hand: 'ink' }], [5, { value: { t: 'sound', form: parse('mu') }, hand: 'pencil' }]]) }, gets);
    expect([a.same, a.other, a.fresh]).toEqual([[2], [5], [12, 3, 6]]);
  });

  it('sees when the signs of a line begin alike', () => {
    const says = (all: string) => {
      const m = new Map(all.split(' ').map((x, i) => [i, x === '-' ? undefined : parse(x)] as const));
      return headOf([...m.keys()], (t) => m.get(t));
    };
    expect(says('ka ki - ku')).toBe(parse('k').charCodeAt(0));
    expect(says('ka ki - tu')).toBeUndefined();
    expect(says('ka - -')).toBeUndefined();
    expect(says('a i u')).toBeUndefined();
  });
});

describe('the ear', () => {
  const rng = Rng.of('ui', 'ear');
  const word = (n: number): Form => Array.from({ length: n }, () => parse(rng.pick(['p', 't', 'k', 's', 'm', 'n', 'l', 'r', 'b', 'g']) + rng.pick(['a', 'i', 'u', 'e']))).join('');
  const known = Array.from({ length: 160 }, () => word(1 + rng.int(3)));
  const ear = new Ear(known.map((form, id) => ({ form, known: id })));

  it('hears what the scales of the desk hear', () => {
    // As `weighWords` has it, without any haste.
    const asked = (a: Form, b: Form): number => Math.min(0.96, 0.7 + 1 / Math.min(a.length, b.length));
    const alike = (a: Form, b: Form): boolean => similarity(a, b) >= asked(a, b);
    const list = [...new Set(known)].filter((k) => k.length >= 3);
    let hits = 0;
    for (let i = 0; i < 300; i++) {
      const f = i % 2 ? word(2 + rng.int(2)) : rng.pick(known) + (rng.chance(0.5) ? word(1) : '');
      const plain = f.length < 3 ? [] : list.filter((k) => (Math.abs(k.length - f.length) <= 3 && alike(f, k)) || (f.length > k.length + 1 && k.length >= 4 && alike(f.slice(0, k.length), k)));
      hits += plain.length;
      expect(ear.hears(f).map((h) => ear.word(h.k).form)).toEqual(plain);
    }
    expect(hits).toBeGreaterThan(100);
  });

  it('counts words of the lists, not forms of the texts, and says what chance would do', () => {
    const [a, b] = known.filter((k) => k.length === 6);
    const sounds = [...a!, ...b!].reduce<string[]>((out, ch, i) => (i % 2 ? (out[out.length - 1] += ch) : out.push(ch), out), []);
    const gets = new Map(sounds.map((f, i) => [i, f] as const));
    const texts = [[0, 1, 2], [3, 4, 5], [3, 4, 5, 0], [0, 9]];
    const { weight, hits } = appearing(ear, texts, new Map(), gets);
    expect(weight.of).toBe(3);
    expect(weight.found).toBeGreaterThanOrEqual(2);
    expect(hits.map((h) => h.like.form)).toEqual(expect.arrayContaining([a, b]));
    expect(weight.chance[0]).toBeLessThanOrEqual(weight.chance[1]);
  });
});

describe('two scripts', () => {
  const d = { signs: { types: [0, 1, 2, 3, 4, 5].map((id) => ({ id, name: String(id), script: id < 3 ? 0 : 1, members: [] })), of: [] }, values: [], pairs: [], meanings: [], endings: [], equations: [], laws: [], facts: [] } as unknown as DeskView;
  const ka = { t: 'sound', form: parse('ka') } as const;

  it('share what is written under a sign of the one', () => {
    const one = noted(noted(d, { t: 'pair', pairs: [[0, 3], [1, 4]] })!, { t: 'value', type: 3, value: ka, hand: 'pencil' })!;
    expect(one.values.map((v) => v.type).sort()).toEqual([0, 3]);
    const parted = noted(one, { t: 'unpair', type: 0 })!;
    expect(parted.pairs).toEqual([[1, 4]]);
    // What was written stays with both.
    expect(parted.values).toHaveLength(2);
  });

  it('lay another sign beside one in the place of the first', () => {
    const one = noted(noted(d, { t: 'pair', pairs: [[0, 3]] })!, { t: 'pair', pairs: [[0, 4]] })!;
    expect(one.pairs).toEqual([[0, 4]]);
  });

  it('take over the value of the one that has it', () => {
    const one = noted(noted(d, { t: 'value', type: 4, value: ka, hand: 'ink' })!, { t: 'pair', pairs: [[1, 4]] })!;
    expect(one.values.find((v) => v.type === 1)).toMatchObject({ value: ka, hand: 'ink' });
  });
});

describe('what is said by heart', () => {
  it('has a name that goes into a sentence', () => {
    expect(byHeart('What one jumps to.')).toBe('what one jumps to');
    expect(byHeart('How one counts the sheep. It has no words. 12.')).toBe('how one counts the sheep');
  });

  it('is said on its beats, with a breath at the end of a line', () => {
    const { words, beats, pauses } = onTheBeat([forms('ka kiku'), forms('a')]);
    expect(words).toHaveLength(3);
    // One beat for one syllable, the same for two: each of them has half of it.
    expect(beats).toEqual([1, 0.5, 0.5, 1]);
    expect(pauses[1]).toBeGreaterThan(pauses[0]!);
    expect(pauses).toHaveLength(3);
  });

  it('finds the line it comes from, though lines were lost and two have changed places', () => {
    const was = ['u yu mur ru', 'i ti tə tu', 'bi tə a tin', 'ɲi el u fə', 'un ru la', 'jan he po fi', 'si lul hi hə'].map(forms);
    expect(linesBack(['u u bur ru', 'i ti ti tu', 'ibidi a tili', 'uli ru ila', 'ali ivo i fi', 'si iluli i i'].map(forms), was)).toEqual([0, 1, 2, 4, 5, 6]);
    expect(linesBack(['i ti ti tu', 'u u bur ru', 'ibidi a tili'].map(forms), was)).toEqual([1, 0, 2]);
    // What sounds like none of them hangs on none of them.
    expect(linesBack(['u u bur ru', 'ŋŋŋŋŋŋŋŋŋŋ'].map(forms), was)).toEqual([0, undefined]);
  });

  it('has a way that is told by its years, and ends with today', () => {
    const way = ['In 5875 the children sang the signs in a row.', 'From then on they had it from each other.', 'It was said to jump to.', 'Of the seventy signs forty-five are left after twenty-five centuries.', 'Two lines have changed places.', 'About 7975 a stretch of it had come to sound like wool.'];
    expect(wayDown(way)).toEqual([
      { when: '5875', text: 'The children sang the signs in a row. From then on they had it from each other. It was said to jump to.' },
      { when: 'about 7975', text: 'A stretch of it had come to sound like wool.' },
      { when: 'today', text: 'Of the seventy signs forty-five are left after twenty-five centuries. Two lines have changed places.' },
    ]);
    expect(wayDown(['In 5825 letters from Weir still began with it: "May the two protect you."', 'After that they only said it.', 'In twenty centuries nothing of it has been lost.'])).toEqual([
      { when: '5825', text: 'Letters from Weir still began with it:', quotes: 'May the two protect you.' },
      { when: '', text: 'After that they only said it.' },
      { when: 'today', text: 'In twenty centuries nothing of it has been lost.' },
    ]);
    expect(wayDown(['Until 6100 they spoke a language of their own. These are its numbers.'])[0]).toMatchObject({ when: 'until 6100', text: 'They spoke a language of their own. These are its numbers.' });
  });
});
