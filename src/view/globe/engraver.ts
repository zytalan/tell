/**
 * Cuts the plate of a map: land, shore, rivers, and the strokes that stand for mountains, sand and marsh. All of it is
 * geometry on the unit sphere, made for one scale; a plate for the whole globe is made once, finer ones for the part that is
 * looked at closely.
 *
 * Mountains are drawn with hachures: short strokes down the slope, closer and thicker where it is steep, and thicker again
 * on the sides that turn away from a lamp in the north-west. Crests stay white because the ground is level there.
 */
import { chance, coverOf, frameAt, noise, type Terrain } from './terrain.ts';

/** A round piece of the sphere. `cos` is that of its angular radius; -1 is the whole globe. */
export interface Cap {
  x: number;
  y: number;
  z: number;
  cos: number;
}

export interface Engraving {
  cap: Cap;
  kmPerPixel: number;
  /** Corners of triangles, x y z. */
  land: Float32Array;
  /** Pieces of the coast: from, to; x y z each. Land is on the left. */
  shore: Float32Array;
  /** Pieces of lines that change their width: x y z and width in pixels at each end. */
  rivers: Float32Array;
  strokes: Float32Array;
}

/** A list of numbers that grows without making the engine think about it. */
class Column {
  data: Float32Array;
  size = 0;
  constructor(room: number) {
    this.data = new Float32Array(room);
  }
  room(n: number): void {
    if (this.size + n <= this.data.length) return;
    const more = new Float32Array(Math.max(this.data.length * 2, this.size + n));
    more.set(this.data);
    this.data = more;
  }
  done(): Float32Array {
    return this.data.slice(0, this.size);
  }
}

/** How far the hand of the engraver may push the shore between two cells. */
const WAVER = 0.34;
/** Slopes in metres per kilometre: where hachures begin, and where they are as dense as they get. */
const GENTLE = 3.4;
const STEEP = 17;

