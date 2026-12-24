/**
 * The synthesiser: controls in, sound out.
 *
 * After Klatt 1980. Pulses from the vocal folds and breath noise run through a chain of resonators, one per formant, so
 * that the balance between formants comes out right by itself; noise made in the mouth runs through a few resonators
 * side by side. Pulses are those of Liljencrants & Fant in the one-parameter form of Fant 1995, which covers the range
 * from a creak to a sigh. Everything runs at one inner rate and is resampled at the end, so that a voice is the same voice
 * on every machine.
 */
import { PI, Rng, TAU, clamp, dcos, dexp, dpow, dsin, lerp } from '../kernel/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Hiss } from './phones.ts';
import { TICK, score, type Score } from './prosody.ts';
import { cylinder, resample, room, wall } from './room.ts';
import { articulate, type Controls } from './track.ts';
import type { SayOptions, Speech } from './types.ts';

/** Inner sampling rate. */
export const RATE = 24000;
const STEP = Math.round(RATE * TICK);

// ---------------------------------------------------------------------------------------------------------------
// The glottal pulse
// ---------------------------------------------------------------------------------------------------------------

const RD_MIN = 0.4;
const RD_STEP = 0.1;
const SHAPES = 24;
/** Samples of the table for the part of the period before the folds snap together, and for the rest. */
const RISE = 512;
const FALL = 512;
const ROW = RISE + FALL + 2;
const EDGE = 0.4;

interface Pulses {
  /**
   * One period of the derivative of the glottal flow per row, with a peak of -1 at closure. The two parts are stored
   * stretched to the same length in all rows, so that a mixture of two rows still snaps shut at one moment and keeps its edge.
   */
  wave: Float32Array;
  /** When the folds snap together, and until when air flows, as parts of the period. */
  snap: Float32Array;
  open: Float32Array;
}

let pulses: Pulses | undefined;

function pulseTable(): Pulses {
  if (pulses) return pulses;
  const wave = new Float32Array(SHAPES * ROW);
  const snap = new Float32Array(SHAPES);
  const open = new Float32Array(SHAPES);
  for (let row = 0; row < SHAPES; row++) {
    const rd = RD_MIN + row * RD_STEP;
    // Fant's regressions from Rd to the timing of the pulse, all as parts of the period.
    const ra = (-1 + 4.8 * rd) / 100;
    const rk = (22.4 + 11.8 * rd) / 100;
    const rg = rk / (4 * ((0.11 * rd) / (0.5 + 1.2 * rk) - ra));
    // They make a voice duller than the vowels of real speakers are (Hanson & Chuang 1999), so the folds meet faster here.
    const ta = EDGE * ra;
    const tp = 1 / (2 * rg);
    const te = tp * (1 + rk);
    const tb = 1 - te;
    let eps = 1 / ta;
    for (let i = 0; i < 60; i++) eps = (1 - dexp(-eps * tb)) / ta;
    const w = PI / tp;
    const s = dsin(w * te);
    const c = dcos(w * te);
    const tail = dexp(-eps * tb);
    const back = -(ta - tb * tail) / (eps * ta);
    // The flow must return to where it began: find the growth rate that makes the areas cancel.
    let lo = -30;
    let hi = 200;
    for (let i = 0; i < 80; i++) {
      const a = 0.5 * (lo + hi);
      const area = -(a * s - w * c + w * dexp(-a * te)) / ((a * a + w * w) * s) + back;
      if (area > 0) lo = a;
      else hi = a;
    }
    const alpha = 0.5 * (lo + hi);
    snap[row] = te;
    open[row] = Math.min(1, te + ta);
    for (let p = 0; p <= RISE; p++) {
      const t = (p / RISE) * te;
      wave[row * ROW + p] = (-dexp(alpha * (t - te)) * dsin(w * t)) / s;
    }
    for (let p = 0; p <= FALL; p++) wave[row * ROW + RISE + 1 + p] = -(dexp((-eps * tb * p) / FALL) - tail) / (eps * ta);
  }
  return (pulses = { wave, snap, open });
}

