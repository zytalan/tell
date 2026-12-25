/**
 * The town on its squares: where people settled first, where they built what the history knows of, what lay outside the
 * walls. Everything is decided when it was built, from what stood there at the time.
 */
import { clamp, clamp01, datan2, Noise3, TAU, type Rng } from '../kernel/index.ts';
import type { Chronicle } from '../history/query.ts';
import type { Settlement, Work } from '../history/types.ts';
import { bearing, type Country } from './country.ts';
import type { Fabric, Quarter, QuarterKind, SitePlan, Square } from './types.ts';

/** Persons to the hectare where houses stand close. */
const DENSITY: Record<Fabric, number> = { brick: 240, stone: 200, daub: 160, timber: 130 };
export const SQUARE_HA = 0.04;

export interface Ground {
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** Land squares in the order in which a growing town takes them, and the place of each in that order. */
  order: Int32Array;
  rank: Float64Array;
  water: Uint8Array;
  /** Distance to the water in squares; negative in it. */
  bank: Float32Array;
  height: Float32Array;
  noise: Noise3;
}

/** A building or a quarter with the squares it stands on and the years in which it stood. */
export interface Place {
  kind: QuarterKind;
  squares: Square[];
  spans: { from: number; to: number }[];
  work?: Work;
  people?: number;
  /** Ground that nobody dares to build on when the house of the god has gone. */
  holy: boolean;
}

export const squaresFor = (fabric: Fabric, people: number): number => people / (DENSITY[fabric] * SQUARE_HA);

export function groundOf(t: Settlement, country: Country, most: number, rng: Rng): Ground {
  const n = Math.max(12, squaresFor(country.fabric, most));
  const reach = Math.min(44, Math.ceil(Math.sqrt(n / Math.PI) * (country.water === 'none' ? 1.22 : 1.42)) + 6);
  const w = reach * 2 + 1;
  const h = w;
  const noise = new Noise3(rng.fork('ground'));
  const water = new Uint8Array(w * h);
  const bank = new Float32Array(w * h).fill(99);
  const height = new Float32Array(w * h);
  const cost = new Float64Array(w * h);
  const shore = country.shore ?? [1, 0];
  const off = 2.6 + 0.22 * Math.sqrt(n);
  const wide = country.water === 'river' ? 1.5 + 4.5 * country.river : Infinity;
  const { motive } = t.name;
  const hill = motive.t === 'describe' && motive.concepts.some((c) => c === 'hill' || c === 'mountain' || c === 'peak' || c === 'rock' || c === 'high');
  const knoll = rng.fork('knoll').range(0.6, 1.6) + (hill ? rng.fork('hill').range(3.5, 8) : 0);
  const broad = hill ? 6 + 0.35 * reach : 7;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const q = y * w + x;
      const dx = x - reach;
      const dy = y - reach;
      const d = Math.sqrt(dx * dx + dy * dy);
      const n1 = noise.fbm(x / 9, y / 9, 0.5, 2);
      cost[q] = d * (1 + 0.3 * n1) + 0.35 * noise.at(x / 2.5, y / 2.5, 9);
      const rise = knoll / (1 + (d / broad) * (d / broad) * (d / broad));
      let low = 0.5 + 0.35 * noise.at(x / 7, y / 7, 3.5) + rise;
      if (country.water !== 'none') {
        const along = dx * -shore[1] + dy * shore[0];
        const edge = off + 1.6 * noise.at(along / 11, 0, 17) + 0.5 * noise.at(along / 4, 0, 21);
        const s = edge - (dx * shore[0] + dy * shore[1]);
        bank[q] = s;
        if (s < 0 && s > -wide) {
          water[q] = country.water === 'river' ? 1 : 2;
          cost[q] = Infinity;
          low = -1;
        } else if (s < 0) cost[q] = 1e6 + d;
        else low += Math.min(3.5, 0.16 * s);
      } else low += 0.02 * (dx * country.wind[0] + dy) + 0.6;
      height[q] = low;
    }
  const land: number[] = [];
  for (let q = 0; q < w * h; q++) if (cost[q]! < Infinity) land.push(q);
  land.sort((a, b) => cost[a]! - cost[b]! || a - b);
  const rank = new Float64Array(w * h).fill(Infinity);
  land.forEach((q, i) => (rank[q] = i));
  return { w, h, cx: reach, cy: reach, order: Int32Array.from(land), rank, water, bank, height, noise };
}

