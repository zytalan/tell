/**
 * The summer. A week passes for all teams at once; what each digs through is recorded once and gone. Everything that comes up is
 * read off the ruins; the only thing decided here is how far a team gets, and what a narrow hole or a walk misses.
 */
import { clamp01, dexp } from '../kernel/index.ts';
import type { Layer, QuarterKind, Site } from '../ruin/types.ts';
import { CLEARING, COVER, GULLY_DEEP, HAUL, NOTICED, ON_THE_SURFACE, PER_FLOOR, PER_PIECE, PER_THING, SOUNDING, SOUNDING_SPEED, SPEED, WEEKS, WITHIN_MOUND } from './rules.ts';
import { foremanSays } from './foreman.ts';
import { open } from './rain.ts';
import { layerAt, linkUp } from './layers.ts';
import type { ContextState, PitState, State, TeamState } from './state.ts';
import type { Table } from './table.ts';
import { SHOWS, SIDES, type News, type Shows, type Side, type SquareNo, type Target, type TeamReport, type ThingView } from './types.ts';

/** Share of a square that a sounding opens. */
const TENTH = (SOUNDING * SOUNDING) / 400;

export const wooded = (site: Site): boolean => site.state === 'in-forest';

// ---------------------------------------------------------------------------------------------------------------
// What is seen of a layer
// ---------------------------------------------------------------------------------------------------------------

/** How much of a layer has been taken out by the whole square and, below that, by the sounding. */
export function dugOf(pit: PitState, l: Layer): { whole: number; hole: number; share: number } {
  const part = (depth: number): number => clamp01((depth - l.top) / Math.max(0.001, l.bottom - l.top));
  const whole = part(pit.whole);
  const hole = Math.max(whole, part(pit.sounding));
  return { whole, hole, share: whole + (hole - whole) * TENTH };
}

/** What stands where it stood tells most of a room; what was lost between the boards least. */
const TELLING = ['in place', 'stacked', 'burnt', 'buried', 'unfinished', 'smashed', 'crushed', 'scattered', 'worn out', 'lost'];

/** Things of a layer that have come to light: a narrow hole meets few of them. Levels that look like one are one list. */
export function thingsIn(t: Table, s: State, c: ContextState): ThingView[] {
  const l = layerAt(t, c);
  const pit = s.pits.find((p) => p.mound === c.mound && p.square === c.square)!;
  const { whole, hole } = dugOf(pit, l);
  const r = t.rng.fork('things', t.mound(c.mound).site, c.square, c.k);
  const out = new Map<string, ThingView>();
  l.things.forEach((x, i) => {
    const at = r.fork(i).float();
    if (whole < at && (hole < at || r.fork(i, 'in the hole').float() > 0.25)) return;
    const count = whole >= at ? x.count : Math.max(1, Math.round(x.count * 0.15));
    const key = `${x.thing}/${x.state}/${x.note ?? ''}`;
    out.set(key, { thing: x.thing, count: count + (out.get(key)?.count ?? 0), state: x.state, ...(x.note ? { note: x.note } : {}) });
  });
  return [...out.values()].sort((p, q) => TELLING.indexOf(p.state) - TELLING.indexOf(q.state));
}

const LOOKS: Partial<Record<QuarterKind, Shows>> = {
  houses: 'small rooms', merchants: 'small rooms', palace: 'great walls', temple: 'great walls', archive: 'great walls', granary: 'rows of bins', wall: 'thick wall', gate: 'gap in the wall', street: 'open ground', open: 'open ground', market: 'open ground', cemetery: 'graves', dump: 'heap of rubbish', harbour: 'quay', workshops: 'workshop floors',
};
/** What the walls of a quarter look like to somebody who does not know whose they were: a palace is great walls, and so is a temple. */
export const looksLike = (kind: QuarterKind | undefined): Shows | undefined => (kind === undefined ? undefined : LOOKS[kind]);

/** Every town is full of houses, streets and graves: only of these does one ask where they go on. */
const FOLLOWED: ReadonlySet<Shows> = new Set(['great walls', 'thick wall', 'gap in the wall', 'heap of rubbish', 'quay', 'workshop floors', 'rows of bins']);

