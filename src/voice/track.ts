/**
 * From score to movement: what the larynx, the tongue, the lips and the velum do, millisecond by millisecond.
 *
 * Speech is not a string of sounds but several slow organs moving at once, each on its own schedule. So every organ has
 * its own track here. The mouth opens at the release of a [tʰ], but the voice comes in 70 ms later; the velum comes down
 * long before the lips close for an [m]. Most of what tells one consonant from another is in these offsets.
 */
import { clamp, clamp01, dpow, dsin, lerp, ramp, TAU, type Rng } from '../kernel/index.ts';
import { NEUTRAL, type ConsonantPhone, type Formants, type Hiss, type VowelPhone } from './phones.ts';
import { TICK, lagOf, type Score, type Unit } from './prosody.ts';

/** Everything the synthesiser needs to know, one value per tick. Amplitudes are linear, 1 = a stressed vowel. */
export interface Controls {
  ticks: number;
  /** Hz. */
  f0: Float32Array;
  /** Amplitude of the glottal pulses. */
  voice: Float32Array;
  /** Shape of the pulses: the Rd of Fant 1995, from 0.4 (pressed) over 1 (modal) to 2.7 (breathy). */
  shape: Float32Array;
  /** Damping of the voice at 3 kHz in dB, by walls and closed lips. */
  dark: Float32Array;
  creak: Float32Array;
  /** Breath noise at the glottis, and how far open the glottis is (0..1). */
  air: Float32Array;
  open: Float32Array;
  /** F1 to F4 and their bandwidths in Hz. */
  f: Float32Array[];
  b: Float32Array[];
  /** Lowered velum, 0..1. */
  velum: Float32Array;
  /** The zero of a side branch, and how much of it there is (0..1). */
  zero: Float32Array;
  branch: Float32Array;
  /** Noise made in the mouth, and which of `spectra` it has. */
  hiss: Float32Array;
  spectrum: Uint16Array;
  spectra: Hiss[];
  /** Impulses as closures break. */
  click: Float32Array;
}

const dB = (x: number): number => (x === -Infinity ? 0 : dpow(10, x / 20));

/** A control over time: it stays where it is until it is moved. */
class Line {
  private readonly at: number[] = [];
  private readonly value: number[] = [];
  private readonly rest: number;

  constructor(rest: number) {
    this.rest = rest;
  }

  private get now(): number {
    return this.value.length > 0 ? this.value[this.value.length - 1]! : this.rest;
  }

  /** Go to `value`, starting at `from` and taking `over` seconds. A move that is still under way is finished first. */
  move(from: number, over: number, value: number): void {
    const last = this.at.length > 0 ? this.at[this.at.length - 1]! : 0;
    const start = Math.max(from, last);
    // Whatever is late is done faster, so that the end comes on time if it can.
    const end = Math.max(start + 0.001, from + over);
    this.at.push(start, end);
    this.value.push(this.now, value);
  }

  fill(ticks: number): Float32Array {
    const out = new Float32Array(ticks).fill(this.rest);
    let t = 0;
    let before = this.rest;
    for (let k = 0; k < this.at.length; k += 2) {
      const t0 = this.at[k]! / TICK;
      const t1 = this.at[k + 1]! / TICK;
      const to = this.value[k + 1]!;
      for (; t < ticks && t < t0; t++) out[t] = before;
      for (; t < ticks && t < t1; t++) {
        const x = (t - t0) / (t1 - t0);
        out[t] = before + (to - before) * x * x * (3 - 2 * x);
      }
      before = to;
    }
    for (; t < ticks; t++) out[t] = before;
    return out;
  }
}

