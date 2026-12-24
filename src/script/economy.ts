/**
 * What a sign costs the hand that makes it, and the shortcuts that hand could take. Each shortcut knows how much effort it
 * saves and how much of the picture it loses; wear is nothing but thirty generations choosing the cheapest one.
 */
import { clamp } from '../kernel/index.ts';
import { stamp } from './draw.ts';
import { meet, mirror, parts, touches, type Mirror } from './settle.ts';
import { backwards, bulgeThrough, extent, limbLength, line, pieces, pointOn, refit, tangents, to, type Limb } from './skeleton.ts';
import type { Style } from './style.ts';
import type { Tool } from './types.ts';

/** Tools that make each straight stretch by itself, so that a corner is where two strokes meet. */
export const CUTS: Readonly<Record<Tool, boolean>> = {
  'reed-clay': true, 'chisel': true, 'knife-wood': true, 'brush': true, 'point-clay': false, 'pen': false, 'leaf-stylus': false,
};

/** A shortcut that loses more of the picture than this is none: nobody would know the sign again. */
const MOST = 0.6;

const isOval = (l: Limb): boolean => l.closed && l.n.length === 8 && l.b.every((b) => Math.abs(b) > 0.12);

/** Work in units of one plain stroke. Where the tool can stay down, turning costs less than starting afresh. */
export function effort(ls: readonly Limb[], tool: Tool): number {
  let sum = 0;
  for (const l of ls) {
    if (l.dot > 0) {
      sum += tool === 'chisel' || tool === 'knife-wood' ? 0.9 : 0.6;
      continue;
    }
    const n = pieces(l);
    const long = 0.35 * limbLength(l);
    if (tool === 'reed-clay') {
      // The wrist has to turn for slanting wedges, and turn far for those that rise.
      const dx = l.n[2]! - l.n[0]!, dy = l.n[3]! - l.n[1]!;
      sum += n * 0.7 + 0.2 * limbLength(l) + (Math.abs(dx) > 0.03 && Math.abs(dy) > 0.03 ? (dx * dy > 0 ? 0.15 : 0.35) : 0);
    } else if (CUTS[tool]) sum += (isOval(l) ? 2 : n * 0.8 + l.b.filter((b) => Math.abs(b) > 0.1).length * 0.4) + long;
    else sum += 0.55 + 0.42 * (isOval(l) ? 1 : n - 1) + long;
  }
  return sum;
}

export interface Edit {
  what: 'drop' | 'thin' | 'fold' | 'fuse' | 'merge' | 'smooth' | 'trim' | 'open' | 'shrink' | 'upright';
  limbs: Limb[];
  /** Effort saved. */
  gain: number;
  /** Share of the picture that is lost, about 0..1. */
  harm: number;
}

// ---------------------------------------------------------------------------------------------------------------
// How much of the picture is lost
// ---------------------------------------------------------------------------------------------------------------

const SIDE = 12;
const CELLS = SIDE * SIDE;
/** The outline tells more than the filling. */
const WEIGHT = (() => {
  const w = new Float32Array(CELLS);
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      const x = (i + 0.5) / SIDE - 0.5, y = (j + 0.5) / SIDE - 0.5;
      w[j * SIDE + i] = 0.75 + 0.9 * Math.sqrt(x * x + y * y);
    }
  return w;
})();

function shadow(l: Limb, cx: number, cy: number, s: number): Float32Array {
  const out = new Float32Array(CELLS);
  const X = (x: number): number => (x - cx) * s + 0.5, Y = (y: number): number => (y - cy) * s + 0.5;
  if (l.dot > 0) {
    stamp(out, SIDE, X(l.n[0]!), Y(l.n[1]!), X(l.n[0]!), Y(l.n[1]!), 0.07 + l.dot * s * 0.7);
    return out;
  }
  for (let k = 0; k < pieces(l); k++) {
    const steps = Math.abs(l.b[k]!) < 0.05 ? 1 : 5;
    let p = pointOn(l, k, 0);
    for (let i = 1; i <= steps; i++) {
      const q = pointOn(l, k, i / steps);
      stamp(out, SIDE, X(p[0]), Y(p[1]), X(q[0]), Y(q[1]), 0.11);
      p = q;
    }
  }
  return out;
}

