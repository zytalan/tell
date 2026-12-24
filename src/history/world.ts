/**
 * The state of the simulation while it runs. The records that leave the stage (`types.ts`) are filled in as things
 * happen; the objects here point to them through `rec` and carry what only the simulation needs to know.
 */
import { Rng, hash01, type PathPart } from '../kernel/index.ts';
import type { CellId, Planet } from '../planet/types.ts';
import type { Tie } from './contact.ts';
import { Pathfinder, surveyLand, type Geo } from './geo.ts';
import {
  EPOCH_YEARS,
  TECHS,
  type CommId,
  type Community,
  type ContactEpoch,
  type Deity,
  type DeityId,
  type Doom,
  type EventId,
  type Good,
  type HEvent,
  type HistoryOptions,
  type Lifeway,
  type Person,
  type PersonId,
  type Polity,
  type PolityId,
  type Settlement,
  type SettlementId,
  type Snapshot,
  type Tech,
  type TechGain,
  type TradeRoute,
  type WarCause,
  type Work,
  type WritingTradition,
} from './types.ts';

export type PolityKind = Polity['kind'][number]['what'];

/** An event without the fields that `World.log` fills in. */
type Body<E> = E extends unknown ? Omit<E, 'id' | 'year' | 'day' | 'weight' | 'causes'> : never;
export type EventBody = Body<HEvent>;

/** Index of a technique in the arrays below. */
export const TECH: Readonly<Record<Tech, number>> = Object.fromEntries(TECHS.map((t, i) => [t, i])) as Record<Tech, number>;

/** What a people's way of life makes of the land: multipliers on the capacities in `Geo`. */
export interface Uses {
  forage: number;
  farm: number;
  flood: number;
  herd: number;
  fish: number;
}

/** A people as the simulation sees it. */
export interface Folk {
  id: CommId;
  rec: Community;
  way: Lifeway;
  /** Year each technique was gained, by TECH index; -1 when unknown. */
  tech: Int16Array;
  uses: Uses;
  /** Recounted every epoch. */
  cells: number;
  km2: number;
  pop: number;
  /** Land index near the middle of its people. */
  core: number;
  /** Mean roughness and remoteness of the country it lives in, by people. */
  rough: number;
  refuge: number;
  /** Share of its people living on coasts, along rivers, on grassland. */
  shore: number;
  valley: number;
  grass: number;
  /** People under each state. */
  under: Map<PolityId, number>;
  /** Length of common border with each neighbour, in cells, water crossings counted half. */
  beside: Map<CommId, number>;
  /** 0..1, how much others look up to it. */
  prestige: number;
  /** Writing used in its language, or -1. */
  letters: number;
  /** Pressure to take up the language of another people; at 1 it gives in. */
  pull: Map<CommId, number>;
  /** Years for which no single state has ruled most of it while several ruled parts. */
  divided: number;
  /** What last drove its fortunes, to explain what it does next. */
  shock: EventId;
  /** Number of proper names coined so far, for choosing among naming habits. */
  alive: boolean;
}

export interface Link {
  to: SettlementId;
  days: number;
  /** Part of the way that is over water, 0..1. */
  wet: number;
  path: CellId[];
  /** Goods passing in the current epoch, for tolls, plague and news. */
  traffic: number;
}

export type ShockKind = 'war' | 'famine' | 'plague' | 'silt' | 'flood' | 'quake' | 'eruption' | 'decline';

