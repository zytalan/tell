/**
 * The rhythm of an evening. A scene comes as lines; here each is cut into what is said in one breath, with the silence before it and
 * the time it takes, and a sentence of the language gets a line of its own with what it means under it.
 *
 * Pure, so that the pauses can be tested. The page (`telling.tsx`) only keeps the time.
 */
import type { Line, Scene } from '../../../speaker/types.ts';
import { syllableCount } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { typeset } from '../words.tsx';

export type Voice = Line['who'];
/** A piece of plain text, or words of the language. */
export type Part = string | { words: readonly Form[] };

export interface Breath {
  parts: Part[];
  /** Milliseconds of silence before it. */
  quiet: number;
  /** Milliseconds it takes to read, words of the language among them. */
  takes: number;
}

export interface Row {
  who: Voice;
  /** Line of the scene, and whether it begins with this row. */
  line: number;
  first: boolean;
  /**
   * `verse`: the first breath is a whole sentence of the language, what follows says it again in the other one. `rhyme`: a line of
   * something that is said by heart, a word for each beat.
   */
  kind: 'prose' | 'verse' | 'rhyme';
  breaths: Breath[];
  /** A drawing that lies on the table while this is said, by the player's name for the sign. */
  sign?: string;
}

/** Twenty letters in a second: somebody who talks without hurry, and somebody who reads along. */
const LETTER = 50;
/** A word of the language is looked at longer than one of one's own. */
const WORD = 430;
/** Nothing is over in less. */
const LEAST = 420;

/** A beat of a rhyme, in milliseconds: as long as the old voice takes for it (`chant` in `voice.ts`). */
export const BEAT = 415;
/** At the end of a line of a rhyme one takes breath. */
export const BREATH = 460;
/** Beats something lasts that is said on one: a long name has to have a little more. */
export const beatsOf = (word: Form): number => Math.max(1, 0.42 * syllableCount(word));

/** Where a breath ends: a full stop, a question, a colon before something that is said. */
const END = /([.?!…:]["”’)]*)\s+/g;

/** The parts of a line, cut into sentences. */
function sentences(line: Line): Part[][] {
  const out: Part[][] = [];
  let now: Part[] = [];
  const over = (): void => {
    if (now.some((p) => typeof p !== 'string' || p.trim() !== '')) out.push(now);
    now = [];
  };
  for (const piece of line.text.split(/(\{\d+\})/)) {
    const at = /^\{(\d+)\}$/.exec(piece)?.[1];
    if (at !== undefined) {
      now.push({ words: line.said?.[Number(at)] ?? [] });
      continue;
    }
    // Three points are something that was left out, not the end of anything.
    const text = typeset(piece);
    let from = 0;
    for (const m of text.matchAll(END)) {
      if (m[1]!.startsWith('…') || (m[1]!.startsWith(':') && m.index + m[0].length < text.length)) continue;
      now.push(text.slice(from, m.index + m[1]!.length));
      from = m.index + m[0].length;
      over();
    }
    if (from < text.length) now.push(text.slice(from));
  }
  over();
  return out;
}

/** A sentence that is nothing but a sentence of the language: at least two words, and the stop after them. */
const isVerse = (s: readonly Part[]): boolean => {
  const [a, b] = s;
  return typeof a === 'object' && a.words.length > 1 && (s.length === 1 || (s.length === 2 && typeof b === 'string' && /^[.?!:]["”’)]*$/.test(b)));
};

const letters = (parts: readonly Part[]): number => parts.reduce((n, p) => n + (typeof p === 'string' ? p.length : 0), 0);
const words = (parts: readonly Part[]): number => parts.reduce((n, p) => n + (typeof p === 'string' ? 0 : p.words.length), 0);

/** What is quiet between two voices, and after one's own sentence. */
function silence(who: Voice, before: { who: Voice; parts: readonly Part[] } | undefined, begins: boolean): number {
  if (!before) return 500;
  const last = before.parts.at(-1);
  const asked = typeof last === 'string' && /\?["”’)]*$/.test(last);
  if (!begins) return asked ? 620 : 240;
  // One sees or hears something: that takes a moment on either side of it.
  if (who === 'room') return 1300;
  if (before.who === 'room') return 1500;
  if (who === before.who) return 760;
  // An answer comes after a thought, a question at once.
  return who === 'speaker' && asked ? 850 : 560;
}

export function rowsOf(scene: Pick<Scene, 'lines'> & { told?: Pick<Scene['told'], 'rhymes'> }): Row[] {
  const rows: Row[] = [];
  const heart = new Set((scene.told?.rhymes ?? []).flatMap((r) => r.lines.map((l) => l.join(' '))));
  /** The words of a line of a rhyme, if this is one and nothing else. */
  const lineOf = ([a, b, ...more]: readonly Part[]): readonly Form[] | undefined =>
    typeof a === 'object' && more.length === 0 && (b === undefined || (typeof b === 'string' && /^[.,;:!?]*$/.test(b))) && heart.has(a.words.join(' ')) ? a.words : undefined;
  let before: { who: Voice; parts: readonly Part[] } | undefined;
  scene.lines.forEach((line, n) => {
    let begins = true;
    for (const parts of sentences(line)) {
      const breath: Breath = { parts, quiet: silence(line.who, before, begins), takes: Math.max(LEAST, 180 + letters(parts) * LETTER + words(parts) * WORD) };
      const row = rows.at(-1);
      const said = line.who === 'speaker' ? lineOf(parts) : undefined;
      if (said) {
        // The stop belongs to the sentence in which it is quoted, not to the rhyme.
        const goesOn = row?.kind === 'rhyme';
        rows.push({ who: line.who, line: n, first: begins, kind: 'rhyme', breaths: [{ parts: [{ words: said }], quiet: goesOn ? BREATH : breath.quiet, takes: Math.round(BEAT * (0.8 + said.reduce((t, w) => t + beatsOf(w), 0))) }] });
        before = { who: line.who, parts };
        begins = false;
        continue;
      }
      const verse = line.who === 'speaker' && isVerse(parts);
      // Under a sentence of the language stands one sentence, what it means; whatever else is said goes on below.
      if (!verse && !begins && row && (row.kind === 'prose' || (row.kind === 'verse' && row.breaths.length === 1))) row.breaths.push(breath);
      else rows.push({ who: line.who, line: n, first: begins, kind: verse ? 'verse' : 'prose', breaths: [breath], ...(begins && line.sign ? { sign: line.sign } : {}) });
      before = { who: line.who, parts };
      begins = false;
    }
  });
  return rows;
}

/** Everything from the first word to the last, in milliseconds, if nobody presses for more. */
export const lasts = (rows: readonly Row[]): number => rows.reduce((n, r) => n + r.breaths.reduce((m, b) => m + b.quiet + b.takes, 0), 0);

/** How many breaths have come when row `n` stands there whole. */
export const upTo = (rows: readonly Row[], n: number): number => rows.slice(0, n + 1).reduce((k, r) => k + r.breaths.length, 0);

/** Where somebody stands who has `come` breaths behind them and wants to go on: the rest of this row, or else the whole next one. */
export function further(rows: readonly Row[], come: number): number {
  let k = 0;
  for (const r of rows) {
    k += r.breaths.length;
    if (k > come) return k;
  }
  return k;
}
