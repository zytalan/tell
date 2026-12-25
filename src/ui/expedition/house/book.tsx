/**
 * The school notebook: ruled lines, on them the words as they were written by somebody who had never seen them written. Where the
 * pencil had been put down a line is empty. It is turned page by page, and on the last page it stops where it stopped.
 */
import { useState } from 'preact/hooks';

export interface Entry {
  written: string;
  means: string;
  /** What stands at the edge, in the other language. */
  margin?: string;
  fresh?: true;
}

/** Lines on a page. */
export const RULED = 12;

/** Page by page, line by line; `undefined` is an empty line. A page does not begin with one. */
export function pagesOf(entries: readonly Entry[], ruled = RULED): (Entry | undefined)[][] {
  const pages: (Entry | undefined)[][] = [[]];
  for (const e of entries) {
    if (e.fresh && pages.at(-1)!.length > 0 && pages.at(-1)!.length < ruled) pages.at(-1)!.push(undefined);
    if (pages.at(-1)!.length >= ruled) pages.push([]);
    pages.at(-1)!.push(e);
  }
  const last = pages.at(-1)!;
  while (last.length < ruled) last.push(undefined);
  return pages;
}

export function Book({ entries, label }: { entries: readonly Entry[]; label: string }) {
  const pages = pagesOf(entries);
  const [at, setAt] = useState(0);
  const [way, setWay] = useState<'on' | 'back'>('on');
  const now = Math.min(at, pages.length - 1);
  const turn = (by: number): void => {
    const to = now + by;
    if (to < 0 || to >= pages.length) return;
    setWay(by > 0 ? 'on' : 'back');
    setAt(to);
  };
  return (
    <section class="school-book" aria-label={label}>
      <ol key={now} class={`ruled ${way}`} aria-label={`Page ${now + 1} of ${pages.length}`}>
        {pages[now]!.map((e, i) => (
          <li key={i} aria-hidden={e ? undefined : 'true'}>
            {e && (
              <>
                <i class="hand">{e.written}</i> <span class="is">{e.means}</span>
                {e.margin && <i class="edge">{e.margin}</i>}
              </>
            )}
          </li>
        ))}
      </ol>
      {pages.length > 1 && (
        <p class="turn">
          <button type="button" disabled={now === 0} onClick={() => turn(-1)}>
            Back
          </button>
          <button type="button" disabled={now === pages.length - 1} onClick={() => turn(1)}>
            Turn the page
          </button>
        </p>
      )}
    </section>
  );
}
