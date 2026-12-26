/**
 * The row: the signs in the order in which children learn them, and as they say it aloud. It came down from the mother
 * script, with what was new at the end. Once a script of syllables has schools, somebody finds that it goes into the head
 * more easily as a song: one consonant, the vowels always in the same order, then the next consonant. Some never think of
 * it. Whoever takes the script over later learns it as it is taught by then.
 */
import { clamp01, type Rng } from '../kernel/index.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import type { Form } from '../tongue/types.ts';
import { aliveIn, kindIn, soundsIn, wordOf, type Draft } from './draft.ts';
import { isVowel, plainForm } from './sounds.ts';
import type { Recital, Recited, RowSign, Scribe, Script, Sign, SignId, SignToken, WordSign } from './types.ts';

/** Share of the scripts of syllables whose teachers find the song. */
const SINGS = 0.7;
/** More signs than these nobody says in one breath. */
const BREATH = 6;

const codes = (form: Form): number[] => Array.from(form, (_, i) => form.charCodeAt(i));

/**
 * The lines of the song. Consonants and vowels keep the order in which their first signs came. Open syllables come first, then
 * those that begin with their vowel, then longer ones, and at the end the signs that say what has been said already.
 */
export function singable(signs: readonly { sign: SignId; form: Form }[]): SignId[][] {
  const heard = signs.map(({ sign, form }) => ({ sign, form: plainForm(form), sounds: codes(plainForm(form)) }));
  const open = (x: { sounds: number[] }): boolean => (x.sounds.length === 1 && isVowel(x.sounds[0]!)) || (x.sounds.length === 2 && !isVowel(x.sounds[0]!) && isVowel(x.sounds[1]!));
  const shut = (x: { sounds: number[] }): boolean => x.sounds.length === 2 && isVowel(x.sounds[0]!) && !isVowel(x.sounds[1]!);
  /** The consonant that a line is about; 0 for bare vowels. */
  const lead = (x: { sounds: number[] }): number => (shut(x) ? x.sounds[1]! : isVowel(x.sounds[0]!) ? 0 : x.sounds[0]!);
  const consonants: number[] = [];
  const vowels: number[] = [];
  for (const some of [heard.filter(open), heard])
    for (const x of some) {
      if (!consonants.includes(lead(x))) consonants.push(lead(x));
      for (const v of x.sounds) if (isVowel(v) && !vowels.includes(v)) vowels.push(v);
    }
  const said = new Set<Form>();
  const placed = heard.map((x, i) => {
    const part = said.has(x.form) ? 3 : open(x) ? 0 : shut(x) ? 1 : 2;
    said.add(x.form);
    return { sign: x.sign, line: part * 1000 + consonants.indexOf(lead(x)), at: vowels.indexOf(x.sounds.find(isVowel) ?? -1), i };
  });
  placed.sort((a, b) => a.line - b.line || a.at - b.at || a.i - b.i);
  const lines: { of: number; signs: SignId[] }[] = [];
  for (const x of placed) {
    const last = lines[lines.length - 1];
    // What has been said already has no tune of its own: it is said as it comes.
    if (last && (last.of === x.line || (last.of >= 3000 && x.line >= 3000 && last.signs.length < BREATH - 1))) last.signs.push(x.sign);
    else lines.push({ of: x.line, signs: [x.sign] });
  }
  return lines.flatMap((l) => breaths(l.signs, BREATH));
}

/** A long line in even parts. */
function breaths<T>(list: readonly T[], most: number): T[][] {
  const n = Math.ceil(list.length / most);
  return Array.from({ length: n }, (_, k) => list.slice(Math.round((k * list.length) / n), Math.round(((k + 1) * list.length) / n)));
}

/** The order in force in a year. */
export const orderIn = (script: Script, year: number): readonly SignId[] => (script.schools?.before && year < script.schools.from ? script.schools.before : script.order);

/**
 * The schools of a script of syllables open. Either their teachers find the song, and put the word signs after it by kind,
 * or the old order stays; from then on it is what children have to learn, and nobody touches it again.
 */
