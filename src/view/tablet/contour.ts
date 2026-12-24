/** Lines of equal value in a raster: the edge of a mask, the border of a worn patch. */

/** Sides crossed by the line in a cell, by which of its corners are high (1 top left, 2 top right, 4 bottom right, 8 bottom left). */
const CELLS = ['', 'WN', 'NE', 'WE', 'ES', 'WNES', 'NS', 'WS', 'SW', 'SN', 'NESW', 'SE', 'EW', 'EN', 'NW', ''];

/**
 * All lines where `values` passes `level`, as closed loops x0, y0, x1, y1, ... in pixels, a pixel's centre being at one
 * half. The raster is taken to be low all around. High ground lies to the left of the way.
 */
export function contours(values: ArrayLike<number>, w: number, h: number, level: number): number[][] {
  // One column and row more on each side; sides of cells are numbered, level ones first, and each knows the next one.
  const W = w + 2;
  const size = W * (h + 2);
  const next = new Int32Array(size * 2).fill(-1);
  const at = (i: number, j: number): number => (i < 1 || j < 1 || i > w || j > h ? -1e-6 : values[(j - 1) * w + i - 1]! - level);
  for (let j = 0; j <= h; j++) {
    let a = at(0, j) > 0;
    let d = at(0, j + 1) > 0;
    for (let i = 0; i <= w; i++) {
      const b = at(i + 1, j) > 0;
      const c = at(i + 1, j + 1) > 0;
      const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (code !== 0 && code !== 15) {
        const p = j * W + i;
        const way = CELLS[code]!;
        const side = (s: string): number => (s === 'N' ? p : s === 'S' ? p + W : s === 'W' ? size + p : size + p + 1);
        for (let k = 0; k < way.length; k += 2) next[side(way[k]!)] = side(way[k + 1]!);
      }
      a = b;
      d = c;
    }
  }
  const loops: number[][] = [];
  for (let start = 0; start < next.length; start++) {
    if (next[start]! < 0) continue;
    const loop: number[] = [];
    for (let s = start; next[s]! >= 0; ) {
      const level_ = s < size;
      const p = level_ ? s : s - size;
      const i = p % W;
      const j = (p - i) / W;
      const u = at(i, j);
      const v = level_ ? at(i + 1, j) : at(i, j + 1);
      const t = u / (u - v);
      loop.push(i - 0.5 + (level_ ? t : 0), j - 0.5 + (level_ ? 0 : t));
      const to = next[s]!;
      next[s] = -1;
      s = to;
    }
    loops.push(loop);
  }
  return loops;
}

/** Twice the area of a loop; its sign tells solid ground from holes. */
export function area2(p: ArrayLike<number>): number {
  let s = 0;
  const n = p.length >> 1;
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    s += p[k * 2]! * p[m * 2 + 1]! - p[m * 2]! * p[k * 2 + 1]!;
  }
  return s;
}

/** Leave out points that a straight line passes within `tolerance` of (Douglas and Peucker). The ends stay. */
export function simplify(p: ArrayLike<number>, tolerance: number): number[] {
  const n = p.length >> 1;
  if (n < 3) return Array.from(p);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    const ax = p[a * 2]!;
    const ay = p[a * 2 + 1]!;
    const dx = p[b * 2]! - ax;
    const dy = p[b * 2 + 1]! - ay;
    const l2 = dx * dx + dy * dy;
    let far = tolerance * tolerance;
    let which = -1;
    for (let k = a + 1; k < b; k++) {
      const ex = p[k * 2]! - ax;
      const ey = p[k * 2 + 1]! - ay;
      const t = l2 > 0 ? Math.min(1, Math.max(0, (ex * dx + ey * dy) / l2)) : 0;
      const d = (ex - t * dx) * (ex - t * dx) + (ey - t * dy) * (ey - t * dy);
      if (d > far) {
        far = d;
        which = k;
      }
    }
    if (which < 0) continue;
    keep[which] = 1;
    stack.push([a, which], [which, b]);
  }
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(p[k * 2]!, p[k * 2 + 1]!);
  return out;
}
