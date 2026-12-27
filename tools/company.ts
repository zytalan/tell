/**
 * What stands beside what in archives, counted over the documents of worlds whose truth is open: `src/desk/company-table.ts`.
 * The student is to know archives in general, so the worlds are others than those on which the reader is tried.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Rng } from '../src/kernel/index.ts';
import { CODE, DISTANCES, FINE, LOWEST } from '../src/desk/company.ts';
import type { Support } from '../src/text/types.ts';
import type { WordToken } from '../src/tongue/types.ts';
import { loadDesk } from './desk.ts';

const HOME = join(import.meta.dirname, '..', 'out', 'cache', 'company'), TABLE = join(import.meta.dirname, '..', 'src', 'desk', 'company-table.ts');

/** What lies in the ground long enough to be dug up. */
const LASTS: ReadonlySet<Support> = new Set<Support>(['tablet', 'cylinder', 'potsherd', 'vessel', 'stela', 'wall', 'rock', 'statue', 'seal', 'bronze', 'lead', 'bone', 'coin', 'ring']);

/** What a word is, as far as its company is asked for: its meaning, or that it is a number or somebody's name. */
export const labelOfToken = (t: WordToken): string => (t.name ? `name:${t.name.t}` : t.num !== undefined ? 'number' : t.func !== undefined ? `f:${t.func}` : (t.concept ?? '?'));

/** A document as the table is learnt from it: what kind of text it is, what it stands on, and the labels of its words in their order. */
type Gathered = [kind: string, support: string, words: string[]];

/** Some documents of a world. */
export function gatherCompany(seed: string, most: number): string {
  const w = loadDesk(seed);
  const plans = w.history.settlements.flatMap((s) => w.writers.plansOf(s.id).filter((p) => LASTS.has(p.support)));
  const texts = Rng.of('company', seed).shuffle(plans).slice(0, most).flatMap((p) => w.corpus.doc(p.id).versions.map((v): Gathered => [p.genre, p.support, v.words.map(labelOfToken)]));
  mkdirSync(HOME, { recursive: true });
  writeFileSync(join(HOME, `${seed}.json`), JSON.stringify(texts));
  return `${seed}: ${texts.length} texts, ${texts.reduce((n, t) => n + t[2].length, 0)} words`;
}

/** A label is known by its company if it was met so often, and a pair of them is worth its place if it says so much (in nats, over all documents), by distance. */
const LEAST = 100;
const WORTH = [8, 10, 12] as const;
/** So many meetings that chance would bring are believed before any was seen; and for so many words of a kind of text stands what is said anywhere. */
const EVEN = 0.7;
const ANYWHERE = 300;

const coded = (odds: number): string => CODE[Math.max(0, Math.min(63, Math.round((Math.log(odds) - LOWEST) * FINE)))]!;

export function teachCompany(say: (s: string) => void): void {
  if (!existsSync(HOME)) throw new Error('nothing gathered yet: company --gather d,e,g');
  const worlds = readdirSync(HOME).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).sort();
  const texts = worlds.flatMap((x) => JSON.parse(readFileSync(join(HOME, `${x}.json`), 'utf8')) as Gathered[]);
  const count = new Map<string, number>();
  let all = 0;
  for (const [, , t] of texts) for (const x of t) { count.set(x, (count.get(x) ?? 0) + 1); all++; }
  const labels = ['?', ...[...count].filter(([x, n]) => n >= LEAST && x !== '?').sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([x]) => x)];
  const V = labels.length, at = new Map(labels.map((x, i) => [x, i])), kinds = [...new Set(texts.map((t) => t[0]))].sort(), K = kinds.length, supports = [...LASTS].sort();
  const uses = new Float64Array(V), met = Array.from({ length: DISTANCES }, () => new Float64Array(V * V));
  const said = new Float64Array(K * V), words = new Float64Array(K), on = kinds.map(() => supports.map(() => 0));
  for (const [kind, support, t] of texts) {
    const s = t.map((x) => at.get(x) ?? 0), k = kinds.indexOf(kind);
    on[k]![supports.indexOf(support as Support)]!++;
    s.forEach((x, i) => { uses[x]!++; said[k * V + x]!++; words[k]!++; for (let d = 1; d <= DISTANCES && d <= i; d++) met[d - 1]![s[i - d]! * V + x]!++; });
  }
  // How often two would meet if a text of each kind were its words in any order: that receipts are full of sheep and of measures is told by the kinds.
  const chance = new Float64Array(V * V);
  for (let k = 0; k < K; k++) for (let a = 0; a < V; a++) {
    const share = said[k * V + a]! / words[k]!;
    if (share > 0) for (let b = 0; b < V; b++) chance[a * V + b]! += share * said[k * V + b]!;
  }
  const rows = met.map((m, d) => {
    const out: string[] = [];
    let kept = 0;
    for (let a = 0; a < V; a++) {
      let row = '', was = -1;
      for (let b = 0; b < V; b++) {
        const n = m[a * V + b]!, e = chance[a * V + b]!;
        if ((n > 0 ? n * Math.log(n / e) : 0) - (n - e) < WORTH[d]!) continue;
        const step = b - was - 1;
        row += (step < 48 ? CODE[step]! : CODE[48 + (step >> 6)]! + CODE[step & 63]!) + coded((n + EVEN) / (e + EVEN));
        was = b;
        kept++;
      }
      out.push(row);
    }
    say(`${d + 1} behind: ${kept} pairs`);
    return out.join('\n');
  });
  const inKinds = kinds.map((_, k) => Array.from({ length: V }, (_, a) => coded(((said[k * V + a]! + (ANYWHERE * uses[a]!) / all) / (words[k]! + ANYWHERE)) / (uses[a]! / all))).join(''));
  writeFileSync(TABLE, `/** What stands beside what in archives, learnt from ${texts.length} documents of the worlds ${worlds.join(', ')} by \`npm run cli -- company --teach\`. Not written by hand; \`company.ts\` tells how to read it. */
/** Meanings, functions and kinds of names, the commonest first. The first stands for all that are too rare to be known by their company. */
export const LABELS = \`${labels.join(' ')}\`;
/** In a million words. */
export const USES = [${[...uses].map((x) => Math.round((1e6 * x) / all)).join(',')}];
/** The kinds of texts; on what they are written, in how many texts of each kind; and how much oftener each label is met in them than anywhere. */
export const KINDS = '${kinds.join(' ')}';
export const SUPPORTS = '${supports.join(' ')}';
export const ON = [${on.map((x) => `[${x.join(',')}]`).join(', ')}];
export const SAID = [
${inKinds.map((x) => `'${x}'`).join(',\n')},
];
/** Per distance and label: with which others it stands oftener or more seldom than texts of these kinds would bring them together anyway. */
export const BEHIND = [
${rows.map((x) => `\`${x}\``).join(',\n')},
];
`);
  say(`${worlds.length} worlds, ${texts.length} texts, ${all} words, ${V} labels, ${K} kinds of text`);
}