export function teach(draft: Draft, from: number, rng: Rng): void {
  const { script } = draft;
  script.schools = { from };
  // Where only consonants are written there is nothing to sing.
  if (script.habits.vowels === 'none' || !rng.chance(SINGS)) return;
  const before = script.order.slice();
  const place = new Map(before.map((id, i) => [id, i]));
  const alive = aliveIn(script, from).sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  const rows = singable(alive.flatMap((s) => {
    const form = s.mark ? undefined : soundsIn(s, from).find((x) => x.form !== '')?.form;
    return form ? [{ sign: s.id, form }] : [];
  }));
  const done = new Set(rows.flat());
  const kinds = new Map<string, SignId[]>();
  for (const s of alive) {
    const word = done.has(s.id) ? undefined : wordOf(s, from);
    if (word === undefined) continue;
    const kind = hasConcept(word) ? concept(word).field : '';
    kinds.set(kind, [...(kinds.get(kind) ?? []), s.id]);
    done.add(s.id);
  }
  script.order = [...rows.flat(), ...[...kinds.values()].flat(), ...before.filter((id) => !done.has(id))];
  script.schools = { from, rows, before };
}

/**
 * What `heir` keeps of the order of `from`, sign for sign; what is new stands at the end. Whoever takes over syllables takes
 * over the song; of letters there is only one for each line of it, and they are said one after the other.
 */
export function inherit(heir: Script, from: Script, year: number, taken: ReadonlyMap<SignId, { id: SignId }>): void {
  const mine = (ids: readonly SignId[]): SignId[] => ids.flatMap((id) => (taken.has(id) ? [taken.get(id)!.id] : []));
  const old = mine(orderIn(from, year));
  const known = new Set(old);
  heir.order = [...old, ...heir.order.filter((id) => !known.has(id))];
  const kind = kindIn(heir, year);
  if ((kind === 'syllabary' || kind === 'logosyllabic') && from.schools && from.schools.from <= year) heir.schools = { from: year, ...(from.schools.rows ? { rows: from.schools.rows.map(mine).filter((l) => l.length > 0) } : {}) };
}

/** The signs that `speaks` picks, line by line as they are said. Without a song so many at a time as go into one breath. */
export function linesOf(script: Script, year: number, breath: number, speaks: (id: SignId) => boolean): SignId[][] {
  const song = script.schools?.rows && script.schools.from <= year ? script.schools.rows : [];
  const done = new Set(song.flat());
  return [...song.map((l) => l.filter(speaks)).filter((l) => l.length > 0), ...breaths(orderIn(script, year).filter((id) => !done.has(id) && speaks(id)), breath)];
}

/** The signs for words, kind by kind. The kinds come in the order in which the first sign of each came. */
export function kindsOf(script: Script, year: number, get: (id: SignId) => Sign, picks: (s: Sign) => boolean): WordSign[][] {
  const kinds = new Map<string, WordSign[]>();
  for (const id of orderIn(script, year)) {
    const s = get(id);
    const word = picks(s) ? wordOf(s, year) : undefined;
    if (word === undefined) continue;
    const kind = hasConcept(word) ? concept(word).field : '';
    kinds.set(kind, [...(kinds.get(kind) ?? []), { sign: id, concept: word }]);
  }
  return [...kinds.values()].flatMap((l) => breaths(l, BREATH));
}

/** Whether a script writes sounds in a year, so that there is something to say aloud. */
export const spoken = (script: Script, year: number): boolean => script.kind.length > 0 && year >= script.born && kindIn(script, year) !== 'proto';

const token = (sign: SignId, form: Form): Omit<SignToken, 'word'> => ({ sign, reading: { t: 'sound', form } });

/** One sign of the row as it is written; a mark together with the letter on which it is shown. */
export const shown = (x: RowSign): Omit<SignToken, 'word'>[] => (x.on === undefined ? [token(x.sign, x.reads)] : [token(x.on, x.says), token(x.sign, x.reads)]);

/** What stands beside a sign to explain it: its name, or the sign that says the same in another script. */
export interface Beside {
  /** Pairs that go on one line of the sherd. */
  pairs: number;
  of(x: RowSign): Recited | undefined;
}

