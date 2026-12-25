/**
 * What becomes of sounds in some thousand years: counted over the languages of worlds that nobody plays with, and written
 * down as a small table for the desk (`src/desk/drift-table.ts`). Every line of descent has one voice, for its laws are
 * regular: a hundred words with one law are one observation, not a hundred.
 */
import { writeFileSync } from 'node:fs';
import { CONCEPTS } from '../../src/tongue/concepts/index.ts';
import { distance, has, SEG_MASK, scholar } from '../../src/tongue/phon/index.ts';
import type { Form } from '../../src/tongue/types.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { loadTongues } from '../tongues.ts';

interface Pairs { words: [Int16Array, Int16Array][] }
/** Sounds of a form by quality: vowels without length and nasality. */
const sounds = (f: Form): Int16Array => Int16Array.from(f, (c) => { const id = c.charCodeAt(0) & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; });

/** Lines of descent of `span` years that end with a language spoken after the year 3000. */
function linesOf(seed: string, spans: readonly number[], most: number): Pairs[] {
  const { tongues: t, history } = loadTongues(seed);
  const out: Pairs[] = [];
  const lects = t.lects.filter((l) => (l.died < 0 ? history.options.presentYear : l.died) > 3000);
  const step = Math.max(1, Math.floor((lects.length * spans.length) / most));
  let k = 0;
  for (const l of lects) for (const span of spans) {
    if (k++ % step !== 0) continue;
    const end = l.died < 0 ? history.options.presentYear : l.died;
    const speech = t.speech(l.id, end);
    const words: Pairs['words'] = [];
    for (const c of CONCEPTS) {
      const id = speech.word(c.id);
      if (id < 0 || speech.born(id) > end - span) continue;
      words.push([sounds(speech.form(id, end - span)), sounds(speech.form(id, end))]);
    }
    if (words.length >= 60) out.push({ words });
  }
  return out;
}

type Table = Map<number, Map<number, number>>;
const NONE = 0;

/** One pass: each line deals out its words by the table there is, and says what became of each sound. */
function pass(lines: readonly Pairs[], chance: (a: number, b: number, first: boolean) => number, grow: number): { first: Table; later: Table; vowels: Table; lines: Map<string, number>; grown: number; steady: [number, number] } {
  const tables: Table[] = [new Map(), new Map(), new Map()];
  const votes = new Map<string, number>();
  let grown = 0, all = 0, same = 0, pairs = 0;
  for (const { words } of lines) {
    const mine: Table[] = [new Map(), new Map(), new Map()];
    for (const [a, b] of words) {
      const n = a.length, m = b.length, W = m + 1;
      const g = new Float64Array((n + 1) * W).fill(-1e9), from = new Uint8Array((n + 1) * W);
      g[0] = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const x = i * W + j;
        if (i > 0) { const s = g[x - W]! + Math.log(chance(a[i - 1]!, NONE, i === 1)); if (s > g[x]!) [g[x], from[x]] = [s, 1]; }
        if (j > 0) { const s = g[x - 1]! + Math.log(grow); if (s > g[x]!) [g[x], from[x]] = [s, 2]; }
        if (i > 0 && j > 0 && has(a[i - 1]!, 'syllabic') === has(b[j - 1]!, 'syllabic')) { const s = g[x - W - 1]! + Math.log(chance(a[i - 1]!, b[j - 1]!, i === 1)); if (s > g[x]!) [g[x], from[x]] = [s, 3]; }
      }
      for (let i = n, j = m; i > 0 || j > 0;) {
        const w = from[i * W + j]!;
        if (w === 2) { grown++; j--; continue; }
        all++;
        const old = a[i - 1]!, now = w === 3 ? b[j - 1]! : NONE;
        const t = mine[has(old, 'syllabic') ? 2 : i === 1 ? 0 : 1]!;
        const row = t.get(old) ?? t.set(old, new Map()).get(old)!;
        row.set(now, (row.get(now) ?? 0) + 1);
        i--;
        if (w === 3) j--;
      }
    }
    mine.forEach((t, k) => {
      for (const [old, row] of t) {
        const sum = [...row.values()].reduce((x, y) => x + y, 0);
        if (sum < 2) continue;
        for (const x of row.values()) same += (x * (x - 1)) / (sum * (sum - 1));
        pairs++;
        const w = Math.min(1, sum / 8);
        votes.set(`${k}:${old}`, (votes.get(`${k}:${old}`) ?? 0) + w);
        const to = tables[k]!.get(old) ?? tables[k]!.set(old, new Map()).get(old)!;
        for (const [now, x] of row) to.set(now, (to.get(now) ?? 0) + (w * x) / sum);
      }
    });
  }
  return { first: tables[0]!, later: tables[1]!, vowels: tables[2]!, lines: votes, grown: grown / all, steady: [same, pairs] };
}