export interface Town {
  id: SettlementId;
  rec: Settlement;
  cell: CellId;
  li: number;
  pop: number;
  people: CommId;
  realm: PolityId;
  /** Year in which the present ruler of the town took it. */
  since: number;
  /** Inhabitants it could feed in a normal year. */
  room: number;
  /** Countryside that brings its surplus here: people. */
  fields: number;
  /** Income from trade, in the same unit as `fields` (people's worth). */
  trade: number;
  /** 0..1, how used the place is to being governed. */
  order: number;
  loyalty: number;
  /** 0..1 strength of the walls. */
  wall: number;
  /** This year's harvest, 1 = normal. */
  harvest: number;
  /** 0..1, accumulated want. */
  hunger: number;
  /** 0..1, salt in irrigated fields. */
  salt: number;
  /** False once the river has moved away. */
  onRiver: boolean;
  shock: { event: EventId; kind: ShockKind; year: number };
  links: Link[];
  makes: Good[];
  /** Goods it can lay hands on, own or traded, refreshed with trade. */
  has: Set<Good>;
  /** Sieges survived or suffered, for walls and for the story. */
  sieges: number;
  /** Year until which survivors of a plague are protected. */
  immune: number;
  /** Most inhabitants it ever had. */
  best: number;
  alive: boolean;
}

export interface Grudge {
  weight: number;
  event: EventId;
}

export interface Pact {
  kind: 'peace' | 'alliance' | 'trade';
  until: number;
  event: EventId;
}

export interface Realm {
  id: PolityId;
  rec: Polity;
  kind: PolityKind;
  people: CommId;
  capital: SettlementId;
  towns: SettlementId[];
  ruler: PersonId;
  /** Number of the ruling house within this state. */
  house: number;
  reignFrom: number;
  /** The child for whom a regent rules, or -1. */
  ward: PersonId;
  general: PersonId;
  /** Solidarity: what its founders had and their grandsons lose. 0..1 */
  spirit: number;
  /** Legitimacy of the ruler. 0..1 */
  right: number;
  /** Inner peace. 0..1 */
  calm: number;
  /** Cousins, courtiers and temples that live off the state: grows in quiet times, is swept away by upheavals. 0..1.3 */
  burden: number;
  /** Stored wealth, in years of income. */
  wealth: number;
  /** People under effective rule, countryside included. */
  people0: number;
  /** Fighting strength at home. */
  levy: number;
  /** Days of travel within which orders are obeyed. */
  reach: number;
  /** Days from the capital to each of its towns, parallel to `towns`. */
  far: number[];
  overlord: PolityId;
  vassals: PolityId[];
  grudges: Map<PolityId, Grudge>;
  pacts: Map<PolityId, Pact>;
  wars: number[];
  /** Writing used by its clerks, or -1. */
  letters: number;
  /** Links from its towns to towns outside, refreshed when towns change hands. */
  rim: Rim[];
  rimYear: number;
  shock: EventId;
  shockYear: number;
  /** The last accession worth a record. */
  crowned: EventId;
  /** Most towns it ever had. */
  most: number;
  lastWar: number;
  lastBuilt: number;
  conquests: number;
  /** 0..1 losses in war that have not been made good. */
  bled: number;
  /** Roads, posts and officers beyond what others have: a factor on reach and arms, normally 1. */
  drive: number;
  alive: boolean;
}

/** One link across a border. */
export interface Rim {
  own: SettlementId;
  other: SettlementId;
  realm: PolityId;
  days: number;
}

export interface War {
  id: number;
  event: EventId;
  attacker: PolityId;
  defender: PolityId;
  why: WarCause;
  start: number;
  /** -1 defender winning .. 1 attacker winning. */
  score: number;
  weary: number;
  /** For wars of succession: the claimant travelling with the attacker. */
  claimant: PersonId;
  taken: SettlementId[];
  /** Last battle or siege, as a cause for what follows. */
  last: EventId;
  over: boolean;
}

/** A child of a ruler, not yet worth a record of its own. */
export interface Kid {
  sex: 'f' | 'm';
  born: number;
  dies: number;
  /** The parent who does not rule, or -1 if nobody wrote the name down. */
  other: PersonId;
  id: PersonId;
}

export interface Life {
  rec: Person;
  /** Year in which age or illness takes the person, if nothing else does. */
  span: number;
  alive: boolean;
  realm: PolityId;
  kids: Kid[];
  /** State whose throne the person sits on, or -1. */
  throne: PolityId;
  /** Whether the family has been worked out (it is only done for people who rule or marry rulers). */
  settled: boolean;
  /** Deeds, for epithets and memory. */
  deeds: { won: number; lost: number; taken: number; burned: number; built: number; laws: number };
}

