/**
 * What the page and the engine of the expedition say to each other. The engine sits in a worker of its own: it knows the whole
 * truth, and only what is written down here comes out of it.
 */
import type { MoundId, PieceId } from '../../desk/types.ts';
import type { Action, ContextId, DeskView, Errand, Found, Outcome, Reveal, Saved, SquareNo, View } from '../../game/types.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import type { GroundModel } from '../queries/atlas.ts';
import type { Wants } from '../ready.ts';
import type { Changes } from './changes.ts';
import type { Game } from './games.ts';

/** A hole that somebody dug in former times from one layer down into older ones, as far as it stands in the walls of our trench. */
export interface CutView {
  mound: MoundId;
  square: SquareNo;
  /** The layer from which it was dug. */
  from: ContextId;
  /** Metres below the surface: its rim, and its lowest point or the depth to which we have followed it. */
  top: number;
  bottom: number;
  /** Its lowest point has been seen. */
  through: boolean;
  /** Metres from the north-west corner of the square to its middle, and across. */
  x: number;
  y: number;
  wide: number;
  /** A trench runs through the square from north to south, or from west to east. */
  runs?: 'north' | 'east';
  looks: 'pit' | 'shaft' | 'trench' | 'grave' | 'burrow';
  /** What it is filled with. */
  fill: 'rubbish' | 'clean fill' | 'rubble' | 'silt' | 'loose earth';
}

/** What the page shows of a game: the view of the engine, and what the drawings need besides. */
export interface Sight {
  view: View;
  cuts: CutView[];
}

/** Where things lie on the globe, as unit vectors. */
export interface Places {
  home: [number, number, number];
  mounds: [number, number, number][];
  radiusKm: number;
}

/** What may be said about a world while it is being made: how many languages were spoken, and the pigment for its accent. */
export interface Count {
  dawn: number;
  present: number;
  /** Years between two numbers. */
  step: number;
  spoken: Uint16Array;
  pigment: string;
}

export type ToPlay =
  /** Without a number: the game that was played last, or a new one if there is none. `begin` asks for a new one. */
  | { t: 'open'; seed: string; game?: number; begin?: true; from?: Saved }
  | ({ id: number } & Wish);

/** Everything one can ask the engine for, and what comes back. */
export interface Wishes {
  do: { with: { action: Action }; back: { outcome: Outcome; changes?: Changes; cuts?: CutView[] } };
  undo: { with: object; back: { outcome: Outcome; changes?: Changes; cuts?: CutView[] } };
  desk: { with: { have?: number }; back: { stamp: number; desk?: DeskView } };
  photograph: { with: { piece: PieceId }; back: ObjectSpec | undefined };
  /** A night of reading: the student's, or that of somebody who writes letters. `hands`: lines to those who make the runs (`night.worker.ts`). */
  night: { with: { on: { script: number } | { errand: Errand }; hands: MessagePort[] }; back: Found };
  save: { with: object; back: Saved };
  reveal: { with: object; back: Reveal };
  ground: { with: object; back: GroundModel };
}
export type WishName = keyof Wishes;
export type Wish = { [K in WishName]: { t: K } & Wishes[K]['with'] }[WishName];

export type FromPlay =
  | { t: 'making'; seed: string; stage: string; frac: number; note?: string; year?: number }
  /** This stage is not being made: it comes from the store, or lay ready beside the page, and is being unpacked. */
  | { t: 'taking'; seed: string; stage: string }
  | Wants
  | { t: 'count'; seed: string; count: Count }
  /** The table is laid and the game stands as it was left. `lost`: actions that could not be repeated. */
  | { t: 'laid'; seed: string; game: Game; sight: Sight; places: Places; lost: number }
  | { t: 'answer'; id: number; value: unknown; ms: number }
  | { t: 'failed'; id: number; why: string }
  | { t: 'broken'; seed: string; why: string };
