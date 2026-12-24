/**
 * A lect on its way through the years: the living state, and besides it what only those need who make it change.
 */
import type { Phonotactics, PhonState } from './phon/index.ts';
import type { Link } from './circumstances.ts';
import type { Living } from './living.ts';
import type { Archive, LectInfo } from './store.ts';

export interface Mover {
  readonly info: LectInfo;
  readonly living: Living;
  readonly log: number[];
  /** What the choice of the next sound law depends on. Its words are a sample of the living ones, and when that was taken. */
  phon: PhonState;
  heard: number;
  /** How fast this people changes its sounds and its words, and how readily it takes foreign ones; 1 is average. */
  readonly pace: { sound: number; word: number; loan: number };
  /** Numbers of all laws of its line of descent. */
  readonly undergone: Set<number>;
  /** What its neighbours can still hear as new. */
  recent: { law: number; year: number }[];
  /** The build of its words, learnt from them when foreign words come in, and when that was. */
  habits: Phonotactics | null;
  learnt: number;
  /** What it has words for: techniques and institutions, kinds of country (masks as in tables.ts). */
  needs: number;
  country: number;
  /** Since when a technique, institution or kind of country has been missing, by its number (country after needs). */
  readonly missing: Map<number, number>;
  /** Meanings whose word has gone elsewhere and that will need a new one of their own. */
  gaps: { concept: number; due: number }[];
  /** Whom it meets in these 25 years. */
  links: readonly Link[];
  lastGrammar: number;
  /** The speech that was given up for this one, as long as it can still be heard in it, and whether its words have been counted. */
  substrate: Mover | null;
  inherited: boolean;
}

/** What the parts of the driver share. */
export interface Desk {
  readonly archive: Archive;
  /** Write an innovation down and carry it out. */
  record(m: Mover, year: number, code: number, a: number, b?: number, c?: number): void;
}
