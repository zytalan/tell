/**
 * The way of one word through time, as a river has it: every stretch in which the word changed by itself is a strand, and
 * where it was put together from others their strands run into it. Each sound of a row knows which sound of the row above it
 * comes from, so that a drawing can draw a thread from the first form to the last, and a table can lay the words of many
 * languages under the sounds of the word they all go back to.
 */
import type { Form, LectId, LexemeId } from '../../tongue/types.ts';
import { SENSE, STRIDE, kindOf } from '../../tongue/store.ts';
import type { World } from '../../world.ts';
import { change, still } from './letters.ts';
import type { Step } from './rich.ts';

export interface Row {
  year: number;
  /**
   * `root`, `coined`, `named`: it begins here. `part`: it goes into another word, and its own past is not told. `law`: a
   * change of sound. `lect`: the language becomes one of its own. `heard`, `loan`: as the lenders said it, and as it was
   * taken over. `made`: another word was made of it, or of several. `sense`: it comes to mean something. `yields`: another
   * word takes one of its meanings.
   */
  kind: 'root' | 'coined' | 'named' | 'part' | 'law' | 'lect' | 'heard' | 'loan' | 'made' | 'sense' | 'yields';
  lect: LectId;
  lexeme: LexemeId;
  form: Form;
  letters: Step[];
  law?: number;
  concept?: number;
  /** The word that took its place. */
  other?: LexemeId;
}

export interface Strand {
  rows: Row[];
  /** Strands that run into this one. The sounds of its first row count theirs, one strand after the other. */
  joins: number[];
}

/** Beyond this many borrowings and makings the story is long enough. */
const DEEP = 14;

export interface Telling {
  /** Nothing but what changed its sounds. */
  sounds?: boolean;
  /** How far back the parts of a word are followed that is made of others: 0 tells none of them its own past. */
  parts?: number;
}

