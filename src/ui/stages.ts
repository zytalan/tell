/** The stages of a world in the page's words. The page must not import the pipeline itself: it lives in the worker. */
import type { Stage } from '../world.ts';

export type { Stage };
export const STAGE_ORDER: readonly Stage[] = ['planet', 'history', 'tongues', 'scripts'];
