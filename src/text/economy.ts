/**
 * What things cost, what they are measured in and what a town has. Prices are a function of place and year, so that the
 * letter that complains about them, the law that fixes them and the receipt that pays them agree.
 */
import { clamp, type Rng } from '../kernel/index.ts';
import { BIOMES } from '../planet/types.ts';
import type { Good, SettlementId } from '../history/types.ts';
import { stapleAt } from '../script/goods.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { Lore } from './lore.ts';
import type { ConceptId, NP } from './say.ts';
import { it, much, some, they } from './say.ts';

/** Ounces of silver for one unit (or one head) in a middling year, near the place it comes from. */
const WORTH: Record<string, number> = {
  grain: 1 / 250, barley: 1 / 280, wheat: 1 / 200, millet: 1 / 300, rice: 1 / 200, flour: 1 / 180, bread: 1 / 200, beer: 1 / 12, wine: 1, oil: 1.6, honey: 2.4, salt: 0.5, fish: 0.4, wool: 0.3, cloth: 4, garment: 5, dye: 6, timber: 1.2, incense: 2,
  ivory: 5, papyrus: 0.5, fur: 3, spice: 2.5, glass: 1.5, bronze: 1.2, copper: 0.6, tin: 4, iron: 3, lead: 0.2, silver: 1, gold: 8, lapis: 6, turquoise: 4, carnelian: 3, jade: 6, amber: 6, obsidian: 0.8, flint: 0.1, marble: 1, alabaster: 1,
  bitumen: 0.2, cinnabar: 2, ochre: 0.2, malachite: 1, orpiment: 1.5, sulphur: 0.5, pearl: 5, pot: 0.05, slave: 34, 'slave-woman': 30, horse: 70, mule: 90, camel: 80, donkey: 17, ox: 13, cow: 10, bull: 14, calf: 4, sheep: 1.4, ram: 1.8, ewe: 1.6, lamb: 0.6, goat: 1.1, kid: 0.5,
  pig: 2, goose: 0.2, dog: 0.5, field: 6, house: 48, garden: 9, vineyard: 12, cart: 10, chariot: 110, boat: 24, ship: 300, brick: 1 / 400, beam: 1.2, reed: 0.05, plough: 2, axe: 1.2, sword: 6, sandal: 0.2, blanket: 1.5, wood: 0.3, leather: 1, gem: 20,
};

/** How a stuff is dealt out. Things not listed here are counted by the piece. */
const UNIT: Record<string, ConceptId> = {
  grain: 'measure', barley: 'measure', wheat: 'measure', millet: 'measure', rice: 'measure', flour: 'measure', bread: 'measure', sesame: 'measure', beer: 'jar', wine: 'jar', oil: 'jar', honey: 'jar', milk: 'jar', butter: 'jar', fat: 'jar', perfume: 'jar', salt: 'sack', fish: 'basket',
  fig: 'basket', date: 'basket', olive: 'basket', onion: 'basket', garlic: 'basket', charcoal: 'sack', wool: 'pound', cloth: 'piece', dye: 'ounce', timber: 'load', incense: 'pound', ivory: 'pound', papyrus: 'bundle', spice: 'pound', glass: 'pound', bronze: 'pound', copper: 'pound',
  tin: 'pound', iron: 'pound', lead: 'pound', silver: 'ounce', gold: 'ounce', lapis: 'ounce', turquoise: 'ounce', carnelian: 'ounce', jade: 'ounce', amber: 'ounce', obsidian: 'basket', flint: 'basket', marble: 'load', alabaster: 'load', bitumen: 'jar', cinnabar: 'pound',
  ochre: 'sack', malachite: 'pound', orpiment: 'pound', sulphur: 'pound', reed: 'bundle', wood: 'load', fodder: 'load', straw: 'load', leather: 'piece', flax: 'bundle', linen: 'piece',
};

/** What stands in any yard. */
const FARM_BEASTS = ['sheep', 'goat', 'ox', 'cow', 'donkey', 'pig'] as const;

