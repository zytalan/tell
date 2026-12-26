/**
 * Signs that are written for their own sake. A pupil who writes the row of signs writes no words, so nothing of it is in the
 * sentences of the text; only the script knows which signs they are. Here they get their place among the words, one entry
 * for each sign, with what the pupil says while writing it, and a line in Latin letters for whoever reads the translation.
 */
import type { Recited, Script, Scripts, SignToken } from '../script/types.ts';
import { scholar } from '../tongue/phon/index.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { ConceptId, SignRow, Utterance } from '../tongue/meaning.ts';
import type { LectId, WordToken } from '../tongue/types.ts';
import { rowName } from './english.ts';
import type { DocPlan } from './types.ts';

/** Words, and the signs that write them. */
export interface Written {
  words: WordToken[];
  tokens: SignToken[];
}

export interface Rows extends Written {
  /** What stands there in Latin letters, by the number of the utterance. */
  english: Map<number, string>;
}

/** What a sign for a word means, as it would stand in a dictionary. */
function meant(id: ConceptId): string {
  const { pos, en } = concept(id);
  const word = en as { s: string; inf?: string; modal?: true };
  return pos === 'v' ? `to ${word.inf ?? word.s}` : word.s;
}

/** The row in Latin letters, with what went wrong. */
function inLatin(row: SignRow, list: readonly Recited[]): string {
  let text = '';
  let sep = ': ';
  list.forEach((x, i) => {
    const s = x.signs[x.signs.length - 1]?.slip;
    if (x.beside) {
      if (row.beside !== undefined) text += ` = ${scholar(x.says)}`;
    } else text += sep + scholar(x.says) + (x.word?.concept === undefined ? '' : ` (${meant(x.word.concept)})`);
    if (s === 'doubled') text += ' (twice)';
    else if (s === 'lookalike') text += ' (written like another)';
    else if (s === 'swapped' && list[i - 1]?.signs.at(-1)?.slip === 'swapped') text += ' (swapped)';
    if (x.missed) text += ` (${scholar(x.missed)} left out)`;
    sep = x.again ? '; and from the beginning again: ' : row.times && x.end ? '; ' : x.pause || x.word || row.beside !== undefined ? ', ' : ' ';
  });
  return `${rowName({ ...row, names: row.names === true && list.some((x) => x.beside) })}${text}.`;
}

/** Puts the rows of a text in their places among its words. */
export function withRows(utterances: readonly Utterance[], said: Written, plan: DocPlan, scripts: Scripts, script: Script, lect: LectId, year: number, wide: number): Rows {
  const out: Rows = { words: [], tokens: [], english: new Map() };
  let w = 0;
  let t = 0;
  utterances.forEach((u, utt) => {
    if (u.t === 'signs') {
      const list = scripts.recite(script.id, lect, year, plan.scribe, { ...u.row, wide, salt: `${plan.id}/${utt}` });
      for (const x of list) {
        for (const s of x.signs) out.tokens.push({ ...s, word: out.words.length });
        const { end: _, ...word } = x.word ?? { form: x.says, morphs: [], lexeme: -1 };
        out.words.push({ ...word, utt, ...(x.end ? { end: true } : {}) });
      }
      out.english.set(utt, inLatin(u.row, list));
      return;
    }
    const shift = out.words.length - w;
    for (; w < said.words.length && said.words[w]!.utt <= utt; w++) out.words.push(said.words[w]!);
    for (; t < said.tokens.length && said.tokens[t]!.word < w; t++) {
      const x = said.tokens[t]!;
      out.tokens.push(x.word < 0 ? x : { ...x, word: x.word + shift });
    }
  });
  return out;
}
