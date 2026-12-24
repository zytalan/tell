/**
 * Mean climate of a planet with three circulation cells: two seasons, winds, the water they carry and drop, warmth.
 *
 * The rain model follows the water. Air picks moisture up over the sea, loses it to rising motion (the rain belt under
 * the high sun, mid-latitude storms, mountain sides), gets some back from wet ground, and arrives inland with what
 * is left. Rain shadows, monsoons, trade-wind deserts and winter-rain coasts are outcomes, not rules.
 */
import { DEG, clamp, clamp01, dexp, dpow, dsin, smoothstep } from '../kernel/index.ts';
import { blur, spacingKm } from './grid.ts';
import type { GeoGrid } from './types.ts';

export interface Climate {
  /** Degrees C: annual mean, and half the difference between warmest and coldest month. */
  temp: Float32Array;
  tempSwing: Float32Array;
  /** mm per year. */
  rain: Float32Array;
  /** -1 all in winter .. 1 all in summer. */
  rainSeason: Float32Array;
  /** mm per year that would evaporate from wet ground. */
  thirst: Float32Array;
  /** mm per year left over for rivers. */
  runoff: Float32Array;
}

/** Directions and slopes along every edge of the grid, in local east/north components. */
export interface Compass {
  east: Float32Array;
  north: Float32Array;
  /** Length in km. */
  km: Float32Array;
}

export function compassOf(grid: GeoGrid): Compass {
  const { x, y, z, adj, adjStart, count, radiusKm } = grid;
  const east = new Float32Array(adj.length);
  const north = new Float32Array(adj.length);
  const km = new Float32Array(adj.length);
  for (let i = 0; i < count; i++) {
    const sp = z[i]!;
    const cp = Math.sqrt(Math.max(0, 1 - sp * sp));
    const cl = cp > 1e-9 ? x[i]! / cp : 1;
    const sl = cp > 1e-9 ? y[i]! / cp : 0;
    for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
      const j = adj[k]!;
      const dx = x[j]! - x[i]!;
      const dy = y[j]! - y[i]!;
      const dz = z[j]! - z[i]!;
      const e = dy * cl - dx * sl;
      const n = dz * cp - (dx * cl + dy * sl) * sp;
      const l = Math.sqrt(e * e + n * n);
      east[k] = e / l;
      north[k] = n / l;
      km[k] = Math.sqrt(dx * dx + dy * dy + dz * dz) * radiusKm;
    }
  }
  return { east, north, km };
}

/** Least-squares gradient of a field on the grid, per km, as east and north components. */
function gradient(grid: GeoGrid, c: Compass, f: ArrayLike<number>, ge: Float32Array, gn: Float32Array): void {
  const { adj, adjStart, count } = grid;
  for (let i = 0; i < count; i++) {
    let e = 0;
    let n = 0;
    const from = adjStart[i]!;
    const to = adjStart[i + 1]!;
    for (let k = from; k < to; k++) {
      const s = (f[adj[k]!]! - f[i]!) / c.km[k]!;
      e += s * c.east[k]!;
      n += s * c.north[k]!;
    }
    ge[i] = (2 * e) / (to - from);
    gn[i] = (2 * n) / (to - from);
  }
}

/** Wind from the west (positive) at an angular distance from the thermal equator, in units of a fresh breeze. */
function zonal(a: number): number {
  const t = Math.abs(a);
  if (t < 31) return -0.22 - 0.85 * dsin((t / 31) * 180 * DEG);
  if (t < 63) return -0.22 * (1 - smoothstep(t, 31, 37)) + 1.15 * dsin(((t - 31) / 32) * 180 * DEG);
  return -0.55 * dsin(Math.min(1, (t - 63) / 27) * 180 * DEG);
}

/** Wind from the south (positive). */
function meridional(a: number): number {
  const t = Math.abs(a);
  const s = a < 0 ? 1 : -1;
  if (t < 31) return s * 0.6 * dsin((t / 31) * 180 * DEG);
  if (t < 63) return -s * 0.32 * dsin(((t - 31) / 32) * 180 * DEG);
  return s * 0.3 * dsin(Math.min(1, (t - 63) / 27) * 180 * DEG);
}

