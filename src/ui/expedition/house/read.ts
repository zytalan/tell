/**
 * What has been read. The engine knows an evening as soon as it is asked for; whoever reads it needs a minute, and may close the
 * page before the last line. So the browser remembers which evening was read to its end, and the page goes on with one that was not.
 */
import { signal } from '@preact/signals';
import type { View } from '../../../game/types.ts';
import type { When } from '../../../speaker/types.ts';
import { game } from '../play.ts';

const KEY = 'tell.house';

interface Known {
  /** `3/4`: the evening read last, by game. */
  last?: string;
  /** How it was learnt that nobody is there any more. */
  passing?: true;
}

function load(): Record<string, Known> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Known>;
  } catch {
    return {};
  }
}

const known = signal(load());
const here = (): string => `${game.value?.seed ?? ''}/${game.value?.no ?? 0}/${game.value?.begun ?? 0}`;
const mine = (): Known => known.value[here()] ?? {};

function keep(k: Known): void {
  // Games come and go; what is older than the last dozen nobody will open again.
  const all = Object.entries({ ...known.peek(), [here()]: { ...mine(), ...k } }).slice(-12);
  known.value = Object.fromEntries(all);
  try {
    localStorage.setItem(KEY, JSON.stringify(known.peek()));
  } catch {
    // Then it lasts as long as the page.
  }
}

export const nameOfEvening = (w: When): string => `${w.year}/${w.evening}`;
export const haveRead = (w: When): void => keep({ last: nameOfEvening(w) });
export const havePassed = (): void => keep({ passing: true });

/** The evening of this winter that was asked for and not yet read to its end. */
export function unread(v: View): number | undefined {
  const last = v.speaker.evenings.length - 1;
  const e = v.speaker.evenings[last];
  return v.season === 'winter' && e?.when.year === v.year && mine().last !== nameOfEvening(e.when) ? last : undefined;
}

/**
 * Whether the player has learnt that nobody is there any more. Until somebody has opened the door everything has to look as on any
 * other evening: the engine knows it one evening earlier.
 */
export const learnt = (v: View): boolean => !v.speaker.here && (v.season !== 'winter' || mine().passing === true);
