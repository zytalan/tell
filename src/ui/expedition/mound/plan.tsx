/**
 * The plan of a mound: squares of twenty metres over the hachured hill, in grey what one sees from above, in ink what has been dug.
 * One digs by pointing into it.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SHOWS, type ContextView, type MoundView, type Shows, type SquareNo, type View } from '../../../game/types.ts';
import { hachures } from '../../../view/section/hill.ts';
import { chance } from '../../../view/section/pen.ts';
import type { Line } from '../../router.ts';
import { night } from '../../settings.ts';
import { columnName, metres, squareName } from '../words.tsx';
import { useHand } from './hand.ts';
import { near, over, picked, plan } from './state.ts';

interface Props {
  v: View;
  m: MoundView;
  line: Line;
  square: SquareNo | undefined;
  onsquare: (q: SquareNo) => void;
  online: (line: Line) => void;
}

interface Eye {
  /** Squares at the upper left corner, and pixels to a square. */
  x: number;
  y: number;
  cell: number;
}

/** Room for letters and numbers around the plan. */
const RIM = 24;

/** The part of the plan that has a mound on it: what is lower than an eighth of it is its foot, and the river terrace beside it. */
function box(m: MoundView): [x0: number, y0: number, x1: number, y1: number] {
  const least = Math.max(...m.relief) * 0.13;
  let [x0, y0, x1, y1] = [m.w, m.h, 0, 0];
  m.relief.forEach((z, q) => {
    if (z <= least) return;
    const [x, y] = [q % m.w, Math.floor(q / m.w)];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  });
  return x1 > x0 ? [Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(m.w, x1 + 1), Math.min(m.h, y1 + 1)] : [0, 0, m.w, m.h];
}

function fit(m: MoundView, w: number, h: number): Eye {
  const [x0, y0, x1, y1] = box(m);
  const cell = Math.min((w - 2 * RIM) / (x1 - x0), (h - 2 * RIM) / (y1 - y0));
  return { cell, x: (x0 + x1) / 2 - w / 2 / cell, y: (y0 + y1) / 2 - h / 2 / cell };
}

