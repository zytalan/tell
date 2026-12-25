/**
 * Pictures of what is counted. A clerk who notes two cows writes the word, draws a cow and makes two strokes. Cow and strokes
 * are older than any writing of sounds, and they go together: merchants who carry a script to people with other words bring
 * the figures and with them the pictures, and in a syllabary or an alphabet the clerk still draws the cow between the word
 * and its figure. He knows what it shows, so it never wears down to a mere sign.
 */
import { dexp, dlog, hash01, type Rng, type RngKey } from '../kernel/index.ts';
import type { ConceptId } from '../history/types.ts';
import { concept } from '../tongue/concepts/index.ts';
import { aliveIn, kindIn, readingsIn, type Draft, type Maker } from './draft.ts';
import { pictogram } from './pictograms.ts';
import { shown, type How, type Purpose } from './pictures.ts';
import { frequency } from './sounds.ts';
import type { Office, Scribe, Script, ScriptKind, Sign, SignId } from './types.ts';

/**
 * What stands before figures in the accounts of this world, by how often it does (`src/text/accounts.ts`, `economy.ts`). The
 * second entry is the thing that is drawn where the ware itself has no shape: silver is a bar, salt a sack.
 */
const WARES: Readonly<Record<ConceptId, readonly [number, ConceptId?]>> = {
  sheep: [4], goat: [2], ox: [1.6], cow: [1.7], donkey: [1.6], pig: [1.6], ram: [1.1], ewe: [0.9], lamb: [0.8], bull: [0.6], calf: [0.4], kid: [0.3], horse: [0.9], camel: [0.7], mule: [0.2], goose: [0.4], dog: [0.3],
  wheat: [3], barley: [3], millet: [3], rice: [3], grain: [2.5], bread: [4], flour: [0.9], beer: [4], wine: [2.2], oil: [2.6], honey: [1.4], salt: [1.2, 'sack'], fish: [1.1], cheese: [0.6], fig: [0.6], date: [0.6], olive: [0.5], onion: [0.5], pomegranate: [0.2],
  wool: [4], cloth: [3], garment: [1.5], blanket: [0.4, 'cloth'], sandal: [0.4], leather: [0.4], fur: [0.3],
  silver: [3, 'ingot'], copper: [2], bronze: [1.5], iron: [1.2, 'ingot'], gold: [1, 'ingot'], tin: [1], lead: [0.3, 'ingot'], coin: [1.2],
  timber: [1.3], reed: [0.4], papyrus: [0.4], ivory: [0.8, 'horn'], incense: [0.8], spice: [0.7, 'bag'], glass: [0.4, 'bead'], amber: [0.3, 'bead'], brick: [0.4], beam: [0.3],
  cup: [1], bowl: [0.8], cauldron: [1], jug: [0.5], pot: [0.4], table: [0.5], bed: [0.5], seat: [0.5], box: [0.4], lamp: [0.4], mirror: [0.4], comb: [0.3], necklace: [0.4], bracelet: [0.4], quern: [0.4],
  axe: [0.6], sickle: [0.6], plough: [0.4], knife: [0.3], hoe: [0.3], spear: [0.5], sword: [0.4], shield: [0.4], helmet: [0.4], bow: [0.3], arrow: [0.3], armour: [0.3], chariot: [0.7], cart: [0.5], boat: [0.6], ship: [0.4],
  woman: [1.6], man: [1.2], child: [1.2], slave: [1.3], house: [0.6], field: [0.6], acre: [0.8], tree: [0.4],
};
/** What stuffs are dealt out in. */
const MEASURES: Readonly<Record<ConceptId, readonly [number, ConceptId?]>> = { measure: [5], jar: [3.4], pound: [3.4], ounce: [2.8], sack: [1.5], basket: [1.5], bundle: [0.4], ingot: [0.3] };
const COUNTED: Readonly<Record<ConceptId, readonly [number, ConceptId?]>> = { ...WARES, ...MEASURES };
const CORN = new Set<ConceptId>(['wheat', 'barley', 'millet', 'rice', 'grain']);

export const isCounted = (id: ConceptId): boolean => id in COUNTED;
export const isMeasure = (id: ConceptId): boolean => id in MEASURES;