/** Compares altered versions of one sign with the sign as it is. */
class Eye {
  private readonly parts: Float32Array[];
  private readonly whole = new Float32Array(CELLS);
  private readonly work = new Float32Array(CELLS);
  private readonly ink: number;
  private readonly cx: number;
  private readonly cy: number;
  private readonly s: number;

  constructor(ls: readonly Limb[]) {
    const e = extent(ls);
    this.cx = (e.x0 + e.x1) / 2;
    this.cy = (e.y0 + e.y1) / 2;
    this.s = 0.82 / Math.max(e.x1 - e.x0, e.y1 - e.y0, 0.4);
    this.parts = ls.map((l) => shadow(l, this.cx, this.cy, this.s));
    let ink = 0;
    for (const p of this.parts) for (let i = 0; i < CELLS; i++) if (p[i]! > this.whole[i]!) this.whole[i] = p[i]!;
    for (let i = 0; i < CELLS; i++) ink += this.whole[i]! * WEIGHT[i]!;
    this.ink = Math.max(ink, 1e-6);
  }

  /** Harm of leaving out the limbs in `gone` and drawing `added` instead. */
  harm(gone: ReadonlySet<number>, added: readonly Limb[]): number {
    const w = this.work.fill(0);
    this.parts.forEach((p, k) => {
      if (gone.has(k)) return;
      for (let i = 0; i < CELLS; i++) if (p[i]! > w[i]!) w[i] = p[i]!;
    });
    for (const l of added) {
      const p = shadow(l, this.cx, this.cy, this.s);
      for (let i = 0; i < CELLS; i++) if (p[i]! > w[i]!) w[i] = p[i]!;
    }
    let sum = 0;
    for (let i = 0; i < CELLS; i++) {
      const d = this.whole[i]! - w[i]!;
      sum += (d > 0 ? d : -0.7 * d) * WEIGHT[i]!;
    }
    return sum / this.ink;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Shortcuts
// ---------------------------------------------------------------------------------------------------------------

const centre = (l: Limb): [number, number] => {
  let x = 0, y = 0;
  const n = l.n.length >> 1;
  for (let i = 0; i < n; i++) {
    x += l.n[i * 2]! / n;
    y += l.n[i * 2 + 1]! / n;
  }
  return [x, y];
};

/** Rows of the same stroke repeated: legs, drops of rain, teeth of a comb. Each row is sorted along its direction. */
export function rows(ls: readonly Limb[], least = 3): number[][] {
  const mid = ls.map(centre);
  const alike = (i: number, j: number): boolean => {
    const a = ls[i]!, b = ls[j]!;
    if (a.dot > 0 !== b.dot > 0 || a.n.length !== b.n.length || a.closed !== b.closed) return false;
    if (a.dot > 0) return true;
    for (const p of [b, backwards(b)]) {
      const m = mid[j]!;
      let ok = true;
      for (let k = 0; k < a.n.length && ok; k += 2) {
        const dx = a.n[k]! - mid[i]![0] - (p.n[k]! - m[0]), dy = a.n[k + 1]! - mid[i]![1] - (p.n[k + 1]! - m[1]);
        ok = dx * dx + dy * dy < 0.012;
      }
      if (ok) return true;
    }
    return false;
  };
  const used = new Set<number>();
  const out: number[][] = [];
  for (let i = 0; i < ls.length; i++) {
    if (used.has(i)) continue;
    const row = [i];
    for (let j = i + 1; j < ls.length; j++) if (!used.has(j) && alike(i, j)) row.push(j);
    if (row.length < least) continue;
    // Only things in a line can close ranks when one of them is left out.
    let ax = 0, ay = 0, far = 0;
    for (const a of row)
      for (const b of row) {
        const dx = mid[b]![0] - mid[a]![0], dy = mid[b]![1] - mid[a]![1];
        const d = dx * dx + dy * dy;
        if (d > far) {
          far = d;
          ax = dx;
          ay = dy;
        }
      }
    const l = Math.sqrt(far) || 1;
    const stray = row.some((a) => Math.abs((mid[a]![0] - mid[i]![0]) * ay - (mid[a]![1] - mid[i]![1]) * ax) / l > 0.12);
    if (stray) continue;
    row.sort((a, b) => mid[a]![0] * ax + mid[a]![1] * ay - (mid[b]![0] * ax + mid[b]![1] * ay) || a - b);
    row.forEach((k) => used.add(k));
    out.push(row);
  }
  return out;
}

/** The limbs that have to go together if a sign that is the same on both sides is to stay so. */
function orbits(ls: readonly Limb[], across: Mirror, down: Mirror): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (let i = 0; i < ls.length; i++) {
    const set = new Set([i]);
    for (let round = 0; round < 2; round++)
      for (const k of [...set]) {
        if (across.share > 0.8 && across.twin[k]! >= 0) set.add(across.twin[k]!);
        if (down.share > 0.9 && down.twin[k]! >= 0) set.add(down.twin[k]!);
      }
    const list = [...set].sort((a, b) => a - b);
    const key = list.join();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(list);
    }
  }
  return out;
}

