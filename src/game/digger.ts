/**
 * The summers of the automatic player. It walks a mound before it digs there, sends a narrow hole down through the highest
 * ground once, opens the squares that promise writing, goes on beside the ones that kept the promise, and leaves a mound when
 * another is worth the road. All of it from the view: what a square promises is what somebody expects who has dug for some years.
 */
import type { Act } from './auto.ts';
import type { Expedition } from './expedition.ts';
import { HAUL, SOUNDING_SPEED } from './rules.ts';
import { SHOWS, type Action, type ContextView, type MoundView, type Shows, type Side, type SquareNo, type TeamView, type View } from './types.ts';

/**
 * Inscribed pieces that come out of a square of 20 m, by what shows there: as a rule; where one lay on the grass; where one lay on
 * the grass next door; beside a square of the same building or heap that had none, one or two, three to five, or more. Counted
 * over all squares of three countries, so that it is what digging there teaches in the long run, and not what this one hides.
 */
type Odds = readonly [rule: number, grass: number, near: number, none: number, few: number, some: number, many: number];
const USUALLY: Record<Shows, Odds> = {
  'great walls': [1.3, 9, 4.2, 0.8, 2.8, 3.6, 6.2],
  'gap in the wall': [0.5, 2, 1, 0.3, 0.8, 1.2, 1.5],
  'heap of rubbish': [0.2, 0.95, 0.7, 0.14, 0.5, 1.3, 2],
  'open ground': [0.1, 1, 0.7, 0.07, 1, 1.2, 1.4],
  'workshop floors': [0.2, 1, 0.5, 0.15, 0.8, 1, 1.5],
  'rows of bins': [0.25, 1, 0.5, 0.2, 0.6, 1, 1.5],
  quay: [0.03, 0.5, 0.2, 0.03, 0.3, 0.5, 1],
  'thick wall': [0.06, 0.6, 0.3, 0.05, 0.4, 0.75, 1.2],
  'small rooms': [0.02, 3.2, 0.26, 0.02, 0.1, 0.7, 2.8],
  graves: [0.015, 0.3, 0.1, 0.01, 0.08, 0.2, 0.5],
};
const NOTHING_SHOWS: Odds = [0.004, 0.3, 0.09, 0.003, 0.1, 0.35, 0.55];
/** Fire bakes the clay and buries the shelves. */
const BURNT = 1.35;
/** Where low benches stand along the walls somebody has written the same things for thirty years, and nobody kept them. */
const BY_THE_BENCHES = 8;
/** What a narrow hole brings up is a tenth of what lies there, and mostly from its best corner. */
const FROM_A_HOLE = 4;
/** Pieces that a hectare shows to somebody who walks it, in ordinary ground, and great walls that show on it. */
const PER_HECTARE = 0.09;
/** Of so many pieces that lay on the grass at first, a winter opens this part anew, and a cloudburst this. */
const BY_A_WINTER = 0.05;
const BY_A_CLOUDBURST = 0.3;
/** A piece in a gully is a piece, and it says where to dig. */
const LEADS = 1.6;
const WALLS_PER_HECTARE = 0.13;
/** Pieces for a week, where one digs what a walk has shown. */
const AFTER_A_WALK = 0.95;
/** So deep a team goes at first where the mound is higher than that, and so deep a narrow hole goes. */
const DEEP = 7;
const HOLE = 13;
/** So many weeks ahead it thinks. */
const AHEAD = 5;
/** What one hole through all layers of a mound is worth in pieces: the order of the layers, which can be printed, and what the questions ask. */
const FOR_THE_ORDER = 0.8;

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

/** When the money does not reach for everybody, those go home who promise least: the ones that would begin something new. */
export function thrift(g: Expedition, act: Act): void {
  while (g.view.spending > g.view.money) {
    const at = g.view.teams.filter((x) => x.state !== 'waiting').sort((a, b) => Number(b.state === 'on the way') - Number(a.state === 'on the way') || (a.depth ?? 0) - (b.depth ?? 0))[0];
    if (!at || !act({ t: 'stop', team: at.team })) return;
  }
}

