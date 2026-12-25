/**
 * The years as a ruler along the lower edge, divided like the scale of a map, and over it a line that shows how many
 * languages were spoken. The hand moves the year; the arrow keys do too, a generation at a time, or with shift year by year.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FilmModel } from '../../worker/queries/atlas.ts';
import { yearText } from '../numbers.ts';
import { EPOCH, lit, running, setYear, spokenAt, year } from './state.ts';

/** Years a second. */
const SPEEDS = [
  ['slowly', 20],
  ['steadily', 80],
  ['fast', 260],
] as const;

export function Time({ film }: { film: FilmModel }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 96 });
  useEffect(() => {
    const el = box.current!;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const narrow = size.w <= 760;
  const x0 = narrow ? 18 : 190;
  const x1 = size.w - (narrow ? 18 : 34);
  const x = (y: number): number => x0 + ((y - film.dawn) / (film.present - film.dawn)) * (x1 - x0);
  const at = (px: number): number => film.dawn + ((px - x0) / (x1 - x0)) * (film.present - film.dawn);

  const drag = (e: PointerEvent): void => {
    const r = box.current!.getBoundingClientRect();
    running.value = 0;
    setYear(at(e.clientX - r.left));
  };
  const y = year.value;
  const speed = running.value;

  return (
    <div class="time" ref={box}>
      <div
        class="scale"
        role="slider"
        tabIndex={0}
        aria-label="Year"
        aria-valuemin={film.dawn}
        aria-valuemax={film.present}
        aria-valuenow={y}
        aria-valuetext={`${y}, languages spoken: ${spokenAt(film, y)}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 1 : EPOCH;
          const to = { ArrowLeft: y - step, ArrowDown: y - step, ArrowRight: y + step, ArrowUp: y + step, PageUp: y + 500, PageDown: y - 500, Home: film.dawn, End: film.present }[e.key];
          if (to === undefined) return;
          running.value = 0;
          setYear(to);
          e.preventDefault();
        }}
      >
        <Scale film={film} x={x} w={size.w} h={size.h} />
        <Life x={x} h={size.h} w={size.w} />
        <Runner x={x(y)} h={size.h} w={size.w} text={yearText(y)} />
      </div>
      <div class="run">
        {speed > 0 ? (
          <button type="button" onClick={() => (running.value = 0)}>
            Stop
          </button>
        ) : (
          <span>Run</span>
        )}
        {SPEEDS.map(([name, v]) =>
          speed === v ? (
            <span key={name} style={{ color: 'var(--ink)' }}>
              {name}
            </span>
          ) : (
            <button key={name} type="button" onClick={() => (running.value = v)}>
              {name}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/** What does not change while the year does. */
function Scale({ film, x, w, h }: { film: FilmModel; x: (y: number) => number; w: number; h: number }) {
  return useMemo(() => {
    // On a narrow page there is no room for words beside the line: they would lie across each other.
    const narrow = w <= 760;
    const foot = h - 24;
    const top = narrow ? 34 : 30;
    const most = Math.max(...film.spoken);
    const level = (n: number): number => foot - 9 - (n / most) * (foot - 9 - top);
    let line = '';
    film.spoken.forEach((n, k) => {
      const px = x(film.dawn + k * EPOCH);
      line += k === 0 ? `M${px.toFixed(1)} ${level(n).toFixed(1)}` : `L${px.toFixed(1)} ${level(n).toFixed(1)}`;
    });
    const bars: { a: number; b: number; dark: boolean }[] = [];
    const first = Math.ceil(film.dawn / 500) * 500;
    for (let y = first; y < film.present; y += 500) bars.push({ a: y, b: Math.min(film.present, y + 500), dark: (y / 500) % 2 !== 0 });
    const ticks: number[] = [];
    for (let y = first; y <= film.present; y += 100) ticks.push(y);
    const every = w < 700 ? 2000 : 500;
    const marks = [
      { y: 0, text: 'first fields' },
      ...(film.firstWriting ? [{ y: film.firstWriting.year, text: 'first writing' }] : []),
      { y: film.end, text: 'last city' },
    ];
    return (
      <svg width={w} height={h} aria-hidden="true">
        {/* The number of languages, with two lines to read it by. */}
        {[50, 100].filter((n) => n < most).map((n) => (
          <g key={n}>
            <line x1={x(film.dawn)} x2={x(film.present)} y1={level(n)} y2={level(n)} stroke="var(--rule)" stroke-width="1" stroke-dasharray="1 4" />
            {!narrow && (
              <text x={x(film.dawn) - 7} y={level(n) + 4} text-anchor="end">
                {n}
              </text>
            )}
          </g>
        ))}
        <path d={line} fill="none" stroke="var(--ink)" stroke-width="1.15" stroke-linejoin="round" />
        {marks.map((m) => (
          <g key={m.text}>
            <line x1={x(m.y)} x2={x(m.y)} y1={narrow ? 32 : 19} y2={foot - 6} stroke="var(--hair)" stroke-width="1" />
            {!narrow && (
              <text x={x(m.y) + 5} y={23} text-anchor="start">
                {m.text}
              </text>
            )}
          </g>
        ))}
        {/* The scale, black and white in turn. */}
        <line x1={x(film.dawn)} x2={x(film.present)} y1={foot - 5} y2={foot - 5} stroke="var(--ink)" stroke-width="0.8" />
        <line x1={x(film.dawn)} x2={x(film.present)} y1={foot} y2={foot} stroke="var(--ink)" stroke-width="0.8" />
        {bars.filter((b) => b.dark).map((b) => (
          <rect key={b.a} x={x(b.a)} y={foot - 5} width={Math.max(0, x(b.b) - x(b.a))} height="5" fill="var(--ink)" />
        ))}
        {ticks.map((y) => (
          <line key={y} x1={x(y)} x2={x(y)} y1={foot} y2={foot + (y % 500 === 0 ? 5 : 3)} stroke="var(--ink)" stroke-width="0.8" />
        ))}
        {ticks.filter((y) => y % every === 0).map((y) => (
          <text key={y} x={x(y)} y={foot + 17} text-anchor="middle">
            {yearText(y)}
          </text>
        ))}
      </svg>
    );
  }, [film, w, h, x(0)]);
}

/** The time of the thing whose sheet is open, as a stroke on the scale, with a notch for each of its great events. */
function Life({ x, h, w }: { x: (y: number) => number; h: number; w: number }) {
  const l = lit.value;
  if (!l) return null;
  const foot = h - 24;
  const [a, b] = [x(l.life[0]), x(l.life[1])];
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden="true">
      <rect x={a} y={foot - 5} width={Math.max(1.6, b - a)} height="5" fill="var(--accent)" />
      {[...new Set(l.years)].map((y) => (
        <line key={y} x1={x(y)} x2={x(y)} y1={foot - 10} y2={foot - 5} stroke="var(--accent)" stroke-width="1" />
      ))}
    </svg>
  );
}

/** The line one moves, like the runner of a slide rule. */
function Runner({ x, h, w, text }: { x: number; h: number; w: number; text: string }) {
  const right = x < w - 60;
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden="true">
      <line x1={x} x2={x} y1={4} y2={h - 17} stroke="var(--accent)" stroke-width="1.6" />
      <text x={right ? x + 6 : x - 6} y={12} text-anchor={right ? 'start' : 'end'} style={{ fill: 'var(--accent)', fontSize: '12px', fontWeight: 500 }}>
        {text}
      </text>
    </svg>
  );
}
