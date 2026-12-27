/** What a build is known by, and the worlds that are made beforehand to travel with it. For vite.config.ts and the command `ready`. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

/** Fingerprint of everything a world is made by, and of whatever else is named. Stored worlds of another build are not used. */
export function build(...more: string[]): string {
  const h = createHash('sha1');
  const add = (dir: string): void => {
    for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)))
      if (f.isDirectory()) add(join(dir, f.name));
      else h.update(f.name).update(readFileSync(join(dir, f.name)));
  };
  for (const stage of ['kernel', 'planet', 'history', 'tongue', 'script', ...more]) add(join(ROOT, 'src', stage));
  return h.digest('hex').slice(0, 12);
}

/** The same for the table of an expedition: it depends on what is written and what is left of it, too. */
export const buildOfTable = (): string => build('text', 'ruin');

/** The stages of a world and the table laid on it, in the order in which a page needs them. */
export const TRAVELLING = ['planet', 'history', 'tongues', 'scripts', 'table'] as const;
export type Travelling = (typeof TRAVELLING)[number];

export const READY = join(ROOT, 'out', 'ready');

/** Stages are only good for the code that made them, and a crate for the code that packed it. */
function fingerprints(): Record<Travelling, string> {
  const h = createHash('sha1');
  for (const f of ['pack.ts', 'crate.ts']) h.update(readFileSync(join(ROOT, 'src', 'worker', f)));
  const form = h.digest('hex').slice(0, 4);
  const [world, table] = [`${build()}${form}`, `${buildOfTable()}${form}`];
  return { planet: world, history: world, tongues: world, scripts: world, table };
}

/** A word as part of the name of a file. */
export const named = (seed: string): string => [...seed].map((c) => (/\w/.test(c) ? c : `~${c.codePointAt(0)!.toString(16)}`)).join('');

export interface Crated {
  seed: string;
  stage: Travelling;
  /** The name of the file, which holds the fingerprint. */
  name: string;
}

/** The files a world travels in, as this code would make them. */
export function cratesOf(seed: string): Crated[] {
  const prints = fingerprints();
  return TRAVELLING.map((stage) => ({ seed, stage, name: `${named(seed)}-${stage}-${prints[stage]}.crate` }));
}

/** The crates of these worlds, or an error that says in a sentence what is wrong with them. */
export function readyWorlds(seeds: readonly string[], dir = READY): (Crated & { bytes: Buffer })[] {
  return seeds.flatMap((seed) =>
    cratesOf(seed).map((c) => {
      const file = join(dir, c.name);
      const again = `Make it with: npm run cli -- ready --seeds ${seeds.join(',')}`;
      if (existsSync(file)) return { ...c, bytes: readFileSync(file) };
      const other = existsSync(dir) && readdirSync(dir).some((f) => f.startsWith(`${named(seed)}-${c.stage}-`));
      throw new Error(other ? `The world ${seed} in ${dir} was made by other code than this (its ${c.stage}). ${again}` : `There is no ${c.stage} of the world ${seed} in ${dir}. ${again}`);
    }),
  );
}
