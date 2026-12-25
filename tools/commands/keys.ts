/** What could open the scripts of a world, or of a piece of it: pictures, names, numbers said twice, copies, neighbours. */
import { hash01, Rng } from '../../src/kernel/index.ts';
import { Chronicle } from '../../src/history/query.ts';
import { makeCorpus } from '../../src/text/corpus.ts';
import { makeWriters } from '../../src/text/index.ts';
import { countKeys, NAME_SORTS, type Keys } from '../../src/text/keys.ts';
import { num, str, type Command } from '../args.ts';
import { loadScripts } from '../scripts.ts';
import { columns } from '../tongues.ts';

const share = (part: number, all: number): string => (all === 0 ? '-' : `${Math.round((100 * part) / all)}%`);

function table(k: Keys): string {
  const genres = [...k.genres].sort((a, b) => b[1].texts - a[1].texts);
  const by = (what: 'pictured' | 'home'): string => genres.filter(([, g]) => g[what] > 0).map(([g, n]) => `${g} ${share(n[what], n.texts)} of ${n.texts}`).join(', ') || 'none';
  const kinds = new Map(k.scripts.map((s) => [s.script, `${s.script} ${s.kind}`]));
  return [
    `Texts with a picture of a ware: ${by('pictured')}`,
    `Texts that name their own town: ${by('home')}`,
    '',
    'What stands before figures, and different things that are both drawn and spelled',
    columns([['script', 'texts', 'words', 'signs', 'both', 'picture', 'word', 'things'], ...k.scripts.map((s) => [kinds.get(s.script)!, s.texts, s.words, s.signs, s.entries.both, s.entries.picture, s.entries.word, s.shown].map(String))]),
    '',
    'The own town in its texts; different names, times written; numbers said in deeds; words of copies, and of all texts, in two spellings',
    columns([
      ['script', 'home', 'class sign', 'by king', ...NAME_SORTS.map((n) => `${n}s`), 'said', 'bilingual', 'copies', 'unlike', 'all unlike'],
      ...k.scripts.map((s) => [
        kinds.get(s.script)!, share(s.home.texts, s.texts), share(s.home.classed, s.home.texts), share(s.home.royal, s.home.texts), ...NAME_SORTS.map((n) => `${s.names[n].different}, ${s.names[n].times}`),
        `${share(s.deeds.said, s.deeds.numbers)} of ${s.deeds.numbers}`, String(s.bilinguals), String(s.copies.pairs), `${share(s.copies.unlike, s.copies.words)} of ${s.copies.words}`, `${share(s.spellings.unlike, s.spellings.words)} of ${s.spellings.words}`,
      ]),
    ]),
    '',
    'Scripts side by side: names in both, texts in both, signs of one origin and those of them that still begin alike',
    columns(k.meetings.slice(0, 12).map((m) => [m.scripts.map((s) => kinds.get(s)!).join(' + '), ...[m.names, m.texts, m.signs, m.alike].map(String)])),
  ].join('\n');
}

export default {
  name: 'keys',
  summary: 'what could open the scripts: --seed a [--town 29] [--km 600, around that town or the richest one] [--most 1500 texts]',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const { planet, history, tongues, scripts } = loadScripts(seed);
    const writers = makeWriters(planet, history);
    const corpus = makeCorpus(writers, tongues, scripts);
    const ch = new Chronicle(planet, history);
    const km = num(args, 'km', 0);
    const all = history.settlements.map((s) => s.id);
    const town = num(args, 'town', km > 0 ? all.reduce((a, b) => (writers.plansOf(b).length > writers.plansOf(a).length ? b : a)) : -1);
    const towns = town < 0 ? all : all.filter((id) => id === town || (km > 0 && ch.km(ch.town(town).cell, ch.town(id).cell) <= km));
    const plans = towns.flatMap((id) => writers.plansOf(id));
    // A copy without its original shows nothing: families of texts are taken or left as a whole.
    const pick = Rng.of(seed, 'keys').key;
    const some = Math.min(1, num(args, 'most', 1500) / Math.max(1, plans.length));
    const family = (id: number): number => {
      let p = writers.plan(id);
      while (p.copyOf !== undefined) p = writers.plan(p.copyOf);
      return p.id;
    };
    const chosen = plans.filter((p) => hash01(pick, family(p.id)) < some);
    const k = countKeys((function* () { for (const p of chosen) yield corpus.doc(p.id); })(), scripts, history);
    console.log(`Seed ${seed}, ${town < 0 ? 'the whole world' : km > 0 ? `${towns.length} towns within ${km} km of town ${town}` : `town ${town}`}: ${k.texts} of ${plans.length} texts\n${table(k)}`);
  },
} satisfies Command;
