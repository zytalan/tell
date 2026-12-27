/** The country: the map, the notes of the teams, the mounds as a list, and beside it whichever mound was asked for. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MoundView, SquareNo, View } from '../../../game/types.ts';
import { format, go, type Digging } from '../../router.ts';
import type { PlaceProps } from '../index.tsx';
import { news } from '../play.ts';
import { soFar } from '../mound/layers.tsx';
import { isOn, lineThrough } from '../mound/line.ts';
import { Order } from '../mound/order.tsx';
import { Plan } from '../mound/plan.tsx';
import { adding, clear, plan } from '../mound/state.ts';
import { firstSquare, peak, summit } from '../mound/start.ts';
import { Teams } from '../teams.tsx';
import { HearHer } from '../voice.tsx';
import { listed, nameOf, taken } from '../words.tsx';
import { askedAbout, Scratches, Walked } from './card.tsx';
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
              <span>
                {nameOf(m)}
                {askedAbout(v, m).map((n) => (
                  <sup key={n}>{n}</sup>
                ))}
                {m.surface.scratched && (
                  <svg class="scratched" width="11" height="11" viewBox="0 0 11 11" role="img" aria-label="Something scratched lay about">
                    <Scratches />
                  </svg>
                )}
              </span>
              <Hill m={m} />
              <small>{chosen ? (chosen.id === m.id ? '' : inShort(v.country.roads[chosen.id]![m.id]!)) : `${Math.round(m.km)} km`}</small>
            </a>
          </li>
        ))}
      </ol>
      <p class="what quiet">
        <sup>1</sup> The questions in which a mound is named.
      </p>
      {v.mounds.some((m) => m.surface.scratched) && (
        <p class="what quiet">
          <svg class="scratched" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
            <Scratches />
          </svg>{' '}
          Something with scratches on it lay about.
        </p>
      )}
    </section>
  );
}

/** Weeks on the road under a heading that says they are weeks: "½", "1½", "2". */
const inShort = (x: number): string => (x <= 0.2 ? 'a day' : `${Math.floor(Math.round(x * 2) / 2) || ''}${Math.round(x * 2) % 2 ? '\u00bd' : ''}` || '\u00bd');

/** Pixels to a square of twenty metres, and to a metre of height. */
const [ACROSS, UP] = [0.72, 0.62];

/** A mound from the south, through its highest square, all of them to one scale: what is high has stood long. */
function Hill({ m }: { m: MoundView }) {
  const [d, w, h] = useMemo(() => {
    const row = m.relief.slice(Math.floor(summit(m) / m.w) * m.w).slice(0, m.w);
    const foot = Math.max(...row) * 0.12;
    const [from, to] = [row.findIndex((z) => z > foot), row.findLastIndex((z) => z > foot)];
    const line = row.slice(from, to + 1);
    const h = Math.max(...line) * UP;
    return [`M0 ${h}${line.map((z, i) => `L${((i + 0.5) * ACROSS).toFixed(2)} ${(h - z * UP).toFixed(2)}`).join('')}L${(line.length * ACROSS).toFixed(2)} ${h}Z`, line.length * ACROSS, h];
  }, [m.relief]);
  return (
    <svg class="hill" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${peak(m).toFixed(0)} metres high`}>
      <path d={d} />
    </svg>
  );
}

/** The square in which a team is at work, or was last. */
const lastDug = (v: View, m: MoundView): SquareNo | undefined => v.teams.find((t) => t.state !== 'waiting' && t.mound === m.id && t.square !== undefined && t.square >= 0)?.square ?? m.pits.at(-1)?.square;

/** A mound beside the map: what is known of it, its plan, and the order to a team. */
function Card({ v, m, at }: { v: View; m: MoundView; at: Digging }) {
  const [asked, setAsked] = useState<SquareNo | undefined>();
  const first = useMemo(() => firstSquare(v, m, true), [m.id, v]);
  const square = asked ?? first;
  const [line, setLine] = useState(() => lineThrough(m, square, 'row'));
  // Whoever was sent is on the way; the next team is asked for another square.
  useEffect(() => {
    if (news.peek().after === 'send') setAsked(undefined);
  }, [v]);
  useEffect(() => {
    if (!isOn(m, line, square)) setLine(lineThrough(m, square, line.along));
  }, [square]);
  const choose = (q: SquareNo): void => {
    if (adding.peek()) {
      const p = plan.peek();
      if (q !== square) plan.value = { ...p, then: p.then.includes(q) ? p.then.filter((x) => x !== q) : [...p.then, q] };
      return;
    }
    setAsked(q);
    if (!isOn(m, line, q)) setLine(lineThrough(m, q, line.along));
  };
  const about = askedAbout(v, m);
  const el = useRef<HTMLElement>(null);
  // Whoever chose the mound with a key goes on in its card, and Escape brings them back to where they were in the list.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const byKey = from?.matches('.mounds a:focus-visible') === true;
    if (byKey) el.current!.querySelector<HTMLElement>('.back a')!.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      go(to(at));
      if (byKey) from.focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  // Whoever goes there without having pointed at anything wants to see what has been dug, and not the square that would be next.
  const seen = asked ?? lastDug(v, m) ?? square;
  const there = format({ page: 'dig', seed: at.seed, place: 'mound', mound: m.no, line: asked === undefined ? lineThrough(m, seen, line.along) : line, square: seen, ...(at.game === undefined ? {} : { game: at.game }) });
  return (
    <aside class="card" aria-label={nameOf(m)} ref={el}>
      <p class="back">
        <a href={there}>To the mound</a>
        <a href={format(to(at))}>Close</a>
      </p>
      <h1>
        <span title={taken(m.name)}>{nameOf(m)}</span> <HearHer say={[m.name]} what={nameOf(m)} />
      </h1>
      <p class="quiet">
        Mound {m.no}, {m.km < 0.5 ? 'beside the house' : `${Math.round(m.km)} km from the house`}. {about.length > 0 && `${about.length === 1 ? 'Question' : 'Questions'} ${listed(about.map(String))} ${about.length === 1 ? 'asks' : 'ask'} about it. `}
        {soFar(v, m)}
      </p>
      <Plan
        {...{ v, m, line, square }}
        onsquare={choose}
        online={(l) => {
          setAsked(square);
          setLine(l);
        }}
      />
      <Order v={v} m={m} square={square} />
      {/* What can be done stands above what can be read: on a low window the card is longer than the page. */}
      {m.pits.length === 0 && <Walked v={v} m={m} />}
    </aside>
  );
}
