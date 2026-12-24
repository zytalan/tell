/**
 * The piece that is left. The outline of a find is a polygon with a few corners; real breaks are rough at every scale.
 * The roughness is a displacement of the plane that depends only on the object and the place, so two pieces that were
 * one break along exactly the same line.
 */
import { clamp, clamp01, Rng } from '../../kernel/index.ts';
import { wobble, type Body, type Shape } from './body.ts';
import { addNoise, blurred, field, fillPolygon, pixelBox, seedOf } from './field.ts';
import type { Ground } from './ground.ts';
import type { Fabric, ObjectSpec } from './types.ts';

export interface Piece {
  /** Nothing is missing: only the object's own silhouette counts. */
  whole: boolean;
  /** Closed polygon in mm. It follows the breaks closely and swings wide around intact edges. */
  poly: number[];
  /** Segments of the polygon that are fracture, by index of their first point. */
  broken: Uint8Array;
  /** Visible width in mm of the fracture face along each segment, seen from straight above. */
  face: Float32Array;
}

/** How ragged a break is: size of the largest irregularities in mm, their amplitude, and the slope of the fracture face. */
const RAG: Record<Fabric, { cell: number; amp: number; face: number }> = {
  clay: { cell: 11, amp: 1.0, face: 0.42 },
  pottery: { cell: 13, amp: 0.55, face: 0.5 },
  limestone: { cell: 60, amp: 5, face: 0.3 },
  sandstone: { cell: 50, amp: 6, face: 0.4 },
  basalt: { cell: 60, amp: 4.5, face: 0.32 },
  diorite: { cell: 50, amp: 3.5, face: 0.3 },
  carnelian: { cell: 4, amp: 0.2, face: 0.3 },
  lapis: { cell: 4, amp: 0.25, face: 0.3 },
  chalcedony: { cell: 4, amp: 0.2, face: 0.3 },
  haematite: { cell: 4, amp: 0.25, face: 0.3 },
  steatite: { cell: 4, amp: 0.25, face: 0.3 },
  bronze: { cell: 9, amp: 0.9, face: 0.2 },
  lead: { cell: 8, amp: 1.1, face: 0.1 },
  silver: { cell: 5, amp: 0.3, face: 0.2 },
  gold: { cell: 5, amp: 0.2, face: 0.1 },
  bone: { cell: 14, amp: 0.9, face: 0.5 },
  wood: { cell: 9, amp: 1.2, face: 0.5 },
  papyrus: { cell: 7, amp: 1.1, face: 0 },
  skin: { cell: 12, amp: 1.2, face: 0 },
  leaf: { cell: 8, amp: 0.8, face: 0 },
};