// ---------------------------------------------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------------------------------------------

/**
 * A chain of two-pole resonators and their inverses (zeros), all with a gain of one at 0 Hz: y = a x + b y' + c y''.
 */
class Chain {
  readonly a: Float64Array;
  readonly b: Float64Array;
  readonly c: Float64Array;
  /** The two last outputs of each resonator, or the two last inputs of each zero. */
  readonly z1: Float64Array;
  readonly z2: Float64Array;

  constructor(n: number) {
    this.a = new Float64Array(n).fill(1);
    this.b = new Float64Array(n);
    this.c = new Float64Array(n);
    this.z1 = new Float64Array(n);
    this.z2 = new Float64Array(n);
  }

  pole(k: number, freq: number, width: number): void {
    const r = dexp((-PI * width) / RATE);
    this.c[k] = -r * r;
    this.b[k] = 2 * r * dcos((TAU * freq) / RATE);
    this.a[k] = 1 - this.b[k]! - this.c[k]!;
  }

  zero(k: number, freq: number, width: number): void {
    this.pole(k, freq, width);
    const a = 1 / this.a[k]!;
    this.a[k] = a;
    this.b[k] = -this.b[k]! * a;
    this.c[k] = -this.c[k]! * a;
  }
}

/** A second-order section with zeros at 0 Hz or at the Nyquist frequency: y = b0 (x'' + x) + b1 x' - a1 y' - a2 y''. */
interface Slope {
  b0: number;
  b1: number;
  a1: number;
  a2: number;
}

function slope(freq: number, high: boolean): Slope {
  const w = (TAU * clamp(freq, 40, 0.45 * RATE)) / RATE;
  const alpha = dsin(w) / 1.4142;
  const cos = dcos(w);
  const edge = high ? 1 + cos : 1 - cos;
  return {
    b0: edge / 2 / (1 + alpha),
    b1: (high ? -edge : edge) / (1 + alpha),
    a1: (-2 * cos) / (1 + alpha),
    a2: (1 - alpha) / (1 + alpha),
  };
}

/** The filter for noise made in the mouth, scaled so that white noise comes out with an RMS of 1. */
interface Sieve {
  low: Slope;
  high: Slope;
  band: { g: number; a1: number; a2: number }[];
}

function sieve(h: Hiss, tract: number): Sieve {
  // The cavity in front of the tongue scales with the tract, but not all the way: teeth and lips are much alike.
  const scale = dpow(tract, 0.7);
  const s: Sieve = {
    low: slope(h.floor * scale, true),
    high: slope((h.top ?? RATE) * scale, false),
    band: h.peaks.map(([freq, width, level]) => {
      const f = clamp(freq * scale, 60, 0.45 * RATE);
      const wp = (TAU * f) / RATE;
      const al = (dsin(wp) * width * scale) / (2 * f);
      return { g: (dpow(10, level / 20) * al) / (1 + al), a1: (-2 * dcos(wp)) / (1 + al), a2: (1 - al) / (1 + al) };
    }),
  };
  let power = 0;
  const N = 160;
  for (let i = 0; i < N; i++) {
    const [re, im] = respond(s, (PI * (i + 0.5)) / N);
    power += (re * re + im * im) / N;
  }
  const k = 1 / Math.sqrt(power);
  for (const b of s.band) b.g *= k;
  return s;
}