/** Piece k and the next one replaced by a single piece, bent through the node between them if `bend`. */
function without(l: Limb, node: number, bend: boolean): Limb {
  const n = l.n.length >> 1;
  const p = (node + n - 1) % n, q = (node + 1) % n;
  const b = bend ? bulgeThrough(l.n[p * 2]!, l.n[p * 2 + 1]!, l.n[q * 2]!, l.n[q * 2 + 1]!, l.n[node * 2]!, l.n[node * 2 + 1]!) : 0;
  const out: Limb = { ...l, n: l.n.slice(), b: l.b.slice() };
  out.n.splice(node * 2, 2);
  if (node === 0) {
    out.b.shift();
    out.b[out.b.length - 1] = b;
  } else out.b.splice(node - 1, 2, b);
  return out;
}

/** Join limb b to limb a where their ends are nearest. The gap becomes a piece of its own if it can be seen. */
export function join(a: Limb, b: Limb): { limb: Limb; gap: number; turn: number } {
  let best: { p: Limb; q: Limb; gap: number } | undefined;
  for (const p of [a, backwards(a)])
    for (const q of [b, backwards(b)]) {
      const dx = q.n[0]! - p.n[p.n.length - 2]!, dy = q.n[1]! - p.n[p.n.length - 1]!;
      const gap = Math.sqrt(dx * dx + dy * dy);
      if (!best || gap < best.gap - 1e-9) best = { p, q, gap };
    }
  const { p, q, gap } = best!;
  const e = p.n.length;
  const kp = p.b.length - 1;
  const tp = tangents(p.n[e - 4]!, p.n[e - 3]!, p.n[e - 2]!, p.n[e - 1]!, p.b[kp]!);
  const tq = tangents(q.n[0]!, q.n[1]!, q.n[2]!, q.n[3]!, q.b[0]!);
  const turn = tp[2] * tq[0] + tp[3] * tq[1];
  const weight = Math.max(a.weight, b.weight);
  if (gap < 0.07) {
    const mx = (p.n[e - 2]! + q.n[0]!) / 2, my = (p.n[e - 1]! + q.n[1]!) / 2;
    return { limb: { n: [...p.n.slice(0, -2), mx, my, ...q.n.slice(2)], b: [...p.b, ...q.b], closed: false, dot: 0, weight }, gap, turn };
  }
  return { limb: { n: [...p.n, ...q.n], b: [...p.b, 0, ...q.b], closed: false, dot: 0, weight }, gap, turn };
}

/** A limb of straight lines with every node left out that strays less than `slack` from the rest. */
function coarse(l: Limb, slack: number): Limb {
  let now = l;
  for (;;) {
    const n = now.n.length >> 1;
    if (n <= (now.closed ? 3 : 2)) return now;
    let best = -1, least = slack;
    for (let i = now.closed ? 0 : 1; i < (now.closed ? n : n - 1); i++) {
      const p = ((i + n - 1) % n) * 2, q = ((i + 1) % n) * 2;
      const dx = now.n[q]! - now.n[p]!, dy = now.n[q + 1]! - now.n[p + 1]!;
      const d = Math.abs((now.n[i * 2]! - now.n[p]!) * dy - (now.n[i * 2 + 1]! - now.n[p + 1]!) * dx) / (Math.sqrt(dx * dx + dy * dy) || 1e-6);
      if (d < least) {
        least = d;
        best = i;
      }
    }
    if (best < 0) return now;
    now = without(now, best, false);
  }
}

