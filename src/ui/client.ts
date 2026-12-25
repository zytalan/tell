/** The page's end of the line to the worker: opens worlds, asks questions, remembers answers. */
import { signal } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';
import type { ProgressEvent } from '../kernel/progress.ts';
import type { FromWorker, ToWorker } from '../worker/protocol.ts';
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
const open_ = new Map<number, { resolve(x: unknown): void; reject(e: Error): void }>();
let worker: Worker | undefined;
let count = 0;

function line(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../worker/world.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<FromWorker>) => hear(e.data);
  worker.onerror = (e) => {
    const now = opening.peek();
    if (now) opening.value = { ...now, broken: e.message || 'The worker stopped' };
  };
  return worker;
}

const send = (m: ToWorker): void => line().postMessage(m);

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
      if (now?.seed === m.seed) opening.value = { ...now, known: [...now.known, m.stage], fresh: now.fresh || m.fresh };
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
  send({ t: 'open', seed });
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
  const id = ++count;
  p = new Promise((resolve, reject) => open_.set(id, { resolve, reject }));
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
  send({ t: 'ask', id, seed, query, args });
  return p as Promise<Answer<Q>>;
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
