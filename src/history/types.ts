/**
 * Contract of the history stage: `makeHistory(planet, options, report) -> History`.
 *
 * Six thousand years of peoples, towns, states, wars, gods and goods. The stage knows nothing about the sound of any
 * language. It decides *who spoke with whom, who ruled whom, who moved where*, and what deserved a name and why;
 * the tongue stage turns that into actual languages and actual names.
 *
 * Years are integers counted from 0 (first farmers) to `endYear`. Nobody in the simulation knows this count.
 */
import type { CellId, Mineral } from '../planet/types.ts';

export type CommId = number;
export type SettlementId = number;
export type PolityId = number;
export type PersonId = number;
export type DeityId = number;
export type RouteId = number;
export type EventId = number;
/** Concept ids are strings shared with src/tongue/concepts ('king', 'river', 'copper'). */
export type ConceptId = string;

// ---------------------------------------------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------------------------------------------

/** Anything that can carry a proper name. */
export type NameRef =
  | { t: 'person'; id: PersonId }
  | { t: 'settlement'; id: SettlementId }
  | { t: 'polity'; id: PolityId }
  | { t: 'people'; id: CommId }
  | { t: 'deity'; id: DeityId }
  | { t: 'landmark'; id: number }
  | { t: 'month'; id: number; comm: CommId }
  /** Somebody history takes no notice of: a merchant, a wet nurse. Known only from texts; `id` is unique in the world. */
  | { t: 'small'; id: string; seed: NameSeed };

/**
 * Why something was named the way it was. The history stage chooses the motive from what is true at the time; the
 * tongue stage builds the word from it ("white" + "ford", "given by <deity>", "new" + <old town>).
 */
export type NameMotive =
  /** Descriptive: concept ids, most specific last, e.g. ['white', 'hill'] or ['reed', 'marsh']. */
  | { t: 'describe'; concepts: ConceptId[] }
  /** Founder or dedicatee plus an optional generic such as 'town', 'fort', 'house'. */
  | { t: 'after'; name: NameRef; generic?: ConceptId }
  /** "New X", "Upper X". */
  | { t: 'transfer'; of: NameRef; mod: ConceptId }
  /** A sentence-like personal name, e.g. <deity> 'give'; or 'strong' <deity>. */
  | { t: 'theophoric'; deity: DeityId; concept: ConceptId }
  /** Plain personal or divine name from one or two concepts, e.g. ['wolf'], ['bright', 'spear']. */
  | { t: 'epithet'; concepts: ConceptId[] }
  /** Named for an ancestor: same name again. */
  | { t: 'namesake'; of: NameRef }
  /** The name was taken over from whoever was there before, and is no longer understood. */
  | { t: 'inherited'; of: NameRef }
  /** No meaning recoverable: coined from the sound of the language (old gods, old rivers). */
  | { t: 'opaque' };

export interface NameSeed {
  /** The community in whose language the name was coined. */
  by: CommId;
  year: number;
  motive: NameMotive;
}

// ---------------------------------------------------------------------------------------------------------------
// Peoples
// ---------------------------------------------------------------------------------------------------------------

export type Lifeway = 'forager' | 'farmer' | 'herder' | 'fisher';

/** A stretch of time in which a community spoke the language descended from a given source. */
export interface SpeechSpan {
  from: number;
  /** 'own': inherited from the parent community (or a founder). 'shift': adopted from `of`. */
  t: 'own' | 'shift';
  /** For 'shift': the community whose language was adopted. */
  of?: CommId;
  /** 0..1, how strongly the abandoned language colours the new one (substrate). */
  substrate?: number;
  cause?: 'conquest' | 'prestige' | 'assimilation' | 'settlers';
}

/** A people: the unit that shares a language. Communities split and form a tree. */
export interface Community {
  id: CommId;
  /** -1 for founders. */
  parent: CommId;
  born: number;
  /** Year the community ceased to exist as such, or -1 when it outlives the history. */
  died: number;
  fate: 'alive' | 'absorbed' | 'extinct';
  /** Community that absorbed it, when it was absorbed. */
  absorbedBy?: CommId;
  origin: CellId;
  lifeways: { from: number; way: Lifeway }[];
  speech: SpeechSpan[];
  /** Own name of the people. */
  name: NameSeed;
  /** Gods in order of rank, changing over time. */
  pantheon: { from: number; gods: DeityId[] }[];
  /** Calendar used: when year counting starts, first month, and how years are named. */
  calendar: Calendar;
  customs: Customs;
}

