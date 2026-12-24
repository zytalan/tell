/**
 * When and how high: durations, phrasing, loudness and melody. The result is a score that track.ts turns into movements
 * of the vocal tract.
 *
 * Durations follow the multiplicative rules of Klatt 1979. Melody follows Xu's target approximation: every syllable has a
 * pitch target, level or gliding, and the voice moves towards it through a critically damped filter without ever quite
 * resting, so that neighbouring tones colour each other as they do in real speech.
 */
import type { Form } from '../tongue/types.ts';
import { isStressed, isVowel, toneOf } from '../tongue/phon/segments.ts';
import { TAU, clamp, dexp, dpow, dsin, lerp, ramp, smoothstep, type Rng } from '../kernel/index.ts';
import { phoneOf, type ConsonantPhone, type Phone } from './phones.ts';
import type { Mark, Mode, SayOptions, Voice } from './types.ts';

/** Seconds per control tick. */
export const TICK = 0.001;

export const DEFAULT_VOICE: Voice = { f0: 115, tract: 1, breath: 0.3, creak: 0.12, age: 40, rate: 1 };

/** Some people to begin with. */
export const VOICES: Readonly<Record<string, Voice>> = {
  man: DEFAULT_VOICE,
  woman: { f0: 200, tract: 1.17, breath: 0.35, creak: 0.08, age: 35, rate: 1.03 },
  'old-man': { f0: 122, tract: 1, breath: 0.35, creak: 0.25, age: 82, rate: 1 },
  'old-woman': { f0: 195, tract: 1.15, breath: 0.4, creak: 0.2, age: 84, rate: 1 },
};

/** One sound in its place. */
export interface Unit {
  phone: Phone;
  word: number;
  /** Seconds. A consonant lasts from closing to opening, a vowel from the release before it to the closure after it. */
  from: number;
  to: number;
  /** Seconds after `to` kept free for the release into silence or into another closure. */
  rest: number;
  /** Loudness in dB against a stressed vowel. */
  level: number;
  stressed: boolean;
  /** Next to silence. */
  first: boolean;
  last: boolean;
  /** A closure that runs on into the next one, without a burst of its own. */
  held: boolean;
}

export interface Score {
  /** The voice as it sounds at its age. */
  voice: Voice;
  /** 0 up to 55 years, 1 at 90. */
  frailty: number;
  units: Unit[];
  marks: Mark[];
  /** Seconds, including a little silence at both ends. */
  length: number;
  /** Per tick: pitch in semitones against the voice's own, and loudness in dB on top of the units'. */
  pitch: Float32Array;
  swell: Float32Array;
  /** Audible intakes of breath, in seconds. */
  breaths: { from: number; to: number }[];
}

// ---------------------------------------------------------------------------------------------------------------
// Structure: sounds, syllables, phrases
// ---------------------------------------------------------------------------------------------------------------

interface Sound {
  phone: Phone;
  word: number;
  syllable: number;
  part: 'onset' | 'nucleus' | 'coda';
  double: boolean;
  seconds: number;
  rest: number;
  held: boolean;
}

interface Syllable {
  word: number;
  phrase: number;
  /** Range of sounds, end exclusive. */
  start: number;
  end: number;
  nucleus: number;
  stressed: boolean;
  tone: number;
  heavy: boolean;
  /** Position in the word, and how many syllables the word has. */
  index: number;
  count: number;
}

type Cadence = 'stop' | 'comma' | 'rise';

interface Phrase {
  /** Range of syllables, end exclusive. */
  start: number;
  end: number;
  pause: number;
  cadence: Cadence;
}

/** Number of notes `beats` must supply for a word: its vowels, or one for a word without any. */
export function syllableCount(form: Form): number {
  let n = 0;
  for (let i = 0; i < form.length; i++) if (isVowel(form.charCodeAt(i))) n++;
  return Math.max(form.length > 0 ? 1 : 0, n);
}

