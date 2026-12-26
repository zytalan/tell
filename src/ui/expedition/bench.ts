/**
 * Only while the interface is being worked on: `?bench=a3` in the address lays a prepared game (`npm run cli -- play --save out/dev/a3.json`)
 * on the table in a second or two, without world or engine. The notebook can be written in, nothing is kept, and what needs the engine
 * is refused.
 */
import { unpack } from '../../worker/pack.ts';
import type { FromPlay, ToPlay } from '../../worker/play/protocol.ts';
import type { DeskView, Saved, View } from '../../game/types.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import type { CutView, Places } from '../../worker/play/protocol.ts';

interface Prepared {
  view: View;
  desk: DeskView;
  cuts: CutView[];
  places: Places;
  specs: (ObjectSpec | undefined)[];
  saved: Saved;
}

const NOTEBOOK = new Set(['value', 'meaning', 'ending', 'equate', 'unequate', 'laws', 'fact', 'unfact', 'pair', 'unpair']);

/** Stands where the engine's worker would stand and answers what it can. */
export async function benchFor(name: string, hear: (m: FromPlay) => void): Promise<((m: ToPlay) => void) | undefined> {
  const r = await fetch(`/out/dev/${name}.bench`).catch(() => undefined);
  if (!r?.ok || (r.headers.get('content-type') ?? '').includes('html')) return undefined;
  const p = unpack(await r.arrayBuffer()) as Prepared;
  const now = Date.now();
  return (m) => {
    if (m.t === 'open') {
      const game = { seed: p.view.seed, no: 0, begun: now, used: now, stands: 'On the bench', build: '' };
      hear({ t: 'laid', seed: m.seed, game, sight: { view: p.view, cuts: p.cuts }, places: p.places, lost: 0 });
      return;
    }
    const back = (): unknown => {
      switch (m.t) {
        case 'desk':
          return m.have === 1 ? { stamp: 1 } : { stamp: 1, desk: p.desk };
        case 'photograph':
          return p.specs[m.piece];
        case 'do':
          return { outcome: NOTEBOOK.has(m.action.t) ? { ok: true, news: [] } : { ok: false, why: 'The engine is not here.' } };
        case 'undo':
          return { outcome: { ok: true, news: [] } };
        default:
          return undefined;
      }
    };
    setTimeout(() => hear({ t: 'answer', id: m.id, value: back(), ms: 0 }), 0);
  };
}
