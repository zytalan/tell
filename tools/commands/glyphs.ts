import { Rng } from '../../src/kernel/index.ts';
import { outline, type Nib } from '../../src/script/draw.ts';
import { PICT_NAMES, pictogram, PICTOGRAMS } from '../../src/script/pictograms.ts';
import { styleFor } from '../../src/script/style.ts';
import { renderHints } from '../../src/script/tools.ts';
import type { Glyph, Tool } from '../../src/script/types.ts';
import { hand, SignList } from '../../src/script/wear.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';

const INK: Colour = [28, 30, 33];
const PAPER: Colour = [232, 236, 231];
const FAINT: Colour = [120, 128, 124];
const POINT: Nib = { shape: 'round', width: 0.05, thin: 0.05, angle: 0, head: 0 };

/** Fill a glyph's inked shape with smooth edges; `size` is the height of its box in pixels. */
export function paint(r: Raster, glyph: Glyph, x: number, y: number, size: number, nib: Nib, colour: Colour = INK): void {
  const S = 4;
  const pad = Math.ceil(size * 0.15);
  const w = Math.ceil(glyph.width * size) + 2 * pad;
  const h = Math.ceil(size) + 2 * pad;
  const mask = new Uint8Array(w * S * h * S);
  for (const p of outline(glyph, nib)) {
    const n = p.length >> 1;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
      lo = Math.min(lo, p[i * 2 + 1]!);
      hi = Math.max(hi, p[i * 2 + 1]!);
    }
    const py = (v: number): number => (v * size + pad) * S;
    for (let j = Math.max(0, Math.floor(py(lo))); j <= Math.min(h * S - 1, Math.ceil(py(hi))); j++) {
      const yy = j + 0.5;
      const cuts: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const ya = py(p[i * 2 + 1]!), yb = py(p[k * 2 + 1]!);
        if (ya <= yy === yb <= yy) continue;
        const xa = (p[i * 2]! * size + pad) * S, xb = (p[k * 2]! * size + pad) * S;
        cuts.push([xa + ((yy - ya) / (yb - ya)) * (xb - xa), ya < yb ? 1 : -1]);
      }
      cuts.sort((a, b) => a[0] - b[0]);
      let wind = 0;
      for (let c = 0; c + 1 < cuts.length; c++) {
        wind += cuts[c]![1];
        if (wind === 0) continue;
        const a = Math.max(0, Math.ceil(cuts[c]![0] - 0.5)), b = Math.min(w * S - 1, cuts[c + 1]![0] - 0.5);
        for (let i = a; i <= b; i++) mask[j * w * S + i] = 1;
      }
    }
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let c = 0;
      for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) c += mask[(j * S + b) * w * S + i * S + a]!;
      if (c > 0) r.dot(Math.round(x) - pad + i, Math.round(y) - pad + j, colour, c / (S * S));
    }
}

function sheet(args: Args): void {
  const only = str(args, 'only', '');
  const names = (only ? only.split(',') : [...PICT_NAMES]).filter((n) => PICTOGRAMS[n]);
  const cell = num(args, 'cell', 96);
  const cols = num(args, 'cols', 12);
  const per = num(args, 'per', names.length || 1);
  const page = num(args, 'page', 0);
  const shown = names.slice(page * per, (page + 1) * per);
  const plain = args.plain === 'true';
  const items = shown.flatMap((n) => [
    { name: n, glyph: PICTOGRAMS[n]!.glyph },
    ...(args.variants === 'true' ? (PICTOGRAMS[n]!.variants ?? []).map((glyph, i) => ({ name: `${n} ${i + 2}`, glyph })) : []),
  ]);
  const gap = Math.round(cell * 0.32);
  const cw = cell + gap;
  const ch = cell + gap + 14;
  const r = new Raster(cols * cw + gap, Math.ceil(items.length / cols) * ch + gap, PAPER);
  items.forEach(({ name, glyph }, i) => {
    const x = gap + (i % cols) * cw;
    const y = gap + Math.floor(i / cols) * ch;
    paint(r, glyph, x + (cell - glyph.width * cell) / 2, y, cell, POINT);
    const label = plain ? String(page * per + i + 1) : name;
    r.text(x + cell / 2 - label.length * 3, y + cell + 6, label, FAINT);
  });
  const out = str(args, 'out', 'out/glyphs-pictograms.png');
  r.save(out);
  console.log(`${items.length} drawings, ${out}`);
}

