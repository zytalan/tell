/**
 * What is drawn first. A storehouse needs signs for its goods, beasts, vessels and measures, a temple for its gods and
 * feasts; both take the things their people has words for, and draw the best known first. Ideas that share a picture share
 * the sign, until somebody gets tired of the mix-ups and sets a mark on one of them or puts two pictures together.
 */
import type { Rng } from '../kernel/index.ts';
import type { ConceptId, NameRef } from '../history/types.ts';
import { concept, hasConcept, type Field } from '../tongue/concepts/index.ts';
import type { Draft, Maker } from './draft.ts';
import { pictogram } from './pictograms.ts';
import { frequency } from './sounds.ts';
import type { Sign, SignOrigin } from './types.ts';

export type Purpose = 'accounts' | 'display' | 'ritual' | 'letters';

const FIELDS: Record<Purpose, Partial<Record<Field, number>>> = {
  accounts: {
    herding: 1.5, vessels: 1.6, food: 1.4, trade: 1.5, giving: 1.4, stone: 1.3, trades: 1.3, cloth: 1.2, time: 1.2, farming: 1, people: 1, rule: 1, plants: 0.9, house: 0.9, faith: 0.8, craft: 0.7, kin: 0.7, travel: 0.7,
    land: 0.6, water: 0.6, number: 0.6, hunting: 0.5, body: 0.5, law: 0.6, writing: 0.6, motion: 0.4, beasts: 0.4, war: 0.4, sky: 0.3, fire: 0.3, speech: 0.4,
  },
  ritual: {
    faith: 1.8, sky: 1.4, time: 1.3, beasts: 1.1, people: 1, body: 1, rule: 1, kin: 0.9, fire: 1, life: 1, music: 0.9, water: 0.8, land: 0.8, herding: 0.8, food: 0.8, vessels: 0.8, giving: 0.9, speech: 0.8, plants: 0.7, war: 0.6, house: 0.6,
    farming: 0.6, stone: 0.5, motion: 0.6, posture: 0.6, cloth: 0.5, disaster: 0.7, number: 0.5, writing: 0.6,
  },
  display: {
    rule: 1.7, war: 1.4, faith: 1.4, people: 1.1, beasts: 1.1, kin: 1.1, land: 1, sky: 1, house: 0.9, giving: 0.9, body: 0.8, time: 0.9, water: 0.8, making: 0.7, stone: 0.6, motion: 0.7, speech: 0.7, life: 0.7, herding: 0.6, food: 0.5, vessels: 0.5,
    law: 0.7, posture: 0.5, plants: 0.5, travel: 0.6, number: 0.5, trades: 0.5, writing: 0.6, craft: 0.4,
  },
  letters: {},
};
/** Whatever is not in the table is drawn late, if at all. Little words and cries have to wait for sounds. */
const REST = 0.35;
const LITTLE: Partial<Record<Field, number>> = { function: 0.12, adverb: 0.2, cry: 0.12 };

/** What stands in every line. */
const DAILY: Record<Purpose, ReadonlySet<ConceptId>> = {
  accounts: new Set('measure ounce pound silver day month year give bring receive buy sell pay tax jar sack basket man woman slave worker overseer king god temple palace house field sheep goat ox cow wheat barley millet rice bread beer oil wine wool cloth copper bronze tin town seal merchant fish pig ass'.split(' ')),
  ritual: new Set('god sky sun moon star day night month year king priest temple altar offering give say man woman life death heart hand eye mountain river water fire rain bread beer ox sheep house town great holy bless'.split(' ')),
  display: new Set('king god son lord great house land temple sun sky give life heart hand enemy town year day man woman priest offering strong build take strike name throne crown lion mountain river people father'.split(' ')),
  letters: new Set('say send give bring receive brother father mother son house town road day month year silver king god man woman merchant good hear write tablet'.split(' ')),
};

const TALLIES = new Set(['stroke', 'dot', 'ring-impression', 'cone-impression']);

export interface Wish {
  id: ConceptId;
  score: number;
}

