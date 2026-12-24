import { NOTATION, NotationError, apply, format, ipa, parse } from '../../src/tongue/phon/index.ts';
import { str, type Command } from '../args.ts';

/** Show where in the source a rule or a word cannot be read. */
function explain(e: unknown, text: string): void {
  if (!(e instanceof NotationError)) throw e;
  console.log(`${e.source || text}\n${' '.repeat(e.at)}${'^'.repeat(Math.max(1, e.length))}\n${e.message}`);
  process.exitCode = 1;
}

const command: Command = {
  name: 'sca',
  summary: 'apply sound laws to words: --rules "p t k > b d g / V_V; V > 0 / _#" pater mater',
  run(args) {
    const rules = str(args, 'rules', '').split(/[;\n]/).map((r) => r.trim()).filter(Boolean);
    if (rules.length === 0) {
      console.log('sca --rules "rule; rule" word word\n\nThe notation, by examples:\n');
      for (const x of NOTATION) console.log(`  ${x.rule.padEnd(40)} ${x.says}`);
      return;
    }
    const written: string[] = [];
    try {
      for (const r of rules) written.push(format(r));
    } catch (e) {
      explain(e, rules[written.length]!);
      return;
    }
    const width = Math.max(...written.map((r) => [...r].length)) + 4;
    for (const word of args._) {
      try {
        let form = parse(word);
        console.log(ipa(form));
        for (const r of written) {
          const next = apply(r, form);
          if (next !== form) console.log(`  ${r.padEnd(width)}${ipa(next) || '(nothing left)'}`);
          form = next;
        }
      } catch (e) {
        explain(e, word);
      }
    }
  },
};

export default command;
