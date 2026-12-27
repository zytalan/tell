/**
 * The page's end of the line to the engine: opens a game, does what the player does, and holds what the player may know. The
 * engine writes the game down by itself after every action.
 */
import { computed, signal } from '@preact/signals';
import type { Action, DeskView, Found, News, Outcome, Saved, TeamReport, View } from '../../game/types.ts';
import { apply } from '../../worker/play/changes.ts';
import type { Game } from '../../worker/play/games.ts';
import type { Count, CutView, FromPlay, Places, ToPlay, WishName, Wishes } from '../../worker/play/protocol.ts';
import { bring } from '../ready.ts';

export interface Beginning {
  seed: string;
  /** Which stage is being made, how far it is, and what the table says about itself. */
  stage: string;
  frac: number;
  note: string;
  /** The stage that is not being made but unpacked, now or last. */
  taking?: string;
  /** The year the making of the languages has come to, if they are made. */
  year?: number;
  count?: Count;
  laid: boolean;
  broken?: string;
}

/** How far the laying of the table has come. */
export const beginning = signal<Beginning | undefined>(undefined);
export const view = signal<View | undefined>(undefined);
export const cuts = signal<readonly CutView[]>([]);
export const places = signal<Places | undefined>(undefined);
export const game = signal<Game | undefined>(undefined);
/** What came of the last action that changed anything, and a number that grows with each. */
export const news = signal<{ no: number; after: Action['t'] | 'open'; list: readonly News[] }>({ no: 0, after: 'open', list: [] });
/** What the teams reported of the week that went by last. It stays on the table while the next week is being thought about. */
export const lastWeek = signal<{ year: number; week: number; reports: readonly TeamReport[] }>({ year: 0, week: 0, reports: [] });
/** Actions of a saved game that could not be repeated. */
export const lost = signal(0);
/** The engine is busy with an action. */
export const busy = signal(false);
/** And has been for longer than one waits without wondering: then the button that was pressed says what is being done. */
export const late = signal(false);
const WONDERING = 700;
/** Milliseconds from the last action to its answer, for the notes on speed. */
export const took = signal({ engine: 0, page: 0 });

let worker: Worker | undefined;
let count = 0;
const waiting = new Map<number, { resolve(x: unknown): void; reject(e: Error): void }>();
let opened: { seed: string; game: number | undefined } | undefined;

function line(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../../worker/play.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<FromPlay>) => hear(data);
  worker.onerror = (e) => {
    const now = beginning.peek();
    if (now) beginning.value = { ...now, broken: e.message || 'The engine stopped' };
  };
  return worker;
}

/** While the interface is being worked on, something else may stand in for the engine. */
let stand: ((m: ToPlay) => void) | undefined;
const send = (m: ToPlay, transfer: Transferable[] = []): void => (stand ? stand(m) : line().postMessage(m, transfer));

function hear(m: FromPlay): void {
  if (m.t === 'answer') {
    took.value = { ...took.peek(), engine: m.ms };
    waiting.get(m.id)?.resolve(m.value);
    waiting.delete(m.id);
    return;
  }
  if (m.t === 'failed') {
    waiting.get(m.id)?.reject(new Error(m.why));
    waiting.delete(m.id);
    return;
  }
  if (m.t === 'wants') return bring('expedition', m, (back) => line().postMessage(back));
  const now = beginning.peek();
  if (!now || now.seed !== m.seed) return;
  switch (m.t) {
    case 'taking':
      beginning.value = { ...now, taking: m.stage };
      return;
    case 'making':
      beginning.value = { ...now, taking: '', stage: m.stage, frac: m.frac, note: m.note ?? '', ...(m.year === undefined ? {} : { year: m.year }) };
      return;
    case 'count':
      beginning.value = { ...now, count: m.count };
      return;
    case 'laid':
      desk.value = undefined;
      stamp = undefined;
      view.value = m.sight.view;
      cuts.value = m.sight.cuts;
      places.value = m.places;
      game.value = m.game;
      lost.value = m.lost;
      news.value = { no: news.peek().no + 1, after: 'open', list: [] };
      lastWeek.value = { year: 0, week: 0, reports: [] };
      opened = { seed: m.seed, game: m.game.no };
      beginning.value = { ...now, laid: true };
      return;
    case 'broken':
      console.error(m.why);
      beginning.value = { ...now, broken: m.why };
      return;
  }
}

/** Open the game of a world. Nothing happens if it is open already. */
export function openGame(seed: string, no?: number, how: { begin?: true; from?: Saved } = {}): void {
  if (!how.begin && !how.from && opened?.seed === seed && (no === undefined || opened.game === no) && !beginning.peek()?.broken) return;
  opened = { seed, game: no };
  view.value = undefined;
  places.value = undefined;
  beginning.value = { seed, stage: '', frac: 0, note: '', laid: false };
  const open = (more: { from?: Saved } = {}): void => send({ t: 'open', seed, ...(no === undefined ? {} : { game: no }), ...how, ...more });
  if (import.meta.env.DEV && (/[?&](bench|saved)=/.test(location.hash) || sessionStorage.getItem('bench'))) void prepared(open);
  else open();
}

