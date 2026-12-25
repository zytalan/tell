/** Small words for sentences: numbers, sizes, directions, kinds of country. */
import type { Work } from '../../history/types.ts';
import { BIOMES, type Biome } from '../../planet/types.ts';
import type { World } from '../../world.ts';

const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Thousands apart by a thin space, from five figures on. */
export const grouped = (n: number): string => {
  const s = String(Math.round(n));
  return s.length < 5 ? s : s.replace(/\B(?=(\d{3})+$)/g, '\u2009');
};
/** A year in a sentence; those before the first have a true minus. */
export const dated = (year: number): string => (year < 0 ? `\u2212${-year}` : String(year));
export const inWords = (n: number): string => SMALL[n] ?? grouped(n);

/** To two figures: nobody counted them. */
export function about(n: number): string {
  if (n < 20) return grouped(n);
  let unit = 1;
  while (n / unit >= 100) unit *= 10;
  return grouped(Math.round(n / unit) * unit);
}
/** "2.4 million", "310 000". */
export const heads = (n: number): string => (n >= 995_000 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')} million` : about(n));

export const count = (n: number, one: string, many = `${one}s`): string => `${inWords(n)} ${n === 1 ? one : many}`;
export const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${inWords(n)} times`);
export const an = (word: string): string => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);
export const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** The way from one cell to another: "south-west". */
export function toward(w: World, from: number, to: number): string {
  const g = w.planet.grid;
  const la = g.lat[from]!;
  const lb = g.lat[to]!;
  const d = g.lon[to]! - g.lon[from]!;
  const y = Math.sin(d) * Math.cos(lb);
  const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(d);
  return WINDS[Math.round((Math.atan2(y, x) / (Math.PI / 4) + 8) % 8) % 8]!;
}

/** Where people live who live in such a country. */
const COUNTRY: Record<Biome, string> = {
  ocean: 'the sea', shelf: 'the sea', lake: 'the lakes', ice: 'the ice', tundra: 'the tundra', taiga: 'the northern woods', steppe: 'the steppe', 'temperate-forest': 'the woods', 'temperate-rainforest': 'the wet woods',
  mediterranean: 'the dry coast', desert: 'the desert', 'cold-desert': 'the cold desert', savanna: 'the grasslands', 'dry-forest': 'the dry woods', rainforest: 'the rain forest', alpine: 'the high mountains', wetland: 'the marshes',
};
export const country = (biome: number): string => COUNTRY[BIOMES[biome]!];

export const WORKS: Record<Work['kind'], string> = {
  temple: 'temple', palace: 'palace', wall: 'city wall', canal: 'canal', archive: 'archive', granary: 'granary', harbour: 'harbour', tomb: 'tomb', market: 'market', workshop: 'workshop', stela: 'stela',
};

/** What a god is god of. */
export const DOMAINS: Record<string, string> = {
  sky: 'the sky', storm: 'storm', sun: 'the sun', moon: 'the moon', earth: 'the earth', sea: 'the sea', river: 'rivers', grain: 'grain', herds: 'the herds', love: 'love', war: 'war', death: 'the dead', craft: 'crafts', writing: 'writing', healing: 'healing', fire: 'fire', fate: 'fate', hunt: 'the hunt', trade: 'trade',
};
