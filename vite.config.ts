import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;

/** Every page there is: the game itself as soon as it has one, and the demos of single modules. */
function pages(): Record<string, string> {
  const out: Record<string, string> = {};
  if (existsSync(join(root, 'index.html'))) out['index'] = join(root, 'index.html');
  for (const file of readdirSync(join(root, 'demo'))) if (file.endsWith('.html')) out[`demo-${file.slice(0, -5)}`] = join(root, 'demo', file);
  return out;
}

/** Fingerprint of everything a world is made by, and of whatever else is named. Stored worlds of another build are not used. */
function build(...more: string[]): string {
  const h = createHash('sha1');
  const add = (dir: string): void => {
    for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)))
      if (f.isDirectory()) add(join(dir, f.name));
      else h.update(f.name).update(readFileSync(join(dir, f.name)));
  };
  for (const stage of ['kernel', 'planet', 'history', 'tongue', 'script', ...more]) add(join(root, 'src', stage));
  return h.digest('hex').slice(0, 12);
}

export default defineConfig({
  root,
  define: { __BUILD__: JSON.stringify(build()), __TABLE__: JSON.stringify(build('text', 'ruin')) },
  // Relative addresses, so that the built game runs from any folder.
  base: './',
  plugins: [preact()],
  worker: { format: 'es' },
  build: { target: 'es2022', rolldownOptions: { input: pages() } },
});