const smooth = (x: number, a: number, b: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function engrave(t: Terrain, cap: Cap, kmPerPixel: number): Engraving {
  const { ground: g } = t;
  const inside = (i: number): boolean => cap.cos <= -1 || g.x[i]! * cap.x + g.y[i]! * cap.y + g.z[i]! * cap.z >= cap.cos;
  const { land, shore } = coasts(t, inside, kmPerPixel);
  return { cap, kmPerPixel, land, shore, rivers: rivers(t, inside, kmPerPixel), strokes: strokes(t, inside, kmPerPixel) };
}

/** Land as triangles and its edge as a line. Triangles that the shore crosses are cut up finely and the line wavers in them. */
function coasts(t: Terrain, inside: (i: number) => boolean, kmPerPixel: number): { land: Float32Array; shore: Float32Array } {
  const { triangles: tri, shore: level } = t;
  const { x, y, z, radiusKm } = t.ground;
  const spacing = radiusKm * Math.sqrt((4 * Math.PI) / t.count);
  const n = Math.max(3, Math.min(24, Math.round(spacing / (5.5 * kmPerPixel))));
  const land = new Column(1 << 20);
  const line = new Column(1 << 18);
  const row = (n + 1) * (n + 1);
  const px = new Float32Array(row);
  const py = new Float32Array(row);
  const pz = new Float32Array(row);
  const pv = new Float32Array(row);
  const at = (i: number, j: number): number => i * (n + 1) + j;
  /** Longest wave of the shore, as a number of waves around one radian: some 95 km. */
  const base = radiusKm / 95;
  const octaves = Math.max(2, Math.min(5, Math.round(Math.log2(95 / (spacing / n))) + 1));

  const put = (c: Column, k: number): void => {
    c.data[c.size++] = px[k]!;
    c.data[c.size++] = py[k]!;
    c.data[c.size++] = pz[k]!;
  };
  /** The point between two corners where the water stands. */
  const cross = (a: number, b: number): [number, number, number] => {
    const s = pv[a]! / (pv[a]! - pv[b]!);
    return [px[a]! + (px[b]! - px[a]!) * s, py[a]! + (py[b]! - py[a]!) * s, pz[a]! + (pz[b]! - pz[a]!) * s];
  };
  const lay = (c: Column, p: readonly number[]): void => {
    c.data[c.size++] = p[0]!;
    c.data[c.size++] = p[1]!;
    c.data[c.size++] = p[2]!;
  };
  const cut = (a: number, b: number, c: number): void => {
    const wetA = pv[a]! < 0;
    const wetB = pv[b]! < 0;
    const wetC = pv[c]! < 0;
    const wet = Number(wetA) + Number(wetB) + Number(wetC);
    if (wet === 3) return;
    land.room(18);
    if (wet === 0) {
      put(land, a);
      put(land, b);
      put(land, c);
      return;
    }
    // Turn the triangle until the corner that stands alone comes first.
    const alone = wet === 1 ? (wetA ? 0 : wetB ? 1 : 2) : !wetA ? 0 : !wetB ? 1 : 2;
    const [p, q, r] = alone === 0 ? [a, b, c] : alone === 1 ? [b, c, a] : [c, a, b];
    const u = cross(p, q);
    const v = cross(p, r);
    line.room(6);
    if (wet === 2) {
      put(land, p);
      lay(land, u);
      lay(land, v);
      lay(line, u);
      lay(line, v);
    } else {
      put(land, q);
      put(land, r);
      lay(land, u);
      lay(land, u);
      put(land, r);
      lay(land, v);
      lay(line, v);
      lay(line, u);
    }
  };

  for (let k = 0; k < tri.length; k += 3) {
    const a = tri[k]!;
    const b = tri[k + 1]!;
    const c = tri[k + 2]!;
    if (!inside(a) && !inside(b) && !inside(c)) continue;
    const fa = level[a]!;
    const fb = level[b]!;
    const fc = level[c]!;
    if (fa < 0 && fb < 0 && fc < 0) continue;
    if (fa > 0 && fb > 0 && fc > 0) {
      land.room(9);
      for (const i of [a, b, c]) {
        land.data[land.size++] = x[i]!;
        land.data[land.size++] = y[i]!;
        land.data[land.size++] = z[i]!;
      }
      continue;
    }
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const wb = i / n;
        const wc = j / n;
        const wa = 1 - wb - wc;
        const qx = x[a]! * wa + x[b]! * wb + x[c]! * wc;
        const qy = y[a]! * wa + y[b]! * wb + y[c]! * wc;
        const qz = z[a]! * wa + z[b]! * wb + z[c]! * wc;
        const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz);
        const o = at(i, j);
        px[o] = qx * l;
        py[o] = qy * l;
        pz[o] = qz * l;
        // Nothing moves at the cells themselves: there it is known whether the ground is dry.
        const free = Math.min(1, (1 - Math.max(wa, wb, wc)) * 2.3);
        let push = 0;
        if (free > 0) {
          let f = base;
          let h = 0.62;
          for (let q = 0; q < octaves; q++) {
            push += h * noise(px[o]! * f, py[o]! * f, pz[o]! * f);
            f *= 2.03;
            h *= 0.6;
          }
        }
        pv[o] = fa * wa + fb * wb + fc * wc + WAVER * free * Math.max(-1, Math.min(1, push * 1.5));
        if (pv[o] === 0) pv[o] = 1e-6;
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n - i; j++) {
        cut(at(i, j), at(i + 1, j), at(i, j + 1));
        if (j < n - i - 1) cut(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      }
  }
  return { land: land.done(), shore: line.done() };
}

/** Width of a river in pixels on the smallest map, by cubic metres a second. */
export const riverWidth = (flow: number): number => 0.3 + 1.15 * Math.max(0, (Math.log10(Math.max(1, flow)) - 2) / 1.9) ** 1.25;

