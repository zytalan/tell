/** What happened, in sentences. The history keeps facts; here they are told, one sentence for each, in the past tense. */
import type { Good, HEvent, PersonId, PolityId, SettlementId, Tech, TreatyTerm, WarCause } from '../../history/types.ts';
import type { CellId } from '../../planet/types.ts';
import type { World } from '../../world.ts';
import { about, an, count, inWords, toward, upper, WORKS } from './prose.ts';
import { capital, glue, isRef, listed, rich, type Link, type Part, type Rich } from './rich.ts';
import type { Teller } from './teller.ts';
import { gloss } from './teller.ts';

const LEARNT: Record<Tech, string> = {
  farming: 'to sow and to harvest', herding: 'to keep herds', pottery: 'to fire pots', weaving: 'to weave', copper: 'to smelt copper', bronze: 'to make bronze', wheel: 'to build carts', sail: 'to sail', horse: 'to keep horses', chariot: 'to fight from chariots',
  irrigation: 'to lead water to their fields', brick: 'to build in brick', wine: 'to press wine', dye: 'to dye cloth', glass: 'to melt glass', iron: 'to smelt iron', coinage: 'to strike coins', writing: 'to write', camel: 'to travel with camels', aqueduct: 'to carry water over valleys',
};
export const learnt = (t: Tech): string => LEARNT[t];

const OVER: Record<WarCause, string> = {
  land: 'over land', trade: 'over trade', succession: 'over a throne', insult: 'over an insult', rebellion: 'over a rising', tribute: 'over tribute', faith: 'over a god', hunger: 'out of hunger', glory: 'for glory',
};

export const LEFT: Record<string, string> = {
  war: 'after a war', famine: 'in a famine', plague: 'after a sickness', silt: 'when the harbour had silted up', flood: 'after a flood', quake: 'after an earthquake', eruption: 'after the mountain had burst', decline: 'after a long decline',
};

/** Goods as merchants speak of them: most by the load, some by the head. */
const HEADS: Partial<Record<Good, string>> = { slave: 'slaves', horse: 'horses', pot: 'pots' };
export const goodName = (g: Good): string => HEADS[g] ?? gloss(g);

function terms(t: Teller, list: readonly TreatyTerm[]): Rich[] {
  return list.map((x) => {
    switch (x.t) {
      case 'border':
        return rich`the border was to be ${t.landmark(x.landmark, nearest(t, x.landmark))}`;
      case 'tribute':
        return rich`${t.state(x.payer)} was to pay ${inWords(x.amount)} loads of ${goodName(x.good)} a year`;
      case 'marriage':
        return rich`${t.person(x.person)} was to marry ${t.person(x.to)}`;
      case 'hostage':
        return rich`${t.person(x.person)} went as a hostage`;
      case 'return-captives':
        return ['captives were to go home'];
      case 'free-passage':
        return [`${goodName(x.good)} was to pass freely`];
      case 'mutual-aid':
        return ['each was to help the other'];
      case 'years':
        return [`it was to hold for ${inWords(x.n)} years`];
    }
  });
}

/** Who lives beside a landmark, for its name. */
function nearest(t: Teller, landmark: number): number {
  const c = t.world.chronicle;
  const l = t.world.planet.landmarks[landmark]!;
  for (const cell of [l.centre, ...l.cells]) {
    const p = c.peopleAt(cell, Math.max(0, t.year));
    if (p >= 0) return p;
  }
  return c.peoplesAt(Math.max(0, Math.min(t.year, t.world.history.options.endYear - 1)))[0] ?? 0;
}

/** "A, B and seven other towns", the largest first. */
function some(t: Teller, ids: readonly SettlementId[], year: number, most = 3): Rich {
  const c = t.world.chronicle;
  if (ids.length <= most) return listed(ids.map((id) => t.town(id)));
  const first = [...ids].sort((a, b) => c.populationOf(b, year) - c.populationOf(a, year) || a - b).slice(0, most - 1);
  return listed([...first.map((id) => t.town(id)), `${inWords(ids.length - first.length)} other towns`]);
}

