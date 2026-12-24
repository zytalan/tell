/**
 * How the literate world ends. The seed picks a doom; from then on the same machinery that built the world up is asked to
 * carry a little more than it can. Afterwards come two thousand years without a record, in which one language after the
 * other falls silent, until one is left.
 */
import { clamp01, ramp, type Rng } from '../kernel/index.ts';
import type { Sim } from './sim.ts';
import { hollow } from './towns.ts';
import type { CommId, Doom, Polity, SettlementId } from './types.ts';
import { TECH, type Folk, type Realm, type World } from './world.ts';

const KINDS: Doom[] = ['plague', 'drought', 'winter', 'empire', 'sea-peoples', 'silting', 'slow-forgetting'];

export class Ending {
  private readonly s: Sim;
  private readonly w: World;
  /** The empire that swallows the others, in the ending of that name. */
  private great = -1;
  /** Year in which a town last had anybody who was paid to write. */
  private readonly wrote = new Map<SettlementId, number>();
  private readonly silent = new Set<SettlementId>();

  constructor(s: Sim) {
    this.s = s;
    this.w = s.w;
    const { w } = this;
    const rng = w.rng.fork('doom');
    const { endYear } = w.options;
    const kind = rng.pick(KINDS);
    const long = kind === 'slow-forgetting' || kind === 'silting' || kind === 'empire';
    const span = Math.min(Math.round(0.3 * endYear), long ? rng.between(210, 330) : rng.between(110, 230));
    w.doom = { kind, from: endYear - span, to: endYear };
  }

  /** What to write on the gravestone of a state that falls in these years. */
  cause(): NonNullable<Polity['end']>['cause'] {
    const { kind } = this.w.doom;
    return kind === 'plague' ? 'plague' : kind === 'drought' || kind === 'winter' || kind === 'silting' ? 'famine' : 'collapse';
  }

  yearly(): void {
    const { w } = this;
    const { kind, from } = w.doom;
    if (w.year < from) return;
    const rng = w.rng.fork('ending', w.year);
    if (kind === 'plague') this.waves(rng);
    else if (kind === 'empire') this.empire(rng);
    else if (kind === 'sea-peoples') this.fleets(rng);
    if (w.dusk > 0) this.wane();
    this.quieten();
  }

  /** The sickness comes back before the graves have settled. */
  private waves(rng: Rng): void {
    const { w, s } = this;
    if (!rng.chance(w.year === w.doom.from ? 1 : 0.06)) return;
    for (const t of w.liveTowns) t.immune = Math.min(t.immune, w.year + 4);
    const origin = rng.pickWeighted(w.liveTowns, (t) => (w.year > t.immune ? t.pop * (1 + t.trade) : 0)) ?? w.liveTowns[0];
    if (origin) s.plagues.start(origin, rng.range(0.55, 0.95), []);
  }

  /** One state outgrows all others, teaches them its language, and takes everything with it when it falls. */
  private empire(rng: Rng): void {
    const { w, s } = this;
    if (w.dusk > 0) {
      const r = this.great >= 0 ? w.realm(this.great) : undefined;
      if (r?.alive && w.dusk > 0.02) {
        r.drive = 1;
        s.states.breakUp(r, [r.shock]);
        for (const id of r.towns) w.town(id).trade *= 0.5;
        this.great = -1;
      }
      return;
    }
    let r = this.great >= 0 ? w.realm(this.great) : undefined;
    if (!r?.alive) {
      const order = w.liveRealms.filter((q) => q.kind !== 'chiefdom').sort((a, b) => b.levy - a.levy || a.id - b.id);
      r = order[0] ?? w.liveRealms[0];
      if (!r) return;
      this.great = r.id;
    }
    // Roads, posts, garrisons and a run of able men: not a miracle, only everything going right at once.
    r.drive = Math.min(2.6, r.drive + 0.05);
    r.spirit = Math.max(r.spirit, 0.85);
    r.calm = Math.max(r.calm, 0.62);
    r.burden = Math.min(r.burden, 0.3);
    r.right = Math.max(r.right, 0.5);
    r.bled *= 0.6;
    r.wealth = Math.max(r.wealth, 1);
    if (r.overlord >= 0) s.states.setOverlord(r, undefined);
    if (r.wars.length < 2 && rng.chance(0.45)) {
      const weak = s.states.neighbours(r).filter((n) => n.realm.overlord !== r.id);
      const q = weak.sort((a, b) => a.realm.levy - b.realm.levy || a.realm.id - b.realm.id)[0];
      if (q) s.wars.declare(r, q.realm, r.grudges.has(q.realm.id) ? 'insult' : 'glory', [r.grudges.get(q.realm.id)?.event ?? r.shock]);
    }
    for (const v of r.vassals.slice()) if (w.year - w.realm(v).lastWar > 12 && rng.chance(0.06)) s.rulers.annex(r, w.realm(v), 'union', [r.shock]);
    if (w.year % 25 === 0)
      for (const f of w.liveFolks) {
        const share = (f.under.get(r.id) ?? 0) / Math.max(1, f.pop);
        if (f.id !== r.people && share > 0.3) f.pull.set(r.people, (f.pull.get(r.people) ?? 0) + 0.22 * share * (1 - 0.6 * f.refuge));
      }
  }

