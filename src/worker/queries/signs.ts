/**
 * The signs of a script as they were drawn: some of them through the ages, all of them in one year, and the figures. To
 * draw them a script has to be written again generation by generation, so they are asked for by themselves.
 */
import { needsOf, sorted } from '../../script/sounds.ts';
import { writeNumber } from '../../script/numerals.ts';
import { kindIn } from '../../script/draft.ts';
import type { Script, Sign } from '../../script/types.ts';
import { scholar } from '../../tongue/phon/index.ts';
import { FIELD, indexOf } from '../../tongue/tables.ts';
import type { World } from '../../world.ts';
import { count, grouped, inWords } from './prose.ts';
import { patient, type Steps } from './query.ts';
import { rowOf } from './relics.ts';
import { listed, rich, type Part, type Rich, type SignCell } from './rich.ts';
import { gloss, Teller } from './teller.ts';
import { ancestry, forebears, inForce, isAlive, readAs, shows, signIn, soundsFor, speaks, strokesOf, TOOL, toolIn, wearing, wordsFor } from './writing.ts';

/** As many times as fit side by side on a large sheet; the page takes fewer where there is less room. */
const COLUMNS = 8;
const ROWS = 14;

/** Pictures in which one recognises something at once. */
const CLEAR = new Set(['body', 'herding', 'beasts', 'hunting', 'plants', 'house', 'vessels', 'water', 'sky', 'land', 'people', 'craft', 'travel', 'cloth', 'farming', 'food', 'war', 'trade', 'fire']);

interface Stop {
  script: Script;
  year: number;
  /** The first of its script. */
  first: boolean;
}

/** The years in which every script of the line began, the last one, and years between them where the longest time passes. */
function stops(line: readonly Script[]): Stop[] {
  const own = line.at(-1)!;
  const out: Stop[] = line.map((script) => ({ script, year: script.born, first: true }));
  out.push({ script: own, year: own.died - 1, first: false });
  while (out.length < COLUMNS) {
    let at = 1;
    for (let i = 2; i < out.length; i++) if (out[i]!.year - out[i - 1]!.year > out[at]!.year - out[at - 1]!.year) at = i;
    const [a, b] = [out[at - 1]!, out[at]!];
    if (b.year - a.year < 100) break;
    out.splice(at, 0, { script: a.script, year: Math.round((a.year + b.year) / 50) * 25, first: false });
  }
  return out;
}

/** What a sign and its forebears looked like at each stop. */
const through = (w: World, x: Sign, at: readonly Stop[]): { sign: Sign; year: number }[] | undefined => {
  const line = ancestry(w, x);
  const found = at.map((s) => ({ sign: line.findLast((y) => y.script === s.script.id && isAlive(y, s.year)), year: s.year }));
  return found.every((f) => f.sign) ? (found as { sign: Sign; year: number }[]) : undefined;
};

/** From picture to letter: the same signs in several years. */
function shapes(t: Teller, s: Script): Part {
  const w = t.world;
  const line = forebears(w, s);
  const at = stops(line);
  const last = s.died - 1;
  const rows = s.signs
    .filter((x) => isAlive(x, last) && speaks(x, last))
    .map((x) => {
      const root = ancestry(w, x)[0]!;
      const { origin } = root;
      const clear = origin.t === 'picture' && CLEAR.has(FIELD[indexOf(origin.concept)] ?? '');
      return { x, root, score: (origin.t === 'picture' ? 1 : 0) + (clear ? 1 : 0) + x.use };
    })
    .sort((a, b) => b.score - a.score);
  const chosen: { x: Sign; root: Sign; steps: { sign: Sign; year: number }[] }[] = [];
  for (const { x, root } of rows) {
    if (chosen.length >= ROWS) break;
    if (chosen.some((c) => c.root === root)) continue;
    // A sign that came in later has no older forms to show, but where all of them did, it has to do.
    const steps = through(w, x, at);
    if (steps) chosen.push({ x, root, steps });
  }
  const place = new Map(s.order.map((id, i) => [id, i]));
  chosen.sort((a, b) => place.get(a.x.id)! - place.get(b.x.id)!);

  const text: Rich[] = [];
  if (chosen.length > 2) {
    const mean = (k: number): number => chosen.reduce((n, c) => n + strokesOf(w, c.steps[k]!.sign, c.steps[k]!.year), 0) / chosen.length;
    const [before, after] = [Math.round(mean(0)), Math.round(mean(at.length - 1))];
    if (before !== after) text.push([`${line.length > 1 ? 'The first of these drawings' : 'At first these signs'} took ${count(before, 'stroke')} on average, the last ${line.length > 1 ? 'ones ' : ''}${inWords(after)}.`]);
  }
  text.push(...hands(s));
  return {
    t: 'shapes',
    head: line.length > 1 && chosen.some((c) => shows(c.root)) ? 'From picture to letter' : 'How the signs changed',
    columns: at.map((p) => ({ year: p.year, tool: TOOL[toolIn(p.script, p.year)].short, ...(p.first ? { script: t.script(p.script.id) } : {}) })),
    rows: chosen.map(({ x, root, steps }) => ({
      sign: t.sign(x.id, last),
      first: shows(root)?.replace(/-/g, ' ') ?? (root.origin.t === 'invented' ? 'made up' : 'put together'),
      glyphs: steps.map((p) => signIn(w, p.sign, p.year)),
    })),
    show: 8, text,
  };
}

