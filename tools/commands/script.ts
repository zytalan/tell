/** The writing systems of a world: who had them from whom, and one of them sign by sign. */
import { renderHints } from '../../src/script/tools.ts';
import type { Cadmus, Script, Sign, SignReading, Tool } from '../../src/script/index.ts';
import type { Babel } from '../../src/tongue/index.ts';
import { describe, distance } from '../../src/script/compare.ts';
import { isGoods, isPictured } from '../../src/script/goods.ts';
import { picturesWith } from '../../src/script/shapes.ts';
import { needsOf, sorted } from '../../src/script/sounds.ts';
import { scholar } from '../../src/tongue/phon/index.ts';
import { num, str, type Command } from '../args.ts';
import { Raster } from '../raster.ts';
import { ascii, letters, loadScripts, meaning, pedigree } from '../scripts.ts';
import { columns, lectName } from '../tongues.ts';
import { paint } from './glyphs.ts';

const PAPER = [250, 246, 236] as const;
const FAINT = [140, 128, 110] as const;
const INK = [40, 30, 24] as const;
const RED = [150, 60, 40] as const;

const alive = (s: Script, year: number): Sign[] => s.signs.filter((x) => x.born <= year && (x.died < 0 || year < x.died));
const now = (x: Sign, year: number): SignReading[] => x.readings.filter((r) => r.from <= year && year < r.to);
const inForce = <T extends { from: number }>(list: readonly T[], year: number): T => list.filter((x) => x.from <= year).at(-1) ?? list[0]!;
/** Signs for words and sounds: figures, pictures of wares and dots between words do not count. */
const real = (s: Script, year: number): number => alive(s, year).filter((x) => now(x, year).some((r) => r.reading.t !== 'num' && r.reading.t !== 'mark' && r.reading.t !== 'goods')).length;
const wares = (s: Script, year: number): number => alive(s, year).filter(isGoods).length;

function family(t: Babel, c: Cadmus): string {
  const lines: string[] = [];
  const show = (s: Script, depth: number): void => {
    const w = t.history.traditions[s.tradition]!;
    const how = { invented: 'invented', borrowed: 'taken over', stimulated: 'thought up after a glimpse', reformed: 'set right' }[w.how];
    lines.push(`${'   '.repeat(depth)}${s.id}  ${how} for ${w.purpose} by the ${lectName(t, s.lect)}, ${s.born} to ${s.died}`);
    const pad = '   '.repeat(depth) + '     ';
    lines.push(`${pad}${s.kind.map((k) => `${k.kind} from ${k.from} (${real(s, k.from)} signs)`).join(', ')}; at the end ${real(s, s.died - 1)} signs${wares(s, s.died - 1) > 0 ? ` and ${wares(s, s.died - 1)} pictures of wares` : ''}`);
    lines.push(`${pad}${s.tool.map((x) => `${x.tool} ${x.from}`).join(', ')}${s.second ? `; ${s.second.tool} beside it from ${s.second.from}` : ''}; ${s.direction.map((d) => `${d.dir} ${d.from}`).join(', ')}; words parted by ${s.divider.map((d) => `${d.mark} ${d.from}`).join(', ')}; figures ${s.numerals.kind}, by ${s.numerals.base}`);
    lines.push(`${pad}written in ${new Set(s.standards.map((x) => x.lect)).size} languages, spelling fixed ${s.standards.length} times, for the people who keep it in ${s.keepers.map((k) => k.from).join(', ')}`);
    for (const x of c.scripts) if (x.parent === s.id) show(x, depth + 1);
  };
  for (const s of c.scripts) if (s.parent < 0) show(s, 0);
  return lines.join('\n');
}

/** Why a sign says what it says, in a few words. */
export function cause(r: SignReading): string {
  const w = r.why;
  if (!w) return '';
  switch (w.t) {
    case 'picture':
      return '';
    case 'rebus':
      return `${w.part === 'whole' ? '' : w.part === 'syllable' ? 'begins ' : 'first sound of '}${scholar(w.word)} '${w.concept}'`;
    case 'heard':
      return r.reading.t === 'sound' && w.as !== r.reading.form ? `they said ${scholar(w.as) || '-'}` : '';
    case 'near':
      return `next to ${scholar(w.to)}`;
    case 'shifted':
      return `was ${scholar(w.was)}`;
    case 'set':
      return '';
  }
}

