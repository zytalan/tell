/**
 * The way of a rhyme from the last people who knew what it was to the last mouth, in plain English. For the end of a game and
 * for the Observatory. Every sentence is looked up.
 */
import type { ConceptId } from '../history/types.ts';
import { plainNames } from '../text/names.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { NounEnglish } from '../tongue/concepts/types.ts';
import type { World } from '../world.ts';
import type { Legacy, Passing, Use } from './rhymes.ts';
import { number } from './talk.ts';

const noun = (id: ConceptId): string => {
  const { s, mass, plural } = concept(id).en as NounEnglish;
  return mass || plural ? s : `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
};

/** What it was still said for when nobody knew any more what it was. */
export const USES: Record<Use, string> = {
  washing: 'It was said while one washed one\'s hands, because it is as long as the washing has to be.',
  hiding: 'It was said by whoever had to look for the others, because it is as long as it takes to hide.',
  choosing: 'It was said to find out who has to begin.',
  skipping: 'It was said to jump to.',
  herd: 'It was good for counting a herd through a gate, and for nothing else.',
  stitches: 'It was good for counting stitches, and for nothing else.',
  sacks: 'It was good for counting sacks from a cart, and for nothing else.',
  locking: 'It was said when a door was locked at night.',
  leaving: 'It was said to whoever went out into the dark.',
  lamp: 'It was said when the lamp was put out.',
};

/** What it is, in a sentence, for the evening on which it comes up. */
export function firstWord(world: World, r: Legacy): string {
  const names = plainNames(world.planet, world.history);
  const first = r.way[0]!;
  if (r.which === 'row') return `This is the row of signs from a school at ${names({ t: 'settlement', id: r.town })}, as children there sang it in ${r.year}.`;
  if (r.which === 'door') return `With this letters from ${names({ t: 'settlement', id: r.town })} began in ${r.year}: "${r.en ?? ''}"`;
  return `These are the numbers of a language that ${first.t === 'joined' ? `the ${names({ t: 'people', id: first.who })} gave up` : 'they gave up themselves'} in ${r.year}.`;
}

export function wayOf(world: World, r: Legacy): string[] {
  const { planet, history: h } = world;
  const names = plainNames(planet, h);
  const people = (id: number): string => `the ${names({ t: 'people', id })}`;
  const town = names({ t: 'settlement', id: Math.max(0, r.town) });
  const out: string[] = [];
  const own = r.way[0]!.comm;
  const n = r.whole.length;
  const first = r.way[0]!;

  // How it began.
  if (first.t === 'school' && r.which === 'row') {
    const named = r.whole.filter((x) => x.named).length > n / 2;
    const what = `the ${number(n)} ${named ? 'letters of their script by their names' : 'sound signs of their script'}`;
    if (first.by === 'neighbours') out.push(`In ${r.year} the children who learnt to write at ${town}, a town of ${people(first.from)}, sang ${what} in a row. ${cap(people(own))} lived beside them, and their children sang along.`);
    else out.push(`In ${r.year} the children of ${people(own)} who learnt to write at ${town} sang ${what} in a row${first.by === 'rulers' ? `, in the language of ${people(first.from)}, who ruled there` : ''}.`);
    out.push('That was the last time that they had it from a school. From then on they had it from each other.');
  } else if (first.t === 'school') {
    out.push(`In ${r.year} letters from ${town} still began with it${first.by === 'rulers' ? `, in the language of ${people(first.from)}, who ruled there` : ''}: "${r.en ?? ''}"`);
    out.push(`After that ${people(own)} only said it.`);
  } else if (first.t === 'shift') out.push(`Until ${first.year} ${people(own)} spoke a language of their own, and then that of ${people(first.to)}. These are its numbers.`);
  else if (first.t === 'joined') out.push(`In ${first.year} ${people(first.who)} came to live among ${people(own)} and to speak as they did. These are the numbers of the language they gave up.`);

  // By what way it came.
  const rest = r.way.slice(1);
  const parted = rest.filter((x): x is Extract<Passing, { t: 'parted' }> => x.t === 'parted');
  for (const x of rest) {
    if (x.t === 'shift') out.push(`In ${x.year} ${people(x.comm)} gave up their language for that of ${people(x.to)}. This stayed.`);
    else if (x === parted.at(-1)) out.push(`In ${x.year} ${people(x.comm)} went their own way, and it went with them.`);
  }
  out.push(USES[r.use]);

  // What is left.
  const left = r.lines.flat().reduce((s, b) => s + b.of.length, 0);
  const unit = r.which === 'row' ? (r.whole.some((x) => x.named) ? 'letters' : 'signs') : r.which === 'count' ? 'numbers' : 'words';
  const ages = Math.round((h.options.presentYear - r.year) / 100);
  out.push(left === n ? `In ${number(ages)} centuries nothing of it has been lost.` : `Of the ${number(n)} ${unit} ${number(left)} ${left === 1 ? 'is' : 'are'} left after ${number(ages)} centuries${r.which !== 'door' && r.changes.some((c) => c.what === 'end lost') ? ', and the end went first' : ''}.`);
  const swapped = r.changes.filter((c) => c.what === 'lines swapped' && c.of.some((i) => still(r, i)));
  if (swapped.length > 0) out.push(swapped.length === 1 ? 'Two lines have changed places.' : `${swapped.length === 2 ? 'Twice' : `${cap(number(swapped.length))} times`} two lines have changed places.`);
  for (const b of r.lines.flat()) {
    if (!b.word) continue;
    const what = noun(b.word.concept);
    out.push(`About ${b.word.since} a stretch of it had come to sound like ${what}, and since then it is ${what}.`);
  }
  return out;
}

const still = (r: Legacy, i: number): boolean => r.lines.some((l) => l.some((b) => b.of.includes(i)));
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
