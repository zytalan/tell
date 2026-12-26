/**
 * The years as a ruler along the lower edge, divided like the scale of a map, and over it a line that shows how many
 * languages were spoken. The hand moves the year; the arrow keys do too, a generation at a time, or with shift year by year.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FilmModel } from '../../worker/queries/atlas.ts';
import { yearText } from '../numbers.ts';
import { EPOCH, lit, running, setYear, spokenAt, stretch, year } from './state.ts';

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
  // Under the river it shows the years that are in sight there, each under its place in the picture.
  const s = stretch.value ?? { from: film.dawn, to: film.present, left: x0, right: x1 };
  const k = (s.right - s.left) / (s.to - s.from);
  const x = (y: number): number => s.left + (y - s.from) * k;
  const at = (px: number): number => s.from + (px - s.left) / k;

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
        <Scale film={film} x={x} x0={x0} x1={x1} w={size.w} h={size.h} />
        <Life x={x} x0={x0} x1={x1} h={size.h} w={size.w} />
        {x(y) >= x0 - 1 && x(y) <= x1 + 1 && <Runner x={x(y)} h={size.h} w={size.w} text={yearText(y)} />}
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

/** Years between two numbers under the scale, by the pixels that a year has. */
const STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000];

/** What does not change while the year does. */
function Scale({ film, x, x0, x1, w, h }: { film: FilmModel; x: (y: number) => number; x0: number; x1: number; w: number; h: number }) {
  return useMemo(() => {
    const k = x(1) - x(0);
    const seen = (y: number): boolean => x(y) >= x0 - 0.5 && x(y) <= x1 + 0.5;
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
    const every = STEPS.find((n) => n * k >= (narrow ? 60 : 46)) ?? 2000;
    const bar = STEPS.find((n) => n * k >= 46 && n >= 50) ?? 500;
    const fine = every <= 20 ? every / 10 : every <= 100 ? 10 : 100;
    const bars: { a: number; b: number; dark: boolean }[] = [];
    const long = Math.min(500, Math.max(every, bar === 2000 ? 500 : bar));
    for (let y = Math.ceil(film.dawn / long) * long; y < film.present; y += long) if (x(y + long) >= x0 && x(y) <= x1) bars.push({ a: y, b: Math.min(film.present, y + long), dark: Math.abs(y / long) % 2 === 1 });
    const ticks: number[] = [];
    for (let y = Math.ceil(film.dawn / fine) * fine; y <= film.present; y += fine) if (seen(y)) ticks.push(y);
    const marks = [
      { y: 0, text: 'first fields' },
      ...(film.firstWriting ? [{ y: film.firstWriting.year, text: 'first writing' }] : []),
      { y: film.end, text: 'last city' },
    ];
    return (
      <svg width={w} height={h} aria-hidden="true">
        <clipPath id="ruler">
          <rect x={x0 - 1} y="0" width={Math.max(0, x1 - x0 + 2)} height={h} />
        </clipPath>
        {/* The number of languages, with two lines to read it by. */}
        {[50, 100].filter((n) => n < most).map((n) => (
          <g key={n}>
            <line x1={x0} x2={Math.min(x1, x(film.present))} y1={level(n)} y2={level(n)} stroke="var(--rule)" stroke-width="1" stroke-dasharray="1 4" />
            {!narrow && (
              <text x={x0 - 7} y={level(n) + 4} text-anchor="end">
                {n}
              </text>
            )}
          </g>
        ))}
        <path d={line} fill="none" stroke="var(--ink)" stroke-width="1.15" stroke-linejoin="round" clip-path="url(#ruler)" />
        {marks.filter((m) => seen(m.y)).map((m) => (
          <g key={m.text}>
            <line x1={x(m.y)} x2={x(m.y)} y1={narrow ? 32 : 19} y2={foot - 6} stroke="var(--hair)" stroke-width="1" />
            {!narrow && x(m.y) > x0 + 20 && (
              <text x={x(m.y) + 5} y={23} text-anchor="start">
                {m.text}
              </text>
            )}
          </g>
        ))}
        {/* The scale, black and white in turn. */}
        <line x1={Math.max(x0, x(film.dawn))} x2={Math.min(x1, x(film.present))} y1={foot - 5} y2={foot - 5} stroke="var(--ink)" stroke-width="0.8" />
        <line x1={Math.max(x0, x(film.dawn))} x2={Math.min(x1, x(film.present))} y1={foot} y2={foot} stroke="var(--ink)" stroke-width="0.8" />
        <g clip-path="url(#ruler)">
          {bars.filter((b) => b.dark).map((b) => (
            <rect key={b.a} x={x(b.a)} y={foot - 5} width={Math.max(0, x(b.b) - x(b.a))} height="5" fill="var(--ink)" />
          ))}
        </g>
        {ticks.map((y) => (
          <line key={y} x1={x(y)} x2={x(y)} y1={foot} y2={foot + (y % every === 0 ? 5 : 3)} stroke="var(--ink)" stroke-width="0.8" />
        ))}
        {ticks.filter((y) => y % every === 0).map((y) => (
          <text key={y} x={x(y)} y={foot + 17} text-anchor="middle">
            {yearText(y)}
          </text>
        ))}
      </svg>
    );
  }, [film, w, h, x0, x1, x(0), x(1000)]);
}

/** The time of the thing whose sheet is open, as a stroke on the scale, with a notch for each of its great events. */
function Life({ x, x0, x1, h, w }: { x: (y: number) => number; x0: number; x1: number; h: number; w: number }) {
  const l = lit.value;
  if (!l) return null;
  const foot = h - 24;
  const [a, b] = [Math.max(x0, x(l.life[0])), Math.min(x1, x(l.life[1]))];
  if (b < x0 || a > x1) return null;
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden="true">
      <rect x={a} y={foot - 5} width={Math.max(1.6, b - a)} height="5" fill="var(--accent)" />
      {[...new Set(l.years)].filter((y) => x(y) >= x0 && x(y) <= x1).map((y) => (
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
