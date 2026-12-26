/** What the hand is on, on the sheet of a mound: plan, section and lists all light up the same thing. */
import { signal } from '@preact/signals';
import type { How, LayerId, SquareNo, Target } from '../../../game/types.ts';

/** The layer under the pointer, and the one that was clicked. */
export const over = signal<LayerId | undefined>(undefined);
export const picked = signal<LayerId | undefined>(undefined);
/** The square under the pointer, wherever the pointer is. */
export const near = signal<SquareNo | undefined>(undefined);

/** What the next team is to do in the chosen square, while the player makes up their mind. */
export interface Plan {
  /** Left open until somebody says how, and how deep: `start.ts` knows what is meant till then. */
  how?: How;
  to?: Target;
  /** Squares that come after the first, in the same way and as deep. */
  then: readonly SquareNo[];
}
export const plan = signal<Plan>({ then: [] });
/** A click into the plan adds a square to the order instead of choosing another. */
export const adding = signal(false);

/** Nothing of one mound is meant on another. */
export function clear(): void {
  over.value = picked.value = near.value = undefined;
  plan.value = { then: [] };
  adding.value = false;
}