export function Plan({ v, m, line, square, onsquare, online }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [eye, setEye] = useState<Eye | undefined>();
  const moved = useRef(false);
  const dark = night();

  useLayoutEffect(() => {
    const el = host.current!;
    const measure = (): void => setSize({ w: el.clientWidth, h: el.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    moved.current = false;
  }, [m.id]);
  useLayoutEffect(() => {
    if (size.w > 0 && !moved.current) setEye(fit(m, size.w, size.h));
  }, [m.id, size.w, size.h]);

  // The hill is cut for a scale; between two scales it is only stretched.
  const cut = eye && 2 ** (Math.round(Math.log2(eye.cell) * 2) / 2);
  const hill = useMemo(() => (cut ? hachures(m, cut, 3.5, m.id + 1) : undefined), [m.relief, cut]);

  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c || !eye || !hill || size.w === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [pw, ph] = [Math.round(size.w * ratio), Math.round(size.h * ratio)];
    if (c.width !== pw || c.height !== ph) [c.width, c.height] = [pw, ph];
    const g = c.getContext('2d')!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    const style = getComputedStyle(document.documentElement);
    const of = (name: string): string => style.getPropertyValue(name).trim();
    g.save();
    g.beginPath();
    g.rect(RIM, RIM, size.w - 2 * RIM, size.h - 2 * RIM);
    g.clip();
    g.strokeStyle = of('--ink-2');
    g.lineCap = 'round';
    g.globalAlpha = m.walked > 0 ? 0.62 : 0.8;
    hill.strokes.forEach((s, k) => {
      g.lineWidth = hill.pens[k]!;
      g.beginPath();
      for (let i = 0; i < s.length; i += 4) {
        const [x, y] = [(s[i]! - eye.x) * eye.cell, (s[i + 1]! - eye.y) * eye.cell];
        if (x < 0 || y < 0 || x > size.w || y > size.h) continue;
        g.moveTo(x, y);
        g.lineTo((s[i + 2]! - eye.x) * eye.cell, (s[i + 3]! - eye.y) * eye.cell);
      }
      g.stroke();
    });
    g.globalAlpha = 1;
    // The net of squares, every fifth line a little stronger.
    for (const strong of [false, true]) {
      g.beginPath();
      g.strokeStyle = of('--rule');
      g.lineWidth = strong ? 1 : 0.6;
      if (strong || eye.cell > 7) {
        for (let x = Math.ceil(eye.x); x <= eye.x + size.w / eye.cell; x++) if (x >= 0 && x <= m.w && (x % 5 === 0) === strong) line_(g, (x - eye.x) * eye.cell, Math.max(0, -eye.y * eye.cell), (x - eye.x) * eye.cell, Math.min(size.h, (m.h - eye.y) * eye.cell));
        for (let y = Math.ceil(eye.y); y <= eye.y + size.h / eye.cell; y++) if (y >= 0 && y <= m.h && (y % 5 === 0) === strong) line_(g, Math.max(0, -eye.x * eye.cell), (y - eye.y) * eye.cell, Math.min(size.w, (m.w - eye.x) * eye.cell), (y - eye.y) * eye.cell);
      }
      g.stroke();
    }
    sketch(g, m, eye, of('--ink-3'));
    g.restore();
  }, [eye, hill, m.sketch, size, dark]);

  const at = (e: { clientX: number; clientY: number }): { q?: SquareNo; edge?: Line } => {
    const r = host.current!.getBoundingClientRect();
    const [px, py] = [e.clientX - r.left, e.clientY - r.top];
    const [x, y] = [Math.floor(eye!.x + px / eye!.cell), Math.floor(eye!.y + py / eye!.cell)];
    const [inX, inY] = [px >= RIM && px <= size.w - RIM, py >= RIM && py <= size.h - RIM];
    // On the rim one points at a whole row or column.
    if (!inX && inY && y >= 0 && y < m.h) return { edge: { along: 'row', at: y } };
    if (!inY && inX && x >= 0 && x < m.w) return { edge: { along: 'column', at: x } };
    return inX && inY && x >= 0 && y >= 0 && x < m.w && y < m.h ? { q: y * m.w + x } : {};
  };
  const grip = useRef<{ x: number; y: number; eye: Eye; far: boolean } | undefined>(undefined);
  // Several steps of a wheel can come before the next picture: each goes on from the last one.
  const live = useRef(eye);
  live.current = eye;
  const lay = (to: Eye): void => {
    moved.current = true;
    live.current = to;
    setEye(to);
  };
  const zoom = (px: number, py: number, by: number, dx = 0, dy = 0): void => {
    const e = live.current;
    if (!e) return;
    // A second finger is no longer the hand that drags.
    grip.current = undefined;
    const cell = Math.max(3, Math.min(90, e.cell * by));
    lay({ cell, x: e.x + (px - dx) / e.cell - px / cell, y: e.y + (py - dy) / e.cell - py / cell });
  };
  useHand(host, zoom);

  const here = near.value;
  const said = here !== undefined ? inBrief(v, m, here) : 'Squares of 20 m';
  return (
    <div
      ref={host}
      class="plan"
      role="application"
      tabIndex={0}
      aria-label={`Plan of mound ${m.no}, squares of twenty metres, north above. Arrow keys go from square to square. ${square === undefined ? '' : describe(v, m, square)}`}
      onPointerDown={(e: PointerEvent) => {
        if (e.button === 0 && eye) grip.current = { x: e.clientX, y: e.clientY, eye, far: false };
      }}
      onPointerMove={(e: PointerEvent) => {
        if (!eye) return;
        const g = grip.current;
        if (g && e.buttons) {
          if (!g.far && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 5) {
            g.far = true;
            host.current!.setPointerCapture(e.pointerId);
          }
          if (g.far) lay({ ...eye, x: g.eye.x - (e.clientX - g.x) / eye.cell, y: g.eye.y - (e.clientY - g.y) / eye.cell });
          return;
        }
        near.value = at(e).q;
      }}
      onPointerLeave={() => (near.value = undefined)}
      onPointerCancel={() => (grip.current = undefined)}
      onPointerUp={(e: PointerEvent) => {
        const g = grip.current;
        grip.current = undefined;
        if (!g || g.far) return;
        const p = at(e);
        if (p.edge) online(p.edge);
        else if (p.q !== undefined) {
          onsquare(p.q);
          // A finger covers a dozen small squares: the first touch brings them nearer, the next one can be meant.
          if (e.pointerType === 'touch' && eye && eye.cell < 14) {
            const r = host.current!.getBoundingClientRect();
            zoom(e.clientX - r.left, e.clientY - r.top, 24 / eye.cell);
          }
        }
      }}
      onKeyDown={(e: KeyboardEvent) => {
        const from = square ?? Math.floor(m.h / 2) * m.w + Math.floor(m.w / 2);
        const [x, y] = [from % m.w, Math.floor(from / m.w)];
        const to: Record<string, [number, number]> = { ArrowLeft: [x - 1, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - 1], ArrowDown: [x, y + 1] };
        const next = to[e.key];
        if (next) {
          if (next[0] >= 0 && next[1] >= 0 && next[0] < m.w && next[1] < m.h) onsquare(next[1] * m.w + next[0]);
        } else if (e.key === '+' || e.key === '=') zoom(size.w / 2, size.h / 2, 1.3);
        else if (e.key === '-') zoom(size.w / 2, size.h / 2, 1 / 1.3);
        else return;
        e.preventDefault();
      }}
    >
      <canvas ref={canvas} aria-hidden="true" />
      {eye && <Marks v={v} m={m} eye={eye} size={size} line={line} square={square} here={here} said={said.length} />}
      <p class="beneath lettering">
        {moved.current && here === undefined ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => {
              moved.current = false;
              setEye(fit(m, size.w, size.h));
            }}
          >
            The whole plan
          </button>
        ) : (
          <span aria-hidden="true">{said}</span>
        )}
      </p>
    </div>
  );
}

