/**
 * Where a town's documents are planned. A chapter of this stage (accounts, letters, kings ...) goes through the life of the
 * town and leaves a note for each document: when, where, by whom, and a function that writes it when somebody asks. The
 * function gets a `Scene` with everything the writer can see from where he sits.
 */
import type { Rng } from '../kernel/index.ts';
import type { CommId, EventId, Good, HEvent, PolityId, SettlementId } from '../history/types.ts';
import type { Scribe } from '../script/types.ts';
import { Economy } from './economy.ts';
import { phrase, translate, type Names } from './english.ts';
import type { Folk, Small } from './folk.ts';
import { Formulary, Usage } from './formulary.ts';
import type { God } from './gods.ts';
import type { Lore, Span } from './lore.ts';
import type { Page } from './page.ts';
import type { NP, Named } from './say.ts';
import { s } from './say.ts';
import { tale } from './tidings.ts';
import type { DocPlan, Genre, Support } from './types.ts';

export type Place = DocPlan['place'];

export interface Note {
  /** Unique in the town. Everything random in the text hangs on it. */
  key: string;
  genre: Genre;
  year: number;
  day: number;
  place: Place;
  write(p: Page, s: Scene): void;
  voice?: Named;
  to?: Named;
  /** Whose language it is in; that of the clerks when missing. */
  comm?: CommId;
  events?: readonly EventId[];
  goods?: readonly Good[];
  care?: number;
  support?: Support;
  /** More languages beside the first. */
  also?: { comm: CommId; asOf?: number }[];
  /** The first language as it was spoken in this year. */
  asOf?: number;
  scribe?: Scribe;
  /** Written elsewhere and kept here, like most letters. */
  from?: SettlementId;
  /** Where the writer learnt his letters, if that was somewhere else. */
  schooled?: SettlementId;
  /** The same text as one in this or another town. */
  copy?: { at: SettlementId; key: string };
  /** Where and when the text was first set down, if this is a later copy that keeps to its words. */
  model?: { at: SettlementId; year: number; day: number };
}

/** What the writer of a document has around him. */
export interface Scene {
  lore: Lore;
  folk: Folk;
  eco: Economy;
  /** All chance in this text. */
  rng: Rng;
  town: SettlementId;
  year: number;
  day: number;
  comm: CommId;
  polity: PolityId | -1;
  f: Formulary;
  /** Gods of the writer's people, the lord of the town first. */
  gods: God[];
  king?: Named;
  /** For titles and truths in plain English. */
  call(x: NP): string;
  /** What really happened, in plain English. */
  tell(e: HEvent): string;
}

/** What is going on in a town in a year, as far as its storehouses feel it. */
export interface Times {
  famine: number;
  /** Wars of the state, with the first battle or siege of the year. */
  wars: Extract<HEvent, { t: 'war' }>[];
  buildings: Extract<HEvent, { t: 'building' }>[];
  tributes: Extract<HEvent, { t: 'tribute' }>[];
  deported: Extract<HEvent, { t: 'deportation' }>[];
  weddings: Extract<HEvent, { t: 'marriage' }>[];
  signs: Extract<HEvent, { t: 'eclipse' | 'comet' | 'newstar' }>[];
  plague: boolean;
}

/** Years after the first signs before anybody thinks of writing such a thing, by what writing was first used for. */
const LAG: Record<'accounts' | 'display' | 'ritual' | 'letters', Partial<Record<Genre, number>>> = {
  accounts: {
    receipt: 0, 'ration-list': 10, inventory: 10, label: 0, school: 40, contract: 90, 'letter-royal': 130, 'letter-private': 140, 'letter-merchant': 110, 'royal-inscription': 90, dedication: 80, boundary: 110, graffito: 60, epitaph: 160, curse: 200, prayer: 190, proverb: 190,
  },
  display: { 'royal-inscription': 0, dedication: 10, epitaph: 20, boundary: 30, label: 0, graffito: 15, curse: 80, receipt: 130, 'ration-list': 140, inventory: 120, contract: 130, 'letter-royal': 140, 'letter-private': 170, 'letter-merchant': 150, school: 90, treaty: 110 },
  ritual: { hymn: 0, prayer: 0, dedication: 10, omen: 20, curse: 20, label: 10, graffito: 30, epitaph: 60, 'royal-inscription': 60, school: 50, receipt: 110, 'ration-list': 130, inventory: 90, contract: 150, 'letter-royal': 150, 'letter-private': 180, 'letter-merchant': 170 },
  letters: { 'letter-royal': 0, 'letter-merchant': 0, 'letter-private': 15, label: 0, receipt: 10, contract: 20, inventory: 30, 'ration-list': 50, graffito: 20, dedication: 40, 'royal-inscription': 50, epitaph: 60, school: 40, curse: 70, prayer: 90 },
};
/** For what is not in the table: literature comes when there is a school. */
const LATE = 210;

