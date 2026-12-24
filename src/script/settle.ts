/**
 * Putting strokes in order: ends that nearly meet are made to meet, uprights stand up, bars lie level, parallels keep
 * their distance, halves match. A script looks like one because every scribe does this to every sign without thinking.
 *
 * All wishes are heard at once: nodes are moved a little towards each of them in turn, some dozens of times, until they
 * hardly move any more. Wishes that contradict each other end in a compromise, not in a broken sign.
 */
import { datan2, dcos, dsin, HALF_PI, lerp, PI } from '../kernel/index.ts';
import { backwards, chord, cloneLimbs, extent, limbLength, pieces, pointOn, to, type Limb } from './skeleton.ts';

export const TOP = 0.05;
export const BASE = 0.95;

// ---------------------------------------------------------------------------------------------------------------
// What touches what
// ---------------------------------------------------------------------------------------------------------------

/** A node of one limb that lies on, or nearly on, another. */
export interface Touch {
  limb: number;
  node: number;
  on: number;
  piece: number;
  /** Place along the piece, exactly 0 or 1 when it is a node that is touched. */
  t: number;
  gap: number;
}

/** Place along the piece that the last call of `nearestOn` found. Millions of calls: no arrays, no closures. */
let place = 0;

/** Distance from a point to a piece; on arcs the nearest place is looked for in steps. */
function nearestOn(l: Limb, k: number, x: number, y: number): number {
  const a = k * 2, b = to(l, k);
  const ax = l.n[a]!, ay = l.n[a + 1]!;
  const dx = l.n[b]! - ax, dy = l.n[b + 1]! - ay;
  const px = x - ax, py = y - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 1e-9 ? (px * dx + py * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const bow = 4 * l.b[k]!;
  let h = bow * t * (1 - t);
  let ex = dx * t - dy * h - px, ey = dy * t + dx * h - py;
  let d = ex * ex + ey * ey;
  if (bow > 0.16 || bow < -0.16)
    for (let step = 0.25; step > 0.01; step /= 2)
      for (let side = -1; side <= 1; side += 2) {
        const u = t + side * step;
        if (u < 0 || u > 1) continue;
        h = bow * u * (1 - u);
        ex = dx * u - dy * h - px;
        ey = dy * u + dx * h - py;
        const e = ex * ex + ey * ey;
        if (e < d) {
          d = e;
          t = u;
        }
      }
  place = t;
  return Math.sqrt(d);
}

/** Whether piece k of `u` comes within `reach` of piece q of `v`. Straight pieces are compared exactly, arcs point by point. */
function close(u: Limb, k: number, v: Limb, q: number, reach: number): boolean {
  const a = k * 2, b = to(u, k), c = q * 2, d = to(v, q);
  const ax = u.n[a]!, ay = u.n[a + 1]!, cx = v.n[c]!, cy = v.n[c + 1]!;
  const ux = u.n[b]! - ax, uy = u.n[b + 1]! - ay, vx = v.n[d]! - cx, vy = v.n[d + 1]! - cy;
  if (nearestOn(v, q, ax, ay) < reach || nearestOn(v, q, ax + ux, ay + uy) < reach) return true;
  if (nearestOn(u, k, cx, cy) < reach || nearestOn(u, k, cx + vx, cy + vy) < reach) return true;
  if (u.b[k] === 0 && v.b[q] === 0) {
    // No end is near the other line: they can only cross.
    const det = ux * vy - uy * vx;
    if (det === 0) return false;
    const s = ((cx - ax) * vy - (cy - ay) * vx) / det, t = ((cx - ax) * uy - (cy - ay) * ux) / det;
    return s >= 0 && s <= 1 && t >= 0 && t <= 1;
  }
  return along(u, k, v, q, reach) || along(v, q, u, k, reach);
}

function along(u: Limb, k: number, v: Limb, q: number, reach: number): boolean {
  const a = k * 2, b = to(u, k);
  const ax = u.n[a]!, ay = u.n[a + 1]!;
  const dx = u.n[b]! - ax, dy = u.n[b + 1]! - ay;
  const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 0.1);
  const bow = 4 * u.b[k]!;
  for (let i = 1; i < steps; i++) {
    const t = i / steps, h = bow * t * (1 - t);
    if (nearestOn(v, q, ax + dx * t - dy * h, ay + dy * t + dx * h) < reach) return true;
  }
  return false;
}