/** The town nearest to a cell, to say where something was. */
export function townNear(w: World, cell: CellId, year: number): { town: SettlementId; km: number } | undefined {
  let best: { town: SettlementId; km: number } | undefined;
  for (const id of w.chronicle.townsAt(year)) {
    const km = w.chronicle.km(cell, w.chronicle.town(id).cell);
    if (!best || km < best.km) best = { town: id, km };
  }
  return best;
}

export function near(t: Teller, cell: CellId, year: number): Rich {
  const w = t.world;
  const n = townNear(w, cell, year);
  if (!n) return ['far from any town'];
  if (n.km < 40) return rich`at ${t.town(n.town)}`;
  return rich`${about(n.km)} km ${toward(w, w.chronicle.town(n.town).cell, cell)} of ${t.town(n.town)}`;
}

/** Many a state has the name of its town: where both stand in one sentence it must say which is which. */
function apart(text: Rich): Rich {
  const towns = new Set(text.flatMap((b) => (isRef(b) && b.to === 'town' ? [b.text] : [])));
  return glue(...text.map((b, i) => {
    const before = text[i - 1];
    const told = typeof before === 'string' && before.endsWith('state of ');
    return isRef(b) && b.to === 'state' && towns.has(b.text) && !told ? ['the state of ', b] : b;
  }));
}

/** The sentence without its full stop, beginning with a small letter where that is possible. */
export const clause = (t: Teller, e: HEvent): Rich => apart(tell(t, e));

