/**
 * Goods: what each town has to offer, what it wants, and the least-cost ways between the two. Trade feeds towns, ties
 * peoples together, carries plague, and stops when states close the road.
 */
import { clamp01, ramp } from '../kernel/index.ts';
import { BIOMES } from '../planet/types.ts';
import type { Roads } from './roads.ts';
import { linkTo } from './roads.ts';
import type { Towns } from './towns.ts';
import { EPOCH_YEARS, type Good, type SettlementId, type TradeRoute } from './types.ts';
import { TECH, type Folk, type Town, type World } from './world.ts';
import { standing } from './weather.ts';

interface Ware {
  good: Good;
  /** Days it is worth carrying. */
  range: number;
  /** Worth of a normal shipment, relative to salt = 1. */
  worth: number;
}

const WARES: Ware[] = [
  { good: 'tin', range: 95, worth: 5 },
  { good: 'copper', range: 50, worth: 3 },
  { good: 'gold', range: 80, worth: 3 },
  { good: 'silver', range: 80, worth: 3 },
  { good: 'lapis', range: 110, worth: 2.2 },
  { good: 'spice', range: 110, worth: 2.2 },
  { good: 'incense', range: 100, worth: 2 },
  { good: 'amber', range: 100, worth: 1.6 },
  { good: 'jade', range: 90, worth: 1.4 },
  { good: 'dye', range: 85, worth: 2.2 },
  { good: 'ivory', range: 75, worth: 1.8 },
  { good: 'turquoise', range: 80, worth: 1.2 },
  { good: 'carnelian', range: 80, worth: 1.2 },
  { good: 'glass', range: 65, worth: 1.6 },
  { good: 'papyrus', range: 60, worth: 1.4 },
  { good: 'bronze', range: 45, worth: 2.6 },
  { good: 'cloth', range: 45, worth: 2.4 },
  { good: 'fur', range: 50, worth: 1.3 },
  { good: 'horse', range: 42, worth: 2.2 },
  { good: 'slave', range: 40, worth: 1.8 },
  { good: 'wine', range: 32, worth: 1.8 },
  { good: 'oil', range: 28, worth: 1.6 },
  { good: 'salt', range: 25, worth: 1 },
  { good: 'obsidian', range: 40, worth: 0.8 },
  { good: 'honey', range: 16, worth: 0.7 },
  { good: 'wool', range: 18, worth: 1 },
  { good: 'cinnabar', range: 45, worth: 0.7 },
  { good: 'lead', range: 25, worth: 0.7 },
  { good: 'bitumen', range: 24, worth: 0.6 },
  { good: 'pot', range: 14, worth: 0.6 },
  { good: 'timber', range: 11, worth: 1.5 },
  { good: 'grain', range: 9, worth: 1.4 },
  { good: 'iron', range: 16, worth: 1.6 },
  { good: 'fish', range: 6, worth: 0.5 },
];

/** Goods that need an art before anybody asks for them. */
const NEEDS: Partial<Record<Good, keyof typeof TECH>> = { tin: 'copper', copper: 'copper', iron: 'iron', lead: 'copper', silver: 'copper', gold: 'copper' };

/** A route must carry this much to be remembered as one. */
const NOTABLE = 0.12;

interface Country {
  farm: number;
  flood: number;
  herd: number;
  wood: number;
  wild: number;
  jungle: number;
  cold: number;
  sunny: number;
  grass: number;
  hot: number;
  cells: number;
}

export class Trade {
  private readonly roads: Roads;
  /** Active routes by pair of towns, lower id first. */
  private readonly active = new Map<number, { route: TradeRoute; since: number }>();

  constructor(roads: Roads) {
    this.roads = roads;
  }

  epoch(w: World, towns: Towns): void {
    w.commerce.clear();
    for (const t of w.liveTowns) for (const l of t.links) l.traffic = 0;
    if (w.liveTowns.length < 2) return;
    this.stock(w);
    const flows = this.carry(w);
    this.keepRoutes(w, flows);
    this.quarters(w);
    this.prospect(w, towns);
  }

