/**
 * Which sound law comes next.
 *
 * Sound change is regular but not arbitrary. What is likely depends on the sounds a language has and where they stand
 * (the schemata of the catalogue answer that), on where it has been going lately, and on whether people could still
 * understand each other afterwards. So a few candidates are tried out on the whole vocabulary, and the one is taken that
 * weighs least on it (health.ts). Languages have habits of their own as well: each founder gets a taste for some changes
 * and a distaste for others and hands both on to its daughters.
 */
import { Rng, clamp, dexp, ramp } from '../../kernel/index.ts';
import type { Form, SoundLaw, StressRule } from '../types.ts';
import { Health, type Ease } from './health.ts';
import { LAWS, schemaOf } from './laws.ts';
import { Profile } from './profile.ts';
import { applyLaw, compile, idle, pack, packedSpace, run, type Packed } from './sca.ts';
import { CURRENTS, FAMILIES, lawOf, type Current, type Family, type Pair, type Schema } from './schema.ts';
import { describeStress, stressIndex } from './syllable.ts';

/** A law that the language has undergone, as far as it matters for what comes next. */
export interface PastLaw {
  schema: string;
  family: Family;
  year: number;
  /** Sounds that became others, and in which surroundings. */
  pairs: readonly Pair[];
  at: string;
}

/**
 * The sound side of a language at one moment. Plain data; `advance` makes a new one and leaves the old alone, so mother
 * and daughters can share what they have in common.
 */
export interface PhonState {
  /** Every word of the language as it is now. The caller keeps the same order in its own lists. */
  readonly forms: readonly Form[];
  readonly stress: StressRule;
  /** Distinct sounds, by id. */
  readonly inventory: readonly number[];
  readonly year: number;
  /** Its laws, newest first. */
  readonly past: readonly PastLaw[];
  /** How strongly the language is moving in each of the directions of drift, from -2 to 2. */
  readonly drift: Readonly<Record<Current, number>>;
  /** Taste for each schema of the catalogue, 1 for average. */
  readonly taste: Readonly<Record<string, number>>;
  readonly ease: Ease;
}

export interface LawOptions {
  /** Year in which the law would take place; without it, the year of the state. */
  year?: number;
  /** Sounds of the neighbours: changes that make a language sound more like them are preferred. */
  neighbours?: readonly (readonly number[])[];
  /** Schemata not to propose. */
  avoid?: readonly string[];
}

// ---------------------------------------------------------------------------------------------------------------
// The state
// ---------------------------------------------------------------------------------------------------------------

/** Years after which drift has lost half its force. */
const HALF_LIFE = 650;
/** How much one law adds to the drift. */
const PUSH = 0.55;

const profile = new Profile();
const before = new Health();
const after = new Health();
let packed: Packed = packedSpace(1 << 15);
const spareA: Packed = packedSpace(1 << 15);
const spareB: Packed = packedSpace(1 << 15);

export function startState(rng: Rng, forms: readonly Form[], stress: StressRule, year = 0): PhonState {
  packed = pack(forms, packed);
  const h = before.read(packed);
  const taste: Record<string, number> = {};
  const byFamily = new Map(FAMILIES.map((f) => [f, rng.fork('family', f).gauss(0, 0.45)]));
  for (const s of LAWS) taste[s.id] = dexp(byFamily.get(s.family)! + rng.fork('taste', s.id).gauss(0, 0.8));
  const drift = Object.fromEntries(CURRENTS.map((c) => [c, clamp(rng.fork('drift', c).gauss(0, 0.5), -1, 1)])) as Record<Current, number>;
  return {
    forms,
    stress,
    inventory: inventory(h),
    year,
    past: [],
    drift,
    taste,
    ease: { awkward: Math.max(0.05, 1.3 * h.awkward), length: h.length, size: clamp(0.4 * h.size + 0.6 * 25 * dexp(rng.fork('size').gauss(0, 0.45)), 15, 46) },
  };
}

function inventory(h: Health): number[] {
  const out: number[] = [];
  for (let id = 1; id < 256; id++) if (h.count[id]! > 0) out.push(id);
  return out;
}

