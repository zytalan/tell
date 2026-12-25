/**
 * The player's main clock. Kinds of pottery come, grow common and go; layers in which they are as common are about as old. From
 * the counted sherds alone the layers of all mounds are put into one row so that neighbours share as much as they can, and the
 * order in which they lie over each other in the ground says which end is the old one, and how far the row can be trusted.
 *
 * The method is the one of the textbooks: correspondence analysis (the first axis of the table of counts, freed of what is only
 * more or fewer sherds), then a few exchanges of neighbours where that makes the row smoother.
 */
import { agreement } from './layers.ts';
import type { LayerView, LayerId, WareNo } from './types.ts';

export interface Seriation {
  /** Layers from the oldest to the youngest. */
  rows: { layer: LayerId; label: string; sherds: number; shares: { ware: WareNo; share: number }[]; at: number }[];
  /** Wares in the order in which they come up, with where they stand on the same line. */
  wares: { ware: WareNo; at: number }[];
  /** Pairs of layers of one mound that the row has the way they lie in the ground, of all such pairs. */
  agrees: number;
  of: number;
  /** Layers with too few sherds to be placed. */
  left: LayerId[];
}

/** Fewer sherds than this say nothing about a time. */
const FEW = 25;

/** `order`: per mound its layers from the top down. */
export function seriate(layers: readonly LayerView[], order: readonly (readonly LayerId[])[]): Seriation {
  const kept = layers.filter((l) => sum(l) >= FEW);
  const left = layers.filter((l) => sum(l) < FEW).map((l) => l.id);
  const wares = [...new Set(kept.flatMap((l) => l.sherds.map((x) => x.ware)))].sort((a, b) => a - b);
  if (kept.length < 3 || wares.length < 2) {
    return { rows: kept.map((l) => row(l, 0)), wares: wares.map((ware) => ({ ware, at: 0 })), agrees: 0, of: 0, left };
  }
  const place = new Map(wares.map((w, i) => [w, i]));
  // Shares, so that a layer dug over a whole square does not weigh more than one seen in a sounding.
  const table = kept.map((l) => {
    const r = new Float64Array(wares.length);
    for (const x of l.sherds) r[place.get(x.ware)!] = x.count / sum(l);
    return r;
  });
  const R = table.map(() => 1 / kept.length);
  const C = wares.map((_, j) => table.reduce((a, r) => a + r[j]! / kept.length, 0));
  // The first axis by going to and fro: the place of a layer is the mean of its wares, that of a ware the mean of its layers.
  let x = Float64Array.from(kept, (_, i) => i - (kept.length - 1) / 2);
  let y = new Float64Array(wares.length);
  for (let turn = 0; turn < 300; turn++) {
    y = Float64Array.from(wares, (_, j) => (C[j]! > 0 ? table.reduce((a, r, i) => a + r[j]! * R[i]! * x[i]!, 0) / C[j]! : 0));
    const next = Float64Array.from(table, (r) => r.reduce((a, v, j) => a + v * y[j]!, 0));
    // Without the axis on which all are equal, and of length one.
    const mean = next.reduce((a, v, i) => a + v * R[i]!, 0);
    let size = 0;
    for (let i = 0; i < next.length; i++) {
      next[i]! -= mean;
      size += next[i]! * next[i]! * R[i]!;
    }
    size = Math.sqrt(size);
    if (size < 1e-12) break;
    let moved = 0;
    for (let i = 0; i < next.length; i++) {
      next[i]! /= size;
      moved += Math.abs(next[i]! - x[i]!);
    }
    x = next;
    if (moved < 1e-9) break;
  }
  const baskets = kept.map((l) => new Map(l.sherds.map((s) => [s.ware, s.count])));
  let list = kept.map((_, i) => i).sort((a, b) => x[a]! - x[b]! || a - b);
  list = smooth(list, baskets);
  // The ground decides which end is old: what lies deeper is older.
  let count = tally(list, kept, order);
  if (count.agrees * 2 < count.of) {
    list.reverse();
    x = x.map((v) => -v);
    y = y.map((v) => -v);
    count = tally(list, kept, order);
  }
  return {
    rows: list.map((i) => row(kept[i]!, x[i]!)),
    wares: wares.map((ware, j) => ({ ware, at: y[j]! })).sort((a, b) => a.at - b.at || a.ware - b.ware),
    ...count,
    left,
  };
}

const sum = (l: LayerView): number => l.sherds.reduce((a, x) => a + x.count, 0);
const row = (l: LayerView, at: number): Seriation['rows'][number] => ({ layer: l.id, label: l.label, sherds: sum(l), at, shares: l.sherds.map((x) => ({ ware: x.ware, share: x.count / sum(l) })) });

/** Neighbours change places, and short stretches are turned round, as long as the row grows smoother. */
function smooth(list: number[], baskets: readonly Map<number, number>[]): number[] {
  const n = list.length;
  const like = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) like[i * n + j] = like[j * n + i] = agreement(baskets[i]!, baskets[j]!);
  const at = (a: number | undefined, b: number | undefined): number => (a === undefined || b === undefined ? 0 : like[a * n + b]!);
  // A layer is held against its neighbours and theirs, so that one odd basket does not turn half the row.
  const worth = (l: readonly number[], from: number, to: number): number => {
    let s = 0;
    for (let i = Math.max(0, from - 2); i <= Math.min(n - 1, to + 2); i++) s += at(l[i], l[i + 1]) + 0.5 * at(l[i], l[i + 2]);
    return s;
  };
  for (let round = 0; round < 8; round++) {
    let better = false;
    for (let len = 2; len <= Math.min(6, n); len++)
      for (let i = 0; i + len <= n; i++) {
        const turned = [...list.slice(0, i), ...list.slice(i, i + len).reverse(), ...list.slice(i + len)];
        if (worth(turned, i, i + len - 1) > worth(list, i, i + len - 1) + 1e-9) [list, better] = [turned, true];
      }
    if (!better) break;
  }
  return list;
}

/** How many pairs of layers that lie over each other in one mound stand in the row as they lie. */
function tally(list: readonly number[], kept: readonly LayerView[], order: readonly (readonly LayerId[])[]): { agrees: number; of: number } {
  const place = new Map(list.map((i, k) => [kept[i]!.id, k]));
  let agrees = 0;
  let of = 0;
  for (const mound of order) {
    const known = mound.filter((l) => place.has(l));
    for (let i = 0; i < known.length; i++)
      for (let j = i + 1; j < known.length; j++) {
        of++;
        // The upper one is the younger one and stands later in the row.
        if (place.get(known[i]!)! > place.get(known[j]!)!) agrees++;
      }
  }
  return { agrees, of };
}
