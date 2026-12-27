/**
 * The section: the drawing of the summer. The ink is on a canvas, drawn anew when the window has come to rest; over it lie, as SVG,
 * the numerals, the staff, the title and whatever the hand is on.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LayerId, MoundView, SquareNo, View } from '../../../game/types.ts';
import { bandPath, frame, paint, X, Y, type Window } from '../../../view/section/draw.ts';
import { HOLE, SQUARE, type Band, type Stack } from '../../../view/section/geometry.ts';
import { calm, night } from '../../settings.ts';
import type { Line } from '../../router.ts';
import { news, view } from '../play.ts';
import { underLamp } from '../photograph.tsx';
import { numeral, pieceName, squareName } from '../words.tsx';
import { useHand } from './hand.ts';
import { letters } from '../lettering.ts';
import { SLIM, extent, fit, titleOf, type Margins, type Shown } from './line.ts';
import { marksOf, widthOf, type Mark } from './marks.ts';
import { howOn, toOn } from './start.ts';
import { over, picked, plan } from './state.ts';

interface Props {
  v: View;
  m: MoundView;
  line: Line;
  shown: Shown;
  /** The chosen square, if it lies on the line. */
  square: SquareNo | undefined;
  onsquare: (q: SquareNo) => void;
  onturn: () => void;
}

/** How long the week takes to go down before one's eyes. */
const WEEK = 1300;
const ease = (t: number): number => 1 - (1 - t) ** 2.4;
const colours = (): { ink: string; paper: string } => {
  const s = getComputedStyle(document.documentElement);
  return { ink: s.getPropertyValue('--ink').trim() || '#1c2220', paper: s.getPropertyValue('--sheet').trim() || '#ecefe9' };
};

