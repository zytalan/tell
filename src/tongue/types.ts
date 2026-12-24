/**
 * Contract of the tongue stage: `makeTongues(planet, history, options, report) -> Tongues`.
 *
 * A *lect* is the speech of one community over a stretch of time. Lects form trees (families). What distinguishes a lect
 * from its parent is its list of dated innovations: sound laws, new words, lost words, changes of grammar. The state of a
 * lect in any year is obtained by replaying innovations, so every form has a complete derivation.
 */
import type { CommId, ConceptId, NameRef } from '../history/types.ts';
import type { Num, Person, Utterance } from './meaning.ts';
import type { Speech } from './speech.ts';

/**
 * A word form. Every UTF-16 code unit is one segment:
 *   bits 0-7   segment id (see phon/segments.ts); 0 is reserved for the word boundary '#'
 *   bits 8-10  tone (0 none, 1 high, 2 low, 3 mid, 4 rising, 5 falling), on vowels only
 *   bit  11    primary stress, on the vowel of the stressed syllable
 * Strings make forms immutable, hashable and cheap to compare. Never show them raw: use phon/ipa.ts.
 */
export type Form = string;

export type LectId = number;
export type LexemeId = number;

// ---------------------------------------------------------------------------------------------------------------
// Sound laws
// ---------------------------------------------------------------------------------------------------------------

