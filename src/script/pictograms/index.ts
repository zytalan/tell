import type { Pictogram } from '../pictograms.ts';
import { ANIMALS } from './animals.ts';
import { BODY } from './body.ts';
import { BUILDINGS } from './buildings.ts';
import { EMBLEMS } from './emblems.ts';
import { GOODS } from './goods.ts';
import { LAND } from './land.ts';
import { PEOPLE } from './people.ts';
import { PLANTS } from './plants.ts';
import { TOOLS } from './tools.ts';
import { VESSELS } from './vessels.ts';

export const DRAWINGS: Record<string, Pictogram> = {
  ...BODY,
  ...PEOPLE,
  ...ANIMALS,
  ...PLANTS,
  ...LAND,
  ...BUILDINGS,
  ...VESSELS,
  ...TOOLS,
  ...GOODS,
  ...EMBLEMS,
};
