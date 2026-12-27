/**
 * Sound laws on many words and on single ones. The same rules in the same order, whichever way they are run: a word
 * carried through the centuries by itself ends up exactly where it ends up among its neighbours.
 */
import type { Archive } from './store.ts';
import type { Form } from './types.ts';
import { consonantsOf, idle, packedSpace, run, vowelsOf, type Packed, type Ready } from './phon/index.ts';

const CHARS: string[] = Array.from({ length: 1 << 12 }, (_, c) => String.fromCharCode(c));
const CONSONANTS = Int32Array.from({ length: 256 }, (_, id) => consonantsOf(id));
const VOWELS = Int32Array.from({ length: 256 }, (_, id) => vowelsOf(id));

function read(b: Uint16Array, from: number): Form {
  let s = '';
  for (let i = from; b[i] !== 0; i++) s += CHARS[b[i]!]!;
  return s;
}

/** The sounds of a word as switches, see `consonantsOf`. */
export function consonantsIn(form: Form): number {
  let s = 0;
  for (let i = 0; i < form.length; i++) s |= CONSONANTS[form.charCodeAt(i) & 0xff]!;
  return s;
}
export function vowelsIn(form: Form): number {
  let s = 0;
  for (let i = 0; i < form.length; i++) s |= VOWELS[form.charCodeAt(i) & 0xff]!;
  return s;
}

const touches = (law: Ready, consonants: number, vowels: number): boolean => ((law.consonants & consonants) | (law.vowels & vowels)) !== 0;

// The words a law is run over, one behind the other, and as many places for what comes out. They change parts all the time.
let words: Packed = packedSpace(1 << 14);
let spare: Packed = packedSpace(1 << 14);

/** Make room for so many sounds, with nothing in it yet. */
function clear(sounds: number): void {
  if (words.codes.length < sounds) words = packedSpace(sounds * 2);
  words.codes[0] = 0;
  words.length = 1;
  words.words = 0;
}

function add(form: Form): void {
  const b = words.codes;
  let o = words.length;
  for (let i = 0; i < form.length; i++) b[o++] = form.charCodeAt(i);
  b[o++] = 0;
  words.length = o;
  words.words++;
}

// The sounds of all that is in `words`, as switches.
let consonantsNow = 0;
let vowelsNow = 0;

function listen(): void {
  const { codes, length } = words;
  consonantsNow = vowelsNow = 0;
  for (let i = 1; i < length; i++) {
    const id = codes[i]! & 0xff;
    consonantsNow |= CONSONANTS[id]!;
    vowelsNow |= VOWELS[id]!;
  }
}

/** Run a law over what is in `words`. */
function pass(law: Ready): void {
  for (const r of law.rules) {
    if (idle(r, words)) continue;
    run(r, words, spare);
    [words, spare] = [spare, words];
  }
}

/** The word that begins at `at`: the same string if it is still the old one. */
function reread(old: Form, at: number): Form {
  const { codes } = words;
  let i = 0;
  while (i < old.length && codes[at + i] === old.charCodeAt(i)) i++;
  return i === old.length && codes[at + i] === 0 ? old : read(codes, at);
}

/** All words of a speech, and for each of them its sounds as switches: laws are only run over the words they can touch. */
export interface Lexis {
  readonly forms: Form[];
  readonly consonants: number[];
  readonly vowels: number[];
}

/** Numbers of the words that a law can touch. */
let picked = new Int32Array(4096);

/** Run a law over all words of a speech, in place. Words that do not change stay the same strings. */
export function applyTo({ forms, consonants, vowels }: Lexis, law: Ready): void {
  if (picked.length < forms.length) picked = new Int32Array(forms.length * 2);
  let n = 0;
  let sounds = 1;
  for (let k = 0; k < forms.length; k++) {
    if (!touches(law, consonants[k]!, vowels[k]!)) continue;
    picked[n++] = k;
    sounds += forms[k]!.length + 1;
  }
  if (n === 0) return;
  clear(sounds);
  for (let j = 0; j < n; j++) add(forms[picked[j]!]!);
  pass(law);
  let at = 1;
  for (let j = 0; j < n; j++) {
    const k = picked[j]!;
    const f = reread(forms[k]!, at);
    at += f.length + 1;
    if (f === forms[k]) continue;
    forms[k] = f;
    consonants[k] = consonantsIn(f);
    vowels[k] = vowelsIn(f);
  }
}

/** Run some laws over a list of forms, in place. Those that do not change stay the same strings. */
export function unpackInto(forms: Form[], laws: readonly Ready[]): void {
  if (forms.length === 0) return;
  let sounds = 1;
  for (const f of forms) sounds += f.length + 1;
  clear(sounds);
  for (const f of forms) add(f);
  listen();
  for (const law of laws) {
    if (!touches(law, consonantsNow, vowelsNow)) continue;
    pass(law);
    listen();
  }
  let at = 1;
  for (let k = 0; k < forms.length; k++) {
    const f = reread(forms[k]!, at);
    forms[k] = f;
    at += f.length + 1;
  }
}

/** One form through the laws of a line of descent with `from` < year <= `to`. `years` ascends and goes with `laws`. */
export function formAt(archive: Archive, years: ArrayLike<number>, laws: ArrayLike<number>, form: Form, from: number, to: number): Form {
  let i = 0;
  while (i < years.length && years[i]! <= from) i++;
  if (i >= years.length || years[i]! > to || form === '') return form;
  clear(form.length + 2);
  add(form);
  listen();
  for (; i < years.length && years[i]! <= to; i++) {
    const law = archive.ready(laws[i]!);
    if (!touches(law, consonantsNow, vowelsNow)) continue;
    pass(law);
    listen();
  }
  return reread(form, 1);
}
