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
  datan2,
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
  const moonDistance = r.range(52, 68);
  const sunRadius = r.range(0.00455, 0.00475);
  const eccentricity = r.range(0.035, 0.06);
  return {
    yearDays,
    monthDays,
    axialTilt: r.range(19, 27) * DEG,
    inclination: r.range(4.7, 5.6) * DEG,
    nodeYears: r.range(14, 23),
    anomalisticDays: siderealMonth * r.range(1.0075, 1.0095),
    eccentricity,
    moonDistance,
    sunRadius,
    // Just large enough to cover the sun when it stands near; most central eclipses are total, some leave a ring.
    moonRadius: sunRadius * r.range(1.012, 1.03),
    phase: { sun: r.float(), moon: r.float(), node: r.float(), anomaly: r.float(), spin: r.float() },
    wanderers: planWanderers(rng.fork('wanderers'), yearDays),
    comets: planComets(rng.fork('comets'), yearDays),
    newStars: planNewStars(rng.fork('new stars'), yearDays),
  };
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

  const S = new Float64Array(3);
  const M = new Float64Array(3);

  const solar = (t0: number): { eclipse: Eclipse } | undefined => {
    const at = moonPlace(t0);
    // Beyond this the penumbra misses the globe.
    const reach = (1 + 0.6) / at.dist + 1e-3;
    if (Math.abs(at.lat) > reach) return undefined;

    // The shadow axis in the plane through the planet's centre, square to the sun, at a few moments around new moon.
    const day = 1;
    const span = 0.16 * day;
    const N = 9;
    const px = new Float64Array(N);
    const py = new Float64Array(N);
    const pz = new Float64Array(N);
    const sx = new Float64Array(N);
    const sy = new Float64Array(N);
    const sz = new Float64Array(N);
    const dist = new Float64Array(N);
    const turn = new Float64Array(N);
    let nearest = Infinity;
    for (let k = 0; k < N; k++) {
      const t = t0 + span * ((2 * k) / (N - 1) - 1);
      const m = moonPlace(t);
      equatorial(sunAt(t), 0, S);
      equatorial(m.lon, m.lat, M);
      const along = m.dist * (M[0]! * S[0]! + M[1]! * S[1]! + M[2]! * S[2]!);
      px[k] = m.dist * M[0]! - along * S[0]!;
      py[k] = m.dist * M[1]! - along * S[1]!;
      pz[k] = m.dist * M[2]! - along * S[2]!;
      sx[k] = S[0]!;
      sy[k] = S[1]!;
      sz[k] = S[2]!;
      dist[k] = along;
      turn[k] = spinAt(t) * TAU;
      nearest = Math.min(nearest, Math.sqrt(px[k]! * px[k]! + py[k]! * py[k]! + pz[k]! * pz[k]!));
    }
    const sunR = plan.sunRadius;
    const moonR = plan.moonRadius * plan.moonDistance;
    /** Obscuration for an observer at height `up` towards the sun whose offset from the shadow axis is `off`. */
    const obscured = (off: number, up: number, d: number): number => {
      const gap = d - up;
      return covered(sunR, moonR / gap, off / gap);
    };
    const mid = (N - 1) / 2;
    const d0 = dist[mid]!;
    const magnitude =
      nearest < 1 ? obscured(0, Math.sqrt(1 - nearest * nearest), d0) : obscured(nearest - 1, 0, d0);
    if (magnitude < 0.004) return undefined;

    const seenFrom = (cell: CellId): number => {
      const gx = grid.x[cell]!;
      const gy = grid.y[cell]!;
      const gz = grid.z[cell]!;
      const widest = (sunR * d0 + moonR) * 1.05;
      let best = 0;
      const at = (f: number): number => {
        const k = Math.min(N - 2, Math.floor(f));
        const u = f - k;
        const a = turn[k]! + u * wrapStep(turn[k + 1]! - turn[k]!);
        const ca = dcos(a);
        const sa = dsin(a);
        const ox = gx * ca - gy * sa;
        const oy = gx * sa + gy * ca;
        const ux = sx[k]! + u * (sx[k + 1]! - sx[k]!);
        const uy = sy[k]! + u * (sy[k + 1]! - sy[k]!);
        const uz = sz[k]! + u * (sz[k + 1]! - sz[k]!);
        const up = ox * ux + oy * uy + gz * uz;
        if (up < 0) return -1;
        const qx = px[k]! + u * (px[k + 1]! - px[k]!) - (ox - up * ux);
        const qy = py[k]! + u * (py[k + 1]! - py[k]!) - (oy - up * uy);
        const qz = pz[k]! + u * (pz[k + 1]! - pz[k]!) - (gz - up * uz);
        const off = Math.sqrt(qx * qx + qy * qy + qz * qz);
        if (off > widest) return 0;
        return obscured(off, up, dist[k]! + u * (dist[k + 1]! - dist[k]!));
      };
      let bf = -1;
      const steps = 24;
      for (let s = 0; s <= steps; s++) {
        const f = ((N - 1) * s) / steps;
        const v = at(Math.min(f, N - 1 - 1e-9));
        if (v > best) {
          best = v;
          bf = f;
        }
      }
      if (bf < 0) return 0;
      let w = (N - 1) / steps;
      for (let k = 0; k < 9; k++) {
        w /= 2;
        for (const f of [bf - w, bf + w]) {
          if (f < 0 || f >= N - 1) continue;
          const v = at(f);
          if (v > best) {
            best = v;
            bf = f;
          }
        }
      }
      return best;
    };
    return { eclipse: { kind: 'solar', ...dateOf(t0), magnitude, seenFrom } };
  };

  const lunar = (t0: number): { eclipse: Eclipse } | undefined => {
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
    const seenFrom = (cell: CellId): number => {
      let best = 0;
      const steps = 8;
      for (let s = -steps; s <= steps; s++) {
        const dt = (half * s) / steps;
        const m = moonPlace(t0 + dt);
        equatorial(m.lon, m.lat, M);
        const a = spinAt(t0 + dt) * TAU;
        const ox = grid.x[cell]! * dcos(a) - grid.y[cell]! * dsin(a);
        const oy = grid.x[cell]! * dsin(a) + grid.y[cell]! * dcos(a);
        if (ox * M[0]! + oy * M[1]! + grid.z[cell]! * M[2]! < 1 / at.dist) continue;
        const d = Math.sqrt(off * off + dt * speed * dt * speed);
        best = Math.max(best, covered(moonR, shadow, d));
      }
      return best;
    };
    return { eclipse: { kind: 'lunar', ...dateOf(t0), magnitude, seenFrom } };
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
          if (e) out.push(e.eclipse);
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

function wrapStep(d: number): number {
  return d < -PI ? d + TAU : d > PI ? d - TAU : d;
}
void datan2;
