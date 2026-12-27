/** What the player believes, and every text as it reads under these beliefs. */
import { apply } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { english } from './plain.ts';
import { keyOf } from './texts.ts';
import type { Evidence, KnownId, MoundId, Notebook, ReadLine, ReadWord, Text, TypeId, Value } from './types.ts';

export const emptyNotebook = (): Notebook => ({ values: new Map(), meanings: new Map(), endings: new Map(), equations: [], laws: [], joins: [], facts: [] });

/** The same notebook with one value changed; `undefined` rubs it out. Ink is only overwritten by ink. */
export function withValue(n: Notebook, type: TypeId, value: Value | undefined, hand: 'pencil' | 'ink' = 'pencil'): Notebook {
  const old = n.values.get(type);
  if (old?.hand === 'ink' && hand === 'pencil') return n;
  const values = new Map(n.values);
  if (value === undefined) values.delete(type);
  else values.set(type, { value, hand });
  return { ...n, values };
}

/** What a word of the texts means according to the notebook: said outright, or by way of what it is equated with. */
function meaningOf(key: string, n: Notebook, e: Evidence, equated: ReadonlyMap<string, Notebook['equations'][number]>): string | undefined {
  const said = n.meanings.get(key);
  if (said) return said.means;
  const eq = equated.get(key);
  if (eq?.mound !== undefined) return `Mound ${eq.mound + 1}`;
  if (eq?.known !== undefined) return e.words[eq.known]?.means;
  return undefined;
}

/** A text with everything filled in. A change of one value needs all texts of the script again: a millisecond for a hundred. */
export function read(text: Text, n: Notebook, e: Evidence): ReadLine[] {
  const equated = new Map(n.equations.map((q) => [q.word, q]));
  const lines: ReadLine[] = [];
  for (const w of text.words) {
    const values = w.types.map((t) => (t < 0 ? null : (n.values.get(t)?.value ?? null)));
    let sound = '';
    let number = 0;
    let figures = 0;
    let complete = true;
    let gloss = meaningOf(keyOf(w.types), n, e, equated);
    for (const v of values) {
      if (!v) complete = false;
      else if (v.t === 'sound') sound += v.form;
      else if (v.t === 'num') [number, figures] = [number + v.n, figures + 1];
      else if (v.t === 'word') gloss ??= v.means;
      // A class sign says what kind of thing the word is; it is not read.
      else if (v.t === 'class') gloss ??= `(${v.field})`;
    }
    const out: ReadWord = { signs: w.signs, values, sound, complete };
    if (gloss !== undefined) out.gloss = gloss;
    if (figures > 0 && figures === values.length) [out.number, out.gloss] = [number, String(number)];
    (lines[w.line] ??= { words: [] }).words.push(out);
  }
  return lines.map((l) => l ?? { words: [] });
}

/** Word by word, with what is not understood left as it sounds, or as a dash. */
export const literal = (line: ReadLine, say: (f: Form) => string): string =>
  line.words.map((w) => (w.gloss !== undefined ? english(w.gloss) : w.complete && w.sound !== '' ? `*${say(w.sound)}*` : '–')).join(' ');

/** How a word would sound in the other language if the laws of the notebook are right. */
export function carry(form: Form, laws: readonly Notebook['laws'][number][]): Form {
  let f = form;
  for (const { rule } of laws) f = apply(rule, f);
  return f;
}

/** What is less likely than not is not written into a notebook, not even in pencil. */
export const WORTH_A_PENCIL = 0.5;

/** What can be written into a notebook of what somebody has found. */
export interface Findings {
  values: ReadonlyMap<TypeId, { form: Form; sure: number }>;
  equations: readonly { word: string; known?: KnownId; mound?: MoundId; sure: number }[];
  meanings: readonly { word: string; means: string; sure: number }[];
}

/** Findings written into a notebook in pencil. Of one sign or word one thing is said: what stood there in pencil gives way, and what stands there in ink stays. */
export function jot(n: Notebook, r: Findings): Notebook {
  const values = new Map(n.values), inked = new Set([...n.equations.filter((q) => q.hand === 'ink').map((q) => q.word), ...[...n.meanings].filter(([, m]) => m.hand === 'ink').map(([w]) => w)]);
  for (const [t, v] of r.values) if (values.get(t)?.hand !== 'ink' && v.sure >= WORTH_A_PENCIL && v.form !== '') values.set(t, { value: { t: 'sound', form: v.form }, hand: 'pencil' });
  const good = <T extends { word: string; sure: number }>(list: readonly T[]): T[] => list.filter((q) => q.sure >= WORTH_A_PENCIL && !inked.has(q.word));
  const equations = good(r.equations).map(({ word, known, mound }) => ({ word, ...(known === undefined ? {} : { known }), ...(mound === undefined ? {} : { mound }), hand: 'pencil' as const })), equated = new Set(equations.map((q) => q.word));
  const meanings = good(r.meanings).filter((m) => !equated.has(m.word)).map((m) => [m.word, { means: m.means, hand: 'pencil' as const }] as const), said = new Set([...equated, ...meanings.map(([w]) => w)]);
  return {
    ...n, values,
    equations: [...n.equations.filter((q) => !said.has(q.word)), ...equations],
    meanings: new Map([...[...n.meanings].filter(([w]) => !said.has(w)), ...meanings]),
  };
}