/** The bread corn of a country, from its warmth and its rain. The text stage deals it out by the same rule. */
export const stapleAt = (temp: number, rain: number): ConceptId => (temp > 21 && rain > 1300 ? 'rice' : temp > 20 && rain > 600 ? 'millet' : rain > 550 && temp > 7 ? 'wheat' : 'barley');

/** The name of the drawing by which a ware is known. */
const pictOf = (id: ConceptId): string | undefined => {
  const { pict } = concept(COUNTED[id]?.[1] ?? id);
  return pict && pictogram(pict) ? pict : undefined;
};

export const isGoods = (s: Sign): boolean => s.readings.some((r) => r.reading.t === 'goods');

/** The drawing a sign goes back to, by whatever hands it has come down. */
function drawing(s: Sign, get: (id: SignId) => Sign): ConceptId | undefined {
  let x = s;
  while (x.origin.t === 'borrowed' || x.origin.t === 'modified') x = get(x.origin.of);
  return x.origin.t === 'picture' ? x.origin.concept : undefined;
}

/** The mark by which a sign differs from the bare drawing, by whatever hands it has come down. */
function markOf(s: Sign, get: (id: SignId) => Sign): How | undefined {
  let x = s;
  while (x.origin.t === 'borrowed') x = get(x.origin.of);
  return x.origin.t === 'modified' ? x.origin.how : undefined;
}

/**
 * Whether clerks draw this sign beside figures. In a script of word signs those are the signs for the wares: in running text
 * they wear down like any other, and some come to be written for the sound of their word, but in the storehouse they go on
 * being drawn as what they show.
 */
export function isPictured(s: Sign, get: (id: SignId) => Sign): boolean {
  if (isGoods(s)) return true;
  let main: Sign['readings'][number] | undefined;
  for (const r of s.readings) if (r.reading.t === 'word' && r.from === s.born && r.weight > (main?.weight ?? 0)) main = r;
  return main?.reading.t === 'word' && isCounted(main.reading.concept) && drawing(s, get) !== undefined;
}

/** How many wares get a picture: storehouses need more of them than temples. */
const MANY: Record<Purpose, readonly [number, number]> = { accounts: [34, 45], letters: [30, 42], display: [20, 30], ritual: [20, 30] };

export interface Store {
  draft: Draft;
  m: Maker;
  purpose: Purpose;
  /** What passes through the town, and what bread is made of there. */
  trade: ReadonlySet<ConceptId>;
  staple: ConceptId;
  /** Those from whom the figures come, if the figures do. */
  lender?: Script;
  /** The signs that have been taken over already, by those of the lenders. */
  taken?: ReadonlyMap<SignId, Sign>;
}

/** Where words have signs of their own the picture of a ware is the sign for its word, and may be written in any text. */
const hasWordSigns = (script: Script, year: number): boolean => {
  const kind = kindIn(script, year);
  return kind === 'proto' || kind === 'logosyllabic';
};

/** What these people count, the commonest first. What they have no word for they have not got. */
function wanted({ draft, m, trade, staple }: Store): { id: ConceptId; w: number }[] {
  const rng = draft.rng.fork('goods', 'wanted');
  return Object.entries(COUNTED)
    .filter(([id]) => pictOf(id) && m.speech.word(id) >= 0)
    .map(([id, [w]]) => ({ id, w: w * (trade.has(id) ? 1.8 : 1) * (id === staple ? 2 : CORN.has(id) ? 0.6 : 1) * rng.fork(id).range(0.7, 1.4) }))
    .sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : 1));
}

/** The pictures of wares in use, by the ware: goods signs, or the signs for the words where there are such. */
export function goodsIn(script: Script, year: number): Map<ConceptId, Sign> {
  const what = hasWordSigns(script, year) ? 'word' : 'goods';
  const out = new Map<ConceptId, Sign>();
  for (const s of aliveIn(script, year)) for (const r of readingsIn(s, year)) if (r.reading.t === what && isCounted(r.reading.concept) && !out.has(r.reading.concept)) out.set(r.reading.concept, s);
  return out;
}

