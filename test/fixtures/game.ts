/** A game for tests. Loaded through tsx, see `test/game.test.ts`. */
export * from '../../src/game/index.ts';
export { play } from '../../src/game/auto.ts';
export { calibration, READ_LEAST, READ_SHARE, rightSound, languages, readWords } from '../../src/game/end.ts';
export { agreement } from '../../src/game/layers.ts';
export { Drawer } from '../../src/game/evidence.ts';
export * as rules from '../../src/game/rules.ts';
export { loadTable } from '../../tools/game.ts';
