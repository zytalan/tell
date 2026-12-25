/** The colours of the globe for the things beside it. The same table that colours the washes, made once for a world. */
import type { FilmModel } from '../../worker/queries/atlas.ts';
import type { Layer } from '../router.ts';
import type { Tints } from '../../view/globe/tints.ts';

let tints: Tints | undefined;

/** Called by whoever holds the globe. */
export const useTints = (t: Tints): void => {
  tints = t;
};

export function swatchOf(_: FilmModel, layer: Layer, label: number, night: boolean): [number, number, number] {
  if (!tints) return [128, 128, 128];
  tints.setNight(night);
  return tints.swatch(layer, label);
}
