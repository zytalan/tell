/**
 * Figures. The oldest are strokes and holes, one mark for one sheep and another for a full hand or a full score, in whatever
 * bundles the people count. Those who have letters may use them in the order in which they are learnt.
 */
import type { Draft } from './draft.ts';
import type { NumeralSystem, Sign, SignId } from './types.ts';

/** Values that get a mark of their own, by the number a people counts by. */
const BUNDLES: Record<number, readonly number[]> = {
  5: [1, 5, 25, 125, 625, 3125],
  10: [1, 10, 100, 1000, 10000],
  12: [1, 12, 144, 1728, 20736],
  20: [1, 20, 400, 8000],
  60: [1, 10, 60, 600, 3600],
};
/** Half bundles, for those who get tired of counting nine strokes. */
const HALVES: Record<number, readonly number[]> = { 10: [5, 50, 500], 12: [6, 72, 864], 20: [5, 100, 2000] };

const system = (base: number, kind: NumeralSystem['kind'], units: { n: number; sign: SignId }[], order: NumeralSystem['order']): NumeralSystem => ({ base, kind, units: units.sort((a, b) => a.n - b.n), order });

function figure(draft: Draft, n: number, year: number, origin: Sign['origin'] = { t: 'tally' }): { n: number; sign: SignId } {
  const s = draft.sign(year, origin);
  draft.read(s, year, { t: 'num', n }, 1, { t: 'set' });
  return { n, sign: s.id };
}

/** Marks for bundles, repeated as often as needed. */
export function tallies(draft: Draft, base: number, year: number, order: NumeralSystem['order']): NumeralSystem {
  const rng = draft.rng.fork('tallies');
  const values = [...BUNDLES[base]!, ...(rng.chance(base === 60 || base === 5 ? 0 : base === 20 ? 0.6 : 0.3) ? HALVES[base]! : [])].sort((a, b) => a - b);
  return system(base, 'additive', values.map((n) => figure(draft, n, year)), order);
}

/** The mark at the foot of an account, before the sum. Those who take over the figures take it over with them. */
export function totalSign(draft: Draft, year: number, lender?: Sign): void {
  draft.read(draft.sign(year, lender ? { t: 'borrowed', of: lender.id } : { t: 'tally' }), year, { t: 'mark', what: 'total' }, 1, { t: 'set' });
}

/** Figures thought out by somebody who has seen others count with signs: one for each digit, by place or with a sign for each power. */
export function digits(draft: Draft, base: number, year: number, order: NumeralSystem['order']): NumeralSystem {
  const place = draft.rng.fork('digits').chance(0.35);
  const own = base === 10 || base === 12 ? Array.from({ length: base - 1 }, (_, i) => i + 1) : base === 20 ? [1, 5] : base === 60 ? [1, 10] : [1, 2, 3, 4];
  const units = own.map((n) => figure(draft, n, year, n <= 3 ? { t: 'tally' } : { t: 'invented' }));
  if (place) return system(base, 'positional', [figure(draft, 0, year, { t: 'invented' }), ...units], order);
  const powers = BUNDLES[base]!.filter((n) => n >= base && n <= 10000);
  return system(base, 'multiplicative', [...units, ...powers.map((n) => figure(draft, n, year, { t: 'invented' }))], order);
}

/** The letters in their order for one to nine, ten to ninety and so on. Whoever has too few of them adds up the last. */
export function lettersAsFigures(draft: Draft, letters: readonly SignId[], base: number, year: number, order: NumeralSystem['order']): NumeralSystem {
  const units: { n: number; sign: SignId }[] = [];
  const step = base === 20 ? 20 : base === 12 ? 12 : 10;
  letters.forEach((sign, i) => {
    const n = (1 + (i % (step - 1))) * (i < step - 1 ? 1 : i < 2 * (step - 1) ? step : step * step);
    if (i >= 3 * (step - 1)) return;
    units.push({ n, sign });
    draft.read(draft.get(sign), year, { t: 'num', n }, 0.3, { t: 'set' });
  });
  return system(step, 'additive', units, order);
}

/** The same figures with the signs of those who took them over. */
export const takenOver = (of: NumeralSystem, heir: ReadonlyMap<SignId, SignId>): NumeralSystem => ({ ...of, units: of.units.flatMap(({ n, sign }) => (heir.has(sign) ? [{ n, sign: heir.get(sign)! }] : [])) });

/** The same marks for other bundles: where the lenders' second sign was ten, it is a score to people who count by scores. */
export function newBundles(draft: Draft, of: NumeralSystem, base: number, year: number): NumeralSystem {
  const units = BUNDLES[base]!.slice(0, of.units.length).map((n, i) => ({ n, sign: of.units[i]!.sign }));
  for (const [i, u] of of.units.entries()) {
    const s = draft.get(u.sign);
    s.readings = s.readings.filter((r) => r.reading.t !== 'num');
    if (i < units.length) draft.read(s, year, { t: 'num', n: units[i]!.n }, 1, { t: 'set' });
    else draft.retire(s, year);
  }
  return system(base, 'additive', units, of.order);
}

/** The signs of a number in the order in which they are written. */
export function writeNumber(value: number, sys: NumeralSystem): { n: number; sign: SignId }[] {
  let n = Math.max(0, Math.round(value));
  const out: { n: number; sign: SignId }[][] = [];
  const greedy = (x: number, units: NumeralSystem['units']): { n: number; sign: SignId }[] => {
    const group: { n: number; sign: SignId }[] = [];
    for (let i = units.length - 1; i >= 0 && x > 0; i--) {
      const u = units[i]!;
      if (u.n < 1) continue;
      for (; x >= u.n; x -= u.n) group.push(u);
    }
    return group;
  };
  if (sys.kind === 'additive') {
    for (const u of greedy(n, sys.units)) {
      const last = out[out.length - 1];
      if (last?.[0]!.n === u.n) last.push(u);
      else out.push([u]);
    }
  } else {
    const small = sys.units.filter((u) => u.n > 0 && u.n < sys.base);
    if (sys.kind === 'positional') {
      const zero = sys.units.find((u) => u.n === 0);
      const places: number[] = [];
      for (; n > 0; n = Math.floor(n / sys.base)) places.push(n % sys.base);
      for (const d of places.reverse()) out.push(d === 0 ? (zero ? [zero] : []) : greedy(d, small));
    } else {
      for (const p of sys.units.filter((u) => u.n >= sys.base).reverse()) {
        const d = Math.floor(n / p.n);
        if (d === 0) continue;
        n -= d * p.n;
        out.push([...(d > 1 ? (d < sys.base ? greedy(d, small) : writeNumber(d, sys)) : []), p]);
      }
      if (n > 0) out.push(greedy(n, small));
    }
  }
  return (sys.order === 'big-first' ? out : out.reverse()).flat();
}
