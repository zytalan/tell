import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { clamp, dlog10 } from '../../src/kernel/index.ts';
import type { Form } from '../../src/tongue/types.ts';
import { IPA_TOKENS, STRESS_BIT, TONES, TONE_SHIFT, segByIpa, segment } from '../../src/tongue/phon/segments.ts';
import { fft, formants, level, pitchAt } from '../../src/voice/analyse.ts';
import { TICK, VOICES } from '../../src/voice/prosody.ts';
import { prepare, synthesise } from '../../src/voice/synth.ts';
import type { Mode, SayOptions, Voice } from '../../src/voice/types.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { Raster, type Colour } from '../raster.ts';

/** Tone marks after canonical decomposition, and tone letters. */
const TONE_MARKS: Record<string, (typeof TONES)[number]> = {
  '\u0301': 'high', '\u0300': 'low', '\u0304': 'mid', '\u030c': 'rising', '\u0302': 'falling',
};

/** IPA to forms, one per word. */
export function readIpa(text: string): Form[] {
  return text.normalize('NFD').trim().split(/\s+/).filter(Boolean).map((word) => {
    let out = '';
    let stress = 0;
    let s = word.replace(/\u0361/g, '').replace(/c\u0327/g, 'ç').replace(/['’]/g, 'ʼ').replace(/:/g, 'ː');
    while (s.length > 0) {
      if (s[0] === 'ˈ') {
        stress = STRESS_BIT;
        s = s.slice(1);
        continue;
      }
      if ('ˌ.-'.includes(s[0]!)) {
        s = s.slice(1);
        continue;
      }
      // A tone mark may stand between the letter and its length or nasality.
      const mark = /^(.\u0303?)([\u0301\u0300\u0304\u030c\u0302])(\u0303?ː?)/u.exec(s);
      const plain = mark ? mark[1]! + mark[3]! + s.slice(mark[0].length) : s;
      const token = IPA_TOKENS.map((t) => t.replace(/\u0361/g, '').normalize('NFD').replace(/c\u0327/g, 'ç')).find((t) => plain.startsWith(t));
      if (!token) throw new Error(`Cannot read "${s}" in "${word}"`);
      const id = segByIpa(token) ?? segByIpa(token.replace('kp', 'k͡p').replace('ɡb', 'ɡ͡b'));
      if (id === undefined) throw new Error(`Cannot read "${token}" in "${word}"`);
      let code = id;
      if (id & 0x80) {
        code |= stress;
        stress = 0;
        if (mark) code |= TONES.indexOf(TONE_MARKS[mark[2]!]!) << TONE_SHIFT;
      }
      out += String.fromCharCode(code);
      s = plain.slice(token.length);
    }
    return out;
  });
}

/** X-SAMPA, more or less, because the raster font knows only ASCII. */
const SAMPA: Record<string, string> = {
  'ʰ': 'h', 'ʱ': 'H', 'ʼ': "'", 'ʷ': 'w', 'ʲ': 'j', 'ˤ': '9', 'ː': ':', '\u0303': '~', '\u0325': '0', '\u0361': '', 'ɓ': 'b<', 'ɗ': 'd<', 'ɠ': 'g<',
  'ʈ': 't`', 'ɖ': 'd`', 'ɟ': 'J\\', 'ɡ': 'g', 'ɢ': 'G\\', 'ʔ': '?', 'ʃ': 'S', 'ʒ': 'Z', 'ɕ': 's\\', 'ʑ': 'z\\', 'ʂ': 's`', 'ʐ': 'z`', 'ɬ': 'K', 'ɮ': 'K\\',
  'ɸ': 'p\\', 'β': 'B', 'θ': 'T', 'ð': 'D', 'ç': 'C', 'ʝ': 'j\\', 'ɣ': 'G', 'χ': 'X', 'ʁ': 'R', 'ħ': 'X\\', 'ʕ': '?\\', 'ɦ': 'h\\', 'ʍ': 'W', 'ɳ': 'n`',
  'ɲ': 'J', 'ŋ': 'N', 'ɭ': 'l`', 'ʎ': 'L', 'ɫ': '5', 'ɾ': '4', 'ɽ': 'r`', 'ɹ': 'r\\', 'ʀ': 'R\\', 'ɥ': 'H', 'ʋ': 'v\\', 'ɰ': 'M\\', 'ɨ': '1', 'ʉ': '}',
  'ɯ': 'M', 'ɪ': 'I', 'ʏ': 'Y', 'ʊ': 'U', 'ø': '2', 'ɘ': '@\\', 'ɵ': '8', 'ɤ': '7', 'ə': '@', 'ɛ': 'E', 'œ': '9', 'ɜ': '3', 'ʌ': 'V', 'ɔ': 'O', 'æ': '{',
  'ɐ': '6', 'ɑ': 'A', 'ɒ': 'Q',
};
export const sampa = (ipa: string): string => [...ipa].map((ch) => SAMPA[ch] ?? ch).join('');

function writeWav(path: string, samples: Float32Array, rate: number): void {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => out.writeInt16LE(Math.round(clamp(s, -1, 1) * 32767), 44 + i * 2));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, out);
}

