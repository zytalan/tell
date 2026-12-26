/**
 * The page's end of the line to the workers: opens worlds, asks questions, remembers answers.
 *
 * There are two. The first makes the world and answers for the map, the history and the languages, which takes a moment.
 * What concerns writing can take seconds (three thousand texts of one town, the wear of a script through a thousand
 * years), and nobody should have to wait behind it: a second worker with the same world answers for that.
 */
import { signal } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';
import type { ProgressEvent } from '../kernel/progress.ts';
import type { FromWorker, Role, ToWorker } from '../worker/protocol.ts';
import type { Answer, Args, QueryName } from '../worker/queries/index.ts';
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

const REMEMBERED = 240;
const answers = new Map<string, Promise<unknown>>();
const settled = new Map<string, unknown>();
const open_ = new Map<number, { resolve(x: unknown): void; reject(e: Error): void; ask: Extract<ToWorker, { t: 'ask' }> }>();
const workers: Partial<Record<Role, Worker>> = {};
/** The world the second worker has, and whether it has given up. */
let second: { seed?: string; broken: boolean } = { broken: false };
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

/** Questions about writing and about texts. */
const WRITING = new Set<QueryName>(['signs', 'papers', 'standsIn', 'thing', 'grammar', 'dictionary', 'find', 'voices', 'relics']);
const about = (query: string, args: unknown): Role => {
  const kind = query === 'sheet' ? (args as Args<'sheet'>).kind : undefined;
  return !second.broken && (WRITING.has(query as QueryName) || kind === 'script' || kind === 'sign' || kind === 'document') ? 'second' : 'first';
};

/** Let the second worker take up the world, once the first has all of it. */
function follow(): void {
  const now = opening.peek();
  if (!now || !ready() || second.broken || second.seed === now.seed) return;
  second.seed = now.seed;
  send({ t: 'open', seed: now.seed, role: 'second' }, 'second');
}

/** Without the second worker everything still works, only that one waits longer: the first is asked instead. */
function forgo(why: string): void {
  console.warn(`The second worker stopped: ${why}`);
  second.broken = true;
  for (const o of open_.values()) if (WRITING.has(o.ask.query as QueryName) || o.ask.query === 'sheet') send(o.ask);
}

/** The second worker. Its stages are nobody's concern. */
function overhear(m: FromWorker): void {
  if (m.t === 'answer' || m.t === 'failed') hear(m);
  else if (m.t === 'lacks') send({ t: 'lend', seed: m.seed, stage: m.stage });
  else if (m.t === 'broken') forgo(m.why);
}

function hear(m: FromWorker): void {
  const now = opening.peek();
  switch (m.t) {
    case 'answer':
      open_.get(m.id)?.resolve(m.value);
      open_.delete(m.id);
      return;
    case 'failed':
      open_.get(m.id)?.reject(new Error(m.why));
      open_.delete(m.id);
      return;
    case 'progress':
      if (now?.seed === m.seed) opening.value = { ...now, event: m.event, fresh: true };
      return;
    case 'stage':
      if (now?.seed !== m.seed) return;
      opening.value = { ...now, known: [...now.known, m.stage], fresh: now.fresh || m.fresh };
      // Not in the same moment: the first pictures of the globe go first.
      if (ready()) setTimeout(follow, 1200);
      return;
    case 'lent':
      line('second').postMessage(m, [m.bytes]);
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
export function ask<Q extends QueryName>(query: Q, args: Args<Q>): Promise<Answer<Q>> {
  const seed = opening.peek()?.seed;
  if (seed === undefined) return Promise.reject(new Error('No world is open'));
  const key = `${query} ${JSON.stringify(args)}`;
  let p = answers.get(key);
  if (p) {
    // Move to the end: the oldest go first.
    answers.delete(key);
    answers.set(key, p);
    return p as Promise<Answer<Q>>;
  }
  p = put(seed, query, args);
  answers.set(key, p);
  p.then(
    (x) => {
      if (answers.get(key) === p) settled.set(key, x);
    },
    () => answers.delete(key),
  );
  if (answers.size > REMEMBERED) {
    const oldest = answers.keys().next().value!;
    answers.delete(oldest);
    settled.delete(oldest);
  }
  return p as Promise<Answer<Q>>;
}

function put<Q extends QueryName>(seed: string, query: Q, args: Args<Q>): Promise<Answer<Q>> {
  const id = ++count;
  const question = { t: 'ask', id, seed, query, args } as const;
  const p = new Promise<Answer<Q>>((resolve, reject) => open_.set(id, { resolve: resolve as (x: unknown) => void, reject, ask: question }));
  const role = about(query, args);
  if (role === 'second') follow();
  send(question, role);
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
}

/** `ask` for components. While a new answer is on its way the old one stays, so that nothing flickers. */
export function useAsk<Q extends QueryName>(query: Q, args: Args<Q> | undefined): Asked<Answer<Q>> {
  const key = args === undefined ? '' : `${opening.value?.seed} ${query} ${JSON.stringify(args)}`;
  const [state, set] = useState<{ key: string; value?: Answer<Q>; error?: Error }>({ key: '' });
  // Before the next picture, not after it: on a slow card a picture takes longer than the answer.
  useLayoutEffect(() => {
    if (args === undefined) return undefined;
    let here = true;
    ask(query, args).then(
      (value) => here && set({ key, value }),
      (error: Error) => here && set({ key, error }),
    );
    return () => {
      here = false;
    };
  }, [key]);
  if (state.key === key) return { ...state, late: false };
  const now = args === undefined ? undefined : known(query, args);
  if (now !== undefined) return { value: now, late: false };
  return { ...(state.value !== undefined ? { value: state.value } : {}), late: true };
}
