import { Rng } from '../../src/kernel/index.ts';
import { num, str, type Command } from '../args.ts';

const command: Command = {
  name: 'rng',
  summary: 'print numbers from a named stream (to check determinism across machines)',
  run(args) {
    const r = Rng.of(str(args, 'seed', 'tell')).fork(...args._);
    for (let i = 0; i < num(args, 'n', 5); i++) console.log(r.u32());
  },
};

export default command;
