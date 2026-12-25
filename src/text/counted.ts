/**
 * What the figures of a text count. The sentence knows that there were three jars of wine; the words of a language only have
 * a "three", a "jar" and a "wine" somewhere in it, in their own order. A clerk who draws the jar has to know which is which.
 */
import type { ConceptId } from '../history/types.ts';
import type { Counted } from '../script/types.ts';
import { concept, conceptId, hasConcept } from '../tongue/concepts/index.ts';
import type { NP, Utterance } from '../tongue/meaning.ts';
import type { WordToken } from '../tongue/types.ts';

interface Amount {
  id: ConceptId;
  unit?: ConceptId;
  n: number;
}

/** Everything in an utterance that comes with a number, in the order in which it was thought of. */
function amounts(u: Utterance): Amount[] {
  const out: Amount[] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) for (const y of x) walk(y);
    else if (x && typeof x === 'object') {
      const np = x as Partial<NP>;
      if (np.t === 'np' && typeof np.count === 'number' && np.head?.t === 'c') out.push({ id: conceptId(np.head.id), n: np.count, ...(np.unit ? { unit: conceptId(np.unit) } : {}) });
      for (const y of Object.values(x)) walk(y);
    }
  };
  walk(u);
  return out;
}

const valueOf = (t: WordToken): number | undefined => t.num ?? (t.concept !== undefined && !t.name && hasConcept(t.concept) ? concept(t.concept).value : undefined);

/** What a row of number words comes to: "three ten four" is 34, "four and ten" 14. Undefined if there is something else in it. */
function sumOf(words: readonly WordToken[], from: number, to: number): number | undefined {
  let sum = 0;
  let now = 0;
  for (let i = from; i < to; i++) {
    const v = valueOf(words[i]!);
    if (v === undefined) {
      if (words[i]!.func !== 'link:and' || i === from || i === to - 1) return undefined;
      sum += now;
      now = 0;
    } else if (now === 0) now = v;
    else if (v > now) now *= v;
    else {
      sum += now;
      now = v;
    }
  }
  return sum + now;
}

/** The longest row of words that can make up one number. */
const MOST = 9;

export function countedIn(utterances: readonly Utterance[], words: readonly WordToken[]): Counted[] {
  const out: Counted[] = [];
  const taken = new Set<number>();
  let from = 0;
  utterances.forEach((u, k) => {
    while (from < words.length && words[from]!.utt < k) from++;
    let to = from;
    while (to < words.length && words[to]!.utt === k) to++;
    for (const { id, unit, n } of amounts(u)) {
      const nouns = (what: ConceptId): number[] => {
        const list: number[] = [];
        for (let i = from; i < to; i++) if (!taken.has(i) && words[i]!.concept === what && !words[i]!.name) list.push(i);
        return list;
      };
      // Number, measure and thing stand close together, in whatever order.
      let best: { noun: number; unit: number; a: number; b: number; far: number } | undefined;
      for (let a = from; a < to; a++) {
        if (taken.has(a) || valueOf(words[a]!) === undefined) continue;
        for (let b = Math.min(to, a + MOST); b > a; b--) {
          if (taken.has(b - 1) || sumOf(words, a, b) !== n) continue;
          const off = (i: number): number => (i < a ? a - i : i - b + 1);
          for (const noun of nouns(id))
            for (const m of unit ? nouns(unit) : [-1]) {
              const far = m < 0 ? off(noun) : 2 * off(m) + Math.abs(noun - m);
              if (!best || far < best.far) best = { noun, unit: m, a, b, far };
            }
          break;
        }
      }
      if (!best || best.far > 12) continue;
      for (const i of [best.noun, best.unit]) taken.add(i);
      for (let i = best.a; i < best.b; i++) taken.add(i);
      out.push({ concept: id, noun: best.noun, ...(unit ? { unit: { concept: unit, word: best.unit } } : {}), figure: [best.a, best.b], n });
    }
    from = to;
  });
  return out;
}
