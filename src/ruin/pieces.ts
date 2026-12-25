/**
 * How things break. A break runs from edge to edge of what is still whole, so cuts are made one after the other through the
 * largest piece left. Two pieces that were one share the very same points along their common edge: that, and the roughness
 * that `src/view/tablet/breaks.ts` lays over it by place, is what makes joins exact.
 */
import { clamp, dcos, dsin, TAU, type Rng } from '../kernel/index.ts';
import type { Support } from '../text/types.ts';

export type Outline = number[];

export const WHOLE: Outline = [0, 0, 1, 0, 1, 1, 0, 1];

/** Width over height of the usual object of a kind, to cut across the longer side. */
const ASPECT: Record<Support, number> = {
  tablet: 0.72, cylinder: 2.2, potsherd: 1.24, vessel: 0.85, stela: 0.61, wall: 1.8, rock: 1.45, statue: 0.8, seal: 1.24, bronze: 1.5, lead: 1.56, bone: 1.7, wood: 3.5, papyrus: 1.5, skin: 1.4, leaf: 7, coin: 1, ring: 1.4,
};

/** The part of the face that writing takes up: left, top, right, bottom. What broke off beside it says nothing. */
export const FIELD: Record<Support, readonly [number, number, number, number]> = {
  tablet: [0.07, 0.05, 0.95, 0.95], cylinder: [0.05, 0.12, 0.95, 0.88], potsherd: [0.17, 0.17, 0.83, 0.83], vessel: [0.22, 0.38, 0.78, 0.62], stela: [0.08, 0.16, 0.92, 0.9], wall: [0.07, 0.12, 0.93, 0.88], rock: [0.17, 0.17, 0.83, 0.83], statue: [0.24, 0.14, 0.76, 0.86],
  seal: [0.15, 0.14, 0.86, 0.86], bronze: [0.09, 0.12, 0.91, 0.88], lead: [0.07, 0.09, 0.93, 0.9], bone: [0.28, 0.24, 0.88, 0.76], wood: [0.06, 0.16, 0.94, 0.86], papyrus: [0.08, 0.1, 0.92, 0.9], skin: [0.1, 0.11, 0.9, 0.89], leaf: [0.035, 0.14, 0.965, 0.9], coin: [0.14, 0.14, 0.86, 0.86],
  ring: [0.14, 0.14, 0.86, 0.86],
};

export function areaOf(p: Outline): number {
  let a = 0;
  const n = p.length >> 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += p[i * 2]! * p[j * 2 + 1]! - p[j * 2]! * p[i * 2 + 1]!;
  }
  return Math.abs(a) / 2;
}

/** The sherd somebody picked up to write on, or the face of a rock: nine corners, no two alike, bulging outwards everywhere. */
function shard(rng: Rng): Outline {
  const pts: [number, number][] = [];
  const turn = rng.float();
  for (let k = 0; k < 9; k++) {
    const a = ((k + turn + rng.range(-0.28, 0.28)) / 9) * TAU;
    const c = dcos(a);
    const s = dsin(a);
    const m = Math.max(Math.abs(c), Math.abs(s));
    const r = (0.5 / (0.35 * m + 0.65)) * (1 - rng.float() * 0.26);
    pts.push([clamp(0.5 + c * r, 0.015, 0.985), clamp(0.5 + s * r, 0.015, 0.985)]);
  }
  return hull(pts).flat();
}

function hull(pts: [number, number][]): [number, number][] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    for (const q of list) {
      while (out.length > 1) {
        const a = out[out.length - 2]!;
        const b = out[out.length - 1]!;
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-9) break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.slice().reverse())];
}

export const bodyOutline = (support: Support, rng: Rng): Outline => (support === 'potsherd' || support === 'rock' ? shard(rng.fork('body')) : WHOLE.slice());

