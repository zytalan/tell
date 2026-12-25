/**
 * Which layer of one square is which layer of the next. The foreman goes by what he sees: the earth, the ash, the sherds, and
 * that what lies above cannot lie below. He is not told the truth, and where two layers do not differ he can be wrong.
 */
import { clamp01, uniq } from '../kernel/index.ts';
import type { Layer, Soil } from '../ruin/types.ts';
import { dugOf } from './dig.ts';
import { SAME_LAYER } from './rules.ts';
import type { ContextState, PitState, State } from './state.ts';
import type { Table } from './table.ts';
import type { LayerId } from './types.ts';

/** Earth that one can take for another, dug by lamplight and in a hurry. */
const KINDS: readonly Soil[][] = [
  ['house earth', 'trodden earth', 'brick earth', 'rubbish', 'clean fill'],
  ['burnt debris', 'fallen walls', 'rubble'],
  ['river silt', 'sea sand', 'blown sand', 'slope wash', 'volcanic ash'],
];
/** Fewer sherds than this say nothing. */
const FEW = 12;

export const layerAt = (t: Table, c: ContextState): Layer => t.square(c.mound, c.square).trench.layers[c.k]!;

/** Sherds counted so far in what was dug of a layer: the same ones, however the digging was cut up into weeks. */
export function countedIn(t: Table, s: State, c: ContextState): { ware: number; count: number }[] {
  const l = layerAt(t, c);
  const pit = s.pits.find((p) => p.mound === c.mound && p.square === c.square)!;
  const { share } = dugOf(pit, l);
  const r = t.rng.fork('basket', t.mound(c.mound).site, c.square, c.k);
  return l.sherds.map((x) => ({ ware: x.ware, count: Math.floor(x.count * share + r.fork(x.ware).float() * Math.min(1, share * 12)) })).filter((x) => x.count > 0);
}

/** Everything counted in a layer of the mound, by ware. */
export function basket(t: Table, s: State, layer: LayerId): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of s.contexts) if (c.layer === layer) for (const x of countedIn(t, s, c)) out.set(x.ware, (out.get(x.ware) ?? 0) + x.count);
  return out;
}

/** Brainerd and Robinson: what two baskets share, 0..1. */
export function agreement(a: ReadonlyMap<number, number>, b: ReadonlyMap<number, number>): number {
  const sum = (m: ReadonlyMap<number, number>): number => [...m.values()].reduce((x, y) => x + y, 0);
  const [p, q] = [sum(a), sum(b)];
  if (p === 0 || q === 0) return 0;
  let same = 0;
  for (const [w, n] of a) same += Math.min(n / p, (b.get(w) ?? 0) / q);
  return same;
}

const sizeOf = (m: ReadonlyMap<number, number>): number => [...m.values()].reduce((x, y) => x + y, 0);

interface Look {
  soil: Soil;
  ash: number;
  sherds: Map<number, number>;
}

function lookAt(t: Table, s: State, c: ContextState): Look {
  const l = layerAt(t, c);
  return { soil: l.soil, ash: l.ash, sherds: new Map(countedIn(t, s, c).map((x) => [x.ware, x.count])) };
}

/** How alike two layers look, and what one would say about it. */
function alike(a: Look, b: Look): { mark: number; why: string[] } {
  const why: string[] = [];
  let mark = 0;
  if (a.soil === b.soil) {
    mark += 0.24;
    why.push(`the same ${a.soil}`);
  } else if (KINDS.some((k) => k.includes(a.soil) && k.includes(b.soil))) mark += 0.13;
  else why.push(`${a.soil} here, ${b.soil} there`);
  const [p, q] = [a.ash > 0.25, b.ash > 0.25];
  if (p && q) {
    mark += 0.3;
    why.push('both burnt');
  } else if (p === q) mark += 0.17;
  else why.push('only one of them burnt');
  if (sizeOf(a.sherds) >= FEW && sizeOf(b.sherds) >= FEW) {
    const x = agreement(a.sherds, b.sherds);
    mark += 0.46 * clamp01((x - 0.35) / 0.5);
    why.push(`sherds alike to ${Math.round(100 * x)} in a hundred`);
  } else {
    mark += 0.2;
    why.push('too few sherds to tell');
  }
  return { mark, why };
}

