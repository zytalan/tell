/**
 * The river in print: washes between two banks that become one hair where hardly anybody speaks any more, water lines where
 * a stream is broad, a thread of ink in it for as long as it was written. A stroke ends a language that fell silent, a dot
 * one whose people went over to another; words that came from another language run in as thin tributaries in the colour of
 * the lender.
 */
import type { TreeModel } from '../../worker/queries/tree.ts';
import { lie, piece, type Stream } from './stream.ts';

export type Rgb = readonly [number, number, number];

/** How years and units come to lie on the page. */
export interface Eye {
  /** Pixels to a year and to a unit, and where the year 0 and the unit 0 would lie. */
  kx: number;
  ky: number;
  ox: number;
  oy: number;
  /** The page. */
  w: number;
  h: number;
  /** How much closer than the whole. */
  zoom: number;
}

export interface Inks {
  paper: Rgb;
  ink: Rgb;
  soft: Rgb;
  accent: Rgb;
  /** The pigment of every language. */
  pigments: readonly Rgb[];
  night: boolean;
}

/** The least breadth of a line, in pixels, however far one comes near. */
export const HAIR = 0.9;
/** Half of the breadth, in pixels, under which a stream is drawn as one line. */
const THIN = 0.75;
/** Words that make a current one sees from afar; the closer one comes, the lesser ones show. */
const CURRENT = 230;
/** Pixels along the years that their way takes at least, or it would be a stroke across the river. */
const BEND = 26;
/** From here on the dots are drawn that lead from a language to the one its people took up. */
const CLOSE = 3;

export const X = (e: Eye, year: number): number => e.ox + e.kx * year;
export const Y = (e: Eye, unit: number): number => e.oy + e.ky * unit;
export const yearAt = (e: Eye, x: number): number => (x - e.ox) / e.kx;
export const half = (e: Eye, w: number): number => (w * e.ky + HAIR) / 2;

