/**
 * The row of signs as children sang it, and what is left of such things in people who do not know what they are. The facts
 * are those of `src/speaker/rhymes.ts`; here they are told, with a link for every name.
 */
import type { CommId } from '../../history/types.ts';
import { relicsOf, type First, type Legacy, type Passing } from '../../speaker/rhymes.ts';
import { USES } from '../../speaker/way.ts';
import { number } from '../../speaker/talk.ts';
import type { Script } from '../../script/types.ts';
import { plainNames } from '../../text/names.ts';
import { scholar } from '../../tongue/phon/index.ts';
import { indexOf } from '../../tongue/tables.ts';
import type { World } from '../../world.ts';
import { an, inWords, upper } from './prose.ts';
import { patient, type Steps } from './query.ts';
import { glue, listed, rich, type Beat, type Part, type Rich } from './rich.ts';
import { gloss, Teller } from './teller.ts';
import { signIn, writersOf } from './writing.ts';

/** So many signs are shown at first. */
const SHOWN = 72;

/** The row of a script in a year: whose children learnt it, and what time has done to its order. */
export function rowOf(t: Teller, s: Script, year: number): Part | undefined {
  const w = t.world;
  const users = writersOf(w, s.id).filter((u) => u.from <= year && year <= u.to);
  const most = users.reduce((a, b) => (b.years > (a?.years ?? 0) ? b : a), users[0]);
  const lect = most?.lect ?? s.keepers.findLast((k) => k.from <= year)?.lect;
  if (lect === undefined) return undefined;
  const lines = w.scripts.row(s.id, lect, year);
  if (lines.length === 0) return undefined;
  const text: Rich[] = [];
  const who = rich`Children who spoke ${t.language(lect)} learnt the signs in this order`;
  const sung = s.schools?.rows !== undefined && s.schools.from <= year;
  if (sung) {
    text.push(rich`${who} and sang them, line by line. It was a teacher\u2019s thought, of ${s.schools!.from}: every line one consonant, and the vowels always in the same order.`);
    const broken = lines.filter((l) => l.length > 1 && new Set(l.map((x) => first(scholar(x.says)))).size > 1);
    if (broken.length > 0 && year - s.schools!.from > 150) text.push([`Since then the sounds have changed, and nobody has put the row in order again. ${upper(inWords(broken.length))} ${broken.length === 1 ? 'line no longer begins' : 'lines no longer begin'} with one sound: \u201c${broken[0]!.map((x) => scholar(x.says)).join(' ')}\u201d.`]);
  } else text.push(glue(who, s.parent >= 0 ? ', which had come down to them from the signs they were taken from.' : ', the same in which the signs had come into use.'));
  return {
    t: 'row', head: sung ? 'The row of signs' : 'The order of the signs', text, show: SHOWN,
    lines: lines.map((l) => l.map((x) => ({ ref: t.sign(x.sign, year), glyph: signIn(w, w.scripts.sign(x.sign), year), text: scholar(x.says), say: x.says }))),
  };
}

/** The first letter of a sound as the handbooks write it, with whatever stands on or under it. */
const first = (s: string): string => /^.[\u0300-\u036f\u02b0-\u02ff]*/u.exec(s.normalize('NFD'))?.[0] ?? '';

// ---------------------------------------------------------------------------------------------------------------
// What is still said
// ---------------------------------------------------------------------------------------------------------------

/** Relics of one script, or all that there are. */
export const relics = patient('scripts', function* (w: World, { script }: { script?: number }): Steps<Part[]> {
  const out: Part[] = [];
  const all = relicsOf(w)
    .filter((r) => script === undefined || (r.which === 'row' && w.scripts.current(r.tradition, r.year)?.id === script))
    .sort((a, b) => ORDER.indexOf(a.which) - ORDER.indexOf(b.which));
  for (const r of all) {
    yield { value: [...out], doing: DOING[r.which] };
    out.push(rhyme(w, r));
  }
  if (script !== undefined && out.length === 0) out.push(unsaid(w));
  return out;
});

