/**
 * Games that were begun, in a database of the browser that has nothing to do with the worlds: a world can be made again, a game
 * cannot. Used by the engine, which writes after every action, and by the title page, which lists them.
 */
import type { Saved } from '../../game/types.ts';

/** Games kept for one world. */
export const PLACES = 3;
const NAME = 'tell-games';

export interface Game {
  seed: string;
  /** 1, 2 or 3. */
  no: number;
  begun: number;
  used: number;
  /** "Third summer, week 4 of 12" */
  stands: string;
  /** Fingerprint of the code that made the world it is played in. */
  build: string;
}

type Entry = Game & { key: string; saved: Saved };

const keyOf = (seed: string, no: number): string => `${seed}/${no}`;

const wish = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('The database did not answer'));
  });

export class Games {
  private readonly db: Promise<IDBDatabase | undefined>;
  /** Where there is no database, games live as long as the page. */
  private readonly held = new Map<string, Entry>();

  constructor() {
    this.db = this.connect().catch(() => undefined);
  }

  private async connect(): Promise<IDBDatabase | undefined> {
    if (typeof indexedDB === 'undefined') return undefined;
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'key' });
    return wish(r);
  }

  /** The one played last comes first. */
  async list(seed?: string): Promise<Game[]> {
    const db = await this.db;
    const all = db ? await wish(db.transaction('games').objectStore('games').getAll() as IDBRequest<Entry[]>).catch(() => []) : [...this.held.values()];
    return all
      .filter((g) => seed === undefined || g.seed === seed)
      .sort((a, b) => b.used - a.used)
      .map(({ saved: _, key: __, ...g }) => g);
  }

  async fetch(seed: string, no: number): Promise<{ game: Game; saved: Saved } | undefined> {
    const db = await this.db;
    const e = db ? await wish(db.transaction('games').objectStore('games').get(keyOf(seed, no)) as IDBRequest<Entry | undefined>).catch(() => undefined) : this.held.get(keyOf(seed, no));
    if (!e) return undefined;
    const { saved, key: _, ...game } = e;
    return { game, saved };
  }

  async put(game: Game, saved: Saved): Promise<void> {
    const entry: Entry = { ...game, key: keyOf(game.seed, game.no), saved };
    const db = await this.db;
    if (!db) {
      this.held.set(entry.key, entry);
      return;
    }
    const t = db.transaction('games', 'readwrite');
    t.objectStore('games').put(entry);
    await new Promise<void>((resolve) => {
      t.oncomplete = () => resolve();
      // A full disk: the game goes on, and is tried again after the next action.
      t.onerror = t.onabort = () => resolve();
    });
  }

  async drop(seed: string, no: number): Promise<void> {
    const db = await this.db;
    this.held.delete(keyOf(seed, no));
    if (db) await wish(db.transaction('games', 'readwrite').objectStore('games').delete(keyOf(seed, no))).catch(() => undefined);
  }

  /** The first free place for a game of this world, or, when all are taken, the one that was not touched for the longest time. */
  async room(seed: string): Promise<number> {
    const taken = await this.list(seed);
    for (let no = 1; no <= PLACES; no++) if (!taken.some((g) => g.no === no)) return no;
    return taken.at(-1)!.no;
  }
}
