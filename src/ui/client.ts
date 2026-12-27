/**
 * The page's end of the line to the workers: opens worlds, asks questions, remembers answers.
 *
 * There are two. The first makes the world and answers for the map, the history and the languages, which takes a moment.
 * What concerns writing can take seconds (three thousand texts of one town, the wear of a script through a thousand
 * years), and nobody should have to wait behind it: a second worker with the same world answers for that, as soon as it
 * has taken up the world. What takes longer than a moment is answered piece by piece (`steps` in queries/query.ts).
 */
import { signal } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';
import type { ProgressEvent } from '../kernel/progress.ts';
import type { FromWorker, Role, ToWorker } from '../worker/protocol.ts';
import type { Answer, Args, QueryName } from '../worker/queries/index.ts';
import { bring } from './ready.ts';
import { STAGE_ORDER, type Stage } from './stages.ts';

export interface Opening {
  seed: string;
  /** Stages that are known. */
  known: readonly Stage[];
  /** The last thing heard from the stage that is being made. */
  event?: ProgressEvent;
  /** True once a stage had to be made; a world from the store comes without a prologue. */
  fresh: boolean;
  broken?: string;
}

/** The world that is open, or being made. */
export const opening = signal<Opening | undefined>(undefined);

export const knows = (stage: Stage): boolean => opening.value?.known.includes(stage) ?? false;
export const ready = (): boolean => (opening.value?.known.length ?? 0) === STAGE_ORDER.length;

/** What has been heard of an answer that takes its time, and what is being done for the rest. */
interface SoFar {
  value: unknown;
  doing: string;
}

/** A question that was asked, and whoever wants to hear of it before it is answered in full. */
interface Question {
  answer: Promise<unknown>;
  soFar?: SoFar;
  ears: Set<(x: SoFar) => void>;
}

const REMEMBERED = 240;
const answers = new Map<string, Question>();
const settled = new Map<string, unknown>();
const open_ = new Map<number, { resolve(x: unknown): void; reject(e: Error): void; hear(x: SoFar): void; ask: Extract<ToWorker, { t: 'ask' }> }>();
const workers: Partial<Record<Role, Worker>> = {};
/** The world the second worker has or is taking up, whether it has all of it, and whether it has given up. */
let second: { seed?: string; ready: boolean; broken: boolean } = { ready: false, broken: false };
let count = 0;

