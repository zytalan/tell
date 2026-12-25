/**
 * The globe under the hand: turned by dragging, brought closer with the wheel or two fingers, asked by a click. It draws only
 * when something has changed. North is always up, as on every map.
 */
import type { FilmModel, GroundModel, NamesModel, RoutesModel } from '../../worker/queries/atlas.ts';
import { engrave, type Cap, type Engraving } from './engraver.ts';
import type { Order } from './engraver.worker.ts';
import { Lettering, type Hit, type Patch, type Region, type Sheetful, type Tones, type Town, type Way } from './lettering.ts';
import { GlobePainter, type Eye, type Inks, type Look, type Rgb } from './painter.ts';
import { cellUnder, frameAt, survey, type Terrain } from './terrain.ts';
import { Tints, at, type Layer } from './tints.ts';

export type { Hit, Layer };

/** What lies under a point of the globe. */
export interface Spot {
  /** Named or marked thing right there. */
  hit?: Hit;
  cell: number;
  land: boolean;
  people: number;
  state: number;
}

export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Breadth of the closest view, and kilometres to a pixel for which the plate of the whole globe is cut. */
const CLOSEST_KM = 300;
const COARSE = 7;
const DAY: Inks & Tones = { sea: [214, 222, 215], land: [236, 239, 233], ink: [28, 34, 32], relief: [70, 66, 56], water: [54, 88, 96], accent: [154, 91, 37], soft: [76, 88, 82] };
const NIGHT: Inks & Tones = { sea: [18, 24, 22], land: [33, 40, 37], ink: [205, 214, 205], relief: [142, 146, 134], water: [120, 158, 166], accent: [214, 160, 96], soft: [140, 154, 146] };

const LOOKS: Record<Layer, Omit<Look, 'chosen'>> = {
  languages: { wash: 0.3, band: 0.32, line: 0.34, groupLine: 0.7, states: 0.8 },
  families: { wash: 0.34, band: 0.32, line: 0, groupLine: 0.7, states: 0.8 },
  states: { wash: 0.32, band: 0.42, line: 0, groupLine: 0.2, states: 1 },
  writing: { wash: 0.42, band: 0.24, line: 0, groupLine: 0.5, states: 0.8 },
  faiths: { wash: 0.32, band: 0.3, line: 0, groupLine: 0.6, states: 0 },
  population: { wash: 0.62, band: 0, line: 0, groupLine: 0, states: 0 },
  trade: { wash: 0, band: 0, line: 0, groupLine: 0, states: 0.55 },
  nothing: { wash: 0, band: 0, line: 0, groupLine: 0, states: 0 },
};

interface Pose {
  /** Radians. */
  lat: number;
  lon: number;
  /** Page pixels to one radius of the globe. */
  scale: number;
}