/** Every end (and, for less, every corner) within `reach` of another limb, nearest partners only. */
export function touches(ls: readonly Limb[], reach: number): Touch[] {
  const out: Touch[] = [];
  ls.forEach((l, i) => {
    if (l.dot > 0) return;
    const nodes = l.n.length >> 1;
    for (let node = 0; node < nodes; node++) {
      const end = !l.closed && (node === 0 || node === nodes - 1);
      const r = end ? reach : reach * 0.45;
      const x = l.n[node * 2]!, y = l.n[node * 2 + 1]!;
      // Which way the line would go on. What lies ahead is reached more easily than what lies beside.
      let ex = 0, ey = 0;
      if (end) {
        const m = node === 0 ? 1 : nodes - 2;
        ex = x - l.n[m * 2]!;
        ey = y - l.n[m * 2 + 1]!;
        const e = Math.sqrt(ex * ex + ey * ey) || 1;
        ex /= e;
        ey /= e;
      }
      const found: Touch[] = [];
      ls.forEach((o, j) => {
        if (o.dot > 0) return;
        const own = i === j;
        if (own && (nodes < 4 || !end)) return;
        let best: Touch | undefined;
        for (let k = 0; k < pieces(o); k++) {
          if (own && (Math.abs(k - node) < 3 || Math.abs(k + 1 - node) < 3)) continue;
          const d = nearestOn(o, k, x, y), t = place;
          if (d > r * 1.6) continue;
          const p = pointOn(o, k, t);
          const ahead = (p[0] - x) * ex + (p[1] - y) * ey;
          const gap = end && ahead > 0.7 * d ? d * 0.62 : d;
          if (gap > r || (best && gap >= best.gap)) continue;
          // A place close to a node of the other limb means that node.
          const len = Math.max(chord(o, k), 1e-6);
          const near = Math.min(0.5, (reach * 0.6) / len);
          best = { limb: i, node, on: j, piece: k, t: t < near ? 0 : t > 1 - near ? 1 : t, gap };
        }
        if (best) found.push(best);
      });
      found.sort((a, b) => a.gap - b.gap || a.on - b.on);
      for (const f of found) if (f.gap <= found[0]!.gap + 0.03) out.push(f);
    }
  });
  return out;
}

/** The shortest way from one limb to another: where it starts on `a` and where it ends on `b`. */
export function between(a: Limb, b: Limb): { gap: number; ax: number; ay: number; bx: number; by: number } {
  let best = { gap: Infinity, ax: 0, ay: 0, bx: 0, by: 0 };
  const from = (p: Limb, q: Limb, swap: boolean): void => {
    const n = Math.max(1, pieces(p));
    for (let k = 0; k < n; k++) {
      const steps = p.dot > 0 ? 0 : Math.max(1, Math.ceil(chord(p, k) / 0.08));
      for (let i = 0; i <= steps; i++) {
        const [x, y] = steps === 0 ? [p.n[0]!, p.n[1]!] : pointOn(p, k, i / steps);
        for (let m = 0; m < Math.max(1, pieces(q)); m++) {
          const d = q.dot > 0 ? Math.sqrt((x - q.n[0]!) * (x - q.n[0]!) + (y - q.n[1]!) * (y - q.n[1]!)) : nearestOn(q, m, x, y);
          const t = place;
          const gap = d - p.dot - q.dot;
          if (gap >= best.gap) continue;
          const [u, v] = q.dot > 0 ? [q.n[0]!, q.n[1]!] : pointOn(q, m, t);
          best = swap ? { gap, ax: u, ay: v, bx: x, by: y } : { gap, ax: x, ay: y, bx: u, by: v };
        }
      }
    }
  };
  from(a, b, false);
  from(b, a, true);
  return best;
}

/** Left, top, right and bottom of two limbs. Asked for so often that it is kept in one place instead of being handed over. */
const BOX = new Float64Array(8);

function box(l: Limb, at: number): void {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < l.n.length; i += 2) {
    const x = l.n[i]!, y = l.n[i + 1]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  let m = l.dot;
  for (let k = 0; k < l.b.length; k++) if (l.b[k] !== 0) m = Math.max(m, Math.abs(l.b[k]!) * chord(l, k));
  BOX[at] = x0 - m;
  BOX[at + 1] = y0 - m;
  BOX[at + 2] = x1 + m;
  BOX[at + 3] = y1 + m;
}

