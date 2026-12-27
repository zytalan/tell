/**
 * The concession: the globe brought close, bare land, and on it the mounds as small hachured hills, each with its true outline and
 * its height in rings. The marks are SVG over the picture and follow it; where a browser cannot draw the globe they stand on paper,
 * east and north of the house as they were measured.
 */
import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MoundId } from '../../../desk/types.ts';
import type { MoundView, View } from '../../../game/types.ts';
import { GlobeView } from '../../../view/globe/view.ts';
import { hillSign } from '../../../view/section/hill.ts';
import { accentOf } from '../../accent.ts';
import { night } from '../../settings.ts';
import { LETTERS, letters } from '../lettering.ts';
import { beginning, places, wish } from '../play.ts';
import { weeks } from '../teams.tsx';
import { nameOf } from '../words.tsx';

/** The mound under the pointer, on the map or in the list. */
export const pointed = signal<MoundId | undefined>(undefined);

/** Pixels to a square of twenty metres: hills are drawn some seventy times too large for the map, but in proportion to each other. */
const SIGN = 1.4;
const HOUSE = -1;
/** A map as broad as a telephone has no room for twelve names. */
const NARROW = 620;
/** So far from its edge a finger still means a hill. */
const REACH = 18;
/** From one flag to the next. */
const FLAG = 20;

interface Mark {
  id: number;
  name: string;
  no: number;
  sign: ReturnType<typeof hillSign>;
  /** Half the breadth of the lettering, and of the number alone. */
  wide: number;
  narrow: number;
}
/** Beside, over and under a hill, then the four corners: as on any good map, in this order. */
const SIDES = ['right', 'left', 'below', 'above', 'upper right', 'lower right', 'upper left', 'lower left'] as const;
type Side = (typeof SIDES)[number];

/** Where the lettering stands beside a hill, from the middle of the hill to the beginning, middle or end of the line. */
function beside(k: Mark, side: Side, short = false): { x: number; y: number; anchor: 'start' | 'middle' | 'end'; box: [number, number, number, number] } {
  const s = k.sign;
  const w = k.wide * 2;
  if (short) {
    // A number alone keeps away from the names of others: "1 the house" would be somebody else.
    const at = beside({ ...k, wide: k.narrow }, side);
    return { ...at, box: [at.box[0] - 9, at.box[1], at.box[2] + 9, at.box[3]] };
  }
  switch (side) {
    case 'right':
      return { x: s.right + 6, y: 4.5, anchor: 'start', box: [s.right + 4, -8, s.right + 8 + w, 8] };
    case 'left':
      return { x: -s.left - 6, y: 4.5, anchor: 'end', box: [-s.left - 8 - w, -8, -s.left - 4, 8] };
    case 'below':
      return { x: 0, y: s.down + 15, anchor: 'middle', box: [-w / 2 - 2, s.down + 3, w / 2 + 2, s.down + 19] };
    case 'above':
      return { x: 0, y: -s.up - 7, anchor: 'middle', box: [-w / 2 - 2, -s.up - 19, w / 2 + 2, -s.up - 3] };
    default: {
      const y = side.startsWith('upper') ? -s.up * 0.75 - 3 : s.down * 0.75 + 12;
      const x = side.endsWith('right') ? s.right * 0.75 + 4 : -s.left * 0.75 - 4;
      return { x, y, anchor: x > 0 ? 'start' : 'end', box: [x > 0 ? x - 2 : x - w - 2, y - 12, x > 0 ? x + w + 2 : x + 2, y + 4] };
    }
  }
}

type Box = readonly [number, number, number, number];

/** How much of one box lies on another, in square pixels. */
const lies = (a: Box, b: Box): number => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/**
 * On which side of its hill every name stands. Each takes the side that costs least: not on another name, not on another hill (nor on
 * what stands there: boxes after those of the hills are in everybody's way), not out of the picture, and, with nothing else against it, where it stood before. A name that is in the way of another moves once
 * more, so that a hill between others does not go without room only because it had its turn last.
 *
 * After the eight sides for the name come the same eight for the number alone, which costs `short`: on a narrow map a number that
 * can be looked up in the list says more than half a name.
 */