/** The question has been asked on the sheet, so it gets its answer when that is no. */
function unsaid(w: World): Part {
  const other = relicsOf(w).find((r) => r.which === 'row');
  const of = other && w.scripts.current(other.tradition, other.year);
  const now = new Teller(w, w.history.options.presentYear);
  return { t: 'prose', head: 'Whether its row is still said', text: [of ? rich`Nobody says it any more. Of all the rows that children learnt one is still said, that of ${now.script(of.id)}.` : ['Nobody says it any more, nor any other.']] };
}

const ORDER: Legacy['which'][] = ['row', 'door', 'count'];
const DOING: Record<Legacy['which'], string> = { row: 'The row of signs is being said over.', door: 'The beginning of a letter is being said over.', count: 'The numbers are being said over.' };
/** The heading over each of them. */
export const HEAD: Record<Legacy['which'], string> = { row: 'The row of signs, still said', door: 'How letters began, still said', count: 'The numbers of a lost language, still said' };

function rhyme(w: World, r: Legacy): Part {
  const present = w.history.options.presentYear;
  const now = new Teller(w, present);
  const last = w.tongues.lects.findIndex((l) => l.died < 0);
  const piece = (x: First): Beat['first'][number] => ({
    ...(x.sign !== undefined ? { ref: now.sign(x.sign, r.year), glyph: signIn(w, w.scripts.sign(x.sign), r.year) } : {}),
    ...(x.n !== undefined ? { means: String(x.n) } : x.concept !== undefined ? { means: gloss(x.concept) } : x.name ? { means: 'a name' } : {}),
    text: scholar(x.was), say: x.was,
  });
  const beats = r.lines.flat();
  const holder = new Map(beats.flatMap((b) => b.of.map((i) => [i, b] as const)));
  const gone = new Map(r.changes.filter((c) => c.what.endsWith('lost')).flatMap((c) => c.of.map((i) => [i, c.year] as const)));
  const lines: Beat[][] = [];
  const starts = new Set(r.breaks);
  for (let i = 0; i < r.whole.length; i++) {
    if (lines.length === 0 || starts.has(i)) lines.push([]);
    const b = holder.get(i);
    // What has grown together is one piece, and stands where the first of it stood.
    if (b && b.of[0] !== i) continue;
    const first = (b?.of ?? [i]).map((k) => piece(r.whole[k]!));
    lines.at(-1)!.push({
      first,
      ...(b ? { now: { text: scholar(b.now), say: b.now } } : {}),
      ...(b?.word ? { word: { ref: now.word(b.word.lexeme, last, present, true, indexOf(b.word.concept)), since: b.word.since } } : {}),
      ...(b || !gone.has(i) ? {} : { lost: gone.get(i)! }),
    });
  }
  return {
    t: 'rhyme', head: HEAD[r.which], text: began(w, r), was: `in ${r.year}`, now: `in ${present}`, lines: lines.filter((l) => l.length > 0), after: went(w, r),
    today: r.lines.map((l) => ({ words: l.map((b) => ({ text: scholar(b.now), ...(b.word ? { means: { ...now.word(b.word.lexeme, last, present, false, indexOf(b.word.concept)), text: gloss(b.word.concept) } } : {}) })), say: l.map((b) => b.now) })),
  };
}

/** Who said it last and knew what it was. */
function began(w: World, r: Legacy): Rich[] {
  const t = new Teller(w, r.year);
  const first = r.way[0]!;
  const own = r.way[0]!.comm;
  const people = (c: CommId): Rich => rich`the ${t.people(c)}`;
  const out: Rich[] = [];
  if (first.t === 'school' && r.which === 'row') {
    const named = r.whole.filter((x) => x.named).length > r.whole.length / 2;
    const what = `the ${number(r.whole.length)} ${named ? 'letters by their names' : 'signs for sounds'}`;
    if (first.by === 'neighbours') out.push(rich`In ${r.year} the children who learnt to write at ${t.town(first.town)}, a town of ${people(first.from)}, sang ${what} in a row. ${capitalised(people(own))} lived beside them, and their children sang along.`);
    else out.push(rich`In ${r.year} the children of ${people(own)} who learnt to write at ${t.town(first.town)} sang ${what} in a row${first.by === 'rulers' ? rich`, in the language of ${people(first.from)}, who ruled there` : ''}.`);
    out.push(['That was the last time that they had it from a school. From then on they had it from each other.']);
  } else if (first.t === 'school') {
    out.push(rich`In ${r.year} letters from ${t.town(first.town)} still began with it${first.by === 'rulers' ? rich`, in the language of ${people(first.from)}, who ruled there` : ''}: ${phrase(t, r)} After that ${people(own)} only said it.`);
  } else if (first.t === 'shift') out.push(rich`Until ${first.year} ${people(own)} spoke ${t.language(first.from)}, and then the language of ${people(first.to)}. They kept its numbers.`);
  else if (first.t === 'joined') out.push(rich`In ${first.year} ${people(first.who)} came to live among ${people(own)} and to speak as they did. These are the numbers of the language they gave up, ${t.language(first.from)}.`);
  return out;
}

