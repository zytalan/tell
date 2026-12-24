/**
 * Questions about words across the centuries and across languages: where a word comes from, who else has it, what became
 * of it elsewhere, which two words of a language were once the same.
 */
import type { ConceptId } from '../history/types.ts';
import type { Babel } from './babel.ts';
import { CONCEPTS, DERIVATIONS, FIELDS, type Field } from './concepts/index.ts';
import { scholar } from './phon/index.ts';
import { LOAN, SENSE, STRIDE, kindOf } from './store.ts';
import { FIELD, MAKES, SIZE, idOf } from './tables.ts';
import type { EtymologyStep, Form, LectId, LexemeId } from './types.ts';

const PATTERN_GLOSS: ReadonlyMap<string, string> = new Map(DERIVATIONS.map((d) => [d.id, d.gloss]));

/** The English of a concept, by number. */
export const glossOf = (concept: number): string => CONCEPTS[concept]!.en.s;

const CLASS_NAME: Record<string, string> = { n: 'a noun', v: 'a verb', adj: 'an adjective', adv: 'an adverb', num: 'a number' };

/** A word of some lect as it is said for something. */
export interface Said {
  lect: LectId;
  concept: ConceptId;
  lexeme: LexemeId;
  form: Form;
}

export class Lexicon {
  private readonly t: Babel;
  /** For each word where the list of those made from it or taken from it begins, and all these lists in a row. */
  private offspring: { start: Int32Array; list: Int32Array } | null = null;

  constructor(tongues: Babel) {
    this.t = tongues;
  }

  // -------------------------------------------------------------------------------------------------------------
  // One word
  // -------------------------------------------------------------------------------------------------------------

  /** The story of a word down to the form it has in a lect and year, oldest first. */
  etymology(lexeme: LexemeId, lect: LectId, year: number): EtymologyStep[] {
    const { archive, replay } = this.t;
    const { words, laws } = archive;
    const born = words.year[lexeme]!;
    const out = this.beginnings(lexeme, 0);
    const later: (EtymologyStep & { order: number })[] = [
      ...replay
        .steps(words.form[lexeme]!, lect, born, year)
        .map((s) => ({ year: s.year, lect: s.lect, form: s.form, what: laws[s.law]!.name, law: laws[s.law]!, order: 0 })),
      ...this.turns(lexeme, lect, year).map((s) => ({ ...s, order: 1 })),
    ].sort((a, b) => a.year - b.year || a.order - b.order);
    let form = words.form[lexeme]!;
    for (const { order, ...step } of later) {
      if (order === 0) form = step.form;
      out.push({ ...step, form });
    }
    return out;
  }