export interface Calendar {
  /** 'regnal': year n of king X; 'eponym': years named after officials; 'event': "the year the wall was built"; 'era': counted from a founding. */
  dating: 'regnal' | 'eponym' | 'event' | 'era';
  /** For 'era'. */
  eraStart?: number;
  months: number;
  newYear: 'spring' | 'summer' | 'autumn' | 'winter';
  /** One name per month, in the order of the year. A daughter people usually keeps its mother's (`by` tells whose they are). */
  monthNames: NameSeed[];
}

/** Stable cultural habits that texts, sites and names draw on. */
export interface Customs {
  burial: 'inhumation' | 'cremation' | 'jar' | 'mound' | 'exposure';
  descent: 'patrilineal' | 'matrilineal' | 'bilateral';
  kingship: 'dynastic' | 'elective' | 'divine' | 'council';
  /** Pottery habit, for seriation: shape, finish and motif indices that drift slowly. */
  house: 'round' | 'rectangular' | 'courtyard' | 'longhouse';
  numeralBase: 10 | 12 | 20 | 60 | 5;
}

// ---------------------------------------------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------------------------------------------

export interface Settlement {
  id: SettlementId;
  cell: CellId;
  founded: number;
  /** Year of final abandonment, or -1 if inhabited to the end. */
  abandoned: number;
  founder: CommId;
  name: NameSeed;
  /** Dominant community over time. */
  people: { from: number; comm: CommId }[];
  /** Who rules it over time; polity -1 means nobody. */
  rule: { from: number; polity: PolityId }[];
  /** Inhabitants sampled every 25 years from `founded`; the last sample is 0 after abandonment. */
  population: number[];
  /** Buildings that matter to texts and digs. */
  works: Work[];
  patron: DeityId;
  /** Resident foreign trading quarters. */
  quarters: { from: number; to: number; comm: CommId; home: SettlementId }[];
}

export interface Work {
  id: number;
  kind: 'temple' | 'palace' | 'wall' | 'canal' | 'archive' | 'granary' | 'harbour' | 'tomb' | 'market' | 'workshop' | 'stela';
  built: number;
  /** Rebuildings, burnings, demolition. */
  history: { year: number; what: 'rebuilt' | 'burned' | 'demolished' | 'robbed' | 'collapsed' }[];
  by: PersonId | -1;
  deity?: DeityId;
}

// ---------------------------------------------------------------------------------------------------------------
// States and people
// ---------------------------------------------------------------------------------------------------------------

export interface Polity {
  id: PolityId;
  kind: { from: number; what: 'chiefdom' | 'city-state' | 'kingdom' | 'empire' | 'confederation' | 'league' }[];
  founded: number;
  /** -1 if it survives to the end. */
  ended: number;
  end?: { cause: 'conquest' | 'collapse' | 'union' | 'secession' | 'plague' | 'famine'; by?: PolityId };
  /** Ruling community. */
  people: { from: number; comm: CommId }[];
  capital: { from: number; settlement: SettlementId }[];
  reigns: Reign[];
  /** Overlord over time, -1 when independent. */
  overlord: { from: number; polity: PolityId }[];
  /** State it broke away from or continues, or -1. */
  heirOf: PolityId;
  name: NameSeed;
  /** Writing used by the administration: from which year, and which writing tradition (see WritingTradition). */
  writing: { from: number; to: number; tradition: number }[];
}

export interface Reign {
  person: PersonId;
  from: number;
  to: number;
  /** Number of the family within this state. A family that comes back to the throne gets its old number again. */
  dynasty: number;
  how: 'inherited' | 'elected' | 'usurped' | 'installed' | 'founded' | 'regency';
  end: 'died' | 'killed' | 'deposed' | 'abdicated' | 'battle' | 'plague' | 'assassinated' | 'end-of-state';
  /** Set when a later ruler had this name struck from the monuments. */
  erasedBy?: { person: PersonId; year: number };
}

