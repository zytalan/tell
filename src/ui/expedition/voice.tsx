/** Names of the living language are said by the one who still speaks it, as long as there is one. After that somebody reads them out. */
import type { Form } from '../../tongue/types.ts';
import { Hear, saying } from '../parts/hear.tsx';
import { learnt } from './house/read.ts';
import { speak } from './house/voice.ts';
import { view } from './play.ts';

/** The quiet mark beside a word, as in `parts/hear.tsx`, with the old voice behind it. */
export function HearHer({ say, what }: { say: readonly Form[]; what: string }) {
  const v = view.value;
  if (!v || learnt(v)) return <Hear say={say} what={what} />;
  const key = `her/${say.join(' ')}`;
  return (
    <button type="button" class={`hear${saying.value?.key === key ? ' on' : ''}`} aria-label={`Hear ${what}`} title="Hear it" onClick={() => void speak(say, key, v.speaker.who)}>
      <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
        <circle cx="1.6" cy="6" r="1.1" />
        <path d="M4.4 3.4a3.9 3.9 0 0 1 0 5.2M7 1.4a7 7 0 0 1 0 9.2" />
      </svg>
    </button>
  );
}