/** How a hand writes the row: what it makes of a sign that looks like another, what it puts beside a sign, how it writes one that stands for a word. */
export interface Hand {
  scribe: Scribe;
  alike(sign: SignId): SignId | undefined;
  beside?: Beside | undefined;
  word(x: WordSign): Recited | undefined;
}

/**
 * A child writes the row. It leaves a sign out, swaps two, writes one twice or makes one that looks like it, and sometimes
 * it sees that, and begins again from the start.
 */
export function recite(sounds: readonly RowSign[][], words: readonly WordSign[][], what: Recital, { scribe, alike, beside, word }: Hand, rng: Rng): Recited[] {
  const row: readonly (RowSign | WordSign)[][] = [...sounds, ...words];
  if (row.length === 0) return [];
  const first = Math.min(row.length - 1, Math.floor(clamp01(what.from) * row.length));
  // Only the first line, again and again. A short one is not worth the clay: what comes next goes with it.
  let short = first + 1;
  while (short < row.length && row.slice(first, short + 1).flat().length <= Math.max(6, what.wide)) short++;
  const lines = what.times ? Array.from({ length: what.times }, () => row.slice(first, short).flat()) : row.slice(first);
  const written: { x: RowSign | WordSign; pause: boolean; end: boolean }[] = [];
  let at = 0;
  lines.forEach((line, k) => {
    line.forEach((x, i) => written.push({ x, pause: i === line.length - 1, end: ('concept' in x && sounds.length > 0) || (beside !== undefined && (i + 1) % beside.pairs === 0) }));
    at += line.length;
    // As many lines of the song stand on one line of the sherd as have room there.
    if (beside || what.times || at + (lines[k + 1]?.length ?? 0) > what.wide) {
      written[written.length - 1]!.end = true;
      at = 0;
    }
  });

  // One sign in thirty or so goes wrong under the hand of a child.
  const rate = 0.055 * (1 - clamp01(scribe.training)) * (1.25 - clamp01(scribe.care));
  const out: Recited[] = [];
  let left = what.most;
  let begun = 0;
  const put = (x: RowSign | WordSign, more: Partial<Recited>, slip?: SignToken['slip'], as?: SignId): void => {
    if ('concept' in x) {
      const said = word(x);
      if (!said) return;
      out.push({ ...said, ...more });
      left -= said.signs.length;
      return;
    }
    const signs = shown(x);
    signs.push({ ...signs.pop()!, ...(as === undefined ? {} : { sign: as }), ...(slip ? { slip } : {}) });
    const other = beside?.of(x);
    out.push({ says: x.says, signs, ...(other ? {} : more) });
    if (other) out.push({ ...other, beside: true, ...more });
    left -= other ? 2 : 1;
  };
  for (let i = 0; i < written.length && left > 0; i++) {
    const { x, pause, end } = written[i]!;
    const more: Partial<Recited> = { ...(pause ? { pause } : {}), ...(end ? { end } : {}) };
    const next = written[i + 1];
    const last = out[out.length - 1];
    let wrong = true;
    const kind = 'says' in x && rng.chance(rate) ? rng.weighted([0.34, 0.24, 0.2, 0.22]) : -1;
    if (kind === 0 && last && !last.missed && next) {
      Object.assign(last, more, { missed: (x as RowSign).says });
      const s = last.signs[last.signs.length - 1]!;
      // What is not there cannot be marked, so its neighbour tells.
      if (!s.slip) last.signs[last.signs.length - 1] = { ...s, slip: 'left-out' };
    } else if (kind === 1 && next && !end) {
      put(next.x, {}, 'swapped');
      put(x, { ...(next.pause ? { pause: true } : {}), ...(next.end ? { end: true } : {}) }, 'swapped');
      i++;
    } else if (kind === 2) {
      put(x, {});
      put(x, more, 'doubled');
    } else if (kind === 3 && (x as RowSign).on === undefined && alike(x.sign) !== undefined) put(x, more, 'lookalike', alike(x.sign));
    else {
      put(x, more);
      wrong = false;
    }
    if (wrong && begun < 2 && i > 1 && left > 5 && rng.chance(0.35)) {
      begun++;
      Object.assign(out[out.length - 1]!, { end: true, again: true });
      i = -1;
    }
  }
  if (out.length > 0) out[out.length - 1]!.end = true;
  return out;
}