/** On which sides the same building or heap goes on: it stands in the edge of the trench, for everybody to see. */
export function goesOn(t: Table, mound: number, square: SquareNo, l: Layer): Side[] {
  const { plan, thickness } = t.mound(mound).at;
  const looks = l.quarter < 0 ? undefined : looksLike(plan.quarters[l.quarter]!.kind);
  if (looks === undefined || !FOLLOWED.has(looks)) return [];
  const { w, h } = plan;
  const [x, y] = [square % w, Math.floor(square / w)];
  const there = (dx: number, dy: number): boolean => {
    if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) return false;
    const at = l.stratum * w * h + (y + dy) * w + x + dx;
    return plan.squares[at] === l.quarter && thickness[at]! >= 0.01;
  };
  return SIDES.filter((side) => there(side === 'east' ? 1 : side === 'west' ? -1 : 0, side === 'south' ? 1 : side === 'north' ? -1 : 0));
}

/**
 * What shows of the topmost walls after some weeks of walking: per square an index into `SHOWS` or -1. Walls near the surface are
 * lines of drier grass, those under a metre of wash are not there for anybody.
 */
export function sketchOf(t: Table, mound: number, weeks: number): number[] {
  const { at, site } = t.mound(mound);
  const n = at.plan.w * at.plan.h;
  const cover = COVER[wooded(at) ? 'forest' : 'open'];
  const r = t.rng.fork('sketch', site);
  return Array.from({ length: n }, (_, q) => {
    let depth = 0;
    for (let s = 0; s < at.strata.length; s++) {
      const d = at.thickness[s * n + q]!;
      const { kind } = at.strata[s]!;
      if (d >= 0.01 && (kind === 'occupation' || kind === 'destruction')) {
        const seen = dexp((-0.693 * depth) / cover);
        let missed = 1;
        for (let w = 0; w < weeks; w++) missed *= 1 - seen;
        if (r.fork(q).float() < missed) return -1;
        const quarter = at.plan.squares[s * n + q]!;
        const looks = quarter < 0 ? undefined : looksLike(at.plan.quarters[quarter]!.kind);
        return looks === undefined ? -1 : SHOWS.indexOf(looks);
      }
      depth += d;
    }
    return -1;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------------------------------------------

export function pitOf(s: State, mound: number, square: SquareNo): PitState | undefined {
  return s.pits.find((p) => p.mound === mound && p.square === square);
}

/** Metres at which a team stops. The lower edge of a layer is not known beforehand, so that order is looked at while digging. */
export function goalOf(t: Table, s: State, team: TeamState): number {
  const { trench } = t.square(team.mound, team.square);
  const bottom = trench.layers.at(-1)?.bottom ?? 0;
  const { to } = team;
  if (to.t === 'metres') return Math.min(bottom, to.metres);
  if (to.t === 'layer') {
    // Until this layer is dug through, wherever it lies here.
    const pit = pitOf(s, team.mound, team.square);
    const k = Math.max(-1, ...(pit?.contexts ?? []).flatMap((c) => (s.contexts[c]!.layer === to.layer ? [s.contexts[c]!.k] : [])));
    if (k >= 0) return trench.layers[k]!.bottom;
  }
  return bottom;
}

const depthOf = (pit: PitState | undefined, how: TeamState['how']): number => (pit === undefined ? 0 : how === 'square' ? pit.whole : Math.max(pit.whole, pit.sounding));

export function spending(s: State): number {
  return s.teams.filter((x) => x.busy).length;
}

export const OUTSIDE = 'That is outside the mound.';

/** Why a team cannot be sent there, or nothing. */
export function refusal(t: Table, s: State, team: number, mound: number, how: TeamState['how'], square: number | undefined, to: Target): string | undefined {
  const m = t.mounds[mound];
  if (!m) return 'There is no such mound on the map.';
  if (!s.teams[team]) return 'There is no such team.';
  if (how === 'walk') return s.walked[mound]! >= 3 && s.walkedIn[mound] === s.year ? 'It has been walked three times. There is nothing more to see from above before the next rains.' : undefined;
  const { w, h } = m.at.plan;
  if (square === undefined || square < 0 || square >= w * h) return OUTSIDE;
  const { trench } = t.square(mound, square);
  if (trench.layers.length === 0) return OUTSIDE;
  if (s.teams.some((x) => x.team !== team && x.busy && x.mound === mound && x.square === square && x.how !== 'walk')) return 'Another team is at work in that square.';
  const pit = pitOf(s, mound, square);
  if (pit?.ground && (how === 'sounding' || pit.whole >= trench.layers.at(-1)!.bottom - 0.01)) return 'That square has been dug down to the untouched ground.';
  if (to.t === 'metres' && to.metres <= depthOf(pit, how)) return 'It is deeper than that already.';
  return undefined;
}

export function send(t: Table, s: State, team: number, mound: number, how: TeamState['how'], square: number, to: Target, then: readonly SquareNo[] = []): void {
  const x = s.teams[team]!;
  const road = s.week === 0 || x.mound < 0 ? 0 : x.mound === mound ? within(t, x, how, square) : t.roads[x.mound]![mound]!;
  Object.assign(x, { mound, square: how === 'walk' ? -1 : square, how, to, road, clearing: how === 'walk' ? 1 : clearing(t, s, mound, how, square), busy: true, then: how === 'walk' ? [] : [...then] });
}

/** Weeks from where a team is to another place on the same mound. */
function within(t: Table, x: TeamState, how: TeamState['how'], square: number): number {
  if (how === 'walk' || x.square < 0) return WITHIN_MOUND[how];
  const { w } = t.mound(x.mound).at.plan;
  const [dx, dy] = [Math.abs((square % w) - (x.square % w)), Math.abs(Math.floor(square / w) - Math.floor(x.square / w))];
  return Math.max(dx, dy) <= 1 ? 0 : WITHIN_MOUND[how];
}

const clearing = (t: Table, s: State, mound: number, how: 'sounding' | 'square', square: number): number => (pitOf(s, mound, square) === undefined && wooded(t.mound(mound).at) ? CLEARING[how] : 0);

// ---------------------------------------------------------------------------------------------------------------
// The week
// ---------------------------------------------------------------------------------------------------------------

/** One week for everybody. The caller has made sure that there is money for it. */
export function week(t: Table, s: State): News[] {
  const news: News[] = [];
  s.money -= spending(s);
  s.week++;
  for (const team of s.teams) {
    if (team.busy) news.push({ t: 'team', report: work(t, s, team) });
    else team.left = 0;
  }
  return news;
}

function work(t: Table, s: State, team: TeamState): TeamReport {
  // Whoever was done on Wednesday, and knew by the evening where to go next, has begun there on Thursday.
  let effort = 1 + team.left;
  team.left = 0;
  const report: TeamReport = { team: team.team, mound: team.mound, contexts: [], pieces: [], foreman: '', done: false };
  const squares: SquareNo[] = [];
  while (effort > 0) {
    const road = Math.min(effort, team.road);
    team.road -= road;
    effort -= road;
    const cut = Math.min(effort, team.clearing);
    team.clearing -= cut;
    effort -= cut;
    if (team.how === 'walk') {
      // A mound is walked for a full week, however the week was cut up by the road.
      if (team.clearing <= 0 && team.road <= 0) walk(t, s, team, report);
    } else if (effort > 0) {
      squares.push(team.square);
      effort = digOn(t, s, team, effort, report);
    }
    if (!report.done) break;
    const next = onward(t, s, team);
    if (next === undefined) break;
    const from = { ...team };
    Object.assign(team, { square: next, road: within(t, from, team.how, next), clearing: clearing(t, s, team.mound, team.how as 'square', next) });
    report.done = false;
  }
  if (team.square >= 0) report.square = team.square;
  if (squares.length > 1) report.squares = squares;
  if (report.done) team.left = Math.max(0, Math.min(1, effort));
  if (report.done || s.week >= WEEKS) team.busy = false;
  report.foreman = foremanSays(t, s, team, report);
  return report;
}

/** The next square on the order in which there is still something to do. */
function onward(t: Table, s: State, team: TeamState): SquareNo | undefined {
  while (team.then.length > 0) {
    const q = team.then.shift()!;
    if (refusal(t, s, team.team, team.mound, team.how, q, team.to) === undefined) return q;
  }
  return undefined;
}

function walk(t: Table, s: State, team: TeamState, report: TeamReport): void {
  const { mound } = team;
  const { at, site } = t.mound(mound);
  s.walked[mound]!++;
  meet(s, at.surface.wares.slice(0, 12).map((w) => w.ware));
  s.walkedIn[mound] = s.year;
  const sharp = NOTICED[wooded(at) ? 'forest' : 'open'];
  // Before the first summer every slope has been as it is for a long time; what later winters open lies deeper.
  const deepest = s.year > 1 ? GULLY_DEEP[1] : ON_THE_SURFACE;
  const have = new Set(s.pieces.map((p) => p.find));
  const n = at.plan.w * at.plan.h;
  for (const f of t.ruins.finds(site)) {
    if (have.has(f.id)) continue;
    // Only what neither turf nor earth covers: the depth is worked out for the squares that could have such a thing.
    let above = 0;
    for (let k = 0; k < f.stratum && above < deepest; k++) above += at.thickness[k * n + f.square]!;
    if (above >= deepest) continue;
    const bare = open(t, t.mound(mound), f.square, f.id, s.year);
    if (above >= bare || !t.rng.fork('noticed', f.id, s.walked[mound]!).chance(sharp)) continue;
    const here = t.square(mound, f.square).pieces.find((x) => x.find.id === f.id);
    if (!here || here.depth >= bare) continue;
    report.pieces.push(take(s, f.id, mound, f.square, -1, here.depth));
  }
  report.done = true;
}

/** Wares get their numbers in the order in which they come to the table. */
function meet(s: State, wares: readonly number[]): void {
  for (const w of wares) if (!s.wares.includes(w)) s.wares.push(w);
}

function take(s: State, find: number, mound: number, square: number, context: number, depth: number): number {
  s.pieces.push({ find, mound, square, context, depth, year: s.year, week: s.week });
  return s.pieces.length - 1;
}

/** Down, layer by layer and piece by piece, until the week is over or the goal is reached. What is left of the week comes back. */
function digOn(t: Table, s: State, team: TeamState, effort: number, report: TeamReport): number {
  const { mound, square } = team;
  const how = team.how as 'sounding' | 'square';
  const { trench, pieces } = t.square(mound, square);
  let pit = pitOf(s, mound, square);
  if (!pit) s.pits.push((pit = { mound, square, sounding: 0, whole: 0, contexts: [], ground: false }));
  const set = (d: number): void => {
    if (how === 'square') pit.whole = d;
    else pit.sounding = d;
  };
  let depth = depthOf(pit, how);
  report.from = depth;
  const have = new Set(s.pieces.map((p) => p.find));
  const mine = pieces.filter((x) => !have.has(x.find.id) && (how === 'square' || x.sounded));
  const known = pit.sounding;
  for (let k = trench.layers.findIndex((l) => l.bottom > depth + 1e-6); k >= 0 && k < trench.layers.length && effort > 0; k++) {
    const l = trench.layers[k]!;
    if (depth >= goalOf(t, s, team) - 1e-6) break;
    let c = pit.contexts.find((id) => s.contexts[id]!.k === k);
    if (c === undefined) {
      c = s.contexts.length;
      s.contexts.push({ id: c, mound, square, k, layer: -1, by: 'foreman', why: [], sure: 0 });
      pit.contexts.push(c);
    }
    report.contexts.push(c);
    meet(s, l.sherds.map((x) => x.ware));
    const goal = Math.min(l.bottom, goalOf(t, s, team));
    // Drawing takes its time as well as digging; where a sounding has shown what comes, less of it.
    const draw = ((l.floors * PER_FLOOR + l.things.length * PER_THING) / Math.max(0.05, l.bottom - l.top)) * (how === 'sounding' ? 0.35 : known >= l.bottom ? 0.6 : 1);
    while (depth < goal - 1e-6 && effort > 0) {
      const perMetre = (1 + depth / HAUL[how]) / (SPEED[l.soil] * (how === 'sounding' ? SOUNDING_SPEED : 1)) + draw;
      const next = mine.find((x) => x.depth >= depth - 1e-9 && x.depth < l.bottom);
      const stop = Math.min(goal, next ? Math.max(depth, next.depth) : goal);
      const can = Math.min(stop - depth, effort / perMetre);
      depth += can;
      effort -= can * perMetre;
      if (next && depth >= next.depth - 1e-9 && effort > 0) {
        mine.splice(mine.indexOf(next), 1);
        effort -= PER_PIECE;
        report.pieces.push(take(s, next.find.id, mound, square, c, next.depth));
      }
    }
    set(depth);
  }
  set(depth);
  report.to = depth;
  const bottom = trench.layers.at(-1)!.bottom;
  if (Math.max(pit.whole, pit.sounding) >= bottom - 1e-6) pit.ground = true;
  linkUp(t, s, pit, report.contexts.filter((c) => s.contexts[c]!.square === square));
  report.done = depth >= goalOf(t, s, team) - 1e-6;
  return effort;
}
