/**
 * While the world is made, or fetched and unpacked, and the table is laid: the year runs, and nothing is given away but how many
 * languages are spoken.
 */
import { useEffect, useState } from 'preact/hooks';
import { yearText } from '../numbers.ts';
import { onItsWay, UNPACKING } from '../ready.ts';
import { calm } from '../settings.ts';
import type { Count } from '../../worker/play/protocol.ts';
import { beginning, type Beginning } from './play.ts';

const ORDER = ['planet', 'history', 'tongues', 'scripts', 'table'];
const TONGUES = ORDER.indexOf('tongues');

/** The year the page may run to: as far as the languages are made, and all the way once they are, or if they are only unpacked. */
function reached(b: Beginning, c: Count): number {
  const made = b.taking ? ORDER.indexOf(b.taking) >= TONGUES : ORDER.indexOf(b.stage) > TONGUES;
  return made ? c.present : (b.year ?? c.dawn);
}

/** What is going on, in a line. */
function noteOf(b: Beginning): string {
  if (b.taking) return onItsWay(b.seed) ?? UNPACKING;
  if (b.stage === '') return onItsWay(b.seed) ?? 'Looking for the world on the shelf';
  return b.note || (b.count ? '' : b.stage === 'planet' ? 'Land and sea' : 'Six thousand years');
}

/** Years that go by in a millisecond at most: a world that need not be made has all of them at once. */
const FASTEST = 2.6;

export function Opening({ seed }: { seed: string }) {
  const b = beginning.value;
  const c = b?.count;
  const goal = b && c ? reached(b, c) : 0;
  const [y, setY] = useState<number>();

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
      const passed = Math.max(0, t - last);
      last = t;
      setY((was = c.dawn) => (was >= goal ? was : Math.min(goal, was + Math.min((goal - was) * Math.min(1, passed / 600) + 0.5, passed * FASTEST))));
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
  const now = y ?? c?.dawn ?? 0;
  const spoken = c && c.spoken[Math.max(0, Math.min(c.spoken.length - 1, Math.floor((now - c.dawn) / c.step)))];
  const note = b ? noteOf(b) : '';
  return (
    <main class="dig opening" aria-busy="true">
      <div class="prologue" aria-live="off">
        <p class="year">{c ? yearText(Math.round(now)) : '\u00a0'}</p>
        <p class="spoken">{c ? `Languages spoken: ${spoken}` : '\u00a0'}</p>
        <p class={`note${b?.stage || b?.taking ? '' : ' soon'}`}>{note || '\u00a0'}</p>
      </div>
      <p class="unseen" role="status">
        {b?.stage === 'table' ? 'The expedition is being prepared' : b?.stage && !b.taking ? `The world ${seed} is being made` : `The world ${seed} is being fetched`}
      </p>
    </main>
  );
}
