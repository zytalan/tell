/**
 * What pupils write, in the order in which they learn it: the row of signs, numbers, wares, lists of words, sums, and at the
 * end sayings and the words of dead kings. They write badly and always the same things, and everything they write is there
 * to show somebody how writing works. Nobody else is of so much use to a decipherer.
 */
import type { SettlementId } from '../history/types.ts';
import type { SignRow } from '../tongue/meaning.ts';
import { byField, type Field } from '../tongue/concepts/index.ts';
import type { Scene } from './desk.ts';
import { titles } from './gods.ts';
import type { Line } from './letters.ts';
import type { Page } from './page.ts';
import type { ConceptId, NP } from './say.ts';
import { I, a, always, as, at, c, did, do_, does, dont, ever, for_, from, is, it, much, my, named, not, of, some, the, thepl, this_, to, will } from './say.ts';
import { RIDDLES, sayings } from './sayings.ts';
import { townName } from './tidings.ts';

const say = (p: Page, xs: readonly Line[]): void => void p.say(...xs);

// -- Signs and figures ------------------------------------------------------------------------------------------------

/** The row of signs. Which signs stand in it is the affair of the script; here it is only said how much of it is wanted. */
export function signRow(p: Page, row: SignRow): void {
  p.title = `Exercise: ${row.beside !== undefined ? 'the signs of two scripts side by side' : row.times ? 'the first line of the signs, again and again' : row.from > 0 ? 'the row of signs, from the middle' : 'the row of signs'}`;
  p.say({ t: 'signs', row });
}

/** How a people counts aloud: one by one to the first round number, and then from one round number to the next. */
function counting(base: number): number[] {
  const first = base === 12 ? 12 : 10;
  const step = base === 12 ? 12 : base === 20 ? 20 : 10;
  const out = Array.from({ length: first }, (_, i) => i + 1);
  for (let n = step === first ? 2 * step : step; n < 100; n += step) out.push(n);
  return [...out, 100];
}

/** The numbers in words, each with its figure beside it. `part` 0 begins with one, 1 with the round numbers. */
export function numbers(p: Page, s: Scene, part: number, n: number): void {
  const all = counting(s.lore.comm(s.comm).customs.numeralBase);
  const mine = part === 0 ? all.slice(0, n) : all.filter((x) => x >= 10).slice(0, n);
  p.title = `Exercise: numbers from ${mine[0]} to ${mine[mine.length - 1]}, in words and figures`;
  p.lesson = true;
  for (const x of mine) p.line({ t: 'np', head: { t: 'n', n: x } });
}

// -- Wares and words --------------------------------------------------------------------------------------------------

/** What every clerk has to draw one day, by kinds. */
const WARES = {
  beasts: ['sheep', 'ram', 'ewe', 'lamb', 'goat', 'kid', 'ox', 'cow', 'bull', 'calf', 'donkey', 'mule', 'horse', 'camel', 'pig', 'goose', 'dog'],
  food: ['barley', 'wheat', 'millet', 'rice', 'bread', 'flour', 'fish', 'cheese', 'fig', 'date', 'olive', 'onion', 'salt'],
  drink: ['beer', 'wine', 'oil', 'honey', 'jug', 'cup', 'bowl', 'cauldron', 'pot'],
  metals: ['silver', 'copper', 'bronze', 'tin', 'gold', 'iron', 'lead', 'coin'],
  cloth: ['wool', 'cloth', 'garment', 'blanket', 'sandal', 'leather', 'fur'],
  gear: ['axe', 'sickle', 'plough', 'knife', 'hoe', 'spear', 'sword', 'shield', 'helmet', 'bow', 'arrow', 'cart', 'boat', 'chariot'],
  furniture: ['table', 'bed', 'seat', 'box', 'lamp', 'mirror', 'comb', 'quern', 'necklace', 'bracelet'],
} satisfies Record<string, readonly ConceptId[]>;
export type WareKind = keyof typeof WARES;
/** The kinds by how often they are set. Clerks draw beasts and jars every day and a chariot once in their lives. */
export const WARE_KINDS: readonly (readonly [WareKind, number])[] = [['beasts', 3], ['food', 2.5], ['drink', 2.5], ['cloth', 2], ['metals', 1.5], ['gear', 0.6], ['furniture', 0.6]];

/** In the order of the school, which is the same wherever the letters came from the same teachers. */
function inOrder(s: Scene, list: string, ids: readonly ConceptId[]): ConceptId[] {
  return s.lore.rng
    .fork('lists', s.lore.lineage(s.f.tradition).pop()!.id, list)
    .shuffle([...ids])
    .filter((id) => s.eco.known(id, s.year));
}

