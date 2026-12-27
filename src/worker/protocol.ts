/** What the page and the worker say to each other. */
import type { ProgressEvent } from '../kernel/progress.ts';
import type { Stage } from '../world.ts';
import type { Brought, Wants } from './ready.ts';

/** `first` makes the world and keeps it; `second` only takes up what the first has made, and answers questions about texts. */
export type Role = 'first' | 'second';

export type ToWorker =
  | { t: 'open'; seed: string; role: Role }
  | { t: 'ask'; id: number; seed: string; query: string; args: unknown }
  /** The second worker needs a stage and could not find it in the store. */
  | { t: 'lend'; seed: string; stage: Stage }
  | { t: 'lent'; seed: string; stage: Stage; bytes: ArrayBuffer }
  | Brought;

export type FromWorker =
  | { t: 'progress'; seed: string; event: ProgressEvent }
  /** A stage is known from now on. `fresh` when it was made just now and not taken from the store. */
  | { t: 'stage'; seed: string; stage: Stage; fresh: boolean }
  | { t: 'answer'; id: number; value: unknown }
  /** A piece of an answer that takes its time, and what is being done for the rest. */
  | { t: 'sofar'; id: number; value: unknown; doing: string }
  | { t: 'failed'; id: number; why: string }
  | { t: 'broken'; seed: string; why: string }
  | { t: 'lacks'; seed: string; stage: Stage }
  | { t: 'lent'; seed: string; stage: Stage; bytes: ArrayBuffer }
  | Wants;