  /** What each town makes or digs up. */
  private stock(w: World): void {
    const { geo, planet, serves } = w;
    const land = new Map<SettlementId, Country>();
    const digs = new Map<SettlementId, Map<Good, number>>();
    for (const t of w.liveTowns) {
      land.set(t.id, { farm: 0, flood: 0, herd: 0, wood: 0, wild: 0, jungle: 0, cold: 0, sunny: 0, grass: 0, hot: 0, cells: 0 });
      digs.set(t.id, new Map());
    }
    for (let i = 0; i < geo.n; i++) {
      const c = land.get(serves[i]!);
      if (!c) continue;
      const cell = geo.cell[i]!;
      const b = BIOMES[planet.biome[cell]!]!;
      c.cells++;
      c.farm += geo.farm[i]!;
      c.flood += geo.flood[i]!;
      c.herd += geo.herd[i]!;
      if (b === 'temperate-forest' || b === 'temperate-rainforest' || b === 'taiga' || b === 'dry-forest' || b === 'rainforest') c.wood++;
      if (b === 'savanna' || b === 'rainforest' || b === 'dry-forest') c.wild++;
      if (b === 'rainforest') c.jungle++;
      if (b === 'taiga' || b === 'tundra') c.cold++;
      if (b === 'mediterranean') c.sunny++;
      if (b === 'steppe' || b === 'savanna') c.grass++;
      if (planet.temp[cell]! > 20 && planet.rain[cell]! < 450) c.hot++;
    }
    for (const d of planet.deposits) {
      const i = geo.at[d.cell]!;
      if (i < 0 || !(serves[i]! >= 0)) continue;
      const m = digs.get(serves[i]!);
      if (m) m.set(d.mineral, Math.max(m.get(d.mineral) ?? 0, d.richness));
    }
    const taken = new Set<SettlementId>();
    for (const r of w.liveRealms) if (w.year - r.lastWar < 40 && r.conquests > 0) taken.add(r.capital);
    for (const t of w.liveTowns) {
      const c = land.get(t.id)!;
      const f = w.folk(t.people);
      const k = (tech: keyof typeof TECH): boolean => f.tech[TECH[tech]]! >= 0;
      const lucky = (good: string, p: number): boolean => w.roll('gift', good, t.cell) < p;
      const temp = planet.temp[t.cell]!;
      const makes: Good[] = [];
      for (const [g, rich] of digs.get(t.id)!) if (rich > 0.15 && (!NEEDS[g] || k(NEEDS[g]!))) makes.push(g);
      const km2 = Math.max(1, c.cells) * geo.grid.areaKm2[t.cell]!;
      if ((c.flood * (k('irrigation') ? 1 : 0.2) + c.farm) / km2 > 2.6) makes.push('grain');
      if (c.sunny > 0 && k('wine')) makes.push('wine');
      if (c.sunny > 0 && k('farming')) makes.push('oil');
      if (c.herd / km2 > 0.3 && k('herding')) makes.push('wool');
      if (k('weaving') && t.pop > 2200 && lucky('cloth', 0.4)) makes.push('cloth');
      if (k('dye') && planet.coastal[t.cell] && lucky('dye', 0.35)) makes.push('dye');
      if (c.wood > 2) makes.push('timber');
      if (c.hot > 2 && lucky('incense', 0.22)) makes.push('incense');
      if (c.wild > 3 && lucky('ivory', 0.3)) makes.push('ivory');
      if (c.jungle > 1 && lucky('spice', 0.3)) makes.push('spice');
      if (c.grass > 2 && k('horse') && temp < 23) makes.push('horse');
      if (planet.coastal[t.cell]) makes.push('fish');
      if (c.wood > 1 && temp > 6 && lucky('honey', 0.35)) makes.push('honey');
      if (k('pottery') && planet.clay[t.cell]! > 0.5 && t.pop > 1500 && lucky('pot', 0.4)) makes.push('pot');
      if (geo.river[t.li]! > 0.35 && temp > 17 && t.onRiver && lucky('papyrus', 0.4)) makes.push('papyrus');
      if (c.cold > 2) makes.push('fur');
      if (k('glass') && t.pop > 5000 && lucky('glass', 0.35)) makes.push('glass');
      if (k('bronze') && t.pop > 1200 && t.has.has('copper') && t.has.has('tin') && lucky('bronze', 0.6)) makes.push('bronze');
      if (taken.has(t.id)) makes.push('slave');
      t.makes = makes;
      t.has = new Set(makes);
    }
  }

