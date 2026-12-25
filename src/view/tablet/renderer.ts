/**
 * The object under a lamp that is moved by hand. `ObjectView` takes a canvas and a relief and does the rest: light, zoom,
 * turning, resizing, a lost graphics card. It draws only when something has changed, coarser while things move if the
 * card is slow, and sharp as soon as they rest.
 *
 * The canvas gets its size from the page's style and must stand in a positioned element.
 */
import {
  between, fit, lampAt, placeOf, placeUnder, project, restrain, turn, unproject, unprojectOnto, withFoot, zoomAbout, type Eye, type Place, type Rect,
  type Stage,
} from './camera.ts';
import { Overlay } from './overlay.ts';
import { GlPainter, SoftPainter, type Painter, type Scene } from './painter.ts';
import { faceLevel, type Mode } from './shade.ts';
import { plateOf, type Plate } from './software.ts';
import type { Relief } from './types.ts';

export interface ViewOptions {
  /**
   * How a mouse carries the lamp: `hover` follows every movement over the picture, `drag` only those with the button held.
   * Fingers and pens always drag it.
   */
  follow?: 'hover' | 'drag';
  /** Do without the graphics card. */
  software?: boolean;
}

export type Preset = 'frontal' | 'left' | 'top' | 'gloss' | 'height' | 'infrared';

/** The settings an epigraphist asks for first. */
export const PRESETS: Record<Preset, { azimuth: number; elevation: number; mode: Mode }> = {
  frontal: { azimuth: 0, elevation: 90, mode: 'photo' },
  left: { azimuth: 282, elevation: 13, mode: 'photo' },
  top: { azimuth: 348, elevation: 13, mode: 'photo' },
  gloss: { azimuth: 318, elevation: 42, mode: 'gloss' },
  height: { azimuth: 0, elevation: 90, mode: 'height' },
  infrared: { azimuth: 330, elevation: 60, mode: 'infrared' },
};

/** Milliseconds a frame may take while something moves, and a still picture at most. */
const FRAME = 11;
const STILL = 900;
/** The lamp is heavy: it follows the hand with this delay, in milliseconds. */
const WEIGHT = 65;
const GLIDE = 420;
/** Milliseconds of rest before the sharp picture is made, and before the lamp remembers that it was wanted here. */
const REST = 110;
const DWELL = 260;
const IDLE_AFTER = 5000;
/** A lamp that nobody moves is only worth its frames when they come at this share of the full resolution. */
const STEADY = 0.7;
/** Height in pixels of the strip that the scale bar needs. */
const FOOT = 36;
/** More picture pixels than this are not worth their cost on any screen. */
const MOST_PIXELS = 5e6;

type Drag = { kind: 'lamp' | 'turn' | 'pan'; id: number; x: number; y: number; moved: number };

export class ObjectView {
  /** Called once after each frame in which lamp, eye or mode have changed. */
  onchange: (() => void) | undefined;
  /** A click or tap on the object, in object millimetres. Without it a double click comes closer or steps back. */
  onpick: ((x: number, y: number, twice: boolean) => void) | undefined;
  follow: 'hover' | 'drag';
  /** While true, a hovering mouse does not move the lamp. */
  held = false;

  private painter!: Painter;
  private readonly overlay: Overlay;
  private readonly listeners = new AbortController();
  private readonly watcher: ResizeObserver;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private plate: Plate | undefined;
  private whole: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private stage: Stage = { width: 1, height: 1, level: 0 };
  private ratio = 1;
  private finest = 0.01;

  private place: Place = placeOf(315, 35);
  private goal: Place = this.place;
  /** Where the lamp last stayed for a moment: it goes back there when the pointer leaves the picture. */
  private rest: Place = this.place;
  private dwell = 0;
  private eye: Eye = { x: 0, y: 0, scale: 1, pitch: 0, yaw: 0 };
  private glide: { from: Eye; to: Eye; since: number } | undefined;
  private look: Mode = 'photo';
  private bar = false;
  private wander = false;

