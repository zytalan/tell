/**
 * Noun phrases: who and what, how many, which, whose.
 *
 * Every part stands before or after the noun as the habits of the language have it, the nearer the more closely it belongs
 * to the noun: relative clause, owner, "this", number, quality, NOUN, and the mirror image on the other side.
 */
import type { CaseId, Features } from '../types.ts';
import type { ConceptId, NP, Num, Oblique, Person, Role } from '../meaning.ts';
import { concept, hasConcept } from '../concepts/index.ts';
import { classOf } from './classes.ts';
import { inflectAs, inflectForm } from './inflect.ts';
import { marks, nameWord, say, small, type Env, type Said, type Word } from './lookup.ts';
import { numberToken, numeral, ordinal } from './number.ts';
import { pluralWord } from './develop.ts';
import { bent } from './traits.ts';

type Side = 'before' | 'after';

/** Nouns that say themselves how many they are. */
const uncountable = (id: ConceptId): boolean => {
  if (!hasConcept(id)) return false;
  const c = concept(id);
  return c.pos === 'n' && (c.en.mass === true || c.en.p === undefined);
};
const unique = (id: ConceptId): boolean => hasConcept(id) && concept(id).unique === true;

export const isPronoun = (x: NP): boolean => x.head.t === 'pro' && !x.dem && !x.appos && !x.rel && !x.and && x.count === undefined;

/** A pronoun, or the empty place in a relative clause when it has to be filled with one. */
export const recalls = (x: NP): boolean => isPronoun(x) || x.head.t === 'gap';

/** Whether the listener knows which one is meant. */
export function definite(env: Env, x: NP): boolean {
  if (x.def !== undefined) return x.def;
  if (x.head.t === 'name' || x.head.t === 'pro' || x.dem || x.ord !== undefined) return true;
  if (typeof x.count === 'number' || x.count === 'no' || x.count === 'many' || x.count === 'few') return false;
  if (x.of) return true;
  return x.head.t === 'c' && (unique(x.head.id) || env.known.has(x.head.id));
}

/** Person and number for the verb. Where counted nouns stay singular, so does the verb. */
export function personOf(env: Env, x: NP): { p: Person; num: Num } {
  if (x.head.t === 'gap') return env.antecedent ? personOf(env, env.antecedent) : { p: 3, num: x.num ?? 'sg' };
  const all = [x, ...(x.and ?? [])];
  let p: Person = 3;
  for (const y of all) if (y.head.t === 'pro' && y.head.p < p) p = y.head.p;
  // A people is many, whether its name has an ending for that or not.
  const people = x.head.t === 'name' && x.head.ref.t === 'people' && x.num === undefined;
  const many = all.length > 1 || people || (typeof x.count === 'number' ? x.count !== 1 && env.typ.counted === 'pl' : x.num === 'pl');
  return { p, num: many ? 'pl' : 'sg' };
}

// ---------------------------------------------------------------------------------------------------------------
// Meanings that take more than one word
// ---------------------------------------------------------------------------------------------------------------

/** The case endings and the like go on the last word; what is said of it stands where such things stand in the language. */
export function spread(env: Env, said: Said, head: (w: Word) => Word): { before: Word[]; words: Word[]; after: Word[] } {
  if ('word' in said) return { before: [], words: [head(said.word)], after: [] };
  const { typ } = env;
  const parts = said.parts;
  const main = parts[parts.length - 1]!;
  const before: Word[] = [];
  const after: Word[] = [];
  for (const w of parts.slice(0, -1)) {
    const front =
      w.as === 'n' && w.concept !== undefined && concept(w.concept).pos === 'n' ? (main.as === 'v' ? typ.order === 'SOV' || typ.order === 'OVS' : typ.gen === 'GN')
      : w.as === 'adj' ? main.as !== 'n' || typ.adj === 'AN'
      : w.as === 'v' ? (main.as === 'v' ? true : typ.rel === 'RelN')
      : w.func?.startsWith('adp:') ? typ.adp === 'pre'
      : main.as === 'n' ? typ.num === 'NumN'
      : true;
    const shaped: Word = w.as === 'v' ? { ...w, features: marks(env, 'v', 'nf', main.as === 'v' ? 'conv' : 'ptcp') ? { nf: main.as === 'v' ? 'conv' : 'ptcp' } : {} } : w;
    if (front) before.push(shaped);
    else after.push(shaped);
  }
  return { before: [], words: [...before, head(main), ...after], after: [] };
}

