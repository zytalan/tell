/**
 * People on the land, one step every 25 years: how many each cell can feed, growth towards that number, spill-over to
 * emptier neighbours, and the slow fronts along which one way of life replaces another.
 */
import { clamp01, ramp } from '../kernel/index.ts';
import type { Geo } from './geo.ts';
import type { Weather } from './weather.ts';
import { EPOCH_YEARS, type CommId, type Tech } from './types.ts';
import { TECH, type Folk, type Uses, type World } from './world.ts';

/** Growth per epoch when there is room for everybody. */
const GROWTH = { forager: 0.11, fisher: 0.13, farmer: 0.24, herder: 0.19 } as const;

/** A cell where fewer than this many could live is left empty. */
const LONELY = 25;

export function usesOf(f: Folk): Uses {
  const k = (t: Tech): boolean => f.tech[TECH[t]]! >= 0;
  switch (f.way) {
    case 'forager':
      return { forage: 1, farm: k('farming') ? 0.08 : 0, flood: 0, herd: k('herding') ? 0.12 : 0, fish: 0.5 };
    case 'fisher':
      return { forage: 0.8, farm: k('farming') ? 0.12 : 0, flood: 0, herd: 0.05, fish: k('sail') ? 1.35 : 1 };
    case 'farmer': {
      const skill = (k('pottery') ? 1.12 : 1) * (k('wheel') ? 1.12 : 1) * (k('horse') ? 1.1 : 1) * (k('iron') ? 1.35 : 1);
      return { forage: 0.12, farm: skill, flood: k('irrigation') ? 0.8 + 0.2 * skill : 0.2, herd: k('herding') ? 0.32 : 0, fish: k('sail') ? 0.7 : 0.45 };
    }
    case 'herder':
      return { forage: 0.2, farm: k('farming') ? 0.12 : 0, flood: 0.04, herd: k('horse') ? 1.35 : 1, fish: 0.2 };
  }
}

/** People that a folk's way of life could feed in a cell in average weather. */
export function capacity(geo: Geo, u: Uses, i: number): number {
  return u.forage * geo.forage[i]! + u.farm * geo.farm[i]! + u.flood * geo.flood[i]! + u.herd * geo.herd[i]! + u.fish * geo.fish[i]!;
}

/** Kilometres a year at which a way of life advances over open country that suits it. */
function pace(f: Folk): number {
  if (f.way === 'farmer') return 1.15;
  if (f.way === 'herder') return f.tech[TECH.horse]! >= 0 ? 9 : 3.5;
  return 3;
}

export function growPeople(w: World, weather: Weather): void {
  const { geo, comm, pop, room, worn, stress, tilled } = w;
  for (const f of w.liveFolks) f.uses = usesOf(f);
  for (let i = 0; i < geo.n; i++) {
    const c = comm[i]!;
    if (c < 0) {
      room[i] = 0;
      continue;
    }
    const f = w.folks[c]!;
    const u = f.uses;
    // When nobody mends the dykes or lends seed after a bad year, the same fields feed fewer.
    const cap = capacity(geo, u, i) * weather.factor(w, i) * (1 - 0.6 * worn[i]!) * (f.way === 'farmer' ? 1 - 0.45 * w.dusk : 1);
    room[i] = cap;
    const p = pop[i]!;
    if (cap < LONELY) {
      pop[i] = p < LONELY ? 0 : p * 0.4;
      if (pop[i] === 0) comm[i] = -1;
      continue;
    }
    // Families on new land are large.
    const g = GROWTH[f.way] * (f.way === 'farmer' && w.year - (tilled[i]! < 0 ? w.year : tilled[i]!) < 400 ? 2.4 : 1);
    pop[i] = p < cap ? Math.min(cap, p + g * p * (1 - p / cap) + 0.5) : cap + (p - cap) * 0.45;
    if (f.way === 'farmer') {
      if (tilled[i]! < 0) tilled[i] = w.year;
      wear(w, i, u);
    } else if (worn[i]! > 0) worn[i] = Math.max(0, worn[i]! - EPOCH_YEARS / 900);
    stress[i] = 0;
  }
  evenOut(w);
  for (let pass = 0; pass < 3; pass++) advance(w, weather, pass);
  leap(w, weather);
}

