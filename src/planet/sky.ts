/**
 * The sky as clockwork: sun, one moon whose orbit is tilted and slowly turns, wanderers, comets, new stars.
 *
 * Eclipses are not scheduled, they are found. Every new and full moon is checked for its distance from the node; if it
 * is close enough, the shadow is followed across the turning globe. Units: planet radii, days, radians.
 */
import {
  DEG,
  PI,
  TAU,
  clamp,
  clamp01,
  dacos,
  dasin,
  dcos,
  dsin,
  type Rng,
} from '../kernel/index.ts';
import type { CellId, Comet, Eclipse, GeoGrid, NewStar, Sky } from './types.ts';

/** Everything that defines a sky. Plain data: this is what gets stored and sent between threads. */
export interface SkyPlan {
  yearDays: number;
  monthDays: number;
  axialTilt: number;
  /** Tilt of the moon's path against the sun's. */
  inclination: number;
  /** Years in which the nodes go once around, backwards. */
  nodeYears: number;
  /** Days from one closest approach of the moon to the next, and how far from round its path is. */
  anomalisticDays: number;
  eccentricity: number;
  /** Mean distance of the moon in planet radii. */
  moonDistance: number;
  /** Apparent radii as seen from the planet's centre, the moon's at mean distance. */
  sunRadius: number;
  moonRadius: number;
  /** Phases at the start of year 0. */
  phase: { sun: number; moon: number; node: number; anomaly: number; spin: number };
  wanderers: Sky['wanderers'];
  comets: (Comet & { firstDay: number })[];
  newStars: NewStar[];
}

export function planSky(rng: Rng): SkyPlan {
  const r = rng.fork('orbits');
  const yearDays = 330 + r.float() * 90;
  const monthDays = 24.5 + r.float() * 9;
  const siderealMonth = 1 / (1 / monthDays + 1 / yearDays);
  const orbit = {
    yearDays,
    monthDays,
    inclination: r.range(4.7, 5.6) * DEG,
    eccentricity: r.range(0.035, 0.06),
    moonDistance: r.range(58, 72),
    sunRadius: r.range(0.00455, 0.00475),
  };
  return {
    ...orbit,
    axialTilt: r.range(19, 27) * DEG,
    nodeYears: r.range(14, 23),
    anomalisticDays: siderealMonth * r.range(1.0075, 1.0095),
    moonRadius: moonFor(orbit, r.range(230, 345)),
    phase: { sun: r.float(), moon: r.float(), node: r.float(), anomaly: r.float(), spin: r.float() },
    wanderers: planWanderers(rng.fork('wanderers'), yearDays),
    comets: planComets(rng.fork('comets'), yearDays),
    newStars: planNewStars(rng.fork('new stars'), yearDays),
  };
}

type Orbit = Pick<SkyPlan, 'yearDays' | 'monthDays' | 'inclination' | 'eccentricity' | 'moonDistance' | 'sunRadius'>;

/**
 * Size of the moon with which one place sees a total eclipse every so many years on average. Whether an eclipse is total
 * hangs on a few hundredths of the moon's width, so the size is worked out from the rarity and not the other way round.
 */
function moonFor(o: Orbit, years: number): number {
  let lo = 1 - o.eccentricity;
  let hi = 1 + o.eccentricity;
  for (let k = 0; k < 20; k++) {
    const mid = (lo + hi) / 2;
    if (totalsPerYear(o, mid) * years < 1) lo = mid;
    else hi = mid;
  }
  return o.sunRadius * hi;
}

/**
 * Total eclipses per year for one place: new moons that pass close enough to a node, times the width of the full shadow
 * averaged over the moon's near and far passages. The factor was measured against the full geometry below.
 */
function totalsPerYear(o: Orbit, moonToSun: number): number {
  const N = 48;
  let width = 0;
  for (let k = 0; k < N; k++) {
    const nearer = o.eccentricity * dcos((TAU * (k + 0.5)) / N);
    width += Math.max(0, o.moonDistance * (moonToSun - 1 + nearer) + 0.5) / N;
  }
  return (0.29 * (o.yearDays / o.monthDays) * o.sunRadius * width) / (o.moonDistance * dsin(o.inclination));
}

function planWanderers(r: Rng, yearDays: number): Sky['wanderers'] {
  const n = r.between(2, 5);
  const colours = r.shuffle(['white', 'red', 'yellow', 'blue', 'grey']);
  const out: Sky['wanderers'] = [];
  for (let id = 0; id < n; id++)
    out.push({ id, synodicDays: yearDays * r.range(0.32, 2.2), colour: colours[id]!, brightness: r.range(0.35, 1) });
  return out.sort((a, b) => b.brightness - a.brightness).map((w, id) => ({ ...w, id }));
}

