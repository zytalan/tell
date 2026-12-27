/**
 * The expedition's engine, beside the world and not in it: the page asks here, and gets views, never the truth. It takes the world
 * from the store, where the other worker may have put it, or makes it; lays the table; plays the game that was kept; and writes
 * it down again after every action.
 */
import type { Outcome } from '../desk/index.ts';
import { Expedition, makeTable, type Chosen, type Found, type Nightwork, type Saved, type Table } from '../game/index.ts';
import type { ProgressEvent } from '../kernel/progress.ts';
import { STAGES, World } from '../world.ts';
import type { FromHands, ToHands } from './night.worker.ts';
import { pack, unpack } from './pack.ts';
import { Sent } from './play/changes.ts';
import { Games, type Game } from './play/games.ts';
import type { CutView, FromPlay, Sight, ToPlay, Wish } from './play/protocol.ts';
import { cutsOf, placesOf } from './play/sight.ts';
import { standing } from './play/standing.ts';
import { film, ground } from './queries/atlas.ts';
import { Ready, type Brought } from './ready.ts';
import { Store } from './store.ts';

const store = new Store(__BUILD__);
const games = new Games();
const post = (m: FromPlay, transfer: Transferable[] = []): void => self.postMessage(m, { transfer });
const ready = new Ready(post);
const TABLE = `table ${__TABLE__}`;

interface Laid {
  table: Table;
  play: Expedition;
  game: Game;
  sent: Sent;
  cuts: string;
  /** Grows with everything that changes the desk. */
  desk: number;
}

let laid: Laid | undefined;
/** The table of the world that was opened last: another game in it begins at once. */
let table: Table | undefined;
let turn = 0;

/** While working on the interface: files prepared by `npm run cli -- stages`. */
async function prepared(file: string): Promise<unknown> {
  if (!import.meta.env.DEV) return undefined;
  const r = await fetch(`/out/dev/${file}`).catch(() => undefined);
  if (!r?.ok || (r.headers.get('content-type') ?? '').includes('html')) return undefined;
  return unpack(await r.arrayBuffer());
}

const breathe = (): Promise<void> => new Promise((go) => setTimeout(go, 0));

/** The world and the table on it, from wherever they can be had quickest. */
async function lay(seed: string, mine: number): Promise<Table | undefined> {
  if (table?.seed === seed) return table;
  laid = table = undefined;
  const w = new World(seed);
  const files = (await prepared(`${encodeURIComponent(seed)}.world`)) as Record<string, unknown> | undefined;
  const report = (e: ProgressEvent): void => {
    const year = e.stage === 'tongues' ? (e.payload as { year?: number } | undefined)?.year : undefined;
    // Notes of the first stages are about peoples and towns. Those of the table are written for the player.
    post({ t: 'making', seed, stage: e.stage, frac: e.frac, ...(e.note && e.stage === 'table' ? { note: e.note } : {}), ...(year === undefined ? {} : { year }) });
  };
  let ordered = false;
  const order = (from: number): void => {
    if (!ordered) ready.order(seed, [...STAGES, 'table'].slice(from));
    ordered = true;
  };
  for (const [i, stage] of STAGES.entries()) {
    const taking = (): void => post({ t: 'taking', seed, stage });
    let kept = files ? undefined : await store.fetch(seed, stage);
    if (files || kept) taking();
    else {
      order(i);
      kept = await ready.take(seed, stage, taking);
      if (kept) void store.put(seed, stage, kept);
    }
    if (mine !== turn) return undefined;
    if (files) w.take(files[stage]);
    else if (kept) w.take(unpack(kept));
    else {
      report({ stage, frac: 0 });
      w.make(report);
      await store.put(seed, stage, pack(w.dry(stage)).buffer);
    }
    if (stage === 'history') {
      const { dawn, present, spoken, pigment } = film.run(w, {});
      post({ t: 'count', seed, count: { dawn, present, step: (present - dawn) / (spoken.length - 1), spoken, pigment } });
    }
    await breathe();
    if (mine !== turn) return undefined;
  }
  if (!files) await store.touch(seed);
  let kept = await store.fetch(seed, TABLE);
  if (!files && !kept) {
    order(STAGES.length);
    kept = await ready.take(seed, 'table');
    if (kept) void store.put(seed, TABLE, kept);
  }
  let chosen = (kept ? unpack(kept) : await prepared(`${encodeURIComponent(seed)}.table`)) as Chosen | undefined;
  if (mine !== turn) return undefined;
  // Known already: then the table is laid at once, and says so itself.
  if (!chosen) report({ stage: 'table', frac: 0, note: 'Reading what is left' });
  await breathe();
  const t = makeTable(w, chosen ? { chosen } : {}, report);
  if (!chosen) {
    chosen = t.chosen;
    await store.put(seed, TABLE, pack(chosen).buffer);
  }
  return (table = t);
}

