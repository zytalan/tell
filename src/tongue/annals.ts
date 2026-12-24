/**
 * What a lect had a word for in each year, and how it built its sentences, read off the log without running it. A name
 * given two thousand years ago needs two words of that time and no more, so this is what names are made with.
 */
import { lastAtOrBefore } from '../kernel/index.ts';
import { regrammar } from './living.ts';
import type { Replay } from './replay.ts';
import { FORGET, GRAMMAR, SENSE, STRESS, STRIDE, kindOf, type Archive } from './store.ts';
import { FREQ, at } from './tables.ts';
import type { Form, Grammar, LectId, LexemeId, StressRule } from './types.ts';

interface Page {
  /** By concept: year, word, year, word ...; -1 where the word was forgotten. */
  words: Map<number, number[]>;
  /** By word: the meanings it was given here. */
  meanings: Map<LexemeId, number[]>;
  grammars: { year: number; grammar: Grammar }[];
  stresses: { year: number; rule: StressRule }[];
}

const blank = (): Pick<Page, 'words' | 'meanings'> => ({ words: new Map(), meanings: new Map() });

export class Annals {
  private readonly archive: Archive;
  private readonly replay: Replay;
  private readonly pages: (Page | undefined)[] = [];

  constructor(archive: Archive, replay: Replay) {
    this.archive = archive;
    this.replay = replay;
  }

  /** The ordinary word for a concept at the end of a year, or -1. */
  wordAt(lect: LectId, concept: number, year: number): LexemeId | -1 {
    const { infos } = this.archive;
    let l = this.replay.ancestorAt(lect, year);
    let y = year;
    while (l >= 0) {
      const events = this.page(l).words.get(concept);
      if (events) for (let i = events.length - 2; i >= 0; i -= 2) if (events[i]! <= y) return events[i + 1]!;
      // Nothing happened to it here: it is what the mother said when they parted.
      y = infos[l]!.born;
      l = infos[l]!.parent;
    }
    return -1;
  }

  /** How that word sounded then; '' if there was none. */
  formAt(lect: LectId, concept: number, year: number): Form {
    const w = this.wordAt(lect, concept, year);
    if (w < 0) return '';
    const { words } = this.archive;
    return this.replay.evolve(words.form[w]!, lect, words.year[w]!, year);
  }

  /** What a word meant in a year as the ordinary word for it, the commonest meaning first. */
  meaningsAt(lexeme: LexemeId, lect: LectId, year: number): number[] {
    const { infos } = this.archive;
    const found = new Set<number>();
    for (let l = this.replay.ancestorAt(lect, year); l >= 0; l = infos[l]!.parent) {
      for (const c of this.page(l).meanings.get(lexeme) ?? []) found.add(c);
      if (this.archive.words.lect[lexeme] === l) break;
    }
    return [...found].filter((c) => this.wordAt(lect, c, year) === lexeme).sort((a, b) => FREQ[b]! - FREQ[a]! || a - b);
  }

  grammarAt(lect: LectId, year: number): Grammar {
    const { grammars } = this.page(this.replay.ancestorAt(lect, year));
    return grammars[Math.max(0, lastAtOrBefore(grammars, year, (g) => g.year))]!.grammar;
  }

  stressAt(lect: LectId, year: number): StressRule {
    const { stresses } = this.page(this.replay.ancestorAt(lect, year));
    return stresses[Math.max(0, lastAtOrBefore(stresses, year, (s) => s.year))]!.rule;
  }

  private page(lect: LectId): Page {
    const known = this.pages[lect];
    if (known) return known;
    const { infos, logs, dawns, changes, stresses } = this.archive;
    const { parent, born } = infos[lect]!;
    const page: Page =
      parent < 0
        ? { ...blank(), grammars: [{ year: born, grammar: dawns.get(lect)!.grammar }], stresses: [{ year: born, rule: dawns.get(lect)!.stress }] }
        : { ...blank(), grammars: [{ year: born, grammar: this.grammarAt(parent, born) }], stresses: [{ year: born, rule: this.stressAt(parent, born) }] };
    const put = (concept: number, year: number, word: number): void => {
      const list = page.words.get(concept);
      if (list) list.push(year, word);
      else page.words.set(concept, [year, word]);
      if (word < 0) return;
      const senses = page.meanings.get(word);
      if (!senses) page.meanings.set(word, [concept]);
      else if (!senses.includes(concept)) senses.push(concept);
    };
    const log = logs[lect]!;
    for (let o = 0; o < log.length; o += STRIDE) {
      const year = log[o]!;
      const a = log[o + 2]!;
      switch (kindOf(log[o + 1]!)) {
        case SENSE:
          put(a, year, log[o + 3]!);
          break;
        case FORGET:
          put(a, year, -1);
          break;
        case STRESS:
          page.stresses.push({ year, rule: stresses[a]! });
          break;
        case GRAMMAR: {
          const change = changes[a]!;
          if (change.t === 'func') put(at(`f:${change.func}`), year, change.lexeme);
          page.grammars.push({ year, grammar: regrammar(page.grammars[page.grammars.length - 1]!.grammar, change, year) });
          break;
        }
      }
    }
    return (this.pages[lect] = page);
  }
}