const line_ = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void => {
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
};

const UNTOUCHED = 'untouched ground reached';

/** "K 34, 32.1 m above the plain, small rooms under the grass" */
export function describe(v: View, m: MoundView, q: SquareNo, whole = true): string {
  const shows = SHOWS[m.sketch[q] ?? -1];
  const pit = m.pits.find((p) => p.square === q);
  const team = v.teams.find((t) => t.state !== 'waiting' && t.mound === m.id && t.square === q);
  return [
    ...(whole ? [squareName(q, m.w)] : []),
    `${metres(m.relief[q]!)} above the plain`,
    ...(pit ? [pit.whole > 0 ? `dug to ${metres(pit.whole)}` : `sounding to ${metres(pit.sounding)}`, ...(pit.whole > 0 && pit.sounding > pit.whole + 0.01 ? [`sounding to ${metres(pit.sounding)}`] : []), ...(pit.ground ? [UNTOUCHED] : [])] : shows ? [`${shows} show`.replace(/^(thick wall|gap in the wall|open ground|heap of rubbish|quay) show$/, '$1 shows')] : []),
    ...(team && whole ? [`${team.name.toLowerCase()} at work`] : []),
  ].join(', ');
}

/** The same in one short line, for the foot of the plan: a square that has been dug is known by its depth and no longer by its height. */
function inBrief(v: View, m: MoundView, q: SquareNo): string {
  const pit = m.pits.find((p) => p.square === q);
  const [height, ...more] = describe(v, m, q, false).split(', ');
  const team = v.teams.find((t) => t.state !== 'waiting' && t.mound === m.id && t.square === q);
  return [
    pit ? squareName(q, m.w) : `${squareName(q, m.w)} at ${height!.replace(' above the plain', '')}`,
    ...more.filter((x) => x !== UNTOUCHED),
    ...(team ? [`${team.name.toLowerCase()} at work`] : []),
  ].join(', ');
}

