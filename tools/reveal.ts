/** The end of a game in a terminal: all letters, and the truth beside what was made of it. */
import type { LetterView, Reveal, View } from '../src/game/index.ts';
import { scholar } from '../src/tongue/phon/index.ts';
import type { Form } from '../src/tongue/types.ts';
import { plain } from './game.ts';

const pc = (x: number): string => `${Math.round(100 * x)} %`;

export const letter = (l: LetterView): string[] => [
  `From the ${l.from}, year ${l.year}`,
  ...l.text.map((p) => `    ${plain(p)}`),
  ...(l.reading ? [`    ${l.reading.map((r) => `${r.sign} ${scholar(r.form)}`).join(', ')}`] : []),
];

export function ending(r: Reveal, v: View): string[] {
  const out: string[] = ['THE QUESTIONS', ''];
  const at = (mound: number | undefined): string => (mound === undefined ? '' : ` (mound ${v.mounds[mound]!.no})`);
  for (const q of r.questions) {
    out.push(`${q.no + 1}. ${plain(q.text)}`);
    q.options.forEach((o, i) => out.push(`   ${i === q.truth ? '*' : ' '} ${pc(q.chances[i]!).padStart(5)}  ${plain(o)}`));
    for (const w of q.ways) {
      out.push(`      ${w.how}`);
      for (const x of w.witnesses) out.push(`        ${x.held ? '+' : '-'} ${plain(x.says)}${at(x.mound)}${x.near ? `: ${x.near}` : ''}`);
    }
    for (const f of r.fates) if (f.question === q.no) out.push(`      ${f.text}`);
    out.push('');
  }
  out.push(r.calibration.text, `(${r.calibration.loss.toFixed(2)} bits, ${r.calibration.blind.toFixed(2)} for a guess)`, '');
  out.push('THE SIGNS', '');
  for (const s of r.signs.slice(0, 30)) out.push(`  ${s.name.padEnd(6)} ${String(s.uses).padStart(4)}  ${s.truly}${s.form ? ` ${scholar(s.form)}` : ''}${s.yours ? `   yours: ${s.yours.t === 'sound' ? scholar(s.yours.form) : JSON.stringify(s.yours)} ${s.right ? 'right' : 'wrong'}` : ''}`);
  out.push(`  ... ${r.signs.length} in all`, '', 'WORDS', '');
  for (const [name, list] of [['best', r.readings.best], ['strangest', r.readings.strangest]] as const) for (const w of list) out.push(`  ${name.padEnd(9)} ${scholar(w.yours).padEnd(18)} ${scholar(w.truly).padEnd(18)} ${w.means}${w.gloss ? ` (yours: ${w.gloss})` : ''} ${w.alike.toFixed(2)}`);
  if (r.readings.best.length === 0) out.push('  None was read.');
  out.push('', 'LANGUAGES', '');
  for (const l of r.languages.list) out.push(`  ${scholar(l.name).padEnd(18)} ${l.words} words, ${pc(l.share)}${l.read ? ', read' : ''}`);
  out.push('', 'WHAT HAPPENED', '');
  for (const c of r.chronicle) {
    out.push(`  Mound ${v.mounds[c.mound]!.no}, ${scholar(c.was)}${c.plain ? `, which is ${c.plain}` : ''}`);
    for (const l of c.layers) out.push(`      ${l.label.padEnd(8)} ${l.from === l.to ? l.from : `${l.from} to ${l.to}`}: ${l.what}`);
  }
  out.push('', 'THE STORY', '');
  for (const x of r.story) out.push(`  ${x.told}\n      ${x.was}`);
  for (const x of r.rhymes ?? []) {
    const lines = (of: Form[][]): string => of.map((l) => l.map((f) => scholar(f)).join(' ')).join(' / ');
    out.push('', `WHAT WAS LEFT: ${x.says}`, '', `  heard  ${x.heard ? lines(x.heard) : 'never'}`, `  now    ${lines(x.now)}`, `  was    ${lines(x.was)}`, ...x.way.map((w) => `  ${w}`));
  }
  out.push('', 'THE RECORDERS', '');
  for (const x of r.recorders) for (const n of x.notes) out.push(`  ${v.sources[x.source]!.title}: ${n}`);
  return out;
}
