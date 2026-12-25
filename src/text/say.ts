/**
 * Building sentences without ceremony. The constructors of `meaning.ts` name every argument; a text of twenty sentences
 * written that way cannot be read any more. Here the first argument is the verb, the second whoever acts, and the rest is
 * told apart by what it is: a noun phrase is the patient, a string an adverb, `to(...)` an oblique, `when(...)` a clause.
 */
import { concept } from '../tongue/concepts/index.ts';
import type { Clause, ConceptId, Head, Link, NP, NameRef, Num, Oblique, Role, Utterance } from '../tongue/meaning.ts';
import { c, gap, item, nm, pro, s } from '../tongue/meaning.ts';

export { c, gap, item, nm, pro, s };
export type { Clause, ConceptId, NP, NameRef, Oblique, Role, Utterance };

export type Sex = 'f' | 'm';
/** Anybody or anything with a name, and what to say when the name has been said. */
export interface Named {
  ref: NameRef;
  sex: Sex;
}

// -- Noun phrases -----------------------------------------------------------------------------------------------------

export const I = pro(1);
export const you = pro(2);
export const we = pro(1, 'pl');
export const ye = pro(2, 'pl');
export const they = pro(3, 'pl');
/** For things and places; persons should be taken up with `he`. */
export const it = pro(3);
export const he = (w: { sex: Sex }): NP => pro(3, 'sg', { head: { t: 'pro', p: 3, sex: w.sex } });
export const someone = (sex: Sex): NP => he({ sex });
/** "this" standing alone: "This is the grave of Karu." */
export const this_: NP = pro(3, 'sg', { dem: 'this' });

type More = Partial<NP>;
export const the = (id: ConceptId, x: More = {}): NP => c(id, { def: true, ...x });
export const a = (id: ConceptId, x: More = {}): NP => c(id, { def: false, ...x });
export const pl = (id: ConceptId, x: More = {}): NP => c(id, { num: 'pl', def: false, ...x });
export const thepl = (id: ConceptId, x: More = {}): NP => c(id, { num: 'pl', def: true, ...x });
export const this1 = (id: ConceptId, x: More = {}): NP => c(id, { dem: 'this', ...x });
export const that1 = (id: ConceptId, x: More = {}): NP => c(id, { dem: 'that', ...x });
export const my = (id: ConceptId, x: More = {}): NP => c(id, { of: I, ...x });
export const your = (id: ConceptId, x: More = {}): NP => c(id, { of: you, ...x });
export const our = (id: ConceptId, x: More = {}): NP => c(id, { of: we, ...x });
export const their = (id: ConceptId, x: More = {}): NP => c(id, { of: they, ...x });
export const of = (id: ConceptId, whose: NP, x: More = {}): NP => c(id, { of: whose, ...x });
/** So many of a thing: `some(3, 'sheep')`. */
export const some = (count: NP['count'], id: ConceptId, x: More = {}): NP => c(id, { count, ...x });
/** So much of a stuff: `much(30, 'measure', 'grain')`. */
export const much = (count: NP['count'], unit: ConceptId, id: ConceptId, x: More = {}): NP => c(id, { count, unit, ...x });
export const the_ = (id: ConceptId, x: More = {}): NP => ({ t: 'np', head: { t: 'adj', id }, num: 'pl', def: true, ...x });
export const named = (w: Named | NameRef, x: More = {}): NP => nm('ref' in w ? w.ref : w, x);
export const and = (...xs: NP[]): NP => (xs.length < 2 ? xs[0]! : { ...xs[0]!, and: xs.slice(1) });

// -- Roles ------------------------------------------------------------------------------------------------------------

const role =
  (r: Role) =>
  (np: NP): Oblique => ({ role: r, np });
