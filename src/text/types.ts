/**
 * Contract of the text stage: `makeCorpus(planet, history, tongues, scripts, options, report) -> Corpus`.
 *
 * Plans are cheap and made for every document worth mentioning; the document itself (meaning, words, signs, layout) is
 * realised on demand from its plan, so nothing that rots unread costs anything.
 */
import type { DeityId, EventId, Good, PersonId, PolityId, SettlementId } from '../history/types.ts';
import type { Scribe, ScriptId, SignToken } from '../script/types.ts';
import type { Utterance } from '../tongue/meaning.ts';
import type { LectId, WordToken } from '../tongue/types.ts';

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
  /** Person who speaks in the text; -1 when anonymous. */
  voice: PersonId | -1;
  /** Person or god addressed. */
  to?: PersonId | -1;
  toDeity?: DeityId;
  polity: PolityId | -1;
  /** Languages in order; two or three for bilinguals. */
  versions: { lect: LectId; script: ScriptId }[];
  support: Support;
  scribe: Scribe;
  events: EventId[];
  goods?: Good[];
  /** 0..1, how much people cared about keeping it. */
  care: number;
  /** For copies of an older document. */
  copyOf?: DocId;
}

export interface DocVersion {
  lect: LectId;
  script: ScriptId;
  words: WordToken[];
  /** Lines of sign tokens as laid out on the object. */
  lines: SignToken[][];
}

export interface Doc {
  plan: DocPlan;
  /** The meaning, shared by all versions. */
  utterances: Utterance[];
  versions: DocVersion[];
  /** One English sentence per utterance. */
  english: string[];
  title: string;
  claims: Claim[];
}

export interface Corpus {
  readonly plans: DocPlan[];
  /** Realise a document. Deterministic and cached. */
  doc(id: DocId): Doc;
}
