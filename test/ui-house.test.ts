/**
 * The quiet pages as far as they can be tried without a browser: the rhythm of an evening, what one asks for, the notebook, letters,
 * chances that are always a hundred, and what the last pages work out of the truth.
 */
import { describe, expect, it } from 'vitest';
import { Rng as Kernel } from '../src/kernel/index.ts';
import type { ChronicleReveal, LetterView, MoundView, Reveal, View } from '../src/game/types.ts';
import type { AskedFor } from '../src/game/types.ts';
import type { Line, Portrait } from '../src/speaker/types.ts';
import { even, hundred, notesAbout, placesOf, pull, verdict } from '../src/ui/expedition/end/chances.ts';
import { curve, dugMost, misplaced, planOf, spokeIn, turns } from '../src/ui/expedition/end/truth.ts';
import { askedBefore, heartOf, inShort, noted, sentence, winters } from '../src/ui/expedition/house/asking.ts';
import { pagesOf } from '../src/ui/expedition/house/book.tsx';
import { further, lasts, rowsOf, upTo, type Part } from '../src/ui/expedition/house/scene.ts';
import { headOf, howSure, inPrint, onTop, pile, SURE, unread } from '../src/ui/expedition/letters/letters.ts';
import { typeset } from '../src/ui/expedition/words.tsx';
import { format, parse } from '../src/ui/router.ts';

const fork = (name: string): (() => number) => {
  const r = Kernel.of('ui-house', name);
  return () => r.u32() / 2 ** 32;
};
const line = (who: Line['who'], text: string, ...said: string[][]): Line => ({ who, text, ...(said.length > 0 ? { said } : {}) }) as Line;
const plain = (parts: readonly Part[]): string => parts.map((p) => (typeof p === 'string' ? p : `<${p.words.join(' ')}>`)).join('');

describe('the rhythm of an evening', () => {
  const evening = [
    line('room', 'The dog looks up and lies down again.'),
    line('speaker', 'Sit. The other chair, that one is broken.'),
    line('you', 'How do you say river?'),
    line('speaker', '{0}. One says it when one comes to it. {1}.', ['aba'], ['aba', 'keto', 'ra']),
    line('speaker', '{0}. The river has taken the boat. That is what my aunt said ... twice.', ['aba', 'keto', 'ra']),
    line('room', 'The clock in the next room strikes. It is wrong.'),
  ];
  const rows = rowsOf({ lines: evening });

  it('loses nothing of what is said', () => {
    for (const [n, l] of evening.entries()) {
      const told = rows.filter((r) => r.line === n).flatMap((r) => r.breaths.map((b) => plain(b.parts))).join(' ');
      expect(told).toBe(typeset(l.text).replace(/\{(\d)\}/g, (_, i: string) => `<${l.said![Number(i)]!.join(' ')}>`));
    }
  });

  it('gives a sentence of the language a line of its own, with one sentence under it', () => {
    const verses = rows.filter((r) => r.kind === 'verse');
    expect(verses.map((r) => r.breaths.map((b) => plain(b.parts)))).toEqual([['<aba keto ra>.'], ['<aba keto ra>.', 'The river has taken the boat.']]);
    // What is said after that goes on in prose, and three points are no end.
    expect(plain(rows.find((r) => r.line === 4 && r.kind === 'prose')!.breaths[0]!.parts)).toBe('That is what my aunt said … twice.');
  });

  it('is quiet before what one sees, and longer after a question than between two sentences', () => {
    const first = (n: number) => rows.find((r) => r.line === n && r.first)!.breaths[0]!.quiet;
    expect(first(5)).toBeGreaterThan(first(3));
    expect(first(1)).toBeGreaterThan(first(3));
    expect(first(3)).toBeGreaterThan(rows.find((r) => r.line === 1)!.breaths[1]!.quiet);
    expect(lasts(rows)).toBeGreaterThan(15000);
    expect(lasts(rows)).toBeLessThan(45000);
  });

  it('goes on by whole rows and comes to an end', () => {
    const all = upTo(rows, rows.length - 1);
    const seen: number[] = [];
    for (let come = 0; come < all; ) {
      const next = further(rows, come);
      expect(next).toBeGreaterThan(come);
      seen.push((come = next));
    }
    expect(seen).toEqual(rows.map((_, i) => upTo(rows, i)));
    // In the middle of a row the rest of this row comes, and not the next one.
    const long = rows.findIndex((r) => r.breaths.length > 1);
    expect(further(rows, upTo(rows, long) - 1)).toBe(upTo(rows, long));
    expect(further(rows, all)).toBe(all);
  });
});