export type Money = 'silver' | 'coin' | 'copper' | 'grain';

/** How a sum is taken up again: silver is weighed and is one thing, coins are many. */
export const sum = (x: NP): NP => (x.unit || x.count === 1 ? it : they);

export class Economy {
  readonly lore: Lore;
  readonly town: SettlementId;
  /** The bread corn of the place. */
  readonly staple: ConceptId;
  /** Fruit that grows here. */
  readonly fruit: ConceptId[];
  /** The wild beast that people here are afraid of and that kings like to be seen with. */
  readonly beast: ConceptId;

  constructor(lore: Lore, town: SettlementId) {
    this.lore = lore;
    this.town = town;
    const cell = lore.cell(town);
    const { temp, rain, biome } = lore.planet;
    const t = temp[cell]!;
    const wet = rain[cell]!;
    this.staple = stapleAt(t, wet);
    const land = BIOMES[biome[cell]!]!;
    this.beast = t > 13 ? 'lion' : t > 5 ? (lore.rng.fork('beast', cell).chance(0.5) ? 'wild-bull' : 'bear') : 'bear';
    this.fruit = land === 'mediterranean' || (t > 13 && t < 21 && wet < 900) ? ['fig', 'olive', 'pomegranate'] : t >= 21 && wet < 500 ? ['date', 'fig'] : t >= 21 ? ['fig', 'date'] : ['apple', 'nut'];
  }

  private people(year: number): number {
    return this.lore.ch.peopleOf(this.town, year);
  }

  /** Whether this people can have such a thing at all. */
  known(id: ConceptId, year: number): boolean {
    const need = concept(id).needs;
    if (!need || need === 'town' || need === 'state' || need === 'temple' || need === 'army' || need === 'market' || need === 'law') return true;
    if (this.lore.knows(this.people(year), need, year)) return true;
    const { into, out } = this.lore.goods(this.town, year);
    return into.includes(id as Good) || out.includes(id as Good);
  }

  money(year: number): Money {
    const comm = this.people(year);
    if (this.lore.knows(comm, 'coinage', year)) return 'coin';
    const { into, out } = this.lore.goods(this.town, year);
    if (into.includes('silver') || out.includes('silver')) return 'silver';
    // Silver gets everywhere in the end; without it people weigh copper or heap up grain.
    const roll = this.lore.rng.fork('money', this.lore.root(comm)).float();
    return roll < 0.7 ? 'silver' : roll < 0.85 && this.lore.knows(comm, 'copper', year) ? 'copper' : 'grain';
  }

  /** How bad the last harvest was here, 0..1. */
  dearth(year: number): number {
    const cell = this.lore.cell(this.town);
    let worst = 0;
    for (const e of this.lore.ch.eventsBetween(year - 1, year)) {
      if (e.t === 'famine') {
        if (e.cells.includes(cell) || e.cells.some((x, i) => i % 7 === 0 && this.lore.ch.km(x, cell) < 160)) worst = Math.max(worst, e.severity);
      } else if (e.t === 'siege' && e.settlement === this.town) worst = Math.max(worst, 0.7);
    }
    return worst;
  }

  /** Ounces of silver for one unit. */
  worth(id: ConceptId, year: number): number {
    let v = WORTH[id] ?? 1;
    const { into, out } = this.lore.goods(this.town, year);
    if (into.includes(id as Good)) v *= 1.5;
    else if (out.includes(id as Good)) v *= 0.8;
    if (id === 'iron' && this.lore.knows(this.people(year), 'iron', year - 300)) v *= 0.15;
    if (['grain', 'barley', 'wheat', 'millet', 'rice', 'flour', 'bread'].includes(id)) v *= 1 + 3.5 * this.dearth(year);
    // Fifty years of slow drift that is the same for all goods of a place.
    const drift = this.lore.rng.fork('price', this.town, Math.floor(year / 50)).range(0.8, 1.25);
    return v * drift;
  }