/** A regular sound change as applied by a lect. The rules are in the notation parsed by phon/sca.ts. */
export interface SoundLaw {
  /** Key of the schema in the catalogue (phon/laws.ts). */
  schema: string;
  /** "Intervocalic voicing". */
  name: string;
  /** Ordered rules, e.g. ["p t k > b d g / V_V"]. Several for chain shifts. */
  rules: string[];
  /** One plain sentence for people who do not read rule notation. */
  gloss: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------

export type Pos = 'n' | 'v' | 'adj' | 'num' | 'pron' | 'adv' | 'func' | 'name' | 'affix';

export type Origin =
  /** As far back as the simulation goes. */
  | { t: 'root' }
  /** `by` is the affix; -1 (with an empty pattern) when the word went over to another word class as it was. */
  | { t: 'derived'; base: LexemeId; by: LexemeId | -1; pattern: string }
  | { t: 'compound'; parts: LexemeId[] }
  | { t: 'redup'; base: LexemeId }
  | { t: 'loan'; of: LexemeId; from: LectId; form: Form }
  /** Built in the borrower's own words on a foreign model. */
  | { t: 'calque'; of: LexemeId; from: LectId; parts: LexemeId[] }
  | { t: 'sound' }
  | { t: 'eponym'; name: NameRef }
  /** A word on its way to becoming grammar: "back" > "behind" > ending. */
  | { t: 'grammaticalised'; of: LexemeId }
  /** Reshaped to look regular, to avoid a clash of homophones, or cut down because it was too long. */
  | { t: 'remade'; of: LexemeId; why: 'levelling' | 'homophony' | 'folk-etymology' | 'taboo' | 'clipping' };

/**
 * A word (or bound morpheme) as a historical individual. The same lexeme lives on in every daughter lect: words of two
 * lects are cognate exactly when they continue the same lexeme.
 */
export interface Lexeme {
  id: LexemeId;
  /** Lect and year in which it came into being, and its form then. */
  lect: LectId;
  year: number;
  form: Form;
  pos: Pos;
  /** Meaning when it arose. */
  concept: ConceptId;
  origin: Origin;
  /** Noun class (gender) or inflection class, when the language has them. 0 = default. */
  cls: number;
}

/** All words of a world, by id. There are too many to keep an object for each, so they are made when asked for. */
export interface LexemeTable {
  readonly length: number;
  get(id: LexemeId): Lexeme;
}

// ---------------------------------------------------------------------------------------------------------------
// Innovations
// ---------------------------------------------------------------------------------------------------------------

export type Innovation = { year: number } & (
  | { t: 'sound'; law: SoundLaw; /** Lect it spread from, or -1 when it started here. */ from: LectId | -1 }
  /** A concept is from now on normally expressed by `lexeme`. `old` survives, if at all, as `oldNow`. */
  | {
      t: 'sense';
      concept: ConceptId;
      lexeme: LexemeId;
      old: LexemeId | -1;
      how: 'new-word' | 'shift' | 'loan' | 'replacement';
      oldNow?: ConceptId | 'archaic' | 'lost';
    }
  /** A concept no longer has a word (thing or custom forgotten). */
  | { t: 'forget'; concept: ConceptId }
  | { t: 'grammar'; change: GrammarChange }
  | { t: 'stress'; rule: StressRule }
);

export type GrammarChange =
  | { t: 'param'; key: keyof Typology; value: string }
  /**
   * Words that become bound: the slot gains an exponent. A slot that is new opens on `side` (a suffix if left out), outside
   * the others or, with `rank`, at that distance from the stem, and those outside it move outwards.
   */
  | { t: 'fuse'; slot: string; pos: 'n' | 'v' | 'adj'; exponent: Exponent; from: LexemeId; side?: 'prefix' | 'suffix'; rank?: number }
  /** A category stops being marked. When a case is lost in a merger, `into` takes over its work. */
  | {
      t: 'lose';
      slot: string;
      pos: 'n' | 'v' | 'adj';
      when?: Partial<Features>;
      because: 'erosion' | 'merger' | 'contact' | 'disuse';
      into?: CaseId;
    }
  /** The markers of a slot, or those for `when`, lose their outermost sound where they stand at the edge of the word. */
  | { t: 'wear'; slot: string; pos: 'n' | 'v' | 'adj'; when?: Partial<Features> }
  /** A function is taken over by another word: "back" for 'behind'. */
  | { t: 'func'; func: FuncId; lexeme: LexemeId; old: LexemeId | -1 }
  /**
   * Rare words are inflected anew on the regular pattern as of this year; words more frequent than `keep` keep their
   * inherited, by now irregular forms.
   */
  | { t: 'level'; pos: 'n' | 'v' | 'adj'; keep: number }
  /** Words of a certain kind are from now on made with this affix; it takes the place of an older one for the same pattern. */
  | { t: 'affix'; pattern: string; affix: WordAffix; from: LexemeId | -1 };

// ---------------------------------------------------------------------------------------------------------------
// Grammar
// ---------------------------------------------------------------------------------------------------------------

export type CaseId = 'nom' | 'acc' | 'erg' | 'abs' | 'gen' | 'dat' | 'loc' | 'abl' | 'all' | 'ins' | 'com' | 'voc';

export type StressRule = {
  t: 'none' | 'initial' | 'final' | 'penult' | 'antepenult' | 'weight' | 'free';
  /** 'weight': rightmost heavy syllable among the last three, else this. */
  fallback?: 'penult' | 'antepenult' | 'initial';
};

/** Word-order and marking parameters. All values are strings so that changes can be logged uniformly. */
export interface Typology {
  order: 'SOV' | 'SVO' | 'VSO' | 'VOS' | 'OVS';
  /** Possessor before or after possessed. */
  gen: 'GN' | 'NG';
  adj: 'AN' | 'NA';
  num: 'NumN' | 'NNum';
  dem: 'DN' | 'ND';
  rel: 'RelN' | 'NRel';
  adp: 'post' | 'pre';
  align: 'nom-acc' | 'erg-abs' | 'neutral' | 'split-past';
  /** How possession is marked: on the possessor, on the possessed, by juxtaposition, or with a linker word. */
  poss: 'dependent' | 'head' | 'none' | 'linker';
  /** Subject pronouns are left out when the verb shows the person. */
  drop: 'yes' | 'no';
  /** Copula in the present. */
  copula: 'verb' | 'zero';
  /** Place of the negation word relative to the verb. */
  neg: 'before' | 'after' | 'final';
  /** Coordination of nouns: between them, after each, or only on the last. */
  and: 'between' | 'each' | 'last';
  /** Yes-no questions. */
  q: 'initial' | 'final' | 'none';
  /** Relative clauses: with a relative word, with a participle, or with a gap only. */
  relMark: 'word' | 'participle' | 'gap';
  classes: '0' | '2' | '3' | '5';
  /** What counting goes by, and whether "twenty-three" is said as twenty three or three twenty. */
  base: '5' | '10' | '12' | '20' | '60';
  sums: 'big-first' | 'small-first';