function tell(t: Teller, e: HEvent): Rich {
  const w = t.world;
  const h = w.history;
  const under = (p: PersonId | -1): Rich => (p >= 0 ? rich` under ${t.person(p)}` : []);
  const state = (p: PolityId): Rich => [t.state(p)];
  switch (e.t) {
    case 'migration': {
      const why = { land: 'to look for land', drought: 'because the rain stayed away', war: 'to escape a war', pressure: 'because their neighbours pressed them', plague: 'to escape a sickness' }[e.why];
      const km = w.chronicle.km(e.from, e.to);
      return rich`${about(e.people)} of the ${t.people(e.comm)} left their country ${why}${km > 60 ? `, and went ${about(km)} km to the ${toward(w, e.from, e.to)}` : ''}`;
    }
    case 'split':
      return rich`the ${t.people(e.comm)} parted from the ${t.people(e.from)}`;
    case 'shift':
      return rich`the ${t.people(e.comm)} gave up their language for that of the ${t.people(e.to)}`;
    case 'absorbed':
      return rich`the last of the ${t.people(e.comm)} became ${t.people(e.by)}`;
    case 'founding':
      return e.mother >= 0
        ? rich`people from ${t.town(e.mother)} founded ${t.town(e.settlement)}${under(e.person)}`
        : rich`the ${t.people(e.by)} founded ${t.town(e.settlement)}${under(e.person)}`;
    case 'abandonment':
      return rich`${t.town(e.settlement)} was left ${LEFT[e.why] ?? ''}`;
    case 'state':
      return e.from >= 0
        ? rich`${e.person >= 0 ? t.person(e.person) : t.town(e.settlement)} broke away from ${state(e.from)} and founded the state of ${state(e.polity)} at ${t.town(e.settlement)}`
        : rich`${e.person >= 0 ? t.person(e.person) : 'somebody'} founded the state of ${state(e.polity)} at ${t.town(e.settlement)}`;
    case 'state-end':
      switch (e.cause) {
        case 'conquest':
          return e.by >= 0 ? rich`${state(e.by)} put an end to the state of ${state(e.polity)}` : rich`the state of ${state(e.polity)} was conquered`;
        case 'union':
          return e.by >= 0 ? rich`${state(e.polity)} was united with ${state(e.by)}` : rich`${state(e.polity)} was united with its neighbour`;
        case 'famine':
          return rich`the state of ${state(e.polity)} ended in hunger`;
        default:
          return rich`the state of ${state(e.polity)} fell apart`;
      }
    case 'accession': {
      const after = e.after >= 0 && e.after !== e.person ? rich` after ${t.person(e.after)}` : [];
      switch (e.how) {
        case 'inherited':
          return rich`${t.person(e.person)} came to the throne of ${state(e.polity)}${after}`;
        case 'elected':
          return rich`${t.person(e.person)} was chosen to rule ${state(e.polity)}${after}`;
        case 'usurped':
          return rich`${t.person(e.person)} seized the throne of ${state(e.polity)}${e.after >= 0 ? rich` from ${t.person(e.after)}` : []}`;
        case 'installed':
          return rich`${t.person(e.person)} was put on the throne of ${state(e.polity)} by its masters`;
        case 'regency':
          return rich`${t.person(e.person)} ruled ${state(e.polity)} for an heir who was still a child`;
        case 'founded':
          return rich`${t.person(e.person)} made ${state(e.polity)} a state of its own`;
      }
      return [];
    }
    case 'death': {
      const p = h.persons[e.person]!;
      const age = e.year - p.born;
      const aged = age > 0 && age < 110 ? ` at the age of ${age}` : '';
      const how = { natural: 'died', died: 'died', assassinated: 'was murdered', killed: 'was killed', battle: 'fell in battle', plague: 'died of the sickness', deposed: 'was driven from the throne and died', abdicated: 'died', 'end-of-state': 'died with the state' }[e.how];
      return rich`${t.person(e.person)} ${how}${aged}`;
    }
    case 'marriage':
      return rich`${t.person(e.a)} of ${state(e.between[0])} married ${t.person(e.b)} of ${state(e.between[1])}`;
    case 'war': {
      const years = e.endYear - e.year;
      const long = years <= 0 ? 'It was over within the year' : years === 1 ? 'It lasted a year' : `It lasted ${inWords(years)} years`;
      const end = e.outcome === 'draw' ? ' and nobody won' : rich` and ${state(e.outcome === 'attacker' ? e.attacker : e.defender)} won`;
      return rich`${state(e.attacker)} went to war with ${state(e.defender)} ${OVER[e.why]}. ${long}${end}`;
    }
    case 'battle':
      return rich`${state(e.winner)}${under(e.commanders[0])} beat ${state(e.loser)}${under(e.commanders[1])} near ${t.town(e.near)}, and ${about(e.dead)} were killed`;
    case 'siege':
      return e.taken
        ? rich`${state(e.by)} took ${t.town(e.settlement)} after a siege of ${count(e.months, 'month')}`
        : rich`${state(e.by)} lay before ${t.town(e.settlement)} for ${count(e.months, 'month')} and went home`;
    case 'sack': {
      const who: Rich = e.by >= 0 ? state(e.by) : ['A people on the move'];
      return rich`${who} sacked ${e.burned ? 'and burned ' : ''}${t.town(e.settlement)}${e.dead > 0 ? `, and ${about(e.dead)} were killed` : ''}`;
    }
    case 'raid':
      return rich`the ${t.people(e.by)} raided ${t.town(e.settlement)}`;
    case 'conquest':
      return e.from >= 0 ? rich`${state(e.by)} took ${t.town(e.settlement)} from ${state(e.from)}` : rich`${state(e.by)} took ${t.town(e.settlement)}`;
    case 'treaty': {
      const kind = { peace: 'made peace', alliance: 'swore to stand together', vassalage: 'settled who was master', trade: 'agreed on trade', border: 'agreed on their border' }[e.kind];
      const what = terms(t, e.terms);
      return rich`${state(e.a)} and ${state(e.b)} ${kind}${what.length > 0 ? glue(': ', listed(what)) : ''}`;
    }
    case 'tribute':
      return rich`${state(e.from)} sent ${listed(e.goods.map((x) => `${inWords(x.amount)} loads of ${goodName(x.good)}`))} to ${state(e.to)}`;
    case 'rebellion':
      return rich`${t.town(e.settlement)}${e.leader >= 0 ? rich`, led by ${t.person(e.leader)},` : ''} rose against ${state(e.polity)} and ${e.success ? 'won' : 'was put down'}`;
    case 'deportation':
      return rich`${state(e.by)} moved ${about(e.people)} of the ${t.people(e.comm)} from ${t.town(e.from)} to ${t.town(e.to)}`;
    case 'building': {
      const work = w.chronicle.town(e.settlement).works.find((x) => x.id === e.work);
      const god = work?.deity !== undefined ? rich` for ${t.god(work.deity, w.chronicle.peopleOf(e.settlement, e.year))}` : [];
      const thing = e.what === 'wall' ? 'the city wall' : an(WORKS[e.what]);
      return e.by >= 0
        ? rich`${t.person(e.by)} ${e.again ? 'renewed' : 'built'} ${e.again ? `the ${WORKS[e.what]}` : thing}${god} at ${t.town(e.settlement)}`
        : rich`${t.town(e.settlement)} ${e.again ? 'renewed' : 'built'} ${e.again ? `its ${WORKS[e.what]}` : thing}${god}`;
    }
    case 'invention':
      return rich`${e.settlement >= 0 ? rich`at ${t.town(e.settlement)} ` : ''}the ${t.people(e.comm)} began ${LEARNT[e.tech]}, and nobody had shown them`;
    case 'adoption':
      return rich`the ${t.people(e.comm)} learnt ${LEARNT[e.tech]} from the ${t.people(e.from)}`;
    case 'writing': {
      const x = h.traditions[e.tradition]!;
      const what = { accounts: 'to keep accounts', display: 'to be seen on stone', ritual: 'for the service of the gods', letters: 'to send word' }[x.purpose];
      const who = x.inventor !== undefined && x.inventor >= 0 ? rich`${t.person(x.inventor)} of ${t.town(e.settlement)}` : rich`the people of ${t.town(e.settlement)}`;
      if (x.parent < 0) return rich`${who} began to write, ${what}: ${t.script(x.id)}`;
      const model = t.script(x.parent);
      if (x.how === 'stimulated') return rich`${who} had seen ${model} and made up other signs, ${what}`;
      return x.how === 'reformed' ? rich`${who} made ${model} anew, ${what}` : rich`${who} took over ${model}, ${what}`;
    }
    case 'cult': {
      const here = w.chronicle.peopleOf(e.settlement, e.year);
      return rich`${t.god(e.deity, e.from)}, a god of the ${t.people(e.from)}, came to ${t.town(e.settlement)}${e.identifiedWith >= 0 ? rich` and was taken for ${t.god(e.identifiedWith, here)}` : []}`;
    }
    case 'erasure':
      return rich`${t.person(e.by)} had the name of ${t.person(e.of)} struck from the monuments of ${state(e.polity)}`;
    case 'reform': {
      const what = { calendar: 'gave a new calendar to', law: 'gave laws to', weights: 'set the weights and measures of', writing: 'put in order the signs of', cult: 'changed the worship in' }[e.what];
      return rich`${t.person(e.person)} ${what} ${state(e.polity)}`;
    }
    case 'famine': {
      const why = { drought: 'the rain had stayed away', flood: 'the fields had been under water', locusts: 'locusts had come', eruption: 'ash had covered the sky', war: 'war had gone over the fields' }[e.because];
      const c = w.chronicle;
      const struck = new Set(e.cells);
      const towns = c.townsAt(e.year).filter((x) => struck.has(c.town(x).cell));
      const most = e.cells.reduce((a, b) => (c.headcountAt(b, e.year) > c.headcountAt(a, e.year) ? b : a));
      return rich`people went hungry ${towns.length > 0 ? rich`at ${some(t, towns, e.year)}` : near(t, most, e.year)}, because ${why}`;
    }
    case 'plague':
      return rich`a sickness broke out at ${t.town(e.origin)}${e.settlements.length > 1 ? ` and spread to ${inWords(e.settlements.length - 1)} other ${e.settlements.length === 2 ? 'town' : 'towns'}` : ''}`;
    case 'flood': {
      const l = w.planet.landmarks.find((x) => x.river === e.river);
      const river: Rich = l ? rich`the ${t.landmark(l.id, w.chronicle.peopleOf(e.settlements[0]!, e.year))}` : ['the river'];
      return rich`${river} flooded ${some(t, e.settlements, e.year)}`;
    }
    case 'quake':
      return e.settlements.length > 0 ? rich`the earth shook at ${some(t, e.settlements, e.year)}` : ['the earth shook where nobody lived'];
    case 'eruption':
      return e.settlements.length > 0 ? rich`a mountain burst near ${some(t, e.settlements, e.year)}` : ['a mountain burst where nobody lived'];
    case 'eclipse':
      return rich`the ${e.kind === 'solar' ? 'sun' : 'moon'} went dark over ${some(t, e.settlements, e.year)}`;
    case 'comet':
      return ['a comet stood in the sky'];
    case 'newstar':
      return ['a new star stood in the sky'];
    case 'silence':
      return rich`somebody wrote at ${t.town(e.settlement)} for the last time`;
  }
}

