/**
 * Contract of the text stage. It has two halves:
 *
 * `makeWriters(planet, history) -> Writers` knows who wrote what, when and why, and what it says, as meaning and in
 * English. It needs no language. `makeCorpus(writers, tongues, scripts) -> Corpus` puts it into words and signs.
 *
 * Plans are cheap and made for every document of a town the first time somebody asks for that town; the document itself is
 * composed on demand from its plan, so nothing that rots unread costs anything.
 */
import type { CommId, EventId, Good, NameRef, PersonId, PolityId, SettlementId } from '../history/types.ts';
import type { Scribe, ScriptId, SignToken, Tool } from '../script/types.ts';
import type { Utterance } from '../tongue/meaning.ts';
import type { LectId, WordToken } from '../tongue/types.ts';

/** Town * 65536 + number within the town. */
export type DocId = number;

export const GENRES = [
  'receipt', // goods in, goods out, with a total
  'ration-list', // people and what they were issued
  'inventory',
  'contract', // sale, loan, marriage, adoption
  'letter-royal',
  'letter-private',
  'letter-merchant',
  'king-list',
  'annals', // year by year deeds
  'royal-inscription', // conquest, building
  'dedication', // "X gave this to god Y"
  'treaty', // often in two languages
  'law',
  'boundary',
  'epitaph',
  'curse',
  'hymn',
  'lament', // for a fallen city or a dead child
  'myth',
  'omen', // sky watching, livers, births
  'school', // sign lists, copied sentences, bilingual word lists
  'label', // ownership, contents, seals
  'graffito',
  'prayer',
  'proverb',
  'recipe', // medical, dye, beer
  'last-word', // written shortly before the end of a place
] as const;
export type Genre = (typeof GENRES)[number];

/** The thing the text is on. */
export type Support =
  | 'tablet' // clay
  | 'cylinder' // clay, royal
  | 'potsherd'
  | 'vessel'
  | 'stela'
  | 'wall' // building stone
  | 'rock' // living rock
  | 'statue'
  | 'seal' // small hard stone, carved in reverse
  | 'bronze'
  | 'lead' // curse tablets
  | 'bone'
  | 'wood'
  | 'papyrus'
  | 'skin'
  | 'leaf'
  | 'coin'
  | 'ring';

/** Something the text says about the world, and how it relates to the truth. Used for questions, lies and scoring. */
export interface Claim {
  /** Utterance that makes the claim. */
  utt: number;
  about: 'event' | 'reign' | 'kinship' | 'quantity' | 'date' | 'ownership' | 'authority';
  event?: EventId;
  person?: PersonId;
  polity?: PolityId;
  settlement?: SettlementId;
  /** 'true'; 'inflated' (numbers, glory); 'false' (invented or reversed); 'omits' (silent about something the author knew); 'legend'. */
  honesty: 'true' | 'inflated' | 'false' | 'omits' | 'legend';
  /** What was really the case, in plain English, for the reveal. */
  truth?: string;
}

export interface DocPlan {
  id: DocId;
  genre: Genre;
  year: number;
  day: number;
  at: SettlementId;
  /** Where in the town it was made or kept. */
  place: 'palace' | 'temple' | 'house' | 'market' | 'gate' | 'tomb' | 'workshop' | 'school' | 'open';
  /** Who speaks in the text; undefined when anonymous. */
  voice?: NameRef;
  /** Person or god addressed. */
  to?: NameRef;
  polity: PolityId | -1;
  /**
   * Languages in order; two or three for bilinguals. The language is what `comm` speaks in the year of writing, or, for texts
   * in a dead or old-fashioned language, what it spoke in `asOf`.
   */
  versions: { comm: CommId; tradition: number; asOf?: number }[];
  support: Support;
  scribe: Scribe;
  events: EventId[];
  goods?: Good[];
  /** 0..1, how much people cared about keeping it. */
  care: number;
  /** For copies of an older document. */
  copyOf?: DocId;
}

/** What a document says. */
export interface Composition {
  utterances: Utterance[];
  /** One English sentence per utterance. */
  english: string[];
  /** As a catalogue would call it: "Receipt for eleven sheep". */
  title: string;
  claims: Claim[];
  /**
   * A list from which somebody learns. Beside a sign for a word stands how it is said, beside a ware its picture, beside a
   * number in words its figure, whatever clerks leave out elsewhere.
   */
  lesson?: true;
}

export interface Writers {
  /** Everything ever written at a town that is worth mentioning, by year. Cached. */
  plansOf(town: SettlementId): readonly DocPlan[];
  plan(id: DocId): DocPlan;
  compose(plan: DocPlan): Composition;
}

export interface DocVersion {
  lect: LectId;
  script: ScriptId;
  words: WordToken[];
  /** Lines of sign tokens as laid out on the object. */
  lines: SignToken[][];
  /** What the signs were made with. */
  tool: Tool;
}

export interface Doc extends Composition {
  plan: DocPlan;
  versions: DocVersion[];
}

export interface Corpus {
  readonly writers: Writers;
  /** Realise a document. Deterministic and cached. */
  doc(id: DocId): Doc;
}
