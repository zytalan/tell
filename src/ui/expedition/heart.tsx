/** What somebody says by heart, line under line. A click on a line says it, and the beat the voice has come to is lit. */
import type { Portrait } from '../../speaker/types.ts';
import { scholar } from '../../tongue/phon/index.ts';
import type { Form } from '../../tongue/types.ts';
import { saying } from '../parts/hear.tsx';
import { chant } from './house/voice.ts';

export function ByHeart({ lines, id, who }: { lines: readonly (readonly Form[])[]; id: string; who?: Pick<Portrait, 'sex' | 'age'> | undefined }) {
  const now = saying.value;
  // Said as a whole or line by line: the voice counts the words of what it was given.
  let k = 0;
  const from = lines.map((l) => (k += l.length) - l.length);
  const at = (line: number): number | undefined => (now?.key === id ? now.word - from[line]! : now?.key === `${id}/${line}` ? now.word : undefined);
  return (
    <ol class="by-heart">
      {lines.map((beats, line) => {
        const on = at(line);
        const words = beats.map((f, beat) => (
          <span key={beat} class={on === beat ? 'on' : undefined}>
            {scholar(f)}
          </span>
        ));
        return (
          <li key={line}>
            {who ? (
              <button type="button" title="Hear this line" onClick={() => void chant([beats], `${id}/${line}`, who)}>
                {words}
              </button>
            ) : (
              words
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Says all of it, or falls silent. */
export function HearAll({ lines, id, who }: { lines: readonly (readonly Form[])[]; id: string; who: Pick<Portrait, 'sex' | 'age'> }) {
  return (
    <button type="button" class="link" onClick={() => void chant(lines, id, who)}>
      {saying.value?.key === id ? 'Quiet' : 'Hear it'}
    </button>
  );
}
