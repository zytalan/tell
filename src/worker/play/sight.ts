/**
 * What the drawings need and the view does not say. All of it stands in the walls of the trenches for everybody to see: the holes
 * that former times dug, and only as deep as we have dug ourselves.
 */
import type { Table, View } from '../../game/index.ts';
import { SOUNDING } from '../../game/rules.ts';
import type { Cut } from '../../ruin/types.ts';
import type { CutView, Places } from './protocol.ts';

const LOOKS: Record<Cut['kind'], CutView['looks']> = { pit: 'pit', well: 'shaft', foundation: 'trench', robbers: 'trench', grave: 'grave', burrow: 'burrow' };
const FILL: Record<Cut['kind'], CutView['fill']> = { pit: 'rubbish', well: 'silt', foundation: 'clean fill', robbers: 'rubble', grave: 'loose earth', burrow: 'loose earth' };
/** Where in the layer of its time a hole begins, from the top: whoever robs walls comes after everything, the others lived on. */
const RIM = 0.7;

export function cutsOf(t: Table, v: View): CutView[] {
  const out: CutView[] = [];
  for (const m of v.mounds)
    for (const pit of m.pits) {
      const { trench } = t.square(m.id, pit.square);
      const near = (20 - SOUNDING) / 2;
      trench.cuts.forEach((c, i) => {
        const at = trench.layers.findIndex((l) => l.stratum === c.from);
        const from = pit.contexts[at];
        if (at < 0 || from === undefined) return;
        const l = trench.layers[at]!;
        const top = l.top + (l.bottom - l.top) * (c.kind === 'robbers' ? 0 : RIM);
        const r = t.rng.fork('hole', t.mound(m.id).site, pit.square, i);
        const long = c.kind === 'foundation' || c.kind === 'robbers';
        const wide = long ? Math.max(0.7, c.share * 20) : Math.max(0.5, Math.sqrt((c.share * 1600) / Math.PI));
        const room = Math.max(0, 20 - wide);
        const [x, y] = [wide / 2 + room * r.fork('x').float(), wide / 2 + room * r.fork('y').float()];
        const runs = long ? (r.fork('way').float() < 0.5 ? 'north' : 'east') : undefined;
        // In the narrow hole of a sounding one meets only what crosses it.
        const meets = (v: number): boolean => v + wide / 2 > near && v - wide / 2 < 20 - near;
        const inHole = runs === 'north' ? meets(x) : runs === 'east' ? meets(y) : meets(x) && meets(y);
        const reached = inHole ? Math.max(pit.whole, pit.sounding) : pit.whole;
        if (reached <= top + 0.05) return;
        const bottom = top + c.depth;
        out.push({ mound: m.id, square: pit.square, from, top, bottom: Math.min(bottom, reached), through: reached >= bottom, x, y, wide, ...(runs ? { runs } : {}), looks: LOOKS[c.kind], fill: FILL[c.kind] });
      });
    }
  return out;
}

export function placesOf(t: Table): Places {
  const { planet, history } = t.world;
  const at = (cell: number): [number, number, number] => [planet.grid.x[cell]!, planet.grid.y[cell]!, planet.grid.z[cell]!];
  return { home: at(t.assay.home), mounds: t.mounds.map((m) => at(history.settlements[m.site]!.cell)), radiusKm: planet.grid.radiusKm };
}
