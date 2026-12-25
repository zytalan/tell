/** Makes objects ready to be shown, off the main thread where there are workers. */
import { handCopy } from './copy.ts';
import { makeRelief } from './relief.ts';
import { plateOf, render, type Picture, type Plate } from './software.ts';
import { solidOf } from './solid.ts';
import type { ObjectSpec } from './types.ts';

export interface Order {
  id: number;
  spec: ObjectSpec;
  max?: number;
  /** Not the object is wanted but the drawing an epigrapher makes of it. */
  drawing?: true;
  /** Nor the object, but a small photograph of it, so many pixels along its longer side. */
  picture?: number;
}

export type Delivery = { id: number; plate: Plate } | { id: number; drawing: string } | { id: number; picture: Picture } | { id: number; error: string };

/** A photograph for a list of finds: the usual light, the piece filling the frame, breadth and height as the piece has them. */
export function snapshot(spec: ObjectSpec, size: number): Picture {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < spec.outline.length; i += 2) {
    [x0, x1] = [Math.min(x0, spec.outline[i]! * spec.width), Math.max(x1, spec.outline[i]! * spec.width)];
    [y0, y1] = [Math.min(y0, spec.outline[i + 1]! * spec.height), Math.max(y1, spec.outline[i + 1]! * spec.height)];
  }
  const [w, h] = [Math.max(1, x1 - x0), Math.max(1, y1 - y0)];
  const long = Math.max(w, h);
  const [width, height] = [w, h].map((x) => Math.max(Math.round(size * 0.42), Math.round((size * x) / long))) as [number, number];
  // The relief a little finer than the picture: strokes would run together else.
  return render(plateOf(makeRelief(spec, { max: Math.round(size * 1.6) })), { width, height, azimuth: 312, elevation: 26, mode: 'photo' });
}

/** Everything `ObjectView.show` needs, computed on the spot. `max` is the longest side of the height field in pixels. */
export function finish(spec: ObjectSpec, max?: number): Plate {
  const plate = plateOf(makeRelief(spec, max === undefined ? {} : { max }));
  plate.solid = solidOf(plate.relief);
  return plate;
}

/** All buffers of a plate, to be handed over to another thread instead of copied. */
export function buffersOf(plate: Plate): ArrayBuffer[] {
  const { relief: r, height, slope, solid } = plate;
  const views: ArrayBufferView[] = [r.height, r.mask, r.albedo, r.roughness, r.ink, r.metal, r.sky, ...[...height, ...slope, ...(solid?.net ?? [])].map((l) => l.data)];
  if (solid) views.push(solid.coat, solid.stuff, solid.wall);
  return [...new Set(views.map((v) => v.buffer as ArrayBuffer))];
}

export class Workshop {
  private readonly worker: Worker | undefined;
  private readonly waiting = new Map<number, { done: (x: Plate | string | Picture) => void; failed: (error: Error) => void }>();
  private count = 0;

  constructor() {
    if (typeof Worker === 'undefined') return;
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<Delivery>) => {
      const order = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if ('plate' in data) order?.done(data.plate);
      else if ('drawing' in data) order?.done(data.drawing);
      else if ('picture' in data) order?.done(data.picture);
      else order?.failed(new Error(data.error));
    };
    this.worker.onerror = (e) => {
      for (const { failed } of this.waiting.values()) failed(new Error(e.message || 'The worker did not start.'));
      this.waiting.clear();
    };
  }

  /** Orders are worked off one after the other. */
  make(spec: ObjectSpec, max?: number): Promise<Plate> {
    if (!this.worker) return Promise.resolve().then(() => finish(spec, max));
    return this.order({ spec, ...(max === undefined ? {} : { max }) }) as Promise<Plate>;
  }

  /** The hand copy of an object, as SVG. */
  draw(spec: ObjectSpec): Promise<string> {
    if (!this.worker) return Promise.resolve().then(() => handCopy(spec));
    return this.order({ spec, drawing: true }) as Promise<string>;
  }

  /** A small photograph, `size` pixels along its longer side. */
  snap(spec: ObjectSpec, size: number): Promise<Picture> {
    if (!this.worker) return Promise.resolve().then(() => snapshot(spec, size));
    return this.order({ spec, picture: size }) as Promise<Picture>;
  }

  private order(what: Omit<Order, 'id'>): Promise<Plate | string | Picture> {
    const id = ++this.count;
    return new Promise((done, failed) => {
      this.waiting.set(id, { done, failed });
      this.worker!.postMessage({ id, ...what } satisfies Order);
    });
  }

  dispose(): void {
    this.worker?.terminate();
    for (const { failed } of this.waiting.values()) failed(new Error('The workshop has closed.'));
    this.waiting.clear();
  }
}