/** The years in which a building stood. */
function standing(work: Work, end: number): Place['spans'] {
  const out: Place['spans'] = [];
  let from = work.built;
  let up = true;
  for (const x of work.history) {
    if (x.what === 'rebuilt') {
      if (!up) [from, up] = [x.year, true];
    } else if (x.what !== 'robbed' && up) {
      out.push({ from, to: Math.max(from, x.year) });
      up = false;
    }
  }
  if (up && end > from) out.push({ from, to: end });
  return out;
}

const KINDS: Partial<Record<Work['kind'], QuarterKind>> = { temple: 'temple', palace: 'palace', archive: 'archive', granary: 'granary', harbour: 'harbour', market: 'market', workshop: 'workshops', tomb: 'cemetery', stela: 'open' };

/** Squares along and across, for a town of so many. */
function sizeOf(kind: Work['kind'], people: number): [number, number] {
  const k = people < 800 ? 0 : people < 3000 ? 1 : people < 8000 ? 2 : 3;
  switch (kind) {
    case 'temple':
      return ([[1, 1], [2, 1], [2, 2], [3, 2]] as const)[k]!.slice() as [number, number];
    case 'palace':
      return ([[2, 1], [2, 2], [3, 2], [3, 3]] as const)[k]!.slice() as [number, number];
    case 'market':
      return ([[1, 1], [2, 1], [2, 2], [3, 2]] as const)[k]!.slice() as [number, number];
    case 'workshop':
      return k < 2 ? [2, 1] : [3, 2];
    case 'harbour':
      return k < 2 ? [2, 1] : [3, 1];
    case 'granary':
      return k < 2 ? [1, 1] : [2, 1];
    default:
      return [1, 1];
  }
}

