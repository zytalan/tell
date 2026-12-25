/** The speakers of a world, for tests. Loaded through tsx, see `test/speaker.test.ts`. */
export { makeSpeaker } from '../../src/speaker/index.ts';
export type { Asked, Evening, Leavings, Line, Person, Scene, When } from '../../src/speaker/index.ts';
export { STARTS, STRINGS } from '../../src/speaker/lines/book.ts';
export { number } from '../../src/speaker/talk.ts';
export { Own } from '../../src/speaker/own.ts';
export { hasConcept } from '../../src/tongue/concepts/index.ts';
export { World } from '../../src/world.ts';
export { parse, PLAN } from '../../tools/commands/speaker.ts';
export { loadScripts } from '../../tools/scripts.ts';
