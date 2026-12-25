/**
 * A mound from above, as surveyors drew hills before there were coloured maps: strokes that run down the slope from one level to
 * the next, close and heavy where it is steep. The heights are those of the squares; between them the ground is taken as smooth.
 */
import { chance } from './pen.ts';

export interface Heights {
  w: number;
  h: number;
  relief: readonly number[];
}

/** Height at a point in squares; the middle of square 0, 0 is at 0.5, 0.5. A soft surface that runs close to the measured heights. */
export function heightAt(m: Heights, x: number, y: number): number {
  const [fx, fy] = [x - 0.5, y - 0.5];
  const [i, j] = [Math.floor(fx), Math.floor(fy)];
  const [s, t] = [fx - i, fy - j];
  const at = (a: number, b: number): number => m.relief[Math.max(0, Math.min(m.h - 1, b)) * m.w + Math.max(0, Math.min(m.w - 1, a))]!;
  let sum = 0;
  for (let b = -1; b <= 2; b++) {
    const wy = spline(t - b);
    if (wy === 0) continue;
    for (let a = -1; a <= 2; a++) sum += spline(s - a) * wy * at(i + a, j + b);
  }
  return sum;
}

function spline(t: number): number {
  const x = Math.abs(t);
  return x < 1 ? 2 / 3 - x * x + (x * x * x) / 2 : x < 2 ? (2 - x) ** 3 / 6 : 0;
}

/** Metres from level to level: some eight or ten of them on any mound. */
export function interval(most: number): number {
  return [0.2, 0.25, 0.5, 1, 2, 2.5, 5].find((x) => most / x <= 9.5) ?? 5;
}

/** Lines of one height, as chains of points in squares. */
export function contour(m: Heights, level: number, fine = 3): [number, number][][] {
  const [n, k] = [m.w * fine, m.h * fine];
  const z = field(m, fine).map((x) => x - level);
  const at = (i: number, j: number): number => z[j * (n + 1) + i]!;
  // Every crossing lies on an edge of the raster: the even ones run along x, the odd ones along y.
  const next = new Map<number, number[]>();
  const point = new Map<number, [number, number]>();
  const join = (a: number, b: number): void => {
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  };
  const across = (i: number, j: number): number => {
    const id = 2 * (j * (n + 1) + i);
    if (!point.has(id)) point.set(id, [(i + at(i, j) / (at(i, j) - at(i + 1, j))) / fine, j / fine]);
    return id;
  };
  const down = (i: number, j: number): number => {
    const id = 2 * (j * (n + 1) + i) + 1;
    if (!point.has(id)) point.set(id, [i / fine, (j + at(i, j) / (at(i, j) - at(i, j + 1))) / fine]);
    return id;
  };
  for (let j = 0; j < k; j++)
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [at(i, j) > 0, at(i + 1, j) > 0, at(i + 1, j + 1) > 0, at(i, j + 1) > 0];
      if (a === b && b === c && c === d) continue;
      const cuts: number[] = [];
      if (a !== b) cuts.push(across(i, j));
      if (b !== c) cuts.push(down(i + 1, j));
      if (c !== d) cuts.push(across(i, j + 1));
      if (d !== a) cuts.push(down(i, j));
      join(cuts[0]!, cuts[1]!);
      if (cuts.length === 4) join(cuts[2]!, cuts[3]!);
    }
  const out: [number, number][][] = [];
  const done = new Set<number>();
  const walk = (start: number): void => {
    const line: [number, number][] = [];
    let here: number | undefined = start;
    while (here !== undefined && !done.has(here)) {
      done.add(here);
      line.push(point.get(here)!);
      here = next.get(here)!.find((x) => !done.has(x));
    }
    if (next.get(start)!.length === 2 && line.length > 2) line.push(line[0]!);
    if (line.length > 2) out.push(line);
  };
  for (const [id, list] of next) if (list.length === 1) walk(id);
  for (const id of next.keys()) if (!done.has(id)) walk(id);
  return out;
}

