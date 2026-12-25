/** The mound of a town as an excavator would publish it: section, plan, strata with their dates, finds by layer. */
import { makeRuins } from '../../src/ruin/index.ts';
import type { Find, QuarterKind } from '../../src/ruin/types.ts';
import { makeCorpus } from '../../src/text/corpus.ts';
import { makeWriters } from '../../src/text/index.ts';
import { num, str, type Command } from '../args.ts';
import { Raster } from '../raster.ts';
import { drawPlan, drawSection, FAINT, INK, PAPER, photograph, TINT } from '../ruins.ts';
import { loadScripts } from '../scripts.ts';

const HEAD = ['no', 'kind', 'cause', 'years', 'metres', 'squares', 'burnt', 'people', 'wares'];

export default {
  name: 'site',
  summary: 'a mound: --seed a --town 170 [--row 20] [--year 4972] [--square 812] [--find 1234] [--all]: section and plan as PNG, strata, finds',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const id = num(args, 'town', 170);
    const { planet, history, tongues, scripts } = loadScripts(seed);
    const corpus = makeCorpus(makeWriters(planet, history), tongues, scripts);
    const ruins = makeRuins(planet, history, corpus, scripts);
    const c = ruins.country;
    const t0 = performance.now();
    const m = c.mound(id);
    const took = performance.now() - t0;
    const { site } = m;
    const { plan } = site;
    const t = history.settlements[id]!;
    console.log(`Site ${id}: ${site.state}, ${site.height.toFixed(1)} m high, ${site.area.toFixed(1)} ha, built of ${site.fabric}, lived in from ${t.founded} to ${site.left}  (${took.toFixed(0)} ms)`);
    console.log(`  ${m.country.biome}, damp ${m.country.damp.toFixed(2)}, sour ${m.country.sour.toFixed(2)}, water ${m.country.water}, river ${m.country.river.toFixed(2)}, erosion ${m.country.erosion.toFixed(2)} m, silt ${m.country.silt.toFixed(2)} m, sand ${m.country.sand.toFixed(2)} m; plan ${plan.w} x ${plan.h}, ${Math.round(m.most)} squares at its largest`);
    const rows = site.strata.map((s) => [
      String(s.index), s.kind, s.cause + (s.event !== undefined ? ` (${s.event})` : ''), `${s.from}-${s.to}`, s.thickness.toFixed(2), String(s.squares), s.ash > 0 ? `${Math.round(s.ash * 100)}%` : '', String(s.people),
      s.wares.slice(0, 5).map((w) => `${w.ware}:${Math.round(w.share * 100)}`).join(' '),
    ]);
    const widths = HEAD.map((x, i) => Math.max(x.length, ...rows.map((r) => r[i]!.length)));
    for (const r of [HEAD, ...rows]) console.log(`  ${r.map((x, i) => x.padEnd(widths[i]!)).join('  ')}`.trimEnd());

    const row = num(args, 'row', m.ground.cy);
    const year = num(args, 'year', -1);
    const lived = site.strata.filter((s) => s.kind === 'occupation');
    const shown = year >= 0 ? m.stratumOf(year) : lived.reduce((a, b) => (b.squares > a.squares ? b : a)).index;
    const r = new Raster(1200, 1040, PAPER);
    const note = drawSection(c, id, row, r, { x: 40, y: 30, w: 1130, h: 430 });
    r.text(40, 8, `Seed ${seed}, site ${id}: section along ${note}`, INK);
    r.text(40, 484, `Plan in stratum ${shown} (${site.strata[shown]!.from}-${site.strata[shown]!.to}), squares of 20 m, north above`, INK);
    drawPlan(c, id, shown, r, { x: 40, y: 504, size: 520 }, row);
    let y = 504;
    for (const k of Object.keys(TINT) as QuarterKind[]) {
      r.rect(590, y, 10, 10, TINT[k]);
      r.text(606, y, k, INK);
      y += 15;
    }
    y = 484;
    for (const s of site.strata) {
      if (y > 1020) break;
      r.text(720, y, `${String(s.index).padStart(2)} ${s.kind.padEnd(12)} ${s.cause.padEnd(9)} ${s.from}-${s.to}  ${s.thickness.toFixed(2)} m  ${s.squares}`, s.kind === 'destruction' ? [150, 40, 30] : s.kind === 'occupation' ? INK : FAINT);
      y += 13;
    }
    const out = str(args, 'out', `out/site-${seed}-${id}.png`);
    r.save(out);
    console.log(out);

    const finds = ruins.finds(id);
    const docs = new Set(finds.map((f) => f.doc));
    console.log(`${finds.length} pieces of ${docs.size} documents, of ${corpus.writers.plansOf(id).length} written here`);
    const title = (f: Find): string => {
      const p = corpus.writers.plan(f.doc);
      const how = [f.displaced === 'no' ? '' : f.displaced, f.burnt ? 'burnt' : '', f.erased.length > 0 ? 'name hacked out' : ''].filter(Boolean).join(', ');
      return `${p.genre} on ${f.support} of ${Math.floor(p.year)}${how ? ` (${how})` : ''}`;
    };
    for (const s of site.strata) {
      const here = finds.filter((f) => f.stratum === s.index);
      if (here.length === 0) continue;
      const kinds = new Map<string, number>();
      for (const f of here) kinds.set(title(f).replace(/ of \d+/, ''), (kinds.get(title(f).replace(/ of \d+/, '')) ?? 0) + 1);
      console.log(`  ${s.index} ${s.kind} ${s.from}-${s.to}: ${here.length} pieces: ${[...kinds].sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, v]) => `${v} ${k}`).join('; ')}`);
      if (args['all'])
        for (const f of here) {
          const signs = ruins.signs(f);
          const q = plan.quarters[plan.squares[s.index * plan.w * plan.h + f.square]!];
          console.log(`      ${f.id} ${title(f)}, piece ${f.part + 1} of ${f.parts}, square ${f.square}${q ? ` (${q.kind})` : ''}, wear ${f.wear.toFixed(2)}, ${signs.filter((x) => x.legible > 0.6).length} clear of ${signs.length} signs: ${corpus.writers.compose(corpus.writers.plan(f.doc)).title}`);
        }
    }
    const one = num(args, 'find', -1);
    if (one >= 0) {
      const find = ruins.find(one);
      if (!find) throw new Error(`nothing left of ${one}`);
      const file = `out/find-${seed}-${one}.png`;
      photograph(ruins.objectSpec(find), file, 1000, 700);
      console.log(`${title(find)}: ${ruins.signs(find).length} signs, ${file}`);
      console.log(corpus.doc(find.doc).english.slice(0, 8).join('\n'));
    }

    const square = num(args, 'square', -1);
    if (square >= 0) {
      const trench = c.trench(id, square);
      console.log(`Square ${square} (${square % plan.w}, ${Math.floor(square / plan.w)}):`);
      for (const l of trench.layers) {
        const s = site.strata[l.stratum]!;
        const kind = l.quarter < 0 ? '' : plan.quarters[l.quarter]!.kind;
        console.log(`  ${l.top.toFixed(2)}-${l.bottom.toFixed(2)} m  ${l.stratum} ${l.soil}, ${kind} ${s.from}-${s.to} ${s.cause}${l.floors ? `, ${l.floors} floors` : ''}${l.ash > 0.05 ? `, ash ${l.ash.toFixed(2)}` : ''}; ${l.sherds.reduce((a, b) => a + b.count, 0)} sherds`);
        for (const x of l.things) console.log(`        ${x.count} ${x.thing}, ${x.state}${x.note ? `: ${x.note}` : ''}`);
      }
      for (const x of trench.cuts) console.log(`  ${x.kind} of ${x.year}, from ${x.from} to ${x.to}, ${x.depth.toFixed(1)} m`);
    }
  },
} satisfies Command;
