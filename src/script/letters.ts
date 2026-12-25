/**
 * Letters. Somebody takes nothing from his neighbours' hundreds of signs but two dozen pictures, calls each by its name in
 * his own language, and writes with it the sound the name begins with. When such a list is learnt by the next people, the
 * names go with it, bent to other mouths; and where a name has lost its first consonant on the way it begins with a vowel.
 */
import { adapt, distance, has, learn, seg, type Phonotactics } from '../tongue/phon/index.ts';
import type { Speech } from '../tongue/speech.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { Form } from '../tongue/types.ts';
import { echoes, type Loan } from './borrow.ts';
import { kindIn, readingsIn, type Draft, type Maker } from './draft.ts';
import type { Wish } from './pictures.ts';
import { heft, labour, marked, smallHabits, wants } from './rebus.ts';
import { firstSound, frequency, hearSeg, isVowel, needsOf, plainForm, sorted, vocabulary, wordFor, type Needs } from './sounds.ts';
import type { Sign, SignId, SpellingHabits } from './types.ts';

const of = (id: number): Form => String.fromCharCode(id);
const LETTERS: Pick<SpellingHabits, 'coda' | 'classes'> = { coda: 'signs', classes: null };

function tactics(speech: Speech): Phonotactics {
  const known = speech.memo.get('script tactics') as { lect: number; year: number; t: Phonotactics } | undefined;
  if (known && known.lect === speech.lect && known.year === speech.year) return known.t;
  const t = learn(vocabulary(speech).filter((w) => w.freq > 8).map((w) => w.form), speech.stress);
  speech.memo.set('script tactics', { lect: speech.lect, year: speech.year, t });
  return t;
}

/** A foreign name for a letter in native mouths. What it begins with is what they hear first, whatever else happens to it. */
export function bend(name: Form, m: Maker): Form {
  const { sounds } = needsOf(m.speech);
  const first = firstSound(name, sounds);
  let out = '';
  let begun = false;
  for (let i = 0; i < name.length; i++) {
    const n = hearSeg(name.charCodeAt(i), sounds);
    if (!begun && (n > 0 || firstSound(name.slice(0, i + 1), sounds) > 0)) {
      out += of(first);
      begun = true;
      // iod: the glide has become the vowel, and the vowel after it stays.
      continue;
    }
    if (n > 0 && !(isVowel(n) && out.endsWith(of(n)))) out += of(n);
  }
  if (out === '') return '';
  const whole = plainForm(adapt(out, tactics(m.speech)));
  return whole[0] === out[0] ? whole : out;
}

/** The picture a sign goes back to, or undefined if it was put together or thought up. */
function pictured(s: Sign, draft: Draft): string | undefined {
  let x = s;
  while (x.origin.t === 'borrowed') x = draft.get(x.origin.of);
  return x.origin.t === 'picture' ? x.origin.concept : undefined;
}

/** Which consonants deserve a letter. A sound that turns up once in three hundred gets by with its neighbour's. */
const consonantsOf = (needs: Needs): number[] => needs.sounds.consonants.filter((c) => needs.sounds.share.get(c)! > 0.003).slice(0, 30);

export interface Letter {
  sign: Sign;
  sound: number;
}

/** The most fitting pair of open places: letters without a sound for sounds without a letter. */
function nearestOf(sound: number, letters: readonly Letter[], most: number): Letter | undefined {
  let best: { l: Letter; d: number } | undefined;
  for (const l of letters) {
    if (isVowel(l.sound) !== isVowel(sound)) continue;
    const d = distance(l.sound, sound);
    if (d < (best?.d ?? most)) best = { l, d };
  }
  return best?.l;
}

const shareOf = (needs: Needs, sound: number): number => needs.sounds.share.get(sound) ?? 0;

/** Consonants that are still without a letter get one built from the next best, if they are common enough to be missed. */
export function fill(draft: Draft, m: Maker, letters: Letter[], from: number): void {
  const needs = needsOf(m.speech);
  for (const c of consonantsOf(needs)) {
    if (letters.some((l) => l.sound === c) || shareOf(needs, c) < from) continue;
    const l = nearestOf(c, letters, 0.36);
    if (!l || !draft.rng.fork('fill', c, m.year).chance(0.75)) continue;
    letters.push({ sign: marked(draft, m.year, of(c), shareOf(needs, c), l.sign, of(l.sound)), sound: c });
  }
}

