/**
 * Worlds that lie ready beside the page. Since a world follows from its word to the byte, one that was made beforehand
 * (`npm run cli -- ready`) is the same as one made here, and is kept in the store like it. The files are scripts that hand over
 * text, because a page may load those wherever it lies; only the page can, so a worker asks it for the stages it lacks. What
 * cannot be had, or does not open, is made like any other.
 */
import { uncrate } from './crate.ts';

/** By seed and stage (and `table`) the files a crate comes in, and how many letters each has. */
export type ReadyWorlds = Record<string, Record<string, [file: string, letters: number][]>>;

export const READY: ReadyWorlds = __READY__;

/** From a worker: these stages, please, the first of them first. */
export interface Wants {
  t: 'wants';
  seed: string;
  stages: string[];
}

/** From the page: the pieces of one of them, or none if they could not be loaded. */
export interface Brought {
  t: 'brought';
  seed: string;
  stage: string;
  pieces?: string[];
}

/** The bytes that a text of base64 stands for. A million letters at a time: `atob` makes a text of them first. */
function bytesOf(pieces: readonly string[]): Uint8Array {
  const text = pieces.map(atob);
  const bytes = new Uint8Array(text.reduce((n, t) => n + t.length, 0));
  let at = 0;
  for (const t of text) for (let i = 0; i < t.length; i++) bytes[at++] = t.charCodeAt(i);
  return bytes;
}

/** A worker's end of the line. */
export class Ready {
  private readonly ask: (m: Wants) => void;
  private readonly coming = new Map<string, { pieces: Promise<string[] | undefined>; bring: (pieces?: string[]) => void }>();

  constructor(ask: (m: Wants) => void) {
    this.ask = ask;
  }

  /** Let those of these stages that there are be brought, all at once: one is on its way while another is being unpacked. */
  order(seed: string, stages: readonly string[]): void {
    this.coming.clear();
    const there = stages.filter((stage) => READY[seed]?.[stage]);
    for (const stage of there) {
      let bring!: (pieces?: string[]) => void;
      const pieces = new Promise<string[] | undefined>((go) => (bring = go));
      this.coming.set(`${seed}/${stage}`, { pieces, bring });
    }
    if (there.length > 0) this.ask({ t: 'wants', seed, stages: there });
  }

  hear({ seed, stage, pieces }: Brought): void {
    this.coming.get(`${seed}/${stage}`)?.bring(pieces);
  }

  /** A stage that was ordered, packed as the store would have it. `here` is called when it has come and is about to be opened. */
  async take(seed: string, stage: string, here: () => void = () => {}): Promise<ArrayBuffer | undefined> {
    const key = `${seed}/${stage}`;
    const pieces = await this.coming.get(key)?.pieces;
    this.coming.delete(key);
    if (!pieces) return undefined;
    here();
    try {
      return (await uncrate(bytesOf(pieces))).buffer;
    } catch (e) {
      console.warn(`The ${stage} of ${seed} that came with the page does not open: ${String(e)}`);
      return undefined;
    }
  }
}