/** How readily the air of a belt gives up its water, per 1000 km of travel: 1 empties a wind in about that distance. */
function wetness(a: number): number {
  const t = Math.abs(a);
  const belt = 0.86 * dexp(-(t * t) / 150);
  const storms = 0.74 * dexp(-((t - 50) * (t - 50)) / 260);
  return 0.03 + belt + storms + 0.24 * smoothstep(t, 58, 75);
}

/** Moisture that air of a given temperature can carry, 1 at 27 degrees. */
const capacity = (t: number): number => dexp(0.062 * (Math.min(t, 31) - 27));

/** mm of rain per year for each unit of humidity that a wind loses per 1000 km. */
const RAINFALL = 5100;

export interface ClimateOptions {
  /** Radians. */
  tilt: number;
  /** Degrees added everywhere: some planets are a little warmer than others. */
  warmth: number;
}

export function makeClimate(
  grid: GeoGrid,
  compass: Compass,
  height: ArrayLike<number>,
  options: ClimateOptions,
  /** Averages a field over a wide radius in km. */
  wide: (field: Float64Array, km: number) => Float64Array,
): Climate {
  const { lat, adj, adjStart, count } = grid;
  const step = spacingKm(grid);
  const lean = options.tilt / (23.5 * DEG);
  const land = new Uint8Array(count);
  const isLand = new Float64Array(count);
  const top = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    land[i] = height[i]! >= 0 ? 1 : 0;
    isLand[i] = land[i]!;
    top[i] = Math.max(0, height[i]!);
  }
  const mass = wide(isLand, 480);
  const smoothTop = blur(grid, top, 45);
  const slopeE = new Float32Array(count);
  const slopeN = new Float32Array(count);
  gradient(grid, compass, smoothTop, slopeE, slopeN);
  const massE = new Float32Array(count);
  const massN = new Float32Array(count);
  gradient(grid, compass, mass, massE, massN);
  const current = currents(grid, compass, land);

  const base = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = grid.z[i]!;
    const s2 = s * s;
    base[i] = 27.6 + options.warmth - 29.5 * s2 - 17 * s2 * s2;
  }

  const rainOf: Float64Array[] = [];
  const maritime = new Float64Array(count);
  const upwind = new Float32Array(adj.length);
  const we = new Float32Array(count);
  const wn = new Float32Array(count);
  const loss = new Float64Array(count);
  const cap = new Float64Array(count);
  const toSea = 1 - dexp(-step / 520);
  const fade = dexp(-step / 900);
  const calm = dexp(-step / 1100);

  for (const s of [1, -1]) {
    // ---- winds ----------------------------------------------------------------------------------------------------
    for (let i = 0; i < count; i++) {
      const deg = lat[i]! / DEG;
      const a = deg - s * lean * (4 + 3.5 * mass[i]!);
      // Land heats and cools faster than water: summer continents draw the air in, winter continents push it out.
      const sun = s * Math.sign(deg) * smoothstep(Math.abs(deg), 4, 26) * (1 - 0.45 * smoothstep(Math.abs(deg), 48, 75)) * lean;
      const ge = massE[i]! * 1000 * sun;
      const gn = massN[i]! * 1000 * sun;
      const turn = 0.75 * clamp(deg / 30, -1, 1);
      let e = zonal(a) + 1.1 * (ge + turn * gn);
      let n = meridional(a) + 1.1 * (gn - turn * ge);
      // High ground turns the wind along its foot instead of letting it through.
      const g = Math.sqrt(slopeE[i]! * slopeE[i]! + slopeN[i]! * slopeN[i]!);
      if (g > 1e-6) {
        const ue = slopeE[i]! / g;
        const un = slopeN[i]! / g;
        const into = e * ue + n * un;
        if (into > 0) {
          const b = 0.6 * smoothstep(g, 3, 24) * into;
          e -= b * ue;
          n -= b * un;
        }
      }
      we[i] = e;
      wn[i] = n;
      // Where the air of this cell comes from. Weather is unsteady, so some of it comes from the sides.
      let t = 0;
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
        const w = Math.max(0, -(e * compass.east[k]! + n * compass.north[k]!)) + 0.14;
        upwind[k] = w;
        t += w;
      }
      for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) upwind[k] = upwind[k]! / t;
    }

    // ---- how much of its water the air loses in each cell ---------------------------------------------------------
    for (let i = 0; i < count; i++) {
      const deg = lat[i]! / DEG;
      const m = mass[i]!;
      const summer = s * Math.sign(deg);
      const a = deg - s * lean * (4 + 3.5 * m);
      const speed = Math.sqrt(we[i]! * we[i]! + wn[i]! * wn[i]!) + 0.1;
      const climb = (we[i]! * slopeE[i]! + wn[i]! * slopeN[i]!) / speed;
      let per1000 = wetness(a);
      // Afternoon storms over warm ground; clear cold highs over winter continents.
      if (land[i]) per1000 *= 1 + summer * 0.45 * m * smoothstep(Math.abs(deg), 8, 32);
      if (climb > 0) per1000 += climb * 0.12;
      else per1000 *= Math.max(0.25, 1 + climb / 14);
      loss[i] = per1000;
      const t = base[i]! + summer * 0.6 * (3 + 8 * m) * Math.abs(grid.z[i]!) - 0.0058 * top[i]!;
      cap[i] = capacity(t) * (land[i] ? 1 : 1 + 0.2 * current[i]!);
    }

    // ---- follow the air until it settles ---------------------------------------------------------------------------
    /** Humidity, and how unstable the air is: it rises easily after passing over warm water and hardly over cold. */
    const q = new Float64Array(count);
    const mood = new Float64Array(count);
    const mild = new Float64Array(count);
    const rain = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      q[i] = land[i] ? 0.2 : 0.8 * cap[i]!;
      mild[i] = 1 - land[i]!;
      mood[i] = current[i]!;
    }
    for (let pass = 0; pass < 22; pass++) {
      const back = pass % 2 === 1;
      for (let o = 0; o < count; o++) {
        const i = back ? count - 1 - o : o;
        let got = 0;
        let mo = 0;
        let mi = 0;
        for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
          const w = upwind[k]!;
          const j = adj[k]!;
          got += w * q[j]!;
          mo += w * mood[j]!;
          mi += w * mild[j]!;
        }
        const c = cap[i]!;
        const unstable = mo > 0 ? 1 + 1.1 * mo : 1 + 0.75 * mo;
        const gone = 1 - dexp((-(loss[i]! + (mo > 0 ? 0.17 * mo : 0)) * unstable * step) / 1000);
        // Air that is lifted into the cold cannot keep what it holds.
        const spilled = got > c ? 0.2 * (got - c) : 0;
        const fell = Math.min(got, got * gone + spilled);
        rain[i] = fell;
        let left = got - fell;
        if (land[i]) {
          // Wet, warm ground gives much of it back; dry ground has nothing to give.
          left += fell * 0.64 * clamp01((c - 0.1) * 1.8) * clamp01((fell / step) * 1000 * (RAINFALL / 1000) + 0.15);
          mood[i] = mo * calm;
          mild[i] = mi * fade;
        } else {
          if (left < 0.9 * c) left += (0.9 * c - left) * toSea;
          mood[i] = mo + (current[i]! - mo) * toSea;
        }
        q[i] = left;
      }
    }
    for (let i = 0; i < count; i++) {
      rain[i] = (rain[i]! / step) * 1000 * RAINFALL;
      maritime[i] = maritime[i]! + 0.5 * mild[i]!;
    }
    rainOf.push(blur(grid, rain, 0.62 * step));
  }

  // ---- put the seasons together --------------------------------------------------------------------------------------
  const temp = new Float32Array(count);
  const tempSwing = new Float32Array(count);
  const rain = new Float32Array(count);
  const rainSeason = new Float32Array(count);
  const thirst = new Float32Array(count);
  const runoff = new Float32Array(count);
  const coastWarmth = blur(grid, Float64Array.from(current), 90);
  for (let i = 0; i < count; i++) {
    const s = Math.abs(grid.z[i]!);
    const inland = land[i] ? 1 - maritime[i]! : 0;
    const swing = (1.1 + 6.5 * s) * (1 - inland) + inland * (2.5 + 30 * dpow(s, 1.25));
    const t = base[i]! - 0.0058 * top[i]! + 2.6 * coastWarmth[i]! + inland * (3.2 * (1 - 3.2 * s * s));
    temp[i] = t;
    tempSwing[i] = swing * lean;
    const north = lat[i]! >= 0;
    const summerRain = (north ? rainOf[0]! : rainOf[1]!)[i]!;
    const winterRain = (north ? rainOf[1]! : rainOf[0]!)[i]!;
    const total = 0.5 * (summerRain + winterRain);
    rain[i] = total;
    // Near the equator the two halves of the year have no names; the sign then only says when it is wetter.
    rainSeason[i] = total > 0 ? clamp((summerRain - winterRain) / (summerRain + winterRain), -1, 1) : 0;
    const light = 13.4 * dpow(1 - 0.62 * s * s, 1.1);
    const lightSwing = 6.2 * s * lean;
    const drink = (warm: number, l: number): number => 182.6 * Math.max(0, l) * Math.max(0, warm + 5) * 0.0105;
    const pSummer = drink(t + 0.64 * tempSwing[i]!, light + lightSwing);
    const pWinter = drink(t - 0.64 * tempSwing[i]!, light - lightSwing);
    // Dry country has clear skies and thirsty air.
    const clear = 1.5 - 0.5 * Math.min(1, total / Math.max(1, pSummer + pWinter));
    thirst[i] = clear * (pSummer + pWinter);
    runoff[i] = 0.5 * surplus(total, pSummer + pWinter) + 0.5 * (surplus(0.5 * summerRain, pSummer) + surplus(0.5 * winterRain, pWinter));
  }
  return { temp, tempSwing, rain, rainSeason, thirst, runoff };
}

