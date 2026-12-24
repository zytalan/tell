/**
 * What a palace remembers. The history knows what happened; here it is looked at from one side: what was luck and what was
 * not, what of it a king puts on a stone, how it grows on the way there, and what he keeps silent about.
 */
import type { HEvent, PersonId, PolityId, Reign, SettlementId } from '../history/types.ts';
import type { Scene } from './desk.ts';
import type { Lore } from './lore.ts';
import type { Page } from './page.ts';
import type { Clause, NP } from './say.ts';
import { I, a, before, both, c, did, during, gap, is, it, like, named, of, over, pl, rel, some, the, thepl, they, was, with_ } from './say.ts';
import { again, chief, crown, grievance, stateName, tale, townName, type Eye } from './tidings.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

/** Good for us, bad for us, or neither. */
export function luckOf(lore: Lore, e: HEvent, ours: PolityId): 1 | 0 | -1 {
  switch (e.t) {
    case 'battle':
      return e.winner === ours ? 1 : e.loser === ours ? -1 : 0;
    case 'siege':
      return e.by === ours ? (e.taken ? 1 : -1) : lore.ch.stateOf(e.settlement, e.year - 1) === ours ? (e.taken ? -1 : 1) : 0;
    case 'sack':
      return e.by === ours ? 1 : lore.ch.stateOf(e.settlement, e.year - 1) === ours ? -1 : 0;
    case 'conquest':
      return e.by === ours ? 1 : e.from === ours ? -1 : 0;
    case 'rebellion':
      return e.polity !== ours ? 0 : e.success ? -1 : 1;
    case 'tribute':
      return e.to === ours ? 1 : -1;
    case 'deportation':
      return e.by === ours ? 1 : 0;
    case 'treaty':
      return e.kind !== 'vassalage' ? 0 : e.a === ours ? 1 : -1;
    case 'famine':
    case 'plague':
    case 'flood':
    case 'quake':
    case 'eruption':
      return -1;
    default:
      return 0;
  }
}

const OF_STATE = new Set<HEvent['t']>(['war', 'battle', 'siege', 'sack', 'conquest', 'treaty', 'tribute', 'rebellion', 'deportation', 'marriage', 'reform']);
const OF_TOWN = new Set<HEvent['t']>(['plague', 'flood', 'quake', 'eruption', 'cult', 'raid', 'building']);

/** What happened to a state and its seat in some years, in order of days. Accessions and signs in the sky are not in it. */
export function doings(lore: Lore, polity: PolityId, seat: SettlementId, from_: number, to_: number): HEvent[] {
  const { ch } = lore;
  const out = new Map<number, HEvent>();
  for (const e of ch.eventsOfState(polity)) if (e.year >= from_ && e.year <= to_ && OF_STATE.has(e.t)) out.set(e.id, e);
  for (const e of ch.eventsOfTown(seat)) if (e.year >= from_ && e.year <= to_ && OF_TOWN.has(e.t)) out.set(e.id, e);
  const cell = lore.cell(seat);
  for (const e of ch.eventsBetween(from_, to_)) if (e.t === 'famine' && e.cells.includes(cell)) out.set(e.id, e);
  return [...out.values()].sort((x, y) => x.year - y.year || lore.dayOf(x) - lore.dayOf(y) || x.id - y.id);
}

/** The years a ruler counted as his own. */
export const yearsOf = (r: Reign): number => Math.max(0, r.to - r.from);

/** The reign of a person over a state that holds a given year. */
export function reignOf(lore: Lore, polity: PolityId, who: PersonId, year: number): Reign | undefined {
  let out: Reign | undefined;
  for (const r of lore.ch.state(polity).reigns) if (r.person === who && r.from <= year) out = r;
  return out;
}

/** The king before, if there was one. */
export function before_(lore: Lore, polity: PolityId, r: Reign): Reign | undefined {
  const { reigns } = lore.ch.state(polity);
  const k = reigns.indexOf(r);
  return k > 0 ? reigns[k - 1] : undefined;
}

