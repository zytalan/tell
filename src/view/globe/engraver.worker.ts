/** Plates are cut off the main thread: a fine one takes a tenth of a second. */
import type { GroundModel } from '../../worker/queries/atlas.ts';
import { engrave, type Cap } from './engraver.ts';
import { survey, type Terrain } from './terrain.ts';

export type Order = { t: 'ground'; ground: GroundModel } | { t: 'plate'; id: number; cap: Cap; kmPerPixel: number };

let terrain: Terrain | undefined;

self.onmessage = (e: MessageEvent<Order>) => {
  const m = e.data;
  if (m.t === 'ground') terrain = survey(m.ground);
  else if (terrain) {
    const plate = engrave(terrain, m.cap, m.kmPerPixel);
    self.postMessage({ id: m.id, plate }, { transfer: [plate.land.buffer, plate.shore.buffer, plate.rivers.buffer, plate.strokes.buffer] });
  }
};
