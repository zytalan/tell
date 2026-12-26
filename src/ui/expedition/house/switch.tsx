/** Turns the voice of the house on and off. It is off until somebody wants it: a page that begins to talk by itself has startled somebody. */
import { aloud, turnVoice } from './voice.ts';

export function VoiceSwitch() {
  return (
    <button type="button" class="voice" role="switch" aria-checked={aloud.value} title="Words of the language are said as their line comes" onClick={() => turnVoice(!aloud.value)}>
      The voice is {aloud.value ? 'on' : 'off'}
    </button>
  );
}
