/**
 * Useful arts: where each can arise, and how it travels along contact. Farming starts in a few hearths; everything else
 * waits for its conditions, which are mostly a matter of what lies in the ground, who the neighbours are, and how many
 * people live close together.
 */
import { clamp01, ramp } from '../kernel/index.ts';
import { BIOMES } from '../planet/types.ts';
import { capacity, usesOf } from './demography.ts';
import { arcKm } from './weather.ts';
import type { Peoples } from './peoples.ts';
import { setWay } from './peoples.ts';
import type { CommId, Contact, EventId, Good, SettlementId, Tech } from './types.ts';
import { TECH, type Folk, type Town, type World } from './world.ts';

interface Art {
  tech: Tech;
  needs: Tech[];
  /** No earlier than this many years after the first fields anywhere. */
  after: number;
  /** Chance per epoch that one people in ideal conditions hits on it by itself. */
  rate: number;
  /** How readily neighbours take it up, per epoch at full contact. */
  spread: number;
  /** 0..1, how much use the people's country and circumstances have for it. */
  fit(s: Setting): number;
  /** Worth a line in the chronicle when it is taken over from strangers. */
  notable?: boolean;
  /** What an inventor must know on top of `needs`; those who are shown the thing can do without. */
  toInvent?: Tech;
}

/** What an art can depend on, gathered once per people and epoch. */
interface Setting {
  f: Folk;
  big: Town | undefined;
  has: (g: Good) => boolean;
  ore: (g: Good) => boolean;
  /** Mean temperature at the heartland. */
  temp: number;
  desert: number;
  sunny: number;
}

const settled = (s: Setting): number => (s.f.way === 'farmer' ? 1 : s.f.way === 'fisher' ? 0.35 : 0.15);
const urban = (s: Setting, pop: number): number => (s.big ? ramp(s.big.pop, pop * 0.4, pop) : 0);

const ARTS: Art[] = [
  { tech: 'herding', needs: [], after: 150, rate: 0.06, spread: 0.3, fit: (s) => (s.f.way === 'farmer' ? 0.35 + 0.65 * clamp01(1.4 * s.f.grass) : 0.45 * ramp(s.f.grass, 0.35, 0.8)), notable: true, toInvent: 'farming' },
  { tech: 'pottery', needs: [], after: 0, rate: 0.035, spread: 0.5, fit: (s) => settled(s) },
  { tech: 'weaving', needs: [], after: 250, rate: 0.03, spread: 0.45, fit: (s) => (s.f.tech[TECH.herding]! >= 0 || s.f.tech[TECH.farming]! >= 0 ? 0.4 + 0.6 * settled(s) : 0) },
  { tech: 'irrigation', needs: ['farming'], after: 450, rate: 0.06, spread: 0.3, fit: (s) => (s.f.way === 'farmer' ? clamp01(1.6 * s.f.valley * ramp(s.temp, 8, 15)) : 0) },
  { tech: 'copper', needs: ['pottery'], after: 700, rate: 0.03, spread: 0.32, fit: (s) => (s.ore('copper') ? 1 : s.has('copper') ? 0.6 : 0.1) * (0.3 + 0.7 * settled(s)) },
  { tech: 'brick', needs: ['farming'], after: 800, rate: 0.04, spread: 0.3, fit: (s) => settled(s) * (0.25 + 0.75 * urban(s, 1500)) },
  { tech: 'wine', needs: ['farming', 'pottery'], after: 900, rate: 0.035, spread: 0.22, fit: (s) => s.sunny },
  { tech: 'wheel', needs: ['farming', 'herding'], after: 1100, rate: 0.012, spread: 0.36, fit: (s) => ramp(s.f.rough, 2.6, 1.2) * (0.4 + 0.6 * settled(s)) },
  { tech: 'sail', needs: ['weaving'], after: 1100, rate: 0.02, spread: 0.42, fit: (s) => clamp01(1.5 * s.f.shore + 0.4 * s.f.valley - 0.2), notable: true },
  { tech: 'horse', needs: ['herding'], after: 1200, rate: 0.03, spread: 0.34, fit: (s) => clamp01(1.5 * s.f.grass * ramp(s.temp, 21, 12) + (s.f.way === 'herder' ? 0.25 : 0.1)), notable: true },
  { tech: 'bronze', needs: ['copper'], after: 1600, rate: 0.06, spread: 0.36, fit: (s) => (s.has('tin') || s.ore('tin') ? (s.has('copper') || s.ore('copper') ? 1 : 0) : 0), notable: true },
  { tech: 'camel', needs: ['herding'], after: 1700, rate: 0.035, spread: 0.34, fit: (s) => clamp01(2.2 * s.desert), notable: true },
  { tech: 'dye', needs: ['weaving'], after: 1800, rate: 0.008, spread: 0.1, fit: (s) => clamp01(1.4 * s.f.shore) * ramp(s.temp, 9, 16) * urban(s, 3000) },
  { tech: 'chariot', needs: ['horse', 'wheel', 'bronze'], after: 2200, rate: 0.03, spread: 0.36, fit: (s) => ramp(s.f.rough, 2.6, 1.3) * (0.35 + 0.65 * urban(s, 4000)), notable: true },
  { tech: 'glass', needs: ['copper', 'pottery'], after: 2500, rate: 0.006, spread: 0.12, fit: (s) => urban(s, 9000) * (0.4 + 0.6 * clamp01(2 * s.desert + s.f.shore)) },
  { tech: 'iron', needs: ['copper'], after: 3300, rate: 0.01, spread: 0.3, fit: (s) => (s.ore('iron') ? 1 : 0.35) * (s.f.way === 'forager' ? 0.2 : 1), notable: true },
  { tech: 'aqueduct', needs: ['brick', 'irrigation'], after: 3600, rate: 0.012, spread: 0.16, fit: (s) => urban(s, 25_000) },
  { tech: 'coinage', needs: ['copper'], after: 3800, rate: 0.012, spread: 0.26, fit: (s) => (s.has('silver') || s.has('gold') || s.ore('silver') || s.ore('gold') ? 1 : 0.2) * urban(s, 9000), notable: true },
];

