/** How numbers are said: twenty seven, seven and twenty, four tens, three twenties five. */
import type { ConceptId } from '../../history/types.ts';
import { unstressed } from './join.ts';
import { coined, say, shape, small, type Env, type Word } from './lookup.ts';

/** The round numbers one goes on counting with. */
const ROUND: Readonly<Record<string, readonly number[]>> = {
  '5': [5, 10, 20, 100, 1000, 10000],
  '10': [10, 100, 1000, 10000],
  '12': [12, 100, 1000, 10000],
  '20': [20, 100, 1000, 10000],
  '60': [10, 60, 600, 1000, 10000],
};

type Part = ConceptId | '+';

/** The words of a number as concepts, in order; '+' where one is added to the other. */
function parts(env: Env, n: number): Part[] {
  const { numbers } = env.habits;
  const { base, sums } = env.typ;
  const own = numbers.find((x) => x.value === n);
  if (own) return [own.id];
  const round = ROUND[base]!;
  const smallest = round[0]!;
  // What can be added to: a round number, or a multiple of the smallest with a word of its own ("thirty").
  const open = numbers.filter((x) => x.value < n && (round.includes(x.value) || x.value % smallest === 0));
  const top = open[open.length - 1] ?? numbers.filter((x) => x.value < n).pop();
  if (!top) return numbers.length > 0 ? [numbers[0]!.id] : [];
  const times = Math.floor(n / top.value);
  // Four times ten, but not two times twenty where people count in tens.
  const unit = times === 1 || round.includes(top.value) ? top : ([...open].reverse().find((x) => round.includes(x.value)) ?? top);
  const q = Math.floor(n / unit.value);
  const rest = n - q * unit.value;
  const most: Part[] = q === 1 ? [unit.id] : [...parts(env, q), unit.id];
  if (rest === 0) return most;
  const least = parts(env, rest);
  return sums === 'small-first' && unit.value < 100 ? [...least, '+', ...most] : [...most, '+', ...least];
}

/** The words of a number. "Three and twenty" always has its "and", "twenty three" only in some languages. */
export function numberWords(env: Env, n: number): Word[] {
  const out: Word[] = [];
  const and = env.typ.sums === 'small-first' || env.typ.and === 'each' || env.typ.base === '5';
  for (const p of parts(env, Math.max(1, Math.round(n)))) {
    if (p === '+') out.push(...(and ? small(env, 'link:and') : []));
    else {
      const said = say(env, p);
      if ('word' in said) out.push({ ...said.word, as: 'x' });
    }
  }
  return out;
}

/** A number as one word, the way it stands behind the figures of an account. */
export function numberToken(env: Env, n: number): Word {
  const words = numberWords(env, n);
  const forms = words.map((w) => shape(env.speech, w).form);
  const pieces = words.map((w, i) => ({ form: i < words.length - 1 ? unstressed(forms[i]!) : forms[i]!, gloss: w.gloss, kind: 'stem' as const, lexeme: w.lexeme }));
  const alone = words.length === 1 ? words[0]! : undefined;
  return {
    lexeme: alone?.lexeme ?? -1,
    ...(alone ? {} : { stem: pieces.map((p) => p.form).join(''), pieces }),
    as: 'x',
    features: {},
    gloss: pieces.map((p) => p.gloss).join('.'),
    ...(alone?.concept !== undefined ? { concept: alone.concept } : {}),
    num: n,
  };
}

/** A number in a sentence: in words, unless they are many. */
export function numeral(env: Env, n: number): Word[] {
  if (env.figures) return [numberToken(env, n)];
  const words = numberWords(env, n);
  return words.length <= 2 ? words : [numberToken(env, n)];
}

/** "Third": a word of its own, or made from "three", or "three" with a small word, or just "three" after the noun. */
export function ordinal(env: Env, n: number): { word: Word[]; plain: boolean } {
  if (env.figures) return { word: [numberToken(env, n)], plain: true };
  const id = (['first', 'second', 'third'] as const)[n - 1];
  if (id && env.speech.word(id) >= 0) {
    const said = say(env, id);
    if ('word' in said) return { word: [said.word], plain: false };
  }
  const base = numeral(env, n);
  const last = base[base.length - 1]!;
  if (env.g.affixes.ordinal && last.concept !== undefined && last.lexeme >= 0) {
    const made = coined(env.speech, 'ordinal', last.lexeme, last.concept);
    if (made) return { word: [...base.slice(0, -1), { ...made, as: 'adj' }], plain: false };
  }
  const mark = small(env, 'ord');
  return mark.length > 0 ? { word: env.typ.adp === 'post' ? [...base, ...mark] : [...mark, ...base], plain: false } : { word: base, plain: true };
}
