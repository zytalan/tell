import { CORE, type Concept, concept } from '../../src/tongue/concepts/index.ts';
import type { Babel, LectId } from '../../src/tongue/index.ts';
import { scholar } from '../../src/tongue/phon/index.ts';
import { SENSE, SOUND, STRIDE, howOf, kindOf } from '../../src/tongue/store.ts';
import { at } from '../../src/tongue/tables.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { columns, fate, lectName, loadTongues } from '../tongues.ts';

const SAMPLE = ['one', 'two', 'three', 'water', 'fire', 'hand', 'eye', 'mother', 'name', 'sun'].filter((id) => CORE.includes(id));

/** Laws and loans of a lect of its own. */
function tally(t: Babel, lect: LectId): { laws: number; heard: number; loans: number } {
  const log = t.archive.logs[lect]!;
  const out = { laws: 0, heard: 0, loans: 0 };
  for (let o = 0; o < log.length; o += STRIDE) {
    const code = log[o + 1]!;
    if (kindOf(code) === SOUND) {
      out.laws++;
      if (log[o + 3]! >= 0) out.heard++;
    } else if (kindOf(code) === SENSE && howOf(code) === 'loan') out.loans++;
  }
  return out;
}

function place(t: Babel, lect: LectId): string {
  const cell = t.history.communities[t.lects[lect]!.comm]!.origin;
  const { lat, lon } = t.planet.grid;
  const deg = (x: number, a: string, b: string): string => `${Math.abs(Math.round((x * 180) / Math.PI))}${x < 0 ? b : a}`;
  return `${deg(lat[cell]!, 'N', 'S')} ${deg(lon[cell]!, 'E', 'W')}`;
}

export function tree(t: Babel, root: LectId): string {
  const rows: string[][] = [];
  const visit = (lect: LectId, lead: string, stem: string): void => {
    const l = t.lects[lect]!;
    const { laws, heard, loans } = tally(t, lect);
    const under = l.substrate ? `, over that of the ${lectName(t, l.substrate.lect)}` : '';
    rows.push([lead + lectName(t, lect), String(l.born), place(t, lect), `${laws} laws${heard > 0 ? `, ${heard} from neighbours` : ''}`, `${loans} loans`, fate(t, lect) + under]);
    const daughters = t.lects.filter((x) => x.parent === lect).sort((a, b) => a.born - b.born);
    daughters.forEach((d, i) => visit(d.id, stem + (i === daughters.length - 1 ? '└ ' : '├ '), stem + (i === daughters.length - 1 ? '  ' : '│ ')));
  };
  visit(root, '', '');
  return columns(rows);
}

/** Words of all members of a family that are spoken in a year. Equal letters mark words of one origin, `<` words from elsewhere. */
export function table(t: Babel, root: LectId, year: number, ids: readonly string[]): string {
  const lects = t.lexicon.spoken(year).filter((l) => t.lects[l]!.family === root);
  const rows = [['', ...ids.map((id) => (concept(id) as Concept).en.s)]];
  const sets = ids.map(() => new Map<number, string>());
  for (const l of lects)
    rows.push([
      lectName(t, l),
      ...ids.map((id, k) => {
        const w = t.annals.wordAt(l, at(id), year);
        if (w < 0) return '-';
        const key = t.lexicon.etymon(w);
        const set = sets[k]!;
        if (!set.has(key)) set.set(key, String.fromCharCode(97 + (set.size % 26)));
        return `${scholar(t.annals.formAt(l, at(id), year))} ${t.lexicon.isLoan(w) ? '<' : ''}${set.get(key)}`;
      }),
    ]);
  return columns(rows);
}

export function showFamily(t: Babel, args: Args): void {
  const year = num(args, 'year', 5000);
  const roots = t.lects.filter((l) => l.parent < 0);
  const wanted = args.family === undefined ? -1 : num(args, 'family', 0);
  if (wanted < 0) {
    console.log(`${t.lects.length} languages in ${roots.length} families\n`);
    const size = (r: LectId): number => t.lects.filter((l) => l.family === r).length;
    const alive = t.lexicon.spoken(year);
    console.log(columns(roots.map((r) => [String(r.id), t.peopleName(r.comm), `${size(r.id)} languages`, `${alive.filter((l) => t.lects[l]!.family === r.id).length} in ${year}`])));
    console.log('\n--family n shows one of them');
    return;
  }
  console.log(`${tree(t, wanted)}\n`);
  const words = args.words ? str(args, 'words', '').split(',') : SAMPLE;
  console.log(`In ${year}. Equal letters: one origin. <: from another language.\n`);
  console.log(table(t, wanted, year, words));
}

export default {
  name: 'family',
  summary: 'family trees of languages: --seed x, --family n, --year y, --words one,two,...',
  run: (args) => showFamily(loadTongues(str(args, 'seed', 'a')).tongues, args),
} satisfies Command;