export class Arts {
  /** Places where plants worth sowing grow wild, and the year somebody sows them. */
  private readonly hearths: { li: number; year: number }[] = [];
  private firstFields = -1;

  constructor(w: World) {
    const { geo, planet } = w;
    const rng = w.rng.fork('hearths');
    const score = new Float64Array(geo.n);
    // A valley with nothing behind it feeds a village and not a way of life: look at the country around as well.
    let wide = new Float64Array(geo.n);
    for (let i = 0; i < geo.n; i++) wide[i] = Math.min(3, geo.farm[i]! / geo.grid.areaKm2[geo.cell[i]!]!);
    for (let round = 0; round < 12; round++) {
      const next = new Float64Array(geo.n);
      for (let i = 0; i < geo.n; i++) {
        let sum = wide[i]!;
        for (let k = geo.start[i]!; k < geo.start[i + 1]!; k++) sum += wide[geo.adj[k]!]!;
        next[i] = sum / (1 + geo.start[i + 1]! - geo.start[i]!);
      }
      wide = next;
    }
    const sow = { forage: 0, farm: 1, flood: 0.35, herd: 0, fish: 0 };
    for (let i = 0; i < geo.n; i++) {
      if (w.comm[i]! < 0 || geo.massCells[geo.mass[i]!]! * geo.spacing * geo.spacing < 400_000) continue;
      const c = geo.cell[i]!;
      const km2 = geo.grid.areaKm2[c]!;
      const yields = Math.min(4, capacity(geo, sow, i) / km2);
      const dryWinter = ramp(planet.rainSeason[c]!, -0.15, -0.6);
      const wetSummer = 0.55 * ramp(planet.rainSeason[c]!, 0.35, 0.75) * ramp(planet.rain[c]!, 2200, 1200);
      const oasis = 0.9 * ramp(geo.flood[i]! / km2, 1, 9);
      score[i] = yields * (0.12 + Math.max(dryWinter, wetSummer, oasis)) * ramp(wide[i]!, 0.1, 0.9) * (0.55 + 0.45 * w.roll('hearth', c));
    }
    const count = Math.min(rng.between(4, 5), Math.max(2, Math.round(geo.n / 700)));
    const apart = 1.05 * geo.grid.radiusKm;
    for (let k = 0; k < count; k++) {
      let best = -1;
      let most = 0;
      for (let i = 0; i < geo.n; i++) {
        if (score[i]! <= most) continue;
        if (this.hearths.some((h) => arcKm(w, geo.cell[h.li]!, geo.cell[i]!) < apart)) continue;
        most = score[i]!;
        best = i;
      }
      if (best < 0) break;
      this.hearths.push({ li: best, year: k === 0 ? rng.between(50, 250) : rng.between(150, 700 + 200 * k) });
    }
  }