/** Whether people who write in a tradition would put such a thing in writing by then. */
export function ripe(lore: Lore, tradition: number, genre: Genre, year: number): boolean {
  const t = lore.tradition(tradition);
  const lag = LAG[t.purpose][genre] ?? LATE;
  // Whoever borrows the letters has seen what they are good for.
  const ready = t.parent >= 0 ? 0.35 : 1;
  return year - t.year >= lag * ready;
}

const SHEETS = new Set<Genre>(['receipt', 'ration-list', 'inventory', 'contract', 'letter-royal', 'letter-private', 'letter-merchant', 'king-list', 'annals', 'hymn', 'lament', 'myth', 'omen', 'school', 'prayer', 'proverb', 'recipe', 'last-word', 'treaty', 'law']);
const NOTES = new Set<Genre>(['receipt', 'ration-list', 'school', 'last-word', 'proverb']);
const CARE: Partial<Record<Genre, number>> = {
  receipt: 0.15, 'ration-list': 0.15, inventory: 0.3, contract: 0.6, 'letter-royal': 0.5, 'letter-private': 0.25, 'letter-merchant': 0.35, 'king-list': 0.8, annals: 0.8, 'royal-inscription': 0.9, dedication: 0.8, treaty: 0.9, law: 0.9, boundary: 0.8, epitaph: 0.85, curse: 0.4, hymn: 0.7, lament: 0.7, myth: 0.7,
  omen: 0.6, school: 0.1, label: 0.2, graffito: 0.1, prayer: 0.5, proverb: 0.3, recipe: 0.5, 'last-word': 0.1,
};

export class Desk {
  readonly lore: Lore;
  readonly folk: Folk;
  readonly eco: Economy;
  readonly town: SettlementId;
  readonly notes: Note[] = [];
  readonly spans: readonly Span[];
  private readonly usage: Usage;
  private readonly names: Names;
  private readonly timesCache = new Map<number, Times>();

  constructor(lore: Lore, folk: Folk, usage: Usage, names: Names, town: SettlementId) {
    this.lore = lore;
    this.folk = folk;
    this.usage = usage;
    this.names = names;
    this.town = town;
    this.eco = new Economy(lore, town);
    this.spans = lore.spans(town);
  }

  /** Chance for planning. Forked by what it decides, so that one chapter never disturbs another. */
  rng(...key: (string | number)[]): Rng {
    return this.lore.rng.fork('plan', this.town, ...key);
  }

  /** The way of writing in use in a year, here or elsewhere, or -1. */
  tradition(year: number, town = this.town): number {
    let out = -1;
    for (const x of town === this.town ? this.spans : this.lore.spans(town)) if (x.from <= year && year < x.to) out = x.tradition;
    return out;
  }

  /** Whether anybody here would put such a thing in writing by then. */
  allows(genre: Genre, year: number, town = this.town): boolean {
    const id = this.tradition(year, town);
    return id >= 0 && ripe(this.lore, id, genre, year);
  }

  /** Whose language the palace writes in: the rulers', where they sit or where the state is large; elsewhere the town's. */
  chancery(year: number, town = this.town): CommId {
    const { ch } = this.lore;
    const p = ch.stateOf(town, year);
    if (p < 0) return ch.peopleOf(town, year);
    return ch.capitalOf(p, year) === town || ch.kindOf(p, year) === 'empire' ? ch.rulingPeopleOf(p, year) : ch.peopleOf(town, year);
  }

  add(n: Note | undefined): void {
    if (n && this.allows(n.genre, n.year, n.schooled ?? n.from) && this.lore.ch.inhabited(this.town, n.year)) this.notes.push(n);
  }

  /** The seat of whoever rules here in a year. */
  isSeat(year: number): boolean {
    return this.lore.seat(this.town, year);
  }

  times(year: number): Times {
    let x = this.timesCache.get(year);
    if (x) return x;
    const { ch } = this.lore;
    x = { famine: this.eco.dearth(year), wars: [], buildings: [], tributes: [], deported: [], weddings: [], signs: [], plague: false };
    const polity = ch.stateOf(this.town, year);
    for (const e of ch.eventsOfTown(this.town)) {
      if (e.year !== year) continue;
      if (e.t === 'building') x.buildings.push(e);
      else if (e.t === 'plague') x.plague = true;
      else if (e.t === 'eclipse') x.signs.push(e);
      else if (e.t === 'deportation' && e.to === this.town) x.deported.push(e);
    }
    if (polity >= 0)
      for (const e of ch.eventsOfState(polity)) {
        if (e.t === 'war' && e.year <= year && year <= e.endYear) x.wars.push(e);
        if (e.year !== year) continue;
        if (e.t === 'tribute' && e.to === polity && this.isSeat(year)) x.tributes.push(e);
        else if (e.t === 'marriage' && this.isSeat(year)) x.weddings.push(e);
      }
    for (const e of ch.eventsBetween(year, year)) if (e.t === 'comet' || e.t === 'newstar') x.signs.push(e);
    this.timesCache.set(year, x);
    return x;
  }

