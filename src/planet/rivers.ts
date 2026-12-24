/**
 * From a field of discharge to rivers with a source, a course and a mouth.
 */
import { spacingKm } from './grid.ts';
import type { CellId, GeoGrid, River } from './types.ts';
import type { Drainage } from './water.ts';

export interface RiverSystem {
  rivers: River[];
  riverAt: Int32Array;
}

/** m^3/s below which a stream is not worth a line on a map, and what a river must reach to count as one. */
const STREAM = 55;
const RIVER = 170;

export function traceRivers(grid: GeoGrid, land: Uint8Array, water: Drainage): RiverSystem {
  const { adj, adjStart, count, x, y, z, radiusKm } = grid;
  const { downstream, discharge, lakeAt, sinks } = water;
  const riverAt = new Int32Array(count).fill(-1);
  const isSink = new Uint8Array(count);
  for (const s of sinks) isSink[s] = 1;
  /** Coarse cells collect more water each; the threshold follows so that maps look alike at every resolution. */
  const scale = Math.max(1, spacingKm(grid) / 75);
  const flows = (i: CellId): boolean => land[i] === 1 && lakeAt[i]! < 0 && discharge[i]! >= STREAM * scale;

  // Walk up from every mouth; at each fork the river keeps to its larger arm.
  const mouths: { cell: CellId; endsIn: River['endsIn']; from: CellId }[] = [];
  for (let i = 0; i < count; i++) {
    if (!flows(i)) continue;
    const d = downstream[i]!;
    if (d < 0) {
      if (isSink[i]) mouths.push({ cell: i, endsIn: 'sink', from: -1 });
    } else if (!land[d]) mouths.push({ cell: i, endsIn: 'sea', from: -1 });
    else if (lakeAt[d]! >= 0) mouths.push({ cell: i, endsIn: 'lake', from: -1 });
    else if (!flows(d)) mouths.push({ cell: i, endsIn: 'sink', from: -1 });
  }
  mouths.sort((a, b) => discharge[b.cell]! - discharge[a.cell]! || a.cell - b.cell);

  const rivers: River[] = [];
  const queue = mouths.map((m) => ({ ...m, joins: -1 }));
  for (let head = 0; head < queue.length; head++) {
    const m = queue[head]!;
    if (discharge[m.cell]! < RIVER * scale) continue;
    const id = rivers.length;
    const cells: CellId[] = [];
    const arms: CellId[] = [];
    let c = m.cell;
    for (;;) {
      cells.push(c);
      riverAt[c] = id;
      let main = -1;
      for (let k = adjStart[c]!; k < adjStart[c + 1]!; k++) {
        const u = adj[k]!;
        if (downstream[u] !== c || !flows(u)) continue;
        if (main < 0 || discharge[u]! > discharge[main]!) {
          if (main >= 0) arms.push(main);
          main = u;
        } else arms.push(u);
      }
      if (main < 0) break;
      c = main;
    }
    cells.reverse();
    let lengthKm = 0;
    for (let k = 1; k < cells.length; k++) {
      const a = cells[k - 1]!;
      const b = cells[k]!;
      const dx = x[a]! - x[b]!;
      const dy = y[a]! - y[b]!;
      const dz = z[a]! - z[b]!;
      lengthKm += Math.sqrt(dx * dx + dy * dy + dz * dz) * radiusKm;
    }
    rivers.push({ id, cells, discharge: discharge[m.cell]!, lengthKm, endsIn: m.endsIn, joins: m.joins });
    arms.sort((a, b) => discharge[b]! - discharge[a]! || a - b);
    for (const a of arms) queue.push({ cell: a, endsIn: 'river', from: c, joins: id });
  }
  return { rivers, riverAt };
}