export function placesOf(t: Settlement, country: Country, g: Ground, peopleIn: (year: number) => number, end: number, rng: Rng): Place[] {
  const places: Place[] = [];
  const { w, h, order, rank, cx, cy, noise } = g;
  const middle = (p: Place): [number, number] => {
    let x = 0;
    let y = 0;
    for (const q of p.squares) {
      x += q % w;
      y += Math.floor(q / w);
    }
    return [x / p.squares.length, y / p.squares.length];
  };
  const near = (kinds: readonly QuarterKind[], year: number): [number, number] | undefined => {
    const p = places.filter((x) => kinds.includes(x.kind) && x.spans.some((s) => s.from <= year && year < s.to)).at(-1);
    return p && middle(p);
  };
  /** The best free block of a x b squares, by a mark that is to be as small as possible. */
  const site = (a: number, b: number, year: number, upTo: number, mark: (x: number, y: number, u: number) => number, key: number, from = 0): Square[] | undefined => {
    const n = Math.min(order.length, Math.max(6, Math.ceil(upTo)));
    const block = new Set<number>();
    for (const p of places) if (p.holy || p.spans.some((s) => s.to > year)) for (const q of p.squares) block.add(q);
    let best: Square[] | undefined;
    let least = Infinity;
    for (let i = Math.floor(from); i < n; i++) {
      const q = order[i]!;
      const x = q % w;
      const y = Math.floor(q / w);
      const m = mark(x + (a - 1) / 2, y + (b - 1) / 2, i / Math.max(1, n)) + 0.06 * noise.at(x * 1.7 + 0.3, y * 1.7, key + 0.5);
      if (m >= least) continue;
      const list: Square[] = [];
      for (let j = 0; j < b && list.length >= 0; j++)
        for (let k = 0; k < a; k++) {
          const p = (y + j) * w + x + k;
          if (x + k >= w || y + j >= h || rank[p]! >= n || block.has(p)) {
            j = b;
            break;
          }
          list.push(p);
        }
      if (list.length < a * b) continue;
      least = m;
      best = list;
    }
    return best;
  };
  const dist = (x: number, y: number, to: readonly [number, number] | undefined): number => (to ? Math.sqrt((x - to[0]) * (x - to[0]) + (y - to[1]) * (y - to[1])) : 0) / w;
  /** Where the dead are taken: away from the water and not into the wind that blows over the town. */
  const grave = graveSide(country, rng);

  const works = t.works.slice().sort((a, b) => a.built - b.built || a.id - b.id);
  const jobs: { year: number; run(): void }[] = works.map((work) => ({
    year: work.built,
    run: () => {
      const kind = KINDS[work.kind];
      if (!kind) return;
      const spans = standing(work, end);
      const people = peopleIn(work.built);
      const town = squaresFor(country.fabric, Math.max(people, 200));
      let [a, b] = sizeOf(work.kind, people);
      const r = rng.fork('work', work.id);
      if (r.chance(0.5)) [a, b] = [b, a];
      const add = (squares: Square[] | undefined): void => {
        if (squares) places.push({ kind, squares, spans, work, holy: work.kind === 'temple' });
      };
      switch (work.kind) {
        case 'temple': {
          // Holy ground stays holy: a new house for a god goes where one has fallen.
          const old = places.find((p) => p.kind === 'temple' && p.spans.every((s) => s.to <= work.built));
          if (old) {
            old.holy = false;
            add(old.squares.slice());
            break;
          }
          const first = !places.some((p) => p.kind === 'temple');
          const u0 = first ? 0.02 : r.range(0.12, 0.85);
          add(site(a, b, work.built, town, (_x, _y, u) => Math.abs(u - u0), work.id) ?? site(1, 1, work.built, town * 1.3 + 4, (_x, _y, u) => u, work.id));
          break;
        }
        case 'palace': {
          // The first stands in the middle. Later ones need more room than the middle has left.
          const first = !places.some((p) => p.kind === 'palace');
          const mark = (_x: number, _y: number, u: number): number => Math.abs(u - (first ? 0.1 : 0.72));
          add(site(a, b, work.built, town, mark, work.id) ?? site(a, 1, work.built, town * 1.2 + 6, mark, work.id));
          break;
        }
        case 'archive':
        case 'granary':
          add(site(a, b, work.built, town, (x, y) => dist(x, y, near(['palace', 'temple'], work.built) ?? [cx, cy]), work.id));
          break;
        case 'market':
          add(site(a, b, work.built, town, (_x, _y, u) => Math.abs(u - 0.42), work.id));
          break;
        case 'workshop':
          add(site(a, b, work.built, town * 1.1 + 2, (x, y, u) => Math.abs(u - 0.85) - (0.9 * ((x - cx) * country.wind[0] + (y - cy) * country.wind[1])) / w, work.id));
          break;
        case 'harbour':
          if (country.water !== 'none') add(site(a, b, work.built, town * 1.6 + 30, (x, y) => Math.abs(g.bank[Math.round(y) * w + Math.round(x)]! - 0.6) / 4 + dist(x, y, [cx, cy]), work.id));
          break;
        case 'tomb':
          add(site(1, 1, work.built, town * 1.5 + 14, (x, y, u) => 1 - ((x - cx) * grave[0] + (y - cy) * grave[1]) / (Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) + 0.5) + Math.abs(u - 0.86), work.id, town * 1.1 + 2));
          break;
        case 'stela':
          add(site(1, 1, work.built, town, (x, y) => dist(x, y, near(['temple'], work.built) ?? [cx, cy]), work.id));
          break;
        default:
          break;
      }
    },
  }));
  t.quarters.forEach((x, i) =>
    jobs.push({
      year: x.from,
      run: () => {
        const town = squaresFor(country.fabric, Math.max(200, peopleIn(x.from)));
        const [a, b] = town < 120 ? [2, 1] : town < 500 ? [2, 2] : [3, 2];
        // Strangers live where the goods come in.
        const quay = near(['harbour'], x.from);
        const squares = site(a, b, x.from, town * 1.06 + 3, (px, py, u) => (quay ? dist(px, py, quay) * 2 : Math.abs(u - 0.9)), 500 + i);
        if (squares) places.push({ kind: 'merchants', squares, spans: [{ from: x.from, to: Math.min(end, x.to) }], people: x.comm, holy: false });
      },
    }),
  );
  jobs.sort((a, b) => a.year - b.year);
  for (const j of jobs) j.run();
  return places.filter((p) => p.spans.length > 0);
}