function line(role: Role): Worker {
  let w = workers[role];
  if (w) return w;
  w = workers[role] = new Worker(new URL('../worker/world.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<FromWorker>) => (role === 'first' ? hear(e.data) : overhear(e.data));
  w.onerror = (e) => {
    if (role === 'second') return forgo(e.message);
    const now = opening.peek();
    if (now) opening.value = { ...now, broken: e.message || 'The worker stopped' };
  };
  return w;
}

const send = (m: ToWorker, role: Role = 'first'): void => line(role).postMessage(m);

/** Questions for which texts have to be read: they wait until the second worker has unpacked. */
const READING = new Set<QueryName>(['papers', 'standsIn', 'thing', 'object', 'wording', 'grammar', 'dictionary', 'find', 'voices', 'relics']);
/** Those about writing go to it as well, but straight after the opening the first answers them sooner. */
const about = (query: QueryName, args: unknown): Role => {
  if (second.broken) return 'first';
  if (READING.has(query)) return 'second';
  const kind = query === 'sheet' ? (args as Args<'sheet'>).kind : undefined;
  const writing = query === 'signs' || query === 'strokes' || kind === 'script' || kind === 'sign' || kind === 'document';
  return writing && second.ready && second.seed === opening.peek()?.seed ? 'second' : 'first';
};

/** Let the second worker take up the world, once the first has all of it. */
function follow(): void {
  const now = opening.peek();
  if (!now || !ready() || second.broken || second.seed === now.seed) return;
  second.seed = now.seed;
  second.ready = false;
  send({ t: 'open', seed: now.seed, role: 'second' }, 'second');
}

/** Not in the same moment: the first pictures, and the names on them, go first. Whoever asks for a text meanwhile does not wait for this. */
function followSoon(seed: string, times = 6): void {
  setTimeout(() => {
    if (opening.peek()?.seed !== seed) return;
    if (open_.size > 0 && times > 1) followSoon(seed, times - 1);
    else follow();
  }, 1200);
}

/** Without the second worker everything still works, only that one waits longer: the first is asked instead. */
function forgo(why: string): void {
  console.warn(`The second worker stopped: ${why}`);
  second.broken = true;
  for (const [id, o] of open_) if (lent.has(id)) send(o.ask);
  lent.clear();
}

/** Questions that the second worker was given. */
const lent = new Set<number>();

/** The second worker. Its stages are nobody's concern. */
function overhear(m: FromWorker): void {
  if (m.t === 'answer' || m.t === 'failed' || m.t === 'sofar') hear(m);
  else if (m.t === 'stage') second.ready ||= m.seed === second.seed && m.stage === STAGE_ORDER.at(-1);
  else if (m.t === 'lacks') send({ t: 'lend', seed: m.seed, stage: m.stage });
  else if (m.t === 'broken') forgo(m.why);
}

const over = (id: number): void => {
  open_.delete(id);
  lent.delete(id);
};

function hear(m: FromWorker): void {
  const now = opening.peek();
  switch (m.t) {
    case 'answer':
      open_.get(m.id)?.resolve(m.value);
      over(m.id);
      return;
    case 'failed':
      open_.get(m.id)?.reject(new Error(m.why));
      over(m.id);
      return;
    case 'sofar':
      open_.get(m.id)?.hear({ value: m.value, doing: m.doing });
      return;
    case 'progress':
      if (now?.seed === m.seed) opening.value = { ...now, event: m.event, fresh: true };
      return;
    case 'stage':
      if (now?.seed !== m.seed) return;
      opening.value = { ...now, known: [...now.known, m.stage], fresh: now.fresh || m.fresh };
      if (ready()) followSoon(m.seed);
      return;
    case 'lent':
      line('second').postMessage(m, [m.bytes]);
      return;
    case 'wants':
      bring('world', m, send);
      return;
    case 'broken':
      if (now?.seed === m.seed) opening.value = { ...now, broken: m.why };
      console.error(m.why);
      return;
  }
}

/** Open a world, or make it. Nothing happens if it is open already. */
export function openWorld(seed: string): void {
  if (opening.peek()?.seed === seed) return;
  answers.clear();
  settled.clear();
  opening.value = { seed, known: [], fresh: false };
  send({ t: 'open', seed, role: 'first' });
}

/** Ask about the open world. The answer comes as soon as the stage it needs is known; the same question is sent once. */
export const ask = <Q extends QueryName>(query: Q, args: Args<Q>): Promise<Answer<Q>> => question(query, args).answer as Promise<Answer<Q>>;

function question<Q extends QueryName>(query: Q, args: Args<Q>): Question {
  const seed = opening.peek()?.seed;
  if (seed === undefined) return { answer: Promise.reject(new Error('No world is open')), ears: new Set() };
  const key = `${query} ${JSON.stringify(args)}`;
  const old = answers.get(key);
  if (old) {
    // Move to the end: the oldest go first.
    answers.delete(key);
    answers.set(key, old);
    return old;
  }
  const ears: Question['ears'] = new Set();
  const q: Question = {
    ears,
    answer: put(seed, query, args, (x) => {
      q.soFar = x;
      ears.forEach((ear) => ear(x));
    }),
  };
  answers.set(key, q);
  q.answer.then(
    (x) => {
      if (answers.get(key) === q) settled.set(key, x);
    },
    () => answers.delete(key),
  );
  if (answers.size > REMEMBERED) {
    const oldest = answers.keys().next().value!;
    answers.delete(oldest);
    settled.delete(oldest);
  }
  return q;
}

function put<Q extends QueryName>(seed: string, query: Q, args: Args<Q>, hear: (x: SoFar) => void = () => {}): Promise<Answer<Q>> {
  const id = ++count;
  const ask = { t: 'ask', id, seed, query, args } as const;
  const p = new Promise<Answer<Q>>((resolve, reject) => open_.set(id, { resolve: resolve as (x: unknown) => void, reject, hear, ask }));
  const role = about(query, args);
  if (role === 'second') {
    lent.add(id);
    follow();
  }
  send(ask, role);
  return p;
}

/** The same without remembering the answer: for a question that is answered better every time. */
export function askAnew<Q extends QueryName>(query: Q, args: Args<Q>): Promise<Answer<Q>> {
  const seed = opening.peek()?.seed;
  return seed === undefined ? Promise.reject(new Error('No world is open')) : put(seed, query, args);
}

/** What is known already, without waiting. */
export const known = <Q extends QueryName>(query: Q, args: Args<Q>): Answer<Q> | undefined => settled.get(`${query} ${JSON.stringify(args)}`) as Answer<Q> | undefined;

export interface Asked<T> {
  value?: T;
  error?: Error;
  /** The value belongs to an earlier question; the new answer is on its way. */
  late: boolean;
  /** The value is not all of it yet: what is being done for the rest. */
  doing?: string;
}

/** `ask` for components. While a new answer is on its way the old one stays, so that nothing flickers. */
export function useAsk<Q extends QueryName>(query: Q, args: Args<Q> | undefined): Asked<Answer<Q>> {
  const key = args === undefined ? '' : `${opening.value?.seed} ${query} ${JSON.stringify(args)}`;
  const [state, set] = useState<{ key: string; value?: Answer<Q>; error?: Error; doing?: string }>({ key: '' });
  // Before the next picture, not after it: on a slow card a picture takes longer than the answer.
  useLayoutEffect(() => {
    if (args === undefined) return undefined;
    const q = question(query, args);
    const ear = (x: SoFar): void => set({ key, value: x.value as Answer<Q>, doing: x.doing });
    let here = true;
    if (q.soFar && known(query, args) === undefined) ear(q.soFar);
    q.ears.add(ear);
    q.answer.then(
      (value) => here && set({ key, value: value as Answer<Q> }),
      (error: Error) => here && set({ key, error }),
    );
    return () => {
      here = false;
      q.ears.delete(ear);
    };
  }, [key]);
  if (state.key === key) return { ...state, late: false };
  const now = args === undefined ? undefined : known(query, args);
  if (now !== undefined) return { value: now, late: false };
  return { ...(state.value !== undefined ? { value: state.value } : {}), late: true };
}