  /** Ships full of people who have lost everything themselves. */
  private fleets(rng: Rng): void {
    const { w, s } = this;
    const t = ramp(w.year, w.doom.from, w.doom.from + 0.6 * (w.doom.to - w.doom.from));
    if (!rng.chance(0.18 + 0.5 * t)) return;
    const coast = w.liveTowns.filter((x) => w.planet.coastal[x.cell] === 1);
    if (coast.length === 0) return;
    const sailors = w.liveFolks.filter((f) => f.shore > 0.3 && f.pop > 1500 && f.tech[TECH.sail]! >= 0);
    const from: Folk | undefined = rng.pickWeighted(sailors.length > 0 ? sailors : w.liveFolks.filter((f) => f.shore > 0.2), (f) => (0.2 + f.shore) * (1.1 - f.prestige) * (0.3 + f.refuge));
    if (!from) return;
    const prey = coast.filter((x) => x.people !== from.id);
    const target = rng.pickWeighted(prey, (x) => (x.pop + 300) * (1 - 0.6 * x.wall));
    if (!target) return;
    const realm = target.realm >= 0 ? w.realm(target.realm) : undefined;
    if (rng.chance(0.14 + 0.14 * t) && from.pop > 4000) {
      s.hordes.descend(from, target, rng, 'pressure');
      return;
    }
    s.wars.sack(target, undefined, -1, 0.35 + 0.55 * t * rng.float(), [from.shock], rng, from.id);
    target.sieges++;
    if (realm?.alive) {
      realm.shock = target.shock.event;
      realm.shockYear = w.year;
      realm.calm = clamp01(realm.calm - 0.12);
      realm.bled = clamp01(realm.bled + 0.1);
    }
  }

  /** Towns empty from the edges inwards. */
  private wane(): void {
    const { w, s } = this;
    const d = w.dusk;
    for (const t of w.liveTowns) {
      const shelter = 0.4 + 0.6 * (1 - w.geo.refuge[t.li]!);
      // The fewer people are left between the old walls, the less there is to stay for.
      t.pop *= 1 - 0.034 * d * d * shelter * (0.5 + w.roll('wane', t.id)) * (1 + hollow(t));
    }
    for (const r of w.liveRealms.slice()) {
      if (!r.alive) continue;
      if (w.year >= w.doom.to || w.chance(0.06 * ramp(d, 0.55, 1) * ramp(d, 0.55, 1), 'fade', r.id, w.year)) s.states.finish(r, this.cause(), -1, [w.year - r.shockYear < 40 ? r.shock : -1]);
    }
  }

  /** The last scribe of a town dies without having taught anybody. */
  private quieten(): void {
    const { w } = this;
    for (const t of w.liveTowns) {
      if (this.silent.has(t.id)) continue;
      if (t.realm >= 0 && w.realm(t.realm).letters >= 0) this.wrote.set(t.id, w.year);
      else if (w.dusk > 0 && this.wrote.has(t.id) && (w.year - this.wrote.get(t.id)! >= 30 || w.year >= w.doom.to)) {
        this.silent.add(t.id);
        w.log({ t: 'silence', settlement: t.id }, 0.12 + 0.3 * ramp(t.pop, 500, 8000), [w.year - t.shock.year < 60 ? t.shock.event : -1]);
      }
    }
  }

  /** Whether nobody in a town can write any more, and nobody will. */
  mute(t: SettlementId): boolean {
    return this.silent.has(t);
  }

  /**
   * The long silence. Peoples in the open lose their languages first, those in the hills, the marshes and the islands last.
   * The last one is a people whose speech goes back to one that was once written, if any such people is left.
   */
  silence(): { silence: { comm: CommId; lost: number }[]; last: CommId } {
    const { w, s } = this;
    const { endYear, presentYear } = w.options;
    const rng = w.rng.fork('silence');
    const alive = w.liveFolks.slice();
    const score = (f: Folk): number => {
      const line = s.letters.writtenIn(f.id, endYear);
      const isle = w.geo.massCells[w.geo.mass[f.core]!]! < 80 ? 0.35 : 0;
      const pedigree = line >= 0 ? 2 : s.letters.metWriters(f) ? 0.8 : 0;
      return pedigree + 1.6 * Math.min(1, f.refuge + isle) + 0.3 * ramp(f.pop, 500, 5000) - 0.4 * ramp(f.pop, 60_000, 600_000) + 0.35 * w.roll('last', f.id);
    };
    const last = alive.reduce((a, b) => (score(b) > score(a) ? b : a));
    const rest = alive.filter((f) => f !== last);
    const hold = (f: Folk): number => 1.2 * f.refuge + 0.25 * ramp(f.pop, 2000, 300_000) + 0.7 * w.roll('hold', f.id);
    rest.sort((a, b) => hold(a) - hold(b) || a.id - b.id);
    const span = presentYear - endYear;
    // The loss is slow at first; most of it falls into the last few centuries.
    const out = rest.map((f, k) => ({ comm: f.id, lost: Math.min(presentYear - 3, endYear + Math.round(span * (0.04 + 0.95 * Math.sqrt((k + rng.float()) / Math.max(1, rest.length))))) }));
    out.sort((a, b) => a.lost - b.lost || a.comm - b.comm);
    return { silence: out, last: last.id };
  }

  /** States still standing when the record stops, for good. */
  finish(): void {
    const { w, s } = this;
    const left: Realm[] = w.liveRealms.slice();
    for (const r of left) s.states.finish(r, this.cause(), -1, [w.year - r.shockYear < 40 ? r.shock : -1]);
  }
}