const INK: Colour = [20, 20, 30];
const FAINT: Colour = [190, 190, 200];
const RED: Colour = [200, 40, 30];
const BLUE: Colour = [40, 70, 200];

/** Wave, wide-band spectrogram (0 to 8 kHz, dark is loud) and pitch, with the sounds marked. */
export function drawSpectrogram(samples: Float32Array, rate: number, words: Form[], options: SayOptions, view: { from?: number; to?: number; scale?: number; tracks?: boolean } = {}): Raster {
  const from = view.from ?? 0;
  const to = Math.min(view.to ?? Infinity, samples.length / rate);
  const scale = view.scale ?? 450;
  const left = 40;
  const w = Math.max(60, Math.round((to - from) * scale));
  const [waveH, specH, pitchH] = [70, 400, 100];
  const specY = 18 + waveH + 6;
  const pitchY = specY + specH + 6;
  const img = new Raster(left + w + 10, pitchY + pitchH + 20);
  const X = (s: number): number => left + (s - from) * scale;

  let peak = 1e-6;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  for (let x = 0; x < w; x++) {
    let lo = 0;
    let hi = 0;
    for (let i = Math.floor((from + x / scale) * rate); i < (from + (x + 1) / scale) * rate; i++) {
      lo = Math.min(lo, samples[i] ?? 0);
      hi = Math.max(hi, samples[i] ?? 0);
    }
    const mid = 18 + waveH / 2;
    img.rect(left + x, mid - (hi / peak) * (waveH / 2), 1, Math.max(1, ((hi - lo) / peak) * (waveH / 2)), INK);
  }

  // Wide band: a window of about 5 ms shows single pulses and bursts, and formants as bars.
  const size = 2048;
  const half = Math.round(0.005 * rate);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const grid = new Float32Array(w * specH);
  let top = -200;
  for (let x = 0; x < w; x++) {
    re.fill(0);
    im.fill(0);
    const centre = Math.round((from + (x + 0.5) / scale) * rate);
    for (let i = -half; i <= half; i++) {
      const c = 0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1));
      re[(i + size) % size] = (samples[centre + i] ?? 0) * c;
    }
    fft(re, im);
    for (let y = 0; y < specH; y++) {
      const f = ((specH - 1 - y) / (specH - 1)) * 8000;
      const k = (f / rate) * size;
      const j = Math.floor(k);
      const p = (n: number): number => re[n]! * re[n]! + im[n]! * im[n]!;
      const v = 10 * dlog10(p(j) * (1 - k + j) + p(j + 1) * (k - j) + 1e-14) + (f > 500 ? 20 * dlog10(f / 500) * 0.9 : 0);
      grid[y * w + x] = v;
      top = Math.max(top, v);
    }
  }
  for (let y = 0; y < specH; y++)
    for (let x = 0; x < w; x++) {
      const g = 255 * (1 - clamp((grid[y * w + x]! - (top - 52)) / 48, 0, 1));
      img.dot(left + x, specY + y, [g, g, g]);
    }
  for (let khz = 0; khz <= 8; khz++) {
    const y = specY + specH - 1 - (khz / 8) * (specH - 1);
    img.text(4, y - 5, `${khz}k`, INK);
    img.rect(left - 5, y, 5, 1, INK);
    if (khz > 0 && khz < 8) for (let x = 0; x < w; x += 8) img.dot(left + x, y, BLUE, 0.35);
  }

  const { plan, controls } = prepare(words, options);
  for (const u of plan.units) {
    if (u.to < from || u.from > to) continue;
    img.rect(X(u.from), 14, 1, pitchY + pitchH - 14, [60, 140, 60, 110]);
    if (u.rest > 0) img.rect(X(u.to), 14, 1, pitchY + pitchH - 14, [60, 140, 60, 60]);
    img.text((X(u.from) + X(u.to)) / 2 - 3 * sampa(u.phone.seg.ipa).length, 3, sampa(u.phone.seg.ipa) + (u.stressed && u.phone.kind === 'V' ? '"' : ''), INK);
  }
  if (view.tracks) {
    for (const f of controls.f)
      for (let x = 0; x < w; x++) {
        const t = Math.round((from + x / scale) / TICK);
        if (t < f.length) img.dot(left + x, specY + specH - 1 - (f[t]! / 8000) * (specH - 1), RED, 0.8);
      }
  }

  const Y = (hz: number): number => pitchY + pitchH - (clamp(hz, 40, 400) - 40) * (pitchH / 360);
  for (const hz of [100, 200, 300, 400]) {
    img.rect(left, Y(hz), w, 1, FAINT);
    img.text(4, Y(hz) - 5, String(hz), INK);
  }
  for (let x = 0; x < w; x += 2) {
    const hz = pitchAt(samples, rate, from + x / scale);
    if (hz > 0) img.disc(left + x, Y(hz), 1.4, BLUE);
  }
  for (let s = Math.ceil(from * 10) / 10; s < to; s += 0.1) {
    const whole = Math.abs(s * 2 - Math.round(s * 2)) < 1e-6;
    img.rect(X(s), pitchY + pitchH, 1, whole ? 7 : 4, INK);
    if (whole) img.text(X(s) - 8, pitchY + pitchH + 8, s.toFixed(1), INK);
  }
  return img;
}

