# Spec: voice

Folder `src/voice`. Input: `Form`s (see `src/tongue/types.ts`) and the feature table `src/tongue/phon/segments.ts`. Output: audio samples. Tests `test/voice.test.ts`, command `tools/commands/say.ts`.

Dead languages, spoken aloud. A small formant synthesiser in the tradition of Klatt (cascade of resonators for voiced sounds, parallel branch for noise), driven by the phonetic features that the sound laws work on, so that any language the
simulation comes up with can be heard, including sounds English does not have.

It should sound like a person behind a wall or on an old wax cylinder: soft, close, a little breathy, never like a robot. Intelligibility of phonetic contrasts matters more than naturalness: a listener must hear the difference between p, t, k, q; s, ʃ, x, h; a plain and an ejective; short and long;
oral and nasal; and the tones.

```ts
interface Voice { f0: number; tract: number /* 1 = adult male, 1.17 female */; breath: number; creak: number; age: number; rate: number }
interface SayOptions { voice?: Partial<Voice>; pauses?: number[]; mode?: 'word' | 'sentence' | 'question' | 'chant' | 'lament'; beats?: number[] }
synthesise(words: Form[], sampleRate: number, options?: SayOptions): { samples: Float32Array; marks: { word: number; from: number; to: number }[] }
```

- `phones.ts`: map each segment to targets: formants F1..F4 and bandwidths from vowel height, backness, rounding; loci and transitions for consonant places; noise spectra for fricatives and bursts; voice onset time for voiceless, voiced, aspirated, breathy, ejective (closure, sharp burst, silence, abrupt onset) and implosive;
  nasal poles and zeros; trills as amplitude-modulated closures, taps; laterals; pharyngeal lowering and backing; labialisation and palatalisation as offsets on neighbouring transitions; long segments.
- `prosody.ts`: durations by segment class, stress, position (final lengthening), word and phrase; f0 contour with declination, stress accents, tones as targets, phrase-final fall, question rise; the modes. In `chant`, syllables are held on a small scale chosen from the text's rhythm; in `lament` the line falls. Elderly voice: lower, slower, tremor, breath.
- `synth.ts`: the DSP. Glottal source with adjustable open quotient and jitter/shimmer, cascade/parallel formant filters updated every 5 ms with interpolation, radiation, gentle room (a few early reflections and a short diffuse tail) and an optional wax-cylinder colour (band-pass, crackle). Deterministic (use `Rng`), pure
  TypeScript, at least 20 times faster than real time.
- `play.ts`: a thin WebAudio player (`play(words, options)`, `stop()`, word-progress callback); this file may touch the browser, the others may not.

## Hear it

You cannot listen, so check with your eyes. `cli say --ipa "ˈpata kiˈnuː" --out out/x.wav` writes a WAV and `--spectrogram` draws a labelled spectrogram PNG with `tools/raster.ts` (window about 5 ms, 0 to 8 kHz, dark = loud). Compare with what phonetics textbooks show: formant positions of i a u, bursts and
transitions of p t k, voicing bar, aspiration, nasal murmur, frication bands of s ʃ x h, F2 and F3 of palatals and retroflexes. Check levels: no clipping, peak near -3 dBFS, no clicks at segment joins, no DC offset. Measure formants of steady vowels by LPC or spectrum peaks in a test and require them within
10 % of targets.

## Tests

Determinism; every segment of the table can be synthesised in V_V and #_V without NaN, silence or clipping; formant targets; durations (long > short by 1.6 or more, stressed > unstressed); tones produce the right f0 direction; speed.