/** The state of a daughter that starts out on her own way: the same language, with slightly other tastes. */
export function branch(rng: Rng, state: PhonState): PhonState {
  const taste: Record<string, number> = {};
  for (const s of LAWS) taste[s.id] = (state.taste[s.id] ?? 1) * dexp(rng.fork('taste', s.id).gauss(0, 0.45));
  return { ...state, taste };
}

/** The state after the vocabulary has changed by other causes than sound laws: new words, lost words, new endings. */
export function withForms(state: PhonState, forms: readonly Form[]): PhonState {
  return { ...state, forms, inventory: inventory(after.read((packed = pack(forms, packed)))) };
}

/** The state after a law. */
export function advance(state: PhonState, law: SoundLaw, year: number): PhonState {
  const forms = applyLaw(law, state.forms);
  const schema = schemaOf(law.schema);
  const drift = driftAt(state, year);
  if (schema) for (const c of CURRENTS) if (schema.drift[c]) drift[c] = clamp(drift[c] + PUSH * schema.drift[c]!, -2, 2);
  const h = after.read((packed = pack(forms, packed)));
  return {
    ...state,
    forms,
    stress: movesNoVowel(law) ? state.stress : stressNow(forms, state.stress),
    inventory: inventory(h),
    year,
    past: [pastOf(law, year), ...state.past],
    drift,
    ease: { ...state.ease, length: state.ease.length + 0.1 * (h.length - state.ease.length) },
  };
}

/** Whether a law only makes consonants of consonants. Then the syllables stay as they are, and the accent with them. */
function movesNoVowel(law: SoundLaw): boolean {
  return law.rules.every((text) => {
    const { pairs } = compile(text);
    return pairs.length > 0 && pairs.every(([a, b]) => a > 0 && a < 0x80 && b > 0 && b < 0x80);
  });
}

function stressNow(forms: readonly Form[], old: StressRule): StressRule {
  if (old.t !== 'none') return describeStress(forms, old);
  const arisen = forms.some((f) => stressIndex(f) >= 0);
  return arisen ? describeStress(forms, { t: 'free' }) : old;
}

/** Drift dies down with time. */
function driftAt(state: PhonState, year: number): Record<Current, number> {
  const fade = dexp((-0.693 * Math.max(0, year - state.year)) / HALF_LIFE);
  return Object.fromEntries(CURRENTS.map((c) => [c, state.drift[c] * fade])) as Record<Current, number>;
}

function pastOf(law: SoundLaw, year: number): PastLaw {
  const pairs: Pair[] = [];
  let at = '';
  for (const text of law.rules) {
    for (const [a, b] of compile(text).pairs) pairs.push([a, b]);
    if (at === '') at = text.includes(' / ') ? text.slice(text.indexOf(' / ') + 3) : '';
  }
  return { schema: law.schema, family: schemaOf(law.schema)?.family ?? 'consonant shift', year, pairs, at };
}

// ---------------------------------------------------------------------------------------------------------------
// Trying a law out
// ---------------------------------------------------------------------------------------------------------------

/** What a law would do to a language. */
export interface Verdict {
  /** Whether speakers could live with it. */
  fit: boolean;
  /** Share of the words that change. */
  touched: number;
  /** Share of the words that would have the form of another. */
  homophones: number;
  /** How much harder (+) or easier (-) the language becomes; about 1 is felt. */
  strain: number;
}

/** What a law would do, for laws that come from elsewhere: a neighbour's law may be taken over if it is fit. */
export function judge(state: PhonState, law: SoundLaw): Verdict {
  packed = pack(state.forms, packed);
  before.read(packed);
  return weigh(state, law, schemaOf(law.schema)?.most ?? 0.6, before.strain(state.ease));
}

const SMALLEST = 11;
const LARGEST = 55;