  private readonly fingers = new Map<number, [number, number]>();
  private drag: Drag | undefined;
  private frame = 0;
  private timer = 0;
  private alarm = 0;
  private last = 0;
  /** When a hand last did anything, and when it last moved the eye. */
  private touched = 0;
  private stirred = -Infinity;
  /** Resolution while moving, as a share of the full one, and for pictures at rest. */
  private haste = 1;
  private best = 1;
  /** Milliseconds for one full picture; 0 as long as nobody knows. */
  private price = 0;
  private stillDue = true;
  private still: Scene | undefined;
  private slow: number[] = [];
  private lost = false;
  private gone = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    options: ViewOptions = {},
  ) {
    this.follow = options.follow ?? 'hover';
    this.start(options.software ?? false);
    this.overlay = new Overlay(canvas);
    canvas.style.touchAction = 'none';
    if (canvas.tabIndex < 0) canvas.tabIndex = 0;
    this.listen();
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(canvas);
    this.measure();
  }

  /** True where the object can be turned; the picture made without a graphics card is always seen from above. */
  get solid(): boolean {
    return this.painter.kind === 'webgl';
  }

  private start(software: boolean): void {
    const gl = software ? null : this.canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: false });
    this.painter = gl ? new GlPainter(gl) : new SoftPainter(this.canvas);
  }

  // -------------------------------------------------------------------------------------------------------------
  // What is shown
  // -------------------------------------------------------------------------------------------------------------

  /**
   * Put an object on the cloth. A `Plate` made in a worker saves the main thread most of the work. With `keep` the view stays
   * as it is: for the same piece in another state.
   */
  show(subject: Relief | Plate, keep = false): void {
    const plate = 'relief' in subject ? subject : plateOf(subject);
    this.plate = plate;
    const r = plate.relief;
    const mm = r.mmPerPixel;
    this.whole = { x: r.x0, y: r.y0, w: r.w * mm, h: r.h * mm };
    this.stage.level = faceLevel(r);
    this.glide = undefined;
    if (!keep) this.eye = this.home();
    if (!this.lost) this.painter.load(plate);
    this.gauge();
    this.wake(true);
  }

  get mode(): Mode {
    return this.look;
  }

  set mode(mode: Mode) {
    this.look = mode;
    this.wake(true);
  }

  /** Degrees clockwise from the top of the object, and above its face. */
  get lamp(): { azimuth: number; elevation: number } {
    return lampAt(this.place);
  }

  light(azimuth: number, elevation: number, gently = false): void {
    this.aim(placeOf(azimuth, elevation), gently);
    this.rest = this.goal;
  }

  preset(name: Preset, gently = true): void {
    const { azimuth, elevation, mode } = PRESETS[name];
    this.look = mode;
    this.light(azimuth, elevation, gently);
    this.wake(true);
  }

  /** Bring a rectangle in object millimetres close; without one, step back to see the whole piece. */
  zoomTo(rect?: Rect, gently = true): void {
    const to = rect ? fit(rect, this.stage.width, this.stage.height, 0.72) : this.home();
    this.go({ ...to, pitch: rect ? this.eye.pitch : 0, yaw: rect ? this.eye.yaw : 0 }, gently);
  }

  /** Tip the object, in degrees: `pitch` turns its lower edge away, `yaw` its right edge. */
  turnTo(pitch: number, yaw: number, gently = true): void {
    if (this.solid) this.go({ ...this.eye, pitch, yaw }, gently);
  }

  get view(): Readonly<Eye> {
    return this.eye;
  }

  get scaleBar(): boolean {
    return this.bar;
  }

  set scaleBar(on: boolean) {
    const { scale, x, y } = this.home();
    const whole = this.eye.scale === scale && this.eye.x === x && this.eye.y === y;
    this.bar = on;
    if (whole) this.eye = { ...this.eye, ...this.home(), pitch: this.eye.pitch, yaw: this.eye.yaw };
    this.wake(true);
  }

  /** What has to fit into the picture: the object, and the scale under it. */
  private get framed(): Rect {
    return this.bar ? withFoot(this.whole, this.stage.width, this.stage.height, FOOT) : this.whole;
  }

  /** The view of the whole piece. */
  private home(): Eye {
    return fit(this.framed, this.stage.width, this.stage.height);
  }

  /** Let the lamp circle slowly by itself when nobody touches it. Never with reduced motion, nor on a card that could only show it blurred. */
  get idle(): boolean {
    return this.wander;
  }

  set idle(on: boolean) {
    this.wander = on;
    this.touched = performance.now() - IDLE_AFTER;
    this.wake();
  }

  /** SVG content in object millimetres to lay over the picture, in register with the face; nothing takes it off. */
  markOverlay(content?: string | SVGElement): void {
    this.overlay.set(content);
    this.dress();
  }

  /** Pixel of the page, from the canvas's upper left corner, at which a point of the surface is seen. */
  project(x: number, y: number): [number, number] {
    return project(this.eye, this.stage, x, y, this.heightAt(x, y));
  }

  unproject(px: number, py: number): [number, number] {
    return unprojectOnto(this.eye, this.stage, px, py, (x, y) => this.heightAt(x, y));
  }

  /** Height of the surface in mm; beside the object, that of its face. */
  private heightAt(x: number, y: number): number {
    const r = this.plate?.relief;
    if (!r) return this.stage.level;
    const i = Math.floor((x - r.x0) / r.mmPerPixel);
    const j = Math.floor((y - r.y0) / r.mmPerPixel);
    if (i < 0 || j < 0 || i >= r.w || j >= r.h || r.mask[j * r.w + i] === 0) return this.stage.level;
    return r.height[j * r.w + i]!;
  }

  /** The picture as it is now, sharp. */
  snapshot(): Promise<ImageBitmap> {
    const scene = this.scene(1);
    this.size(scene);
    this.painter.paint(scene);
    return createImageBitmap(this.canvas);
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.timer);
    clearTimeout(this.dwell);
    clearTimeout(this.alarm);
    this.listeners.abort();
    this.watcher.disconnect();
    this.overlay.dispose();
    this.painter.dispose();
    this.plate = undefined;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------------------------------------------

  private aim(place: Place, gently: boolean): void {
    this.goal = place;
    if (!gently || this.calm.matches) this.place = place;
    this.wake(true);
  }

  private go(to: Eye, gently: boolean): void {
    const eye = restrain(to, this.framed, this.stage, this.finest);
    this.glide = undefined;
    if (gently && !this.calm.matches && this.plate) this.glide = { from: this.eye, to: eye, since: performance.now() };
    else this.eye = eye;
    this.wake(true);
  }

  /** Something has changed: draw soon. */
  private wake(changed = false): void {
    if (changed) this.stillDue = true;
    if (this.frame === 0 && !this.lost && !this.gone) this.frame = requestAnimationFrame((t) => this.tick(t));
  }

  private tick(now: number): void {
    this.frame = 0;
    if (this.lost || this.gone) return;
    if (!this.painter.ready()) return this.wake();
    if (this.price === 0) this.gauge();
    const dt = Math.min(100, now - this.last);
    this.last = now;
    const moving = this.advance(now, dt);
    if (moving) {
      this.still = undefined;
      clearTimeout(this.timer);
      this.timer = 0;
      this.pace(dt);
      this.draw(this.scene(this.haste));
      if (this.haste < this.best) this.stillDue = true;
      return this.wake();
    }
    this.slow.length = 0;
    if (!this.stillDue) return;
    if (this.still) {
      // Being worked out piece by piece.
      if (!this.painter.refine!(this.still, 14)) return this.wake();
      this.still = undefined;
      this.stillDue = false;
      return;
    }
    // A slow card shows the change at once and coarsely, and the sharp picture when the hand has come to rest.
    if (this.haste < this.best && this.timer === 0) {
      this.draw(this.scene(this.haste));
      this.timer = window.setTimeout(() => {
        this.timer = -1;
        this.wake(true);
      }, REST);
      return;
    }
    if (this.timer > 0) return;
    this.timer = 0;
    const scene = this.scene(this.best);
    if (this.painter.refine) {
      this.enlarge(scene);
      this.still = scene;
      return this.wake();
    }
    this.draw(scene);
    this.stillDue = false;
  }

  /** Move lamp and eye on by one frame. True while there is more to come. */
  private advance(now: number, dt: number): boolean {
    let moving = false;
    if (this.wander && !this.calm.matches && this.haste >= STEADY && this.fingers.size === 0) {
      if (now - this.touched > IDLE_AFTER) {
        const { azimuth, elevation } = lampAt(this.goal);
        this.goal = placeOf(azimuth + dt * 0.009, Math.min(elevation, 24));
        moving = true;
      } else {
        clearTimeout(this.alarm);
        this.alarm = window.setTimeout(() => this.wake(), IDLE_AFTER);
      }
    }
    const dx = this.goal[0] - this.place[0];
    const dy = this.goal[1] - this.place[1];
    if (dx * dx + dy * dy > 4e-6) {
      const k = this.calm.matches ? 1 : 1 - Math.exp(-dt / WEIGHT);
      this.place = [this.place[0] + dx * k, this.place[1] + dy * k];
      moving = true;
    } else this.place = this.goal;
    if (this.glide) {
      const t = Math.min(1, (now - this.glide.since) / GLIDE);
      this.eye = between(this.glide.from, this.glide.to, t * t * (3 - 2 * t));
      if (t >= 1) this.glide = undefined;
      moving = true;
    }
    return moving || now - this.stirred < REST;
  }

  /** Give up resolution when frames keep coming late, unless it is the screen that is slow. */
  private pace(dt: number): void {
    if (dt >= 100 || this.price * this.haste * this.haste < dt * 0.4) return;
    this.slow.push(dt);
    if (this.slow.length < 9) return;
    const middle = this.slow.sort((a, b) => a - b)[4]!;
    this.slow = [];
    if (middle > 24) this.haste = Math.max(0.3, this.haste * 0.8);
  }

  private scene(share: number): Scene {
    const k = this.ratio * share;
    const width = Math.max(1, Math.round(this.stage.width * k));
    const height = Math.max(1, Math.round(this.stage.height * k));
    const { azimuth, elevation } = lampAt(this.place);
    const { eye } = this;
    return { width, height, eye: { ...eye, scale: (eye.scale * this.stage.width) / width }, azimuth, elevation, mode: this.look };
  }

  private size({ width, height }: Scene): void {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  private draw(scene: Scene): void {
    this.size(scene);
    this.painter.paint(scene);
    this.dress();
  }

  /** Blow the coarse picture up to full size, to be replaced bit by bit. */
  private enlarge(scene: Scene): void {
    const { canvas } = this;
    const old = document.createElement('canvas');
    old.width = canvas.width;
    old.height = canvas.height;
    old.getContext('2d')!.drawImage(canvas, 0, 0);
    this.size(scene);
    canvas.getContext('2d')!.drawImage(old, 0, 0, scene.width, scene.height);
    this.dress();
  }

  private dress(): void {
    const { width, height } = this.stage;
    const { eye } = this;
    const m = turn(eye);
    const [x, y] = project(eye, this.stage, 0, 0, this.stage.level);
    this.overlay.place(width, height, [m[0] / eye.scale, m[3] / eye.scale, 0, m[4] / eye.scale, x, y]);
    this.overlay.measure(this.bar && this.plate !== undefined, eye.scale, width, height, this.lamp.elevation);
    this.onchange?.();
  }

  // -------------------------------------------------------------------------------------------------------------
  // Size and speed
  // -------------------------------------------------------------------------------------------------------------

  private measure(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, this.solid ? 2 : 1, Math.sqrt(MOST_PIXELS / (width * height)));
    if (width === this.stage.width && height === this.stage.height && ratio === this.ratio) return;
    const before = this.home();
    this.stage = { ...this.stage, width, height };
    this.ratio = ratio;
    const after = this.home();
    // What filled the picture before fills it now.
    this.glide = undefined;
    this.eye = restrain({ ...this.eye, scale: (this.eye.scale * after.scale) / before.scale }, this.framed, this.stage, this.finest);
    this.gauge();
    this.wake(true);
  }

  /** Take the time of one picture and decide what this machine can afford. */
  private gauge(): void {
    this.finest = (this.plate?.relief.mmPerPixel ?? 0.05) / 7;
    if (!this.plate || this.lost) return;
    // Shaders that are still being built would be waited for: judge by the first frame instead.
    this.price = 0;
    if (!this.painter.ready()) return;
    const scene = this.scene(1);
    this.size(scene);
    const ms = Math.max(0.1, this.painter.cost(scene));
    this.price = ms;
    this.haste = Math.min(1, Math.max(0.3, Math.sqrt(FRAME / ms)));
    if (this.haste > 0.85) this.haste = 1;
    this.best = this.painter.refine ? 1 : Math.max(this.haste, Math.min(1, Math.sqrt(STILL / ms)));
  }

  // -------------------------------------------------------------------------------------------------------------
  // Hands
  // -------------------------------------------------------------------------------------------------------------

  private listen(): void {
    const { canvas } = this;
    const { signal } = this.listeners;
    const on = <K extends keyof HTMLElementEventMap>(type: K, act: (e: HTMLElementEventMap[K]) => void, passive = true): void =>
      canvas.addEventListener(type, act, { signal, passive });
    on('pointerdown', (e) => this.press(e));
    on('pointermove', (e) => this.move(e));
    on('pointerup', (e) => this.release(e, true));
    on('pointercancel', (e) => this.release(e, false));
    on('pointerleave', () => {
      if (this.follow === 'hover' && !this.held && this.fingers.size === 0) this.aim(this.rest, true);
    });
    on('contextmenu', (e) => e.preventDefault(), false);
    on('wheel', (e) => {
      e.preventDefault();
      this.touched = performance.now();
      const [x, y] = this.at(e);
      const lines = e.deltaMode === 1 ? 16 : 1;
      this.jump(zoomAbout(this.eye, this.stage, x, y, Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0016))))));
    }, false);
    on('dblclick', (e) => {
      const [x, y] = this.unproject(...this.at(e));
      if (this.onpick) return this.onpick(x, y, true);
      if (this.eye.scale < this.home().scale * 0.7) this.zoomTo();
      else this.zoomTo({ x: x - this.whole.w / 9, y: y - this.whole.h / 9, w: this.whole.w / 4.5, h: this.whole.h / 4.5 });
    });
    on('keydown', (e) => {
      if (this.key(e)) {
        e.preventDefault();
        this.touched = performance.now();
      }
    }, false);
    canvas.addEventListener('webglcontextlost', (e) => {
      // Without this the browser would not give the context back.
      e.preventDefault();
      this.lost = true;
    }, { signal });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.start(false);
      if (this.plate) this.painter.load(this.plate);
      this.wake(true);
    }, { signal });
    this.calm.addEventListener('change', () => this.wake(true), { signal });
    // Moving the window to a finer screen changes no sizes on the page.
    window.addEventListener('resize', () => this.measure(), { signal });
  }

  private at(e: MouseEvent): [number, number] {
    const box = this.canvas.getBoundingClientRect();
    return [((e.clientX - box.left) * this.stage.width) / Math.max(1, box.width), ((e.clientY - box.top) * this.stage.height) / Math.max(1, box.height)];
  }

  /** Follow the hand at once. */
  private jump(eye: Eye): void {
    this.stirred = performance.now();
    this.glide = undefined;
    this.eye = restrain(eye, this.framed, this.stage, this.finest);
    this.wake(true);
  }

  private carry(px: number, py: number): void {
    const place = placeUnder(px, py, this.stage.width, this.stage.height);
    this.aim(place, true);
    clearTimeout(this.dwell);
    this.dwell = window.setTimeout(() => {
      this.rest = place;
    }, DWELL);
  }

  private press(e: PointerEvent): void {
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.focus({ preventScroll: true });
    this.touched = performance.now();
    const [x, y] = this.at(e);
    this.fingers.set(e.pointerId, [x, y]);
    if (this.fingers.size > 1) {
      // A second finger: both together move the picture.
      this.drag = undefined;
      return;
    }
    const mouse = e.pointerType === 'mouse';
    const pan = mouse && (e.button === 1 || (e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey)));
    const tip = mouse && !pan && (e.button === 2 || this.follow === 'hover');
    this.drag = { kind: pan || (tip && !this.solid) ? 'pan' : tip ? 'turn' : 'lamp', id: e.pointerId, x, y, moved: 0 };
    this.wake();
  }

  private move(e: PointerEvent): void {
    const [x, y] = this.at(e);
    this.touched = performance.now();
    const finger = this.fingers.get(e.pointerId);
    if (!finger) {
      if (e.pointerType === 'mouse' && this.follow === 'hover' && !this.held && this.fingers.size === 0) this.carry(x, y);
      return;
    }
    if (this.fingers.size === 2) {
      const [, other] = [...this.fingers].find(([id]) => id !== e.pointerId)!;
      const spread = (p: [number, number]): number => Math.max(12, Math.sqrt((p[0] - other[0]) ** 2 + (p[1] - other[1]) ** 2));
      const from: [number, number] = [(finger[0] + other[0]) / 2, (finger[1] + other[1]) / 2];
      const to: [number, number] = [(x + other[0]) / 2, (y + other[1]) / 2];
      const eye = zoomAbout(this.eye, this.stage, from[0], from[1], spread(finger) / spread([x, y]));
      this.fingers.set(e.pointerId, [x, y]);
      return this.jump(this.shifted(eye, from, to));
    }
    this.fingers.set(e.pointerId, [x, y]);
    const { drag } = this;
    if (!drag || drag.id !== e.pointerId) return;
    drag.moved = Math.max(drag.moved, Math.abs(x - drag.x) + Math.abs(y - drag.y));
    // A hand never holds quite still: small movements are still a click.
    if (drag.moved < 5) return;
    if (drag.kind === 'lamp') this.carry(x, y);
    else if (drag.kind === 'pan') this.jump(this.shifted(this.eye, finger, [x, y]));
    else this.jump({ ...this.eye, pitch: this.eye.pitch + (y - finger[1]) * 0.3, yaw: this.eye.yaw + (x - finger[0]) * 0.3 });
  }

  /** The eye after the picture has been pulled from one pixel to another. */
  private shifted(eye: Eye, from: [number, number], to: [number, number]): Eye {
    const [ax, ay] = unproject(eye, this.stage, from[0], from[1], this.stage.level);
    const [bx, by] = unproject(eye, this.stage, to[0], to[1], this.stage.level);
    return { ...eye, x: eye.x + ax - bx, y: eye.y + ay - by };
  }

  private release(e: PointerEvent, clicked: boolean): void {
    this.fingers.delete(e.pointerId);
    const { drag } = this;
    if (drag?.id !== e.pointerId) return;
    this.drag = undefined;
    this.wake(true);
    if (!clicked || drag.moved >= 5) return;
    if (this.onpick) this.onpick(...this.unproject(drag.x, drag.y), false);
    else if (drag.kind === 'lamp') this.carry(drag.x, drag.y);
  }

  private key(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow) {
      const [x, y] = arrow as [number, number];
      if (e.shiftKey) this.jump({ ...this.eye, pitch: this.eye.pitch + y * 3, yaw: this.eye.yaw + x * 3 });
      else {
        // Left and right walk around the object, up and down raise and lower the lamp.
        const { azimuth, elevation } = lampAt(this.goal);
        this.light(azimuth + x * 5, Math.max(3, Math.min(90, elevation - y * 3)), true);
      }
      return true;
    }
    const middle: [number, number] = [this.stage.width / 2, this.stage.height / 2];
    switch (e.key) {
      case '+':
      case '=':
        this.go(zoomAbout(this.eye, this.stage, ...middle, 1 / 1.35), true);
        return true;
      case '-':
        this.go(zoomAbout(this.eye, this.stage, ...middle, 1.35), true);
        return true;
      case '0':
      case 'Home':
        this.zoomTo();
        return true;
      case 'l':
        this.held = !this.held;
        return true;
      default:
        return false;
    }
  }
}
