import preact from '@preact/preset-vite';
import { existsSync, readdirSync } from 'node:fs';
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

export default defineConfig({
  root,
  // Relative addresses, so that the built game runs from any folder.
  base: './',
  plugins: [preact()],
  worker: { format: 'es' },
  build: { target: 'es2022', rolldownOptions: { input: pages() } },
});
