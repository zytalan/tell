/**
 * What the draughtsman puts into a layer: the signs that excavators have agreed on for earth, fire, water and walls. Marks keep
 * their size on the paper at every scale, follow the bend of their layer, and never leave it.
 */
import type { Soil } from '../../ruin/types.ts';
import { chance, dot, tick, type Sink } from './pen.ts';

/** One layer in one trench on the paper, y downwards. */
export interface Patch {
  x0: number;
  x1: number;
  top(x: number): number;
  bottom(x: number): number;
  /** Pixels to a metre, along and up. */
  sx: number;
  sy: number;
  /** Left end of the square, in pixels: walls keep their place from layer to layer. */
  origin: number;
  /** Two numbers that belong to the layer and to the square. */
  seed: number;
  place: number;
  /** Nothing was cut out here in later times, and no wall stands here. */
  free(x: number, y: number): boolean;
}

/** Pens by their breadth. `dots` has round ends; `black` is filled. */
export interface Pens {
  dots: Sink;
  fine: Sink;
  pen: Sink;
  firm: Sink;
  black: Sink;
}

export type Fabric = 'brick' | 'stone' | 'daub' | 'timber';

/** How dark the wash under the marks is. */
export const TONE: Record<Soil, number> = {
  topsoil: 0.075, 'brick earth': 0.05, 'house earth': 0.05, 'trodden earth': 0.032, rubbish: 0.065, 'burnt debris': 0.13, 'fallen walls': 0.045, rubble: 0.04, 'clean fill': 0.016, 'river silt': 0.022, 'sea sand': 0.012, 'blown sand': 0.012, 'slope wash': 0.055, 'volcanic ash': 0.09, 'virgin soil': 0,
};

const thickness = (p: Patch): number => {
  const m = (p.x0 + p.x1) / 2;
  return Math.max(p.bottom(m) - p.top(m), 0.4 * (p.bottom(p.x0 + 1) - p.top(p.x0 + 1)), 0.4 * (p.bottom(p.x1 - 1) - p.top(p.x1 - 1)));
};

/** Lines of marks one above the other, bent like the layer. Where it grows thin, every other line stops. */
function rows(p: Patch, gap: number, each: (row: number, y: (x: number) => number, open: (x: number) => boolean) => void): void {
  const n = Math.max(1, Math.round(thickness(p) / gap));
  for (let i = 0; i < n; i++) {
    const v = (i + 0.5) / n;
    each(
      i,
      (x) => {
        const t = p.top(x);
        return t + (p.bottom(x) - t) * v;
      },
      (x) => {
        const room = (p.bottom(x) - p.top(x)) / n;
        return room > gap * 0.62 || (i % 2 === 0 && room > gap * 0.31) || (i % 4 === 0 && room > gap * 0.12);
      },
    );
  }
}

function stipple(p: Patch, to: Sink, gap: number, step: number, salt: number, share = 1): void {
  rows(p, gap, (row, y, open) => {
    let k = 0;
    for (let x = p.x0 + step * chance(p.seed, row, salt); x < p.x1 - 0.6; x += step, k++) {
      if (chance(p.seed ^ (row << 12), k, salt + 1) > share) continue;
      const px = x + step * 0.8 * (chance(p.seed ^ (row << 12), k, salt + 2) - 0.5);
      const py = y(px) + gap * 0.62 * (chance(p.seed ^ (row << 12), k, salt + 3) - 0.5);
      if (px > p.x0 + 0.8 && px < p.x1 - 0.8 && open(px) && p.free(px, py)) dot(to, px, py);
    }
  });
}

