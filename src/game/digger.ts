/**
 * The summers of the automatic player. It walks before it digs, begins a mound with a narrow hole in the highest ground, opens
 * the squares that promise writing, goes on beside the ones that kept the promise, and leaves a mound when another is worth the
 * road. All of it from the view: what a square promises is what somebody expects who has dug for some years.
 */
import type { Act } from './auto.ts';
import type { Expedition } from './expedition.ts';
import { SHOWS, type Action, type MoundView, type PieceView, type Shows, type Side, type SquareNo, type TeamView, type View } from './types.ts';

/** Inscribed pieces that come out of a square of 20 m, by what shows there. */
const USUALLY: Record<Shows, number> = { 'great walls': 1.1, 'gap in the wall': 0.45, 'workshop floors': 0.12, 'heap of rubbish': 0.14, 'open ground': 0.12, 'thick wall': 0.08, 'small rooms': 0.04, graves: 0.015, quay: 0.1, 'rows of bins': 0.1 };
/** Where nothing shows, and for every piece that lay on the grass there: it has come up from somewhere, and seldom from far. */
const ANYWHERE = 0.008;
const ON_THE_GRASS = 2;
const BESIDE_THE_GRASS = 0.3;
/** Fire bakes the clay and buries the shelves. */
const BURNT = 1.35;
/** Pieces that a hectare shows to somebody who walks it, in ordinary ground. */
const PER_HECTARE = 0.05;
/** So deep a team goes at first where the mound is higher than that. */
const DEEP = 7;
/** So many weeks ahead it thinks. */
const AHEAD = 4;

