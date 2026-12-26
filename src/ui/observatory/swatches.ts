/** The colours of the globe for the things beside it. The same table that colours the washes, made once for a world. */
import type { FilmModel } from '../../worker/queries/atlas.ts';
import type { TreeModel } from '../../worker/queries/tree.ts';
import { ask } from '../client.ts';
import type { Layer } from '../router.ts';
import { survey } from '../../view/globe/terrain.ts';
import { Tints } from '../../view/globe/tints.ts';

type Rgb = [number, number, number];

let tints: Tints | undefined;

/** Called by whoever holds the globe. */
export const useTints = (t: Tints): void => {
  tints = t;
};

export function swatchOf(_: FilmModel, layer: Layer, label: number, night: boolean): Rgb {
  if (!tints) return [128, 128, 128];
  tints.setNight(night);
  return tints.swatch(layer, label);
}

/** Every language in the colour that its people has on the globe. The river can be looked at before any globe has been drawn. */
export async function pigmentsOf(film: FilmModel, m: TreeModel, night: boolean): Promise<Rgb[]> {
  if (tints?.film !== film) tints = new Tints(film, survey(await ask('ground', {})));
  const t = tints;
  t.setNight(night);
  return m.lects.map((l) => t.tongue(l.comm, m.lects[l.family]!.comm));
}