/** Expects the words in `packed` and their health in `before`; leaves the health afterwards in `after`. */
function weigh(state: PhonState, law: SoundLaw, most: number, strain: number): Verdict {
  const words = before.words;
  const changed = tryOut(law);
  const touched = countChanged(packed, changed) / Math.max(1, words);
  const no: Verdict = { fit: false, touched, homophones: 1, strain: 9 };
  if (touched < 0.02 || touched > most) return no;
  after.read(changed);
  const homophones = after.homophones;
  const fit =
    after.words === words &&
    after.mute <= before.mute &&
    after.single <= Math.max(before.single, 0.015) &&
    homophones <= Math.max(before.homophones, 0.055) &&
    homophones - before.homophones <= 0.02 &&
    (after.size >= SMALLEST || after.size >= before.size) &&
    (after.size <= LARGEST || after.size <= before.size);
  return { fit, touched, homophones, strain: after.strain(state.ease) - strain };
}

/** The words in `packed` after a law. They themselves stay as they are, for the next candidate. */
function tryOut(law: SoundLaw): Packed {
  let from = packed;
  let to = spareA;
  for (const text of law.rules) {
    const rule = compile(text);
    if (idle(rule, from)) continue;
    run(rule, from, to);
    const next = from === packed ? spareB : from;
    from = to;
    to = next;
  }
  return from;
}

/** Words that differ between two packings of the same vocabulary. */
function countChanged(a: Packed, b: Packed): number {
  const x = a.codes;
  const y = b.codes;
  let i = 1;
  let j = 1;
  let n = 0;
  while (i < a.length && j < b.length) {
    let same = true;
    while (x[i] !== 0 && x[i] === y[j]) {
      i++;
      j++;
    }
    if (x[i] !== y[j]) same = false;
    while (x[i] !== 0) i++;
    while (y[j] !== 0) j++;
    if (!same) n++;
    i++;
    j++;
  }
  return n;
}

// ---------------------------------------------------------------------------------------------------------------
// Choosing
// ---------------------------------------------------------------------------------------------------------------

/** Years a kind of change rests before it is likely again. */
const REST = 1300;

/** The directions of drift that each schema of the catalogue goes along with or against, by their numbers in `CURRENTS`. */
const WAYS: readonly (readonly { current: number; way: 1 | -1 }[])[] = LAWS.map((s) => CURRENTS.flatMap((c, current) => (s.drift[c] === undefined ? [] : [{ current, way: s.drift[c] }])));
const FAMILY_OF: readonly number[] = LAWS.map((s) => FAMILIES.indexOf(s.family));

/**
 * Weight of a schema for this language now, apart from what the change would do to the words. `kin` are the laws of the
 * same family that the language has been through, `drift` how it moves in each of the directions.
 */
function appeal(k: number, state: PhonState, kin: readonly PastLaw[], drift: readonly number[], year: number): number {
  const s = LAWS[k]!;
  let w = s.weight(profile);
  if (!(w > 0)) return 0;
  w *= state.taste[s.id] ?? 1;
  let going = 0;
  const ways = WAYS[k]!;
  for (let i = 0; i < ways.length; i++) {
    const along = ways[i]!.way * drift[ways[i]!.current]!;
    going += along >= 0 ? 0.55 * along : 3 * along;
  }
  if (ways.length > 0) w *= dexp(going / Math.max(1, 0.7 * ways.length));
  const rest = s.rest ?? REST;
  for (let i = 0; i < kin.length; i++) {
    const p = kin[i]!;
    // Each time makes the next one a little less likely, even after a long rest.
    if (p.schema === s.id) w *= 0.65 * ramp(year - p.year, 0.2 * rest, rest);
    else w *= ramp(year - p.year, -150, s.family === 'accent' ? rest : 250);
  }
  // Whatever shortens words becomes unlikely where they are short, whatever lengthens them where they are long.
  const long = profile.length;
  if (s.drift.length === -1 && (s.family === 'vowel loss' || s.family === 'tone')) w *= ramp(long, 3.3, 4.9);
  if (s.family === 'final consonants') w *= ramp(long, 3, 4.4);
  if (s.family === 'epenthesis') w *= ramp(long, 6.4, 5);
  return w;
}

