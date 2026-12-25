/** Ruins for commands, and how an excavator draws them: the section through a mound and the plan of a town. */
import { Noise3, Rng, clamp } from '../src/kernel/index.ts';
import { soilOf } from '../src/ruin/floors.ts';
import type { Country } from '../src/ruin/index.ts';
import type { QuarterKind, Soil } from '../src/ruin/types.ts';
import type { ObjectSpec } from '../src/view/tablet/types.ts';
import { makeRelief } from '../src/view/tablet/relief.ts';
import { plateOf, render } from '../src/view/tablet/software.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { encodePng, Raster, type Colour } from './raster.ts';

export const PAPER: Colour = [226, 231, 224];
export const INK: Colour = [28, 34, 32];
export const FAINT: Colour = [122, 134, 127];

const EARTH: Record<Soil, Colour> = {
  topsoil: [120, 122, 104],
  'brick earth': [206, 190, 160],
  'house earth': [196, 184, 158],
  'trodden earth': [184, 178, 160],
  rubbish: [168, 160, 138],
  'burnt debris': [178, 118, 92],
  'fallen walls': [214, 202, 176],
  rubble: [196, 196, 188],
  'clean fill': [220, 206, 172],
  'river silt': [204, 212, 206],
  'sea sand': [222, 214, 186],
  'blown sand': [232, 222, 190],
  'slope wash': [190, 186, 168],
  'volcanic ash': [150, 152, 156],
  'virgin soil': [216, 214, 196],
};

export const TINT: Record<QuarterKind, Colour> = {
  palace: [150, 74, 62], temple: [168, 126, 44], archive: [122, 60, 90], granary: [170, 150, 80], houses: [198, 190, 170], merchants: [92, 128, 150], market: [214, 206, 176], workshops: [140, 118, 96], street: [226, 220, 202], wall: [70, 74, 72], gate: [30, 34, 32],
  cemetery: [126, 148, 128], dump: [150, 142, 112], harbour: [98, 142, 160], open: [222, 214, 180],
};

