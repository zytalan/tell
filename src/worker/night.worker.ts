/**
 * A pair of hands for a night of reading: gets a board and makes one run on it after another (`src/desk/reader.ts`). Whoever
 * has the work, the engine, talks to it through a line of their own, which the page hands over when it starts this.
 */
import { runsOn, type KeyBoard, type Outcome, type Run } from '../desk/index.ts';

/** What the engine sends: the board, and then runs. Each run is answered with its outcome, or with why there is none. */
export type ToHands = { board: KeyBoard } | { run: Run };
export type FromHands = Outcome | { why: string };

self.onmessage = ({ data: line }: MessageEvent<MessagePort>) => {
  let make: ((run: Run) => Outcome) | undefined;
  line.onmessage = ({ data: m }: MessageEvent<ToHands>) => {
    try {
      if ('board' in m) make = runsOn(m.board);
      else line.postMessage(make!(m.run) satisfies FromHands);
    } catch (e) {
      line.postMessage({ why: e instanceof Error ? (e.stack ?? e.message) : String(e) } satisfies FromHands);
    }
  };
};