/** Complex response of a sieve at an angular frequency. */
function respond(s: Sieve, w: number): [number, number] {
  const c1 = dcos(w);
  const s1 = -dsin(w);
  const c2 = dcos(2 * w);
  const s2 = -dsin(2 * w);
  const div = (ar: number, ai: number, br: number, bi: number): [number, number] => {
    const d = br * br + bi * bi;
    return [(ar * br + ai * bi) / d, (ai * br - ar * bi) / d];
  };
  const pass = (f: Slope): [number, number] =>
    div(f.b0 + f.b1 * c1 + f.b0 * c2, f.b1 * s1 + f.b0 * s2, 1 + f.a1 * c1 + f.a2 * c2, f.a1 * s1 + f.a2 * s2);
  const [lr, li] = pass(s.low);
  const [tr, ti] = pass(s.high);
  const hr = lr * tr - li * ti;
  const hi = lr * ti + li * tr;
  let re = 0;
  let im = 0;
  for (const b of s.band) {
    const [x, y] = div(b.g * (1 - c2), -b.g * s2, 1 + b.a1 * c1 + b.a2 * c2, b.a1 * s1 + b.a2 * s2);
    re += x;
    im += y;
  }
  return [re * hr - im * hi, re * hi + im * hr];
}

// ---------------------------------------------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------------------------------------------

/** Resonances above F4 hardly move. */
const UPPER: readonly (readonly [freq: number, width: number])[] = [[4450, 320], [5500, 450], [6500, 600], [7500, 800]];

/** Order in the chain. */
const NOSE_ZERO = 0;
const NOSE_POLE = 1;
const SIDE_ZERO = 2;
const SIDE_POLE = 3;
const F2 = 4;

/** Resonance of the nose, Hz, for a tract of 1. */
const NOSE = 270;

/** Gains that make a steady neutral vowel, or breath noise through a neutral tract, come out with an RMS of 1. */
const PULSE_GAIN = 2.05;
const AIR_GAIN = 2.45;

