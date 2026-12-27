/**
 * The world lives here, off the main thread. It is made stage by stage, or taken from the store, and answers questions as
 * soon as the stage they are about is known.
 */
import type { ProgressEvent } from '../kernel/progress.ts';
import { STAGES, World, type Stage } from '../world.ts';
import { pack, unpack } from './pack.ts';
import type { FromWorker, Role, ToWorker } from './protocol.ts';
import { Ready } from './ready.ts';
import { QUERIES, type AnyQuery } from './queries/index.ts';
import type { SoFar, Steps } from './queries/query.ts';
import { Store } from './store.ts';

const store = new Store(__BUILD__);
const post = (m: FromWorker, transfer: Transferable[] = []): void => self.postMessage(m, { transfer });

const ready = new Ready(post);

let world: World | undefined;
let turn = 0;
let waiting: Extract<ToWorker, { t: 'ask' }>[] = [];

/** While working on the interface: stages prepared by `npm run cli -- stages`, so that a reload takes seconds. */
async function prepared(seed: string): Promise<Record<string, unknown> | undefined> {
  if (!import.meta.env.DEV) return undefined;
  const r = await fetch(`/out/dev/${encodeURIComponent(seed)}.world`).catch(() => undefined);
  if (!r?.ok || (r.headers.get('content-type') ?? '').includes('html')) return undefined;
  return unpack(await r.arrayBuffer()) as Record<string, unknown>;
}

/** Let messages in that came while a stage was being made. */
const breathe = (): Promise<void> => new Promise((go) => setTimeout(go, 0));

/** Stages asked for from the first worker, where there is no store in which both could look. */
const lent = new Map<string, (bytes: ArrayBuffer) => void>();
const borrow = (seed: string, stage: Stage): Promise<ArrayBuffer> =>
  new Promise((take) => {
    lent.set(`${seed}/${stage}`, take);
    post({ t: 'lacks', seed, stage });
  });

async function open(seed: string, role: Role): Promise<void> {
  const mine = ++turn;
  const w = new World(seed);
  world = w;
  waiting = waiting.filter((q) => q.seed === seed);
  long = [];
  try {
    const files = await prepared(seed);
    let ordered = false;
    for (const stage of STAGES) {
      let kept = files ? undefined : ((await store.fetch(seed, stage)) ?? (role === 'second' ? await borrow(seed, stage) : undefined));
      if (mine !== turn) return;
      if (!files && !kept) {
        if (!ordered) ready.order(seed, STAGES.slice(STAGES.indexOf(stage)));
        ordered = true;
        kept = await ready.take(seed, stage);
        if (mine !== turn) return;
        if (kept) void store.put(seed, stage, kept);
      }
      if (files) w.take(files[stage]);
      else if (kept) w.take(unpack(kept));
      else {
        const report = (event: ProgressEvent): void => post({ t: 'progress', seed, event });
        report({ stage, frac: 0 });
        w.make(report);
        await store.put(seed, stage, pack(w.dry(stage)).buffer);
      }
      post({ t: 'stage', seed, stage, fresh: !files && !kept });
      await breathe();
      if (mine !== turn) return;
      serve();
    }
    if (!files && role === 'first') await store.touch(seed);
  } catch (e) {
    post({ t: 'broken', seed, why: why(e) });
  }
}

const why = (e: unknown): string => (e instanceof Error ? (e.stack ?? e.message) : String(e));

/** Answer every question whose stage is known. What takes long is begun, and goes on between the others. */
function serve(): void {
  const later: typeof waiting = [];
  for (const q of waiting) {
    const query = QUERIES[q.query as keyof typeof QUERIES] as AnyQuery | undefined;
    if (!query) post({ t: 'failed', id: q.id, why: `Nobody here knows about ${q.query}` });
    else if (!world || world.seed !== q.seed || !world.knows(typeof query.needs === 'function' ? query.needs(q.args) : query.needs)) later.push(q);
    else if (query.steps) begin({ id: q.id, steps: query.steps(world, q.args), ...(q.query === 'names' ? { then: rehearse.bind(undefined, world, (q.args as { year: number }).year) } : {}) });
    else
      try {
        const value = query.run(world, q.args);
        post({ t: 'answer', id: q.id, value }, query.give?.(value) ?? []);
      } catch (e) {
        post({ t: 'failed', id: q.id, why: why(e) });
      }
  }
  waiting = later;
}

/** An answer in steps that somebody waits for; without a number nobody does. */
interface Long {
  id?: number;
  steps: Steps<unknown>;
  then?: () => void;
}

/** So many milliseconds of steps at once, before whoever has asked something meanwhile is heard. */
const TURN = 24;

/** What is being worked at, the last to be asked for on top: that is what somebody is looking at. */
let long: Long[] = [];
let working = false;

function begin(job: Long): void {
  if (job.id === undefined) long.unshift(job);
  else long.push(job);
  if (!working) setTimeout(work, 0);
  working = true;
}

function work(): void {
  const job = long.at(-1);
  working = job !== undefined;
  if (!job) return;
  const since = performance.now();
  let last: SoFar<unknown> | undefined;
  const over = (m: FromWorker): void => {
    long.splice(long.indexOf(job), 1);
    if (job.id !== undefined) post(m);
    job.then?.();
  };
  try {
    do {
      const { done, value } = job.steps.next();
      if (done) {
        over({ t: 'answer', id: job.id ?? -1, value });
        last = undefined;
        break;
      }
      last = value ?? last;
    } while (performance.now() - since < TURN);
    if (last && job.id !== undefined) post({ t: 'sofar', id: job.id, ...last });
  } catch (e) {
    over({ t: 'failed', id: job.id ?? -1, why: why(e) });
  }
  setTimeout(work, 0);
}

let rest: ReturnType<typeof setTimeout> | undefined;
let rehearsed: { world?: World; centuries: Set<number> } = { centuries: new Set() };

/**
 * The names of a century take a tenth of a second the first time and a hundredth afterwards. While nobody asks, those of
 * the centuries around the one on the map are made: the hand will move there next.
 */
function rehearse(w: World, year: number): void {
  if (rehearsed.world !== w) rehearsed = { world: w, centuries: new Set() };
  const { centuries } = rehearsed;
  centuries.add(year);
  clearTimeout(rest);
  const next = [100, -100, 200, -200, 300, -300].map((d) => year + d).find((y) => !centuries.has(y) && y >= 0 && y < w.history.options.endYear);
  if (next === undefined) return;
  rest = setTimeout(() => {
    if (world !== w || !w.knows('tongues')) return;
    centuries.add(next);
    begin({ steps: QUERIES.names.steps!(w, { year: next }), then: () => rehearse(w, year) });
  }, 120);
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.t) {
    case 'open':
      void open(m.seed, m.role);
      return;
    case 'lend':
      if (world?.seed === m.seed && world.knows(m.stage)) {
        const bytes = pack(world.dry(m.stage)).buffer as ArrayBuffer;
        post({ t: 'lent', seed: m.seed, stage: m.stage, bytes }, [bytes]);
      }
      return;
    case 'lent':
      lent.get(`${m.seed}/${m.stage}`)?.(m.bytes);
      lent.delete(`${m.seed}/${m.stage}`);
      return;
    case 'brought':
      ready.hear(m);
      return;
    case 'ask':
      waiting.push(m);
      serve();
  }
};
