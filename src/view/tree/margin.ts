/**
 * What is lettered at the edges of the river: on the left the families in sight, each beside its own streams, and where the
 * last language of a family ended, that the family ended there. A family that died out early is named like every other.
 */
import type { TreeModel } from '../../worker/queries/tree.ts';
import type { Laid } from './layout.ts';
import { LETTER, patchOf, touches, type Lettered, type Patch } from './names.ts';
import { half, X, Y, yearAt, type Eye } from './painter.ts';
import { lie, type Stream } from './stream.ts';

/** Pixels from one line of lettering in the margin to the next. */
const LINE = 15;

export interface Family {
  /** The first language, after which the family is called. */
  root: number;
  name: string;
  /** How many languages came of it, itself included. */
  size: number;
  /** The one of them that was spoken longest. */
  longest: number;
}

export function familiesOf(m: TreeModel): Family[] {
  const all = new Map<number, Family>();
  for (const l of m.lects) {
    const f = all.get(l.family) ?? { root: l.family, name: m.lects[l.family]!.name, size: 0, longest: l.id };
    f.size++;
    if (l.died > m.lects[f.longest]!.died) f.longest = l.id;
    all.set(l.family, f);
  }
  return [...all.values()];
}

/** Numbers that would like to lie at some places, in their order and no nearer to each other than `gap`. */
export function spread(at: readonly number[], gap: number, lo: number, hi: number): number[] {
  const blocks: { sum: number; n: number }[] = [];
  at.forEach((y, i) => {
    let now = { sum: y - i * gap, n: 1 };
    while (blocks.length > 0 && blocks.at(-1)!.sum / blocks.at(-1)!.n > now.sum / now.n) {
      const up = blocks.pop()!;
      now = { sum: up.sum + now.sum, n: up.n + now.n };
    }
    blocks.push(now);
  });
  const end = Math.max(lo, hi - (at.length - 1) * gap);
  const out: number[] = [];
  for (const b of blocks) for (let k = 0; k < b.n; k++) out.push(Math.max(lo, Math.min(end, b.sum / b.n)) + out.length * gap);
  return out;
}

export interface AtEdge {
  family: Family;
  /** Where its streams go through the edge, in pixels, and where its name stands. */
  from: number;
  to: number;
  y: number;
}

/** The families whose streams go through the left edge of the frame. No name stands lower than `floor`. */
export function atEdge(m: TreeModel, streams: readonly Stream[], families: readonly Family[], e: Eye, frame: Patch, floor: number): AtEdge[] {
  const year = Math.max(m.dawn, yearAt(e, frame.x0 + 1));
  const reach = new Map<number, [number, number]>();
  for (const s of streams) {
    if (s.x[0]! > year || s.x.at(-1)! < year) continue;
    const at = lie(s, year);
    const [y, h] = [Y(e, at.y), half(e, at.w)];
    if (y + h < frame.y0 || y - h > frame.y1) continue;
    const { family } = m.lects[s.id]!;
    const r = reach.get(family);
    reach.set(family, [Math.min(r?.[0] ?? Infinity, Math.max(frame.y0, y - h)), Math.max(r?.[1] ?? -Infinity, Math.min(frame.y1, y + h))]);
  }
  const found = families.flatMap((family) => (reach.has(family.root) ? [{ family, from: reach.get(family.root)![0], to: reach.get(family.root)![1] }] : []));
  found.sort((a, b) => a.from + a.to - b.from - b.to);
  const ys = spread(found.map((f) => (f.from + f.to) / 2), LINE, frame.y0 + 8, floor);
  return found.map((f, i) => ({ ...f, y: ys[i]! }));
}

/** Whether any stream runs through a line of letters. */
const flooded = (streams: readonly Stream[], e: Eye, line: readonly (readonly [number, number])[], frame: Patch): boolean =>
  line.some(([x, y]) => {
    if (x < frame.x0 || x > frame.x1) return false;
    const year = yearAt(e, x);
    return streams.some((s) => {
      if (s.x[0]! > year || s.x.at(-1)! < year) return false;
      const at = lie(s, year);
      return Math.abs(Y(e, at.y) - (y - LETTER * 0.34)) < LETTER * 0.42 + half(e, at.w);
    });
  });

/**
 * Behind the last stroke of every family that is no more, where there is paper enough: its name, and until when it was heard.
 * Where its bed was kept free the words follow the bed, else they stand as level with the stroke as the others allow.
 */
export function endings(m: TreeModel, laid: Laid, streams: readonly Stream[], families: readonly Family[], e: Eye, frame: Patch, edge: number, taken: Patch[], measure: (text: string, size: number) => number): Lettered[] {
  const out: Lettered[] = [];
  for (const family of families) {
    if (family.longest === m.last) continue;
    const s = streams[family.longest]!;
    const year = m.lects[family.longest]!.died;
    const [x0, y0] = [X(e, year) + 8, Y(e, lie(s, year).y)];
    if (x0 < frame.x0 || x0 > frame.x1 + 8 || y0 < frame.y0 || y0 > frame.y1) continue;
    const text = `${family.name} until ${year}`;
    const width = measure(text, LETTER);
    if (x0 + width > edge) continue;
    const wake = laid.wakes.get(family.longest);
    const bed = (x: number): number => {
      const k = Math.min(wake!.length - 1, Math.max(0, (yearAt(e, x) - s.x.at(-1)!) / laid.step));
      const i = Math.min(wake!.length - 2, Math.floor(k));
      return Y(e, wake![i]! + (wake![i + 1]! - wake![i]!) * (k - i));
    };
    for (const by of wake ? [0] : [0, -5, 5, -9, 9]) {
      const n = Math.ceil(width / 9);
      const line = Array.from({ length: n + 1 }, (_, i): [number, number] => {
        const x = x0 + (width * i) / n;
        return [x, (wake ? bed(x) : y0) + by + LETTER * 0.34];
      });
      const patch = patchOf(line, LETTER);
      if (taken.some((t) => touches(patch, t, 2)) || flooded(streams, e, line, frame)) continue;
      taken.push(patch);
      out.push({ key: `e${family.root}`, text, line, size: LETTER, inside: false });
      break;
    }
  }
  return out;
}