/** Broken lines along the layer: trodden floors, silt. `long` and `pause` in pixels. */
function laminae(p: Patch, to: Sink, gap: number, long: [number, number], pause: [number, number], salt: number, waver = 0): void {
  rows(p, gap, (row, y, open) => {
    let x = p.x0 - long[1] * chance(p.seed, row, salt);
    let k = 0;
    while (x < p.x1) {
      const run = long[0] + (long[1] - long[0]) * chance(p.seed ^ (row << 11), k, salt + 1);
      const [a, b] = [Math.max(p.x0 + 0.5, x), Math.min(p.x1 - 0.5, x + run)];
      const lift = gap * 0.4 * (chance(p.seed ^ (row << 11), k, salt + 2) - 0.5);
      let down = false;
      for (let s = a; b - a > 1; s = Math.min(b, s + 7)) {
        const py = y(s) + lift + waver * Math.sin(s / 11 + row * 1.7 + p.seed);
        if (open(s) && p.free(s, py)) {
          if (down) to.lineTo(s, py);
          else to.moveTo(s, py);
          down = true;
        } else down = false;
        if (s >= b) break;
      }
      x += run + pause[0] + (pause[1] - pause[0]) * chance(p.seed ^ (row << 11), k, salt + 3);
      k++;
    }
  });
}

/** Small things strewn about, one to so many square pixels: calls back with place, a number of its own and room around it. */
function strewn(p: Patch, one: number, salt: number, size: number, each: (x: number, y: number, r: (k: number) => number) => void): void {
  const side = Math.sqrt(one);
  for (let i = 0, x = p.x0; x < p.x1; x += side, i++) {
    const mid = Math.min(p.x1, x + side / 2);
    const n = Math.max(0, Math.round((p.bottom(mid) - p.top(mid)) / side + chance(p.seed, i, salt) - 0.5));
    for (let j = 0; j < n; j++) {
      const r = (k: number): number => chance(p.seed ^ (i << 10), j, salt + 11 + k);
      const px = x + side * r(0);
      if (px < p.x0 + size || px > p.x1 - size) continue;
      const [t, b] = [p.top(px), p.bottom(px)];
      if (b - t < size * 1.7) continue;
      const py = t + size + (b - t - 2 * size) * ((j + r(1)) / n);
      if (p.free(px - size, py) && p.free(px + size, py)) each(px, py, r);
    }
  }
}

/** A brick, or what is left of it, lying as it fell. */
function brick(to: Sink, x: number, y: number, w: number, h: number, turn: number): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (a: number, b: number): [number, number] => [x + a * c - b * s, y + a * s + b * c];
  to.moveTo(...at(-w / 2, -h / 2));
  to.lineTo(...at(w / 2, -h / 2));
  to.lineTo(...at(w / 2, h / 2));
  to.lineTo(...at(-w / 2, h / 2));
  to.closePath();
}

/** A stone: a round thing with corners. */
function stone(to: Sink, x: number, y: number, w: number, h: number, r: (k: number) => number): void {
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const a = ((i % n) / n) * 2 * Math.PI + 0.5 * r(20);
    const far = 0.8 + 0.28 * r(21 + (i % n));
    const [px, py] = [x + (w / 2) * far * Math.cos(a), y + (h / 2) * far * Math.sin(a)];
    if (i === 0) to.moveTo(px, py);
    else to.lineTo(px, py);
  }
}