  /** How much a town wants of a good, 0..1. */
  private wants(t: Town, f: Folk, good: Good, treeless: boolean): number {
    const rich = ramp(t.pop, 600, 12_000);
    const k = (tech: keyof typeof TECH): boolean => f.tech[TECH[tech]]! >= 0;
    switch (good) {
      case 'tin':
        return k('copper') ? (k('bronze') ? 0.35 + 0.65 * rich : 0.15 + 0.2 * rich) * (k('iron') ? 0.55 : 1) : 0;
      case 'copper':
        return k('copper') ? 0.3 + 0.6 * rich : 0.08;
      case 'iron':
        return k('iron') ? 0.4 + 0.4 * rich : 0;
      case 'timber':
        return treeless ? 0.2 + 0.8 * rich : 0;
      case 'grain':
        return clamp01(0.7 * ramp(t.pop / Math.max(1, t.room), 0.8, 1.1) * rich + t.hunger);
      case 'salt':
        return 0.3 + 0.3 * rich;
      case 'horse':
        return k('horse') ? 0.6 * rich : 0;
      case 'papyrus':
        return f.letters >= 0 ? 0.3 + 0.5 * rich : 0.05 * rich;
      case 'fish':
      case 'honey':
      case 'pot':
      case 'wool':
        return 0.25 + 0.2 * rich;
      case 'lead':
      case 'bitumen':
      case 'cinnabar':
      case 'obsidian':
        return 0.12 + 0.25 * rich;
      default:
        return 0.75 * rich;
    }
  }

  private carry(w: World): Map<number, { volume: number; goods: { good: Good; toward: 'a' | 'b' }[] }> {
    const { roads } = this;
    const flows = new Map<number, { volume: number; goods: { good: Good; toward: 'a' | 'b' }[] }>();
    const income = new Float64Array(w.towns.length);
    const price = (a: Town, b: Town, days: number): number => {
      let d = days;
      if (a.realm !== b.realm) {
        d += 0.25;
        if (a.realm >= 0 && b.realm >= 0) {
          const r = w.realm(a.realm);
          if (r.wars.some((x) => w.wars[x]!.attacker === b.realm || w.wars[x]!.defender === b.realm)) d = d * 3 + 4;
          else if ((r.grudges.get(b.realm)?.weight ?? 0) > 0.6) d *= 1.6;
        }
      } else if (a.realm >= 0) d *= 0.8;
      return d * (1 + 0.8 * Math.max(a.hunger, b.hunger));
    };
    const treeless = new Map<SettlementId, boolean>();
    for (const t of w.liveTowns) treeless.set(t.id, !t.makes.includes('timber'));
    for (const ware of WARES) {
      const sources = w.liveTowns.filter((t) => t.makes.includes(ware.good));
      if (sources.length === 0) continue;
      roads.search(w, sources.map((t) => t.id), ware.range, price);
      for (const id of roads.settled) {
        const from = roads.source(id);
        if (from === id) continue;
        const t = w.town(id);
        const far = roads.far(id);
        const wish = this.wants(t, w.folk(t.people), ware.good, treeless.get(id)!);
        const volume = wish * ware.worth * (1 - far / ware.range);
        if (volume < 0.05) continue;
        t.has.add(ware.good);
        const s = w.town(from);
        const size = 1 + 5 * ramp(Math.min(t.pop, 40_000), 500, 30_000);
        income[id] = income[id]! + 34 * volume * size;
        income[from] = income[from]! + 40 * volume * size;
        // Everyone on the way takes a toll, and most of what they know of the world comes with it.
        for (let x = id, p = roads.before(id); p >= 0; x = p, p = roads.before(p)) {
          const l = linkTo(w.town(p), x);
          if (l) l.traffic += volume;
          const back = linkTo(w.town(x), p);
          if (back) back.traffic += volume;
          if (p !== from) income[p] = income[p]! + 13 * volume * size;
        }
        const a = Math.min(id, from);
        const b = Math.max(id, from);
        const key = a * 65536 + b;
        let flow = flows.get(key);
        if (!flow) {
          flow = { volume: 0, goods: [] };
          flows.set(key, flow);
        }
        flow.volume += volume * (0.35 + 0.65 * ramp(t.pop, 800, 9000)) * ramp(far, 0.8, 3);
        flow.goods.push({ good: ware.good, toward: id === a ? 'a' : 'b' });
        if (s.people !== t.people) {
          const pk = Math.min(s.people, t.people) * 65536 + Math.max(s.people, t.people);
          let c = w.commerce.get(pk);
          if (!c) {
            c = { volume: 0, goods: new Set() };
            w.commerce.set(pk, c);
          }
          c.volume = 1 - (1 - c.volume) * (1 - Math.min(0.5, 0.09 * volume));
          c.goods.add(ware.good);
        }
      }
    }
    for (const t of w.liveTowns) {
      const f = w.folk(t.people);
      const market = t.rec.works.some((x) => (x.kind === 'market' || x.kind === 'harbour') && standing(x)) ? 1.2 : 1;
      const now = income[t.id]! * market * (f.tech[TECH.coinage]! >= 0 ? 1.25 : 1) * (1 - 0.6 * w.dusk);
      t.trade += (now - t.trade) * 0.6;
    }
    return flows;
  }

