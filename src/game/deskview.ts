/** The desk as the interface wants it: evidence, sign list, notebook as lists, and every script with its texts and counts. */
import { layoutOf, direction, textsOf, weighAll } from '../desk/index.ts';
import { notebookOf, type Desk } from './autumn.ts';
import type { State } from './state.ts';
import type { DeskView, ScriptView } from './types.ts';

export function deskView(s: State, d: Desk): DeskView {
  const n = notebookOf(s, d.joins);
  const scripts: ScriptView[] = d.signs.scripts.flatMap((x, script) => {
    if (x.blocks.length === 0) return [];
    const layout = layoutOf(d.evidence, d.signs, script);
    const texts = textsOf(d.evidence, d.signs, script, layout);
    // Reading the texts has told the pictures from the signs that are read.
    const pictures = [...(layout.pictures?.values() ?? [])].sort((a, b) => b.beside * b.sure - a.beside * a.sure || a.type - b.type);
    return [{ script, name: x.name, runs: layout.dir, sure: direction(d.evidence, x.blocks).sure, texts, pictures, weights: weighAll(d.evidence, texts, n) }];
  });
  return {
    evidence: d.evidence,
    signs: d.signs,
    scripts,
    values: [...s.values].map(([type, v]) => ({ type, ...v })),
    meanings: [...s.meanings].map(([word, means]) => ({ word, means })),
    endings: [...s.endings].map(([ending, does]) => ({ ending, does })),
    equations: s.equations,
    laws: s.laws,
    pairs: s.pairs,
    joins: d.joins,
    facts: s.facts,
  };
}
