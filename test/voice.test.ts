import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ALL_CONSONANTS, ALL_VOWELS, SEGMENTS, STRESS_BIT, TONES, TONE_SHIFT, segByIpa } from '../src/tongue/phon/segments.ts';
import type { Form } from '../src/tongue/types.ts';
import { formants, gravity, level, meanPower, pitchAt } from '../src/voice/analyse.ts';
import { phoneOf } from '../src/voice/phones.ts';
import { Speaker, type Throat } from '../src/voice/play.ts';
import { VOICES, type Unit } from '../src/voice/prosody.ts';
import { prepare, synthesise } from '../src/voice/synth.ts';
import type { Mode, SayOptions } from '../src/voice/types.ts';

const RATE = 24000;
/** Without echo, so that what is measured in a sound belongs to it. */
const DRY: SayOptions = { room: 0 };

const id = (ipa: string): number => {
  const k = segByIpa(ipa);
  if (k === undefined) throw new Error(`no ${ipa}`);
  return k;
};
const form = (...codes: number[]): Form => String.fromCharCode(...codes);
/** Sounds separated by blanks; ' before a vowel stresses it. */
const word = (text: string): Form => form(...text.split(' ').map((s) => (s.startsWith("'") ? id(s.slice(1)) | STRESS_BIT : id(s))));

interface Said {
  x: Float32Array;
  units: Unit[];
}
function say(words: Form[], options: SayOptions = {}): Said {
  const all = { ...DRY, ...options };
  return { x: synthesise(words, RATE, all).samples, units: prepare(words, all).plan.units };
}
const seconds = (u: Unit | undefined): number => u!.to - u!.from;

/** Milliseconds from the release of the consonant in [aCa] until the folds swing again. */
function onset(ipa: string): number {
  const { x, units } = say([word(`'a ${ipa} a`)]);
  const [vowel, , after] = units;
  const loud = low(x, vowel!.from + seconds(vowel) / 2);
  for (let t = after!.from; t < after!.to; t += 0.002) if (low(x, t) > loud - 22) return (t - after!.from) * 1000;
  return Infinity;
}
/** Level of the lowest harmonics, where only the voice is heard. */
function low(x: Float32Array, at: number): number {
  const p = meanPower(x, RATE, at - 0.006, at + 0.006, 512);
  let sum = 0;
  for (let k = 1; k < 9; k++) sum += p[k]!;
  return 10 * Math.log10(sum + 1e-12);
}
type Shape = { open: number; front: number };
/** Level of a part of a spectrum, in dB. */
function band(p: ArrayLike<number>, lo: number, hi: number): number {
  const hz = RATE / 2 / (p.length - 1);
  let sum = 0;
  for (let k = Math.ceil(lo / hz); k < hi / hz; k++) sum += p[k]!;
  return 10 * Math.log10(sum + 1e-15);
}
const noise = (ipa: string): { centre: number; level: number } => {
  const { x, units } = say([word(`'a ${ipa} a`)]);
  const c = units[1]!;
  const [a, b] = [c.from + seconds(c) * 0.25, c.to - seconds(c) * 0.25];
  return { centre: gravity(meanPower(x, RATE, a, b), RATE), level: level(x, RATE, a, b) };
};

