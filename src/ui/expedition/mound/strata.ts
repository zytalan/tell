/**
 * The layers of a mound from the top down. Every square says which of its layers lies above which; the list says the same as all
 * of them, and where two layers never met in one square, the one that lies less deep comes first.
 */
import type { LayerId, MoundView, View } from '../../../game/types.ts';

export function strataOf(v: Pick<View, 'contexts'>, m: Pick<MoundView, 'pits'>): LayerId[] {
  const depth = new Map<LayerId, { sum: number; n: number }>();
  const above = new Map<LayerId, Set<LayerId>>();
  for (const p of m.pits) {
    let last: LayerId | undefined;
    for (const c of p.contexts.map((id) => v.contexts[id]!).sort((a, b) => a.top - b.top)) {
      const d = depth.get(c.layer) ?? { sum: 0, n: 0 };
      depth.set(c.layer, { sum: d.sum + c.top, n: d.n + 1 });
      if (!above.has(c.layer)) above.set(c.layer, new Set());
      if (last !== undefined && last !== c.layer) above.get(c.layer)!.add(last);
      last = c.layer;
    }
  }
  const mean = (l: LayerId): number => depth.get(l)!.sum / depth.get(l)!.n;
  const left = new Set([...depth.keys()].sort((a, b) => mean(a) - mean(b)));
  const out: LayerId[] = [];
  while (left.size > 0) {
    // Linked by hand, two layers may each lie above the other: then the higher one goes first, and the drawing shows the quarrel.
    const next = [...left].find((l) => ![...above.get(l)!].some((x) => left.has(x))) ?? [...left][0]!;
    out.push(next);
    left.delete(next);
  }
  return out;
}
