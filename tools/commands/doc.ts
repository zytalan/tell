/** Documents in the original: what they say, sign by sign, and a picture of them as they were written. */
import { Rng } from '../../src/kernel/index.ts';
import { inForce } from '../../src/script/draft.ts';
import { setLines } from '../../src/script/layout.ts';
import { picturesWith } from '../../src/script/shapes.ts';
import { renderHints } from '../../src/script/tools.ts';
import type { Cadmus } from '../../src/script/index.ts';
import { makeCorpus } from '../../src/text/corpus.ts';
import { makeWriters, type Doc, type DocVersion, type Support } from '../../src/text/index.ts';
import type { Babel } from '../../src/tongue/index.ts';
import { nameCase, scholar } from '../../src/tongue/phon/index.ts';
import { num, str, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';
import { letters, loadScripts, transliterate } from '../scripts.ts';
import { lectName } from '../tongues.ts';
import { paint } from './glyphs.ts';

const wide = (s: string): number => [...s.normalize('NFD').replace(/\p{M}/gu, '')].length;
const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - wide(s)));

const SCREEN = 132;

/** Lines as they stand on the object: signs, below them what was said, below that what it means. */
function interlinear(v: DocVersion, c: Cadmus): string {
  const out: string[] = [];
  v.lines.forEach((line, n) => {
    const cells: string[][] = [];
    for (let i = 0; i < line.length; ) {
      let j = i + 1;
      while (j < line.length && line[j]!.word === line[i]!.word) j++;
      const part = line.slice(i, j);
      const w = v.words[part[0]!.word];
      if (w) cells.push([transliterate(part, c), w.name ? nameCase(w.form) : scholar(w.form), w.morphs.map((m) => m.gloss).join('-')]);
      else if (cells.length > 0) cells[cells.length - 1]![0] += ' |';
      i = j;
    }
    let row = ['', '', ''];
    const flush = (first: boolean): void => {
      row.forEach((r, k) => out.push(`${k === 0 && first ? String(n + 1).padStart(4) : '    '}  ${r.trimEnd()}`));
      row = ['', '', ''];
    };
    let first = true;
    for (const cell of cells) {
      const w = Math.max(...cell.map(wide)) + 2;
      if (row[0] !== '' && wide(row[0]!) + w > SCREEN) {
        flush(first);
        first = false;
      }
      row = row.map((r, k) => r + pad(cell[k]!, w));
    }
    flush(first);
  });
  return out.join('\n');
}

function text(t: Babel, c: Cadmus, doc: Doc): string {
  const { plan } = doc;
  const out = [`[${plan.id}] ${doc.title}`, `  ${plan.genre} on ${plan.support}, ${plan.place} of town ${plan.at}, year ${plan.year} day ${plan.day}; the scribe's schooling ${plan.scribe.training.toFixed(2)}, care ${plan.scribe.care.toFixed(2)}`, ''];
  out.push(...doc.english.map((x) => `    ${x}`));
  doc.versions.forEach((v, i) => {
    const s = c.scripts[v.script]!;
    const { asOf } = plan.versions[i]!;
    const std = c.standard(s.id, v.lect, plan.year);
    out.push('', `  In ${lectName(t, v.lect)}${asOf === undefined ? '' : ` as in ${asOf}`}, script ${s.id} (${inForce(s.kind, plan.year)!.kind}), ${std ? `spelled as in ${std.soundsOf}` : 'without rules of spelling'}, ${v.tool}, ${inForce(s.direction, plan.year)!.dir}`, '', interlinear(v, c));
  });
  return out.join('\n');
}

const GROUND: Record<Support, Colour> = {
  tablet: [196, 164, 126], cylinder: [196, 164, 126], potsherd: [190, 128, 92], vessel: [190, 128, 92], stela: [186, 182, 172], wall: [200, 190, 168], rock: [168, 156, 140], statue: [150, 148, 146], seal: [160, 92, 74],
  bronze: [130, 142, 112], lead: [150, 154, 160], bone: [226, 214, 188], wood: [176, 138, 98], papyrus: [222, 200, 152], skin: [226, 206, 172], leaf: [208, 190, 138], coin: [190, 188, 180], ring: [206, 176, 96],
};

function picture(c: Cadmus, doc: Doc, v: DocVersion, key: boolean, out: string): void {
  const { plan } = doc;
  const set = setLines(v.lines, c.scripts[v.script]!, c, plan.year, { tool: v.tool, pictures: picturesWith(v.tool), scribe: plan.scribe, rng: Rng.of('doc', plan.id) });
  const edge = 1.1;
  const foot = key ? 0.42 : 0;
  const lines = v.lines.length;
  // Transliteration, where asked for, stands below each sign.
  const tall = set.height + (set.upright ? 0 : foot * lines);
  const unit = Math.min(64, 1180 / (set.width + 2 * edge), 1500 / (tall + 2 * edge));
  const r = new Raster(Math.ceil((set.width + 2 * edge) * unit), Math.ceil((tall + 2 * edge) * unit), GROUND[plan.support]);
  const ink: Colour = v.tool === 'pen' || v.tool === 'brush' ? [34, 26, 22] : [62, 42, 28];
  for (const s of set.signs) {
    const x = (edge + s.x) * unit;
    const y = (edge + s.y + (set.upright ? 0 : foot * s.line)) * unit;
    paint(r, s.glyph, x, y, s.size * unit, renderHints(s.tool).nib, ink);
    if (key && s.token.reading.t !== 'mark') r.text(Math.round(x), Math.round(y + s.size * unit + 3), letters(s.token.reading).normalize('NFD').replace(/[^\x20-\x7e]/g, '').slice(0, 12), [130, 30, 20]);
  }
  r.save(out);
  console.log(`\n${out}`);
}

export default {
  name: 'doc',
  summary: 'a document as it was written: --seed a --id 3997701, or --town 61 [--genre receipt] [--year 4400] [--pick 1] [--key] [--out file.png]',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const { planet, history, tongues, scripts } = loadScripts(seed);
    const writers = makeWriters(planet, history);
    const corpus = makeCorpus(writers, tongues, scripts);
    let id = num(args, 'id', -1);
    if (id < 0) {
      const genre = str(args, 'genre', '');
      const all = writers.plansOf(num(args, 'town', 107)).filter((p) => genre === '' || p.genre === genre);
      const year = num(args, 'year', -1);
      const some = year >= 0 ? all.slice().sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year) || a.id - b.id).slice(0, 12) : all;
      if (some.length === 0) throw new Error('Nothing of the kind was written there');
      id = Rng.of('doc', num(args, 'pick', 0)).pick(some).id;
    }
    const doc = corpus.doc(id);
    console.log(text(tongues, scripts, doc));
    const out = str(args, 'out', `out/doc-${seed}-${id}.png`);
    doc.versions.forEach((v, i) => picture(scripts, doc, v, args.key === 'true', i === 0 ? out : out.replace(/\.png$/, `-${i + 1}.png`)));
  },
} satisfies Command;
