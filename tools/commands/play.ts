/** The game in a terminal: what is on the table at the beginning, a list of actions played, or a whole game by the automatic player. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { finish, play as auto } from '../../src/game/auto.ts';
import { Expedition, type Action, type News, type Saved, type Table, type View } from '../../src/game/index.ts';
import { scholar } from '../../src/tongue/phon/index.ts';
import { pack } from '../../src/worker/pack.ts';
import { cutsOf, placesOf } from '../../src/worker/play/sight.ts';
import { line, loadTable, plain } from '../game.ts';
import { ending, letter } from '../reveal.ts';
import { num, str, type Command } from '../args.ts';

/** The first morning. */
function summary(v: View): void {
  console.log(`Seed ${v.seed}. ${v.mounds.length} mounds within ${v.country.reach} km. ${v.money} team-weeks, ${v.teams.length} teams, ${v.weeks} weeks.\n`);
  for (const m of v.mounds)
    console.log(`  ${String(m.no).padStart(2)}  ${scholar(m.name).padEnd(22)} ${String(m.km).padStart(4)} km  ${m.height.toFixed(1).padStart(5)} m  ${String(m.area).padStart(3)} ha  ${m.built.padEnd(6)} ${m.lies.padEnd(7)}${m.surface.scratched ? ' scratched stones ' : '                  '} ${m.surface.wares.slice(0, 2).map((w) => `${w.sherds} ${v.wares[w.ware]!.title}`).join(', ')}`);
  console.log();
  for (const s of v.sources) console.log(`  ${s.title}. ${s.about}\n      ${s.words.slice(0, 9).map((w) => `${w.en} ${scholar(w.form)}`).join(', ')}`);
  console.log(`\n  ${scholar(v.speaker.who.name)}. ${v.speaker.who.about}\n`);
  for (const q of v.questions) console.log(`  ${q.no + 1}. ${plain(q.text)}\n${q.options.map((o) => `       - ${plain(o)}`).join('\n')}`);
}

/** News as somebody would tell it. */
export function tell(news: readonly News[], v: View): string[] {
  return news.flatMap((n) => {
    switch (n.t) {
      case 'season':
        return [`-- Year ${n.year}, ${n.season} --`];
      case 'team': {
        const r = n.report;
        const where = r.square === undefined ? '' : ` square ${r.square}`;
        const m = v.mounds[r.mound!]!;
        const layers = r.contexts.map((c) => {
          const x = v.contexts[c]!;
          const l = v.layers.find((y) => y.id === x.layer);
          return `${l?.label ?? '?'} ${x.soil}${x.ash === 'none' ? '' : `, ${x.ash} ash`}${x.shows ? `, ${x.shows}` : ''}${x.floors ? `, ${x.floors} floors` : ''}${x.things.length ? ` [${x.things.slice(0, 3).map((y) => `${y.count} ${y.thing} ${y.state}`).join('; ')}]` : ''}`;
        });
        return [
          `Team ${r.team + 1} at ${m.no}${where}${r.to === undefined ? '' : ` ${r.from!.toFixed(1)}-${r.to.toFixed(1)} m`}${r.pieces.length ? `, ${r.pieces.length} inscribed (${r.pieces.map((p) => v.pieces[p]!.support).join(', ')})` : ''}${r.done ? ', done' : ''}: "${r.foreman}"`,
          ...(layers.length ? [`      ${layers.slice(0, 4).join(' | ')}${layers.length > 4 ? ` | and ${layers.length - 4} more` : ''}`] : []),
        ];
      }
      case 'scene':
        return n.scene.lines.map((l) => `   ${line(l)}`);
      case 'student': {
        const r = v.student.done[n.report]!;
        return [`Student (${r.task}): ${r.what} [${r.sure}]`, ...r.why.map((w) => `      ${w}`)];
      }
      case 'letter':
        return [`Letter from ${v.letters[n.letter]!.from}:`, ...v.letters[n.letter]!.text.map((p) => `      ${plain(p)}`)];
      case 'note':
        return [plain(n.text)];
    }
  });
}