/** Whether two limbs come closer than `reach` anywhere. */
export function meet(a: Limb, b: Limb, reach: number): boolean {
  box(a, 0);
  box(b, 4);
  if (BOX[0]! - BOX[6]! > reach || BOX[4]! - BOX[2]! > reach || BOX[1]! - BOX[7]! > reach || BOX[5]! - BOX[3]! > reach) return false;
  if (a.dot > 0 || b.dot > 0) return between(a, b).gap < reach;
  const n = pieces(a), m = pieces(b);
  for (let k = 0; k < n; k++) for (let q = 0; q < m; q++) if (close(a, k, b, q, reach)) return true;
  return false;
}

/** Which part of the sign each limb belongs to, counting limbs closer than `reach` as joined. */
export function parts(linked: (i: number, j: number) => boolean, n: number, gone?: ReadonlySet<number>): { of: number[]; count: number } {
  const of = new Array<number>(n).fill(-1);
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (of[i]! >= 0 || gone?.has(i)) continue;
    const stack = [i];
    of[i] = count;
    while (stack.length > 0) {
      const k = stack.pop()!;
      for (let j = 0; j < n; j++)
        if (of[j]! < 0 && !gone?.has(j) && linked(k, j)) {
          of[j] = count;
          stack.push(j);
        }
    }
    count++;
  }
  return { of, count };
}

/** Lines that meet end to end, and meet nothing else there, become one line; a line that comes back to its start is closed. */
export function chained(input: readonly Limb[], reach = 0.035): Limb[] {
  const ls = cloneLimbs(input);
  const near = (ax: number, ay: number, bx: number, by: number): boolean => (ax - bx) * (ax - bx) + (ay - by) * (ay - by) < reach * reach;
  for (let i = 0; i < ls.length; i++) {
    for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i]!, b = ls[j]!;
      if (a.dot > 0 || b.dot > 0 || a.closed || b.closed) continue;
      let hit: { p: Limb; q: Limb } | undefined;
      for (const p of [a, backwards(a)])
        for (const q of [b, backwards(b)]) {
          if (hit) continue;
          const x = p.n[p.n.length - 2]!, y = p.n[p.n.length - 1]!;
          if (!near(x, y, q.n[0]!, q.n[1]!)) continue;
          const others = ls.some((o, k) => {
            if (k === i || k === j || o.dot > 0) return false;
            for (let m = 0; m < pieces(o); m++) if (nearestOn(o, m, x, y) < reach) return true;
            return false;
          });
          if (!others) hit = { p, q };
        }
      if (!hit) continue;
      const { p, q } = hit;
      const n = [...p.n, ...q.n.slice(2)];
      const b2 = [...p.b, ...q.b];
      const shut = n.length >= 8 && near(n[0]!, n[1]!, n[n.length - 2]!, n[n.length - 1]!);
      if (shut) n.length -= 2;
      ls[i] = { n, b: b2, closed: shut, dot: 0, weight: Math.max(a.weight, b.weight) };
      ls.splice(j, 1);
      j = i;
    }
  }
  return ls;
}

// ---------------------------------------------------------------------------------------------------------------
// Mirror images
// ---------------------------------------------------------------------------------------------------------------

export interface Mirror {
  /** The axis: x when left and right are alike, y when top and bottom are. */
  at: number;
  /** For each limb its image (itself, if it crosses the axis evenly), or -1. */
  twin: number[];
  /** For each limb which node of the image each of its nodes falls on. */
  nodes: number[][];
  /** Share of all line length that has an image, 0..1. */
  share: number;
}

