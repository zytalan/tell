/** Which worlds are worth playing: seeds with the score of the country in which one would dig, and what it is made of. */
import { GOOD_ENOUGH } from '../../src/ruin/concession.ts';
import { str, type Command } from '../args.ts';
import { loadTable } from '../game.ts';

/** The marks of a concession in the order in which it gives them. */
const HEADS = ['signs', 'akin', 'drawn', 'holds', 'names', 'sites', 'texts', 'letters', 'twice', 'folk', 'years', 'ends', 'ride'];

/** a to z, or 1 to 40. */
function between(from: string, to: string): string[] {
  const [a, b] = [Number(from), Number(to)];
  if (Number.isInteger(a) && Number.isInteger(b)) return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => String(a + i));
  const [p, q] = [from.charCodeAt(0), to.charCodeAt(0)];
  return Array.from({ length: Math.max(0, q - p + 1) }, (_, i) => String.fromCharCode(p + i));
}

export default {
  name: 'worlds',
  summary: 'which worlds are worth playing: --from a --to z, or --from 1 --to 40, or --seeds a,b,x7: score and marks of the concession, one line for each',
  run(args) {
    const seeds = args['seeds'] === undefined ? between(str(args, 'from', 'a'), str(args, 'to', 'c')) : str(args, 'seeds', '').split(',').filter((s) => s !== '');
    console.log(`seed     score  ${HEADS.map((h) => h.padStart(8)).join('')}  weakest`);
    const good: string[] = [];
    for (const seed of seeds) {
      try {
        const { score, reasons, sites } = loadTable(seed).chosen.concession;
        if (score >= GOOD_ENOUGH) good.push(seed);
        const least = reasons.reduce((a, r) => (r.mark < a.mark ? r : a), { what: 'nothing to dig', mark: 2, note: '' });
        console.log(`${seed.padEnd(8)} ${score.toFixed(2)}${score < GOOD_ENOUGH ? ' -' : '  '} ${(sites.length === 0 ? [] : reasons).map((r) => r.mark.toFixed(2).padStart(8)).join('')}  ${least.what}: ${least.note}`);
      } catch (e) {
        // One world that cannot be made must not end a night's work.
        console.log(`${seed.padEnd(8)} fails: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    console.log(`${good.length} of ${seeds.length} are good enough (${GOOD_ENOUGH} and more)${good.length > 0 ? `: ${good.join(' ')}` : ''}`);
  },
} satisfies Command;
