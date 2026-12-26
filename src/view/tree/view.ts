/**
 * The river of languages under the hand: moved by dragging, brought closer with the wheel or two fingers, asked by pointing
 * and pressing. The streams are drawn on a canvas, what is lettered stands above it as text. It draws only when something
 * has changed.
 */
import type { SaidModel, TreeModel } from '../../worker/queries/tree.ts';
import { layOut, type Laid } from './layout.ts';
import { atEdge, endings, familiesOf, spread, type Family } from './margin.ts';
import { LETTER, lineAt, patchOf, placeNames, touches, type Lettered, type Named, type Patch } from './names.ts';
import { css, half, HAIR, RiverPainter, washOf, X, Y, yearAt, type Eye, type Inks, type Rgb } from './painter.ts';
import { lie, streamsOf, type Stream } from './stream.ts';

export type { Rgb };

/** Where the hand is: a language and a year of its life. */
export interface Hand {
  id: number;
  year: number;
  /** On the page, in pixels: the middle of the stream in that year. */
  x: number;
  y: number;
}

/** What is kept free around the river. `spare` is a margin on the right for names, for as long as the whole river is in sight. */
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
  spare: number;
}

export interface Dress {
  paper: Rgb;
  ink: Rgb;
  soft: Rgb;
  accent: Rgb;
  night: boolean;
  /** By language. */
  pigments: readonly Rgb[];
}

/** What is in sight, for the ruler under it and for the key. */
export interface Sight {
  /** Years at the left and at the right edge of the frame, and where these edges are on the page. */
  from: number;
  to: number;
  left: number;
  right: number;
  /** Pixels for a million speakers. */
  million: number;
  zoom: number;
}

interface Pose {
  zoom: number;
  /** Year and unit in the middle of the frame. */
  year: number;
  unit: number;
}

/** Units from the top to the bottom, and how near one can come. */
const BREADTH = 760;
const NEAREST = 18;
const FACE = '"National Park", "Sounds", sans-serif';
const WORD = '"Sounds", "Gentium Book Plus", serif';
/** Pixels in which the river fades at the edges of its frame where it goes on beyond them. */
const DIM = 20;
const SVG = 'http://www.w3.org/2000/svg';

/** Puts words into the margin. */
type Write = (x: number, y: number, words: string, name?: string, end?: boolean) => SVGTextElement;