  // What has to be said, and how, as long as no ending says it.
  /** Articles that are words: none, for what is known, for the known and the new. */
  art: 'none' | 'def' | 'both';
  /** Whether a word beside the noun tells that there are several. */
  plural: 'none' | 'word';
  /** The noun after a number. */
  counted: 'sg' | 'pl';
  /** Adjectives take the endings of their noun. */
  agree: 'yes' | 'no';
  /** Case of a noun beside an adposition, or 'bare'. */
  govern: 'bare' | CaseId;
  /** The side of the verb on which unstressed subject pronouns stand. */
  weak: 'before' | 'after';
  /** Tenses that are told by a word: `f:done` for the past, `f:fut` for the future. */
  tense: 'none' | 'past' | 'fut' | 'both';
  /** Whether one has to say that something is only known from others. */
  hearsay: 'yes' | 'no';
  /** "I have a dog", or "at me is a dog". */
  have: 'verb' | 'at';
  /** Question words open the sentence, or stand where the answer would. */
  ask: 'first' | 'there';
  /** Without a passive people say "they killed him". */
  passive: 'yes' | 'no';
  /** Forbidding has a word of its own (`f:proh`), or is a command with "not". */
  forbid: 'yes' | 'no';
  /** "I want see her" or "I want I see her", where there is no infinitive. */
  want: 'bare' | 'clause';
}

/** Morphosyntactic features a word can be inflected for. */
export interface Features {
  num?: Num;
  case?: CaseId;
  def?: 'def' | 'indef';
  cls?: number;
  /** Person-number of a possessor marked on the noun. */
  poss?: `${Person}${Num}`;
  tense?: 'past' | 'pres' | 'fut';
  aspect?: 'done' | 'ongoing' | 'habitual';
  mood?: 'imp' | 'opt';
  evid?: 'seen' | 'heard' | 'guessed';
  voice?: 'pass' | 'caus';
  neg?: 'neg';
  subj?: `${Person}${Num}`;
  obj?: `${Person}${Num}`;
  /** Non-finite forms. */
  nf?: 'inf' | 'ptcp' | 'conv';
}

/** A bound marker. The most specific exponent whose `when` matches fills its slot. */
export interface Exponent {
  when: Partial<Features>;
  /** Restricts the exponent to one inflection class. */
  cls?: number;
  /** The affix as a lexeme (it has a form history like any word), or -1 for a deliberate zero. */
  morph: LexemeId | -1;
  /** Year it became bound. Sound laws after this year see stem and affix as one word. */
  fused: number;
  /** Older markers between it and the stem, innermost first: it became bound to a form that had an ending already ("of the house in"). */
  under?: readonly { morph: LexemeId; fused: number; worn?: readonly number[] }[];
  /** Years in which it lost a sound at the edge of the word, beyond what sound laws do: what is said all the time is said carelessly. */
  worn?: readonly number[];
}

export interface Slot {
  id: string;
  pos: 'n' | 'v' | 'adj';
  side: 'prefix' | 'suffix';
  /** Distance from the stem: 1 is adjacent. */
  rank: number;
  exponents: Exponent[];
}

/** An affix that makes words out of words. What it makes are words of their own and wear as such. */
export interface WordAffix {
  morph: LexemeId;
  side: 'prefix' | 'suffix';
  /** Year it became bound. */
  fused: number;
}

/** Grammatical words. Each is looked up in the lexicon under the pseudo-concept `f:<id>`. */
export type FuncId =
  | `adp:${string}` // one per Role
  | `link:${string}` // one per Link, plus 'and', 'or', 'but', 'then', 'that'
  | 'neg'
  | 'proh'
  | 'q'
  | 'cop'
  | 'have'
  | 'art:def'
  | 'art:indef'
  | 'dem:this'
  | 'dem:that'
  | 'rel'
  | 'gen'
  | 'opt'
  | 'fut'
  | 'done'
  | 'heard'
  | 'more'
  | 'very'
  | 'total'
  | `pro:${Person}${Num}`
  | `ask:${string}`
  | `quant:${string}`
  | 'ord';

export interface Grammar {
  typ: Typology;
  slots: Slot[];
  /** Years of levelling, with the frequency above which words escaped it. */
  levellings: { year: number; pos: 'n' | 'v' | 'adj'; keep: number }[];
  /** Which case, if any, expresses each role; roles without a case use an adposition `f:adp:<role>`. */
  roleCase: Partial<Record<string, CaseId>>;
  /** The living patterns of word formation, by `DerivationId`. */
  affixes: Partial<Record<string, WordAffix>>;
}

// ---------------------------------------------------------------------------------------------------------------
// Lects and their states
// ---------------------------------------------------------------------------------------------------------------

export interface Lect {
  id: LectId;
  /** -1 for a founder language. */
  parent: LectId | -1;
  /** Root of the family. */
  family: LectId;
  comm: CommId;
  born: number;
  /** Last year with speakers, or -1 if spoken in the present. */
  died: number;
  /** A language given up in favour of this one, whose habits colour it, and how strongly (0..1). */
  substrate?: { lect: LectId; strength: number };
  /** Sorted by year. Only this lect's own innovations; inherited ones are found through `parent`. */
  innovations: Innovation[];
}

export interface Inventory {
  /** Distinct segments (tone and stress stripped) with their share of running lexicon text, most frequent first. */
  segments: { seg: number; share: number }[];
  consonants: number[];
  vowels: number[];
  tones: number[];
}

/**
 * A lect at one moment. Within one year sound laws come first: whatever is coined, borrowed or fused in year y has not
 * been touched by the laws of that year, and will not be.
 */
export interface LectState {
  lect: LectId;
  year: number;
  /** The ordinary word for each concept (function words under 'f:...'). */
  words: ReadonlyMap<ConceptId, LexemeId>;
  /** Older or poetic synonyms still understood. */
  archaic: ReadonlyMap<ConceptId, LexemeId[]>;
  /** Current citation form (bare stem) of every living lexeme. */
  forms: ReadonlyMap<LexemeId, Form>;
  grammar: Grammar;
  stress: StressRule;
  inventory: Inventory;
}

// ---------------------------------------------------------------------------------------------------------------
// Realised words
// ---------------------------------------------------------------------------------------------------------------

export interface Morph {
  form: Form;
  /** Leipzig-style label: 'king', 'ACC', 'PST'. */
  gloss: string;
  kind: 'stem' | 'affix';
  lexeme: LexemeId | -1;
}

/** A word in a text, with everything known about it. Scripts, glosses and scoring all start from here. */
export interface WordToken {
  /** Surface form in the language of the time. */
  form: Form;
  /** Pieces in order. Their forms concatenate to `form` as far as boundaries can still be told. */
  morphs: Morph[];
  lexeme: LexemeId | -1;
  concept?: ConceptId;
  func?: FuncId;
  name?: NameRef;
  num?: number;
  features?: Features;
  /** Index of the utterance and of the phrase it came from. */
  utt: number;
  /** True at the end of a sentence or item. */
  end?: boolean;
}

export interface RealiseOptions {
  /** 0 = plain speech, 1 = as archaic and ornate as the language allows. */
  register?: number;
  /** Deterministic choice among synonyms and free orders. */
  salt?: string;
}

export interface EtymologyStep {
  year: number;
  lect: LectId;
  form: Form;
  /** What happened to get here: a sound law, a borrowing, a compound, a change of meaning. */
  what: string;
  law?: SoundLaw;
  sense?: ConceptId;
  /** The words it was made of or taken from, for those who want to go on from there. */
  from?: LexemeId[];
}

export interface NameForm {
  form: Form;
  /** The words it was made of, if the makers were still speaking a language that shows them. */
  meaning?: { concepts: ConceptId[]; transparent: boolean };
  /** True when speakers of this lect took the name from another language. */
  foreign: boolean;
}

/** The finished tongue stage. All methods are pure and cached. */
export interface Tongues {
  readonly lects: Lect[];
  readonly lexemes: LexemeTable;
  /** Language of a community in a year. */
  lectOf(comm: CommId, year: number): LectId;
  /** State of a lect (or, before its birth, of its ancestors; after its death, as it was last spoken) in a year. */
  state(lect: LectId, year: number): LectState;
  /** The same as seen by the grammar. */
  speech(lect: LectId, year: number): Speech;
  /** Carry a form through the sound laws of a lect and its ancestors that fall in (from, to]. */
  evolve(form: Form, lect: LectId, from: number, to: number): Form;
  inflect(lexeme: LexemeId, features: Features, lect: LectId, year: number): { form: Form; morphs: Morph[] };
  realise(us: Utterance[], lect: LectId, year: number, options?: RealiseOptions): WordToken[];
  /** What speakers of `lect` call something in `year`. */
  name(ref: NameRef, lect: LectId, year: number): NameForm;
  /** Sound laws of the whole line of descent, oldest first. */
  laws(lect: LectId, from?: number, to?: number): { year: number; lect: LectId; law: SoundLaw }[];
  etymology(lexeme: LexemeId, lect: LectId, year: number): EtymologyStep[];
  /** 0 = same speech, 1 = nothing in common; roughly the share of basic words that are not recognisably shared. */
  distance(a: LectId, b: LectId, year: number): number;
}