function rivers(t: Terrain, inside: (i: number) => boolean, kmPerPixel: number): Float32Array {
  const { riverStart, riverCells, riverFlow, radiusKm } = t.ground;
  const { place } = t;
  const out = new Column(1 << 18);
  const spacing = radiusKm * Math.sqrt((4 * Math.PI) / t.count);
  const steps = Math.max(3, Math.min(18, Math.round(spacing / (5 * kmPerPixel))));
  // Bends smaller than the grid, as soon as the map is large enough to show them.
  const bend = kmPerPixel < 4 ? 6 / radiusKm : 0;
  const wave = radiusKm / 38;
  const point = (from: number, to: number, k: number): [number, number, number] => {
    const c = riverCells[Math.max(from, Math.min(to - 1, k))]! * 3;
    return [place[c]!, place[c + 1]!, place[c + 2]!];
  };
  for (let r = 0; r + 1 < riverStart.length; r++) {
    const from = riverStart[r]!;
    const to = riverStart[r + 1]!;
    for (let k = from; k + 1 < to; k++) {
      if (!inside(riverCells[k]!) && !inside(riverCells[k + 1]!)) continue;
      const p0 = point(from, to, k - 1);
      const p1 = point(from, to, k);
      const p2 = point(from, to, k + 1);
      const p3 = point(from, to, k + 2);
      // A spring is thin whatever comes together below it.
      const young = (at: number): number => Math.min(1, 0.45 + 0.2 * (at - from));
      const w1 = riverWidth(riverFlow[k]!) * young(k);
      const w2 = riverWidth(riverFlow[k + 1]!) * young(k + 1);
      let last: [number, number, number] | undefined;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const u2 = u * u;
        const u3 = u2 * u;
        const here: [number, number, number] = [0, 0, 0];
        for (let a = 0; a < 3; a++)
          here[a] = 0.5 * (2 * p1[a]! + (p2[a]! - p0[a]!) * u + (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * u2 + (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * u3);
        if (bend > 0) {
          const [hx, hy, hz] = here;
          here[0] += bend * noise(hx * wave, hy * wave, hz * wave + 7.3);
          here[1] += bend * noise(hx * wave + 3.1, hy * wave, hz * wave);
          here[2] += bend * noise(hx * wave, hy * wave + 5.7, hz * wave);
        }
        const l = 1 / Math.hypot(...here);
        for (let a = 0; a < 3; a++) here[a] = here[a]! * l;
        if (last) {
          out.room(8);
          const wa = w1 + (w2 - w1) * ((s - 1) / steps);
          const wb = w1 + (w2 - w1) * u;
          out.data.set([...last, wa, ...here, wb], out.size);
          out.size += 8;
        }
        last = here;
      }
    }
  }
  return out.done();
}

/** Strokes that lie on the plate so far, to keep the next one at a distance. A table of buckets, each a chain. */
class Neat {
  private readonly head = new Int32Array(1 << 17).fill(-1);
  private next = new Int32Array(1 << 15);
  /** Middle, direction, half length. */
  private at = new Float32Array(7 << 15);
  private n = 0;
  constructor(private readonly bucket: number) {}

  private slot(ix: number, iy: number, iz: number): number {
    let h = Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791);
    h ^= h >>> 13;
    return h & 0x1ffff;
  }

  /** Whether a stroke would come closer to another than `side` beside it, or touch it at its ends. */
  crowds(x: number, y: number, z: number, dx: number, dy: number, dz: number, half: number, side: number): boolean {
    const { bucket, at } = this;
    const ix = Math.floor(x / bucket);
    const iy = Math.floor(y / bucket);
    const iz = Math.floor(z / bucket);
    for (let a = ix - 1; a <= ix + 1; a++)
      for (let b = iy - 1; b <= iy + 1; b++)
        for (let c = iz - 1; c <= iz + 1; c++)
          for (let k = this.head[this.slot(a, b, c)]!; k >= 0; k = this.next[k]!) {
            const o = k * 7;
            const ex = x - at[o]!;
            const ey = y - at[o + 1]!;
            const ez = z - at[o + 2]!;
            const along = ex * (dx + at[o + 3]!) * 0.5 + ey * (dy + at[o + 4]!) * 0.5 + ez * (dz + at[o + 5]!) * 0.5;
            if (Math.abs(along) > half + at[o + 6]!) continue;
            if (ex * ex + ey * ey + ez * ez - along * along < side * side) return true;
          }
    return false;
  }

  lay(x: number, y: number, z: number, dx: number, dy: number, dz: number, half: number): void {
    if (this.n === this.next.length) {
      const next = new Int32Array(this.n * 2);
      next.set(this.next);
      this.next = next;
      const at = new Float32Array(this.n * 14);
      at.set(this.at);
      this.at = at;
    }
    const s = this.slot(Math.floor(x / this.bucket), Math.floor(y / this.bucket), Math.floor(z / this.bucket));
    this.at.set([x, y, z, dx, dy, dz, half], this.n * 7);
    this.next[this.n] = this.head[s]!;
    this.head[s] = this.n++;
  }
}

