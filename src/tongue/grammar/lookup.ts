/**
 * Which word says it.
 *
 * The interlingua speaks in concepts; a language has words for most of them, not for all. What it has no word for, its
 * speakers say all the same: with two words they have ("earth heap" for a hill), with a word made up on the spot from a
 * living ending, with the nearest thing they have a name for, or in the most general way.
 */
import type { Rng } from '../../kernel/index.ts';
import type { ConceptId, NameRef } from '../../history/types.ts';
import { CONCEPTS, DERIVATIONS, concept, hasConcept, type Concept, type Sort } from '../concepts/index.ts';
import type { Clause, NP } from '../meaning.ts';
import { scholar } from '../phon/index.ts';
import type { Speech } from '../speech.ts';
import type { Features, Form, FuncId, Grammar, LexemeId, Morph, Typology, WordToken } from '../types.ts';
import { seam } from './analogy.ts';
import { attach, inflectAs, inflectForm, type Kind } from './inflect.ts';
import { unstressed } from './join.ts';
import { conceptLabel, funcLabel } from './labels.ts';

/** A word on its way into a sentence: which one, what it stands for, and the endings it is to take. */
export interface Word {
  /** -1 for names and for words made up on the spot, whose stem is given. */
  lexeme: LexemeId | -1;
  stem?: Form;
  /** What such a stem was put together from. */
  pieces?: readonly Morph[];
  /** Whose endings it takes; 'x' for none at all. */
  as: Kind | 'x';
  features: Features;
  gloss: string;
  concept?: ConceptId;
  func?: FuncId;
  name?: NameRef;
  num?: number;
}

/** How a meaning is said: with one word, or with several of which the last carries the endings. */
export type Said = { word: Word } | { parts: readonly Word[] };

/** What a language marks, worked out once for each of its states. */
export interface Habits {
  year: number;
  grammar: Grammar;
  /** `n.case`, `n.case=acc`, `v.subj`: what there are endings for. */
  marks: ReadonlySet<string>;
  ways: Map<ConceptId, Said>;
  /** Whether the ending says beyond doubt who acts, by person and by what else the verb form says. */
  told: Map<string, boolean>;
  /** Numbers that have a word of their own, smallest first. */
  numbers: readonly { value: number; id: ConceptId }[];
}

/** How a clause stands in its surroundings. */
export interface How {
  kind: 'main' | 'sub' | 'rel' | 'bare' | 'conv';
  /** Its subject was named just before and may be left out. */
  same?: boolean;
  /** For a relative clause: the thing it is said of, for when a pronoun has to recall it. */
  of?: NP;
}

/** What has to be known while a text is being said. */
export interface Env {
  speech: Speech;
  g: Grammar;
  typ: Typology;
  habits: Habits;
  /** Choices among things equally good; without it the most usual is taken. */
  rng?: Rng;
  /** 0 plain, 1 as old and fine as the language allows. */
  register: number;
  /** What has been spoken of. */
  known: Set<string>;
  /** Numbers are written as numbers. */
  figures: boolean;
  /** The noun whose number is asked for. */
  counting?: NP;
  /** Inside a relative clause: what it is said of. */
  antecedent?: NP;
  /** Says a clause (clause.ts), for noun phrases that contain one. */
  clause(env: Env, c: Clause, how: How): Word[];
}

const PERSONS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'] as const;

const NUMBERS = CONCEPTS.flatMap((c) => (c.pos === 'num' && c.value !== undefined ? [{ value: c.value, id: c.id }] : [])).sort((a, b) => a.value - b.value);

export function habitsOf(speech: Speech): Habits {
  const known = speech.memo.get('habits') as Habits | undefined;
  if (known && known.year === speech.year && known.grammar === speech.grammar) return known;
  const marks = new Set<string>();
  for (const s of speech.grammar.slots)
    for (const e of s.exponents)
      for (const [k, v] of Object.entries(e.when)) {
        marks.add(`${s.pos}.${k}`);
        marks.add(`${s.pos}.${k}=${v}`);
      }
  const habits: Habits = { year: speech.year, grammar: speech.grammar, marks, ways: new Map(), told: new Map(), numbers: NUMBERS.filter((n) => speech.word(n.id) >= 0) };
  speech.memo.set('habits', habits);
  return habits;
}

/**
 * Whether the ending of a verb tells who acts, in the tense and mood in which it stands. Where two persons have come to
 * sound alike the pronoun has to be said again; only "he", of whom one speaks most, is understood without.
 */
