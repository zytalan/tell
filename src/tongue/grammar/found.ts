/**
 * The grammar of a founder language: an order of words and a set of habits. Shares and correlations are roughly those of
 * the languages of the world. There are no endings: a founder has fifteen centuries before history begins in which to get
 * some, out of words.
 */
import type { Rng } from '../../kernel/index.ts';
import type { Grammar, Typology } from '../types.ts';

export const verbLast = (order: Typology['order']): boolean => order === 'SOV' || order === 'OVS';

export function foundGrammar(rng: Rng, base: Typology['base']): Grammar {
  const pick = <T extends string>(key: string, shares: Record<T, number>): T => {
    const names = Object.keys(shares) as T[];
    return names[Math.max(0, rng.fork(key).weighted(names.map((n) => shares[n])))]!;
  };
  const either = <T extends string>(key: string, yes: T, no: T, p: number): T => (rng.fork(key).chance(p) ? yes : no);

  const order = pick('order', { SOV: 47, SVO: 36, VSO: 12, VOS: 4, OVS: 1 });
  const ov = verbLast(order);
  const adp = either('adp', 'post', 'pre', ov ? 0.92 : 0.1);
  const gen = either('gen', 'GN', 'NG', adp === 'post' ? 0.92 : order === 'SVO' ? 0.18 : 0.06);
  const adj = either('adj', 'AN', 'NA', ov ? 0.52 : order === 'SVO' ? 0.4 : 0.25);
  const num = either('num', 'NumN', 'NNum', ov ? 0.6 : 0.65);
  const dem = either('dem', 'DN', 'ND', ov ? 0.75 : order === 'SVO' ? 0.5 : 0.3);
  const rel = either('rel', 'RelN', 'NRel', ov ? 0.8 : 0.03);
  const typ: Typology = {
    order,
    gen,
    adj,
    num,
    dem,
    rel,
    adp,
    // Without endings the alignment can only show in small words beside the noun: most founders have none.
    align: pick('align', { neutral: 62, 'nom-acc': 24, 'erg-abs': 11, 'split-past': 3 }),
    poss: pick('poss', { dependent: 30, linker: 25, none: 28, head: 17 }),
    // Nobody leaves out a pronoun that nothing else recalls.
    drop: 'no',
    copula: either('copula', 'verb', 'zero', 0.6),
    neg: pick('neg', ov ? { before: 45, after: 35, final: 20 } : { before: 86, after: 5, final: 9 }),
    and: pick('and', ov ? { between: 52, each: 16, last: 32 } : { between: 88, each: 6, last: 6 }),
    q: pick('q', ov ? { final: 58, initial: 8, none: 34 } : { final: 28, initial: 34, none: 38 }),
    relMark: pick('relMark', rel === 'RelN' ? { gap: 48, participle: 42, word: 10 } : { word: 58, gap: 38, participle: 4 }),
    classes: pick('classes', { '0': 60, '2': 17, '3': 14, '5': 9 }),
    base,
    sums: either('sums', 'big-first', 'small-first', 0.8),
    art: pick('art', { none: 76, def: 14, both: 10 }),
    plural: either('plural', 'word', 'none', 0.4),
    counted: either('counted', 'sg', 'pl', 0.55),
    agree: 'no',
    govern: 'bare',
    weak: either('weak', 'after', 'before', order === 'SVO' ? 0.45 : 0.7),
    tense: pick('tense', { none: 34, past: 22, fut: 22, both: 22 }),
    hearsay: either('hearsay', 'yes', 'no', 0.3),
    have: either('have', 'verb', 'at', order === 'SVO' ? 0.75 : 0.4),
    ask: either('ask', 'first', 'there', ov ? 0.2 : 0.75),
    passive: either('passive', 'yes', 'no', 0.45),
    forbid: either('forbid', 'yes', 'no', 0.6),
    want: either('want', 'bare', 'clause', ov ? 0.45 : 0.6),
  };
  return { typ, slots: [], levellings: [], roleCase: {}, affixes: {} };
}
