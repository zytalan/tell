/**
 * Names. Two things: what a name says in plain English ("Salt-Hill", "Hadad-Gave"), for as long as nobody has given the
 * world its languages; and how ordinary people are called, who are never in the history.
 */
import type { Rng } from '../kernel/index.ts';
import type { Planet } from '../planet/types.ts';
import type { ConceptId, DeityId, History, NameMotive, NameRef, NameSeed } from '../history/types.ts';
import { concept, conceptId, hasConcept } from '../tongue/concepts/index.ts';
import type { NounEnglish, VerbEnglish } from '../tongue/concepts/types.ts';
import type { Names } from './english.ts';
import type { Sex } from './say.ts';

const cap = (s: string): string => s.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('-');

/** Sounds for a name that no longer means anything to anybody. */
function opaque(k: number): string {
  const cs = 'ktmnsrlhdgpz';
  const vs = 'auieo';
  let x = (Math.imul(k + 7, 2654435761) >>> 0) % 216000;
  let out = '';
  for (let i = 0; i < 3; i++) {
    out += cs[x % 12]! + vs[Math.floor(x / 12) % 5]!;
    x = Math.floor(x / 60);
  }
  return cap(out);
}

/** What a god and a word make of a child: "Hadad gave him". */
const GOD_NAME: Record<string, string> = {
  give: '*-Gave', protect: '*-Protects', love: '*-Loves', hear: '*-Heard', servant: 'Servant-of-*', gift: 'Gift-of-*', strong: '*-Is-Strong', light: '*-Is-Light', friend: 'Friend-of-*', know: '*-Knows', king: '*-Is-King',
  live: '*-Lives', great: '*-Is-Great', father: '*-Is-Father', shield: '*-Is-My-Shield', joy: 'Joy-of-*', hand: 'Hand-of-*', call: '*-Called', choose: '*-Chose', son: 'Son-of-*', remember: '*-Remembers', bless: '*-Blesses', trust: 'Trust-in-*',
};

/** History names things by a few words that the dictionary keeps elsewhere ("see all"). */
const word = (id: ConceptId): string => (hasConcept(conceptId(id)) ? cap((concept(id).en as { s: string }).s) : cap(id));
const posOf = (id: ConceptId): string => (hasConcept(conceptId(id)) ? concept(id).pos : 'n');

function gloss(ids: readonly ConceptId[]): string {
  if (ids.length === 2 && posOf(ids[1]!) === 'v' && posOf(ids[0]!) === 'n') return `${word(ids[0]!)}-${cap((concept(ids[1]!).en as VerbEnglish).third)}`;
  if (ids.length === 1 && posOf(ids[0]!) === 'v') return cap((concept(ids[0]!).en as VerbEnglish).ing);
  return ids.map(word).join('-');
}

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h % 1000003;
}

/** Names as an English speaker would explain them. */
export function plainNames(planet: Planet, h: History): Names {
  const seed = (s: NameSeed, key: number, depth: number, many = false): string => {
    const m = s.motive;
    if (depth > 8) return 'Somebody';
    switch (m.t) {
      case 'describe':
      case 'epithet': {
        const ids = m.concepts;
        const last = ids[ids.length - 1]!;
        if (many && posOf(last) === 'n') return [...ids.slice(0, -1).map(word), cap((concept(last).en as NounEnglish).p ?? word(last))].join('-');
        return gloss(ids);
      }
      case 'after':
        return `${of(m.name, depth + 1)}${m.generic ? `-${many && m.generic === 'person' ? 'People' : word(m.generic)}` : ''}`;
      case 'transfer':
        return `${word(m.mod)}-${of(m.of, depth + 1)}`;
      case 'theophoric':
        return (GOD_NAME[m.concept] ?? `*-${word(m.concept)}`).replace('*', of({ t: 'deity', id: m.deity }, depth + 1));
      case 'namesake':
      case 'inherited':
        return of(m.of, depth + 1);
      case 'opaque':
        return opaque(key);
    }
  };
  const of = (r: NameRef, depth = 0): string => {
    switch (r.t) {
      case 'person':
        return seed(h.persons[r.id]!.throneName ?? h.persons[r.id]!.name, r.id, depth);
      case 'settlement':
        return seed(h.settlements[r.id]!.name, 1000 + r.id, depth);
      case 'polity':
        return seed(h.polities[r.id]!.name, 2000 + r.id, depth);
      case 'people':
        return seed(h.communities[r.id]!.name, 3000 + r.id, depth, true);
      case 'deity':
        return seed(h.deities[r.id]!.name, 4000 + r.id, depth);
      case 'landmark': {
        const l = planet.landmarks[r.id]!;
        // Rivers and hills of one kind are many; the second trait tells them apart.
        const [first = 'big', second] = l.traits;
        return cap(r.id % 3 === 0 && second ? second : first) + (r.id % 3 === 1 && second ? `-${cap(second)}` : '');
      }
      case 'month':
        return seed(h.communities[r.comm]!.calendar.monthNames[r.id]!, 5000 + r.id, depth);
      case 'small':
        return seed(r.seed, hash(r.id), depth);
    }
  };
  return (r) => of(r);
}