export const at = role('at');
export const to = role('to');
export const from = role('from');
export const through = role('through');
export const with_ = role('with');
export const along = role('along');
export const for_ = role('for');
export const against = role('against');
export const because = role('because');
export const about = role('about');
export const on = role('in-time');
export const during = role('during');
export const like = role('like');
export const under = role('under');
export const over = role('over');
export const before = role('before');
export const behind = role('behind');
export const between = role('between');
export const price = role('price');
export const as = role('as');
export const by = role('by');
export const without = role('without');

// -- Clauses ----------------------------------------------------------------------------------------------------------

export interface Sub {
  link: Link;
  c: Clause;
}
const sub =
  (link: Link) =>
  (x: Clause): Sub => ({ link, c: x });
export const when = sub('when');
export const since = sub('because');
export const if_ = sub('if');
export const until = sub('until');
export const soThat = sub('so-that');
export const after = sub('after');
export const ere = sub('before');
export const although = sub('although');
export const asIf = sub('as');
export const while_ = sub('while');

/** Somebody who gets something or is spoken to. */
export const r = (np: NP): Partial<Clause> => ({ r: np });
export const that = (x: Clause): Partial<Clause> => ({ comp: x });
export const rel = (x: Clause): Partial<NP> => ({ rel: x });
export const heard: Partial<Clause> = { evid: 'heard' };
export const guessed: Partial<Clause> = { evid: 'guessed' };
export const not: Partial<Clause> = { neg: true };
export const why: Partial<Clause> = { ask: 'why' };
/** "... what he wants", "... where it is" after a verb of saying or knowing. */
export const asks = (what: NonNullable<Clause['ask']>, x: Clause): Partial<Clause> => ({ comp: { ...x, mood: 'q', ask: what } });

export type Part = NP | Oblique | Sub | ConceptId | Partial<Clause>;

const SOLE = new Set(['intr', 'motion', 'state']);
const aloneArg = (v: ConceptId): boolean => v === 'be' || (v !== 'have' && SOLE.has(concept(v).frame ?? ''));

function build(v: ConceptId, who: NP | undefined, base: Partial<Clause>, parts: readonly Part[]): Clause {
  const out: Clause = { t: 'clause', v, ...base };
  if (who) out[aloneArg(v) ? 's' : 'a'] = who;
  for (const x of parts) {
    if (typeof x === 'string') out.adv = [...(out.adv ?? []), x];
    else if ('role' in x) out.obl = [...(out.obl ?? []), x];
    else if ('link' in x) out.sub = [...(out.sub ?? []), x];
    else if ('t' in x && x.t === 'np') out.p = x as NP;
    else Object.assign(out, x);
  }
  return out;
}

type Verb = (v: ConceptId, who: NP | undefined, ...parts: Part[]) => Clause;
const verb =
  (base: Partial<Clause>): Verb =>
  (v, who, ...parts) =>
    build(v, who, base, parts);

export const did = verb({ tense: 'past' });
export const has = verb({ tense: 'past', aspect: 'done' });
export const does = verb({ tense: 'pres' });
export const doing = verb({ tense: 'pres', aspect: 'ongoing' });
export const used = verb({ tense: 'past', aspect: 'habitual' });
export const will = verb({ tense: 'fut' });
export const ever = verb({ tense: 'timeless' });
export const may = verb({ mood: 'opt' });
export const mayNot = verb({ mood: 'opt', neg: true });
export const ask = verb({ mood: 'q', tense: 'pres' });
export const asked = verb({ mood: 'q', tense: 'past' });
/** "Who knows ...?", "Who has counted ...?" */
export const who = (v: ConceptId, tense: 'past' | 'pres' | 'fut', ...parts: Part[]): Clause => build(v, it, { mood: 'q', ask: 'who', tense }, parts);
/** Bare clause, for what somebody wants, begins or can. */
export const v_ = verb({});
export const do_ = (v: ConceptId, ...parts: Part[]): Clause => build(v, you, { mood: 'imp' }, parts);
export const dont = (v: ConceptId, ...parts: Part[]): Clause => build(v, you, { mood: 'proh' }, parts);
/** Something happens to somebody: "the king was killed". */
export const got = (v: ConceptId, whom: NP, ...parts: Part[]): Clause => ({ ...build(v, undefined, { tense: 'past', voice: 'pass' }, parts), p: whom });
export const gets = (v: ConceptId, whom: NP, ...parts: Part[]): Clause => ({ ...build(v, undefined, { tense: 'pres', voice: 'pass' }, parts), p: whom });
export const mayGet = (v: ConceptId, whom: NP, ...parts: Part[]): Clause => ({ ...build(v, undefined, { mood: 'opt', voice: 'pass' }, parts), p: whom });
export const makes = (causer: NP, v: ConceptId, who: NP, ...parts: Part[]): Clause => ({ ...build(v, who, { tense: 'past', voice: 'caus' }, parts), causer });