/**
 * Gives the wares of `list` their pictures until there are `most`: those of the lenders, and where they had none the thing is
 * drawn afresh. Wares that share a drawing share the sign, or one of them gets a mark: a ewe is a sheep with a stroke.
 */
export function drawGoods(store: Store, list: readonly { id: ConceptId; w: number }[], most: number): void {
  const { draft, m, lender } = store;
  const { year } = m;
  const get = (id: SignId): Sign => draft.get(id);
  const words = hasWordSigns(draft.script, year);
  const have = goodsIn(draft.script, year);
  const signs = new Set(have.values());
  const drawnAs = (s: Sign): string | undefined => {
    const c = drawing(s, get);
    return c && (concept(c).pict ?? c);
  };
  /** The bare drawings by what they show. */
  const byPict = new Map<string, Sign>();
  const bare = (s: Sign, pict: string | undefined): void => {
    if (pict && !byPict.has(pict) && !markOf(s, get)) byPict.set(pict, s);
  };
  for (const s of words ? draft.alive(year) : signs) bare(s, drawnAs(s));
  const lent = new Map<ConceptId, Sign>();
  if (lender)
    for (const s of aliveIn(lender, year)) {
      if (!isPictured(s, get)) continue;
      for (const r of readingsIn(s, year)) if ((r.reading.t === 'goods' || r.reading.t === 'word') && isCounted(r.reading.concept) && !lent.has(r.reading.concept)) lent.set(r.reading.concept, s);
    }
  const heirs = new Map<Sign, Sign>();
  const means = (s: Sign, id: ConceptId, w: number): void => {
    const now = readingsIn(s, year);
    // What a sign has been known for stays its first meaning.
    const weight = now.length > 0 ? 0.4 * now.reduce((n, r) => n + r.weight, 0) : words ? Math.sqrt(frequency(id)) : w;
    draft.read(s, year, { t: words ? 'word' : 'goods', concept: id }, weight, { t: 'picture' });
    have.set(id, s);
    signs.add(s);
  };
  const uses = (s: Sign): ConceptId[] => readingsIn(s, year).flatMap((r) => (r.reading.t === 'goods' || r.reading.t === 'word' ? [r.reading.concept] : []));
  /** A mark that no other ware with the same drawing has: a stroke, a dot or the thing twice, as long as there are such. */
  const markFor = (pict: string, pick: Rng): How | undefined => {
    const used = new Set([...signs].filter((s) => drawnAs(s) === pict).map((s) => markOf(s, get)));
    return [...pick.shuffle<How>(['stroke', 'dot', 'doubled']), 'turned' as const].find((how) => !used.has(how));
  };
  for (const { id, w } of list) {
    if (have.has(id)) continue;
    const pict = pictOf(id)!;
    const old = lent.get(id);
    // A sign that came along for its sound or for another word shows its thing as well.
    const known = old && (heirs.get(old) ?? (words ? store.taken?.get(old.id) : undefined));
    if (known) {
      means(known, id, w);
      continue;
    }
    if (old && signs.size < most) {
      const s = draft.sign(year, { t: 'borrowed', of: old.id });
      heirs.set(old, s);
      bare(s, pict);
      means(s, id, w);
      continue;
    }
    const own = byPict.get(pict);
    if (!own) {
      if (signs.size >= most) continue;
      const s = draft.sign(year, { t: 'picture', concept: shown(pict, COUNTED[id]![1] ?? id) });
      byPict.set(pict, s);
      means(s, id, w);
      continue;
    }
    // Corn is corn. But a jar of oil must not be taken for a jar.
    const pick = draft.rng.fork('goods', 'share', id);
    const clash = uses(own).some((x) => isMeasure(x) !== isMeasure(id)) || uses(own).length >= (words && !CORN.has(id) ? 3 : 5);
    const how = signs.size < most && (clash || (CORN.has(id) ? pick.chance(0.15) : pick.chance(0.35 + 0.15 * w))) ? markFor(pict, pick) : undefined;
    if (how) means(draft.sign(year, { t: 'modified', of: own.id, how }), id, w);
    else if (!clash) means(own, id, w);
  }
}

