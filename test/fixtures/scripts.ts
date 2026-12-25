/** Everything the tests of the writing systems need, in one place, because they load it in a way of their own: see `test/ruin.test.ts`. */
export { describe as lookAt, distance } from '../../src/script/compare.ts';
export { goodsIn, isCounted, isGoods, isPictured } from '../../src/script/goods.ts';
export { dehydrateScripts, hydrateScripts, makeScripts } from '../../src/script/index.ts';
export { writeNumber } from '../../src/script/numerals.ts';
export { pictogram } from '../../src/script/pictograms.ts';
export { distance as unlike } from '../../src/tongue/phon/index.ts';
export { concept, hasConcept } from '../../src/tongue/concepts/index.ts';
export { isVowel, plainForm } from '../../src/script/sounds.ts';
export { countedIn } from '../../src/text/counted.ts';
export { makeCorpus } from '../../src/text/corpus.ts';
export { makeWriters } from '../../src/text/index.ts';
export { countKeys } from '../../src/text/keys.ts';
export { loadScripts } from '../../tools/scripts.ts';
