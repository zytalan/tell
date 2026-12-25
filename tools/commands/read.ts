/** Documents in full, in English, with what they claim and what was the case. */
import { Rng } from '../../src/kernel/index.ts';
import { lastStory, legendOf, makeWriters, plainNames, translate, type DocPlan, type Legend, type Names, type Writers } from '../../src/text/index.ts';
import { num, str, type Command } from '../args.ts';
import { loadHistory } from '../world.ts';

const MARK = { true: ' ', inflated: '!', false: '!', omits: '-', legend: '~' } as const;

export function show(writers: Writers, plan: DocPlan): string {
  const doc = writers.compose(plan);
  const lang = plan.versions.map((v) => `people ${v.comm}${v.asOf === undefined ? '' : ` as in ${v.asOf}`}`).join(' + ');
  const head = `[${plan.id}] ${doc.title}\n  ${plan.genre} on ${plan.support}, ${plan.place} of town ${plan.at}, year ${plan.year} day ${plan.day}, ${lang}${plan.copyOf === undefined ? '' : `, copy of ${plan.copyOf}`}`;
  const lines = doc.english.map((x) => `    ${x}`);
  const notes = doc.claims.filter((x) => x.truth !== undefined && x.honesty !== 'true').map((x) => `  ${MARK[x.honesty]} line ${x.utt + 1}, ${x.about}, ${x.honesty}: ${x.truth}`);
  return [head, ...lines, ...notes].join('\n');
}

/** A story, and under it what each part of it goes back to. */
function told(x: Legend, names: Names): string {
  return [`  ${x.title}`, ...translate(x.utterances, names, true).map((y, i) => `    ${String(i + 1).padStart(2)} ${y}`), ...x.motifs.map((k) => `  ~ line ${k.utt + 1}, event ${k.event}: ${k.changed}`)].join('\n');
}

export default {
  name: 'read',
  summary: 'texts in English with their claims: --seed a --town 61 [--genre receipt] [--year 4400] [--n 5] [--id 3997701] [--pick 1]; --legend for the last story, --legend 1234 [--years 800] for what becomes of an event',
  run(args) {
    const { planet, history } = loadHistory(str(args, 'seed', 'a'));
    if ('legend' in args) {
      const names = plainNames(planet, history);
      const event = num(args, 'legend', -1);
      const evenings = event >= 0 ? [legendOf(planet, history, event, num(args, 'years', 2100), names)] : lastStory(planet, history, names).parts;
      console.log(evenings.map((x) => told(x, names)).join('\n\n'));
      return;
    }
    const writers = makeWriters(planet, history);
    const id = num(args, 'id', -1);
    if (id >= 0) {
      console.log(show(writers, writers.plan(id)));
      return;
    }
    const n = num(args, 'n', 5);
    const genre = str(args, 'genre', '');
    const year = num(args, 'year', -1);
    const town = num(args, 'town', -1);
    const towns = town >= 0 ? [town] : history.settlements.map((t) => t.id);
    const all = towns.flatMap((t) => writers.plansOf(t)).filter((p) => genre === '' || p.genre === genre);
    const some =
      year >= 0
        ? all.slice().sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || a.id - b.id).slice(0, n).sort((a, b) => a.id - b.id)
        : Rng.of('read', num(args, 'pick', 0)).sample(all, n).sort((a, b) => a.year - b.year || a.id - b.id);
    console.log(some.map((p) => show(writers, p)).join('\n\n'));
  },
} satisfies Command;
