/**
 * Signs as an epigrapher draws them: one pen, one breadth of line, whatever they were cut into. A drawing is turned into a path once
 * and kept; the standard drawing of a type is a symbol, so that lists of thousands of signs are only references to it.
 */
import { Component } from 'preact';
import type { Evidence, SpecimenId, TypeId } from '../../../desk/types.ts';
import { bounds, toPath } from '../../../script/draw.ts';
import type { Glyph } from '../../../script/types.ts';
import { desk } from '../play.ts';
import { script, typeName } from './state.ts';

const paths = new WeakMap<Glyph, string>();
export function pathOf(g: Glyph): string {
  let d = paths.get(g);
  if (d === undefined) paths.set(g, (d = toPath(g, 100)));
  return d;
}

/** From where to where the ink goes, in heights. The scribe's spacing is left out: here words are parted by the page. */
const reaches = new WeakMap<Glyph, [x0: number, x1: number]>();
export function reachOfInk(g: Glyph): [x0: number, x1: number] {
  let r = reaches.get(g);
  if (!r) {
    const b = g.strokes.length > 0 ? bounds(g) : { x0: 0, x1: g.width };
    // A single upright stroke is a sign too, and wants a little air.
    const air = Math.max(0.02, (0.2 - (b.x1 - b.x0)) / 2);
    reaches.set(g, (r = [b.x0 - air, b.x1 + air]));
  }
  return r;
}

/** Breadth of the pen in hundredths of the height: a large drawing is not made with a thicker pen, or hardly. */
const pen = (size: number): number => Math.round(1000 * (0.85 / size + 0.021)) / 10;

interface DrawnProps {
  d?: string;
  /** Number of a type whose symbol is meant instead of a drawing of its own. */
  of?: TypeId;
  /** The part of the drawing that is shown, in heights. */
  x0: number;
  x1: number;
  size: number;
  faint?: boolean;
}
/** Never drawn anew while it stays the same sign in the same size: values change under it a hundred times. */
class Drawn extends Component<DrawnProps> {
  override shouldComponentUpdate(next: DrawnProps): boolean {
    const { props } = this;
    return next.d !== props.d || next.of !== props.of || next.size !== props.size || next.faint !== props.faint || next.x0 !== props.x0 || next.x1 !== props.x1;
  }
  override render() {
    const { d, of, x0, x1, size, faint } = this.props;
    return (
      <svg class={`ink${faint ? ' faint' : ''}`} width={Math.round((x1 - x0) * size * 10) / 10} height={size} viewBox={`${Math.round(x0 * 1000) / 10} -4 ${Math.round((x1 - x0) * 1000) / 10} 108`} stroke-width={pen(size)} aria-hidden="true">
        {of === undefined ? <path d={d} /> : <use href={`#t${of}`} />}
      </svg>
    );
  }
}

/** One drawing, as this scribe made it. Where nothing is left there is a hatched gap, as in every edition. */
export function Ink({ e, id, size }: { e: Evidence; id: SpecimenId; size: number }) {
  const { glyph, legibility } = e.specimens[id]!;
  if (glyph.strokes.length === 0) return <span class="gone" style={{ height: `${size}px`, width: `${Math.round(size * 0.62)}px` }} title="Nothing is left of this sign" />;
  const [x0, x1] = reachOfInk(glyph);
  return <Drawn d={pathOf(glyph)} x0={x0} x1={x1} size={size} faint={legibility < 0.4} />;
}

/** The standard drawing of a type. */
export function Sign({ type, size }: { type: TypeId; size: number }) {
  const d = desk.value;
  const t = d?.signs.types[type];
  if (!d || !t) return <span class="gone" style={{ height: `${size}px`, width: `${Math.round(size * 0.62)}px` }} />;
  const { glyph } = d.evidence.specimens[t.best]!;
  // Only the script at hand is laid out as symbols; a sign of another one brings its own drawing.
  const [x0, x1] = reachOfInk(glyph);
  return t.script === script.value?.script ? <Drawn of={type} x0={x0} x1={x1} size={size} /> : <Drawn d={pathOf(glyph)} x0={x0} x1={x1} size={size} />;
}

/** How large a drawing was made, in the measure of its box. */
function madeAt(e: Evidence, id: SpecimenId): number {
  const { glyph, box } = e.specimens[id]!;
  const b = bounds(glyph);
  return Math.max(box.x1 - box.x0, box.y1 - box.y0) / Math.max(0.01, b.x1 - b.x0, b.y1 - b.y0);
}

const lines = new WeakMap<object, number>();
/** The height of a line of writing in that measure. Figures are made of smaller signs, and there can be more of them than of all others. */
function lineOf(e: Evidence, id: SpecimenId): number {
  const { piece, block } = e.specimens[id]!;
  const b = e.pieces[piece]!.blocks[block]!;
  let h = lines.get(b);
  if (h === undefined) {
    const all = b.lines.flat().filter((x) => e.specimens[x]!.glyph.strokes.length > 0).map((x) => madeAt(e, x)).sort((x, y) => x - y);
    lines.set(b, (h = all[Math.floor(all.length * 0.85)] ?? 1));
  }
  return h;
}

