/**
 * Contract of the game: what the player does (`Action`), what is stored (`Saved`), what comes back at once (`Outcome`) and
 * what may be shown (`View` and the views of single things).
 *
 * A view is plain data that can be cloned. Nothing in it is the truth: things are numbered in the order in which the player's
 * side met them, mounds by their distance from the speaker's house, layers and wares as they came to light. Whoever adds a field here adds
 * it to `seen.ts`, and `test/game.test.ts` walks through it looking for what must not be known.
 */
import type { Direction, Evidence, Fact, Hand, KnownId, MoundId, PieceId, SignList, SpecimenId, Text, TypeId, Value, Weight } from '../desk/types.ts';
import type { PictureSign } from '../desk/pictures.ts';
import type { ConceptId } from '../history/types.ts';
import type { Soil } from '../ruin/types.ts';
import type { Genre, Support } from '../text/types.ts';
import type { NameTopic, Portrait, Relic, Rhyme, Scene, SentenceChange, When, Leavings } from '../speaker/types.ts';
import type { Form } from '../tongue/types.ts';

/** Grows when old saves would no longer play. */
export const VERSION = 1;

export type TeamNo = number;
/** A square of 20 m on a plan: `y * w + x`. */
export type SquareNo = number;
/** What was met of one layer in one square, in the order of digging, over all mounds. */
export type ContextId = number;
/** A layer of a mound as the player's side counts them, over all mounds. */
export type LayerId = number;
/** Kinds of pottery in the order in which the sherds came to the table. */
export type WareNo = number;

export type How = 'walk' | 'sounding' | 'square';
export type Target = { t: 'ground' } | { t: 'metres'; metres: number } | { t: 'layer'; layer: LayerId };
export type Season = 'summer' | 'autumn' | 'winter' | 'spring' | 'answers' | 'over';
export type StudentTask = 'counts' | 'kind' | 'numbers' | 'endings' | 'grid' | 'names' | 'edges' | 'try' | 'where';

// ---------------------------------------------------------------------------------------------------------------
// What the player does
// ---------------------------------------------------------------------------------------------------------------

export type Action =
  // Summer
  /** `then`: further squares of this mound that come after it, one by one, in the same way and as deep. */
  | { t: 'send'; team: TeamNo; mound: MoundId; how: How; square?: SquareNo; to?: Target; then?: SquareNo[] }
  | { t: 'down'; team: TeamNo; to: Target }
  | { t: 'stop'; team: TeamNo }
  | { t: 'week' }
  /** The player knows better than the foreman where a layer belongs. */
  | { t: 'relink'; context: ContextId; layer: LayerId | 'new' }
  | { t: 'call'; layer: LayerId; name: string }
  // The desk
  /** Written in ink if `hand` does not say otherwise: pencil is a guess, which the student may rub out. */
  | { t: 'value'; type: TypeId; value?: Value; hand?: Hand }
  | { t: 'meaning'; word: string; means?: string; hand?: Hand }
  | { t: 'ending'; ending: string; does?: string }
  | { t: 'equate'; word: string; known?: KnownId; mound?: MoundId; hand?: Hand }
  | { t: 'unequate'; word: string }
  | { t: 'laws'; from: number; to: number; rules: string[] }
  /** Signs of two scripts that are the same: rows laid beside each other. Values, now and later, hold for both. */
  | { t: 'pair'; pairs: [TypeId, TypeId][] }
  | { t: 'unpair'; type: TypeId }
  | { t: 'join'; a: PieceId; b: PieceId }
  | { t: 'part'; a: PieceId }
  | { t: 'merge'; into: TypeId; type: TypeId }
  | { t: 'split'; type: TypeId; specimens: SpecimenId[] }
  | { t: 'fact'; fact: Fact }
  | { t: 'unfact'; index: number }
  /** Work for the student. What takes long is worked out beforehand (`study`) and comes with the action as `found`. */
  | { t: 'student'; task: StudentTask; script: number; found?: Found }
  /** The student's attempt goes into the notebook, in pencil. */
  | { t: 'jot'; report: number }
  // Winter
  | { t: 'evening'; asked: AskedFor }
  // Spring
  | { t: 'publish'; what: Publication }
  // On to the next season
  | { t: 'next' }
  /** A letter that took somebody long work of their own (`errands`). */
  | { t: 'post'; found: Found }
  // The end
  | { t: 'finish' }
  | { t: 'answer'; question: number; chances: number[] }
  | { t: 'aloud'; piece: PieceId; block: number }
  | { t: 'close' };