/** A section along one row of squares. Heights are drawn larger than lengths, as is usual for low mounds. */
export function drawSection(c: Country, id: number, row: number, r: Raster, box: { x: number; y: number; w: number; h: number }): string {
  const m = c.mound(id);
  const { site, ground } = m;
  const { w, h } = site.plan;
  const n = w * h;
  const S = site.strata.length;
  const at = (s: number, x: number): number => site.thickness[s * n + row * w + x]!;
  let lo = w;
  let hi = 0;
  let deepest = 99;
  let highest = -99;
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let s = 0; s < S; s++) sum += at(s, x);
    if (ground.water[row * w + x]) continue;
    if (sum > 0.25) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  }
  if (hi < lo) return 'nothing in this row';
  lo = Math.max(0, lo - 1);
  hi = Math.min(w - 1, hi + 1);
  for (let x = lo; x <= hi; x++) {
    const g = ground.height[row * w + x]!;
    let sum = g;
    for (let s = 0; s < S; s++) sum += at(s, x);
    deepest = Math.min(deepest, g);
    highest = Math.max(highest, sum);
  }
  const px = box.w / (hi - lo + 1);
  const py = Math.min((box.h - 30) / (highest - deepest + 0.8), (px / 20) * 10);
  const foot = box.y + box.h - 14;
  const noise = new Noise3(Rng.of('section', id));
  const Y = (z: number): number => foot - (z - deepest + 0.5) * py;
  const cols = Math.floor(box.w);
  const line = new Float64Array(cols);
  const between = (list: (x: number) => number, i: number): number => {
    const x = i / px - 0.5;
    const a = Math.floor(x);
    const t = x - a;
    const p = (k: number): number => list(clamp(lo + k, lo, hi));
    return p(a) * (1 - t) + p(a + 1) * t;
  };
  for (let i = 0; i < cols; i++) line[i] = between((x) => ground.height[row * w + x]!, i);
  for (let i = 0; i < cols; i++) for (let y = Math.floor(Y(line[i]!)); y < foot; y++) r.dot(box.x + i, y, EARTH['virgin soil'], (i + y * 3) % 7 === 0 ? 0.35 : 1);
  const tops: { s: number; x: number; y: number; d: number }[] = [];
  for (let s = S - 2; s >= 0; s--) {
    const kind = site.strata[s]!.kind;
    let widest = 0;
    let where = -1;
    for (let i = 0; i < cols; i++) {
      const d = between((x) => at(s, x), i);
      if (d <= 0.004) continue;
      const q = row * w + clamp(lo + Math.floor(i / px), lo, hi);
      const soil = soilOf(m, s, q);
      const burnt = site.ash[s * n + q]!;
      const y0 = Y(line[i]! + d);
      const y1 = Y(line[i]!);
      const quarter = site.plan.squares[s * n + q]!;
      const built = quarter >= 0 && ['houses', 'palace', 'temple', 'merchants', 'workshops', 'archive', 'granary'].includes(site.plan.quarters[quarter]!.kind);
      const u = ((i / px) % 1) * 20;
      for (let y = Math.floor(y0); y < y1; y++) {
        const grain = 0.5 + 0.5 * noise.at(i / 5, y / 2.2, s * 3.1);
        const col = EARTH[soil];
        const k = 0.92 + 0.12 * grain;
        r.dot(box.x + i, y, [col[0] * k, col[1] * k, col[2] * k]);
        if (soil === 'burnt debris' && noise.at(i / 3, y / 1.6, 5 + s) > 0.45) r.dot(box.x + i, y, [44, 36, 34], 0.8);
        if ((soil === 'river silt' || soil === 'blown sand') && y % 3 === 0) r.dot(box.x + i, y, FAINT, 0.4);
        if (soil === 'rubble' && noise.at(i / 2.5, y / 2.5, 7 + s) > 0.35) r.dot(box.x + i, y, [120, 124, 120], 0.8);
      }
      // Ash lies on the floor below the debris.
      if (burnt > 0.25) for (let y = Math.floor(y1 - Math.min(3, (y1 - y0) * 0.3)); y < y1; y++) r.dot(box.x + i, y, [40, 32, 32], 0.85);
      if (kind === 'occupation' && built && y1 - y0 > 4) {
        const floors = Math.max(1, Math.round((site.strata[s]!.to - site.strata[s]!.from) / 28));
        for (let f = 0; f < floors; f++) r.dot(box.x + i, y1 - ((y1 - y0) * f) / floors, [96, 88, 70], 0.55);
        if ((u > 2 && u < 3.4) || (u > 11 && u < 12.2)) for (let y = Math.floor(y1 - (y1 - y0) * 0.75); y < y1; y++) r.dot(box.x + i, y, site.fabric === 'stone' ? [104, 108, 106] : [150, 124, 88], y % 3 === 0 ? 0.35 : 0.8);
      }
      if (i > 0) {
        const before = between((x) => at(s, x), i - 1);
        r.line(box.x + i - 1, Y(line[i - 1]!) - Math.max(0, before) * py, box.x + i, y0, INK, 0.7);
      }
      if (d > widest) [widest, where] = [d, i];
    }
    if (where >= 0) tops.push({ s, x: where, y: Y(line[where]! + widest / 2), d: widest });
    for (let i = 0; i < cols; i++) line[i] = line[i]! + Math.max(0, between((x) => at(s, x), i));
  }
  // Pits and trenches, from the level they were dug from.
  for (let x = lo; x <= hi; x++) {
    const q = row * w + x;
    if (ground.water[q]) continue;
    for (const cut of m.cuts(q)) {
      if (cut.kind === 'grave' || cut.kind === 'burrow') continue;
      let z = ground.height[q]!;
      for (let s = S - 1; s >= cut.from; s--) z += at(s, x) * (s === cut.from ? (cut.kind === 'robbers' ? 1 : 0.3) : 1);
      const wide = Math.max(3, Math.sqrt(cut.share) * px * (cut.kind === 'foundation' ? 0.5 : 0.9));
      const mid = box.x + (x - lo + 0.5) * px + (noise.at(x, cut.from, 3) * px) / 4;
      const pts: number[] = [];
      for (let k = 0; k <= 12; k++) {
        const t = (k / 12) * 2 - 1;
        pts.push(mid + (t * wide) / 2, Y(z) + (1 - t * t * t * t) * cut.depth * py);
      }
      r.polygon(pts, [...(EARTH[cut.kind === 'foundation' ? 'clean fill' : 'rubbish'] as [number, number, number]), 210]);
      r.polyline(pts, cut.kind === 'robbers' ? [150, 40, 30] : INK, 1);
    }
  }
  for (let i = 1; i < cols; i++) r.line(box.x + i - 1, Y(line[i - 1]!), box.x + i, Y(line[i]!), INK, 1.4);
  // Numbers of the strata, where they are thickest.
  const used: { x: number; y: number }[] = [];
  for (const t of tops) {
    if (t.d * py < 7) continue;
    let x = box.x + t.x;
    while (used.some((u) => Math.abs(u.x - x) < 16 && Math.abs(u.y - t.y) < 9)) x += 17;
    if (x > box.x + box.w - 14) continue;
    used.push({ x, y: t.y });
    const label = String(t.s);
    r.rect(x - 1, t.y - 5, label.length * 6 + 2, 11, [236, 239, 233, 200]);
    r.text(x, t.y - 5, label, INK);
  }
  // Scales: 100 m along, 1 m up.
  const m100 = (px / 20) * 100;
  for (let k = 0; k < 4; k++) r.rect(box.x + (k * m100) / 4, foot + 6, m100 / 4, 4, k % 2 ? PAPER : INK);
  r.polyline([box.x, foot + 6, box.x + m100, foot + 6, box.x + m100, foot + 10, box.x, foot + 10], INK, 1, true);
  r.text(box.x + m100 + 6, foot + 3, '100 m', INK);
  const up = Math.max(1, Math.round(28 / py));
  r.line(box.x - 8, foot, box.x - 8, foot - up * py, INK, 2);
  r.text(box.x - 26, foot - up * py - 12, `${up} m`, INK);
  return `row ${row}, squares ${lo} to ${hi}, heights drawn ${(py / (px / 20)).toFixed(1)} times too large`;
}