/** One plain sentence. */
export const sentence = (t: Teller, e: HEvent): Rich => glue(capital(clause(t, e)), '.');

const TITLES: Record<HEvent['t'], (t: Teller, e: never) => Rich> = {
  migration: (t, e: Extract<HEvent, { t: 'migration' }>) => rich`The ${t.people(e.comm)} on the move`,
  split: (t, e: Extract<HEvent, { t: 'split' }>) => rich`The parting of the ${t.people(e.comm)}`,
  shift: (t, e: Extract<HEvent, { t: 'shift' }>) => rich`The ${t.people(e.comm)} change their language`,
  absorbed: (t, e: Extract<HEvent, { t: 'absorbed' }>) => rich`The end of the ${t.people(e.comm)}`,
  founding: (t, e: Extract<HEvent, { t: 'founding' }>) => rich`The founding of ${t.town(e.settlement)}`,
  abandonment: (t, e: Extract<HEvent, { t: 'abandonment' }>) => rich`The end of ${t.town(e.settlement)}`,
  state: (t, e: Extract<HEvent, { t: 'state' }>) => rich`The beginning of ${t.state(e.polity)}`,
  'state-end': (t, e: Extract<HEvent, { t: 'state-end' }>) => rich`The end of ${t.state(e.polity)}`,
  accession: (t, e: Extract<HEvent, { t: 'accession' }>) => rich`${t.person(e.person)} comes to the throne`,
  death: (t, e: Extract<HEvent, { t: 'death' }>) => rich`The death of ${t.person(e.person)}`,
  marriage: (t, e: Extract<HEvent, { t: 'marriage' }>) => rich`${t.person(e.a)} marries ${t.person(e.b)}`,
  war: (t, e: Extract<HEvent, { t: 'war' }>) => rich`The war of ${t.state(e.attacker)} and ${t.state(e.defender)}`,
  battle: (t, e: Extract<HEvent, { t: 'battle' }>) => rich`The battle of ${t.town(e.near)}`,
  siege: (t, e: Extract<HEvent, { t: 'siege' }>) => rich`The siege of ${t.town(e.settlement)}`,
  sack: (t, e: Extract<HEvent, { t: 'sack' }>) => rich`The ${e.burned ? 'burning' : 'sack'} of ${t.town(e.settlement)}`,
  raid: (t, e: Extract<HEvent, { t: 'raid' }>) => rich`A raid on ${t.town(e.settlement)}`,
  conquest: (t, e: Extract<HEvent, { t: 'conquest' }>) => rich`${t.state(e.by)} takes ${t.town(e.settlement)}`,
  treaty: (t, e: Extract<HEvent, { t: 'treaty' }>) => rich`A treaty of ${t.state(e.a)} and ${t.state(e.b)}`,
  tribute: (t, e: Extract<HEvent, { t: 'tribute' }>) => rich`Tribute from ${t.state(e.from)}`,
  rebellion: (t, e: Extract<HEvent, { t: 'rebellion' }>) => rich`The rising of ${t.town(e.settlement)}`,
  deportation: (t, e: Extract<HEvent, { t: 'deportation' }>) => rich`People of ${t.town(e.from)} led away`,
  building: (t, e: Extract<HEvent, { t: 'building' }>) => rich`${upper(WORKS[e.what])} of ${t.town(e.settlement)}`,
  invention: (t, e: Extract<HEvent, { t: 'invention' }>) => rich`The ${t.people(e.comm)} find out how ${LEARNT[e.tech]}`,
  adoption: (t, e: Extract<HEvent, { t: 'adoption' }>) => rich`The ${t.people(e.comm)} learn ${LEARNT[e.tech]}`,
  writing: (t, e: Extract<HEvent, { t: 'writing' }>) => rich`Letters at ${t.town(e.settlement)}`,
  cult: (t, e: Extract<HEvent, { t: 'cult' }>) => rich`A god comes to ${t.town(e.settlement)}`,
  erasure: (t, e: Extract<HEvent, { t: 'erasure' }>) => rich`The name of ${t.person(e.of)} struck out`,
  reform: (t, e: Extract<HEvent, { t: 'reform' }>) => rich`${t.person(e.person)} sets things in order`,
  famine: () => ['Hunger'],
  plague: (t, e: Extract<HEvent, { t: 'plague' }>) => rich`The sickness of ${e.year}`,
  flood: () => ['A flood'],
  quake: () => ['An earthquake'],
  eruption: () => ['A mountain bursts'],
  eclipse: (_, e: Extract<HEvent, { t: 'eclipse' }>) => [e.kind === 'solar' ? 'The sun goes dark' : 'The moon goes dark'],
  comet: () => ['A comet'],
  newstar: () => ['A new star'],
  silence: (t, e: Extract<HEvent, { t: 'silence' }>) => rich`The last writing at ${t.town(e.settlement)}`,
};

