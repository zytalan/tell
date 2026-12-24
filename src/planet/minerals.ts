/**
 * Ores, stones and salts where the ground would have made them.
 *
 * Scarcity is the point: copper is in several belts, tin in a few small districts far from most of it, and lapis in one
 * or two valleys on the whole planet. Whoever wants bronze has to deal with strangers.
 */
import { DEG, Noise3, clamp, clamp01, dexp, smoothstep, type Rng } from '../kernel/index.ts';
import type { Climate } from './climate.ts';
import { B, type Country } from './country.ts';
import { distanceKm, spacingKm, within } from './grid.ts';
import type { Tectonics } from './tectonics.ts';
import type { CellId, Deposit, GeoGrid, Landmark, Mineral } from './types.ts';
import type { Drainage } from './water.ts';

export interface MineralInput {
  grid: GeoGrid;
  height: ArrayLike<number>;
  land: Uint8Array;
  rugged: Float32Array;
  climate: Climate;
  country: Country;
  water: Drainage;
  tect: Tectonics;
  landmarks: Landmark[];
  rng: Rng;
}

/** Finds grouped into districts: each lies within `km` of another of its group. The richest group comes first. */
export function clusters(grid: GeoGrid, finds: readonly Deposit[], km: number): Deposit[][] {
  let out: Deposit[][] = [];
  for (const d of finds) {
    const near = out.filter((g) => g.some((o) => distanceKm(grid, o.cell, d.cell) < km));
    out = out.filter((g) => !near.includes(g));
    out.push([...near.flat(), d]);
  }
  const wealth = (g: Deposit[]): number => g.reduce((s, d) => s + d.richness, 0);
  return out.sort((a, b) => wealth(b) - wealth(a) || a[0]!.cell - b[0]!.cell);
}

