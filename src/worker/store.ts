/**
 * Worlds that were made before, in the browser's own database. A world is only good for the code that made it, so its key
 * holds the fingerprint of the build. Without a database (private windows, a full disk) everything works, only slower.
 */
const NAME = 'tell';
/** Worlds kept; each takes some 45 MB. */
const KEEP = 3;

interface Entry {
  key: string;
  seed: string;
  build: string;
  used: number;
}

const wish = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('The database did not answer'));
  });

const done = (t: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error ?? new Error('The database did not take it'));
  });

export class Store {
  private readonly db: Promise<IDBDatabase | undefined>;
  private readonly build: string;

  constructor(build: string) {
    this.build = build;
    // Some browsers neither open the database nor say that they will not.
    this.db = Promise.race([this.connect().catch(() => undefined), new Promise<undefined>((go) => setTimeout(go, 4000, undefined))]);
  }

  private async connect(): Promise<IDBDatabase> {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('worlds', { keyPath: 'key' });
      r.result.createObjectStore('stages');
    };
    return wish(r);
  }

  private key(seed: string): string {
    return `${this.build}/${seed}`;
  }

  private entry(seed: string): Entry {
    return { key: this.key(seed), seed, build: this.build, used: Date.now() };
  }

  /** A stage put away earlier, or undefined. Besides those of a world there is the table of its expedition. */
  async fetch(seed: string, stage: string): Promise<ArrayBuffer | undefined> {
    const db = await this.db;
    if (!db) return undefined;
    try {
      return await wish(db.transaction('stages').objectStore('stages').get(`${this.key(seed)}/${stage}`) as IDBRequest<ArrayBuffer | undefined>);
    } catch {
      return undefined;
    }
  }

  /** The world is remembered with the first of its stages: if the page is closed before it is whole, the rest can still be let go of. */
  async put(seed: string, stage: string, bytes: ArrayBuffer): Promise<void> {
    const db = await this.db;
    if (!db) return;
    try {
      const t = db.transaction(['worlds', 'stages'], 'readwrite');
      t.objectStore('worlds').put(this.entry(seed));
      t.objectStore('stages').put(bytes, `${this.key(seed)}/${stage}`);
      await done(t);
    } catch {
      // A full disk: it is made again next time.
    }
  }

  /** Remember that a world was opened, and let go of the ones that were not for the longest time. */
  async touch(seed: string): Promise<void> {
    const db = await this.db;
    if (!db) return;
    try {
      const t = db.transaction(['worlds', 'stages'], 'readwrite');
      const worlds = t.objectStore('worlds');
      const stages = t.objectStore('stages');
      worlds.put(this.entry(seed));
      const all = (await wish(worlds.getAll() as IDBRequest<Entry[]>)).sort((a, b) => b.used - a.used);
      const stay = new Set(all.filter((e) => e.build === this.build).slice(0, KEEP).map((e) => e.key));
      for (const e of all)
        if (!stay.has(e.key)) {
          worlds.delete(e.key);
          stages.delete(IDBKeyRange.bound(`${e.key}/`, `${e.key}/\uffff`));
        }
      // Of other builds nothing is of use, not even what nobody remembers.
      stages.delete(IDBKeyRange.upperBound(`${this.build}/`));
      stages.delete(IDBKeyRange.lowerBound(`${this.build}/\uffff`));
      await done(t);
    } catch {
      // A world that is not remembered is made again next time.
    }
  }
}