function picture(c: Cadmus, s: Script, years: readonly number[], cell: number, page: number, tool: Tool | undefined, out: string): void {
  const signs = s.order.map((id) => c.sign(id)).filter((x) => years.some((y) => alive(s, y).includes(x)));
  const cols = Math.max(1, Math.floor(1190 / (years.length * (cell + 6) + 22)));
  const w = Math.floor(1190 / cols);
  const h = cell + 46;
  const per = cols * Math.floor(1500 / h);
  const shown = signs.slice(page * per, (page + 1) * per);
  const r = new Raster(1200, Math.ceil(shown.length / cols) * h + 26, PAPER);
  r.text(8, 6, `script ${s.id}, ${s.kind.map((k) => k.kind).join(', then ')}, in ${years.join(', ')}; ${signs.length} signs${signs.length > per ? `, page ${page} of ${Math.ceil(signs.length / per)}` : ''}`, FAINT);
  shown.forEach((x, i) => {
    const x0 = 8 + (i % cols) * w;
    const y0 = 24 + Math.floor(i / cols) * h;
    years.forEach((y, k) => {
      if (!alive(s, y).includes(x)) return;
      const usual = tool ?? inForce(s.tool, y).tool;
      const t = isGoods(x) ? picturesWith(usual) : usual;
      const g = c.glyph(x.id, y, t);
      const scale = Math.min(1, 1.05 / g.width);
      paint(r, g, x0 + k * (cell + 6) + (cell - g.width * scale * cell) / 2, y0 + ((1 - scale) * cell) / 2, cell * scale, renderHints(t).nib, INK);
    });
    const at = years.filter((y) => alive(s, y).includes(x));
    const last = at[at.length - 1]!;
    const wide = Math.floor((w - 6) / 6);
    const sounds = now(x, last).flatMap((q) => (q.reading.t === 'sound' ? [ascii(q.reading.form) || '-'] : []));
    const words = now(x, last).flatMap((q) => (q.reading.t === 'word' ? [q.reading.concept] : q.reading.t === 'goods' ? [q.reading.concept.toUpperCase()] : q.reading.t === 'class' ? [`(${q.reading.field})`] : q.reading.t === 'num' ? [String(q.reading.n)] : q.reading.t === 'mark' ? [q.reading.what === 'total' ? 'total' : 'divider'] : []));
    r.text(x0, y0 + cell + 6, [sounds.join(' '), x.name ? `"${ascii(x.name)}"` : ''].join(' ').slice(0, wide), RED);
    r.text(x0 + (sounds.length > 0 ? sounds.join(' ').length * 6 + 6 + (x.name ? ascii(x.name).length * 6 + 18 : 0) : 0), y0 + cell + 6, words.join(', ').slice(0, Math.max(0, wide - sounds.join(' ').length - 1)), INK);
    r.text(x0, y0 + cell + 19, `${x.id} ${pedigree(c, x).replace(/[^\x20-\x7e]/g, '')}`.slice(0, wide), FAINT);
  });
  r.save(out);
  console.log(`${shown.length} signs drawn, ${out}`);
}