/** What the player asks for in the evening. The engine makes the readings and the signs from the notebook. */
export type AskedFor =
  | { t: 'words'; topic: string }
  | { t: 'sentence'; sentence: number; changes: SentenceChange[] }
  | { t: 'names'; of: NameTopic }
  | { t: 'reading'; piece: PieceId; block: number }
  | { t: 'story' }
  | { t: 'write'; script: number }
  /** A school notebook and a pencil are left: what comes to them until the next winter stands in it. Once in a game. */
  | { t: 'book' }
  /** Drawings are laid on the table, at most `MOST_SHOWN` (src/speaker/types.ts): of every sign the clearest there is. */
  | { t: 'show'; types: TypeId[] }
  /** Once a rhyme has come up (`SpeakerView.rhymes`) one can ask to hear it again, slowly. */
  | { t: 'again'; which: Relic }
  | { t: 'sit' };

export type Publication =
  /** The values of a script, with a text read by them. */
  | { t: 'signs'; script: number; piece: PieceId; block: number; sure: number }
  /** The language of these texts and that of this source belong together. */
  | { t: 'kinship'; script: number; source: number; how: 'mother' | 'related' | 'none'; sure: number }
  /** A sequence of layers, the oldest first. */
  | { t: 'order'; layers: LayerId[]; sure: number }
  | { t: 'answer'; question: number; option: number; sure: number };

/** What came out of a long search, small enough to be stored: values, and equations with words or names. */
export interface Found {
  /** Type, form, how sure (0..1, two decimals). */
  values: [TypeId, Form, number][];
  /** Word of the texts, known word or mound, how sure, and what speaks for it. */
  equations: { word: string; known?: KnownId; mound?: MoundId; sure: number; why?: string[] }[];
  /** What words mean by the company they keep, where nobody has told a word that they could be; "name:person" and the like say what kind of word it is. */
  meanings?: { word: string; means: string; sure: number; why?: string[] }[];
  /** What kinds of texts they seem to be. */
  texts?: { piece: PieceId; block: number; kind: Genre; sure: number }[];
  sure: number;
  /** Whether the sounds that stood in the notebook did better than the same sounds dealt out at random. */
  because?: string;
}

export interface Saved {
  version: number;
  seed: string;
  actions: Action[];
}

/** `ok` false: nothing has changed, and `why` says it in a sentence. */
export type Outcome =
  | { ok: false; why: string }
  | {
      ok: true;
      /** In the order in which it happened. */
      news: News[];
    };

export type News =
  | { t: 'team'; report: TeamReport }
  | { t: 'season'; year: number; season: Season }
  | { t: 'scene'; scene: Scene; when: When }
  | { t: 'student'; report: number }
  | { t: 'letter'; letter: number }
  | { t: 'note'; text: Said };

/** A sentence with names or words of other languages in it: `{0}`, `{1}` stand for `said`. */
export interface Said {
  text: string;
  said?: Form[];
}

// ---------------------------------------------------------------------------------------------------------------
// What the player sees
// ---------------------------------------------------------------------------------------------------------------

