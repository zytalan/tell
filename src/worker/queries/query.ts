import type { Stage, World } from '../../world.ts';

/** What is known of an answer that takes its time, and a sentence about what is being done for the rest of it. */
export interface SoFar<R> {
  value: R;
  doing: string;
}

/**
 * An answer in steps. After each it says what it has so far; or nothing, where a piece of the answer would be of no use to
 * anybody and the step is only there to let others have a word.
 */
export type Steps<R> = Generator<SoFar<R> | undefined, R>;

/** A part of the way of which there is nothing to show before its end. */
export type Quiet<R> = Generator<undefined, R>;

/**
 * A question about a world: a pure function from the world and a few plain arguments to plain data, with nothing in it but
 * what a view shows. Works in the worker and in Node alike.
 */
export interface Query<A, R> {
  /** The stage that has to be known before the question can be answered; it may depend on what is asked about. */
  needs: Stage | ((args: A) => Stage);
  run(world: World, args: A): R;
  /** The same in steps, for what takes longer than a tenth of a second: whoever asks something short meanwhile does not wait behind it. */
  steps?(world: World, args: A): Steps<R>;
  /** Buffers of the answer that may be handed over instead of copied. The world must not need them any more. */
  give?(answer: R): Transferable[];
}

export type AnyQuery = Query<unknown, unknown>;

export const query = <A, R>(needs: Query<A, R>['needs'], run: (world: World, args: A) => R, give?: (answer: R) => Transferable[]): Query<A, R> => ({ needs, run, ...(give ? { give } : {}) });

/** All steps at once, for whoever has nothing else to do. */
export function finish<R>(steps: Steps<R>): R {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

export const patient = <A, R>(needs: Query<A, R>['needs'], steps: (world: World, args: A) => Steps<R>): Query<A, R> => ({ needs, steps, run: (world, args) => finish(steps(world, args)) });
