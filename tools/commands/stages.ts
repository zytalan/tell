/** The stages of a world as one file, which the browser app loads instead of making them while one works on the interface. */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dehydratePlanet } from '../../src/planet/index.ts';
import { dehydrateScripts } from '../../src/script/index.ts';
import { dehydrateTongues } from '../../src/tongue/index.ts';
import { pack } from '../../src/worker/pack.ts';
import { str, type Command } from '../args.ts';
import { loadScripts } from '../scripts.ts';

export default {
  name: 'stages',
  summary: 'a world ready for the browser app in dev mode: --seeds a,b -> out/dev/a.world',
  run(args) {
    mkdirSync('out/dev', { recursive: true });
    for (const seed of str(args, 'seeds', str(args, 'seed', 'a')).split(',')) {
      const w = loadScripts(seed);
      const file = `out/dev/${encodeURIComponent(seed)}.world`;
      writeFileSync(file, pack({ planet: dehydratePlanet(w.planet), history: w.history, tongues: dehydrateTongues(w.tongues), scripts: dehydrateScripts(w.scripts) }));
      console.log(`${file}, ${(statSync(file).size / 1e6).toFixed(1)} MB`);
    }
  },
} satisfies Command;