// -- Ordinary people --------------------------------------------------------------------------------------------------

const list = (text: string): ConceptId[][] => text.trim().split(/\s*,\s*/).map((x) => x.split(/\s+/));

const MEN = list(`lamb, small, crow, fox, hare, ox, mouse, black, red, white, spotted, lame, thin, big ear, crooked nose, ram, kid, dog, ant, onion, barley, thorn, oak, clay, reed, stone, hammer, rain,
  third, second, twin, orphan, road child, harvest child, feast child, market day, long leg, loud, quiet, laugh, slow, good day, gift, brother live, father return, uncle live, wolf, bear, goat, owl, swift, old,
  bald head, night rain, new year, storm child, good neighbour, fat, deaf, salt, brother gift, last, morning, garlic, wise, river child, find, happy`.replace('bald head', 'big head').replace('happy', 'glad'));
const WOMEN = list(`bee, dove, fig, apple, honey, lamb, sweet, laugh, needle, thread, red lip, black hair, mother live, sister gift, good house, enough, swallow-bird, pomegranate, lotus, dew, salt, butter, spindle, flower, star,
  moon, small, deer, joy, gift, milk, olive, dawn, white, good, first, second, quiet, sing, warm hand, summer rain, last, beloved, reed flower, goose, grape, pearl, spring rain, full-moon, gentle, late rain`.replace('late rain', 'last rain').replace('spring rain', 'springtime rain'));
const WITH_GOD: ConceptId[] = ['give', 'protect', 'love', 'hear', 'servant', 'gift', 'strong', 'light', 'friend', 'know', 'live', 'great', 'father', 'joy', 'hand', 'call', 'remember', 'bless', 'trust'];

/** Every concept these names are made of, for the table to be checked against. */
export const folkNameConcepts = (): ConceptId[] => [...new Set([...MEN.flat(), ...WOMEN.flat(), ...WITH_GOD])].sort();

export interface Naming {
  comm: number;
  sex: Sex;
  born: number;
  /** Share of names that praise a god among this people. */
  pious: number;
  gods: readonly DeityId[];
  /** Grandparents and the like, who may be called after. */
  forebears?: readonly NameSeed[];
  /** Names already used among brothers and sisters. */
  taken?: readonly NameSeed[];
}

const plain = (m: NameMotive): string => JSON.stringify(m);

export function nameFolk(n: Naming, rng: Rng): NameSeed {
  const make = (motive: NameMotive): NameSeed => ({ by: n.comm, year: n.born, motive });
  const taken = new Set((n.taken ?? []).map((x) => plain(x.motive)));
  let motive: NameMotive = { t: 'opaque' };
  for (let k = 0; k < 6; k++) {
    const roll = rng.float();
    const old = n.forebears && n.forebears.length > 0 && roll > 0.72 ? rng.pick(n.forebears) : undefined;
    if (old) motive = old.motive;
    else if (n.gods.length > 0 && rng.chance(n.pious)) motive = { t: 'theophoric', deity: n.gods[Math.min(n.gods.length - 1, Math.floor(rng.exponential(1.1)))]!, concept: rng.pick(WITH_GOD) };
    else if (rng.chance(0.05)) motive = { t: 'opaque' };
    else motive = { t: 'epithet', concepts: rng.pick(n.sex === 'm' ? MEN : WOMEN) };
    if (!taken.has(plain(motive))) break;
  }
  return make(motive);
}
