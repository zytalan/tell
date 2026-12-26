/** What a beat of a rhyme answers to in the words of the same language two thousand years later: counted over other worlds for `src/desk/echo-table.ts`. */
import { writeFileSync } from 'node:fs';
import { CONCEPTS } from '../src/tongue/concepts/index.ts';
import { distance, has, SEG_MASK, syllables } from '../src/tongue/phon/index.ts';
import type { Form } from '../src/tongue/types.ts';
import { loadTongues } from './tongues.ts';

/** A word as signs would write it: per sign what the sound has become that was said by itself, and the word of today. By quality: vowels without length. */
interface Echo {
  beats: [on: number, vowel: number][];
  word: Int16Array;
}

const quality = (f: Form): Int16Array => Int16Array.from(f, (c) => { const id = c.charCodeAt(0) & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; });

/** Words of languages in the last year in which they were spoken beside their syllables: both have come through the same years, the word as a word and each syllable alone, as in a rhyme. */
function echoesOf(seed: string, spans: readonly number[], most: number): Echo[][] {
  const { tongues: t, history } = loadTongues(seed);
  const lects = t.lects.filter((l) => (l.died < 0 ? history.options.presentYear : l.died) > 3000);
  const step = Math.max(1, Math.ceil((lects.length * spans.length) / most));
  const out: Echo[][] = [];
  let k = 0;
  for (const l of lects) for (const span of spans) {
    if (k++ % step !== 0) continue;
    const end = l.died < 0 ? history.options.presentYear : l.died;
    const speech = t.speech(l.id, end), alone = new Map<Form, [number, number] | undefined>();
    const beat = (f: Form): [number, number] | undefined => {
      if (!alone.has(f)) {
        const now = quality(t.evolve(f, l.id, end - span, end));
        const v = now.findIndex((x) => has(x, 'syllabic'));
        alone.set(f, v < 0 ? undefined : [v > 0 ? now[0]! : 0, now[v]!]);
      }
      return alone.get(f);
    };
    const words: Echo[] = [];
    for (const c of CONCEPTS) {
      const id = speech.word(c.id);
      if (id < 0 || speech.born(id) > end - span) continue;
      const old = speech.form(id, end - span);
      const beats: Echo['beats'] = [];
      let whole = true;
      for (const s of syllables(old)) {
        const b = beat(old.slice(Math.max(s.from, s.nucleus - 1), s.nucleus + 1));
        if (!b) whole = false;
        else beats.push(b);
        // What closes a syllable is written with a sign whose vowel nobody says.
        if (s.to > s.nucleus + 1) { const m = beat(old.slice(s.to - 1, s.to) + old[s.nucleus]!); if (m) beats.push([m[0], -1]); }
      }
      if (whole && beats.length > 1) words.push({ beats, word: quality(speech.form(id, end)) });
    }
    if (words.length >= 60) out.push(words);
  }
  return out;
}

type Counts = Map<number, Map<number, number>>;

/** Deals out each word to its beats by the tables there are and counts what answers to what: first and other beginnings, vowels within and at the end. */
function countEchoes(lines: readonly Echo[][], chance: (kind: number, a: number, b: number) => number, grow: number): { tables: Counts[]; lines: Map<string, number>; grown: number } {
  const tables: Counts[] = [new Map(), new Map(), new Map(), new Map()], votes = new Map<string, number>();
  let grown = 0, all = 0;
  for (const words of lines) {
    const mine: Counts[] = [new Map(), new Map(), new Map(), new Map()];
    for (const { beats, word } of words) {
      const slots = beats.flatMap(([on, v], i): [kind: number, a: number][] => (v < 0 ? [[1, on]] : [[i === 0 ? 0 : 1, on], [i === beats.length - 1 ? 3 : 2, v]]));
      const n = slots.length, m = word.length, W = m + 1;
      const g = new Float64Array((n + 1) * W).fill(-1e9), from = new Uint8Array((n + 1) * W);
      g[0] = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const x = i * W + j;
        if (i > 0) {
          const [kind, a] = slots[i - 1]!;
          const s = g[x - W]! + Math.log(chance(kind, a, 0));
          if (s > g[x]!) [g[x], from[x]] = [s, 1];
          if (j > 0 && has(word[j - 1]!, 'syllabic') === kind > 1) { const q = g[x - W - 1]! + Math.log(chance(kind, a, word[j - 1]!)); if (q > g[x]!) [g[x], from[x]] = [q, 3]; }
        }
        if (j > 0) { const s = g[x - 1]! + Math.log(grow); if (s > g[x]!) [g[x], from[x]] = [s, 2]; }
      }
      for (let i = n, j = m; i > 0 || j > 0;) {
        const w = from[i * W + j]!;
        if (w === 2) { grown++; j--; continue; }
        all++;
        const [kind, a] = slots[i - 1]!, b = w === 3 ? word[j - 1]! : 0;
        const row = mine[kind]!.get(a) ?? mine[kind]!.set(a, new Map()).get(a)!;
        row.set(b, (row.get(b) ?? 0) + 1);
        i--;
        if (w === 3) j--;
      }
    }
    // Every line has one voice, for its laws are regular.
    mine.forEach((t, k) => {
      for (const [a, row] of t) {
        const sum = [...row.values()].reduce((x, y) => x + y, 0);
        const w = Math.min(1, sum / 8);
        votes.set(`${k}:${a}`, (votes.get(`${k}:${a}`) ?? 0) + w);
        const to = tables[k]!.get(a) ?? tables[k]!.set(a, new Map()).get(a)!;
        for (const [b, x] of row) to.set(b, (to.get(b) ?? 0) + (w * x) / sum);
      }
    });
  }
  return { tables, lines: votes, grown: grown / all };
}