/** Whether a law takes back what another one has done shortly before. */
function undoes(law: PastLaw, state: PhonState, year: number): boolean {
  const { past } = state;
  for (let k = 0; k < past.length; k++) {
    const p = past[k]!;
    const ago = year - p.year;
    if (ago > 1500) break;
    for (let i = 0; i < law.pairs.length; i++) {
      const a = law.pairs[i]![0];
      const b = law.pairs[i]![1];
      for (let j = 0; j < p.pairs.length; j++) {
        if (a !== p.pairs[j]![1] || b !== p.pairs[j]![0]) continue;
        // What a change has just made does not turn back at once, and in the same surroundings not for a long time. The same
        // holds for consonants that come and go, such as glides between vowels: they would swing back and forth for ever.
        const comesAndGoes = (a === 0 || b === 0) && a + b < 0x80;
        if (law.at === p.at || comesAndGoes || ago < (law.at === '' || p.at === '' ? 800 : 250)) return true;
      }
    }
  }
  return false;
}

/** How much better a language fits in among its neighbours after the change last tried out. */
function company(neighbours: readonly (readonly number[])[]): number {
  if (neighbours.length === 0) return 0;
  let s = 0;
  for (let id = 1; id < 256; id++) {
    const had = before.count[id]! > 0;
    const has = after.count[id]! > 0;
    if (had === has) continue;
    let common = 0;
    for (const n of neighbours) if (n.includes(id)) common++;
    const share = common / neighbours.length;
    s += has ? share - 0.15 : 0.15 - share;
  }
  return clamp(s, -1.5, 1.5);
}

const CANDIDATES = 4;
const TRIES = 14;

/**
 * A sound law for this language, or null when nothing suits it at the moment. Meant to be asked every 50 to 100 years.
 */
export function proposeLaw(rng: Rng, state: PhonState, options: LawOptions = {}): SoundLaw | null {
  const year = options.year ?? state.year;
  packed = pack(state.forms, packed);
  profile.read(packed, state.stress);
  before.read(packed);
  const strain = before.strain(state.ease);
  const now = driftAt(state, year);
  const drift = CURRENTS.map((c) => now[c]);
  const kin = FAMILIES.map((): PastLaw[] => []);
  for (const p of state.past) kin[FAMILIES.indexOf(p.family)]!.push(p);
  const avoid = new Set(options.avoid);
  const weights = LAWS.map((s, k) => (avoid.has(s.id) ? 0 : appeal(k, state, kin[FAMILY_OF[k]!]!, drift, year)));
  const found: { law: SoundLaw; score: number }[] = [];
  for (let k = 0; k < TRIES && found.length < CANDIDATES; k++) {
    const i = rng.weighted(weights);
    if (i < 0) break;
    const schema = LAWS[i]!;
    weights[i] = 0;
    for (const draft of schema.instances(rng, profile)) {
      const law = lawOf(schema, draft);
      const past = pastOf(law, year);
      if (undoes(past, state, year)) continue;
      const v = weigh(state, law, schema.most ?? 0.6, strain);
      if (!v.fit || v.strain > WORST) continue;
      const near = options.neighbours ? company(options.neighbours) : 0;
      found.push({ law, score: dexp(near - FEELING * v.strain - UPHEAVAL * v.touched) * freshness(past, state, year) });
      break;
    }
  }
  return rng.pickWeighted(found, (x) => x.score)?.law ?? null;
}

/** A sound that has just moved as a whole does not at once move on as a whole. */
function freshness(law: PastLaw, state: PhonState, year: number): number {
  if (law.at !== '') return 1;
  let f = 1;
  for (const p of state.past) {
    const ago = year - p.year;
    if (ago > 1000) break;
    if (p.at === '' && p.pairs.some(([, y]) => y !== 0 && law.pairs.some(([a]) => a === y))) f = Math.min(f, ramp(ago, -200, 1000));
  }
  return f;
}

/** How much speakers mind strain, how much they mind that many words change, and what they will not put up with at all. */
const FEELING = 0.9;
const UPHEAVAL = 2.5;
const WORST = 3;
