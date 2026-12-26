/**
 * Contract of the ruin stage: `makeRuins(planet, history, corpus) -> Ruins`.
 *
 * What two thousand years and everything before them did to the towns and their papers. Like the corpus it works on demand:
 * a site is made when somebody asks for it, and it does not matter which was asked for first.
 *
 * Three words that are kept apart: a *stratum* is a stretch of time and what it left all over the site, a *layer* is what is
 * left of it in one square, a *cut* is a hole somebody dug from one stratum down into older ones.
 */
import type { CommId, ConceptId, EventId, PersonId, PolityId, SettlementId } from '../history/types.ts';
import type { CellId } from '../planet/types.ts';
import type { Glyph, SignToken } from '../script/types.ts';
import type { DocId, Support } from '../text/types.ts';
import type { Form, LectId } from '../tongue/types.ts';
import type { ObjectSpec } from '../view/tablet/types.ts';

/** The site of a town has the number of the town. */
export type SiteId = SettlementId;
/** Number of the document * 32 + number of the piece, wherever the piece lies. */
export type FindId = number;
export type WareId = number;
/** Square of the plan: `y * w + x`. */
export type Square = number;

/** All methods are pure and cached. */
export interface Ruins {
  site(id: SiteId): Site;
  /** Everything one team digs through in one square. */
  trench(id: SiteId, square: Square): Trench;
  /** All inscribed pieces that lie in the site, in the order of their numbers. */
  finds(id: SiteId): readonly Find[];
  find(id: FindId): Find | undefined;
  /** What became of a document, for the end of the game: "the only copy went into a lime kiln in 5120". */
  fate(doc: DocId): Fate;
  ware(id: WareId): Ware;
  /** The piece as the renderer wants it. Pieces of one document share their `seed`, size and marks, so their breaks fit. */
  objectSpec(find: Find): ObjectSpec;
  /** The signs that stood on this piece or at its edge, and how much of each can still be made out. */
  signs(find: Find): SeenSign[];
}

// ---------------------------------------------------------------------------------------------------------------
// Sites
// ---------------------------------------------------------------------------------------------------------------

/** What houses were built of, and so what the mound is made of. */
export type Fabric = 'brick' | 'stone' | 'daub' | 'timber';

export interface Site {
  id: SiteId;
  settlement: SettlementId;
  cell: CellId;
  /** Present-day state. */
  state: 'mound' | 'ruins' | 'under-silt' | 'under-sea' | 'under-sand' | 'under-town' | 'in-forest' | 'eroded';
  /** Height of the mound in metres and extent in hectares. */
  height: number;
  area: number;
  fabric: Fabric;
  /** Year in which the last people went away. */
  left: number;
  /** Top to bottom. */
  strata: Stratum[];
  plan: SitePlan;
  /** Metres of each stratum in each square as it lies today, strata x squares. 0 where the stratum is missing. */
  thickness: Float32Array;
  /** 0..1 traces of burning, strata x squares. */
  ash: Float32Array;
  /** Height of the untouched ground under each square, in metres above the river, the sea or the lowest square. */
  ground: Float32Array;
  /** Surface survey: what a week of walking over it would tell. */
  surface: { periods: { stratum: number; sherds: number }[]; wares: { ware: WareId; sherds: number }[]; glyphs: boolean };
}

/** Why a stratum formed. */
export type Cause =
  /** People lived there. */
  | 'life'
  | 'sack'
  | 'raid'
  /** A lamp, an oven: nobody meant it. */
  | 'fire'
  | 'quake'
  | 'river'
  | 'eruption'
  /** Walls that fell when nobody mended them any more. */
  | 'decay'
  | 'rain'
  | 'wind'
  | 'sea'
  | 'ground';

export interface Stratum {
  /** Excavator's label is given by the player; this is the index from the top, 0 = topsoil. */
  index: number;
  kind: 'topsoil' | 'occupation' | 'destruction' | 'abandonment' | 'flood' | 'ashfall' | 'drift' | 'natural';
  cause: Cause;
  /** Years during which it formed. */
  from: number;
  to: number;
  /** Metres, on average over the squares that have it, and how many have it. */
  thickness: number;
  squares: number;
  people: CommId | -1;
  polity: PolityId | -1;
  /** 0..1 share of its squares with traces of burning. */
  ash: number;
  event?: EventId;
  /** Pottery assemblage: shares of ware types, for seriation. The largest first. */
  wares: { ware: WareId; share: number }[];
}