/** So many, so much of each: the word, its picture, its measure and a figure. */
export function wareList(p: Page, s: Scene, kind: WareKind, part: number, n: number): void {
  const all = inOrder(s, `wares/${kind}`, WARES[kind]);
  // Whoever has a large sherd gets further, but all of them begin where the teacher began.
  const start = Math.floor(part * Math.max(1, all.length - 5));
  const way = s.rng.fork('figures').weighted([0.45, 0.2, 0.35]);
  p.title = `Exercise: wares with their pictures, ${kind}`;
  p.lesson = true;
  all.slice(start, start + n).forEach((id, i) => p.line(s.eco.amount(id, way === 0 ? i + 1 : way === 1 ? 1 : s.rng.fork('n', id).between(2, 24))));
}

/** What schools make lists of. */
export const FIELDS: readonly Field[] = ['beasts', 'herding', 'plants', 'trades', 'stone', 'body', 'food', 'vessels', 'cloth', 'kin', 'land', 'water', 'sky', 'war', 'farming', 'house', 'craft', 'time', 'writing', 'rule'];

/** Words of one kind. Where words have signs of their own each stands beside the way it is said. */
export function wordList(p: Page, s: Scene, field: Field, part: number, n: number, two: boolean): void {
  const words = inOrder(s, field, byField[field].filter((x) => x.pos === 'n').map((x) => x.id));
  const start = Math.floor(part * Math.max(1, words.length - 7));
  const mine = words.slice(start, start + n);
  p.title = `Word list${two ? ' in two languages' : ''}: ${field}, words ${start + 1} to ${start + mine.length} of ${words.length}`;
  p.lesson = true;
  for (const id of mine) p.line(c(id));
}

/** Gods in the order of their rank, with what they are called. A people's whole heaven on the palm of a hand, or the front rows of it. */
export function godList(p: Page, s: Scene, n: number): void {
  p.title = 'List of the gods';
  p.line(s.f.one<NP>('gods-title', [thepl('god'), of('name', thepl('god'), { num: 'pl' }), the('list', { of: thepl('god') })]));
  for (const g of s.gods.slice(0, n)) p.line(named(g, { appos: titles(g, s.lore.rng.fork('godlist', g.deity.id), 1) }));
}

/** From here to there so many days: what a merchant's son has to know by heart. */
export function roads(p: Page, s: Scene, n: number): void {
  const { ch } = s.lore;
  const here = s.lore.cell(s.town);
  const said = new Set([s.call(townName(s.town))]);
  // Colonists are fond of old names. Of two towns with one name a teacher takes the nearer.
  const fresh = (id: SettlementId): boolean => {
    const name = s.call(townName(id));
    if (said.has(name)) return false;
    said.add(name);
    return true;
  };
  const far = ch
    .partnersOf(s.town, s.year)
    .map((id) => ({ id, km: ch.km(here, s.lore.cell(id)) }))
    .sort((q, r_) => q.km - r_.km || q.id - r_.id)
    .filter(({ id }) => fresh(id))
    .slice(0, n);
  p.title = `List of roads from ${s.call(townName(s.town))}, with days`;
  p.line(s.f.one<NP>('roads-title', [thepl('road'), thepl('road', { of: thepl('merchant') }), the('list', { of: thepl('road') })]));
  for (const x of far) p.line(some(Math.max(1, Math.round(x.km / 26)), 'day'), from(townName(s.town)), to(townName(x.id))).true('quantity', { settlement: x.id });
}

/** So much for one man, so much for two. Whoever finds this can read numbers from then on. */
export function table(p: Page, s: Scene, care: number, most: number): void {
  const { rng, eco } = s;
  const each = rng.pick([3, 4, 6, 7, 8, 9, 12, 15]);
  const thing = rng.fork('thing').pick<ConceptId>([eco.staple, eco.staple, 'flour', 'oil', eco.known('beer', s.year) ? 'beer' : 'milk', 'wool']);
  const unit = thing === 'wool' ? 'pound' : thing === 'oil' || thing === 'beer' || thing === 'milk' ? 'jar' : 'measure';
  p.title = `Exercise in sums: ${each} for each man`;
  const upto = rng.fork('upto').between(6, 11);
  // The slip comes late, when the pupil is tired, and what follows is built on it.
  const slip = rng.fork('slip').chance(0.55 - 0.4 * care) ? rng.fork('where').between(5, upto) : -1;
  const by_ = rng.fork('by').pick([-1, 1, 1, 10]);
  for (let k = 1; k <= Math.min(most, upto); k++) {
    const right = k * each;
    const n = slip > 0 && k >= slip ? right + by_ : right;
    p.line(much(n, unit, thing), for_(some(k, 'man')));
    if (k === slip) p.claim('quantity', 'false', `The pupil has miscounted: ${k} times ${each} is ${right}. Every line after this one has the same mistake in it.`);
    else if (slip < 0 || k < slip) p.true('quantity');
  }
}

