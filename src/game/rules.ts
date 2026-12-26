/** The numbers of the balance. They decide what a summer costs and brings, never what lies in the ground. */
import type { Soil } from '../ruin/types.ts';

/** Years the Institute pays for, and the spring from which the player may write that it is over. */
export const YEARS = 10;
export const EARLIEST_END = 3;
/** Weeks between the last frost and the rains. */
export const WEEKS = 12;
/** Evenings of a winter that somebody of eighty has for a visitor. */
export const EVENINGS = 6;

/** Teams at first, and with how many team-weeks in hand the foreman hires a fourth. */
export const TEAMS = 3;
export const FOURTH_TEAM = 42;

/** Team-weeks for the first summer: not quite enough for three teams through all twelve weeks. */
export const FIRST_MONEY = 34;
/** What the Institute sends each spring before it has looked at anything. */
export const EVERY_YEAR = 25;
/** For so many inscribed pieces it adds a team-week, up to a limit. */
export const PIECES_FOR_A_WEEK = 5;
export const MOST_FOR_PIECES = 7;
/** For something in print, and up to so much more for a printed thing said with conviction. */
export const FOR_PRINT = 3;
export const FOR_CONVICTION = 2;
/** No more than this for print in one spring. */
export const MOST_FOR_PRINT = 8;

/** The same subject printed a second time is worth this part of the first: it has been read before. */
export const AGAIN = 0.4;

/** Pieces of work the student does in a year for board and lodging; each more costs a team-week next summer. */
export const FREE_WORK = 3;

/** Metres a week that a team takes a whole square down, by what it is digging in. */
export const SPEED: Record<Soil, number> = {
  topsoil: 4.9,
  'brick earth': 3.5,
  'house earth': 3.5,
  'trodden earth': 3.5,
  rubbish: 3.5,
  'burnt debris': 2.7,
  'fallen walls': 3.2,
  rubble: 2.7,
  'clean fill': 5.4,
  'river silt': 6.8,
  'sea sand': 6.8,
  'blown sand': 8.1,
  'slope wash': 6.8,
  'volcanic ash': 6.1,
  'virgin soil': 5.4,
};
/** A sounding goes down so many times faster. */
export const SOUNDING_SPEED = 2.6;
/** Edge of a sounding in metres, steps and all: a tenth of the square. */
export const SOUNDING = 6.4;
/** At this depth hauling the earth out has doubled the work. */
export const HAUL: Record<'sounding' | 'square', number> = { sounding: 14, square: 26 };
/** Weeks for every floor that is drawn, every thing left in its place and every inscribed piece, in a whole square. */
export const PER_FLOOR = 0.009;
export const PER_THING = 0.005;
export const PER_PIECE = 0.015;
/** Weeks to clear the trees from a square and from a sounding. */
export const CLEARING: Record<'sounding' | 'square', number> = { sounding: 0.15, square: 0.3 };

/**
 * Weeks to move within a mound. For a square it is half a week, tents, paths and heaps of earth; for a hole that three people dig,
 * or for somebody with a drawing board, a day. The square beside the last one costs nothing: the trench grows.
 */
export const WITHIN_MOUND: Record<'walk' | 'sounding' | 'square', number> = { walk: 0.15, sounding: 0.15, square: 0.5 };
/** Squares that can be put on one order. */
export const MOST_ON_ORDER = 12;
/** Weeks on the road from mound to mound at least and at most. */
export const LEAST_ROAD = 1;
export const MOST_ROAD = 2;
/** Days that a train of pack animals makes good in a week. */
export const MARCHING_DAYS = 6;

/** Metres of earth over a wall at which half of its line can still be seen from above, in the open and under trees. */
export const COVER: Record<'open' | 'forest', number> = { open: 0.8, forest: 0.45 };
/** Chance that a week of walking finds an inscribed piece that lies on the surface. */
export const NOTICED: Record<'open' | 'forest', number> = { open: 0.75, forest: 0.5 };
/** A piece less deep than this lies on the surface. */
export const ON_THE_SURFACE = 0.16;

/** Chance that a usual winter cuts a gully into a square of usual slope, and how steep that is: metres to the next square. */
export const GULLIES = 0.2;
export const USUAL_FALL = 0.4;
/** Where it is flat the plough and the goats do this part of it, and trees leave this part of all. */
export const PLOUGH = 0.6;
export const ROOTS = 0.3;
/** Metres that a gully is deep, and the part of a square that it takes. */
export const GULLY_DEEP: readonly [number, number] = [0.25, 0.9];
export const GULLY_WIDE = 0.35;
/** Chance of a cloudburst over a mound in a winter, and how much more than usual comes down in it. */
export const CLOUDBURST = 0.2;
export const BURST = 3;

/** Metres up to which layers of the same earth, one on the other, are dug as one. */
export const SEAM = 0.6;
/** Ash as one sees it in the wall of a trench. */
export const ashIn = (share: number): 'none' | 'a little' | 'much' => (share < 0.05 ? 'none' : share < 0.35 ? 'a little' : 'much');

/** How alike two layers must be before the foreman says they are one. */
export const SAME_LAYER = 0.62;