  epoch(w: World, peoples: Peoples): void {
    for (const h of this.hearths) if (h.year >= w.year && h.year < w.year + 25) this.sow(w, peoples, h.li);
    if (this.firstFields < 0) return;
    const settings = new Map<CommId, Setting>();
    for (const f of w.liveFolks) settings.set(f.id, settingOf(w, peoples, f));
    this.discover(w, settings);
    this.spread(w, settings);
  }

  /** A band beside the right hillside becomes a farming people. */
  private sow(w: World, peoples: Peoples, li: number): void {
    const { geo } = w;
    const c = w.comm[li]!;
    if (c < 0) return;
    const f = w.folk(c);
    if (f.tech[TECH.farming]! >= 0) return;
    const drover = usesOf({ ...f, way: 'farmer' });
    const patch = peoples
      .cellsOf(c)
      .filter((i) => arcKm(w, geo.cell[li]!, geo.cell[i]!) < Math.max(170, 1.2 * geo.spacing) && capacity(geo, drover, i) > 0);
    let g = f;
    if (patch.length > 0 && patch.length < 0.6 * f.cells) g = peoples.branch(w, f, patch, 'farmer', []);
    this.gain(w, g, 'farming', -1, -1);
    setWay(w, g, 'farmer');
    if (this.firstFields < 0) this.firstFields = w.year;
  }

  private gain(w: World, f: Folk, tech: Tech, from: CommId, cause: EventId): void {
    f.tech[TECH[tech]] = w.year;
    f.uses = usesOf(f);
    w.techs.push({ tech, comm: f.id, year: w.year, from });
    if (from < 0) w.firsts.set(tech, w.log({ t: 'invention', tech, comm: f.id, settlement: biggestTown(w, f)?.id ?? -1 }, 0.3, [cause]));
  }

  private discover(w: World, settings: ReadonlyMap<CommId, Setting>): void {
    const since = w.year - this.firstFields;
    for (const art of ARTS) {
      if (since < art.after) continue;
      const known = w.firsts.has(art.tech);
      for (const f of w.liveFolks) {
        if (f.tech[TECH[art.tech]]! >= 0 || !ready(f, art) || (art.toInvent && f.tech[TECH[art.toInvent]]! < 0)) continue;
        // Once the thing exists somewhere, most who could have invented it hear of it instead.
        const p = art.rate * art.fit(settings.get(f.id)!) * (known ? 0.2 : 1) * (0.4 + 0.6 * ramp(f.pop, 5_000, 80_000));
        if (w.chance(p, 'invent', art.tech, f.id, w.year)) this.gain(w, f, art.tech, -1, -1);
      }
    }
  }