export function tells(env: Env, person: string, f: Features): boolean {
  const { speech, habits } = env;
  if (!habits.marks.has('v.subj')) return false;
  const { subj: _subj, obj: _obj, ...rest } = f;
  const key = `${person} ${Object.values(rest).join()}`;
  let out = habits.told.get(key);
  if (out === undefined) {
    const verbs = speech.living('v').slice(0, 4);
    const made = (subj: string): Form[] => verbs.map((v) => inflectAs(speech, v, 'v', { ...rest, subj: subj as Features['subj'] }).form);
    const own = made(person);
    out = person === '3sg' || PERSONS.every((p) => p === person || made(p).filter((x, k) => x === own[k]).length <= 1);
    habits.told.set(key, out);
  }
  return out;
}

export const marks = (env: Env, pos: Kind, feature: keyof Features, value?: string): boolean => env.habits.marks.has(value === undefined ? `${pos}.${feature}` : `${pos}.${feature}=${value}`);

// ---------------------------------------------------------------------------------------------------------------
// Meanings
// ---------------------------------------------------------------------------------------------------------------

const KINDS: Partial<Record<string, Kind>> = { n: 'n', v: 'v', adj: 'adj', num: 'n' };

function plain(lexeme: LexemeId, id: ConceptId): Word {
  if (id.startsWith('f:')) return { lexeme, as: 'x', features: {}, gloss: conceptLabel(id), func: id.slice(2) as FuncId };
  return { lexeme, as: KINDS[concept(id).pos] ?? 'x', features: {}, gloss: conceptLabel(id), concept: concept(id).id };
}

/** Meanings that lie side by side: a word for the one has often come to mean the other. */
const NEAR: ReadonlyMap<ConceptId, readonly [ConceptId, number][]> = (() => {
  const out = new Map<ConceptId, [ConceptId, number][]>();
  const add = (a: ConceptId, b: ConceptId, w: number): void => {
    if (!hasConcept(a) || !hasConcept(b) || concept(a).pos !== concept(b).pos) return;
    const list = out.get(a);
    if (list) list.push([b, w]);
    else out.set(a, [[b, w]]);
  };
  for (const c of CONCEPTS)
    for (const [to, w] of c.drift ?? []) {
      add(c.id, to, w);
      add(to, c.id, w);
    }
  for (const list of out.values()) list.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return out;
})();

/** The word one falls back on when there is no better one. */
const GENERAL: Readonly<Record<Sort, readonly ConceptId[]>> = {
  man: ['man', 'person'],
  woman: ['woman', 'person'],
  person: ['person', 'man'],
  god: ['god', 'lord', 'person'],
  animal: ['animal', 'beast'],
  plant: ['tree', 'grass'],
  thing: ['thing'],
  stuff: ['thing'],
  place: ['place', 'land'],
  time: ['time', 'day'],
  abstract: ['thing', 'word'],
  body: ['body', 'thing'],
  group: ['people', 'person'],
};
const DOING: Readonly<Partial<Record<string, readonly ConceptId[]>>> = {
  motion: ['go', 'come'],
  speech: ['say', 'speak'],
  'say-that': ['say', 'know'],
  'want-to': ['want'],
  ditrans: ['give'],
  state: ['stay', 'dwell'],
  weather: ['fall'],
};

const LABELS = new Map(DERIVATIONS.map((d) => [d.id as string, d.label]));

/** A word made on the spot, the way the language makes such words, out of the word `base` that means `of`. */
export function coined(speech: Speech, pattern: string, base: LexemeId, of: ConceptId, meaning = of): Word | undefined {
  const affix = speech.grammar.affixes[pattern];
  if (!affix) return undefined;
  const from = speech.form(base);
  const stem = attach(speech, from, affix);
  const front = affix.side === 'prefix';
  const cut = seam(from, stem, [unstressed(speech.form(affix.morph))], front);
  const own: Morph = { form: front ? stem.slice(0, cut) : stem.slice(cut), gloss: LABELS.get(pattern) ?? pattern.toUpperCase(), kind: 'affix', lexeme: affix.morph };
  const rest: Morph = { form: front ? stem.slice(cut) : stem.slice(0, cut), gloss: conceptLabel(of), kind: 'stem', lexeme: base };
  const pieces = own.form.length === 0 || rest.form.length === 0 ? [{ form: stem, gloss: `${rest.gloss}.${own.gloss}`, kind: 'stem' as const, lexeme: base }] : front ? [own, rest] : [rest, own];
  const id = concept(meaning).id;
  return { lexeme: -1, stem, pieces, as: KINDS[concept(id).pos] ?? 'x', features: {}, gloss: conceptLabel(id), concept: id };
}

/** The word for something, or for what lies nearest to it. */
function oneWord(speech: Speech, id: ConceptId): Word | undefined {
  const own = speech.word(id);
  if (own >= 0) return plain(own, id);
  for (const [other, w] of NEAR.get(id) ?? []) if (w >= 0.15 && speech.word(other) >= 0) return plain(speech.word(other), other);
  return undefined;
}