export function articulate(score: Score, rng: Rng): Controls {
  const { units, voice: speaker, frailty } = score;
  const ticks = score.pitch.length;
  const breath = speaker.breath;
  const restShape = 0.8 + 0.8 * breath + 0.6 * breath * breath;
  const restAir = dB(-38 + 20 * breath);
  const restCreak = 0.35 * speaker.creak;

  const voice = new Line(0);
  const shape = new Line(restShape);
  const dark = new Line(0);
  const creak = new Line(restCreak);
  const air = new Line(0);
  const open = new Line(0);
  const velum = new Line(0);
  const branch = new Line(0);
  const hiss = new Line(0);
  const widths = [new Line(60), new Line(90), new Line(150), new Line(220)];
  const click = new Float32Array(ticks);
  const zero = new Float32Array(ticks).fill(1500);
  const spectrum = new Uint16Array(ticks);
  const spectra: Hiss[] = [{ level: 0, floor: 500, peaks: [[1500, 1500, 0]] }];
  const path = mouthPath(units, ticks);

  /** From `at` on, noise in the mouth has this spectrum. */
  const tune = (at: number, h: Hiss): void => {
    spectra.push(h);
    spectrum.fill(spectra.length - 1, clamp(Math.round(at / TICK), 0, ticks));
  };
  const formantsAt = (at: number): Formants => {
    const t = clamp(Math.round(at / TICK), 0, ticks - 1);
    return [path[0]![t]!, path[1]![t]!, path[2]![t]!, path[3]![t]!];
  };
  const pop = (at: number, h: Hiss, seconds: number, loud: number): void => {
    const peak = dB(h.level) * loud;
    tune(at, h);
    click[clamp(Math.round(at / TICK), 0, ticks - 1)] = peak;
    // The soft back of the tongue comes off the palate in two or three goes.
    if (seconds > 0.015) click[clamp(Math.round((at + 0.009) / TICK), 0, ticks - 1)] = 0.7 * peak;
    hiss.move(at, 0.001, peak);
    hiss.move(at + seconds, 0.006, 0.28 * peak);
    hiss.move(at + seconds + 0.006, 0.01, 0);
  };

  units.forEach((u, i) => {
    const prev = u.first ? undefined : units[i - 1];
    const next = u.last ? undefined : units[i + 1];
    const loud = dB(u.level);
    const lag = prev?.phone.kind === 'C' ? lagOf(prev.phone, speaker.rate) : 0;
    const before = prev?.phone.kind === 'C' ? prev.phone : undefined;
    const wasVoiced = !!prev && (prev.phone.kind === 'V' || prev.phone.voice > -Infinity);
    const voiced = u.phone.kind === 'V' || u.phone.voice > -Infinity;
    const target = u.phone.kind === 'V' ? loud : dB(u.phone.voice) * loud;
    const [w1, w2, w3, w4] = widthsOf(u.phone);
    [w1, w2, w3, w4].forEach((w, k) => widths[k]!.move(u.from - 0.005, 0.014, w));

    // The larynx: how the voice comes in, by what went before.
    if (voiced) {
      const c = u.phone.kind === 'C' ? u.phone : undefined;
      const hush = c && c.hush > 0 ? c.hush * (u.to - u.from) : 0;
      if (hush > 0) {
        voice.move(u.from - 0.015, 0.025, 0);
        voice.move(u.from + hush, 0.02, target);
      } else if (!prev) {
        // From silence the voice is eased in, unless the mouth is closed anyway.
        voice.move(u.from, c?.closed ? 0.02 : 0.045, target);
        shape.move(u.from - 0.01, 0.01, 2.1);
        shape.move(u.from, 0.07, restShape);
      } else if (before?.glottis === 'shut') {
        voice.move(u.from + lag, 0.004, target);
        shape.move(u.from + lag - 0.012, 0.01, 0.55);
        shape.move(u.from + lag + 0.012, 0.06, restShape);
        creak.move(u.from + lag - 0.012, 0.01, 0.75);
        creak.move(u.from + lag + 0.02, 0.05, restCreak);
      } else if (before?.glottis === 'slack' && before.closed) {
        voice.move(u.from - 0.002, 0.012, 0.75 * target);
        shape.move(u.from - 0.02, 0.02, 2.7);
        shape.move(u.from + 0.6 * lag, 0.7 * lag, restShape);
        voice.move(u.from + 0.6 * lag, 0.5 * lag, target);
      } else if (before?.glottis === 'sinking') {
        voice.move(u.from - 0.001, 0.006, target);
        shape.move(u.from - 0.002, 0.005, 0.75);
        shape.move(u.from + 0.02, 0.05, restShape);
      } else if (!wasVoiced) {
        const spread = before?.glottis === 'spread';
        voice.move(u.from + lag - (before?.closed ? 0 : 0.004), spread ? 0.024 : 0.012, target);
        shape.move(u.from + lag - 0.02, 0.018, spread ? 2.5 : 1.9);
        shape.move(u.from + lag + 0.01, spread ? 0.06 : 0.035, restShape);
      } else {
        const abrupt = c?.closed || before?.closed || c?.seg.manner === 'tap' || before?.seg.manner === 'tap';
        voice.move(u.from - (abrupt ? 0.004 : 0.012), abrupt ? 0.012 : 0.03, target);
      }
      if (c?.glottis === 'sinking') {
        // The larynx drops and keeps the air flowing, so the voice swells through the closure instead of dying away.
        voice.move(u.from + 0.012, 0.004, 0.22 * target);
        voice.move(u.from + 0.018, u.to - u.from - 0.022, target);
      } else if (c && c.closed && c.velum === 0 && u.last) {
        voice.move(u.from + 0.35 * (u.to - u.from), 0.5 * (u.to - u.from), 0.12 * target);
      } else if (c && c.closed && c.velum === 0) {
        voice.move(u.from + 0.02, u.to - u.from - 0.024, 0.72 * target);
      }
      if (c?.seg.place === 'pharyngeal') {
        creak.move(u.from - 0.03, 0.04, 0.55);
        shape.move(u.from - 0.03, 0.04, 0.8);
        creak.move(u.to - 0.01, 0.05, restCreak);
        shape.move(u.to - 0.01, 0.05, restShape);
      }
    } else if (wasVoiced || !prev) {
      const c = u.phone as ConsonantPhone;
      if (c.seg.place === 'glottal' && c.closed) {
        creak.move(u.from - 0.055, 0.045, 0.8);
        shape.move(u.from - 0.05, 0.045, 0.6);
        voice.move(u.from - 0.006, 0.01, 0);
      } else {
        // The voice dies a few periods after the closure; into friction it fades while the noise comes up.
        const soft = c.glottis === 'spread' || !c.closed;
        shape.move(u.from - 0.045, 0.045, soft ? 2.3 : 1.8);
        voice.move(u.from - (soft ? 0.02 : 0.01), soft ? 0.034 : 0.024, 0);
      }
    }

    // Damping of the voice by walls, closed lips and narrow channels.
    const damping = u.phone.kind === 'V' ? 0 : u.phone.dark;
    const quick = (u.phone.kind === 'C' && u.phone.closed) || before?.closed;
    dark.move(u.from - (quick ? 0.002 : 0.015), quick ? 0.007 : 0.035, damping);

    // Breath through the glottis.
    if (u.phone.kind === 'V' || u.phone.air === -Infinity) {
      const quiet = u.phone.kind === 'V' ? loud * restAir : voiced ? 0.5 * loud * restAir : 0;
      if (before && before.closed && before.velum === 0 && prev!.held === false && lag > 0) {
        const strength = before.glottis === 'spread' ? -18 : before.glottis === 'slack' ? -20 : before.glottis === 'shut' ? -Infinity : -23;
        air.move(u.from + 0.001, 0.004, dB(strength) * loud);
        open.move(u.from, 0.004, before.glottis === 'shut' ? 0 : before.glottis === 'slack' ? 0.6 : 1);
        air.move(u.from + 0.8 * lag, 0.35 * lag + 0.012, quiet);
        open.move(u.from + 0.8 * lag, 0.35 * lag + 0.012, 0);
      } else {
        air.move(u.from - 0.008, 0.022, quiet);
        open.move(u.from - 0.008, 0.03, 0);
      }
    } else {
      const c = u.phone;
      air.move(u.from - 0.02, 0.04, dB(c.air) * loud);
      open.move(u.from - 0.02, 0.04, voiced && c.hush === 0 ? 0.6 : 1);
      if (c.hush > 0) {
        const at = u.from + c.hush * (u.to - u.from);
        air.move(at - 0.01, 0.03, loud * restAir);
        open.move(at - 0.01, 0.03, 0);
      }
    }

    if (u.phone.kind === 'V') {
      // The velum is slow: in a nasal vowel it is still coming down when the vowel has begun.
      if (u.phone.seg.nasal) velum.move(u.from - (before ? 0.01 : 0.03), 0.045, 1);
      else if (velumDown(prev)) velum.move(u.from - 0.004, 0.055, 0);
      if (!next) letGo(u);
      return;
    }

    // The mouth.
    const c = u.phone;
    const hold = u.to - u.from;
    if (c.velum > 0) {
      const lead = prev?.phone.kind === 'V' ? Math.min(0.06, 0.45 * (prev.to - prev.from)) : 0.02;
      velum.move(u.from - lead, lead + 0.004, 1);
      branch.move(u.from - 0.004, 0.008, 1);
      branch.move(u.to - 0.004, 0.008, 0);
      zero.fill(c.zero * speaker.tract, Math.max(0, Math.round(u.from / TICK) - 5));
    } else if (velumDown(prev)) {
      velum.move(u.from - 0.012, c.closed ? 0.014 : 0.03, 0);
    }
    if (c.zero > 0 && c.velum === 0) {
      branch.move(u.from - 0.006, 0.014, 0.8);
      branch.move(u.to - 0.008, 0.014, 0);
      zero.fill(c.zero * speaker.tract, Math.max(0, Math.round(u.from / TICK) - 7));
    }
    if (c.burst) {
      const opens = u.to - (c.friction > 0 ? c.friction * (hold / (c.hold + c.friction)) : 0);
      if (!u.held) {
        // Into silence or another closure a stop is let go gently.
        const gentle = next && (next.phone.kind === 'V' || !next.phone.closed) ? 1 : next ? 0.45 : 0.6;
        pop(opens, c.burst(formantsAt(opens)), c.pop, loud * gentle);
      }
      if (c.friction > 0 && c.hiss) {
        const h = c.hiss(formantsAt(0.5 * (opens + u.to)));
        const peak = dB(h.level) * loud;
        tune(opens + 0.004, h);
        hiss.move(opens + 0.004, 0.012, peak);
        hiss.move(u.to - 0.016, 0.024, 0);
      }
      if (!u.held && u.rest > 0) release(u, c, loud);
    } else if (c.hiss) {
      const h = c.hiss(formantsAt(0.5 * (u.from + u.to)));
      const peak = dB(h.level) * loud;
      const strong = h.level > -16;
      const until = c.hush > 0 ? u.from + c.hush * hold : u.to;
      const start = before?.friction || before?.burst ? 0.002 : strong ? 0.014 : 0.02;
      tune(u.from - start, h);
      hiss.move(u.from - start, Math.min(0.5 * hold, strong ? 0.04 : 0.05), peak);
      if (!(next?.phone.kind === 'C' && next.phone.hiss && !next.phone.burst)) hiss.move(until - 0.022, 0.028, 0);
    }
    if (!next && !c.burst) letGo(u);
  });

  /** The last sound before a silence fades: the folds drift apart while the chest runs out. */
  function letGo(u: Unit): void {
    const length = u.to - u.from;
    const fade = u.phone.kind === 'V' ? Math.min(0.5 * length, 0.15) : 0.7 * length;
    if (u.phone.kind === 'V' || u.phone.voice > -Infinity) {
      voice.move(u.to - fade, fade, 0);
      shape.move(u.to - fade, 0.8 * fade, 2.6);
      open.move(u.to - 0.4 * fade, 0.4 * fade, 0.7);
      air.move(u.to - 0.6 * fade, 0.3 * fade, Math.max(restAir, dB(-34)) * dB(u.level));
      air.move(u.to - 0.1 * fade, 0.07, 0);
    } else {
      air.move(u.to - 0.02, 0.06, 0);
    }
    if (u.phone.kind === 'C' ? u.phone.velum > 0 : u.phone.seg.nasal) velum.move(u.to + 0.08, 0.05, 0);
    shape.move(u.to + 0.1, 0.02, restShape);
    open.move(u.to + 0.1, 0.02, 0);
  }

  /** A stop before silence or another closure is heard by its release alone. */
  function release(u: Unit, c: ConsonantPhone, loud: number): void {
    if (u.last && c.voice > -Infinity) {
      // The folds are still near each other, and the little air behind the closure makes them murmur once more.
      dark.move(u.to - 0.001, 0.004, 6);
      voice.move(u.to, 0.006, dB(-15) * loud);
      shape.move(u.to, 0.01, 2.5);
      air.move(u.to, 0.006, dB(-28) * loud);
      voice.move(u.to + 0.012, 0.03, 0);
      air.move(u.to + 0.012, 0.04, 0);
      dark.move(u.to + 0.06, 0.01, 0);
    } else if (c.glottis !== 'shut') {
      const strong = c.glottis === 'spread';
      open.move(u.to, 0.004, 1);
      air.move(u.to + 0.001, 0.005, dB(strong ? -19 : u.last ? -25 : -27) * loud);
      air.move(u.to + 0.35 * u.rest, 0.65 * u.rest, 0);
    }
    shape.move(u.to + u.rest, 0.01, restShape);
    open.move(u.to + u.rest, 0.01, 0);
  }

  for (const b of score.breaths) {
    const length = Math.min(b.to - b.from, 0.45);
    open.move(b.to - length, 0.03, 1);
    air.move(b.to - length, 0.55 * length, dB(-32 + 5 * frailty));
    air.move(b.to - 0.35 * length, 0.35 * length, 0);
    open.move(b.to - 0.005, 0.005, 0);
  }

  const out: Controls = {
    ticks,
    f0: new Float32Array(ticks),
    voice: voice.fill(ticks),
    shape: shape.fill(ticks),
    dark: dark.fill(ticks),
    creak: creak.fill(ticks),
    air: air.fill(ticks),
    open: open.fill(ticks),
    f: path,
    b: widths.map((w) => w.fill(ticks)),
    velum: velum.fill(ticks),
    zero,
    branch: branch.fill(ticks),
    hiss: hiss.fill(ticks),
    spectrum,
    spectra,
    click,
  };
  for (const u of units) if (u.phone.kind === 'C' && u.phone.beat > 0) flutter(out, u, u.phone, rng.fork('trill', Math.round(u.from / TICK)));
  finish(out, score, rng.fork('formants'));
  return out;
}

