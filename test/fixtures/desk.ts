/**
 * A small dig without a world: a made-up syllabary, a made-up language, and its daughter as somebody speaks it two sound
 * laws and some losses later. The desk sees what it would see of a real one.
 */
import type { Evidence, Piece, Specimen, SpecimenId } from '../../src/desk/index.ts';
import { Rng } from '../../src/kernel/index.ts';
import { asMadeWith } from '../../src/script/tools.ts';
import { bounds } from '../../src/script/draw.ts';
import { hand } from '../../src/script/hand.ts';
import { pictogram, PICTOGRAMS } from '../../src/script/pictograms.ts';
import { apply, parse } from '../../src/tongue/phon/index.ts';
import type { Glyph } from '../../src/script/types.ts';

const C = ['p', 't', 'k', 'm', 'n', 's', 'l', 'r', 'b', 'd'];
const V = ['a', 'i', 'u', 'e'];
export const SYLLABLES: readonly string[] = [...V, ...C.flatMap((c) => V.map((v) => c + v))];
export const LAWS = ['p t k > b d g / V_V', 's > h / #_', 'u > o / _#'];

export interface Toy {
  evidence: Evidence;
  /** Per specimen the number of its syllable, or -1 for a stroke of a figure and -2 for a ten. */
  sign: number[];
  /** The true words of each piece, as known word (or -1). */
  words: { key: string; known: number }[][];
}

/** `pieces` texts of about forty words. Every text is a list of sentences and ends with some figures and their total. */
export function toyDig(seed: string, pieces: number, vocabulary = 160): Toy {
  const rng = Rng.of('toy', seed);
  const names = Object.keys(PICTOGRAMS);
  const shapes: Glyph[] = rng.fork('shapes').sample(names, SYLLABLES.length + 1).map((n) => asMadeWith(pictogram(n)!.glyph, 'chisel'));
  const stroke: Glyph = { width: 0.25, strokes: [{ pts: [0.12, 0.1, 0.12, 0.9], curve: false }] };
  const words = Array.from({ length: vocabulary }, (_, i) => {
    const r = rng.fork('word', i);
    const n = 2 + r.weighted([3, 5, 2]);
    return Array.from({ length: n }, (_, k) => (k > 0 && r.chance(0.95) ? 4 + r.int(40) : r.int(44)));
  });
  const endings = [[], [], [], [4 + 3 * 4 + 1], [4 + 4 * 4], [4 + 5 * 4 + 2]];
  const formOf = (w: readonly number[]): string => parse(w.map((s) => SYLLABLES[s]!).join(''));
  const now = (w: readonly number[]): string => LAWS.reduce((f, l) => apply(l, f), formOf(w));
  const place = 5;
  const specimens: Specimen[] = [];
  const sign: number[] = [];
  const all: Toy['words'] = [];
  const list: Piece[] = Array.from({ length: pieces }, (_, piece) => {
    const r = rng.fork('piece', piece);
    const scribe = { training: 0.8, care: r.range(0.5, 0.95), hand: `hand ${piece % 7}` };
    const mound = piece % 3;
    const mine: Toy['words'][number] = [];
    const lines: SpecimenId[][] = [];
    const line = (items: { signs: number[]; known: number }[]): void => {
      const ids: SpecimenId[] = [];
      let x = 0;
      items.forEach((w, k) => {
        if (k > 0) x += 0.3;
        w.signs.forEach((s, j) => {
          if (j > 0) x += 0.13;
          const g = hand(s === -1 ? stroke : shapes[s === -2 ? SYLLABLES.length : s]!, scribe, r.fork('sign', lines.length, k, j));
          const b = bounds(g);
          ids.push(specimens.length);
          specimens.push({ id: specimens.length, piece, block: 0, line: lines.length, place: ids.length - 1, glyph: g, legibility: 1, box: { x0: x, y0: lines.length * 1.3 + b.y0, x1: x + b.x1 - b.x0, y1: lines.length * 1.3 + b.y1 } });
          sign.push(s);
          x += b.x1 - b.x0;
        });
        if (w.known !== -2) mine.push({ key: w.signs.join('-'), known: w.known });
      });
      lines.push(ids);
    };
    for (let k = 0; k < 7; k++) {
      line(Array.from({ length: 4 + r.int(3) }, () => {
        // Half of what is said is said all the time, and each mound speaks of itself.
        const w = r.chance(0.12) ? vocabulary - 1 - mound : r.chance(0.4) ? r.int(25) : r.int(vocabulary);
        return { signs: [...words[w]!, ...(w < vocabulary - place ? r.pick(endings) : [])], known: w };
      }));
    }
    const amounts = Array.from({ length: 3 }, () => 1 + r.int(16));
    for (const n of [...amounts, amounts.reduce((a, b) => a + b, 0)]) line([{ signs: words[r.int(25)]!, known: -2 }, { signs: [...Array<number>(Math.floor(n / 10)).fill(-2), ...Array<number>(n % 10).fill(-1)], known: -2 }]);
    all.push(mine);
    return { id: piece, mound, layer: 0, support: 'stela', blocks: [{ upright: false, lines }] };
  });
  return {
    evidence: {
      pieces: list, specimens,
      mounds: [0, 1, 2].map((id) => ({ id, name: now(words[vocabulary - 1 - id]!) })),
      sources: [{ id: 0, kind: 'speaker', title: 'The speaker' }],
      words: words.slice(0, Math.floor(vocabulary * 0.7)).map((w, id) => ({ id, source: 0, form: now(w), means: `meaning ${id}` })),
    },
    sign, words: all,
  };
}