/** Break a face into `parts` pieces. */
export function breakUp(base: Outline, parts: number, support: Support, rng: Rng): Outline[] {
  const k = ASPECT[support];
  const list: Outline[] = [base.slice()];
  for (let turn = 0; list.length < parts && turn < 60; turn++) {
    const r = rng.fork('cut', turn);
    let at = 0;
    let most = -1;
    list.forEach((p, i) => {
      const a = areaOf(p) * r.fork(i).range(0.55, 1.45);
      if (a > most) [at, most] = [i, a];
    });
    const halves = split(list[at]!, k, r.fork('line'));
    if (halves) list.splice(at, 1, ...halves);
  }
  corners(list);
  return bend(list, rng.fork('bend'));
}

/** Cut a piece in two, more or less across its longer side. */
function split(p: Outline, aspect: number, rng: Rng): [Outline, Outline] | undefined {
  const n = p.length >> 1;
  let cx = 0;
  let cy = 0;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let i = 0; i < n; i++) {
    cx += (p[i * 2]! * aspect) / n;
    cy += p[i * 2 + 1]! / n;
  }
  for (let i = 0; i < n; i++) {
    const dx = p[i * 2]! * aspect - cx;
    const dy = p[i * 2 + 1]! - cy;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  // Longest direction: the larger eigenvector of the spread.
  const half = (xx - yy) / 2;
  const root = Math.sqrt(half * half + xy * xy);
  let ux = half + root;
  let uy = xy;
  if (Math.abs(ux) + Math.abs(uy) < 1e-9) [ux, uy] = xx >= yy ? [1, 0] : [0, 1];
  const l = Math.sqrt(ux * ux + uy * uy);
  const turn = rng.gauss(0, 0.33);
  const c = dcos(turn);
  const s = dsin(turn);
  const nx = (ux * c - uy * s) / l;
  const ny = (ux * s + uy * c) / l;
  const spread = Math.sqrt((half + root + (xx + yy) / 2) / n);
  const off = nx * cx + ny * cy + rng.range(-0.35, 0.35) * spread;
  const side = (i: number): number => nx * p[i * 2]! * aspect + ny * p[i * 2 + 1]! - off;
  const a: Outline = [];
  const b: Outline = [];
  let crossings = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const di = side(i);
    const dj = side(j);
    (di >= 0 ? a : b).push(p[i * 2]!, p[i * 2 + 1]!);
    if (di >= 0 === dj >= 0) continue;
    const t = clamp(di / (di - dj), 0.02, 0.98);
    const x = p[i * 2]! + (p[j * 2]! - p[i * 2]!) * t;
    const y = p[i * 2 + 1]! + (p[j * 2 + 1]! - p[i * 2 + 1]!) * t;
    a.push(x, y);
    b.push(x, y);
    crossings++;
  }
  return crossings === 2 && a.length >= 6 && b.length >= 6 ? [a, b] : undefined;
}

/** Where a break ends on an older break, the piece on the other side has a corner there too, though nothing shows it. */
function corners(list: Outline[]): void {
  const all: [number, number][] = [];
  for (const p of list) for (let i = 0; i < p.length; i += 2) all.push([p[i]!, p[i + 1]!]);
  list.forEach((p, k) => {
    const out: Outline = [];
    const n = p.length >> 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = p[i * 2]!;
      const ay = p[i * 2 + 1]!;
      const dx = p[j * 2]! - ax;
      const dy = p[j * 2 + 1]! - ay;
      const l2 = dx * dx + dy * dy;
      out.push(ax, ay);
      const on = all
        .map(([x, y]) => ({ x, y, t: ((x - ax) * dx + (y - ay) * dy) / l2, d: Math.abs((x - ax) * dy - (y - ay) * dx) / Math.sqrt(l2) }))
        .filter((q) => q.d < 1e-9 && q.t > 1e-7 && q.t < 1 - 1e-7)
        .sort((q, r) => q.t - r.t);
      let last = -1;
      for (const q of on) {
        if (q.t - last < 1e-7) continue;
        out.push(q.x, q.y);
        last = q.t;
      }
    }
    list[k] = out;
  });
}

