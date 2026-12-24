/**
 * Regular English inflection (British spelling), so that the tables only spell out what is irregular.
 */

/** Verbs of more than one syllable that are stressed on the last and double its consonant: permit > permitted. */
const FINAL_STRESS = new Set(['permit', 'commit', 'admit', 'forget', 'forbid', 'begin', 'refer', 'prefer', 'rebel', 'regret']);

/** One written vowel followed by one consonant that can double: stop, bury is not, wait is not. */
function doubles(word: string): boolean {
  if (/[^aeiou][aeiou]l$/.test(word)) return true; // travel, quarrel
  if (FINAL_STRESS.has(word)) return true;
  return /^(?:[^aeiou]*|qu)[aeiou][^aeiouwxy]$/.test(word);
}

/** Applies `f` to the first word of a phrasal verb: "set out" > "setting out". */
function onFirst(phrase: string, f: (word: string) => string): string {
  const i = phrase.indexOf(' ');
  return i < 0 ? f(phrase) : f(phrase.slice(0, i)) + phrase.slice(i);
}

function addS(word: string): string {
  if (/(?:s|x|z|ch|sh)$/.test(word)) return word + 'es';
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + 'ies';
  return word + 's';
}

export function plural(noun: string): string {
  // The head of "day's journey" is the last word, that of "day of rest" the first.
  const of = noun.indexOf(' of ');
  return of < 0 ? addS(noun) : addS(noun.slice(0, of)) + noun.slice(of);
}

export function thirdPerson(verb: string): string {
  return onFirst(verb, (w) => {
    if (w === 'have') return 'has';
    if (w === 'be') return 'is';
    return /o$/.test(w) ? w + 'es' : addS(w);
  });
}

export function pastTense(verb: string): string {
  return onFirst(verb, (w) => {
    if (w.endsWith('e')) return w + 'd';
    if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ied';
    return doubles(w) ? w + w.at(-1) + 'ed' : w + 'ed';
  });
}

export function gerund(verb: string): string {
  return onFirst(verb, (w) => {
    if (w === 'be') return 'being';
    if (w.endsWith('ie')) return w.slice(0, -2) + 'ying';
    if (/[^eoy]e$/.test(w)) return w.slice(0, -1) + 'ing';
    return doubles(w) ? w + w.at(-1) + 'ing' : w + 'ing';
  });
}

/** "bigger", "biggest"; undefined when English says "more beautiful". */
export function compare(adj: string): { more: string; most: string } | undefined {
  const syllables = adj.replace(/e$/, '').match(/[aeiouy]+/g)?.length ?? 1;
  if (syllables > 2 || (syllables === 2 && !/[^aeiou]y$/.test(adj))) return undefined;
  if (/[^aeiou]y$/.test(adj)) return { more: adj.slice(0, -1) + 'ier', most: adj.slice(0, -1) + 'iest' };
  if (adj.endsWith('e')) return { more: adj + 'r', most: adj + 'st' };
  const stem = /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(adj) ? adj + adj.at(-1) : adj;
  return { more: stem + 'er', most: stem + 'est' };
}

const ORDINALS: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};

export function ordinal(cardinal: string): string {
  return ORDINALS[cardinal] ?? (cardinal.endsWith('y') ? cardinal.slice(0, -1) + 'ieth' : cardinal + 'th');
}