const velumDown = (u: Unit | undefined): boolean => !!u && (u.phone.kind === 'V' ? u.phone.seg.nasal : u.phone.velum > 0);

function widthsOf(p: VowelPhone | ConsonantPhone): Formants {
  if (p.kind === 'V') return p.b;
  if (p.velum > 0) return [90, 210, 260, 320];
  if (p.seg.lateral) return [65, 130, 220, 280];
  if (p.voice > -Infinity && p.burst === undefined && p.hiss === undefined) return [65, 100, 160, 240];
  return [80, 120, 190, 260];
}

// ---------------------------------------------------------------------------------------------------------------
// Formants
// ---------------------------------------------------------------------------------------------------------------

const blend = (a: Formants, b: Formants, t: number): Formants => [
  lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t),
];

/** Where a vowel would settle here if it had all the time in the world. */
function vowelTarget(units: readonly Unit[], i: number): Formants {
  const u = units[i]!;
  const p = u.phone as VowelPhone;
  let [f1, f2, f3, f4] = p.f;
  for (const side of [-1, 1]) {
    const n = (side < 0 ? u.first : u.last) ? undefined : units[i + side];
    if (n?.phone.kind !== 'C' || n.phone.colour === 'none') continue;
    if (n.phone.colour === 'dark') {
      f1 += n.phone.seg.secondary === 'pharyngealized' ? 25 : 45;
      f2 -= 0.09 * Math.max(0, f2 - 900);
    } else {
      f2 += 0.05 * Math.max(0, 2150 - f2);
    }
  }
  // Short and unstressed, the tongue does not get all the way; long and stressed, it does.
  const haste = (p.seg.long ? 0 : u.stressed ? 0.03 : 0.1) + 0.1 * ramp(u.to - u.from, 0.08, 0.045);
  return blend([f1, f2, f3, f4], NEUTRAL, haste);
}

