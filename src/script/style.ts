/**
 * The habits of a writing tradition: what makes a hundred signs look like one script. A style is drawn once for a
 * tradition, kept for all its life and handed on, slightly altered, to those who borrow the script.
 */
import { clamp, DEG, type Rng } from '../kernel/index.ts';
import type { Tool } from './types.ts';

export interface Style {
  /** How far the top of an upright leans to the right, per unit of height. */
  slant: number;
  /** 0 = nothing but angles, 1 = whatever can bend does. The tool has the last word. */
  round: number;
  /** Width of an ordinary sign for a height of 1. */
  width: number;
  /** 0..1: how much the two halves of a sign are made alike. */
  symmetry: number;
  /** 0..1: how far uprights are drawn out to the full height. */
  stems: number;
  /** 0..1: how readily closed shapes come open. */
  open: number;
  /** Height at which crossbars like to sit, measured from the top. */
  waist: number;
  /** Angle of slanting strokes against the level, in radians. */
  oblique: number;
  /** Where a level stroke is not possible: does it fall (1) or rise (-1) to the right? */
  fall: 1 | -1;
  /** Whether round things turn into boxes or into lozenges. */
  boxes: boolean;
  /** The quarter turn that a whole script may make once: 1 clockwise, -1 counterclockwise, 0 never. */
  turn: -1 | 0 | 1;
  /** Years after which it happens. */
  turnAfter: number;
  /** How the last movement of the hand swings out below, -1 to the left .. 1 to the right. */
  tail: number;
  /** 0..1: how gladly the hand runs strokes together where the tool allows it. */
  cursive: number;
  /** 0..1: small strokes set at the head of uprights in late, formal writing. */
  flags: number;
  /** Speed of wear, 1 = ordinary. */
  pace: number;
}

/** The middle of the road for a tool: used where no tradition is known. */
export function plainStyle(tool: Tool): Style {
  const s: Style = {
    slant: 0, round: 0.5, width: 0.72, symmetry: 0.6, stems: 0.5, open: 0.3, waist: 0.5, oblique: 50 * DEG, fall: 1, boxes: false,
    turn: 0, turnAfter: 400, tail: 0, cursive: 0.3, flags: 0, pace: 1,
  };
  if (tool === 'reed-clay') return { ...s, round: 0, width: 0.95, oblique: 45 * DEG, boxes: true };
  if (tool === 'chisel') return { ...s, round: 0.15 };
  if (tool === 'knife-wood') return { ...s, round: 0, width: 0.55, oblique: 42 * DEG, stems: 0.9 };
  if (tool === 'brush') return { ...s, round: 0.2, width: 0.92, boxes: true };
  if (tool === 'pen') return { ...s, slant: 0.08, round: 0.7, cursive: 0.6 };
  if (tool === 'leaf-stylus') return { ...s, round: 1, width: 0.95, cursive: 0.8 };
  return s;
}

/** The style of a new tradition that writes with `tool`. */
export function styleFor(tool: Tool, rng: Rng): Style {
  const s = plainStyle(tool);
  const leaning = rng.chance(tool === 'chisel' || tool === 'pen' ? 0.55 : 0.2);
  s.slant = leaning ? rng.range(0.1, 0.24) * (rng.chance(0.75) ? 1 : -1) : rng.gauss(0, 0.02);
  if (tool === 'reed-clay' || tool === 'knife-wood') s.slant = 0;
  if (tool === 'brush') s.slant *= 0.3;
  if (tool === 'chisel') s.round = rng.chance(0.35) ? rng.range(0.6, 1) : rng.range(0, 0.25);
  else if (s.round > 0) s.round = clamp(s.round + rng.gauss(0, 0.15), 0.05, 1);
  s.width = clamp(s.width * (1 + rng.gauss(0, 0.13)), 0.45, 1.15);
  s.symmetry = rng.range(0.15, 1);
  s.stems = clamp(s.stems + rng.gauss(0, 0.25), 0, 1);
  s.open = rng.range(0, 0.8);
  s.waist = rng.range(0.4, 0.6);
  s.oblique = clamp(s.oblique + rng.gauss(0, 6 * DEG), 34 * DEG, 64 * DEG);
  s.fall = rng.chance(0.6) ? 1 : -1;
  if (tool !== 'brush') s.boxes = rng.chance(tool === 'reed-clay' ? 0.8 : 0.4);
  s.turn = rng.chance(tool === 'reed-clay' ? 0.7 : 0.25) ? (rng.chance(0.75) ? -1 : 1) : 0;
  s.turnAfter = rng.between(250, 800);
  // A tablet or a sheet can be held another way; on a stick the grain decides what is upright.
  if (tool === 'knife-wood') s.turn = 0;
  s.tail = rng.chance(0.7) ? rng.range(0.4, 1) * (rng.chance(0.5) ? 1 : -1) : 0;
  s.cursive = clamp(s.cursive + rng.gauss(0, 0.2), 0, 1);
  s.flags = rng.chance(0.4) ? rng.range(0.4, 1) : 0;
  s.pace = clamp(1 + rng.gauss(0, 0.2), 0.6, 1.5);
  return s;
}

/**
 * The style of people who take a script over from others: mostly what they saw, with some habits of their own. The great
 * turn is behind them.
 */
export function inherit(parent: Style, tool: Tool, rng: Rng): Style {
  const own = styleFor(tool, rng.fork('own'));
  const s = { ...parent };
  for (const key of ['slant', 'round', 'width', 'symmetry', 'stems', 'open', 'waist', 'oblique', 'tail', 'cursive', 'flags', 'pace'] as const) {
    // Now and then a habit is dropped altogether, as the Greeks stood the leaning Phoenician letters upright.
    const k = rng.chance(0.25) ? 1 : rng.range(0, 0.35);
    s[key] = parent[key] + (own[key] - parent[key]) * k;
  }
  const plain = plainStyle(tool);
  if (tool === 'knife-wood' || tool === 'reed-clay') Object.assign(s, { slant: 0, round: 0, oblique: own.oblique, boxes: own.boxes });
  if (tool === 'leaf-stylus') s.round = Math.max(s.round, plain.round);
  if (tool === 'brush') s.boxes = true;
  s.turn = 0;
  return s;
}
