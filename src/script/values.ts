/**
 * What signs say, to whom and when. A spelling is fixed once; then the words change under it, and what a sign says is what
 * the stretches it used to write have become in most words. To neighbours who write with the same signs it says what they
 * hear.
 */
import { align } from '../tongue/phon/index.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Form, LectId, LexemeId, Tongues } from '../tongue/types.ts';
import { inForce, isAlive, kindIn, readingsIn } from './draft.ts';
import { hear, firstSound, isVowel, needsOf, plainForm } from './sounds.ts';
import { entriesOf, Speller, type Value } from './spell.ts';
import type { Script, SpellingStandard } from './types.ts';

export type { Value } from './spell.ts';

/** Where each sound of an old form is in the new one: sound i has become the stretch from at[i] to at[i + 1]. */
export function become(old: Form, now: Form): Int32Array {
  const at = new Int32Array(old.length + 1);
  if (old === now) return at.map((_, i) => i);
  let i = 0;
  let j = 0;
  for (const [a, b] of align(old, now)) {
    if (a !== null) at[i++] = j;
    if (b !== null) j++;
  }
  at[old.length] = now.length;
  // What has grown at the very beginning belongs to the first sound.
  at[0] = 0;
  return at;
}

const strip = (form: Form, bare: boolean): Form => {
  if (!bare) return form;
  let out = '';
  for (let i = 0; i < form.length; i++) if (!isVowel(form.charCodeAt(i))) out += form[i];
  return out;
};

const least = (m: ReadonlyMap<Form, number>): Form | undefined => {
  let best: [Form, number] | undefined;
  for (const [f, w] of m) if (!best || w > best[1] || (w === best[1] && f < best[0])) best = [f, w];
  return best?.[0];
};

const vote = <K>(m: Map<K, Map<Form, number>>, k: K, f: Form, w: number): void => {
  let v = m.get(k);
  if (!v) m.set(k, (v = new Map()));
  v.set(f, (v.get(f) ?? 0) + w);
};

/** The words by which people know what a sign says: the common ones, as long as they were there in that year. */
function witnesses(speech: Speech, since: number, most: number): { id: LexemeId; w: number }[] {
  const out: { id: LexemeId; w: number }[] = [];
  for (const pos of ['n', 'v', 'adj', 'func', 'pron', 'adv'] as const) for (const id of speech.living(pos)) if (speech.born(id) <= since) out.push({ id, w: speech.freq(id) });
  return out.sort((a, b) => b.w - a.w || a.id - b.id).slice(0, most);
}

/**
 * The values of signs that were in the sounds of the year `from`, in those of `speech`: a sign says what most of the
 * stretches that it wrote are now. One whose stretches have fallen silent says nothing any more and is left out.
 */
export function shifted(values: readonly Value[], script: Script, year: number, speech: Speech, from: number): Value[] {
  if (from >= speech.year) return values.slice();
  const kind = kindIn(script, year);
  const speller = new Speller(entriesOf(values, kind, needsOf(speech).sounds.consonants), script.habits, kind);
  const bare = script.habits.vowels === 'none' || kind === 'abjad';
  const seen = new Map<string, Map<Form, number>>();
  const sounds = new Map<string, Map<Form, number>>();
  for (const { id, w } of witnesses(speech, from, 420)) {
    const old = plainForm(speech.form(id, from));
    const now = plainForm(speech.form(id));
    const at = become(old, now);
    for (let i = 0; i < old.length; i++) vote(sounds, old[i]!, now.slice(at[i]!, at[i + 1]!), w);
    for (const p of speller.spell(old, () => 0)) {
      if (p.mute || p.entry.signs.length > 1) continue;
      vote(seen, `${p.entry.signs[0]!}/${p.entry.form}`, strip(now.slice(at[p.tail ? p.from - 1 : p.from]!, at[p.to]!), bare), w);
    }
  }
  const law = new Map([...sounds].map(([s, m]) => [s, least(m) ?? s]));
  const out: Value[] = [];
  const had = new Set<string>();
  for (const v of values) {
    let form: Form | undefined = v.form;
    if (v.form !== '') {
      const m = seen.get(`${v.sign}/${v.form}`);
      form = m && least(m);
      if (form === '' && m!.size > 1) form = least(new Map([...m!].filter(([f, w]) => f !== '' && w > 0.3 * m!.get('')!)));
      if (!m) form = strip([...v.form].map((c) => law.get(c) ?? c).join(''), bare && !isVowel(v.form.charCodeAt(0)));
      if (!form || form.length > 3) continue;
    }
    if (had.has(`${v.sign}/${form}`)) continue;
    had.add(`${v.sign}/${form}`);
    out.push({ ...v, form, was: v.form });
  }
  return out;
}

