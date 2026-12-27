/** Brings the workers what lies ready beside the page (`worker/ready.ts`), and says how much of it is there. */
import { signal } from '@preact/signals';
import { READY, type Brought, type Wants } from '../worker/ready.ts';

declare global {
  interface Window {
    /** Where the files leave their text, by name. */
    tellCrates?: Record<string, string>;
  }
}

/** Whether a world came with this build and need not be made. */
export const isReady = (seed: string): boolean => READY[seed] !== undefined;

export interface Bringing {
  seed: string;
  /** Letters that are here, and all that were asked for. */
  here: number;
  all: number;
}

/** What is being brought, or was brought last. */
export const bringing = signal<Bringing | undefined>(undefined);

const mb = (letters: number): string => (letters / 1e6).toFixed(1);

/** What a waiting page says while a world is on its way: that it is not being made, and how far it is. */
export function onItsWay(seed: string): string | undefined {
  const b = bringing.value;
  return b?.seed === seed && b.here < b.all ? `This world was made beforehand and is being fetched: ${mb(b.here)} of ${mb(b.all)} MB` : undefined;
}

/** And while a stage of it is taken up, whether it came with the page or was kept from an earlier visit. */
export const UNPACKING: Record<string, string> = {
  planet: 'Unpacking land and sea',
  history: 'Unpacking six thousand years',
  tongues: 'Unpacking the languages',
  scripts: 'Unpacking the signs',
};

/** Pieces that are on their way at the same time. More would keep the first stage waiting for the others. */
const AT_ONCE = 3;

/** The text in one of the files. Neither the text nor the script stays in the page. */
const piece = (file: string): Promise<string> =>
  new Promise((done, failed) => {
    const s = document.createElement('script');
    s.src = new URL(file, document.baseURI).href;
    s.onload = s.onerror = () => {
      s.remove();
      const text = window.tellCrates?.[file];
      delete window.tellCrates?.[file];
      if (text === undefined) failed(new Error(`${file} could not be loaded`));
      else done(text);
    };
    document.head.append(s);
  });

export function bring({ seed, stages }: Wants, send: (m: Brought) => void): void {
  const files = stages.map((stage) => ({ stage, files: READY[seed]?.[stage] ?? [], pieces: [] as string[], left: READY[seed]?.[stage]?.length ?? 0, broken: false }));
  const queue = files.flatMap((of) => of.files.map(([file, letters], i) => ({ of, file, letters, i })));
  const now: Bringing = { seed, here: 0, all: queue.reduce((n, q) => n + q.letters, 0) };
  bringing.value = now;
  const next = async (): Promise<void> => {
    for (let q = queue.shift(); q && bringing.peek()?.seed === seed; q = queue.shift()) {
      const { of, file, letters, i } = q;
      try {
        of.pieces[i] = await piece(file).catch(() => piece(file));
      } catch (e) {
        console.warn(String(e));
        of.broken = true;
      }
      if (bringing.peek()?.seed === seed) bringing.value = { ...bringing.peek()!, here: bringing.peek()!.here + letters };
      if (--of.left === 0) send({ t: 'brought', seed, stage: of.stage, ...(of.broken ? {} : { pieces: of.pieces.splice(0) }) });
    }
  };
  for (let i = 0; i < AT_ONCE; i++) void next();
}
