/**
 * Which layer of one square is which layer of the next. The foreman goes by what he sees: the earth, the ash, the sherds, and
 * that what lies above cannot lie below. He is not told the truth, and where two layers do not differ he can be wrong.
 */
import { clamp01, uniq } from '../kernel/index.ts';
import type { Soil } from '../ruin/types.ts';
import { dugOf } from './dig.ts';
import { SAME_LAYER } from './rules.ts';
import type { ContextState, PitState, State } from './state.ts';
import type { Phase, Table } from './table.ts';
import type { LayerId } from './types.ts';

/** Earth that one can take for another, dug by lamplight and in a hurry. */
const KINDS: readonly Soil[][] = [
  ['house earth', 'trodden earth', 'brick earth', 'rubbish', 'clean fill'],
  ['burnt debris', 'fallen walls', 'rubble'],
  ['river silt', 'sea sand', 'blown sand', 'slope wash', 'volcanic ash'],
];
/** Fewer sherds than this say nothing. */
const FEW = 12;

export const layerAt = (t: Table, c: ContextState): Phase => t.square(c.mound, c.square).trench.layers[c.k]!;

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

/** How a layer of this square looks beside one of another, or undefined where one sees that they are two. */
function beside(t: Table, s: State, c: ContextState, o: ContextState, looks: (c: ContextState) => Look): { mark: number; why: string[] } | undefined {
  const [a, b] = [layerAt(t, c), layerAt(t, o)];
  // Where two open squares share a wall, both layers stand in it.
  if (touching(t, c, o) && openTo(s, c) > a.top + 1e-6 && openTo(s, o) > b.top + 1e-6) {
    const common = a.strata.filter((x) => b.strata.includes(x)).length;
    return common === 0 ? undefined : { mark: 1 + common / Math.max(a.strata.length, b.strata.length), why: [`it runs through the wall into square ${o.square}`] };
  }
  if (a.soil === 'topsoil' && b.soil === 'topsoil') return { mark: 1, why: ['the grass is one from end to end'] };
  if (a.soil === 'virgin soil' && b.soil === 'virgin soil') return { mark: 1, why: ['under it nobody has lived'] };
  return alike(looks(c), looks(o));
}

const openTo = (s: State, c: ContextState): number => s.pits.find((p) => p.mound === c.mound && p.square === c.square)!.whole;

function touching(t: Table, a: ContextState, b: ContextState): boolean {
  const { w } = t.mound(a.mound).at.plan;
  return Math.abs((a.square % w) - (b.square % w)) + Math.abs(Math.floor(a.square / w) - Math.floor(b.square / w)) === 1;
}

/** What it costs to pass over a layer of the mound that is missing here: whoever goes down expects the next one. */
const MISSING = 0.01;

/**
 * After a week: every layer met in this square gets its place among those of the mound. The whole wall is looked at together,
 * since what lies above cannot lie below: of all ways to lay this square beside the mound the one in which most is alike.
 * Says which layers have turned out to be one: a new square may show that what bore two names runs through.
 */