/** What these people would like to have signs for, the most wanted first. `goods` are those that pass through the town. */
export function wishes(m: Maker, purpose: Purpose, goods: ReadonlySet<ConceptId>, concepts: readonly ConceptId[], rng: Rng): Wish[] {
  const out: Wish[] = [];
  for (const id of concepts) {
    const c = concept(id);
    if (!c.pict && !c.build) continue;
    // A stroke for "one" would be a figure, and those are there already.
    if (c.value !== undefined && c.pict !== undefined && TALLIES.has(c.pict)) continue;
    if (m.speech.word(id) < 0) continue;
    const field = LITTLE[c.field] ?? FIELDS[purpose][c.field] ?? REST;
    out.push({ id, score: field * Math.sqrt(c.freq) * (DAILY[purpose].has(id) ? 1.8 : 1) * (goods.has(id) ? 1.6 : 1) * rng.fork(id).range(0.7, 1.3) });
  }
  return out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}

export type How = Extract<SignOrigin, { t: 'modified' }>['how'];
const HOWS: readonly How[] = ['stroke', 'dot', 'doubled', 'turned', 'cut'];

/** What people do to a sign to tell two uses of it apart. */
export const pickHow = (rng: Rng): How => HOWS[rng.weighted([4, 2, 2, 1.5, 1])]!;

/** Any two signs that together say it, as the language itself might: sun and turn for the year. */
function pair(draft: Draft, id: ConceptId, year: number): [Sign, Sign] | undefined {
  let best: { w: number; p: [Sign, Sign] } | undefined;
  for (const [parts, w] of concept(id).build ?? []) {
    if (parts.length !== 2 || (best && best.w >= w)) continue;
    const a = draft.picture(parts[0]!, year);
    const b = draft.picture(parts[1]!, year);
    if (!a || !b || a === b || a.origin.t === 'compound' || b.origin.t === 'compound') continue;
    // Man and child together cannot be a son and a boy as well.
    if (!draft.alive(year).some((s) => s.origin.t === 'compound' && s.origin.parts.includes(a.id) && s.origin.parts.includes(b.id))) best = { w, p: [a, b] };
  }
  return best?.p;
}

/** The thing a picture shows, if it is known under the name of the picture, or else what it is drawn for. */
export const shown = (pict: string, id: ConceptId): ConceptId => (hasConcept(pict) && concept(pict).pict === pict ? pict : id);

/**
 * Draws signs for the wishes in turn until there are `total` in use. What shares its picture with an older sign is read off
 * that sign as well; the more it is wanted, the likelier it gets one of its own.
 */