const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class GlobeView {
  /** A click or a tap; undefined beside the globe. */
  onpick: ((spot: Spot | undefined) => void) | undefined;
  onhover: ((spot: Spot | undefined) => void) | undefined;
  /** The first picture has been drawn. */
  onshown: (() => void) | undefined;
  /** The globe has grown past its frame, so that the map lies under whatever stands at the corners; or no longer does. */
  onclose: ((close: boolean) => void) | undefined;
  /** After every picture: for whoever lays marks of their own over the globe. */
  onview: (() => void) | undefined;
  /** Asked which patches of the page are covered, once the map runs under them. */
  covers: (() => readonly DOMRect[]) | undefined;

  private readonly host: HTMLElement;
  private readonly print = document.createElement('canvas');
  private readonly page = document.createElement('canvas');
  private readonly letters: Lettering;
  private readonly watcher: ResizeObserver;
  private readonly listeners = new AbortController();
  private painter: GlobePainter | undefined;
  private terrain: Terrain | undefined;
  private tints: Tints | undefined;
  private film: FilmModel | undefined;
  private engraver: Worker | undefined;
  private plates: { whole?: Engraving; part?: Engraving } = {};
  private wanted: { id: number; cap: Cap; km: number } | undefined;
  private orders = 0;

  private w = 1;
  private h = 1;
  private ratio = 1;
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Where the inset is on its way to, for the sheet that is laid down or taken away. */
  private shift: { from: Inset; to: Inset; since: number } | undefined;
  private pose: Pose = { lat: 0.35, lon: 0, scale: 0 };
  private flight: { from: Pose; to: Pose; since: number; span: number } | undefined;
  private fitted = true;

  private year = 0;
  private layer: Layer = 'languages';
  private night = false;
  private accent: { day: Rgb; night: Rgb } = { day: DAY.accent, night: NIGHT.accent };
  private chosen: Hit | undefined;
  private hovered: Hit | undefined;
  private covered: Patch[] = [];
  private happened: readonly (readonly [number, number, number])[] = [];
  private journeys: Float32Array[] = [];
  private towns: Town[] = [];
  private regions: Region[] = [];
  private landmarks: Region[] = [];
  private ways: Way[] = [];
  private named: Record<'peoples' | 'towns' | 'states' | 'landmarks' | 'families' | 'scripts' | 'gods', Map<number, string>> = {
    peoples: new Map(), towns: new Map(), states: new Map(), landmarks: new Map(), families: new Map(), scripts: new Map(), gods: new Map(),
  };
  private labels: Int16Array | undefined;
  private shownPicture = '';
  private shownTints = '';
  private landIndex: Int32Array | undefined;

  private frame = 0;
  private last = 0;
  private stale = { labels: true, tints: true, words: true };
  private slow = 0;
  private haste = 1;
  private moved = 0;
  private settle = 0;
  private shown = false;
  private close = false;
  private gone = false;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private grip: { point: [number, number, number]; x: number; y: number; far: number } | undefined;
  private pinch: { span: number; scale: number } | undefined;
  private lastCell = 0;

  constructor(host: HTMLElement) {
    this.host = host;
    for (const c of [this.print, this.page]) {
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
      host.append(c);
    }
    this.page.style.pointerEvents = 'none';
    this.print.style.touchAction = 'none';
    this.letters = new Lettering(this.page);
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(host);
    this.measure();
    this.listen();
    void document.fonts.load('400 12px "National Park"').then(() => {
      this.letters.forget();
      this.touch();
    });
  }

  dispose(): void {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.settle);
    this.listeners.abort();
    this.watcher.disconnect();
    this.engraver?.terminate();
    this.painter?.dispose();
    this.print.remove();
    this.page.remove();
  }

  // -- What is shown --------------------------------------------------------------------------------------------------

  /** The planet itself. Without WebGL2 this throws; the page has to say so. */
  setGround(ground: GroundModel): void {
    this.terrain = survey(ground);
    const { terrain } = this;
    this.landmarks = [];
    this.start();
    this.engraver?.terminate();
    this.engraver = new Worker(new URL('./engraver.worker.ts', import.meta.url), { type: 'module' });
    this.engraver.onmessage = (e: MessageEvent<{ id: number; plate: Engraving }>) => this.take(e.data);
    this.engraver.onerror = () => {
      // Without a worker the plate is cut here; it takes a moment.
      this.engraver = undefined;
      this.plate(engrave(terrain, { x: 0, y: 0, z: 1, cos: -1 }, COARSE));
    };
    this.engraver.postMessage({ t: 'ground', ground } satisfies Order);
    this.engraver.postMessage({ t: 'plate', id: 0, cap: { x: 0, y: 0, z: 1, cos: -1 }, kmPerPixel: COARSE } satisfies Order);
  }

  private start(): void {
    const gl = this.print.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, stencil: true, depth: false });
    if (!gl) throw new Error('This browser cannot draw the globe: it has no WebGL2.');
    this.painter = new GlobePainter(gl, this.terrain!);
    if (this.plates.whole) this.painter.setPlate(this.plates.whole);
    if (this.plates.part) this.painter.setPlate(this.plates.part);
    this.stale = { labels: true, tints: true, words: true };
    this.touch();
  }

  private take(m: { id: number; plate: Engraving }): void {
    if (this.gone) return;
    if (m.id !== 0 && m.id !== this.wanted?.id) return;
    this.wanted = undefined;
    this.plate(m.plate);
  }

  private plate(p: Engraving): void {
    if (p.cap.cos <= -1) this.plates.whole = p;
    else this.plates.part = p;
    this.painter?.setPlate(p);
    this.touch();
  }

  setFilm(film: FilmModel): void {
    this.film = film;
    this.tints = new Tints(film, this.terrain!);
    this.landIndex = new Int32Array(this.terrain!.count).fill(-1);
    film.land.forEach((c, i) => (this.landIndex![c] = i));
    this.stale = { labels: true, tints: true, words: true };
    this.touch();
  }

  setNames(n: NamesModel): void {
    for (const key of ['peoples', 'towns', 'states', 'landmarks', 'families', 'scripts', 'gods'] as const) this.named[key] = new Map(n[key]);
    this.stale.words = true;
    this.touch();
  }

  setRoutes(r: RoutesModel | undefined): void {
    const { place } = this.terrain!;
    this.ways = (r?.routes ?? []).map((x) => ({ volume: x.volume, path: smoothPath(x.path.map((c) => [place[c * 3]!, place[c * 3 + 1]!, place[c * 3 + 2]!])) }));
    this.touch();
  }

  setYear(year: number): void {
    if (year === this.year) return;
    this.year = year;
    this.stale.labels = this.stale.words = true;
    this.touch();
  }

  setLayer(layer: Layer): void {
    if (layer === this.layer) return;
    this.layer = layer;
    this.stale = { labels: true, tints: true, words: true };
    this.touch();
  }

  setChosen(hit: Hit | undefined): void {
    this.chosen = hit;
    this.touch();
  }

  /** Where something happened that has no mark of its own, or where somebody lived. */
  setSpots(at: readonly (readonly [number, number, number])[]): void {
    this.happened = at;
    this.touch();
  }

  /** Ways from people to people. They leave the straight line a little, so that one there and one back lie side by side. */
  setJourneys(ways: readonly { from: readonly [number, number, number]; to: readonly [number, number, number] }[]): void {
    this.journeys = ways.map(({ from: a, to: b }) => arc(a, b));
    this.touch();
  }

  setNight(night: boolean, accent: { day: Rgb; night: Rgb }): void {
    this.night = night;
    this.accent = accent;
    this.stale.tints = this.stale.words = true;
    this.touch();
  }

  /** Room at the sides that other things cover. */
  setInset(to: Inset, gently: boolean): void {
    const now = this.insetNow(performance.now());
    if (gently && !this.calm.matches && this.shown) this.shift = { from: now, to, since: performance.now() };
    else {
      this.shift = undefined;
      this.inset = to;
    }
    this.inset = to;
    this.touch();
  }

  private insetNow(t: number): Inset {
    const s = this.shift;
    if (!s) return this.inset;
    const k = ease(clamp((t - s.since) / 260, 0, 1));
    if (k >= 1) this.shift = undefined;
    const mix = (key: keyof Inset): number => s.from[key] + (s.to[key] - s.from[key]) * k;
    return { left: mix('left'), right: mix('right'), top: mix('top'), bottom: mix('bottom') };
  }

  // -- The eye --------------------------------------------------------------------------------------------------------

  /** Page pixels to one radius at which the whole globe fits. */
  private get fit(): number {
    const { left, right, top, bottom } = this.inset;
    return Math.max(80, Math.min(this.w - left - right, this.h - top - bottom) / 2 - 14);
  }
  private get closest(): number {
    return (Math.max(320, this.w - this.inset.left - this.inset.right) * (this.terrain?.ground.radiusKm ?? 2900)) / CLOSEST_KM;
  }

  /** Show a place: a unit vector, and the kilometres one wants to see around it. */
  look(to: readonly [number, number, number], km?: number, gently = true): void {
    const scale = km === undefined ? this.pose.scale || this.fit : clamp((Math.min(this.w - this.inset.left - this.inset.right, this.h - this.inset.top - this.inset.bottom) * (this.terrain?.ground.radiusKm ?? 2900)) / km, this.fit * 0.8, this.closest);
    this.fly({ lat: Math.asin(clamp(to[2], -1, 1)), lon: Math.atan2(to[1], to[0]), scale }, gently);
    if (km !== undefined) this.fitted = false;
  }

  /** The whole globe again. */
  whole(gently = true): void {
    this.fly({ ...this.pose, scale: this.fit }, gently);
    this.fitted = true;
  }

  nearer(factor: number): void {
    this.fly({ ...this.pose, scale: clamp((this.flight?.to.scale ?? this.pose.scale) * factor, this.fit * 0.8, this.closest) }, true);
    this.fitted = false;
  }

  /** Where a cell is drawn. */
  placeOf(cell: number): [number, number, number] | undefined {
    const p = this.terrain?.place;
    return p && [p[cell * 3]!, p[cell * 3 + 1]!, p[cell * 3 + 2]!];
  }

  /** The colours in use, for a key beside the map. */
  get colours(): Tints | undefined {
    return this.tints;
  }

  /** Where a point of the globe lies on the page, in pixels; `z` is above zero on the side that is seen. */
  project(p: readonly [number, number, number]): { x: number; y: number; z: number } {
    const eye = this.eye(performance.now(), 1);
    const m = eye.turn;
    return {
      x: eye.x + (m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2]) * eye.scale,
      y: eye.y - (m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2]) * eye.scale,
      z: m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2],
    };
  }

  /** Whether a place is on the visible side and not under the sheet. */
  sees(p: readonly [number, number, number], margin = 30): boolean {
    const { x, y, z } = this.project(p);
    return z > (margin < 30 ? 0.12 : 0.35) && x > this.inset.left + margin && x < this.w - this.inset.right - margin && y > this.inset.top + margin && y < this.h - this.inset.bottom - margin;
  }

  private fly(to: Pose, gently: boolean): void {
    if (!gently || this.calm.matches || !this.shown) {
      this.flight = undefined;
      this.pose = to;
    } else {
      const from = this.pose;
      // The short way round.
      const lon = from.lon + Math.atan2(Math.sin(to.lon - from.lon), Math.cos(to.lon - from.lon));
      const far = Math.hypot(lon - from.lon, to.lat - from.lat) + Math.abs(Math.log(to.scale / from.scale)) * 0.5;
      this.flight = { from, to: { ...to, lon }, since: performance.now(), span: 260 + 340 * Math.min(1, far) };
    }
    this.touch();
  }

  private eye(t: number, ratio: number): Eye {
    const { lat, lon, scale } = this.pose;
    const cl = Math.cos(lat);
    const sl = Math.sin(lat);
    const co = Math.cos(lon);
    const so = Math.sin(lon);
    const inset = this.insetNow(t);
    return {
      turn: new Float32Array([-so, co, 0, -sl * co, -sl * so, cl, cl * co, cl * so, sl]),
      scale: scale * ratio,
      x: (inset.left + (this.w - inset.left - inset.right) / 2) * ratio,
      y: (inset.top + (this.h - inset.top - inset.bottom) / 2) * ratio,
    };
  }

  /** The point of the globe under a point of the page; undefined beside it. */
  private under(px: number, py: number): [number, number, number] | undefined {
    const e = this.eye(performance.now(), 1);
    const x = (px - e.x) / e.scale;
    const y = (e.y - py) / e.scale;
    const r2 = x * x + y * y;
    if (r2 >= 1) return undefined;
    const z = Math.sqrt(1 - r2);
    const m = e.turn;
    return [m[0]! * x + m[3]! * y + m[6]! * z, m[1]! * x + m[4]! * y + m[7]! * z, m[2]! * x + m[5]! * y + m[8]! * z];
  }

  /** Turn the globe so that a point of it comes to lie under a point of the page. */
  private bring(point: readonly [number, number, number], px: number, py: number): void {
    const e = this.eye(performance.now(), 1);
    let x = (px - e.x) / e.scale;
    let y = (e.y - py) / e.scale;
    const r = Math.hypot(x, y);
    // Beside the globe the hand goes on turning it by its rim.
    if (r > 0.985) {
      x *= 0.985 / r;
      y *= 0.985 / r;
    }
    const lat0 = Math.asin(clamp(point[2], -1, 1));
    const lon0 = Math.atan2(point[1], point[0]);
    const s = clamp(x / Math.max(1e-6, Math.cos(lat0)), -1, 1);
    const near = Math.asin(s);
    let best: { lat: number; lon: number } | undefined;
    let least = Infinity;
    for (const d of [near, Math.PI - near]) {
      const b = Math.cos(lat0) * Math.cos(d);
      const a = Math.sin(lat0);
      const k = Math.hypot(a, b);
      if (Math.abs(y) > k) continue;
      for (const sign of [1, -1]) {
        const lat = sign * Math.acos(clamp(y / k, -1, 1)) - Math.atan2(b, a);
        const wrapped = Math.atan2(Math.sin(lat), Math.cos(lat));
        // Seen from the front, and with north up.
        if (Math.abs(wrapped) > Math.PI / 2 || Math.sin(wrapped) * a + Math.cos(wrapped) * b < 0) continue;
        const lon = lon0 - d;
        const far = Math.abs(wrapped - this.pose.lat) + Math.abs(Math.atan2(Math.sin(lon - this.pose.lon), Math.cos(lon - this.pose.lon)));
        if (far < least) {
          least = far;
          best = { lat: wrapped, lon };
        }
      }
    }
    if (!best) return;
    this.pose = { ...this.pose, lat: clamp(best.lat, -1.54, 1.54), lon: Math.atan2(Math.sin(best.lon), Math.cos(best.lon)) };
  }

  // -- Hands ----------------------------------------------------------------------------------------------------------

  private listen(): void {
    const { signal } = this.listeners;
    const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void, passive = true): void => this.print.addEventListener(type, f, { signal, passive });
    const at_ = (e: PointerEvent | WheelEvent | MouseEvent): { x: number; y: number } => {
      const r = this.print.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    on('pointerdown', (e) => {
      if (e.button !== 0) return;
      const p = at_(e);
      this.print.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, p);
      this.flight = undefined;
      if (this.fingers.size === 1) {
        const point = this.under(p.x, p.y);
        this.grip = point && { point, x: p.x, y: p.y, far: 0 };
      } else if (this.fingers.size === 2) {
        const [a, b] = [...this.fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        const point = this.under((a.x + b.x) / 2, (a.y + b.y) / 2);
        this.grip = point && { point, x: p.x, y: p.y, far: 99 };
        this.pinch = { span: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), scale: this.pose.scale };
      }
    });
    on('pointermove', (e) => {
      const p = at_(e);
      if (!this.fingers.has(e.pointerId)) {
        if (e.pointerType === 'mouse') this.hover(p.x, p.y);
        return;
      }
      this.fingers.set(e.pointerId, p);
      if (!this.grip) return;
      if (this.fingers.size >= 2 && this.pinch) {
        const [a, b] = [...this.fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
        this.pose = { ...this.pose, scale: clamp((this.pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.span, this.fit * 0.8, this.closest) };
        this.fitted = false;
        this.bring(this.grip.point, (a.x + b.x) / 2, (a.y + b.y) / 2);
      } else {
        this.grip.far = Math.max(this.grip.far, Math.hypot(p.x - this.grip.x, p.y - this.grip.y));
        if (this.grip.far < 4) return;
        this.print.style.cursor = 'grabbing';
        this.bring(this.grip.point, p.x, p.y);
      }
      this.stir();
    });
    const up = (e: PointerEvent): void => {
      if (!this.fingers.delete(e.pointerId)) return;
      const p = at_(e);
      if (e.type === 'pointerup' && this.fingers.size === 0 && (!this.grip || this.grip.far < 4)) this.onpick?.(this.spot(p.x, p.y, e.pointerType === 'mouse' ? 6 : 14));
      this.pinch = undefined;
      this.print.style.cursor = '';
      const [rest] = this.fingers.values();
      const point = rest && this.under(rest.x, rest.y);
      this.grip = rest && point && { point, x: rest.x, y: rest.y, far: 99 };
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('pointerleave', () => {
      if (this.hovered) {
        this.hovered = undefined;
        this.touch();
      }
      this.onhover?.(undefined);
    });
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        const p = at_(e);
        const point = this.under(p.x, p.y);
        this.flight = undefined;
        const step = e.deltaY * (e.deltaMode === 1 ? 18 : 1);
        this.pose = { ...this.pose, scale: clamp(this.pose.scale * Math.exp(-step * 0.0016), this.fit * 0.8, this.closest) };
        this.fitted = false;
        if (point) this.bring(point, p.x, p.y);
        this.stir();
      },
      false,
    );
    on('dblclick', (e) => {
      const p = at_(e);
      const point = this.under(p.x, p.y);
      if (point) this.look(point, (2 * Math.min(this.w, this.h) * 2900) / this.pose.scale / 5);
    });
    on('webglcontextlost' as 'click', (e) => e.preventDefault(), false);
    on('webglcontextrestored' as 'click', () => this.start());
    this.host.addEventListener(
      'keydown',
      (e) => {
        const d = (e.shiftKey ? 40 : 90) / this.pose.scale;
        const turn = { ArrowLeft: [0, -d], ArrowRight: [0, d], ArrowUp: [d, 0], ArrowDown: [-d, 0] }[e.key];
        if (turn) {
          const from = this.flight?.to ?? this.pose;
          this.fly({ ...from, lat: clamp(from.lat + turn[0]!, -1.54, 1.54), lon: from.lon + turn[1]! / Math.max(0.3, Math.cos(from.lat)) }, true);
        } else if (e.key === '+' || e.key === '=') this.nearer(1.5);
        else if (e.key === '-') this.nearer(1 / 1.5);
        else if (e.key === '0') this.whole();
        else return;
        e.preventDefault();
      },
      { signal },
    );
  }

  /** The hand moved something: draw faster for a moment if the card is slow. */
  private stir(): void {
    this.moved = performance.now();
    clearTimeout(this.settle);
    this.settle = window.setTimeout(() => this.rested(), 160);
    this.touch();
  }

  /** The view stands still again: a finer plate if there is need of one, and names in the middle of what is in sight. */
  private rested(): void {
    this.want();
    if (this.close) this.stale.words = true;
    this.touch();
  }

  private hover(x: number, y: number): void {
    const spot = this.spot(x, y, 5);
    const hit = spot?.hit?.kind === 'town' ? spot.hit : undefined;
    this.print.style.cursor = spot?.hit || (spot?.land && (spot.people >= 0 || spot.state >= 0)) ? 'pointer' : '';
    if (hit?.id !== this.hovered?.id) {
      this.hovered = hit;
      this.touch();
    }
    this.onhover?.(spot);
  }

  private spot(x: number, y: number, reach: number): Spot | undefined {
    const point = this.under(x, y);
    if (!point || !this.terrain) return undefined;
    const cell = cellUnder(this.terrain.ground, ...point, this.lastCell);
    this.lastCell = cell;
    const hit = this.letters.under(x, y, reach);
    const i = this.landIndex?.[cell] ?? -1;
    const { film } = this;
    if (!film || i < 0 || !this.tints) return { ...(hit ? { hit } : {}), cell, land: this.terrain.shore[cell]! > 0, people: -1, state: -1 };
    const k = this.tints.picture(this.year) * film.land.length + i;
    const people = film.comm[k]!;
    return {
      ...(hit ? { hit } : {}),
      cell,
      land: true,
      people: people >= 0 && film.peoples[people]!.silent >= this.year ? people : -1,
      state: this.year >= film.end ? -1 : film.polity[k]!,
    };
  }

  // -- Drawing --------------------------------------------------------------------------------------------------------

  private measure(): void {
    const { clientWidth, clientHeight } = this.host;
    this.w = Math.max(1, clientWidth);
    this.h = Math.max(1, clientHeight);
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.page.width = Math.round(this.w * this.ratio);
    this.page.height = Math.round(this.h * this.ratio);
    this.touch();
  }

  private touch(): void {
    if (!this.frame && !this.gone) this.frame = requestAnimationFrame((t) => this.draw(t));
  }

  /** Order a finer plate if the one there is too coarse for this view or does not reach far enough. */
  private want(): void {
    if (!this.engraver || !this.terrain) return;
    const km = this.terrain.ground.radiusKm / this.pose.scale;
    const level = Math.round(Math.log2(COARSE / km));
    if (level <= 0) {
      if (this.plates.part) {
        delete this.plates.part;
        this.painter?.dropPart();
        this.touch();
      }
      return;
    }
    const kmPerPixel = COARSE / 2 ** level;
    const { lat, lon, scale } = this.pose;
    const reach = Math.hypot(this.w, this.h) / 2 / scale;
    const angle = reach >= 0.95 ? Math.PI / 2 : Math.asin(reach);
    const here: [number, number, number] = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    const covers = (cap: Cap, k: number): boolean =>
      Math.abs(k - kmPerPixel) < 1e-9 && Math.acos(clamp(cap.x * here[0] + cap.y * here[1] + cap.z * here[2], -1, 1)) + angle <= Math.acos(clamp(cap.cos, -1, 1)) + 0.02;
    const { part } = this.plates;
    if (part && covers(part.cap, part.kmPerPixel)) return;
    if (this.wanted && covers(this.wanted.cap, this.wanted.km)) return;
    const cap: Cap = { x: here[0], y: here[1], z: here[2], cos: Math.cos(Math.min(1.7, angle * 1.45 + 0.02)) };
    this.wanted = { id: ++this.orders, cap, km: kmPerPixel };
    this.engraver.postMessage({ t: 'plate', id: this.wanted.id, cap, kmPerPixel } satisfies Order);
  }

  private draw(t: number): void {
    this.frame = 0;
    const { painter } = this;
    if (!painter || this.gone) return;
    const dt = Math.min(60, t - this.last);
    if (this.pose.scale === 0 || (this.fitted && !this.flight)) this.pose = { ...this.pose, scale: this.fit };
    if (this.flight) {
      const { from, to, since, span } = this.flight;
      const k = ease(clamp((performance.now() - since) / span, 0, 1));
      this.pose = { lat: from.lat + (to.lat - from.lat) * k, lon: from.lon + (to.lon - from.lon) * k, scale: from.scale * (to.scale / from.scale) ** k };
      if (k >= 1) {
        this.flight = undefined;
        this.rested();
      }
      this.moved = performance.now();
    }

    const close = this.pose.scale > this.fit * 1.12;
    if (close !== this.close) {
      this.close = close;
      this.onclose?.(close);
      // The page puts its patches down first; then names can keep clear of them.
      window.setTimeout(() => {
        this.stale.words = true;
        this.touch();
      }, 60);
    }

    // A card that needs longer than a thirtieth of a second gets fewer pixels while the hand moves.
    const moving = performance.now() - this.moved < 140;
    if (moving && dt < 60 && this.last > 0) {
      this.slow = this.slow * 0.8 + dt * 0.2;
      if (this.slow > 34) this.haste = Math.max(0.5, this.haste * 0.85);
      else if (this.slow < 18) this.haste = Math.min(1, this.haste * 1.05);
    }
    this.last = t;
    const ratio = this.ratio * (moving ? this.haste : 1);
    const width = Math.round(this.w * ratio);
    const height = Math.round(this.h * ratio);
    if (this.print.width !== width || this.print.height !== height) {
      this.print.width = width;
      this.print.height = height;
    }

    this.refresh();
    const inks = { ...(this.night ? NIGHT : DAY), accent: this.night ? this.accent.night : this.accent.day };
    const chosen = this.chosen && ((this.chosen.kind === 'people' && this.layer === 'languages') || (this.chosen.kind === 'state' && this.layer === 'states')) ? this.chosen.id : -1;
    painter.paint(this.eye(performance.now(), ratio), inks, { ...LOOKS[this.layer], chosen }, ratio);
    const more = this.letters.draw(this.sheetful(), this.eye(performance.now(), 1), this.w, this.h, this.ratio, inks, this.calm.matches ? 1e3 : dt);
    if (!this.shown && this.plates.whole) {
      this.shown = true;
      this.onshown?.();
    }
    this.onview?.();
    if (more || this.flight || this.shift) this.touch();
    else if (moving && this.haste < 1) this.touch();
  }

  /** Bring textures and names up to the year, the layer and the names known. */
  private refresh(): void {
    const { tints, film, painter } = this;
    if (!tints || !film || !painter) return;
    if (this.stale.tints) {
      tints.setNight(this.night);
      this.shownTints = '';
      this.stale.tints = false;
    }
    if (this.stale.labels || !this.labels) {
      // Pictures change every fifty years, and after the end whenever a language falls silent.
      const key = `${this.layer} ${tints.picture(this.year)} ${this.layer === 'writing' || this.layer === 'faiths' || this.layer === 'families' || this.year >= film.end ? this.year : ''}`;
      if (key !== this.shownPicture) {
        this.shownPicture = key;
        this.labels = tints.labels(this.layer, this.year, this.labels);
        painter.setLabels(this.labels);
      }
      this.stale.labels = false;
    }
    const century = `${this.layer} ${this.night} ${Math.floor(this.year / 100)}`;
    if (century !== this.shownTints) {
      this.shownTints = century;
      const { rgba, group } = tints.table(this.layer, this.year);
      painter.setTints(rgba, group);
    }
    if (this.stale.words) {
      this.towns = this.townsNow(film);
      this.regions = this.regionsNow(film, tints);
      const { left, top } = this.host.getBoundingClientRect();
      this.covered = this.close ? (this.covers?.() ?? []).map((r) => ({ x0: r.left - left - 14, y0: r.top - top - 14, x1: r.right - left + 14, y1: r.bottom - top + 14 })) : [];
      this.stale.words = false;
    }
  }

  private sheetful(): Sheetful {
    const { left, right, top, bottom } = this.inset;
    // The insets keep the globe itself clear of a few words at the corners; names may go nearly to the edge there.
    const frame = { x0: Math.min(left, 24), y0: Math.min(top, 24), x1: this.w - (right > 200 ? right - 12 : 0), y1: this.h - (bottom > 60 ? bottom : 0) };
    return {
      frame,
      covered: this.covered,
      spots: this.happened,
      journeys: this.journeys,
      towns: this.layer === 'nothing' ? [] : this.towns,
      regions: this.regions,
      ways: this.layer === 'trade' ? this.ways : [],
      ...(this.chosen ? { chosen: this.chosen } : {}),
      ...(this.hovered ? { hovered: this.hovered } : {}),
    };
  }

  private townsNow(film: FilmModel): Town[] {
    const { year } = this;
    const { place } = this.terrain!;
    const seats = new Set<number>();
    for (const s of film.states) if (s.founded <= year && year < s.ended) seats.add(at(s.capital, year)!.id);
    const out: Town[] = [];
    film.towns.forEach((t, id) => {
      if (year < t.founded || year >= t.abandoned) return;
      const x = (year - t.founded) / 25;
      const k = Math.floor(x);
      const last = t.population.length - 1;
      const a = t.population[Math.min(k, last)]!;
      const b = t.population[Math.min(k + 1, last)]!;
      const name = this.named.towns.get(id);
      const o = t.cell * 3;
      out.push({ id, at: [place[o]!, place[o + 1]!, place[o + 2]!], people: a + (b - a) * (x - k), seat: seats.has(id), ...(name ? { name } : {}) });
    });
    return out;
  }

  /** Names for stretches of country: in the middle of the ground they cover, on ground of their own. */
  private regionsNow(film: FilmModel, tints: Tints): Region[] {
    const { layer, year, labels } = this;
    const { ground } = this.terrain!;
    const out: Region[] = [];
    if (layer !== 'nothing') {
      for (const l of ground.landmarks) {
        const text = this.named.landmarks.get(l.id);
        if (!text || l.kind === 'cape' || l.kind === 'forest' || l.kind === 'plain') continue;
        const km = l.kind === 'river' ? 190 * l.prominence : l.kind === 'peak' || l.kind === 'volcano' ? 60 : Math.sqrt(l.size * 2580) * (l.kind === 'sea' ? 0.6 : 0.9);
        out.push({ key: `landmark ${l.id}`, kind: 'landmark', id: l.id, text, at: [ground.x[l.centre]!, ground.y[l.centre]!, ground.z[l.centre]!], km, quiet: true, rank: -40 });
      }
    }
    if (!labels || layer === 'nothing' || layer === 'trade') return out;
    const names = { languages: this.named.peoples, families: this.named.families, states: this.named.states, writing: this.named.scripts, faiths: this.named.gods, population: this.named.peoples }[layer];
    if (layer === 'population') return out;
    const kind: Region['kind'] = layer === 'languages' ? 'people' : layer === 'states' ? 'state' : 'other';
    const sums = new Map<number, { x: number; y: number; z: number; n: number; best: number; cell: number }>();
    // From close by, a name belongs in the middle of that part of a country which is in sight.
    const cells = this.close ? film.land.filter((c) => this.sees([ground.x[c]!, ground.y[c]!, ground.z[c]!], 12)) : film.land;
    for (const c of cells) {
      const l = labels[c * 2]!;
      if (l < 0) continue;
      let s = sums.get(l);
      if (!s) sums.set(l, (s = { x: 0, y: 0, z: 0, n: 0, best: -2, cell: c }));
      s.x += ground.x[c]!;
      s.y += ground.y[c]!;
      s.z += ground.z[c]!;
      s.n++;
    }
    for (const s of sums.values()) {
      const l = Math.hypot(s.x, s.y, s.z) || 1;
      s.x /= l;
      s.y /= l;
      s.z /= l;
    }
    for (const c of cells) {
      const s = sums.get(labels[c * 2]!);
      if (!s) continue;
      let d = s.x * ground.x[c]! + s.y * ground.y[c]! + s.z * ground.z[c]!;
      // A name stands better inside its country than on the border of it.
      for (let k = ground.adjStart[c]!; k < ground.adjStart[c + 1]!; k++) if (labels[ground.adj[k]! * 2] !== labels[c * 2]) d -= 0.00012;
      if (d > s.best) {
        s.best = d;
        s.cell = c;
      }
    }
    for (const [id, s] of sums) {
      const text = names.get(id);
      if (!text) continue;
      const base = tints.swatch(layer, id);
      const toward: Rgb = this.night ? [225, 230, 222] : [22, 26, 24];
      const colour: Rgb = [0, 1, 2].map((k) => Math.round(base[k]! * 0.42 + toward[k]! * 0.58)) as [number, number, number];
      out.push({ key: `${kind} ${id}`, kind, id, text, at: [ground.x[s.cell]!, ground.y[s.cell]!, ground.z[s.cell]!], km: Math.sqrt(s.n * 2580) * 1.15, colour, ...(kind === 'state' ? { rank: 90 } : {}) });
    }
    return out;
  }
}