/** F1 to F4 in Hz of a man's tract, per tick. */
function mouthPath(units: readonly Unit[], ticks: number): Float32Array[] {
  const out = [0, 1, 2, 3].map((k) => new Float32Array(ticks).fill(NEUTRAL[k]!));
  const n = units.length;
  if (n === 0) return out;
  const vowels: (Formants | undefined)[] = units.map((u, i) => (u.phone.kind === 'V' ? vowelTarget(units, i) : undefined));

  /** The nearest vowel on one side within the phrase: a consonant is coloured by both, more by the one it touches. */
  const vowelNear = (i: number, side: -1 | 1): Formants | undefined => {
    for (let k = i; ; k += side) {
      if (k !== i && vowels[k]) return vowels[k];
      if (side < 0 ? units[k]!.first : units[k]!.last) return undefined;
    }
  };
  const starts: Formants[] = [];
  const ends: Formants[] = [];
  units.forEach((u, i) => {
    if (u.phone.kind === 'V') {
      starts.push(vowels[i]!);
      ends.push(vowels[i]!);
      return;
    }
    const left = vowelNear(i, -1) ?? vowelNear(i, 1) ?? NEUTRAL;
    const right = vowelNear(i, 1) ?? vowelNear(i, -1) ?? NEUTRAL;
    starts.push(u.phone.edge(blend(left, right, 0.22), false));
    ends.push(u.phone.edge(blend(right, left, 0.22), true));
  });

  let filled = 0;
  units.forEach((u, i) => {
    const vowel = u.phone.kind === 'V';
    const prev = u.first ? undefined : units[i - 1];
    const next = u.last ? undefined : units[i + 1];
    const from = Math.round(u.from / TICK);
    const to = Math.min(ticks, Math.round(u.to / TICK));
    const length = Math.max(1, to - from);
    const seconds = length * TICK;

    // What the formants are at the two borders of this sound.
    const mean = (a: Formants, b: Formants): Formants => blend(a, b, 0.5);
    const enter = !prev ? starts[i]! : vowel && prev.phone.kind === 'C' ? ends[i - 1]! : !vowel && prev.phone.kind === 'V' ? starts[i]! : mean(ends[i - 1]!, starts[i]!);
    const leave = !next ? ends[i]! : vowel && next.phone.kind === 'C' ? starts[i + 1]! : !vowel && next.phone.kind === 'V' ? ends[i]! : mean(ends[i]!, starts[i + 1]!);

    const glide = (p: Unit | undefined): boolean => p?.phone.kind !== 'C' || (p.phone.seg.manner === 'approximant' && !p.phone.seg.lateral);
    // The movement begins with the release; if the voice comes late, some of it must be left for the voice to show.
    const inTime = Math.min(seconds, !vowel ? 0.03 : prev?.phone.kind === 'C' ? prev.phone.out + 0.5 * Math.min(prev.phone.lag, 0.05) : 0.1);
    const outTime = Math.min(seconds, !vowel ? 0.03 : next?.phone.kind === 'C' ? next.phone.into : 0.1);
    const inGlide = vowel && glide(prev);
    const outGlide = vowel && glide(next);

    for (let k = 0; k < 4; k++) {
      const track = out[k]!;
      // F1 answers to the opening of the jaw and is faster than the rest.
      const t1 = inTime * (k === 0 && !inGlide ? 0.7 : 1);
      const t2 = outTime * (k === 0 && !outGlide ? 0.8 : 1);
      const a = starts[i]![k]!;
      const b = ends[i]![k]!;
      for (let t = from; t < to; t++) {
        const x = (t - from) * TICK;
        const y = seconds - x;
        track[t] = lerp(a, b, x / seconds) + (enter[k]! - a) * pull(x / t1, inGlide) + (leave[k]! - b) * pull(y / t2, outGlide);
      }
    }

    // Between a release and what follows, the mouth drifts on; in silence it goes where it will be needed.
    const until = next ? Math.round(next.from / TICK) : ticks;
    const after = next ? starts[i + 1]! : blend(ends[i]!, NEUTRAL, 0.6);
    const drift = next ? Math.max(1, until - to) : 70;
    for (let k = 0; k < 4; k++) {
      const track = out[k]!;
      const at = to > from ? track[to - 1]! : ends[i]![k]!;
      for (let t = to; t < until; t++) track[t] = lerp(at, after[k]!, clamp01((t - to) / drift));
    }
    if (u.first) {
      // The silence before a phrase belongs half to it: the mouth is already in place when the sound begins.
      const half = i === 0 ? 0 : Math.max(filled, Math.round(0.5 * (from + filled)));
      for (let k = 0; k < 4; k++) out[k]!.fill(enter[k]!, half, from);
    }
    filled = Math.round((u.to + u.rest) / TICK);
  });
  return out;
}