/** Irrigated land salts up over a thousand years or so; steep dry slopes lose their soil. Both mend when left alone. */
function wear(w: World, i: number, u: Uses): void {
  const { geo, worn } = w;
  const watered = u.flood > 0.5 ? geo.flood[i]! / (geo.flood[i]! + geo.farm[i]! + 1) : 0;
  const full = clamp01(w.pop[i]! / Math.max(1, w.room[i]!));
  const loss = watered * 0.00042 + 0.00016 * geo.dry[i]! * ramp(geo.rough[i]!, 1.3, 3.5);
  worn[i] = clamp01(worn[i]! + EPOCH_YEARS * (loss * full - 0.0002 * worn[i]! - 0.0009 * worn[i]! * (1 - full)));
}

/** Within a people, families move from full valleys to emptier ones. */
function evenOut(w: World): void {
  const { geo, comm, pop, room } = w;
  for (let i = 0; i < geo.n; i++) {
    const c = comm[i]!;
    if (c < 0 || room[i]! < LONELY) continue;
    for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) {
      const j = geo.adj[k]!;
      if (j <= i || comm[j] !== c || room[j]! < LONELY) continue;
      const least = Math.min(room[i]!, room[j]!);
      const flow = 0.07 * (pop[i]! / room[i]! - pop[j]! / room[j]!) * least;
      pop[i] = pop[i]! - flow;
      pop[j] = pop[j]! + flow;
    }
  }
}

/**
 * Fronts. A cell passes to a neighbouring people whose way of life feeds many more there than the owners' does. Farmers
 * creep, herders run, mountains and forests slow everybody, and a state guards its own.
 */
function advance(w: World, weather: Weather, pass: number): void {
  const { geo, comm, pop, room } = w;
  const flips: number[] = [];
  const reachPerPass = EPOCH_YEARS / 3 / geo.spacing;
  const claim = { p: 0, from: -1 };
  /** Neighbours of the cell in question that belong to each claimant: a front moves as a line, not as a scatter. */
  const allies = (j: number, c: CommId): number => {
    let same = 0;
    for (let k = geo.start[j]!; k < geo.start[j + 1]!; k++) if (comm[geo.adj[k]!] === c) same++;
    return same;
  };
  const consider = (i: number, j: number, crossing: number): void => {
    const c = comm[i]!;
    const d = comm[j]!;
    const f = w.folks[c]!;
    const full = pop[i]! / Math.max(1, room[i]!);
    if (full < 0.2) return;
    const cap = capacity(geo, f.uses, j) * (1 - 0.6 * w.worn[j]!);
    if (cap < LONELY * 1.6) return;
    let drive: number;
    if (d < 0) drive = ramp(full, 0.3, 0.65);
    else {
      const gain = cap / Math.max(1, room[j]!, pop[j]!);
      drive = ramp(gain, 1.4, 5) * ramp(full, 0.2, 0.5);
      if (w.polity[j]! >= 0) {
        const r = w.realm(w.polity[j]!);
        if (r.people !== c) drive *= 0.12;
      }
    }
    if (drive <= 0) return;
    let p = drive * pace(f) * reachPerPass * (1 / (0.4 + 0.6 * geo.rough[j]!));
    if (crossing === 0) p *= 0.35 + 0.35 * allies(j, c);
    else p *= (f.tech[TECH.sail]! >= 0 ? 1.1 : f.way === 'fisher' ? 0.3 : 0.14) * ramp(crossing, 260, 60);
    if (p > claim.p) {
      claim.p = p;
      claim.from = i;
    }
  };
  for (let j = 0; j < geo.n; j++) {
    const d = comm[j]!;
    if (d >= 0 && w.serves[j]! >= 0 && w.town(w.serves[j]!).li === j) continue;
    claim.p = 0;
    claim.from = -1;
    for (let k = geo.start[j]!; k < geo.start[j + 1]!; k++) {
      const i = geo.adj[k]!;
      if (comm[i]! >= 0 && comm[i] !== d) consider(i, j, 0);
    }
    for (let k = geo.hopStart[j]!; k < geo.hopStart[j + 1]!; k++) {
      const i = geo.hopTo[k]!;
      if (comm[i]! >= 0 && comm[i] !== d) consider(i, j, geo.hopKm[k]!);
    }
    if (claim.from >= 0 && w.chance(claim.p, 'front', w.year, pass, geo.cell[j]!)) flips.push(j, claim.from);
  }
  for (let k = 0; k < flips.length; k += 2) takeCell(w, weather, flips[k]!, comm[flips[k + 1]!]!, flips[k + 1]!);
}