const TOOLS: readonly Tool[] = ['reed-clay', 'point-clay', 'chisel', 'knife-wood', 'pen', 'brush', 'leaf-stylus'];

function toolOf(args: Args, key: string): Tool {
  const t = str(args, key, 'chisel');
  const found = TOOLS.find((k) => k === t || k.startsWith(t));
  if (!found) throw new Error(`No tool '${t}'. There are ${TOOLS.join(', ')}`);
  return found;
}

/** What people who begin to write need signs for: things, creatures, a few ideas. */
const COMMON = `ox sheep goat pig dog horse lion bird duck fish snake scorpion bee man woman child king god captive head eye ear mouth nose tooth
hand foot leg heart breast bone horn wing house door gate wall tower temple tent well granary town-in-a-ring jar bowl cup cauldron basket sack
bread meat beer-jar egg axe hammer knife plough sickle net hook spindle loom saw hoe bow arrow spear shield chariot boat sail wheel cart yoke
scales seal ingot ring tally robe cloth crown sandal comb drum harp knot rope staff sceptre crossed-sticks enter exit up down inside between
split join turn tree palm reed grain-ear flower leaf branch fruit vine seed sun moon-crescent star rain lightning cloud water mountain hill
river field canal road crossroads island fire torch altar tomb stone`.split(/\s+/);

interface Invented {
  list: SignList;
  names: string[];
  /** The drawing each sign began with. */
  first: Glyph[];
  at: (name: string) => number;
}

/** An invented script of `size` signs, among them the names in `must`. */
function invent(seed: string, tool: Tool, size: number, must: readonly string[] = []): Invented {
  const rng = Rng.of(seed, 'glyphs', tool);
  const rest = rng.fork('pick').shuffle(COMMON.filter((n) => !must.includes(n)));
  const names = [...must, ...rest].slice(0, Math.max(size, must.length));
  const list = new SignList({ tool, style: styleFor(tool, rng.fork('style')), year: 0 }, rng.fork('list'));
  const rank = rng.fork('rank').shuffle(names.map((_, i) => i));
  const first = names.map((n, i) => {
    const p = pictogram(n);
    if (!p) throw new Error(`No pictogram '${n}'`);
    // Variants are other ways to draw a thing, some of them close to letters already; for a sign one asks for, the picture.
    const g = i < must.length ? p.glyph : rng.fork('variant', n).pick([p.glyph, ...(p.variants ?? [])]);
    list.add(i, g, 0, 1 / (1 + rank[i]! * 0.06));
    return g;
  });
  return { list, names, first, at: (n) => names.indexOf(n) };
}

function evolution(args: Args): void {
  const seed = str(args, 'seed', 'x');
  const names = str(args, 'evolve', 'ox').split(',');
  const tools = args.tool ? [toolOf(args, 'tool')] : TOOLS;
  const years = num(args, 'years', 1500), step = num(args, 'step', 150);
  const cell = num(args, 'cell', 64);
  const cols = Math.floor(years / step) + 2;
  const left = 78;
  const r = new Raster(left + cols * (cell * 1.35) + 10, names.length * tools.length * (cell + 22) + 30, PAPER);
  for (let c = 1; c < cols; c++) r.text(left + c * cell * 1.35 + 8, 6, String((c - 1) * step), FAINT);
  let y = 24;
  for (const tool of tools) {
    const { list, first, at } = invent(seed, tool, num(args, 'size', 80), names);
    for (const n of names) {
      r.text(6, y + cell / 2 - 5, tools.length > 1 && names.length === 1 ? tool : n, FAINT);
      const nib = renderHints(tool).nib;
      const drawAt = (g: Glyph, c: number, with_: Nib): void => paint(r, g, left + (c + 0.5) * cell * 1.35 - (g.width * cell) / 2, y, cell, with_);
      drawAt(first[at(n)]!, 0, POINT);
      for (let c = 1; c < cols; c++) drawAt(list.glyph(at(n), (c - 1) * step), c, nib);
      y += cell + 22;
    }
  }
  const out = str(args, 'out', 'out/glyphs-evolve.png');
  r.save(out);
  console.log(out);
}