/** Sound at the inner rate; a stressed vowel has an RMS of about 1. */
export function render(c: Controls, tract: number, frailty: number, rng: Rng): Float32Array {
  const { wave, snap, open: openPart } = pulseTable();
  const out = new Float32Array(c.ticks * STEP);
  const n = F2 + 3 + UPPER.length;
  const chain = new Chain(n);
  const { a, b, c: cc, z1, z2 } = chain;
  UPPER.forEach(([f, w], k) => chain.pole(F2 + 3 + k, Math.min(f * tract, 0.46 * RATE), w * tract));
  // The first formant while the folds are together, and while they are apart and the windpipe drains it.
  const first = new Chain(2);
  let y1 = 0;
  let y2 = 0;

  const puff = rng.fork('breath');
  const grit = rng.fork('friction');
  const folds = rng.fork('folds');

  let phase = 1;
  let step = 0;
  let row = 0;
  let blend = 0;
  let gain = 0;
  let closure = 0.5;
  let openUntil = 0.6;
  let odd = false;
  let tilt = 0;
  let airLow = 0;
  let flow = 1;

  let spectrum = -1;
  let s = sieve(c.spectra[0]!, tract);
  let i1 = 0, i2 = 0, g1 = 0, g2 = 0, h1 = 0, h2 = 0;
  const p1 = [0, 0, 0];
  const p2 = [0, 0, 0];

  for (let t = 0; t < c.ticks; t++) {
    const u = Math.min(t + 1, c.ticks - 1);
    const f1 = c.f[0]![t]!;
    const velum = c.velum[t]!;
    const nose = NOSE * Math.sqrt(tract);
    // With the velum down the nose adds a resonance, and a zero between it and F1 where the two paths cancel.
    const cancel = c.branch[t]! > 0.5 && velum > 0.5 ? f1 : 0.5 * (nose + f1) + 40;
    chain.zero(NOSE_ZERO, lerp(nose, Math.max(nose, cancel), velum), 100);
    chain.pole(NOSE_POLE, nose, 100);
    const side = c.branch[t]!;
    chain.zero(SIDE_ZERO, c.zero[t]!, 160);
    chain.pole(SIDE_POLE, c.zero[t]! * (1 + 0.28 * side), 160 + 200 * side);
    const pressed = 0.65 * Math.min(1, 1.6 * c.voice[t]!);
    for (let k = 1; k < 4; k++) chain.pole(F2 + k - 1, c.f[k]![t]!, c.b[k]![t]!);
    first.pole(0, f1, c.b[0]![t]!);
    first.pole(1, f1 * 1.02, c.b[0]![t]! + 50 + 50 * c.shape[t]!);
    const a1c = first.a[0]!, b1c = first.b[0]!, c1c = first.c[0]!;
    const da = first.a[1]! - a1c, db = first.b[1]! - b1c, dc = first.c[1]! - c1c;

    // Damping: a one-pole low-pass that takes off `dark` dB at 3 kHz.
    const drop = dpow(10, -c.dark[t]! / 20);
    const cosw = 1 - dcos((TAU * 3000) / RATE);
    const keep = drop > 0.999 ? 0 : damp(drop, cosw);

    if (c.spectrum[t]! !== spectrum) {
      spectrum = c.spectrum[t]!;
      s = sieve(c.spectra[spectrum]!, tract);
    }
    const v0 = c.voice[t]!, v1 = c.voice[u]!;
    const a0 = c.air[t]!, a1 = c.air[u]!;
    const n0 = c.hiss[t]!, n1 = c.hiss[u]!;
    let click = c.click[t]!;
    const { low, high } = s;

    for (let j = 0; j < STEP; j++) {
      const x = j / STEP;
      if (phase >= 1) {
        phase -= 1;
        odd = !odd;
        const creak = c.creak[t]!;
        // A little irregularity is the difference between a voice and a buzzer; in a creak every other pulse falters.
        const jitter = 1 + folds.gauss() * (0.006 + 0.012 * frailty + 0.05 * creak * creak) + (odd ? 1 : -1) * 0.05 * Math.max(0, creak - 0.35);
        const f0 = c.f0[t]! * (1 - 0.3 * Math.max(0, creak - 0.3));
        step = clamp(f0 / jitter, 25, 700) / RATE;
        const shape = clamp(c.shape[t]! - 0.5 * Math.max(0, creak - 0.3), RD_MIN, RD_MIN + (SHAPES - 1.001) * RD_STEP);
        const r = (shape - RD_MIN) / RD_STEP;
        row = Math.floor(r);
        blend = r - row;
        closure = lerp(snap[row]!, snap[row + 1]!, blend);
        openUntil = lerp(openPart[row]!, openPart[row + 1]!, blend);
        gain = PULSE_GAIN * (1 + folds.gauss() * (0.03 + 0.06 * frailty)) * (odd ? 1 : 1 - 0.55 * Math.max(0, creak - 0.3)) / (0.75 + 0.18 * shape);
      }
      const q = phase < closure ? (phase / closure) * RISE : ((phase - closure) / (1 - closure)) * FALL;
      const qi = q | 0;
      const qf = q - qi;
      const w0 = row * ROW + (phase < closure ? 0 : RISE + 1) + qi;
      const w1 = w0 + ROW;
      const pulse = (wave[w0]! * (1 - qf) + wave[w0 + 1]! * qf) * (1 - blend) + (wave[w1]! * (1 - qf) + wave[w1 + 1]! * qf) * blend;
      // How far the folds are apart, rounded off, because nothing in a throat happens at once.
      flow += ((phase < openUntil ? 1 : 0) - flow) * 0.12;
      phase += step;

      const v = v0 + (v1 - v0) * x;
      const white = puff.u32() * 4.656612873077393e-10 - 1;
      tilt = pulse * gain * v * (1 - keep) + tilt * keep;
      // Turbulence follows the flow: while the folds are together there is little of it.
      const modulation = 1 - (1 - flow) * pressed;
      const gust = white * (a0 + (a1 - a0) * x) * AIR_GAIN * modulation;
      airLow += (gust - airLow) * 0.11;
      let y = tilt + (gust - airLow) + white * 1e-9;

      for (let k = 0; k < n; k++) {
        if (k === NOSE_ZERO || k === SIDE_ZERO) {
          const o = a[k]! * y + b[k]! * z1[k]! + cc[k]! * z2[k]!;
          z2[k] = z1[k]!;
          z1[k] = y;
          y = o;
        } else {
          const o = a[k]! * y + b[k]! * z1[k]! + cc[k]! * z2[k]!;
          z2[k] = z1[k]!;
          z1[k] = o;
          y = o;
        }
      }
      y = (a1c + da * flow) * y + (b1c + db * flow) * y1 + (c1c + dc * flow) * y2;
      y2 = y1;
      y1 = y;

      const hiss = n0 + (n1 - n0) * x;
      const e = (grit.u32() * 4.656612873077393e-10 - 1) * 1.732 * hiss * (0.4 + 0.6 * modulation) + click * 7 + 1e-12;
      click = 0;
      const g = low.b0 * (e + i2) + low.b1 * i1 - low.a1 * g1 - low.a2 * g2;
      const h = high.b0 * (g + g2) + high.b1 * g1 - high.a1 * h1 - high.a2 * h2;
      i2 = i1;
      i1 = e;
      g2 = g1;
      g1 = g;
      let f = 0;
      for (let k = 0; k < s.band.length; k++) {
        const r = s.band[k]!;
        const o = r.g * (h - h2) - r.a1 * p1[k]! - r.a2 * p2[k]!;
        p2[k] = p1[k]!;
        p1[k] = o;
        f += o;
      }
      h2 = h1;
      h1 = h;
      out[t * STEP + j] = y + f;
    }
  }
  return out;
}