/** Tongue tip and blade share one closure ([tt͡ʃ]); everything else needs the very same place. */
function sameClosure(a: ConsonantPhone, b: ConsonantPhone): boolean {
  const tip = (p: ConsonantPhone): string =>
    p.seg.place === 'dental' || p.seg.place === 'postalveolar' ? 'alveolar' : p.seg.place;
  return a.closed && b.closed && tip(a) === tip(b);
}

function structure(words: readonly Form[]): { sounds: Sound[]; syllables: Syllable[] } {
  const sounds: Sound[] = [];
  const syllables: Syllable[] = [];
  words.forEach((form, word) => {
    const phones: Phone[] = [];
    const codes: number[] = [];
    const double: boolean[] = [];
    for (let i = 0; i < form.length; i++) {
      const code = form.charCodeAt(i);
      if ((code & 0xff) === 0) continue;
      const phone = phoneOf(code);
      if (phone.kind === 'C' && codes.length > 0 && codes[codes.length - 1] === code) {
        double[double.length - 1] = true;
        continue;
      }
      phones.push(phone);
      codes.push(code);
      double.push(false);
    }
    if (phones.length === 0) return;
    const nuclei: number[] = [];
    phones.forEach((p, i) => {
      if (p.kind === 'V') nuclei.push(i);
    });
    if (nuclei.length === 0) {
      let best = 0;
      phones.forEach((p, i) => {
        if (p.seg.sonority > phones[best]!.seg.sonority) best = i;
      });
      nuclei.push(best);
    }
    const starts = [0];
    for (let n = 1; n < nuclei.length; n++) {
      // The onset takes consonants for as long as they rise in sonority towards the vowel; a double one is split.
      let cut = nuclei[n]!;
      while (cut - 1 > nuclei[n - 1]! && (cut === nuclei[n]! || (!double[cut] && phones[cut - 1]!.seg.sonority < phones[cut]!.seg.sonority))) cut--;
      starts.push(cut);
    }
    const base = sounds.length;
    nuclei.forEach((nucleus, n) => {
      const start = starts[n]!;
      const end = n + 1 < nuclei.length ? starts[n + 1]! : phones.length;
      const seg = phones[nucleus]!.seg;
      const closedByDouble = end < phones.length && double[end]!;
      for (let i = start; i < end; i++) {
        const part = i < nucleus ? 'onset' : i === nucleus ? 'nucleus' : 'coda';
        sounds.push({ phone: phones[i]!, word, syllable: syllables.length, part, double: double[i]!, seconds: 0, rest: 0, held: false });
      }
      syllables.push({
        word,
        phrase: 0,
        start: base + start,
        end: base + end,
        nucleus: base + nucleus,
        stressed: isStressed(codes[nucleus]!),
        tone: seg.kind === 'V' ? toneOf(codes[nucleus]!) : 0,
        heavy: (seg.kind === 'V' && seg.long) || end - 1 > nucleus || closedByDouble,
        index: n,
        count: nuclei.length,
      });
    });
  });
  return { sounds, syllables };
}

const FULL_STOP = 0.4;

/** Seconds of silence after each word. */
function silences(words: number, mode: Mode, given: number[] | undefined, frailty: number): number[] {
  const slow = 1 + 0.3 * frailty;
  if (given) return Array.from({ length: words }, (_, i) => Math.max(0, given[i] ?? 0) * slow);
  const out = new Array<number>(words).fill(0);
  if (mode === 'word') return out.map((_, i) => (i + 1 < words ? 0.5 * slow : 0));
  // Nobody says more than about nine words on one breath, and an old speaker fewer.
  const reach = mode === 'lament' ? 4 : mode === 'chant' ? 5 : 9 - 3 * frailty;
  const groups = Math.ceil(words / reach);
  for (let g = 1; g < groups; g++) out[Math.round((words * g) / groups) - 1] = (mode === 'sentence' || mode === 'question' ? 0.26 : 0.36) * slow;
  return out;
}