/** The earth of a layer. */
export function earth(p: Patch, soil: Soil, to: Pens): void {
  // Neighbours of the same earth would run into one grey: every layer has a hand of its own.
  const own = 0.86 + 0.34 * chance(p.seed, 5, 77);
  switch (soil) {
    case 'topsoil':
      strewn(p, 34, 1, 1.5, (x, y, r) => tick(to.fine, x, y - 1.5, x + 1.6 * (r(3) - 0.5), y + 1.6 + 2 * r(4)));
      stipple(p, to.dots, 4.4, 7, 2, 0.6);
      return;
    case 'trodden earth':
      laminae(p, to.fine, 3.5 * own, [7, 26], [3, 12], 10);
      return;
    case 'brick earth':
      courses(p, to, 4.7, 11, 0.42, 20);
      stipple(p, to.dots, 4.7, 7.5 * own, 24, 0.75);
      return;
    case 'house earth':
      stipple(p, to.dots, 3.7 * own, 5.6, 30);
      strewn(p, 300, 32, 2.2, (x, y, r) => stone(to.fine, x, y, 3.4 + 1.6 * r(5), 2.4 + r(6), r));
      return;
    case 'rubbish':
      strewn(p, 150, 40, 3, (x, y, r) => {
        // Sherds lie as they were thrown.
        const a = 0.5 + 0.9 * r(3);
        tick(to.pen, x - 2.6 * Math.cos(a), y - 2.6 * Math.sin(a), x + 2.6 * Math.cos(a), y + 2.6 * Math.sin(a));
      });
      stipple(p, to.dots, 4 * own, 6, 42, 0.8);
      strewn(p, 700, 46, 5, (x, y, r) => {
        to.fine.moveTo(x - 7, y + 3.4);
        to.fine.lineTo(x - 1, y + 0.8 + r(3));
        to.fine.lineTo(x + 7, y - 3.2);
      });
      return;
    case 'burnt debris':
      stipple(p, to.dots, 2.9 * own, 3.7, 50, 0.92);
      strewn(p, 210, 52, 4, (x, y, r) => brick(to.pen, x, y, 7.5, 3.6, (r(3) - 0.5) * 2.2));
      return;
    case 'fallen walls':
      strewn(p, 84, 60, 3.6, (x, y, r) => brick(to.pen, x, y, 8.4, 4, (r(3) - 0.5) * 1.5));
      stipple(p, to.dots, 5, 9, 62, 0.6);
      return;
    case 'rubble':
      strewn(p, 66, 70, 3, (x, y, r) => stone(to.pen, x, y, 5 + 5 * r(5), 4 + 3 * r(6), r));
      stipple(p, to.dots, 5.4, 9, 72, 0.6);
      return;
    case 'clean fill':
      stipple(p, to.dots, 6.4, 8.5, 80);
      return;
    case 'river silt':
      laminae(p, to.fine, 2.7, [50, 170], [1.5, 4], 90, 0.45);
      return;
    case 'sea sand':
      stipple(p, to.dots, 3.3, 4.6, 100, 0.9);
      strewn(p, 420, 102, 3, (x, y, r) => {
        const w = 2.2 + 1.4 * r(3);
        to.fine.moveTo(x - w, y);
        to.fine.lineTo(x - w * 0.7, y - w * 0.75);
        to.fine.lineTo(x, y - w);
        to.fine.lineTo(x + w * 0.7, y - w * 0.75);
        to.fine.lineTo(x + w, y);
      });
      return;
    case 'blown sand':
      dunes(p, to.dots);
      return;
    case 'slope wash':
      wash(p, to);
      return;
    case 'volcanic ash':
      rows(p, 3.6, (row, y, open) => {
        for (let x = p.x0 + 2 + (row % 2) * 1.8; x < p.x1 - 1; x += 3.6) if (open(x) && p.free(x, y(x))) tick(to.fine, x, y(x) - 1.1, x, y(x) + 1.1);
      });
      return;
    case 'virgin soil':
      ground(p, to.fine);
      return;
  }
}

/** Sun-dried brick that has gone back to earth: here a joint is left, there an edge. */
function courses(p: Patch, to: Pens, high: number, long: number, share: number, salt: number): void {
  rows(p, high, (row, y, open) => {
    const shift = (row % 2) * long * 0.5 + 2 * chance(p.seed, row, salt);
    for (let x = p.x0 - long + (shift % long), k = 0; x < p.x1; x += long, k++) {
      const r = (n: number): number => chance(p.seed ^ (row << 12), k, salt + n);
      const [a, b] = [Math.max(p.x0 + 0.5, x), Math.min(p.x1 - 0.5, x + long)];
      if (b - a < 2 || !open(a) || !open(b)) continue;
      const half = Math.min(high, (p.bottom(a) - p.top(a)) / Math.max(1, Math.round(thickness(p) / high))) / 2;
      if (r(1) < share && p.free(a, y(a) + half) && p.free(b, y(b) + half)) tick(to.fine, a, y(a) + half, b, y(b) + half);
      if (r(2) < share * 0.62 && a > p.x0 + 1 && p.free(a, y(a))) tick(to.fine, a, y(a) - half, a, y(a) + half);
    }
  });
}

