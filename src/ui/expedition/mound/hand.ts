/** Wheel and two fingers on a drawing: it grows and moves under them. */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** At this place of the drawing, so many times larger, and moved by so many pixels. */
export type Zoom = (x: number, y: number, by: number, dx: number, dy: number) => void;

/** Where plan, section and notes stand one above the other, the wheel belongs to the page. */
const column = matchMedia('(max-width: 760px)');

export function useHand(host: RefObject<HTMLElement | null>, zoom: Zoom): void {
  const now = useRef(zoom);
  now.current = zoom;
  useEffect(() => {
    const el = host.current!;
    let last: { x: number; y: number; far: number } | undefined;
    const read = (e: TouchEvent): NonNullable<typeof last> => {
      const r = el.getBoundingClientRect();
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      return { x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top, far: Math.max(12, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
    };
    const wheel = (e: WheelEvent): void => {
      if (column.matches && !e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      now.current(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), 0, 0);
    };
    const touch = (e: TouchEvent): void => {
      if (e.touches.length !== 2) {
        last = undefined;
        return;
      }
      e.preventDefault();
      const to = read(e);
      if (last) now.current(to.x, to.y, to.far / last.far, to.x - last.x, to.y - last.y);
      last = to;
    };
    // Only a listener that is not passive can keep the page from moving under the drawing.
    el.addEventListener('wheel', wheel, { passive: false });
    for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) el.addEventListener(t, touch, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel);
      for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) el.removeEventListener(t, touch);
    };
  }, []);
}