function phrases(syllables: Syllable[], pauses: number[], mode: Mode): Phrase[] {
  const out: Phrase[] = [];
  let start = 0;
  for (let i = 0; i < syllables.length; i++) {
    const word = syllables[i]!.word;
    const next = syllables[i + 1];
    if (next && next.word === word) continue;
    let pause = 0;
    // Words without any sounds pass their pause on.
    for (let w = word; w < (next ? next.word : pauses.length); w++) pause = Math.max(pause, pauses[w] ?? 0);
    if (next && pause <= 0) continue;
    const ends = !next || pause >= FULL_STOP || mode === 'word';
    out.push({ start, end: i + 1, pause, cadence: !ends ? 'comma' : mode === 'question' ? 'rise' : 'stop' });
    for (let k = start; k <= i; k++) syllables[k]!.phrase = out.length - 1;
    start = i + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Durations
// ---------------------------------------------------------------------------------------------------------------

const PACE: Record<Mode, number> = { word: 1, sentence: 1.17, question: 1.17, chant: 1, lament: 0.82 };

function setDurations(sounds: Sound[], syllables: Syllable[], tunes: Phrase[], mode: Mode, voice: Voice, rng: Rng): void {
  const pace = PACE[mode] * voice.rate;
  const stressful = new Set(syllables.filter((s) => s.stressed).map((s) => s.word));
  for (const phrase of tunes) {
    const first = syllables[phrase.start]!.start;
    const last = syllables[phrase.end - 1]!.end - 1;
    for (let i = first; i <= last; i++) {
      const s = sounds[i]!;
      const syl = syllables[s.syllable]!;
      const before = i > first ? sounds[i - 1]! : undefined;
      const after = i < last ? sounds[i + 1]! : undefined;
      const closing = phrase.end - 1 - s.syllable;
      // People are never exact, but always inexact in the same way about the same word.
      let k = 1 + 0.045 * clamp(rng.gauss(), -2, 2);
      if (s.phone.kind === 'V') {
        const long = s.phone.seg.long;
        if (syl.stressed) k *= long ? 1.14 : 1.22;
        else if (stressful.has(syl.word)) k *= long ? 0.92 : 0.84;
        k *= 1.05 - 0.05 * Math.min(syl.count, 5);
        if (closing === 0) k *= (long ? 1.22 : 1.38) * (phrase.cadence === 'comma' ? 0.93 : 1);
        else if (closing === 1) k *= 1.07;
        if (after?.phone.kind === 'C') {
          const g = after.phone.glottis;
          k *= after.part === 'coda' ? 0.93 : 1;
          k *= g === 'voiced' || g === 'slack' || g === 'sinking' ? 1.06 : 0.95;
        }
        s.seconds = Math.max(0.045, (s.phone.hold * k) / pace);
        // An aspirated stop takes its breath partly from the vowel, partly from the clock.
        if (before?.phone.kind === 'C') s.seconds += 0.6 * lagOf(before.phone, voice.rate);
      } else {
        const phone = s.phone;
        if (s.double) k *= phone.closed && phone.velum === 0 ? 1.95 : 1.75;
        if (s.part === 'nucleus') k *= 1.7;
        if (syl.stressed && s.part === 'onset') k *= 1.1;
        if ((before?.phone.kind === 'C' && before.word === s.word) || (after?.phone.kind === 'C' && after.word === s.word)) k *= 0.86;
        if (closing === 0 && s.part === 'coda') k *= phone.burst ? 1.05 : 1.25;
        s.seconds = (phone.hold * k + phone.friction * (0.4 + 0.6 * k)) / dpow(pace, 0.75);
        // Before the first sound the mouth may close as early as it likes; only a voiced closure is heard.
        if (!before && phone.closed && phone.voice === -Infinity) s.seconds = 0.012 + (phone.friction * k) / dpow(pace, 0.75);
        const next = after?.phone;
        s.held = !!next && next.kind === 'C' && phone.friction === 0 && phone.velum === 0 && sameClosure(phone, next);
        if (phone.burst && !s.held) {
          if (!next) s.rest = phone.voice > -Infinity ? 0.05 : phone.glottis === 'spread' ? 0.11 : 0.08;
          else if (next.kind === 'C' && next.closed) s.rest = 0.02 / pace;
          else if (next.kind === 'C' && next.hiss) s.rest = 0.004;
        } else if (!next && phone.hiss) s.rest = 0.015;
      }
    }
  }
}

/** Voice onset time shrinks when people hurry, though less than the vowels do. */
export function lagOf(phone: ConsonantPhone, rate: number): number {
  return phone.lag / dpow(clamp(rate, 0.6, 2), 0.5);
}

/** Chant: vowels are stretched so that they begin on the beat. */
function setToBeats(sounds: Sound[], syllables: Syllable[], tunes: Phrase[], beats: readonly number[], voice: Voice): void {
  const beat = 0.34 / voice.rate;
  for (const phrase of tunes) {
    for (let i = phrase.start; i < phrase.end; i++) {
      const syl = syllables[i]!;
      const end = i + 1 < phrase.end ? syllables[i + 1]!.nucleus : syl.end;
      let others = 0;
      for (let k = syl.nucleus + 1; k < end; k++) others += sounds[k]!.seconds + sounds[k]!.rest;
      const room = beats[i]! * beat + (i + 1 === phrase.end ? 0.8 * beat : 0);
      sounds[syl.nucleus]!.seconds = Math.max(0.08, room - others);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Melody
// ---------------------------------------------------------------------------------------------------------------

/** A pitch target in semitones, gliding from `a` to `b`, and how briskly the voice goes there. */
interface Target {
  a: number;
  b: number;
  speed: number;
}

/** Tones, by their number in the form encoding. Contours aim beyond what is heard, because the voice trails behind. */
const TONE: readonly Target[] = [
  { a: -0.6, b: -1, speed: 30 },
  { a: 4.2, b: 4.4, speed: 52 },
  { a: -4.6, b: -5.6, speed: 48 },
  { a: 0, b: -0.2, speed: 48 },
  { a: -6, b: 7.5, speed: 58 },
  { a: 7, b: -8, speed: 58 },
];

/** Four small scales, from bright to dark. The heavier the syllables of a text, the darker its scale. */
const SCALES = [
  [0, 2, 4, 7],
  [0, 2, 3, 7],
  [0, 3, 5, 7],
  [0, 1, 5, 7],
] as const;

function speechTargets(syllables: Syllable[], phrase: Phrase, tonal: boolean, mode: Mode, rng: Rng): Target[] {
  const syls = syllables.slice(phrase.start, phrase.end);
  const n = syls.length;
  const out: Target[] = [];
  const asking = phrase.cadence === 'rise';
  const accents = syls.filter((s) => s.stressed).length;
  const nuclear = syls.map((s) => s.stressed).lastIndexOf(true);
  let accent = 0;
  let level = 0;
  for (let i = 0; i < n; i++) {
    const s = syls[i]!;
    const last = i === n - 1;
    const wobble = 0.35 * clamp(rng.gauss(), -2, 2);
    if (tonal) {
      const t = TONE[s.tone]!;
      const range = s.stressed ? 1.12 : 1;
      const lift = asking ? 1.2 : 0;
      const tail = !last ? 0 : asking ? 3.2 : phrase.cadence === 'stop' ? -1.4 : 0.6;
      out.push({ a: t.a * range + lift + wobble, b: t.b * range + lift + tail + wobble, speed: t.speed });
      continue;
    }
    if (s.stressed) {
      // Later accents are lower than earlier ones, but no two are alike; the last one carries the point of the sentence.
      const height = mode === 'word' ? 5 : (accent === 0 ? 5.2 : 4.4) * dpow(0.9, Math.min(accent, 5)) * (0.8 + 0.4 * rng.float());
      const h = (i === nuclear && accents > 1 ? Math.max(3.8, height) : height) + wobble;
      accent++;
      level = h;
      if (!last) out.push({ a: h - 0.5, b: h + 0.6, speed: 50 });
      else if (asking) out.push({ a: -2.5, b: 11, speed: 44 });
      else if (phrase.cadence === 'comma') out.push({ a: 0.5 * h, b: h + 1, speed: 46 });
      else out.push({ a: h + 2.2, b: -8.5, speed: 50 });
      continue;
    }
    if (last) {
      if (asking) out.push({ a: 0.5, b: 10, speed: 42 });
      else if (phrase.cadence === 'comma') out.push({ a: -1.6, b: 2.8, speed: 40 });
      else out.push({ a: -4 + wobble, b: -6.8, speed: 44 });
    } else if (accents === 0) {
      // A language without stress has the melody of the phrase and nothing else: a low rise and a long gentle fall.
      const at = i / Math.max(1, n - 1);
      out.push({ a: (i === 0 ? 0 : 3 - 3 * at) + wobble, b: (i === 0 ? 1.6 : 2.6 - 3 * at) + wobble, speed: 38 });
    } else if (accent === 0) {
      out.push({ a: -0.2 + wobble, b: 0.3 + wobble, speed: 34 });
    } else {
      level = lerp(level, asking && i > nuclear ? 0.5 : -2.4, 0.75);
      out.push({ a: level + wobble, b: level - 0.4 + wobble, speed: 36 });
    }
  }
  return out;
}

function chantTargets(syllables: Syllable[], phrase: Phrase, tonal: boolean): Target[] {
  const heavy = syllables.filter((s) => s.heavy).length / syllables.length;
  const scale = SCALES[Math.min(3, Math.floor(heavy * 4))]!;
  const n = phrase.end - phrase.start;
  return syllables.slice(phrase.start, phrase.end).map((s, i) => {
    let from: number = s.stressed ? (s.heavy ? 3 : 2) : 1;
    let to = from;
    if (tonal && s.tone > 0) {
      from = [1, 2, 0, 1, 0, 2][s.tone]!;
      to = [1, 2, 0, 1, 2, 0][s.tone]!;
    }
    // The first note leads up to the reciting tone; the last two settle on the final.
    if (i === 0 && n > 3 && !s.stressed) from = to = 0;
    if (n > 1 && i === n - 2) from = to = phrase.cadence === 'comma' ? 2 : 1;
    if (i === n - 1) from = to = phrase.cadence === 'comma' ? 1 : 0;
    return { a: scale[from]! + 2, b: scale[to]! + 2, speed: 75 };
  });
}

function lamentTargets(syllables: Syllable[], phrase: Phrase, tonal: boolean, rng: Rng): Target[] {
  const n = phrase.end - phrase.start;
  return syllables.slice(phrase.start, phrase.end).map((s, i) => {
    const line = lerp(7.5, -4.5, n > 1 ? i / (n - 1) : 0.3) + 0.5 * clamp(rng.gauss(), -2, 2);
    const tone = tonal ? TONE[s.tone]! : { a: 0, b: 0 };
    // Weight shows as a sob: the note is overshot and slid down from.
    const sob = s.stressed || (!tonal && s.heavy) ? 2.8 : 0.7;
    return { a: line + sob + 0.35 * tone.a, b: line - 1.6 + 0.35 * tone.b, speed: 46 };
  });
}

/** Move through the targets; ticks outside the phrase are left alone. */
function followTargets(pitch: Float32Array, spans: readonly (readonly [from: number, to: number])[], targets: readonly Target[], slope: number): void {
  const start = spans[0]![0];
  let y1 = targets[0]!.a - 0.8;
  let y2 = y1;
  let y3 = y1;
  spans.forEach(([from, to], i) => {
    const { a, b, speed } = targets[i]!;
    const gain = 1 - dexp(-speed * TICK);
    const t0 = Math.round(from / TICK);
    const t1 = Math.min(pitch.length, Math.round(to / TICK));
    for (let t = t0; t < t1; t++) {
      const x = lerp(a, b, (t - t0) / Math.max(1, t1 - t0));
      y1 += (x - y1) * gain;
      y2 += (y1 - y2) * gain;
      y3 += (y2 - y3) * gain;
      pitch[t] = y3 - Math.min(3.2, slope * (t * TICK - start));
    }
  });
}

/** Slow involuntary movement: a sum of incommensurable sines, as in Klatt & Klatt 1990, with the depth itself wandering. */
function unsteady(t: number, phase: number): number {
  return (dsin(TAU * 4.7 * t + phase) + dsin(TAU * 7.1 * t + 2.1 * phase) + 0.6 * dsin(TAU * 12.7 * t + 3.7 * phase)) / 2.6;
}

// ---------------------------------------------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------------------------------------------

/** What age does to a voice. */
function aged(voice: Voice, frailty: number): Voice {
  return {
    ...voice,
    // Women's voices drop by some two semitones in old age, men's hardly.
    f0: voice.f0 * (1 - frailty * lerp(0.06, 0.15, ramp(voice.tract, 1, 1.17))),
    tract: voice.tract * (1 - 0.035 * frailty),
    breath: Math.min(1, voice.breath + 0.22 * frailty),
    creak: Math.min(1, voice.creak + 0.2 * frailty),
    rate: voice.rate * (1 - 0.2 * frailty),
  };
}

/** Silence kept before the first sound, and the longest a sound may ring on after the last. */
const LEAD = 0.03;

export function score(words: readonly Form[], options: SayOptions, rng: Rng): Score {
  const mode = options.mode ?? 'word';
  const own = { ...DEFAULT_VOICE, ...options.voice };
  const frailty = ramp(own.age, 55, 90);
  const voice = aged(own, frailty);
  const { sounds, syllables } = structure(words);
  const pauses = silences(words.length, mode, options.pauses, frailty);
  const tunes = phrases(syllables, pauses, mode);
  setDurations(sounds, syllables, tunes, mode, voice, rng.fork('time'));
  const beats = syllables.map((s, i) => options.beats?.[i] ?? (s.heavy ? 2 : 1));
  if (mode === 'chant') setToBeats(sounds, syllables, tunes, beats, voice);
  if (mode === 'lament') {
    tunes.forEach((p) => {
      for (let i = p.start; i < p.end; i++) {
        const given = options.beats?.[i];
        sounds[syllables[i]!.nucleus]!.seconds *= (i === p.end - 1 ? 1.9 : syllables[i]!.stressed ? 1.5 : 1.15) * (given === undefined ? 1 : clamp(given / 1.5, 0.6, 2));
      }
    });
  }

  // Lay the sounds out in time.
  const units: Unit[] = [];
  const spans: [number, number][] = [];
  const breaths: Score['breaths'] = [];
  const marks: Mark[] = [];
  const stressful = new Set(syllables.filter((s) => s.stressed).map((s) => s.word));
  let now = LEAD;
  tunes.forEach((phrase, p) => {
    const firstSound = syllables[phrase.start]!.start;
    const lastSound = syllables[phrase.end - 1]!.end - 1;
    for (let k = phrase.start; k < phrase.end; k++) {
      const syl = syllables[k]!;
      const from = now;
      for (let i = syl.start; i < syl.end; i++) {
        const s = sounds[i]!;
        const quiet = syl.stressed ? 0 : stressful.has(syl.word) ? -2.6 : -1.2;
        units.push({
          phone: s.phone, word: s.word, from: now, to: now + s.seconds, rest: s.rest,
          level: quiet - (k === phrase.end - 1 && phrase.cadence === 'stop' && mode !== 'chant' ? 1.2 : 0),
          stressed: syl.stressed, first: i === firstSound, last: i === lastSound, held: s.held,
        });
        now += s.seconds + s.rest;
        const mark = marks[marks.length - 1];
        if (mark && mark.word === s.word) mark.to = now;
        else marks.push({ word: s.word, from: units[units.length - 1]!.from, to: now });
      }
      spans.push([from, now]);
    }
    if (mode !== 'word' && p + 1 < tunes.length && phrase.pause >= 0.33) {
      breaths.push({ from: now + 0.1, to: now + phrase.pause - 0.03 });
    }
    now += phrase.pause;
  });
  const length = now + 0.12;

  const ticks = Math.ceil(length / TICK) + 1;
  const pitch = new Float32Array(ticks);
  const swell = new Float32Array(ticks);
  if (units.length === 0) return { voice, frailty, units, marks, length, pitch, swell, breaths };

  const tonal = syllables.some((s) => s.tone > 0);
  tunes.forEach((phrase, p) => {
    const draw = rng.fork('melody', p);
    const targets = mode === 'chant' ? chantTargets(syllables, phrase, tonal)
      : mode === 'lament' ? lamentTargets(syllables, phrase, tonal, draw)
        : speechTargets(syllables, phrase, tonal, mode, draw);
    // The breath gives out: pitch and loudness sink through a phrase and start afresh with the next.
    followTargets(pitch, spans.slice(phrase.start, phrase.end), targets, mode === 'sentence' || mode === 'question' ? 0.9 : 0);
    const t0 = spans[phrase.start]![0];
    const t1 = spans[phrase.end - 1]![1];
    for (let t = Math.round(t0 / TICK); t < Math.min(ticks, Math.round(t1 / TICK)); t++) {
      swell[t] = mode === 'word' ? 0 : -Math.min(3, 0.8 * (t * TICK - t0));
    }
  });

  microprosody(units, pitch, tonal || mode === 'chant' ? 0.5 : 1);
  const drift = rng.fork('drift');
  const phase = drift.range(0, TAU);
  const waver = drift.range(0, TAU);
  // A sung note trembles on purpose, an old voice because it must.
  const tremble = 0.09 + 0.5 * frailty * frailty + (mode === 'lament' ? 0.22 : 0);
  for (let t = 0; t < ticks; t++) {
    const s = t * TICK;
    const shake = dsin(TAU * 5.1 * s + waver + 0.8 * dsin(TAU * 0.7 * s)) * (0.65 + 0.35 * dsin(TAU * 0.43 * s + phase));
    pitch[t]! += 0.13 * unsteady(s, phase) + tremble * shake;
    swell[t]! += (0.3 + 1.7 * frailty + (mode === 'lament' ? 0.8 : 0)) * shake + 0.25 * unsteady(s + 9.1, phase);
  }
  if (mode === 'chant') {
    for (const u of units) {
      if (u.phone.kind !== 'V') continue;
      for (let t = Math.round(u.from / TICK); t < u.to / TICK; t++) {
        const held = t * TICK - u.from;
        pitch[t]! += 0.28 * smoothstep(held, 0.22, 0.55) * dsin(TAU * 5.3 * held);
      }
    }
  }
  return { voice, frailty, units, marks, length, pitch, swell, breaths };
}

/** The small print of pitch: voiced stops pull it down, breath pushes it up, high vowels sit higher than low ones. */
function microprosody(units: readonly Unit[], pitch: Float32Array, depth: number): void {
  units.forEach((u, i) => {
    if (u.phone.kind === 'V') {
      const lift = 0.17 * (u.phone.seg.height - 3);
      const t0 = Math.round(u.from / TICK);
      const t1 = Math.min(pitch.length, Math.round(u.to / TICK));
      const edge = 0.03 / TICK;
      for (let t = t0; t < t1; t++) pitch[t]! += depth * lift * Math.min(1, (t - t0) / edge, (t1 - t) / edge);
      return;
    }
    if (u.phone.pitch === 0) return;
    const next = units[i + 1];
    const from = Math.round(u.from / TICK);
    const release = Math.round((u.to + (next?.phone.kind === 'V' ? Math.min(u.phone.lag, 0.05) : 0)) / TICK);
    const until = next && !u.last ? next.to / TICK : release;
    for (let t = from; t < Math.min(pitch.length, until); t++) {
      const k = t < release ? (t - from) / (release - from) : dexp((-(t - release) * TICK) / 0.04);
      pitch[t]! += depth * u.phone.pitch * k;
    }
  });
}
