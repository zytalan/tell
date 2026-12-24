import { byField, CONCEPTS, CORE, DERIVATIONS, FIELDS, GRAM_PATHS, type Concept, type Field } from '../../src/tongue/concepts/index.ts';
import { str, type Command } from '../args.ts';

function english(c: Concept): string {
  switch (c.pos) {
    case 'v':
      return `${c.en.s}, ${c.en.past}, ${c.en.pp}`;
    case 'n':
      return c.en.p && c.en.p !== `${c.en.s}s` ? `${c.en.s}, pl. ${c.en.p}` : c.en.s;
    default:
      return c.en.s;
  }
}

function row(c: Concept): string {
  const drift = (c.drift ?? []).map(([to, w]) => `${to} ${w}`).join(', ');
  const build = (c.build ?? []).map(([parts]) => parts.join('+')).join(', ');
  return `  ${c.id.padEnd(18)} ${c.pos.padEnd(4)} ${String(c.keep).padEnd(5)}${String(c.freq).padEnd(4)}${english(c).padEnd(28)} > ${drift}${build ? `   < ${build}` : ''}`;
}

const command: Command = {
  name: 'concepts',
  summary: 'the meanings a language can have words for: counts, or one field with --field body, or one word: concepts river',
  run(args) {
    const field = str(args, 'field', '');
    if (field) {
      for (const c of byField[field as Field] ?? []) console.log(row(c));
      return;
    }
    if (args._.length > 0) {
      for (const id of args._) {
        const c = CONCEPTS.find((x) => x.id === id);
        console.log(c ? row(c) : `  ${id}: no such concept`);
        const into = CONCEPTS.filter((x) => x.drift?.some(([to]) => to === id)).map((x) => x.id);
        const gram = GRAM_PATHS.filter((g) => g.from === id).map((g) => (g.to.t === 'word' ? g.to.func : JSON.stringify(g.to)));
        console.log(`    comes from: ${into.join(', ') || '-'}\n    wears down to: ${gram.join(', ') || '-'}`);
      }
      return;
    }
    for (const f of FIELDS) console.log(`  ${f.padEnd(12)} ${byField[f].length}`);
    const drifts = CONCEPTS.reduce((n, c) => n + (c.drift?.length ?? 0), 0);
    console.log(
      `${CONCEPTS.length} concepts, ${drifts} drifts, ${GRAM_PATHS.length} roads into grammar, ${DERIVATIONS.length} patterns of word formation, ${CORE.length} core words`,
    );
  },
};

export default command;
