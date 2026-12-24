/**
 * A coarser grid laid over the same sphere, for quantities that vary slowly: wide averages and first guesses cost a
 * fraction there of what they cost on the full grid.
 */
import { blur, cellAt, locate, makeGrid, type Spot } from './grid.ts';
import type { GeoGrid } from './types.ts';

export class Coarse {
  readonly grid: GeoGrid;
  /** Coarse cell that each fine cell belongs to. */
  private readonly home: Uint32Array;
  /** Where each fine cell lies between coarse ones. */
  private readonly at: Uint32Array;
  private readonly weight: Float32Array;
  private readonly fine: GeoGrid;

  constructor(fine: GeoGrid, freq: number) {
    this.fine = fine;
    this.grid = makeGrid(freq, fine.radiusKm);
    this.home = new Uint32Array(fine.count);
    this.at = new Uint32Array(fine.count * 3);
    this.weight = new Float32Array(fine.count * 3);
    const spot: Spot = { a: 0, b: 0, c: 0, wa: 1, wb: 0, wc: 0 };
    let hint = 0;
    for (let i = 0; i < fine.count; i++) {
      hint = cellAt(this.grid, fine.x[i]!, fine.y[i]!, fine.z[i]!, hint);
      locate(this.grid, fine.x[i]!, fine.y[i]!, fine.z[i]!, hint, spot);
      this.home[i] = hint;
      this.at[i * 3] = spot.a;
      this.at[i * 3 + 1] = spot.b;
      this.at[i * 3 + 2] = spot.c;
      this.weight[i * 3] = spot.wa;
      this.weight[i * 3 + 1] = spot.wb;
      this.weight[i * 3 + 2] = spot.wc;
    }
  }

  /** Averages a fine field over each coarse cell. */
  down(field: ArrayLike<number>): Float64Array {
    const { areaKm2, count } = this.fine;
    const out = new Float64Array(this.grid.count);
    const area = new Float64Array(this.grid.count);
    for (let i = 0; i < count; i++) {
      const h = this.home[i]!;
      out[h] = out[h]! + field[i]! * areaKm2[i]!;
      area[h] = area[h]! + areaKm2[i]!;
    }
    for (let h = 0; h < out.length; h++) if (area[h]! > 0) out[h] = out[h]! / area[h]!;
    return out;
  }

  /** Interpolates a coarse field back onto the fine grid. */
  up(field: ArrayLike<number>): Float64Array {
    const { at, weight } = this;
    const out = new Float64Array(this.fine.count);
    for (let i = 0, k = 0; i < out.length; i++, k += 3)
      out[i] = field[at[k]!]! * weight[k]! + field[at[k + 1]!]! * weight[k + 1]! + field[at[k + 2]!]! * weight[k + 2]!;
    return out;
  }

  /** `blur` for radii of several fine cells. */
  blur(field: ArrayLike<number>, km: number): Float64Array {
    return this.up(blur(this.grid, this.down(field), km));
  }
}
