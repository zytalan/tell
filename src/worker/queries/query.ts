import type { Stage, World } from '../../world.ts';

/**
 * A question about a world: a pure function from the world and a few plain arguments to plain data, with nothing in it but
 * what a view shows. Works in the worker and in Node alike.
 */
export interface Query<A, R> {
  /** The stage that has to be known before the question can be answered; it may depend on what is asked about. */
  needs: Stage | ((args: A) => Stage);
  run(world: World, args: A): R;
  /** Buffers of the answer that may be handed over instead of copied. The world must not need them any more. */
  give?(answer: R): Transferable[];
}

export type AnyQuery = Query<unknown, unknown>;

export const query = <A, R>(needs: Query<A, R>['needs'], run: (world: World, args: A) => R, give?: (answer: R) => Transferable[]): Query<A, R> => ({ needs, run, ...(give ? { give } : {}) });