/** Pictures by their names: each stands for the first consonant of what it is called here. */
export function lettersFromPictures(loan: Loan, list: readonly Wish[]): void {
  const { draft, m, needs } = loan;
  const letters: Letter[] = [];
  const used = new Set<Sign>();
  const pool = loan.from.flatMap((sign) => {
    const what = pictured(sign, draft);
    const words = loan.words(sign).sort((a, b) => b.weight - a.weight);
    // What the picture shows gives the name; if there is no word for that, what it is mostly read as.
    const id = words.find((w) => w.id === what)?.id ?? words[0]?.id;
    if (!what || !id || concept(id).pos !== 'n') return [];
    const name = plainForm(wordFor(m.speech, id));
    if (name.length < 2 || isVowel(name.charCodeAt(0))) return [];
    return [{ sign, id, name, price: 0.7 * labour(sign, draft) + 0.8 * (1 - Math.sqrt(frequency(id)) / 10) + 0.05 * Math.max(0, name.length - 4) }];
  });
  const old = new Set(loan.from.map((s) => pictured(s, draft)));
  const undrawn = list.flatMap(({ id }) => (concept(id).pict && !old.has(id) ? [{ id, name: plainForm(wordFor(m.speech, id)) }] : []));
  for (const c of consonantsOf(needs)) {
    let best: { x: (typeof pool)[number]; cost: number } | undefined;
    for (const x of pool) {
      if (used.has(x.sign)) continue;
      const cost = x.price + 6 * distance(x.name.charCodeAt(0), c);
      if (cost < (best?.cost ?? 1.5)) best = { x, cost };
    }
    if (!best) {
      // None of the neighbours' pictures will do: draw one, if there is anything to draw.
      const own = undrawn.find((x) => x.name.charCodeAt(0) === c);
      if (!own || shareOf(needs, c) < 0.008) continue;
      const s = draft.sign(m.year, { t: 'picture', concept: own.id }, { name: own.name });
      draft.read(s, m.year, { t: 'sound', form: of(c) }, heft(shareOf(needs, c)), { t: 'rebus', concept: own.id, word: own.name, part: 'sound' });
      letters.push({ sign: s, sound: c });
      continue;
    }
    const { x } = best;
    used.add(x.sign);
    const s = loan.take(x.sign.id, { name: x.name });
    draft.read(s, m.year, { t: 'sound', form: of(c) }, heft(shareOf(needs, c)), { t: 'rebus', concept: x.id, word: x.name, part: 'sound' });
    letters.push({ sign: s, sound: c });
  }
  fill(draft, m, letters, 0.02);
  finish(loan, 'abjad', draft.rng.fork('vowels').chance(0.5) ? 'none' : 'some');
}

/** The same from a syllabary: the sign for "ka" is called ka, and written for k whatever follows. */
export function lettersFromSyllables(loan: Loan): void {
  const { draft, m, needs } = loan;
  const heard = [...echoes(loan)].filter(([f]) => f.length === 2 && !isVowel(f.charCodeAt(0)));
  const letters: Letter[] = [];
  const used = new Set<Sign>();
  for (const c of consonantsOf(needs)) {
    let best: { form: Form; as: Form; sign: Sign; cost: number } | undefined;
    for (const [form, list] of heard) {
      if (form.charCodeAt(0) !== c) continue;
      for (const x of list) {
        const cost = x.price - 8 * (needs.open.get(form) ?? 0);
        if (!used.has(x.sign) && cost < (best?.cost ?? Infinity)) best = { form, as: x.as, sign: x.sign, cost };
      }
    }
    if (!best) continue;
    used.add(best.sign);
    const s = loan.take(best.sign.id, { name: best.form });
    draft.read(s, m.year, { t: 'sound', form: of(c) }, heft(shareOf(needs, c)), { t: 'heard', as: best.as });
    letters.push({ sign: s, sound: c });
  }
  fill(draft, m, letters, 0.02);
  finish(loan, 'abjad', draft.rng.fork('vowels').chance(0.5) ? 'none' : 'some');
}

/** What the lenders say with a letter by itself, without the vowel that comes with it where letters have one. */
function soundOf(loan: Loan, s: Sign): number {
  const v = loan.lender.values.filter((x) => x.sign === s.id && x.form !== '').sort((a, b) => b.weight - a.weight)[0];
  return v ? v.form.charCodeAt(0) : 0;
}

/** Vowels that a letter without work can best be put to: what was a throat sound is nothing but its vowel, w is u, j is i. */
function strange(was: number, vowel: number): number {
  if (was === 0) return 1;
  if (isVowel(was)) return distance(was, vowel);
  if (has(was, 'glide')) return distance(seg(distance(was, seg('j')) < distance(was, seg('w')) ? 'i' : 'u'), vowel);
  return has(was, 'guttural') ? 0.5 + distance(seg('a'), vowel) / 4 : 2;
}

/**
 * A list of letters with their names. A letter says what its name begins with in the new language: most say what they said,
 * some say the same as another, and where the first sound of a name was one that nobody here can say, the letter has become
 * a vowel. Letters that are left over are put to sounds that have none.
 */