/** What each tool makes of a line. */
const BENDS: Partial<Record<ReturnType<typeof toolIn>, string>> = {
  'reed-clay': 'and a reed cannot draw a curve: it leaves wedges',
  chisel: 'and stone asks for straight lines',
  'knife-wood': 'and a knife will not run along the grain',
  pen: 'and ink runs round every corner',
  brush: 'and a brush swells and thins with the hand',
  'leaf-stylus': 'and a straight line would split the leaf, so that everything turned round',
};

/** The changes of the stuff that was written on, which changed the signs more than time did. */
function hands(s: Script): Rich[] {
  return s.tool.slice(1).map((x): Rich => [`From ${x.from} on the signs were ${TOOL[x.tool].done}${BENDS[x.tool] ? `, ${BENDS[x.tool]}` : ''}.`]);
}

// ---------------------------------------------------------------------------------------------------------------
// All of them
// ---------------------------------------------------------------------------------------------------------------

/** What a sign is read as, short enough to stand under it. */
export function under(x: Sign, year: number): { sounds: string; words: string } {
  const sounds = soundsFor(x, year).slice(0, 3).map((r) => (r.reading.t === 'sound' ? (r.reading.form === '' ? '\u2013' : scholar(r.reading.form)) : ''));
  const words = wordsFor(x, year).slice(0, sounds.length > 0 ? 1 : 2).map(gloss);
  const other = readAs(x, year).flatMap(({ reading: r }) => (r.t === 'class' && words.length === 0 ? [gloss(r.field)] : r.t === 'num' ? [String(r.n)] : []));
  return { sounds: sounds.join(' '), words: [...words, ...other.slice(0, 1)].join(', ') };
}

const cell = (t: Teller, x: Sign, year: number): SignCell => ({ ref: t.sign(x.id, year), glyph: signIn(t.world, x, year), ...under(x, year) });

function table(t: Teller, s: Script, year: number): Part {
  const w = t.world;
  const kind = kindIn(s, year);
  const letters = kind === 'abjad' || kind === 'abugida' || kind === 'alphabet';
  const names = {
    sounds: kind === 'abugida' ? 'Consonants, each with the vowel it has when nothing else is said' : kind === 'abjad' ? 'Consonants' : letters ? 'Letters' : kind === 'logosyllabic' ? 'For syllables, and most of them for words as well' : 'For syllables',
    marks: 'Marks that change the vowel',
    words: kind === 'proto' ? 'Pictures of things' : 'For whole words',
    classes: 'Not read aloud: they tell what kind of thing the word beside them means',
  };
  const groups: Record<keyof typeof names, Sign[]> = { sounds: [], marks: [], words: [], classes: [] };
  for (const id of s.order) {
    const x = w.scripts.sign(id);
    if (!isAlive(x, year)) continue;
    const kinds = new Set(readAs(x, year).map((r) => r.reading.t));
    if (x.mark !== undefined) groups.marks.push(x);
    else if (kinds.has('sound')) groups.sounds.push(x);
    else if (kinds.has('word')) groups.words.push(x);
    else if (kinds.has('class')) groups.classes.push(x);
  }
  const all = Object.values(groups).reduce((n, g) => n + g.length, 0);
  const text: Rich[] = [[`As they were written in ${year}, in the order in which they were learned.`]];
  const gaps = lacking(w, s, year, letters);
  if (gaps) text.push(gaps);
  return {
    t: 'signs', head: `The ${grouped(all)} signs`, text, show: 60,
    groups: (Object.keys(names) as (keyof typeof names)[]).filter((k) => groups[k].length > 0).map((k) => ({ name: names[k], signs: groups[k].map((x) => cell(t, x, year)) })),
  };
}