export function placeDeposits(input: MineralInput): Deposit[] {
  const { grid, height, land, rugged, climate, country, water, tect, landmarks, rng } = input;
  const { count, x, y, z, lat } = grid;
  const { temp, rain, thirst } = climate;
  const { biome } = country;
  const step = spacingKm(grid);
  const out: Deposit[] = [];

  const usable = new Uint8Array(count);
  for (let i = 0; i < count; i++) usable[i] = land[i] && water.lakeAt[i]! < 0 && biome[i] !== B.ice ? 1 : 0;
  const wet = (i: CellId): number => rain[i]! / Math.max(120, thirst[i]!);
  const arid = (i: CellId): number => 1 - smoothstep(wet(i), 0.15, 0.5);
  const lowland = (i: CellId): number => (1 - smoothstep(rugged[i]!, 40, 260)) * (1 - smoothstep(height[i]!, 350, 1100));

  /**
   * Picks the best cells of a favourable field. Each mineral has its own grain of luck in the rock, so that belts are rich in
   * some places and barren in others. `apart` keeps separate finds from crowding into one spot.
   */
  const place = (
    mineral: Mineral,
    n: number,
    apart: number,
    favour: (i: CellId) => number,
    floor = 0.12,
  ): Deposit[] => {
    const noise = new Noise3(rng.fork('ore', mineral));
    const toss = rng.fork('luck', mineral);
    const found: { cell: CellId; score: number }[] = [];
    for (let i = 0; i < count; i++) {
      const luck = toss.float();
      if (!usable[i]) continue;
      const f = favour(i);
      if (f <= 0) continue;
      const vein = 0.5 + 0.5 * noise.fbm(x[i]! * 6, y[i]! * 6, z[i]! * 6, 3);
      const s = f * (0.35 + 0.9 * vein) * (0.7 + 0.3 * luck);
      if (s > floor) found.push({ cell: i, score: s });
    }
    found.sort((a, b) => b.score - a.score || a.cell - b.cell);
    const taken: Deposit[] = [];
    for (const c of found) {
      if (taken.length >= n) break;
      if (taken.some((d) => distanceKm(grid, d.cell, c.cell) < apart)) continue;
      taken.push({ mineral, cell: c.cell, richness: clamp01(0.25 + 0.75 * clamp(c.score, 0, 1)) });
    }
    out.push(...taken);
    return taken;
  };

  const volcanoes = landmarks.filter((l) => l.kind === 'volcano');
  const dice = (name: string, i: CellId): number => rng.fork(name, i).float();

  // ---- the metals of the first ages ---------------------------------------------------------------------------------------
  const copper = place('copper', 34, 130, (i) => 0.95 * tect.arc[i]! + 0.45 * tect.old[i]! + 0.4 * tect.rift[i]!, 0.2);
  for (const c of copper) {
    // Ore weathers green where the air is dry, and blue-green where it is driest.
    if (dice('green crust', c.cell) < 0.25 + 0.5 * arid(c.cell)) out.push({ mineral: 'malachite', cell: c.cell, richness: c.richness * 0.8 });
    if (arid(c.cell) > 0.5 && dice('turquoise', c.cell) < 0.4) out.push({ mineral: 'turquoise', cell: c.cell, richness: 0.3 + 0.5 * c.richness });
  }
  placeTin();
  place('gold', 26, 170, (i) => 0.5 * tect.collision[i]! + 0.45 * tect.arc[i]! + 0.55 * tect.old[i]! + 0.35 * placer(i));
  const silver = place('silver', 14, 260, (i) => 0.75 * tect.arc[i]! + 0.35 * tect.collision[i]! + 0.3 * tect.rift[i]!, 0.2);
  for (const s of silver) out.push({ mineral: 'lead', cell: s.cell, richness: clamp01(s.richness + 0.15) });
  place('lead', 14, 260, (i) => 0.5 * tect.old[i]! + 0.35 * tect.collision[i]! + 0.25 * lowland(i));
  place('iron', 70, 190, (i) => 0.45 + 0.35 * tect.old[i]! + 0.25 * smoothstep(rugged[i]!, 30, 200) + (biome[i] === B.wetland || biome[i] === B.taiga ? 0.25 : 0));

  // ---- fire's gifts ------------------------------------------------------------------------------------------------------------
  for (const v of volcanoes) {
    const c = v.centre;
    const r = rng.fork('fire', c);
    if (r.chance(0.62)) out.push({ mineral: 'obsidian', cell: c, richness: 0.35 + 0.6 * r.float() });
    if (r.chance(v.traits.includes('smoke') ? 0.7 : 0.25)) out.push({ mineral: 'sulphur', cell: c, richness: 0.35 + 0.6 * r.float() });
  }
  place('cinnabar', 9, 520, (i) => 0.8 * tect.volcanic[i]! + 0.25 * tect.collision[i]!);
  place('orpiment', 9, 520, (i) => 0.75 * tect.volcanic[i]! + 0.3 * tect.rift[i]!);

  // ---- stones --------------------------------------------------------------------------------------------------------------------
  place('lapis', rng.fork('lapis').chance(0.55) ? 2 : 1, 2600, (i) => tect.collision[i]! * smoothstep(height[i]!, 1200, 2800), 0.05);
  place('jade', 5, 900, (i) => 0.7 * tect.collision[i]! + 0.35 * tect.arc[i]!);
  place('marble', 20, 330, (i) => 0.6 * tect.collision[i]! + 0.65 * tect.old[i]!);
  place('carnelian', 11, 600, (i) => arid(i) * (0.35 + 0.5 * tect.volcanic[i]! + 0.3 * tect.old[i]!));
  place('flint', 34, 260, (i) => lowland(i) * smoothstep(tect.crust[i]!, 0.5, 0.65) * (1 - tect.volcanic[i]!) * (1 - 0.5 * smoothstep(tect.crust[i]!, 0.85, 1)));
  place('alabaster', 14, 420, (i) => arid(i) * lowland(i) * 0.8);
  // Red earth is wherever iron has weathered. The good beds are spaced so that nobody lives far from one.
  place('ochre', Infinity, 640, (i) => 0.4 + 0.35 * arid(i) + 0.2 * smoothstep(temp[i]!, 12, 24), 0);

  // ---- salt, pitch, amber ----------------------------------------------------------------------------------------------------------
  for (const s of water.sinks) if (usable[s]) out.push({ mineral: 'salt', cell: s, richness: 0.5 + 0.4 * dice('pan', s) });
  for (const l of water.lakes) {
    if (!l.salt) continue;
    const shore = within(grid, l.cells[0]!, 2.2 * step).find((c) => usable[c]);
    if (shore !== undefined) out.push({ mineral: 'salt', cell: shore, richness: 0.6 + 0.4 * dice('shore', shore) });
  }
  place('salt', 24, 330, (i) => (country.coastal[i] ? arid(i) * smoothstep(temp[i]!, 12, 20) : 0) + 0.32 * lowland(i) * arid(i) + 0.3 * tect.rift[i]!);
  place('bitumen', 9, 520, (i) => lowland(i) * (0.35 + nearCollision(i)) * 0.8);
  place('amber', 8, 420, (i) => (country.coastal[i] ? dexp(-((Math.abs(lat[i]! / DEG) - 54) * (Math.abs(lat[i]! / DEG) - 54)) / 60) * (1 - smoothstep(temp[i]!, 7, 11)) : 0), 0.1);

  return out.sort((a, b) => a.cell - b.cell || (a.mineral < b.mineral ? -1 : a.mineral > b.mineral ? 1 : 0));

  /** Rivers wash gold out of the mountains and drop it at their foot. */
  function placer(i: CellId): number {
    return smoothstep(water.discharge[i]!, 150, 900) * smoothstep(rugged[i]!, 90, 260) * (1 - smoothstep(rugged[i]!, 420, 700));
  }

  /** Oil gathers in the sagging foreland in front of a young range. */
  function nearCollision(i: CellId): number {
    return clamp01(2.2 * tect.collision[i]!) * (1 - smoothstep(tect.collision[i]!, 0.3, 0.6));
  }

  /** Tin comes with old granite. It is laid down in a few districts, and never next to the greatest copper belt. */
  function placeTin(): void {
    const r = rng.fork('tin');
    const districts = r.between(3, 5);
    const greatBelt = clusters(grid, copper, 400)[0] ?? [];
    const noise = new Noise3(r.fork('granite'));
    const found: { cell: CellId; score: number }[] = [];
    for (let i = 0; i < count; i++) {
      if (!usable[i]) continue;
      const f = 0.8 * tect.old[i]! + 0.55 * tect.collision[i]! + 0.12 * tect.arc[i]! + 0.03 * smoothstep(rugged[i]!, 60, 250);
      if (f < 0.03) continue;
      let near = Infinity;
      for (const o of greatBelt) near = Math.min(near, distanceKm(grid, o.cell, i));
      if (near < 900) continue;
      let any = Infinity;
      for (const o of copper) any = Math.min(any, distanceKm(grid, o.cell, i));
      const s = f * (0.3 + 0.7 * (0.5 + 0.5 * noise.fbm(x[i]! * 4, y[i]! * 4, z[i]! * 4, 3))) * (0.25 + 0.75 * smoothstep(any, 150, 700));
      found.push({ cell: i, score: s });
    }
    found.sort((a, b) => b.score - a.score || a.cell - b.cell);
    const centres: CellId[] = [];
    for (const f of found) {
      if (centres.length >= districts) break;
      if (centres.some((c) => distanceKm(grid, c, f.cell) < 1500)) continue;
      centres.push(f.cell);
    }
    centres.forEach((c, n) => {
      const mines = r.fork(n).between(1, 3);
      let left = mines;
      for (const i of within(grid, c, Math.max(150, 1.1 * step))) {
        if (left === 0) break;
        if (!usable[i] || (i !== c && r.fork(n, i).chance(0.5))) continue;
        out.push({ mineral: 'tin', cell: i, richness: clamp01(0.9 - 0.12 * n - 0.12 * (mines - left)) });
        left--;
      }
    });
  }
}