/** A number as it grows on the way to the stone: larger, and round in the way these people count. */
export function grand(n: number, by: number, base: number): number {
  const x = n * by;
  const steps = base === 60 ? [36000, 3600, 600, 60] : base === 20 ? [8000, 400, 100, 20] : base === 12 ? [1728, 144, 12] : [10000, 1000, 100, 10];
  const step = steps.find((k) => x >= k * 1.5) ?? 10;
  return Math.max(step, Math.round(x / step) * step);
}

// -- Telling ----------------------------------------------------------------------------------------------------------

export interface Telling {
  eye: Eye;
  /** 0 as it was .. 1 without shame. */
  vain: number;
  /** Things of this kind are not left out but told the other way round. */
  bold?: boolean;
  /** What the text has told before, for texts that go from year to year: "again he took Nemet". */
  met?: Set<string>;
}

/** What befell one town in one breath: siege, storm, fire, and what was done with the people. */
interface Storm {
  town: SettlementId;
  by: PolityId;
  year: number;
  siege?: Of<'siege'>;
  sack?: Of<'sack'>;
  conquest?: Of<'conquest'>;
  gone?: Of<'deportation'>;
}

function gathered(events: readonly HEvent[]): (HEvent | Storm)[] {
  const out: (HEvent | Storm)[] = [];
  for (const e of events) {
    if (e.t !== 'siege' && e.t !== 'sack' && e.t !== 'conquest' && e.t !== 'deportation') {
      out.push(e);
      continue;
    }
    const town = e.t === 'deportation' ? e.from : e.settlement;
    const by = e.by;
    const slot = e.t === 'deportation' ? 'gone' : e.t;
    const last = out.find((x): x is Storm => !('id' in x) && x.town === town && x.by === by && x.year === e.year && x[slot] === undefined);
    if (last) Object.assign(last, { [slot]: e });
    else if (by >= 0) out.push({ town, by, year: e.year, [slot]: e });
    else out.push(e);
  }
  return out;
}

/** What the winner likes to say when the numbers have been said. One school has one such picture, and uses it for a century or three. */
export function carnage(s: Scene, me: NP): Clause {
  return s.f.one('carnage', [
    did('fill', me, the('river'), with_(of('corpse', they, { num: 'pl' }))),
    did('fall', they, like(c('grain')), before(the('sickle'))),
    did('build', me, a('heap', { of: of('head', they, { num: 'pl' }) }), before(the('gate'))),
    did('scatter', me, they, like(c('chaff'))),
    did('eat', pl('crow'), of('flesh', they), during(some(3, 'day'))),
    did('drink', the('earth'), of('blood', they)),
    did('come', me, over(they), like(a('storm'))),
  ]);
}

/**
 * Tells events on a page the way somebody with an interest would, and puts beside each what was the case. Defeats come out as
 * victories (`bold`) or not at all; what was left out is noted at the end. Returns how many of them were told.
 */