export interface Traits {
  /** All 0..1. */
  martial: number;
  pious: number;
  builder: number;
  just: number;
  vain: number;
  learned: number;
}

export interface Person {
  id: PersonId;
  sex: 'f' | 'm';
  born: number;
  died: number;
  father: PersonId | -1;
  mother: PersonId | -1;
  spouses: PersonId[];
  comm: CommId;
  name: NameSeed;
  /** Name taken on accession, if the custom exists. */
  throneName?: NameSeed;
  roles: { from: number; to: number; role: PersonRole; at: SettlementId | -1; polity: PolityId | -1 }[];
  traits: Traits;
  /** A short epithet earned by deeds, as concept ids ('conqueror' is ['take','land'] and so on), if any. */
  epithet?: ConceptId[];
}

export type PersonRole =
  | 'ruler'
  | 'consort'
  | 'heir'
  | 'general'
  | 'governor'
  | 'priest'
  | 'scribe'
  | 'merchant'
  | 'rebel'
  | 'prophet';

export type Domain =
  | 'sky'
  | 'storm'
  | 'sun'
  | 'moon'
  | 'earth'
  | 'sea'
  | 'river'
  | 'grain'
  | 'herds'
  | 'love'
  | 'war'
  | 'death'
  | 'craft'
  | 'writing'
  | 'healing'
  | 'fire'
  | 'fate'
  | 'hunt'
  | 'trade';

export interface Deity {
  id: DeityId;
  sex: 'f' | 'm' | 'both';
  domains: Domain[];
  /** Community that first worshipped the god. */
  origin: CommId;
  name: NameSeed;
  /** A god identified with this one by syncretism, or -1. */
  sameAs: DeityId | -1;
  symbol: ConceptId;
}

// ---------------------------------------------------------------------------------------------------------------
// Techniques, goods, routes
// ---------------------------------------------------------------------------------------------------------------

export const TECHS = [
  'farming',
  'herding',
  'pottery',
  'weaving',
  'copper',
  'bronze',
  'wheel',
  'sail',
  'horse',
  'chariot',
  'irrigation',
  'brick',
  'wine',
  'dye',
  'glass',
  'iron',
  'coinage',
  'writing',
  'camel',
  'aqueduct',
] as const;
export type Tech = (typeof TECHS)[number];

/** When and from whom a community got a technique. `from` = -1 means its own invention. Loanwords follow this. */
export interface TechGain {
  tech: Tech;
  comm: CommId;
  year: number;
  from: CommId | -1;
}

/** Trade goods, as concept ids. Minerals are goods as well. */
export type Good =
  | Mineral
  | 'grain'
  | 'wine'
  | 'oil'
  | 'wool'
  | 'cloth'
  | 'dye'
  | 'timber'
  | 'incense'
  | 'ivory'
  | 'horse'
  | 'fish'
  | 'honey'
  | 'pot'
  | 'papyrus'
  | 'fur'
  | 'spice'
  | 'glass'
  | 'bronze'
  | 'slave';

export interface TradeRoute {
  id: RouteId;
  a: SettlementId;
  b: SettlementId;
  from: number;
  to: number;
  goods: { good: Good; toward: 'a' | 'b' }[];
  /** Cells passed, for maps. */
  path: CellId[];
  /** 0..1 */
  volume: number;
}

/**
 * A tradition of writing, as a historical object: where the idea arose or from whom it was taken. What the signs look
 * like and what they stand for is the script stage's business.
 */
export interface WritingTradition {
  id: number;
  /** Tradition it was borrowed from or reformed out of, or -1 for an independent invention. */
  parent: number;
  how: 'invented' | 'borrowed' | 'stimulated' | 'reformed';
  year: number;
  /** Year of the last known use, or -1. */
  ended: number;
  at: SettlementId;
  comm: CommId;
  /** What pushed people into it. */
  purpose: 'accounts' | 'display' | 'ritual' | 'letters';
  inventor?: PersonId;
}

// ---------------------------------------------------------------------------------------------------------------
// Contact: what the languages feel
// ---------------------------------------------------------------------------------------------------------------