function one(t: Babel, c: Cadmus, s: Script, year: number): void {
  const signs = s.order.map((id) => c.sign(id)).filter((x) => alive(s, year).includes(x));
  const rows = signs.map((x) => {
    const rs = now(x, year);
    const sounds = rs.filter((r) => r.reading.t === 'sound');
    const others = rs.filter((r) => r.reading.t !== 'sound');
    return [String(x.id), sounds.map((r) => letters(r.reading)).join(' '), others.map((r) => letters(r.reading)).join(' '), x.name ? scholar(x.name) : '', pedigree(c, x) + (x.mark ? `, ${x.mark}` : ''), sounds.map(cause).filter(Boolean).join('; ')];
  });
  console.log(`Signs in ${year}\n` + columns(rows));
  const tool = picturesWith(inForce(s.tool, year).tool);
  const drawn = signs
    .filter((x) => isPictured(x, c.sign))
    .map((x) => ({ ware: x.readings.flatMap((r) => (r.reading.t === 'goods' || r.reading.t === 'word' ? [r.reading.concept] : []))[0]!, d: distance(describe(c.picture(x.id, x.born, tool)), describe(c.picture(x.id, year, tool))) }))
    .sort((a, b) => a.d - b.d);
  if (drawn.length > 0) console.log(`\nPictures of wares against their first drawing (0.25: two hands, 0.35: hard to know again): ${drawn[drawn.length >> 1]!.d.toFixed(2)} in the middle, at worst ${drawn.slice(-4).map((x) => `${x.ware} ${x.d.toFixed(2)}`).join(', ')}`);
  const habits = s.habits;
  console.log(`\nHabits: closing consonants ${habits.coda}, mute vowel ${typeof habits.dummy === 'number' ? scholar(String.fromCharCode(habits.dummy)) : habits.dummy}, vowels ${habits.vowels}, long vowels ${habits.length}, double consonants ${habits.doubled}, class signs ${habits.classes ?? 'none'}`);
  console.log(`Spelling: ${s.standards.map((x) => `${lectName(t, x.lect)} as in ${x.soundsOf}`).slice(0, 12).join('; ')}${s.standards.length > 12 ? ` and ${s.standards.length - 12} more` : ''}`);
  const keeper = inForce(s.keepers, year);
  if (!keeper) return;
  const needs = needsOf(t.speech(keeper.lect, keeper.soundsOf));
  const have = new Set(signs.flatMap((x) => now(x, year).flatMap((r) => (r.reading.t === 'sound' ? [r.reading.form] : []))));
  const letters_ = !['logosyllabic', 'syllabary'].includes(inForce(s.kind, year).kind) || habits.vowels === 'none';
  const lacks = sorted(letters_ ? needs.single : needs.open).filter(([f]) => !have.has(f));
  console.log(`Without a sign of their own in the ${lectName(t, keeper.lect)} of ${keeper.soundsOf}: ${lacks.slice(0, 24).map(([f, w]) => `${scholar(f)} ${(100 * w).toFixed(1)}%`).join(', ') || 'none'}`);
}

export default {
  name: 'script',
  summary: 'writing systems: --seed a [--id 3 [--year 4500] [--years 3850,5000,6100] [--cell 40] [--page 0] [--tool pen] [--out file.png]] [--trace 1234]',
  run(args) {
    const seed = str(args, 'seed', 'a');
    const { tongues, scripts: c } = loadScripts(seed);
    const trace = num(args, 'trace', -1);
    if (trace >= 0) {
      // A sign and all its forebears.
      for (let x: Sign | undefined = c.sign(trace); x; x = x.origin.t === 'borrowed' ? c.sign(x.origin.of) : undefined) {
        const s = c.scripts[x.script]!;
        console.log(`sign ${x.id} of script ${s.id} (${lectName(tongues, s.lect)}), from ${x.born}${x.died < 0 ? '' : ` to ${x.died}`}: ${pedigree(c, x)}${x.name ? `, called ${scholar(x.name)}` : ''}`);
        for (const r of x.readings) console.log(`   ${r.from}${r.to === Infinity ? '' : `-${r.to}`}  ${letters(r.reading)}  ${cause(r)}`);
      }
      return;
    }
    const id = num(args, 'id', -1);
    if (id < 0) {
      console.log(family(tongues, c));
      return;
    }
    const s = c.scripts[id]!;
    const years = args.years ? str(args, 'years', '').split(',').map(Number) : [s.born, Math.round((s.born + s.died) / 2), s.died - 1];
    one(tongues, c, s, num(args, 'year', years[years.length - 1]!));
    const tool = args.tool ? (str(args, 'tool', '') as Tool) : undefined;
    picture(c, s, years, num(args, 'cell', real(s, years.at(-1)!) > 120 ? 34 : 48), num(args, 'page', 0), tool, str(args, 'out', `out/script-${seed}-${id}.png`));
  },
} satisfies Command;

export { meaning };