/** Breaks are never quite straight: every common edge gets a knee or two, the same for both sides. */
function bend(list: Outline[], rng: Rng): Outline[] {
  const key = (ax: number, ay: number, bx: number, by: number): string => {
    const [p, q] = ax < bx || (ax === bx && ay < by) ? [[ax, ay], [bx, by]] : [[bx, by], [ax, ay]];
    return [...p, ...q].map((v) => Math.round(v * 1e8)).join();
  };
  const shared = new Map<string, number>();
  const edges = (p: Outline, visit: (ax: number, ay: number, bx: number, by: number) => void): void => {
    for (let i = 0; i < p.length; i += 2) visit(p[i]!, p[i + 1]!, p[(i + 2) % p.length]!, p[(i + 3) % p.length]!);
  };
  for (const p of list) edges(p, (...e) => shared.set(key(...e), (shared.get(key(...e)) ?? 0) + 1));
  return list.map((p) => {
    const out: Outline = [];
    edges(p, (ax, ay, bx, by) => {
      out.push(ax, ay);
      const k = key(ax, ay, bx, by);
      if (shared.get(k) !== 2) return;
      const forward = ax < bx || (ax === bx && ay < by);
      const [x0, y0, x1, y1] = forward ? [ax, ay, bx, by] : [bx, by, ax, ay];
      const l = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
      if (l < 0.12) return;
      const r = rng.fork(k);
      const knees = l > 0.45 ? 2 : 1;
      const pts: [number, number][] = [];
      for (let i = 1; i <= knees; i++) {
        const t = i / (knees + 1) + r.range(-0.1, 0.1);
        const off = r.range(-0.075, 0.075);
        pts.push([clamp(x0 + (x1 - x0) * t - (y1 - y0) * off, 0.001, 0.999), clamp(y0 + (y1 - y0) * t + (x1 - x0) * off, 0.001, 0.999)]);
      }
      for (const q of forward ? pts : pts.reverse()) out.push(q[0], q[1]);
    });
    return out;
  });
}

export function within(p: Outline, x: number, y: number): boolean {
  let inside = false;
  const n = p.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = p[i * 2 + 1]!;
    const yj = p[j * 2 + 1]!;
    if (yi > y !== yj > y && x < ((p[j * 2]! - p[i * 2]!) * (y - yi)) / (yj - yi) + p[i * 2]!) inside = !inside;
  }
  return inside;
}

/** Share of the written part of the face that lies on a piece. */
export function written(p: Outline, support: Support): number {
  const [x0, y0, x1, y1] = FIELD[support];
  let on = 0;
  for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) if (within(p, x0 + ((x1 - x0) * (i + 0.5)) / 9, y0 + ((y1 - y0) * (j + 0.5)) / 9)) on++;
  return on / 81;
}

/** Into how many pieces a thing goes when a roof comes down on it, and when it is only thrown away. */
export function partsOf(support: Support, hard: boolean, rng: Rng): number {
  const r = rng.float();
  switch (support) {
    case 'tablet':
      if (hard) return r < 0.24 ? 1 : r < 0.6 ? rng.between(2, 3) : r < 0.88 ? rng.between(4, 7) : rng.between(8, 12);
      return r < 0.42 ? 1 : r < 0.85 ? rng.between(2, 3) : rng.between(4, 6);
    case 'cylinder':
      return r < 0.35 ? 1 : rng.between(2, 7);
    case 'vessel':
      return rng.between(3, 8);
    case 'potsherd':
      return r < 0.82 ? 1 : 2;
    case 'stela':
      return hard ? rng.between(2, 6) : r < 0.45 ? 1 : rng.between(2, 4);
    case 'statue':
      return r < 0.25 ? 1 : rng.between(2, 5);
    case 'wall':
      return r < 0.4 ? 1 : rng.between(2, 4);
    case 'rock':
      return r < 0.7 ? 1 : rng.between(2, 3);
    case 'bronze':
      return r < 0.5 ? 1 : rng.between(2, 4);
    case 'lead':
    case 'bone':
      return r < 0.6 ? 1 : rng.between(2, 3);
    case 'wood':
      return r < 0.4 ? 1 : rng.between(2, 4);
    case 'papyrus':
    case 'skin':
      return rng.between(3, 11);
    case 'leaf':
      return rng.between(2, 6);
    default:
      return 1;
  }
}