export function mirror(ls: readonly Limb[], axis: 'x' | 'y', slack = 0.07): Mirror {
  const box = extent(ls);
  const at = axis === 'x' ? (box.x0 + box.x1) / 2 : (box.y0 + box.y1) / 2;
  const twin: number[] = new Array<number>(ls.length).fill(-1);
  const nodes: number[][] = ls.map(() => []);
  let have = 0, all = 0;
  const lengths = ls.map((l) => (l.dot > 0 ? l.dot * 2 : limbLength(l)));
  const match = (a: Limb, b: Limb): number[] | undefined => {
    if (a.n.length !== b.n.length || a.closed !== b.closed || a.dot > 0 !== b.dot > 0) return undefined;
    const n = a.n.length >> 1;
    const starts = a.closed ? n : 1;
    for (const way of [1, -1]) {
      for (let s = 0; s < starts; s++) {
        const map: number[] = [];
        for (let i = 0; i < n; i++) {
          const j = way === 1 ? (i + s) % n : (((s - i) % n) + n) % n;
          const k = a.closed || way === 1 ? j : n - 1 - i;
          const x = axis === 'x' ? 2 * at - a.n[i * 2]! : a.n[i * 2]!;
          const y = axis === 'x' ? a.n[i * 2 + 1]! : 2 * at - a.n[i * 2 + 1]!;
          const dx = b.n[k * 2]! - x, dy = b.n[k * 2 + 1]! - y;
          if (dx * dx + dy * dy > slack * slack) break;
          map.push(k);
        }
        if (map.length === n) return map;
      }
    }
    return undefined;
  };
  ls.forEach((l, i) => {
    all += lengths[i]!;
    if (twin[i]! >= 0) {
      have += lengths[i]!;
      return;
    }
    const self = match(l, l);
    if (self) {
      twin[i] = i;
      nodes[i] = self;
      have += lengths[i]!;
      return;
    }
    for (let j = i + 1; j < ls.length; j++) {
      if (twin[j]! >= 0) continue;
      const map = match(l, ls[j]!);
      if (!map) continue;
      twin[i] = j;
      twin[j] = i;
      nodes[i] = map;
      const back = new Array<number>(map.length);
      map.forEach((k, m) => (back[k] = m));
      nodes[j] = back;
      have += lengths[i]!;
      return;
    }
  });
  return { at, twin, nodes, share: all > 0 ? have / all : 0 };
}

/** Share of the drawing that has its like on the other side of `at`, however the lines are cut into limbs. */
export function evenness(ls: readonly Limb[], at: number, slack = 0.06): number {
  let have = 0, all = 0;
  for (const l of ls) {
    if (l.dot > 0) continue;
    for (let k = 0; k < pieces(l); k++) {
      const w = chord(l, k);
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const [x, y] = pointOn(l, k, t);
        all += w;
        if (ls.some((o) => o.dot === 0 && o.b.some((_, q) => nearestOn(o, q, 2 * at - x, y) < slack))) have += w;
      }
    }
  }
  return all > 0 ? have / all : 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Settling
// ---------------------------------------------------------------------------------------------------------------

/** What a straight piece should do: the direction it wants to take and which family of directions that is. */
export interface Aim {
  /** Radians from the level, falling to the right > 0, within half a turn. */
  angle: number;
  /** Pieces of the same family in one corner would close up on each other. */
  family: string;
}

export interface Rules {
  /** 0 = leave things as they are, 1 = everything in line. */
  strict: number;
  /** Gaps up to this size are closed. */
  reach: number;
  /** Least distance between parallel lines. */
  gap: number;
  /** 0..1: how much mirror halves are matched. */
  symmetry: number;
  /** 0..1: how far uprights are drawn out. */
  stems: number;
  waist: number;
  aim(angle: number, length: number, k: number): Aim | undefined;
  /** Directions that are a must: a corner may not be spared from them. */
  hard: boolean;
}

/** Direction from the level in (-PI/2, PI/2], y pointing down. */
export function slope(dx: number, dy: number): number {
  const a = datan2(dy, dx);
  return a > HALF_PI ? a - PI : a <= -HALF_PI ? a + PI : a;
}

interface Piece {
  a: number;
  b: number;
  limb: number;
  k: number;
  bow: number;
  angle: number;
  aim: Aim | undefined;
  ux: number;
  uy: number;
}

