/**
 * What lies on the floors. People who have time to pack leave a cracked quern; people who run leave the loom with its weights in
 * a row. Which of the two it was, and who or what came over them, is told by all the squares together and seldom by one.
 */
import { clamp, type Rng } from '../kernel/index.ts';
import type { Chronicle } from '../history/query.ts';
import type { ConceptId } from '../history/types.ts';
import { bearing } from './country.ts';
import type { Mound } from './mound.ts';
import type { Schoolroom } from './schoolroom.ts';
import type { QuarterKind, Soil, Square, Stratum, Thing } from './types.ts';

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const;
const EIGHTHS: readonly (readonly [number, number])[] = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];

const side = ([x, y]: readonly [number, number]): string => {
  let best = 0;
  let most = -Infinity;
  EIGHTHS.forEach(([a, b], i) => {
    if (a * x + b * y > most) [best, most] = [i, a * x + b * y];
  });
  return COMPASS[best]!;
};

export function soilOf(m: Mound, s: number, q: Square): Soil {
  const { site, country } = m;
  const x = site.strata[s]!;
  const n = site.plan.w * site.plan.h;
  const k = site.plan.squares[s * n + q]!;
  const kind = k < 0 ? undefined : site.plan.quarters[k]!.kind;
  const burnt = site.ash[s * n + q]!;
  switch (x.kind) {
    case 'topsoil':
      return 'topsoil';
    case 'natural':
      return 'virgin soil';
    case 'flood':
      return 'river silt';
    case 'ashfall':
      return 'volcanic ash';
    case 'drift':
      return x.cause === 'wind' ? 'blown sand' : 'slope wash';
    case 'abandonment':
      return site.fabric === 'brick' ? 'brick earth' : site.fabric === 'stone' ? 'rubble' : 'house earth';
    case 'destruction':
      if (burnt > 0.25) return 'burnt debris';
      return site.fabric === 'stone' ? 'rubble' : 'fallen walls';
    case 'occupation':
      if (kind === 'dump') return 'rubbish';
      if (kind === 'street' || kind === 'market' || kind === 'open' || kind === 'harbour') return country.water === 'sea' && kind === 'harbour' ? 'sea sand' : 'trodden earth';
      return site.fabric === 'brick' ? 'brick earth' : 'house earth';
  }
}

/** How many of the dead of a year found nobody to bury them, per square. */
const LYING = 0.16;