  /** So much silver in whatever people pay with here, as a whole number of something. What a king sets for all is a round number. */
  pay(value: number, year: number, set = false): NP {
    const whole = (n: number, least = 1): number => Math.max(least, set ? neat(n, this.base) : Math.round(n));
    switch (this.money(year)) {
      case 'coin':
        return some(whole(value * 2), 'coin');
      case 'silver':
        return value >= 90 ? much(whole(value / 16), 'pound', 'silver') : much(whole(value), 'ounce', 'silver');
      case 'copper':
        return much(whole(value * 1.6), 'pound', 'copper');
      case 'grain':
        return much(whole(set ? value * 250 : Math.round((value * 250) / 5) * 5, 5), 'measure', this.staple);
    }
  }
  /** What the money is called without a sum. */
  moneyId(year: number): ConceptId {
    const m = this.money(year);
    return m === 'coin' ? 'silver' : m === 'grain' ? this.staple : m;
  }

  /** So much of a good, counted or measured as it is usual. */
  amount(id: ConceptId, n: number, x: Partial<NP> = {}): NP {
    const unit = UNIT[id];
    return unit ? much(n, unit, id, x) : some(n, id, x);
  }
  unit(id: ConceptId): ConceptId | undefined {
    return UNIT[id];
  }

  /** A plausible lot of a good: what a cart holds, not what a kingdom owns. */
  lot(id: ConceptId, rng: Rng, size = 1): number {
    const unit = UNIT[id];
    const typical = unit === 'measure' ? 300 : unit === 'jar' ? 14 : unit === 'ounce' ? 12 : unit === 'pound' ? 40 : unit === 'load' ? 6 : unit ? 9 : id === 'pot' ? 60 : ['slave', 'horse', 'chariot'].includes(id) ? 3 : 12;
    return round(typical * size * rng.range(0.4, 1.7), rng, this.base);
  }

  get base(): number {
    return this.lore.comm(this.lore.ch.town(this.town).founder).customs.numeralBase;
  }

  /** Goods merchants of this town would write about. */
  wares(year: number): { into: Good[]; out: Good[] } {
    return this.lore.goods(this.town, year);
  }

  beasts(year: number): ConceptId[] {
    const herds = FARM_BEASTS.filter((x) => this.known(x, year));
    // Peoples who never tamed anything larger still keep these.
    return herds.length > 0 ? herds : ['goose', 'dog'];
  }
  /** What carries loads here. */
  carrier(year: number): ConceptId {
    const comm = this.people(year);
    const dry = this.lore.planet.rain[this.lore.cell(this.town)]! < 300;
    return dry && this.lore.knows(comm, 'camel', year) ? 'camel' : 'donkey';
  }
  drink(year: number): ConceptId {
    return this.known('wine', year) && this.lore.rng.fork('drink', this.town).chance(0.6) ? 'wine' : 'beer';
  }

  /** Monthly rations in measures: man, woman, child. */
  rations(): [number, number, number] {
    switch (this.base) {
      case 60:
        return [60, 30, 20];
      case 20:
        return [60, 40, 20];
      case 12:
        return [60, 48, 24];
      case 5:
        return [50, 25, 15];
      default:
        return [50, 30, 20];
    }
  }
}

/** Numbers people settle on lean towards the round ones of their way of counting; what is counted does not. */
export function round(n: number, rng: Rng, base: number): number {
  const x = Math.max(1, Math.round(n));
  return x < 6 || rng.chance(0.35) ? x : neat(x, base);
}

/** The round number next to it, in a way of counting. */
export function neat(n: number, base: number): number {
  const x = Math.max(1, Math.round(n));
  if (x < 6) return x;
  const steps = base === 60 ? [600, 60, 30, 10] : base === 20 ? [400, 100, 20, 10] : base === 12 ? [144, 60, 12, 6] : [1000, 100, 50, 10, 5];
  const step = steps.find((s) => x >= s * 3) ?? 1;
  return clamp(Math.round(x / step) * step, 1, 1e7);
}
