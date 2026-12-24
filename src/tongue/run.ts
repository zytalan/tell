/**
 * Sound laws on many words and on single ones. The same rules in the same order, whichever way they are run: a word
 * carried through the centuries by itself ends up exactly where it ends up among its neighbours.
 */
import type { Archive } from './store.ts';
import type { Form } from './types.ts';
import { pack, packedSpace, run, type Packed, type Rule } from './phon/index.ts';

let many: Packed = packedSpace(1 << 14);
const spare: Packed = packedSpace(1 << 14);

const CHARS: string[] = Array.from({ length: 1 << 12 }, (_, c) => String.fromCharCode(c));

function read(b: Uint16Array, from: number): Form {
  let s = '';
  for (let i = from; b[i] !== 0; i++) s += CHARS[b[i]!]!;
  return s;
}

/** Run the rules over all forms, in place. Words that do not change stay the same strings. */
export function unpackInto(forms: Form[], rules: readonly Rule[]): void {
  if (forms.length === 0) return;
  many = pack(forms, many);
  let a = many;
  let b = spare;
  for (const r of rules) {
    run(r, a, b);
    [a, b] = [b, a];
  }
  const { codes } = a;
  let at = 1;
  for (let k = 0; k < forms.length; k++) {
    const f = forms[k]!;
    let i = 0;
    while (i < f.length && codes[at + i] === f.charCodeAt(i)) i++;
    if (i === f.length && codes[at + i] === 0) {
      at += i + 1;
      continue;
    }
    const g = read(codes, at);
    forms[k] = g;
    at += g.length + 1;
  }
}

const one: [Packed, Packed] = [packedSpace(1024), packedSpace(4096)];

/** One form through the laws of a line of descent with `from` < year <= `to`. `years` ascends and goes with `laws`. */
export function formAt(archive: Archive, years: ArrayLike<number>, laws: ArrayLike<number>, form: Form, from: number, to: number): Form {
  let i = 0;
  while (i < years.length && years[i]! <= from) i++;
  if (i >= years.length || years[i]! > to || form === '') return form;
  let a = pack([form], one[0]);
  if (a !== one[0]) one[0] = a;
  let b = one[1];
  for (; i < years.length && years[i]! <= to; i++) {
    for (const r of archive.rules(laws[i]!)) {
      run(r, a, b);
      [a, b] = [b, a];
    }
  }
  return read(a.codes, 1);
}