/** How strongly a border still pulls after a share `x` of the transition: all at 0, nothing from 1 on. */
function pull(x: number, slow: boolean): number {
  if (x >= 1) return 0;
  if (slow) return 1 - x * x * (3 - 2 * x);
  return (1 - x) * (1 - x);
}

// ---------------------------------------------------------------------------------------------------------------
// Trills, and the last touches
// ---------------------------------------------------------------------------------------------------------------

/** The tip of the tongue or the uvula beats against its opposite: short closures at some 28 a second. */
function flutter(c: Controls, u: Unit, p: ConsonantPhone, rng: Rng): void {
  const length = u.to - u.from;
  const contacts = Math.max(2, Math.round(length * p.beat));
  for (let k = 0; k < contacts; k++) {
    const centre = u.from + ((k + 0.42 + 0.06 * rng.gauss()) / contacts) * length;
    const half = (0.42 * length) / contacts;
    const t0 = Math.max(0, Math.round((centre - half) / TICK));
    const t1 = Math.min(c.ticks - 1, Math.round((centre + half) / TICK));
    for (let t = t0; t <= t1; t++) {
      const x = clamp01(1 - Math.abs(t * TICK - centre) / half);
      const touch = Math.min(1, 1.7 * x * x * (3 - 2 * x));
      const left = lerp(1, p.damp, touch);
      c.voice[t]! *= left;
      c.air[t]! *= left;
      c.hiss[t]! *= left;
      c.f[0]![t]! *= 1 - 0.22 * touch * (1 - p.damp);
      c.dark[t]! += 12 * touch * (1 - p.damp);
    }
  }
}