export interface View {
  seed: string;
  /** Year of the expedition, 1 for the first. */
  year: number;
  season: Season;
  /** Weeks gone by this summer, evenings gone by this winter. */
  week: number;
  weeks: number;
  evening: number;
  evenings: number;
  /** Team-weeks left, and what is spent in a week as things stand. */
  money: number;
  spending: number;
  teams: TeamView[];
  country: CountryView;
  mounds: MoundView[];
  layers: LayerView[];
  contexts: ContextView[];
  wares: WareView[];
  pieces: PieceView[];
  sources: SourceView[];
  questions: QuestionView[];
  speaker: SpeakerView;
  student: StudentView;
  letters: LetterView[];
  published: { year: number; what: Publication; text: Said }[];
  /** What may be done now, with the reason where it may not. */
  may: Record<'finish' | 'next' | 'evening' | 'publish' | 'student', true | string>;
  /** Letters that somebody else has to work out first: see `Expedition.errands`. */
  errands: Errand[];
}

export interface TeamView {
  team: TeamNo;
  /** As the player would call it: "Team 2". */
  name: string;
  state: 'waiting' | 'on the way' | 'walking' | 'digging';
  mound?: MoundId;
  square?: SquareNo;
  how?: How;
  to?: Target;
  /** Weeks on the road still to go. */
  road?: number;
  /** Metres reached. */
  depth?: number;
  /** Squares still to come of the same order. */
  then?: SquareNo[];
  /** Part of the last week that was left when they were done: it goes into the next order, if there is one at once. */
  left?: number;
}

export interface CountryView {
  /** Kilometres to the farthest corner of the concession from the speaker's house. */
  reach: number;
  /** Weeks a team needs from mound to mound. */
  roads: number[][];
}

export interface MoundView {
  id: MoundId;
  /** Number on the map, from 1. */
  no: number;
  /** What the speaker's people call it. */
  name: Form;
  /** East and north of the speaker's house, in kilometres. */
  x: number;
  y: number;
  km: number;
  height: number;
  area: number;
  lies: 'open' | 'forest' | 'silt' | 'sand' | 'fields' | 'broken';
  built: 'brick' | 'stone' | 'daub' | 'timber';
  /** What a day of walking showed: the commonest sherds, and whether anything scratched lay about. */
  surface: { wares: { ware: WareNo; sherds: number }[]; scratched: boolean };
  /** Width and height of the plan in squares of 20 m. */
  w: number;
  h: number;
  /** Outline: metres of mound in each square above the ground around it. */
  relief: number[];
  /** Weeks somebody walked it with a drawing board. */
  walked: number;
  /** The year in which that was done last: the rains of later winters may have opened something since. */
  walkedIn?: number;
  /** Per square what shows of the topmost walls: index into `SHOWS`, or -1 where nothing does. Empty before the first walk. */
  sketch: number[];
  pits: PitView[];
  /** Layers from the top down, as far as known. */
  layers: LayerId[];
}

/** What walls and ground can be taken for before or while they are dug. */
export const SHOWS = ['small rooms', 'great walls', 'thick wall', 'gap in the wall', 'open ground', 'graves', 'heap of rubbish', 'quay', 'workshop floors', 'rows of bins'] as const;
export type Shows = (typeof SHOWS)[number];
/** Sides of a square; the plan has north on top. */
export const SIDES = ['north', 'east', 'south', 'west'] as const;
export type Side = (typeof SIDES)[number];

export interface PitView {
  square: SquareNo;
  /** Metres reached by a sounding and by the whole square. */
  sounding: number;
  whole: number;
  /** Top to bottom. */
  contexts: ContextId[];
  /** The untouched ground has been reached. */
  ground: boolean;
}

export interface LayerView {
  id: LayerId;
  mound: MoundId;
  /** `4/VII`: number of the mound, and of the layer in the order of digging. */
  label: string;
  /** What the player calls it. */
  name?: string;
  contexts: ContextId[];
  /** Sherds counted in all its squares. */
  sherds: { ware: WareNo; count: number }[];
}

