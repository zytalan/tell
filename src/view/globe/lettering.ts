/**
 * What is lettered on the globe: towns with their marks, names, trade routes, and what the reader has chosen. Drawn on a
 * page of its own above the print. No two names overlap; the greater one stays, and one comes closer to see the lesser.
 */
import type { Eye, Rgb } from './painter.ts';

export interface Town {
  id: number;
  at: readonly [number, number, number];
  people: number;
  /** Capital of a state. */
  seat: boolean;
  name?: string;
}

/** A name that belongs to a stretch of country. */
export interface Region {
  key: string;
  kind: 'people' | 'state' | 'landmark' | 'other';
  id: number;
  text: string;
  at: readonly [number, number, number];
  /** Kilometres across. A name wider than its country waits until one comes closer. */
  km: number;
  colour?: Rgb;
  /** Water and mountains are lettered lighter than people. */
  quiet?: boolean;
  /** Added to the rank by size. */
  rank?: number;
}

export interface Way {
  path: Float32Array;
  volume: number;
}

export interface Sheetful {
  towns: readonly Town[];
  regions: readonly Region[];
  ways: readonly Way[];
  chosen?: { kind: string; id: number };
  hovered?: { kind: string; id: number };
  /** Where something happened that has no mark of its own. */
  spots: readonly (readonly [number, number, number])[];
  /** Ways on which something went from one place to another, as points along them. */
  journeys: readonly Float32Array[];
  /** The part of the page that nothing else covers: no name runs out of it. */
  frame: Patch;
  /** Patches of the page inside it that are covered. */
  covered: readonly Patch[];
}

export interface Patch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Tones {
  ink: Rgb;
  soft: Rgb;
  land: Rgb;
  accent: Rgb;
  water: Rgb;
}

export interface Hit {
  kind: 'town' | 'people' | 'state' | 'landmark' | 'other';
  id: number;
}

interface Box extends Patch {
  hit?: Hit;
}

const FACE = '"National Park", "Sounds", sans-serif';
const css = (c: Rgb, a = 1): string => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;

/** How far a name may move from the middle of its country to find room, nearest first. */
const ASIDE: readonly (readonly [number, number])[] = [0, -13, 13, -26, 26, -40, 40]
  .flatMap((dy) => [0, 16, -16, 34, -34, 54, -54].map((dx) => [dx, dy] as const))
  .sort((a, b) => Math.hypot(a[0], a[1] * 1.2) - Math.hypot(b[0], b[1] * 1.2));

/** Radius of the mark of a town in pixels. */
const markOf = (people: number): number => (people < 900 ? 1.5 : people < 2500 ? 2 : people < 7000 ? 2.6 : people < 16000 ? 3.2 : 3.9);

export class Lettering {
  private readonly c: CanvasRenderingContext2D;
  private readonly widths = new Map<string, number>();
  /** How far each name has come in: names appear and go within a sixth of a second. */
  private readonly alpha = new Map<string, number>();
  private boxes: Box[] = [];
  private marks: { x: number; y: number; r: number; hit: Hit }[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }

  private wide(text: string, font: string): number {
    const key = font + text;
    let w = this.widths.get(key);
    if (w === undefined) {
      this.c.font = font;
      w = this.c.measureText(text).width;
      if (this.widths.size > 6000) this.widths.clear();
      this.widths.set(key, w);
    }
    return w;
  }

  /** Measure again: the face has arrived. */
  forget(): void {
    this.widths.clear();
  }