export function pieceOf(spec: ObjectSpec, body: Body): Piece {
  const { width: W, height: H, outline } = spec;
  const S = Math.min(W, H);
  const seed = seedOf(Rng.of('object', spec.seed), 'break');
  const shape: Shape = { edge: 0, round: 0, crown: 0, rise: 0 };
  const inside = (x: number, y: number): number => {
    body.at(x, y, shape);
    return shape.edge;
  };
  const n = outline.length >> 1;
  const near = Math.max(1.2, S * 0.035);
  const intact = new Uint8Array(n);
  let all = true;
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    let deepest = -Infinity;
    for (let q = 0; q <= 6; q++) {
      const t = q / 6;
      deepest = Math.max(
        deepest,
        inside((outline[k * 2]! * (1 - t) + outline[m * 2]! * t) * W, (outline[k * 2 + 1]! * (1 - t) + outline[m * 2 + 1]! * t) * H),
      );
    }
    intact[k] = deepest < near ? 1 : 0;
    if (!intact[k]) all = false;
  }
  if (n < 3 || all) return { whole: true, poly: [], broken: new Uint8Array(0), face: new Float32Array(0) };

  const { cell, amp, face } = RAG[body.fabric];
  // Papyrus and wood tear fibre by fibre.
  const fibrous = body.fabric === 'papyrus' || body.fabric === 'wood' || body.fabric === 'leaf';
  const displace = (x: number, y: number): [number, number] => {
    let dx = 0;
    let dy = 0;
    let c = cell;
    let a = amp;
    for (let o = 0; o < 6; o++) {
      dx += a * wobble(seed + o * 2, x / c + 3.7, y / c);
      dy += a * wobble(seed + o * 2 + 1, x / c, y / c + 5.1);
      c *= 0.45;
      a *= 0.56;
    }
    if (fibrous) {
      dx += 1.5 * wobble(seed + 77, x / 9, y / 0.55) + 0.8 * wobble(seed + 78, x / 5, y / 0.22);
      dy *= 0.6;
    }
    return [x + dx, y + dy];
  };
  const swing = near * 3 + S * 0.12 + 4;
  const outward = (x: number, y: number): [number, number] => {
    const e = 0.02 * S;
    let gx = inside(x + e, y) - inside(x - e, y);
    let gy = inside(x, y + e) - inside(x, y - e);
    const g = Math.sqrt(gx * gx + gy * gy);
    if (g < 1e-6) {
      gx = W / 2 - x;
      gy = H / 2 - y;
    }
    const l = Math.max(1e-6, Math.sqrt(gx * gx + gy * gy));
    return [x - (gx / l) * swing, y - (gy / l) * swing];
  };

  const step = Math.max(0.35, S * 0.006);
  const poly: number[] = [];
  const broken: number[] = [];
  const push = (p: readonly [number, number], b: number): void => {
    poly.push(p[0], p[1]);
    broken.push(b);
  };
  for (let k = 0; k < n; k++) {
    const m = (k + 1) % n;
    const ax = outline[k * 2]! * W;
    const ay = outline[k * 2 + 1]! * H;
    const bx = outline[m * 2]! * W;
    const by = outline[m * 2 + 1]! * H;
    if (intact[k]) {
      const before = intact[(k + n - 1) % n];
      if (!before) push(displace(ax, ay), 1);
      push(outward(ax, ay), 0);
      push(outward(bx, by), intact[m] ? 0 : 1);
    } else {
      const parts = Math.max(1, Math.ceil(Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) / step));
      for (let q = 0; q < parts; q++) push(displace(ax + ((bx - ax) * q) / parts, ay + ((by - ay) * q) / parts), 1);
    }
  }

  // The fracture face leans one way or the other. Where it leans out from this piece, it leans in on its neighbour.
  const count = broken.length;
  let area = 0;
  for (let k = 0; k < count; k++) {
    const m = (k + 1) % count;
    area += poly[k * 2]! * poly[m * 2 + 1]! - poly[m * 2]! * poly[k * 2 + 1]!;
  }
  const turn = area > 0 ? 1 : -1;
  const width = new Float32Array(count);
  const lean = Math.max(8, cell * 1.6);
  for (let k = 0; k < count; k++) {
    const m = (k + 1) % count;
    const dx = poly[m * 2]! - poly[k * 2]!;
    const dy = poly[m * 2 + 1]! - poly[k * 2 + 1]!;
    const l = Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
    const x = poly[k * 2]!;
    const y = poly[k * 2 + 1]!;
    const vx = wobble(seed + 31, x / lean, y / lean) + 0.35 * wobble(seed + 33, x / (lean * 0.3), y / (lean * 0.3));
    const vy = wobble(seed + 32, x / lean, y / lean) + 0.35 * wobble(seed + 34, x / (lean * 0.3), y / (lean * 0.3));
    width[k] = clamp((0.85 * turn * (dy * vx - dx * vy)) / l + 0.2, 0.03, 1) * face * body.thickness;
  }
  // The direction jumps from one short segment to the next; the face does not.
  const span = Math.max(3, Math.round((face * body.thickness * 0.22 + 0.8) / step));
  return { whole: false, poly, broken: Uint8Array.from(broken), face: ringMean(ringMean(width, span), span) };
}

function ringMean(a: Float32Array, span: number): Float32Array {
  const n = a.length;
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let q = -span; q <= span; q++) s += a[(k + q + n * span) % n]!;
    out[k] = s / (2 * span + 1);
  }
  return out;
}

/** Bounding box in mm of what will be visible. */
export function boundsOf(spec: ObjectSpec, piece: Piece): [number, number, number, number] {
  if (piece.whole) return [0, 0, spec.width, spec.height];
  let ax = Infinity;
  let ay = Infinity;
  let bx = -Infinity;
  let by = -Infinity;
  for (let k = 0; k + 1 < piece.poly.length; k += 2) {
    const f = piece.face[k >> 1]!;
    ax = Math.min(ax, piece.poly[k]! - f);
    bx = Math.max(bx, piece.poly[k]! + f);
    ay = Math.min(ay, piece.poly[k + 1]! - f);
    by = Math.max(by, piece.poly[k + 1]! + f);
  }
  return [Math.max(0, ax), Math.max(0, ay), Math.min(spec.width, bx), Math.min(spec.height, by)];
}

/**
 * Break the finished object along the piece's outline: cut the mask, let the fracture face fall away where it leans
 * out, crumble the rim. `height` holds the whole object and is changed in place.
 */