/** Learns what a sound of a rhyme answers to in a word of today, over languages of worlds that nobody plays with; writes `src/desk/echo-table.ts`. */
export function learnEchoes(seeds: readonly string[], write: boolean, most = 14): void {
  const spans = [2000, 2600];
  const lines = seeds.flatMap((s) => echoesOf(s, spans, most));
  console.log(`${lines.length} lines of descent, ${lines.reduce((n, l) => n + l.length, 0)} words`);
  const far = (a: number, b: number): number => (b === a ? 0.6 : b === 0 ? 0.1 : a === 0 ? 0.003 : 0.12 * Math.exp(-distance(a, b) / 0.1) + 1e-4);
  let r = countEchoes(lines, (_, a, b) => far(a, b), 0.01);
  for (let k = 0; k < 4; k++) {
    const was = r;
    r = countEchoes(lines, (kind, a, b) => ((was.tables[kind]!.get(a)?.get(b) ?? 0) + 2 * far(a, b)) / ((was.lines.get(`${kind}:${a}`) ?? 0) + 2), Math.max(0.002, was.grown * 0.05));
  }
  const names = ['FIRST', 'LATER', 'WITHIN', 'LAST'], what = ['A sound that begins a word', 'Beginnings of the other signs', 'Vowels within a word', 'The vowel of the last sign'];
  const text = r.tables.map((t, k) => `/** ${what[k]}. */\nexport const ${names[k]}: readonly EchoRow[] = [\n` +
    [...t].map(([a, row]) => ({ a, n: r.lines.get(`${k}:${a}`) ?? 0, row })).filter((x) => x.n >= 2).sort((x, y) => x.a - y.a)
      .map(({ a, n, row }) => `  [${a}, ${Math.round(n)}, [${[...row].map(([b, x]) => [b, Math.round((1000 * x) / n)] as const).filter(([, x]) => x >= 4).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([b, x]) => `${b}, ${x}`).join(', ')}]],`).join('\n') + '\n];\n').join('\n');
  r.tables.forEach((t, k) => {
    let stay = 0, gone = 0, n = 0;
    for (const [a, row] of t) { const v = r.lines.get(`${k}:${a}`) ?? 0; n += v; stay += row.get(a) ?? 0; gone += a === 0 ? 0 : row.get(0) ?? 0; }
    console.log(`${what[k]}: ${t.size} sounds, the same ${(stay / n).toFixed(2)}, not there ${(gone / n).toFixed(2)}`);
  });
  console.log(`grown ${r.grown.toFixed(3)} per sound`);
  if (write) writeFileSync('src/desk/echo-table.ts', `/**
 * What a sound of a beat that was said by itself for ${spans.join(' and ')} years answers to in the words of the same language, over ${lines.length} lines of descent
 * of worlds ${seeds.join(', ')}. Made by \`npm run cli -- student --echoes --write\`; do not edit. Each row: the sound in the beat (0: there is none), in how
 * many lines it was heard, then pairs of the sound in the word (0: none) and thousandths.
 */
/** A sound of a beat, in how many lines of descent it was heard, and what it became: pairs of the sound in the word (0: none) and thousandths. */
export type EchoRow = readonly [beat: number, lines: number, became: readonly number[]];

${text}
/** Sounds in the word that no beat answers, per sound. */
export const MORE = ${r.grown.toFixed(4)};
`);
}