type Pred = ConceptId | NP | Oblique;
const pred = (x: Pred): Clause['pred'] => (typeof x === 'string' ? { t: 'adj', id: x } : 'role' in x ? { t: 'where', at: x } : x);
type Be = (x: NP, p: Pred, ...parts: Part[]) => Clause;
const be =
  (base: Partial<Clause>): Be =>
  (x, p, ...parts) =>
    build('be', x, { pred: pred(p), ...base }, parts);
export const is = be({ tense: 'pres' });
export const was = be({ tense: 'past' });
export const shall = be({ tense: 'fut' });
export const mayBe = be({ mood: 'opt' });
export const isit = be({ mood: 'q', tense: 'pres' });
export const always = be({ tense: 'timeless' });
/** "Where is my silver?"; after a verb of asking "where my silver is". */
export const where = (x: NP, tense: Clause['tense'] = 'pres'): Clause => ({ t: 'clause', v: 'be', s: x, tense, mood: 'q', ask: 'where' });
export const more = (x: NP, id: ConceptId, than: NP, tense: Clause['tense'] = 'timeless'): Clause => ({ t: 'clause', v: 'be', s: x, pred: { t: 'adj', id, degree: 'more' }, tense, obl: [like(than)] });
export const very = (x: NP, id: ConceptId, tense: Clause['tense'] = 'pres'): Clause => ({ t: 'clause', v: 'be', s: x, pred: { t: 'adj', id, degree: 'very' }, tense });

export const can = (who: NP, v: ConceptId, ...parts: Part[]): Clause => does('can', who, that(v_(v, who, ...parts)));
export const cannot = (who: NP, v: ConceptId, ...parts: Part[]): Clause => does('can', who, not, that(v_(v, who, ...parts)));
export const could = (who: NP, v: ConceptId, ...parts: Part[]): Clause => did('can', who, that(v_(v, who, ...parts)));
export const must = (who: NP, v: ConceptId, ...parts: Part[]): Clause => does('must', who, that(v_(v, who, ...parts)));
export const wants = (who: NP, v: ConceptId, ...parts: Part[]): Clause => does('want', who, that(v_(v, who, ...parts)));

// -- Sentences --------------------------------------------------------------------------------------------------------

export const both = (...cs: Clause[]): Utterance => ({ t: 's', cs });
export const andThen = (...cs: Clause[]): Utterance => ({ t: 's', cs, join: 'then' });
export const but = (...cs: Clause[]): Utterance => ({ t: 's', cs, join: 'but' });
export const or = (...cs: Clause[]): Utterance => ({ t: 's', cs, join: 'or' });
export const voc = (np: NP): Utterance => ({ t: 'voc', np });
export const cry = (id: ConceptId, whom?: NP): Utterance => (whom ? { t: 'cry', id, to: whom } : { t: 'cry', id });
export const total = (np: NP): Utterance => ({ t: 'sum', np });
/** Lines without a noun of their own: "To my brother Karu." */
export const line = (...obl: Oblique[]): Utterance => ({ t: 'item', obl });

export type { Head, Num };