export type QuarterKind =
  | 'palace'
  | 'temple'
  | 'archive'
  | 'granary'
  | 'houses'
  /** Foreign traders. */
  | 'merchants'
  | 'market'
  | 'workshops'
  | 'street'
  | 'wall'
  | 'gate'
  | 'cemetery'
  | 'dump'
  | 'harbour'
  | 'open';

export interface Quarter {
  kind: QuarterKind;
  from: number;
  to: number;
  /** `Work.id` within the settlement, for what the history knows as a building. */
  work?: number;
  /** Who lived there, where they were not the people of the town. */
  people?: CommId;
}

/** Town plan on a square grid of 20 m squares; x to the east, y to the south. */
export interface SitePlan {
  w: number;
  h: number;
  /** Per stratum and square (strata x squares) the index of its quarter in `quarters`, or -1 outside the town. */
  squares: Int16Array;
  quarters: Quarter[];
  /** 0 land, 1 river, 2 sea, as it was when people lived there. */
  water: Uint8Array;
}

export type Soil =
  | 'topsoil'
  /** Sun-dried brick gone back to earth. */
  | 'brick earth'
  | 'house earth'
  | 'trodden earth'
  | 'rubbish'
  | 'burnt debris'
  | 'fallen walls'
  | 'rubble'
  | 'clean fill'
  | 'river silt'
  | 'sea sand'
  | 'blown sand'
  | 'slope wash'
  | 'volcanic ash'
  | 'virgin soil';

/** What lies on a floor. */
export interface Thing {
  thing: ConceptId;
  count: number;
  state: 'in place' | 'smashed' | 'burnt' | 'melted' | 'scattered' | 'crushed' | 'worn out' | 'lost' | 'buried' | 'unfinished' | 'stacked';
  /** One plain sentence, where the way it lies tells something. */
  note?: string;
}

/** What is left of a stratum in one square. */
export interface Layer {
  stratum: number;
  /** Metres below the present surface of the square. */
  top: number;
  bottom: number;
  soil: Soil;
  ash: number;
  /** Index into `plan.quarters`, or -1. */
  quarter: number;
  /** Floors one above the other. */
  floors: number;
  things: Thing[];
  sherds: { ware: WareId; count: number }[];
  finds: FindId[];
}

/** A hole. Its fill has the age of the stratum it was dug from and may hold what is older. */
export interface Cut {
  kind: 'pit' | 'well' | 'foundation' | 'grave' | 'robbers' | 'burrow';
  square: Square;
  year: number;
  /** Stratum it was dug from, and the lowest one it reached. */
  from: number;
  to: number;
  /** Metres from its rim. */
  depth: number;
  /** Share of the square it takes. */
  share: number;
}

export interface Trench {
  site: SiteId;
  square: Square;
  /** Top to bottom. */
  layers: Layer[];
  cuts: Cut[];
}

/** A kind of pottery. Styles come, spread along the roads and go. */
export interface Ware {
  id: WareId;
  /** The people whose potters began it. */
  comm: CommId;
  from: number;
  /** Year in which it was most common, and in which the last was made. */
  peak: number;
  to: number;
  shape: 'bowl' | 'cup' | 'jar' | 'jug' | 'beaker' | 'dish' | 'flask' | 'cooking pot';
  colour: 'buff' | 'red' | 'grey' | 'black' | 'brown' | 'white';
  finish: 'plain' | 'burnished' | 'slipped' | 'painted' | 'combed' | 'stamped' | 'incised';
  motif?: 'bands' | 'waves' | 'triangles' | 'spirals' | 'nets' | 'dots' | 'leaves' | 'birds';
  /** Table ware, which follows fashion and travels; the rest is made in every village. */
  fine: boolean;
}

// ---------------------------------------------------------------------------------------------------------------
// Finds
// ---------------------------------------------------------------------------------------------------------------

/** How a piece got to where it lies: what moved it last. What came from another town has that in its `Fate` as well, wherever it was dug up again. */
export type Displacement =
  /** Where it was kept or stood when the place was destroyed or left. */
  | 'no'
  /** Thrown out with the rubbish of its time. */
  | 'dump'
  /** Under a later floor, with the earth brought for it. */
  | 'fill'
  /** Turned up by a later pit or trench. */
  | 'pit'
  /** One piece of several, brought up into the topsoil by foxes, roots and ploughs. The rest lies below it. */
  | 'burrow'
  /** Built into a later wall. */
  | 'reused'
  | 'heirloom'
  /** Brought from another town. */
  | 'booty'
  /** Washed down the slope. */
  | 'fallen';