/** What walking has shown: grey lines of walls, as far as they can be told from above. */
function sketch(g: CanvasRenderingContext2D, m: MoundView, eye: Eye, colour: string): void {
  if (m.sketch.length === 0) return;
  const { cell } = eye;
  const kind = (x: number, y: number): Shows | undefined => (x < 0 || y < 0 || x >= m.w || y >= m.h ? undefined : SHOWS[m.sketch[y * m.w + x] ?? -1]);
  const thin = new Path2D();
  const firm = new Path2D();
  const line = (p: Path2D, x0: number, y0: number, x1: number, y1: number): void => {
    p.moveTo((x0 - eye.x) * cell, (y0 - eye.y) * cell);
    p.lineTo((x1 - eye.x) * cell, (y1 - eye.y) * cell);
  };
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const k = kind(x, y);
      if (!k || m.pits.some((p) => p.whole > 0 && p.square === y * m.w + x)) continue;
      const r = (n: number): number => chance(y * m.w + x, m.id, n);
      switch (k) {
        case 'small rooms': {
          // Houses along lanes: one wall through the square, and partitions that lean on it.
          const c = 0.3 + 0.4 * r(1);
          if (r(2) < 0.5) {
            line(thin, x + 0.05, y + c, x + 0.95, y + c);
            line(thin, x + 0.2 + 0.2 * r(3), y + c, x + 0.2 + 0.2 * r(3), y + (r(4) < 0.5 ? 0.06 : 0.94));
            line(thin, x + 0.62 + 0.2 * r(5), y + c, x + 0.62 + 0.2 * r(5), y + (r(6) < 0.5 ? 0.06 : 0.94));
          } else {
            line(thin, x + c, y + 0.05, x + c, y + 0.95);
            line(thin, x + c, y + 0.2 + 0.2 * r(3), x + (r(4) < 0.5 ? 0.06 : 0.94), y + 0.2 + 0.2 * r(3));
            line(thin, x + c, y + 0.62 + 0.2 * r(5), x + (r(6) < 0.5 ? 0.06 : 0.94), y + 0.62 + 0.2 * r(5));
          }
          break;
        }
        case 'great walls': {
          const same = (dx: number, dy: number): boolean => kind(x + dx, y + dy) === 'great walls';
          // The outline of the building, where it ends.
          if (!same(0, -1)) line(firm, x + (same(-1, 0) ? 0 : 0.12), y + 0.12, x + (same(1, 0) ? 1 : 0.88), y + 0.12);
          if (!same(0, 1)) line(firm, x + (same(-1, 0) ? 0 : 0.12), y + 0.88, x + (same(1, 0) ? 1 : 0.88), y + 0.88);
          if (!same(-1, 0)) line(firm, x + 0.12, y + (same(0, -1) ? 0 : 0.12), x + 0.12, y + (same(0, 1) ? 1 : 0.88));
          if (!same(1, 0)) line(firm, x + 0.88, y + (same(0, -1) ? 0 : 0.12), x + 0.88, y + (same(0, 1) ? 1 : 0.88));
          line(firm, x + 0.5, y + 0.12, x + 0.5, y + 0.5);
          break;
        }
        case 'thick wall':
        case 'gap in the wall': {
          const wall = (dx: number, dy: number): boolean => ['thick wall', 'gap in the wall'].includes(kind(x + dx, y + dy) ?? '');
          const reach = k === 'gap in the wall' ? 0.28 : 0;
          let any = false;
          for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
            if (!wall(dx, dy)) continue;
            // Corners are cut only where no straight way leads round them.
            if (dx !== 0 && dy !== 0 && (wall(dx, 0) || wall(0, dy))) continue;
            any = true;
            const far = Math.hypot(dx, dy);
            const [nx, ny] = [(-dy / far) * 0.17, (dx / far) * 0.17];
            for (const s of [1, -1]) line(firm, x + 0.5 + dx * reach + nx * s, y + 0.5 + dy * reach + ny * s, x + 0.5 + dx / 2 + nx * s, y + 0.5 + dy / 2 + ny * s);
            for (const t of [0.12, 0.32]) if (t > reach) line(thin, x + 0.5 + dx * t + nx, y + 0.5 + dy * t + ny, x + 0.5 + dx * t - nx, y + 0.5 + dy * t - ny);
          }
          if (!any) line(firm, x + 0.2, y + 0.5, x + 0.8, y + 0.5);
          break;
        }
        case 'graves':
          for (let i = 0; i < 4; i++) {
            const [cx, cy] = [x + 0.25 + 0.5 * (i % 2) + 0.12 * (r(i) - 0.5), y + 0.28 + 0.44 * Math.floor(i / 2) + 0.12 * (r(i + 9) - 0.5)];
            line(thin, cx - 0.09, cy + 0.05, cx + 0.09, cy + 0.05);
            line(thin, cx - 0.09, cy - 0.05, cx + 0.09, cy - 0.05);
            line(thin, cx - 0.09, cy - 0.05, cx - 0.09, cy + 0.05);
            line(thin, cx + 0.09, cy - 0.05, cx + 0.09, cy + 0.05);
          }
          break;
        case 'heap of rubbish':
          for (let i = 0; i < 7; i++) line(thin, x + 0.12 + 0.76 * r(i), y + 0.12 + 0.76 * r(i + 20), x + 0.16 + 0.76 * r(i), y + 0.15 + 0.76 * r(i + 20));
          break;
        case 'quay':
          line(firm, x, y + 0.5, x + 1, y + 0.5);
          for (let i = 0; i < 4; i++) line(thin, x + 0.12 + i * 0.25, y + 0.5, x + 0.12 + i * 0.25, y + 0.74);
          break;
        case 'workshop floors':
        case 'rows of bins':
          for (let i = 0; i < 4; i++) {
            const [cx, cy, a] = [(x + 0.27 + 0.46 * (i % 2) - eye.x) * cell, (y + 0.27 + 0.46 * Math.floor(i / 2) - eye.y) * cell, (k === 'rows of bins' ? 0.13 : 0.08) * cell];
            thin.moveTo(cx + a, cy);
            thin.arc(cx, cy, a, 0, 2 * Math.PI);
          }
          break;
        case 'open ground':
          break;
      }
    }
  g.strokeStyle = colour;
  g.lineCap = 'butt';
  g.lineWidth = Math.max(0.7, Math.min(1.4, cell / 18));
  g.stroke(thin);
  g.lineWidth = Math.max(1.1, Math.min(2.4, cell / 11));
  g.stroke(firm);
}