export type ContactKind = 'neighbour' | 'trade' | 'rule' | 'colony' | 'faith' | 'marriage';

export interface Contact {
  a: CommId;
  b: CommId;
  kind: ContactKind;
  /** 0..1 */
  intensity: number;
  /** -1..1; positive when b looks up to a. For 'rule', a is the ruler. */
  prestige: number;
  /** Goods or techniques that make up the contact, for loanwords. */
  topics?: string[];
}

export interface ContactEpoch {
  /** Start year; epochs are 25 years long. */
  year: number;
  contacts: Contact[];
}

// ---------------------------------------------------------------------------------------------------------------
// Events: the true chronicle
// ---------------------------------------------------------------------------------------------------------------

interface EventBase {
  id: EventId;
  year: number;
  /** Day of the year when it matters (eclipses, battles); else -1. */
  day: number;
  /** 0..1, how much people at the time would care. */
  weight: number;
  /** Earlier events that led to this one. */
  causes: EventId[];
}

export type HEvent = EventBase &
  (
    | { t: 'migration'; comm: CommId; from: CellId; to: CellId; people: number; why: 'land' | 'drought' | 'war' | 'pressure' | 'plague' }
    | { t: 'split'; comm: CommId; from: CommId }
    | { t: 'shift'; comm: CommId; to: CommId }
    | { t: 'absorbed'; comm: CommId; by: CommId }
    | { t: 'founding'; settlement: SettlementId; by: CommId; person: PersonId | -1; mother: SettlementId | -1 }
    | { t: 'abandonment'; settlement: SettlementId; why: 'war' | 'famine' | 'plague' | 'silt' | 'flood' | 'quake' | 'eruption' | 'decline' }
    | { t: 'state'; polity: PolityId; settlement: SettlementId; person: PersonId | -1; from: PolityId | -1 }
    | { t: 'state-end'; polity: PolityId; cause: string; by: PolityId | -1 }
    | { t: 'accession'; polity: PolityId; person: PersonId; how: Reign['how']; after: PersonId | -1 }
    | { t: 'death'; person: PersonId; how: Reign['end'] | 'natural'; at: SettlementId | -1 }
    | { t: 'marriage'; a: PersonId; b: PersonId; between: [PolityId, PolityId] }
    | { t: 'war'; war: number; attacker: PolityId; defender: PolityId; why: WarCause; endYear: number; outcome: 'attacker' | 'defender' | 'draw' }
    | { t: 'battle'; war: number; cell: CellId; near: SettlementId; winner: PolityId; loser: PolityId; dead: number; commanders: [PersonId | -1, PersonId | -1] }
    | { t: 'siege'; war: number; settlement: SettlementId; by: PolityId; taken: boolean; months: number }
    /** `war` is -1 for a town punished after a rising, taken without a war, or fallen upon by a people on the move (then `by` is -1 as well). */
    | { t: 'sack'; war: number; settlement: SettlementId; by: PolityId | -1; burned: boolean; dead: number }
    | { t: 'raid'; settlement: SettlementId; by: CommId }
    | { t: 'conquest'; settlement: SettlementId; by: PolityId; from: PolityId | -1 }
    | { t: 'treaty'; a: PolityId; b: PolityId; kind: 'peace' | 'alliance' | 'vassalage' | 'trade' | 'border'; terms: TreatyTerm[] }
    | { t: 'tribute'; from: PolityId; to: PolityId; goods: { good: Good; amount: number }[] }
    | { t: 'rebellion'; polity: PolityId; settlement: SettlementId; leader: PersonId | -1; success: boolean }
    | { t: 'deportation'; comm: CommId; from: SettlementId; to: SettlementId; people: number; by: PolityId }
    | { t: 'building'; settlement: SettlementId; work: number; what: Work['kind']; by: PersonId | -1; again: boolean }
    | { t: 'invention'; tech: Tech; comm: CommId; settlement: SettlementId | -1 }
    | { t: 'adoption'; tech: Tech; comm: CommId; from: CommId }
    | { t: 'writing'; tradition: number; settlement: SettlementId }
    | { t: 'cult'; deity: DeityId; settlement: SettlementId; from: CommId; identifiedWith: DeityId | -1 }
    | { t: 'erasure'; of: PersonId; by: PersonId; polity: PolityId }
    | { t: 'reform'; polity: PolityId; person: PersonId; what: 'calendar' | 'law' | 'weights' | 'writing' | 'cult' }
    | { t: 'famine'; cells: CellId[]; severity: number; because: 'drought' | 'flood' | 'locusts' | 'eruption' | 'war' }
    /** Towns in the order in which they fell ill. The sickness needs about a year from one to the next. */
    | { t: 'plague'; settlements: SettlementId[]; severity: number; origin: SettlementId }
    | { t: 'flood'; river: number; settlements: SettlementId[]; severity: number }
    | { t: 'quake'; cell: CellId; settlements: SettlementId[]; severity: number }
    | { t: 'eruption'; cell: CellId; settlements: SettlementId[]; severity: number }
    | { t: 'eclipse'; kind: 'solar' | 'lunar'; settlements: SettlementId[]; magnitude: number }
    | { t: 'comet'; comet: number }
    | { t: 'newstar'; index: number }
    | { t: 'silence'; settlement: SettlementId }
  );