export function SectionSheet({ v, m, line, shown, square, onsquare, onturn }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ink = useRef<{ picture: HTMLCanvasElement; win: Window } | undefined>(undefined);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const small = size.w < SLIM;
  // The numerals of the layers stand beside the trench, on a narrow sheet too.
  const margins: Margins = small ? { left: 98, right: 58, top: 44, bottom: 74 } : { left: 74, right: 64, top: 58, bottom: 78 };
  const edges: [number, number] = [STAFF + 9, size.w - (small ? 10 : 24)];
  const at = square === undefined ? -1 : shown.squares.indexOf(square);
  const focus = at < 0 ? undefined : at;
  const place = `${m.id} ${line.along} ${line.at}`;
  const dark = night();

  useLayoutEffect(() => {
    const el = host.current!;
    const measure = (): void => setSize({ w: el.clientWidth, h: el.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, []);

  // The window is worked out before anything is drawn, so that a sheet is never drawn twice. It is laid anew for another line, for
  // another size, and when what is dug grows out of it; what the player has moved stays as it is, unless they ask for a square outside.
  const live = useRef<Window | undefined>(undefined);
  const moved = useRef(false);
  const laid = useRef(0);
  const rest = useRef(0);
  const [, again] = useState(0);
  const last = useRef({ place: '', stacks: 0, w: 0, h: 0, focus });
  if (size.w > 0) {
    const { stacks } = shown.scene.section;
    const was = last.current;
    last.current = { place, stacks: stacks.length, w: size.w, h: size.h, focus };
    const old = live.current;
    const resized = was.w !== size.w || was.h !== size.h;
    const outside = old !== undefined && focus !== undefined && focus !== was.focus && (X(old, focus * SQUARE) < edges[0] - 4 || X(old, (focus + 1) * SQUARE) > edges[1] + 4);
    if (!old || was.place !== place || outside) moved.current = false;
    const deep = (s: Stack): number => s.z(s.from + SQUARE / 2, Math.max(s.dug.whole, s.dug.sounding));
    if (old && moved.current) {
      if (resized) {
        live.current = { ...old, w: size.w, h: size.h, u: old.u + (old.w - size.w) / 2 / old.sx };
        laid.current++;
      }
    } else if (!old || was.place !== place || outside || resized || was.stacks !== stacks.length || stacks.some((s) => X(old, s.to) > edges[0] && X(old, s.from) < edges[1] && Y(old, deep(s)) > old.h - margins.bottom + 24)) {
      live.current = fit(shown, size.w, size.h, margins, focus);
      laid.current++;
    }
  }
  const win = live.current;

  const show = (w: Window): void => {
    const c = canvas.current;
    const i = ink.current;
    if (!c || !i) return;
    const g = c.getContext('2d')!;
    const ratio = c.width / w.w;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    const [kx, ky] = [w.sx / i.win.sx, w.sy / i.win.sy];
    g.drawImage(i.picture, (i.win.u - w.u) * w.sx * ratio, (w.z - i.win.z) * w.sy * ratio, i.picture.width * kx, i.picture.height * ky);
    // The drawing ends at the staff and before the edge of the paper, wherever it is moved.
    g.clearRect(0, 0, edges[0] * ratio, c.height);
    g.clearRect(edges[1] * ratio, 0, c.width, c.height);
  };

  const draw = (w: Window): void => {
    const c = canvas.current;
    if (!c) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [pw, ph] = [Math.round(w.w * ratio), Math.round(w.h * ratio)];
    if (c.width !== pw || c.height !== ph) [c.width, c.height] = [pw, ph];
    const picture = ink.current?.picture ?? document.createElement('canvas');
    [picture.width, picture.height] = [pw, ph];
    const g = picture.getContext('2d')!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint(g, shown.scene, w, colours());
    frame(g, shown.scene, w, colours());
    ink.current = { picture, win: w };
    show(w);
  };

  // What went down since the last picture, by square: only then the week is seen to pass.
  const seen = useRef(-1);
  useLayoutEffect(() => {
    if (!win) return undefined;
    const n = news.peek();
    const now = view.peek();
    const grown = n.no !== seen.current && n.after === 'week' && now === v ? n.list.flatMap((x) => (x.t === 'team' && x.report.mound === m.id && x.report.from !== undefined && (x.report.to ?? 0) > x.report.from ? [x.report] : [])).filter((r) => shown.squares.includes(r.square!)) : [];
    seen.current = n.no;
    draw(win);
    if (grown.length === 0 || calm.matches) return undefined;
    let frameNo = 0;
    const since = performance.now();
    const step = (t: number): void => {
      const k = ease(Math.min(1, (t - since) / WEEK));
      show(win);
      if (k < 1) {
        const g = canvas.current!.getContext('2d')!;
        const ratio = canvas.current!.width / win.w;
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        for (const r of grown) {
          const s = shown.scene.section.stacks.find((x) => x.dug.at === shown.squares.indexOf(r.square!));
          if (!s) continue;
          const c = s.from + SQUARE / 2;
          // Where the whole square goes down, what the sounding has opened before stays open.
          const half = (s.dug.whole >= r.to! - 0.01 ? SQUARE : HOLE) / 2;
          const front = Y(win, s.z(c, r.from! + (r.to! - r.from!) * k));
          const foot = Math.max(...[c - half, c, c + half].map((u) => Y(win, s.z(u, r.to!)))) + 64;
          g.clearRect(X(win, c - half) - 3, front, 2 * half * win.sx + 6, foot - front);
          g.fillStyle = colours().ink;
          g.fillRect(X(win, c - half), front - 0.9, 2 * half * win.sx, 1.8);
        }
      }
      if (k < 1) frameNo = requestAnimationFrame(step);
    };
    frameNo = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameNo);
  }, [shown, dark, laid.current, m.built]);

  /** Move the window under the hand: the picture is stretched at once and drawn again when the hand rests. */
  const move = (to: Window): void => {
    moved.current = true;
    live.current = to;
    again((n) => n + 1);
    show(to);
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => draw(to), 130);
  };
  const lay = (to: Window, own = true): void => {
    clearTimeout(rest.current);
    moved.current = own;
    live.current = to;
    laid.current++;
    again((n) => n + 1);
  };
  const grip = useRef<{ x: number; y: number; win: Window; far: boolean; id: number } | undefined>(undefined);
  const zoom = (x: number, y: number, by: number, dx = 0, dy = 0): void => {
    const w = live.current;
    if (!w) return;
    grip.current = undefined;
    const k = Math.max(1.2 / w.sx, Math.min(260 / w.sy, by));
    const [u, z] = [w.u + (x - dx) / w.sx, w.z - (y - dy) / w.sy];
    move({ ...w, sx: w.sx * k, sy: w.sy * k, u: u - x / (w.sx * k), z: z + y / (w.sy * k) });
  };
  useHand(host, zoom);

  const hit = (x: number, y: number): { band?: Band; at: number } | undefined => {
    if (!win) return undefined;
    const [u, z] = [win.u + x / win.sx, win.z - y / win.sy];
    const at = Math.floor(u / SQUARE);
    if (at < 0 || at >= shown.squares.length) return undefined;
    const band = shown.scene.section.bands.find((b) => {
      if (b.at !== at || u < b.u[0]! || u > b.u.at(-1)!) return false;
      const k = Math.min(b.u.length - 1, Math.round(((u - b.u[0]!) / (b.u.at(-1)! - b.u[0]!)) * (b.u.length - 1)));
      return z <= b.upper[k]! && z >= b.lower[k]!;
    });
    return band ? { band, at } : { at };
  };

  const local = (e: PointerEvent): [number, number] => {
    const r = host.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const label = useMemo(() => {
    const names = new Map(v.layers.map((l) => [l.id, numeral(l)]));
    return (id: LayerId): string => names.get(id) ?? '';
  }, [v.layers]);
  const marks = useMemo(() => (win ? marksOf(shown.scene.section, label, { ...win, h: win.h - margins.bottom + 22 }, picked.value, letters()) : []), [shown, win, label, picked.value]);
  const lit = over.value ?? picked.value;
  /** What one wants to see from closer by: where the chosen square was dug last, or else the middle of the sheet. */
  const foot = (w: Window): [number, number] => {
    const s = shown.scene.section.stacks.find((x) => x.dug.at === focus);
    if (!s) return [w.w / 2, w.h / 2];
    const c = s.from + SQUARE / 2;
    const [x, y] = [X(w, c), Y(w, s.z(c, Math.max(s.dug.whole, s.dug.sounding)))];
    return [Math.max(80, Math.min(w.w - 80, x)), Math.max(80, Math.min(w.h - margins.bottom - 20, y))];
  };

  return (
    <div class={`section${shown.scene.section.stacks.length === 0 ? ' undug' : ''}`}>
      <div
        ref={host}
        class="sheet-of-section"
        role="application"
        tabIndex={0}
        aria-label={`${titleOf(m, line)} ${shown.contexts.length === 0 ? 'Nothing has been dug along it.' : `${new Set(shown.contexts.map((c) => c.layer)).size} layers. Up and down go from layer to layer, left and right from square to square.`}`}
        onPointerDown={(e: PointerEvent) => {
          if (e.button !== 0 || !win || (e.target as Element).closest('[data-own]')) return;
          const [x, y] = local(e);
          grip.current = { x, y, win, far: false, id: e.pointerId };
        }}
        onPointerMove={(e: PointerEvent) => {
          const [x, y] = local(e);
          const g = grip.current;
          if (g && e.buttons) {
            if (!g.far && Math.hypot(x - g.x, y - g.y) > 4) {
              g.far = true;
              host.current!.setPointerCapture(g.id);
            }
            if (g.far) move({ ...g.win, u: g.win.u - (x - g.x) / g.win.sx, z: g.win.z + (y - g.y) / g.win.sy });
            return;
          }
          const h = hit(x, y);
          if (over.peek() !== h?.band?.layer) over.value = h?.band?.layer;
        }}
        onPointerLeave={() => (over.value = undefined)}
        onPointerCancel={() => (grip.current = undefined)}
        onPointerUp={(e: PointerEvent) => {
          const g = grip.current;
          grip.current = undefined;
          if (!g || g.far) return;
          const h = hit(...local(e));
          if (!h) return;
          onsquare(shown.squares[h.at]!);
          picked.value = h.band?.layer === picked.peek() ? undefined : h.band?.layer;
        }}
        onKeyDown={(e: KeyboardEvent) => {
          if (!win) return;
          const at = focus ?? Math.floor((win.u + win.w / win.sx / 2) / SQUARE);
          const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (step) onsquare(shown.squares[Math.max(0, Math.min(shown.squares.length - 1, at + step))]!);
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const mine = shown.scene.section.stacks.find((s) => s.dug.at === at)?.dug.beds ?? [];
            const k = mine.findIndex((b) => b.layer === picked.peek());
            const to = mine[Math.max(0, Math.min(mine.length - 1, k + (e.key === 'ArrowUp' ? -1 : 1)))];
            if (to) picked.value = to.layer;
          } else if (e.key === '+' || e.key === '=') zoom(win.w / 2, win.h / 2, 1.3);
          else if (e.key === '-') zoom(win.w / 2, win.h / 2, 1 / 1.3);
          else return;
          e.preventDefault();
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {win && <Over v={v} m={m} line={line} shown={shown} win={win} marks={marks} margins={margins} lit={lit} focus={focus} edges={edges} />}
      </div>
      <Profile shown={shown} win={win} onsquare={(at) => onsquare(shown.squares[at]!)} onwindow={(u) => win && move({ ...win, u: u - win.w / win.sx / 2 })} />
      <div class="ways-of-looking">
        <button type="button" onClick={onturn}>
          {line.along === 'row' ? 'Look west' : 'Look north'}
        </button>
        <button type="button" onClick={() => win && lay(fitWhole(shown, size.w, size.h, margins))}>
          The whole mound
        </button>
        {shown.scene.section.stacks.length > 0 && (
          <button type="button" onClick={() => win && lay(fit(shown, size.w, size.h, margins, focus), false)}>
            The trench
          </button>
        )}
        <button type="button" onClick={() => win && zoom(...foot(win), 1.4)}>
          Closer
        </button>
      </div>
    </div>
  );
}

function fitWhole(s: Shown, w: number, h: number, margins: Margins): Window {
  const bare = { ...s, scene: { ...s.scene, section: { ...s.scene.section, stacks: [] } } };
  return fit(bare, w, h, margins);
}

/** Everything that is written and pointed at. */
function Over({ v, m, line, shown, win, marks, margins, lit, focus, edges }: { v: View; m: MoundView; line: Line; shown: Shown; win: Window; marks: Mark[]; margins: Margins; lit: LayerId | undefined; focus: number | undefined; edges: [number, number] }) {
  const { section } = shown.scene;
  const bands = lit === undefined ? [] : section.bands.filter((b) => b.layer === lit);
  const ends = line.along === 'row' ? ['W', 'E'] : ['S', 'N'];
  const times = win.sy / win.sx;
  // On a narrow sheet there is no room for the name of the mound, which stands at the head of the page.
  const title = win.w < SLIM ? titleOf(m, line).replace(/^Mound \d+\. /, '') : titleOf(m, line);
  const [low, high] = [win.h - 14, win.h - 32];
  const start = win.w < SLIM ? edges[0] : margins.left;
  // Beside it stands how many times too large the heights are, and on a narrow sheet that needs the room.
  const bar = [100, 50, 20, 10, 5, 2, 1].find((x) => x * win.sx <= Math.min(190, win.w * (win.w < SLIM ? 0.15 : 0.28))) ?? 1;
  return (
    <svg class="over-section" width={win.w} height={win.h} aria-hidden="true">
      <clipPath id="plate-of-section">
        <rect x={edges[0]} y={0} width={Math.max(0, edges[1] - edges[0])} height={win.h - margins.bottom + 34} />
      </clipPath>
      <Staff win={win} top={section.surface} low={Math.min(0, ...section.stacks.map((s) => s.z(s.from + SQUARE / 2, Math.max(s.dug.whole, s.dug.sounding))))} margins={margins} />
      <g clip-path="url(#plate-of-section)">
      {bands.length > 0 && (
        <g class="lit">
          {bands.map((b, i) => (
            <path key={i} d={bandPath(b, win)} />
          ))}
          {bands.slice(1).map((b, i) => {
            const a = bands[i]!;
            const [x0, x1] = [X(win, a.u.at(-1)!), X(win, b.u[0]!)];
            return x1 - x0 > 6 ? <path key={`t${i}`} class="tie" d={`M${x0} ${Y(win, (a.upper.at(-1)! + a.lower.at(-1)!) / 2)}L${x1} ${Y(win, (b.upper[0]! + b.lower[0]!) / 2)}`} /> : null;
          })}
        </g>
      )}
      {focus !== undefined && <Aim v={v} m={m} shown={shown} win={win} at={focus} />}
      {section.stacks.map((s) => {
        const [a, b] = [X(win, s.from), X(win, s.to)];
        if ((a + b) / 2 < edges[0] + 14 || (a + b) / 2 > edges[1] - 14) return null;
        const y = Math.min(...[s.from, s.from + 10, s.to].map((u) => Y(win, section.surface(u)))) - 17;
        return (
          <g key={s.dug.at} class="square-name">
            <path d={`M${a + 0.5} ${y + 4}v-4H${b - 0.5}v4`} />
            <text x={(a + b) / 2} y={y - 6} text-anchor="middle">
              {squareName(shown.squares[s.dug.at]!, m.w)}
            </text>
          </g>
        );
      })}
      {marks.map((k) => (
        <Numeral key={`${k.layer} ${k.side ?? ''} ${Math.round((k.to ?? k).x)}`} mark={k} on={k.layer === lit} />
      ))}
      {shown.pieces.map((p) => {
        const s = section.stacks.find((x) => x.dug.at === p.at);
        if (!s) return null;
        const [x, y] = [X(win, p.u), Y(win, s.z(p.u, p.depth))];
        if (x < edges[0] || x > edges[1] || y > win.h - margins.bottom + 30) return null;
        return (
          <path key={p.id} data-own class="found" d={`M${(x - 4.6).toFixed(1)} ${(y + 3.4).toFixed(1)}h9.2l-4.6 -8z`} onClick={() => (underLamp.value = p.id)}>
            <title>{pieceName(v.pieces[p.id]!)}</title>
          </path>
        );
      })}
      </g>
      <g class="plate-title">
        <text x={start} y={low} class="title-line">
          {title}
        </text>
        <Scale x={start} y={high - 12} metres={bar} px={bar * win.sx} />
        <text x={start + bar * win.sx + 48} y={high - 6.5} class="faint">
          {Math.abs(times - 1) < 0.06 ? 'Heights and lengths alike' : `Heights drawn ${times >= 9.5 ? Math.round(times) : Number(times.toFixed(1))} times too large`}
        </text>
        <text x={start - 2} y={26} text-anchor="middle" class="end">
          {ends[0]}
        </text>
        <text x={win.w < SLIM ? win.w - 26 : win.w - margins.right + 8} y={26} text-anchor="middle" class="end">
          {ends[1]}
        </text>
      </g>
    </svg>
  );
}

/** A numeral in a small ring where there is room, on a tag where it is long, or in the margin at the end of a line. */
function Numeral({ mark: k, on }: { mark: Mark; on: boolean }) {
  const tell = { onPointerEnter: () => (over.value = k.layer), onPointerLeave: () => (over.value = undefined), onClick: () => (picked.value = picked.peek() === k.layer ? undefined : k.layer) };
  if (k.side && k.to) {
    const dir = k.side === 'left' ? -1 : 1;
    const knee = k.x - dir * Math.min(9, Math.abs(k.x - k.to.x) * 0.45);
    return (
      <g data-own class={`numeral${on ? ' on' : ''}`} {...tell}>
        <path d={`M${k.to.x + dir * 1.5} ${k.to.y}L${knee} ${k.y}H${k.x - dir * 3}`} />
        <text x={k.x} y={k.y + 4.6} text-anchor={dir < 0 ? 'end' : 'start'}>
          {k.text}
        </text>
      </g>
    );
  }
  const size = letters();
  const long = widthOf(k.text, size);
  const wide = long + 8;
  return (
    <g data-own class={`numeral${on ? ' on' : ''}`} {...tell}>
      {long <= size * 1.24 ? <circle cx={k.x} cy={k.y} r={size * 0.8} /> : <path class="tag" d={`M${k.x - wide / 2 - 6} ${k.y}l6 ${-size * 0.7}h${wide}v${size * 1.4}h${-wide}z`} />}
      <text x={k.x} y={k.y + 4.7} text-anchor="middle">
        {k.text}
      </text>
    </g>
  );
}

/** Where the staff stands: its numbers are left of it and must not fall off the sheet. */
const STAFF = 40;

/** A levelling staff at the left: metres above the plain, black and white by turns. */
function Staff({ win, top, low, margins }: { win: Window; top: (u: number) => number; low: number; margins: Margins }) {
  let most = 0;
  for (let x = 0; x <= win.w; x += 12) most = Math.max(most, top(Math.max(0, win.u + x / win.sx)));
  const step = win.sy >= 9 ? 1 : win.sy >= 2 ? 5 : 10;
  const say = [1, 2, 5, 10, 20].find((s) => s >= step && s * win.sy >= 26) ?? 20;
  const x = STAFF;
  const from = Math.max(Math.ceil((win.z - (win.h - margins.bottom + 6) / win.sy) / step) * step, Math.floor((low + 0.05) / step) * step);
  const to = Math.min(Math.ceil(most / step) * step, Math.floor((win.z - 34 / win.sy) / step) * step);
  if (to <= from) return null;
  const marks = Array.from({ length: Math.round((to - from) / step) }, (_, i) => from + i * step);
  return (
    <g class="staff">
      <rect x={x} y={Y(win, to)} width={5} height={(to - from) * win.sy} class="white" />
      {marks.map((z) => (Math.round(z / step) % 2 === 0 ? <rect key={z} x={x} y={Y(win, z + step)} width={5} height={step * win.sy} class="black" /> : null))}
      {Array.from({ length: Math.floor(to / say) - Math.ceil(from / say) + 1 }, (_, i) => (Math.ceil(from / say) + i) * say).map((z) => (
        <g key={z}>
          <path d={`M${x - 4} ${Y(win, z)}H${x}`} />
          <text x={x - 7} y={Y(win, z) + 4} text-anchor="end">
            {z < 0 ? `−${-z}` : z}
            {z === Math.floor(to / say) * say ? ' m' : ''}
          </text>
        </g>
      ))}
    </g>
  );
}

function Scale({ x, y, metres, px }: { x: number; y: number; metres: number; px: number }) {
  return (
    <g class="bar">
      <rect x={x} y={y} width={px} height={5} class="white" />
      {[0, 2].map((i) => (
        <rect key={i} x={x + (i * px) / 4} y={y} width={px / 4} height={5} class="black" />
      ))}
      <text x={x + px + 5} y={y + 5.5}>
        {metres} m
      </text>
    </g>
  );
}

/** Where the next team would go down: its outline in dashes, and its foot, which can be pulled. */
function Aim({ v, m, shown, win, at }: { v: View; m: MoundView; shown: Shown; win: Window; at: number }) {
  const { section } = shown.scene;
  const stack = section.stacks.find((s) => s.dug.at === at);
  // Whoever is at work there has their order already.
  const team = v.teams.find((t) => t.state !== 'waiting' && t.mound === m.id && t.square === shown.squares[at]);
  const how = team?.how ?? howOn(v, m, plan.value);
  const to = team?.to ?? toOn(v, m, shown.squares[at]!, how, plan.value);
  const c = (at + 0.5) * SQUARE;
  const half = (how === 'square' ? SQUARE : HOLE) / 2;
  const reached = stack ? (how === 'square' ? stack.dug.whole : Math.max(stack.dug.whole, stack.dug.sounding)) : 0;
  const z = (u: number, d: number): number => (stack && d <= Math.max(stack.dug.whole, stack.dug.sounding) ? stack.z(u, d) : section.surface(c) - d);
  const drag = useRef(false);
  if (v.season !== 'summer' || how === 'walk' || (stack?.dug.ground && (how !== 'square' || stack.dug.whole >= stack.dug.sounding - 0.01))) return null;
  const surface = section.surface(c);
  let goal: number | undefined;
  if (to.t === 'metres') goal = to.metres;
  else if (to.t === 'layer') goal = stack?.dug.beds.find((b) => b.layer === to.layer)?.bottom;
  const foot = Math.min(win.h - 60, Y(win, goal === undefined ? Math.min(0, surface - reached - 1) : z(c, goal)));
  const [a, b] = [X(win, c - half), X(win, c + half)];
  const start = [c - half, c + half].map((u) => Y(win, z(u, reached)));
  // Its label stands beside it where there is room for it, else within.
  const label: { x: number; 'text-anchor': 'start' | 'middle' | 'end' } =
    b + 140 <= win.w ? { x: b + 7, 'text-anchor': 'start' } : a - 140 >= STAFF ? { x: a - 7, 'text-anchor': 'end' } : { x: (a + b) / 2, 'text-anchor': 'middle' };
  const reach = win.w < SLIM || matchMedia('(pointer: coarse)').matches ? 21 : 9;
  const pull = (e: PointerEvent): void => {
    const box = (e.currentTarget as SVGElement).ownerSVGElement!.getBoundingClientRect();
    const d = surface - (win.z - (e.clientY - box.top) / win.sy);
    const metres = Math.max(Math.ceil((reached + 0.25) * 2) / 2, Math.round(d * 2) / 2);
    plan.value = { ...plan.peek(), to: { t: 'metres', metres } };
  };
  return (
    <g class="aim">
      <path d={`M${a} ${start[0]}V${foot}H${b}V${start[1]}`} />
      {!team && (
        <g
          data-own
          class="foot"
          onPointerDown={(e: PointerEvent) => {
            drag.current = true;
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            pull(e);
          }}
          onPointerMove={(e: PointerEvent) => drag.current && pull(e)}
          onPointerUp={() => (drag.current = false)}
        >
          <rect x={a} y={foot - reach} width={b - a} height={2 * reach + 4} class="grab" />
          <path d={`M${(a + b) / 2 - 11} ${foot}h22M${(a + b) / 2 - 4} ${foot + 5}l4 4.5l4 -4.5`} class="handle" />
          <text {...label} y={foot - 5} class="how-deep">
            {goal === undefined ? 'to untouched ground' : `${goal.toFixed(1)} m`}
          </text>
        </g>
      )}
    </g>
  );
}

/** The whole profile of the line, small, with the digging in black and the window marked: the key to the drawing above it. */
function Profile({ shown, win, onsquare, onwindow }: { shown: Shown; win: Window | undefined; onsquare: (at: number) => void; onwindow: (u: number) => void }) {
  const { section } = shown.scene;
  const [W, H] = [1000, 34];
  const [a, b] = extent(section.relief);
  const [from, to] = [Math.max(0, a - 30), Math.min(section.n * SQUARE, b + 30)];
  const most = Math.max(1, ...section.relief);
  const x = (u: number): number => ((u - from) / (to - from)) * W;
  const y = (z: number): number => H - 3 - (z / most) * (H - 8);
  let d = `M0 ${y(0)}`;
  for (let u = from; u <= to; u += (to - from) / 200) d += `L${x(u).toFixed(1)} ${y(section.surface(u)).toFixed(1)}`;
  const at = (e: PointerEvent): number => {
    const r = (e.currentTarget as Element).getBoundingClientRect();
    return from + ((e.clientX - r.left) / r.width) * (to - from);
  };
  return (
    <svg
      class="profile"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      onPointerDown={(e: PointerEvent) => {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        onwindow(at(e));
      }}
      onPointerMove={(e: PointerEvent) => e.buttons === 1 && onwindow(at(e))}
      onDblClick={(e: MouseEvent) => onsquare(Math.floor(at(e as PointerEvent) / SQUARE))}
    >
      <path class="hill" d={`${d}L${W} ${y(0)}Z`} />
      {section.stacks.map((s) => {
        const c = s.from + SQUARE / 2;
        const top = section.surface(c);
        const w = Math.max(3, x(s.to) - x(s.from));
        return (
          <g key={s.dug.at} class="dug">
            {s.dug.whole > 0 && <rect x={x(c) - w / 2} y={y(top)} width={w} height={y(top - s.dug.whole) - y(top)} />}
            <rect x={x(c) - w / 4} y={y(top)} width={w / 2} height={Math.max(1, y(top - Math.max(s.dug.whole, s.dug.sounding)) - y(top))} />
          </g>
        );
      })}
      {win && <path class="window" d={`M${x(win.u)} 1V${H - 1}M${x(win.u + win.w / win.sx)} 1V${H - 1}M${x(win.u)} 1H${x(win.u + win.w / win.sx)}`} />}
    </svg>
  );
}