/** What was dug, who is at work, the line of the section, letters and numbers around. */
function Marks({ v, m, eye, size, line, square, here, said }: { v: View; m: MoundView; eye: Eye; size: { w: number; h: number }; line: Line; square: SquareNo | undefined; here: SquareNo | undefined; said: number }) {
  const { cell } = eye;
  const px = (x: number): number => (x - eye.x) * cell;
  const py = (y: number): number => (y - eye.y) * cell;
  // The frame lies round what there is of the plan in this window.
  const [L, T, R, B] = [Math.max(RIM, px(0)), Math.max(RIM, py(0)), Math.min(size.w - RIM, px(m.w)), Math.min(size.h - RIM, py(m.h))];
  const lit = over.value ?? picked.value;
  const every = cell >= 15 ? 1 : cell >= 5 ? 5 : 10;
  const cols: number[] = [];
  const rows: number[] = [];
  for (let x = 0; x < m.w; x++) if ((every === 1 || (x + 1) % every === 0) && px(x + 0.5) > L + 3 && px(x + 0.5) < R - 3) cols.push(x);
  for (let y = 0; y < m.h; y++) if ((every === 1 || (y + 1) % every === 0) && py(y + 0.5) > T + 3 && py(y + 0.5) < B - 3) rows.push(y);
  const inside = (q: SquareNo): boolean => {
    const [x, y] = [px((q % m.w) + 0.5), py(Math.floor(q / m.w) + 0.5)];
    return x > L && x < R && y > T && y < B;
  };
  const cross = line.at + 0.5;
  const row = line.along === 'row';
  const c = row ? py(cross) : px(cross);
  const bar = [500, 200, 100, 50, 20].find((x) => (x / 20) * cell <= 110) ?? 20;
  const { then } = plan.value;
  const [ring, order] = [Math.min(8.5, Math.max(6, cell * 0.65)), then.length > 0 && square !== undefined ? [square, ...then] : []];
  return (
    <svg class="marks" width={size.w} height={size.h} aria-hidden="true">
      <rect x={L} y={T} width={R - L} height={B - T} class="edge" />
      {cols.map((x) => (
        <text key={`c${x}`} x={px(x + 0.5)} y={T - 7} text-anchor="middle" class={!row && x === line.at ? 'at' : undefined}>
          {columnName(x)}
        </text>
      ))}
      {rows.map((y) => (
        <text key={`r${y}`} x={L - 5} y={py(y + 0.5) + 4} text-anchor="end" class={row && y === line.at ? 'at' : undefined}>
          {y + 1}
        </text>
      ))}
      {/* The section: a line with a tooth at either end that points the way one looks. */}
      {c > (row ? T : L) && c < (row ? B : R) && (
        <g class="cut-line">
          <path d={row ? `M${L} ${c}H${R}` : `M${c} ${T}V${B}`} />
          <path class="tooth" d={row ? `M${L - 1} ${c + 1}v-7l7 7zM${R + 1} ${c + 1}v-7l-7 7z` : `M${c + 1} ${T - 1}h-7l7 7zM${c + 1} ${B + 1}h-7l7 -7z`} />
        </g>
      )}
      {m.pits.filter((p) => inside(p.square)).map((p) => (
        <Pit key={p.square} v={v} m={m} square={p.square} px={px} py={py} cell={cell} lit={lit !== undefined && p.contexts.some((id) => v.contexts[id]!.layer === lit)} />
      ))}
      {here !== undefined && here !== square && inside(here) && <rect class="here" x={px(here % m.w)} y={py(Math.floor(here / m.w))} width={cell} height={cell} />}
      {square !== undefined && inside(square) && <rect class="chosen" x={px(square % m.w) - 1.5} y={py(Math.floor(square / m.w)) - 1.5} width={cell + 3} height={cell + 3} />}
      {/* What an order goes on to: that of a team in broken lines, the one that is being written with its numbers. */}
      {v.teams.filter((t) => t.mound === m.id && t.state !== 'waiting').flatMap((t) => (t.then ?? []).filter(inside).map((q) => <rect key={`t${t.team} ${q}`} class="to-come" x={px(q % m.w)} y={py(Math.floor(q / m.w))} width={cell} height={cell} />))}
      {order.map((q, i) =>
        inside(q) ? (
          <g key={`o${q}`} class="order-no" transform={`translate(${px((q % m.w) + 0.5)} ${py(Math.floor(q / m.w) + 0.5)})`}>
            <circle r={ring} />
            <text y={ring * 0.44} text-anchor="middle" style={{ fontSize: `${Math.max(13, ring * 1.3)}px` }}>
              {i + 1}
            </text>
          </g>
        ) : null,
      )}
      {v.teams.filter((t) => t.mound === m.id && t.square !== undefined && t.state !== 'waiting' && inside(t.square)).map((t) => {
        const [x, y] = [px((t.square! % m.w) + 0.5), py(Math.floor(t.square! / m.w) + 0.5)];
        return (
          <g key={t.team} class={`flag${t.state === 'on the way' ? ' coming' : ''}`}>
            <path d={`M${x} ${y}V${y - 26}`} />
            <path class="cloth" d={`M${x} ${y - 26}h17v14h-17z`} />
            <text x={x + 8.5} y={y - 14.4} text-anchor="middle">
              {t.team + 1}
            </text>
          </g>
        );
      })}
      <g class="north" transform={`translate(${R - 16} ${T + 44})`}>
        <path d="M0 0V-28" />
        <path class="point" d="M0 -31l-4 11l4 -2.6l4 2.6z" />
        <path d="M-4 -5h8" />
        <text x="0" y="13" text-anchor="middle">
          N
        </text>
      </g>
      {/* What is said of a square may need the whole foot of a narrow plan. */}
      {L + (bar / 20) * cell + 44 + said * 6 < size.w - RIM && (
        <g class="bar">
          <rect x={L} y={B + 11} width={(bar / 20) * cell} height={5} class="white" />
          <rect x={L} y={B + 11} width={(bar / 20) * cell * 0.5} height={5} class="black" />
          <text x={L + (bar / 20) * cell + 5} y={B + 17}>
            {bar} m
          </text>
        </g>
      )}
    </svg>
  );
}

