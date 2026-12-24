/** What was ever written in a town: how much of which kind in which century, then the titles. */
import { makeWriters } from '../../src/text/index.ts';
import { GENRES } from '../../src/text/types.ts';
import { num, str, type Command } from '../args.ts';
import { loadHistory } from '../world.ts';

export default {
  name: 'archive',
  summary: 'what is in the archives of a town: --seed a --town 61 [--from 4300 --to 4400] [--n 60]; without --town all towns',
  run(args) {
    const { planet, history } = loadHistory(str(args, 'seed', 'a'));
    const writers = makeWriters(planet, history);
    const town = num(args, 'town', -1);
    const from = num(args, 'from', 0);
    const to = num(args, 'to', history.options.endYear);
    if (town < 0) {
      const sizes = history.settlements.map((t) => ({ id: t.id, n: writers.plansOf(t.id).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
      const all = history.settlements.flatMap((t) => writers.plansOf(t.id));
      console.log(`${all.length} documents in ${sizes.length} towns; median ${sizes[Math.floor(sizes.length / 2)]?.n ?? 0}`);
      console.log(`largest: ${sizes.slice(0, 12).map((x) => `${x.id} (${x.n})`).join(', ')}`);
      for (const g of GENRES) {
        const n = all.filter((p) => p.genre === g).length;
        console.log(`${g.padEnd(18)}${String(n).padStart(7)}${((100 * n) / all.length).toFixed(1).padStart(7)} %`);
      }
      return;
    }
    const plans = writers.plansOf(town).filter((p) => p.year >= from && p.year <= to);
    const centuries = [...new Set(plans.map((p) => Math.floor(p.year / 100)))];
    console.log(`${plans.length} documents\n${''.padEnd(18)}${centuries.map((x) => String(x).padStart(4)).join('')}`);
    for (const g of GENRES) {
      const row = centuries.map((x) => plans.filter((p) => p.genre === g && Math.floor(p.year / 100) === x).length);
      if (row.some((x) => x > 0)) console.log(`${g.padEnd(18)}${row.map((x) => (x > 0 ? String(x) : '.').padStart(4)).join('')}`);
    }
    const limit = num(args, 'n', 60);
    const step = Math.max(1, Math.ceil(plans.length / limit));
    console.log(plans.length > limit ? `\nevery ${step}th title:` : '');
    for (let i = 0; i < plans.length; i += step) console.log(`${String(plans[i]!.id).padStart(9)} ${plans[i]!.year} ${plans[i]!.genre.padEnd(17)} ${writers.compose(plans[i]!).title}`);
  },
} satisfies Command;