function run(args: Args): void {
  const seeds = str(args, 'seeds', 'd,e,f').split(',');
  const spans = str(args, 'spans', '2000,3000').split(',').map(Number);
  const lines = seeds.flatMap((s) => linesOf(s, spans, num(args, 'most', 60)));
  console.log(`${lines.length} lines of descent of ${spans.join(' and ')} years, ${lines.reduce((n, l) => n + l.words.length, 0)} words`);
  let chance = (a: number, b: number, _first: boolean): number => (b === NONE ? 0.1 : a === b ? 0.5 : 0.4 * Math.exp(-distance(a, b) / 0.1) * 0.3 + 1e-4);
  let grow = 0.02;
  let r = pass(lines, chance, grow);
  for (let k = 0; k < 4; k++) {
    const was = r;
    chance = (a, b, first) => {
      const kind = has(a, 'syllabic') ? 2 : first ? 0 : 1;
      const row = [was.first, was.later, was.vowels][kind]!.get(a), n = was.lines.get(`${kind}:${a}`) ?? 0;
      const far = b === NONE ? 0.1 : a === b ? 0.5 : 0.12 * Math.exp(-distance(a, b) / 0.1) + 1e-4;
      return ((row?.get(b) ?? 0) + 2 * far) / (n + 2);
    };
    grow = Math.max(0.002, was.grown * 0.05);
    r = pass(lines, chance, grow);
  }
  // Rows as text: the old sound, by how many lines it was heard, and what it became, in thousandths.
  const text = (t: Table, kind: number): string => [...t].map(([old, row]) => ({ old, n: r.lines.get(`${kind}:${old}`) ?? 0, row })).filter((x) => x.n >= 2).sort((x, y) => x.old - y.old)
    .map(({ old, n, row }) => `  [${old}, ${Math.round(n)}, [${[...row].map(([now, x]) => [now, Math.round((1000 * x) / n)] as const).filter(([, x]) => x >= 4).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([now, x]) => `${now}, ${x}`).join(', ')}]],`).join('\n');
  const file = `/**
 * What became of sounds in ${spans.join(' and ')} years, over ${lines.length} lines of descent of worlds ${seeds.join(', ')}. Made by \`npm run cli -- drift --write\`; do not edit.
 * Each row: the old sound (its number in \`tongue/phon\`), in how many lines it was heard, then pairs of new sound (0: none) and thousandths.
 */
export type DriftRow = readonly [old: number, lines: number, became: readonly number[]];

/** Consonants that begin a word. */
export const FIRST: readonly DriftRow[] = [
${text(r.first, 0)}
];

/** Consonants elsewhere. */
export const LATER: readonly DriftRow[] = [
${text(r.later, 1)}
];

/** Vowels by quality, without length and nasality. */
export const VOWELS: readonly DriftRow[] = [
${text(r.vowels, 2)}
];

/** Sounds that grew, per old sound. */
export const GROWN = ${r.grown.toFixed(4)};
/** That two cases of one old sound in one line of descent have become the same. */
export const STEADY = ${(r.steady[0] / r.steady[1]).toFixed(3)};
`;
  for (const [t, kind] of [[r.first, 0], [r.later, 1], [r.vowels, 2]] as const) {
    let stay = 0, gone = 0, n = 0;
    for (const [old, row] of t) { const k = r.lines.get(`${kind}:${old}`) ?? 0; n += k; stay += row.get(old) ?? 0; gone += row.get(NONE) ?? 0; }
    console.log(`${['first consonants', 'other consonants', 'vowels'][kind]}: ${t.size} sounds, stay ${(stay / n).toFixed(2)}, lost ${(gone / n).toFixed(2)}; ${[...t].slice(0, 5).map(([old, row]) => `${scholar(String.fromCharCode(old))} > ${[...row].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([b, x]) => `${b === NONE ? 'nothing' : scholar(String.fromCharCode(b))} ${(x / (r.lines.get(`${kind}:${old}`) ?? 1)).toFixed(2)}`).join(', ')}`).join('; ')}`);
  }
  console.log(`grown ${r.grown.toFixed(3)} per sound, two cases alike ${(r.steady[0] / r.steady[1]).toFixed(3)}, ${file.length} bytes`);
  if (args.write === 'true') writeFileSync('src/desk/drift-table.ts', file);
}

export default { name: 'drift', summary: 'what becomes of sounds in some thousand years, for the desk: --seeds d,e,f --spans 2000,3000 [--most 60] [--write]', run } satisfies Command;
