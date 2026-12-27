/** A mound: the plan and the order at the left, the section in the middle, what the week and the layers brought at the right. */
import { useEffect, useMemo } from 'preact/hooks';
import type { MoundView, SquareNo, View } from '../../../game/types.ts';
import { go, point, type Line } from '../../router.ts';
import { Walked } from '../country/card.tsx';
import type { PlaceProps } from '../index.tsx';
import { cuts } from '../play.ts';
import { Teams } from '../teams.tsx';
import { HearHer } from '../voice.tsx';
import { nameOf, taken } from '../words.tsx';
import { Layers, soFar } from './layers.tsx';
import { isOn, lineLength, lineThrough, shownOn } from './line.ts';
import { Order } from './order.tsx';
import { Plan } from './plan.tsx';
import { SectionSheet } from './section.tsx';
import { firstSquare } from './start.ts';
import { adding, clear, plan } from './state.ts';
import './mound.css';

const LIES: Record<MoundView['lies'], string> = { open: 'on open ground', forest: 'under trees', silt: 'half under silt', sand: 'under blown sand', fields: 'under fields', broken: 'broken by the sea' };

export function MoundPage({ v, at }: PlaceProps) {
  const m = v.mounds.find((x) => x.no === at.mound);
  useEffect(() => {
    if (!m) go({ page: 'dig', seed: at.seed, place: 'country', ...(at.game === undefined ? {} : { game: at.game }) });
  }, [m]);
  useEffect(() => clear, [m?.id]);
  return m ? <Sheet key={m.id} v={v} m={m} at={at} /> : null;
}

function Sheet({ v, m, at }: { v: View; m: MoundView; at: PlaceProps['at'] }) {
  const given = at.square !== undefined && at.square < m.w * m.h ? at.square : undefined;
  const square = useMemo(() => given ?? firstSquare(v, m), [given, m.id, v]);
  const line: Line = at.line && at.line.at < (at.line.along === 'row' ? m.h : m.w) ? at.line : lineThrough(m, square, 'row');
  const shown = useMemo(() => shownOn(v, cuts.value, m, line), [v, cuts.value, m, line.along, line.at]);

  const choose = (q: SquareNo): void => {
    if (adding.peek()) {
      const p = plan.peek();
      if (q !== square) plan.value = { ...p, then: p.then.includes(q) ? p.then.filter((x) => x !== q) : [...p.then, q] };
      return;
    }
    if (q !== square) plan.value = { ...plan.peek(), then: [] };
    point({ square: q, line: isOn(m, line, q) ? line : lineThrough(m, q, line.along) });
  };
  const lay = (l: Line): void => {
    if (l.at < 0 || l.at >= lineLength(m, { along: l.along === 'row' ? 'column' : 'row', at: 0 })) return;
    // The square that is meant goes along to the new line, so that the drawing always has one it is about.
    const [x, y] = [square % m.w, Math.floor(square / m.w)];
    point({ line: l, square: l.along === 'row' ? l.at * m.w + x : y * m.w + l.at });
  };
  return (
    <main class="mound">
      <div class="where">
        <header>
          <h1>
            <span title={taken(m.name)}>{nameOf(m)}</span> <HearHer say={[m.name]} what={nameOf(m)} />
          </h1>
          <p class="quiet">
            Mound {m.no}, {m.km < 0.5 ? 'beside the house' : `${Math.round(m.km)} km from the house`}. {m.built === 'daub' ? 'Clay and wattle' : m.built === 'timber' ? 'Timber' : m.built === 'stone' ? 'Stone' : 'Mud brick'}, {LIES[m.lies]}. {soFar(v, m)}
          </p>
        </header>
        <Plan v={v} m={m} line={line} square={square} onsquare={choose} online={lay} />
        <Order v={v} m={m} square={square} />
      </div>
      <SectionSheet v={v} m={m} line={line} shown={shown} square={square} onsquare={choose} onturn={() => lay(lineThrough(m, square, line.along === 'row' ? 'column' : 'row'))} />
      <aside class="notes" aria-label="Notes">
        <Teams v={v} m={m} />
        {m.pits.length === 0 && <Walked v={v} m={m} />}
        <Layers v={v} m={m} />
      </aside>
    </main>
  );
}