describe('what is said by heart in an evening', () => {
  const lines = [['aba', 'ke', 'to'], ['ra', 'ra']];
  const evening = [
    line('speaker', 'Everybody said it: {0}. {1}. And on like that, and faster.', ...lines),
    line('you', 'The one for the rope?'),
    line('speaker', '{0}.', lines[0]!),
    line('speaker', '{0}.', lines[1]!),
    line('speaker', '{0}. That one has corners.', ['aba', 'ra']),
  ];
  const rows = rowsOf({ lines: evening, told: { rhymes: [{ which: 'row', lines, says: 'What one jumps to.' }] } });

  it('is set line by line, a word for each beat, and nothing is taken for its meaning', () => {
    expect(rows.map((r) => r.kind)).toEqual(['prose', 'rhyme', 'rhyme', 'prose', 'prose', 'rhyme', 'rhyme', 'verse']);
    expect(rows.filter((r) => r.kind === 'rhyme').every((r) => r.breaths.length === 1)).toBe(true);
    expect(plain(rows[3]!.breaths[0]!.parts)).toBe('And on like that, and faster.');
    // What else is said in the language still has its meaning under it.
    expect(rows.at(-1)!.breaths).toHaveLength(2);
  });

  it('keeps its beat: as long as it has beats, and a breath between two lines', () => {
    const [a, b] = rows.filter((r) => r.kind === 'rhyme');
    expect(a!.breaths[0]!.takes).toBeGreaterThan(b!.breaths[0]!.takes);
    expect(b!.breaths[0]!.quiet).toBeLessThan(500);
  });

  it('can be asked for again by the name they gave it', () => {
    const who = { sex: 'm' } as Portrait;
    const again: AskedFor = { t: 'again', which: 'row' };
    const s = sentence(again, who, { story: 0, heart: heartOf({ rhymes: [{ which: 'row', lines, says: 'What one jumps to.' }] }, 'row') });
    expect(`${s.begins} ${s.ends}${s.stop}`).toBe('Tonight you ask to hear what one jumps to again.');
    expect(inShort(again, 0, 'what one jumps to')).toBe('what one jumps to, again');
    expect(askedBefore([{ when: { year: 1, evening: 0 }, asked: again, scene: { lines: [], told: { words: [], names: [] } } }] as never).again).toEqual(new Set(['row']));
  });
});