function planComets(r: Rng, yearDays: number): SkyPlan['comets'] {
  const n = r.between(1, 3);
  const looks = r.shuffle(['red', 'white', 'broom', 'spear', 'hair', 'feather', 'horn']);
  const out: SkyPlan['comets'] = [];
  for (let id = 0; id < n; id++) {
    const periodYears = r.range(40, 180);
    out.push({
      id,
      firstYear: Math.floor(r.float() * periodYears),
      firstDay: Math.floor(r.float() * yearDays),
      periodYears,
      brightness: r.range(0.35, 1),
      look: looks[id]!,
    });
  }
  return out;
}

function planNewStars(r: Rng, yearDays: number): NewStar[] {
  const n = r.weighted([0.18, 0.34, 0.32, 0.16]);
  const out: NewStar[] = [];
  for (let k = 0; k < n; k++)
    out.push({
      year: r.int(8000),
      day: Math.floor(r.float() * yearDays),
      duration: r.between(20, 640),
      declination: dasin(r.range(-1, 1)),
      brightness: r.range(0.4, 1),
    });
  return out.sort((a, b) => a.year - b.year || a.day - b.day);
}

/** Share of a disc of radius `a` covered by one of radius `b` whose centre is `d` away. */
function covered(a: number, b: number, d: number): number {
  if (d >= a + b) return 0;
  if (d <= b - a) return 1;
  if (d <= a - b) return (b * b) / (a * a);
  const ca = (d * d + a * a - b * b) / (2 * d * a);
  const cb = (d * d + b * b - a * a) / (2 * d * b);
  const alpha = dacos(clamp(ca, -1, 1));
  const beta = dacos(clamp(cb, -1, 1));
  const lens = a * a * (alpha - ca * dsin(alpha)) + b * b * (beta - cb * dsin(beta));
  return clamp01(lens / (PI * a * a));
}

const frac = (x: number): number => x - Math.floor(x);

