/**
 * Words of two languages side by side: which sound answers which, and how alike the words are.
 *
 * The alignment is the cheapest way to turn one word into the other, where exchanging two sounds costs as much as they
 * differ in their features and leaving a sound out has a price of its own. It knows nothing about the history of the
 * words: the desk shows the player what can be seen, and that includes the wrong turns.
 */
import type { Form } from '../types.ts';
import { distance, has, seg, segs } from './features.ts';
import { SEGMENTS, SEG_MASK, STRESS_BIT } from './segments.ts';

/** What it costs to leave a sound out. */
const GAP = new Float32Array(256);
/** What it costs to exchange two sounds. */
const SWAP = new Float32Array(1 << 16);

/** Sounds that come and go: glottal ones first of all, then glides. */
const FLEETING = segs('h ɦ ʔ');

for (const s of SEGMENTS) {
  if (!s) continue;
  const id = s.id;
  GAP[id] = has(id, 'syllabic') ? 0.42 : FLEETING.includes(id) ? 0.34 : has(id, 'glide') ? 0.38 : has(id, 'nasal') || has(id, 'liquid') ? 0.48 : 0.52;
  for (const t of SEGMENTS) if (t) SWAP[(id << 8) | t.id] = exchange(id, t.id);
}

/**
 * Two consonants, or two vowels, in the same slot of a word nearly always answer each other, however little they have in
 * common by now, so even the most unlike pair costs less than two losses. A vowel and a consonant are kept apart.
 */
function exchange(a: number, b: number): number {
  if (a === b) return 0;
  const va = has(a, 'syllabic');
  if (va !== has(b, 'syllabic')) {
    // Only glides answer vowels.
    const [v, c] = va ? [a, b] : [b, a];
    const near = (c === seg('j') && has(v, 'high') && has(v, 'front')) || (c === seg('w') && has(v, 'high') && has(v, 'back'));
    return near ? 0.3 : 2;
  }
  const d = distance(a, b);
  return va ? Math.min(0.05 + d, 0.65) : Math.min(0.05 + 0.85 * d, 0.8);
}

/** Cost of an exchange in the light of what is known about two languages: 1 leaves it as it is, 0 makes it free. */
type Known = (a: number, b: number) => number;

/** Reused between calls. */
let cost = new Float32Array(32 * 32);
let step = new Uint8Array(32 * 32);

/** Fill the table for two words and return the total cost; `step` then leads back from the end. */
function fill(a: Form, b: Form, known?: Known): number {
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  if (cost.length < (n + 1) * w) {
    cost = new Float32Array((n + 1) * w * 2);
    step = new Uint8Array((n + 1) * w * 2);
  }
  cost[0] = 0;
  step[0] = 0;
  for (let j = 1; j <= m; j++) {
    cost[j] = cost[j - 1]! + GAP[b.charCodeAt(j - 1) & SEG_MASK]!;
    step[j] = 2;
  }
  for (let i = 1; i <= n; i++) {
    const x = a.charCodeAt(i - 1);
    const gx = GAP[x & SEG_MASK]!;
    cost[i * w] = cost[(i - 1) * w]! + gx;
    step[i * w] = 1;
    for (let j = 1; j <= m; j++) {
      const y = b.charCodeAt(j - 1);
      let d = SWAP[((x & SEG_MASK) << 8) | (y & SEG_MASK)]!;
      if (known && d > 0) d *= known(x & SEG_MASK, y & SEG_MASK);
      // Of two equal ways the one is better in which the accents answer each other.
      if ((x & STRESS_BIT) !== (y & STRESS_BIT)) d += 0.02;
      const diagonal = cost[(i - 1) * w + j - 1]! + d;
      const left = cost[(i - 1) * w + j]! + gx;
      const right = cost[i * w + j - 1]! + GAP[y & SEG_MASK]!;
      if (diagonal <= left && diagonal <= right) {
        cost[i * w + j] = diagonal;
        step[i * w + j] = 3;
      } else if (left <= right) {
        cost[i * w + j] = left;
        step[i * w + j] = 1;
      } else {
        cost[i * w + j] = right;
        step[i * w + j] = 2;
      }
    }
  }
  return cost[n * w + m]!;
}

/**
 * The sounds of two words that answer each other, as code units of the forms; null where one word has nothing.
 */
export function align(a: Form, b: Form): [number | null, number | null][] {
  return trace(a, b);
}

function trace(a: Form, b: Form, known?: Known): [number | null, number | null][] {
  fill(a, b, known);
  const w = b.length + 1;
  const out: [number | null, number | null][] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    const s = step[i * w + j]!;
    if (s === 3) out.push([a.charCodeAt(--i), b.charCodeAt(--j)]);
    else if (s === 1) out.push([a.charCodeAt(--i), null]);
    else out.push([null, b.charCodeAt(--j)]);
  }
  return out.reverse();
}

