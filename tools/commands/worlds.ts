/** Which worlds are worth playing: seeds with the score of the country in which one would dig, and what it is made of. */
import type { Table } from '../../src/game/index.ts';
import { GOOD_ENOUGH } from '../../src/ruin/concession.ts';
import { relicsOf } from '../../src/speaker/index.ts';
import { str, type Command } from '../args.ts';
import { loadTable } from '../game.ts';

/** The marks of a concession in the order in which it gives them. */
const HEADS = ['signs', 'akin', 'main', 'drawn', 'holds', 'names', 'row', 'lists', 'sung', 'pupils', 'sites', 'texts', 'letters', 'twice', 'folk', 'years', 'ends', 'ride'];
const FOUND = ['mounds', 'pieces', 'school', 'share', 'rooms', 'row', 'lists', 'winters', 'the rhyme and what lies in the ground of its script'];

/** a to z, or 1 to 40. */
function between(from: string, to: string): string[] {
  const [a, b] = [Number(from), Number(to)];
  if (Number.isInteger(a) && Number.isInteger(b)) return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => String(a + i));
  const [p, q] = [from.charCodeAt(0), to.charCodeAt(0)];
  return Array.from({ length: Math.max(0, q - p + 1) }, (_, i) => String.fromCharCode(p + i));
}

/** What a player finds there: pieces, what of them comes from schools, how long the speaker lives, and whether the rhyme has something to be laid beside. */
function ground(t: Table): string[] {
  const { concession } = t.chosen;
  const { scripts } = t.world;
  const papers = concession.sites.map((s) => t.assay.of(s).papers);
  const pupils = papers.map((list) => list.filter((p) => p.plan.genre === 'school' && p.plan.place === 'school'));
  const pieces = (list: (typeof papers)[number]): number => list.reduce((n, p) => n + p.finds.length, 0);
  const [all, school] = [papers.reduce((n, x) => n + pieces(x), 0), pupils.reduce((n, x) => n + pieces(x), 0)];
  const note = (what: string): string => concession.reasons.find((r) => r.what.startsWith(what))?.note ?? '';
  const winters = Array.from({ length: 12 }, (_, k) => k + 1).filter((year) => t.speaker.alive({ year, evening: 0 })).length;

  const row = relicsOf(t.world).find((x) => x.which === 'row');
  const own = row === undefined ? -1 : scripts.sign(row.whole.find((b) => b.sign !== undefined)!.sign!).script;
  const inIt = papers.flat().filter((p) => p.scripts.includes(own)).length;
  const met = note('a row of signs');
  const rhyme = row === undefined ? 'none' : `script ${own}, ${row.lines.flat().length} of ${row.whole.length} signs; ${inIt} texts in it; ${met === 'none' ? 'no row meets it' : met}`;
  return [
    String(t.mounds.length), String(all), String(school), `${Math.round((100 * school) / Math.max(1, all))} %`, String(pupils.filter((x) => x.length >= 4).length),
    note('the row of signs').replace(/ % of the signs of script /, ' % of '), note('numbers and wares').replace(/ numbers, (\d+) wares/, '+$1'), String(winters), rhyme,
  ];
}

export default {
  name: 'worlds',
  summary: 'which worlds are worth playing: --from a --to z, or --from 1 --to 40, or --seeds a,b,x7: score and marks of the concession, one line for each; --ground for what one finds there, its schools and the rhyme',
  run(args) {
    const seeds = args['seeds'] === undefined ? between(str(args, 'from', 'a'), str(args, 'to', 'c')) : str(args, 'seeds', '').split(',').filter((s) => s !== '');
    const found = args['ground'] !== undefined;
    const heads = found ? FOUND : HEADS;
    const cell = (x: string, i: number): string => (i === FOUND.length - 1 ? `  ${x}` : x.padStart(11));
    console.log(`seed     score  ${heads.map(cell).join('')}${found ? '' : '  weakest'}`);
    const good: string[] = [];
    for (const seed of seeds) {
      try {
        const table = loadTable(seed);
        const { score, reasons, sites } = table.chosen.concession;
        if (score >= GOOD_ENOUGH) good.push(seed);
        const least = reasons.reduce((a, r) => (r.mark < a.mark ? r : a), { what: 'nothing to dig', mark: 2, note: '' });
        const cells = sites.length === 0 ? [] : found ? ground(table) : reasons.map((r) => r.mark.toFixed(2));
        console.log(`${seed.padEnd(8)} ${score.toFixed(2)}${score < GOOD_ENOUGH ? ' -' : '  '} ${cells.map(cell).join('')}${found ? '' : `  ${least.what}: ${least.note}`}`);
      } catch (e) {
        // One world that cannot be made must not end a night's work.
        console.log(`${seed.padEnd(8)} fails: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    console.log(`${good.length} of ${seeds.length} are good enough (${GOOD_ENOUGH} and more)${good.length > 0 ? `: ${good.join(' ')}` : ''}`);
  },
} satisfies Command;
