/** The teams: where each is, what it is to do, and what its foreman said at the end of the last week. */
import { useState } from 'preact/hooks';
import type { LayerId, MoundView, TeamReport, TeamView, View } from '../../game/types.ts';
import { address, format, type Digging } from '../router.ts';
import { over, picked } from './mound/state.ts';
import { Photograph } from './photograph.tsx';
import { act, lastWeek } from './play.ts';
import { count, inWords, metres, nameOf, numeralOf, squareName, upper } from './words.tsx';

const hrefTo = (m: MoundView, square?: number): string => {
  const a = address.peek() as Digging;
  return format({ page: 'dig', seed: a.seed, place: 'mound', mound: m.no, ...(a.game === undefined ? {} : { game: a.game }), ...(square === undefined ? {} : { square }) });
};

/** "a sounding, down to layer VII" */
export function orderOf(v: View, t: Pick<TeamView, 'how' | 'to'>): string {
  if (t.how === 'walk') return 'a walk over the mound';
  const what = t.how === 'square' ? 'the whole square' : 'a sounding';
  const to = t.to;
  if (!to || to.t === 'ground') return `${what}, down to untouched ground`;
  if (to.t === 'metres') return `${what}, down to ${metres(to.metres)}`;
  return `${what}, down through layer ${numeralOf(v, to.layer)}`;
}

/** Weeks as one says them on a dig: "half a week", "two weeks". */
export function weeks(x: number): string {
  if (x <= 0.2) return 'a day';
  if (x < 0.4) return 'two days';
  if (x < 0.8) return 'half a week';
  if (x < 1.25) return 'a week';
  if (x < 1.75) return 'a week and a half';
  return `${inWords(Math.round(x))} weeks`;
}

function doing(v: View, t: TeamView, m: MoundView | undefined, here: boolean) {
  if (!m) return <>waits at the house</>;
  const name = here ? null : <a href={hrefTo(m, t.square)}>{nameOf(m)}</a>;
  const at = t.square === undefined || t.square < 0 ? '' : squareName(t.square, m.w);
  switch (t.state) {
    case 'waiting':
      return here ? <>waits{at && ` at ${at}`}</> : <>waits at {name}</>;
    case 'on the way':
      return here ? <>comes in {weeks(t.road ?? 0)}: {orderOf(v, t)}{at && ` in ${at}`}</> : <>on the way to {name}, {weeks(t.road ?? 0)}</>;
    case 'walking':
      return here ? <>walks over the mound</> : <>walks over {name}</>;
    case 'digging':
      return here ? <>{at}, {orderOf(v, t)}</> : <>digs at {name}, {at}</>;
  }
}

/** The numbers of layers, each to be looked at in the section. */
export function Numerals({ v, layers }: { v: View; layers: readonly LayerId[] }) {
  return (
    <span class="numerals">
      {layers.map((id) => (
        <button key={id} type="button" class={(over.value ?? picked.value) === id ? 'on' : undefined} onPointerEnter={() => (over.value = id)} onPointerLeave={() => (over.value = undefined)} onClick={() => (picked.value = id)}>
          {numeralOf(v, id)}
        </button>
      ))}
    </span>
  );
}

const FEW = 8;

export function Pieces({ v, ids }: { v: View; ids: readonly number[] }) {
  const [all, setAll] = useState(false);
  if (ids.length === 0) return null;
  const shown = all || ids.length <= FEW + 1 ? ids : ids.slice(0, FEW);
  return (
    <div class="photos">
      {shown.map((id) => (
        <Photograph key={id} piece={v.pieces[id]!} />
      ))}
      {shown.length < ids.length && (
        <button type="button" class="rest" onClick={() => setAll(true)}>
          and {inWords(ids.length - shown.length)} more
        </button>
      )}
    </div>
  );
}

function Report({ v, r, here, photos }: { v: View; r: TeamReport; here: boolean; photos: boolean }) {
  const m = r.mound === undefined ? undefined : v.mounds[r.mound];
  const layers = [...new Set(r.contexts.map((c) => v.contexts[c]!.layer))];
  const deeper = r.from !== undefined && r.to !== undefined && r.to > r.from && !r.squares;
  return (
    <div class="report">
      <p class="foreman">{r.foreman}</p>
      {here && m && (deeper || r.squares || layers.length > 0) && (
        <p class="how-far">
          {r.squares ? `${upper(count(r.squares.length, 'square'))}` : deeper ? `${r.from!.toFixed(1)} to ${metres(r.to!)}` : ''}
          {layers.length > 0 && <Numerals v={v} layers={layers} />}
        </p>
      )}
      {photos ? <Pieces v={v} ids={r.pieces} /> : r.pieces.length > 0 && <p class="how-far">{upper(count(r.pieces.length, 'piece'))} with writing</p>}
    </div>
  );
}

/** All teams, those of this mound first; of the others only where they are and whether they found something. */
export function Teams({ v, m }: { v: View; m?: MoundView }) {
  const [why, setWhy] = useState('');
  const { year, week, reports } = lastWeek.value;
  const fresh = year === v.year && week === v.week ? reports : [];
  const mine = (t: TeamView): boolean => m !== undefined && t.mound === m.id;
  const list = [...v.teams].sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.team - b.team);
  if (v.season !== 'summer') return null;
  // At the end of the money the step in the first line only packs up: here stands why, and what else can be done.
  const short = v.spending - v.money;
  return (
    <section class="teams">
      <h2>{v.week === 0 ? 'The teams' : `Week ${v.week}`}</h2>
      <ul>
        {list.map((t) => {
          const r = fresh.find((x) => x.team === t.team);
          const at = t.mound === undefined || t.mound < 0 ? undefined : v.mounds[t.mound];
          const here = mine(t);
          return (
            <li key={t.team} class={t.state === 'waiting' ? 'idle' : undefined}>
              <p class="who">
                <b>{t.team + 1}</b>
                <span>
                  {doing(v, t, at, here)}
                  {t.then && t.then.length > 0 && here && `, then ${t.then.map((q) => squareName(q, at!.w)).join(', ')}`}
                </span>
                {t.state !== 'waiting' && (
                  <button
                    type="button"
                    class="off"
                    onClick={() => {
                      void act({ t: 'stop', team: t.team }).then((o) => setWhy(o.ok ? '' : o.why));
                    }}
                  >
                    Call off
                  </button>
                )}
              </p>
              {r && <Report v={v} r={r} here={here} photos={here || m === undefined} />}
            </li>
          );
        })}
      </ul>
      {!m && v.year <= 2 && v.week === 0 && v.teams.some((t) => t.state === 'waiting') && (
        <p class="quiet first">
          {v.year === 1 && v.teams.every((t) => t.state === 'waiting') && 'They go to the mound that you choose, on the map or below. '}
          In the first week of a summer the way there takes no time.
        </p>
      )}
      {short > 0 && v.money > 0 && (
        <p class="first short">
          There is money for {inWords(v.money)} of the {inWords(v.spending)} teams at work. Call {inWords(short)} off, and another week can pass.
        </p>
      )}
      {why && <p class="refused">{why}</p>}
    </section>
  );
}
