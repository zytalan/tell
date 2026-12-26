/** The country where the Institute may dig: map, mounds and what they hold, the seven questions with their answers, the notebooks. */
import { cellAt } from '../../src/planet/index.ts';
import { Assay } from '../../src/ruin/assay.ts';
import { GOOD_ENOUGH, makeConcession } from '../../src/ruin/concession.ts';
import { makeRuins } from '../../src/ruin/index.ts';
import { makeNotebooks } from '../../src/ruin/notebooks.ts';
import { makeQuestions } from '../../src/ruin/questions.ts';
import type { Concession } from '../../src/ruin/types.ts';
import { relicsOf } from '../../src/speaker/index.ts';
import { makeCorpus } from '../../src/text/corpus.ts';
import { makeWriters } from '../../src/text/index.ts';
import { plain as latin, scholar } from '../../src/tongue/phon/index.ts';
import { World } from '../../src/world.ts';
import { str, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';
import { INK, PAPER } from '../ruins.ts';
import { loadScripts } from '../scripts.ts';

const SIZE = 900;

/** Shaded country, rivers and mounds, seen from above the middle. */
function map(a: Assay, c: Concession, name: (town: number) => string): Raster {
  const { planet, history } = a;
  const { grid } = planet;
  const r = new Raster(SIZE, SIZE, PAPER);
  const [cx, cy, cz] = [grid.x[c.centre]!, grid.y[c.centre]!, grid.z[c.centre]!];
  // East and north at the middle.
  const l = Math.hypot(cx, cy) || 1;
  const east = [-cy / l, cx / l, 0] as const;
  const north = [(-cx * cz) / l, (-cy * cz) / l, l] as const;
  const km = (c.radius * 2.3) / SIZE;
  const R = grid.radiusKm;
  const cellOf = (x: number, y: number, hint: number): number => {
    const e = ((x - SIZE / 2) * km) / R;
    const n = ((SIZE / 2 - y) * km) / R;
    return cellAt(grid, cx + e * east[0] + n * north[0], cy + e * east[1] + n * north[1], cz + n * north[2], hint);
  };
  let hint = c.centre;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const cell = (hint = cellOf(x, y, hint));
      r.dot(x, y, ground(planet, cell));
    }
  const at = (cell: number): [number, number] => {
    const d = [grid.x[cell]! - cx, grid.y[cell]! - cy, grid.z[cell]! - cz];
    const e = d[0]! * east[0] + d[1]! * east[1];
    const n = d[0]! * north[0] + d[1]! * north[1] + d[2]! * north[2];
    return [SIZE / 2 + (e * R) / km, SIZE / 2 - (n * R) / km];
  };
  for (let cell = 0; cell < planet.discharge.length; cell++) {
    const to = planet.downstream[cell]!;
    if (to < 0 || planet.discharge[cell]! < 60 || a.ch.km(cell, c.centre) > c.radius * 1.7) continue;
    r.line(...at(cell), ...at(to), [92, 130, 158]);
  }
  const [hx, hy] = at(a.home);
  for (let k = -5; k <= 5; k++) {
    r.dot(Math.round(hx + k), Math.round(hy), [170, 40, 30]);
    r.dot(Math.round(hx), Math.round(hy + k), [170, 40, 30]);
  }
  r.text(hx + 8, hy + 8, 'the last speaker', [170, 40, 30]);
  for (const t of c.sites) {
    const [x, y] = at(history.settlements[t]!.cell);
    const s = 2 + Math.sqrt(a.of(t).site.area) * 0.5;
    r.rect(x - s, y - s, 2 * s, 2 * s, a.of(t).papers.length > 0 ? [40, 34, 30] : [128, 116, 98]);
    r.text(x + s + 4, y - 4, `${t} ${name(t)}`, INK);
  }
  r.line(30, SIZE - 24, 30 + 100 / km, SIZE - 24, INK);
  r.text(30, SIZE - 20, '100 km', INK);
  return r;
}

function ground(p: Assay['planet'], cell: number): Colour {
  if (!p.land[cell]) return [186, 206, 214];
  const h = Math.max(0, Math.min(1, p.elevation[cell]! / 2600));
  const wet = Math.max(0, Math.min(1, p.rain[cell]! / 1800));
  return [Math.round(226 - 48 * wet - 40 * h), Math.round(220 - 14 * wet - 58 * h), Math.round(188 - 38 * wet - 42 * h)];
}

