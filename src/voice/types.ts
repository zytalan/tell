/**
 * Contract of the voice: `synthesise(words, sampleRate, options) -> Speech` (synth.ts) turns forms of any language into
 * sound, and `play(words, options)` (play.ts) lets a browser hear it.
 */

/** Who is speaking. */
export interface Voice {
  /** Mean pitch in Hz: about 115 for a man, 200 for a woman. */
  f0: number;
  /** Scale of the resonances, larger for a shorter vocal tract: 1 for a man, 1.17 for a woman, 1.3 for a child. */
  tract: number;
  /** 0 = clear, 0.3 = soft and close, 1 = a whisper with some voice in it. */
  breath: number;
  /** 0 = even, 1 = creaks most of the time. */
  creak: number;
  /** In years. Makes no difference up to 55; from there on lower, slower, shakier and shorter of breath. */
  age: number;
  /** Tempo: 1 = careful, 1.5 = fluent, 0.7 = dictating. */
  rate: number;
}

/**
 * - `word`: each word by itself, as when somebody is asked for it; a pause after each.
 * - `sentence`: running speech, falling at a full stop.
 * - `question`: the same, rising at the end.
 * - `chant`: every syllable held on a note of a small scale.
 * - `lament`: slow, unsteady, sinking from the first syllable of a phrase to the last.
 */
export type Mode = 'word' | 'sentence' | 'question' | 'chant' | 'lament';

export interface SayOptions {
  voice?: Partial<Voice>;
  mode?: Mode;
  /**
   * Seconds of silence after each word. 0.4 or more is a full stop (the voice falls and starts afresh), less is a comma,
   * 0 joins the word to the next. Left out: a pause after every word in `word`, and in the other modes a short one
   * where a reader would have to breathe.
   */
  pauses?: number[];
  /**
   * Length of each syllable (vowel) of the whole text in beats, for `chant` and `lament`. Left out: one beat for a light
   * syllable, two for a heavy one.
   */
  beats?: number[];
  /** Echo of the room, 0..1. */
  room?: number;
  /** A wall between speaker and listener, 0 (none) .. 1 (hardly the words). From 0.2 on the hissing sounds suffer. */
  wall?: number;
  /** Colour of a wax cylinder, 0 (none) .. 1 (worn). */
  wax?: number;
}

/** Where a word lies in the sound, in seconds. */
export interface Mark {
  word: number;
  from: number;
  to: number;
}

export interface Speech {
  samples: Float32Array;
  marks: Mark[];
}