/** `?saved=a3` begins with the game in `out/dev/a3.json`, `?bench=a3` shows it without the engine (see `bench.ts`). */
async function prepared(open: (more?: { from?: Saved }) => void): Promise<void> {
  // The address changes with every step, and a change of the code loads the page anew: the tab remembers what lies on the bench.
  const [, how = 'bench', name = sessionStorage.getItem('bench') ?? ''] = /[?&](bench|saved)=([\w-]+)/.exec(location.hash) ?? [];
  if (how === 'bench') stand = await (await import('./bench.ts')).benchFor(name, hear);
  if (stand) sessionStorage.setItem('bench', name);
  else sessionStorage.removeItem('bench');
  const file = how === 'saved' ? await fetch(`/out/dev/${name}.json`).then((r) => r.json() as Promise<Saved>, () => undefined) : undefined;
  open(file ? { from: file } : {});
}

/**
 * While working on the interface: a game that was played on the command line, by `?from=<name>` in the address. It takes a free
 * place among the games of its world like one from a file, and from then on the address names that place.
 *
 *     npm run cli -- play --seed a --resume whole.json --stops out/dev/a      writes out/dev/a-2-winter.json and so on
 */
export async function openPrepared(seed: string, name: string): Promise<void> {
  const r = import.meta.env.DEV ? await fetch(`/out/dev/${name}.json`).catch(() => undefined) : undefined;
  const saved = r?.ok && !(r.headers.get('content-type') ?? '').includes('html') ? ((await r.json()) as Saved) : undefined;
  if (saved) openGame(seed, undefined, { from: saved });
  else openGame(seed);
}

/** Ask the engine for something. */
export function wish<K extends WishName>(t: K, what: Wishes[K]['with'], transfer: Transferable[] = []): Promise<Wishes[K]['back']> {
  const id = ++count;
  const p = new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
  send({ id, t, ...what } as ToPlay, transfer);
  return p as Promise<Wishes[K]['back']>;
}

/** A night has five runs, and more cannot be made at once. One core is left to whoever goes on reading in the meantime. */
const HANDS = 5;

/** A night of reading, the student's or somebody else's. Others do the work beside the engine, which stays ready for everything else. */
export async function overnight(on: Wishes['night']['with']['on']): Promise<Found> {
  const n = Math.min(HANDS, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  const workers = Array.from({ length: n }, () => new Worker(new URL('../../worker/night.worker.ts', import.meta.url), { type: 'module' }));
  try {
    const hands = workers.map((w) => {
      const { port1, port2 } = new MessageChannel();
      w.postMessage(port1, [port1]);
      return port2;
    });
    const broken = new Promise<never>((_, failed) => {
      for (const w of workers) w.onerror = (e) => failed(new Error(e.message || 'Nothing came of the night'));
    });
    return await Promise.race([wish('night', { on, hands }, hands), broken]);
  } finally {
    for (const w of workers) w.terminate();
  }
}

function take(back: Wishes['do']['back'], after: Action['t'], since: number): Outcome {
  if (back.outcome.ok) {
    if (back.changes) view.value = apply(view.peek(), back.changes);
    if (back.cuts) cuts.value = back.cuts;
    const reports = back.outcome.news.flatMap((n) => (n.t === 'team' ? [n.report] : []));
    const now = view.peek();
    if (reports.length > 0 && now) lastWeek.value = { year: now.year, week: now.week, reports };
    news.value = { no: news.peek().no + 1, after, list: back.outcome.news };
    took.value = { ...took.peek(), page: performance.now() - since };
  }
  return back.outcome;
}

/** Do something. The answer says what came of it, or in a sentence why it cannot be done. */
export async function act(action: Action): Promise<Outcome> {
  const since = performance.now();
  busy.value = true;
  const wonders = setTimeout(() => (late.value = true), WONDERING);
  try {
    return take(await wish('do', { action }), action.t, since);
  } finally {
    clearTimeout(wonders);
    busy.value = false;
    late.value = false;
  }
}

export async function undo(): Promise<Outcome> {
  const since = performance.now();
  return take(await wish('undo', {}), 'week', since);
}

// ---------------------------------------------------------------------------------------------------------------
// The desk, asked for by itself because it is large
// ---------------------------------------------------------------------------------------------------------------

export const desk = signal<DeskView | undefined>(undefined);
let stamp: number | undefined;

/** Bring the desk up to date. The first time after a summer it takes some seconds: the signs are being sorted. */
export async function lookAtDesk(): Promise<DeskView | undefined> {
  const back = await wish('desk', stamp === undefined ? {} : { have: stamp });
  stamp = back.stamp;
  if (back.desk) desk.value = back.desk;
  return desk.peek();
}

export const season = computed(() => view.value?.season);