/** One square that was dug: white with a firm edge, the hole of a sounding black, and the walls that stand in its lowest floor. */
function Pit({ v, m, square, px, py, cell, lit }: { v: View; m: MoundView; square: SquareNo; px: (x: number) => number; py: (y: number) => number; cell: number; lit: boolean }) {
  const p = m.pits.find((x) => x.square === square)!;
  const [x, y] = [px(square % m.w), py(Math.floor(square / m.w))];
  const hole = Math.max(4, cell * 0.32);
  const [cx, cy] = [x + cell / 2, y + cell / 2];
  const deep = p.sounding > p.whole + 0.01;
  // The lowest layer that lies open in the whole square, or the one that is meant.
  const mine = p.contexts.map((id) => v.contexts[id]!).filter((c) => c.top < p.whole - 0.01);
  const lies = mine.at(-1);
  const goes = [...mine].reverse().find((c) => c.goes.length > 0 && (c.bottom <= p.whole + 0.01));
  return (
    <g class={`pit${lit ? ' on' : ''}`}>
      {p.whole > 0 && <rect x={x} y={y} width={cell} height={cell} class="whole" />}
      {p.whole > 0 && cell > 11 && lies && <path class="walls" d={wallsIn(lies, x, y, cell)} />}
      {goes && goes.goes.map((side) => <path key={side} class="goes" d={stub(side, x, y, cell)} />)}
      {(deep || p.whole === 0) && <rect x={cx - hole / 2} y={cy - hole / 2} width={hole} height={hole} class="hole" />}
      {p.whole === 0 && cell > 9 && <rect x={x + 0.5} y={y + 0.5} width={cell - 1} height={cell - 1} class="around" />}
    </g>
  );
}