export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const css = (c: Rgb, a = 1): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])}${a < 1 ? ` / ${a}` : ''})`;

/** The wash of a stream, and the line of its banks. Both cover what lies under them, so that names can stand in the same wash. */
export const washOf = (inks: Inks, id: number): Rgb => mix(inks.paper, inks.pigments[id]!, inks.night ? 0.42 : 0.4);
export const bankOf = (inks: Inks, id: number): Rgb => mix(inks.pigments[id]!, inks.ink, inks.night ? 0.12 : 0.3);

type Side = -1 | 0 | 1;

/** Runs along a bank, or for 0 along the middle, from one point to another; backwards if `from` is the greater one. */
function run(c: CanvasRenderingContext2D, s: Stream, e: Eye, side: Side, from: number, to: number, inset = 0): void {
  const at = (i: number): number => Y(e, s.y[i]!) + side * (half(e, s.w[i]!) - Math.min(inset, half(e, s.w[i]!) * 0.5));
  const slope = (i: number): number => s.dy[i]! * e.ky + (side * s.dw[i]! * e.ky) / 2;
  const step = to > from ? 1 : -1;
  for (let i = from; i !== to; i += step) {
    const j = i + step;
    const third = ((s.x[j]! - s.x[i]!) * e.kx) / 3;
    c.bezierCurveTo(X(e, s.x[i]!) + third, at(i) + (slope(i) / e.kx) * third, X(e, s.x[j]!) - third, at(j) - (slope(j) / e.kx) * third, X(e, s.x[j]!), at(j));
  }
}

/** The points of a stream that are needed for what is in sight. */
function seen(s: Stream, e: Eye): [number, number] | undefined {
  const [a, b] = [yearAt(e, -20), yearAt(e, e.w + 20)];
  const n = s.x.length;
  if (s.x[n - 1]! < a || s.x[0]! > b) return undefined;
  return [piece(s, a), Math.min(n - 1, piece(s, b) + 1)];
}

/** Both banks between two points: as the edge of a surface, or as two lines that are open at the ends. */
function banks(c: CanvasRenderingContext2D, s: Stream, e: Eye, a: number, b: number, open: boolean): void {
  c.beginPath();
  c.moveTo(X(e, s.x[a]!), Y(e, s.y[a]!) - half(e, s.w[a]!));
  run(c, s, e, -1, a, b);
  c[open ? 'moveTo' : 'lineTo'](X(e, s.x[b]!), Y(e, s.y[b]!) + half(e, s.w[b]!));
  run(c, s, e, 1, b, a);
}

/** The middle of a stream between two years as a line of short pieces, moved aside by some pixels. */
export function trace(s: Stream, e: Eye, from: number, to: number, aside = 0, step = 3): [number, number][] {
  const out: [number, number][] = [];
  const [a, b] = [Math.max(from, yearAt(e, -20)), Math.min(to, yearAt(e, e.w + 20))];
  if (b < a) return out;
  const n = Math.max(1, Math.ceil(((b - a) * e.kx) / step));
  for (let i = 0; i <= n; i++) {
    const year = a + ((b - a) * i) / n;
    out.push([X(e, year), Y(e, lie(s, year).y) + aside]);
  }
  return out;
}

function draw(c: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

export class RiverPainter {
  private readonly m: TreeModel;
  private readonly streams: readonly Stream[];
  /** By language: whether its people went on in another one. */
  private readonly next = new Map<number, number>();

  constructor(m: TreeModel, streams: readonly Stream[]) {
    this.m = m;
    this.streams = streams;
    for (const l of m.lects) if (l.instead !== undefined) this.next.set(l.instead, l.id);
  }

  /** Everything, or only the languages of a set, with all that goes to and fro between them and the others. */
  draw(c: CanvasRenderingContext2D, e: Eye, inks: Inks, only?: ReadonlySet<number>): void {
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    if (e.zoom >= CLOSE && !only) this.crossings(c, e, inks);
    for (const s of this.streams) if (!only || only.has(s.id)) this.stream(c, s, e, inks);
    if (!only) this.currents(c, e, inks);
    for (const s of this.streams) if (!only || only.has(s.id)) this.ink(c, s, e, inks);
    for (const s of this.streams) if (!only || only.has(s.id)) this.end(c, s, e, inks);
  }

  private stream(c: CanvasRenderingContext2D, s: Stream, e: Eye, inks: Inks): void {
    const range = seen(s, e);
    if (!range) return;
    const [a, b] = range;
    const bank = bankOf(inks, s.id);
    if (a === b) return;
    // Where hardly anybody spoke it the banks meet and are one line.
    const thin = (i: number): boolean => half(e, s.w[i]!) < THIN && half(e, s.w[i + 1]!) < THIN;
    for (let i = a, k = a; i < b; i = k) {
      const hair = thin(i);
      while (k < b && thin(k) === hair) k++;
      c.strokeStyle = css(bank);
      c.lineWidth = hair ? HAIR : 0.65;
      if (hair) {
        c.beginPath();
        c.moveTo(X(e, s.x[i]!), Y(e, s.y[i]!));
        run(c, s, e, 0, i, k);
      } else {
        banks(c, s, e, i, k, false);
        c.fillStyle = css(washOf(inks, s.id));
        c.fill();
        banks(c, s, e, i, k, true);
      }
      c.stroke();
    }

    // Water lines, as along a coast: they draw together where the stream grows narrow.
    for (const [deep, least, alpha] of [[2.6, 5, 0.42], [6.2, 11, 0.24]] as const) {
      c.strokeStyle = css(bank, alpha);
      c.lineWidth = 0.6;
      let i = a;
      while (i < b) {
        if (half(e, s.w[i]!) < least && half(e, s.w[i + 1]!) < least) {
          i++;
          continue;
        }
        let k = i;
        while (k < b && (half(e, s.w[k]!) >= least || half(e, s.w[k + 1]!) >= least)) k++;
        for (const side of [-1, 1] as const) {
          const h = half(e, s.w[i]!);
          c.beginPath();
          c.moveTo(X(e, s.x[i]!), Y(e, s.y[i]!) + side * (h - Math.min(deep, h * 0.5)));
          run(c, s, e, side, i, k, deep);
          c.stroke();
        }
        i = k;
      }
    }

    if (s.id === this.m.last) {
      // The one that is left: a hair of ink from the end of the counting to the present.
      c.strokeStyle = css(inks.ink);
      c.lineWidth = 1.1;
      draw(c, trace(s, e, this.m.counted, this.m.present));
    }
  }

  /** Where nobody spoke it any more: a stroke, or a dot where its people went on in another language. The last one ends in its speaker. */
  private end(c: CanvasRenderingContext2D, s: Stream, e: Eye, inks: Inks): void {
    const n = s.x.length - 1;
    const [x, y] = [X(e, s.x[n]!), Y(e, s.y[n]!)];
    if (x < -5 || x > e.w + 5) return;
    const last = s.id === this.m.last;
    const near = Math.min(1.5, e.zoom ** 0.2);
    c.strokeStyle = c.fillStyle = css(last ? inks.ink : bankOf(inks, s.id));
    c.beginPath();
    if (last || this.next.has(s.id)) {
      c.arc(x, y, last ? 2.4 : 1.25 * near, 0, 2 * Math.PI);
      c.fill();
    } else {
      c.lineWidth = 0.9;
      c.moveTo(x, y - 3 * near);
      c.lineTo(x, y + 3 * near);
      c.stroke();
    }
  }

  /** The years in which it was written, a thread for every way of writing. */
  private ink(c: CanvasRenderingContext2D, s: Stream, e: Eye, inks: Inks): void {
    const { written } = this.m.lects[s.id]!;
    if (written.length === 0) return;
    c.strokeStyle = css(inks.ink);
    c.lineWidth = Math.min(1.7, 0.72 + e.ky * 0.14);
    c.lineCap = 'round';
    // Threads of the same time lie beside each other.
    const lanes: number[] = [];
    for (const [from, to] of written) {
      let lane = lanes.findIndex((until) => until < from);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = to;
      const aside = lane === 0 ? 0 : (lane % 2 ? 1 : -1) * Math.ceil(lane / 2) * 2.6;
      draw(c, trace(s, e, from, Math.max(to, from + 4), aside));
    }
    c.lineCap = 'butt';
  }

  /** The dots from the end of a language to the one that its people took up. */
  crossings(c: CanvasRenderingContext2D, e: Eye, inks: Inks, of?: number): void {
    c.strokeStyle = css(inks.soft, of === undefined ? 0.6 : 0.95);
    c.lineWidth = 0.9;
    c.setLineDash([1, 3]);
    for (const l of this.m.lects) {
      if (l.instead === undefined || (of !== undefined && l.id !== of && l.instead !== of)) continue;
      const [a, b] = [this.streams[l.instead]!, this.streams[l.id]!];
      const x = X(e, l.born);
      if (x < -10 || x > e.w + 10) continue;
      c.beginPath();
      c.moveTo(x, Y(e, a.y.at(-1)!));
      c.lineTo(x, Y(e, lie(b, l.born).y));
      c.stroke();
    }
    c.setLineDash([]);
  }

  /**
   * Words on their way, from the bank of one stream to the bank of another: it leaves the lender when a quarter of them had
   * gone over, runs in with the borrower when three quarters had come, and swells on the way.
   */
  currents(c: CanvasRenderingContext2D, e: Eye, inks: Inks, of?: number): void {
    const least = CURRENT / e.zoom ** 0.6;
    for (const x of this.m.loans) {
      if (of === undefined ? x.words < least : x.from !== of && x.to !== of) continue;
      const [a, b] = [this.streams[x.from]!, this.streams[x.to]!];
      const slack = Math.max(0, BEND - (x.until - x.since) * e.kx) / 2;
      const [x0, x1] = [X(e, x.since) - slack, X(e, x.until) + slack];
      if (x1 < 0 || x0 > e.w) continue;
      const [p, q] = [lie(a, yearAt(e, x0)), lie(b, yearAt(e, x1))];
      const down = Math.sign(q.y - p.y) || 1;
      const [y0, y1] = [Y(e, p.y) + down * half(e, p.w), Y(e, q.y) - down * half(e, q.w)];
      const colour = mix(inks.pigments[x.from]!, inks.ink, 0.45);
      const run = c.createLinearGradient(x0, 0, x1, 0);
      run.addColorStop(0, css(colour, of === undefined ? 0.2 : 0.5));
      run.addColorStop(1, css(colour, 0.95));
      c.fillStyle = run;
      const wide = Math.min(3.4, 0.7 + x.words / 260);
      const third = (x1 - x0) * 0.42;
      c.beginPath();
      c.moveTo(x0, y0 - 0.2);
      c.bezierCurveTo(x0 + third, y0 - 0.2, x1 - third, y1 - wide / 2, x1, y1 - wide / 2);
      c.lineTo(x1, y1 + wide / 2);
      c.bezierCurveTo(x1 - third, y1 + wide / 2, x0 + third, y0 + 0.2, x0, y0 + 0.2);
      c.fill();
    }
  }
}