/** What the phrase said. The rhyme has it with names in plain English; here they are what they were in that country. */
function phrase(t: Teller, r: Legacy): Rich {
  const { planet, history } = t.world;
  const plain = plainNames(planet, history);
  let out: Rich = [`\u201c${r.en ?? ''}\u201d`];
  for (const d of history.deities) {
    const name = plain({ t: 'deity', id: d.id });
    const at = out.findIndex((b) => typeof b === 'string' && b.includes(name));
    if (at < 0) continue;
    const [before, ...after] = (out[at] as string).split(name);
    out = [...out.slice(0, at), before!, t.god(d.id, r.way[0]!.t === 'school' ? r.way[0]!.from : r.comm), after.join(name), ...out.slice(at + 1)];
    break;
  }
  return out;
}

/** By what way it came to the last mouth, and what it lost on it. */
function went(w: World, r: Legacy): Rich[] {
  const out: Rich[] = [];
  const at = (x: { year: number }): Teller => new Teller(w, x.year);
  const rest = r.way.slice(1);
  const parted = rest.filter((x): x is Extract<Passing, { t: 'parted' }> => x.t === 'parted');
  const way: Rich[] = [];
  for (const x of rest) {
    const t = at(x);
    if (x.t === 'shift') way.push(rich`In ${x.year} the ${t.people(x.comm)} gave up their language for that of the ${t.people(x.to)}. This stayed.`);
    else if (x === parted.at(-1)) way.push(rich`In ${x.year} the ${t.people(x.comm)} went their own way, and it went with them.`);
  }
  if (way.length > 0) out.push(glue(...way.flatMap((s, i) => (i > 0 ? [' ', ...s] : s))));

  const n = r.whole.length;
  const left = r.lines.flat().reduce((s, b) => s + b.of.length, 0);
  const unit = r.which === 'row' ? (r.whole.some((x) => x.named) ? 'letters' : 'signs') : r.which === 'count' ? 'numbers' : 'words';
  const ages = Math.round((w.history.options.presentYear - r.year) / 100);
  const kept = new Set(r.lines.flat().flatMap((b) => b.of));
  const swapped = r.changes.filter((c) => c.what === 'lines swapped' && c.of.some((i) => kept.has(i))).length;
  let state = left === n ? `In ${number(ages)} centuries nothing of it has been lost.` : `Of the ${number(n)} ${unit} ${number(left)} ${left === 1 ? 'is' : 'are'} left after ${number(ages)} centuries${r.which !== 'door' && r.changes.some((c) => c.what === 'end lost') ? '; the end went first' : ''}.`;
  if (swapped > 0) state += swapped === 1 ? ' Two lines have changed places.' : ` ${swapped === 2 ? 'Twice' : `${upper(number(swapped))} times`} two lines have changed places.`;
  out.push([`${USES[r.use]} ${state}`]);
  const words = r.lines.flat().flatMap((b) => (b.word ? [b.word] : []));
  const grown = words.map((x, i) => `${i === 0 ? 'About' : 'about'} ${x.since} ${i === 0 ? 'a stretch of it' : 'another'} had come to sound like the word for ${an(gloss(x.concept))}`);
  if (words.length > 0) out.push([`${listed(grown).join('')}. Since then ${words.length === 1 ? 'it is' : 'they are'} ${listed(words.map((x) => an(gloss(x.concept)))).join('')}.`]);
  return out;
}

const capitalised = (text: Rich): Rich => (typeof text[0] === 'string' ? [upper(text[0]), ...text.slice(1)] : text);