function voiceOf(args: Args): Partial<Voice> {
  const name = str(args, 'voice', 'man');
  const preset = VOICES[name];
  if (!preset) throw new Error(`No voice "${name}"; there are: ${Object.keys(VOICES).join(', ')}`);
  const voice: Voice = { ...preset };
  for (const key of ['f0', 'tract', 'breath', 'creak', 'age', 'rate'] as const) voice[key] = num(args, key, voice[key]);
  return voice;
}

/** One line per sound: where it lies, how loud it is, and what can be measured in it. */
function report(samples: Float32Array, rate: number, words: Form[], options: SayOptions): void {
  const { plan } = prepare(words, options);
  console.log('sound      from   ms   dBFS   f0   formants');
  for (const u of plan.units) {
    const mid = 0.5 * (u.from + u.to);
    const found = u.phone.kind === 'V' ? formants(samples, rate, mid).slice(0, 4).map(([f]) => Math.round(f)).join(' ') : '';
    console.log(
      `${sampa(u.phone.seg.ipa).padEnd(8)} ${u.from.toFixed(3)} ${String(Math.round((u.to - u.from) * 1000)).padStart(4)} ${level(samples, rate, u.from, u.to).toFixed(1).padStart(6)} ${String(Math.round(pitchAt(samples, rate, mid))).padStart(4)}   ${found}`,
    );
  }
}

const list = (args: Args, key: string): number[] | undefined => (typeof args[key] === 'string' ? str(args, key, '').split(',').map(Number) : undefined);

const command: Command = {
  name: 'say',
  summary: 'speak IPA into a WAV: --ipa "ˈpata kiˈnuː" --out out/x.wav [--spectrogram] [--voice old-woman] [--mode chant] [--room 0.3] [--wall 0.5] [--wax] [--report]',
  run(args) {
    const words = readIpa(str(args, 'ipa', 'ˈpata kiˈnuː'));
    const rate = num(args, 'sr', 44100);
    const out = str(args, 'out', 'out/say.wav');
    const options: SayOptions = { voice: voiceOf(args), mode: str(args, 'mode', 'word') as Mode };
    const pauses = list(args, 'pauses');
    const beats = list(args, 'beats');
    if (pauses) options.pauses = pauses;
    if (beats) options.beats = beats;
    if (args['room'] !== undefined) options.room = num(args, 'room', 0.3);
    if (args['wall'] !== undefined) options.wall = num(args, 'wall', 0.5);
    if (args['wax'] !== undefined) options.wax = str(args, 'wax', '') === 'true' ? 0.7 : num(args, 'wax', 0.7);
    const start = process.hrtime.bigint();
    const { samples } = synthesise(words, rate, options);
    const spent = Number(process.hrtime.bigint() - start) / 1e9;
    writeWav(out, samples, rate);
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    const seconds = samples.length / rate;
    console.log(`${out}: ${seconds.toFixed(2)} s, peak ${(20 * dlog10(peak)).toFixed(1)} dBFS, made ${(seconds / spent).toFixed(0)} times faster than real time`);
    if (args['report'] !== undefined) report(samples, rate, words, options);
    if (args['spectrogram'] !== undefined) {
      const png = args['spectrogram'] === 'true' ? out.replace(/\.wav$/, '') + '.png' : str(args, 'spectrogram', '');
      const view: { from?: number; to?: number; scale?: number; tracks?: boolean } = { scale: num(args, 'scale', 450), tracks: args['tracks'] !== undefined };
      if (args['from'] !== undefined) view.from = num(args, 'from', 0);
      if (args['to'] !== undefined) view.to = num(args, 'to', 0);
      drawSpectrogram(samples, rate, words, options, view).save(png);
      console.log(png);
    }
  },
};

export default command;
