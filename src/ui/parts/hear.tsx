/** The voice behind a word. Nothing sounds by itself: every sound was asked for with a click. */
import { signal } from '@preact/signals';
import type { Form } from '../../tongue/types.ts';
import type { Mode, Voice } from '../../voice/types.ts';

/** What is being said, by the key of the mark that was clicked, and the word the voice has come to. */
export const saying = signal<{ key: string; word: number } | undefined>(undefined);

// The voice is not needed until somebody reaches for it.
let voice: Promise<typeof import('../../voice/play.ts')> | undefined;
const wake = (): Promise<typeof import('../../voice/play.ts')> => (voice ??= import('../../voice/play.ts'));

/** Say words one after the other, or, where they are being said already, be silent. */
export async function say(words: readonly Form[], key = words.join(' '), mode: Mode = words.length > 1 ? 'sentence' : 'word', who?: Partial<Voice>): Promise<void> {
  const { play, stop } = await wake();
  if (saying.peek()?.key === key) {
    stop();
    saying.value = undefined;
    return;
  }
  const now = { key, word: 0 };
  saying.value = now;
  const over = (): void => {
    if (saying.peek()?.key === key) saying.value = undefined;
  };
  await play([...words], { mode, ...(who ? { voice: who } : {}), onword: (word) => (word < 0 ? over() : saying.peek()?.key === key && (saying.value = { key, word })) }).then(over, over);
}

/** Fall silent, whoever is speaking. */
export async function hush(): Promise<void> {
  if (!saying.peek()) return;
  saying.value = undefined;
  (await wake()).stop();
}

/** A quiet mark beside a word: sound going out from a point. */
export function Hear({ say: words, what, mode, id }: { say: readonly Form[]; what: string; mode?: 'word' | 'sentence'; id?: string }) {
  const key = id ?? words.join(' ');
  const on = saying.value?.key === key;
  return (
    <button type="button" class={`hear${on ? ' on' : ''}`} aria-label={`Hear ${what}`} title="Hear it" onPointerEnter={wake} onFocus={wake} onClick={() => void say(words, key, mode)}>
      <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
        <circle cx="1.6" cy="6" r="1.1" />
        <path d="M4.4 3.4a3.9 3.9 0 0 1 0 5.2M7 1.4a7 7 0 0 1 0 9.2" />
      </svg>
    </button>
  );
}