/** What an event is called at the head of its sheet. */
export const titleOf = (t: Teller, e: HEvent): Rich => TITLES[e.t](t, e as never);

/**
 * What to tell first: the weightiest, but with every further one of the same kind counting a little less, so that twenty
 * sieges do not crowd out the one flood.
 */
function ranked(events: readonly HEvent[], less = 0.035): { e: HEvent; weight: number }[] {
  const seen = new Map<HEvent['t'], number>();
  return [...events]
    .sort((a, b) => b.weight - a.weight || a.id - b.id)
    .map((e) => {
      const n = seen.get(e.t) ?? 0;
      seen.set(e.t, n + 1);
      // What stands in the sky belongs to everybody, and so says little about anybody.
      return { e, weight: e.weight * (SKY.has(e.t) ? 0.55 : 1) - less * n };
    })
    .sort((a, b) => b.weight - a.weight || a.e.id - b.e.id);
}

const SKY: ReadonlySet<HEvent['t']> = new Set(['eclipse', 'comet', 'newstar']);

/** A sheet does not hold more lines than somebody would read. */
const MOST = 80;

/** Things that happened, in order; the page shows the `show` weightiest first. */
export function annals(t: Teller, head: string, events: readonly HEvent[], show: number, less?: number): Extract<Part, { t: 'annals' }> {
  const rows = ranked(events, less)
    .slice(0, MOST)
    .sort((a, b) => a.e.year - b.e.year || a.e.id - b.e.id)
    .map(({ e, weight }) => ({ year: e.year, event: e.id, text: sentence(t, e), weight }));
  return { t: 'annals', head, rows, show };
}

