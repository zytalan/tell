/**
 * Contract of the ruin stage: `makeRuins(planet, history, corpus, options, report) -> Ruins`.
 *
 * What two thousand years and everything before them did to the towns and their papers.
 */
import type { CommId, EventId, PolityId, SettlementId } from '../history/types.ts';
import type { CellId } from '../planet/types.ts';
import type { DocId, Support } from '../text/types.ts';

export type SiteId = number;
export type FindId = number;

export interface Ruins {
  readonly sites: Site[];
  readonly finds: Find[];
}

export interface Site {
  id: SiteId;
  settlement: SettlementId;
  cell: CellId;
  /** Present-day state. */
  state: 'mound' | 'ruins' | 'under-silt' | 'under-sea' | 'under-sand' | 'under-town' | 'in-forest' | 'eroded';
  /** Height of the mound in metres and extent in hectares. */
  height: number;
  area: number;
  /** Top to bottom. */
  strata: Stratum[];
  plan: SitePlan;
  /** Surface survey: what a week of walking over it would tell. */
  surface: { periods: { stratum: number; sherds: number }[]; glyphs: boolean };
}

export interface Stratum {
  /** Excavator's label is given by the player; this is the index from the top, 0 = topsoil. */
  index: number;
  kind: 'topsoil' | 'occupation' | 'destruction' | 'abandonment' | 'flood' | 'fill' | 'natural';
  /** Years during which it formed. */
  from: number;
  to: number;
  /** Metres. */
  thickness: number;
  people: CommId | -1;
  polity: PolityId | -1;
  /** 0..1 traces of burning. */
  ash: number;
  event?: EventId;
  /** Pottery assemblage: shares of ware types, for seriation. */
  wares: { ware: number; share: number }[];
}

/** Town plan on a square grid of 20 m squares. */
export interface SitePlan {
  w: number;
  h: number;
  /** Per square: which quarter it belongs to in each occupation stratum (index into `quarters`), or -1. */
  squares: Int16Array;
  quarters: { kind: 'palace' | 'temple' | 'houses' | 'market' | 'workshops' | 'gate' | 'cemetery' | 'dump' | 'harbour' | 'open'; work?: number }[];
}

/** One physical piece as it lies in the ground. A broken document is several finds. */
export interface Find {
  id: FindId;
  doc: DocId;
  site: SiteId;
  /** Layer it lies in. Usually the layer of its time, unless a pit or a later builder moved it. */
  stratum: number;
  displaced: 'no' | 'pit' | 'reused' | 'heirloom' | 'fallen';
  square: number;
  support: Support;
  /** Piece `part` of `parts`. */
  part: number;
  parts: number;
  /** Outline of the piece on the face of the object, in object coordinates 0..1. */
  outline: number[];
  /** 0..1, general wear of the surface. */
  wear: number;
  /** Local damage: circles in object coordinates with a severity, 1 = surface gone. */
  scars: { x: number; y: number; r: number; severity: number; cause: 'flake' | 'burn' | 'chisel' | 'root' | 'salt' | 'plough' }[];
}
