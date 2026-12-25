/**
 * Pottery. Every people has potters who follow their mothers, and every so often one of them begins something new that
 * neighbours take up and grandchildren find old-fashioned. The shares of the styles in a layer rise and fall like bells, and
 * that is all seriation needs. Where there was trade there are other people's pots.
 */
import { clamp01, dexp, type Rng } from '../kernel/index.ts';
import type { Chronicle } from '../history/query.ts';
import type { CommId, SettlementId } from '../history/types.ts';
import type { Ware, WareId } from './types.ts';

const PER_PEOPLE = 256;
const SHAPES: Ware['shape'][] = ['bowl', 'cup', 'jar', 'jug', 'beaker', 'dish', 'flask'];
const COLOURS: Ware['colour'][] = ['buff', 'red', 'grey', 'black', 'brown', 'white'];
const FINISHES: Ware['finish'][] = ['plain', 'burnished', 'slipped', 'painted', 'combed', 'stamped', 'incised'];
const MOTIFS: NonNullable<Ware['motif']>[] = ['bands', 'waves', 'triangles', 'spirals', 'nets', 'dots', 'leaves', 'birds'];

export interface Share {
  ware: WareId;
  share: number;
}

export class Potters {
  private readonly own = new Map<CommId, Ware[]>();
  private readonly known = new Map<number, Share[]>();

  constructor(
    private readonly ch: Chronicle,
    private readonly rng: Rng,
  ) {}

  ware(id: WareId): Ware {
    return this.begun(Math.floor(id / PER_PEOPLE))[id % PER_PEOPLE]!;
  }

  /** The styles that potters of this people began, from its first year to its last. */
  private begun(comm: CommId): Ware[] {
    let out = this.own.get(comm);
    if (out) return out;
    out = [];
    const c = this.ch.history.communities[comm]!;
    const end = c.died < 0 ? this.ch.history.options.endYear + 150 : c.died;
    const clay = this.rng.fork('clay', comm);
    // The colour comes with the clay and the kiln, and those stay; what is done to the surface is fashion.
    const colour = clay.pick(COLOURS);
    for (const fine of [true, false]) {
      const rng = this.rng.fork('styles', comm, fine ? 1 : 0);
      // Founders arrive with something in their hands; a daughter people goes on with what its mother made.
      let year = c.parent < 0 ? Math.max(0, c.born) - rng.between(20, 80) : c.born + rng.between(15, 90);
      while (year < end && out.length < PER_PEOPLE - 1) {
        const life = fine ? rng.between(150, 340) : rng.between(420, 900);
        const painted = rng.chance(0.55);
        const finish = fine ? (painted ? 'painted' : rng.pick(FINISHES.filter((f) => f !== 'plain'))) : rng.pick(['plain', 'plain', 'combed', 'burnished'] as const);
        out.push({
          id: comm * PER_PEOPLE + out.length,
          comm,
          from: year,
          peak: year + Math.round(life * rng.range(0.3, 0.45)),
          to: year + life,
          shape: fine ? rng.pick(SHAPES) : rng.chance(0.6) ? 'cooking pot' : 'jar',
          colour: rng.chance(0.65) ? colour : rng.pick(COLOURS),
          finish,
          ...(finish === 'painted' || finish === 'stamped' || finish === 'incised' ? { motif: rng.pick(MOTIFS) } : {}),
          fine,
        });
        year += fine ? rng.between(55, 125) : rng.between(210, 420);
      }
    }
    this.own.set(comm, out);
    return out;
  }

  /** What the potters of a people make in a year: their own styles and those they brought from where they came from. */
  private made(comm: CommId, year: number): Share[] {
    const key = comm * 16384 + Math.max(0, Math.min(16383, year));
    let out = this.known.get(key);
    if (out) return out;
    out = [];
    let c: CommId = comm;
    let until = Infinity;
    for (let depth = 0; c >= 0 && depth < 6; depth++) {
      const people = this.ch.history.communities[c]!;
      for (const w of this.begun(c)) if (w.from < until) {
        const v = bell(w, year);
        if (v > 0) out.push({ ware: w.id, share: (w.fine ? 0.42 : 0.58) * v });
      }
      until = people.born;
      c = people.parent;
    }
    let sum = out.reduce((s, x) => s + x.share, 0);
    if (sum === 0) {
      // Between two styles people go on with the last one they had.
      const last = this.begun(comm).filter((w) => w.from <= year).at(-1) ?? this.begun(comm)[0];
      if (last) out.push({ ware: last.id, share: 1 });
      sum = 1;
    }
    for (const x of out) x.share /= sum;
    this.known.set(key, out);
    return out;
  }

  /** What is in use in a town in a year: shares of all vessels, by ware. `of` asks for the households of another people there. */
  inUse(town: SettlementId, year: number, of: CommId = this.ch.peopleOf(town, year)): Map<WareId, number> {
    const { ch } = this;
    const out = new Map<WareId, number>();
    const add = (list: readonly Share[], k: number, only?: (w: Ware) => boolean): void => {
      for (const x of list) if (!only || only(this.ware(x.ware))) out.set(x.ware, (out.get(x.ware) ?? 0) + x.share * k);
    };
    add(this.made(of, year), 1);
    // Fashions come over the hills with a generation's delay.
    for (const c of ch.contactsOf(of, year)) {
      if (c.kind !== 'neighbour' && c.kind !== 'trade' && c.kind !== 'rule') continue;
      const other = c.a === of ? c.b : c.a;
      const looksUp = c.a === of ? c.prestige * -1 : c.prestige;
      add(this.made(other, year - 35), 0.1 * c.intensity * (1 + 0.6 * looksUp), (w) => w.fine);
    }
    // Wine and oil travel in jars, and good tableware for its own sake.
    for (const r of ch.routesOf(town, year)) {
      const far = r.a === town ? r.b : r.a;
      const people = ch.peopleOf(far, year);
      if (people < 0 || people === of) continue;
      const side = r.a === town ? 'a' : 'b';
      const jars = r.goods.some((g) => g.toward === side && (g.good === 'wine' || g.good === 'oil' || g.good === 'pot' || g.good === 'honey'));
      add(this.made(people, year - 5), (jars ? 0.13 : 0.035) * clamp01(r.volume), (w) => w.fine);
    }
    const sum = [...out.values()].reduce((a, b) => a + b, 0);
    if (sum > 0) for (const [k, v] of out) out.set(k, v / sum);
    return out;
  }
}

/** Slow to catch on, fast to spread, long to die out. */
function bell(w: Ware, year: number): number {
  if (year < w.from || year > w.to) return 0;
  const side = year < w.peak ? (w.peak - w.from) / 2.1 : (w.to - w.peak) / 2.3;
  const x = (year - w.peak) / Math.max(1, side);
  return dexp(-0.5 * x * x);
}
