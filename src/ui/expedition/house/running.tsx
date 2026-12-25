/** Things to press in a running sentence: "the hills, the stars or people". A comma stays with its word and never begins a line. */
import { Fragment, type ComponentChildren } from 'preact';

export function Running({ of, or, stop = '' }: { of: readonly ComponentChildren[]; or?: string; stop?: string }) {
  return (
    <>
      {of.map((x, i) => {
        const last = i === of.length - 1;
        const before = or !== undefined && i === of.length - 2;
        return (
          <Fragment key={i}>
            <span class="with-stop">
              {x}
              {last ? stop : before ? '' : ','}
            </span>
            {!last && (before ? ` ${or} ` : ' ')}
          </Fragment>
        );
      })}
    </>
  );
}