export interface Claim {
  person: PersonId;
  /** Throne claimed and court that shelters the claimant. */
  throne: PolityId;
  host: PolityId;
  since: number;
  event: EventId;
}

/** Add to a list of changes. A second change in the same year takes the place of the first. */
export function note<T extends { from: number }>(list: T[], entry: T): void {
  if (list[list.length - 1]?.from === entry.from) list.pop();
  list.push(entry);
}

export class World {
  readonly planet: Planet;
  readonly options: HistoryOptions;
  readonly rng: Rng;
  readonly geo: Geo;
  readonly paths: Pathfinder;
  year = 0;

  // The land, by land index.
  readonly comm: Int16Array;
  readonly pop: Float64Array;
  /** People the cell can feed under its present owners and climate. */
  readonly room: Float64Array;
  /** Town that a cell brings its surplus to, or -1, and the days to get there. */
  readonly serves: Int16Array;
  readonly servesDays: Float32Array;
  readonly polity: Int16Array;
  /** 0..1 exhausted or salted ground. */
  readonly worn: Float32Array;
  /** Hardship of the running epoch (droughts, war), used up by the next one. */
  readonly stress: Float32Array;
  /** Year the cell was first tilled, or -1. */
  readonly tilled: Int16Array;
  /** People taken in by another people during the running epoch: key is taker * 65536 + taken. */
  readonly blended = new Map<number, number>();
  /** Trade between peoples in the running epoch: key is lower id * 65536 + higher id. */
  readonly commerce = new Map<number, { volume: number; goods: Set<string> }>();
  /** Arts taught in the running epoch, and ties that events have formed. */
  readonly lessons: { from: CommId; to: CommId; tech: Tech }[] = [];
  ties: Tie[] = [];
  /** The event of each art's first invention. */
  readonly firsts = new Map<Tech, EventId>();

  // Records.
  readonly communities: Community[] = [];
  readonly settlements: Settlement[] = [];
  readonly polities: Polity[] = [];
  readonly persons: Person[] = [];
  readonly deities: Deity[] = [];
  readonly traditions: WritingTradition[] = [];
  readonly techs: TechGain[] = [];
  readonly routes: TradeRoute[] = [];
  readonly contacts: ContactEpoch[] = [];
  readonly events: HEvent[] = [];
  readonly snapshots: Snapshot[] = [];
  readonly climate: Float32Array;
  doom: { kind: Doom; from: number; to: number } = { kind: 'slow-forgetting', from: 0, to: 0 };

  // Their living counterparts, by the same ids.
  readonly folks: Folk[] = [];
  readonly towns: Town[] = [];
  readonly realms: Realm[] = [];
  readonly lives: Life[] = [];
  readonly wars: War[] = [];
  claims: Claim[] = [];

  /** Those still there, in order of id. */
  liveFolks: Folk[] = [];
  liveTowns: Town[] = [];
  liveRealms: Realm[] = [];
  liveWars: War[] = [];

  /** Towns given up this year, for their states to notice. */
  readonly lost: SettlementId[] = [];

  private works = 0;
  /** Changes whenever a town is founded or given up. */
  mapVersion = 0;

  constructor(planet: Planet, options: HistoryOptions) {
    this.planet = planet;
    this.options = options;
    this.rng = Rng.of(planet.seed, 'history');
    this.geo = surveyLand(planet, this.rng.fork('land'));
    this.paths = new Pathfinder(planet);
    const n = this.geo.n;
    this.comm = new Int16Array(n).fill(-1);
    this.pop = new Float64Array(n);
    this.room = new Float64Array(n);
    this.serves = new Int16Array(n).fill(-1);
    this.servesDays = new Float32Array(n);
    this.polity = new Int16Array(n).fill(-1);
    this.worn = new Float32Array(n);
    this.stress = new Float32Array(n);
    this.tilled = new Int16Array(n).fill(-1);
    this.climate = new Float32Array(options.endYear + 1);
  }

