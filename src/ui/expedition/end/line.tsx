/** A line that can be drawn out: how long it is says how much of the hundred one gives to an answer. */
import { useRef } from 'preact/hooks';

interface Props {
  /** 0..1 */
  at: number;
  /** The whole number that stands at its end. */
  shows: number;
  label: string;
  /** What it means, for whoever cannot see it. */
  means: string;
  onDraw: (to: number) => void;
  onLeave: () => void;
}

export function DrawnOut({ at, shows, label, means, onDraw, onLeave }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drawing = useRef(false);
  const to = (e: PointerEvent): number => {
    const { left, width } = track.current!.getBoundingClientRect();
    // Steps of a hundredth: nobody can mean less.
    return Math.round(Math.min(1, Math.max(0, (e.clientX - left) / width)) * 100) / 100;
  };
  const key = (e: KeyboardEvent): void => {
    const step = { ArrowRight: 0.01, ArrowUp: 0.01, ArrowLeft: -0.01, ArrowDown: -0.01, PageUp: 0.1, PageDown: -0.1 }[e.key];
    if (step !== undefined) onDraw(Math.round((shows / 100 + step * (e.shiftKey ? 10 : 1)) * 100) / 100);
    else if (e.key === 'Home') onDraw(0);
    else if (e.key === 'End') onDraw(1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      class="drawn-out"
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={shows}
      aria-valuetext={`${shows} in 100, ${means}`}
      onKeyDown={key}
      onKeyUp={(e) => /^(Arrow|Page|Home|End)/.test(e.key) && onLeave()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        drawing.current = true;
        track.current!.setPointerCapture(e.pointerId);
        onDraw(to(e));
      }}
      onPointerMove={(e) => drawing.current && onDraw(to(e))}
      onPointerUp={() => {
        if (drawing.current) onLeave();
        drawing.current = false;
      }}
      onPointerCancel={() => (drawing.current = false)}
    >
      <Length at={at} shows={shows} />
    </div>
  );
}

/** The line itself, also where nothing can be drawn any more. */
export const Length = ({ at, shows }: { at: number; shows: number }) => (
  <span class="length" aria-hidden="true">
    <span class="drawn-line" style={{ width: `${100 * at}%` }}>
      <span class="nr">{shows}</span>
    </span>
  </span>
);
