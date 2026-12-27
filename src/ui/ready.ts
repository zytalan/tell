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

/** Which worker something is brought to. Both may lack the same world, or different ones. */
type Whom = 'world' | 'expedition';

interface Bringing {
  seed: string;
  /** Letters that are here, and all that were asked for. */
  here: number;
  all: number;
}

/** What is being brought to each of them, or was brought last. */
const bringing = signal<Partial<Record<Whom, Bringing>>>({});

/** Whether any of this world was sent for: then it is not on the shelf, or not all of it. */
export const sentFor = (seed: string): boolean => Object.values(bringing.value).some((b) => b.seed === seed);

/** Rounded down: all of it is only here when it is. */
const mb = (letters: number): string => (Math.floor(letters / 1e5) / 10).toFixed(1);

/** Less than this is here before anybody could read of it. */
const MUCH = 200_000;

/** What a waiting page says while a world is on its way: that it is not being made, and how far it is. */
export function onItsWay(seed: string): string | undefined {
  const b = Object.values(bringing.value).find((x) => x.seed === seed && x.here < x.all && x.all > MUCH);
  return b && `This world was made beforehand and is being fetched: ${mb(b.here)} of ${mb(b.all + 99_999)} MB`;
}

/** And while it is taken up, whether it came with the page or was kept from an earlier visit. All of it takes a second or two. */
export const UNPACKING = 'Unpacking the world';

/** Pieces that are on their way at the same time. More would keep the first stage waiting for the others. */
const AT_ONCE = 3;
/** When nothing at all has come for so many milliseconds the line is dead, or so slow that a world is made sooner. */
const PATIENCE = 30_000;

/** Why such a piece is given up. */
class Silence extends Error {}

/** Pieces on their way, by file: two workers that lack the same world wait for the same ones. */
const coming = new Map<string, Promise<string>>();
let heard = 0;

/** The text in one of the files. Neither the text nor the script stays in the page. */
function piece(file: string): Promise<string> {
  let p = coming.get(file);
  if (p) return p;
  p = new Promise<string>((done, failed) => {
    if (coming.size === 0) heard = performance.now();
    const s = document.createElement('script');
    s.src = new URL(file, document.baseURI).href;
    let watch: ReturnType<typeof setTimeout>;
    const listen = (): void => {
      const left = heard + PATIENCE - performance.now();
      if (left > 0) watch = setTimeout(listen, left);
      else failed(new Silence(`${file} does not come`));
    };
    // Also when it has been given up: it may still come, and nobody else would take the text away.
    s.onload = s.onerror = () => {
      clearTimeout(watch);
      s.remove();
      heard = performance.now();
      const text = window.tellCrates?.[file];
      delete window.tellCrates?.[file];
      if (text === undefined) failed(new Error(`${file} could not be loaded`));
      else done(text);
    };
    document.head.append(s);
    listen();
  }).finally(() => coming.delete(file));
  coming.set(file, p);
  return p;
}

/** The last order of each worker: an earlier one is of no use to it any more. */
const orders: Partial<Record<Whom, Wants>> = {};

export function bring(whom: Whom, order: Wants, send: (m: Brought) => void): void {
  const { seed, stages } = order;
  orders[whom] = order;
  const lots = stages.map((stage) => ({ stage, files: READY[seed]?.[stage] ?? [], pieces: [] as string[], left: READY[seed]?.[stage]?.length ?? 0, broken: false }));
  const queue = lots.flatMap((of) => of.files.map(([file, letters], i) => ({ of, file, letters, i })));
  const now: Bringing = { seed, here: 0, all: queue.reduce((n, q) => n + q.letters, 0) };
  const say = (): void => void (bringing.value = { ...bringing.peek(), [whom]: { ...now } });
  let dead = false;
  say();
  const next = async (): Promise<void> => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      const { of, file, letters, i } = q;
      try {
        // Once more if it failed, but not if it did not come: then nothing will.
        if (!dead) of.pieces[i] = await piece(file).catch((e: unknown) => (e instanceof Silence ? Promise.reject(e) : piece(file)));
      } catch (e) {
        console.warn(String(e));
        dead ||= e instanceof Silence;
      }
      if (orders[whom] !== order) return;
      if (of.pieces[i] !== undefined) now.here += letters;
      else {
        now.all -= letters;
        of.broken = true;
      }
      say();
      if (--of.left === 0) send({ t: 'brought', seed, stage: of.stage, ...(of.broken ? {} : { pieces: of.pieces.splice(0) }) });
    }
  };
  for (let i = 0; i < AT_ONCE; i++) void next();
}