export function linkUp(t: Table, s: State, pit: PitState, touched: readonly number[]): [gone: LayerId, is: LayerId][] {
  const mine = [...pit.contexts].sort((a, b) => s.contexts[a]!.k - s.contexts[b]!.k);
  const [first, last] = [mine.findIndex((id) => touched.includes(id)), mine.findLastIndex((id) => touched.includes(id))];
  if (first < 0) return [];
  const known = new Map<number, Look>();
  const looks = (c: ContextState): Look => known.get(c.id) ?? known.set(c.id, lookAt(t, s, c)).get(c.id)!;
  const order = s.order[pit.mound]!;
  const place = (id: number): number => order.indexOf(s.contexts[id]!.layer);
  const free = (id: number): boolean => touched.includes(id) && s.contexts[id]!.by !== 'player';
  const mineNow = mine.slice(first, last + 1);
  const lo = Math.max(-1, ...mine.slice(0, first).map(place));
  const hi = Math.min(order.length, ...mine.slice(last + 1).map(place).filter((x) => x >= 0));
  const there = order.slice(lo + 1, hi);
  const others = new Map(there.map((layer) => [layer, [] as ContextState[]]));
  for (const c of s.contexts) if (c.square !== pit.square && c.mound === pit.mound) others.get(c.layer)?.push(c);

  // Against the best of its squares: one good likeness says more than the average of a mound. But one wall in which it is seen
  // that they are two says more than any likeness.
  const marks = mineNow.map((id) =>
    there.map((layer): { mark: number; why: string[] } => {
      const c = s.contexts[id]!;
      if (!free(id)) return { mark: layer === c.layer ? 100 : -Infinity, why: [] };
      let best: { mark: number; why: string[] } = { mark: -Infinity, why: [] };
      for (const o of others.get(layer)!) {
        const x = beside(t, s, c, o, looks);
        if (!x) return { mark: -Infinity, why: [] };
        if (x.mark > best.mark) best = x;
      }
      return best;
    }),
  );
  const [n, m] = [mineNow.length, there.length];
  const total = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m; j >= 0; j--)
      total[i]![j] = Math.max(total[i + 1]![j]!, j < m ? total[i]![j + 1]! - MISSING : -Infinity, j < m ? marks[i]![j]!.mark - SAME_LAYER + total[i + 1]![j + 1]! : -Infinity);
  const is: (LayerId | undefined)[] = [];
  for (let i = 0, j = 0; i < n; ) {
    const now = total[i]![j]!;
    if (j < m && now === marks[i]![j]!.mark - SAME_LAYER + total[i + 1]![j + 1]!) {
      is[i++] = there[j++];
    } else if (now === total[i + 1]![j]!) is[i++] = undefined;
    else j++;
  }

  // The layer above, to which the next one is laid: places move while new ones come in, layers do not.
  let above: LayerId | undefined = order[lo];
  const next = (): number => (above === undefined ? 0 : order.indexOf(above) + 1);
  mineNow.forEach((id, i) => {
    const c = s.contexts[id]!;
    if (free(id)) {
      const mark = (layer: LayerId): number => marks[i]![there.indexOf(layer)]!.mark;
      const layer = is[i];
      // The next best, which is what the player may think it is.
      const best = there.filter((x) => x !== layer && mark(x) > 0).sort((a, b) => mark(b) - mark(a) || there.indexOf(a) - there.indexOf(b))[0];
      if (layer !== undefined) {
        c.layer = layer;
        c.why = marks[i]![there.indexOf(layer)]!.why;
        c.sure = clamp01(0.35 + (mark(layer) - SAME_LAYER) + 1.5 * (mark(layer) - (best === undefined ? SAME_LAYER : mark(best))));
      } else {
        // One that is known from this square alone keeps its name, but not its place: what lies under it may have found its own by now.
        const alone = c.layer >= 0 && !s.contexts.some((x) => x.id !== id && x.layer === c.layer);
        const below = is.slice(i + 1).find((x) => x !== undefined);
        if (!alone) c.layer = newLayer(s, pit.mound, next());
        else if (order.indexOf(c.layer) < next() || (below !== undefined && order.indexOf(c.layer) > order.indexOf(below))) {
          order.splice(order.indexOf(c.layer), 1);
          order.splice(next(), 0, c.layer);
        }
        c.why = best === undefined ? ['the first time it is seen'] : [`nothing on this mound is like it; nearest is ${labelOf(s, best)}: ${marks[i]![there.indexOf(best)]!.why.join(', ')}`];
        c.sure = best === undefined ? 0.9 : clamp01(0.3 + 2 * (SAME_LAYER - mark(best)));
      }
      if (best !== undefined) c.other = best;
      else delete c.other;
    }
    above = c.layer;
  });
  sweep(s, pit.mound);
  return mineNow.flatMap((id) => runsThrough(t, s, s.contexts[id]!));
}

/** What stands in the wall on both sides of a layer and still has another name takes the older of the two. */
function runsThrough(t: Table, s: State, c: ContextState): [gone: LayerId, is: LayerId][] {
  const out: [LayerId, LayerId][] = [];
  const a = layerAt(t, c);
  for (const o of s.contexts) {
    if (o.mound !== c.mound || o.layer === c.layer || o.layer < 0 || !touching(t, c, o)) continue;
    const b = layerAt(t, o);
    if (openTo(s, c) <= a.top + 1e-6 || openTo(s, o) <= b.top + 1e-6 || b.stratum !== a.stratum) continue;
    const [is, gone] = c.layer < o.layer ? [c.layer, o.layer] : [o.layer, c.layer];
    if (makeOne(s, c.mound, is, gone)) out.push([gone, is]);
  }
  return out;
}

/** Two layers under one name, where in no square anything lies between them the wrong way round. */
function makeOne(s: State, mound: number, is: LayerId, gone: LayerId): boolean {
  if (s.contexts.some((c) => (c.layer === gone || c.layer === is) && c.by === 'player')) return false;
  const old = s.order[mound]!;
  const without = old.filter((x) => x !== gone && x !== is);
  const pits = s.pits.filter((p) => p.mound === mound).map((p) => p.contexts.map((id) => s.contexts[id]!).sort((a, b) => a.k - b.k).map((c) => (c.layer === gone ? is : c.layer)));
  for (const where of [old.indexOf(is), old.indexOf(gone)]) {
    const before = old.slice(0, where).filter((x) => x !== gone && x !== is).length;
    const order = [...without.slice(0, before), is, ...without.slice(before)];
    const at = new Map(order.map((x, i) => [x, i]));
    if (!pits.every((list) => list.every((x, i) => i === 0 || at.get(list[i - 1]!)! < at.get(x)!))) continue;
    for (const c of s.contexts) if (c.layer === gone) c.layer = is;
    for (const c of s.contexts) if (c.other === is && c.layer === is) delete c.other;
    for (const x of s.teams) if (x.to.t === 'layer' && x.to.layer === gone) x.to = { t: 'layer', layer: is };
    s.order[mound] = order;
    return true;
  }
  return false;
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