  /** `eye` in pixels of the page, not of the screen. Returns true while names are still coming or going. */
  draw(s: Sheetful, eye: Eye, w: number, h: number, ratio: number, tones: Tones, dt: number): boolean {
    const { c } = this;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.lineJoin = 'round';
    c.textBaseline = 'middle';
    const { turn: m, scale, x: cx, y: cy } = eye;
    /** Pixels, and how far the point is from the rim. */
    const project = (p: ArrayLike<number>, k = 0): [number, number, number] => {
      const X = p[k]!;
      const Y = p[k + 1]!;
      const Z = p[k + 2]!;
      return [cx + (m[0]! * X + m[1]! * Y + m[2]! * Z) * scale, cy - (m[3]! * X + m[4]! * Y + m[5]! * Z) * scale, m[6]! * X + m[7]! * Y + m[8]! * Z];
    };
    const zoom = scale / 380;
    const { frame } = s;
    const boxes: Box[] = [...s.covered];
    this.marks = [];

    // -- Trade --------------------------------------------------------------------------------------------------------
    c.lineCap = 'round';
    for (const way of s.ways) {
      c.beginPath();
      let down = false;
      for (let k = 0; k < way.path.length; k += 3) {
        const [x, y, z] = project(way.path, k);
        if (z <= 0.02) down = false;
        else if (down) c.lineTo(x, y);
        else {
          c.moveTo(x, y);
          down = true;
        }
      }
      c.strokeStyle = css(tones.land, 0.8);
      c.lineWidth = 3 + 2.4 * way.volume;
      c.stroke();
      c.strokeStyle = css(tones.ink, 0.85);
      c.lineWidth = 0.7 + 2.2 * way.volume;
      c.stroke();
    }

    // -- Marks of towns -----------------------------------------------------------------------------------------------
    const least = zoom >= 5 ? 0 : 5200 / zoom ** 2.1;
    const seen: { t: Town; x: number; y: number; r: number; z: number }[] = [];
    for (const t of s.towns) {
      const is = (x: Sheetful['chosen']): boolean => x?.kind === 'town' && x.id === t.id;
      const chosen = is(s.chosen) || is(s.hovered);
      if (!chosen && !t.seat && t.people < least * 0.35) continue;
      const [x, y, z] = project(t.at);
      if (z < 0.06 || x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
      seen.push({ t, x, y, z, r: markOf(t.people) * Math.min(1.5, Math.max(0.85, zoom ** 0.22)) });
    }
    seen.sort((a, b) => a.t.people - b.t.people);
    for (const { t, x, y, r } of seen) {
      const chosen = s.chosen?.kind === 'town' && s.chosen.id === t.id;
      const pen = chosen ? tones.accent : tones.ink;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fillStyle = css(t.seat ? pen : tones.land);
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = css(pen);
      c.stroke();
      if (t.seat) {
        // The seat of a state: a full mark with a ring around it.
        c.beginPath();
        c.arc(x, y, r + 2.1, 0, 7);
        c.lineWidth = 0.8;
        c.stroke();
      }
      if (chosen) {
        c.beginPath();
        c.arc(x, y, r + 6, 0, 7);
        c.lineWidth = 1.2;
        c.strokeStyle = css(tones.accent);
        c.stroke();
      }
      const around = r + (t.seat ? 2.5 : 0.8);
      boxes.push({ x0: x - around, y0: y - around, x1: x + around, y1: y + around });
      this.marks.push({ x, y, r: around, hit: { kind: 'town', id: t.id } });
    }

    // -- Journeys: a thin line in colour with a point at its end --------------------------------------------------------
    for (const path of s.journeys) {
      const line: [number, number][] = [];
      let whole = true;
      for (let k = 0; k < path.length; k += 3) {
        const [x, y, z] = project(path, k);
        if (z > 0.02) line.push([x, y]);
        else if (k >= path.length - 3) whole = false;
      }
      if (line.length < 2) continue;
      for (const [width, colour] of [[4, css(tones.land, 0.8)], [1.3, css(tones.accent)]] as const) {
        c.beginPath();
        line.forEach(([x, y], k) => (k > 0 ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.lineWidth = width;
        c.strokeStyle = colour;
        c.stroke();
      }
      if (!whole) continue;
      const [x, y] = line[line.length - 1]!;
      const [u, v] = line[Math.max(0, line.length - 4)]!;
      const a = Math.atan2(y - v, x - u);
      c.beginPath();
      c.moveTo(x, y);
      for (const d of [2.75, -2.75]) c.lineTo(x + Math.cos(a + d) * 8, y + Math.sin(a + d) * 8);
      c.fillStyle = css(tones.accent);
      c.fill();
    }

    // A ring with four strokes, as surveyors mark a point; smaller ones when there are many.
    const ring = s.spots.length > 3 ? 5 : 8;
    for (const spot of s.spots) {
      const [x, y, z] = project(spot);
      if (z < 0.02) continue;
      c.beginPath();
      c.arc(x, y, ring, 0, 7);
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        c.moveTo(x + dx * ring, y + dy * ring);
        c.lineTo(x + dx * ring * 1.6, y + dy * ring * 1.6);
      }
      c.lineWidth = 3.4;
      c.strokeStyle = css(tones.land, 0.8);
      c.stroke();
      c.lineWidth = 1.3;
      c.strokeStyle = css(tones.accent);
      c.stroke();
      boxes.push({ x0: x - ring, y0: y - ring, x1: x + ring, y1: y + ring });
    }

    // -- Names, the most important first ------------------------------------------------------------------------------
    interface Wish {
      key: string;
      text: string;
      font: string;
      size: number;
      rank: number;
      places: [number, number][];
      width: number;
      colour: string;
      strong: boolean;
      line?: boolean;
      hit: Hit;
    }
    const wishes: Wish[] = [];
    const named = (x: Sheetful['chosen'], kind: string, id: number): boolean => x?.kind === kind && x.id === id;
    for (const r of s.regions) {
      const chosen = named(s.chosen, r.kind, r.id);
      const [x, y, z] = project(r.at);
      if (z < 0.22 || x < 0 || y < 0 || x > w || y > h) continue;
      const size = r.quiet ? 11 : 13;
      const font = `${r.quiet ? 300 : 400} ${size}px ${FACE}`;
      const width = this.wide(r.text, font);
      const room = (r.km / 2900) * scale * (0.35 + 0.65 * z);
      if (!chosen && !named(s.hovered, r.kind, r.id) && room < width * (r.quiet ? 1.05 : r.kind === 'state' ? 0.55 : 0.72)) continue;
      const pen = chosen ? tones.accent : r.quiet ? tones.water : (r.colour ?? tones.ink);
      wishes.push({
        key: r.key, text: r.text, font, size, width, colour: css(pen), strong: chosen,
        rank: (chosen ? 1e6 : 0) + room + (r.rank ?? 0) + (this.alpha.has(r.key) ? 14 : 0),
        places: ASIDE.filter(([dx, dy], i) => i < 5 || (Math.abs(dx) < room * 0.4 && Math.abs(dy) < room * 0.4)).map(([dx, dy]) => [x - width / 2 + dx, y + dy]),
        hit: { kind: r.kind, id: r.id },
      });
    }
    for (const { t, x, y, r } of seen) {
      if (!t.name) continue;
      const chosen = named(s.chosen, 'town', t.id);
      const near = named(s.hovered, 'town', t.id);
      if (!chosen && !near && t.people < (t.seat ? least * 0.4 : least)) continue;
      const size = t.seat || t.people > 9000 ? 12 : 11;
      const font = `${t.seat ? 500 : 400} ${size}px ${FACE}`;
      const width = this.wide(t.name, font);
      const gap = r + (chosen ? 10 : t.seat ? 6 : 4);
      wishes.push({
        key: `town ${t.id}`, text: t.name, font, size, width, colour: css(chosen ? tones.accent : tones.ink), strong: chosen,
        rank: (chosen ? 1e6 : near ? 1e5 : 0) + 24 + Math.sqrt(t.people) * 0.55 + (t.seat ? 30 : 0) + (this.alpha.has(`town ${t.id}`) ? 14 : 0),
        places: [[x + gap, y], [x - gap - width, y], [x - width / 2, y - gap - 5], [x - width / 2, y + gap + 6]],
        line: t.seat,
        hit: { kind: 'town', id: t.id },
      });
    }
    wishes.sort((a, b) => b.rank - a.rank || (a.key < b.key ? -1 : 1));
    const free = (b: Box): boolean => boxes.every((o) => b.x1 < o.x0 || b.x0 > o.x1 || b.y1 < o.y0 || b.y0 > o.y1);
    const placed = new Map<string, { wish: Wish; x: number; y: number }>();
    const names: Box[] = [];
    for (const wish of wishes) {
      for (const [x, y] of wish.places) {
        const b: Box = { x0: x - 3, y0: y - wish.size * 0.6 - 1, x1: x + wish.width + 3, y1: y + wish.size * 0.6 + 1 };
        if (b.x0 < frame.x0 + 4 || b.x1 > frame.x1 - 4 || b.y0 < frame.y0 + 4 || b.y1 > frame.y1 - 4) continue;
        if (!free(b) && (!wish.strong || s.covered.some((o) => !(b.x1 < o.x0 || b.x0 > o.x1 || b.y1 < o.y0 || b.y0 > o.y1)))) continue;
        boxes.push(b);
        names.push({ ...b, hit: wish.hit });
        placed.set(wish.key, { wish, x, y });
        break;
      }
    }
    this.boxes = names;

    let moving = false;
    const step = dt / 160;
    for (const key of [...this.alpha.keys()]) if (!placed.has(key)) this.alpha.delete(key);
    for (const [key, { wish, x, y }] of placed) {
      const a = Math.min(1, (this.alpha.get(key) ?? 0) + step);
      this.alpha.set(key, a);
      if (a < 1) moving = true;
      c.globalAlpha = a;
      c.font = wish.font;
      c.strokeStyle = css(tones.land, 0.82);
      c.lineWidth = 3.4;
      c.strokeText(wish.text, x, y);
      c.fillStyle = wish.colour;
      c.fillText(wish.text, x, y);
      if (wish.line) {
        // The names of capitals are underlined, as they were in every atlas.
        c.fillRect(x, y + wish.size * 0.58, wish.width, 0.8);
      }
    }
    c.globalAlpha = 1;
    return moving;
  }

  /** What is lettered or marked at a point of the page. */
  under(x: number, y: number, reach: number): Hit | undefined {
    let best: Hit | undefined;
    let least = reach;
    for (const m of this.marks) {
      const d = Math.hypot(m.x - x, m.y - y) - m.r;
      if (d < least) {
        least = d;
        best = m.hit;
      }
    }
    if (best) return best;
    return this.boxes.find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)?.hit;
  }
}
