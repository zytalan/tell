/**
 * Ears for people who cannot listen: spectra, formants and pitch measured from the finished sound, not read from the
 * controls that made it. The tests and the spectrogram of `cli say` use these.
 */
import { PI, TAU, clamp, datan2, dcos, dexp, dhypot, dlog, dlog10, dsin } from '../kernel/index.ts';

/** In-place FFT of a power-of-two length. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i]!, b = im[i]!;
      re[i] = re[j]!;
      im[i] = im[j]!;
      re[j] = a;
      im[j] = b;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k++) {
      const c = dcos((TAU * k) / size);
      const s = -dsin((TAU * k) / size);
      for (let i = k; i < n; i += size) {
        const j = i + half;
        const x = re[j]! * c - im[j]! * s;
        const y = re[j]! * s + im[j]! * c;
        re[j] = re[i]! - x;
        im[j] = im[i]! - y;
        re[i]! += x;
        im[i]! += y;
      }
    }
  }
}

/** Power spectrum (bins 0 .. size/2) of a Gaussian window `seconds` long around `at`. */
export function powerAt(x: Float32Array, rate: number, at: number, seconds: number, size = 1024): Float64Array {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const half = Math.min(size >> 1, Math.round(seconds * rate));
  const centre = Math.round(at * rate);
  let area = 0;
  for (let i = -half; i < half; i++) {
    // `seconds` is the effective length: the window is twice as long and falls to nothing at its ends.
    const w = dexp(-Math.PI * ((i / half) * 2) * ((i / half) * 2) * 0.75);
    area += w * w;
    const s = centre + i;
    if (s >= 0 && s < x.length) re[(i + size) % size] = x[s]! * w;
  }
  fft(re, im);
  const out = new Float64Array((size >> 1) + 1);
  for (let k = 0; k < out.length; k++) out[k] = (re[k]! * re[k]! + im[k]! * im[k]!) / area;
  return out;
}

/** Mean power spectrum of a stretch of sound, for noises: many short windows, half overlapping. */
export function meanPower(x: Float32Array, rate: number, from: number, to: number, size = 512): Float64Array {
  const window = (0.5 * size) / rate;
  const sum = new Float64Array((size >> 1) + 1);
  let n = 0;
  for (let t = from + window / 2; t <= to - window / 2 + 1e-9 || n === 0; t += window / 2) {
    const p = powerAt(x, rate, Math.min(t, to), window, size);
    for (let k = 0; k < sum.length; k++) sum[k]! += p[k]!;
    n++;
  }
  return sum.map((v) => v / n);
}

/** RMS level in dBFS between two times. */
export function level(x: Float32Array, rate: number, from: number, to: number): number {
  const a = Math.max(0, Math.round(from * rate));
  const b = Math.min(x.length, Math.round(to * rate));
  let sum = 0;
  for (let i = a; i < b; i++) sum += x[i]! * x[i]!;
  return 10 * dlog10(Math.max(1e-12, sum / Math.max(1, b - a)));
}

/** Centre of gravity of the spectrum in Hz. */
export function gravity(power: ArrayLike<number>, rate: number, floor = 300): number {
  const hz = rate / 2 / (power.length - 1);
  let sum = 0;
  let total = 0;
  for (let k = Math.ceil(floor / hz); k < power.length; k++) {
    sum += k * hz * power[k]!;
    total += power[k]!;
  }
  return sum / total;
}

/**
 * Formants by linear prediction around `at`: [frequency, bandwidth] of the resonances below `ceiling`, lowest first.
 * The sound is first brought down to twice the ceiling, so that the model spends its poles where the formants are.
 */
