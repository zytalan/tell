/**
 * The stages of a world as one file, which the browser app loads instead of making them while one works on the interface, and
 * beside it what was chosen for its expedition, which takes as long again.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dehydratePlanet } from '../../src/planet/index.ts';
import { dehydrateScripts } from '../../src/script/index.ts';
import { dehydrateTongues } from '../../src/tongue/index.ts';
import { pack } from '../../src/worker/pack.ts';
import { str, type Command } from '../args.ts';
import { loadTable } from '../game.ts';
import { loadScripts } from '../scripts.ts';

export default {
  name: 'stages',
  summary: 'a world and its expedition ready for the browser app in dev mode: --seeds a,b -> out/dev/a.world, a.table',
  run(args) {
    mkdirSync('out/dev', { recursive: true });
    for (const seed of str(args, 'seeds', str(args, 'seed', 'a')).split(',')) {
      const w = loadScripts(seed);
      const file = `out/dev/${encodeURIComponent(seed)}.world`;
      writeFileSync(file, pack({ planet: dehydratePlanet(w.planet), history: w.history, tongues: dehydrateTongues(w.tongues), scripts: dehydrateScripts(w.scripts) }));
      console.log(`${file}, ${(statSync(file).size / 1e6).toFixed(1)} MB`);
      const table = `out/dev/${encodeURIComponent(seed)}.table`;
      writeFileSync(table, pack(loadTable(seed).chosen));
      console.log(`${table}, ${(statSync(table).size / 1e3).toFixed(0)} kB`);
    }
  },
} satisfies Command;
