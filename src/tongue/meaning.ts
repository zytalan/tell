/**
 * The interlingua: what a text says, before it is said in any language.
 *
 * The text stage writes documents as lists of `Utterance`s. The tongue stage realises them as words of a particular
 * language in a particular century; `src/text/english.ts` renders the same structures as readable English. Keeping both
 * sides on one structure is what makes glosses and translations exact.
 */
import type { ConceptId, NameRef } from '../history/types.ts';

export type { ConceptId, NameRef };

export type Num = 'sg' | 'pl';
export type Person = 1 | 2 | 3;

export type Head =
  /** A common noun. */
  | { t: 'c'; id: ConceptId }
  /** A proper name. */
  | { t: 'name'; ref: NameRef }
  /** A pronoun; `sex` only matters for languages (and English) that mark it. */
  | { t: 'pro'; p: Person; sex?: 'f' | 'm' }
  /** The relativised position inside a relative clause ("who", "which"). */
  | { t: 'gap' }
  /** A bare number standing for a thing counted, as in accounts. */
  | { t: 'n'; n: number }
  /** An adjective used as a noun: "the great", "the dead". */
  | { t: 'adj'; id: ConceptId };

export interface NP {
  t: 'np';
  head: Head;
  num?: Num;
  /** Undefined lets the realiser decide: names, possessed nouns and second mentions are definite. */
  def?: boolean;
  dem?: 'this' | 'that';
  /** A cardinal, or a quantifier. */
  count?: number | 'all' | 'many' | 'few' | 'every' | 'no' | 'other' | 'half';
  /** Ordinal: "the third year". */
  ord?: number;
  /** Measure: count = 30, unit = 'measure', head = grain gives "thirty measures of grain". */
  unit?: ConceptId;
  adj?: ConceptId[];
  /** Possessor or complement: "the king OF X". */
  of?: NP;
  /** "X, king of Y, son of Z": each entry in apposition to the head. */
  appos?: NP[];
  /** Relative clause; the shared argument is a `gap`. */
  rel?: Clause;
  /** Further conjuncts: "X, Y and Z". */
  and?: NP[];
}

/** Semantic roles of obliques. Languages express them by case, adposition or both. */
export type Role =
  | 'at' // in, on, at (place)
  | 'to' // goal of motion
  | 'from' // source
  | 'through' // path
  | 'with' // instrument
  | 'along' // company
  | 'for' // beneficiary, purpose
  | 'against' // opponent
  | 'because' // cause
  | 'about' // topic
  | 'in-time' // "in the year ..."
  | 'during' // extent of time
  | 'like' // manner, comparison
  | 'under' // below; also authority
  | 'over' // above; also rule
  | 'before' // in front of; in the presence of
  | 'behind'
  | 'between'
  | 'price' // in exchange for
  | 'as' // in the role of
  | 'by' // oath: "by Shamash"; also passive agent
  | 'without';

export interface Oblique {
  role: Role;
  np: NP;
}

export type Link = 'when' | 'because' | 'if' | 'until' | 'so-that' | 'after' | 'before' | 'although' | 'as' | 'while';

export interface Clause {
  t: 'clause';
  /** Verb concept, or 'be' (copula, see `pred`) or 'have'. */
  v: ConceptId;
  /** Agent of a transitive verb. */
  a?: NP;
  /** Sole argument of an intransitive verb or subject of 'be'. */
  s?: NP;
  /** Patient. */
  p?: NP;
  /** Recipient or addressee. */
  r?: NP;
  /** Predicate of 'be': a noun phrase, an adjective, or a place. */
  pred?: NP | { t: 'adj'; id: ConceptId; degree?: 'more' | 'most' | 'very' } | { t: 'where'; at: Oblique };
  obl?: Oblique[];
  /** Adverbs, as concepts: 'not-yet', 'again', 'today', 'always'. */
  adv?: ConceptId[];
  tense?: 'past' | 'pres' | 'fut' | 'timeless';
  aspect?: 'done' | 'ongoing' | 'habitual';
  mood?: 'ind' | 'imp' | 'opt' | 'proh' | 'q';
  neg?: boolean;
  /** How the speaker knows. Only some languages mark it; the text stage always fills it in truthfully. */
  evid?: 'seen' | 'heard' | 'guessed';
  voice?: 'act' | 'pass' | 'caus';
  /** For 'caus': who makes it happen. */
  causer?: NP;
  sub?: { link: Link; c: Clause }[];
  /** "say that ...", "know that ...", "want to ...". */
  comp?: Clause;
  /** For questions of content: which argument is asked for. */
  ask?: 'who' | 'what' | 'where' | 'when' | 'why' | 'how-many';
}

export type Utterance =
  /** One or more coordinated clauses making a sentence. `and` defaults to plain coordination. */
  | { t: 's'; cs: Clause[]; join?: 'and' | 'or' | 'but' | 'then' }
  /** A verbless item: an entry in an account, a label, a title line, an address. */
  | { t: 'item'; np?: NP; obl?: Oblique[] }
  /** Calling on someone: "O Ishtar", "To my brother". */
  | { t: 'voc'; np: NP }
  /** Total line of an account: the realiser uses the language's word for a sum. */
  | { t: 'sum'; np: NP }
  /** Interjections and set formulas that are single concepts: 'hail', 'woe', 'amen', 'end'. `to`: "woe to the town". */
  | { t: 'cry'; id: ConceptId; to?: NP }
  /** Signs written for their own sake. No language has words for this: the realiser passes over it, and the script knows the signs. */
  | { t: 'signs'; row: SignRow };

/** A stretch of the signs in the order of the school, as a pupil has to write it. */
export interface SignRow {
  /** Where in the row it begins, 0 to 1; 0 is the beginning. */
  from: number;
  /** So many signs at most. */
  most: number;
  /** Only the first line, so many times. */
  times?: number;
  /** Beside each sign its name. */
  names?: boolean;
  /** Beside each sign its fellow in another tradition of writing. */
  beside?: number;
}

// Small constructors, so that text templates read like sentences. -------------------------------------------------

export const c = (id: ConceptId, extra: Partial<NP> = {}): NP => ({ t: 'np', head: { t: 'c', id }, ...extra });
export const nm = (ref: NameRef, extra: Partial<NP> = {}): NP => ({ t: 'np', head: { t: 'name', ref }, ...extra });
export const pro = (p: Person, num: Num = 'sg', extra: Partial<NP> = {}): NP => ({
  t: 'np',
  head: { t: 'pro', p },
  num,
  ...extra,
});
export const gap = (): NP => ({ t: 'np', head: { t: 'gap' } });
export const cl = (v: ConceptId, args: Omit<Clause, 't' | 'v'> = {}): Clause => ({ t: 'clause', v, ...args });
export const s = (...cs: Clause[]): Utterance => ({ t: 's', cs });
export const item = (np?: NP, ...obl: Oblique[]): Utterance =>
  obl.length > 0 ? { t: 'item', np, obl } : { t: 'item', np };
export const ob = (role: Role, np: NP): Oblique => ({ role, np });