function finish(c: Controls, score: Score, rng: Rng): void {
  const { voice, frailty } = score;
  const phase = [0, 1, 2, 3].map(() => rng.range(0, TAU));
  for (let t = 0; t < c.ticks; t++) {
    const s = t * TICK;
    const pitch = score.pitch[t]!;
    const swell = dpow(10, score.swell[t]! / 20);
    c.f0[t] = clamp(voice.f0 * dpow(2, pitch / 12), 35, 600);
    c.voice[t]! *= swell;
    c.air[t]! *= swell;
    c.hiss[t]! *= swell;
    // Low in the range the folds slacken and begin to beat irregularly; high in it they thin out.
    c.creak[t] = clamp01(c.creak[t]! + (0.25 + 0.9 * voice.creak) * ramp(pitch, -4.5, -9));
    c.shape[t] = clamp(c.shape[t]! + 0.025 * Math.max(0, pitch - 3) + 0.25 * frailty, 0.4, 2.7);
    const open = c.open[t]!;
    const velum = c.velum[t]!;
    for (let k = 0; k < 4; k++) {
      // No muscle holds still. A formant that does sounds like a machine.
      const sway = 1 + 0.006 * dsin(TAU * (1.7 + 0.6 * k) * s + phase[k]!) + 0.004 * dsin(TAU * (4.3 - 0.5 * k) * s + 2 * phase[k]!);
      c.f[k]![t]! *= voice.tract * sway;
      c.b[k]![t]! *= Math.sqrt(voice.tract) * (1 + 0.15 * voice.breath);
    }
    // An open glottis lets the lowest resonance leak into the windpipe; an open velum drains it through the nose.
    c.b[0]![t]! += 260 * open + 90 * velum + 25 * voice.breath;
    c.b[1]![t]! += 50 * open + 50 * velum;
  }
}
