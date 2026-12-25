/**
 * Writing with signs learned late. Every sound is written with the taught sign that comes nearest to it; for a sound that
 * nothing comes near to there is a shape of their own, always the same for the same sound.
 */
import { Rng } from '../kernel/index.ts';
import { hand } from '../script/hand.ts';
import type { Glyph } from '../script/types.ts';
import { bare, similarity } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { TaughtSign } from './types.ts';

export interface Written {
  sign?: string;
  glyph: Glyph;
  /** A little space follows, as people leave it who learned to write another language first. */
  gap: boolean;
}

/** What it costs to write a piece of a word with a sign that says something else. */
const wrong = (piece: Form, sound: Form): number => 1 - similarity(piece, sound);
/** From here on one rather draws something of one's own. */
const TOO_FAR = 0.42;

export class Pen {
  constructor(
    readonly key: string,
    readonly signs: readonly TaughtSign[],
    /** Winters of practice. */
    readonly practice: number,
  ) {}

  /** Which signs a word is written with: the cheapest way through it. An empty name stands for a shape of their own. */
  spell(form: Form): { sign?: TaughtSign; sound: Form }[] {
    const word = bare(form);
    const known = this.signs.map((s) => ({ s, sound: bare(s.sound) })).filter((q) => q.sound.length > 0);
    const cost = [0];
    const step: { from: number; sign?: TaughtSign }[] = [{ from: 0 }];
    for (let i = 1; i <= word.length; i++) {
      cost[i] = cost[i - 1]! + 1.05;
      step[i] = { from: i - 1 };
      for (const { s, sound } of known)
        // A sign for two sounds may also stand where only one of them is wanted; a late learner does that.
        for (const n of sound.length > 1 ? [sound.length, sound.length - 1] : [1]) {
          if (n < 1 || n > i) continue;
          const w = wrong(word.slice(i - n, i), sound);
          if (w > TOO_FAR * (n === sound.length ? 1 : 0.95)) continue;
          const c = cost[i - n]! + 0.3 + w * n * 1.6 + (n < sound.length ? 0.25 : 0);
          if (c < cost[i]! - 1e-9) {
            cost[i] = c;
            step[i] = { from: i - n, sign: s };
          }
        }
    }
    const out: { sign?: TaughtSign; sound: Form }[] = [];
    for (let i = word.length; i > 0; i = step[i]!.from) out.push({ ...(step[i]!.sign ? { sign: step[i]!.sign } : {}), sound: word.slice(step[i]!.from, i) });
    return out.reverse();
  }

  write(words: readonly Form[], line: number): Written[] {
    const scribe = { training: Math.min(0.6, 0.18 + this.practice * 0.1), care: 0.34, hand: `speaker/${this.key}` };
    return words.flatMap((w, k) => {
      const signs = this.spell(w);
      return signs.map((s, i): Written => {
        const rng = Rng.of('letter', this.key, line, k, i);
        return { ...(s.sign ? { sign: s.sign.name } : {}), glyph: hand(s.sign ? s.sign.glyph : this.shape(s.sound), scribe, rng), gap: i === signs.length - 1 && k < words.length - 1 };
      });
    });
  }

  /** What somebody draws who has no sign for a sound: something from the kitchen, always the same for the same sound. */
  shape(sound: Form): Glyph {
    const r = Rng.of('own-sign', this.key, sound);
    const [, g] = THINGS[r.int(THINGS.length)]!;
    // Two sounds may have the same thing. Points beside it tell them apart.
    const points = r.fork('points').int(3);
    return { width: g.width, strokes: [...g.strokes, ...Array.from({ length: points }, (_, i) => ({ pts: [0.25 + i * 0.2, 0.97], curve: false, dot: 0.045 }))] };
  }

  /** What it is meant to be. */
  thing(sound: Form): string {
    return THINGS[Rng.of('own-sign', this.key, sound).int(THINGS.length)]![0];
  }

  /** How it sounds if one reads the signs one after the other. */
  aloud(form: Form): Form {
    return this.spell(form).map((s) => (s.sign ? bare(s.sign.sound) : s.sound)).join('');
  }
}

const line = (...pts: number[]): Glyph['strokes'][number] => ({ pts, curve: false });
const curve = (...pts: number[]): Glyph['strokes'][number] => ({ pts, curve: true });
const THINGS: readonly (readonly [string, Glyph])[] = [
  ['bowl', { width: 0.8, strokes: [curve(0.1, 0.35, 0.25, 0.75, 0.55, 0.75, 0.7, 0.35)] }],
  ['egg with a crack', { width: 0.7, strokes: [{ ...curve(0.35, 0.2, 0.12, 0.5, 0.35, 0.8, 0.58, 0.5), closed: true }, line(0.35, 0.1, 0.3, 0.45, 0.4, 0.6)] }],
  ['fork', { width: 0.7, strokes: [line(0.35, 0.9, 0.35, 0.45), line(0.12, 0.12, 0.35, 0.45, 0.58, 0.12), line(0.35, 0.45, 0.35, 0.1)] }],
  ['gate', { width: 0.8, strokes: [line(0.12, 0.2, 0.12, 0.85), line(0.68, 0.2, 0.68, 0.85), line(0.12, 0.35, 0.68, 0.7)] }],
  ['hook', { width: 0.6, strokes: [curve(0.3, 0.1, 0.3, 0.6, 0.42, 0.82, 0.56, 0.6)] }],
  ['ladder', { width: 0.7, strokes: [line(0.18, 0.1, 0.18, 0.9), line(0.52, 0.1, 0.52, 0.9), line(0.18, 0.35, 0.52, 0.35), line(0.18, 0.62, 0.52, 0.62)] }],
  ['scarecrow', { width: 0.7, strokes: [line(0.35, 0.1, 0.35, 0.9), line(0.1, 0.32, 0.6, 0.3)] }],
  ['worm', { width: 0.9, strokes: [curve(0.08, 0.5, 0.25, 0.32, 0.45, 0.5, 0.65, 0.68, 0.82, 0.5)] }],
];
