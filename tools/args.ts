/** Flags and positional arguments after the command name. `--seed x` and `--seed=x` are equivalent; `--flag` is 'true'. */
export interface Args {
  _: string[];
  [flag: string]: string | string[];
}

export interface Command {
  name: string;
  summary: string;
  run(args: Args): void | Promise<void>;
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) {
      args._.push(a);
      continue;
    }
    const eq = a.indexOf('=');
    if (eq > 0) args[a.slice(2, eq)] = a.slice(eq + 1);
    else if (i + 1 < argv.length && !argv[i + 1]!.startsWith('--')) args[a.slice(2)] = argv[++i]!;
    else args[a.slice(2)] = 'true';
  }
  return args;
}

export const str = (args: Args, key: string, fallback: string): string => {
  const v = args[key];
  return typeof v === 'string' ? v : fallback;
};
export const num = (args: Args, key: string, fallback: number): number => {
  const v = args[key];
  return typeof v === 'string' ? Number(v) : fallback;
};