describe('the voice', () => {
  it('says the same thing in the same way', () => {
    const words = [word("p 'a t a"), word("k i n 'uː")];
    const one = synthesise(words, 44100, { mode: 'sentence' });
    const two = synthesise(words, 44100, { mode: 'sentence' });
    expect(two.samples).toEqual(one.samples);
    expect(two.marks).toEqual(one.marks);
    expect(synthesise(words, 44100, { mode: 'question' }).samples).not.toEqual(one.samples);
  });

  it('has a sound for every segment, first, last and between vowels', () => {
    const a = id('a');
    for (const c of ALL_CONSONANTS) {
      const k = SEGMENTS.indexOf(c);
      for (const w of [form(a | STRESS_BIT, k, a), form(k, a | STRESS_BIT), form(a | STRESS_BIT, k), form(k)]) {
        const { samples } = synthesise([w], RATE, DRY);
        let peak = 0;
        let sum = 0;
        let sound = true;
        for (const s of samples) {
          sound &&= Number.isFinite(s);
          peak = Math.max(peak, Math.abs(s));
          sum += s;
        }
        expect(sound, c.ipa).toBe(true);
        expect(peak, c.ipa).toBeLessThan(0.71);
        // A glottal stop by itself is nothing but silence.
        if (w.length > 1 || c.ipa !== 'ʔ') expect(peak, c.ipa).toBeGreaterThan(w.length > 1 ? 0.1 : 0.0005);
        expect(Math.abs(sum / samples.length), c.ipa).toBeLessThan(0.001);
      }
      // Something can be heard of the consonant itself: noise, murmur, or at least the silence of a closed mouth and what ends it.
      const { x, units } = say([form(a | STRESS_BIT, k, a)]);
      const [v, u, after] = units;
      const loudest = level(x, RATE, v!.from + 0.03, v!.to - 0.03);
      const least = Math.min(...[0.3, 0.5, 0.7].map((q) => level(x, RATE, u!.from + seconds(u) * q - 0.004, u!.from + seconds(u) * q + 0.004)));
      expect(loudest - least, c.ipa).toBeGreaterThan(3);
      expect(loudest - level(x, RATE, u!.to - 0.01, after!.from + 0.03), c.ipa).toBeLessThan(45);
    }
  }, 30_000);

  it('puts the formants of the oral vowels where they belong', () => {
    for (const v of ALL_VOWELS) {
      if (v.nasal || !v.long) continue;
      const phone = phoneOf(SEGMENTS.indexOf(v));
      if (phone.kind !== 'V') throw new Error('no vowel');
      // A low voice shows its formants best: its harmonics lie close together.
      const { x, units } = say([form(SEGMENTS.indexOf(v) | STRESS_BIT)], { voice: { f0: 72, breath: 0.1, creak: 0 } });
      const found = formants(x, RATE, units[0]!.from + seconds(units[0]) * 0.45, 0.05);
      for (let k = 0; k < 3; k++) {
        const want = phone.f[k]!;
        const got = found.reduce((best, [f]) => (Math.abs(f - want) < Math.abs(best - want) ? f : best), 0);
        expect(Math.abs(got / want - 1), `${v.ipa} F${k + 1}: ${Math.round(got)} for ${Math.round(want)}`).toBeLessThan(0.1);
      }
    }
  });

  it('keeps the vowels of the triangle apart, in every voice', () => {
    for (const [name, voice] of Object.entries(VOICES)) {
      const [i, a, u] = ['iː', 'aː', 'uː'].map((v) => {
        const { x, units } = say([word(`'${v}`)], { voice });
        const mid = units[0]!.from + seconds(units[0]) * 0.45;
        const p = meanPower(x, RATE, mid - 0.03, mid + 0.03, 1024);
        return { open: band(p, 550, 1200) - band(p, 150, 500), front: band(p, 1700, 3400) - band(p, 550, 1200) };
      }) as [Shape, Shape, Shape];
      expect(a.open, name).toBeGreaterThan(Math.max(i.open, u.open) + 10);
      expect(i.front, name).toBeGreaterThan(u.front + 15);
      expect(i.front, name).toBeGreaterThan(a.front + 15);
    }
  });
});