/** Sand that the wind has laid: slanting beds, one set over the other. */
function dunes(p: Patch, to: Sink): void {
  const set = 15;
  strewnRows(p, 3.1, 4.3, (x, y, i, j) => {
    const depth = y - p.top(x);
    const k = Math.floor(depth / set);
    const lean = (k % 2 ? -1 : 1) * 0.42;
    const along = x * lean + depth;
    if (((along % 6.4) + 6.4) % 6.4 < 2.6 || chance(i, j, 111) < 0.16) dot(to, x, y);
  });
}

function strewnRows(p: Patch, gap: number, step: number, each: (x: number, y: number, i: number, j: number) => void): void {
  rows(p, gap, (row, y, open) => {
    for (let x = p.x0 + 1 + step * chance(p.seed, row, 7), j = 0; x < p.x1 - 1; x += step, j++) {
      const py = y(x) + gap * 0.5 * (chance(p.seed ^ row, j, 8) - 0.5);
      if (open(x) && p.free(x, py)) each(x, py, row, j);
    }
  });
}

/** What rain has carried down: strokes that lean with the slope, and small stones among them. */
function wash(p: Patch, to: Pens): void {
  strewn(p, 58, 120, 3, (x, y, r) => {
    const fall = Math.max(-0.7, Math.min(0.7, (p.top(Math.min(p.x1, x + 8)) - p.top(Math.max(p.x0, x - 8))) / 16));
    const lean = fall + 0.24 * (r(3) - 0.5);
    const w = 2 + 2.6 * r(4);
    tick(to.fine, x - w, y - w * lean, x + w, y + w * lean);
  });
  strewn(p, 330, 124, 2.6, (x, y, r) => stone(to.pen, x, y, 3.6 + 2 * r(5), 2.8 + r(6), r));
  stipple(p, to.dots, 5.6, 9, 126, 0.55);
}

/** Ground that nobody has touched: hatched, in groups of strokes. */
export function ground(p: Patch, to: Sink): void {
  const [step, long] = [6.2, 1];
  const deep = Math.max(...[p.x0, (p.x0 + p.x1) / 2, p.x1].map((x) => p.bottom(x) - p.top(x)));
  for (let x = p.x0 - deep * long; x < p.x1; x += step) {
    let down = false;
    for (let d = 0; d <= deep + 3; d += 3) {
      const px = x + d * long;
      if (px < p.x0 + 0.5 || px > p.x1 - 0.5) {
        down = false;
        continue;
      }
      const py = p.top(px) + deep - d;
      const inside = py > p.top(px) + 1.5 && py < p.bottom(px) - 1 && p.free(px, py);
      if (inside && down) to.lineTo(px, py);
      else if (inside) to.moveTo(px, py);
      down = inside;
    }
  }
}

/** Fire: what burned lies black on the floor under what fell on it. */
export function ashes(p: Patch, much: 'a little' | 'much', to: Sink, between: readonly (readonly [number, number])[]): void {
  for (const [a, b] of between) {
    let x = a + (much === 'much' ? 0 : (b - a) * 0.2 * chance(p.seed, Math.round(a), 130));
    for (let k = 0; x < b - 6; k++) {
      const r = (n: number): number => chance(p.seed ^ (Math.round(a) << 6), k, 131 + n);
      const long = Math.min(b - x, much === 'much' ? 46 + 90 * r(0) : 12 + 24 * r(0));
      lens(p, to, x + 1, x + long - 1, much === 'much' ? 0.17 + 0.17 * r(1) : 0.09 + 0.06 * r(1), much === 'much' ? 9 : 2.6, much === 'much' ? 0 : 0.1 + 0.5 * r(2), r);
      x += long + (much === 'much' ? 1 + 6 * r(3) * r(4) : 24 + 70 * r(3));
    }
  }
}