/** How alike two words sound: 1 for the same word, about 0.4 for two that have nothing to do with each other. */
export function similarity(a: Form, b: Form): number {
  let most = 0;
  for (let i = 0; i < a.length; i++) most += GAP[a.charCodeAt(i) & SEG_MASK]!;
  for (let j = 0; j < b.length; j++) most += GAP[b.charCodeAt(j) & SEG_MASK]!;
  if (most === 0) return 1;
  return Math.max(0, 1 - fill(a, b) / most);
}

// ---------------------------------------------------------------------------------------------------------------
// Correspondences
// ---------------------------------------------------------------------------------------------------------------

export interface Correspondence {
  /** Sound of the first language and of the second, by id; 0 for nothing. */
  a: number;
  b: number;
  count: number;
  /** Surroundings in the words of the first language in rule notation, with how often each occurs. A place can count for several. */
  where: { at: string; count: number }[];
  /** The pairs of words it is found in, as positions in the list given. */
  words: number[];
}

const PLACES: readonly [at: string, test: (word: Form, i: number) => boolean][] = (() => {
  const vowel = (w: Form, i: number): boolean => i >= 0 && i < w.length && (w.charCodeAt(i) & 0x80) !== 0;
  const consonant = (w: Form, i: number): boolean => i >= 0 && i < w.length && (w.charCodeAt(i) & 0x80) === 0;
  const front = new Set([...segs('j'), ...SEGMENTS.flatMap((s) => (s && has(s.id, 'syllabic') && has(s.id, 'front') ? [s.id] : []))]);
  const places: [string, (w: Form, i: number) => boolean][] = [
    ['#_', (w, i) => i === 0],
    ['_#', (w, i) => i === w.length - 1],
    ['V_V', (w, i) => consonant(w, i) && vowel(w, i - 1) && vowel(w, i + 1)],
    ['C_', (w, i) => consonant(w, i - 1)],
    ['_C', (w, i) => consonant(w, i + 1)],
    ['_[+front]', (w, i) => consonant(w, i) && i + 1 < w.length && front.has(w.charCodeAt(i + 1) & SEG_MASK)],
    ['[+stress]', (w, i) => (w.charCodeAt(i) & STRESS_BIT) !== 0],
    ['[-stress]', (w, i) => vowel(w, i) && (w.charCodeAt(i) & STRESS_BIT) === 0],
  ];
  return places;
})();

/**
 * Which sounds of one language answer which of the other in a list of word pairs, most frequent first.
 *
 * The words are aligned twice: the second time, exchanges that turned out to be frequent are cheap. So a regular but
 * unlikely looking correspondence, such as kʷ : p, is not torn apart into two losses.
 */
export function correspondences(pairs: readonly (readonly [Form, Form])[]): Correspondence[] {
  const first = new Uint32Array(256);
  const second = new Uint32Array(256);
  const together = new Map<number, number>();
  for (const c of tabulate(pairs)) {
    first[c.a]! += c.count;
    second[c.b]! += c.count;
    together.set((c.a << 8) | c.b, c.count);
  }
  return tabulate(pairs, (a, b) => {
    const n = together.get((a << 8) | b) ?? 0;
    // The share of both sounds that this exchange accounts for, held back when there are few examples.
    return 1 - (1.4 * n) / (first[a]! + second[b]! + 6);
  });
}

function tabulate(pairs: readonly (readonly [Form, Form])[], known?: Known): Correspondence[] {
  const rows = new Map<number, Correspondence>();
  const places = new Map<number, number[]>();
  pairs.forEach(([a, b], k) => {
    let i = 0;
    for (const [x, y] of trace(a, b, known)) {
      const key = (((x ?? 0) & SEG_MASK) << 8) | ((y ?? 0) & SEG_MASK);
      let row = rows.get(key);
      if (!row) {
        row = { a: key >> 8, b: key & 0xff, count: 0, where: [], words: [] };
        rows.set(key, row);
        places.set(key, new Array<number>(PLACES.length).fill(0));
      }
      row.count++;
      if (row.words[row.words.length - 1] !== k) row.words.push(k);
      if (x !== null) {
        const at = places.get(key)!;
        for (let q = 0; q < PLACES.length; q++) if (PLACES[q]![1](a, i)) at[q]!++;
        i++;
      }
    }
  });
  for (const [key, row] of rows) {
    const at = places.get(key)!;
    row.where = PLACES.flatMap(([name], q) => (at[q]! > 0 ? [{ at: name, count: at[q]! }] : [])).sort((p, q) => q.count - p.count);
  }
  return [...rows.values()].sort((p, q) => q.count - p.count || p.a - q.a || p.b - q.b);
}