export function drawPictures(draft: Draft, list: readonly Wish[], total: number, year: number): void {
  const { rng } = draft;
  const byPict = new Map<string, Sign>();
  const readings = new Map<Sign, number>();
  for (const s of draft.alive(year)) {
    if (s.origin.t === 'picture') byPict.set(concept(s.origin.concept).pict ?? s.origin.concept, s);
    readings.set(s, s.readings.filter((r) => r.reading.t === 'word').length);
  }
  let count = readings.size;
  const top = (list[0]?.score ?? 1) * 0.42;
  const make = (origin: SignOrigin, id: ConceptId): Sign => {
    const s = draft.sign(year, origin);
    count++;
    readings.set(s, 1);
    draft.read(s, year, { t: 'word', concept: id }, Math.sqrt(frequency(id)), { t: 'picture' });
    return s;
  };
  for (const { id, score } of list) {
    if (draft.wordSign(id, year)) continue;
    const c = concept(id);
    const own = c.pict && pictogram(c.pict) ? byPict.get(c.pict) : undefined;
    if (c.pict && pictogram(c.pict) && !own) {
      if (count < total) byPict.set(c.pict, make({ t: 'picture', concept: shown(c.pict, id) }, id));
      continue;
    }
    const pick = rng.fork('share', id);
    const two = count < total ? pair(draft, id, year) : undefined;
    if (two && (!own || pick.chance(0.35 + 0.4 * Math.min(1, score / top)))) make({ t: 'compound', parts: [two[0].id, two[1].id] }, id);
    else if (own && count < total && score > top * 0.55 && pick.chance(0.45)) make({ t: 'modified', of: own.id, how: pickHow(pick) }, id);
    else if (own && readings.get(own)! < 3) {
      // A second meaning, at first only where the drift of the talk makes it clear.
      draft.read(own, year, { t: 'word', concept: id }, 0.6 * Math.sqrt(frequency(id)), { t: 'picture' });
      readings.set(own, readings.get(own)! + 1);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Classes of things
// ---------------------------------------------------------------------------------------------------------------

/** Kinds of things that a sign of its own may announce, with the pictures that can do it, the likeliest first. */
const CLASSES: Record<string, readonly ConceptId[]> = {
  god: ['god', 'star', 'sky', 'temple'],
  person: ['man', 'person', 'head'],
  woman: ['woman', 'breast', 'mother'],
  town: ['town', 'wall', 'house'],
  land: ['mountain', 'land', 'field'],
  river: ['river', 'water', 'canal'],
  month: ['month', 'moon', 'day'],
  wood: ['wood', 'tree', 'branch'],
  stone: ['stone', 'mountain'],
  metal: ['metal', 'copper', 'bronze', 'silver'],
  vessel: ['jar', 'pot', 'bowl'],
  cloth: ['cloth', 'garment', 'wool'],
  beast: ['ox', 'hide', 'cattle'],
  bird: ['bird', 'goose'],
  fish: ['fish'],
  plant: ['reed', 'grass', 'plant', 'leaf'],
  food: ['bread', 'grain', 'wheat', 'barley'],
  motion: ['go', 'foot', 'leg'],
  speech: ['speak', 'say', 'mouth'],
  house: ['house', 'home'],
};
/** Names need them; without these no list of persons can be read. */
const ALWAYS = ['god', 'person', 'woman', 'town'];

const WOODEN = new Set<ConceptId>('tree wood timber branch beam table chest box door cart boat ship oar raft plough yoke loom staff stick bed stool throne cedar oak pine birch willow palm charcoal ladder spear bow arrow'.split(' '));
const METALS = new Set<ConceptId>('metal ore copper tin bronze gold silver lead iron ingot'.split(' '));
const BIRDS = new Set<ConceptId>('bird eagle vulture owl crow dove swallow-bird goose duck hen crane'.split(' '));

/** The class a word belongs to by its meaning. */
export function classOf(id: ConceptId): string | undefined {
  if (!hasConcept(id)) return undefined;
  if (WOODEN.has(id)) return 'wood';
  if (METALS.has(id)) return 'metal';
  if (BIRDS.has(id)) return 'bird';
  const c = concept(id);
  if (c.sort === 'god') return 'god';
  if (c.pos === 'v') return c.field === 'motion' ? 'motion' : c.field === 'speech' ? 'speech' : undefined;
  if (c.pos !== 'n') return undefined;
  if (c.sort === 'woman') return 'woman';
  switch (c.field) {
    case 'trades':
    case 'people':
    case 'kin':
      return c.sort === 'man' || c.sort === 'person' ? 'person' : undefined;
    case 'stone':
      return 'stone';
    case 'vessels':
      return 'vessel';
    case 'cloth':
      return 'cloth';
    case 'herding':
    case 'beasts':
      return c.sort === 'animal' ? 'beast' : undefined;
    case 'plants':
    case 'farming':
      return c.sort === 'plant' ? 'plant' : undefined;
    case 'food':
      return c.sort === 'stuff' || c.sort === 'thing' ? 'food' : undefined;
    case 'house':
      return c.sort === 'place' ? 'house' : undefined;
    case 'water':
      return c.sort === 'place' ? 'river' : undefined;
    default:
      return undefined;
  }
}

/** The class of whatever bears a name. Women are told apart where it is known that they are. */
export function classOfName(ref: NameRef, woman: boolean, landmark: string | undefined): string {
  switch (ref.t) {
    case 'deity':
      return 'god';
    case 'settlement':
      return 'town';
    case 'polity':
    case 'people':
      return 'land';
    case 'month':
      return 'month';
    case 'landmark':
      return landmark === 'river' || landmark === 'lake' || landmark === 'sea' ? 'river' : 'land';
    default:
      return woman ? 'woman' : 'person';
  }
}

/** Sets signs apart to tell the class of the word beside them: those that names need, and as many others as the school likes. */
export function classSigns(draft: Draft, year: number, share: number): void {
  const used = new Set<Sign>();
  for (const [field, ids] of Object.entries(CLASSES)) {
    if (!ALWAYS.includes(field) && !draft.rng.fork('class', field).chance(share)) continue;
    const s = ids.map((id) => draft.wordSign(id, year)).find((x) => x && !used.has(x));
    if (!s) continue;
    used.add(s);
    draft.read(s, year, { t: 'class', field }, 4, { t: 'picture' });
  }
}