// ---------------------------------------------------------------------------------------------------------------
// One noun with its company
// ---------------------------------------------------------------------------------------------------------------

/** Features that adjectives and "this" share with their noun. */
function agreeing(env: Env, f: Features, cls: number): Features {
  const out: Features = {};
  if (env.typ.agree === 'yes') {
    if (f.num) out.num = f.num;
    if (f.case) out.case = f.case;
    if (f.def) out.def = f.def;
  }
  if (cls > 0 && marks(env, 'adj', 'cls')) out.cls = cls;
  return out;
}

export function adjective(env: Env, id: ConceptId, features: Features): Word[] {
  return spread(env, say(env, id), (w) => (w.as === 'x' ? w : { ...w, as: 'adj', features })).words;
}

function quantifier(env: Env, x: NP): Word[] {
  if (env.counting === x) return small(env, 'ask:how-many');
  if (x.count === undefined) return [];
  return typeof x.count === 'number' ? numeral(env, x.count) : small(env, `quant:${x.count}`);
}

/** The owner, with whatever ties it to what it owns: an ending, a small word, or nothing. */
function owner(env: Env, of: NP, gen: 'GN' | 'NG'): { words: Word[]; close: boolean } {
  const { g, typ } = env;
  const kase = g.roleCase.of;
  if (kase) return { words: phrase(env, of, kase), close: false };
  const words = phrase(env, of);
  if (typ.poss === 'linker' || typ.poss === 'dependent') {
    const link = small(env, 'gen');
    return { words: gen === 'GN' ? [...words, ...link] : [...link, ...words], close: false };
  }
  return { words, close: true };
}

