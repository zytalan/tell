/** The voice of the house: old, slow, and silent until somebody turns it on. Words that are clicked sound all the same. */
import { signal } from '@preact/signals';
import type { Portrait } from '../../../speaker/types.ts';
import type { Form } from '../../../tongue/types.ts';
import { syllableCount } from '../../../tongue/phon/index.ts';
import type { Mode, Voice } from '../../../voice/types.ts';
import { hush, say, saying } from '../../parts/hear.tsx';
import { beatsOf, BREATH } from './scene.ts';

const KEY = 'tell.voice';
const stored = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return 'off';
  }
};

/** Whether words are said as their line comes. */
export const aloud = signal(stored() === 'on');

/** Nobody has turned the voice on or off yet: then it is asked at the door, where one goes in, and not only at the edge of the page. */
export const undecided = signal(stored() === null);

export function turnVoice(on: boolean): void {
  aloud.value = on;
  undecided.value = false;
  if (!on) void hush();
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Then it lasts as long as the page.
  }
}

/**
 * Old men speak higher than they did, old women lower: the two come towards each other. The rest does the age itself. Children have
 * all one voice, and no patience.
 */
export const voiceOf = (who: Pick<Portrait, 'sex' | 'age'>): Partial<Voice> => who.age < 14 ? { f0: 262, tract: 1.32, age: who.age, breath: 0.18, creak: 0, rate: 0.96 } : who.age < 55 ? { ...(who.sex === 'f' ? { f0: 205, tract: 1.16 } : { f0: 112, tract: 1 }), age: who.age, rate: 0.94 } : ({ ...(who.sex === 'f' ? { f0: 178, tract: 1.14 } : { f0: 124, tract: 1.01 }), age: who.age, breath: 0.34, creak: 0.16, rate: 0.82 });

/** Resolves when it has been said, or cut off by something else that was to be said. */
export const speak = (words: readonly Form[], key: string, who: Pick<Portrait, 'sex' | 'age'>, mode: Mode = words.length > 1 ? 'sentence' : 'word'): Promise<void> => say(words, key, mode, voiceOf(who));

/**
 * A rhyme is said on its beats: whatever is said on one of them takes as long as what is said on the others, only a long name has to
 * have a little more. Beats per syllable and silences after each word, as the voice wants them.
 */
export function onTheBeat(lines: readonly (readonly Form[])[]): { words: Form[]; beats: number[]; pauses: number[] } {
  const words = lines.flat();
  return {
    words,
    beats: words.flatMap((w) => {
      const n = Math.max(1, syllableCount(w));
      return Array.from({ length: n }, () => beatsOf(w) / n);
    }),
    pauses: lines.flatMap((l) => l.map((_, i) => (i === l.length - 1 ? BREATH / 1000 : 0.03))),
  };
}

/** Says lines of a rhyme with their beat, or falls silent if they are being said. Resolves when it is over. */
export async function chant(lines: readonly (readonly Form[])[], key: string, who: Pick<Portrait, 'sex' | 'age'>): Promise<void> {
  if (saying.peek()?.key === key) return hush();
  const { play } = await import('../../../voice/play.ts');
  const { words, beats, pauses } = onTheBeat(lines);
  if (words.length === 0) return;
  saying.value = { key, word: 0 };
  const over = (): void => {
    if (saying.peek()?.key === key) saying.value = undefined;
  };
  await play(words, { mode: 'chant', beats, pauses, voice: voiceOf(who), room: 0.25, onword: (word) => (word < 0 ? over() : saying.peek()?.key === key && (saying.value = { key, word })) }).then(over, over);
}