function wayOf(speech: Speech, c: Concept): Said {
  const own = speech.word(c.id);
  if (own >= 0) return { word: plain(own, c.id) };
  let best: Said | undefined;
  let most = 0;
  for (const [pattern, base, w] of c.derive ?? []) {
    if (w * 1.3 <= most || speech.word(base) < 0) continue;
    const word = coined(speech, pattern, speech.word(base), base, c.id);
    if (word) [best, most] = [{ word }, w * 1.3];
  }
  for (const [parts, w] of c.build ?? []) {
    if (w <= most || parts.some((p) => speech.word(p) < 0)) continue;
    [best, most] = [{ parts: parts.map((p) => plain(speech.word(p), p)) }, w];
  }
  if (best) return best;
  const near = oneWord(speech, c.id);
  if (near) return { word: near };
  for (const [parts] of c.build ?? []) {
    const words = parts.map((p) => oneWord(speech, p));
    if (words.every((w) => w !== undefined)) return { parts: words };
  }
  const last = c.pos === 'v' ? [...(DOING[c.frame ?? ''] ?? []), 'do', 'make'] : c.pos === 'n' ? [...GENERAL[c.sort ?? 'thing'], 'thing'] : [];
  for (const id of last) if (speech.word(id) >= 0) return { word: plain(speech.word(id), id) };
  // "Like that", with a nod in its direction.
  const like = ['f:adp:like', 'f:dem:that'].filter((id) => speech.word(id) >= 0).map((id) => plain(speech.word(id), id));
  if (like.length > 0) return { parts: like };
  const any = speech.living(c.pos === 'v' ? 'v' : 'n')[0] ?? speech.living('func')[0] ?? 0;
  return { word: plain(any, speech.lexeme(any).concept) };
}

/** How something is said in this language. */
export function say(env: Env, id: ConceptId): Said {
  const { speech, habits, register } = env;
  if (!hasConcept(id)) return say(env, 'thing');
  const c = concept(id);
  if (register > 0.35 && c.pos !== 'num') {
    const old = speech.older(c.id);
    // The finer the speech, the more often the old word is taken out.
    if (old.length > 0 && (env.rng ? env.rng.fork('old', c.id).chance(register) : register > 0.6)) return { word: plain(old[0]!, c.id) };
  }
  let way = habits.ways.get(c.id);
  if (!way) habits.ways.set(c.id, (way = wayOf(speech, c)));
  return way;
}

/** A small word, if the language has it. */
export function small(env: Env, func: FuncId, as: Kind | 'x' = 'x', features: Features = {}): Word[] {
  const lexeme = env.speech.word(`f:${func}`);
  return lexeme < 0 ? [] : [{ lexeme, as, features, gloss: funcLabel(func), func }];
}

export function nameWord(env: Env, ref: NameRef, features: Features): Word {
  const stem = env.speech.name(ref).form;
  const text = scholar(stem);
  return { lexeme: -1, stem, as: 'n', features, gloss: text.charAt(0).toUpperCase() + text.slice(1), name: ref };
}

// ---------------------------------------------------------------------------------------------------------------
// Into the text
// ---------------------------------------------------------------------------------------------------------------

/** The word with its endings, as it sounds. */
export function shape(speech: Speech, w: Word): { form: Form; morphs: Morph[] } {
  if (w.as === 'x') {
    const form = w.stem ?? speech.form(w.lexeme);
    return { form, morphs: w.pieces ? w.pieces.slice() : [{ form, gloss: w.gloss, kind: 'stem', lexeme: w.lexeme }] };
  }
  if (w.stem === undefined) return inflectAs(speech, w.lexeme, w.as, w.features, w.gloss);
  const made = inflectForm(speech, w.stem, w.as, w.features, w.gloss);
  const { pieces, stem } = w;
  if (!pieces?.length) return made;
  // The seams inside a stem can be shown as long as the endings have left it as it was; what it is made of is known anyway.
  const root = pieces.find((p) => p.kind === 'stem') ?? pieces[0]!;
  const morphs = made.morphs.flatMap((m) => (m.kind !== 'stem' || m.gloss !== w.gloss ? [m] : m.form === stem ? pieces : [{ ...m, gloss: pieces.map((p) => p.gloss).join('.'), lexeme: root.lexeme }]));
  return { form: made.form, morphs };
}

export function token(speech: Speech, w: Word, utt: number): WordToken {
  const { form, morphs } = shape(speech, w);
  const out: WordToken = { form, morphs, lexeme: w.lexeme, utt };
  if (w.concept !== undefined) out.concept = w.concept;
  if (w.func !== undefined) out.func = w.func;
  if (w.name !== undefined) out.name = w.name;
  if (w.num !== undefined) out.num = w.num;
  if (Object.values(w.features).some((v) => v !== undefined)) out.features = w.features;
  return out;
}