  /** How a word came about. For a loan, first how the word came about where it was taken from. */
  private beginnings(lexeme: LexemeId, depth: number): EtymologyStep[] {
    const { words } = this.t.archive;
    const [year, lect, form] = [words.year[lexeme]!, words.lect[lexeme]!, words.form[lexeme]!];
    const o = words.origin(lexeme);
    const step = (what: string, from?: LexemeId[]): EtymologyStep => ({ year, lect, form, what, sense: idOf(words.concept[lexeme]!), ...(from ? { from } : {}) });
    switch (o.t) {
      case 'root':
        return [step('the oldest form that can be reached')];
      case 'sound':
        return [step('a sound that seemed to fit')];
      case 'loan': {
        const who = this.t.peopleName(this.t.archive.infos[o.from]!.comm);
        const theirs = this.meaning(o.of, o.from, year);
        const other = theirs >= 0 && theirs !== words.concept[lexeme] ? `, where it means "${glossOf(theirs)}"` : '';
        const before = depth < 3 ? this.beginnings(o.of, depth + 1) : [];
        return [...before, step(`borrowed from the language of the ${who}, who say ${scholar(o.form)}${other}`, [o.of])];
      }
      case 'derived': {
        const base = this.cite(o.base, lect, year, this.role(words.concept[lexeme]!, [o.base], lect, year, o.pattern)[0]);
        if (o.by === -1) return [step(`${base}, used as ${CLASS_NAME[words.get(lexeme).pos] ?? 'a word of another class'}`, [o.base])];
        return [step(`${base} with ${this.affix(o.by, o.pattern, lect, year)}`, [o.base, o.by])];
      }
      case 'compound': {
        const roles = this.role(words.concept[lexeme]!, o.parts, lect, year, '');
        return [step(o.parts.map((p, i) => this.cite(p, lect, year, roles[i])).join(' + '), o.parts)];
      }
      case 'calque': {
        const who = this.t.peopleName(this.t.archive.infos[o.from]!.comm);
        const model = this.t.evolve(words.form[o.of]!, o.from, words.year[o.of]!, year);
        return [step(`${o.parts.map((p) => this.cite(p, lect, year)).join(' + ')}, after ${scholar(model)} of the ${who}`, [...o.parts, o.of])];
      }
      case 'redup':
        return [step(`${this.cite(o.base, lect, year)}, said twice`, [o.base])];
      case 'grammaticalised':
        return [step(`${this.cite(o.of, lect, year)}, worn down in a new service`, [o.of])];
      case 'remade':
        return [step(o.why === 'clipping' ? `cut down from ${this.cite(o.of, lect, year)}` : `${this.cite(o.of, lect, year)}, made anew`, [o.of])];
      case 'eponym':
        return [step(`from the name ${scholar(this.t.name(o.name, lect, year).form)}`)];
    }
  }

  /** What a word came to mean, and what it ceased to mean, after it had come about. */
  private turns(lexeme: LexemeId, lect: LectId, year: number): EtymologyStep[] {
    const { archive } = this.t;
    const { infos, logs, words } = archive;
    const out: EtymologyStep[] = [];
    const say = (id: LexemeId, l: LectId, y: number): string => scholar(this.t.evolve(words.form[id]!, l, words.year[id]!, y));
    let until = year;
    for (let l = this.t.replay.ancestorAt(lect, year); l >= 0; l = infos[l]!.parent) {
      const log = logs[l]!;
      const here: EtymologyStep[] = [];
      for (let o = 0; o < log.length && log[o]! <= until; o += STRIDE) {
        if (kindOf(log[o + 1]!) !== SENSE) continue;
        const [y, concept, now, old] = [log[o]!, log[o + 2]!, log[o + 3]!, log[o + 4]!];
        if (now === lexeme && !(y === words.year[lexeme] && concept === words.concept[lexeme])) {
          here.push({ year: y, lect: l, form: '', what: `comes to mean "${glossOf(concept)}"${old >= 0 && old !== lexeme ? ` in place of ${say(old, l, y)}` : ''}`, sense: idOf(concept) });
        } else if (old === lexeme && now !== lexeme) {
          here.push({ year: y, lect: l, form: '', what: `gives way to ${say(now, l, y)} for "${glossOf(concept)}"`, from: [now] });
        }
      }
      out.unshift(...here);
      if (words.lect[lexeme] === l) break;
      until = infos[l]!.born;
    }
    return out;
  }

  /** A word with its meaning, as it was said in a year. */
  private cite(lexeme: LexemeId, lect: LectId, year: number, role?: number): string {
    const { words } = this.t.archive;
    const form = this.t.evolve(words.form[lexeme]!, lect, words.year[lexeme]!, year);
    return `${scholar(form)} "${glossOf(role ?? this.meaning(lexeme, lect, year))}"`;
  }

  /** The meaning in which parts went into a word: the tables tell, where the parts still match them. */
  private role(concept: number, parts: readonly LexemeId[], lect: LectId, year: number, pattern: string): number[] {
    for (const make of MAKES[concept]!) {
      if (make.pattern !== pattern || make.parts.length !== parts.length) continue;
      const found = parts.map((p) => make.parts.find((c) => this.t.annals.wordAt(lect, c, year) === p));
      if (found.every((c) => c !== undefined)) return found as number[];
    }
    return parts.map((p) => this.meaning(p, lect, year));
  }