/** Some do not wait for their neighbour's field but walk on for a week, along a river, to the best soil anyone has heard of. */
function leap(w: World, weather: Weather): void {
  const { geo, comm, pop, room } = w;
  const jumps: [number, number][] = [];
  for (let i = 0; i < geo.n; i++) {
    const c = comm[i]!;
    if (c < 0 || w.folks[c]!.way !== 'farmer' || pop[i]! < 0.45 * room[i]! || pop[i]! < 1500) continue;
    if (!w.chance(0.03, 'leap', w.year, geo.cell[i]!)) continue;
    const f = w.folks[c]!;
    const ring = [i];
    const seen = new Set(ring);
    let from = 0;
    let best = -1;
    let most = 1500;
    for (let r = 0; r < 5; r++) {
      const to = ring.length;
      for (; from < to; from++) {
        const near: number[] = [];
        for (let k = geo.start[ring[from]!]!; k < geo.start[ring[from]! + 1]!; k++) near.push(geo.adj[k]!);
        for (let k = geo.hopStart[ring[from]!]!; k < geo.hopStart[ring[from]! + 1]!; k++) if (geo.hopKm[k]! < 90) near.push(geo.hopTo[k]!);
        for (const j of near) {
          if (seen.has(j) || geo.rough[j]! > 3.4) continue;
          seen.add(j);
          ring.push(j);
          const d = comm[j]!;
          if (d >= 0 && w.folks[d]!.way === 'farmer') continue;
          const cap = capacity(geo, f.uses, j) * (1 + geo.river[j]!);
          if (cap > most && cap > 4 * pop[j]!) {
            most = cap;
            best = j;
          }
        }
      }
    }
    if (best >= 0) jumps.push([best, i]);
  }
  for (const [j, i] of jumps) takeCell(w, weather, j, comm[i]!, i);
}

/** Settlers from `from` make the cell theirs. Part of those who lived there stay and are counted among them. */
export function takeCell(w: World, weather: Weather, j: number, c: CommId, from: number): void {
  const { geo, comm, pop, room } = w;
  const d = comm[j]!;
  if (d === c) return;
  const f = w.folk(c);
  const cap = capacity(geo, f.uses, j) * weather.factor(w, j) * (1 - 0.6 * w.worn[j]!);
  const settlers = Math.min(0.22 * pop[from]!, 0.4 * cap);
  const stay = d < 0 ? 0 : pop[j]! * (w.folk(d).way === f.way ? 0.8 : 0.45);
  if (d >= 0) blend(w, c, d, stay);
  pop[from] = pop[from]! - settlers;
  comm[j] = c;
  pop[j] = Math.max(LONELY, settlers + stay);
  room[j] = Math.max(LONELY, cap);
  if (f.way === 'farmer' && w.tilled[j]! < 0) w.tilled[j] = w.year;
}

/** Colonists take a harbour and the country next to it, if whoever lives there is too few to stop them. */
export function plant(w: World, weather: Weather, c: CommId, li: number, people: number): void {
  const { geo, comm, pop, room } = w;
  const f = w.folk(c);
  const own = [li];
  for (let k = geo.start[li]!; k < geo.start[li + 1]! && own.length < 4; k++) {
    const j = geo.adj[k]!;
    if (w.serves[j]! >= 0 && w.servesDays[j]! < 1.5) continue;
    if (geo.rough[j]! < 2.4 && capacity(geo, f.uses, j) > 1.2 * pop[j]!) own.push(j);
  }
  for (const j of own) {
    const d = comm[j]!;
    const cap = capacity(geo, f.uses, j) * weather.factor(w, j) * (1 - 0.6 * w.worn[j]!);
    if (d >= 0 && d !== c) blend(w, c, d, 0.5 * pop[j]!);
    comm[j] = c;
    pop[j] = Math.max(LONELY, 0.5 * pop[j]! + people / own.length);
    room[j] = Math.max(LONELY, cap);
    if (f.way === 'farmer' && w.tilled[j]! < 0) w.tilled[j] = w.year;
  }
}

/** Remember that people of `d` were taken in by `c`: the languages will show it. */
export function blend(w: World, c: CommId, d: CommId, people: number): void {
  const key = c * 65536 + d;
  w.blended.set(key, (w.blended.get(key) ?? 0) + people);
}
