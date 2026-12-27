/** One sign: from the first picture through every script that took it over to the last time it was written. */
import type { Script, Sign, SignReading } from '../../../script/types.ts';
import { scholar } from '../../../tongue/phon/index.ts';
import { indexOf } from '../../../tongue/tables.ts';
import type { World } from '../../../world.ts';
import { grouped, inWords, upper } from '../prose.ts';
import { glue, listed, rich, type Bit, type Part, type Ref, type Rich, type SheetModel, type SignCell, type SignStage } from '../rich.ts';
import { patient, type Steps } from '../query.ts';
import { under } from '../signs.ts';
import { gloss, Teller, wordId } from '../teller.ts';
import { ancestry, isAlive, lastOf, offspring, picture, readAs, shows, signIn, soundsFor, speaks, strokesOf, TOOL, toolIn, wearing, wordsFor } from '../writing.ts';
import { placeOf } from './places.ts';

const HOW = { stroke: 'with a stroke added', dot: 'with a dot added', turned: 'turned round', doubled: 'written double', cut: 'with a part left off' };
const WHERE = { above: 'above', below: 'below', after: 'after' };

/** After so many years without anything else to tell, a sign is shown once more: it has gone on wearing down. */
const LONG = 320;

const scriptOf = (w: World, x: Sign): Script => w.scripts.scripts[x.script]!;
const said = (form: string): Bit => ({ cite: form === '' ? '\u2013' : scholar(form) });
const quote = (c: string): string => `\u201c${gloss(c)}\u201d`;

export function signSheet(t: Teller, id: number): SheetModel {
  const w = t.world;
  const x = w.scripts.sign(id);
  const s = scriptOf(w, x);
  const last = lastOf(w, x);
  const when = Math.max(x.born, Math.min(t.year, last));
  const own = t.sign(id, when);
  const line = ancestry(w, x);

  const parts: Part[] = [
    { t: 'later', head: headOf(x, line), ask: { query: 'strokes', args: { sign: id, year: t.year } } },
    { t: 'later', head: 'Texts in which it stands', ask: { query: 'standsIn', args: { sign: id } } },
  ];

  const place = placeOf(w, [...new Set(line.map((y) => w.history.settlements[w.history.traditions[scriptOf(w, y).tradition]!.at]!.cell))], 2400);
  const title = titleOf(t, x, own, when);
  return { kind: 'sign', id, title, ...(title === `The sign ${own.text}` ? { cite: own.text } : {}), opening: opening(t, x, line, when), parts, ...(place ? { place } : {}), life: [x.born, last + 1] };
}

const headOf = (x: Sign, line: readonly Sign[]): string => (line.length > 1 || shows(x) ? 'From the first drawing to the last' : 'How it was written');

/** How it was drawn from the first time to the last, and what else came of the same drawing. */
export const strokes = patient('scripts', function* (w: World, { sign, year }: { sign: number; year: number }): Steps<Part[]> {
  const t = new Teller(w, year);
  const x = w.scripts.sign(sign);
  const line = ancestry(w, x);
  yield* wearing(w, scriptOf(w, x), lastOf(w, x));
  const own: Part = { t: 'strokes', head: headOf(x, line), rows: stages(t, line), text: [] };
  yield { value: [own], doing: 'Its kin are being looked for.' };
  return [own, ...kindred(t, x, line)];
});

function titleOf(t: Teller, x: Sign, own: Ref, year: number): string {
  const r = readAs(x, year)[0]?.reading;
  if (r?.t === 'num') return `The figure ${own.text}`;
  if (r?.t === 'class' && !soundsFor(x, year).length && !wordsFor(x, year).length) return `The sign for all that has to do with ${own.text}`;
  return own.caps ? `The sign for \u201c${own.text}\u201d` : own.text === 'no vowel' ? 'The mark for no vowel' : r?.t === 'mark' ? 'The mark between words' : `The sign ${own.text}`;
}