const fields = new WeakMap<readonly number[], { fine: number; z: Float32Array }>();
/** The soft surface on a raster, worked out once for a mound. */
function field(m: Heights, fine: number): Float32Array {
  const kept = fields.get(m.relief);
  if (kept?.fine === fine) return kept.z;
  const [n, k] = [m.w * fine, m.h * fine];
  const z = new Float32Array((n + 1) * (k + 1));
  for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) z[j * (n + 1) + i] = heightAt(m, i / fine, j / fine);
  fields.set(m.relief, { fine, z });
  return z;
}

/** Strokes by the breadth of the pen, thinnest first: x0, y0, x1, y1 in squares. */
export interface Hachures {
  pens: number[];
  strokes: number[][];
}

const PENS = [0.45, 0.65, 0.9, 1.25, 1.7];

/**
 * @param cell pixels to a square, for strokes keep their distance on the paper and not on the ground
 * @param close pixels between two strokes
 */
export function hachures(m: Heights, cell: number, close = 3.6, seed = 1): Hachures {
  const most = Math.max(...m.relief);
  const step = interval(most);
  const strokes: number[][] = PENS.map(() => []);
  const eps = 0.2;
  // As a slope counts what is steep on this mound: a rise of two metres is a hill in the plain.
  const steep = Math.max(0.35, most / 9);
  for (let level = most - step * 0.5; level > step * 0.15; level -= step) {
    const lines = contour(m, level);
    lines.forEach((line, k) => {
      let left = close * chance(seed, Math.round(level * 10), k);
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * cell;
        while (left <= long) {
          const t = left / Math.max(1e-9, long);
          let [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          const r = chance(Math.round(x * 97), Math.round(y * 97), seed);
          const [x0, y0] = [x, y];
          const target = level - step * (0.8 + 0.14 * r);
          let slope = 0;
          let far = 0;
          // Down the slope in small steps, to the next level or until it is flat.
          for (let n = 0; n < 9 && far * cell < 17; n++) {
            const gx = (heightAt(m, x + eps, y) - heightAt(m, x - eps, y)) / (2 * eps);
            const gy = (heightAt(m, x, y + eps) - heightAt(m, x, y - eps)) / (2 * eps);
            const g = Math.hypot(gx, gy);
            if (n === 0) slope = g;
            if (g < steep * 0.045) break;
            const go = Math.min(0.5, 2.2 / cell, Math.max(0.02, (heightAt(m, x, y) - target) / g));
            x -= (gx / g) * go;
            y -= (gy / g) * go;
            far += go;
            if (heightAt(m, x, y) <= target + 1e-3) break;
          }
          if (far * cell > 1.4) {
            const pen = Math.max(0, Math.min(PENS.length - 1, Math.floor((slope / steep) * 2.6 + 0.5 * r - 0.2)));
            strokes[pen]!.push(x0, y0, x, y);
          }
          left += close * (0.82 + 0.36 * r);
        }
        left -= long;
      }
    });
  }
  return { pens: PENS, strokes };
}

/** Metres from ring to ring on the map: a hill of forty metres gets eight of them and looks it beside one of three. */
const RING = 5;

/** What is left of a relief when gullies, terraces and the bumps of single houses are taken as one: how a hill looks from afar. */
function fromAfar(m: Heights): Heights {
  const r = Math.max(1, Math.round(Math.min(m.w, m.h) / 26));
  let z = Float64Array.from(m.relief);
  const blur = (dx: number, dy: number): void => {
    const out = new Float64Array(z.length);
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += z[Math.max(0, Math.min(m.h - 1, y + k * dy)) * m.w + Math.max(0, Math.min(m.w - 1, x + k * dx))]!;
        out[y * m.w + x] = sum / (2 * r + 1);
      }
    z = out;
  };
  for (let i = 0; i < 2; i++) {
    blur(1, 0);
    blur(0, 1);
  }
  return { w: m.w, h: m.h, relief: Array.from(z) };
}

