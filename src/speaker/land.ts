/** What is there: the country around the house, what can be seen from the door, which beasts and plants the people have. */
import { BIOMES, type Biome, type CellId, type LandmarkKind, type Planet } from '../planet/types.ts';
import { Chronicle } from '../history/query.ts';
import type { ConceptId, History, SettlementId } from '../history/types.ts';
import type { Form } from '../tongue/types.ts';
import { nameCase } from '../tongue/phon/index.ts';
import type { Own } from './own.ts';

export interface Mark {
  id: number;
  kind: LandmarkKind;
  name: Form;
  called: string;
  km: number;
  traits: readonly string[];
  meaning?: { concepts: ConceptId[]; clear: boolean };
}

export interface Mound {
  id: SettlementId;
  name: Form;
  called: string;
  km: number;
  meaning?: { concepts: ConceptId[]; clear: boolean };
}

export interface Land {
  home: CellId;
  biome: Biome;
  /** Degrees in the coldest and the warmest part of the year. */
  winter: number;
  summer: number;
  snow: boolean;
  frost: boolean;
  hot: boolean;
  /** Rain in winter, and hardly any at all in the year. */
  wet: boolean;
  dry: boolean;
  sea: boolean;
  /** The sea or the river carries ice in winter. */
  ice: boolean;
  forest: boolean;
  marsh: boolean;
  hills: boolean;
  river?: Mark;
  water?: Mark;
  heights?: Mark;
  volcano?: Mark;
  wood?: Mark;
  marks: Mark[];
  mounds: Mound[];
  herd: ConceptId[];
  wild: ConceptId[];
  crops: ConceptId[];
  fuel: 'wood' | 'dung' | 'driftwood' | 'peat';
  walls: 'timber' | 'stone' | 'daub' | 'brick';
}

const FORESTS: ReadonlySet<Biome> = new Set(['temperate-forest', 'temperate-rainforest', 'rainforest', 'taiga', 'dry-forest']);

/** Where a people lives in the last picture there is of it: its most populous country. */
export function homeOf(h: History, comm: number): CellId {
  const s = h.snapshots.at(-1)!;
  let best = -1;
  let most = 0;
  for (let i = 0; i < s.comm.length; i++) if (s.comm[i] === comm && s.pop[i]! > most) [best, most] = [i, s.pop[i]!];
  return best < 0 ? h.communities[comm]!.origin : h.landCells[best]!;
}