/**
 * The pictures with which a script begins its accounts. Among word signs there are wares already, but perhaps the wrong ones:
 * whoever wrote for the gods has an arrow and no measure. So there the commonest wares are gone through one by one.
 */
export function firstGoods(store: Store): void {
  const { draft, m, purpose } = store;
  const most = draft.rng.fork('goods', 'size').between(...MANY[purpose]);
  if (hasWordSigns(draft.script, m.year)) drawGoods(store, wanted(store).filter(({ id }, i) => i < most || CORN.has(id)), Infinity);
  else drawGoods(store, wanted(store), most);
}

/** Wares that have come up since: horses, iron, coins. `before` holds what people had words for the last time somebody looked. */
export function newGoods(store: Store, before: ReadonlySet<ConceptId>): void {
  const { draft, m } = store;
  const list = wanted(store).filter(({ id, w }) => !before.has(id) && w > 0.7);
  const signs = new Set(goodsIn(draft.script, m.year).values()).size;
  if (list.length > 0) drawGoods(store, list.slice(0, 4), hasWordSigns(draft.script, m.year) ? Infinity : Math.min(48, signs + 4));
}

/** What people can count because they have a word for it. */
export const wares = (m: Maker): Set<ConceptId> => new Set(Object.keys(COUNTED).filter((id) => m.speech.word(id) >= 0));

// ---------------------------------------------------------------------------------------------------------------
// The habits of offices
// ---------------------------------------------------------------------------------------------------------------

/** What stands before a figure: the word and the picture, the picture alone, or the word alone. */
export type Way = 'both' | 'picture' | 'word';

export interface Counter {
  key: RngKey;
  script: Script;
  kind: ScriptKind;
  year: number;
  /** Since when words are spelled beside pictures in this script. */
  since: number;
  /** Whose clerks they are, and since when these write with this script. */
  state: number;
  begun: number;
  office: Office;
  /** Inhabitants of the town. */
  size: number;
  scribe: Scribe;
}

/**
 * How the entries of an office look. Where the words are spelled out the clerks of a new state begin with word, picture and
 * figure, as they have learnt it; sooner or later an office saves itself one of the two and stays with that, big ones first,
 * and the older a tradition is, the more of its schools teach the short way at once. Which one goes is a matter of the
 * tradition and of the room. Where words have signs of their own the picture is the word, and some take to spelling it out
 * beside it as more people come to read who have not learnt all the signs.
 */
export function entryOf({ key, script, kind, year, since, state, begun, office, size, scribe }: Counter): Way {
  const h = (...what: (string | number)[]): number => hash01(key, 'entry', script.id, ...what);
  const room = h('room', office.town, office.place, state);
  const careful = scribe.care > 0.7 && hash01(key, 'careful', scribe.hand) < 0.6;
  if (kind === 'logosyllabic') {
    const spelled = 0.32 + 0.3 * Math.min(1, Math.max(0, year - since) / 450) + (size < 1500 ? 0.12 : 0);
    return careful || room < spelled ? 'both' : h('leaves', office.town, office.place, state) < 0.88 ? 'picture' : 'word';
  }
  const patience = (400 + 700 * h('patience')) * (size < 1500 ? 1.7 : size < 4000 ? 1.2 : 0.8);
  const short = h('short', office.town, office.place, state) < 0.45 * (1 - dexp(-(begun - since) / 900));
  if (careful || (!short && year < begun + 150 - patience * dlog(1 - room))) return 'both';
  return h('leaves', office.town, office.place, state) < 0.3 + 0.5 * h('lean') ? 'picture' : 'word';
}

/** Measures are the first words to go: a tradition that has a sign for the jar rarely spells it. */
export const measuresBySign = (key: RngKey, script: Script): boolean => hash01(key, 'measures', script.id) < 0.65;

/** What stands at the foot of an account: the word for the sum, the sign for it, or both. */
export function totalOf(key: RngKey, script: Script, office: Office): Way {
  const x = 0.7 * hash01(key, 'total', script.id) + 0.3 * hash01(key, 'total', script.id, office.town);
  return x < 0.35 ? 'picture' : x < 0.65 ? 'both' : 'word';
}
