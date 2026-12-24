/**
 * The object under the light. An `ObjectSpec` says what was made and what happened to it; `makeRelief` turns it into a
 * height field with colours; the renderers light that field; `handCopy` draws what an epigrapher would publish.
 *
 * Object coordinates are millimetres from the top left corner of the whole, unbroken object, x to the right and y down.
 */
import type { Find } from '../../ruin/types.ts';
import type { Glyph, Tool } from '../../script/types.ts';
import type { Support } from '../../text/types.ts';

export interface Mark {
  glyph: Glyph;
  /** Top left corner of the sign's box in millimetres. */
  x: number;
  y: number;
  /** Height of the box in millimetres. */
  size: number;
  /** Degrees clockwise about the middle of the box. */
  angle: number;
  tool: Tool;
  /** Deepest cut in millimetres. Negative depth stands up from the surface, as on coins. Ink ignores it. */
  depth: number;
}

export interface Rule {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  depth: number;
}

export type Scar = Find['scars'][number];

/** What the object is made of. */
export type Fabric =
  | 'clay'
  | 'pottery'
  | 'limestone'
  | 'sandstone'
  | 'basalt'
  | 'diorite'
  | 'carnelian'
  | 'lapis'
  | 'chalcedony'
  | 'haematite'
  | 'steatite'
  | 'bronze'
  | 'lead'
  | 'silver'
  | 'gold'
  | 'bone'
  | 'wood'
  | 'papyrus'
  | 'skin'
  | 'leaf';

export interface ObjectSpec {
  support: Support;
  /**
   * Identity of the whole object, not of the piece: fragments of one object share it, and then their broken edges fit
   * and their clay matches.
   */
  seed: string;
  /** Size of the whole object in millimetres. */
  width: number;
  height: number;
  /** Outline of the piece, x0, y0, x1, y1, ... in 0..1 of width and height. Sides that lie on the object's own edge are intact. */
  outline: number[];
  marks: Mark[];
  /** 0 as made, 1 the skin of the object is gone. */
  wear: number;
  /** Positions in 0..1 of width and height, radii in 0..1 of the shorter side. */
  scars: Scar[];
  /** Guide lines and column rulings. */
  rules?: Rule[];
  /** Overrides the substance usual for the support, for callers who know the local geology. */
  fabric?: Fabric;
}

export interface Relief {
  support: Support;
  fabric: Fabric;
  w: number;
  h: number;
  mmPerPixel: number;
  /** Object coordinates of the outer corner of pixel (0, 0). The field is cropped to the piece and has a small margin. */
  x0: number;
  y0: number;
  /** Millimetres above the cloth the object lies on. */
  height: Float32Array;
  /** Coverage: 0 cloth, 255 object. */
  mask: Uint8Array;
  /** sRGB, three bytes per pixel. */
  albedo: Uint8Array;
  /** 0 mirror, 255 chalk. */
  roughness: Uint8Array;
  /** Ink or soot still on the surface. Already mixed into `albedo`; kept apart for infrared views. */
  ink: Uint8Array;
  /** Bare metal: `albedo` then colours the reflection instead of the diffuse light. */
  metal: Uint8Array;
  /** Share of an overcast sky that each point can see. */
  sky: Uint8Array;
  /** Cracks as lines in object coordinates, with their width in mm where they begin; they taper to nothing. */
  cracks: { pts: number[]; width: number }[];
}