export function fracture(g: Ground, piece: Piece, height: Float32Array, mask: Uint8Array, unit: number): void {
  const { f, body, bare, tex, wear } = g;
  const n = f.w * f.h;
  const inside = fillPolygon(f, piece.poly);
  const crumble = unit * (0.5 + 1.1 * g.spec.wear);
  const far = 1e6;
  const near = new Float32Array(n).fill(far);
  const which = new Int32Array(n).fill(-1);
  const count = piece.broken.length;
  // A pixel must meet its true nearest segment even when that one has a narrower face than its neighbours.
  const widest = piece.face.reduce((a, b) => Math.max(a, b), 0);
  for (let k = 0; k < count; k++) {
    if (!piece.broken[k]) continue;
    const m = (k + 1) % count;
    const x0 = piece.poly[k * 2]!;
    const y0 = piece.poly[k * 2 + 1]!;
    const dx = piece.poly[m * 2]! - x0;
    const dy = piece.poly[m * 2 + 1]! - y0;
    const l2 = dx * dx + dy * dy;
    const reach = Math.max(crumble * 1.6, Math.min(widest, piece.face[k]! * 1.5 + 1)) + 2 * f.mm;
    const box = pixelBox(f, Math.min(x0, x0 + dx) - reach, Math.min(y0, y0 + dy) - reach, Math.max(x0, x0 + dx) + reach, Math.max(y0, y0 + dy) + reach);
    if (!box) continue;
    for (let j = box[1]; j < box[3]; j++) {
      const py = f.y0 + (j + 0.5) * f.mm - y0;
      let p = j * f.w + box[0];
      for (let i = box[0]; i < box[2]; i++, p++) {
        const px = f.x0 + (i + 0.5) * f.mm - x0;
        const t = l2 > 0 ? clamp01((px * dx + py * dy) / l2) : 0;
        const ex = px - t * dx;
        const ey = py - t * dy;
        const d = ex * ex + ey * ey;
        if (d < near[p]!) {
          near[p] = d;
          which[p] = k;
        }
      }
    }
  }
  const rough = field(f);
  const s = seedOf(g.rng, 'fracture');
  const { cell, amp } = RAG[body.fabric];
  const a = Math.min(0.8, amp * 0.5) * Math.min(1, body.thickness / 5);
  addNoise(rough, f, s, cell * 0.3, cell * 0.3, a);
  addNoise(rough, f, s + 1, cell * 0.12, cell * 0.12, a * 0.55);
  addNoise(rough, f, s + 2, cell * 0.05, cell * 0.05, a * 0.3);
  addNoise(rough, f, s + 3, cell * 0.022, cell * 0.022, a * 0.13);
  // Each segment has a face of its own width. Far out only a few jutting corners are ever nearest, and the rim of the face would
  // climb in steps from one to the next: let the width change gradually, and the rim be as ragged as the rest.
  const lean = field(f);
  const known = field(f);
  for (let p = 0; p < n; p++) {
    if (which[p]! < 0) continue;
    lean[p] = piece.face[which[p]!]!;
    known[p] = 1;
  }
  const even = Math.max(widest * 0.16, 2 * f.mm) / f.mm;
  const sum = blurred(lean, f.w, f.h, even);
  const share = blurred(known, f.w, f.h, even);
  // Crumbs fall from the rim itself: how much is missing is a matter of the place along the break, not of the point behind it.
  const bite = new Float32Array(count);
  const wide = Math.max(crumble * 2.6, 4 * f.mm);
  const small = Math.max(crumble * 0.9, 2 * f.mm);
  for (let k = 0; k < count; k++) {
    const x = piece.poly[k * 2]!;
    const y = piece.poly[k * 2 + 1]!;
    bite[k] = 0.5 + 0.8 * wobble(s + 21, x / wide, y / wide) + 0.35 * wobble(s + 22, x / small, y / small);
  }
  const thin = body.thickness < 1.5;
  for (let p = 0; p < n; p++) {
    const k = which[p]!;
    if (k < 0) {
      if (!inside[p]) mask[p] = 0;
      continue;
    }
    const d = Math.sqrt(near[p]!);
    const usual = share[p]! > 1e-3 ? sum[p]! / share[p]! : piece.face[k]!;
    const width = Math.max(usual * 0.3, usual + rough[p]! * 1.3 * Math.min(1, usual / (a * 4)));
    // The rim has lost crumbs, more where wear has worked at it.
    const crumbs = crumble * Math.max(0.12, bite[k]! + (0.12 * rough[p]!) / a) * (0.6 + 0.8 * wear[p]!);
    if (inside[p]) {
      if (thin) {
        mask[p] = mask[p]! * clamp01(d / f.mm + 0.5);
        continue;
      }
      if (usual < f.mm) mask[p] = mask[p]! * clamp01(d / f.mm + 0.5);
      const lost = crumbs - d;
      if (lost > 0) {
        const z = Math.min(lost * 1.2, unit * 1.6);
        if (g.r[p]! > -z) {
          height[p] = height[p]! - z - g.r[p]!;
          bare[p] = Math.max(bare[p]!, Math.min(1, lost / (0.5 * unit)));
        }
      }
      continue;
    }
    const cover = clamp01((width - d) / f.mm + 0.5);
    mask[p] = mask[p]! * cover;
    if (cover === 0) continue;
    const t = width > 0 ? Math.min(1, d / width) : 1;
    const drop = Math.min(body.thickness * 0.7, width * 1.25);
    // The cuts are printed only on the skin: the face below it starts from the bare body.
    // It begins where the crumbled rim ends, or there would be a ridge between them that catches the light.
    height[p] = height[p]! - g.r[p]! - tex[p]! - Math.min(crumbs * 1.2, unit * 1.6) - drop * t * (0.6 + 0.4 * t) + rough[p]! * Math.min(1.3, t * 3);
    tex[p] = rough[p]! * 0.3;
    g.r[p] = 0;
    bare[p] = 1;
    g.dirt[p] = 0;
    g.ink[p] = 0;
    g.core[p] = Math.max(0.02, t);
  }
}