describe('what a listener has to tell apart', () => {
  it('p, t, k and q: by the burst and by the way into the vowel', () => {
    const at = Object.fromEntries(['p', 't', 'k', 'q'].map((c) => {
      const { x, units } = say([word(`'a ${c} a`)]);
      const release = units[2]!.from;
      const burst = meanPower(x, RATE, release, release + 0.01, 512);
      const vowel = units[0]!;
      // F2 where the vowel ends, on its way to the consonant.
      const f2 = formants(x, RATE, vowel.to - 0.018, 0.03).map(([f]) => f).find((f) => f > 950) ?? 0;
      return [c, { centre: gravity(burst, RATE), loud: level(x, RATE, release, release + 0.008), f2 }];
    })) as Record<'p' | 't' | 'k' | 'q', { centre: number; loud: number; f2: number }>;
    // The tip of the tongue hisses high, the back low; the lips hardly at all.
    expect(at.t.centre).toBeGreaterThan(at.k.centre * 1.3);
    expect(at.k.centre).toBeGreaterThan(at.q.centre * 1.05);
    expect(at.t.loud).toBeGreaterThan(at.p.loud + 3);
    expect(at.k.loud).toBeGreaterThan(at.p.loud + 3);
    // F2 falls towards the lips and rises towards the velum.
    expect(at.k.f2).toBeGreaterThan(at.t.f2);
    expect(at.t.f2).toBeGreaterThan(at.p.f2);
    expect(at.k.f2).toBeGreaterThan(at.q.f2 + 150);
  });

  it('s, ʃ, x and h: by where the noise lies', () => {
    const [s, sh, x, h] = ['s', 'ʃ', 'x', 'h'].map(noise) as [ReturnType<typeof noise>, ReturnType<typeof noise>, ReturnType<typeof noise>, ReturnType<typeof noise>];
    expect(s.centre).toBeGreaterThan(sh.centre * 1.15);
    expect(sh.centre).toBeGreaterThan(x.centre * 1.3);
    expect(x.centre).not.toBeCloseTo(h.centre, -2);
    // Sibilants carry; lips and teeth only breathe.
    for (const weak of ['f', 'θ', 'ɸ']) expect(s.level).toBeGreaterThan(noise(weak).level + 6);
  });

  it('plain, aspirated, ejective and voiced: by when the voice sets in', () => {
    for (const [plain, spread, shut, voiced] of [['t', 'tʰ', 'tʼ', 'd'], ['k', 'kʰ', 'kʼ', 'ɡ']] as const) {
      expect(onset(voiced)).toBeLessThan(8);
      expect(onset(plain)).toBeGreaterThan(8);
      expect(onset(plain)).toBeLessThan(45);
      expect(onset(spread)).toBeGreaterThan(onset(plain) + 30);
      expect(onset(shut)).toBeGreaterThan(onset(plain) + 15);
      // Between the burst of an ejective and the voice there is silence, not breath.
      const gap = (c: string): number => {
        const { x, units } = say([word(`'a ${c} a`)]);
        const t = units[2]!.from + onset(c) / 1000;
        return level(x, RATE, t - 0.016, t - 0.006) - level(x, RATE, units[0]!.from + 0.03, units[0]!.to - 0.03);
      };
      expect(gap(shut)).toBeLessThan(gap(spread) - 10);
    }
  });

  it('long and short', () => {
    for (const [short, long] of [['a', 'aː'], ['i', 'iː'], ['u', 'uː']] as const) {
      const of = (v: string): number => seconds(say([word(`p '${v} t a`)]).units[1]);
      expect(of(long) / of(short)).toBeGreaterThan(1.6);
    }
    const single = seconds(say([word("'a t a")]).units[1]);
    const double = seconds(say([word("'a t t a")]).units[1]);
    expect(double / single).toBeGreaterThan(1.6);
  });

  it('oral and nasal', () => {
    // The nose adds a resonance near 300 Hz, far below the first formant of an open vowel.
    const depth = (v: string): number => {
      const { x, units } = say([word(`'${v}`)], { voice: { f0: 100, creak: 0 } });
      const u = units[0]!;
      const p = meanPower(x, RATE, u.from + seconds(u) * 0.35, u.from + seconds(u) * 0.65, 1024);
      return band(p, 180, 420) - band(p, 560, 1000);
    };
    expect(depth('a\u0303')).toBeGreaterThan(depth('a') + 4);
  });

  it('the tones', () => {
    const slope = (tone: (typeof TONES)[number]): [number, number] => {
      const { x, units } = say([form(id('m'), id('aː') | (TONES.indexOf(tone) << TONE_SHIFT))]);
      const v = units[1]!;
      return [pitchAt(x, RATE, v.from + seconds(v) * 0.25), pitchAt(x, RATE, v.from + seconds(v) * 0.68)];
    };
    const [high, low, mid, rising, falling] = (['high', 'low', 'mid', 'rising', 'falling'] as const).map(slope) as [number, number][];
    expect(high![0]).toBeGreaterThan(mid![0] * 1.12);
    expect(mid![0]).toBeGreaterThan(low![0] * 1.12);
    expect(rising![1]).toBeGreaterThan(rising![0] * 1.12);
    expect(falling![1]).toBeLessThan(falling![0] / 1.12);
  });

  it('stress: longer, higher and louder', () => {
    for (const [a, b] of [["p 'a t a k a", "p a t 'a k a"], ["m 'i n i m i", "m i n 'i m i"]] as const) {
      const [one, two] = [say([word(a)]), say([word(b)])];
      for (const nucleus of [1, 3]) {
        const [strong, weak] = nucleus === 1 ? [one, two] : [two, one];
        const [s, w] = [strong.units[nucleus]!, weak.units[nucleus]!];
        expect(seconds(s) / seconds(w)).toBeGreaterThan(1.25);
        const mid = (u: Unit): number => u.from + seconds(u) * 0.55;
        expect(pitchAt(strong.x, RATE, mid(s))).toBeGreaterThan(pitchAt(weak.x, RATE, mid(w)) * 1.12);
        expect(level(strong.x, RATE, mid(s) - 0.02, mid(s) + 0.02)).toBeGreaterThan(level(weak.x, RATE, mid(w) - 0.02, mid(w) + 0.02) + 1);
      }
    }
  });
});

