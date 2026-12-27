/**
 * Worlds that travel with the page: every stage and the table of the expedition, packed as the worker would keep them and put
 * into a crate. `READY=f,c,l npx vite build` lays them beside the page, `READY=offered` those that the first page offers.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crate } from '../../src/worker/crate.ts';
import { pack } from '../../src/worker/pack.ts';
import { OFFERED } from '../../src/game/offered.ts';
import { World, type Stage } from '../../src/world.ts';
import { str, type Command } from '../args.ts';
import { cratesOf, named, READY } from '../build.ts';
import { loadTable } from '../game.ts';

const mb = (n: number): string => `${(n / 1e6).toFixed(2)} MB`;

export default {
  name: 'ready',
  summary: 'worlds made beforehand, to travel with the page: those offered, or --seeds f,c,l [--again] -> out/ready/; then READY=f,c,l npx vite build',
  async run(args) {
    mkdirSync(READY, { recursive: true });
    const offered = OFFERED.map((w) => w.seed).join(',');
    for (const seed of str(args, 'seeds', str(args, 'seed', offered)).split(',')) {
      // The name says which code made it, so what lies there under this name is what would come out again.
      if (args['again'] === undefined && cratesOf(seed).every(({ name }) => existsSync(join(READY, name)))) {
        console.log(`${seed} lies ready`);
        continue;
      }
      const table = loadTable(seed);
      const { planet, history, tongues, scripts } = table.world;
      const world = World.of({ planet, history, tongues, scripts });
      let before = 0;
      let after = 0;
      for (const { stage, name } of cratesOf(seed)) {
        const packed = pack(stage === 'table' ? table.chosen : world.dry(stage as Stage));
        const bytes = await crate(packed);
        for (const old of readdirSync(READY)) if (old.startsWith(`${named(seed)}-${stage}-`)) rmSync(join(READY, old));
        writeFileSync(join(READY, name), bytes);
        console.log(`${seed} ${stage.padEnd(8)} ${mb(packed.length).padStart(9)} -> ${mb(bytes.length)}`);
        before += packed.length;
        after += bytes.length;
      }
      console.log(`${seed} together ${mb(before).padStart(9)} -> ${mb(after)}`);
    }
  },
} satisfies Command;
