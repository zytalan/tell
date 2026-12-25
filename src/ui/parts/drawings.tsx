/** Small drawings that stand between the paragraphs of a sheet. All of them share one way of writing years. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Link, Part, Ref } from '../../worker/queries/rich.ts';
import { spaced } from '../numbers.ts';
import { address, format } from '../router.ts';
import { Thing, Words } from './thing.tsx';

type Of<T extends Part['t']> = Extract<Part, { t: T }>;

/** Width of a drawing in pixels, so that its lettering is the same size on every screen. */
export function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, set] = useState(first);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = (): void => set(Math.max(200, Math.round(el.clientWidth)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { ref, width };
}

/** An event, with the map set to the year in which it happened. */
export function eventHref(id: number, year: number): string {
  const a = address.value;
  return a.page === 'observe' ? format({ ...a, sheet: { kind: 'event', id }, year }) : '#/';
}

/** Round years for the foot of a drawing, no closer together than their lettering allows. */
export function ticks(from: number, to: number, width: number): number[] {
  const step = [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000].find((s) => ((to - from) / s) * 46 < width) ?? 2000;
  const out: number[] = [];
  for (let y = Math.ceil(from / step) * step; y <= to; y += step) out.push(y);
  return out;
}

const HIGH = 76;
const LETTER = 6.3;

/** A quantity through the years. What bent the line is written above it; the reader's year is the coloured stroke. */
export function TimeCurve({ of, year }: { of: Of<'curve'>; year: number }) {
  const { ref, width } = useWidth(428);
  const TOP = of.marks.length > 0 ? 45 : 18;
  const last = of.from + (of.values.length - 1) * of.step;
  const max = Math.max(1, ...of.values);
  const x = (y: number): number => ((y - of.from) / Math.max(1, last - of.from)) * width;
  const h = (v: number): number => TOP + HIGH - (v / max) * HIGH;
  const line = of.values.map((v, i) => `${i ? 'L' : 'M'}${x(of.from + i * of.step).toFixed(1)} ${h(v).toFixed(1)}`).join('');
  const peak = of.values.indexOf(max);
  const at = x(of.from + peak * of.step);
  // Words above the line keep clear of each other: what finds no room in two rows is left to the text.
  const free = [-Infinity, -Infinity];
  const marks = of.marks.flatMap((m) => {
    const px = x(m.year);
    const w = (m.text.length + 5) * LETTER;
    const left = Math.min(Math.max(0, px - 3), width - w);
    const row = free.findIndex((f) => left > f + 8);
    if (row < 0) return [];
    free[row] = left + w;
    return [{ ...m, px, left, y: 9 + row * 14 }];
  });
  const inside = year >= of.from && year <= last;
  const now = inside ? of.values[Math.round((year - of.from) / of.step)]! : 0;
  const most = `${max >= 1e6 ? `${Math.round(max / 1e5) / 10} million` : spaced(roundish(max))} ${of.unit}`;
  const half = (most.length * LETTER) / 2;
  return (
    <div ref={ref}>
      <svg class="drawing" width={width} height={TOP + HIGH + 20} viewBox={`0 0 ${width} ${TOP + HIGH + 20}`} role="img" aria-label={`${of.head}: at most ${spaced(max)} ${of.unit}, about ${of.from + peak * of.step}`}>
        <path d={`${line}L${width} ${TOP + HIGH}L0 ${TOP + HIGH}Z`} fill="var(--shade)" />
        {marks.map((m) => (
          <line key={`l${m.year}`} x1={m.px} x2={m.px} y1={m.y + 4} y2={TOP + HIGH} stroke="var(--hair)" stroke-width="0.8" />
        ))}
        <path d={line} fill="none" stroke="var(--ink)" stroke-width="1.3" stroke-linejoin="round" />
        <line x1="0" x2={width} y1={TOP + HIGH} y2={TOP + HIGH} stroke="var(--ink-2)" stroke-width="0.8" />
        {ticks(of.from, last, width).map((y) => (
          <g key={y}>
            <line x1={x(y)} x2={x(y)} y1={TOP + HIGH} y2={TOP + HIGH + 4} stroke="var(--ink-2)" stroke-width="0.8" />
            <text x={x(y)} y={TOP + HIGH + 16} text-anchor={x(y) < 14 ? 'start' : x(y) > width - 14 ? 'end' : 'middle'}>
              {y}
            </text>
          </g>
        ))}
        {inside && (
          <>
            <line x1={x(year)} x2={x(year)} y1={h(now) - 5} y2={TOP + HIGH} stroke="var(--accent)" stroke-width="1.6" />
            <circle cx={x(year)} cy={h(now)} r="2.6" fill="var(--accent)" />
          </>
        )}
        <text class="plain" x={Math.min(Math.max(at, half), width - half)} y={TOP - 6} text-anchor="middle" style={{ paintOrder: 'stroke', stroke: 'var(--sheet)', strokeWidth: 4 }}>
          {most}
        </text>
        {marks.map((m) => {
          const words = (
            <text x={m.left} y={m.y}>
              {m.text} {m.year}
            </text>
          );
          return m.event === undefined ? words : <a key={m.year} href={eventHref(m.event, m.year)}>{words}</a>;
        })}
      </svg>
    </div>
  );
}

/** Nobody counted them: two figures are enough. */
function roundish(n: number): number {
  let unit = 1;
  while (n / unit >= 100) unit *= 10;
  return Math.round(n / unit) * unit;
}

/** Stretches of time, one under the other, each with its place in the whole. */
export function Spans({ of, year, most }: { of: Of<'spans'>; year: number; most: number }) {
  const [all, setAll] = useState(false);
  const long = Math.max(1, of.to - of.from);
  const part = (y: number): string => `${(((y - of.from) / long) * 100).toFixed(2)}%`;
  // The one that holds in the reader's year is always among those shown.
  const current = of.rows.findIndex((r) => r.from <= year && year < r.to);
  const begin = all || of.rows.length <= most ? 0 : Math.max(0, Math.min(of.rows.length - most, current < 0 ? 0 : current - Math.floor(most / 2)));
  const rows = all ? of.rows : of.rows.slice(begin, begin + most);
  return (
    <>
      <ol class="spans">
        {rows.map((r) => {
          const now = r.from <= year && year < r.to;
          return (
            <li key={r.from} class={now ? 'now' : undefined}>
              <span class="years">
                {r.from}–{r.to}
              </span>
              <span class="who">{r.ref ? <Thing of={r.ref} /> : <span class="quiet">{r.text}</span>}</span>
              <span class="track" aria-hidden="true">
                <i style={{ left: part(r.from), width: `max(2px, ${(((r.to - r.from) / long) * 100).toFixed(2)}%)` }} />
              </span>
            </li>
          );
        })}
      </ol>
      {of.rows.length > most && (
        <button type="button" class="more" onClick={() => setAll(!all)}>
          {all ? 'Fewer' : `All ${of.rows.length}`}
        </button>
      )}
    </>
  );
}

const Names = ({ refs, class: name }: { refs: readonly Ref[]; class: string }) => (
  <p class={name}>
    {refs.map((r) => (
      <Thing key={r.id} of={r} />
    ))}
  </p>
);

/** Parents above, children below, joined by lines. */
export function Kin({ of }: { of: Of<'kin'> }) {
  return (
    <div class="kin">
      {of.parents.length > 0 && <Names refs={of.parents} class="above" />}
      <p class={`self${of.parents.length > 0 ? ' born' : ''}${of.children.length > 0 ? ' bore' : ''}`}>
        <b>{of.self}</b>
        {of.spouses.map((s) => (
          <Thing key={s.id} of={s} class="spouse" />
        ))}
      </p>
      {of.children.length > 0 && <Names refs={of.children} class="below" />}
    </div>
  );
}

/** Causes or consequences on one thread. What touched the thing itself has a full bead, what lay further off an open one. */
export function Chain({ links }: { links: readonly Link[] }) {
  return (
    <ol class="chain">
      {links.map((l) => (
        <li key={l.event} class={l.depth > 1 ? 'far' : undefined}>
          <a class="left" href={eventHref(l.event, l.year)}>
            {l.year}
          </a>
          <span>
            <Words text={l.text} />
          </span>
        </li>
      ))}
    </ol>
  );
}