export function borrowLetters(loan: Loan, marks: boolean): void {
  const { draft, m, needs, lender } = loan;
  const places = new Map(lender.script.order.map((id, i) => [id, i]));
  const list = loan.from
    .filter((s) => !s.mark)
    .map((sign) => {
      const was = soundOf(loan, sign);
      const name = lender.names.get(sign.id) ?? (was === 0 ? '' : isVowel(was) ? of(was) : of(was) + of(needsOf(lender.speech).sounds.vowels[0] ?? seg('a')));
      const bent = was === 0 ? '' : bend(name, m);
      return { sign, was, bent, says: bent === '' ? 0 : bent.charCodeAt(0) };
    })
    .filter((x) => x.says > 0)
    .sort((a, b) => (places.get(a.sign.id) ?? 999) - (places.get(b.sign.id) ?? 999));
  const letters: Letter[] = [];
  const spare: typeof list = [];
  const give = (x: (typeof list)[number], sound: number, near: boolean): void => {
    const s = loan.take(x.sign.id, { name: x.bent });
    draft.read(s, m.year, { t: 'sound', form: of(sound) }, heft(shareOf(needs, sound)), near ? { t: 'near', to: of(x.says) } : { t: 'heard', as: of(x.was) });
    letters.push({ sign: s, sound });
  };
  for (const x of list) {
    const best = list.filter((y) => y.says === x.says).sort((a, b) => distance(a.was, a.says) - distance(b.was, b.says))[0]!;
    if (best === x) give(x, x.says, false);
    else spare.push(x);
  }
  const take = (sound: number, cost: (was: number) => number, most: number): void => {
    let best: { i: number; d: number } | undefined;
    spare.forEach((x, i) => {
      const d = cost(x.was);
      if (d < (best?.d ?? most)) best = { i, d };
    });
    if (best) give(spare.splice(best.i, 1)[0]!, sound, true);
  };
  const missing = (among: readonly number[]): number[] => among.filter((c) => !letters.some((l) => l.sound === c));
  for (const c of missing(consonantsOf(needs))) take(c, (was) => (isVowel(was) ? 9 : distance(was, c)), 0.34);
  fill(draft, m, letters, 0.012);

  // Once one letter is read as a vowel, people see what vowels are good for.
  const vowels = needs.sounds.vowels.filter((v) => shareOf(needs, v) > 0.03);
  const begun = letters.some((l) => isVowel(l.sound));
  if (marks) return withMarks(loan, letters, vowels);
  if (begun) {
    for (const v of missing(vowels)) take(v, (was) => strange(was, v), 1.2);
    for (const v of missing(vowels)) {
      const l = nearestOf(v, letters, 0.45);
      if (l && shareOf(needs, v) > 0.07 && draft.rng.fork('vowel', v).chance(0.7)) letters.push({ sign: marked(draft, m.year, of(v), shareOf(needs, v), l.sign, of(l.sound)), sound: v });
    }
  }
  const served = vowels.reduce((n, v) => n + (letters.some((l) => l.sound === v) ? shareOf(needs, v) : 0), 0);
  finish(loan, served > 0.6 ? 'alphabet' : 'abjad', served > 0.6 ? 'all' : begun || lender.script.habits.vowels !== 'none' ? 'some' : 'none');
}

/** Each consonant says its commonest vowel as well, and small marks around it say that it is another, or none. */
function withMarks(loan: Loan, letters: readonly Letter[], vowels: readonly number[]): void {
  const { draft, m, needs } = loan;
  const rng = draft.rng.fork('marks');
  const inherent = needs.sounds.vowels[0]!;
  for (const { sign, sound } of letters) {
    const r = sign.readings.find((x) => x.reading.t === 'sound' && x.reading.form === of(sound))!;
    if (!isVowel(sound)) r.reading = { t: 'sound', form: of(sound) + of(inherent) };
  }
  if (!letters.some((l) => l.sound === inherent)) {
    // The bare vowel stands at the beginning of words: a letter that says nothing but it.
    const s = draft.sign(m.year, { t: 'invented' }, { name: of(inherent) });
    draft.read(s, m.year, { t: 'sound', form: of(inherent) }, heft(0.03), { t: 'set' });
  }
  const places = ['above', 'below', 'after'] as const;
  const old = loan.from.filter((s) => s.mark);
  for (const v of [...vowels.filter((x) => x !== inherent), 0]) {
    const shown = old.find((s) => !loan.taken.has(s.id) && loan.lender.values.some((x) => x.sign === s.id && (v === 0 ? x.form === '' : x.form !== '' && distance(x.form.charCodeAt(0), v) < 0.16)));
    const mark = shown?.mark ?? rng.pick(places);
    const s = shown ? loan.take(shown.id, { mark }) : draft.sign(m.year, { t: 'invented' }, { mark });
    draft.read(s, m.year, { t: 'sound', form: v === 0 ? '' : of(v) }, v === 0 ? 2 : heft(shareOf(needs, v)), shown ? { t: 'heard', as: v === 0 ? '' : of(v) } : { t: 'set' });
  }
  finish(loan, 'abugida', 'all');
}

