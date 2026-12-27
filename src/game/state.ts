/**
 * The state of a game between two actions. Plain data, and all of it follows from the actions; it is never stored. Truth stands
 * in it where it must (which find a piece is, which layer of the trench a context is), so nobody outside this folder gets to
 * see it: views are made in `seen.ts`.
 */
import type { Fact, KnownId, MoundId, PieceId, SpecimenId, TypeId, Value } from '../desk/types.ts';
import type { ConceptId } from '../history/types.ts';
import type { FindId, WareId } from '../ruin/types.ts';
import type { Evening, Scene, When } from '../speaker/types.ts';
import type { Form } from '../tongue/types.ts';
import type { AskedFor, ContextId, Found, How, LayerId, Publication, Said, Season, SquareNo, StudentTask, Target } from './types.ts';
import { FIRST_MONEY, TEAMS } from './rules.ts';
import type { Table } from './table.ts';

export interface TeamState {
  team: number;
  /** Where its camp is. Nowhere in spring: then it can go anywhere in time for the first week. */
  mound: MoundId | -1;
  square: SquareNo | -1;
  how: How;
  to: Target;
  /** Weeks of road, clearing or walking still to be done before anything comes of it. */
  road: number;
  clearing: number;
  busy: boolean;
  /** Squares that come after this one. */
  then: SquareNo[];
  /** Part of the last week in which there was nothing left to do. */
  left: number;
}

export interface PitState {
  mound: MoundId;
  square: SquareNo;
  /** Metres reached. A sounding begins where the whole square ends. */
  sounding: number;
  whole: number;
  contexts: ContextId[];
  ground: boolean;
}

export interface ContextState {
  id: ContextId;
  mound: MoundId;
  square: SquareNo;
  /** Which layer of the trench it is. */
  k: number;
  layer: LayerId;
  by: 'foreman' | 'player';
  why: string[];
  sure: number;
  other?: LayerId;
}

export interface LayerState {
  id: LayerId;
  mound: MoundId;
  /** Number within the mound, in the order of digging. */
  no: number;
  name?: string;
}

export interface PieceState {
  find: FindId;
  mound: MoundId;
  square: SquareNo;
  context: ContextId | -1;
  depth: number;
  year: number;
  week: number;
}

export interface WordState {
  source: number;
  form: Form;
  means: ConceptId;
  topic?: string;
  note?: string;
}

export interface SourceState {
  kind: 'speaker' | 'notebook';
  title: string;
  about: string;
  /** Which of the notebooks of the table, -1 for the speaker, -2 for one that turned up later. */
  notebook: number;
}

/** What was done to the sign list and to the pieces on the desk, in order: the list itself is worked out from this. */
export type DeskOp =
  /** Everything up to this number of pieces has come to the desk. */
  | { t: 'arrive'; pieces: number }
  | { t: 'merge'; into: TypeId; type: TypeId }
  | { t: 'split'; type: TypeId; specimens: SpecimenId[] }
  | { t: 'join'; a: PieceId; b: PieceId }
  | { t: 'part'; a: PieceId };

export interface ReportState {
  year: number;
  task: StudentTask;
  script: number;
  scriptName: string;
  what: string;
  why: string[];
  sure: number;
  found?: Found;
  joins?: { a: PieceId; b: PieceId; sure: number }[];
  mounds?: MoundId[];
}

export interface LetterState {
  year: number;
  from: 'institute' | 'rival' | 'teacher' | 'family' | 'reader';
  text: Said[];
  reading?: { sign: string; form: Form }[];
}

export interface State {
  year: number;
  season: Season;
  week: number;
  evening: number;
  money: number;
  teams: TeamState[];
  /** Weeks each mound was walked, and the year in which it was done last, 0 for never. */
  walked: number[];
  walkedIn: number[];
  pits: PitState[];
  contexts: ContextState[];
  /** Rooms with low benches of which the foreman has spoken. */
  benches: ContextId[];
  /** What the foreman has said, and the things he has shown, with the number of what he said last: he does not like to repeat himself. */
  sayings: Map<string, number>;
  layers: LayerState[];
  /** Per mound its layers from the top down. */
  order: LayerId[][];
  pieces: PieceState[];
  wares: WareId[];
  sources: SourceState[];
  words: WordState[];
  desk: DeskOp[];
  values: Map<TypeId, { value: Value; hand: 'pencil' | 'ink' }>;
  meanings: Map<string, { means: string; hand: 'pencil' | 'ink' }>;
  endings: Map<string, string>;
  equations: { word: string; known?: KnownId; mound?: MoundId; hand: 'pencil' | 'ink' }[];
  laws: { from: number; to: number; rule: string }[];
  /** Signs of two scripts that are one: `values` has the same for both. */
  pairs: [TypeId, TypeId][];
  facts: Fact[];
  reports: ReportState[];
  /** Pieces of work the student has done this year. */
  worked: number;
  evenings: { evening: Evening; asked: AskedFor; scene: Scene }[];
  /** The evening on which somebody else opened. */
  gone: When | undefined;
  letters: LetterState[];
  /** `sheet`: the first of the scripts that are the same as the one it is about. */
  published: { year: number; what: Publication; text: Said; sheet?: number }[];
  /** The rival has not written yet about what was published this spring. */
  rival: { script: number } | undefined;
  chances: (number[] | undefined)[];
  /** The last text, read aloud. */
  aloud: { piece: PieceId; block: number } | undefined;
}

export function fresh(t: Table): State {
  return {
    year: 1,
    season: 'summer',
    week: 0,
    evening: 0,
    money: FIRST_MONEY,
    teams: Array.from({ length: TEAMS }, (_, team) => idle(team)),
    walked: t.mounds.map(() => 0),
    walkedIn: t.mounds.map(() => 0),
    pits: [],
    contexts: [],
    benches: [],
    sayings: new Map(),
    layers: [],
    order: t.mounds.map(() => []),
    pieces: [],
    wares: [],
    sources: [],
    words: [],
    desk: [],
    values: new Map(),
    meanings: new Map(),
    endings: new Map(),
    equations: [],
    laws: [],
    pairs: [],
    facts: [],
    reports: [],
    worked: 0,
    evenings: [],
    gone: undefined,
    letters: [],
    published: [],
    rival: undefined,
    chances: t.chosen.questions.map(() => undefined),
    aloud: undefined,
  };
}

export const idle = (team: number): TeamState => ({ team, mound: -1, square: -1, how: 'square', to: { t: 'ground' }, road: 0, clearing: 0, busy: false, then: [], left: 0 });