function opening(t: Teller, x: Sign, line: readonly Sign[], year: number): Rich[] {
  const w = t.world;
  const s = scriptOf(w, x);
  const sounds = soundsFor(x, year).flatMap((r) => (r.reading.t === 'sound' && r.reading.form !== '' ? [said(r.reading.form)] : []));
  const words = wordsFor(x, year).map(quote);
  const first = readAs(x, year)[0]?.reading;
  // Figures are counted apart: they are learned with the numbers.
  const figure = first?.t === 'num';
  const beside = s.order.map((y) => w.scripts.sign(y)).filter((y) => isAlive(y, year) && (figure ? readAs(y, year)[0]?.reading.t === 'num' : speaks(y, year)));
  const does =
    first?.t === 'num' ? rich`It stands for the number ${grouped(first.n)}`
    : first?.t === 'mark' ? ['It stands between two words']
    : first?.t === 'class' && sounds.length === 0 && words.length === 0 ? rich`It is not read aloud: it stands beside words to tell that they have to do with ${gloss(first.field)}`
    : sounds.length > 0 ? rich`It stands for the ${sounds.length === 1 ? 'sound' : 'sounds'} ${listed(sounds.slice(0, 5))}${words.length > 0 ? rich`, and for the ${words.length === 1 ? 'word' : 'words'} ${listed(words.slice(0, 5))}` : ''}`
    : rich`It stands for the ${words.length === 1 ? 'word' : 'words'} ${listed(words.slice(0, 6), 'or')}`;
  const out: Rich[] = [glue(rich`One of the ${inWords(beside.length)} ${figure ? 'figures' : 'signs'} of ${t.script(s.id)} in ${year}. `, does, '.')];
  const nth = beside.indexOf(x) + 1;
  if (x.name) out.push(rich`It is called ${said(x.name)}, and children learned it as number ${nth}.`);
  const root = line[0]!;
  const drawn = shows(root);
  if (line.length > 1 && drawn) out.push(rich`${upper(inWords(year - root.born))} years earlier it had been ${picture(root)}.`);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Its way
// ---------------------------------------------------------------------------------------------------------------

/** Every stage of the line: how it came about, what changed its reading, the tools, and how it had worn down in between. */
function stages(t: Teller, line: readonly Sign[]): SignStage[] {
  const w = t.world;
  const out: SignStage[] = [];
  let tool = '';
  let shape = '';
  const push = (x: Sign, year: number, text: Rich, border = false, told = false): void => {
    const s = scriptOf(w, x);
    const glyph = signIn(w, x, year);
    const now = TOOL[toolIn(s, year)].short;
    out.push({ year, glyph, tool: now === tool || told ? '' : now, ...(border ? { border: t.script(s.id) } : {}), text });
    [tool, shape] = [now, glyph.d];
  };
  line.forEach((x, i) => {
    const s = scriptOf(w, x);
    const next = line[i + 1];
    const until = next ? next.born : lastOf(w, x);
    push(x, x.born, birth(t, x), i === 0 || line[i - 1]!.script !== x.script);
    const marks = new Map<number, Rich[]>();
    const add = (year: number, text: Rich): void => void marks.set(year, [...(marks.get(year) ?? []), text]);
    for (const y of new Set(x.readings.map((r) => r.from))) if (y > x.born && y < until) add(y, turned(t, x, y));
    // The new tool shows a while after it came into use.
    for (const y of s.tool) if (y.from > x.born && y.from < until) add(Math.min(until, y.from + 25), [`now ${TOOL[y.tool].done}`]);
    let before = x.born;
    let seen = x.born;
    const years = [...marks.keys(), until].sort((a, b) => a - b);
    for (const year of years) {
      const steps = Math.floor((year - before) / LONG);
      for (let k = 1; k <= steps; k++) {
        const y = Math.round((before + ((year - before) * k) / (steps + 1)) / 25) * 25;
        if (y <= before || y >= year || signIn(w, x, y).d === shape) continue;
        push(x, y, worn(w, x, seen, y));
        seen = y;
      }
      const text = marks.get(year);
      if (text) push(x, year, glue(...text.flatMap((y, i) => (i > 0 ? ['; ', y] : [y]))), false, true);
      else if (!next) push(x, year, final(w, x));
      before = seen = year;
    }
  });
  return out;
}

/** How it had changed when nothing else had. */
function worn(w: World, x: Sign, before: number, year: number): Rich {
  const [a, b] = [strokesOf(w, x, before), strokesOf(w, x, year)];
  return [b < a ? `worn down: ${inWords(b)} ${b === 1 ? 'stroke' : 'strokes'} instead of ${inWords(a)}` : 'as it was written then'];
}

function final(w: World, x: Sign): Rich {
  const s = scriptOf(w, x);
  if (x.died >= 0) return ['the last time it was written; after that others did its work'];
  return [w.history.traditions[s.tradition]!.ended < 0 ? 'as it is written now' : 'as it was last written'];
}

/** How a sign came into its script, and what for. */
function birth(t: Teller, x: Sign): Rich {
  const w = t.world;
  const s = scriptOf(w, x);
  const now = readAs(x, x.born);
  const words = now.flatMap((r) => (r.reading.t === 'word' ? [quote(r.reading.concept)] : []));
  const figure = now.find((r) => r.reading.t === 'num')?.reading;
  const purpose = figure?.t === 'num' ? rich`for the number ${grouped(figure.n)}` : words.length > 0 ? rich`for ${listed(words.slice(0, 4), 'or')}` : undefined;
  const { origin: o } = x;
  switch (o.t) {
    case 'picture':
      return rich`${picture(x)}${purpose ? rich`, ${purpose}` : ''}${sayings(t, x, now)}`;
    case 'compound':
      return rich`put together from the signs ${listed(o.parts.map((p) => t.sign(p, x.born)))}${purpose ? rich`, ${purpose}` : ''}${sayings(t, x, now)}`;
    case 'modified':
      return rich`the sign ${t.sign(o.of, x.born)} ${HOW[o.how]}${sayings(t, x, now)}${purpose && !now.some((r) => r.reading.t === 'sound') ? rich`, ${purpose}` : ''}`;
    case 'tally':
      return figure ? rich`strokes for counting, ${purpose}` : ['a mark to keep the words apart'];
    case 'invented': {
      if (x.mark) return rich`made up: a mark that is put ${WHERE[x.mark]} the sign before it${sayings(t, x, now)}`;
      return rich`made up, like most signs of this script${figure ? rich`, ${purpose}` : sayings(t, x, now)}`;
    }
    case 'borrowed': {
      const people = t.people(s.comm);
      const heard = now.filter((r) => r.reading.t === 'sound');
      return figure?.t === 'num' ? rich`taken over by the ${people} with its number, ${grouped(figure.n)}` : rich`taken over by the ${people}${sayings(t, x, heard)}${words.length > 0 ? rich`${heard.length > 0 ? ', and still ' : ', still '}${purpose}` : ''}`;
    }
  }
}

/** How a sound follows from the word for the thing drawn. */
function rebus(t: Teller, x: Sign, r: SignReading): Rich {
  if (r.why?.t !== 'rebus' || r.reading.t !== 'sound') return [];
  const { concept, word, part } = r.why;
  const { form } = r.reading;
  const s = scriptOf(t.world, x);
  const { lect } = s.keepers.findLast((k) => k.from <= r.from) ?? s;
  const lexeme = t.world.tongues.annals.wordAt(lect, indexOf(concept), r.from);
  const text: Bit = lexeme >= 0 ? { to: 'word', id: wordId(lexeme, lect), text: scholar(word), say: word } : said(word);
  const stands = part === 'whole' || form === word ? ['that sound'] : word.startsWith(form) ? rich`the beginning of it, ${said(form)}` : rich`the ${part === 'syllable' ? 'syllable' : 'sound'} ${said(form)} in it`;
  return rich`${quote(concept)} was said ${text}, and so it could stand for ${stands}`;
}

/** The sounds it stood for from a year on, and why, as clauses to be hung on a sentence; whole sentences come after a semicolon. */
function sayings(t: Teller, x: Sign, now: readonly SignReading[]): Rich {
  const short: Rich[] = [];
  const long: Rich[] = [];
  const near: Bit[] = [];
  const kept: Bit[] = [];
  for (const r of now) {
    if (r.reading.t === 'class') short.push(rich`put beside words to tell that they have to do with ${gloss(r.reading.field)}`);
    if (r.reading.t !== 'sound') continue;
    const { form } = r.reading;
    const y = r.why;
    if (y?.t === 'rebus') long.push(rebus(t, x, r));
    else if (y?.t === 'near') near.push(said(form));
    else if (y?.t === 'heard') {
      if (y.as === form) kept.push(said(form));
      else if (y.as.startsWith(form) && form !== '') short.push(rich`who called it ${said(y.as)} and wrote with it only the first sound of that, ${said(form)}`);
      else short.push(rich`who heard ${said(y.as)} and wrote ${said(form)} with it`);
    } else short.push(form === '' ? ['to tell that no vowel follows'] : rich`for ${said(form)}`);
  }
  if (kept.length > 0) short.unshift(rich`with its ${kept.length === 1 ? 'sound' : 'sounds'} ${listed(kept)}`);
  const alone = short.length + long.length === 0;
  const others = near.length === 0 ? [] : rich`${alone ? 'for' : 'also for'} ${listed(near)}, which had no ${near.length === 1 ? 'sign' : 'signs'} of ${near.length === 1 ? 'its' : 'their'} own`;
  if (near.length > 0 && long.length === 0) short.push(others);
  else if (near.length > 0) long[long.length - 1] = rich`${long.at(-1)!}, and ${others}`;
  return glue(short.length > 0 ? rich`, ${listed(short)}` : '', ...long.map((l) => rich`; ${l}`));
}

/** What it was read as from a year on that it had not been read as before. */
function turned(t: Teller, x: Sign, year: number): Rich {
  const now = readAs(x, year).filter((r) => r.from === year);
  const shifts = now.filter((r) => r.why?.t === 'shifted');
  const rest = now.filter((r) => r.why?.t !== 'shifted' && r.reading.t !== 'word');
  const words = now.flatMap((r) => (r.reading.t === 'word' ? [quote(r.reading.concept)] : []));
  const out: Rich[] = [];
  if (shifts.length > 0) out.push(rich`${listed(shifts.map((r) => rich`${said(r.why!.t === 'shifted' ? r.why!.was : '')} had become ${said(r.reading.t === 'sound' ? r.reading.form : '')}`))} in people\u2019s mouths, and the spelling was set right`);
  if (words.length > 0) out.push(rich`now also for ${listed(words)}`);
  const more = sayings(t, x, rest);
  if (more.length > 0) out.push(typeof more[0] === 'string' ? [more[0].replace(/^[,;] /, '').replace(/^for /, 'now also for '), ...more.slice(1)] : more);
  // What nobody needed any more is not told when something new came.
  return out.length > 0 ? listed(out) : ['some of what it had stood for was given up'];
}

// ---------------------------------------------------------------------------------------------------------------
// Its kin
// ---------------------------------------------------------------------------------------------------------------

/** What else came of the same first drawing, in this script and in others; and the signs it was made part of. */
function kindred(t: Teller, x: Sign, line: readonly Sign[]): Part[] {
  const w = t.world;
  const cell = (y: Sign, note?: string): SignCell => ({ ref: t.sign(y.id, lastOf(w, y)), glyph: signIn(w, y, lastOf(w, y)), ...under(y, lastOf(w, y)), ...(note ? { note } : {}) });
  const from = new Map<number, Sign[]>();
  const own = new Set(line.map((y) => y.id));
  const walk = (y: Sign): void => {
    for (const z of offspring(w, y)) {
      if (z.origin.t === 'compound') continue;
      if (!own.has(z.id)) from.set(z.script, [...(from.get(z.script) ?? []), z]);
      walk(z);
    }
  };
  walk(line[0]!);
  const others = [...from]
    .sort((a, b) => w.scripts.scripts[a[0]]!.born - w.scripts.scripts[b[0]]!.born)
    .flatMap(([script, list]) => list.map((y) => cell(y, `${script === x.script ? 'beside it' : t.script(script).text.replace(/^the writing of /, '')}, ${lastOf(w, y)}`)));
  const parts = offspring(w, x).filter((y) => y.origin.t === 'compound');
  const out: Part[] = [];
  if (others.length > 0) out.push({ t: 'signs', head: shows(line[0]!) ? 'What else came of the same drawing' : 'Its kin', groups: [{ name: '', signs: others }], show: 60, text: [] });
  if (parts.length > 0) out.push({ t: 'signs', head: 'Signs of which it is a part', groups: [{ name: '', signs: parts.map((y) => cell(y)) }], show: 24, text: [] });
  return out;
}
