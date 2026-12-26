import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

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

/*
 * The built page also has to run in a frame without an origin of its own (`<iframe sandbox="allow-scripts">`). Whatever is
 * asked for with CORS is refused there: modules, fonts from files, workers from files. So the page is one classic script,
 * the fonts lie in the stylesheet, and the workers can be made from their text (`src/ui/frame.ts`).
 */

/** The page asks for its script and its stylesheet as pages always did. */
const classic: Plugin = {
  name: 'tell:classic',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html) => html.replaceAll('<script type="module" crossorigin src=', '<script defer src=').replaceAll('<link rel="stylesheet" crossorigin', '<link rel="stylesheet"') },
};

/** A worker's file begins to work in a worker. In a page it only leaves its text there, under its name. */
const either = (): Plugin => ({
  name: 'tell:either',
  generateBundle(_, files) {
    for (const f of Object.values(files))
      if (f.type === 'chunk') f.code = `(function(run){self.document?(self.tellWorkers=self.tellWorkers||{})[${JSON.stringify(f.fileName)}]=run:run()})(function(){${f.code}\n});\n`;
  },
});

export default defineConfig({
  root,
  define: { __BUILD__: JSON.stringify(build()), __TABLE__: JSON.stringify(build('text', 'ruin')) },
  // Relative addresses, so that the built game runs from any folder.
  base: './',
  plugins: [preact(), classic],
  worker: { format: 'iife', plugins: () => [either()] },
  build: {
    target: 'es2022',
    // Everything beside the page: a script that is not a module finds its workers from the page's address.
    assetsDir: '',
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? true : undefined),
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 4000,
    // The demos of single modules (`demo/`) are for the development server only.
    rolldownOptions: { input: join(root, 'index.html'), output: { format: 'iife', codeSplitting: false }, transform: { define: { 'import.meta.url': 'document.baseURI', 'import.meta.resolve': 'undefined' } } },
  },
});
