/**
 * Lines, words and marks as the desk finds them where scribes part their words with a stroke instead of space, and where
 * they write their vowels as small marks around the letters.
 */
import { describe, expect, it } from 'vitest';
import { layoutOf, sortSigns, textsOf, type Evidence, type Piece, type Specimen, type SpecimenId } from '../src/desk/index.ts';
import { seatsIn } from '../src/desk/texts.ts';
import { Rng } from '../src/kernel/index.ts';
import { bounds } from '../src/script/draw.ts';
import { hand } from '../src/script/hand.ts';
import { pictogram, PICTOGRAMS } from '../src/script/pictograms.ts';
import { asMadeWith } from '../src/script/tools.ts';
import type { Glyph } from '../src/script/types.ts';

const STROKE: Glyph = { width: 0.25, strokes: [{ pts: [0.12, 0.1, 0.12, 0.9], curve: false }] };
const DOT: Glyph = { width: 0.24, strokes: [{ pts: [0.12, 0.5], curve: false, dot: 0.1 }] };
const LINE: Glyph = { width: 0.8, strokes: [{ pts: [0.1, 0.5, 0.7, 0.5], curve: false }] };

/** A mark of a vowel: what it looks like and where it sits. The dot over, the dot under and the dot between words look alike. */
const VOWELS = [[DOT, 'over'], [DOT, 'under'], [LINE, 'over'], [STROKE, 'beside']] as const;

interface Written {
  evidence: Evidence;
  /** Per specimen what it is: a letter, a mark (`over dot` and so on), or what parts two words. */
  what: string[];
  /** The words of all texts, in order, as specimens. */
  words: SpecimenId[][];
}

/**
 * Twenty texts of fourteen letters: nine consonants and five vowels that take turns, or consonants alone where the vowels are
 * marks. Everything stands at the same distance, and only the divider parts the words.
 */
function written(seed: string, divider: Glyph, marks: boolean): Written {
  const rng = Rng.of('alphabet', seed);
  const letters = rng.fork('letters').sample(Object.keys(PICTOGRAMS), 14).map((n) => asMadeWith(pictogram(n)!.glyph, 'chisel'));
  const lexicon = Array.from({ length: 70 }, (_, i) => {
    const r = rng.fork('word', i);
    const first = r.int(2);
    return Array.from({ length: 2 + r.int(4) }, (_, at) => ({ letter: marks ? r.int(14) : (first + at) % 2 === 0 ? r.int(9) : 9 + r.int(5), vowel: marks && r.chance(0.7) ? r.int(4) : -1 }));
  });
  const specimens: Specimen[] = [], what: string[] = [], words: SpecimenId[][] = [];
  const pieces = Array.from({ length: 20 }, (_, piece): Piece => {
    const r = rng.fork('text', piece), scribe = { training: 0.8, care: r.range(0.6, 0.95), hand: `hand ${piece % 5}` };
    const lines = Array.from({ length: 7 }, (_, line) => {
      const ids: SpecimenId[] = [], top = line * (marks ? 1.51 : 1.34);
      let x = 0;
      const put = (g: Glyph, at: number, y: number, size: number, name: string): number => {
        const made = hand(g, scribe, r.fork(line, ids.length)), b = bounds(made), id = specimens.length;
        ids.push(id);
        specimens.push({ id, piece, block: 0, line, place: ids.length - 1, glyph: made, legibility: 1, box: { x0: at + b.x0 * size, y0: top + y + b.y0 * size, x1: at + b.x1 * size, y1: top + y + b.y1 * size } });
        what.push(name);
        return at + g.width * size;
      };
      for (let k = 0; k < 5; k++) {
        if (k > 0) x = put(divider, x, 0, 1, 'divider') + 0.13;
        const word: SpecimenId[] = [];
        for (const { letter, vowel } of lexicon[r.int(70)]!) {
          const size = marks ? 0.66 : 1, from = x;
          word.push(specimens.length);
          x = put(letters[letter]!, from, (1 - size) / 2, size, `letter ${letter}`);
          if (vowel >= 0) {
            const [g, seat] = VOWELS[vowel]!, wide = g.width * 0.36, middle = Math.max(from, (from + x - wide) / 2);
            word.push(specimens.length);
            const end = put(g, seat === 'beside' ? x + 0.04 : middle, seat === 'over' ? -0.15 : seat === 'under' ? 0.79 : 0.32, 0.36, `${seat} ${vowel}`);
            x = Math.max(x, end);
          }
          x += 0.13;
        }
        words.push(word);
      }
      return ids;
    });
    // The desk is not told which marks were made for which line: they come in the order in which they lie on the stone.
    const rows = new Map<number, SpecimenId[]>();
    for (const id of lines.flat()) { const row = Math.round((specimens[id]!.box.y0 + specimens[id]!.box.y1) * 4); rows.set(row, [...(rows.get(row) ?? []), id]); }
    return { id: piece, mound: 0, layer: 0, support: 'stela', blocks: [{ upright: false, lines: [...rows].sort((a, b) => a[0] - b[0]).map(([, ids]) => ids) }] };
  });
  return { evidence: { pieces, specimens, mounds: [{ id: 0, name: '' }], sources: [], words: [] }, what, words };
}

