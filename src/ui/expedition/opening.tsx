/**
 * While the world is made, or fetched and unpacked, and the table is laid: the year runs, and nothing is given away but how many
 * languages are spoken.
 */
import { useEffect, useState } from 'preact/hooks';
import { yearText } from '../numbers.ts';
import { onItsWay, UNPACKING } from '../ready.ts';
import { calm } from '../settings.ts';
import { beginning, type Beginning } from './play.ts';

const ORDER = ['planet', 'history', 'tongues', 'scripts', 'table'];

/** The year the page may run to: as far as the languages are made, and all the way once they are. */
function reached(b: Beginning): number {
  if (!b.count) return 0;
  if (ORDER.indexOf(b.stage) > ORDER.indexOf('tongues')) return b.count.present;
  return b.year ?? b.count.dawn;
}

/** What is going on, in a line. */
function noteOf(b: Beginning | undefined): string {
  if (!b) return '';
  const way = onItsWay(b.seed);
  if (way) return way;
  if (b.taking) return UNPACKING[b.taking] ?? '';
  return b.note || (b.count ? '' : b.stage === 'planet' ? 'Land and sea' : b.stage === 'history' ? 'Six thousand years' : '');
}

export function Opening({ seed }: { seed: string }) {
  const b = beginning.value;
  const c = b?.count;
  const goal = b ? reached(b) : 0;
  const [y, setY] = useState(c?.dawn ?? 0);

  // The stage reports now and then; the year runs evenly after it, and never backwards.
  useEffect(() => {
    if (!c) return undefined;
    if (calm.matches) {
      setY(goal);
      return undefined;
    }
    let frame = 0;
    let last = performance.now();
    const step = (t: number): void => {
      setY((was) => {
        const from = Math.max(was, c.dawn);
        const next = from + (goal - from) * Math.min(1, (t - last) / 600) + (goal > from ? 0.5 : 0);
        last = t;
        return Math.min(goal, next);
      });
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [c, goal]);

  if (b?.broken)
    return (
      <main class="dig opening">
        <div class="prologue">
          <p>This expedition cannot set out.</p>
          <p class="quiet">{b.broken.split('\n')[0]}</p>
          <p>
            <a href="#/">Back to the beginning</a>
          </p>
        </div>
      </main>
    );
  const now = Math.min(y, goal);
  const spoken = c && c.spoken[Math.max(0, Math.min(c.spoken.length - 1, Math.floor((now - c.dawn) / c.step)))];
  const taken = b !== undefined && (onItsWay(seed) !== undefined || Boolean(b.taking));
  return (
    <main class="dig opening" aria-busy="true">
      <div class="prologue" aria-live="off">
        <p class="year">{c ? yearText(Math.round(now)) : '\u00a0'}</p>
        <p class="spoken">{c ? `Languages spoken: ${spoken}` : '\u00a0'}</p>
        <p class="note">{noteOf(b) || '\u00a0'}</p>
      </div>
      <p class="unseen" role="status">
        {b?.stage === 'table' ? 'The expedition is being prepared' : `The world ${seed} is being ${taken ? 'fetched and unpacked' : 'made'}`}
      </p>
    </main>
  );
}