/** A black lens on the lower edge, or `lift` of the thickness above it. */
function lens(p: Patch, to: Sink, a: number, b: number, share: number, most: number, lift: number, r: (n: number) => number): void {
  if (b - a < 5) return;
  const n = Math.max(4, Math.round((b - a) / 5));
  const upper: [number, number][] = [];
  const lower: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a + (b - a) * t;
    const room = p.bottom(x) - p.top(x);
    const base = p.bottom(x) - room * lift - 0.4;
    const swell = Math.sin(Math.PI * t) ** 0.55;
    const high = Math.min(most, Math.max(1.5, room * share)) * swell * (0.72 + 0.5 * chance(p.seed ^ i, Math.round(a), 140));
    upper.push([x, Math.max(p.top(x) + 0.4, base - high)]);
    lower.push([x, base - (lift > 0 ? 0.25 * high * Math.sin(i + r(5)) : 0)]);
  }
  to.moveTo(...upper[0]!);
  for (const q of upper.slice(1)) to.lineTo(...q);
  for (const q of lower.reverse()) to.lineTo(...q);
  to.closePath();
}

/** Floors one above the other: two lines each, or one where there is no room for two. Those too close to be told apart are left out. */
export function floors(p: Patch, count: number, to: Pens, between: readonly (readonly [number, number])[]): void {
  if (count <= 0) return;
  const room = thickness(p) / count;
  const n = room >= 3 ? count : Math.max(1, Math.floor(thickness(p) / 3));
  for (let i = 0; i < n; i++) {
    // The lowest lies on the layer below, each of the others on the earth of the one before.
    const v = 1 - (i + 0.16) / n;
    for (const [a, b] of between) {
      if (b - a < 7) continue;
      const shift = (thickness(p) / n) * 0.22 * (chance(p.seed ^ i, Math.round(a), 150) - 0.5);
      for (const off of room >= 6.5 ? [0, -1.9] : [0]) {
        let down = false;
        for (let x = a + 0.8; ; x = Math.min(b - 0.8, x + 8)) {
          const t = p.top(x);
          const y = t + (p.bottom(x) - t) * v + shift + off;
          const ok = p.free(x, y) && y > t + 0.8 && (p.bottom(x) - t) / n > 1.6;
          if (ok && down) to.pen.lineTo(x, y);
          else if (ok) to.pen.moveTo(x, y);
          down = ok;
          if (x >= b - 0.8) break;
        }
      }
    }
  }
}

export interface Wall {
  a: number;
  b: number;
  /** Share of the layer to which it still stands, from below. */
  high: number;
}

/**
 * Where the section cuts walls. The plan of a house is not known to a metre, only what sort of building it was: so this is a sign
 * for "small rooms" or "a great building", set in the same places as long as the same sort of building stood on the square.
 */