export type HEventType = HEvent['t'];

export type WarCause = 'land' | 'trade' | 'succession' | 'insult' | 'rebellion' | 'tribute' | 'faith' | 'hunger' | 'glory';

export type TreatyTerm =
  | { t: 'border'; landmark: number }
  | { t: 'tribute'; good: Good; amount: number; payer: PolityId }
  | { t: 'marriage'; person: PersonId; to: PersonId }
  | { t: 'hostage'; person: PersonId }
  | { t: 'return-captives' }
  | { t: 'free-passage'; good: Good }
  | { t: 'mutual-aid' }
  | { t: 'years'; n: number };

// ---------------------------------------------------------------------------------------------------------------
// The whole
// ---------------------------------------------------------------------------------------------------------------

/** Map state sampled every `SNAPSHOT_YEARS`, for time-lapse and lookup. Arrays are per land cell index (see `landCells`). */
export interface Snapshot {
  year: number;
  /** Community per land cell, -1 where nobody lives. */
  comm: Int16Array;
  /** Polity per land cell, -1 where no state rules. */
  polity: Int16Array;
  /** Persons per cell in units of `POP_UNIT`, rounded up, so that an inhabited cell is never 0. */
  pop: Uint16Array;
}

/** Persons that one unit of `Snapshot.pop` stands for. */
export const POP_UNIT = 10;

export const EPOCH_YEARS = 25;
export const SNAPSHOT_YEARS = 50;

/** How the literate world ended, chosen by the seed and played out in the simulation. */
export type Doom = 'plague' | 'drought' | 'winter' | 'empire' | 'sea-peoples' | 'silting' | 'slow-forgetting';

export interface HistoryOptions {
  /** Year the literate world is gone; about 6000. */
  endYear: number;
  /** Year of the expedition. */
  presentYear: number;
  founders: number;
}

export interface History {
  readonly options: HistoryOptions;
  /** Land cells in ascending order; snapshot arrays are indexed by position here. */
  readonly landCells: Uint32Array;
  readonly communities: Community[];
  readonly settlements: Settlement[];
  readonly polities: Polity[];
  readonly persons: Person[];
  readonly deities: Deity[];
  readonly traditions: WritingTradition[];
  readonly techs: TechGain[];
  readonly routes: TradeRoute[];
  readonly contacts: ContactEpoch[];
  /** Sorted by year, then by id. */
  readonly events: HEvent[];
  readonly snapshots: Snapshot[];
  /** Yearly world climate anomaly, -1 (cold and dry) .. 1. Index is the year. */
  readonly climate: Float32Array;
  readonly doom: { kind: Doom; from: number; to: number };
  /**
   * After the end: which communities still had their own language in which year, down to the one that is left in the
   * present. Sorted by year of loss; the one that is left (`last`) is not in the list.
   */
  readonly silence: { comm: CommId; lost: number }[];
  /** The community of the last speaker. */
  readonly last: CommId;
}
