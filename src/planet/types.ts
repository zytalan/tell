/**
 * Contract of the planet stage: `makePlanet(seed, options) -> Planet`.
 *
 * A small world: about 2900 km in radius, tiled by a geodesic grid whose cells are some 50 km across.
 * Everything here is static background. Climate *change* over the millennia is modelled by the history
 * stage as a multiplier on top of these means.
 */

export type CellId = number;

/** Geodesic (icosahedral) tiling: hexagons and twelve pentagons. All per-cell arrays have length `count`. */
export interface GeoGrid {
  readonly freq: number;
  /** 10 * freq^2 + 2 */
  readonly count: number;
  readonly radiusKm: number;
  /** Unit vectors of cell centres. z is the rotation axis (north pole at z = 1). */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  /** Radians. lat in [-pi/2, pi/2], lon in (-pi, pi]. */
  readonly lat: Float64Array;
  readonly lon: Float64Array;
  readonly areaKm2: Float64Array;
  /** Compressed adjacency: neighbours of i are adj[adjStart[i] .. adjStart[i+1]), counter-clockwise from outside. */
  readonly adjStart: Uint32Array;
  readonly adj: Uint32Array;
}

export const BIOMES = [
  'ocean',
  'shelf',
  'lake',
  'ice',
  'tundra',
  'taiga',
  'steppe',
  'temperate-forest',
  'temperate-rainforest',
  'mediterranean',
  'desert',
  'cold-desert',
  'savanna',
  'dry-forest',
  'rainforest',
  'alpine',
  'wetland',
] as const;
export type Biome = (typeof BIOMES)[number];
/** Index into BIOMES, as stored in Planet.biome. */
export type BiomeIndex = number;

export const MINERALS = [
  'copper',
  'tin',
  'gold',
  'silver',
  'lead',
  'iron',
  'salt',
  'obsidian',
  'flint',
  'lapis',
  'turquoise',
  'carnelian',
  'jade',
  'marble',
  'alabaster',
  'bitumen',
  'cinnabar',
  'ochre',
  'malachite',
  'orpiment',
  'amber',
  'sulphur',
] as const;
export type Mineral = (typeof MINERALS)[number];

export interface Deposit {
  mineral: Mineral;
  cell: CellId;
  /** 0..1; how much a mine here can matter. */
  richness: number;
}

export interface River {
  id: number;
  /** From source to mouth. */
  cells: CellId[];
  /** Mean discharge at the mouth, m^3/s. */
  discharge: number;
  lengthKm: number;
  endsIn: 'sea' | 'lake' | 'river' | 'sink';
  /** Id of the river it joins, or -1. */
  joins: number;
}

export type LandmarkKind =
  | 'river'
  | 'lake'
  | 'range'
  | 'peak'
  | 'volcano'
  | 'desert'
  | 'plain'
  | 'plateau'
  | 'forest'
  | 'marsh'
  | 'sea'
  | 'gulf'
  | 'strait'
  | 'island'
  | 'cape'
  | 'valley';

/** A feature people would give a name to. Rivers appear here too, so that names have one namespace. */
export interface Landmark {
  id: number;
  kind: LandmarkKind;
  cells: CellId[];
  /** Representative cell for labels and distance. */
  centre: CellId;
  /** 0..1, how prominent the feature is among its kind. */
  prominence: number;
  /** Set for kind 'river'. */
  river?: number;
  /**
   * Things a first visitor would remark on, as concept ids ('white', 'red', 'big', 'cold', 'salt', 'fish',
   * 'reed', 'smoke', 'swift' ...). Derived from geology, climate and size; the name-givers use them.
   */
  traits: string[];
}

export interface PlanetOptions {
  /** Grid subdivisions; 64 gives 40 962 cells. */
  freq: number;
  radiusKm: number;
  /** Target share of the surface above sea level. */
  landFraction: number;
}

export interface Planet {
  readonly seed: string;
  readonly options: PlanetOptions;
  readonly grid: GeoGrid;

  /** Metres above sea level; negative under water. */
  readonly elevation: Float32Array;
  /** 1 where the cell is land (lakes count as land here), else 0. */
  readonly land: Uint8Array;
  /** Tectonic plate of each cell. */
  readonly plate: Uint8Array;
  /** 0..1 proneness to earthquakes. */
  readonly seismic: Float32Array;

  /** Degrees C, annual mean. */
  readonly temp: Float32Array;
  /** Degrees C, half the difference between warmest and coldest month. */
  readonly tempSwing: Float32Array;
  /** mm per year. */
  readonly rain: Float32Array;
  /** 0 even through the year .. 1 all in one season. Positive = wet summers, negative = wet winters. */
  readonly rainSeason: Float32Array;
  readonly biome: Uint8Array;

  /** Downhill neighbour, or -1 for sea, lakes and sinks. */
  readonly downstream: Int32Array;
  /** m^3/s leaving the cell. */
  readonly discharge: Float32Array;
  /** River id running through the cell (the largest one), or -1. */
  readonly riverAt: Int32Array;
  readonly rivers: River[];
  readonly landmarks: Landmark[];
  readonly deposits: Deposit[];

  /** 0..1 natural fertility for crops, before irrigation. */
  readonly fertility: Float32Array;
  /** 0..1 quality of the local clay for tablets and pots. */
  readonly clay: Float32Array;
  /** Cost of entering the cell on foot, in days per 50 km; Infinity never occurs, sea is priced for boats. */
  readonly roughness: Float32Array;
  /** 1 where land touches salt water. */
  readonly coastal: Uint8Array;

  readonly sky: Sky;
}

export interface Eclipse {
  kind: 'solar' | 'lunar';
  /** Astronomical year (same count as the history) and day within it. */
  year: number;
  day: number;
  /** Largest obscuration anywhere, 0..1. Solar eclipses of 1 are total along a path. */
  magnitude: number;
  /** Fraction of the disc covered as seen from the cell, 0..1; 0 when below the horizon. */
  seenFrom(cell: CellId): number;
}

export interface Comet {
  id: number;
  /** Year of the first apparition at or after year 0. */
  firstYear: number;
  periodYears: number;
  /** 0..1 */
  brightness: number;
  /** Concept id describing it: 'red', 'white', 'broom', 'spear', 'hair' ... */
  look: string;
}

/** One-off sky events visible to everyone, the best anchors for a shared chronology. */
export interface NewStar {
  year: number;
  day: number;
  /** Nights visible. */
  duration: number;
  /** Latitude it stands above, radians. */
  declination: number;
  brightness: number;
}

export interface Sky {
  yearDays: number;
  /** Synodic month in days. */
  monthDays: number;
  /** Radians. */
  axialTilt: number;
  /** Wandering stars visible to the naked eye. */
  wanderers: { id: number; synodicDays: number; colour: string; brightness: number }[];
  comets: Comet[];
  newStars: NewStar[];
  /** All eclipses in [fromYear, toYear], in order. Must be cheap: call it for a decade at a time. */
  eclipses(fromYear: number, toYear: number): Eclipse[];
  /** Comet apparitions in the range, in order. */
  apparitions(fromYear: number, toYear: number): { comet: Comet; year: number; day: number }[];
}
