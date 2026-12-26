/** Scripts for commands, kept on disk like the languages, and how signs are put into Latin letters. */
import { dehydrateScripts, hydrateScripts, makeScripts, type Cadmus, type Reading, type Sign, type SignToken } from '../src/script/index.ts';
import type { Babel, Form } from '../src/tongue/index.ts';
import type { History } from '../src/history/index.ts';
import type { Planet } from '../src/planet/index.ts';
import { scholar } from '../src/tongue/phon/index.ts';
import { loadTongues } from './tongues.ts';
import { cached } from './world.ts';

export function loadScripts(seed: string): { planet: Planet; history: History; tongues: Babel; scripts: Cadmus } {
  const { planet, history, tongues } = loadTongues(seed);
  const dry = cached(`scripts-${seed}`, ['kernel', 'planet', 'history', 'tongue', 'script'], () => dehydrateScripts(makeScripts(planet, history, tongues)));
  return { planet, history, tongues, scripts: hydrateScripts(dry, planet, history, tongues) };
}

const RAISED: Record<string, string> = Object.fromEntries([...'abcdefghijklmnoprstuvwxyz'].map((c, i) => [c, [...'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ'][i]!]));

/** A reading as in a handbook: word signs in capitals by their meaning, pictures of wares in braces, class signs raised, a mute sign as a dash. */
export function letters(r: Reading): string {
  switch (r.t) {
    case 'word':
      return r.concept.toUpperCase().replace(/[ -]/g, '.');
    case 'sound':
      return r.form === '' ? '-' : scholar(r.form);
    case 'class':
      return [...r.field].map((c) => RAISED[c] ?? c).join('');
    case 'goods':
      return `{${r.concept.toUpperCase().replace(/[ -]/g, '.')}}`;
    case 'num':
      return String(r.n);
    case 'mark':
      return r.what === 'total' ? '{TOTAL}' : '|';
  }
}

const SLIP = { 'by-ear': '', lookalike: '!', 'left-out': '<..>', doubled: '!!', swapped: '~' } as const;

/** One word in signs: LUGAL-la, with figures added up, class signs and vowel marks hung on. A slip of the pen is marked with "!". */
export function transliterate(tokens: readonly SignToken[], s: Cadmus): string {
  let out = '';
  let n = 0;
  let last: Reading['t'] | undefined;
  for (const t of tokens) {
    if (s.sign(t.sign).mark !== undefined && t.reading.t === 'sound') {
      // A mark that takes the vowel away from its consonant.
      out += (t.reading.form === '' ? '°' : scholar(t.reading.form)) + (t.slip ? SLIP[t.slip] : '');
      last = 'sound';
      continue;
    }
    if (t.reading.t === 'num') {
      n++;
      out += last === 'num' ? '+' : out === '' ? '' : ' ';
    } else if (out !== '' && (t.reading.t === 'goods' || last === 'goods' || (last === 'mark' && t.reading.t !== 'mark'))) out += ' ';
    else if (out !== '' && t.reading.t !== 'class' && last !== 'class' && t.reading.t !== 'mark') out += '-';
    out += letters(t.reading) + (t.slip ? SLIP[t.slip] : '');
    last = t.reading.t;
  }
  return n > 1 ? out.replace(/(\d+)(?:\+\1)+(?!\d)/g, (m, d: string) => `${m.split('+').length}×${d}`) : out;
}

const PLAIN: Record<string, string> = { ʾ: "'", ʿ: '`', ŋ: 'ng', ɾ: 'r', ǰ: 'j', ə: '@', ɢ: 'G', ɪ: 'i', ʊ: 'u', ɛ: 'E', ɔ: 'O', æ: 'ae', ø: 'oe', ɸ: 'ph', β: 'v', θ: 'th', ð: 'dh', ɣ: 'gh', χ: 'X', ʷ: 'w', ʰ: 'h', ʲ: 'y', ɨ: 'I', ɯ: 'W', ɬ: 'L', ł: 'L', ı: 'i' };

/** For drawings, whose letters are plain ones. */
export const ascii = (form: Form): string => [...scholar(form).normalize('NFD')].map((c) => PLAIN[c] ?? (c === '\u030c' ? '^' : c.charCodeAt(0) < 127 ? c : '')).join('');

/** Where a sign comes from, in a few words. */
export function pedigree(s: Cadmus, x: Sign, deep = true): string {
  switch (x.origin.t) {
    case 'picture':
      return `picture of ${x.origin.concept}`;
    case 'borrowed':
      return deep ? `${x.origin.of} of ${s.sign(x.origin.of).script}, ${pedigree(s, s.sign(x.origin.of), false)}` : `sign ${x.origin.of} of script ${s.sign(x.origin.of).script}`;
    case 'compound':
      return x.origin.parts.map((p) => meaning(s, p)).join(' + ');
    case 'modified':
      return `${meaning(s, x.origin.of)} with a mark (${x.origin.how})`;
    case 'tally':
      return 'tally';
    case 'invented':
      return 'thought up';
  }
}

/** What a sign is best known for. */
export function meaning(s: Cadmus, id: number): string {
  const r = s.sign(id).readings.slice().sort((a, b) => b.weight - a.weight)[0];
  return r ? letters(r.reading) : `sign ${id}`;
}