export function settle(input: readonly Limb[], r: Rules): Limb[] {
  const ls = cloneLimbs(input);
  const first: number[] = [];
  let count = 0;
  for (const l of ls) {
    first.push(count);
    count += l.n.length >> 1;
  }
  const x = new Float64Array(count), y = new Float64Array(count);
  ls.forEach((l, i) => {
    for (let k = 0; k < l.n.length >> 1; k++) {
      x[first[i]! + k] = l.n[k * 2]!;
      y[first[i]! + k] = l.n[k * 2 + 1]!;
    }
  });
  const x0 = x.slice(), y0 = y.slice();
  const box = extent(ls);

  const list: Piece[] = [];
  ls.forEach((l, i) => {
    for (let k = 0; k < pieces(l); k++) {
      const a = first[i]! + k, b = first[i]! + to(l, k) / 2;
      const angle = slope(x[b]! - x[a]!, y[b]! - y[a]!);
      const bow = l.b[k]!;
      const aim = Math.abs(bow) < 0.06 ? r.aim(angle, chord(l, k), i) : undefined;
      list.push({ a, b, limb: i, k, bow, angle, aim, ux: 0, uy: 0 });
    }
  });
  const met = touches(ls, r.reach).map((t) => {
    const p = list.find((q) => q.limb === t.on && q.k === t.piece)!;
    return { node: first[t.limb]! + t.node, piece: p, t: t.t };
  });

  // Two sides of a narrow corner may not both become the same line.
  const same = new Map<number, number>();
  const root = (i: number): number => {
    let k = i;
    while (same.has(k)) k = same.get(k)!;
    return k;
  };
  for (const m of met) {
    if (m.t !== 0 && m.t !== 1) continue;
    const a = root(m.node), b = root(m.t === 0 ? m.piece.a : m.piece.b);
    if (a !== b) same.set(Math.max(a, b), Math.min(a, b));
  }
  for (let i = 0; i < list.length; i++)
    for (let j = 0; j < i; j++) {
      const p = list[i]!, q = list[j]!;
      if (!p.aim || !q.aim || p.aim.family !== q.aim.family) continue;
      const ends = [root(p.a), root(p.b)], others = [root(q.a), root(q.b)];
      if (!ends.some((e) => others.includes(e))) continue;
      let turn = Math.abs(p.angle - q.angle);
      if (turn > HALF_PI) turn = PI - turn;
      if (turn < 0.16) continue;
      const loser = Math.abs(p.angle - p.aim.angle) > Math.abs(q.angle - q.aim.angle) ? p : q;
      if (r.hard) {
        // Stand the one that fits worse off to its own side by as much as can be seen.
        const side = loser.angle > (loser === p ? q : p).angle ? 1 : -1;
        loser.aim = { angle: loser.aim!.angle + side * 0.55, family: `${loser.aim!.family}'` };
      } else {
        p.aim = undefined;
        q.aim = undefined;
      }
    }
  for (const p of list) {
    if (!p.aim) continue;
    let d = p.aim.angle - p.angle;
    if (d > HALF_PI) d -= PI;
    if (d < -HALF_PI) d += PI;
    const a = p.angle + d * (r.hard ? 1 : r.strict);
    p.ux = dcos(a);
    p.uy = dsin(a);
  }

  // Heights and sides that ends and corners like to share.
  const lines: { node: number; x?: number; y?: number }[] = [];
  const free = new Set(met.map((m) => m.node));
  ls.forEach((l, i) => {
    if (l.dot > 0) return;
    const n = l.n.length >> 1;
    for (let k = 0; k < n; k++) {
      const node = first[i]! + k;
      const end = !l.closed && (k === 0 || k === n - 1);
      const want: { node: number; x?: number; y?: number } = { node };
      const m = k === 0 ? 1 : k - 1;
      const upright = end && Math.abs(slope(l.n[k * 2]! - l.n[m * 2]!, l.n[k * 2 + 1]! - l.n[m * 2 + 1]!)) > 1.05;
      const far = upright && !free.has(node) && Math.abs(l.n[k * 2 + 1]! - l.n[m * 2 + 1]!) > 0.42 ? 0.12 + 0.3 * r.stems : 0.12;
      const up = upright && l.n[k * 2 + 1]! < l.n[m * 2 + 1]!;
      if (y[node]! < TOP + (upright && !up ? 0.08 : far)) want.y = TOP;
      else if (y[node]! > BASE - (upright && up ? 0.08 : far)) want.y = BASE;
      else if (Math.abs(y[node]! - r.waist) < 0.1) want.y = r.waist;
      const mid = (box.x0 + box.x1) / 2;
      if (x[node]! < box.x0 + 0.09) want.x = box.x0;
      else if (x[node]! > box.x1 - 0.09) want.x = box.x1;
      else if (Math.abs(x[node]! - mid) < 0.07) want.x = mid;
      if (want.x !== undefined) want.x = lerp(x[node]!, want.x, r.strict);
      if (want.y !== undefined) want.y = lerp(y[node]!, want.y, r.strict);
      lines.push(want);
    }
  });

  const m = r.symmetry > 0 ? mirror(ls, 'x', 0.05 + 0.05 * r.symmetry) : undefined;
  const pairs: [number, number][] = [];
  if (m && m.share > 1.05 - 0.45 * r.symmetry)
    m.twin.forEach((j, i) => {
      if (j < i && j !== i) return;
      if (j >= 0) m.nodes[i]!.forEach((k, a) => pairs.push([first[i]! + a, first[j]! + k]));
    });
  const axis = m?.at ?? 0;

  // Dots keep their place next to what they sit on.
  const riders: { dot: number; on: number; dx: number; dy: number }[] = [];
  ls.forEach((l, i) => {
    if (l.dot <= 0) return;
    const d = first[i]!;
    let best = -1, close = l.dot + 0.05;
    for (let k = 0; k < count; k++) {
      if (k === d) continue;
      const e = Math.sqrt((x[k]! - x[d]!) * (x[k]! - x[d]!) + (y[k]! - y[d]!) * (y[k]! - y[d]!));
      if (e < close) {
        close = e;
        best = k;
      }
    }
    if (best >= 0) riders.push({ dot: d, on: best, dx: x[d]! - x[best]!, dy: y[d]! - y[best]! });
  });

  const push = (p: Piece, q: Piece): void => {
    const px = x[p.b]! - x[p.a]!, py = y[p.b]! - y[p.a]!;
    const qx = x[q.b]! - x[q.a]!, qy = y[q.b]! - y[q.a]!;
    const lp = Math.sqrt(px * px + py * py), lq = Math.sqrt(qx * qx + qy * qy);
    if (lp < 0.08 || lq < 0.08) return;
    const cos = (px * qx + py * qy) / (lp * lq);
    if (Math.abs(cos) < 0.94) return;
    const ux = px / lp, uy = py / lp;
    const s0 = (x[q.a]! - x[p.a]!) * ux + (y[q.a]! - y[p.a]!) * uy;
    const s1 = (x[q.b]! - x[p.a]!) * ux + (y[q.b]! - y[p.a]!) * uy;
    const lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(lp, Math.max(s0, s1));
    if (hi - lo < 0.35 * Math.min(lp, lq)) return;
    const d = ((x[q.a]! + x[q.b]! - x[p.a]! - x[p.b]!) / 2) * -uy + ((y[q.a]! + y[q.b]! - y[p.a]! - y[p.b]!) / 2) * ux;
    if (Math.abs(d) >= r.gap || Math.abs(d) < 0.03) return;
    const e = ((r.gap - Math.abs(d)) * (d > 0 ? 1 : -1)) / 4;
    for (const i of [p.a, p.b]) {
      x[i] = x[i]! + uy * e;
      y[i] = y[i]! - ux * e;
    }
    for (const i of [q.a, q.b]) {
      x[i] = x[i]! - uy * e;
      y[i] = y[i]! + ux * e;
    }
  };

  const rounds = 36;
  for (let it = 0; it < rounds; it++) {
    for (let i = 0; i < count; i++) {
      x[i] = x[i]! + (x0[i]! - x[i]!) * 0.03;
      y[i] = y[i]! + (y0[i]! - y[i]!) * 0.03;
    }
    for (const w of lines) {
      if (w.x !== undefined) x[w.node] = lerp(x[w.node]!, w.x, 0.35);
      if (w.y !== undefined) y[w.node] = lerp(y[w.node]!, w.y, 0.45);
    }
    if (it % 2 === 0)
      for (let i = 0; i < list.length; i++)
        for (let j = 0; j < i; j++) if (Math.abs(list[i]!.bow) < 0.1 && Math.abs(list[j]!.bow) < 0.1) push(list[i]!, list[j]!);
    for (const [p, q] of pairs) {
      const mx = (x[p]! + 2 * axis - x[q]!) / 2, my = (y[p]! + y[q]!) / 2;
      x[p] = mx;
      x[q] = 2 * axis - mx;
      y[p] = my;
      y[q] = my;
    }
    for (const p of list) {
      if (!p.aim) continue;
      const dx = x[p.b]! - x[p.a]!, dy = y[p.b]! - y[p.a]!;
      const along = dx * p.ux + dy * p.uy;
      const ex = (dx - along * p.ux) / 2, ey = (dy - along * p.uy) / 2;
      x[p.a] = x[p.a]! + ex;
      y[p.a] = y[p.a]! + ey;
      x[p.b] = x[p.b]! - ex;
      y[p.b] = y[p.b]! - ey;
    }
    for (const t of met) {
      const { a, b, bow } = t.piece;
      const dx = x[b]! - x[a]!, dy = y[b]! - y[a]!;
      const h = 4 * bow * t.t * (1 - t.t);
      const ex = x[a]! + dx * t.t - dy * h - x[t.node]!, ey = y[a]! + dy * t.t + dx * h - y[t.node]!;
      const wa = 1 - t.t, wb = t.t;
      const k = 1 / (1 + wa * wa + wb * wb);
      x[t.node] = x[t.node]! + ex * k;
      y[t.node] = y[t.node]! + ey * k;
      x[a] = x[a]! - ex * k * wa;
      y[a] = y[a]! - ey * k * wa;
      x[b] = x[b]! - ex * k * wb;
      y[b] = y[b]! - ey * k * wb;
    }
  }
  for (const d of riders) {
    x[d.dot] = x[d.on]! + d.dx;
    y[d.dot] = y[d.on]! + d.dy;
  }
  ls.forEach((l, i) => {
    for (let k = 0; k < l.n.length >> 1; k++) {
      l.n[k * 2] = x[first[i]! + k]!;
      l.n[k * 2 + 1] = y[first[i]! + k]!;
    }
  });
  return ls;
}