function script(args: Args): void {
  const tools = ['true', 'all'].includes(str(args, 'script', '')) ? TOOLS : str(args, 'script', '').split(',').map((t) => toolOf({ _: [], t }, 't'));
  const seed = str(args, 'seed', 'x');
  const cell = num(args, 'cell', 44), cols = num(args, 'cols', 20);
  const ages = str(args, 'ages', '0,500,1000').split(',').map(Number);
  const size = num(args, 'size', 80);
  const must = str(args, 'must', '') ? str(args, 'must', '').split(',') : [];
  const cw = Math.round(cell * 1.3), ch = Math.round(cell * 1.35);
  const block = Math.ceil(size / cols) * ch + 22;
  const r = new Raster(cols * cw + 16, tools.length * ages.length * block + 6, PAPER);
  tools.forEach((tool, t) => {
    const { list, names } = invent(seed, tool, size, must);
    const nib = renderHints(tool).nib;
    const started = performance.now();
    list.advance(Math.max(...ages));
    const spent = performance.now() - started;
    const counts = ages.map((age, a) => {
      const top = (t * ages.length + a) * block + 18;
      r.text(8, top - 13, `${tool}, year ${age}`, FAINT);
      let strokes = 0;
      names.forEach((_, i) => {
        const g = list.glyph(i, age);
        strokes += g.strokes.length;
        const s = Math.min(cell, (cw - 4) / g.width);
        paint(r, g, 8 + (i % cols) * cw + (cw - g.width * s) / 2, top + Math.floor(i / cols) * ch + (cell - s) / 2, s, nib);
      });
      return (strokes / names.length).toFixed(1);
    });
    console.log(`${tool}: ${names.length} signs worn in ${spent.toFixed(0)} ms; strokes a sign ${counts.join(', ')}`);
  });
  const out = str(args, 'out', `out/glyphs-${tools.length === 1 ? tools[0] : 'scripts'}.png`);
  r.save(out);
  console.log(out);
}

function hands(args: Args): void {
  const names = str(args, 'hands', 'ox').split(',');
  const tool = toolOf(args, 'tool');
  const cell = num(args, 'cell', 64);
  const { list, at } = invent(str(args, 'seed', 'x'), tool, 80, names);
  const year = num(args, 'year', 700);
  const nib = renderHints(tool).nib;
  const r = new Raster(13.4 * cell * 1.35 + 20, names.length * 3 * (cell + 10) + 24, PAPER);
  r.text(8, 6, `twelve scribes, careful to careless; three tries each (${tool}, year ${year})`, FAINT);
  names.forEach((n, k) => {
    const g = list.glyph(at(n), year);
    paint(r, g, 10, 26 + (k * 3 + 1) * (cell + 10), cell, nib);
    for (let h = 0; h < 12; h++)
      for (let t = 0; t < 3; t++) {
        const s = hand(g, { hand: `scribe ${h}`, care: 1 - h / 11, training: 0.9 }, Rng.of('try', h, t));
        paint(r, s, 10 + (h + 1) * cell * 1.35, 26 + (k * 3 + t) * (cell + 10), cell, nib);
      }
  });
  const out = str(args, 'out', 'out/glyphs-hands.png');
  r.save(out);
  console.log(out);
}

const command: Command = {
  name: 'glyphs',
  summary: 'draw signs: --sheet, --evolve ox,sun [--tool pen], --script chisel, --hands ox [--tool pen] [--seed x]',
  run(args) {
    if (args.evolve) evolution(args);
    else if (args.script) script(args);
    else if (args.hands) hands(args);
    else sheet(args);
  },
};

export default command;