// -- One line, again and again ----------------------------------------------------------------------------------------

export const MODELS: readonly (() => Line[])[] = [
  () => [ever('eat', the('scribe'), the('bread', { of: the('palace') }))],
  () => [always(the('king'), 'great'), always(the('god'), 'great')],
  () => [always(the('ox'), 'strong'), always(the('donkey'), 'strong'), always(the('pen'), 'strong')],
  () => [do_('write', 'daily'), dont('speak')],
  () => [ever('bow-down', the('reed')), ever('stand', the('word'))],
  () => [ever('learn', the('pupil'), 'daily'), ever('sleep', the('teacher'), not)],
  () => [did('give', the('god'), thepl('sign'), to(thepl('man')))],
  () => [does('come', the('morning')), does('open', the('school'))],
];

/** What stands under the exercise when nobody was looking. */
const MARGINS: readonly ((friend: NP, teacher: NP, n: number) => Line[])[] = [
  () => [is(I, 'hungry')],
  (_, t) => [does('sleep', t)],
  (f) => [is(f, a('donkey'))],
  () => [is(the('room'), 'hot')],
  () => [does('sit', a('fly'), at(the('tablet')))],
  () => [will('come', the('feast'), 'tomorrow')],
  () => [does('sing', a('bird'), 'outside')],
  (f) => [did('write', f, this_, not), did('write', I, this_)],
  () => [does('to-hurt', my('hand'), I)],
  () => [will('become', I, as(a('scribe', { adj: ['great'] })))],
  () => [does('to-rain', undefined)],
  (_, _t, n) => [does('have', the('wall'), some(n, 'brick'))],
  () => [did('strike', the('teacher'), I, 'today', not)],
];

export function exercise(p: Page, s: Scene, friend: NP, teacher: NP, most: number): void {
  const { rng } = s;
  const known = sayings(s.lore, s.eco, s.comm, s.year);
  const line_ = rng.chance(0.5) ? rng.fork('model').pick(MODELS)() : rng.fork('saying').pick(known.slice(0, 12)).say();
  p.title = 'Exercise: one line, written again and again';
  for (let k = Math.min(most, rng.fork('times').between(3, 5)); k > 0; k--) say(p, line_);
  if (rng.fork('margin').chance(0.7)) say(p, rng.fork('which').pick(MARGINS)(friend, teacher, rng.fork('bricks').between(140, 560)));
  else say(p, s.f.one<() => Line[]>('marked', [() => [is(this_, 'bad'), do_('write', it, 'again')], () => [is(this_, 'good')], () => [do_('erase', it), do_('write', it, 'again')]])());
}

/** So many sayings as the tablet holds, beginning where the last tablet ended. */
export function copied(p: Page, s: Scene, part: number, n: number): void {
  const all = sayings(s.lore, s.eco, s.comm, s.year);
  p.title = 'School tablet: sayings';
  const start = Math.floor(part * all.length);
  for (let k = 0; k < n; k++) say(p, all[(start + k) % all.length]!.say());
}

export function riddles(p: Page, s: Scene, part: number, n: number): void {
  const { lore } = s;
  const clay = lore.medium(s.f.tradition, s.year, lore.rng.fork('riddle-medium')) === 'clay';
  const all = lore.rng.fork('riddles', lore.root(s.comm)).shuffle(RIDDLES.filter((x) => !x.need || clay));
  p.title = 'Riddles, with the answers';
  for (let k = 0; k < n; k++) {
    const x = all[(Math.floor(part * all.length) + k) % all.length]!;
    say(p, s.f.one<() => Line[]>('riddle', [() => [did('see', I, a('thing'))], () => [{ t: 'clause', v: 'be', s: this_, mood: 'q', ask: 'what', tense: 'pres' }], () => [does('know', I, a('thing'))]])());
    say(p, x.say());
    p.line(x.answer);
  }
}

/** Only the first lines of a long text fit on a pupil's tablet. */
export function cut(p: Page, n: number): void {
  p.utterances.length = Math.min(p.utterances.length, n);
  for (let i = p.claims.length - 1; i >= 0; i--) if (p.claims[i]!.utt >= n) p.claims.splice(i, 1);
}