  /** Uniform draw in [0, 1) that belongs to one occasion and disturbs no other. */
  roll(...occasion: PathPart[]): number {
    return hash01(this.rng.key, ...occasion);
  }

  chance(p: number, ...occasion: PathPart[]): boolean {
    return p > 0 && hash01(this.rng.key, ...occasion) < p;
  }

  /** Write an event into the chronicle. Causes that are -1 are dropped. */
  log(body: EventBody, weight: number, causes: readonly EventId[] = [], day = -1): EventId {
    const id = this.events.length;
    const known: EventId[] = [];
    for (const c of causes) if (c >= 0 && c < id && !known.includes(c)) known.push(c);
    this.events.push({ id, year: this.year, day, weight: Math.max(0, Math.min(1, Math.round(weight * 100) / 100)), causes: known, ...body } as HEvent);
    return id;
  }

  addWork(town: Town, kind: Work['kind'], by: PersonId, deity?: DeityId): Work {
    const work: Work = { id: this.works++, kind, built: this.year, history: [], by };
    if (deity !== undefined) work.deity = deity;
    town.rec.works.push(work);
    return work;
  }

  town(id: SettlementId): Town {
    return this.towns[id]!;
  }
  /** Living town standing on a land cell, if any. */
  town0(li: number): Town | undefined {
    return this.liveTowns.find((t) => t.li === li);
  }
  realm(id: PolityId): Realm {
    return this.realms[id]!;
  }
  folk(id: CommId): Folk {
    return this.folks[id]!;
  }
  life(id: PersonId): Life {
    return this.lives[id]!;
  }

  /** Whether a person is still there. Whose time has run out is dead even if nobody has written it down. */
  living(id: PersonId): boolean {
    const l = this.lives[id]!;
    return l.alive && l.span > this.year;
  }

  knows(folk: Folk, tech: Tech): boolean {
    return folk.tech[TECH[tech]]! >= 0;
  }

  age(person: PersonId): number {
    return this.year - this.persons[person]!.born;
  }

  get epoch(): number {
    return Math.floor(this.year / EPOCH_YEARS);
  }

  /** 0 before the end begins, 1 when the literate world is gone. */
  get dusk(): number {
    const { kind, from, to } = this.doom;
    // An empire has to rise before it can fall.
    const start = kind === 'empire' ? from + 0.5 * (to - from) : from;
    return this.year <= start ? 0 : Math.min(1, (this.year - start) / Math.max(1, to - start));
  }

  /** The founder people at the root of a people's line. */
  root(comm: CommId): CommId {
    let c = comm;
    while (this.communities[c]!.parent >= 0) c = this.communities[c]!.parent;
    return c;
  }

  /** The language line of a people before `year`: whose speech it continues, and since when it went its own way. */
  source(comm: CommId, year: number): { from: number; next: CommId } {
    const rec = this.communities[comm]!;
    for (let k = rec.speech.length - 1; k >= 0; k--) {
      const s = rec.speech[k]!;
      if (s.from <= year && s.t === 'shift') return { from: s.from, next: s.of! };
      if (s.from <= year) break;
    }
    return { from: rec.born, next: rec.parent };
  }

  /** Years since two peoples spoke one language, by descent or by language shift; -1 if they never did. */
  apart(a: CommId, b: CommId): number {
    let x = a;
    let y = b;
    let tx = this.year;
    let ty = this.year;
    while (x !== y) {
      const sx = this.source(x, tx);
      const sy = this.source(y, ty);
      if (sx.next >= 0 && (sx.from >= sy.from || sy.next < 0)) {
        x = sx.next;
        tx = sx.from;
      } else if (sy.next >= 0) {
        y = sy.next;
        ty = sy.from;
      } else return -1;
    }
    return this.year - Math.min(tx, ty);
  }

  /** 0..1, how well two peoples understand each other: 1 within a people, 0 between strangers. */
  kinship(a: CommId, b: CommId): number {
    if (a === b) return 1;
    const years = this.apart(a, b);
    return years < 0 ? 0 : Math.max(0, 1 - years / 1500) * 0.9;
  }
}
