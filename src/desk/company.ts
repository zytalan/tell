/**
 * What stands beside what. A receipt is a receipt in any language: behind the number stands the measure, behind the measure
 * the ware, behind "king" a name and behind "in" a month. Whoever has read the papers of ten peoples expects the same of the
 * eleventh, and that is how a word is told from another one that sounds as well: by its neighbours. One word that is read
 * helps those beside it, and those help the next.
 *
 * It also knows what each kind of text talks about, for a text that is full of sheep and of numbers is a receipt or a list
 * before one sound of it is read, and what is unknown in it is more likely a measure than a god.
 *
 * The table is learnt from the documents of other worlds, never from the one at hand (`tools/company.ts`). It says, for two
 * meanings and up to three words apart, how much oftener the one stands behind the other than texts of the same kinds would
 * bring them together anyway.
 */
import { dexp, dlog } from '../kernel/index.ts';
import type { Support } from '../text/types.ts';
import { NUMBERS } from './common.ts';
import { BEHIND, KINDS, LABELS, ON, SAID, SUPPORTS, USES } from './company-table.ts';

/** So many words away one still hears a word. */
export const DISTANCES = 3;
/** How the table is written: a row per label; per entry how many labels are left out before it (one letter, or two from 48 on), and the odds in steps of 1 / FINE nats from LOWEST on. */
export const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const LOWEST = -6;
export const FINE = 4;

export interface Company {
  labels: readonly string[];
  at: ReadonlyMap<string, number>;
  /** Per label its share of all words. */
  share: Float64Array;
  /** Per distance, from the next word on: how much oftener `b` stands behind `a` than chance would have it (`a * labels + b`). */
  behind: readonly Float32Array[];
  /** The same from the other side: `b * labels + a`. */
  before: readonly Float32Array[];
  /** The kinds of texts, and per kind how much oftener each label is met in them than anywhere (`kind * labels + label`). */
  kinds: readonly string[];
  said: Float32Array;
  /** Per kind ln of the chance that a text on this is one of them. */
  on: (support: Support) => Float64Array;
}

const COUNTING: ReadonlySet<string> = new Set(NUMBERS.values());

/** The label of a meaning: numbers go together, and so do the names of mounds. */
export const labelOf = (means: string): string => (COUNTING.has(means) || means.startsWith('#') ? 'number' : means.startsWith('mound:') ? 'name:settlement' : means);

/** People known to history and people like everybody have names of their own kinds. To whoever finds one it is the name of a person. */
export const plainly = (label: string): string => (label === 'name:small' ? 'name:person' : label);

let known: Company | undefined;

const oddsOf = (letter: string): number => dexp(LOWEST + CODE.indexOf(letter) / FINE);

/** The table, unfolded once. */
export function companyOf(): Company {
  if (known) return known;
  const labels = LABELS.split(' '), V = labels.length;
  const behind: Float32Array[] = [], before: Float32Array[] = [];
  for (const rows of BEHIND) {
    const on = new Float32Array(V * V).fill(1), back = new Float32Array(V * V).fill(1);
    rows.split('\n').forEach((row, a) => {
      let b = -1;
      for (let i = 0; i < row.length; ) {
        let step = CODE.indexOf(row[i++]!);
        if (step >= 48) step = ((step - 48) << 6) + CODE.indexOf(row[i++]!);
        b += step + 1;
        on[a * V + b] = back[b * V + a] = oddsOf(row[i++]!);
      }
    });
    behind.push(on);
    before.push(back);
  }
  const all = USES.reduce((n, x) => n + x, 0), supports = SUPPORTS.split(' '), kinds = KINDS.split(' '), many = ON.map((x) => x.reduce((n, y) => n + y, 0)), texts = many.reduce((n, x) => n + x, 0);
  return (known = {
    labels, at: new Map(labels.map((x, i) => [x, i])), share: Float64Array.from(USES, (x) => x / all), behind, before,
    kinds, said: Float32Array.from(SAID.join(''), oddsOf),
    // What people write differs from one country to the next, so no kind is much rarer than others.
    on: (support) => { const s = supports.indexOf(support); return Float64Array.from(kinds, (_, k) => dlog(((many[k]! + 300) / (texts + 300 * kinds.length)) * (((s < 0 ? 0 : ON[k]![s]!) + 1) / (many[k]! + supports.length)))); },
  });
}