const STEP: Record<Side, readonly [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const SIDES4 = Object.values(STEP);

interface Square {
  q: SquareNo;
  /** Pieces to be expected, and down to which depth. */
  worth: number;
  metres: number;
  ground: boolean;
  weeks: number;
}

interface Tour {
  mound: number;
  squares: Square[];
  /** Pieces for a week, road and all. */
  rate: number;
}

/** Orders for every team that waits. */
export function orders(g: Expedition, act: Act): void {
  for (const { team, state } of g.view.teams) {
    const v = g.view;
    if (state !== 'waiting' || v.spending >= v.money) continue;
    const a = next(v, v.teams[team]!);
    if (a) act(a);
  }
}

function next(v: View, team: TeamView): Action | undefined {
  const road = (m: number): number => (v.week === 0 || team.mound === undefined ? 0 : v.country.roads[team.mound]![m]!);
  const left = v.weeks - v.week + (team.left ?? 0);
  const busy = v.teams.filter((x) => x.team !== team.team && x.state !== 'waiting');
  // To walk one mound takes the road and a week.
  let walk: { mound: number; rate: number } | undefined;
  for (const m of v.mounds) {
    if (busy.some((b) => b.mound === m.id && b.how === 'walk') || road(m.id) + 1 > left) continue;
    const rate = strolling(v, m) / (road(m.id) + 1);
    if (!walk || rate > walk.rate) walk = { mound: m.id, rate };
  }
  let best: Tour | undefined;
  for (const m of v.mounds) {
    if (m.walked === 0 || road(m.id) >= left) continue;
    const x = tour(v, m, team, busy, road(m.id), Math.min(AHEAD, left - road(m.id)));
    if (x && (!best || x.rate > best.rate)) best = x;
  }
  if (walk && walk.rate > (best?.rate ?? 0)) return { t: 'send', team: team.team, mound: walk.mound, how: 'walk' };
  if (!best) return undefined;
  const m = v.mounds[best.mound]!;
  const [first, ...rest] = best.squares as [Square, ...Square[]];
  // The first hole in a mound is a narrow one: it shows which layers there are and whether any of them burned.
  if (m.pits.length === 0 && depth(m, first.q) > 1.6 && left > 2) return { t: 'send', team: team.team, mound: m.id, how: 'sounding', square: first.q };
  const like = rest.filter((x) => x.ground === first.ground && Math.abs(x.metres - first.metres) < 0.5);
  return { t: 'send', team: team.team, mound: m.id, how: 'square', square: first.q, ...(first.ground ? {} : { to: { t: 'metres', metres: first.metres } }), ...(like.length > 0 ? { then: like.slice(0, 3).map((x) => x.q) } : {}) };
}

/** What a walk is worth: what may lie on the grass, and that one knows afterwards where to dig. */
function strolling(v: View, m: MoundView): number {
  const asked = 1 + 0.2 * (wanted(v).get(m.id) ?? 0);
  if (m.walked === 0) return asked * (m.lies === 'silt' ? 0.4 : 1.2 + (m.surface.scratched ? 1.6 : 0.8) * m.area * PER_HECTARE);
  if (m.walked >= 3 || m.lies === 'silt') return 0;
  // Nobody sees everything the first time: about as much again is still there, and half of that comes to light.
  // What is cut into the living rock points to no square.
  const had = v.pieces.filter((p) => p.mound === m.id && p.context === undefined && p.support !== 'rock').length;
  return (0.45 * had) / m.walked + 0.05;
}

/** Mounds that the questions name, and how often. */
function wanted(v: View): Map<number, number> {
  const by = new Map(v.mounds.map((m) => [m.name, m.id]));
  const out = new Map<number, number>();
  for (const q of v.questions) for (const f of q.text.said ?? []) if (by.has(f)) out.set(by.get(f)!, (out.get(by.get(f)!) ?? 0) + 1);
  return out;
}

/**
 * Metres of mound under a square. The levels say how high it stands over the lowest ground around; the ground itself is not
 * flat, so what the highest square has more than the mound is high belongs to the hill it was built on.
 */
function depth(m: MoundView, q: SquareNo): number {
  const over = m.relief[q] ?? 0;
  return over < 0.05 ? 0 : Math.max(0.4, over - Math.max(0, top(m) - m.height));
}
const tops = new WeakMap<readonly number[], number>();
function top(m: MoundView): number {
  if (!tops.has(m.relief)) tops.set(m.relief, m.relief.reduce((a, b) => Math.max(a, b), 0));
  return tops.get(m.relief)!;
}

/** Weeks for a square from one depth to another. */
function weeksFor(m: MoundView, from: number, to: number, great: boolean): number {
  const earth = (to - from + (to * to - from * from) / 52) / 2.6;
  return earth + (great ? 0.3 : 0.2) * (to - from) + (from === 0 && m.lies === 'forest' ? 0.3 : 0);
}

/** The squares of a mound that one would take one after the other in the weeks to come. */
function tour(v: View, m: MoundView, team: TeamView, busy: readonly TeamView[], road: number, weeks: number): Tour | undefined {
  const list = promises(v, m).filter((s) => !busy.some((b) => b.mound === m.id && (b.square === s.q || b.then?.includes(s.q))));
  if (list.length === 0) return undefined;
  let at = team.mound === m.id ? team.square : undefined;
  let time = 0;
  let worth = 0;
  const squares: Square[] = [];
  while (time < weeks && squares.length < 5) {
    let best: { s: Square; rate: number; cost: number } | undefined;
    for (const s of list) {
      if (squares.includes(s)) continue;
      const cost = s.weeks + (at !== undefined && beside(m, at, s.q) ? 0 : 0.5);
      // What is not finished in autumn is worth what it has come to.
      const rate = (s.worth * Math.min(1, (weeks - time) / cost)) / Math.min(cost, weeks - time);
      if (!best || rate > best.rate) best = { s, rate, cost };
    }
    if (!best) break;
    const share = Math.min(1, (weeks - time) / best.cost);
    squares.push(best.s);
    worth += best.s.worth * share;
    time += best.cost * share;
    at = best.s.q;
  }
  return { mound: m.id, squares, rate: worth / (road + time) };
}

const beside = (m: MoundView, a: SquareNo, b: SquareNo): boolean => Math.max(Math.abs((a % m.w) - (b % m.w)), Math.abs(Math.floor(a / m.w) - Math.floor(b / m.w))) <= 1;

/** What every square of a mound promises that has not been dug to the ground. */
export function promises(v: View, m: MoundView): Square[] {
  const mine = v.pieces.filter((p) => p.mound === m.id && p.support !== 'rock');
  const grass = new Map<SquareNo, number>();
  const below = new Map<SquareNo, PieceView[]>();
  for (const p of mine) {
    if (p.context === undefined) grass.set(p.square, (grass.get(p.square) ?? 0) + 1);
    else (below.get(p.square) ?? below.set(p.square, []).get(p.square)!).push(p);
  }
  const contexts = v.contexts.filter((c) => c.mound === m.id);
  const looks = new Map<SquareNo, Set<Shows>>();
  const see = (q: SquareNo, x: Shows): void => void (looks.get(q) ?? looks.set(q, new Set()).get(q)!).add(x);
  /** Squares of which one only knows by the edge of the trench next door that something great goes on there. */
  const hearsay = new Set<SquareNo>();
  m.sketch.forEach((x, q) => void (x >= 0 && see(q, SHOWS[x]!)));
  const near = (q: SquareNo): SquareNo[] =>
    SIDES4.flatMap(([dx, dy]) => {
      const [x, y] = [(q % m.w) + dx, Math.floor(q / m.w) + dy];
      return x < 0 || y < 0 || x >= m.w || y >= m.h ? [] : [y * m.w + x];
    });
  let burnt = false;
  for (const c of contexts) {
    if (!c.shows) continue;
    see(c.square, c.shows);
    if (c.ash === 'much' && c.shows === 'great walls') burnt = true;
    // What stands in the edge of the trench will be found on the other side of it.
    for (const side of c.goes) {
      const [dx, dy] = STEP[side];
      const q = c.square + dx + dy * m.w;
      if (c.shows === 'great walls' && !looks.get(q)?.has(c.shows)) hearsay.add(q);
      see(q, c.shows);
    }
  }
  const whole = new Map(m.pits.filter((p) => p.whole > 0).map((p) => [p.square, p]));
  const pits = new Map(m.pits.map((p) => [p.square, p]));
  /** Pieces to be expected by looks, by the grass and by the neighbours. */
  const guess = (q: SquareNo): number => {
    const here = [...(looks.get(q) ?? [])].map((x) => USUALLY[x]).sort((a, b) => b - a);
    let x = (here[0] ?? ANYWHERE) + 0.25 * here.slice(1).reduce((a, b) => a + b, 0);
    const great = looks.get(q)?.has('great walls') === true;
    if (great && burnt) x *= BURNT;
    const dug = near(q).filter((p) => whole.has(p));
    const kin = great ? dug.filter((p) => looks.get(p)?.has('great walls')) : dug;
    if (kin.length > 0) {
      const most = Math.max(...kin.map((p) => below.get(p)?.length ?? 0));
      // An archive goes on under the next square; a dry one next door is a warning.
      if (great) x = (most >= 3 ? 2.4 : most >= 1 ? 1.4 : 0.5) * (hearsay.has(q) ? 0.6 : 1);
      else x += (looks.get(q)?.has('heap of rubbish') ? 2 : 1) * (most >= 3 ? 0.22 : most >= 1 ? 0.08 : 0);
    }
    x += ON_THE_GRASS * (grass.get(q) ?? 0) * (great ? 2 : 1);
    if (!grass.has(q) && near(q).some((p) => grass.has(p))) x += BESIDE_THE_GRASS;
    return x;
  };
  // How busy the scribes of this town were: by what lay on the grass, and then by what came out of the squares.
  const lay = [...grass.values()].reduce((a, b) => a + b, 0);
  let [had, expected] = [lay + 2, m.area * PER_HECTARE * Math.min(2, m.walked) + 2];
  for (const p of whole.values()) {
    had += below.get(p.square)?.length ?? 0;
    expected += guess(p.square) * Math.min(1, p.whole / Math.max(0.5, depth(m, p.square)));
  }
  const town = Math.max(0.3, Math.min(2.5, had / expected)) * advice(v, m) * (1 + (m.pits.length < 6 ? 0.25 : 0.1) * (wanted(v).get(m.id) ?? 0));
  const out: Square[] = [];
  for (let q = 0; q < m.relief.length; q++) {
    const height = depth(m, q);
    if (height === 0) continue;
    const pit = pits.get(q);
    if (pit && (pit.whole >= height - 0.05 || (pit.ground && pit.whole > 0))) continue;
    const from = pit?.whole ?? 0;
    const all = guess(q);
    const great = all >= 0.5;
    // High ground is dug in stages. Of what lies in it the upper metres hold more than their share, as far as one has seen it from above.
    const to = height - from <= DEEP ? height : from + DEEP - 2;
    const share = (d: number): number => (height <= DEEP ? d / height : 1 - (1 - d / height) * (1 - d / height));
    // Where the upper half has been dug already, what came out of it says how the rest will be.
    const seen = from > 0 ? (below.get(q)?.length ?? 0) / Math.max(0.2, share(from)) : all;
    const worth = town * (0.5 * all + 0.5 * seen) * (share(to) - share(from));
    out.push({ q, worth, metres: Math.round(to * 10) / 10, ground: to >= height, weeks: weeksFor(m, from, to, great) });
  }
  return out.sort((a, b) => b.worth / (b.weeks + 0.25) - a.worth / (a.weeks + 0.25)).slice(0, 60);
}

/** The student has been over the texts all winter and says where more of them may be. */
function advice(v: View, m: MoundView): number {
  const last = v.student.done.filter((r) => r.task === 'where').at(-1);
  const k = last?.mounds?.indexOf(m.id) ?? -1;
  return k === 0 ? 1.2 : k === 1 ? 1.1 : 1;
}
