/**
 * Noun classes. Which class a noun is in follows from what it meant when it came up, and it keeps its class when its meaning
 * moves on: that is why the classes of an old language seem arbitrary. Where there are only two, for men and for women,
 * things go with the one or the other by the sound they ended in when they were new.
 */
import { SEG_MASK, has } from '../phon/index.ts';
import type { ConceptId } from '../../history/types.ts';
import { concept, hasConcept } from '../concepts/index.ts';
import type { Speech } from '../speech.ts';
import type { Form, LexemeId, Typology } from '../types.ts';
import { isVowel } from './join.ts';

/** The words from which the markers of the classes come, class 1 first. */
export const CLASS_WORDS: Readonly<Record<Typology['classes'], readonly ConceptId[]>> = {
  '0': [],
  '2': ['man', 'woman'],
  '3': ['man', 'woman', 'thing'],
  '5': ['person', 'animal', 'tree', 'thing', 'place'],
};

/** What belongs together in each class, for people. */
export const CLASS_NAMES: Readonly<Record<Typology['classes'], readonly string[]>> = {
  '0': [],
  '2': ['men, and things by their sound', 'women, and things by their sound'],
  '3': ['men and animals', 'women', 'things'],
  '5': ['persons', 'animals', 'plants and parts of the body', 'things', 'places, times and ideas'],
};

function soundsLight(form: Form): boolean {
  for (let i = form.length - 1; i >= 0; i--) {
    const c = form.charCodeAt(i) & SEG_MASK;
    if (isVowel(c)) return has(c, 'low') || (has(c, 'front') && !has(c, 'high'));
  }
  return false;
}

/** 1 and up, or 0 in a language without classes. */
export function classOf(speech: Speech, id: LexemeId, meaning?: ConceptId): number {
  const { classes } = speech.grammar.typ;
  if (classes === '0') return 0;
  const l = id >= 0 ? speech.lexeme(id) : undefined;
  if (l && l.cls > 0 && l.cls <= Number(classes)) return l.cls;
  const about = l?.concept ?? meaning;
  const sort = about !== undefined && hasConcept(about) ? concept(about).sort : undefined;
  if (classes === '5') {
    switch (sort) {
      case 'man':
      case 'woman':
      case 'person':
      case 'god':
      case 'group':
        return 1;
      case 'animal':
        return 2;
      case 'plant':
      case 'body':
        return 3;
      case 'place':
      case 'time':
      case 'abstract':
        return 5;
      default:
        return 4;
    }
  }
  switch (sort) {
    case 'woman':
      return 2;
    case 'man':
    case 'person':
    case 'god':
      return 1;
    case 'animal':
      return classes === '3' ? 1 : l && soundsLight(l.form) ? 2 : 1;
    default:
      if (classes === '3') return 3;
      return l && soundsLight(l.form) ? 2 : 1;
  }
}