  /** Open, continue and close the routes worth remembering. */
  private keepRoutes(w: World, flows: Map<number, { volume: number; goods: { good: Good; toward: 'a' | 'b' }[] }>): void {
    const perTown = new Map<SettlementId, number>();
    const best = [...flows].map(([key, f]) => ({ key, f, v: clamp01(f.volume / 9) })).filter((x) => x.v >= NOTABLE * (this.active.has(x.key) ? 0.6 : 1));
    best.sort((x, y) => y.v - x.v || x.key - y.key);
    const kept = new Set<number>();
    for (const { key, f, v } of best) {
      const a = Math.floor(key / 65536);
      const b = key % 65536;
      const na = perTown.get(a) ?? 0;
      const nb = perTown.get(b) ?? 0;
      const old = this.active.get(key);
      if (!old && (na >= 3 || nb >= 3)) continue;
      perTown.set(a, na + 1);
      perTown.set(b, nb + 1);
      kept.add(key);
      if (old) {
        old.route.to = w.year;
        old.route.volume = Math.round(Math.max(old.route.volume, v) * 100) / 100;
        for (const g of f.goods) if (!old.route.goods.some((x) => x.good === g.good && x.toward === g.toward)) old.route.goods.push(g);
        continue;
      }
      const path = this.trace(w, a, b);
      if (path.length === 0) continue;
      const route: TradeRoute = { id: w.routes.length, a, b, from: w.year, to: w.year, goods: f.goods.slice(), path, volume: Math.round(v * 100) / 100 };
      w.routes.push(route);
      this.active.set(key, { route, since: w.year });
    }
    for (const [key, r] of [...this.active]) {
      if (kept.has(key)) continue;
      const ends = [r.route.a, r.route.b].map((t) => w.settlements[t]!.abandoned).filter((y) => y >= 0);
      r.route.to = Math.min(w.year, r.route.to + EPOCH_YEARS - 1, ...ends);
      this.active.delete(key);
    }
  }