/** A way through the middles of cells as a line without corners. */
/** The way from one point of a sphere to another in a shallow bow to the right. */
function arc(a: readonly [number, number, number], b: readonly [number, number, number]): Float32Array {
  const STEPS = 28;
  const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  const aside = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
  const n = Math.hypot(...aside) || 1;
  const out = new Float32Array((STEPS + 1) * 3);
  for (let k = 0; k <= STEPS; k++) {
    const t = k / STEPS;
    const [p, q] = angle < 1e-4 ? [1 - t, t] : [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
    const bow = (Math.sin(Math.PI * t) * angle * 0.16) / n;
    const v = [0, 1, 2].map((i) => p * a[i]! + q * b[i]! + bow * aside[i]!);
    const l = Math.hypot(v[0]!, v[1]!, v[2]!);
    out.set(v.map((x) => x / l), k * 3);
  }
  return out;
}

function smoothPath(points: number[][]): Float32Array {
  const out: number[] = [];
  const get = (k: number): number[] => points[clamp(k, 0, points.length - 1)]!;
  for (let k = 0; k + 1 < points.length; k++) {
    const [p0, p1, p2, p3] = [get(k - 1), get(k), get(k + 1), get(k + 2)];
    for (let s = 0; s < 4; s++) {
      const u = s / 4;
      const q = [0, 1, 2].map((a) => 0.5 * (2 * p1[a]! + (p2[a]! - p0[a]!) * u + (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * u * u + (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * u ** 3));
      const l = Math.hypot(q[0]!, q[1]!, q[2]!);
      out.push(q[0]! / l, q[1]! / l, q[2]! / l);
    }
  }
  if (points.length > 0) out.push(...points[points.length - 1]!);
  return Float32Array.from(out);
}

export { frameAt };