function script(t: Table, file: string): void {
  const g = new Expedition(t);
  for (const a of JSON.parse(readFileSync(file, 'utf8')) as Action[]) {
    const out = g.do(a);
    console.log(`> ${JSON.stringify(a)}`);
    if (!out.ok) console.log(`  ${out.why}`);
    else for (const l of tell(out.news, g.view)) console.log(`  ${l}`);
  }
}

/** The game as it stood on the first day of its last autumn (or whatever season is asked for), with everything still to be done. */
function before(t: Table, saved: Saved, season: string): Saved {
  const g = new Expedition(t);
  let last = saved.actions.length;
  let was = '';
  saved.actions.forEach((a, i) => {
    g.do(a);
    const now = g.view.season;
    if (now === season && was !== season) last = i + 1;
    was = now;
  });
  return { ...saved, actions: saved.actions.slice(0, last) };
}

/**
 * A game cut off at the beginning of every season, one file for each: `out/dev/a-2-winter.json` is the first evening of the second
 * winter. The page opens them by `?from=a-2-winter` (`openPrepared` in `src/ui/expedition/play.ts`).
 */
function stops(t: Table, whole: Saved, to: string): void {
  const g = new Expedition(t);
  let at = '';
  for (let i = 0; i <= whole.actions.length; i++) {
    const { year, season } = g.view;
    const now = season === 'answers' || season === 'over' ? season : `${year}-${season}`;
    if (now !== at) {
      at = now;
      const file = `${to}-${now}.json`;
      writeFileSync(file, JSON.stringify({ ...whole, actions: whole.actions.slice(0, i) }));
      console.log(`${file}${season === 'winter' && !g.view.speaker.here ? ', nobody there' : ''}`);
    }
    if (i < whole.actions.length) g.do(whole.actions[i]!);
  }
}

/** Everything the pages show of this game, so that they can be worked on without waiting for the engine (`src/ui/expedition/bench.ts`). */
function bench(t: Table, saved: Saved, file: string): void {
  const g = new Expedition(t, saved.actions);
  const { view } = g;
  writeFileSync(file, pack({ view, desk: g.desk, cuts: cutsOf(t, view), places: placesOf(t), specs: view.pieces.map((p) => g.photograph(p.id)), saved }));
}

export default {
  name: 'play',
  summary: 'the game: --seed a --summary | --script actions.json | --auto [--quick] [--dig: the summers only] [--truth] [--years 10] [--log all] [--save file [--until autumn]] [--end], or --resume file --end | --bench file',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const start = performance.now();
    const t = loadTable(seed);
    console.log(`(${((performance.now() - start) / 1000).toFixed(1)} s)`);
    if (args.script) return script(t, str(args, 'script', ''));
    const over = (g: Expedition): void => {
      const v = g.view;
      for (const l of v.letters) console.log(`\n${letter(l).join('\n')}`);
      console.log(`\n${ending(g.reveal(), v).join('\n')}`);
    };
    if (args.resume) {
      const saved = JSON.parse(readFileSync(str(args, 'resume', ''), 'utf8')) as Saved;
      if (args.stops) return stops(t, saved, str(args, 'stops', 'out/dev/a'));
      if (args.bench) return bench(t, saved, str(args, 'bench', 'out/dev/a.bench'));
      const g = new Expedition(t, saved.actions);
      if (args.end !== 'true') return summary(g.view);
      finish(g);
      return over(g);
    }
    if (args.auto !== 'true') return summary(new Expedition(t).view);
    const log = str(args, 'log', 'short');
    const g = auto(t, {
      years: num(args, 'years', 10),
      quick: args.quick === 'true',
      desk: args.dig !== 'true',
      say: (x) => console.log(x),
      ...(log === 'all' ? { week: (news: readonly News[], v: View) => tell(news, v).forEach((l) => console.log(`    ${l}`)) } : {}),
      truth: args.truth === 'true',
      end: args.end === 'true',
    });
    if (args.end === 'true') over(g);
    if (args.save) {
      const file = str(args, 'save', 'out/game.json');
      const saved = args.until ? before(t, g.save(), str(args, 'until', 'autumn')) : g.save();
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(saved));
      bench(t, saved, file.replace(/(\.json)?$/, '.bench'));
    }
    console.log(`(${((performance.now() - start) / 1000).toFixed(1)} s)`);
  },
} satisfies Command;
