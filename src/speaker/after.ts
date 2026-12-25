/** One winter nobody opens. How one learns of it, and what is in the box. */
import type { Leavings } from './types.ts';
import type { Memory, Telling, X } from './talk.ts';

export function passing(t: Telling): void {
  const { x } = t;
  t.put([`~ The young one opens. ${x.She} is not here any more.`]);
}

export function leavings(x: X, mem: Memory): Leavings {
  const words = [...mem.words.keys(), ...mem.missing.map((m) => m.concept)].map((concept) => ({ concept, form: x.own.form(concept) }));
  return { things: ['A pencil, short.'], words };
}
