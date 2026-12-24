import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseArgs, type Command } from './args.ts';

async function main(): Promise<void> {
  const here = join(dirname(fileURLToPath(import.meta.url)), 'commands');
  const commands: Command[] = [];
  for (const f of readdirSync(here).filter((n) => n.endsWith('.ts')).sort()) {
    const mod = (await import(pathToFileURL(join(here, f)).href)) as { default?: Command };
    if (mod.default) commands.push(mod.default);
  }
  const [name, ...rest] = process.argv.slice(2);
  const cmd = commands.find((c) => c.name === name);
  if (!cmd) {
    console.log('tell <command> [--seed name] ...\n');
    for (const c of commands) console.log(`  ${c.name.padEnd(12)} ${c.summary}`);
    process.exitCode = name ? 1 : 0;
    return;
  }
  await cmd.run(parseArgs(rest));
}

await main();