export function look(planet: Planet, h: History, ch: Chronicle, own: Own, sites?: readonly SettlementId[]): Land {
  const home = homeOf(h, h.last);
  const biome = BIOMES[planet.biome[home]!]!;
  const temp = planet.temp[home]!;
  const swing = planet.tempSwing[home]!;
  const rain = planet.rain[home]!;
  const winter = temp - swing;
  const { adj, adjStart } = planet.grid;
  const around = [home, ...adj.slice(adjStart[home]!, adjStart[home + 1]!)];

  const marks: Mark[] = planet.landmarks
    .map((l) => ({ l, km: Math.min(...l.cells.map((c) => ch.km(c, home))) }))
    .filter((x) => x.km < 170)
    .sort((a, b) => a.km - b.km || b.l.prominence - a.l.prominence || a.l.id - b.l.id)
    .map(({ l, km }) => {
      const name = own.name({ t: 'landmark', id: l.id });
      const meaning = own.meaning({ t: 'landmark', id: l.id });
      return { id: l.id, kind: l.kind, name, called: nameCase(name), km, traits: l.traits, ...(meaning ? { meaning } : {}) };
    });
  const first = (kinds: LandmarkKind[], km: number): Mark | undefined => marks.find((m) => kinds.includes(m.kind) && m.km <= km);

  const near = sites ?? h.settlements.map((s) => ({ id: s.id, km: ch.km(s.cell, home) })).filter((s) => s.km < 700).sort((a, b) => a.km - b.km || a.id - b.id).slice(0, 12).map((s) => s.id);
  const mounds = near
    .map((id): Mound => {
      const name = own.name({ t: 'settlement', id });
      const meaning = own.meaning({ t: 'settlement', id });
      // The village does not stand on the mound that has its own field of the map: it stands beside it.
      return { id, name, called: nameCase(name), km: Math.max(7, ch.km(h.settlements[id]!.cell, home)), ...(meaning ? { meaning } : {}) };
    })
    .sort((a, b) => a.km - b.km || a.id - b.id);

  const forest = FORESTS.has(biome);
  const sea = planet.coastal[home] === 1;
  const snow = winter < 0.5 && rain > 90;
  const way = h.communities[h.last]!.lifeways.at(-1)?.way ?? 'farmer';
  const has = (c: ConceptId): boolean => own.has(c);
  const herd = (
    [
      ['goat', temp > 3 && rain < 4200],
      ['sheep', temp > -4 && rain < 2300],
      ['cow', temp > 1 && rain > 330 && way !== 'fisher'],
      ['pig', temp > 4 && rain > 450],
      ['hen', temp > 3],
      ['goose', sea || biome === 'wetland' || first(['river', 'lake', 'marsh'], 40) !== undefined],
      ['donkey', temp > 9 && rain < 1300],
      ['camel', biome === 'desert'],
      ['horse', biome === 'steppe' && way !== 'fisher'],
      ['cat', true],
    ] as [ConceptId, boolean][]
  ).flatMap(([c, ok]) => (ok && has(c) ? [c] : []));
  const wild = (
    [
      ['wolf', forest || biome === 'steppe' || winter < 0],
      ['bear', forest || biome === 'alpine'],
      ['fox', true],
      ['deer', forest || biome === 'steppe'],
      ['boar', forest || biome === 'wetland'],
      ['hare', !forest || temp < 12],
      ['monkey', temp > 18 && forest],
      ['crocodile', temp > 19 && (biome === 'wetland' || first(['river', 'marsh', 'lake'], 20) !== undefined)],
      ['snake', temp > 5],
      ['scorpion', temp > 15 && rain < 700],
      ['eagle', true],
      ['owl', true],
      ['crow', true],
      ['jackal', temp > 14 && rain < 900],
      ['whale', sea],
      ['mouse', true],
      ['louse', true],
    ] as [ConceptId, boolean][]
  ).flatMap(([c, ok]) => (ok && has(c) ? [c] : []));
  const crops = (
    [
      ['rice', temp > 17 && rain > 1000],
      ['millet', temp > 14],
      ['barley', temp > -2 && temp < 18],
      ['wheat', temp > 6 && temp < 21 && rain < 1400],
      ['bean', temp > 5],
      ['onion', temp > 1],
      ['flax', temp > 3 && temp < 17],
    ] as [ConceptId, boolean][]
  ).flatMap(([c, ok]) => (ok && has(c) ? [c] : []));

  const river = first(['river'], 12);
  const water = first(['lake', 'sea', 'gulf', 'strait', 'marsh'], 60);
  const heights = first(['range', 'peak', 'volcano', 'plateau'], 120);
  const volcano = first(['volcano'], 160);
  const wood = first(['forest'], 60);
  return {
    home,
    biome,
    winter,
    summer: temp + swing,
    snow,
    frost: winter < 4,
    hot: winter > 17,
    wet: rain * (1 - planet.rainSeason[home]!) > 620 && !snow,
    dry: rain < 420,
    sea,
    ice: winter < -6,
    forest,
    marsh: biome === 'wetland',
    hills: around.some((c) => planet.elevation[c]! > 450),
    ...(river ? { river } : {}),
    ...(water ? { water } : {}),
    ...(heights ? { heights } : {}),
    ...(volcano ? { volcano } : {}),
    ...(wood ? { wood } : {}),
    marks,
    mounds,
    herd,
    wild,
    crops,
    fuel: forest ? 'wood' : sea && temp < 8 ? 'driftwood' : biome === 'wetland' ? 'peat' : rain < 700 && herd.some((x) => x === 'cow' || x === 'sheep' || x === 'camel') ? 'dung' : 'wood',
    walls: forest ? 'timber' : biome === 'desert' ? 'brick' : biome === 'wetland' ? (temp < 6 ? 'timber' : 'daub') : 'stone',
  };
}