// ---------------------------------------------------------------------------------------------------------------
// Tidying
// ---------------------------------------------------------------------------------------------------------------

/** Drop what cannot be seen: nodes on a straight line, specks, lines that lie on other lines. */
export function tidy(input: readonly Limb[], least = 0.07): Limb[] {
  const ls = cloneLimbs(input);
  for (const l of ls) {
    if (l.dot > 0) continue;
    for (let i = 0; i < l.n.length >> 1; ) {
      const n = l.n.length >> 1;
      if (n <= (l.closed ? 3 : 2)) break;
      const inner = l.closed || (i > 0 && i < n - 1);
      const p = (i + n - 1) % n, q = (i + 1) % n;
      const ax = l.n[i * 2]! - l.n[p * 2]!, ay = l.n[i * 2 + 1]! - l.n[p * 2 + 1]!;
      const bx = l.n[q * 2]! - l.n[i * 2]!, by = l.n[q * 2 + 1]! - l.n[i * 2 + 1]!;
      const la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by);
      const before = l.b[(i + l.b.length - 1) % l.b.length]!, after = l.b[i % l.b.length]!;
      const level = Math.abs(before) < 0.06 && Math.abs(after) < 0.06 && ax * bx + ay * by > 0.97 * la * lb;
      if (inner && (level || la < 0.045 || lb < 0.045)) {
        l.n.splice(i * 2, 2);
        // The longer of the two pieces lends its bend to the one that is left.
        const keep = la > lb ? before : after;
        if (i === 0) {
          l.b.shift();
          l.b[l.b.length - 1] = level ? 0 : keep;
        } else l.b.splice(i - 1, 2, level ? 0 : keep);
        continue;
      }
      i++;
    }
  }
  const order = ls.map((_, i) => i).sort((a, b) => limbLength(ls[a]!) - limbLength(ls[b]!) || b - a);
  const gone = new Set<number>();
  for (const i of order) {
    const l = ls[i]!;
    if (l.dot > 0) continue;
    if (limbLength(l) < least) {
      gone.add(i);
      continue;
    }
    let hidden = true;
    for (let k = 0; k < pieces(l) && hidden; k++)
      for (const t of [0.02, 0.35, 0.65, 0.98]) {
        const [px, py] = pointOn(l, k, t);
        const covered = ls.some((o, j) => {
          if (j === i || gone.has(j) || o.dot > 0) return false;
          for (let q = 0; q < pieces(o); q++) if (nearestOn(o, q, px, py) < 0.045) return true;
          return false;
        });
        if (!covered) {
          hidden = false;
          break;
        }
      }
    if (hidden) gone.add(i);
  }
  return gone.size === ls.length ? ls.slice(0, 1) : ls.filter((_, i) => !gone.has(i));
}
