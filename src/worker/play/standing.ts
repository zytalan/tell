/** Where a game stands, in the words of the line above every page. */
import type { View } from '../../game/types.ts';

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
export const ordinal = (n: number): string => ORDINALS[n - 1] ?? `${n}th`;

/** "Third summer, week 4 of 12". A week that has begun is counted, one that lies ahead is the next. */
export function standing(v: Pick<View, 'year' | 'season' | 'week' | 'weeks' | 'evening' | 'evenings'> & { speaker: { here: boolean } }): string {
  switch (v.season) {
    case 'summer':
      return `${ordinal(v.year)} summer, week ${Math.min(v.weeks, v.week + 1)} of ${v.weeks}`;
    case 'winter':
      return v.speaker.here && v.evening < v.evenings ? `${ordinal(v.year)} winter, evening ${v.evening + 1} of ${v.evenings}` : `${ordinal(v.year)} winter`;
    case 'answers':
      return 'The answers';
    case 'over':
      return 'The end';
    default:
      return `${ordinal(v.year)} ${v.season}`;
  }
}