/** Orders for every team that waits. */
export function orders(g: Expedition, act: Act, teams = Infinity): void {
  for (const { team, state } of g.view.teams.slice(0, teams)) {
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
  let best: Tour | undefined;
  for (const m of v.mounds) {
    if (m.walked === 0 || road(m.id) >= left) continue;
    const x = tour(v, m, team, busy, road(m.id), Math.min(AHEAD, left - road(m.id)));
    if (x && (!best || x.rate > best.rate)) best = x;
  }
  const known = best?.rate ?? 0;
  // To walk a mound takes the road and a week, and then one is there.
  let walk: { mound: number; rate: number } | undefined;
  for (const m of v.mounds) {
    if (busy.some((b) => b.mound === m.id && b.how === 'walk') || road(m.id) + 1 > left) continue;
    const rate = strolling(v, m, known, left - road(m.id) - 1) / (road(m.id) + 1);
    if (!walk || rate > walk.rate) walk = { mound: m.id, rate };
  }
  if (walk && walk.rate > known) return { t: 'send', team: team.team, mound: walk.mound, how: 'walk' };
  if (!best) return undefined;
  const m = v.mounds[best.mound]!;
  const hole = through(v, m, busy, left - road(m.id));
  if (hole && hole.rate > 0.8 * best.rate) return { t: 'send', team: team.team, mound: m.id, how: 'sounding', square: hole.q, to: { t: 'metres', metres: hole.metres } };
  const [first, ...rest] = best.squares as [Square, ...Square[]];
  const like = rest.filter((x) => x.ground === first.ground && Math.abs(x.metres - first.metres) < 0.5);
  return { t: 'send', team: team.team, mound: m.id, how: 'square', square: first.q, ...(first.ground ? {} : { to: { t: 'metres', metres: first.metres } }), ...(like.length > 0 ? { then: like.slice(0, 3).map((x) => x.q) } : {}) };
}

/** What a walk is worth: what may lie on the grass, and that one knows afterwards where to dig, if that is better than what one knows now. */
function strolling(v: View, m: MoundView, known: number, left: number): number {
  const notice = m.lies === 'forest' ? 0.5 : 0.75;
  if (m.walked === 0) {
    const grass = m.lies === 'silt' ? 0 : (m.surface.scratched ? 1.6 : 0.7) * m.area * PER_HECTARE;
    const walls = m.lies === 'silt' ? 0.2 : m.area * WALLS_PER_HECTARE;
    const later = Math.min(Math.max(2, left), 1.8 * walls) * Math.max(0, AFTER_A_WALK - known);
    return grass + later * (m.height > 12 ? 0.4 : 1) + 0.25 * (wanted(v).get(m.id) ?? 0) + 0.1;
  }
  const winters = v.year - (m.walkedIn ?? v.year);
  if (m.lies === 'silt' || (m.walked >= 3 && winters === 0)) return 0;
  // Nobody sees everything the first time. What is cut into the living rock points to no square.
  const had = v.pieces.filter((p) => p.mound === m.id && p.context === undefined && p.support !== 'rock').length;
  const there = ((had + 1) / (m.area * PER_HECTARE + 1)) * m.area * PER_HECTARE / notice;
  // And every winter opens something, most of it where the foreman has seen the water come down.
  const bursts = v.letters.filter((l) => l.from === 'institute' && l.year >= (m.walkedIn ?? 0) && l.text.some((x) => x.said?.includes(m.name))).length;
  const fresh = there * (BY_A_CLOUDBURST * bursts + BY_A_WINTER * Math.max(0, winters - bursts));
  let overlooked = there;
  for (let i = 0; i < m.walked; i++) overlooked *= 1 - notice;
  return notice * (overlooked + LEADS * fresh);
}

/** One narrow hole in the highest ground, as deep as is sensible: the order of the layers, once on every mound where one digs anyway. */
function through(v: View, m: MoundView, busy: readonly TeamView[], left: number): { q: SquareNo; metres: number; rate: number } | undefined {
  if (m.pits.some((p) => Math.max(p.sounding, p.whole) >= 0.7 * Math.min(HOLE, m.height)) || busy.some((b) => b.mound === m.id && b.how === 'sounding')) return undefined;
  let q = -1;
  let high = 0;
  for (let i = 0; i < m.relief.length; i++) {
    // On the edge everything has slid; a hole belongs where people went on living on top of each other.
    const h = depth(m, i);
    if (h > high + 0.05 && !m.pits.some((p) => p.square === i)) [q, high] = [i, h];
  }
  const metres = Math.round(Math.min(high, HOLE) * 10) / 10;
  if (q < 0 || metres < 1) return undefined;
  const weeks = (metres + (metres * metres) / (2 * HAUL.sounding)) / (2.5 * SOUNDING_SPEED) + 0.15;
  if (weeks > left) return undefined;
  return { q, metres, rate: (FOR_THE_ORDER + 0.8 * (wanted(v).get(m.id) ?? 0)) / weeks };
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
  const below = new Map<SquareNo, number>();
  for (const p of mine) {
    const by = p.context === undefined ? grass : below;
    by.set(p.square, (by.get(p.square) ?? 0) + 1);
  }
  const looks = new Map<SquareNo, Set<Shows>>();
  const see = (q: SquareNo, x: Shows): void => void (looks.get(q) ?? looks.set(q, new Set()).get(q)!).add(x);
  m.sketch.forEach((x, q) => void (x >= 0 && see(q, SHOWS[x]!)));
  const near = (q: SquareNo): SquareNo[] =>
    SIDES4.flatMap(([dx, dy]) => {
      const [x, y] = [(q % m.w) + dx, Math.floor(q / m.w) + dy];
      return x < 0 || y < 0 || x >= m.w || y >= m.h ? [] : [y * m.w + x];
    });
  let burnt = false;
  /** Rooms with benches that have been seen and not been dug out: which part is left. */
  const benches = new Map<SquareNo, number>();
  /** Pieces that came out of this building or heap in the square next door: it stands in the edge of the trench. */
  const goesOn = new Map<SquareNo, Map<Shows, number>>();
  for (const id of m.pits.flatMap((p) => p.contexts)) {
    const c: ContextView = v.contexts[id]!;
    if (c.dug < 1 && c.things.some((x) => x.thing === 'seat')) benches.set(c.square, Math.max(benches.get(c.square) ?? 0, 1 - c.dug));
    if (!c.shows) continue;
    see(c.square, c.shows);
    if (c.ash === 'much' && c.shows === 'great walls') burnt = true;
    for (const side of c.goes) {
      const [dx, dy] = STEP[side];
      const q = c.square + dx + dy * m.w;
      const by = goesOn.get(q) ?? goesOn.set(q, new Map()).get(q)!;
      by.set(c.shows, Math.max(by.get(c.shows) ?? 0, c.pieces.length));
      see(q, c.shows);
    }
  }
  const pits = new Map(m.pits.map((p) => [p.square, p]));
  const whole = m.pits.filter((p) => p.whole > 0);
  const dug = new Set(whole.map((p) => p.square));
  const column = (n: number): 3 | 4 | 5 | 6 => (n === 0 ? 3 : n < 3 ? 4 : n < 6 ? 5 : 6);
  /** Pieces to be expected by looks, by the grass and by the neighbours. */
  const guess = (q: SquareNo): number => {
    const here = grass.get(q) ?? 0;
    const beside = here > 0 ? 0 : near(q).reduce((n, p) => n + (grass.get(p) ?? 0), 0);
    const by = near(q).filter((p) => dug.has(p));
    const all = (looks.has(q) ? [...looks.get(q)!] : [undefined]).map((kind) => {
      const odds = kind === undefined ? NOTHING_SHOWS : USUALLY[kind];
      let x = here > 0 ? odds[1] * (1 + 0.3 * (here - 1)) : beside > 0 ? odds[2] : odds[0];
      const same = by.filter((p) => kind !== undefined && looks.get(p)?.has(kind));
      const through = kind === undefined ? undefined : goesOn.get(q)?.get(kind);
      const most = Math.max(through ?? 0, ...same.map((p) => below.get(p) ?? 0));
      // An archive goes on under the next square; a dry one next door is a warning.
      if (most > 0) x = Math.max(x, odds[column(most)]);
      else if (same.length > 0 || through !== undefined) x *= odds[3] / odds[0];
      // Something else next door that was full says a little less.
      const other = Math.max(0, ...by.filter((p) => !same.includes(p)).map((p) => below.get(p) ?? 0));
      if (other >= 3) x = Math.max(x, 0.8 * odds[column(other) - 1]!);
      return kind === 'great walls' && burnt ? x * BURNT : x;
    });
    all.sort((a, b) => b - a);
    return all[0]! + 0.25 * all.slice(1).reduce((a, b) => a + b, 0);
  };
  // How busy the scribes of this town were: by what lay on the grass, and then by what came out of the squares.
  const lay = [...grass.values()].reduce((a, b) => a + b, 0);
  let [had, expected] = [lay + 3, m.area * PER_HECTARE * Math.min(1.6, m.walked) + 3];
  for (const p of whole) {
    had += below.get(p.square) ?? 0;
    expected += guess(p.square) * Math.min(1, p.whole / Math.max(0.5, depth(m, p.square)));
  }
  const town = Math.max(0.35, Math.min(2, had / expected)) * advice(v, m) * (1 + 0.1 * (wanted(v).get(m.id) ?? 0));
  const out: Square[] = [];
  for (let q = 0; q < m.relief.length; q++) {
    const height = depth(m, q);
    if (height === 0) continue;
    const pit = pits.get(q);
    if (pit && (pit.whole >= height - 0.05 || (pit.ground && pit.whole > 0))) continue;
    const from = pit?.whole ?? 0;
    // Pieces out of a narrow hole are the best sign there is.
    const all = Math.max(guess(q), pit && pit.whole === 0 ? FROM_A_HOLE * (below.get(q) ?? 0) : 0);
    const great = all >= 0.5;
    // High ground is dug in stages. Of what lies in it the upper metres hold more than their share, as far as one has seen it from above.
    const to = height - from <= DEEP ? height : from + DEEP - 2;
    const share = (d: number): number => (height <= DEEP ? d / height : 1 - (1 - d / height) * (1 - d / height));
    // Where the upper half has been dug already, what came out of it says how the rest will be.
    const seen = from > 0 ? (below.get(q) ?? 0) / Math.max(0.2, share(from)) : all;
    const worth = town * (0.5 * all + 0.5 * seen) * (share(to) - share(from)) + BY_THE_BENCHES * (benches.get(q) ?? 0);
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