/** Away from the water and from the side the wind comes from. */
function graveSide(country: Country, rng: Rng): readonly [number, number] {
  const r = rng.fork('graves');
  let x = country.wind[0] * 0.6 + r.range(-0.8, 0.8);
  let y = country.wind[1] * 0.6 + r.range(-0.8, 0.8);
  if (country.shore) {
    x -= country.shore[0] * 1.2;
    y -= country.shore[1] * 1.2;
  }
  const l = Math.max(1e-6, Math.sqrt(x * x + y * y));
  return [x / l, y / l];
}

/** A town wall as it was laid out in one year. */
interface Ring {
  from: number;
  to: number;
  squares: Square[];
  gates: Square[];
}

const SIDES = 28;

/** Direction from the middle in steps of a full turn / SIDES, distance in squares, and how far towards the next step. */
function polar(g: Ground, q: Square): [number, number, number] {
  const dx = (q % g.w) - g.cx;
  const dy = Math.floor(q / g.w) - g.cy;
  const a = ((datan2(dy, dx) + TAU) / TAU) * SIDES;
  const k = Math.floor(a);
  return [k % SIDES, Math.sqrt(dx * dx + dy * dy), a - k];
}

function ringsOf(t: Settlement, country: Country, g: Ground, peopleIn: (year: number) => number, end: number, roads: readonly (readonly [number, number])[]): Ring[] {
  const out: Ring[] = [];
  const { w, h, order, rank } = g;
  const lay = (year: number): Ring => {
    // Nobody builds a wall around every last shed: it takes the outline of the town with a few straight stretches.
    const n = Math.max(4, Math.min(order.length, squaresFor(country.fabric, Math.max(150, peopleIn(year))) * 1.02));
    const far = new Float64Array(SIDES);
    for (let i = 0; i < n; i++) {
      const [k, d] = polar(g, order[i]!);
      far[k] = Math.max(far[k]!, d);
    }
    const smooth = Float64Array.from(far, (_, k) => (far[(k + SIDES - 2) % SIDES]! + far[(k + SIDES - 1) % SIDES]! + far[k]! + far[(k + 1) % SIDES]! + far[(k + 2) % SIDES]!) / 5 + 0.4);
    const inside = (x: number, y: number): boolean => {
      const [k, d, t] = polar(g, y * w + x);
      return d <= smooth[k]! * (1 - t) + smooth[(k + 1) % SIDES]! * t;
    };
    const squares: Square[] = [];
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const q = y * w + x;
        if (rank[q]! === Infinity || g.bank[q]! < 0 || inside(x, y)) continue;
        if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) squares.push(q);
      }
    const gates: Square[] = [];
    for (const [rx, ry] of roads) {
      let best = -1;
      let most = -Infinity;
      for (const q of squares) {
        const dx = (q % w) - g.cx;
        const dy = Math.floor(q / w) - g.cy;
        const m = (dx * rx + dy * ry) / Math.max(1, Math.sqrt(dx * dx + dy * dy));
        if (m > most) [best, most] = [q, m];
      }
      if (best >= 0 && most > 0.8 && !gates.includes(best)) gates.push(best);
    }
    return { from: year, to: end, squares, gates };
  };
  for (const wall of t.works.filter((x) => x.kind === 'wall')) {
    let ring = lay(wall.built);
    let size = peopleIn(wall.built);
    out.push(ring);
    for (const x of wall.history) {
      if (x.what === 'demolished' || x.what === 'collapsed' || x.what === 'burned') ring.to = Math.min(ring.to, x.year);
      else if (x.what === 'rebuilt') {
        const now = peopleIn(x.year);
        if (now > size * 1.3 || now < size * 0.55) {
          ring.to = Math.min(ring.to, x.year);
          ring = lay(x.year);
          size = now;
        } else {
          const { squares, gates } = ring;
          if (ring.to < x.year) ring = { from: x.year, to: end, squares, gates };
          else continue;
        }
        out.push(ring);
      }
    }
  }
  return out;
}