/** One physical piece as it lies in the ground. A broken document is several finds. */
export interface Find {
  id: FindId;
  doc: DocId;
  site: SiteId;
  /** Layer it lies in. Usually the layer of its time, unless a pit or a later builder moved it. */
  stratum: number;
  displaced: Displacement;
  square: Square;
  /** Metres from the north-west corner of the square. */
  x: number;
  y: number;
  support: Support;
  /** Piece `part` of `parts`. */
  part: number;
  parts: number;
  /** Outline of the piece on the face of the object, in object coordinates 0..1. */
  outline: number[];
  /** It went through a fire, which is why clay lasts. */
  burnt: boolean;
  /** 0..1, general wear of the surface. */
  wear: number;
  /**
   * Local damage: circles in object coordinates (radius in shares of the shorter side) with a severity, 1 = surface gone. What
   * was chiselled out with a purpose is in `erased`; `objectSpec` knows where that stood.
   */
  scars: { x: number; y: number; r: number; severity: number; cause: 'flake' | 'burn' | 'chisel' | 'root' | 'salt' | 'plough' }[];
  /** Persons whose names were struck from it, and by whom. */
  erased: { person: PersonId; by: PersonId; year: number }[];
}

/** How a document ended. */
export interface Fate {
  doc: DocId;
  end:
    | 'found' // some of it lies in the ground
    | 'remade' // clay wetted and used again
    | 'thrown away'
    | 'burnt'
    | 'melted'
    | 'lime' // stone burnt for mortar
    | 'broken up' // stone cut to size for a wall
    | 'taken along'
    | 'carried off'
    | 'dissolved'
    | 'rotted'
    | 'washed away'
    | 'under the plough'; // stood in the fields
  year: number;
  /** Town it ended in. */
  at: SettlementId;
  event?: EventId;
  /** The sack in which it was carried off, for what ended in another town than its own. */
  taken?: EventId;
  pieces: FindId[];
}

/** A sign on a piece, with what a sharp eye under a good lamp could make of it. */
export interface SeenSign {
  /** Which of the versions of the text, which line, which place in the line, counted as it was read. */
  version: number;
  line: number;
  nth: number;
  /** The truth. Not for the player. */
  token: SignToken;
  glyph: Glyph;
  /** Box in millimetres on the whole object. */
  x: number;
  y: number;
  size: number;
  /** 0 gone, below 0.4 a guess, 1 clear. */
  legible: number;
}

// ---------------------------------------------------------------------------------------------------------------
// The concession and the questions
// ---------------------------------------------------------------------------------------------------------------

export interface Concession {
  centre: CellId;
  /** Kilometres. */
  radius: number;
  sites: SiteId[];
  /** 0..1, and below `GOOD_ENOUGH` the game asks for another seed. */
  score: number;
  /** What was looked for, how much of it there is (0..1), and in words. */
  reasons: { what: string; mark: number; note: string }[];
}

export type QuestionKind =
  | 'who-burned'
  | 'who-before'
  | 'which-list'
  | 'when'
  | 'script-origin'
  | 'mother-tongue'
  | 'related'
  | 'same-god'
  | 'where-from'
  | 'kin'
  | 'the-end'
  | 'the-story';

/** Something in the world that speaks for the answer. */
export type Witness =
  | { t: 'find'; find: FindId; site: SiteId; says: string }
  | { t: 'layer'; site: SiteId; stratum: number; square?: Square; says: string }
  | { t: 'name'; site: SiteId; says: string }
  | { t: 'word'; lect: LectId; says: string };

export interface Question {
  kind: QuestionKind;
  /** As the Institute puts it. Places are named by site number: `{site:170}`. */
  text: string;
  /** For 'when' the answer is a year and `options` are spans. */
  options: string[];
  answer: number;
  /** Whether one has to be able to read to answer it. */
  reading: boolean;
  /** Independent ways to the answer, each a list of witnesses that suffices by itself. */
  ways: { how: string; witnesses: Witness[] }[];
}

/** Words of a language that has since fallen silent, as a visitor wrote them down. */
export interface FieldNotebook {
  lect: LectId;
  comm: CommId;
  year: number;
  /** Year in which the last speaker died. */
  lost: number;
  /** Where the visitor sat. */
  cell: CellId;
  /** What this recorder does not hear or writes in a way of his own. */
  habits: { id: string; note: string }[];
  /** `topic` is a heading of the notebook. `heard` is what stands there, `form` what was said. */
  words: { topic: string; concept: ConceptId; heard: Form; form: Form }[];
}
