/**
 * How many spoke it: once over the whole time, where the end is a wall, and once over one life, where every step is a person. No
 * axis and no grid: the numbers stand where they are.
 */
import type { Reveal } from '../../../game/types.ts';
import { curve, spokeIn, thousands } from './truth.ts';

/** Years before the birth with which the second drawing begins, and after the death with which it ends. */
const BEFORE = 12;
const AFTER = 9;

export function Curves({ house, sex }: { house: Reveal['house']; sex: 'm' | 'f' }) {
  const { born, died, spoke } = house;
  const [first, start] = spoke[0]!;
  const last = died ?? spoke.at(-1)![0];
  const points: [number, number][] = [...spoke.filter(([y]) => died === undefined || y < died), ...(died === undefined ? [] : [[died, 0] as [number, number]])];
  const most = Math.max(...points.map(([, n]) => n));
  const peak = points.find(([, n]) => n === most)![0];
  const from = born - BEFORE;
  const to = last + AFTER;
  const near = points.filter(([y]) => y >= from);
  // The line goes on along the ground.
  if (died !== undefined) near.push([to, 0]);
  const top = spokeIn(points, from);
  const alone = points.find(([y, n]) => n === 1 && y > born)?.[0];
  const x = (year: number): string => `${((100 * (year - from)) / (to - from)).toFixed(2)}%`;
  const y = (n: number): string => `${(100 - (100 * n) / top).toFixed(2)}%`;
  // Where the line begins near its height the two numbers stand on both sides of it.
  const steep = most > start * 1.05 && (peak - first) / (last - first) < 0.14;
  // A line that rises runs through what stands above its beginning: then the number stands below it, or below the ground if the line begins there.
  const rises = steep || spokeIn(points, first + 0.08 * (last - first)) > start * 1.05;
  const low = start / most < 0.3;
  // To the left of its place the line is higher: these words stand above the highest that lies below them, also where the page is narrow.
  const behind = alone !== undefined && (alone - from) / (to - from) > 0.6;
  const above = alone === undefined ? 0 : behind ? spokeIn(points, alone - 0.36 * (to - from)) : 1;
  const she = sex === 'f' ? 'she' : 'he';
  return (
    <div class="curves">
      <figure>
        <figcaption>People who spoke the language, from the year {first} to {last}</figcaption>
        <div class="field low">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={curve(points, first, last, most, false)} />
          </svg>
          <span class={`at-first${rises ? ' under' : ''}`} style={{ top: rises && low ? '100%' : `${100 - (100 * start) / most}%` }}>
            {thousands(start)}
          </span>
          {most > start * 1.05 && (
            <span class="at-most" style={{ left: `${(100 * (peak - first)) / (last - first)}%`, top: '0', ...(steep ? { transform: 'none' } : {}) }}>
              {thousands(most)}
            </span>
          )}
          <span class="at-last">{died === undefined ? 1 : 0}</span>
        </div>
      </figure>
      <figure>
        <figcaption>The same, in one life</figcaption>
        <div class="field high">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={curve(near, from, to, top, true)} />
          </svg>
          <span class="mark" style={{ left: x(born), top: y(spokeIn(points, born)) }}>
            {spokeIn(points, born)} when {she} was born
          </span>
          {alone !== undefined && (
            <>
              <span class={`mark${behind ? ' back' : ''}`} style={{ left: x(alone), top: y(above) }}>
                one, from {alone} on
              </span>
              {behind && <i class="down" style={{ left: x(alone), top: y(above), bottom: `${((100 * 1) / top).toFixed(2)}%` }} />}
            </>
          )}
          {died !== undefined && (
            <span class="mark none back" style={{ left: x(died), top: '100%' }}>
              none
            </span>
          )}
        </div>
      </figure>
    </div>
  );
}