export function relate(p: Page, s: Scene, events: readonly HEvent[], t: Telling, most = 12): number {
  const { lore } = s;
  const ours = t.eye.ours ?? s.polity;
  const { base } = s.eco;
  const hushed: HEvent[] = [];
  let told = 0;
  let pictured = false;
  const met = t.met ?? new Set<string>();
  /** "Again he took Nemet": what has been said of the same place before is not said as if it were new. */
  const again_ = (key: string, x: Clause): Clause => {
    if (met.has(key)) return { ...x, adv: ['again', ...(x.adv ?? [])] };
    met.add(key);
    return x;
  };
  const vainly = (e: HEvent): boolean => t.vain > 0.3 && s.rng.fork('vain', e.id).chance(t.vain);
  for (const x of gathered(events)) {
    if (told >= most) break;
    if (!('id' in x)) {
      if (storm(p, s, x, t, ours, hushed, (k) => again_(`town${x.town}`, k))) told++;
      continue;
    }
    const e = x;
    const luck = luckOf(lore, e, ours);
    if (e.t === 'war') {
      if (e.attacker !== ours) {
        p.say(did('march', chief(lore, e.attacker, e.year, t.eye), { obl: [{ role: 'against', np: t.eye.me === undefined ? stateName(ours) : I }] }));
        p.true('event', { event: e.id, polity: e.attacker });
      } else {
        const foe = stateName(e.defender);
        p.say(both(grievance(e.why, foe, t.eye.me === undefined ? again(lore, ours, e.year, t.eye) : I), ...(tale(lore, e, t.eye) ?? [])));
        if ((e.why === 'glory' || e.why === 'hunger' || e.why === 'land') && t.eye.me !== undefined)
          p.claim('event', 'false', e.why === 'glory' ? `${s.call(foe)} had done nothing. The king wanted a war.` : e.why === 'land' ? `The fields had belonged to ${s.call(foe)} for longer than anybody could remember.` : 'The storehouses were empty, and those of the neighbours were not.', { event: e.id });
        else p.true('event', { event: e.id, polity: e.defender });
      }
      told++;
    } else if (e.t === 'battle') {
      if (luck < 0 && t.vain > 0.15 && !(t.bold && vainly(e))) {
        hushed.push(e);
        continue;
      }
      const reversed = luck < 0 && t.bold === true && vainly(e);
      const seen: Of<'battle'> = reversed ? { ...e, winner: e.loser, loser: e.winner, commanders: [e.commanders[1], e.commanders[0]] } : e;
      const more = luck !== 0 && !(luck < 0 && !reversed) && vainly(e);
      const count = more ? grand(e.dead, s.rng.fork('grand', e.id).range(2, 9), base) : e.dead;
      const [first, second] = tale(lore, seen, { ...t.eye, count }) ?? [];
      if (!first) continue;
      p.say(again_(`foe${seen.loser}`, first)).claim('event', reversed ? 'false' : 'true', reversed ? s.tell(e) : undefined, { event: e.id });
      if (second) {
        p.say(second).claim('quantity', more ? 'inflated' : 'true', more ? `There were ${e.dead} dead.` : undefined, { event: e.id });
        if (more && !pictured) {
          p.say(carnage(s, again(lore, seen.winner, e.year, t.eye)));
          pictured = true;
        }
      }
      told++;
    } else if (luck < 0 && t.vain > 0.15 && e.t !== 'famine' && e.t !== 'flood') hushed.push(e);
    else {
      const xs = tale(lore, e, t.eye);
      if (!xs) continue;
      p.say(...xs.slice(0, 2)).true('event', { event: e.id });
      told++;
    }
  }
  hush(p, s, hushed);
  return told;
}

/** Notes at the end of the text what its author knew and did not say. */
export function hush(p: Page, s: Scene, hushed: readonly HEvent[]): void {
  const worst = hushed.slice().sort((x, y) => y.weight - x.weight || x.id - y.id).slice(0, 2);
  for (const e of worst) p.claim('event', 'omits', `Not mentioned: ${s.tell(e)}`, { event: e.id });
}

