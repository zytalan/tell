/**
 * Gods: a people's pantheon, how it is inherited and altered, and how gods travel with conquerors and merchants and are
 * recognised in the gods already there.
 */
import { clamp01, type Rng } from '../kernel/index.ts';
import { nameDeity, symbolFor } from './naming.ts';
import type { CommId, Deity, DeityId, Domain, EventId } from './types.ts';
import { TECH, type Folk, type Town, type World } from './world.ts';

/** What everybody has a god for, sooner or later, and what only some ways of life suggest. */
const FIRST: Domain[] = ['sky', 'sun', 'moon', 'earth', 'fire', 'death', 'hunt', 'storm', 'fate', 'healing', 'love'];

const FEMALE: Partial<Record<Domain, number>> = { earth: 0.85, grain: 0.75, love: 0.85, moon: 0.45, hunt: 0.5, healing: 0.55, fate: 0.7, sun: 0.35, river: 0.4, writing: 0.45, sky: 0.12, storm: 0.08, war: 0.35, fire: 0.45 };

export function godsOf(w: World, comm: CommId): DeityId[] {
  const p = w.communities[comm]!.pantheon;
  return p.length > 0 ? p[p.length - 1]!.gods : [];
}

/** The local face of a god: the one it has been identified with, followed to the end. */
export function sameGod(w: World, a: DeityId, b: DeityId): boolean {
  const face = (d: DeityId): DeityId => {
    let x = d;
    for (let k = 0; k < 8 && w.deities[x]!.sameAs >= 0; k++) x = w.deities[x]!.sameAs;
    return x;
  };
  return face(a) === face(b);
}

function newDeity(w: World, by: CommId, domains: Domain[], old: boolean, rng: Rng): DeityId {
  const id = w.deities.length;
  const first = domains[0]!;
  const sex = rng.chance(0.03) ? 'both' : rng.chance(FEMALE[first] ?? 0.3) ? 'f' : 'm';
  const d: Deity = { id, sex, domains, origin: by, name: nameDeity(w, by, first, old, rng), sameAs: -1, symbol: symbolFor(first, rng) };
  w.deities.push(d);
  return id;
}

export function firstPantheon(w: World, f: Folk, rng: Rng): void {
  const wanted: { d: Domain; s: number }[] = FIRST.map((d) => ({ d, s: rng.float() + (d === 'sky' || d === 'sun' || d === 'hunt' ? 0.25 : 0) }));
  wanted.push({ d: 'sea', s: rng.float() * 0.6 + 0.9 * f.shore }, { d: 'river', s: rng.float() * 0.6 + 0.9 * f.valley }, { d: 'herds', s: rng.float() * 0.4 + 0.6 * f.grass });
  wanted.sort((a, b) => b.s - a.s || (a.d < b.d ? -1 : 1));
  const count = rng.between(5, 8);
  const gods: DeityId[] = [];
  for (let k = 0; k < count; k++) {
    const domains = [wanted[k]!.d];
    if (rng.chance(0.3) && wanted[count + (k % 4)]) domains.push(wanted[count + (k % 4)]!.d);
    gods.push(newDeity(w, f.id, domains, true, rng.fork(k)));
  }
  f.rec.pantheon.push({ from: w.year, gods });
}

/** A daughter people keeps its mother's gods, in an order of its own. */
export function inheritPantheon(w: World, child: Folk, parent: CommId, rng: Rng): void {
  const gods = godsOf(w, parent).slice();
  if (gods.length > 2 && rng.chance(0.35)) {
    const k = rng.int(gods.length - 1);
    const t = gods[k]!;
    gods[k] = gods[k + 1]!;
    gods[k + 1] = t;
  }
  if (gods.length > 5 && rng.chance(0.2)) gods.splice(gods.length - 1 - rng.int(2), 1);
  child.rec.pantheon.push({ from: w.year, gods });
}

const hasDomain = (w: World, gods: readonly DeityId[], d: Domain): boolean => gods.some((g) => w.deities[g]!.domains.includes(d));