/** The roads that led out of a town, by the towns at their other end; busiest first. */
export function roadsOf(ch: Chronicle, t: Settlement): (readonly [number, number])[] {
  const by = new Map<number, number>();
  for (const r of ch.history.routes) {
    if (r.a !== t.id && r.b !== t.id) continue;
    const far = r.a === t.id ? r.b : r.a;
    by.set(far, (by.get(far) ?? 0) + r.volume * (r.to - r.from));
  }
  const towns = [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => bearing(ch.planet, t.cell, ch.town(id).cell));
  const out: (readonly [number, number])[] = [];
  for (const b of towns) if (out.length < 4 && out.every((o) => o[0] * b[0] + o[1] * b[1] < 0.6)) out.push(b);
  // Every place has a way in and a way out.
  if (out.length === 0) out.push([0, 1]);
  if (out.length === 1) out.push([-out[0]![0], -out[0]![1]]);
  return out;
}

export interface Townscape {
  plan: SitePlan;
  /** Squares of a quarter kind in a stratum. */
  of(stratum: number, kind: QuarterKind): Square[];
}

/** Fill in the quarter of every square in every stratum of the town's life. */
export function drawPlan(
  t: Settlement,
  country: Country,
  g: Ground,
  places: readonly Place[],
  strata: readonly { from: number; to: number; built: boolean }[],
  peopleIn: (year: number) => number,
  end: number,
  roads: readonly (readonly [number, number])[],
  rng: Rng,
): SitePlan {
  const { w, h, order, rank, cx, cy } = g;
  const n = w * h;
  const quarters: Quarter[] = [];
  const squares = new Int16Array(strata.length * n).fill(-1);
  const add = (q: Quarter): number => quarters.push(q) - 1;
  const rings = ringsOf(t, country, g, peopleIn, end, roads);
  const ofPlace = places.map((p) => add({ kind: p.kind, from: p.spans[0]!.from, to: p.spans.at(-1)!.to, ...(p.work ? { work: p.work.id } : {}), ...(p.people !== undefined ? { people: p.people } : {}) }));
  const holy = places.map((p) => (p.kind === 'temple' ? add({ kind: 'open', from: p.spans.at(-1)!.to, to: end, ...(p.work ? { work: p.work.id } : {}) }) : -1));
  const ofRing = rings.map((r) => [add({ kind: 'wall', from: r.from, to: r.to }), add({ kind: 'gate', from: r.from, to: r.to })] as const);
  const span = { from: t.founded, to: end };
  const houses = add({ kind: 'houses', ...span });
  const street = add({ kind: 'street', ...span });
  const gate = add({ kind: 'gate', ...span });
  const dump = add({ kind: 'dump', ...span });
  const cemetery = add({ kind: 'cemetery', ...span });
  const grave = graveSide(country, rng);
  const side = (q: Square, d: readonly [number, number]): number => {
    const dx = (q % w) - cx;
    const dy = Math.floor(q / w) - cy;
    return (dx * d[0] + dy * d[1]) / Math.max(1, Math.sqrt(dx * dx + dy * dy));
  };

  strata.forEach((s, k) => {
    if (!s.built) return;
    const base = k * n;
    const at = Math.min(s.to, Math.max(s.from, s.to - 1));
    const middle = s.from === s.to ? s.from - 1 : (s.from + s.to) / 2;
    const town = Math.min(order.length, Math.max(4, Math.round(squaresFor(country.fabric, Math.max(40, peopleIn(middle), 0.5 * peopleIn(at))))));
    for (let i = 0; i < town; i++) squares[base + order[i]!] = houses;
    const ring = rings.findIndex((r) => r.from <= middle && middle < r.to);
    if (ring >= 0) {
      const [wall, door] = ofRing[ring]!;
      for (const q of rings[ring]!.squares) squares[base + q] = wall;
      for (const q of rings[ring]!.gates) squares[base + q] = door;
    }
    // The ways from the gates to the middle.
    const doors = ring >= 0 ? rings[ring]!.gates : roads.map((r) => edgeOf(g, town, r)).filter((q) => q >= 0);
    for (const q of doors) {
      if (ring < 0) squares[base + q] = gate;
      const x0 = q % w;
      const y0 = Math.floor(q / w);
      const steps = Math.max(1, Math.max(Math.abs(cx - x0), Math.abs(cy - y0)));
      for (let i = 1; i < steps; i++) {
        const p = Math.round(y0 + ((cy - y0) * i) / steps) * w + Math.round(x0 + ((cx - x0) * i) / steps);
        if (squares[base + p] === houses) squares[base + p] = street;
      }
    }
    // Rubbish goes out by the nearest gate and to the lee of the town, the dead a little further.
    const outside = Math.min(order.length, Math.ceil(town * 1.9 + 60));
    let heaps = 2 + Math.round(town * 0.03);
    for (let i = town; i < outside && heaps > 0; i++) {
      const q = order[i]!;
      if (squares[base + q] !== -1 || (side(q, country.wind) < 0.75 && !doors.some((d) => near(q, d, w, 2.3)))) continue;
      squares[base + q] = dump;
      heaps--;
    }
    const field = middleOf(g, town, grave);
    const free: Square[] = [];
    for (let i = town; i < outside; i++) if (squares[base + order[i]!] === -1 && g.bank[order[i]!]! >= 0) free.push(order[i]!);
    const away = (q: Square): number => ((q % w) - field[0]) * ((q % w) - field[0]) + (Math.floor(q / w) - field[1]) * (Math.floor(q / w) - field[1]);
    free.sort((a, b) => away(a) - away(b) || a - b);
    for (const q of free.slice(0, 3 + Math.round(town * 0.05))) squares[base + q] = cemetery;
    places.forEach((p, i) => {
      const up = p.spans.some((x) => x.from <= middle && middle < x.to) || (s.from < s.to && p.spans.some((x) => Math.min(x.to, s.to) - Math.max(x.from, s.from) > 0.35 * (s.to - s.from)));
      const gone = !up && p.holy && p.spans.at(-1)!.to <= middle;
      if (up || gone) for (const q of p.squares) if (rank[q]! < town * 1.5 + 20) squares[base + q] = up ? ofPlace[i]! : holy[i]!;
    });
  });
  return { w, h, squares, quarters, water: g.water };
}

