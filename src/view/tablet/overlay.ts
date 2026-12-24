/** What lies on the glass over the photograph: marks in register with the object, and the photographer's scale. */
import { DEG, dsin } from '../../kernel/index.ts';
import { exposure, film, LAMP, ROOM, ROOM_LEVEL } from './shade.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Greys and pigments of the card, linear light. */
const CARD: readonly (readonly [number, number, number])[] = [
  [0.86, 0.86, 0.85],
  [0.36, 0.36, 0.36],
  [0.09, 0.09, 0.09],
  [0.02, 0.02, 0.02],
  [0.36, 0.035, 0.025],
  [0.72, 0.42, 0.02],
  [0.05, 0.2, 0.06],
  [0.025, 0.05, 0.22],
];

/** The card lies beside the object and is lit by the same lamp. */
function shade(c: readonly number[], elevation: number): string {
  const power = exposure(dsin(elevation * DEG));
  const lit = power * dsin(elevation * DEG);
  return `rgb(${[0, 1, 2].map((k) => Math.round(255 * film(c[k]! * (LAMP[k]! * lit + ROOM[k]! * ROOM_LEVEL * Math.sqrt(power))))).join(', ')})`;
}

/** The round length in mm that comes nearest to `wish` from below: 1, 2 or 5 of something. */
export function roundLength(wish: number): number {
  const decade = 10 ** Math.floor(Math.log10(wish));
  const lead = wish / decade;
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * decade;
}

const label = (mm: number): string => (mm >= 1000 ? `${mm / 1000} m` : mm >= 10 ? `${mm / 10} cm` : `${mm} mm`);

export class Overlay {
  private readonly svg: SVGSVGElement;
  private readonly marks: SVGGElement;
  private readonly bar: SVGGElement;
  private shown = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.svg = document.createElementNS(SVG, 'svg');
    this.svg.setAttribute('aria-hidden', 'true');
    this.svg.style.cssText = 'position:absolute;pointer-events:none;overflow:hidden';
    this.marks = document.createElementNS(SVG, 'g');
    this.bar = document.createElementNS(SVG, 'g');
    this.svg.append(this.marks, this.bar);
    canvas.after(this.svg);
  }

  /** SVG content in object millimetres, or nothing. */
  set(content?: string | SVGElement): void {
    this.marks.replaceChildren();
    if (typeof content === 'string') this.marks.innerHTML = content;
    else if (content) this.marks.append(content);
  }

  /** Lay the overlay over the canvas; `matrix` takes object millimetres on the face to pixels of the page. */
  place(width: number, height: number, matrix: readonly number[]): void {
    const { style } = this.svg;
    style.left = `${this.canvas.offsetLeft + this.canvas.clientLeft}px`;
    style.top = `${this.canvas.offsetTop + this.canvas.clientTop}px`;
    this.svg.setAttribute('width', String(width));
    this.svg.setAttribute('height', String(height));
    this.marks.setAttribute('transform', `matrix(${matrix.map((v) => +v.toFixed(5)).join(' ')})`);
  }

  /** Scale bar with a small colour card at the lower left. `scale` in mm per pixel of the page. */
  measure(on: boolean, scale: number, width: number, height: number, elevation: number): void {
    const mm = roundLength(scale * Math.min(210, width * 0.36));
    const key = on ? `${mm} ${scale.toFixed(6)} ${height} ${elevation.toFixed(1)}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.bar.replaceChildren();
    if (!on) return;
    const x0 = 18;
    const y0 = height - 30;
    const wide = mm / scale;
    const box = (x: number, y: number, w: number, h: number, fill: string): void => {
      const r = document.createElementNS(SVG, 'rect');
      for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill })) r.setAttribute(k, typeof v === 'number' ? v.toFixed(2) : v);
      this.bar.append(r);
    };
    const [white, , , black] = CARD.map((c) => shade(c, elevation));
    // Blocks of a tenth in the first fifth, fifths after that, as on the scales of excavation photographs.
    box(x0 - 1, y0 - 1, wide + 2, 8, white!);
    for (const [from, to] of [[0, 0.1], [0.2, 0.4], [0.6, 0.8]] as const) box(x0 + from * wide, y0, (to - from) * wide, 6, black!);
    CARD.forEach((c, k) => box(x0 + k * 9, y0 + 11, 9, 7, shade(c, elevation)));
    const text = document.createElementNS(SVG, 'text');
    text.textContent = label(mm);
    for (const [k, v] of Object.entries({
      x: x0 + wide + 8, y: y0 + 7, fill: '#a8a79f', stroke: '#050505', 'stroke-width': '3', 'paint-order': 'stroke', 'font-size': '12', 'font-family': 'inherit',
    })) text.setAttribute(k, String(v));
    this.bar.append(text);
  }

  dispose(): void {
    this.svg.remove();
  }
}
