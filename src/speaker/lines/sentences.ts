/** Things that are said in the language in the middle of a story, as meanings: what they sound like the language decides. */
import type { ConceptId } from '../../history/types.ts';
import { a, do_, does, is, item, pl, the, you, your } from '../../text/say.ts';
import type { Clause, Utterance } from '../../tongue/meaning.ts';
import { c } from '../../tongue/meaning.ts';
import type { X } from '../talk.ts';

export function clause(_: X, what: 'shut' | 'feet' | 'teacher' | 'day' | 'whose' | 'come', of: ConceptId = 'goat'): Clause | Utterance {
  switch (what) {
    case 'shut':
      return do_('close', the('door'));
    case 'feet':
      return does('have', you, pl('foot', { adj: ['big'] }));
    case 'teacher':
      return is(the('teacher'), a(of));
    case 'day':
      return item(c('day', { adj: ['good'] }));
    case 'whose':
      return { t: 'clause', v: 'be', s: your('father'), mood: 'q', ask: 'who', tense: 'pres' };
    case 'come':
      return do_('come');
  }
}