/** A mound as a sign on the map: its true outline from above, small. In pixels around its middle, and how far it reaches from there. */
export function hillSign(m: Heights & { area: number }, pixels: number): { d: string; left: number; right: number; up: number; down: number } {
  const soft = fromAfar(m);
  const most = Math.max(...soft.relief);
  const tall = Math.max(...m.relief);
  const strokes: [number, number, number, number][] = [];
  const lengthOf = (line: readonly [number, number][]): number => line.reduce((n, p, i) => (i === 0 ? 0 : n + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1])), 0) * pixels;
  const top = soft.relief.indexOf(most);
  const summit: [number, number] = [(top % m.w) + 0.5, Math.floor(top / m.w) + 0.5];
  // The foot of the hill is where a line first runs all the way round its summit: lower ones wander off along the river.
  const round = (level: number): [number, number][] | undefined => contour(soft, level, 1).filter((l) => l[0]![0] === l.at(-1)![0] && l[0]![1] === l.at(-1)![1] && within(l, summit)).sort((p, q) => lengthOf(q) - lengthOf(p))[0];
  let foot = 0.25;
  while (foot < 0.86 && lengthOf(round(most * foot) ?? []) < 12) foot += 0.05;
  const rings = 1 + Math.floor(tall / RING);
  for (let ring = 0; ring < rings; ring++) {
    const line = round(most * (foot + ((0.95 - foot) * ring) / rings));
    if (!line) continue;
    let left = 1.1 * chance(ring, 5);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      const far = Math.hypot(b[0] - a[0], b[1] - a[1]) * pixels;
      while (left <= far) {
        const t = left / Math.max(1e-9, far);
        const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const gx = heightAt(soft, x + 0.5, y) - heightAt(soft, x - 0.5, y);
        const gy = heightAt(soft, x, y + 0.5) - heightAt(soft, x, y - 0.5);
        const g = Math.max(1e-6, Math.hypot(gx, gy));
        const reach = (3.2 + 1.8 * chance(Math.round(x * 31), Math.round(y * 31))) / pixels;
        strokes.push([x, y, x - (gx / g) * reach, y - (gy / g) * reach]);
        left += 2.6;
      }
      left -= far;
    }
  }
  // Under silt a town shows no height of its own. Then all there is to draw is how large the scatter of its sherds is.
  if (strokes.length === 0) {
    const r = Math.max(3.4, (Math.sqrt((m.area * 1e4) / Math.PI) / 20) * pixels);
    const n = Math.round((2 * Math.PI * r) / 2.6);
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + 0.4 * chance(i, 7))) / n;
      const far = r + 3 + 1.5 * chance(i, 8);
      strokes.push([m.w / 2 + (Math.cos(a) * r) / pixels, m.h / 2 + (Math.sin(a) * r) / pixels, m.w / 2 + (Math.cos(a) * far) / pixels, m.h / 2 + (Math.sin(a) * far) / pixels]);
    }
  }
  const xs = strokes.flatMap((s) => [s[0], s[2]]);
  const ys = strokes.flatMap((s) => [s[1], s[3]]);
  const [cx, cy] = strokes.length > 0 ? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] : [m.w / 2, m.h / 2];
  let d = '';
  let box = { left: 0, right: 0, up: 0, down: 0 };
  for (const [x0, y0, x1, y1] of strokes) {
    const p = [(x0 - cx) * pixels, (y0 - cy) * pixels, (x1 - cx) * pixels, (y1 - cy) * pixels];
    d += `M${p[0]!.toFixed(1)} ${p[1]!.toFixed(1)}L${p[2]!.toFixed(1)} ${p[3]!.toFixed(1)}`;
    box = { left: Math.max(box.left, -Math.min(p[0]!, p[2]!)), right: Math.max(box.right, p[0]!, p[2]!), up: Math.max(box.up, -Math.min(p[1]!, p[3]!)), down: Math.max(box.down, p[1]!, p[3]!) };
  }
  return { d, ...box };
}

function within(line: readonly [number, number][], [x, y]: [number, number]): boolean {
  let inside = false;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
