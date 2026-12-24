/**
 * Writing as a historical accident: it needs a big town, somebody who keeps accounts, and goods from far away, all at once.
 * Then it spreads from clerk to clerk, is bent to other languages, tidied up by learned kings, and forgotten when nobody
 * pays clerks any more.
 */
import { ramp, type Rng } from '../kernel/index.ts';
import { newcomer } from './persons.ts';
import type { Sim } from './sim.ts';
import type { CellId } from '../planet/types.ts';
import type { CommId, PolityId, WritingTradition } from './types.ts';
import type { Folk, Realm, World } from './world.ts';
import { standing } from './weather.ts';

/** Before this nobody has enough to count. */
const EARLIEST = 2900;

export class Letters {
  private readonly s: Sim;
  private readonly w: World;
  /** Last year each tradition was seen in use. */
  private readonly seen: number[] = [];
  /** Year in which each people's own language was first written. */
  private readonly first = new Map<CommId, number>();

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
  }

  /** Year in which the language that a people speaks in `year` was first written down, in its own past; -1 if it never was. */
  writtenIn(comm: CommId, year: number): number {
    let c = comm;
    let until = year;
    while (c >= 0) {
      const first = this.first.get(c);
      if (first !== undefined && first <= until) return first;
      const { from, next } = this.w.source(c, until);
      c = next;
      until = from;
    }
    return -1;
  }

  /** Whether a people has ever been ruled by, or dealt closely with, people who wrote. */
  metWriters(f: Folk): boolean {
    const line = new Set<CommId>();
    for (let c = f.id; c >= 0; c = this.w.communities[c]!.parent) line.add(c);
    return this.w.contacts.some((e) => e.year >= EARLIEST && e.contacts.some((x) => x.intensity >= 0.3 && ((line.has(x.a) && (this.first.get(x.b) ?? Infinity) <= e.year) || (line.has(x.b) && (this.first.get(x.a) ?? Infinity) <= e.year))));
  }

  /** From now on a people's own language is written with these signs. */
  private own(f: Folk, tradition: number): void {
    f.letters = tradition;
    if (!this.first.has(f.id)) this.first.set(f.id, this.w.year);
  }

  private living(): WritingTradition[] {
    return this.w.traditions.filter((t) => t.ended < 0);
  }

  /** A people keeps the script it knows while its language is still much the same as that of the script's makers. */
  private fits(tradition: number, r: Realm): boolean {
    return this.w.kinship(this.w.traditions[tradition]!.comm, r.people) > 0.45;
  }

  private take(r: Realm, tradition: number): void {
    const { w } = this;
    if (r.letters === tradition) return;
    this.drop(r);
    r.letters = tradition;
    r.rec.writing.push({ from: w.year, to: -1, tradition });
    this.seen[tradition] = w.year;
    const f = w.folk(r.people);
    if (this.fits(tradition, r)) this.own(f, tradition);
  }

  private drop(r: Realm): void {
    const last = r.rec.writing[r.rec.writing.length - 1];
    if (last && last.to < 0) last.to = this.w.year;
    if (r.letters >= 0) this.seen[r.letters] = this.w.year;
    r.letters = -1;
  }

  private create(r: Realm, parent: number, how: WritingTradition['how'], causes: number[], rng: Rng): number {
    const { w } = this;
    const id = w.traditions.length;
    const ruler = w.persons[r.ruler]!.traits;
    const purpose: WritingTradition['purpose'] = how === 'invented' ? (rng.chance(0.75) ? 'accounts' : 'ritual') : (rng.pickWeighted(['accounts', 'display', 'ritual', 'letters'] as const, (_, k) => [1, 0.4 + ruler.vain, 0.3 + ruler.pious, 0.8][k]!) ?? 'accounts');
    const t: WritingTradition = { id, parent, how, year: w.year, ended: -1, at: r.capital, comm: r.people, purpose };
    if (how !== 'invented' ? rng.chance(0.45) : rng.chance(0.15)) {
      const scribe = newcomer(w, r.people, rng.chance(0.85) ? 'm' : 'f', rng.between(30, 60), r.id, { learned: 1 });
      w.persons[scribe]!.roles.push({ from: w.year, to: -1, role: 'scribe', at: r.capital, polity: r.id });
      t.inventor = scribe;
    }
    w.traditions.push(t);
    this.seen.push(w.year);
    this.take(r, id);
    this.own(w.folk(r.people), id);
    w.log({ t: 'writing', tradition: id, settlement: r.capital }, how === 'invented' ? 0.65 : 0.45, causes);
    return id;
  }

  /** A new state takes over the clerks of the one before it, if there still are any. */
  inherit(r: Realm, from: PolityId): void {
    const { w } = this;
    const seat = w.town(r.capital);
    let tradition = from >= 0 ? w.realm(from).letters : -1;
    if (tradition < 0) {
      const { rule } = seat.rec;
      for (let k = rule.length - 2; k >= 0 && tradition < 0; k--) {
        const p = rule[k]!.polity;
        if (p < 0 || rule[k + 1]!.from < w.year - 60) continue;
        const last = w.polities[p]!.writing[w.polities[p]!.writing.length - 1];
        if (last && (last.to < 0 || last.to > w.year - 60)) tradition = last.tradition;
      }
    }
    if (tradition < 0 || w.traditions[tradition]!.ended >= 0 || this.s.ending.mute(seat.id)) return;
    if (w.chance(0.85 * (1 - 0.8 * w.dusk) * (0.5 + 0.5 * seat.order), 'clerks', r.id)) this.take(r, tradition);
  }

  close(r: Realm): void {
    this.drop(r);
  }

  /** A learned ruler has the script put in order. Sometimes what comes out is a new script. */
  reform(r: Realm, rng: Rng): boolean {
    const { w } = this;
    if (r.letters < 0 || w.dusk > 0) return false;
    const old = w.traditions[r.letters]!;
    const wanted = this.living().length < 5 && w.traditions.length < 9;
    if (wanted && w.year - old.year > 300 && rng.chance(0.4)) {
      const id = this.create(r, old.id, old.comm === r.people ? 'reformed' : 'borrowed', [], rng);
      for (const v of r.vassals) if (w.realm(v).letters === old.id && this.fits(id, w.realm(v))) this.take(w.realm(v), id);
    }
    return true;
  }

  /** Every 25 years: who learns to write, who makes the script his own, who forgets. */
  epoch(): void {
    const { w } = this;
    if (w.year < EARLIEST) return;
    const invented = w.traditions.filter((t) => t.how === 'invented').length;
    for (const r of w.liveRealms.slice()) {
      const rng = w.rng.fork('letters', r.id, w.year);
      if (r.letters >= 0) this.keep(r, rng);
      else if (!this.learn(r, rng) && invented < 3) this.invent(r, rng);
    }
    for (const r of w.liveRealms) if (r.letters >= 0) this.seen[r.letters] = w.year;
    for (const t of this.living()) {
      if (w.year - this.seen[t.id]! < 40) continue;
      t.ended = this.seen[t.id]!;
      for (const f of w.liveFolks) if (f.letters === t.id) f.letters = -1;
    }
  }

  private keep(r: Realm, rng: Rng): void {
    const { w } = this;
    const seat = w.town(r.capital);
    if (seat.pop < 900 && rng.chance(0.3 + 0.4 * w.dusk)) {
      this.drop(r);
      return;
    }
    if (this.fits(r.letters, r)) {
      this.own(w.folk(r.people), r.letters);
      return;
    }
    // Foreign signs for a foreign tongue serve well enough for a while; then somebody tries to write as people speak.
    if (w.dusk > 0 || w.traditions.length >= 9) return;
    const own = w.folk(r.people).letters;
    if (own >= 0 && w.traditions[own]!.ended < 0) {
      if (rng.chance(0.25)) this.take(r, own);
      return;
    }
    const { learned } = w.persons[r.ruler]!.traits;
    const crowd = this.living().length;
    if (seat.pop > 1800 && rng.chance((0.05 + 0.16 * learned) * ramp(crowd, 7, 3))) this.create(r, r.letters, 'borrowed', [], rng);
  }

  /** Clerks are hired from neighbours, lords and trading partners. */
  private learn(r: Realm, rng: Rng): boolean {
    const { w, s } = this;
    if (r.kind === 'chiefdom' || s.ending.mute(r.capital)) return false;
    const offers = new Map<number, number>();
    const offer = (q: Realm, force: number): void => {
      if (!q.alive || q.letters < 0) return;
      const v = force * (this.fits(q.letters, r) ? 1.5 : 0.6) * (0.6 + w.folk(q.people).prestige);
      offers.set(q.letters, 1 - (1 - (offers.get(q.letters) ?? 0)) * (1 - Math.min(0.9, v)));
    };
    for (const n of s.states.neighbours(r)) offer(n.realm, 0.22 / (1 + n.days / 6));
    if (r.overlord >= 0) offer(w.realm(r.overlord), 0.4);
    for (const v of r.vassals) offer(w.realm(v), 0.3);
    for (const id of r.towns) for (const q of w.town(id).rec.quarters) if (q.to < 0 && w.town(q.home).realm >= 0) offer(w.realm(w.town(q.home).realm), 0.25);
    let best = -1;
    let most = 0;
    for (const [t, v] of offers)
      if (v > most || (v === most && t < best)) {
        best = t;
        most = v;
      }
    if (best < 0) return false;
    const seat = w.town(r.capital);
    if (rng.chance(most * ramp(seat.pop, 700, 3500) * (1 - w.dusk))) {
      this.take(r, best);
      return true;
    }
    return most > 0.05;
  }

  private invent(r: Realm, rng: Rng): void {
    const { w } = this;
    const seat = w.town(r.capital);
    if (w.dusk > 0) return;
    const houses = seat.rec.works.filter((x) => (x.kind === 'temple' || x.kind === 'palace' || x.kind === 'granary') && standing(x)).length;
    const far = ramp(seat.trade, 300, 3500);
    const known = this.w.traditions.length > 0;
    const late = known ? 1 : 1 + 4 * ramp(w.year, EARLIEST + 300, EARLIEST + 900);
    const p = 0.075 * late * ramp(seat.pop, 3500, 14_000) * ramp(seat.order, 0.6, 0.9) * Math.min(1, houses / 2) * (0.15 + 0.85 * far);
    if (!rng.chance(p)) return;
    // The idea may have come with a merchant, even if the signs did not.
    const heard = known && seat.trade > 1500 && rng.chance(0.6);
    const model = heard ? this.nearest(seat.cell) : -1;
    this.create(r, model, model >= 0 ? 'stimulated' : 'invented', [], rng);
  }

  /** The script used closest to a place, or -1. */
  private nearest(cell: CellId): number {
    const { w } = this;
    const { x, y, z } = w.geo.grid;
    let best = -1;
    let most = -2;
    for (const r of w.liveRealms) {
      if (r.letters < 0) continue;
      const c = w.town(r.capital).cell;
      const near = x[c]! * x[cell]! + y[c]! * y[cell]! + z[c]! * z[cell]!;
      if (near > most) {
        most = near;
        best = r.letters;
      }
    }
    return best;
  }
}