/** The straight line through a whole shape along its longer side. */
function spine(l: Limb): Limb {
  let far = -1, a = 0, b = 0;
  const pts: [number, number][] = [];
  for (let k = 0; k < pieces(l); k++) for (const t of [0, 0.5]) pts.push(pointOn(l, k, t));
  if (!l.closed) pts.push([l.n[l.n.length - 2]!, l.n[l.n.length - 1]!]);
  for (let i = 0; i < pts.length; i++)
    for (let j = 0; j < i; j++) {
      const dx = pts[i]![0] - pts[j]![0], dy = pts[i]![1] - pts[j]![1];
      if (dx * dx + dy * dy > far) {
        far = dx * dx + dy * dy;
        a = j;
        b = i;
      }
    }
  return { ...line(...pts[a]!, ...pts[b]!), weight: l.weight };
}

/** A zigzag or a wave with `fewer` turns, as long and as deep as before. */
function folded(l: Limb, fewer: number): Limb | undefined {
  const m = pieces(l);
  if (l.closed || l.dot > 0 || m - fewer < 2 || m < 3) return undefined;
  const wave = l.b.every((b, k) => Math.abs(b) > 0.08 && (k === 0 || b * l.b[k - 1]! < 0));
  const at = (i: number): [number, number] => [l.n[i * 2]!, l.n[i * 2 + 1]!];
  const [x0, y0] = at(0), [x1, y1] = at(1), [xm, ym] = at(m), [xn, yn] = at(m - 1);
  const dx = wave ? xm - x0 : xm + xn - x0 - x1, dy = wave ? ym - y0 : ym + yn - y0 - y1;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.2) return undefined;
  const ux = dx / d, uy = dy / d;
  const along: number[] = [], beside: number[] = [];
  for (let i = 0; i <= m; i++) {
    const [x, y] = at(i);
    along.push((x - x0) * ux + (y - y0) * uy);
    beside.push(-(x - x0) * uy + (y - y0) * ux);
  }
  for (let i = 1; i <= m; i++) if (along[i]! <= along[i - 1]!) return undefined;
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  const a = mean(beside.filter((_, i) => i % 2 === 0)), b = mean(beside.filter((_, i) => i % 2 === 1));
  if (!wave) {
    if (Math.abs(a - b) < 0.05) return undefined;
    if (beside.some((v, i) => Math.abs(v - (i % 2 === 0 ? a : b)) > 0.45 * Math.abs(a - b))) return undefined;
  }
  const now = m - fewer;
  const n: number[] = [];
  for (let i = 0; i <= now; i++) {
    const s = along[0]! + ((along[m]! - along[0]!) * i) / now, c = wave ? mean(beside) : i % 2 === 0 ? a : b;
    n.push(x0 + ux * s - uy * c, y0 + uy * s + ux * c);
  }
  return { ...l, n, b: Array.from({ length: now }, (_, i) => (wave ? Math.sign(l.b[0]!) * (i % 2 === 0 ? 1 : -1) * Math.min(0.4, Math.abs(l.b[0]!)) : 0)) };
}

