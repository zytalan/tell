import { outline, type Nib } from '../../src/script/draw.ts';
import { PICT_NAMES, PICTOGRAMS } from '../../src/script/pictograms.ts';
import type { Glyph } from '../../src/script/types.ts';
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

const command: Command = {
  name: 'glyphs',
  summary: 'draw signs: --sheet, --evolve ox,sun --seed x, --hands ox',
  run(args) {
    sheet(args);
  },
};

export default command;
