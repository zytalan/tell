/**
 * What a tradition writes on, and so with what: the country decides. The text stage chooses the sheets for its documents by
 * the same table (`src/text/lore.ts`), and it draws from the same stream, because the tool that shapes the signs has to be
 * the one that fits the sheets. test/script.test.ts keeps the two together.
 */
import { Rng } from '../kernel/index.ts';
import type { History } from '../history/types.ts';
import { BIOMES, type Planet } from '../planet/types.ts';
import type { Tool } from './types.ts';

export type Medium = 'clay' | 'papyrus' | 'skin' | 'wood' | 'leaf';

export interface Media {
  main: Medium;
  /** Comes up beside the first from the year `turn` on. */
  second: Medium;
  turn: number;
}

export function mediaOf(planet: Planet, history: History, tradition: number): Media {
  const t = history.traditions[tradition]!;
  const cell = history.settlements[t.at]!.cell;
  const rng = Rng.of(planet.seed, 'text').fork('medium', tradition);
  const biome = BIOMES[planet.biome[cell]!]!;
  const temp = planet.temp[cell]!;
  const score: Record<Medium, number> = {
    clay: 0.35 + planet.clay[cell]! + (t.purpose === 'accounts' ? 0.6 : 0),
    papyrus: temp > 17 && (biome === 'wetland' || planet.riverAt[cell]! >= 0) ? 0.75 : 0.05,
    skin: biome === 'steppe' || biome === 'desert' || biome === 'cold-desert' ? 0.8 : 0.45,
    wood: temp < 12 ? 0.85 : 0.3,
    leaf: temp > 23 && ['rainforest', 'savanna', 'dry-forest'].includes(biome) ? 0.8 : 0.02,
  };
  if (t.parent >= 0) score[mediaOf(planet, history, t.parent).main] += 0.6;
  const order = (Object.keys(score) as Medium[]).sort((a, b) => score[b] + rng.fork(b).range(0, 0.4) - score[a] - rng.fork(a).range(0, 0.4) || (a < b ? -1 : 1));
  return { main: order[0]!, second: order[1]!, turn: t.year + rng.between(500, 1500) };
}

/**
 * The year in which a tradition begins to write sounds. Before it there are pictures and figures: accounts, labels, lists of
 * people whose names mean something, but nobody can write a letter. An invention needs centuries for it, those who see the
 * neighbours do it learn faster, and who takes over a script that can do it can do it at once.
 */
export function soundsFrom(planet: Planet, history: History, tradition: number): number {
  const t = history.traditions[tradition]!;
  const rng = Rng.of(planet.seed, 'script').fork('first sounds', tradition);
  if (t.how === 'invented') return t.year + rng.between(180, 380);
  if (t.how === 'stimulated' || t.parent < 0 || soundsFrom(planet, history, t.parent) <= t.year) return t.year;
  return t.year + rng.between(40, 150);
}

/** What people take in hand for a sheet of this kind when nobody has shown them another way. */
export function toolFor(m: Medium, rng: Rng): Tool {
  switch (m) {
    case 'clay':
      return 'point-clay';
    case 'papyrus':
      return rng.chance(0.8) ? 'pen' : 'brush';
    case 'skin':
      return rng.chance(0.7) ? 'pen' : 'brush';
    case 'wood':
      return rng.chance(0.55) ? 'knife-wood' : rng.chance(0.6) ? 'brush' : 'pen';
    case 'leaf':
      return 'leaf-stylus';
  }
}

export const onClay = (t: Tool): boolean => t === 'reed-clay' || t === 'point-clay';
export const withInk = (t: Tool): boolean => t === 'pen' || t === 'brush';