/** What foreigners make of the sounds of signs, or of their names where the sound is one they do not have. */
export function heard(values: readonly Value[], names: ReadonlyMap<number, Form>, speech: Speech): Value[] {
  const { sounds } = needsOf(speech);
  const out: Value[] = [];
  const had = new Set<string>();
  for (const v of values) {
    let form = hear(v.form, sounds);
    const name = names.get(v.sign);
    if (form === '' && v.form !== '' && name) {
      const first = firstSound(name, sounds);
      if (first > 0) form = String.fromCharCode(first);
    }
    if ((form === '' && v.form !== '') || had.has(`${v.sign}/${form}`)) continue;
    had.add(`${v.sign}/${form}`);
    out.push({ ...v, form, was: v.form });
  }
  return out;
}

/** The sound values that stand in the sign list of a year. */
export function listed(script: Script, year: number): Value[] {
  const out: Value[] = [];
  for (const s of script.signs) {
    if (!isAlive(s, year)) continue;
    for (const r of readingsIn(s, year)) if (r.reading.t === 'sound') out.push({ sign: s.id, form: r.reading.form, weight: r.weight, ...(s.mark ? { mark: true } : {}) });
  }
  return out;
}

const same = (a: SpellingStandard, b: SpellingStandard): boolean => a.from === b.from && a.lect === b.lect && a.soundsOf === b.soundsOf;
/** What signs say today is looked at in steps of this many years: nobody notices what changes in between. */
export const STEP = 40;

/** Who reads what in the signs of a script. Answers are kept. */
export class Values {
  private readonly tongues: Tongues;
  private readonly standards = new Map<string, Value[]>();
  private readonly today = new Map<string, Value[]>();

  constructor(tongues: Tongues) {
    this.tongues = tongues;
  }

  /** The lect itself, or the one it was still part of in that year. */
  lineAt(lect: LectId, year: number): LectId {
    let l = lect;
    for (let x = this.tongues.lects[l]!; x.parent >= 0 && x.born > year; x = this.tongues.lects[l]!) l = x.parent;
    return l;
  }

  sameSpeech(a: LectId, b: LectId, year: number): boolean {
    return this.lineAt(a, year) === this.lineAt(b, year);
  }

  /** The standard by which speakers of a lect spell in a year, their own or the one of the people they come from. */
  standardFor(script: Script, lect: LectId, year: number): SpellingStandard | undefined {
    let best: SpellingStandard | undefined;
    for (let l = lect, until = Infinity; l >= 0; until = this.tongues.lects[l]!.born, l = this.tongues.lects[l]!.parent) {
      for (const s of script.standards) if (s.lect === l && s.from <= year && s.soundsOf <= until && (!best || s.from >= best.from)) best = s;
      if (best) return best;
    }
    return undefined;
  }

  /** Values as the scribes of a standard learn them, in the sounds of the year in which it was fixed. */
  standard(script: Script, std: SpellingStandard): Value[] {
    const key = `${script.id}/${std.from}/${std.lect}/${std.soundsOf}`;
    let out = this.standards.get(key);
    if (out) return out;
    if (script.keepers.some((k) => same(k, std))) out = listed(script, std.from);
    else {
      let before: SpellingStandard | undefined;
      for (const s of script.standards) if (s.from < std.from && s.soundsOf <= std.soundsOf && this.sameSpeech(s.lect, std.lect, s.soundsOf) && (!before || s.from >= before.from)) before = s;
      const speech = this.tongues.speech(std.lect, std.soundsOf);
      if (before) out = before.soundsOf === std.soundsOf ? this.standard(script, before) : shifted(this.standard(script, before), script, std.from, speech, before.soundsOf);
      else {
        const k = inForce(script.keepers, std.from)!;
        const names = new Map(script.signs.flatMap((s) => (s.name ? [[s.id, s.name] as const] : [])));
        out = heard(this.now(script, k, k.lect, std.from), names, speech);
      }
    }
    this.standards.set(key, out);
    return out;
  }

  /** What the same signs say in the mouths of `lect` in a year, whatever the standard has them write. */
  now(script: Script, std: SpellingStandard, lect: LectId, year: number): Value[] {
    const at = Math.max(std.soundsOf, Math.floor(year / STEP) * STEP);
    const key = `${script.id}/${std.from}/${std.lect}/${std.soundsOf}/${lect}/${at}`;
    let out = this.today.get(key);
    if (!out) this.today.set(key, (out = shifted(this.standard(script, std), script, Math.max(std.from, at), this.tongues.speech(lect, at), std.soundsOf)));
    return out;
  }
}