const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class RiverView {
  onpick: ((hand: Hand | undefined) => void) | undefined;
  onhand: ((hand: Hand | undefined) => void) | undefined;
  onsight: ((s: Sight) => void) | undefined;

  private readonly host: HTMLElement;
  private readonly print = document.createElement('canvas');
  private readonly glass = document.createElement('canvas');
  private readonly letters = document.createElementNS(SVG, 'svg');
  private readonly margin = document.createElementNS(SVG, 'g');
  private readonly names = document.createElementNS(SVG, 'g');
  private readonly words = document.createElementNS(SVG, 'g');
  private readonly watcher: ResizeObserver;
  private readonly listeners = new AbortController();
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  private m: TreeModel | undefined;
  private laid: Laid | undefined;
  private streams: Stream[] = [];
  private painter: RiverPainter | undefined;
  /** Languages by all the years of all who ever spoke them. */
  private ranked: Named[] = [];
  private families: Family[] = [];
  private daughters: number[][] = [];
  private said: SaidModel | undefined;

  private w = 1;
  private h = 1;
  private ratio = 1;
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0, spare: 0 };
  private shift: { from: Inset; to: Inset; since: number } | undefined;
  private pose: Pose = { zoom: 1, year: 0, unit: BREADTH / 2 };
  private flight: { from: Pose; to: Pose; since: number } | undefined;
  private dress: Dress | undefined;
  private year = 0;
  private chosen = -1;
  private hand: { id: number; year: number } | undefined;

  private frame = 0;
  private stale = { print: true, glass: true, names: true };
  private settle = 0;
  private readonly widths = new Map<string, number>();
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private grip: { year: number; unit: number; x: number; y: number; far: number } | undefined;
  private pinch: { span: number; zoom: number } | undefined;

  constructor(host: HTMLElement) {
    this.host = host;
    for (const c of [this.print, this.glass]) {
      Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      host.append(c);
    }
    this.letters.classList.add('letters');
    this.letters.setAttribute('aria-hidden', 'true');
    this.letters.append(this.margin, this.names, this.words);
    this.margin.classList.add('margin');
    this.names.classList.add('names');
    this.words.classList.add('words');
    host.append(this.letters);
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(host);
    this.measure();
    this.listen();
    void document.fonts.ready.then(() => {
      this.widths.clear();
      this.touch({ names: true });
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.settle);
    this.listeners.abort();
    this.watcher.disconnect();
    this.host.replaceChildren();
  }

  // -- What it shows --------------------------------------------------------------------------------------------------

  setModel(m: TreeModel): void {
    this.m = m;
    this.laid = layOut(m, BREADTH, HAIR);
    this.streams = streamsOf(m, this.laid);
    this.painter = new RiverPainter(m, this.streams);
    this.families = familiesOf(m);
    this.daughters = m.lects.map(() => []);
    for (const l of m.lects) if (l.parent >= 0) this.daughters[l.parent]!.push(l.id);
    const mass = m.lects.map((l) => l.heads.reduce((a, b) => a + b, 0) + (l.id === m.last ? 1e12 : 0));
    this.ranked = m.lects.map((l) => ({ stream: this.streams[l.id]!, text: l.name })).sort((a, b) => mass[b.stream.id]! - mass[a.stream.id]! || a.stream.id - b.stream.id);
    this.pose = this.whole_;
    this.touch({ print: true, names: true, glass: true });
  }

  setSaid(said: SaidModel | undefined): void {
    this.said = said;
    this.touch({ glass: true });
  }

  setDress(dress: Dress): void {
    this.dress = dress;
    this.touch({ print: true, names: true, glass: true });
  }

  /** The year of the ruler. If it has run out of the picture the picture follows. */
  setYear(year: number): void {
    this.year = year;
    const e = this.eye();
    const { x0, x1 } = this.frameOf(this.around(this.pose.zoom));
    const x = X(e, year);
    if (this.pose.zoom > 1.001 && !this.grip && (x < x0 + 4 || x > x1 - 4)) this.pose = this.held({ ...this.pose, year });
    this.touch({ print: this.pose.zoom > 1.001, glass: true, names: this.pose.zoom > 1.001 });
  }

  setChosen(id: number): void {
    this.chosen = id;
    this.touch({ glass: true });
  }

  setInset(to: Inset, gently: boolean): void {
    const now = this.insetNow(performance.now());
    if (gently && !this.calm.matches && this.m) this.shift = { from: now, to, since: performance.now() };
    else this.shift = undefined;
    this.inset = to;
    this.touch({ print: true, glass: true, names: true });
  }

  private insetNow(t: number): Inset {
    const s = this.shift;
    if (!s) return this.inset;
    const k = ease(clamp((t - s.since) / 260, 0, 1));
    if (k >= 1) this.shift = undefined;
    const go = (key: keyof Inset): number => s.from[key] + (s.to[key] - s.from[key]) * k;
    return { left: go('left'), right: go('right'), top: go('top'), bottom: go('bottom'), spare: go('spare') };
  }

  // -- The eye --------------------------------------------------------------------------------------------------------

  private get whole_(): Pose {
    const { dawn, present } = this.m ?? { dawn: -1500, present: 8000 };
    return { zoom: 1, year: (dawn + present) / 2, unit: BREADTH / 2 };
  }

  /** What is kept free at some nearness: close up the river takes the margin on the right for itself. */
  private around(zoom: number, inset = this.insetNow(performance.now())): Inset {
    const spare = inset.spare * (1 - ease(clamp((zoom - 1) / 0.6, 0, 1)));
    return { ...inset, right: inset.right + spare, spare };
  }

  private frameOf({ left, right, top, bottom }: Inset): Patch {
    return { x0: left, y0: top - 12, x1: Math.max(left + 80, this.w - right), y1: Math.max(top + 80, this.h - bottom) + 12 };
  }

  private eye({ zoom, year, unit }: Pose = this.pose, inset = this.around(zoom)): Eye {
    const { x0, y0, x1, y1 } = this.frameOf(inset);
    const { dawn, present } = this.m ?? { dawn: -1500, present: 8000 };
    const kx = (zoom * (x1 - x0)) / (present - dawn);
    const ky = (zoom * (y1 - y0 - 24)) / BREADTH;
    return { kx, ky, ox: (x0 + x1) / 2 - year * kx, oy: (y0 + y1) / 2 - unit * ky, w: this.w, h: this.h, zoom };
  }

  /** The river never leaves the frame. */
  private held(p: Pose): Pose {
    const { dawn, present } = this.m!;
    const zoom = clamp(p.zoom, 1, NEAREST);
    const [half_, tall] = [(present - dawn) / 2 / zoom, BREADTH / 2 / zoom];
    return { zoom, year: clamp(p.year, dawn + half_, present - half_), unit: clamp(p.unit, tall, BREADTH - tall) };
  }

  /** So that a year and a unit come to lie under a point of the page. */
  private bring(year: number, unit: number, x: number, y: number, nearer = this.pose.zoom): void {
    const zoom = clamp(nearer, 1, NEAREST);
    const e = this.eye({ zoom, year, unit });
    this.pose = this.held({ zoom, year: year + (X(e, year) - x) / e.kx, unit: unit + (Y(e, unit) - y) / e.ky });
  }

  private fly(to: Pose): void {
    const goal = this.held(to);
    if (this.calm.matches) this.pose = goal;
    else this.flight = { from: { ...this.pose }, to: goal, since: performance.now() };
    this.moved();
  }

  whole(): void {
    this.fly(this.whole_);
  }

  nearer(factor: number): void {
    const from = this.flight?.to ?? this.pose;
    const at = this.hand && lie(this.streams[this.hand.id]!, this.hand.year);
    // One comes closer to where the hand is, if it is anywhere.
    const zoom = clamp(from.zoom * factor, 1, NEAREST);
    if (!at) return this.fly({ ...from, zoom });
    const k = from.zoom / zoom;
    this.fly({ zoom, year: this.hand!.year + (from.year - this.hand!.year) * k, unit: at.y + (from.unit - at.y) * k });
  }

  /** A language comes into the frame, if it is not in sight. */
  look(id: number, year: number): void {
    const s = this.streams[id];
    if (!s) return;
    const inset = this.around(this.pose.zoom, this.inset);
    const e = this.eye(this.pose, inset);
    const { x0, y0, x1, y1 } = this.frameOf(inset);
    const when = clamp(year, s.x[0]!, s.x.at(-1)!);
    const [x, y] = [X(e, when), Y(e, lie(s, when).y)];
    if (x > x0 && x < x1 && y > y0 && y < y1) return;
    this.fly({ ...this.pose, year: when, unit: lie(s, when).y });
  }

  // -- Hands ----------------------------------------------------------------------------------------------------------

  /** The language under a point, or the nearest within reach. */
  private under(x: number, y: number, reach: number): { id: number; year: number } | undefined {
    const e = this.eye();
    const f = this.frameOf(this.around(this.pose.zoom));
    if (x < f.x0 - 6 || x > f.x1 + 6 || y < f.y0 || y > f.y1) return undefined;
    const year = yearAt(e, x);
    let best: { id: number; year: number } | undefined;
    let least = reach;
    for (const s of this.streams) {
      if (year < s.x[0]! - 3 / e.kx || year > s.x.at(-1)! + 3 / e.kx) continue;
      const at = lie(s, year);
      const far = Math.max(0, Math.abs(Y(e, at.y) - y) - half(e, at.w));
      if (far < least) {
        least = far;
        best = { id: s.id, year: clamp(year, s.x[0]!, s.x.at(-1)!) };
      }
    }
    return best;
  }

  private place(hand = this.hand): Hand | undefined {
    if (!hand) return undefined;
    const e = this.eye();
    return { ...hand, x: X(e, hand.year), y: Y(e, lie(this.streams[hand.id]!, hand.year).y) };
  }

  private point(to: { id: number; year: number } | undefined): void {
    if (to?.id === this.hand?.id && to?.year === this.hand?.year) return;
    this.hand = to;
    this.touch({ glass: true });
    this.onhand?.(this.place());
  }

  /** For the keys: along the stream, or over to the next one. */
  private step(key: string, fine: boolean): boolean {
    const m = this.m;
    if (!m || !this.laid) return false;
    if (!this.hand) {
      const here = this.chosen >= 0 ? this.chosen : m.last;
      const l = m.lects[here]!;
      this.point({ id: here, year: clamp(this.year, l.born, l.died) });
      this.look(here, this.year);
      return true;
    }
    const { id, year } = this.hand;
    const l = m.lects[id]!;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const by = (fine ? 1 : 25) * (key === 'ArrowLeft' ? -1 : 1);
      // At its beginning one comes to the mother, at its end to the language in which its people went on.
      if (year + by < l.born && l.parent >= 0) this.point({ id: l.parent, year: year + by });
      else if (year + by > l.died) {
        const next = m.lects.find((x) => x.instead === id);
        if (next) this.point({ id: next.id, year: Math.max(next.born, year + by) });
      } else this.point({ id, year: clamp(year + by, l.born, l.died) });
    } else {
      const way = key === 'ArrowUp' ? -1 : 1;
      const { order } = this.laid;
      for (let i = order.indexOf(id) + way; i >= 0 && i < order.length; i += way) {
        const o = m.lects[order[i]!]!;
        if (o.born <= year && o.died >= year) {
          this.point({ id: o.id, year });
          break;
        }
      }
    }
    this.look(this.hand.id, this.hand.year);
    return true;
  }

  private listen(): void {
    const { signal } = this.listeners;
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void, passive = true): void => this.glass.addEventListener(type, f, { signal, passive });
    const at = (e: MouseEvent): { x: number; y: number } => {
      const r = this.glass.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const there = (x: number, y: number): { year: number; unit: number } => {
      const e = this.eye();
      return { year: yearAt(e, x), unit: (y - e.oy) / e.ky };
    };
    const reach = (e: PointerEvent): number => (e.pointerType === 'mouse' ? 9 : 18);
    on('pointerdown', (e) => {
      if (e.button !== 0 || !this.m) return;
      const p = at(e);
      this.glass.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, p);
      this.flight = undefined;
      if (this.fingers.size === 1) this.grip = { ...there(p.x, p.y), ...p, far: 0 };
      else {
        const [a, b] = [...this.fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        this.grip = { ...there((a.x + b.x) / 2, (a.y + b.y) / 2), ...p, far: 99 };
        this.pinch = { span: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), zoom: this.pose.zoom };
      }
    });
    on('pointermove', (e) => {
      const p = at(e);
      if (!this.fingers.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && this.m) this.point(this.under(p.x, p.y, reach(e)));
        return;
      }
      this.fingers.set(e.pointerId, p);
      if (!this.grip) return;
      if (this.fingers.size >= 2 && this.pinch) {
        const [a, b] = [...this.fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        this.bring(this.grip.year, this.grip.unit, (a.x + b.x) / 2, (a.y + b.y) / 2, (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.span);
      } else {
        this.grip.far = Math.max(this.grip.far, Math.hypot(p.x - this.grip.x, p.y - this.grip.y));
        if (this.grip.far < 4) return;
        this.glass.style.cursor = 'grabbing';
        this.bring(this.grip.year, this.grip.unit, p.x, p.y);
      }
      this.moved();
    });
    const up = (e: PointerEvent): void => {
      if (!this.fingers.delete(e.pointerId)) return;
      const p = at(e);
      if (e.type === 'pointerup' && this.fingers.size === 0 && this.grip && this.grip.far < 4) {
        const hit = this.under(p.x, p.y, reach(e));
        // A finger cannot point without pressing: the first touch shows what is there, the second one opens it.
        const known = this.hand?.id === hit?.id;
        this.point(hit);
        if (e.pointerType === 'mouse' || known) this.onpick?.(this.place());
      }
      this.pinch = undefined;
      this.glass.style.cursor = '';
      const [rest] = this.fingers.values();
      this.grip = rest && { ...there(rest.x, rest.y), ...rest, far: 99 };
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('pointerleave', (e) => e.pointerType === 'mouse' && this.fingers.size === 0 && this.point(undefined));
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.m) return;
        const p = at(e);
        const w = there(p.x, p.y);
        this.flight = undefined;
        const unit = e.deltaMode === 1 ? 18 : 1;
        // Sideways it moves along the years, as every scroll does.
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.bring(w.year, w.unit, p.x - e.deltaX * unit, p.y);
        else this.bring(w.year, w.unit, p.x, p.y, this.pose.zoom * Math.exp(-e.deltaY * unit * 0.0016));
        this.moved();
      },
      false,
    );
    this.host.addEventListener(
      'keydown',
      (e) => {
        if (/^Arrow/.test(e.key)) this.step(e.key, e.shiftKey);
        else if (e.key === '+' || e.key === '=') this.nearer(1.6);
        else if (e.key === '-') this.nearer(1 / 1.6);
        else if (e.key === '0') this.whole();
        else if (e.key === 'Enter' && this.hand) this.onpick?.(this.place());
        else if (e.key === 'Escape' && this.hand) this.point(undefined);
        else return;
        e.preventDefault();
      },
      { signal },
    );
    this.host.addEventListener('blur', () => this.point(undefined), { signal });
  }

  /** The picture moves: names come after it when it stands still. */
  private moved(): void {
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => this.touch({ names: true, glass: true }), 140);
    this.touch({ print: true, glass: true });
  }

  // -- Drawing --------------------------------------------------------------------------------------------------------

  private measure(): void {
    this.w = Math.max(1, this.host.clientWidth);
    this.h = Math.max(1, this.host.clientHeight);
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [this.print, this.glass]) {
      c.width = Math.round(this.w * this.ratio);
      c.height = Math.round(this.h * this.ratio);
    }
    this.letters.setAttribute('viewBox', `0 0 ${this.w} ${this.h}`);
    this.touch({ print: true, glass: true, names: true });
  }

  private touch(what: Partial<typeof this.stale>): void {
    this.stale.print ||= what.print ?? false;
    this.stale.glass ||= what.glass ?? false;
    this.stale.names ||= what.names ?? false;
    if (!this.frame) this.frame = requestAnimationFrame((t) => this.draw(t));
  }

  private get inks(): Inks {
    return this.dress!;
  }

  private draw(t: number): void {
    this.frame = 0;
    if (!this.m || !this.dress || !this.painter) return;
    if (this.flight) {
      const { from, to, since } = this.flight;
      const k = ease(clamp((t - since) / 320, 0, 1));
      const zoom = from.zoom * Math.pow(to.zoom / from.zoom, k);
      this.pose = { zoom, year: from.year + (to.year - from.year) * k, unit: from.unit + (to.unit - from.unit) * k };
      if (k >= 1) this.flight = undefined;
      this.stale.print = this.stale.glass = true;
    }
    const inset = this.around(this.pose.zoom, this.insetNow(t));
    const moving = this.flight !== undefined || this.shift !== undefined;
    if (moving) this.stale.print = this.stale.glass = this.stale.names = true;
    const e = this.eye(this.pose, inset);
    const frame = this.frameOf(inset);
    this.edge = this.w - inset.right + inset.spare;
    if (this.stale.print) {
      this.stale.print = false;
      const c = this.open(this.print, frame);
      this.painter.draw(c, e, this.inks);
      this.close(c, frame);
      this.onsight?.({ from: yearAt(e, frame.x0), to: yearAt(e, frame.x1), left: frame.x0, right: frame.x1, million: this.laid!.scale * e.ky, zoom: this.pose.zoom });
      if (!this.stale.names) this.carry(e);
    }
    if (this.stale.names && !moving) {
      this.stale.names = false;
      this.letter(e, frame);
    }
    if (this.stale.glass) {
      this.stale.glass = false;
      this.reflect(e, frame);
    }
    if (moving) this.touch({ print: true, glass: true, names: true });
  }

  /** A clean sheet, of which only what lies in the frame can be drawn on. */
  private open(canvas: HTMLCanvasElement, frame: Patch): CanvasRenderingContext2D {
    const c = canvas.getContext('2d')!;
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.save();
    c.beginPath();
    c.rect(frame.x0 - 3, frame.y0, frame.x1 - frame.x0 + 6, frame.y1 - frame.y0);
    c.clip();
    return c;
  }

  /** Where the river goes on beyond the frame it is not cut off but fades. */
  private close(c: CanvasRenderingContext2D, frame: Patch): void {
    const { zoom, year, unit } = this.pose;
    const { dawn, present } = this.m!;
    const [half_, tall] = [(present - dawn) / 2 / zoom, BREADTH / 2 / zoom];
    const rub = (x0: number, y0: number, x1: number, y1: number): void => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgb(0 0 0)');
      g.addColorStop(1, 'rgb(0 0 0 / 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
    };
    c.globalCompositeOperation = 'destination-out';
    if (year - half_ > dawn + 1) rub(frame.x0, 0, frame.x0 + DIM, 0);
    if (year + half_ < present - 1) rub(frame.x1, 0, frame.x1 - DIM, 0);
    if (unit - tall > 0.5) rub(0, frame.y0, 0, frame.y0 + DIM);
    if (unit + tall < BREADTH - 0.5) rub(0, frame.y1, 0, frame.y1 - DIM);
    c.restore();
  }

  private wide = (text: string, size: number, face = FACE): number => {
    const key = `${size}${face[1]}${text}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      const c = this.glass.getContext('2d')!;
      c.save();
      c.font = `${face === WORD ? 'italic ' : ''}400 ${size}px ${face}`;
      w = c.measureText(text).width;
      c.restore();
      this.widths.set(key, w);
    }
    return w;
  };

  // -- Lettering ------------------------------------------------------------------------------------------------------

  /** The eye for which the names were placed: while the picture moves they move along with it. */
  private placed: { eye: Eye; names: Lettered[] } | undefined;

  private letter(e: Eye, frame: Patch): void {
    const taken: Patch[] = [];
    const edges: SVGElement[] = [];
    const roots = this.border(e, frame, taken, edges);
    this.margin.replaceChildren(...edges);
    const names = placeNames(this.ranked.filter((n) => !roots.has(n.stream.id)), e, frame, taken, this.wide);
    this.placed = { eye: e, names };
    this.names.replaceChildren(...names.map((n) => this.set(n, n.inside ? washOf(this.inks, Number(n.key.slice(1))) : this.inks.paper)));
  }

  /** Families at the left edge, and where they ended; and who is left. Returns the languages that need no name any more. */
  private border(e: Eye, frame: Patch, taken: Patch[], out: SVGElement[]): Set<number> {
    const m = this.m!;
    const named = new Set<number>();
    const text: Write = (x, y, words, name = '', end = false) => {
      const t = document.createElementNS(SVG, 'text');
      t.setAttribute('x', x.toFixed(1));
      t.setAttribute('y', y.toFixed(1));
      if (end) t.setAttribute('text-anchor', 'end');
      if (name) t.setAttribute('class', name);
      t.setAttribute('style', `stroke:${css(this.inks.paper)}`);
      t.textContent = words;
      out.push(t);
      return t;
    };
    const line = (d: string): void => {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      out.push(p);
    };
    const whole = this.pose.zoom < 1.001;
    // A narrow page has no margin.
    if (frame.x0 >= 120) {
      const edge = atEdge(m, this.streams, this.families, e, frame, this.h - this.floor);
      const x = frame.x0 - 14;
      if (whole && edge.length > 0) text(x, edge[0]!.y - 17, 'Languages of each family', 'soft', true);
      for (const { family, from, to, y } of edge) {
        const t = text(x, y + LETTER * 0.34, family.name, '', true);
        const more = document.createElementNS(SVG, 'tspan');
        more.setAttribute('class', 'soft');
        more.textContent = `, ${family.size}`;
        t.append(more);
        const [a, b, mid] = [from, to, (from + to) / 2];
        line(`M${x + 3} ${y.toFixed(1)}L${frame.x0 - 5} ${mid.toFixed(1)}` + (b - a > 5 ? `M${frame.x0 - 3} ${a.toFixed(1)}h-2V${b.toFixed(1)}h2` : 'h3'));
        if (whole) named.add(family.root);
      }
    }
    const done = whole ? this.last(e, frame, text, line) : [];
    if (done.length === 0) this.alone(e, frame, taken, text, line);
    const rest = this.families.filter((f) => !done.includes(f));
    for (const end of endings(m, this.laid!, this.streams, rest, e, frame, this.edge, taken, this.wide)) out.push(this.set(end, this.inks.paper, 'soft'));
    return named;
  }

  /**
   * In the margin on the right the last year of the families, and the one language that is left with the one person who speaks
   * it. A family that died out long before has room for its name where it ended.
   */
  private last(e: Eye, frame: Patch, text: Write, line: (d: string) => void): Family[] {
    const m = this.m!;
    const near = this.families.filter((f) => X(e, m.lects[f.longest]!.died) > frame.x1 - 90);
    const rows = near.flatMap((f) => {
      const s = this.streams[f.longest]!;
      const { died } = m.lects[f.longest]!;
      const at = { x: X(e, died), y: Y(e, lie(s, died).y) };
      if (f.longest !== m.last) return [{ ...at, words: `${f.name} until ${died}`, look: 'soft' }];
      return [{ ...at, words: m.lects[m.last]!.name, look: 'one' }, { x: NaN, y: at.y + 0.1, words: 'one speaker', look: 'one soft' }];
    });
    if (rows.some((r) => frame.x1 + 16 + this.wide(r.words, LETTER) > this.edge)) return [];
    rows.sort((a, b) => a.y - b.y);
    const x = frame.x1 + 16;
    spread(rows.map((r) => r.y), 15, frame.y0 + 8, frame.y1 - 8).forEach((y, i) => {
      const r = rows[i]!;
      text(x, y + LETTER * 0.34, r.words, r.look);
      if (Number.isFinite(r.x)) line(`M${(r.x + 5).toFixed(1)} ${r.y.toFixed(1)}L${frame.x1 + 5} ${r.y.toFixed(1)}L${x - 4} ${y.toFixed(1)}`);
    });
    return near;
  }

  /** Close up, or without a margin: the one who is left at the very end of the line. */
  private alone(e: Eye, frame: Patch, taken: Patch[], text: Write, line: (d: string) => void): void {
    const m = this.m!;
    const { name } = m.lects[m.last]!;
    const [x, y] = [X(e, m.present), Y(e, lie(this.streams[m.last]!, m.present).y)];
    if (x > frame.x1 + 4 || y < frame.y0 || y > frame.y1) return;
    const width = Math.max(this.wide(name, LETTER), this.wide('one speaker', LETTER));
    if (x + 10 + width <= this.edge) {
      text(x + 10, y + 1, name, 'one');
      text(x + 10, y + 15, 'one speaker', 'one soft');
      taken.push({ x0: x + 6, x1: x + 12 + width, y0: y - 10, y1: y + 19 });
      return;
    }
    // On a narrow page over the whole river, where nothing else is; close up above its own line.
    const words = `${name}, one speaker`;
    const at = this.pose.zoom < 1.001 ? frame.y0 + 6 : y - 7;
    text(x, at, words, 'one', true);
    if (at < y - 7) line(`M${x - 0.5} ${at + 5}V${y - 5}`);
    taken.push({ x0: x - this.wide(words, LETTER) - 2, x1: x + 4, y0: at - 11, y1: at + 4 });
  }

  /** Where the paper ends on the right: at the edge of the page or at a sheet. */
  private edge = 0;
  /** Pixels at the lower end of the left margin in which the key stands. */
  private readonly floor = 124;

  private carry(e: Eye): void {
    // What stands in the margins belongs to a place in the picture that is not there any more.
    this.margin.replaceChildren();
    if (!this.placed) return;
    const { eye, names } = this.placed;
    names.forEach((n, i) => {
      const [x, y] = n.line[0]!;
      const [nx, ny] = [X(e, yearAt(eye, x)), Y(e, (y - eye.oy) / eye.ky)];
      (this.names.children[i] as SVGElement | undefined)?.setAttribute('transform', `translate(${(nx - x).toFixed(1)} ${(ny - y).toFixed(1)})`);
    });
  }

  /** A word on its line: straight where the line is, else along the bend. */
  private set(n: Lettered, halo: Rgb, name = ''): SVGGElement {
    const g = document.createElementNS(SVG, 'g');
    if (name) g.setAttribute('class', name);
    const text = document.createElementNS(SVG, 'text');
    text.setAttribute('style', `font-size:${n.size}px;stroke:${css(halo)}${n.inside ? ';stroke-width:7px' : ''}`);
    const [[x0, y0], [x1, y1]] = [n.line[0]!, n.line.at(-1)!];
    const bend = Math.max(...n.line.map(([x, y]) => Math.abs(y - (y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0)))));
    // Small letters on a bend stand unevenly: a little of it is left to the eye.
    if (bend < n.size * 0.17) {
      const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      text.setAttribute('x', x0.toFixed(1));
      text.setAttribute('y', (Math.abs(angle) < 0.5 ? (y0 + y1) / 2 : y0).toFixed(1));
      if (Math.abs(angle) >= 0.5) text.setAttribute('transform', `rotate(${angle.toFixed(2)} ${x0.toFixed(1)} ${y0.toFixed(1)})`);
      text.textContent = n.text;
      g.append(text);
    } else {
      const path = document.createElementNS(SVG, 'path');
      const id = `river-${name}-${n.key}`;
      path.setAttribute('id', id);
      path.setAttribute('fill', 'none');
      path.setAttribute('d', n.line.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + `l30 ${((y1 - n.line.at(-2)![1]) * 30 / Math.max(1, x1 - n.line.at(-2)![0])).toFixed(1)}`);
      const on = document.createElementNS(SVG, 'textPath');
      on.setAttribute('href', `#${id}`);
      on.textContent = n.text;
      text.append(on);
      g.append(path, text);
    }
    return g;
  }

  // -- What the hand shows --------------------------------------------------------------------------------------------

  /** The languages from which it came and all that came out of it. */
  private kin(id: number): Set<number> {
    const out = new Set<number>();
    for (let x = id; x >= 0; x = this.m!.lects[x]!.parent) out.add(x);
    const walk = (x: number): void => {
      out.add(x);
      this.daughters[x]!.forEach(walk);
    };
    walk(id);
    return out;
  }

  private reflect(e: Eye, frame: Patch): void {
    const c = this.open(this.glass, frame);
    const { inks } = this;
    const id = this.hand?.id ?? this.chosen;
    this.host.classList.toggle('asked', id >= 0);
    if (id >= 0) {
      c.fillStyle = css(inks.paper, 0.7);
      c.fillRect(0, 0, this.w, this.h);
      this.painter!.currents(c, e, inks, id);
      this.painter!.crossings(c, e, inks, id);
      this.painter!.draw(c, e, inks, this.kin(id));
    }
    this.close(c, frame);
    const line = (year: number, colour: string, wide: number): void => {
      const x = X(e, year);
      if (x < frame.x0 - 1 || x > frame.x1 + 1) return;
      c.strokeStyle = colour;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(x, frame.y0);
      c.lineTo(x, this.h);
      c.stroke();
    };
    line(this.year, css(inks.accent, 0.8), 1);
    if (this.hand) line(this.hand.year, css(inks.ink, 0.5), 0.7);
    const taken: Patch[] = [];
    this.words.replaceChildren(...(id >= 0 ? this.spoken(id, e, frame, taken) : []), ...(this.hand ? this.abreast(this.hand, e, frame, taken) : []));
  }

  /** One word along the whole line from which a language came: written again wherever it had become another. */
  private spoken(id: number, e: Eye, frame: Patch, taken: Patch[]): SVGGElement[] {
    if (!this.said) return [];
    const { lects } = this.m!;
    const line: number[] = [];
    for (let x = id; x >= 0; x = lects[x]!.parent) line.unshift(x);
    const size = 17;
    const out: SVGGElement[] = [];
    line.forEach((lect, i) => {
      const s = this.streams[lect]!;
      const until = line[i + 1] === undefined ? lects[lect]!.died : lects[line[i + 1]!]!.born;
      for (const [year, form] of this.said!.forms[lect]!) {
        if (year > until) break;
        const x = Math.max(X(e, year), frame.x0) + 2;
        const width = this.wide(form, size, WORD);
        if (x + width > frame.x1) continue;
        const at = lineAt(s, e, x, width, (h) => -h - 5);
        const p = patchOf(at, size);
        if (taken.some((t) => touches(p, t, 5))) continue;
        taken.push(p);
        out.push(this.set({ key: `${lect}-${year}`, text: form, line: at, size, inside: false }, this.inks.paper, 'word'));
      }
    });
    return out;
  }

  /** The same word in the other languages of that year, each at its stream, as far as there is room: the nearest relatives first. */
  private abreast(hand: { id: number; year: number }, e: Eye, frame: Patch, taken: Patch[]): SVGGElement[] {
    if (!this.said) return [];
    const { lects } = this.m!;
    const size = 13;
    const [x, year] = [X(e, hand.year) + 7, hand.year];
    // The year in which each of its ancestors was left by the line that leads to it.
    const left = new Map<number, number>([[hand.id, Infinity]]);
    for (let l = lects[hand.id]!; l.parent >= 0; l = lects[l.parent]!) left.set(l.parent, l.born);
    const parted = (id: number): number => {
      let until = Infinity;
      for (let l = lects[id]!; ; l = lects[l.parent]!) {
        const at = left.get(l.id);
        if (at !== undefined) return Math.min(at, until);
        until = l.born;
        if (l.parent < 0) return -Infinity;
      }
    };
    const out: SVGGElement[] = [];
    const there = this.ranked.flatMap(({ stream: s }) => (s.x[0]! <= year && s.x.at(-1)! >= year ? [{ s, near: parted(s.id) }] : []));
    there.sort((a, b) => b.near - a.near);
    for (const { s, near } of there) {
      const form = this.said.forms[s.id]!.findLast(([from]) => from <= year)?.[1];
      if (!form) continue;
      const y = Y(e, lie(s, year).y) + size * 0.32;
      const line: [number, number][] = [[x, y], [x + this.wide(form, size, WORD), y]];
      const p = patchOf(line, size * 0.86);
      if (p.y0 < frame.y0 || p.y1 > frame.y1 || p.x1 > this.edge || taken.some((t) => touches(p, t, 0.5))) continue;
      taken.push(p);
      out.push(this.set({ key: `a${s.id}`, text: form, line, size, inside: false }, this.inks.paper, s.id === hand.id ? 'own' : near > -Infinity ? 'kin' : 'far'));
    }
    return out;
  }
}