/** `taught` are the schools that stood on this square at some time. */
export function thingsOn(ch: Chronicle, m: Mound, s: number, q: Square, rng: Rng, taught: readonly Schoolroom[] = []): Thing[] {
  const { site, town } = m;
  const x = site.strata[s]!;
  const n = site.plan.w * site.plan.h;
  const index = site.plan.squares[s * n + q]!;
  const kind: QuarterKind | undefined = index < 0 ? undefined : site.plan.quarters[index]!.kind;
  const burnt = site.ash[s * n + q]! > 0.25;
  const r = rng.fork('things', s === site.strata.length - 1 ? -1 : x.from, x.to, x.cause, q);
  const out: Thing[] = [];
  const put = (thing: ConceptId, mean: number, state: Thing['state'], note?: string): void => {
    const count = r.fork(thing, state).poisson(mean);
    if (count > 0) out.push({ thing, count, state, ...(note ? { note } : {}) });
  };
  const deep = site.thickness[s * n + q]!;
  if (deep <= 0) return out;
  // A thin remnant holds fewer things than the layer once did.
  const kept = clamp(1 - m.gone[s * n + q]!, 0, 1);

  if (x.kind === 'occupation') {
    const floors = taught.reduce((k, t) => k + (t.stratum === s ? t.floors.length : 0), 0);
    if (floors > 0 && r.fork('benches').chance(kept)) out.push(...classroom(floors, r.fork('class')));
    const lives = (kept * (x.to - x.from)) / 30;
    everyday(put, kind, lives);
    if (kind === 'cemetery') graves(ch, m, x, kept, put);
    return out;
  }
  if (x.kind === 'flood') {
    if (x.from < site.left && kind && kind !== 'cemetery' && kind !== 'dump') put('sherd', 3, 'scattered', 'A metre of water stood here; the silt is clean.');
    return out;
  }
  if (x.kind === 'drift' || x.kind === 'topsoil') {
    if (r.fork('camp').chance(0.05)) out.push({ thing: 'hearth', count: 1, state: 'in place', note: 'A fire of dry dung, a few stones round it: shepherds.' });
    return out;
  }
  if (x.kind === 'abandonment') {
    // The end of the town itself. Who left slowly took along what was worth it.
    const end = ch.eventsOfTown(town.id).findLast((e) => e.t === 'abandonment');
    const why = end?.t === 'abandonment' ? end.why : 'decline';
    if (!kind) return out;
    if (why === 'plague') {
      household(put, kind, 0.8, 'in place');
      put('corpse', kind === 'houses' ? 0.5 : 0.05, 'in place', 'On the bed. Nobody came.');
    } else if (why === 'quake' || why === 'eruption' || why === 'flood') household(put, kind, 0.55, 'crushed');
    else {
      put('quern', kind === 'houses' ? 0.6 : 0, 'worn out', 'Left behind; everything else is gone.');
      put('jar', kind === 'houses' || kind === 'palace' ? 0.35 : 0, 'smashed');
    }
    return out;
  }
  if (x.kind !== 'destruction') return out;

  const e = x.event === undefined ? undefined : ch.event(x.event);
  if (burnt && taught.some((t) => t.house.end !== undefined && t.house.end === x.event)) out.push({ thing: 'seat', count: 2 + r.fork('benches').int(3), state: 'burnt', note: 'Benches along the walls, too low for grown men, baked red by the fire.' }, { thing: 'box', count: 1, state: 'burnt', note: 'Of clay, beside the door, knee high.' });
  switch (x.cause) {
    case 'fire':
      // Nobody fought here, and they came back for what could still be used.
      household(put, kind, 0.75, 'burnt');
      if (kind === 'workshops') put('kiln', 0.7, 'burnt');
      break;
    case 'quake': {
      household(put, kind, 0.8, 'crushed');
      const away = e?.t === 'quake' ? bearing(ch.planet, e.cell, town.cell) : ([1, 0] as const);
      const dead = e?.t === 'quake' ? 0.25 * e.severity : 0.1;
      put('corpse', kind === 'houses' || kind === 'workshops' ? dead : 0.03, 'crushed', 'Under a wall.');
      if (kind && kind !== 'street' && kind !== 'open') out.push({ thing: 'wall', count: 1, state: 'crushed', note: `Fell in one piece to the ${side(away)}.` });
      break;
    }
    case 'sack':
    case 'raid': {
      const dead = e?.t === 'sack' ? e.dead : 40;
      const squares = Math.max(1, m.squaresOf(s, 'houses', 'street', 'gate', 'workshops', 'merchants').length);
      const stayed = m.peopleIn(x.from + 20) < 0.5 * m.peopleIn(x.from - 1) ? 2.2 : 1;
      if (burnt) household(put, kind, 0.7, 'burnt');
      if (kind === 'gate') put('arrow', x.cause === 'sack' ? 9 : 3, 'scattered', 'Most of them on the outer side.');
      else if (kind === 'wall') put('arrow', x.cause === 'sack' ? 3.5 : 0.8, 'scattered');
      else if (kind) put('arrow', burnt ? 0.8 : 0.25, 'scattered');
      if (kind === 'gate' || kind === 'wall') put('stone', x.cause === 'sack' ? 5 : 1, 'scattered', 'Round, the size of an egg: for slings.');
      if (kind && kind !== 'cemetery' && kind !== 'dump') put('corpse', ((LYING * dead * stayed) / squares) * (kind === 'street' || kind === 'gate' ? 2.5 : 1), 'scattered', 'Where they fell; nobody buried them.');
      if (kind === 'temple') {
        put('image', 0.7, 'smashed', 'The face was struck off.');
        put('box', 0.8, burnt ? 'burnt' : 'smashed', 'Broken open and empty.');
      }
      if (kind === 'palace') put('jar', 7, burnt ? 'burnt' : 'smashed', 'In rows; the lids lie beside them.');
      break;
    }
    default:
      break;
  }
  return out;
}

/** A room in which children sat. Nobody who digs there is told that; he sees what is too small. */
function classroom(floors: number, r: Rng): Thing[] {
  const again = floors > 1 ? ` The same on ${['two', 'three', 'four'][floors - 2] ?? 'several'} floors, one above the other.` : '';
  return [
    { thing: 'seat', count: 2 + r.int(3), state: 'in place', note: `Benches of clay along the walls, too low for grown men.${again}` },
    { thing: 'box', count: 1, state: 'in place', note: 'Of clay, beside the door, knee high.' },
  ];
}

type Put = (thing: ConceptId, mean: number, state: Thing['state'], note?: string) => void;