export function lettered(names: readonly { boxes: readonly Box[]; last: number }[], hills: readonly Box[], from: number, to: number, short = 0): number[] {
  const out = names.map((n) => (n.last >= 0 ? n.last : 0));
  const placed = names.map(() => false);
  for (let sweep = 0; sweep < 5; sweep++) {
    let moved = false;
    names.forEach((n, i) => {
      let least = Infinity, best = out[i]!;
      n.boxes.forEach((b, side) => {
        let cost = (side % SIDES.length) * 0.6 + (side < SIDES.length ? 0 : short) + (side === n.last ? -4 : 0) + 6 * (Math.max(0, from - b[0]) + Math.max(0, b[2] - to));
        names.forEach((m, j) => j !== i && (sweep > 0 || placed[j]) && (cost += 1.2 * lies(b, m.boxes[out[j]!]!)));
        hills.forEach((h, j) => j !== i && (cost += 0.5 * lies(b, h)));
        if (cost < least) [least, best] = [cost, side];
      });
      if (best !== out[i]) moved = true;
      out[i] = best;
      placed[i] = true;
    });
    if (sweep > 0 && !moved) break;
  }
  return out;
}

export function CountryMap({ v, chosen, inset, pick }: { v: View; chosen: MoundView | undefined; inset: { left: number; right: number; top: number; bottom: number }; pick: (m: MoundView | undefined) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const globe = useRef<GlobeView | undefined>(undefined);
  const [flat, setFlat] = useState(false);
  const dark = night();

  const marks = useMemo<Mark[]>(
    () => [
      { id: HOUSE, no: 0, name: 'the house', wide: 27, narrow: 27, sign: { d: '', left: 7, right: 7, up: 9, down: 6 } },
      ...v.mounds.map((m) => ({ id: m.id, no: m.no, name: nameOf(m), wide: (`${m.no} ${nameOf(m)}`.length * 7 * letters()) / LETTERS / 2, narrow: (`${m.no}`.length * 3.6 * letters()) / LETTERS, sign: hillSign(m, SIGN) })),
    ],
    [v.mounds.length, v.seed],
  );
  const sides = useRef(new Map<number, number>());
  /** Where every hill is drawn at the moment. */
  const drawn = useRef<{ id: number; x: number; y: number; sign: Mark['sign'] }[]>([]);
  const now = useRef({ v, chosen, inset });
  now.current = { v, chosen, inset };

  /** Bring every mark to its place in the picture. Runs with every picture of the globe, so it writes into the page by itself. */
  const place = useRef<() => void>(() => undefined);
  place.current = () => {
    const el = svg.current;
    const at = places.peek();
    if (!el || !at) return;
    const { clientWidth: w, clientHeight: h } = el;
    const view = globe.current;
    const { left, right, top, bottom } = now.current.inset;
    const scale = Math.min(w - left - right, h - top - bottom) / (2.24 * now.current.v.country.reach);
    const where = (id: number): { x: number; y: number; z: number } => {
      if (view) return view.project(id === HOUSE ? at.home : at.mounds[id]!);
      const m = id === HOUSE ? { x: 0, y: 0 } : now.current.v.mounds[id]!;
      return { x: left + (w - left - right) / 2 + m.x * scale, y: top + (h - top - bottom) / 2 - m.y * scale, z: 1 };
    };
    const spots = marks.map((k) => ({ k, ...where(k.id), tx: 0, ty: 0 }));
    for (const s of spots) [s.tx, s.ty] = [s.x, s.y];
    // Two towns on one bank: their hills are drawn beside each other.
    for (let turn = 0; turn < 12; turn++)
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const [a, b] = [spots[i]!, spots[j]!];
          const least = (a.k.sign.left + a.k.sign.right + b.k.sign.left + b.k.sign.right) / 4 + 9;
          let [dx, dy] = [b.x - a.x, b.y - a.y];
          const d = Math.hypot(dx, dy);
          if (d >= least) continue;
          if (d < 0.5) [dx, dy] = [0.8, 0.6];
          const push = (least - d) / 2 / Math.max(0.5, Math.hypot(dx, dy));
          if (a.k.id !== HOUSE) [a.x, a.y] = [a.x - dx * push, a.y - dy * push];
          [b.x, b.y] = [b.x + dx * push * (a.k.id === HOUSE ? 2 : 1), b.y + dy * push * (a.k.id === HOUSE ? 2 : 1)];
        }
    const inSight = (s: (typeof spots)[number]): boolean => s.z > 0.1 && s.x > -40 && s.y > -40 && s.x < w + 40 && s.y < h + 40;
    const shown = spots.filter(inSight);
    drawn.current = shown.map((s) => ({ id: s.k.id, x: s.x, y: s.y, sign: s.k.sign }));
    const side = lettered(
      shown.map((s) => ({ last: sides.current.get(s.k.id) ?? -1, boxes: [false, true].slice(0, s.k.no > 0 ? 2 : 1).flatMap((short) => SIDES.map((x): Box => (([a, b, c, d]) => [a + s.x, b + s.y, c + s.x, d + s.y] as const)(beside(s.k, x, short).box))) })),
      [
        ...shown.map((s): Box => [s.x - s.k.sign.left - 1, s.y - s.k.sign.up - 1, s.x + s.k.sign.right + 1, s.y + s.k.sign.down + 1]),
        ...shown.flatMap((s): Box[] => {
          const flags = s.k.id === HOUSE ? 0 : now.current.v.teams.filter((t) => t.mound === s.k.id).length;
          return flags === 0 ? [] : [[s.x - ((flags - 1) / 2) * FLAG - 1, s.y - s.k.sign.up - 22, s.x + ((flags - 1) / 2) * FLAG + 18, s.y - s.k.sign.up]];
        }),
      ],
      Math.max(4, left - 20),
      Math.min(w - 4, w - right + 20),
      w < NARROW ? 45 : 400,
    );
    shown.forEach((s, i) => sides.current.set(s.k.id, side[i]!));
    spots.forEach((s) => {
      const g = el.querySelector<SVGGElement>(`[data-mark="${s.k.id}"]`);
      if (!g) return;
      const seen = inSight(s);
      g.style.display = seen ? '' : 'none';
      el.querySelector<SVGElement>(`[data-name="${s.k.id}"]`)!.style.display = g.style.display;
      if (!seen) return;
      g.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
      const way = sides.current.get(s.k.id)!;
      const text = el.querySelector(`[data-name="${s.k.id}"]`)!;
      // What one points at has its whole name.
      const short = way >= SIDES.length && !text.classList.contains('on');
      const b = beside(s.k, SIDES[way % SIDES.length]!, short);
      text.classList.toggle('short', short);
      text.setAttribute('x', (s.x + b.x).toFixed(1));
      text.setAttribute('y', (s.y + b.y).toFixed(1));
      text.setAttribute('text-anchor', b.anchor);
      // A line back to where it truly lies, if it had to make room.
      g.querySelector('.tie')?.setAttribute('d', Math.hypot(s.tx - s.x, s.ty - s.y) > 14 ? `M0 0L${(s.tx - s.x).toFixed(1)} ${(s.ty - s.y).toFixed(1)}` : '');
    });
    const byId = new Map(spots.map((s) => [s.k.id, s]));
    el.querySelectorAll<SVGGElement>('[data-road]').forEach((g) => {
      const [a, b] = g.dataset['road']!.split(' ').map((x) => byId.get(Number(x))) as [(typeof spots)[number], (typeof spots)[number]];
      g.querySelector('path')!.setAttribute('d', `M${a.x} ${a.y}L${b.x} ${b.y}`);
      const text = g.querySelector('text')!;
      text.setAttribute('x', String((a.x + b.x) / 2));
      text.setAttribute('y', String((a.y + b.y) / 2 - 6));
    });
    const line = el.querySelector('.bar');
    if (line) {
      const km = [500, 200, 100, 50].find((x) => pixels(view, at, scale) * x < 130) ?? 50;
      const long = pixels(view, at, scale) * km;
      line.setAttribute('transform', `translate(${left} ${h - bottom + 4})`);
      line.querySelector('.white')!.setAttribute('width', long.toFixed(1));
      line.querySelector('.black')!.setAttribute('width', (long / 2).toFixed(1));
      const text = line.querySelector('text')!;
      text.setAttribute('x', (long + 6).toFixed(1));
      text.textContent = `${km} km`;
    }
  };

  useEffect(() => {
    let here = true;
    const view = new GlobeView(host.current!);
    globe.current = view;
    view.setLayer('nothing');
    view.onview = () => place.current();
    view.onpick = () => finger.current || pick(undefined);
    void wish('ground', {}).then((g) => {
      if (!here) return;
      try {
        view.setGround(g);
        const at = places.peek()!;
        view.setInset(now.current.inset, false);
        view.look(at.home, 2.24 * now.current.v.country.reach, false);
      } catch {
        // No WebGL2: the marks stand on paper.
        view.dispose();
        globe.current = undefined;
        setFlat(true);
      }
    });
    const watch = new ResizeObserver(() => place.current());
    watch.observe(host.current!);
    return () => {
      here = false;
      watch.disconnect();
      view.dispose();
      globe.current = undefined;
    };
  }, []);
  useEffect(() => globe.current?.setNight(dark, accentOf(beginning.peek()?.count?.pigment).rgb), [dark, flat]);
  useEffect(() => {
    globe.current?.setInset(inset, true);
    place.current();
  }, [inset.left, inset.right, inset.top, inset.bottom, flat]);
  useEffect(() => place.current());

  /**
   * A finger that comes down on a hill may be about to move the map, and on a phone hills are nearly everywhere: the globe under them
   * gets it, wherever it lies. If it only touches, `nearest` finds out what it meant.
   */
  const finger = useRef(false);
  const handOver = (e: PointerEvent): void => {
    finger.current = e.pointerType === 'touch';
    if (!finger.current || !(e.target as Element).closest('.on-map')) return;
    const land = [...host.current!.querySelectorAll('canvas')].find((c) => c.style.touchAction === 'none');
    const { pointerId, pointerType, isPrimary, clientX, clientY, button, buttons } = e;
    land?.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, isPrimary, clientX, clientY, button, buttons, cancelable: true }));
  };

  /** A finger is broader than most hills and covers two of them: the one that lies nearest under it is meant. */
  const nearest = (e: MouseEvent): void => {
    if ((e as PointerEvent).pointerType !== 'touch') return;
    e.stopPropagation();
    const named = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest('.on-map [data-name]'))?.closest('[data-name]');
    if (named) return pick(v.mounds[Number(named.getAttribute('data-name'))]);
    const box = svg.current!.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const [first] = drawn.current
      .filter((s) => s.id !== HOUSE)
      .map((s) => ({ id: s.id, far: Math.hypot(Math.max(0, x - s.x - s.sign.right, s.x - s.sign.left - x), Math.max(0, y - s.y - s.sign.down, s.y - s.sign.up - y)), off: Math.hypot(x - s.x, y - s.y) / (s.sign.left + s.sign.right) }))
      .filter((s) => s.far < REACH)
      .sort((a, b) => a.far - b.far || a.off - b.off);
    pick(first && v.mounds[first.id]);
  };

  const lit = pointed.value;
  // Roads that somebody would have to go to the chosen mound.
  const roads = chosen && v.season === 'summer' && v.week > 0 ? [...new Set(v.teams.filter((t) => t.state === 'waiting' && t.mound !== undefined && t.mound >= 0 && t.mound !== chosen.id).map((t) => t.mound!))] : [];
  return (
    <div class={`map${flat ? ' flat' : ''}`} onPointerDownCapture={handOver} onClickCapture={nearest}>
      <div ref={host} class="land" tabIndex={0} aria-label="Map of the concession. The mounds are in the list beside it." />
      <svg ref={svg} class="on-map">
        {roads.map((from) => (
          <g key={from} class="road" data-road={`${from} ${chosen!.id}`}>
            <path />
            <text text-anchor="middle">{weeks(v.country.roads[from]![chosen!.id]!)}</text>
          </g>
        ))}
        {marks.map((k) => {
          const m = k.id === HOUSE ? undefined : v.mounds[k.id]!;
          const teams = m ? v.teams.filter((t) => t.mound === m.id) : [];
          return (
            <g
              key={k.id}
              data-mark={k.id}
              class={`mark${m && (lit === m.id || chosen?.id === m.id) ? ' on' : ''}${m && m.pits.length > 0 ? ' dug' : ''}`}
              onPointerEnter={() => m && (pointed.value = m.id)}
              onPointerLeave={() => (pointed.value = undefined)}
              onClick={() => m && pick(m)}
            >
              <path class="tie" />
              {m ? <rect class="reach" x={-k.sign.left - 5} y={-k.sign.up - 5} width={k.sign.left + k.sign.right + 10} height={k.sign.up + k.sign.down + 10} /> : <path class="roof" d="M-6 6V-2L0 -8L6 -2V6ZM-1.6 6V1.4H1.6V6" />}
              {m && <path class="strokes" d={k.sign.d} />}
              {teams.map((t, i) => (
                <g key={t.team} class={`flag${t.state === 'on the way' ? ' coming' : t.state === 'waiting' ? ' idle' : ''}`} transform={`translate(${(i - (teams.length - 1) / 2) * FLAG} ${-k.sign.up + 3})`}>
                  <path d="M0 0V-24" />
                  <path class="cloth" d="M0 -24h16.5v13.4h-16.5z" />
                  <text x="8.2" y="-12.8" text-anchor="middle">
                    {t.team + 1}
                  </text>
                </g>
              ))}
            </g>
          );
        })}
        {/* Names lie over all the hills, not only over their own. */}
        {marks.map((k) => {
          const m = k.id === HOUSE ? undefined : v.mounds[k.id]!;
          return (
            <text key={`n${k.id}`} data-name={k.id} class={`name${m ? '' : ' of-house'}${m && (lit === m.id || chosen?.id === m.id) ? ' on' : ''}`} onPointerEnter={() => m && (pointed.value = m.id)} onPointerLeave={() => (pointed.value = undefined)} onClick={() => m && pick(m)}>
              {m && <tspan class="no">{k.no}</tspan>}
              {m ? <tspan class="called"> {k.name}</tspan> : k.name}
            </text>
          );
        })}
        <g class="bar" aria-hidden="true">
          <rect class="white" height="5" />
          <rect class="black" height="5" />
          <text y="6" />
        </g>
      </svg>
    </div>
  );
}

/** Pixels to a kilometre near the house. */
function pixels(view: GlobeView | undefined, at: { home: [number, number, number]; radiusKm: number }, flat: number): number {
  if (!view) return flat;
  const [x, y, z] = at.home;
  // A point a hundred kilometres north of the house.
  const a = 100 / at.radiusKm;
  const n = Math.hypot(x, y) || 1e-9;
  const north: [number, number, number] = [(-x * z) / n, (-y * z) / n, n];
  const there: [number, number, number] = [x * Math.cos(a) + north[0] * Math.sin(a), y * Math.cos(a) + north[1] * Math.sin(a), z * Math.cos(a) + north[2] * Math.sin(a)];
  const [p, q] = [view.project(at.home), view.project(there)];
  return Math.hypot(p.x - q.x, p.y - q.y) / 100;
}