/** For each event the later ones it led to. */
const followers = new WeakMap<object, Map<number, number[]>>();
export function effectsOf(w: World, id: number): HEvent[] {
  let index = followers.get(w.history.events);
  if (!index) {
    index = new Map();
    for (const e of w.history.events)
      for (const c of e.causes) {
        const l = index.get(c);
        if (l) l.push(e.id);
        else index.set(c, [e.id]);
      }
    followers.set(w.history.events, index);
  }
  return (index.get(id) ?? []).map((x) => w.history.events[x]!);
}

const link = (t: Teller, x: HEvent, depth: number): Link => ({ year: x.year, event: x.id, text: sentence(t, x), depth });

/** What led to it: its own causes first, then what lay behind them. */
export function causes(t: Teller, e: HEvent): Part {
  const c = t.world.chronicle;
  const own = new Set(e.causes);
  const depth = new Map<number, number>();
  let edge = [...e.causes];
  for (let k = 1; k <= 3 && edge.length > 0; k++) {
    const next: number[] = [];
    for (const x of edge)
      if (!depth.has(x)) {
        depth.set(x, k);
        next.push(...c.event(x).causes);
      }
    edge = next;
  }
  const behind = [...depth].map(([x, d]) => ({ x: c.event(x), d })).sort((a, b) => (own.has(b.x.id) ? 1 : 0) - (own.has(a.x.id) ? 1 : 0) || b.x.weight - a.x.weight).slice(0, 9);
  if (behind.length === 0) return { t: 'prose', head: 'What led to it', text: [[UNCAUSED[e.t] ?? 'Nothing that a chronicle would name.']] };
  return { t: 'chain', head: 'What led to it', links: behind.sort((a, b) => a.x.year - b.x.year || a.x.id - b.x.id).map(({ x, d }) => link(t, x, d)) };
}