export default {
  name: 'concession',
  summary: 'where to dig: --seed a [--out f.png]: map as PNG, mounds, score, questions with answers and witnesses, notebooks',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const { planet, history, tongues, scripts } = loadScripts(seed);
    const corpus = makeCorpus(makeWriters(planet, history), tongues, scripts);
    const start = performance.now();
    const a = new Assay(planet, history, tongues, scripts, corpus, makeRuins(planet, history, corpus, scripts));
    const notebooks = makeNotebooks(a);
    const c = makeConcession(a, notebooks, relicsOf(World.of({ planet, history, tongues, scripts })));
    const chosen = performance.now();
    const questions = makeQuestions(a, c, notebooks);
    const asked = performance.now();
    const name = (t: number): string => scholar(a.present({ t: 'settlement', id: t }));
    const plain = (s: string): string =>
      s
        .replace(/\{site:(\d+)\}/g, (_, x: string) => `${name(Number(x))} (${x})`)
        .replace(/\{person:(\d+)\}/g, (_, x: string) => `${scholar(a.present({ t: 'person', id: Number(x) }))} (${x})`)
        .replace(/\{god:(\d+)\}/g, (_, x: string) => `${scholar(a.present({ t: 'deity', id: Number(x) }))} (${x})`);

    console.log(`Seed ${seed}: ${c.sites.length} mounds within ${c.radius} km of cell ${c.centre}, score ${c.score.toFixed(2)}${c.score < GOOD_ENOUGH ? ', not good enough' : ''}  (${((chosen - start) / 1000).toFixed(1)} s, questions ${((asked - chosen) / 1000).toFixed(1)} s)`);
    for (const r of c.reasons) console.log(`  ${r.mark.toFixed(2)}  ${r.what}: ${r.note}`);
    if (a.mute.size > 0) console.log(`  The text stage fails on ${a.mute.size} documents: ${[...a.mute].slice(0, 6).join(', ')}`);
    console.log();
    for (const t of c.sites) {
      const { site, papers, pieces } = a.of(t);
      const blows = site.strata.filter((s) => s.kind === 'destruction' && s.ash > 0.05).length;
      const by = new Map<string, number>();
      for (const p of papers) by.set(p.plan.genre, (by.get(p.plan.genre) ?? 0) + 1);
      const kinds = [...by].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([k, n]) => `${n} ${k}`).join(', ');
      console.log(`  ${String(t).padStart(3)} ${name(t).padEnd(22)} ${Math.round(a.km(t))} km, ${site.state}, ${site.height.toFixed(1)} m, ${site.area.toFixed(0)} ha, ${site.strata.at(-1)?.from ?? 0}-${site.left}, ${blows} burnt layers, ${pieces} pieces of ${papers.length} texts${kinds ? `: ${kinds}` : ''}`);
    }
    for (const [i, q] of questions.entries()) {
      console.log(`\n${i + 1}. [${q.kind}${q.reading ? ', reading' : ''}] ${plain(q.text)}`);
      q.options.forEach((o, k) => console.log(`   ${k === q.answer ? '*' : ' '} ${plain(o)}`));
      for (const w of q.ways) {
        console.log(`     ${w.how}`);
        for (const x of w.witnesses) console.log(`       ${x.t === 'find' ? `find ${x.find} at ${x.site}` : x.t === 'layer' ? `layer ${x.stratum} at ${x.site}` : x.t === 'name' ? `name of ${x.site}` : `words of language ${x.lect}`}: ${plain(x.says)}`);
      }
    }
    console.log();
    for (const n of notebooks) {
      console.log(`Notebook of ${n.year}, language ${n.lect}, silent since ${n.lost}, ${n.words.length} words, ${Math.round(a.ch.km(n.cell, a.home))} km from the last speaker, ${a.parted(n.lect, a.mine) < 0 ? 'a stranger to her language' : `parted from her language in ${a.parted(n.lect, a.mine)}`}`);
      for (const h of n.habits) console.log(`    ${h.note}`);
      console.log(`    ${n.words.slice(0, 10).map((w) => `${w.concept} ${scholar(w.heard)}${w.heard !== w.form ? ` (${scholar(w.form)})` : ''}`).join(', ')}`);
    }
    const out = str(args, 'out', `out/concession-${seed}.png`);
    map(a, c, (t) => latin(a.present({ t: 'settlement', id: t }))).save(out);
    console.log(out);
  },
} satisfies Command;