  /** The commonest meaning of a word in a year; if it had none any more, the one it was made for. */
  meaning(lexeme: LexemeId, lect: LectId, year: number): number {
    return this.t.annals.meaningsAt(lexeme, lect, year)[0] ?? this.t.archive.words.concept[lexeme]!;
  }

  private affix(by: LexemeId, pattern: string, lect: LectId, year: number): string {
    const { words } = this.t.archive;
    const form = scholar(this.t.evolve(words.form[by]!, lect, words.year[by]!, year));
    const { affixes, slots } = this.t.annals.grammarAt(lect, year);
    const side = affixes[pattern]?.side ?? slots.find((s) => s.exponents.some((e) => e.morph === by))?.side ?? 'suffix';
    return `${side === 'suffix' ? '-' : ''}${form}${side === 'prefix' ? '-' : ''}, "${PATTERN_GLOSS.get(pattern) ?? pattern}"`;
  }

  /** The same in one line, for the margin of a dictionary: where the word for something comes from. '' if it was always there. */
  origin(lexeme: LexemeId, lect: LectId, year: number, concept = this.meaning(lexeme, lect, year)): string {
    const { words, infos } = this.t.archive;
    const born = words.year[lexeme]!;
    const o = words.origin(lexeme);
    const first = words.concept[lexeme]!;
    const once = concept === first ? '' : `, once "${glossOf(first)}"`;
    switch (o.t) {
      case 'root': {
        const old = scholar(words.form[lexeme]!);
        return `${old === scholar(this.t.evolve(words.form[lexeme]!, lect, born, year)) ? '' : `*${old}`}${once}`.replace(/^, /, '');
      }
      case 'loan': {
        const theirs = this.meaning(o.of, o.from, born);
        return `< ${this.t.peopleName(infos[o.from]!.comm)} ${scholar(o.form)}${theirs === first ? '' : ` "${glossOf(theirs)}"`} ${born}${once}`;
      }
      case 'sound':
        return `coined ${born}${once}`;
      default: {
        const step = this.beginnings(lexeme, 0).at(-1)!;
        return `< ${step.what} ${born}${once}`;
      }
    }
  }

  // -------------------------------------------------------------------------------------------------------------
  // Words of different languages
  // -------------------------------------------------------------------------------------------------------------

  /** The word everything goes back to: through reshaping, and from borrower to lender. */
  etymon(lexeme: LexemeId): LexemeId {
    const { root, kind, a } = this.t.archive.words;
    let x = root[lexeme]!;
    while (kind[x] === LOAN) x = root[a[x]!]!;
    return x;
  }

  /** Whether a word, or the word it is a reshaping of, came from another language. */
  isLoan(lexeme: LexemeId): boolean {
    const { root, kind } = this.t.archive.words;
    return kind[root[lexeme]!] === LOAN;
  }

  /** Lects with speakers in a year. */
  spoken(year: number): LectId[] {
    return this.t.archive.infos.filter((i) => i.born <= year && (i.died < 0 || i.died >= year)).map((i) => i.id);
  }

  /** The words for one thing in all languages of a year. */
  words(concept: number, year: number): Said[] {
    const { annals } = this.t;
    return this.spoken(year).flatMap((lect) => {
      const lexeme = annals.wordAt(lect, concept, year);
      return lexeme < 0 ? [] : [{ lect, concept: idOf(concept), lexeme, form: annals.formAt(lect, concept, year) }];
    });
  }

  /** Where else a word lives on in a year: every ordinary word that goes back to the same beginning. */
  relatives(lexeme: LexemeId, year: number): Said[] {
    const { archive, annals } = this.t;
    const source = this.etymon(lexeme);
    const out: Said[] = [];
    const family = this.descendants(source);
    family.push(source);
    for (const lect of this.spoken(year))
      for (const w of family) {
        for (const c of annals.meaningsAt(w, lect, year))
          out.push({ lect, concept: idOf(c), lexeme: w, form: this.t.evolve(archive.words.form[w]!, lect, archive.words.year[w]!, year) });
      }
    return out;
  }