function single(env: Env, x: NP, kase?: CaseId): Word[] {
  const { typ, speech } = env;
  if (recalls(x)) {
    const { p, num } = personOf(env, x);
    return pronoun(env, p, num, kase);
  }

  const id = x.head.t === 'c' ? x.head.id : undefined;
  const isName = x.head.t === 'name';
  const mass = id !== undefined && uncountable(id);
  const def = definite(env, x);
  const counted = typeof x.count === 'number' || env.counting === x;
  const number: Num = isName ? 'sg' : typeof x.count === 'number' && !x.unit ? (x.count === 1 ? 'sg' : typ.counted) : mass ? 'sg' : (x.num ?? (env.counting === x ? typ.counted : 'sg'));

  // The endings of the noun.
  const f: Features = {};
  if (marks(env, 'n', 'num') && !isName) f.num = number;
  const bare = kase ?? plainCase(env);
  if (bare) f.case = bare;
  // "House-my"; and where the thing owned is marked, "the king house-his".
  let owned = x.of && marks(env, 'n', 'poss') && (recalls(x.of) || typ.poss === 'head') ? personOf(env, x.of) : undefined;
  if (owned && !(marks(env, 'n', 'poss', `${owned.p}${owned.num}`) && x.head.t === 'c' && heardOwner(env, x.head.id, f, `${owned.p}${owned.num}`))) owned = undefined;
  if (owned) f.poss = `${owned.p}${owned.num}`;
  const possessed = x.of !== undefined;
  // "My house" or "the my house": what is owned is known, and only some languages say so once more.
  const overt = !possessed || bent(speech, 'owned') > 0.4;
  if (marks(env, 'n', 'def') && !isName && !x.dem && (overt || !def)) f.def = def ? 'def' : 'indef';

  // The noun.
  let core: Word[];
  let cls = 0;
  if (x.head.t === 'name') {
    const w = nameWord(env, x.head.ref, f);
    cls = typ.classes === '0' ? 0 : classOf(speech, -1, NAMED[x.head.ref.t] ?? 'person');
    core = [w];
  } else if (x.head.t === 'n') core = [numberToken(env, x.head.n)];
  else if (x.head.t === 'pro') core = small(env, `dem:${x.dem ?? 'that'}`, 'n', f);
  else {
    const said = say(env, x.head.t === 'adj' ? x.head.id : x.head.t === 'c' ? x.head.id : 'thing');
    const main = 'word' in said ? said.word : said.parts[said.parts.length - 1]!;
    if (typ.classes !== '0') cls = classOf(speech, main.lexeme, main.concept);
    core = spread(env, said, (w) => ({ ...w, as: 'n', features: cls > 0 && marks(env, 'n', 'cls') && x.head.t === 'c' ? { ...f, cls } : f })).words;
  }

  // What stands around it, from near to far.
  const near: Record<Side, Word[][]> = { before: [], after: [] };
  const put = (side: Side, words: Word[]): void => void (words.length > 0 && near[side].push(words));
  const with_ = agreeing(env, f, cls);
  const adjectives = x.adj?.map((a) => adjective(env, a, with_)) ?? [];
  if (x.count === 'other') adjectives.push(small(env, 'quant:other', 'adj', with_));
  for (const a of adjectives) put(typ.adj === 'AN' ? 'before' : 'after', a);

  if (x.unit) {
    // "Thirty measures grain", and "of grain" where the owner has an ending and measures are treated as owners.
    const unit = single(env, { t: 'np', head: { t: 'c', id: x.unit }, count: x.count, def: false }, kase);
    core = kase && core[0] ? core.map((w) => ({ ...w, features: { ...w.features, case: env.g.roleCase.of && bent(speech, 'measures') > 0 ? env.g.roleCase.of : plainCase(env) } })) : core;
    put(typ.num === 'NumN' ? 'before' : 'after', unit);
  } else if (x.ord !== undefined) {
    const { word, plain } = ordinal(env, x.ord);
    put(!plain && typ.num === 'NumN' ? 'before' : plain && !env.figures ? 'after' : typ.num === 'NumN' ? 'before' : 'after', word);
  }
  const quant = x.unit || x.count === 'other' ? [] : quantifier(env, x);
  const several = number === 'pl' && quant.length === 0 && !counted && !marks(env, 'n', 'num', 'pl') && typ.plural === 'word';
  const numbers = several ? plural(env) : quant;
  put(typ.num === 'NumN' ? 'before' : 'after', numbers);

  if (x.dem && x.head.t !== 'pro') put(typ.dem === 'DN' ? 'before' : 'after', small(env, `dem:${x.dem}`, 'adj', with_));
  else if (!isName && x.head.t !== 'pro' && x.head.t !== 'n' && typ.art !== 'none') {
    const wants = def ? (overt ? 'def' : undefined) : typ.art === 'both' && number === 'sg' && !mass && x.count === undefined ? 'indef' : undefined;
    if (wants && !marks(env, 'n', 'def', wants) && !(def && x.count !== undefined && typeof x.count !== 'number')) put(typ.dem === 'DN' ? 'before' : 'after', small(env, `art:${wants}`, 'adj', with_));
  }

  if (x.of && !(owned && recalls(x.of))) {
    // In old and solemn speech the owner may stand on the other side, as long as something marks it as the owner.
    const turned = env.register > 0.6 && env.g.roleCase.of !== undefined;
    const gen = turned ? (typ.gen === 'GN' ? 'NG' : 'GN') : typ.gen;
    const { words, close } = owner(env, x.of, gen);
    if (typ.poss === 'head' && !owned && !recalls(x.of)) {
      const { p, num } = personOf(env, x.of);
      const his = small(env, `pro:${p}${num}`);
      core = gen === 'GN' ? [...his, ...core] : [...core, ...his];
    }
    if (gen === 'NG' && close) near.after.unshift(words);
    else put(gen === 'GN' ? 'before' : 'after', words);
  }

  if (id !== undefined) env.known.add(id);
  if (x.rel) put(typ.rel === 'RelN' ? 'before' : 'after', env.clause(env, x.rel, { kind: 'rel', of: { ...x, rel: undefined } }));
  const out = [...near.before.reverse().flat(), ...core, ...near.after.flat()];
  for (const a of x.appos ?? []) out.push(...phrase(env, a, kase));
  return out;
}