/** A house as it was in use, with everything in it. */
function household(put: Put, kind: QuarterKind | undefined, share: number, state: 'burnt' | 'crushed' | 'in place'): void {
  switch (kind) {
    case 'houses':
    case 'merchants':
      put('loom', 0.55 * share, state, 'The weights still lie in a row.');
      put('jar', 4.5 * share, state === 'in place' ? 'in place' : 'smashed');
      put('bowl', 3 * share, state);
      put('quern', 1.1 * share, 'in place');
      put('hearth', 1.3 * share, 'in place');
      put('grain', 0.5 * share, state === 'burnt' ? 'burnt' : 'scattered', state === 'burnt' ? 'Charred, in a heap where the bin stood.' : undefined);
      if (kind === 'merchants') put('weight', 1.6 * share, 'in place', 'A set; not the measure of this town.');
      break;
    case 'workshops':
      put('mould', 1.4 * share, 'in place');
      put('hammer', 0.8 * share, 'in place');
      put('charcoal', 0.9, 'in place');
      put('knife', 0.8 * share, 'unfinished');
      break;
    case 'granary':
      put('grain', 2.5, state === 'burnt' ? 'burnt' : 'scattered', state === 'burnt' ? 'A hand deep over the whole floor.' : undefined);
      put('jar', 3 * share, 'smashed');
      break;
    case 'palace':
    case 'archive':
      put('jar', 6 * share, 'smashed');
      put('lamp', 1.2 * share, state);
      put('seal', 0.5 * share, 'lost');
      break;
    case 'temple':
      put('altar', 0.6, 'in place');
      put('lamp', 2 * share, state);
      put('offering', 1.5 * share, state);
      break;
    case 'market':
      put('jar', 2 * share, 'smashed');
      put('weight', 0.7 * share, 'scattered');
      break;
    case 'harbour':
      put('rope', 0.3 * share, state);
      put('jar', 5 * share, 'stacked');
      break;
    default:
      break;
  }
}

/** What gets lost, worn out and trodden in while people live somewhere. */
function everyday(put: Put, kind: QuarterKind | undefined, lives: number): void {
  switch (kind) {
    case 'houses':
      put('hearth', 0.7 * lives, 'in place');
      put('quern', 0.35 * lives, 'worn out');
      put('spindle', 0.5 * lives, 'lost');
      put('needle', 0.3 * lives, 'lost');
      put('bead', 0.5 * lives, 'lost');
      put('bone', 5 * lives, 'scattered');
      break;
    case 'merchants':
      put('hearth', 0.6 * lives, 'in place');
      put('weight', 0.5 * lives, 'lost', 'Not the measure of this town.');
      put('jar', 1.6 * lives, 'smashed');
      put('bone', 3 * lives, 'scattered');
      break;
    case 'workshops':
      put('kiln', 0.35 * lives, 'worn out');
      put('mould', 0.5 * lives, 'worn out');
      put('charcoal', 0.8 * lives, 'scattered');
      break;
    case 'temple':
      put('image', 0.25 * lives, 'buried', 'Small, of clay, broken before it was laid down.');
      put('lamp', 0.8 * lives, 'worn out');
      put('bead', 0.6 * lives, 'lost');
      put('foundation', 0.15 * lives, 'buried', 'A box under the corner of the wall, with a copper peg.');
      break;
    case 'palace':
    case 'archive':
      put('jar', 0.9 * lives, 'smashed');
      put('seal', 0.12 * lives, 'lost');
      put('bone', 3 * lives, 'scattered');
      break;
    case 'granary':
      put('sherd', 5 * lives, 'scattered');
      put('mouse', 0.4 * lives, 'scattered');
      break;
    case 'market':
      put('weight', 0.5 * lives, 'lost');
      put('bone', 2 * lives, 'scattered');
      break;
    case 'dump':
      put('bone', 16 * lives, 'scattered');
      put('ash', 1.5 * lives, 'scattered');
      put('spindle', 0.4 * lives, 'worn out');
      put('shell', 0.6 * lives, 'scattered');
      break;
    case 'harbour':
      put('net', 0.3 * lives, 'worn out', 'Only the weights are left.');
      put('jar', 1.2 * lives, 'smashed');
      break;
    case 'gate':
    case 'street':
      put('bead', 0.12 * lives, 'lost');
      put('bone', 1.5 * lives, 'scattered');
      break;
    default:
      break;
  }
}

const BURIALS = {
  inhumation: 'On its side, knees drawn up.',
  cremation: 'Burnt bone in a pot with a bowl for a lid.',
  jar: 'In a big jar laid on its side.',
  mound: 'Under a low mound with a kerb of stones.',
  exposure: 'Bones without a body: gathered when they were clean.',
} as const;

function graves(ch: Chronicle, m: Mound, x: Stratum, kept: number, put: Put): void {
  const years = x.to - x.from;
  const people = x.people >= 0 ? ch.history.communities[x.people]! : undefined;
  put('grave', 0.05 * years * kept, 'in place', people ? BURIALS[people.customs.burial] : undefined);
  put('bowl', 0.05 * years * kept, 'in place');
  put('bead', 0.04 * years * kept, 'in place');
  put('sword', 0.004 * years * kept, 'in place');
  for (const e of ch.eventsOfTown(m.town.id)) {
    if (e.t !== 'plague' || e.year < x.from || e.year >= x.to || !e.settlements.includes(m.town.id)) continue;
    put('corpse', 9 * e.severity * kept, 'stacked', 'In one long pit, laid in a hurry, nothing with them.');
  }
}