export function makeSky(grid: GeoGrid, plan: SkyPlan): Sky {
  const { yearDays, monthDays, inclination, phase } = plan;
  const sinTilt = dsin(plan.axialTilt);
  const cosTilt = dcos(plan.axialTilt);
  const tropicalMonth = 1 / (1 / monthDays + 1 / yearDays);
  const nodeRate = 1 / (plan.nodeYears * yearDays);

  /** Ecliptic longitude of the sun, turns; 0 is the spring equinox of the north. */
  const sunAt = (t: number): number => frac(phase.sun + frac(t / yearDays));
  const nodeAt = (t: number): number => frac(phase.node - frac(t * nodeRate));
  /** Mean moon plus the largest term of its unevenness. */
  const anomalyAt = (t: number): number => frac(phase.anomaly + frac(t / plan.anomalisticDays));
  const moonAt = (t: number): number =>
    phase.moon + frac(t / tropicalMonth) + (2 * plan.eccentricity * dsin(anomalyAt(t) * TAU)) / TAU;
  const distanceAt = (t: number): number => plan.moonDistance * (1 - plan.eccentricity * dcos(anomalyAt(t) * TAU));

  /** Moment near `t0` at which moon minus sun is `target` turns. */
  const syzygy = (t0: number, target: number): number => {
    let t = t0;
    for (let k = 0; k < 6; k++) {
      let e = frac(moonAt(t) - sunAt(t) - target);
      if (e > 0.5) e -= 1;
      t -= e * monthDays;
      if (Math.abs(e) < 1e-9) break;
    }
    return t;
  };

  /** Moon's direction and distance: ecliptic turns and latitude in radians. */
  const moonPlace = (t: number): { lon: number; lat: number; dist: number } => {
    const lon = moonAt(t);
    const lat = dasin(dsin(inclination) * dsin((lon - nodeAt(t)) * TAU));
    return { lon, lat, dist: distanceAt(t) };
  };

  /** Ecliptic direction to equatorial unit vector. */
  const equatorial = (lonTurns: number, lat: number, out: Float64Array): void => {
    const cl = dcos(lat);
    const ex = cl * dcos(lonTurns * TAU);
    const ey = cl * dsin(lonTurns * TAU);
    const ez = dsin(lat);
    out[0] = ex;
    out[1] = ey * cosTilt - ez * sinTilt;
    out[2] = ey * sinTilt + ez * cosTilt;
  };

  /** Turn of the globe against the stars at time t; noon follows the sun. */
  const spinAt = (t: number): number => frac(phase.spin + frac(t) + frac(t / yearDays));

  /** Scratch vectors: sun, moon, and the axis of the moon's shadow. */
  const S = new Float64Array(3);
  const M = new Float64Array(3);
  const A = new Float64Array(3);

  /** From the frame of the stars into that of the globe at time t. */
  const overGround = (v: Float64Array, t: number): void => {
    const a = spinAt(t) * TAU;
    const ca = dcos(a);
    const sa = dsin(a);
    const x = v[0]! * ca + v[1]! * sa;
    v[1] = v[1]! * ca - v[0]! * sa;
    v[0] = x;
  };

  /**
   * The shadow of the moon at time t, over the ground: direction of the sun in S, and in A the point where the axis of the
   * shadow crosses the plane through the globe's centre that is square to the sun. Returns the moon's distance from it.
   */
  const castShadow = (t: number): number => {
    const m = moonPlace(t);
    equatorial(sunAt(t), 0, S);
    equatorial(m.lon, m.lat, A);
    const along = A[0]! * S[0]! + A[1]! * S[1]! + A[2]! * S[2]!;
    for (let c = 0; c < 3; c++) A[c] = m.dist * (A[c]! - along * S[c]!);
    overGround(S, t);
    overGround(A, t);
    return m.dist * along;
  };

  const solar = (t0: number): Eclipse | undefined => {
    const met = moonPlace(t0);
    // Beyond this the penumbra misses the globe.
    if (Math.abs(met.lat) > (1 + 0.6) / met.dist + 1e-3) return undefined;

    // The shadow at a few moments around new moon.
    const N = 25;
    const pace = 0.32 / (N - 1);
    const time = (k: number): number => t0 + pace * (k - (N - 1) / 2);
    const sun = new Float64Array(3 * N);
    const axis = new Float64Array(3 * N);
    const axis2 = new Float64Array(N);
    let nearest = Infinity;
    for (let k = 0; k < N; k++) {
      castShadow(time(k));
      sun.set(S, 3 * k);
      axis.set(A, 3 * k);
      axis2[k] = A[0]! * A[0]! + A[1]! * A[1]! + A[2]! * A[2]!;
      nearest = Math.min(nearest, Math.sqrt(axis2[k]!));
    }
    const d0 = castShadow(t0);
    const sunR = plan.sunRadius;
    const moonR = plan.moonRadius * plan.moonDistance;
    /** Obscuration for an observer at height `up` towards the sun whose offset from the shadow axis is `off`. */
    const obscured = (off: number, up: number, d: number): number => {
      const gap = d - up;
      return covered(sunR, moonR / gap, off / gap);
    };
    const magnitude = nearest < 1 ? obscured(0, Math.sqrt(1 - nearest * nearest), d0) : obscured(nearest - 1, 0, d0);
    if (magnitude < 0.004) return undefined;
    const widest = (sunR * d0 + moonR) * 1.05;

    const seenFrom = (cell: CellId): number => {
      const gx = grid.x[cell]!;
      const gy = grid.y[cell]!;
      const gz = grid.z[cell]!;
      const upAt = (k: number): number => gx * sun[3 * k]! + gy * sun[3 * k + 1]! + gz * sun[3 * k + 2]!;
      const alongAxis = (k: number): number => gx * axis[3 * k]! + gy * axis[3 * k + 1]! + gz * axis[3 * k + 2]!;
      // The moment at which the axis passes closest while the sun is up...
      let best = -1;
      let least = widest * widest;
      for (let k = 0; k < N; k++) {
        const up = upAt(k);
        if (up < 0) continue;
        const off2 = 1 - up * up - 2 * alongAxis(k) + axis2[k]!;
        if (off2 < least) {
          least = off2;
          best = k;
        }
      }
      if (best < 0) return 0;
      // ... and then more closely, on parabolas through three of the moments.
      const mid = Math.max(1, Math.min(N - 2, best));
      const between = (a: number, b: number, c: number, u: number): number => b + 0.5 * u * (c - a + u * (a - 2 * b + c));
      const u0 = upAt(mid - 1);
      const u1 = upAt(mid);
      const u2 = upAt(mid + 1);
      const o0 = axis2[mid - 1]! - 2 * alongAxis(mid - 1);
      const o1 = axis2[mid]! - 2 * alongAxis(mid);
      const o2 = axis2[mid + 1]! - 2 * alongAxis(mid + 1);
      const height = (u: number): number => between(u0, u1, u2, u);
      const offset2 = (u: number): number => 1 - height(u) * height(u) + between(o0, o1, o2, u);
      let u = best - mid;
      for (let h = 0.8; h > 0.01; h /= 5) {
        const l = offset2(u - h);
        const c = offset2(u);
        const r = offset2(u + h);
        const bent = l - 2 * c + r;
        if (bent > 0) u = clamp(u + clamp((0.5 * h * (l - r)) / bent, -h, h), -1, 1);
      }
      if (height(u) < 0) {
        // The sun rises or sets in the middle of it: what counts is the last sight of it at the horizon.
        let day = best - mid;
        let night = u;
        for (let k = 0; k < 12; k++) {
          const half = (day + night) / 2;
          if (height(half) < 0) night = half;
          else day = half;
        }
        u = day;
      }
      // The full shadow is narrow: the last word needs the exact place, not one read off a parabola.
      const d = castShadow(time(mid + u));
      const up = Math.max(0, gx * S[0]! + gy * S[1]! + gz * S[2]!);
      const qx = A[0]! + up * S[0]! - gx;
      const qy = A[1]! + up * S[1]! - gy;
      const qz = A[2]! + up * S[2]! - gz;
      return obscured(Math.sqrt(qx * qx + qy * qy + qz * qz), up, d);
    };
    return { kind: 'solar', ...dateOf(t0), magnitude, seenFrom };
  };

  const lunar = (t0: number): Eclipse | undefined => {
    const at = moonPlace(t0);
    // Radii of moon and planet's full shadow at the moon's distance, as angles.
    const moonR = (plan.moonRadius * plan.moonDistance) / at.dist;
    const shadow = 1 / at.dist - plan.sunRadius;
    const off = Math.abs(at.lat) * dcos(inclination);
    const magnitude = covered(moonR, shadow, off);
    if (magnitude < 0.004) return undefined;
    // Speed of the moon across the shadow, radians per day.
    const speed = TAU / monthDays;
    const half = Math.sqrt(Math.max(0, (moonR + shadow) * (moonR + shadow) - off * off)) / speed;
    const N = 17;
    const moon = new Float64Array(3 * N);
    const dark = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      const dt = half * ((2 * k) / (N - 1) - 1);
      const m = moonPlace(t0 + dt);
      equatorial(m.lon, m.lat, M);
      overGround(M, t0 + dt);
      moon.set(M, 3 * k);
      dark[k] = covered(moonR, shadow, Math.sqrt(off * off + dt * speed * dt * speed));
    }
    const seenFrom = (cell: CellId): number => {
      const gx = grid.x[cell]!;
      const gy = grid.y[cell]!;
      const gz = grid.z[cell]!;
      let best = 0;
      for (let k = 0; k < N; k++)
        if (dark[k]! > best && gx * moon[3 * k]! + gy * moon[3 * k + 1]! + gz * moon[3 * k + 2]! >= 1 / at.dist) best = dark[k]!;
      return best;
    };
    return { kind: 'lunar', ...dateOf(t0), magnitude, seenFrom };
  };

  const dateOf = (t: number): { year: number; day: number } => {
    const year = Math.floor(t / yearDays);
    return { year, day: Math.floor(t - year * yearDays) };
  };

  return {
    yearDays,
    monthDays,
    axialTilt: plan.axialTilt,
    wanderers: plan.wanderers,
    comets: plan.comets,
    newStars: plan.newStars,
    eclipses(fromYear, toYear) {
      const out: Eclipse[] = [];
      const start = fromYear * yearDays;
      const end = (toYear + 1) * yearDays;
      const first = Math.floor(start / monthDays) - 1;
      const last = Math.ceil(end / monthDays) + 1;
      const offset = frac(phase.moon - phase.sun);
      for (let n = first; n <= last; n++) {
        for (const kind of ['solar', 'lunar'] as const) {
          const target = kind === 'solar' ? 0 : 0.5;
          const t = syzygy((n + target - offset) * monthDays, target);
          if (t < start || t >= end) continue;
          const e = kind === 'solar' ? solar(t) : lunar(t);
          if (e) out.push(e);
        }
      }
      return out;
    },
    apparitions(fromYear, toYear) {
      const out: { comet: Comet; year: number; day: number }[] = [];
      for (const c of plan.comets) {
        const n0 = Math.max(0, Math.ceil((fromYear - c.firstYear - 1) / c.periodYears));
        for (let n = n0; ; n++) {
          const t = c.firstYear + c.firstDay / yearDays + n * c.periodYears;
          const year = Math.floor(t);
          if (year > toYear) break;
          if (year >= fromYear) out.push({ comet: c, year, day: Math.floor((t - year) * yearDays) });
        }
      }
      return out.sort((a, b) => a.year - b.year || a.day - b.day || a.comet.id - b.comet.id);
    },
  };
}