/** What sort of thing bears a name, for languages with classes. */
const NAMED: Readonly<Partial<Record<string, ConceptId>>> = { person: 'person', deity: 'god', people: 'people', settlement: 'town' };

/**
 * The case of a noun that has no ending for what it does, in a language that has cases. Where that case has an ending of its
 * own it is not said by default: a marked nominative belongs to the subject and to nobody else.
 */
function plainCase(env: Env): CaseId | undefined {
  if (!marks(env, 'n', 'case')) return undefined;
  const plain = env.typ.align === 'erg-abs' ? 'abs' : 'nom';
  return marks(env, 'n', 'case', plain) ? undefined : plain;
}

/** Whether the ending for an owner makes a difference on this noun. "Her" may be no ending at all, and an ending may have worn away. */
function heardOwner(env: Env, id: ConceptId, features: Features, poss: NonNullable<Features['poss']>): boolean {
  const said = say(env, id);
  const w = 'word' in said ? said.word : said.parts[said.parts.length - 1]!;
  if (w.as === 'x') return false;
  const shape = (f: Features): string => (w.stem === undefined ? inflectAs(env.speech, w.lexeme, 'n', f) : inflectForm(env.speech, w.stem, 'n', f, w.gloss)).form;
  return shape({ ...features, poss }) !== shape(features);
}

export function pronoun(env: Env, p: Person, num: Num, kase?: CaseId): Word[] {
  const its = kase ?? plainCase(env);
  return small(env, `pro:${p}${num}`, 'n', its ? { case: its } : {});
}

function plural(env: Env): Word[] {
  const id = pluralWord(env.speech);
  const said = say(env, id);
  return 'word' in said ? [{ ...said.word, as: 'x', gloss: 'PL' }] : [];
}

/** A noun phrase with all that is joined to it by "and". */
export function phrase(env: Env, x: NP, kase?: CaseId): Word[] {
  if (!x.and || x.and.length === 0) return single(env, x, kase);
  const { and: more, ...first } = x;
  const all = [first, ...more].map((y) => single(env, y, kase));
  const link = (): Word[] => small(env, 'link:and');
  const post = env.typ.adp === 'post';
  return all.flatMap((words, i) => {
    switch (env.typ.and) {
      case 'each':
        return post ? [...words, ...link()] : [...link(), ...words];
      case 'last':
        return i < all.length - 1 ? words : post ? [...words, ...link()] : [...link(), ...words];
      case 'between':
        return i === 0 ? words : [...link(), ...words];
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------------------------------------------

/** A noun phrase in a role: with the case that does this work, or with an adposition and the case that goes with it. */
export function oblique(env: Env, { role, np }: Oblique): Word[] {
  return inRole(env, np, role);
}

export function inRole(env: Env, np: NP, role: Role): Word[] {
  const { g, typ } = env;
  const kase = g.roleCase[role];
  if (kase) {
    const known = new Set(env.known);
    const words = phrase(env, np, kase);
    if (audible(env, words, kase)) return words;
    // On this noun nothing is left of the ending, or it never had it: then a small word has to say it.
    env.known = known;
  }
  const adp = small(env, `adp:${role}`);
  // Time needs no word where none is at hand: "that day he came".
  const words = phrase(env, np, adp.length > 0 && typ.govern !== 'bare' ? typ.govern : undefined);
  return typ.adp === 'post' ? [...words, ...adp] : [...adp, ...words];
}

/** Whether the case of a phrase can be heard: some word in it sounds different for it. */
export function audible(env: Env, words: readonly Word[], kase: CaseId | undefined): boolean {
  if (!kase) return false;
  return words.some((w) => {
    if (w.as === 'x' || w.features.case !== kase) return false;
    const { case: _, ...rest } = w.features;
    const with_ = w.stem === undefined ? inflectAs(env.speech, w.lexeme, w.as, w.features) : inflectForm(env.speech, w.stem, w.as, w.features, w.gloss);
    const without = w.stem === undefined ? inflectAs(env.speech, w.lexeme, w.as, rest) : inflectForm(env.speech, w.stem, w.as, rest, w.gloss);
    return with_.form !== without.form;
  });
}
