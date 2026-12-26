/** What the reader of the Observatory is looking at. */
import { computed, effect, signal } from '@preact/signals';
import type { FilmModel } from '../../worker/queries/atlas.ts';
import { opening, ready } from '../client.ts';
import { address, amend, type Layer } from '../router.ts';

export const film = signal<FilmModel | undefined>(undefined);

/** The year of the map while the hand is on the ruler; the address follows when it rests. */
export const year = signal(0);
/** Years a second, 0 when time stands still. */
export const running = signal(0);

export const layer = computed<Layer>(() => (address.value.page === 'observe' ? (address.value.show ?? 'languages') : 'languages'));
export const sheet = computed(() => (address.value.page === 'observe' ? address.value.sheet : undefined));

/** What the open sheet is about, for the title of the window and so for the list behind the back button. */
export const heading = signal('');

/** What the open sheet has to say about time: when its thing was there, and the years of its greatest events. */
export const lit = signal<{ life: readonly [number, number]; years: readonly number[] } | undefined>(undefined);

/** What the ruler shows where it lies under the river: the years at two places of the page. Otherwise it shows all of them. */
export const stretch = signal<{ from: number; to: number; left: number; right: number } | undefined>(undefined);

/** While only a part of the river is in sight: the way back to the whole of it. */
export const back = signal<(() => void) | undefined>(undefined);

export const EPOCH = 25;

/** Languages spoken in a year. */
export function spokenAt(f: FilmModel, y: number): number {
  const k = Math.max(0, Math.min(f.spoken.length - 1, Math.floor((y - f.dawn) / EPOCH)));
  return f.spoken[k]!;
}

/** The year with the most languages: where one begins to look. */
export function fullest(f: FilmModel): number {
  let best = 0;
  f.spoken.forEach((n, k) => {
    if (n > f.spoken[best]!) best = k;
  });
  return f.dawn + best * EPOCH;
}

export const clampYear = (f: FilmModel, y: number): number => Math.max(f.dawn, Math.min(f.present, Math.round(y)));

let rest = 0;
export function setYear(y: number): void {
  const f = film.peek();
  if (!f) return;
  year.value = clampYear(f, y);
  clearTimeout(rest);
  rest = window.setTimeout(() => amend({ year: year.peek() }), 260);
}

/** Take the year from the address: at the beginning, and when somebody goes back. During the prologue it runs by itself. */
export const followAddress = (): (() => void) =>
  effect(() => {
    const a = address.value;
    const f = film.value;
    if (a.page !== 'observe' || !f || (!ready() && opening.value?.fresh)) return;
    const y = clampYear(f, a.year ?? fullest(f));
    if (y !== year.peek()) year.value = y;
  });

/** Let the years run. Returns the way to stop listening. */
export function clock(): () => void {
  let frame = 0;
  let last = 0;
  let exact = 0;
  const tick = (t: number): void => {
    const f = film.peek();
    const speed = running.peek();
    if (!f || speed === 0) return;
    if (last > 0) {
      // Somebody moved the ruler meanwhile: go on from there.
      if (Math.abs(exact - year.peek()) > 1.5 * speed * 0.1 + 2) exact = year.peek();
      exact += (speed * Math.min(100, t - last)) / 1000;
    } else exact = year.peek();
    last = t;
    setYear(exact);
    if (exact >= f.present) running.value = 0;
    else frame = requestAnimationFrame(tick);
  };
  const stop = effect(() => {
    cancelAnimationFrame(frame);
    last = 0;
    if (running.value > 0) frame = requestAnimationFrame(tick);
  });
  return () => {
    stop();
    cancelAnimationFrame(frame);
  };
}