/** What most drawings of a type are, and the share of all words that were found whole. */
function found({ evidence, what, words }: Written): { dividers: string[]; whole: number; kinds: Map<string, number>; pure: number } {
  const list = sortSigns(evidence), layout = layoutOf(evidence, list, 0), texts = textsOf(evidence, list, 0, layout);
  const kinds = new Map<string, number>();
  let pure = 0;
  const main = list.types.map((t) => {
    const n = new Map<string, number>();
    for (const m of t.members) n.set(what[m]!, (n.get(what[m]!) ?? 0) + 1);
    const [name, k] = [...n].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    kinds.set(name, (kinds.get(name) ?? 0) + 1);
    pure += k;
    return name;
  });
  const seen = new Set(texts.flatMap((t) => t.words.map((w) => w.signs.join())));
  return { dividers: [...layout.dividers].map((t) => main[t]!), whole: words.filter((w) => seen.has(w.join())).length / words.length, kinds, pure: pure / what.length };
}

describe('words that are not parted by space', () => {
  it('are parted by the stroke that stands between them, though it looks like a letter', () => {
    const { dividers, whole } = found(written('one', STROKE, false));
    expect(dividers).toEqual(['divider']);
    expect(whole).toBeGreaterThan(0.95);
  });
  it('are parted by the dot', () => {
    const { dividers, whole } = found(written('two', DOT, false));
    expect(dividers).toEqual(['divider']);
    expect(whole).toBeGreaterThan(0.95);
  });
});

describe('small marks around the letters', () => {
  const text = written('three', DOT, true);
  it('belong to their letter, over it, under it or beside it', () => {
    let right = 0, all = 0;
    for (const p of text.evidence.pieces) {
      const seats = seatsIn(text.evidence, p.blocks[0]!);
      for (const id of p.blocks[0]!.lines.flat()) {
        all++;
        if ((seats.get(id) ?? 'free') === (/^(over|under|beside)/.exec(text.what[id]!)?.[0] ?? 'free')) right++;
      }
    }
    expect(right / all).toBeGreaterThan(0.97);
  });
  it('are signs of their own, also where they look like what parts the words', () => {
    const { dividers, whole, kinds, pure } = found(text);
    expect(pure).toBeGreaterThan(0.95);
    for (const name of ['divider', 'over 0', 'under 1', 'over 2', 'beside 3']) expect(kinds.get(name), name).toBeGreaterThan(0);
    expect(dividers).toEqual(['divider']);
    expect(whole).toBeGreaterThan(0.9);
  });
});