/** After a week: every layer met in this square gets its place among those of the mound. */
export function linkUp(t: Table, s: State, pit: PitState, touched: readonly number[]): void {
  const order = s.order[pit.mound]!;
  const mine = [...pit.contexts].sort((a, b) => s.contexts[a]!.k - s.contexts[b]!.k);
  for (const id of mine) {
    if (!touched.includes(id)) continue;
    const c = s.contexts[id]!;
    if (c.by === 'player') continue;
    // Above and below it in this very square: what is linked there bounds what it can be.
    const at = mine.indexOf(id);
    const over = mine.slice(0, at).map((x) => order.indexOf(s.contexts[x]!.layer)).filter((x) => x >= 0);
    const lo = Math.max(-1, ...over);
    const mineAlone = c.layer >= 0 && !s.contexts.some((x) => x.id !== id && x.layer === c.layer);
    const look = lookAt(t, s, c);
    const list: { layer: LayerId; mark: number; why: string[] }[] = [];
    for (let i = lo + 1; i < order.length; i++) {
      const layer = order[i]!;
      const others = s.contexts.filter((x) => x.layer === layer && x.id !== id && x.square !== c.square);
      if (others.length === 0) continue;
      // Against the best of its squares: one good likeness says more than the average of a mound.
      let best = { mark: -1, why: [] as string[] };
      for (const o of others) {
        const x = alike(look, lookAt(t, s, o));
        if (x.mark > best.mark) best = x;
      }
      // Whoever goes on downwards expects the next one, and wonders at every one that is missing.
      list.push({ layer, mark: best.mark - 0.012 * (i - lo - 1), why: best.why });
    }
    list.sort((a, b) => b.mark - a.mark || order.indexOf(a.layer) - order.indexOf(b.layer));
    const [first, second] = list;
    const old = c.layer;
    if (first && first.mark >= SAME_LAYER) {
      c.layer = first.layer;
      c.why = first.why;
      c.sure = clamp01(0.35 + (first.mark - SAME_LAYER) + 1.5 * (first.mark - (second?.mark ?? SAME_LAYER)));
      if (second) c.other = second.layer;
      else delete c.other;
    } else {
      if (!mineAlone) c.layer = newLayer(s, pit.mound, lo + 1);
      c.why = first ? [`nothing on this mound is like it; nearest is ${labelOf(s, first.layer)}: ${first.why.join(', ')}`] : ['the first time it is seen'];
      c.sure = first ? clamp01(0.3 + 2 * (SAME_LAYER - first.mark)) : 0.9;
      if (first) c.other = first.layer;
      else delete c.other;
    }
    if (old !== c.layer) sweep(s, pit.mound);
  }
}

function newLayer(s: State, mound: number, at: number): LayerId {
  const id = s.layers.length;
  const no = s.layers.filter((l) => l.mound === mound).length + 1;
  s.layers.push({ id, mound, no });
  s.order[mound]!.splice(at, 0, id);
  return id;
}

/** Layers in which nothing is left are struck off. */
function sweep(s: State, mound: number): void {
  const used = new Set(s.contexts.map((c) => c.layer));
  s.order[mound] = s.order[mound]!.filter((l) => used.has(l));
}

/** The player puts a layer where it belongs. Refused where it would lie above what lies below it in the same square. */
export function relink(s: State, id: number, to: LayerId | 'new'): string | undefined {
  const c = s.contexts[id];
  if (!c) return 'There is no such layer.';
  const order = s.order[c.mound]!;
  const pit = s.pits.find((p) => p.mound === c.mound && p.square === c.square)!;
  const above = pit.contexts.filter((x) => s.contexts[x]!.k < c.k).map((x) => order.indexOf(s.contexts[x]!.layer));
  const below = pit.contexts.filter((x) => s.contexts[x]!.k > c.k).map((x) => order.indexOf(s.contexts[x]!.layer));
  const lo = Math.max(-1, ...above);
  const hi = Math.min(order.length, ...below);
  if (to === 'new') c.layer = newLayer(s, c.mound, lo + 1);
  else {
    const at = order.indexOf(to);
    if (at < 0) return 'That is a layer of another mound.';
    if (at <= lo || at >= hi) return 'In this square it lies the other way round.';
    c.layer = to;
  }
  Object.assign(c, { by: 'player', why: ['put there by hand'], sure: 1 });
  delete c.other;
  sweep(s, c.mound);
  return undefined;
}

const ROMAN: readonly [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function roman(n: number): string {
  let out = '';
  for (const [v, x] of ROMAN) for (; n >= v; n -= v) out += x;
  return out;
}

/** `4/VII`. */
export const labelOf = (s: State, layer: LayerId): string => {
  const l = s.layers[layer]!;
  return `${l.mound + 1}/${roman(l.no)}`;
};

export const waresOf = (contexts: Iterable<Map<number, number>>): number[] => uniq([...contexts].flatMap((m) => [...m.keys()]));
