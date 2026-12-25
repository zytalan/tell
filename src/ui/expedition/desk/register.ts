/**
 * Where the drawings of a piece lie on its photograph. The desk measures in heights of a line, the camera in millimetres of the whole
 * object; the marks of the object tell how the two go together.
 */
import type { Evidence, PieceId, SpecimenId } from '../../../desk/types.ts';
import { bounds } from '../../../script/draw.ts';
import type { ObjectSpec } from '../../../view/tablet/types.ts';

export type Box = [x0: number, y0: number, x1: number, y1: number];

/** Boxes in millimetres of every drawing of a piece. */
export function boxesOn(spec: ObjectSpec, e: Evidence, piece: PieceId): Map<SpecimenId, Box> {
  const out = new Map<SpecimenId, Box>();
  const marks = spec.marks.map((m) => {
    const b = bounds(m.glyph);
    return { x: m.x + ((b.x0 + b.x1) / 2) * m.size, y: m.y + ((b.y0 + b.y1) / 2) * m.size, size: m.size };
  });
  const units = [...new Set(marks.map((m) => m.size))].filter((u) => u > 0);
  for (const block of e.pieces[piece]?.blocks ?? []) {
    const ids = block.lines.flat();
    // The unit is the size of the middle mark of the block: that size with which most drawings come to lie on a mark.
    const some = ids.filter((_, i) => i % Math.ceil(ids.length / 12) === 0).map((id) => e.specimens[id]!.box);
    let best = units[0] ?? 1;
    let least = Infinity;
    for (const u of units) {
      let far = 0;
      for (const b of some) {
        const [x, y] = [((b.x0 + b.x1) / 2) * u, ((b.y0 + b.y1) / 2) * u];
        let near = 1;
        for (const m of marks) near = Math.min(near, Math.hypot(m.x - x, m.y - y) / m.size);
        far += near;
      }
      if (far < least) [best, least] = [u, far];
    }
    for (const id of ids) {
      const { x0, y0, x1, y1 } = e.specimens[id]!.box;
      out.set(id, [Math.min(x0, x1) * best, Math.min(y0, y1) * best, Math.max(x0, x1) * best, Math.max(y0, y1) * best]);
    }
  }
  return out;
}

/** The part of the object that is left, in millimetres. */
export function reachOf(spec: Pick<ObjectSpec, 'outline' | 'width' | 'height'>): Box {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < spec.outline.length; i += 2) {
    [x0, x1] = [Math.min(x0, spec.outline[i]! * spec.width), Math.max(x1, spec.outline[i]! * spec.width)];
    [y0, y1] = [Math.min(y0, spec.outline[i + 1]! * spec.height), Math.max(y1, spec.outline[i + 1]! * spec.height)];
  }
  return [x0, y0, x1, y1];
}