/** Feedback of a one-pole low-pass (gain 1 at 0 Hz) that leaves `drop` of a frequency with 1 - cos w = `cosw`. */
function damp(drop: number, cosw: number): number {
  // |H|^2 = (1-k)^2 / ((1-k)^2 + 2 k cosw) = drop^2, a quadratic in k.
  const g = drop * drop;
  const p = (g * cosw) / (1 - g);
  return 1 + p - Math.sqrt(p * p + 2 * p);
}

// ---------------------------------------------------------------------------------------------------------------
// Everything together
// ---------------------------------------------------------------------------------------------------------------

/** Loudest sample of a finished recording: -3 dBFS. */
const PEAK = 0.7079;

/** The plan behind a sound: when each sound comes, and what every organ does. */
export function prepare(words: readonly Form[], options: SayOptions = {}): { plan: Score; controls: Controls; rng: Rng } {
  const rng = Rng.of('voice', options.mode ?? 'word', ...words);
  const plan = score(words, options, rng.fork('score'));
  return { plan, controls: articulate(plan, rng.fork('track')), rng };
}

/** Say something. The same words, voice and options always give the same samples. */
export function synthesise(words: Form[], sampleRate: number, options: SayOptions = {}): Speech {
  const mode = options.mode ?? 'word';
  const { plan, controls, rng } = prepare(words, options);
  let sound = render(controls, plan.voice.tract, plan.frailty, rng.fork('sound'));
  const echo = options.room ?? (mode === 'chant' ? 0.6 : 0.3);
  sound = room(sound, RATE, echo);
  const between = clamp(options.wall ?? 0, 0, 1);
  if (between > 0) sound = wall(sound, RATE, between);
  const wax = clamp(options.wax ?? 0, 0, 1);
  if (wax > 0) sound = cylinder(sound, RATE, wax, rng.fork('wax'));
  const samples = resample(sound, RATE, sampleRate);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]!));
  // A single [f] should stay the quiet sound it is.
  const gain = Math.min(PEAK / Math.max(peak, 1e-9), 0.3);
  for (let i = 0; i < samples.length; i++) samples[i]! *= gain;
  return { samples, marks: plan.marks };
}