/** Walls in a dug square, by the kind of building: a sign for it, not a survey. */
function wallsIn(c: ContextView, x: number, y: number, s: number): string {
  const r = (n: number): number => chance(c.square, c.mound, 40 + n);
  switch (c.shows) {
    case 'small rooms': {
      const [a, b] = [0.34 + 0.12 * r(1), 0.56 + 0.12 * r(2)];
      return `M${x} ${y + a * s}h${s}M${x + b * s} ${y + a * s}V${y + s}M${x + 0.3 * s} ${y}v${a * s}`;
    }
    case 'great walls':
      return `M${x + 0.2 * s} ${y + s}V${y + 0.24 * s}H${x + s}M${x + 0.62 * s} ${y + 0.24 * s}V${y + 0.72 * s}`;
    case 'thick wall':
      return `M${x} ${y + 0.36 * s}h${s}M${x} ${y + 0.64 * s}h${s}`;
    case 'gap in the wall':
      return `M${x} ${y + 0.36 * s}h${0.32 * s}v${0.28 * s}h${-0.32 * s}M${x + s} ${y + 0.36 * s}h${-0.32 * s}v${0.28 * s}h${0.32 * s}`;
    case 'rows of bins':
      return [0.2, 0.4, 0.6, 0.8].map((t) => `M${x + t * s} ${y + 0.15 * s}v${0.7 * s}`).join('');
    default:
      return '';
  }
}

/** The same building goes on under the next square: its walls run into the edge and break off there. */
function stub(side: ContextView['goes'][number], x: number, y: number, s: number): string {
  const [a, b, out] = [0.36, 0.64, 0.24];
  const go = (t: number, d: number): [number, number] => (side === 'north' ? [x + t * s, y - d * s] : side === 'south' ? [x + t * s, y + s + d * s] : side === 'west' ? [x - d * s, y + t * s] : [x + s + d * s, y + t * s]);
  const at = (t: number, d: number): string => go(t, d).map((n) => n.toFixed(1)).join(' ');
  return `M${at(a, 0)}L${at(a, out)}M${at(b, 0)}L${at(b, out)}M${at(a - 0.07, out + 0.03)}L${at(a + 0.07, out - 0.03)}M${at(b - 0.07, out + 0.03)}L${at(b + 0.07, out - 0.03)}`;
}