/** What the script has no sign for in the language of those who kept it, by how often one would need it. */
function lacking(w: World, s: Script, year: number, letters: boolean): Rich | undefined {
  const keeper = inForce(s.keepers, year);
  if (!keeper || kindIn(s, year) === 'proto') return undefined;
  const needs = needsOf(w.tongues.speech(keeper.lect, keeper.soundsOf));
  const have = new Set(s.signs.filter((x) => isAlive(x, year)).flatMap((x) => soundsFor(x, year).map((r) => (r.reading.t === 'sound' ? r.reading.form : ''))));
  const all = sorted(letters ? needs.single : needs.open);
  const lacks = all.filter(([f]) => !have.has(f));
  const total = all.reduce((n, [, v]) => n + v, 0);
  const share = lacks.reduce((n, [, v]) => n + v, 0) / Math.max(1e-9, total);
  if (lacks.length === 0 || share < 0.02) return undefined;
  const what = letters ? 'sounds' : 'syllables';
  const named = lacks.slice(0, 6).map(([f]) => ({ ipa: scholar(f) }));
  return rich`Of every hundred ${what} of the language ${Math.round(share * 100)} have no sign of their own: ${lacks.length > named.length ? listed([...named, count(lacks.length - named.length, 'other')]) : listed(named)}. ${letters ? 'Whoever reads has to know the word.' : 'They are written with the sign for one that sounds like them.'}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------------------------------------------

function figures(t: Teller, s: Script, year: number): Part | undefined {
  const w = t.world;
  const { numerals: n } = s;
  const units = n.units.filter((u) => isAlive(w.scripts.sign(u.sign), year));
  if (units.length === 0) return undefined;
  const text: Rich[] = [];
  const base = n.base === 10 ? 'tens' : n.base === 20 ? 'twenties' : `bundles of ${inWords(n.base)}`;
  if (n.kind === 'additive') text.push([`They counted in ${base}. A sign is written as often as it is needed${n.order === 'big-first' ? ', the greatest first' : ', the smallest first'}.`]);
  else if (n.kind === 'multiplicative') text.push([`They counted in ${base}. Before the sign for ${n.base} stands how many of them are meant.`]);
  else text.push([`They counted in ${base}. A figure counts ${inWords(n.base)} times as much as the same one in the next place${units.some((u) => u.n === 0) ? ', and an empty place has a sign of its own' : ''}.`]);
  const glyph = new Map(units.map((u) => [u.sign, signIn(w, w.scripts.sign(u.sign), year)]));
  const sample = (v: number, label = String(v)) => ({ n: label, glyphs: writeNumber(v, n).flatMap((x) => (glyph.has(x.sign) ? [glyph.get(x.sign)!] : [])) });
  return { t: 'figures', head: 'Numbers', units: units.map((u) => ({ n: u.n, sign: t.sign(u.sign, year), glyph: glyph.get(u.sign)! })), samples: [sample(7), sample(46), sample(365), sample(year)], text };
}

export const signs = patient('scripts', function* (w: World, { script, year }: { script: number; year: number }): Steps<Part[]> {
  const t = new Teller(w, year);
  const s = w.scripts.scripts[script]!;
  const when = Math.max(s.born, Math.min(year, s.died - 1));
  const out: Part[] = [];
  yield* wearing(w, s, s.died - 1);
  out.push(shapes(t, s));
  yield { value: [...out], doing: 'The row is being looked for in which children learnt the signs.' };
  const row = rowOf(t, s, when);
  if (row) out.push(row);
  yield { value: [...out], doing: 'All the signs are being drawn.' };
  // One after the other: a script can have some hundreds of them.
  for (const x of s.signs)
    if (isAlive(x, when)) {
      signIn(w, x, when);
      yield;
    }
  out.push(table(t, s, when));
  const numbers = figures(t, s, when);
  return numbers ? [...out, numbers] : out;
});
