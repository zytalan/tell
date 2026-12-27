/**
 * A boring through a mound at its highest point: every layer as thick as it is, the youngest at the top, and beside it in words
 * what one goes through. The column is as high as the words need; a layer that would be thinner than a line is drawn as one.
 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ListRow, Soil } from '../../worker/queries/rich.ts';
import { Words } from './thing.tsx';

/** The scale stands left of the column, the lines to the words right of it. */
const SCALE = 22;
const COLUMN = 46;
const LEADS = 20;
const LEAST = 2.5;
/** The middle of the first line of a row. */
const LINE = 18;

/** Heights in pixels that add up to what there is: in proportion, but none so thin that it cannot be seen. */
export function heights(thick: readonly number[], high: number): number[] {
  let out = thick.map(() => LEAST);
  let [lo, hi] = [0, (high / Math.max(0.01, thick.reduce((a, b) => a + b, 0))) * 2];
  for (let i = 0; i < 40; i++) {
    const k = (lo + hi) / 2;
    out = thick.map((t) => Math.max(LEAST, t * k));
    if (out.reduce((a, b) => a + b, 0) > high) hi = k;
    else lo = k;
  }
  return out;
}

const FILL: Record<Exclude<Soil, 'ash'>, string> = { grass: 'none', earth: 'var(--shade)', mud: 'url(#soil-mud)', rubble: 'url(#soil-rubble)', sand: 'url(#soil-sand)', ground: 'url(#soil-ground)' };

export function Boring({ rows, shown }: { rows: readonly ListRow[]; shown: readonly ListRow[] }) {
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState<{ high: number; lines: number[] }>({ high: 0, lines: [] });
  const [over, setOver] = useState<ListRow | undefined>();
  useLayoutEffect(() => {
    const el = list.current!;
    const measure = (): void => setAt({ high: el.offsetHeight, lines: [...el.children].map((e) => (e as HTMLElement).offsetTop + LINE) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [shown.length]);

  const beds = rows.flatMap((r) => r.beds!.map((b) => ({ ...b, r })));
  const solid = beds.filter((b) => b.soil !== 'ground');
  const foot = 26;
  const high = Math.max(120, at.high - foot);
  const h = heights(solid.map((b) => b.thick), high);
  const top: number[] = [0];
  for (const x of h) top.push(top.at(-1)! + x);
  const total = solid.reduce((n, b) => n + b.thick, 0);
  /** How far down the drawing something lies that lies so many metres deep. */
  const down = (m: number): number => {
    let deep = 0;
    for (let i = 0; i < solid.length; i++) {
      const t = solid[i]!.thick;
      if (m <= deep + t) return top[i]! + (t > 0 ? ((m - deep) / t) * h[i]! : 0);
      deep += t;
    }
    return top.at(-1)!;
  };
  const step = [0.2, 0.5, 1, 2, 5, 10].find((s) => (total / s) * 26 < high) ?? 20;
  const marks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  const [x0, x1] = [SCALE, SCALE + COLUMN];
  const middle = (r: ListRow): number => {
    const own = solid.flatMap((b, i) => (b.r === r ? [i] : []));
    return own.length === 0 ? top.at(-1)! + foot / 2 : (top[own[0]!]! + top[own.at(-1)! + 1]!) / 2;
  };
  return (
    <div class="boring">
      <svg width={x1 + LEADS} height={high + foot} aria-hidden="true">
        <defs>
          <pattern id="soil-mud" width="9" height="5" patternUnits="userSpaceOnUse">
            <path d="M0 1.4h5M4.5 3.9h4.5" stroke="var(--ink-2)" stroke-width="0.8" />
          </pattern>
          <pattern id="soil-rubble" width="11" height="8" patternUnits="userSpaceOnUse">
            <path d="M1 2.6l2.6-1.6 2.6 1.4-1.4 2.2-2.8.2zM7 6l1.8-1.4 1.6 1.6-1.4 1.2z" fill="var(--sheet)" stroke="var(--ink)" stroke-width="0.7" />
          </pattern>
          <pattern id="soil-sand" width="6" height="5" patternUnits="userSpaceOnUse">
            <path d="M1 1.4h.9M4 3.8h.9" stroke="var(--ink-2)" stroke-width="0.9" />
          </pattern>
          <pattern id="soil-ground" width="7" height="7" patternUnits="userSpaceOnUse">
            <path d="M-1 8L8 -1M-1 1L1 -1M6 8L8 6" stroke="var(--hair)" stroke-width="0.8" />
          </pattern>
        </defs>
        {marks.map((m) => (
          <g key={m}>
            <line x1={x0 - 4} x2={x0} y1={down(m)} y2={down(m)} stroke="var(--ink-2)" stroke-width="0.8" />
            <text x={x0 - 6} y={Math.max(9, down(m) + 4)} text-anchor="end">
              {m === 0 ? '0 m' : Number(m.toFixed(1))}
            </text>
          </g>
        ))}
        {solid.map((b, i) => (
          <g key={i} class={over === b.r ? 'over' : undefined}>
            <rect x={x0} width={COLUMN} y={top[i]} height={h[i]} {...(b.soil === 'ash' ? { class: 'ash' } : { fill: FILL[b.soil] })} />
            <line x1={x0} x2={x1} y1={top[i]} y2={top[i]} stroke="var(--ink-2)" stroke-width={i === 0 ? 1.2 : 0.5} />
          </g>
        ))}
        <rect x={x0} width={COLUMN} y={top.at(-1)} height={foot} fill={FILL.ground} />
        <path d={`M${x0} 0V${high + foot}M${x1} 0V${high + foot}M${x0} ${top.at(-1)}H${x1}`} fill="none" stroke="var(--ink)" stroke-width="1" />
        {shown.map((r, i) => {
          const [a, b] = [middle(r), at.lines[i] ?? 0];
          return <path key={i} class="lead" d={`M${x1} ${a.toFixed(1)}h4L${x1 + LEADS - 5} ${b}h5`} fill="none" stroke={over === r ? 'var(--accent)' : 'var(--hair)'} stroke-width="0.9" />;
        })}
      </svg>
      <ol class="rows wide" ref={list}>
        {shown.map((r, i) => (
          <li key={i} onPointerEnter={() => setOver(r)} onPointerLeave={() => setOver(undefined)}>
            <span class="left">{r.left}</span>
            <span>
              <Words text={r.text} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