  formulary(comm: CommId, year: number, town = this.town): Formulary {
    return new Formulary(this.lore, this.folk, this.usage, Math.max(0, this.tradition(year, town)), comm, this.lore.ch.stateOf(town, year), year);
  }

  scene(n: Note): Scene {
    const { lore } = this;
    const { ch } = lore;
    const town = n.model?.at ?? n.from ?? this.town;
    const { year, day } = n.model ?? n;
    const comm = n.comm ?? this.chancery(year, town);
    const polity = ch.stateOf(town, year);
    const patron = lore.patron(town);
    const king = lore.ruler(polity, year);
    return {
      lore,
      folk: this.folk,
      eco: town === this.town ? this.eco : new Economy(lore, town),
      rng: lore.rng.fork('doc', n.copy ? n.copy.key : n.key),
      town,
      year,
      day,
      comm,
      polity,
      f: this.formulary(comm, year, town),
      gods: [patron, ...lore.gods(comm, year).filter((g) => g.deity.id !== patron.deity.id)],
      ...(king ? { king } : {}),
      call: (x) => phrase(x, this.names),
      tell: (e) => translate((tale(lore, e, { rng: lore.rng.fork('tell', e.id) }) ?? []).map((x) => s(x)), this.names).join(' '),
    };
  }

  /** The plan as others see it. `copyOf` is filled in by whoever knows the other town's numbers. */
  plan(n: Note, id: number, copyOf?: number): DocPlan {
    const { lore } = this;
    const tradition = this.tradition(n.year, n.schooled ?? n.from);
    const rng = lore.rng.fork('sheet', n.key);
    const comm = n.comm ?? this.chancery((n.model ?? n).year, n.model?.at ?? n.from ?? this.town);
    const clerk = n.scribe ?? this.clerk(n.year, n.place);
    return {
      id,
      genre: n.genre,
      year: n.year,
      day: n.day,
      at: this.town,
      place: n.place,
      ...(n.voice ? { voice: n.voice.ref } : {}),
      ...(n.to ? { to: n.to.ref } : {}),
      polity: lore.ch.stateOf(this.town, n.year),
      versions: [{ comm, ...(n.asOf === undefined ? {} : { asOf: n.asOf }) }, ...(n.also ?? [])].map((v) => ({ comm: v.comm, tradition, ...('asOf' in v && v.asOf !== undefined ? { asOf: v.asOf } : {}) })),
      support: n.support ?? (SHEETS.has(n.genre) ? lore.sheet(tradition, n.year, rng, NOTES.has(n.genre)) : 'stela'),
      scribe: clerk,
      events: [...(n.events ?? [])],
      ...(n.goods && n.goods.length > 0 ? { goods: [...n.goods] } : {}),
      care: n.care ?? CARE[n.genre] ?? 0.3,
      ...(copyOf === undefined ? {} : { copyOf }),
    };
  }

  /** The hand of whoever writes for a private person: himself, if he has learnt it, or the man at the gate with the pens. */
  hand(w: Small, year: number): Scribe {
    const rng = this.lore.rng.fork('hand', w.ref.id);
    const own: Partial<Record<string, [number, number]>> = { scribe: [0.8, 0.98], priest: [0.6, 0.9], merchant: [0.45, 0.85], overseer: [0.5, 0.85], physician: [0.5, 0.85], pupil: [0.12, 0.35] };
    const range = own[w.trade] ?? (rng.chance(0.22) ? [0.2, 0.5] : undefined);
    if (range) return { training: rng.range(range[0], range[1]), care: rng.range(0.15, 0.7), hand: w.ref.id };
    const x = this.folk.officer(`${w.town}/street`, 'scribe', w.town, w.comm, year);
    const pro = this.lore.rng.fork('hand', x.ref.id);
    return { training: pro.range(0.55, 0.9), care: pro.range(0.3, 0.7), hand: x.ref.id };
  }

  /** The hand of the clerk who sits in a place in a year. */
  clerk(year: number, place: Place): Scribe {
    const who = this.folk.officer(`${this.town}/${place === 'temple' ? 'temple' : 'palace'}`, 'scribe', this.town, this.chancery(year), year);
    const rng = this.lore.rng.fork('hand', who.ref.id);
    return { training: rng.range(0.6, 0.98), care: rng.range(0.35, 0.9), hand: who.ref.id };
  }
}