/** Every shortcut that is open for this sign, in a fixed order. */
export function edits(ls: readonly Limb[], tool: Tool, style: Style): Edit[] {
  if (ls.length === 0) return [];
  const eye = new Eye(ls);
  const before = effort(ls, tool);
  const across = mirror(ls, 'x'), down = mirror(ls, 'y');
  const even = across.share > 0.8;
  const cuts = CUTS[tool];
  const bends = !cuts || (tool === 'chisel' && style.round > 0.5);
  const out: Edit[] = [];
  const n0 = ls.length;
  const REACH = 0.09;
  const link = new Uint8Array(n0 * n0);
  for (let i = 0; i < n0; i++) for (let j = 0; j < i; j++) if (meet(ls[i]!, ls[j]!, REACH)) link[i * n0 + j] = link[j * n0 + i] = 1;
  const whole = parts((i, j) => link[i * n0 + j] === 1, n0).count;
  /** In how many separate parts the sign would be, dots included. */
  const pieces0 = (gone: ReadonlySet<number>, added: readonly Limb[]): number => {
    if (added.length === 0) return parts((i, j) => link[i * n0 + j] === 1, n0, gone).count;
    const total = n0 + added.length;
    const met = added.map((a) => ls.map((l, i) => !gone.has(i) && meet(a, l, REACH)));
    return parts((i, j) => {
      if (i < n0 && j < n0) return link[i * n0 + j] === 1;
      if (i >= n0 && j >= n0) return meet(added[i - n0]!, added[j - n0]!, REACH);
      return i < n0 ? met[j - n0]![i]! : met[i - n0]![j]!;
    }, total, gone).count;
  };
  const offer = (what: Edit['what'], gone: readonly number[], added: Limb[], factor = 1, harm?: number): void => {
    const set = new Set(gone);
    const first = Math.min(...gone);
    const limbs: Limb[] = [];
    ls.forEach((l, i) => {
      if (i === first) limbs.push(...added);
      if (!set.has(i)) limbs.push(l);
    });
    if (limbs.length === 0) return;
    const gain = before - effort(limbs, tool);
    if (gain <= 0.02) return;
    let lost = (harm ?? eye.harm(set, added)) * factor;
    if (what === 'drop' && gone.some((i) => ls[i]!.closed)) lost *= 1.5;
    if (lost > MOST) return;
    // What costs too much anyway need not be looked at closely.
    if (n0 > 1 && lost < 0.9 * gain) {
      // A sign that falls apart is hard to read as one; a loose speck is soon forgotten.
      const left = pieces0(set, added);
      if (left > whole) lost += 0.32 * (left - whole);
      else if (left < whole) lost *= 0.6;
    }
    if (lost < MOST) out.push({ what, limbs, gain, harm: lost });
  };
  const kin = new Map<number, number[]>();
  for (const row of rows(ls, 2)) for (const i of row) kin.set(i, row);
  /** The same change made to a limb and to its mirror image, or to all strokes of its row. */
  const both = (i: number, change: (l: Limb) => Limb | undefined, flip: (l: Limb) => Limb): [number[], Limb[]] | undefined => {
    const row = kin.get(i);
    if (row && row[0] !== i) return undefined;
    const one = change(ls[i]!);
    if (!one) return undefined;
    if (row) {
      const [x, y] = centre(ls[i]!);
      return [row, row.map((j) => {
        const [u, v] = centre(ls[j]!);
        return { ...one, n: one.n.map((w, k) => w + (k % 2 === 0 ? u - x : v - y)), b: one.b.slice() };
      })];
    }
    const j = even ? across.twin[i]! : -1;
    return j >= 0 && j !== i ? [[i, j], [one, flip(one)]] : [[i], [one]];
  };
  const flip = (l: Limb): Limb => ({ ...l, n: l.n.map((v, k) => (k % 2 === 0 ? 2 * across.at - v : v)), b: l.b.map((v) => -v) });

  for (const set of orbits(ls, across, down)) {
    if (set.length === ls.length) continue;
    offer('drop', set, []);
    // Giving up the likeness of the two halves is a loss that ink does not show.
    if (set.length > 1) for (const i of set) offer('drop', [i], [], 1.4 + 0.8 * style.symmetry);
  }

  for (const row of rows(ls)) {
    const m = row.length;
    const mid = row.map((i) => centre(ls[i]!));
    const added: Limb[] = [];
    for (let k = 0; k < m - 1; k++) {
      const at = (k * (m - 1)) / (m - 2 || 1);
      const i = Math.min(m - 2, Math.floor(at)), f = at - i;
      const x = mid[i]![0] + (mid[i + 1]![0] - mid[i]![0]) * f, y = mid[i]![1] + (mid[i + 1]![1] - mid[i]![1]) * f;
      const from = f < 0.5 ? i : i + 1;
      const l = ls[row[from]!]!;
      added.push({ ...l, n: l.n.map((v, q) => v + (q % 2 === 0 ? x - mid[from]![0] : y - mid[from]![1])) });
    }
    // Four strokes for five are still 'many'; two for three are not.
    const part = row.reduce((s, i) => s + (ls[i]!.dot > 0 ? 0.15 : limbLength(ls[i]!)), 0);
    const all = ls.reduce((s, l) => s + (l.dot > 0 ? 0.15 : limbLength(l)), 0);
    offer('thin', row, added, tool === 'reed-clay' ? 1.8 : 1, ((part / Math.max(all, 1e-6)) * (m > 3 ? 0.45 : 0.75)) / m);
  }

  ls.forEach((l, i) => {
    if (l.dot > 0) return;
    const n = l.n.length >> 1;
    const own = even && across.twin[i] === i;
    if (n > (l.closed ? 3 : 2)) {
      for (let k = l.closed ? 0 : 1; k < (l.closed ? n : n - 1); k++) {
        const image = own ? across.nodes[i]![k]! : k;
        if (image < k) continue;
        for (const bend of bends ? [false, true] : [false]) {
          const cut = both(i, (o) => {
            if (image === k) return without(o, k, bend);
            if (n - 2 < (l.closed ? 3 : 2)) return undefined;
            return without(without(o, image, bend), k, bend);
          }, flip);
          if (cut) offer('smooth', ...cut);
        }
      }
    }
    if (!l.closed && n > 2)
      for (const end of [0, 1]) {
        const cut = both(i, (o) => (end === 0 ? { ...o, n: o.n.slice(2), b: o.b.slice(1) } : { ...o, n: o.n.slice(0, -2), b: o.b.slice(0, -1) }), flip);
        if (cut) offer('trim', ...cut, own ? 1.6 : 1.1);
      }
    if (l.closed)
      for (let k = 0; k < n; k++) {
        const nodes: number[] = [], bows: number[] = [];
        for (let q = 1; q <= n; q++) {
          const v = (k + q) % n;
          nodes.push(l.n[v * 2]!, l.n[v * 2 + 1]!);
          if (q < n) bows.push(l.b[v]!);
        }
        offer('open', [i], [{ ...l, closed: false, n: nodes, b: bows }], 1.7 - style.open);
      }
    // Several corners cut in one go.
    if (n > (l.closed ? 4 : 3))
      for (const loose of [0.05, 0.09]) {
        const cut = both(i, (o) => (bends ? refit(o, loose) : coarse(o, loose)), flip);
        if (cut) offer('smooth', ...cut);
      }
    for (const fewer of [1, 2]) {
      const cut = both(i, (o) => folded(o, fewer), flip);
      if (cut) offer('fold', ...cut, 1, (0.05 * fewer * limbLength(l)) / Math.max(1, n - 1 - fewer));
    }
    // A narrow shape is as good as a line, a very small one as good as a dot.
    const e = extent([l]);
    const w = e.x1 - e.x0, h = e.y1 - e.y0;
    if ((l.closed || n > 3) && Math.max(w, h) > 0.05) {
      const small = Math.max(w, h) < 0.24 && !cuts;
      const cut = both(i, (o) => {
        if (!small) return Math.min(w, h) < 0.45 ? spine(o) : undefined;
        const c = extent([o]);
        return { n: [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2], b: [], closed: false, dot: 0.05, weight: 1 };
      }, flip);
      if (cut) offer('shrink', ...cut, small ? 0.7 : 1);
    }
  });

  if (tool === 'reed-clay')
    ls.forEach((l, i) => {
      if (l.dot > 0) return;
      const [ax, ay, bx, by] = [l.n[0]!, l.n[1]!, l.n[2]!, l.n[3]!];
      if (Math.abs(bx - ax) < 0.03 || Math.abs(by - ay) < 0.03) return;
      const cx = (ax + bx) / 2, cy = (ay + by) / 2, h = 0.6 * Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (const one of [line(cx - h, cy, cx + h, cy), line(cx, cy - h, cx, cy + h)]) offer('upright', [i], [one], 0.55);
    });

  const near = touches(ls, 0.1);
  const met = new Set<string>();
  for (const t of near) {
    const a = ls[t.limb]!, b = ls[t.on]!;
    if (t.limb === t.on || a.closed || b.closed || (t.t !== 0 && t.t !== 1)) continue;
    const node = t.t === 0 ? t.piece : t.piece + 1;
    if (node !== 0 && node !== (b.n.length >> 1) - 1) continue;
    const pair = [Math.min(t.limb, t.on), Math.max(t.limb, t.on)];
    if (met.has(pair.join())) continue;
    met.add(pair.join());
    const { limb, turn } = join(ls[pair[0]!]!, ls[pair[1]!]!);
    if (cuts && turn < 0.5) continue;
    const image = even ? pair.map((k) => across.twin[k]!) : [-1, -1];
    const twin = image[0]! >= 0 && image[1]! >= 0 && !image.some((k) => pair.includes(k)) ? image : [];
    if (cuts) {
      const k = ls[pair[0]!]!.b.length;
      const one = limb.n.length >= 6 ? without(limb, k, false) : limb;
      offer('fuse', [...pair, ...twin], twin.length > 0 ? [one, flip(one)] : [one]);
    } else if (turn > -0.6 || style.cursive > 0.5)
      // Staying down with the pen costs the eye next to nothing.
      offer('fuse', [...pair, ...twin], twin.length > 0 ? [limb, flip(limb)] : [limb], 1, 0.004 + 0.05 * Math.max(0, 0.3 - turn) * (1.3 - style.cursive));
  }

  // Where the last piece of one line runs on into the last piece of another, the hand goes straight through: the horns
  // and the cheeks of the ox become the two long strokes of a letter.
  ls.forEach((a, i) => {
    if (a.dot > 0 || a.closed || a.n.length < 6) return;
    for (const p of [a, backwards(a)])
      ls.forEach((b, j) => {
        if (j === i || b.dot > 0 || b.closed) return;
        for (const q of [b, backwards(b)]) {
          const dx = q.n[0]! - p.n[2]!, dy = q.n[1]! - p.n[3]!;
          if (dx * dx + dy * dy > 0.05) continue;
          const ux = p.n[2]! - p.n[0]!, uy = p.n[3]! - p.n[1]!, vx = q.n[2]! - q.n[0]!, vy = q.n[3]! - q.n[1]!;
          if (ux * vx + uy * vy < 0.8 * Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy))) continue;
          let rest: Limb = { ...p, n: p.n.slice(2), b: p.b.slice(1) };
          let long: Limb = { ...q, n: [p.n[0]!, p.n[1]!, ...q.n.slice(2)], b: [0, ...q.b.slice(1)] };
          const own = even && across.twin[i] === i && across.twin[j] === j && rest.n.length > 4 && long.n.length > 4;
          if (own) {
            const e = p.n.length;
            rest = { ...rest, n: rest.n.slice(0, -2), b: rest.b.slice(0, -1) };
            long = { ...long, n: [...long.n.slice(0, -2), p.n[e - 2]!, p.n[e - 1]!], b: [...long.b.slice(0, -1), 0] };
          }
          offer('fuse', [i, j], [rest, long], 0.8);
        }
      });
  });

  // Two lines side by side read as one thick one.
  for (let i = 0; i < ls.length; i++)
    for (let j = 0; j < i; j++) {
      const a = ls[i]!, b = ls[j]!;
      if (a.dot > 0 || b.dot > 0 || a.closed || b.closed || a.n.length !== b.n.length) continue;
      const q = [b, backwards(b)].sort((u, v) => Math.abs(u.n[0]! - a.n[0]!) + Math.abs(u.n[1]! - a.n[1]!) - Math.abs(v.n[0]! - a.n[0]!) - Math.abs(v.n[1]! - a.n[1]!))[0]!;
      let far = 0;
      for (let k = 0; k < a.n.length; k += 2) far = Math.max(far, Math.abs(a.n[k]! - q.n[k]!) + Math.abs(a.n[k + 1]! - q.n[k + 1]!));
      if (far > 0.34) continue;
      const one: Limb = { ...a, n: a.n.map((v, k) => (v + q.n[k]!) / 2), b: a.b.map((v, k) => clamp((v + q.b[k]!) / 2, -0.6, 0.6)) };
      offer('merge', [j, i], [one], 0.8);
    }
  return out;
}

/** Take shortcuts, the least harmful for what they save first, until the sign costs no more than `most`. */
export function reduce(ls: readonly Limb[], tool: Tool, style: Style, most: number): Limb[] {
  let now = ls.slice();
  for (let guard = 0; guard < 60; guard++) {
    const over = effort(now, tool) - most;
    if (over <= 0) break;
    let best: Edit | undefined;
    let cost = Infinity;
    for (const e of edits(now, tool, style)) {
      // Saving more than there is need for is no merit: nobody leaves off the horns to be rid of one stroke.
      const c = e.harm / Math.min(e.gain, over);
      if (c < cost) {
        cost = c;
        best = e;
      }
    }
    if (!best) break;
    now = best.limbs;
  }
  return now;
}

/** Nodes of a limb's piece k. */
export const ends = (l: Limb, k: number): [number, number, number, number] => {
  const a = k * 2, b = to(l, k);
  return [l.n[a]!, l.n[a + 1]!, l.n[b]!, l.n[b + 1]!];
};