describe('running speech', () => {
  const words = [word("p 'a t a"), word("m 'a l u"), word("k i n 'uː"), word("s 'o t o"), word("n a ʃ 'i m a")];
  const last = (mode: Mode): [number, number] => {
    const { x, units } = say([word("p 'a t a"), word("k i n 'uː")], { mode });
    const u = units[units.length - 1]!;
    return [pitchAt(x, RATE, u.from + seconds(u) * 0.3), pitchAt(x, RATE, u.from + seconds(u) * 0.75)];
  };

  it('is as fast as people speak, and marks its words in order', () => {
    const { samples, marks } = synthesise(words, RATE, { mode: 'sentence' });
    const syllables = 11;
    const rate = syllables / (marks[marks.length - 1]!.to - marks[0]!.from);
    expect(rate).toBeGreaterThan(3.5);
    expect(rate).toBeLessThan(7.5);
    expect(marks.map((m) => m.word)).toEqual([0, 1, 2, 3, 4]);
    marks.forEach((m, k) => {
      expect(m.to).toBeGreaterThan(m.from + 0.15);
      expect(m.from).toBeGreaterThanOrEqual(k === 0 ? 0 : marks[k - 1]!.to - 1e-9);
      expect(m.to).toBeLessThanOrEqual(samples.length / RATE);
    });
    const apart = synthesise(words, RATE, { mode: 'word' }).marks;
    expect(apart[1]!.from - apart[0]!.to).toBeGreaterThan(0.3);
    expect(synthesise([words[0]!], RATE).samples.length / RATE).toBeLessThan(1.2);
  });

  it('falls at the end of a statement, rises at the end of a question, and sinks in a lament', () => {
    const [stated, asked] = [last('sentence'), last('question')];
    expect(stated[1]).toBeLessThan(stated[0] * 0.92);
    expect(asked[1]).toBeGreaterThan(asked[0] * 1.12);
    const { x, units } = say(words, { mode: 'lament' });
    const vowels = units.filter((u) => u.phone.kind === 'V');
    const [first, end] = [vowels[0]!, vowels[vowels.length - 1]!];
    expect(pitchAt(x, RATE, first.from + seconds(first) / 2)).toBeGreaterThan(1.3 * pitchAt(x, RATE, end.from + seconds(end) * 0.4));
  });

  it('holds its notes when it chants, on the beats it is given', () => {
    const beats = [2, 1, 2, 1, 1, 3];
    const { x, units } = say([word("p 'a t a"), word("m 'a l u"), word("k i n 'uː")], { mode: 'chant', beats });
    const vowels = units.filter((u) => u.phone.kind === 'V');
    const gaps = vowels.slice(1).map((v, k) => (v.from - vowels[k]!.from) / beats[k]!);
    for (const g of gaps) expect(g / gaps[0]!).toBeCloseTo(1, 1);
    const long = vowels[5]!;
    const notes = [0.3, 0.45, 0.6].map((q) => pitchAt(x, RATE, long.from + seconds(long) * q));
    for (const n of notes) expect(Math.abs(n / notes[0]! - 1)).toBeLessThan(0.045);
  });

  it('takes age, room and wax into account without clipping', () => {
    const young = synthesise(words, RATE, { mode: 'sentence', voice: { age: 30 } });
    const old = synthesise(words, RATE, { mode: 'sentence', voice: { age: 88 } });
    expect(old.samples.length).toBeGreaterThan(young.samples.length * 1.08);
    for (const options of [{ wax: 1 }, { room: 1 }, { voice: { breath: 1, creak: 1, f0: 60, tract: 1.3 } }, { mode: 'chant' as const, voice: { f0: 320, rate: 1.6 } }]) {
      const { samples } = synthesise(words, 48000, options);
      const peak = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
      expect(peak).toBeGreaterThan(0.3);
      expect(peak).toBeLessThan(0.7081);
    }
  });

  it('lets a wall take the hiss first and the melody last', () => {
    const through = [0, 0.3, 0.6, 1].map((wall) => {
      const x = synthesise(words, RATE, { mode: 'sentence', wall }).samples;
      const p = meanPower(x, RATE, 0.05, x.length / RATE - 0.3, 1024);
      expect(pitchAt(x, RATE, 0.12)).toBeGreaterThan(100);
      return band(p, 2500, 9000) - band(p, 100, 500);
    });
    for (let k = 1; k < through.length; k++) expect(through[k]!).toBeLessThan(through[k - 1]! - 4);
  });

  it('survives nothing to say', () => {
    expect(synthesise([], RATE).marks).toEqual([]);
    expect(synthesise(['', word("p 'a"), ''], RATE).marks.map((m) => m.word)).toEqual([1]);
  });

  it('is much faster than the ear', () => {
    synthesise(words, RATE);
    const start = performance.now();
    const { samples } = synthesise(words, RATE, { mode: 'sentence' });
    // Twenty times on a machine of its own; tests share theirs.
    expect(samples.length / RATE / ((performance.now() - start) / 1000)).toBeGreaterThan(6);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The player, with a sound card of paper
// ---------------------------------------------------------------------------------------------------------------

class Param {
  value = 1;
  readonly events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number): void {
    this.value = v;
    this.events.push(['set', v, t]);
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.value = v;
    this.events.push(['ramp', v, t]);
  }
  setTargetAtTime(v: number, t: number): void {
    this.value = v;
    this.events.push(['target', v, t]);
  }
  cancelScheduledValues(t: number): void {
    this.events.push(['cancel', 0, t]);
  }
}

class Card extends EventTarget {
  readonly sampleRate = 8000;
  readonly baseLatency = 0;
  readonly destination = {};
  readonly born = Date.now();
  /** Everything that was ever started: from when to when. */
  readonly heard: { from: number; to: number; buffer: { duration: number }; gain: Param }[] = [];
  locked = false;
  constructor(public state: 'suspended' | 'running' | 'closed' = 'running') {
    super();
  }
  get currentTime(): number {
    return (Date.now() - this.born) / 1000;
  }
  resume(): Promise<void> {
    if (this.locked) return new Promise(() => {});
    this.state = 'running';
    this.dispatchEvent(new Event('statechange'));
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
  createGain(): object {
    return { gain: new Param(), connect: (x: unknown) => x, disconnect: () => {} };
  }
  createBuffer(_channels: number, length: number, rate: number): object {
    return { duration: length / rate, copyToChannel: () => {} };
  }
  createBufferSource(): object {
    const note = { from: Infinity, to: Infinity, buffer: { duration: 0 }, gain: new Param() };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (at: number): void => {
      clearTimeout(timer);
      note.to = at;
      timer = setTimeout(() => source.onended?.(), (at - this.currentTime) * 1000);
    };
    const source = {
      buffer: undefined as unknown as { duration: number },
      onended: undefined as (() => void) | undefined,
      connect: (g: { gain: Param }) => (note.gain = g.gain),
      disconnect: () => {},
      start: (at: number) => {
        Object.assign(note, { from: at, buffer: source.buffer });
        this.heard.push(note);
        end(at + source.buffer.duration);
      },
      stop: (at: number) => end(Math.min(note.to, at)),
    };
    return source;
  }
}

describe('the player', () => {
  const one = [word("p 'a t a")];
  const two = [word("k i n 'uː"), word("s 'o t o")];
  let card: Card;
  let speaker: Speaker;
  let made: Form[][];

  const start = (state: 'suspended' | 'running' = 'running'): void => {
    card = new Card(state);
    made = [];
    const throat: Throat = {
      make: async (words, rate, options) => {
        made.push(words);
        return synthesise(words, rate, options);
      },
      dispose: () => {},
    };
    speaker = new Speaker(() => card as unknown as AudioContext, () => throat);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    start();
  });
  afterEach(() => {
    speaker.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('says a line and points at each word as it comes', async () => {
    const seen: [number, number][] = [];
    const promise = speaker.play(two, { mode: 'sentence', onword: (w) => seen.push([w, card.currentTime]) });
    expect(speaker.speaking).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await promise).toBe(true);
    expect(speaker.speaking).toBe(false);
    expect(seen.map(([w]) => w)).toEqual([0, 1, -1]);
    const { marks } = synthesise(two, 8000, { mode: 'sentence' });
    const from = card.heard[0]!.from;
    expect(seen[0]![1] - from).toBeCloseTo(marks[0]!.from, 1);
    expect(seen[1]![1] - from).toBeCloseTo(marks[1]!.from, 1);
    expect(card.heard[0]!.gain.events.slice(0, 2).map(([kind, v]) => [kind, v])).toEqual([['set', 0], ['ramp', 1]]);
  });

  it('lets only one person speak: the next one cuts off the last, gently', async () => {
    const seen: number[] = [];
    const first = speaker.play(two, { onword: (w) => seen.push(w) });
    await vi.advanceTimersByTimeAsync(300);
    const second = speaker.play(one);
    expect(await first).toBe(false);
    expect(seen).toEqual([0, -1]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await second).toBe(true);
    const [a, b] = card.heard;
    expect(a!.to - 0.3).toBeLessThan(0.12);
    expect(a!.gain.events[a!.gain.events.length - 1]![1]).toBe(0);
    expect(b!.from).toBeGreaterThan(0.29);
  });

  it('works through a queue without gaps, and forgets it when told to stop', async () => {
    const said: string[] = [];
    void speaker.play(one).then((ok) => said.push(`one ${ok}`));
    void speaker.play(two, { queue: true }).then((ok) => said.push(`two ${ok}`));
    void speaker.play(one, { queue: true }).then((ok) => said.push(`three ${ok}`));
    await vi.advanceTimersByTimeAsync(1500);
    expect(said).toEqual(['one true']);
    expect(card.heard[1]!.from - card.heard[0]!.to).toBeLessThan(0.05);
    speaker.stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(said).toEqual(['one true', 'two false', 'three false']);
    expect(card.heard).toHaveLength(2);
    expect(speaker.speaking).toBe(false);
    // What has been said before need not be made again.
    expect(made).toHaveLength(2);
    expect(await Promise.race([speaker.play([]), Promise.resolve().then(() => Promise.resolve('late'))])).not.toBe(false);
  });

  it('lets whoever is told of the end ask for the next thing at once', async () => {
    let again: Promise<boolean> | undefined;
    void speaker.play(two, { onword: (w) => { if (w === -1) again ??= speaker.play(one); } });
    await vi.advanceTimersByTimeAsync(400);
    speaker.stop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(await again).toBe(true);
  });

  it('waits for the first click, but not for ever', async () => {
    speaker.dispose();
    start('suspended');
    card.locked = true;
    const page = new EventTarget();
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
    const early = speaker.play(one);
    await vi.advanceTimersByTimeAsync(1000);
    expect(card.heard).toHaveLength(0);
    card.locked = false;
    page.dispatchEvent(new Event('pointerdown'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(await early).toBe(true);

    speaker.dispose();
    start('suspended');
    card.locked = true;
    const never = speaker.play(one);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await never).toBe(false);
    expect(card.heard).toHaveLength(0);
  });

  it('turns the volume like a knob and lets the sound card sleep', async () => {
    speaker.volume = 3;
    expect(speaker.volume).toBe(1);
    speaker.volume = 0.5;
    await Promise.all([speaker.play(one), vi.advanceTimersByTimeAsync(2000)]);
    expect(card.state).toBe('running');
    await vi.advanceTimersByTimeAsync(30000);
    expect(card.state).toBe('suspended');
    const later = speaker.play(one);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await later).toBe(true);
  });
});
