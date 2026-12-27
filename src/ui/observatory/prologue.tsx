/**
 * While a world is being made: the year runs, and one line says how many languages are spoken. The count is that of this
 * world. Before its history is known there is nothing to count, and only the quiet line below says what is going on.
 */
import { useEffect, useState } from 'preact/hooks';
import type { FilmModel } from '../../worker/queries/atlas.ts';
import { opening } from '../client.ts';
import { spaced, yearText } from '../numbers.ts';
import { onItsWay, sentFor, UNPACKING } from '../ready.ts';
import { calm } from '../settings.ts';
import { STAGE_ORDER } from '../stages.ts';
import { film, spokenAt, year } from './state.ts';

/** How far the making of the languages has come, in years. */
function reached(f: FilmModel): number {
  const o = opening.value;
  if (!o) return f.dawn;
  if (o.known.includes('tongues') || (o.event?.stage === 'tongues' && o.event.frac === 1)) return f.present;
  const p = o.event?.stage === 'tongues' ? (o.event.payload as { year?: number } | undefined) : undefined;
  return p?.year ?? f.dawn;
}

export function Prologue() {
  const o = opening.value;
  const f = film.value;
  const goal = f ? reached(f) : 0;
  const fresh = o?.fresh ?? false;
  const [y, setY] = useState<number>();

  // The stage reports every hundred years; the year on the page runs evenly after it, and never backwards.
  useEffect(() => {
    if (!f || !fresh) return undefined;
    if (calm.matches) {
      setY(goal);
      return undefined;
    }
    let frame = 0;
    let last = performance.now();
    const step = (t: number): void => {
      const passed = Math.max(0, t - last);
      last = t;
      setY((was = f.dawn) => (was >= goal ? was : Math.min(goal, was + (goal - was) * Math.min(1, passed / 420) + 0.2)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [f, fresh, goal]);

  const now = Math.round(y ?? f?.dawn ?? 0);
  useEffect(() => {
    if (f && fresh) year.value = now;
  }, [now, fresh, f]);

  if (!fresh) return <p class={`prologue quiet${o?.known.length ? '' : ' soon'}`}>{o ? taken(o.seed, o.known.length) : '\u00a0'}</p>;
  return (
    <div class="prologue" aria-live="off">
      <p class="year">{f ? yearText(now) : '\u00a0'}</p>
      <p class="spoken">{f ? `Languages spoken: ${spokenAt(f, now)}` : '\u00a0'}</p>
      <p class="note">{!f ? noteOf() : o?.event?.stage === 'scripts' ? 'Now the signs that they wrote with are being drawn' : annals(f, now)}</p>
    </div>
  );
}

/** What becomes of a world that need not be made. */
function taken(seed: string, known: number): string {
  if (known === STAGE_ORDER.length) return 'Unfolding the map';
  return onItsWay(seed) ?? (known > 0 || sentFor(seed) ? UNPACKING : 'Looking for the world on the shelf');
}

/** What the first two stages are doing, in their own numbers. */
function noteOf(): string {
  const e = opening.value?.event;
  if (!e) return 'Nothing is there yet';
  if (e.stage === 'planet') return e.frac < 0.15 ? 'A sun, a moon, and stones that push each other about' : `${spaced(40962)} fields of land and sea`;
  const shot = e.payload as { year?: number; comm?: Int16Array; pop?: Uint16Array } | undefined;
  if (!shot?.comm || !shot.pop) return 'The first people look for water and good ground';
  let heads = 0;
  for (const n of shot.pop) heads += n * 10;
  return `${shot.year === undefined ? '' : `${shot.year}: `}${spaced(Math.round(heads / 1000) * 1000)} people, ${new Set([...shot.comm].filter((c) => c >= 0)).size} peoples`;
}

/** One quiet line about the year that is just passing. */
function annals(f: FilmModel, y: number): string {
  const towns = f.towns.filter((t) => t.founded <= y && y < t.abandoned).length;
  const states = f.states.filter((s) => s.founded <= y && y < s.ended).length;
  if (y < 0) return 'Nobody has sown anything yet';
  if (y >= f.end) return y >= f.present - 5 ? 'One people is left that speaks as its parents did' : 'Nobody writes any more';
  if (f.firstWriting && Math.abs(y - f.firstWriting.year) < 180) return 'Somebody presses signs into wet clay';
  if (states > 0) return `${towns} towns, ${states} ${states === 1 ? 'state' : 'states'}`;
  if (towns > 0) return towns === 1 ? 'One town' : `${towns} towns`;
  return 'Fields, but no towns';
}