/** Domains that a people's present life calls for, most pressing first. */
function needs(w: World, f: Folk): Domain[] {
  const out: Domain[] = [];
  const k = (t: keyof typeof TECH): boolean => f.tech[TECH[t]]! >= 0;
  if (f.way === 'farmer') out.push('grain', 'storm', 'earth');
  if (f.way === 'herder') out.push('storm', 'herds', 'war');
  if (f.shore > 0.35) out.push('sea');
  if (f.valley > 0.35) out.push('river');
  if (f.under.size > 0) out.push('war');
  if (k('copper') || k('iron')) out.push('craft');
  if (f.letters >= 0) out.push('writing');
  if (f.prestige > 0.45) out.push('love', 'trade', 'healing');
  return out;
}

/** Every century or so a people looks again at its gods. */
export function reviewPantheon(w: World, f: Folk): void {
  const rng = w.rng.fork('pantheon', f.id, w.year);
  if (!rng.chance(0.16)) return;
  const gods = godsOf(w, f.id).slice();
  const lacking = needs(w, f).filter((d) => !hasDomain(w, gods, d));
  let changed = false;
  if (lacking.length > 0 && gods.length < 13) {
    const d = lacking[0]!;
    // An old god takes on the new task as often as a new one is found; neighbours' gods come in with the cults.
    if (rng.chance(0.35)) {
      const host = w.deities[gods[rng.int(gods.length)]!]!;
      if (host.origin === f.id && host.domains.length < 3) {
        host.domains.push(d);
        return;
      }
    }
    gods.splice(rng.between(1, gods.length), 0, newDeity(w, f.id, [d], false, rng.fork('new')));
    changed = true;
  }
  // The god of the ruling city climbs.
  const seat = rulingSeat(w, f);
  if (seat && gods.includes(seat.rec.patron)) {
    const at = gods.indexOf(seat.rec.patron);
    if (at > 0 && rng.chance(0.5)) {
      gods.splice(at, 1);
      gods.splice(Math.max(0, at - 2), 0, seat.rec.patron);
      changed = true;
    }
  }
  if (changed) f.rec.pantheon.push({ from: w.year, gods });
}

function rulingSeat(w: World, f: Folk): Town | undefined {
  let best: Town | undefined;
  for (const r of w.liveRealms) {
    if (r.people !== f.id) continue;
    const t = w.town(r.capital);
    if (!best || t.pop > best.pop) best = t;
  }
  return best;
}

/** The god a new town is put under: one its founders rank high, or one who fits the place. */
export function choosePatron(w: World, comm: CommId, li: number, rng: Rng): DeityId {
  const gods = godsOf(w, comm);
  const { geo, planet } = w;
  const wet = geo.river[li]! > 0.15;
  const sea = planet.coastal[geo.cell[li]!] === 1;
  const weights = gods.map((g, i) => {
    const d = w.deities[g]!;
    let s = 1 / (1.5 + i);
    if (wet && d.domains.includes('river')) s += 0.6;
    if (sea && d.domains.includes('sea')) s += 0.6;
    if (geo.rough[li]! > 2.5 && (d.domains.includes('sky') || d.domains.includes('storm'))) s += 0.3;
    // Neighbouring towns like to differ.
    const taken = w.liveTowns.reduce((n, t) => n + (t.people === comm && t.rec.patron === g ? 1 : 0), 0);
    return s / (1 + 0.8 * taken);
  });
  return gods[Math.max(0, rng.weighted(weights))]!;
}

/**
 * A foreign god is given a place in a town. If the townspeople have a god of the same sphere the two are declared one;
 * otherwise the newcomer joins their pantheon near the end.
 */
export function bringGod(w: World, god: DeityId, from: CommId, town: Town, causes: EventId[], weight: number): void {
  const local = godsOf(w, town.people);
  if (local.includes(god) || local.some((g) => sameGod(w, g, god))) return;
  const d = w.deities[god]!;
  const rng = w.rng.fork('cult', w.year, god, town.id);
  const twin = local.find((g) => w.deities[g]!.domains.some((x) => d.domains.includes(x)));
  let identified: DeityId | -1 = -1;
  if (twin !== undefined && rng.chance(0.75)) {
    identified = twin;
    if (d.sameAs < 0 && !sameGod(w, twin, god)) d.sameAs = twin;
  } else if (local.length < 14) {
    const gods = local.slice();
    gods.splice(Math.max(1, gods.length - rng.int(3)), 0, god);
    w.communities[town.people]!.pantheon.push({ from: w.year, gods });
  }
  w.log({ t: 'cult', deity: god, settlement: town.id, from, identifiedWith: identified }, clamp01(weight), causes);
}
