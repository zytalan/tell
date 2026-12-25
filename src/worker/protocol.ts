/** What the page and the worker say to each other. */
import type { ProgressEvent } from '../kernel/progress.ts';
import type { Stage } from '../world.ts';

export type ToWorker =
  | { t: 'open'; seed: string }
  | { t: 'ask'; id: number; seed: string; query: string; args: unknown };

export type FromWorker =
  | { t: 'progress'; seed: string; event: ProgressEvent }
  /** A stage is known from now on. `fresh` when it was made just now and not taken from the store. */
  | { t: 'stage'; seed: string; stage: Stage; fresh: boolean }
  | { t: 'answer'; id: number; value: unknown }
  | { t: 'failed'; id: number; why: string }
  | { t: 'broken'; seed: string; why: string };