describe('what one asks for', () => {
  const who = (sex: 'f' | 'm') => ({ sex, called: 'Aba' }) as Portrait;
  const all: AskedFor[] = [
    { t: 'words', topic: 'river' }, { t: 'sentence', sentence: 0, changes: [] }, { t: 'names', of: 'hills' as never }, { t: 'reading', piece: 3, block: 0 }, { t: 'story' }, { t: 'write', script: 0 }, { t: 'book' }, { t: 'show', types: [1, 2] }, { t: 'sit' },
  ];
  it('is always a whole sentence, about her or about him', () => {
    for (const asked of all)
      for (const sex of ['f', 'm'] as const) {
        const s = sentence(asked, who(sex), { story: 0, piece: 'the clay tablet from Kahubo' });
        const text = `${s.begins} ${s.ends}${s.stop}`;
        expect(text).toMatch(/^Tonight you .+[.?]$/);
        expect(text).not.toMatch(/undefined|\{|!/);
        if (sex === 'f') expect(text).not.toMatch(/\b(him|his)\b/);
        else expect(text).not.toMatch(/\bher\b/);
        expect(inShort(asked, 0).length).toBeGreaterThan(2);
      }
  });

  it('lists the evenings by winter, in their order', () => {
    const e = (year: number, evening: number, asked: AskedFor) => ({ when: { year, evening }, asked, scene: { lines: [], told: {} } });
    const v = { speaker: { evenings: [e(1, 0, all[0]!), e(1, 1, all[4]!), e(3, 0, all[4]!)] } } as unknown as View;
    expect(winters(v).map((w) => [w.year, w.evenings.map((x) => x.index)])).toEqual([[1, [0, 1]], [3, [2]]]);
  });

  it('notes nothing where nothing was told', () => {
    expect(noted({ words: [], names: [] } as never)).toEqual([]);
  });
});

describe('the school notebook', () => {
  it('fills page after page and leaves a line where another evening began', () => {
    const r = fork('book');
    for (let n = 0; n < 200; n++) {
      const entries = Array.from({ length: 1 + Math.floor(r() * 60) }, (_, i) => ({ written: `w${i}`, means: `m${i}`, ...(r() < 0.12 ? { fresh: true as const } : {}) }));
      const pages = pagesOf(entries, 12);
      expect(pages.every((p) => p.length === 12)).toBe(true);
      const flat = pages.flat();
      expect(flat.filter((x) => x !== undefined)).toEqual(entries);
      // An empty line stands only before a fresh jotting or after the last one.
      const last = flat.lastIndexOf(entries.at(-1));
      flat.forEach((x, i) => {
        if (x === undefined && i < last) expect(flat[i + 1]?.fresh).toBe(true);
      });
    }
  });
});

describe('letters', () => {
  const letters = [
    { id: 0, year: 1, from: 'institute' }, { id: 1, year: 2, from: 'rival' }, { id: 2, year: 2, from: 'institute' }, { id: 3, year: 2, from: 'teacher' },
  ].map((l) => ({ ...l, text: [] })) as LetterView[];
  it('have the number of the office, if they come from an office', () => {
    expect(letters.map((l) => headOf(letters, l).no)).toEqual([1, undefined, 2, undefined]);
    expect(headOf(letters, letters[2]!).date).toBe('Second spring');
  });
  it('lie on each other, the newest on top or the one that was pulled out', () => {
    expect(pile(letters, undefined).top?.id).toBe(3);
    expect(pile(letters, 1)).toMatchObject({ top: { id: 1 }, under: [{ id: 0 }, { id: 2 }, { id: 3 }] });
    expect(pile([], undefined)).toEqual({ top: undefined, under: [] });
  });
  it('are read from the office on, and after that what is left of the same spring', () => {
    expect(onTop(letters, new Set())).toBe(2);
    expect(onTop(letters, new Set([2]))).toBe(3);
    expect(onTop(letters, new Set([2, 3]))).toBe(1);
    expect(onTop(letters, new Set([1, 2, 3]))).toBe(2);
    expect(unread(letters, new Set([2])).map((l) => l.id)).toEqual([1, 3]);
    expect(onTop([], new Set())).toBeUndefined();
    expect(unread([], new Set())).toEqual([]);
  });
  it('are answered as surely as one says', () => {
    for (const [x, words] of SURE) expect(howSure(x)).toBe(words);
    expect(howSure(0)).toBe('a guess');
    expect(howSure(1)).toBe('I would swear to it');
    const p = (year: number) => ({ year, what: { t: 'order', layers: [], sure: 0.5 }, text: { text: 'x' } });
    expect(inPrint({ published: [p(1), p(3), p(3)] } as never).map((y) => [y.year, y.papers.length])).toEqual([[1, 1], [3, 2]]);
  });
});

describe('seven answers', () => {
  it('are a hundred together, whichever line is drawn', () => {
    const r = fork('pull');
    for (let n = 0; n < 500; n++) {
      let chances = even(2 + Math.floor(r() * 6));
      for (let k = 0; k < 8; k++) {
        const i = Math.floor(r() * chances.length);
        const to = r() < 0.15 ? 1 : r() < 0.2 ? 0 : r();
        const now = pull(chances, i, to);
        expect(now[i]).toBeCloseTo(to, 9);
        expect(now.every((x) => x >= 0)).toBe(true);
        expect(now.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
        const shown = hundred(now);
        expect(shown.reduce((a, b) => a + b, 0)).toBe(100);
        shown.forEach((x, j) => expect(Math.abs(x - 100 * now[j]!)).toBeLessThan(1));
        // The others keep their proportion.
        const rest = chances.reduce((a, b, j) => (j === i ? a : a + b), 0);
        if (rest > 1e-6 && to < 1) now.forEach((x, j) => j !== i && expect(x / (1 - to)).toBeCloseTo(chances[j]! / rest, 6));
        chances = now;
      }
    }
  });
  it('are called by what they are', () => {
    expect(verdict(even(5))).toBe('no idea');
    expect(verdict([0.95, 0.03, 0.02])).toBe('as good as certain');
    expect(verdict([0.5, 0.45, 0.05])).toBe('one of two');
    expect(verdict([0.6, 0.1, 0.1, 0.1, 0.1])).toBe('rather this than that');
  });
  it('have beside them what lies at the places they name', () => {
    const m = (no: number, name: string, pits: number) => ({ no, id: no, name, pits: Array.from({ length: pits }) }) as unknown as MoundView;
    const v = { mounds: [m(1, 'aba', 2), m(2, 'keto', 0), m(12, 'ra', 1)] };
    const q = { text: { text: '{0}', said: ['keto'] }, options: [{ text: '{0}', said: ['ra'] }, { text: '{0}', said: ['aba'] }] };
    expect(placesOf(v, q).map((x) => x.no)).toEqual([2, 12, 1]);
    expect(placesOf(v, { ...q, text: { text: '{0} {1}', said: ['keto', 'aba'] } }, 2).map((x) => x.no)).toEqual([2, 1]);
    const facts = [{ t: 'note', text: '2/IV burnt' }, { t: 'note', text: '12/IV burnt' }, { t: 'before', a: '1/II', b: '1/I', why: '' }] as const;
    expect(notesAbout(facts, [{ no: 2, called: 'Keto' }])).toEqual({ here: [facts[0]], others: [facts[1], facts[2]] });
  });
});

describe('the last pages', () => {
  const layer = (label: string, from: number, to: number, what = 'lived in') => ({ label, from, to, what });
  it('have no page for what there is not', () => {
    const r = { questions: [{}, {}], signs: [], chronicle: [], story: [], fates: [], recorders: [{ source: 0, notes: [] }] } as unknown as Reveal;
    expect(turns(r).map((t) => t.chapter)).toEqual(['The answers', 'The questions', 'The questions', 'The house', 'What is left']);
    expect(turns({ ...r, story: [{ told: '', was: '' }], fates: [{ question: 0, text: '' }] }).map((t) => t.chapter).slice(3)).toEqual(['The story', 'The papers', 'The house', 'What is left']);
    // What the writer of a notebook did not hear stands on the same page as the papers.
    expect(turns({ ...r, recorders: [{ source: 0, notes: ['Writes long vowels and short ones alike.'] }] }).map((t) => t.chapter).slice(3)).toEqual(['The papers', 'The house', 'What is left']);
  });
  it('take only those layers for misplaced that cannot have lain there', () => {
    const right = [layer('I', 500, 900), layer('II', 300, 520), layer('III', 300, 300), layer('IV', 100, 310)];
    expect([...misplaced(right)]).toEqual([]);
    expect([...misplaced([right[3]!, right[0]!, right[1]!])]).toEqual([0]);
    const r = fork('layers');
    for (let n = 0; n < 200; n++) {
      const layers = Array.from({ length: 3 + Math.floor(r() * 20) }, (_, i) => { const from = Math.floor(r() * 1000); return layer(String(i), from, from + Math.floor(r() * 200)); });
      const out = misplaced(layers);
      const left = layers.filter((_, i) => !out.has(i));
      left.forEach((a, i) => left.slice(i + 1).forEach((b) => expect(a.to >= b.from).toBe(true)));
    }
  });
  it('lead back to the town on which most was dug, in a year in which people lived there', () => {
    const v = { mounds: [{ pits: [{ contexts: [1] }] }, { pits: [{ contexts: [1, 2, 3] }] }], contexts: [], layers: [{ label: '2/I', contexts: [1, 2, 3, 4] }, { label: '2/II', contexts: [5, 6] }] } as unknown as View;
    const chronicle = [{ mound: 0, town: 7, layers: [layer('1/I', 1, 2)] }, { mound: 1, town: 9, layers: [layer('2/I', 5000, 8000, 'grass'), layer('2/II', 100, 200)] }] as unknown as ChronicleReveal[];
    expect(dugMost(v, chronicle)).toMatchObject({ town: { town: 9 }, year: 150 });
    expect(dugMost(v, [])).toBeUndefined();
  });
  it('draw a mound as it lies and no square more', () => {
    const r = fork('plan');
    for (let n = 0; n < 60; n++) {
      const [w, h] = [3 + Math.floor(r() * 20), 3 + Math.floor(r() * 20)];
      const relief = Array.from({ length: w * h }, () => (r() < 0.5 ? 0 : r() * 6));
      const { rows, box } = planOf({ w, h, relief });
      const in_ = new Set(rows.flatMap(([x, y, len]) => Array.from({ length: len }, (_, i) => y * w + x + i)));
      relief.forEach((z, i) => expect(in_.has(i)).toBe(z > 0.25));
      rows.forEach(([x, y, len]) => expect(x >= box[0] && y >= box[1] && x + len <= box[0] + box[2] && y < box[1] + box[3]).toBe(true));
    }
  });
  it('bring the curve down step by step', () => {
    const points: [number, number][] = [[0, 100], [50, 40], [80, 2], [90, 1], [95, 0]];
    expect(curve(points, 50, 100, 40, true)).toBe('M0.00 0.00H60.00V95.00H80.00V97.50H90.00V100.00');
    expect(curve(points, 0, 100, 100, false).split('L')).toHaveLength(5);
    expect([0, 49, 50, 94, 200].map((y) => spokeIn(points, y))).toEqual([100, 100, 40, 1, 0]);
  });
});

it('a prepared game is named in the address', () => {
  const a = parse('#/dig/a/house?from=a-2-winter');
  expect(a).toMatchObject({ page: 'dig', place: 'house', from: 'a-2-winter' });
  expect(parse(format(a))).toEqual(a);
  expect(parse('#/dig/a/house?from=../../etc')).not.toHaveProperty('from');
});