export function wallsOf(p: Patch, shows: string | undefined, soil: Soil): Wall[] {
  const m = p.sx;
  const out: Wall[] = [];
  const r = (k: number, n: number): number => chance(p.place, k, 160 + n);
  const put = (at: number, wide: number, high = 1): void => {
    // A house that is built again stands on the stumps of the last one, not quite in its line.
    const shift = 0.22 * (chance(p.seed, Math.round(at * 10), 170) - 0.5);
    const [a, b] = [Math.max(p.x0, p.origin + (at + shift) * m), Math.min(p.x1, p.origin + (at + shift + wide) * m)];
    if (b - a > 1.5) out.push({ a, b, high });
  };
  const fallen = soil === 'burnt debris' || soil === 'fallen walls' || soil === 'rubble';
  const left = (k: number): number => (fallen ? 0.35 + 0.5 * chance(p.seed, k, 171) : 1);
  const row = (first: number, step: [number, number], wide: number, miss: number): void => {
    for (let at = first, k = 0; at < 20 - 0.3; k++) {
      if (chance(p.seed, k, 172) >= miss) put(at, wide, left(k));
      at += step[0] + (step[1] - step[0]) * r(k, 1);
    }
  };
  switch (shows) {
    case 'small rooms':
      row(0.8 + 2.4 * r(0, 0), [3.6, 6.2], 0.6, 0.16);
      break;
    case 'great walls':
      row(0.6 + 3 * r(0, 2), [6.4, 9.6], 1.9, 0);
      break;
    case 'thick wall':
      put(4 + 3 * r(0, 3), 9, left(0));
      break;
    case 'gap in the wall':
      put(0, 7.6, left(0));
      put(12.2, 7.8, left(1));
      break;
    case 'rows of bins':
      row(0.7 + r(0, 4), [1.9, 2.5], 0.32, 0.06);
      break;
    case 'workshop floors':
      row(2 + 4 * r(0, 5), [8, 12], 0.5, 0.1);
      break;
    case 'quay':
      put(11, 9);
      break;
  }
  return out;
}

/** A wall cut by the section, in what it was built of. */
export function masonry(p: Patch, w: Wall, fabric: Fabric, to: Pens): void {
  const foot = (x: number): number => p.bottom(x);
  const head = (x: number): number => p.bottom(x) - (p.bottom(x) - p.top(x)) * w.high;
  const high = Math.max(foot(w.a) - head(w.a), foot(w.b) - head(w.b));
  if (high < 1.2) return;
  const at = (x: number, t: number): number => foot(x) - (foot(x) - head(x)) * t;
  if (fabric === 'timber') {
    // A post, or what the earth has kept of it.
    const c = (w.a + w.b) / 2;
    const h = Math.min(3.2, Math.max(1.3, (w.b - w.a) * 0.3));
    for (const x of w.b - w.a > 22 ? [w.a + h, w.b - h] : [c]) {
      to.black.moveTo(x - h, at(x, 1));
      to.black.lineTo(x + h, at(x, 1));
      to.black.lineTo(x + h * 0.62, at(x, 0));
      to.black.lineTo(x - h * 0.5, at(x, 0));
      to.black.closePath();
    }
    return;
  }
  tick(to.firm, w.a, at(w.a, 0), w.a, at(w.a, 1));
  tick(to.firm, w.b, at(w.b, 0), w.b, at(w.b, 1));
  if (w.high < 1) tick(to.pen, w.a, at(w.a, 1), w.b, at(w.b, 1));
  if (fabric === 'daub') {
    for (let x = w.a + 2; x < w.b - 1; x += 3.4) for (let y = at(x, 1) + 1.5; y < at(x, 0) - 1; y += 3.4) dot(to.dots, x + 1.4 * (chance(Math.round(x), Math.round(y), 180) - 0.5), y);
    return;
  }
  const course = fabric === 'brick' ? 3.9 : 5.6;
  const long = fabric === 'brick' ? 8.2 : 9.5;
  const n = Math.max(1, Math.round(high / course));
  for (let i = 0; i < n; i++) {
    const [lo, hi] = [i / n, (i + 1) / n];
    if (i > 0) tick(to.fine, w.a, at(w.a, lo), w.b, at(w.b, lo));
    const shift = fabric === 'brick' ? (i % 2) * long * 0.5 : long * chance(p.place, i, 181);
    for (let x = w.a + shift + (shift === 0 ? long : 0); x < w.b - 1.2; x += fabric === 'brick' ? long : long * (0.7 + 0.7 * chance(Math.round(x), i, 182))) tick(to.fine, x, at(x, lo), x, at(x, hi));
  }
}