function finish(loan: Loan, kind: 'abjad' | 'alphabet' | 'abugida', vowels: SpellingHabits['vowels']): void {
  loan.draft.script.habits = { ...smallHabits(loan.draft, loan.m), ...LETTERS, vowels };
  loan.draft.setKind(loan.m.year, kind);
}

/**
 * Somebody has seen that others write, or been told of it, and sits down to do the same for his own people: with shapes of
 * his own, a few of theirs that he remembers without knowing what they say, and a sign for each thing he hears.
 */
export function thinkUp(loan: Loan, leaf: boolean): void {
  const { draft, m, needs } = loan;
  const rng = draft.rng.fork('think');
  const syllables = wants(needs.open, 0.985, 96, 0);
  const kind = syllables.length <= 84 && rng.chance(needs.shut < 0.2 ? 0.75 : needs.shut < 0.32 ? 0.45 : 0.1) ? 'syllabary' : rng.chance(leaf ? 0.6 : 0.2) ? 'abugida' : 'alphabet';
  // What the picture of a ware says he could see, so he does not take that for a sound.
  const seen = rng.sample(loan.from.filter((s) => !s.mark && readingsIn(s, m.year).some((r) => r.reading.t !== 'mark' && r.reading.t !== 'goods')), rng.between(2, 7)).map((s) => s.id);
  const make = (sound: Form, share: number, more: Pick<Sign, 'name' | 'mark'> = {}): Sign => {
    const id = more.mark || !rng.chance(0.25) ? undefined : seen.pop();
    const s = id === undefined ? draft.sign(m.year, { t: 'invented' }, more) : loan.take(id, more);
    draft.read(s, m.year, { t: 'sound', form: sound }, heft(share), { t: 'set' });
    return s;
  };
  // Such people put things in order: sounds made alike stand together.
  const consonants = consonantsOf(needs).sort((a, b) => a - b);
  const vowels = needs.sounds.vowels.filter((v) => shareOf(needs, v) > 0.02).sort((a, b) => a - b);
  const inherent = needs.sounds.vowels[0]!;
  if (kind === 'syllabary') {
    const alone = needs.shut > 0.12 && rng.chance(0.6);
    for (const { sound, share } of syllables.sort((a, b) => a.sound.length - b.sound.length || (a.sound < b.sound ? -1 : 1))) make(sound, share);
    if (alone) for (const [f, share] of codas(needs).slice(0, 14)) make(f, share);
    draft.script.habits = { ...smallHabits(draft, m), coda: alone ? 'signs' : rng.chance(0.5) ? 'left-out' : 'borrowed-vowel', vowels: 'all', classes: null };
    draft.setKind(m.year, 'syllabary');
    return;
  }
  if (kind === 'alphabet') {
    for (const v of vowels) make(of(v), shareOf(needs, v), { name: of(v) });
    for (const c of consonants) make(of(c), shareOf(needs, c), { name: of(c) + of(inherent) });
    return finish(loan, 'alphabet', 'all');
  }
  make(of(inherent), 0.03, { name: of(inherent) });
  for (const c of consonants) make(of(c) + of(inherent), shareOf(needs, c), { name: of(c) + of(inherent) });
  for (const v of vowels) if (v !== inherent) make(of(v), shareOf(needs, v), { mark: rng.pick(['above', 'below', 'after'] as const) });
  make('', 0.01, { mark: rng.pick(['above', 'below'] as const) });
  finish(loan, 'abugida', 'all');
}

/** The consonants that close syllables, commonest first. */
function codas(needs: Needs): [Form, number][] {
  const out = new Map<Form, number>();
  for (const [f, w] of needs.closed) out.set(f[1]!, (out.get(f[1]!) ?? 0) + w * needs.shut);
  return sorted(out);
}

/** Letters by their place in the list, for those who count with them. */
export const lettersInOrder = (draft: Draft, year: number): SignId[] => draft.script.order.filter((id) => !draft.get(id).mark && readingsIn(draft.get(id), year).some((r) => r.reading.t === 'sound'));

export const isLetters = (draft: Draft, year: number): boolean => ['abjad', 'alphabet', 'abugida'].includes(kindIn(draft.script, year));