/** The plan of a town in one stratum. Returns the size of a square in pixels. */
export function drawPlan(c: Country, id: number, stratum: number, r: Raster, box: { x: number; y: number; size: number }, row = -1): number {
  const m = c.mound(id);
  const { plan } = m.site;
  const k = Math.max(3, Math.floor(box.size / Math.max(plan.w, plan.h)));
  const n = plan.w * plan.h;
  for (let y = 0; y < plan.h; y++)
    for (let x = 0; x < plan.w; x++) {
      const q = y * plan.w + x;
      const quarter = plan.squares[stratum * n + q]!;
      const at: [number, number] = [box.x + x * k, box.y + y * k];
      if (plan.water[q]) r.rect(at[0], at[1], k, k, plan.water[q] === 1 ? [168, 194, 206] : [146, 178, 196]);
      else if (quarter >= 0) r.rect(at[0], at[1], k - 1, k - 1, TINT[plan.quarters[quarter]!.kind]);
      if (m.bitten[q]) r.line(at[0], at[1] + k, at[0] + k, at[1], [90, 130, 150], 1);
    }
  if (row >= 0) {
    r.line(box.x - 6, box.y + (row + 0.5) * k, box.x + 4, box.y + (row + 0.5) * k, [150, 40, 30], 2);
    r.line(box.x + plan.w * k - 4, box.y + (row + 0.5) * k, box.x + plan.w * k + 6, box.y + (row + 0.5) * k, [150, 40, 30], 2);
  }
  r.polyline([box.x - 1, box.y - 1, box.x + plan.w * k, box.y - 1, box.x + plan.w * k, box.y + plan.h * k, box.x - 1, box.y + plan.h * k], FAINT, 1, true);
  return k;
}

/** A find under a lamp from the upper left. */
export function photograph(spec: ObjectSpec, file: string, width: number, height: number): void {
  const plate = plateOf(makeRelief(spec, { max: Math.max(width, height) }));
  const { data } = render(plate, { width, height, azimuth: 312, elevation: 30, mode: 'photo' });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, encodePng(width, height, Uint8Array.from(data)));
}