function storm(p: Page, s: Scene, x: Storm, t: Telling, ours: PolityId, hushed: HEvent[], again_: (x: Clause) => Clause): boolean {
  const { lore } = s;
  const all = [x.siege, x.sack, x.conquest, x.gone].filter((e) => e !== undefined);
  const won = x.by === ours;
  if (!won && t.vain > 0.15) {
    // A town that was held is worth a line even to the proud.
    if (x.siege && !x.siege.taken && all.length === 1) {
      p.say(...(tale(lore, x.siege, t.eye) ?? [])).true('event', { event: x.siege.id });
      return true;
    }
    hushed.push(...all);
    return false;
  }
  const who = chief(lore, x.by, x.year, t.eye);
  const he_ = again(lore, x.by, x.year, t.eye);
  const what = townName(x.town, t.eye);
  const failed = x.siege && !x.siege.taken && !x.sack && !x.conquest;
  if (failed) {
    if (t.vain > 0.4 && won) {
      // The bird in the trap is what one says of a town one did not take.
      p.say(did('close', who, of('king', it, { def: true }), { obl: [{ role: 'at', np: what }, like(a('bird', rel(is(gap(), { role: 'at', np: a('trap') }))))] }));
      p.claim('event', 'omits', `The town was not taken: ${s.tell(x.siege!)}`, { event: x.siege!.id });
    } else p.say(...(tale(lore, x.siege!, t.eye) ?? [])).true('event', { event: x.siege!.id });
    return true;
  }
  const cs: Clause[] = [];
  const next = (v: string, ...more: Parameters<typeof did>[2][]): void => void cs.push(did(v, cs.length === 0 ? who : he_, cs.length === 0 ? what : it, ...more));
  if (x.siege && x.siege.months > 0) next('besiege', during(some(x.siege.months, 'month')));
  if (x.conquest || x.siege) next('take');
  if (x.sack) next(x.sack.burned ? 'burn-down' : 'plunder');
  if (cs.length > 0) p.say(both(again_(cs[0]!), ...cs.slice(1))).true('event', { event: (x.sack ?? x.conquest ?? x.siege ?? x.gone)!.id, settlement: x.town });
  if (x.gone) {
    const more = t.vain > 0.3 && s.rng.fork('vain', x.gone.id).chance(t.vain);
    const n = more ? grand(x.gone.people, s.rng.fork('grand', x.gone.id).range(2, 7), s.eco.base) : x.gone.people;
    p.say(...(tale(lore, x.gone, { ...t.eye, count: n }) ?? [])).claim('quantity', more ? 'inflated' : 'true', more ? `There were ${x.gone.people}.` : undefined, { event: x.gone.id });
  } else if (x.sack && x.sack.dead >= 20) {
    const more = t.vain > 0.3 && s.rng.fork('vain', x.sack.id).chance(t.vain);
    const n = more ? grand(x.sack.dead, s.rng.fork('grand', x.sack.id).range(2, 7), s.eco.base) : x.sack.dead;
    p.say(did('kill', he_, some(n, 'person', { num: 'pl' }))).claim('quantity', more ? 'inflated' : 'true', more ? `There were ${x.sack.dead} dead.` : undefined, { event: x.sack.id });
  }
  return true;
}

// -- What later people call a king ------------------------------------------------------------------------------------

/** "Orun the wise", "Orun, who lost the land": the name that stuck, once he was dead. */
export function byname(lore: Lore, id: PersonId): Partial<NP> {
  const x = lore.h.persons[id]!;
  const e = x.epithet;
  if (!e) return {};
  const adj = (w: string): Partial<NP> => ({ appos: [{ t: 'np', head: { t: 'adj', id: w }, num: 'sg', def: true }] });
  switch (e.join(' ')) {
    case 'take land':
      return rel(did('take', gap(), pl('land', { count: 'many' })));
    case 'lose land':
      return rel(did('lose', gap(), the('land')));
    case 'good judge':
      return { appos: [the('judge', { adj: ['good'] })] };
    case 'love god':
      return { appos: [of('friend', thepl('god'), { def: true })] };
    case 'child king':
      return rel(was(gap(), a('child')));
    case 'give law':
      return rel(did('give', gap(), pl('law')));
    case 'build wall':
      return rel(did('build', gap(), the('wall')));
    case 'burn town':
      return rel(did('burn-down', gap(), pl('town')));
    default:
      return e.length === 1 ? adj(e[0]!) : {};
  }
}

/** "son of Tabal": the father as he was, if anybody knew. */
export function sonOf(lore: Lore, id: PersonId): NP | undefined {
  const x = lore.h.persons[id]!;
  return x.father < 0 ? undefined : c(x.sex === 'f' ? 'daughter' : 'son', { of: named(lore.great(x.father)) });
}

/** A king of some state, as others speak of him: "Orun, king of Nemet". */
export const kingOf = (lore: Lore, id: PersonId, polity: PolityId, more: readonly NP[] = []): NP => named(lore.great(id), { appos: [crown(lore, id, { of: stateName(polity) }), ...more] });