interface Heap {
  /** Height of the line in the measure of the box. */
  line: number;
  parts: { d: string; x: number; y: number; k: number }[];
  box: [x0: number, y0: number, x1: number, y1: number];
}
const heaps = new WeakMap<readonly SpecimenId[], Heap | null>();

/**
 * The strokes of a figure as they lie on the clay, three over each other or five in two rows: so one sees at a glance how many there
 * are. Null where they stand in a row of their own, one below the other down a column.
 */
function heapOf(e: Evidence, ids: readonly SpecimenId[]): Heap | null {
  let h = heaps.get(ids);
  if (h !== undefined) return h;
  h = null;
  const all = ids.map((id) => e.specimens[id]!);
  if (all.every((s) => s.glyph.strokes.length > 0)) {
    const box: Heap['box'] = [Math.min(...all.map((s) => s.box.x0)), Math.min(...all.map((s) => s.box.y0)), Math.max(...all.map((s) => s.box.x1)), Math.max(...all.map((s) => s.box.y1))];
    const line = lineOf(e, ids[0]!);
    if (box[3] - box[1] <= 1.4 * line)
      h = {
        line,
        box,
        parts: all.map((s) => {
          const b = bounds(s.glyph);
          const k = madeAt(e, s.id);
          return { d: pathOf(s.glyph), k, x: (s.box.x0 + s.box.x1) / 2 - ((b.x0 + b.x1) / 2) * k, y: (s.box.y0 + s.box.y1) / 2 - ((b.y0 + b.y1) / 2) * k };
        }),
      };
  }
  heaps.set(ids, h);
  return h;
}

/** A figure, all of its strokes in one drawing; undefined where they had better stand side by side. */
export function figureDrawn(e: Evidence, ids: readonly SpecimenId[], types: readonly TypeId[], size: number) {
  const h = heapOf(e, ids);
  if (!h) return undefined;
  const [x0, y0, x1, y1] = h.box;
  // It stands as high in the line as it did on the clay, and never higher than the line.
  const tall = Math.max(h.line, y1 - y0);
  const px = size / tall;
  const air = 0.05 * h.line;
  const [w, top] = [Math.max(0.12 * h.line, x1 - x0) + 2 * air, y0 - (tall - (y1 - y0)) / 2];
  // In hundredths of a line, as all other drawings.
  const to = 100 / h.line;
  return (
    <svg class="heap" width={Math.round(w * px * 10) / 10} height={size} viewBox={`${(x0 - air) * to} ${top * to - 4} ${w * to} ${tall * to + 8}`} aria-hidden="true">
      {h.parts.map((p, i) => (
        <g key={i} class={`s${types[i]}`} data-s={types[i]! < 0 ? undefined : types[i]} data-i={i} transform={`translate(${p.x * to} ${p.y * to}) scale(${(p.k * to) / 100})`}>
          <path class="ink" d={p.d} stroke-width={pen(size) / Math.max(0.05, (p.k * to) / 100)} />
        </g>
      ))}
    </svg>
  );
}

/** The symbols of one script. The desk lays out those of the script at hand, and those of others when they are wanted. */
class Symbols extends Component<{ script: number; types: readonly { id: TypeId; glyph: Glyph }[] }> {
  override shouldComponentUpdate(next: { script: number; types: readonly { id: TypeId; glyph: Glyph }[] }): boolean {
    return next.types !== this.props.types;
  }
  override render() {
    return (
      <svg class="symbols" width="0" height="0" aria-hidden="true">
        <defs>
          {this.props.types.map((t) => (
            <path key={t.id} id={`t${t.id}`} d={pathOf(t.glyph)} />
          ))}
        </defs>
      </svg>
    );
  }
}

let last: { signs: unknown; script: number; types: { id: TypeId; glyph: Glyph }[] } | undefined;
export function SymbolsAtHand() {
  const d = desk.value;
  const s = script.value;
  if (!d || !s) return null;
  if (last?.signs !== d.signs || last.script !== s.script) last = { signs: d.signs, script: s.script, types: d.signs.types.flatMap((t) => (t.script === s.script && t.members.length > 0 ? [{ id: t.id, glyph: d.evidence.specimens[t.best]!.glyph }] : [])) };
  return <Symbols script={last.script} types={last.types} />;
}

/** A sentence in which signs are named ("A 37") with the signs drawn in the place of their names. */
export function Prose({ text, size = 20 }: { text: string; size?: number }) {
  const d = desk.value;
  if (!d) return <>{text}</>;
  const names = namesOf(d.signs.types);
  return (
    <>
      {text.split(/(\b[A-Z]{1,2} \d+\b)/).map((part, i) => {
        const type = i % 2 === 1 ? names.get(part) : undefined;
        return type === undefined ? part : <span key={i} class={`named s${type}`} title={typeName(type)}><Sign type={type} size={size} /></span>;
      })}
    </>
  );
}

const byName = new WeakMap<object, Map<string, TypeId>>();
function namesOf(types: readonly { id: TypeId; name: string; members: readonly unknown[] }[]): Map<string, TypeId> {
  let m = byName.get(types);
  if (!m) byName.set(types, (m = new Map(types.flatMap((t) => (t.members.length > 0 ? [[t.name, t.id] as const] : [])))));
  return m;
}