export interface ContextView {
  id: ContextId;
  mound: MoundId;
  square: SquareNo;
  layer: LayerId;
  /** Metres below the surface. The lower edge is known when it has been dug through. */
  top: number;
  bottom: number;
  through: boolean;
  /** Share of it that has been dug, 0..1. */
  dug: number;
  soil: Soil;
  ash: 'none' | 'a little' | 'much';
  floors: number;
  shows?: Shows;
  /** On which sides the same building (or heap) goes on under the next square. Known when the whole square has been dug. */
  goes: Side[];
  things: ThingView[];
  sherds: { ware: WareNo; count: number }[];
  pieces: PieceId[];
  /** Why the foreman (or the player) put it into this layer. */
  link: { by: 'foreman' | 'player'; why: string[]; sure: number; other?: LayerId };
}

export interface ThingView {
  thing: ConceptId;
  count: number;
  state: string;
  note?: string;
}

export interface WareView {
  id: WareNo;
  /** "red burnished bowls with bands" */
  title: string;
  shape: string;
  colour: string;
  finish: string;
  motif?: string;
  fine: boolean;
}

export interface PieceView {
  id: PieceId;
  mound: MoundId;
  square: SquareNo;
  /** Found on the surface when there is none. */
  context?: ContextId;
  support: Support;
  /** Metres from the north-west corner of the square, and below the surface. */
  x: number;
  y: number;
  depth: number;
  year: number;
  week: number;
  /** Largest side in centimetres. */
  size: number;
  broken: boolean;
  burnt: boolean;
  /** 0 fresh .. 1 worn smooth. */
  worn: number;
  /** Part of it was cut away on purpose. */
  hacked: boolean;
  /** On the desk since autumn, or still in its box. */
  onDesk: boolean;
}

export interface SourceView {
  id: number;
  kind: 'speaker' | 'notebook';
  title: string;
  /** What the first page says. */
  about: string;
  words: { id: KnownId; form: Form; means: string; en: string; topic?: string; note?: string }[];
}

export interface QuestionView {
  no: number;
  text: Said;
  options: Said[];
  /** The player's answer at the end, chances over the options. */
  chances?: number[];
}

export interface SpeakerView {
  who: Portrait;
  here: boolean;
  evenings: { when: When; asked: AskedFor; scene: Scene }[];
  /** Parts of the story heard so far. */
  story: number;
  /** Signs they have learnt, by the player's names. */
  signs: string[];
  /** Rhymes that have come up so far, as fully as they were heard. */
  rhymes?: Rhyme[];
  /** How it was learnt, and the box, once it is so. */
  passing?: Scene;
  leavings?: Leavings;
}

export interface StudentView {
  /** Pieces of work that are free this autumn, and what one more costs next summer. */
  free: number;
  done: ReportView[];
}

export interface ReportView {
  id: number;
  year: number;
  task: StudentTask;
  script: string;
  what: string;
  why: string[];
  sure: number;
  found?: Found;
  /** Pieces whose edges fit, for `edges`. */
  joins?: { a: PieceId; b: PieceId; sure: number }[];
  /** Mounds in the order of worth, for `where`. */
  mounds?: MoundId[];
}

export interface LetterView {
  id: number;
  year: number;
  from: 'institute' | 'rival' | 'teacher' | 'family' | 'reader';
  /** Paragraphs. */
  text: Said[];
  /** A reading by somebody else: signs by the player's names. */
  reading?: { sign: string; form: Form }[];
}

export type Errand = { t: 'rival'; script: number };

/** The desk, asked for by itself because it is large. */
export interface DeskView {
  evidence: Evidence;
  signs: SignList;
  scripts: ScriptView[];
  /** The notebook as lists. */
  values: { type: TypeId; value: Value; hand: 'pencil' | 'ink' }[];
  meanings: { word: string; means: string; hand: Hand }[];
  endings: { ending: string; does: string }[];
  equations: { word: string; known?: KnownId; mound?: MoundId; hand: 'pencil' | 'ink' }[];
  laws: { from: number; to: number; rule: string }[];
  pairs?: [TypeId, TypeId][];
  joins: [PieceId, PieceId][];
  facts: Fact[];
}

