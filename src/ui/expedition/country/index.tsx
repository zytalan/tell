/** The country: the map, the notes of the teams, the mounds as a list, and beside it whichever mound was asked for. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { MoundView, SquareNo, View } from '../../../game/types.ts';
import { Hear } from '../../parts/hear.tsx';
import { format, go, type Digging } from '../../router.ts';
import type { PlaceProps } from '../index.tsx';
import { soFar } from '../mound/layers.tsx';
import { isOn, lineThrough } from '../mound/line.ts';
import { Order } from '../mound/order.tsx';
import { Plan } from '../mound/plan.tsx';
import { adding, clear, plan } from '../mound/state.ts';
import { firstSquare } from '../mound/start.ts';
import { Teams, weeks } from '../teams.tsx';
import { nameOf, taken } from '../words.tsx';
import { Walked } from './card.tsx';
import { CountryMap, pointed } from './map.tsx';
import './country.css';
import '../mound/mound.css';

const to = (at: Digging, m?: MoundView): Digging => ({ page: 'dig', seed: at.seed, place: 'country', ...(m ? { thing: [String(m.no)] } : {}), ...(at.game === undefined ? {} : { game: at.game }) });

export function Country({ v, at }: PlaceProps) {
  const m = v.mounds.find((x) => String(x.no) === at.thing?.[0]);
  const [wide, setWide] = useState(window.innerWidth);
  useEffect(() => {
    const measure = (): void => setWide(window.innerWidth);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => clear, [m?.id]);
  const small = wide <= 760;
  // The list at the left and the card at the right lie on the map.
  const inset = small ? { left: 16, right: 16, top: 16, bottom: 26 } : { left: 330, right: m ? (wide <= 1240 ? 350 : 410) : 40, top: 22, bottom: 34 };
  return (
    <main class={`country${m ? ' with-card' : ''}`}>
      <CountryMap v={v} chosen={m} inset={inset} pick={(x) => (x || m) && go(to(at, x))} />
      <aside class="side" aria-label="Teams and mounds">
        <Teams v={v} />
        <Mounds v={v} at={at} chosen={m} />
      </aside>
      {m && <Card key={m.id} v={v} m={m} at={at} />}
    </main>
  );
}

function Mounds({ v, at, chosen }: { v: View; at: Digging; chosen: MoundView | undefined }) {
  return (
    <section class="mounds">
      <h2>
        Mounds <small>{chosen ? `weeks from ${nameOf(chosen)}` : 'from the house'}</small>
      </h2>
      <ol>
        {v.mounds.map((m) => (
          <li key={m.id} class={pointed.value === m.id || chosen?.id === m.id ? 'on' : undefined}>
            <a href={format(to(at, m))} onPointerEnter={() => (pointed.value = m.id)} onPointerLeave={() => (pointed.value = undefined)} aria-current={chosen?.id === m.id ? 'true' : undefined}>
              <b>{m.no}</b>
              <span>{nameOf(m)}</span>
              <small>{chosen ? (chosen.id === m.id ? '' : weeks(v.country.roads[chosen.id]![m.id]!)) : `${Math.round(m.km)} km`}</small>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A mound beside the map: what is known of it, its plan, and the order to a team. */
function Card({ v, m, at }: { v: View; m: MoundView; at: Digging }) {
  const [asked, setAsked] = useState<SquareNo | undefined>();
  const first = useMemo(() => firstSquare(v, m), [m.id]);
  const square = asked ?? first;
  const [line, setLine] = useState(() => lineThrough(m, square, 'row'));
  const choose = (q: SquareNo): void => {
    if (adding.peek()) {
      const p = plan.peek();
      if (q !== square) plan.value = { ...p, then: p.then.includes(q) ? p.then.filter((x) => x !== q) : [...p.then, q] };
      return;
    }
    setAsked(q);
    if (!isOn(m, line, q)) setLine(lineThrough(m, q, line.along));
  };
  const there = format({ page: 'dig', seed: at.seed, place: 'mound', mound: m.no, line, square, ...(at.game === undefined ? {} : { game: at.game }) });
  return (
    <aside class="card" aria-label={nameOf(m)}>
      <p class="back">
        <a href={there}>To the mound</a>
        <a href={format(to(at))}>Close</a>
      </p>
      <h1>
        <span title={taken(m.name)}>{nameOf(m)}</span> <Hear say={[m.name]} what={nameOf(m)} />
      </h1>
      <p class="quiet">
        Mound {m.no}, {Math.round(m.km)} km from the house. {soFar(v, m)}
      </p>
      {m.pits.length === 0 && <Walked v={v} m={m} />}
      <Plan v={v} m={m} line={line} square={square} onsquare={choose} online={setLine} />
      <Order v={v} m={m} square={square} />
    </aside>
  );
}
