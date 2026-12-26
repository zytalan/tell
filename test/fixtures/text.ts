/** Everything the tests of the texts need, and a few ways of going through what a text says. */
import { concept, conceptId, hasConcept } from '../../src/tongue/concepts/index.ts';
import type { NP, Utterance } from '../../src/tongue/meaning.ts';
import type { Composition } from '../../src/text/types.ts';

export { concept, conceptId, hasConcept };
export type { Composition, NP, Utterance };
export { lastStory, legendOf, makeWriters, plainNames, translate } from '../../src/text/index.ts';
export { GENRES, type Claim, type DocPlan, type Genre, type Writers } from '../../src/text/types.ts';
export { Lore, sexOf } from '../../src/text/lore.ts';
export { Folk, type Small } from '../../src/text/folk.ts';
export { loadHistory } from '../../tools/world.ts';

/** Goes through a meaning and hands over every object in it. */
export function walk(x: unknown, visit: (y: Record<string, unknown>) => void): void {
  if (Array.isArray(x)) for (const y of x) walk(y, visit);
  else if (typeof x === 'object' && x !== null) {
    visit(x as Record<string, unknown>);
    for (const y of Object.values(x)) walk(y, visit);
  }
}

/** The words of an utterance with the kind of word they are used as. */
export function wordsOf(u: Utterance): { id: string; as: string }[] {
  const out: { id: string; as: string }[] = [];
  walk(u, (y) => {
    if (y['t'] === 'clause') {
      const v = y['v'] as string;
      if (v !== 'be' && v !== 'have') out.push({ id: v, as: 'v' });
      for (const id of (y['adv'] as string[] | undefined) ?? []) out.push({ id, as: 'adv' });
      const pred = y['pred'] as { t: string; id: string } | undefined;
      // "He is not here": what somebody is said to be may be an adverb.
      if (pred?.t === 'adj') out.push({ id: pred.id, as: hasConcept(conceptId(pred.id)) && concept(pred.id).pos === 'adv' ? 'adv' : 'adj' });
    } else if (y['t'] === 'np') {
      const head = y['head'] as { t: string; id: string };
      if (head.t === 'c') out.push({ id: head.id, as: 'n' });
      if (head.t === 'adj') out.push({ id: head.id, as: 'adj' });
      for (const id of (y['adj'] as string[] | undefined) ?? []) out.push({ id, as: 'adj' });
      if (y['unit']) out.push({ id: y['unit'] as string, as: 'n' });
    } else if (y['t'] === 'cry') out.push({ id: y['id'] as string, as: 'cry' });
  });
  return out;
}

/** Everything counted with a number in a piece of meaning. */
export function counted(x: unknown): NP[] {
  const out: NP[] = [];
  walk(x, (y) => void (y['t'] === 'np' && typeof y['count'] === 'number' && out.push(y as unknown as NP)));
  return out;
}
export const amount = (xs: readonly NP[]): number => xs.reduce((n, x) => n + (x.count as number), 0);

const SHEEP = new Set(['sheep', 'ewe', 'ram', 'lamb']);
const PEOPLE = new Set(['man', 'woman', 'person']);
/** Whether a line counts towards a total: ewes and lambs are sheep, singers and smiths are people. */
function goesInto(x: NP, sum: NP): boolean {
  if (x.head.t !== 'c' || sum.head.t !== 'c' || x.unit !== sum.unit) return false;
  if (x.head.id === sum.head.id) return true;
  if (x.unit) return false;
  if (sum.head.id === 'sheep') return SHEEP.has(x.head.id);
  return sum.head.id === 'person' && PEOPLE.has(concept(x.head.id).sort ?? '');
}

/** Sentences that are entries as well: "Slow paid three ounces of silver because he sang at night." */
const ENTRIES = new Set(['pay', 'give', 'bring', 'receive', 'reign', 'sit']);

export interface Sum {
  utt: number;
  says: number;
  /** What the lines above it come to. */
  lines: number;
  /** Whether the text or its claims say that it is wrong. */
  owned: boolean;
}

/** The totals of a text, each with what stands above it. Totals one below the other are of the same lines. */
export function sumsOf(c: Composition): Sum[] {
  const out: Sum[] = [];
  let start = 0;
  c.utterances.forEach((u, i) => {
    if (u.t !== 'sum') return;
    const before = c.utterances.slice(start, i).filter((x) => x.t !== 'sum');
    // A word about what the mice ate is no part of the bill.
    const xs = before.flatMap((x) => (x.t === 'item' ? counted(x) : x.t === 's' ? x.cs.filter((y) => ENTRIES.has(y.v)).flatMap((y) => counted([y.p, y.obl])) : [])).filter((x) => goesInto(x, u.np));
    out.push({ utt: i, says: u.np.count as number, lines: amount(xs), owned: c.claims.some((x) => x.utt === i && x.about === 'quantity' && x.honesty === 'false') });
    if (c.utterances[i + 1]?.t !== 'sum') start = i + 1;
  });
  return out;
}