async function open(m: Extract<ToPlay, { t: 'open' }>): Promise<void> {
  const { seed } = m;
  const mine = ++turn;
  try {
    const t = await lay(seed, mine);
    if (!t || mine !== turn) return;
    const last = m.begin || m.from ? undefined : (m.game ?? (await games.list(seed))[0]?.no);
    const was = last === undefined ? undefined : await games.fetch(seed, last);
    if (mine !== turn) return;
    const play = new Expedition(t, m.from?.actions ?? was?.saved.actions ?? []);
    const now = Date.now();
    const game: Game = { ...(was?.game ?? { seed, no: m.from || m.begin ? await games.room(seed) : (m.game ?? 1), begun: now }), used: now, stands: standing(play.view), build: __TABLE__ };
    laid = { table: t, play, game, sent: new Sent(), cuts: '', desk: 1 };
    await games.put(game, play.save());
    const sight: Sight = { view: play.view, cuts: cutsOf(t, play.view) };
    laid.sent.changes(sight.view);
    laid.cuts = JSON.stringify(sight.cuts);
    post({ t: 'laid', seed, game, sight, places: placesOf(t), lost: play.lost });
    rest();
  } catch (e) {
    post({ t: 'broken', seed, why: e instanceof Error ? (e.stack ?? e.message) : String(e) });
  }
}

/** Everything after an action: what the page has to know, and the game written down. */
function after(l: Laid, outcome: ReturnType<Expedition['do']>): { outcome: typeof outcome; changes?: ReturnType<Sent['changes']>; cuts?: CutView[] } {
  if (!outcome.ok) return { outcome };
  l.desk++;
  const { view } = l.play;
  l.game = { ...l.game, used: Date.now(), stands: standing(view) };
  void games.put(l.game, l.play.save());
  const cuts = cutsOf(l.table, view);
  const now = JSON.stringify(cuts);
  const fresh = now !== l.cuts;
  l.cuts = now;
  return { outcome, changes: l.sent.changes(view), ...(fresh ? { cuts } : {}) };
}

/** Hands out the runs of a night, to each a new one when the last is done. In what order they come back makes no difference. */
async function overnight({ board, runs, morning }: Nightwork, hands: readonly MessagePort[]): Promise<Found> {
  const outcomes: Outcome[] = [], left = runs.map((_, i) => i);
  if (board)
    await Promise.all(
      hands.slice(0, runs.length).map(
        (line) =>
          new Promise<void>((done, failed) => {
            let at: number | undefined;
            const next = (): void => {
              at = left.shift();
              if (at === undefined) done();
              else line.postMessage({ run: runs[at]! } satisfies ToHands);
            };
            line.onmessage = ({ data }: MessageEvent<FromHands>) => {
              if ('why' in data) return failed(new Error(data.why));
              outcomes[at!] = data;
              next();
            };
            line.postMessage({ board } satisfies ToHands);
            next();
          }),
      ),
    );
  return morning(outcomes);
}

function answer(l: Laid, m: Wish): [value: unknown, transfer?: Transferable[]] {
  switch (m.t) {
    case 'do':
      return [after(l, l.play.do(m.action))];
    case 'undo':
      return [after(l, l.play.undo())];
    case 'desk':
      return [m.have === l.desk ? { stamp: l.desk } : { stamp: l.desk, desk: l.play.desk }];
    case 'photograph':
      return [l.play.photograph(m.piece)];
    case 'night':
      return [
        overnight(l.play.night(m.on), m.hands).then((found) => {
          if (laid !== l) throw new Error('Another game was opened');
          return found;
        }),
      ];
    case 'save':
      return [l.play.save() satisfies Saved];
    case 'reveal':
      return [l.play.reveal()];
    case 'ground': {
      const g = ground.run(l.table.world, {});
      // The names and sizes of seas and mountains are what people made of them: here the land is bare.
      const bare = { ...g, landmarks: [] };
      return [bare, ground.give?.(bare) ?? []];
    }
  }
}

let quiet: ReturnType<typeof setTimeout> | undefined;
/**
 * While nobody asks, the pieces that were found are drawn one by one, so that the desk is ready when the player comes to it.
 * One piece takes a moment in which nothing else can be answered: so only after some quiet.
 */
function rest(wait = 900): void {
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    if (laid?.play.prepare()) rest(140);
  }, wait);
}

self.onmessage = async ({ data: m }: MessageEvent<ToPlay | Brought>) => {
  if (m.t === 'open') {
    clearTimeout(quiet);
    void open(m);
    return;
  }
  if (m.t === 'brought') {
    ready.hear(m);
    return;
  }
  const start = performance.now();
  if (!laid) {
    post({ t: 'failed', id: m.id, why: 'No game is open' });
    return;
  }
  try {
    const [soon, transfer] = answer(laid, m), value = await soon;
    post({ t: 'answer', id: m.id, value, ms: performance.now() - start }, transfer);
  } catch (e) {
    post({ t: 'failed', id: m.id, why: e instanceof Error ? (e.stack ?? e.message) : String(e) });
  }
  rest();
};
