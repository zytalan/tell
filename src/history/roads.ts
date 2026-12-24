/**
 * The web of towns: who can reach whom, in how many days, over which cells. Politics, trade, news and plague all move
 * along these links and never search the map themselves.
 */
import { MinHeap } from '../kernel/index.ts';
import type { SettlementId } from './types.ts';
import { TECH, type Link, type Town, type World } from './world.ts';

/** Days within which towns count as neighbours. */
const NEAR = 8;
/** How far a lonely town looks for company. */
const FAR = 30;
const MOST_LINKS = 11;

export class Roads {
  private readonly heap = new MinHeap();
  private cost = new Float64Array(64);
  private prev = new Int32Array(64);
  private root = new Int32Array(64);
  private mark = new Int32Array(64).fill(-1);
  private done = new Int32Array(64).fill(-1);
  private run = 0;
  /** Towns reached by the last search, nearest first. */
  readonly settled: SettlementId[] = [];

  /** Connect a town with its neighbours. */
  join(w: World, t: Town): void {
    this.link(w, t, NEAR);
    if (t.links.length < 2) this.link(w, t, FAR);
  }

  private link(w: World, t: Town, limit: number): void {
    const { paths } = w;
    paths.flood([t.cell], limit);
    const found: { t: Town; days: number }[] = [];
    for (const o of w.liveTowns) {
      if (o === t || t.links.some((l) => l.to === o.id)) continue;
      const days = paths.cost(o.cell);
      if (days < Infinity) found.push({ t: o, days });
    }
    found.sort((a, b) => a.days - b.days || a.t.id - b.t.id);
    const wanted = limit === FAR ? 3 : MOST_LINKS;
    for (const f of found.slice(0, Math.max(0, wanted - t.links.length))) {
      const path = paths.path(f.t.cell);
      let wet = 0;
      for (const c of path) if (!w.planet.land[c]) wet++;
      const share = wet / Math.max(1, path.length - 1);
      const days = Math.round(f.days * 100) / 100;
      t.links.push({ to: f.t.id, days, wet: share, path, traffic: 0 });
      f.t.links.push({ to: t.id, days, wet: share, path: path.slice().reverse(), traffic: 0 });
    }
  }

  /** Take a dead town off the map; neighbours that depended on it look further. */
  cut(w: World, t: Town): void {
    const left: Town[] = [];
    for (const l of t.links) {
      const o = w.town(l.to);
      o.links = o.links.filter((x) => x.to !== t.id);
      if (o.alive && o.links.length < 3) left.push(o);
    }
    t.links = [];
    for (const o of left) this.join(w, o);
  }

  /** Days a link takes with the means of the people at either end. */
  days(w: World, a: Town, l: Link): number {
    if (l.wet === 0) return l.days;
    const b = w.town(l.to);
    const sail = w.folk(a.people).tech[TECH.sail]! >= 0 || w.folk(b.people).tech[TECH.sail]! >= 0;
    return sail ? l.days : l.days * (1 + 1.6 * l.wet);
  }

  private grow(n: number): void {
    if (this.cost.length >= n) return;
    const size = Math.max(n, this.cost.length * 2);
    this.cost = new Float64Array(size);
    this.prev = new Int32Array(size);
    this.root = new Int32Array(size);
    this.mark = new Int32Array(size).fill(-1);
    this.done = new Int32Array(size).fill(-1);
    this.run = 0;
  }

  /** Search over towns from `sources` out to `limit` days; `price` turns the days of a link into what it costs this traveller. */
  search(w: World, sources: readonly SettlementId[], limit: number, price?: (a: Town, b: Town, days: number) => number): void {
    this.grow(w.towns.length);
    const { heap, cost, prev, root, mark, done, settled } = this;
    const run = ++this.run;
    heap.clear();
    settled.length = 0;
    for (const s of sources) {
      if (mark[s] === run) continue;
      mark[s] = run;
      cost[s] = 0;
      prev[s] = -1;
      root[s] = s;
      heap.push(s, 0);
    }
    while (heap.size > 0) {
      const i = heap.pop();
      if (done[i] === run) continue;
      done[i] = run;
      settled.push(i);
      const a = w.towns[i]!;
      for (const l of a.links) {
        if (done[l.to] === run) continue;
        const d = this.days(w, a, l);
        const t = cost[i]! + (price ? price(a, w.towns[l.to]!, d) : d);
        if (t > limit || (mark[l.to] === run && t >= cost[l.to]!)) continue;
        mark[l.to] = run;
        cost[l.to] = t;
        prev[l.to] = i;
        root[l.to] = root[i]!;
        heap.push(l.to, t);
      }
    }
  }

  far(t: SettlementId): number {
    return t < this.done.length && this.done[t] === this.run ? this.cost[t]! : Infinity;
  }
  source(t: SettlementId): SettlementId {
    return this.done[t] === this.run ? this.root[t]! : -1;
  }
  /** The town before `t` on the way from its source, or -1. */
  before(t: SettlementId): SettlementId {
    return this.done[t] === this.run ? this.prev[t]! : -1;
  }
}

export const linkTo = (t: Town, to: SettlementId): Link | undefined => t.links.find((l) => l.to === to);