function strokes(t: Terrain, inside: (i: number) => boolean, kmPerPixel: number): Float32Array {
  const { triangles: tri, shore, climb } = t;
  const { x, y, z, biome, radiusKm } = t.ground;
  const out = new Column(1 << 19);
  /** One pixel of the finished map, on the unit sphere. */
  const pixel = kmPerPixel / radiusKm;
  const slopes = new Neat(8.5 * pixel);
  const sand = new Neat(8.5 * pixel);
  const spacing = Math.sqrt((4 * Math.PI) / t.count);
  const area = (spacing * spacing) / 2 / (pixel * pixel);
  const steep = new Float32Array(t.count);
  for (let i = 0; i < t.count; i++) steep[i] = Math.hypot(climb[i * 3]!, climb[i * 3 + 1]!, climb[i * 3 + 2]!);

  // Ridges and gullies too small for the grid: only where the map is large enough to have room for them.
  const waves: number[] = [];
  for (let km = 62; km > 24 * kmPerPixel; km /= 2.1) waves.push(radiusKm / km);

  const put = (ax: number, ay: number, az: number, wa: number, bx: number, by: number, bz: number, wb: number): void => {
    out.room(8);
    const d = out.data;
    let o = out.size;
    d[o++] = ax;
    d[o++] = ay;
    d[o++] = az;
    d[o++] = wa;
    d[o++] = bx;
    d[o++] = by;
    d[o++] = bz;
    d[o++] = wb;
    out.size = o;
  };

  for (let k = 0; k < tri.length; k += 3) {
    const a = tri[k]!;
    const b = tri[k + 1]!;
    const c = tri[k + 2]!;
    if (shore[a]! < 0 && shore[b]! < 0 && shore[c]! < 0) continue;
    if (!inside(a) && !inside(b) && !inside(c)) continue;
    const hills = Math.max(steep[a]!, steep[b]!, steep[c]!) > GENTLE;
    const covers = [coverOf(biome[a]!), coverOf(biome[b]!), coverOf(biome[c]!)];
    const dry = covers.filter((v) => v === 'desert').length;
    const marsh = covers.filter((v) => v === 'marsh').length;
    if (!hills && dry === 0 && marsh === 0) continue;
    const tries = hills ? area / 3.4 : area / 7;
    const whole = Math.floor(tries + chance(k, 11));
    for (let q = 0; q < whole; q++) {
      let wb = chance(k, 100 + q * 3);
      let wc = chance(k, 101 + q * 3);
      if (wb + wc > 1) {
        wb = 1 - wb;
        wc = 1 - wc;
      }
      const wa = 1 - wb - wc;
      if (shore[a]! * wa + shore[b]! * wb + shore[c]! * wc < 0.1) continue;
      let px = x[a]! * wa + x[b]! * wb + x[c]! * wc;
      let py = y[a]! * wa + y[b]! * wb + y[c]! * wc;
      let pz = z[a]! * wa + z[b]! * wb + z[c]! * wc;
      const l = 1 / Math.sqrt(px * px + py * py + pz * pz);
      px *= l;
      py *= l;
      pz *= l;
      let gx = climb[a * 3]! * wa + climb[b * 3]! * wb + climb[c * 3]! * wc;
      let gy = climb[a * 3 + 1]! * wa + climb[b * 3 + 1]! * wb + climb[c * 3 + 1]! * wc;
      let gz = climb[a * 3 + 2]! * wa + climb[b * 3 + 2]! * wb + climb[c * 3 + 2]! * wc;
      const rough = steep[a]! * wa + steep[b]! * wb + steep[c]! * wc;
      if (waves.length > 0 && rough > GENTLE * 0.7) {
        const e = 1e-4;
        for (const f of waves) {
          const h = noise(px * f, py * f, pz * f);
          const d = (0.62 * rough * -Math.sign(h)) / e;
          gx += d * (noise((px + e / f) * f, py * f, pz * f) - h);
          gy += d * (noise(px * f, (py + e / f) * f, pz * f) - h);
          gz += d * (noise(px * f, py * f, (pz + e / f) * f) - h);
        }
        // Back into the ground: noise knows nothing of the sphere.
        const up = gx * px + gy * py + gz * pz;
        gx -= up * px;
        gy -= up * py;
        gz -= up * pz;
      }
      const slope = Math.sqrt(gx * gx + gy * gy + gz * gz);
      if (slope > GENTLE) {
        const s = smooth(slope, GENTLE, STEEP);
        const dx = -gx / slope;
        const dy = -gy / slope;
        const dz = -gz / slope;
        const half = (2.5 + 1.3 * s + 0.8 * chance(k, 102 + q * 3)) * pixel;
        const side = (3.1 - 1.15 * s) * pixel;
        if (slopes.crowds(px, py, pz, dx, dy, dz, half + 0.35 * pixel, side)) continue;
        slopes.lay(px, py, pz, dx, dy, dz, half + 0.35 * pixel);
        // Away from a lamp in the north-west: 1; towards it: 0.
        const [e, n] = frameAt(px, py, pz);
        const east = dx * e[0] + dy * e[1] + dz * e[2];
        const north = dx * n[0] + dy * n[1] + dz * n[2];
        const shade = 0.5 + 0.5 * (0.7071 * east - 0.7071 * north);
        const w = (0.34 + 0.72 * s) * (0.55 + 0.85 * shade);
        put(px - dx * half, py - dy * half, pz - dz * half, w, px + dx * half, py + dy * half, pz + dz * half, w * 0.42);
      } else if (dry > 0 && (dry === 3 || chance(k, 104 + q * 3) * 3 < dry)) {
        // Sand lies in drifts: here close, there thin.
        const drift = 0.5 + 0.5 * noise(px * 34, py * 34, pz * 34);
        const side = (3.6 + 3.4 * drift) * pixel;
        if (sand.crowds(px, py, pz, 0, 0, 0, side, side)) continue;
        sand.lay(px, py, pz, 0, 0, 0, side * 0.2);
        const w = 0.75 + 0.35 * chance(k, 105 + q * 3);
        put(px, py, pz, w, px, py, pz, w);
      } else if (marsh > 0 && (marsh === 3 || chance(k, 104 + q * 3) * 3 < marsh)) {
        const [e] = frameAt(px, py, pz);
        const half = 2.3 * pixel;
        if (sand.crowds(px, py, pz, e[0], e[1], e[2], half + 0.7 * pixel, 2.7 * pixel)) continue;
        sand.lay(px, py, pz, e[0], e[1], e[2], half + 0.7 * pixel);
        put(px - e[0] * half, py - e[1] * half, pz - e[2] * half, 0.5, px + e[0] * half, py + e[1] * half, pz + e[2] * half, 0.5);
      }
    }
  }
  return out.done();
}
