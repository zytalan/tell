/** The village in which they live, and why it is called that. */
import type { ConceptId, NameRef } from '../history/types.ts';
import { nameCase } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { X } from './talk.ts';

/** What a small place is called after, by what is there. */
export function village(x: X): { name: Form; called: string; concepts: ConceptId[] } {
  const { land, own } = x;
  const near = land.river ?? land.water ?? land.wood ?? land.heights;
  const trait = near?.traits.find((c) => own.has(c)) ?? 'old';
  const base: ConceptId[] = land.river ? ['ford', 'bank', 'bridge', 'house'] : land.sea ? ['harbour', 'shore', 'house'] : ['well', 'hill', 'house'];
  const head = base.find((c) => own.has(c)) ?? 'house';
  const concepts = [trait, head];
  const ref: NameRef = { t: 'small', id: 'speaker/village', seed: { by: own.comm, year: own.tongues.history.options.endYear + 900, motive: { t: 'describe', concepts } } };
  const name = own.name(ref);
  return { name, called: nameCase(name), concepts };
}