export function formants(x: Float32Array, rate: number, at: number, seconds = 0.04, ceiling = 5000, order = 12): [number, number][] {
  const step = rate / (2 * ceiling);
  const n = Math.round(seconds * 2 * ceiling);
  const y = new Float64Array(n);
  const half = Math.ceil(8 * step);
  let before = 0;
  for (let i = -1; i < n; i++) {
    const pos = at * rate + (i - n / 2) * step;
    const j = Math.floor(pos);
    let sum = 0;
    for (let k = -half; k <= half; k++) {
      const s = x[j + k];
      if (s === undefined) continue;
      const d = (j + k - pos) / step;
      if (Math.abs(d) >= 8) continue;
      sum += s * (d === 0 ? 1 : dsin(PI * d) / (PI * d)) * (0.5 + 0.5 * dcos((PI * d) / 8));
    }
    // The pre-emphasis undoes the fall of the glottal spectrum.
    if (i >= 0) y[i] = (sum - 0.95 * before) * (0.54 - 0.46 * dcos((TAU * (i + 0.5)) / n));
    before = sum;
  }
  const r = new Float64Array(order + 1);
  for (let lag = 0; lag <= order; lag++) for (let i = lag; i < n; i++) r[lag]! += y[i]! * y[i - lag]!;
  r[0]! *= 1 + 1e-9;
  if (r[0]! <= 1e-12) return [];
  const a = new Float64Array(order + 1);
  a[0] = 1;
  let error = r[0]!;
  for (let i = 1; i <= order; i++) {
    let k = r[i]!;
    for (let j = 1; j < i; j++) k += a[j]! * r[i - j]!;
    k = -k / error;
    const old = a.slice();
    for (let j = 1; j < i; j++) a[j] = old[j]! + k * old[i - j]!;
    a[i] = k;
    error *= 1 - k * k;
  }
  const out: [number, number][] = [];
  for (const [re, im] of roots(a)) {
    if (im <= 0) continue;
    const freq = (datan2(im, re) / PI) * ceiling;
    const width = (-dlog(dhypot(re, im)) / PI) * 2 * ceiling;
    if (freq > 90 && freq < ceiling - 90 && width < 900) out.push([freq, width]);
  }
  return out.sort((p, q) => p[0] - q[0]);
}

/** All roots of a[0] z^n + a[1] z^(n-1) + ... at once, by the method of Durand and Kerner. */
function roots(a: Float64Array): [number, number][] {
  const n = a.length - 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    re[i] = 0.9 * dcos((TAU * i) / n + 0.4);
    im[i] = 0.9 * dsin((TAU * i) / n + 0.4);
  }
  for (let round = 0; round < 200; round++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let pr = a[0]!, pi = 0;
      for (let k = 1; k <= n; k++) {
        const t = pr * re[i]! - pi * im[i]! + a[k]!;
        pi = pr * im[i]! + pi * re[i]!;
        pr = t;
      }
      let qr = a[0]!, qi = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dr = re[i]! - re[j]!, di = im[i]! - im[j]!;
        const t = qr * dr - qi * di;
        qi = qr * di + qi * dr;
        qr = t;
      }
      const d = qr * qr + qi * qi || 1e-30;
      const x = (pr * qr + pi * qi) / d;
      const y = (pi * qr - pr * qi) / d;
      re[i]! -= x;
      im[i]! -= y;
      moved = Math.max(moved, Math.abs(x) + Math.abs(y));
    }
    if (moved < 1e-10) break;
  }
  return Array.from(re, (r, i) => [r, im[i]!]);
}

/** Pitch around `at` in Hz by normalised autocorrelation, or 0 where nothing repeats. */
export function pitchAt(x: Float32Array, rate: number, at: number, lo = 55, hi = 420): number {
  const longest = Math.ceil(rate / lo);
  const shortest = Math.floor(rate / hi);
  const n = Math.round(1.6 * longest);
  const start = Math.round(at * rate) - ((n + longest) >> 1);
  if (start < 0 || start + n + longest >= x.length) return 0;
  const score = new Float64Array(longest + 2);
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 += x[start + i]! * x[start + i]!;
  if (e0 / n < 1e-7) return 0;
  for (let lag = shortest - 1; lag <= longest; lag++) {
    let c = 0;
    let e = 0;
    for (let i = 0; i < n; i++) {
      const s = x[start + i + lag]!;
      c += x[start + i]! * s;
      e += s * s;
    }
    score[lag] = c / Math.sqrt(e0 * e + 1e-20);
  }
  let best = 0;
  for (let lag = shortest; lag <= longest; lag++) best = Math.max(best, score[lag]!);
  if (best < 0.6) return 0;
  // The first peak nearly as good as the best one is the period; later ones are multiples of it.
  for (let lag = shortest; lag <= longest; lag++) {
    const s = score[lag]!;
    if (s < 0.9 * best || s < score[lag - 1]! || s < (score[lag + 1] ?? 0)) continue;
    const a = score[lag - 1]!, b = score[lag + 1] ?? s;
    const bend = a - 2 * s + b;
    return rate / (lag + (bend === 0 ? 0 : clamp((0.5 * (a - b)) / bend, -0.5, 0.5)));
  }
  return 0;
}
