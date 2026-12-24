/** The other side of `play.ts`: makes the sound off the main thread. */
import type { Heard, Order } from './play.ts';
import { synthesise } from './synth.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = ({ data: { id, words, rate, options } }: MessageEvent<Order>) => {
  try {
    const speech = synthesise(words, rate, options);
    scope.postMessage({ id, speech } satisfies Heard, [speech.samples.buffer]);
  } catch (e) {
    scope.postMessage({ id, error: String(e) } satisfies Heard);
  }
};