  private trace(w: World, a: SettlementId, b: SettlementId): number[] {
    this.roads.search(w, [a], 130);
    if (this.roads.far(b) === Infinity) return [];
    const stops: SettlementId[] = [];
    for (let x = b; x >= 0; x = this.roads.before(x)) stops.push(x);
    stops.reverse();
    const path = [w.town(a).cell];
    for (let k = 0; k + 1 < stops.length; k++) {
      const l = linkTo(w.town(stops[k]!), stops[k + 1]!);
      if (!l) return [];
      for (let q = 1; q < l.path.length; q++) path.push(l.path[q]!);
    }
    return path;
  }

  /** Merchants who come every year in the end keep a house, then a street, then a temple. */
  private quarters(w: World): void {
    for (const t of w.liveTowns)
      for (const q of t.rec.quarters) {
        if (q.to >= 0) continue;
        const key = Math.min(t.id, q.home) * 65536 + Math.max(t.id, q.home);
        const gone = !w.town(q.home).alive || !w.folk(q.comm).alive || t.people === q.comm;
        if (gone || (!this.active.has(key) && w.chance(0.35, 'leave', t.id, q.home, w.year))) q.to = w.year;
        else w.ties.push({ a: q.comm, b: t.people, kind: 'colony', strength: 0.14, from: w.year, until: w.year + EPOCH_YEARS });
      }
    for (const key of [...this.active.keys()].sort((x, y) => x - y)) {
      const { route, since } = this.active.get(key)!;
      if (w.year - since < 50 || route.volume < 0.2) continue;
      const a = w.town(route.a);
      const b = w.town(route.b);
      if (a.people === b.people || !w.chance(0.12 + 0.2 * route.volume, 'quarter', key, w.year)) continue;
      const home = a.pop * (1 + w.folk(a.people).prestige) > b.pop * (1 + w.folk(b.people).prestige) ? a : b;
      const host = home === a ? b : a;
      if (host.pop < 1200 || host.rec.quarters.filter((q) => q.to < 0).length >= 4 || host.rec.quarters.some((q) => q.to < 0 && q.home === home.id)) continue;
      host.rec.quarters.push({ from: w.year, to: -1, comm: home.people, home: home.id });
    }
  }

  /** When everybody wants an ore that nobody digs, somebody goes and lives in the mountains. */
  private prospect(w: World, towns: Towns): void {
    const { geo, planet, serves } = w;
    if (w.liveTowns.length >= towns.most || w.dusk > 0.3) return;
    for (const d of planet.deposits) {
      const pull = { tin: 0.16, copper: 0.05, silver: 0.05, gold: 0.06, salt: 0.03, lapis: 0.05, turquoise: 0.03 }[d.mineral as string];
      if (!pull) continue;
      const i = geo.at[d.cell]!;
      if (i < 0 || serves[i]! >= 0 || w.town0(i)) continue;
      const need = NEEDS[d.mineral];
      if (!w.chance(pull * d.richness, 'prospect', d.cell, d.mineral, w.year)) continue;
      // For tin people have walked half a year.
      w.paths.flood([d.cell], d.mineral === 'tin' ? 34 : 14, 1.4);
      let best: Town | undefined;
      let score = 0;
      for (const t of w.liveTowns) {
        const days = w.paths.cost(t.cell);
        if (days === Infinity || t.pop < 1500) continue;
        if (need && w.folk(t.people).tech[TECH[need]]! < 0) continue;
        const s = t.pop / (1 + days);
        if (s > score) {
          score = s;
          best = t;
        }
      }
      if (!best) continue;
      // Miners come from the town that sends them; if the hills are peopled, the place is theirs as much as hers.
      const local = w.comm[i]!;
      const by = local >= 0 && w.roll('miners', d.cell, w.year) < 0.5 ? local : best.people;
      const t = towns.found(w, i, { by, mother: best.id, as: 'mine', people: 350, realm: -1, weight: 0.18 });
      t.order = best.order * 0.8;
      // Until the first loads come down the mountain, the mother town sends them bread.
      t.trade = 600;
      if (w.liveTowns.length >= towns.most) return;
    }
  }
}
