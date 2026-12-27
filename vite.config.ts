import preact from '@preact/preset-vite';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { OFFERED } from './src/game/offered.ts';
import { build, buildOfTable, readyWorlds } from './tools/build.ts';
import type { ReadyWorlds } from './src/worker/ready.ts';

const root = import.meta.dirname;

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

/** Letters of a piece of a crate. In pieces, so that the page can say how far it is. */
const PIECE = 1_000_000;

/**
 * Worlds that lie ready beside the page: `READY=f,c,l npx vite build`, after `npm run cli -- ready --seeds f,c,l`; `offered` stands
 * for those of the first page. What a page may load for certain, wherever it lies, are scripts. So a crate is cut into scripts that
 * leave their piece of text and do nothing else.
 */
const wanted = process.env['READY'] === 'offered' ? OFFERED.map((w) => w.seed) : (process.env['READY'] ?? '').split(',').filter(Boolean);
const worlds: ReadyWorlds = {};
const pieces = new Map<string, string>();
for (const { seed, stage, name, bytes } of readyWorlds(wanted)) {
  const text = bytes.toString('base64');
  const files = ((worlds[seed] ??= {})[stage] = [] as [string, number][]);
  for (let at = 0; at < text.length; at += PIECE) {
    const file = `world-${name.replace('.crate', '')}-${files.length}.js`;
    const piece = text.slice(at, at + PIECE);
    pieces.set(file, `(self.tellCrates=self.tellCrates||{})[${JSON.stringify(file)}]=${JSON.stringify(piece)};\n`);
    files.push([file, piece.length]);
  }
}
const beside: Plugin = {
  name: 'tell:ready',
  apply: 'build',
  generateBundle() {
    for (const [fileName, source] of pieces) this.emitFile({ type: 'asset', fileName, source });
  },
};

export default defineConfig(({ command }) => ({
  root,
  define: { __BUILD__: JSON.stringify(build()), __TABLE__: JSON.stringify(buildOfTable()), __READY__: JSON.stringify(command === 'build' ? worlds : {}) },
  // Relative addresses, so that the built game runs from any folder.
  base: './',
  plugins: [preact(), classic, beside],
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
}));