/** Years within which a thing may be said to go back to another at several removes. */
export const REACH = 120;

/** Everything that came of an event, and over how many steps. */
export function consequences(w: World, e: HEvent): Map<HEvent, number> {
  const out = new Map<HEvent, number>();
  let edge = [e];
  for (let k = 1; k <= 6 && edge.length > 0; k++) {
    const next: HEvent[] = [];
    for (const x of edge)
      for (const y of effectsOf(w, x.id))
        if (y !== e && !out.has(y) && (k === 1 || y.year <= e.year + REACH)) {
          out.set(y, k);
          next.push(y);
        }
    edge = next;
  }
  return out;
}

/** What came of it at once, and where that is little, what came of that; `told` is what the sheet has said already. */
export function effects(t: Teller, e: HEvent, told: readonly HEvent[] = []): Part {
  const after = [...consequences(t.world, e)].map(([x, d]) => ({ x, d })).filter(({ x }) => !told.includes(x));
  if (after.length === 0) return { t: 'prose', head: 'What came of it', text: [['Nothing further that anybody could have pointed to.']] };
  const near = after.filter(({ d }) => d === 1);
  const chosen = [...after].sort((a, b) => Number(b.d === 1) - Number(a.d === 1) || b.x.weight - a.x.weight || a.x.id - b.x.id).slice(0, 10);
  const all = near.length > chosen.length ? near.length : after.length;
  return {
    t: 'chain', head: all > chosen.length ? `What came of it, the ${chosen.length} weightiest of ${all}` : 'What came of it',
    links: chosen.sort((a, b) => a.x.year - b.x.year || a.x.id - b.x.id).map(({ x, d }) => link(t, x, d)),
  };
}

const UNCAUSED: Partial<Record<HEvent['t'], string>> = {
  quake: 'Nothing anybody did. The ground is restless there.', eruption: 'Nothing anybody did.', eclipse: 'Nothing anybody did: the moon and the sun keep their own time.', comet: 'Nothing anybody did.', newstar: 'Nothing anybody did.', death: 'Age, or a sickness that no chronicle names.',
};