  private spread(w: World, settings: ReadonlyMap<CommId, Setting>): void {
    const last = w.contacts[w.contacts.length - 1];
    if (!last) return;
    // The strongest teacher of each art for each people, so that one gain has one source.
    const offers = new Map<number, { p: number; from: CommId; via: Contact }>();
    const offer = (contact: Contact, from: CommId, to: CommId): void => {
      const a = w.folk(from);
      const b = w.folk(to);
      if (!a.alive || !b.alive) return;
      const awe = 1 + 0.6 * Math.max(0, a.prestige - b.prestige);
      ARTS.forEach((art, k) => {
        const t = TECH[art.tech];
        if (a.tech[t]! < 0 || a.tech[t] === w.year || b.tech[t]! >= 0 || !ready(b, art)) return;
        const p = art.spread * art.fit(settings.get(to)!) * Math.min(1, 1.6 * contact.intensity) * awe;
        const key = to * 32 + k;
        if (p > 0.004 && p > (offers.get(key)?.p ?? 0)) offers.set(key, { p, from, via: contact });
      });
      // Taking up the plough means giving up a way of life; most who could, wait until the settlers are at the door.
      if (a.way === 'farmer' && b.tech[TECH.farming]! < 0) {
        const s = settings.get(to)!;
        const land = clamp01(farmShare(w, b) * 1.3);
        const p = 0.03 * Math.min(1, 1.6 * contact.intensity) * land * (s.f.way === 'fisher' ? 0.8 : 1);
        const key = to * 32 + 31;
        if (p > 0.002 && p > (offers.get(key)?.p ?? 0)) offers.set(key, { p, from, via: contact });
      }
    };
    for (const c of last.contacts) {
      offer(c, c.a, c.b);
      offer(c, c.b, c.a);
    }
    for (const key of [...offers.keys()].sort((x, y) => x - y)) {
      const o = offers.get(key)!;
      const to = Math.floor(key / 32);
      const k = key % 32;
      const tech = k === 31 ? 'farming' : ARTS[k]!.tech;
      if (!w.chance(o.p, 'adopt', tech, to, w.year)) continue;
      const f = w.folk(to);
      this.gain(w, f, tech, o.from, -1);
      w.lessons.push({ from: o.from, to, tech });
      const strange = w.kinship(o.from, to) < 0.2;
      if (k === 31 || (ARTS[k]!.notable && strange)) w.log({ t: 'adoption', tech, comm: to, from: o.from }, 0.12 + (k === 31 ? 0.1 : 0), [w.firsts.get(tech) ?? -1]);
    }
  }
}

const ready = (f: Folk, art: Art): boolean => art.needs.every((t) => f.tech[TECH[t]]! >= 0);

/** Share of a people that lives where fields would feed more than hunting does. */
function farmShare(w: World, f: Folk): number {
  const { geo } = w;
  const plough = usesOf({ ...f, way: 'farmer' });
  let good = 0;
  let all = 0;
  for (let i = 0; i < geo.n; i++) {
    if (w.comm[i] !== f.id) continue;
    all++;
    if (capacity(geo, plough, i) > 1.7 * capacity(geo, f.uses, i)) good++;
  }
  return all > 0 ? good / all : 0;
}

export function biggestTown(w: World, f: Folk): Town | undefined {
  let best: Town | undefined;
  for (const t of w.liveTowns) if (t.people === f.id && (!best || t.pop > best.pop)) best = t;
  return best;
}

function settingOf(w: World, peoples: Peoples, f: Folk): Setting {
  const { geo, planet } = w;
  const goods = new Set<Good>();
  const ores = new Set<Good>();
  let desert = 0;
  let sunny = 0;
  const cells = peoples.cellsOf(f.id);
  for (const i of cells) {
    const b = BIOMES[planet.biome[geo.cell[i]!]!]!;
    if (b === 'desert' || b === 'cold-desert') desert++;
    if (b === 'mediterranean') sunny++;
    for (const d of geo.ore.get(i) ?? []) ores.add(d.mineral);
  }
  const mine: SettlementId[] = [];
  for (const t of w.liveTowns)
    if (t.people === f.id) {
      mine.push(t.id);
      for (const g of t.has) goods.add(g);
    }
  const n = Math.max(1, cells.length);
  return {
    f,
    big: biggestTown(w, f),
    has: (g) => goods.has(g),
    ore: (g) => ores.has(g),
    temp: f.core >= 0 ? planet.temp[geo.cell[f.core]!]! : 0,
    desert: desert / n,
    sunny: clamp01((2 * sunny) / n),
  };
}
