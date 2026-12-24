/** What lies between the speaker and the listener: a small room, if wanted a wall or a wax cylinder, and the way to another sampling rate. */
import { PI, TAU, dcos, dexp, dpow, dsin, dtanh, lerp, type Rng } from '../kernel/index.ts';

/** First reflections: the table, the walls, the ceiling. Seconds and gains. */
const EARLY: readonly (readonly [delay: number, gain: number])[] = [
  [0.0043, 0.42], [0.0091, -0.3], [0.0137, 0.3], [0.0193, 0.24], [0.0261, -0.21], [0.0334, 0.17],
];

/** Delay lines of the diffuse tail, in seconds; mutually prime in samples, so that the echoes never line up. */
const TAIL = [0.0297, 0.0371, 0.0411, 0.0437];
/** Seconds until the tail has fallen by 60 dB. */
const DECAY = 0.42;

/** A small furnished room, heard from close by. `amount` 0..1 is how much of it there is; it rings on for a moment. */
export function room(x: Float32Array, rate: number, amount: number): Float32Array {
  const after = Math.round(0.25 * rate);
  const out = new Float32Array(x.length + after);
  // Distance and soft walls take off the top. The bottom is held back too: it says nothing and only eats up loudness.
  const soft = 1 - dexp((-TAU * 4500) / rate);
  const rumble = 1 - dexp((-TAU * 60) / rate);
  const weight = 1 - dexp((-TAU * 170) / rate);
  const dull = 1 - dexp((-TAU * 2300) / rate);
  const lines = TAIL.map((s) => new Float32Array(Math.round(s * rate)));
  const back = TAIL.map((s) => dpow(10, (-3 * s) / DECAY));
  const heads = TAIL.map(() => 0);
  const low = TAIL.map(() => 0);
  const taps = EARLY.map(([s, g]) => [Math.round(s * rate), g] as const);
  let near = 0;
  let base = 0;
  let floor = 0;
  let wall = 0;
  for (let i = 0; i < out.length; i++) {
    const dry = i < x.length ? x[i]! : 0;
    let early = 0;
    for (const [d, g] of taps) if (i >= d && i - d < x.length) early += g * x[i - d]!;
    wall += (early - wall) * dull;
    let late = 0;
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const y = lines[k]![heads[k]!]!;
      low[k]! += (y - low[k]!) * dull;
      sum += low[k]!;
    }
    for (let k = 0; k < 4; k++) {
      // Householder mixing: every line feeds every other, and no energy is made.
      const y = low[k]! - 0.5 * sum;
      late += k % 2 === 0 ? low[k]! : -low[k]!;
      lines[k]![heads[k]!] = 0.35 * wall + 0.25 * dry + back[k]! * y;
      heads[k] = heads[k]! + 1 === lines[k]!.length ? 0 : heads[k]! + 1;
    }
    near += (dry - near) * soft;
    let y = 0.7 * dry + 0.3 * near + amount * (0.4 * wall + 0.22 * late);
    base += (y - base) * rumble;
    y -= base;
    floor += (y - floor) * weight;
    out[i] = y - 0.75 * floor;
  }
  return out;
}

/**
 * A wall between the speaker and the listener. It has to be moved, and the faster the harder, so little more than the low part
 * of a voice comes through: who it is and how they feel, but hardly the words.
 */
export function wall(x: Float32Array, rate: number, amount: number): Float32Array {
  const out = new Float32Array(x.length);
  const give = 1 - dexp((-TAU * 5200 * dpow(0.075, amount)) / rate);
  // Plaster lets a little pass where its own waves run as fast as the sound.
  const leak = band(rate, 2700, 1.4);
  const share = Math.min(1, amount * 4);
  let one = 0;
  let two = 0;
  for (let i = 0; i < x.length; i++) {
    const s = x[i]!;
    one += (s - one) * give;
    two += (one - two) * give;
    out[i] = lerp(s, two, share) + 0.05 * amount * leak(s);
  }
  return out;
}

/** The sound of a phonograph: a horn that knows only the middle of the spectrum, a turning cylinder, and dust in the groove. */
export function cylinder(x: Float32Array, rate: number, amount: number, rng: Rng): Float32Array {
  const out = new Float32Array(x.length);
  const turn = 160 / 60;
  const horn = [band(rate, 1050, 0.9), band(rate, 2150, 1.6)];
  const dust = rng.fork('dust');
  const wear = rng.fork('wear');
  const tick = band(rate, 2600, 1.2);
  const surface = band(rate, 1700, 0.5);
  let tickIn = 0;
  let low = 0;
  const lowGain = 1 - dexp((-TAU * 240) / rate);
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    // The groove is never quite centred, so the pitch leans in and out once per turn.
    const at = i - 0.0009 * amount * rate * (1 + dsin(TAU * turn * t));
    const j = Math.floor(at);
    const f = at - j;
    const s = j >= 0 && j + 1 < x.length ? x[j]! * (1 - f) + x[j + 1]! * f : 0;
    low += (s - low) * lowGain;
    const thin = s - low;
    const coloured = 1.5 * horn[0]!(thin) + 1.1 * horn[1]!(thin) + 0.12 * thin;
    // Wax gives way to loud sounds.
    const cut = dtanh(0.55 * coloured) / 0.55;
    if (dust.float() < (9 + 22 * amount) / rate) tickIn += (dust.chance(0.5) ? 1 : -1) * dexp(-3 * dust.float()) * 2.6;
    const noise = surface(wear.float() * 2 - 1) * (0.1 + 0.05 * dsin(TAU * turn * t + 1));
    out[i] = lerp(s, cut, amount) + amount * (noise + tick(tickIn));
    tickIn *= 0.25;
  }
  return out;
}

/** A band-pass with a gain of 1 at its centre. */
function band(rate: number, freq: number, q: number): (x: number) => number {
  const w = (TAU * freq) / rate;
  const alpha = dsin(w) / (2 * q);
  const g = alpha / (1 + alpha);
  const a1 = (-2 * dcos(w)) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = g * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Another sampling rate, by a windowed sinc evaluated exactly at every new sample. */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x.slice();
  const g = gcd(from, to);
  const up = to / g;
  const down = from / g;
  // Below the lower of the two Nyquist limits, with some room for the filter to fall.
  const cut = 0.94 * Math.min(1, to / from);
  const half = Math.ceil(14 / Math.min(1, to / from));
  const taps = 2 * half;
  const table = new Float32Array(up * taps);
  for (let p = 0; p < up; p++) {
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const d = k - half + 1 - p / up;
      const w = 0.42 + 0.5 * dcos((PI * d) / half) + 0.08 * dcos((TAU * d) / half);
      const v = Math.abs(d) >= half ? 0 : w * (d === 0 ? cut : dsin(PI * cut * d) / (PI * d));
      table[p * taps + k] = v;
      sum += v;
    }
    for (let k = 0; k < taps; k++) table[p * taps + k]! /= sum;
  }
  const out = new Float32Array(Math.floor((x.length * up) / down));
  for (let i = 0; i < out.length; i++) {
    const at = i * down;
    const j = Math.floor(at / up) - half + 1;
    const row = (at % up) * taps;
    let y = 0;
    for (let k = Math.max(0, -j); k < taps && j + k < x.length; k++) y += x[j + k]! * table[row + k]!;
    out[i] = y;
  }
  return out;
}