/** All strands of a word as it was in a language up to a year; the last is the word itself. */
export function grow(w: World, lexeme: LexemeId, lect: LectId, until: number, { sounds = false, parts: told = 2 }: Telling = {}): Strand[] {
  const { archive, replay } = w.tongues;
  const { words, infos, logs } = archive;
  const out: Strand[] = [];
  let nested = 0;

  const said = (x: LexemeId, l: LectId, year: number): Form => replay.evolve(words.form[x]!, l, words.year[x]!, year);

  /** How a word came about, with all that went before; gives the strands that run into it. */
  function begin(rows: Row[], x: LexemeId, depth: number): number[] {
    const [year, l, form] = [words.year[x]!, words.lect[x]!, words.form[x]!];
    const base = { year, lect: l, lexeme: x, form };
    const o = words.origin(x);
    const simply = (kind: Row['kind']): number[] => {
      rows.push({ ...base, kind, letters: still(form) });
      return [];
    };
    if (depth > DEEP) return simply('part');
    /** The same word goes on in another shape. */
    const goOn = (from: LexemeId): number[] => {
      const joins = begin(rows, from, depth + 1);
      live(rows, from, l, year);
      rows.push({ ...base, kind: 'made', letters: change(rows.at(-1)!.form, form).after });
      return joins;
    };
    const together = (parts: readonly LexemeId[], affix = -1): number[] => {
      const past = parts.map((p, i) => i !== affix && parts.indexOf(p) === i && nested < told);
      nested++;
      const joins = parts.map((p, i) => {
        const own: Row[] = [];
        let before: number[] = [];
        if (past[i]) {
          before = begin(own, p, depth + 1);
          live(own, p, l, year);
        } else {
          const now = said(p, l, year);
          own.push({ year, kind: 'part', lect: l, lexeme: p, form: now, letters: still(now) });
        }
        out.push({ rows: own, joins: before });
        return out.length - 1;
      });
      nested--;
      rows.push({ ...base, kind: 'made', letters: change(joins.map((j) => out[j]!.rows.at(-1)!.form).join(''), form).after });
      return joins;
    };
    switch (o.t) {
      case 'root':
        return simply('root');
      case 'sound':
        return simply('coined');
      case 'eponym':
        return simply('named');
      case 'loan': {
        const joins = begin(rows, o.of, depth + 1);
        live(rows, o.of, o.from, year);
        const { form: heard } = o;
        // Where the word stands written out already there is no need to say it again.
        const before = rows.at(-1)!;
        if (sounds || before.form !== heard || before.kind === 'law' || before.kind === 'sense' || before.kind === 'yields') rows.push({ year, kind: 'heard', lect: o.from, lexeme: o.of, form: heard, letters: change(before.form, heard).after });
        rows.push({ ...base, kind: 'loan', letters: change(heard, form).after });
        return joins;
      }
      case 'derived': {
        if (o.by === -1) return goOn(o.base);
        const { affixes, slots } = w.tongues.annals.grammarAt(l, year);
        const side = affixes[o.pattern]?.side ?? slots.find((s) => s.exponents.some((e) => e.morph === o.by))?.side ?? 'suffix';
        return side === 'suffix' ? together([o.base, o.by], 1) : together([o.by, o.base], 0);
      }
      case 'redup':
        return together([o.base, o.base]);
      case 'compound':
      case 'calque':
        return together(o.parts);
      case 'grammaticalised':
      case 'remade':
        return goOn(o.of);
    }
  }

  /** What happened to a word from its beginning to a year, in the line of one language. */
  function live(rows: Row[], x: LexemeId, l: LectId, to: number): void {
    const [born, home] = [words.year[x]!, words.lect[x]!];
    const events: { year: number; order: number; row: Partial<Row> & Pick<Row, 'kind' | 'lect'> }[] = replay.steps(words.form[x]!, l, born, to).map((s) => ({ year: s.year, order: 1, row: { kind: 'law', lect: s.lect, law: s.law, form: s.form } }));
    if (!sounds) {
      let end = to;
      for (let a = replay.ancestorAt(l, to); a >= 0; a = infos[a]!.parent) {
        const log = logs[a]!;
        for (let i = 0; i < log.length && log[i]! <= end; i += STRIDE) {
          if (log[i]! < born || kindOf(log[i + 1]!) !== SENSE) continue;
          const [year, concept, now, old] = [log[i]!, log[i + 2]!, log[i + 3]!, log[i + 4]!];
          // What it meant from its first year on belongs to its beginning.
          if (now === x && year > born) events.push({ year, order: 2, row: { kind: 'sense', lect: a, concept } });
          else if (old === x && now !== x) events.push({ year, order: 3, row: { kind: 'yields', lect: a, concept, other: now } });
        }
        if (a === home) break;
        end = infos[a]!.born;
        events.push({ year: end, order: 0, row: { kind: 'lect', lect: a } });
      }
    }
    events.sort((a, b) => a.year - b.year || a.order - b.order);
    let form = rows.at(-1)!.form;
    for (const { year, row } of events) {
      const next = row.form ?? form;
      rows.push({ year, lexeme: x, form: next, letters: next === form ? still(form) : change(form, next).after, ...row } as Row);
      form = next;
    }
  }

  const rows: Row[] = [];
  const joins = begin(rows, lexeme, 0);
  live(rows, lexeme, lect, until);
  out.push({ rows, joins });
  return out;
}

/**
 * For every sound of the last form of a word the sound it goes back to: which sound of which word that begins a strand.
 * Undefined for sounds that came in on the way.
 */
export function sources(strands: readonly Strand[]): ({ lexeme: LexemeId; at: number } | undefined)[] {
  const back = (s: Strand, i: number): { lexeme: LexemeId; at: number } | undefined => {
    let at = i;
    for (let r = s.rows.length - 1; r > 0; r--) if ((at = s.rows[r]!.letters[at]!.from) < 0) return undefined;
    if (s.joins.length === 0) return { lexeme: s.rows[0]!.lexeme, at };
    if ((at = s.rows[0]!.letters[at]!.from) < 0) return undefined;
    for (const j of s.joins) {
      const n = strands[j]!.rows.at(-1)!.letters.length;
      if (at < n) return back(strands[j]!, at);
      at -= n;
    }
    return undefined;
  };
  const last = strands.at(-1)!;
  return last.rows.at(-1)!.letters.map((_, i) => back(last, i));
}