/** Rain that neither evaporates nor feeds plants (Turc and Pike). */
function surplus(rain: number, thirst: number): number {
  if (rain <= 0) return 0;
  return rain - (rain * thirst) / Math.sqrt(rain * rain + thirst * thirst + 1e-9);
}

/**
 * Sea surface anomalies of the great gyres, -1 cold .. 1 warm: warm water runs poleward along the western edge of each
 * ocean and crosses to the far side in middle latitudes; cold water comes back along the eastern edge.
 */
function currents(grid: GeoGrid, c: Compass, land: Uint8Array): Float32Array {
  const { lat, adj, adjStart, count } = grid;
  const step = spacingKm(grid);
  const loss = step / 1300;
  /** Nearness of land on the east (or west) side, 1 at the shore. */
  const beside = (sign: number): Float32Array => {
    const v = new Float32Array(count);
    for (let i = 0; i < count; i++) v[i] = land[i]!;
    const passes = Math.min(40, Math.ceil(1300 / step));
    for (let p = 0; p < passes; p++) {
      for (let o = 0; o < count; o++) {
        const i = p % 2 ? count - 1 - o : o;
        if (land[i]) continue;
        let best = 0;
        for (let k = adjStart[i]!; k < adjStart[i + 1]!; k++) {
          const along = sign * c.east[k]!;
          if (along < 0.45) continue;
          best = Math.max(best, v[adj[k]!]! - loss * along);
        }
        v[i] = best;
      }
    }
    return v;
  };
  const eastward = beside(1);
  const westward = beside(-1);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    if (land[i]) continue;
    const a = Math.abs(lat[i]! / DEG);
    const low = smoothstep(a, 6, 16) * (1 - smoothstep(a, 36, 44));
    const high = smoothstep(a, 44, 52) * (1 - smoothstep(a, 72, 80));
    out[i] = clamp((low - high) * (westward[i]! - eastward[i]!), -1, 1);
  }
  return out;
}
