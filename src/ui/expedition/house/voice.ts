/** The voice of the house: old, slow, and silent until somebody turns it on. Words that are clicked sound all the same. */
import { signal } from '@preact/signals';
import type { Portrait } from '../../../speaker/types.ts';
import type { Form } from '../../../tongue/types.ts';
import type { Mode, Voice } from '../../../voice/types.ts';
import { hush, say } from '../../parts/hear.tsx';

const KEY = 'tell.voice';
const stored = (): boolean => {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
};

/** Whether words are said as their line comes. */
export const aloud = signal(stored());

export function turnVoice(on: boolean): void {
  aloud.value = on;
  if (!on) void hush();
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Then it lasts as long as the page.
  }
}

/** Old men speak higher than they did, old women lower: the two come towards each other. The rest does the age itself. */
export const voiceOf = (who: Pick<Portrait, 'sex' | 'age'>): Partial<Voice> => ({ ...(who.sex === 'f' ? { f0: 178, tract: 1.14 } : { f0: 124, tract: 1.01 }), age: who.age, breath: 0.34, creak: 0.16, rate: 0.82 });

/** Resolves when it has been said, or cut off by something else that was to be said. */
export const speak = (words: readonly Form[], key: string, who: Pick<Portrait, 'sex' | 'age'>, mode: Mode = words.length > 1 ? 'sentence' : 'word'): Promise<void> => say(words, key, mode, voiceOf(who));