/** The middle of the burial ground: a little beyond the last houses on its side. */
function middleOf(g: Ground, town: number, [rx, ry]: readonly [number, number]): [number, number] {
  let last = 0;
  for (let i = 0; i < 60; i += 0.5) {
    const x = Math.round(g.cx + rx * i);
    const y = Math.round(g.cy + ry * i);
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) break;
    if (g.rank[y * g.w + x]! < town) last = i;
  }
  const d = last + 2.5 + 0.12 * Math.sqrt(town);
  return [g.cx + rx * d, g.cy + ry * d];
}

const near = (a: Square, b: Square, w: number, d: number): boolean => {
  const dx = (a % w) - (b % w);
  const dy = Math.floor(a / w) - Math.floor(b / w);
  return dx * dx + dy * dy <= d * d;
};

/** The last square of the town in a direction. */
function edgeOf(g: Ground, town: number, [rx, ry]: readonly [number, number]): Square {
  let best = -1;
  for (let i = 1; i < 60; i += 0.5) {
    const x = Math.round(g.cx + rx * i);
    const y = Math.round(g.cy + ry * i);
    if (x < 0 || y < 0 || x >= g.w || y >= g.h) break;
    if (g.rank[y * g.w + x]! < town) best = y * g.w + x;
  }
  return best;
}

/** 0 in the middle of the town at its largest, 1 at its edge. */
export const outward = (g: Ground, q: Square, most: number): number => clamp01(g.rank[q]! / Math.max(1, most));

export const jitter = (g: Ground, q: Square, z: number, size = 3.1): number => clamp(g.noise.at((q % g.w) / size, Math.floor(q / g.w) / size, z), -1, 1);