  /** All words that were made from this one or borrowed, and those made from them; not what it is only a part of. */
  descendants(lexeme: LexemeId): LexemeId[] {
    const { start, list } = this.family();
    const out: LexemeId[] = [];
    const seen = new Set([lexeme]);
    for (let queue = [lexeme]; queue.length > 0; ) {
      const next: LexemeId[] = [];
      for (const w of queue)
        for (let i = start[w]!; i < start[w + 1]!; i++) {
          const d = list[i]!;
          if (seen.has(d)) continue;
          seen.add(d);
          out.push(d);
          next.push(d);
        }
      queue = next;
    }
    return out;
  }

  /** Who took this word over, and when. */
  borrowers(lexeme: LexemeId): { lexeme: LexemeId; lect: LectId; year: number }[] {
    const { words } = this.t.archive;
    const { start, list } = this.family();
    return [...list.subarray(start[lexeme]!, start[lexeme + 1]!)].filter((d) => words.kind[d] === LOAN).map((d) => ({ lexeme: d, lect: words.lect[d]!, year: words.year[d]! }));
  }

  private family(): { start: Int32Array; list: Int32Array } {
    if (this.offspring) return this.offspring;
    const { words } = this.t.archive;
    const n = words.length;
    const parent = (i: number): number => (words.root[i] !== i ? words.source(i) : words.kind[i] === LOAN ? words.a[i]! : -1);
    const start = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) if (parent(i) >= 0) start[parent(i) + 1] = start[parent(i) + 1]! + 1;
    for (let i = 0; i < n; i++) start[i + 1] = start[i + 1]! + start[i]!;
    const at = start.slice();
    const list = new Int32Array(start[n]!);
    for (let i = 0; i < n; i++) {
      const p = parent(i);
      if (p < 0) continue;
      list[at[p]!] = i;
      at[p] = at[p]! + 1;
    }
    return (this.offspring = { start, list });
  }

  /**
   * Words of one lect that were once the same word and came to it by different roads, like *shirt* and *skirt*: one of them
   * inherited and one borrowed, or both borrowed at different times.
   */
  doublets(lect: LectId, year: number): [Said, Said][] {
    const { annals, archive } = this.t;
    const { root } = archive.words;
    const by = new Map<LexemeId, Said[]>();
    const seen = new Set<LexemeId>();
    for (let c = 0; c < SIZE; c++) {
      const lexeme = annals.wordAt(lect, c, year);
      if (lexeme < 0 || seen.has(lexeme)) continue;
      seen.add(lexeme);
      const said = { lect, concept: idOf(annals.meaningsAt(lexeme, lect, year)[0] ?? c), lexeme, form: annals.formAt(lect, c, year) };
      const key = this.etymon(lexeme);
      const list = by.get(key);
      if (list) list.push(said);
      else by.set(key, [said]);
    }
    const out: [Said, Said][] = [];
    for (const list of by.values())
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (root[list[i]!.lexeme] !== root[list[j]!.lexeme]) out.push([list[i]!, list[j]!]);
    return out;
  }

  /** The vocabulary of a lect in a year, field by field. */
  byField(lect: LectId, year: number): { field: Field; words: Said[] }[] {
    const living = this.t.living(lect, year);
    const out = new Map<string, Said[]>(FIELDS.map((f) => [f, []]));
    for (let c = 0; c < SIZE; c++) {
      const lexeme = living.words[c]!;
      if (lexeme >= 0) out.get(FIELD[c]!)!.push({ lect, concept: idOf(c), lexeme, form: living.sound(lexeme) });
    }
    return FIELDS.map((field) => ({ field, words: out.get(field)! }));
  }
}