export interface ScriptView {
  script: number;
  name: string;
  /** Which way it runs, and how sure one can be of it by the margins. */
  runs: Direction;
  sure: number;
  texts: Text[];
  /** Signs that stand beside figures and are pictures of what is counted, by all that can be seen: those that do so most first. What one would lay before the speaker. */
  pictures: PictureSign[];
  /** Each count beside what the same values dealt out at random would give. */
  weights: Weight[];
}

// ---------------------------------------------------------------------------------------------------------------
// The week
// ---------------------------------------------------------------------------------------------------------------

export interface TeamReport {
  team: TeamNo;
  mound?: MoundId;
  /** The square in which they were at the end of the week; `from` and `to` are of this one. */
  square?: SquareNo;
  /** All squares in which they were this week, when there were several. */
  squares?: SquareNo[];
  /** Metres at the beginning and at the end of the week. */
  from?: number;
  to?: number;
  contexts: ContextId[];
  pieces: PieceId[];
  /** One line from the foreman. */
  foreman: string;
  /** The team has done what it was sent for, or can go no further. */
  done: boolean;
}

// ---------------------------------------------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------------------------------------------

/** What is only known when it is over. Here the truth is spoken, so nothing of this is in a view. */
export interface Reveal {
  questions: QuestionReveal[];
  /** How far one could trust the player's word, in words, and the measure behind it (mean logarithm to the base 2, 0 is perfect). */
  calibration: { text: string; loss: number; blind: number };
  signs: SignReveal[];
  readings: { best: WordReveal[]; strangest: WordReveal[] };
  chronicle: ChronicleReveal[];
  /** What became of documents that would have settled something. */
  fates: { question: number; text: string }[];
  story: { told: string; was: string }[];
  /** What each recorder did not hear. */
  recorders: { source: number; notes: string[] }[];
  languages: { spoken: number; read: number; list: LanguageReveal[] };
  /** What was left in the speaker's mouth of old schools, herds and letters, oldest first, whether it ever came up or not. Missing in a world that left nothing. */
  rhymes?: RhymeReveal[];
  /** The house: when they were born and in which year they died (missing while they live), and how many spoke the language in which year. */
  house: { born: number; died?: number; spoke: [year: number, heads: number][] };
}

export interface QuestionReveal {
  no: number;
  text: Said;
  options: Said[];
  truth: number;
  chances: number[];
  /** `piece`: the one in hand. `lies`: where the one lay that nobody found, at a mound where somebody dug. */
  ways: { how: string; witnesses: { says: Said; mound?: MoundId; held: boolean; near?: string; piece?: PieceId; lies?: { square: SquareNo; depth: number } }[] }[];
}

export interface RhymeReveal {
  which: Relic;
  /** What the speaker calls it. */
  says: string;
  /** As it was said on the evenings, at its fullest; missing when it never came up. */
  heard?: Form[][];
  /** All that is left of it, line by line. */
  now: Form[][];
  /** The same when it was last said by somebody who knew what it was: the row of a school, numbers, a greeting. */
  was: Form[][];
  /** The whole way, from the first mouth to the last, a sentence at a time. */
  way: string[];
}

export interface SignReveal {
  script: number;
  type: TypeId;
  name: string;
  yours?: Value;
  truly: string;
  form?: Form;
  uses: number;
  right?: boolean;
}

export interface WordReveal {
  yours: Form;
  truly: Form;
  /** What it means. */
  means: string;
  gloss?: string;
  alike: number;
}

export interface ChronicleReveal {
  mound: MoundId;
  /** Its sheet in the Observatory. */
  town: number;
  /** The town as it was called in its own time, and what that meant. */
  was: Form;
  /** The same in plain English, as the questions, the story and the layers call it: "Black-Harbour". */
  plain?: string;
  layers: { label: string; from: number; to: number; what: string }[];
}

export interface LanguageReveal {
  /** What its speakers called themselves. */
  name: Form;
  /** Running words on the desk, and the share that was read. */
  words: number;
  share: number;
  read: boolean;
}
