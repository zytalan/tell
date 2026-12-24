/**
 * Worlds for commands, kept on disk: making a planet and its history takes a quarter of a minute, reading them back half a
 * second. A copy is only used as long as the code that made it has not changed.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { makeHistory, type History } from '../src/history/index.ts';
import { dehydratePlanet, hydratePlanet, makePlanet, type Planet } from '../src/planet/index.ts';

const ROOT = join(import.meta.dirname, '..');
const CACHE = join(ROOT, 'out', 'cache');

const files = (dir: string): string[] =>
  readdirSync(dir)
    .sort()
    .flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : [p];
    });

/** Fingerprint of everything a stage is made of. */
function fingerprint(folders: readonly string[]): string {
  const h = createHash('sha1');
  for (const folder of folders) for (const f of files(join(ROOT, 'src', folder))) h.update(f).update(readFileSync(f));
  return h.digest('hex').slice(0, 12);
}

/**
 * The result of `make`, from disk if the source folders it depends on are as they were. `label` must name the seed and
 * everything else the result depends on.
 */
export function cached<T>(label: string, folders: readonly string[], make: () => T): T {
  const name = `${label.replace(/[^\w.-]+/g, '_')}-`;
  const file = join(CACHE, `${name}${fingerprint(folders)}.bin`);
  if (existsSync(file)) return deserialize(readFileSync(file)) as T;
  const value = make();
  mkdirSync(CACHE, { recursive: true });
  for (const old of readdirSync(CACHE)) if (old.startsWith(name) && old.endsWith('.bin')) rmSync(join(CACHE, old), { force: true });
  // Written under another name first: several commands may run at once.
  writeFileSync(`${file}.${process.pid}`, serialize(value));
  renameSync(`${file}.${process.pid}`, file);
  return value;
}

/** Planet and history of a seed at full size. */
export function loadHistory(seed: string): { planet: Planet; history: History } {
  const planet = hydratePlanet(cached(`planet-${seed}`, ['kernel', 'planet'], () => dehydratePlanet(makePlanet(seed))));
  const history = cached(`history-${seed}`, ['kernel', 'planet', 'history'], () => makeHistory(planet));
  return { planet, history };
}
