/**
 * What an entry in the catalogue of sound laws (laws.ts) is made of.
 *
 * A schema is a kind of change ("voicing between vowels"). It looks at a language, says how likely the change is there, and
 * proposes concrete laws in rule notation: which sounds, in which surroundings. Whether a law is then adopted is decided
 * in choose.ts, by what it would do to the words.
 *
 * Most changes replace a row of sounds in some surroundings and are described by `row`: what becomes what, where, and how
 * often the one or the other choice is made. The rest build their rules by hand.
 *
 * `seen` names languages of Earth in which the change is attested. It is there for readers of the catalogue, and to keep it
 * honest: a schema without an example does not belong there.
 */
import { ramp, type Rng } from '../../kernel/index.ts';
import type { SoundLaw } from '../types.ts';
import { seg, segIfAny } from './features.ts';
import { enumerate, ipaOf, listSounds } from './ipa.ts';
import { BACK, CONSONANTS, FRONT, HIGH_FRONT, LIQUIDS, NASALS, ROUND, type Profile } from './profile.ts';
import { LONG_BIT, NASAL_BIT } from './segments.ts';

export const FAMILIES = [
  'lenition',
  'fortition',
  'palatalisation',
  'velars',
  'consonant shift',
  'assimilation',
  'dissimilation',
  'final consonants',
  'clusters',
  'epenthesis',
  'vowel loss',
  'length',
  'nasality',
  'diphthongs',
  'vowel shift',
  'umlaut',
  'liquids',
  'throat',
  'tone',
  'accent',
] as const;
export type Family = (typeof FAMILIES)[number];

/**
 * Directions in which a language can be moving. A language keeps moving the same way for a while (drift) and hardly ever
 * turns round at once, so each schema says which way it goes.
 */
export const CURRENTS = [
  /** Consonants get stronger (+) or weaker (-). */
  'strength',
  /** Consonants get voiced (+) or voiceless (-). */
  'voice',
  /** Syllables get closed and clustered (+) or open and simple (-). */
  'closure',
  /** Vowels get long (+) or short (-). */
  'length',
  /** Consonants get long (+) or short (-). */
  'twins',
  /** Vowels go up (+) or down (-). */
  'height',
  /** Vowels go to the front (+) or to the back (-). */
  'front',
  /** Consonants get hushing and palatal (+) or lose that (-). */
  'palate',
  /** Vowels get nasal (+) or lose that (-). */
  'nose',
  /** Vowels break into diphthongs (+) or diphthongs melt into vowels (-). */
  'glide',
  /** Throat sounds arise (+) or go (-). */
  'throat',
  /** Tones arise (+) or go (-). */
  'tone',
  /** The accent moves towards the beginning (+) or the end (-). */
  'accent',
] as const;
export type Current = (typeof CURRENTS)[number];
export type Drift = Partial<Record<Current, 1 | -1>>;

/** A law not yet adopted. */
export interface Draft {
  rules: string[];
  gloss: string;
  /** When the concrete law deserves a more exact name than its schema. */
  name?: string;
}

export interface Schema {
  id: string;
  name: string;
  family: Family;
  seen: string;
  drift: Drift;
  /** Largest share of the words that such a law may change; 0.6 unless said otherwise. */
  most?: number;
  /** Years until such a change is likely again; about 1300 unless said otherwise. */
  rest?: number;
  /** How likely the change is in this language, 0 when it has nothing to act on. About 1 for an ordinary change. */
  weight(p: Profile): number;
  /** Concrete laws for this language, the one to try first in front. */
  instances(rng: Rng, p: Profile): Draft[];
}

export function lawOf(schema: Schema, draft: Draft): SoundLaw {
  return { schema: schema.id, name: draft.name ?? schema.name, rules: draft.rules, gloss: draft.gloss };
}

// ---------------------------------------------------------------------------------------------------------------
// Sounds that become others
// ---------------------------------------------------------------------------------------------------------------

/** One sound and what becomes of it; 0 is nothing. */
export type Pair = readonly [from: number, to: number];

/** "p b t 0": p becomes b, t is lost. */
export function pairs(text: string): Pair[] {
  const ids = text.split(/\s+/).filter(Boolean).map((x) => (x === '0' ? 0 : seg(x)));
  const out: Pair[] = [];
  for (let i = 0; i + 1 < ids.length; i += 2) out.push([ids[i]!, ids[i + 1]!]);
  return out;
}

/** Let the long (and nasal) partners of vowels go the same way, where the language has them. */
export function withPartners(p: Profile, list: readonly Pair[], bits: readonly number[] = [LONG_BIT]): Pair[] {
  const out: Pair[] = [];
  for (const [a, b] of list) {
    if (p.has(a)) out.push([a, b]);
    if (a < 0x80 || b < 0x80) continue;
    for (const bit of bits) if ((a & bit) === 0 && p.has(a | bit)) out.push([a | bit, b | bit]);
  }
  return out;
}
export const LONG_AND_NASAL = [LONG_BIT, NASAL_BIT, LONG_BIT | NASAL_BIT];

/** Surroundings: how they are written, how they are said, and how many tokens of a sound stand there. */
export interface Where {
  /** What comes after the slash, '' for everywhere. */
  at: string;
  /** What comes after the exclamation mark. */
  not?: string;
  says: string;
  /** The changed vowel itself must have (+) or lack (-) the accent. */
  accent?: '+' | '-';
  count(p: Profile, id: number): number;
  /** False where the language lacks what the surroundings speak of. */
  known?(p: Profile): boolean;
}

export const EVERYWHERE: Where = { at: '', says: 'everywhere', count: (p, c) => p.count[c]! };
export const BETWEEN: Where = { at: 'V_V', says: 'between vowels', count: (p, c) => p.between[c]! };
export const AFTER_VOWEL: Where = { at: 'V_', says: 'after vowels', count: (p, c) => p.between[c]! + p.closing[c]! };
export const AMONG_VOICED: Where = {
  at: '[+sonorant]_[+sonorant]',
  says: 'between vowels, nasals and liquids',
  count: (p, c) => p.between[c]! + 0.5 * p.afterC[c]!,
};
export const INITIAL: Where = { at: '#_V', says: 'at the beginning of a word', count: (p, c) => p.first[c]! };
export const NOT_INITIAL: Where = { at: '', not: '#_', says: 'except at the beginning of a word', count: (p, c) => p.count[c]! - p.first[c]! };
export const FINAL: Where = { at: '_#', says: 'at the end of a word', count: (p, c) => p.last[c]! };
/** The closing consonant of a syllable, also at the end of a word. */
export const CODA: Where = { at: 'V_.', says: 'at the end of a syllable', count: (p, c) => p.closing[c]! };
export const BEFORE_VOWEL: Where = { at: '_V', says: 'before vowels', count: (p, c) => p.first[c]! + p.between[c]! + p.afterC[c]! };
export const BEFORE_CONSONANT: Where = { at: '_C', says: 'before a consonant', count: (p, c) => p.beforeC[c]! };
export const AFTER_CONSONANT: Where = { at: 'C_', says: 'after a consonant', count: (p, c) => p.afterC[c]! };
export const AFTER_NASAL: Where = { at: 'N_', says: 'after nasals', count: (p, c) => p.followed(NASALS, [c]) };
export const AFTER_LIQUID: Where = { at: 'L_', says: 'after liquids', count: (p, c) => p.followed(LIQUIDS, [c]) };
export const BEFORE_FRONT: Where = { at: '_[+front]', says: 'before front vowels', count: (p, c) => p.followed([c], FRONT) };
export const BEFORE_FRONT_BUT_S: Where = { ...BEFORE_FRONT, not: 's_', says: 'before front vowels, but not after s,' };
export const BEFORE_I: Where = { at: '_[+front +high]', says: 'before i and its like', count: (p, c) => p.followed([c], HIGH_FRONT) };
export const AFTER_I: Where = { at: '[+front +high]_', says: 'after i and its like', count: (p, c) => p.followed(HIGH_FRONT, [c]) };
export const BEFORE_BACK: Where = { at: '_[+back]', says: 'before back vowels', count: (p, c) => p.followed([c], BACK) };
export const BEFORE_ROUND: Where = { at: '_[+round]', says: 'before rounded vowels', count: (p, c) => p.followed([c], ROUND) };
export const AFTER_ROUND: Where = { at: '[+round]_', says: 'after rounded vowels', count: (p, c) => p.followed(ROUND, [c]) };
export const BESIDE_ROUND: Where = {
  at: '_[+round], [+round]_',
  says: 'beside rounded vowels',
  count: (p, c) => p.followed([c], ROUND) + p.followed(ROUND, [c]),
};
/** Verner's place: after a vowel without the accent. */
export const AFTER_WEAK: Where = {
  at: 'V[-stress]_V',
  says: 'between vowels if the first is unstressed',
  count: (p, c) => 0.5 * p.between[c]!,
  known: (p) => p.accent && p.stress.t !== 'initial',
};
export const AFTER_STRESSED: Where = {
  at: 'V[+stress]_V',
  says: 'after a stressed vowel and before another vowel',
  count: (p, c) => 0.5 * p.between[c]!,
  known: (p) => p.accent && p.stress.t !== 'final',
};
export const BEFORE_STRESSED: Where = {
  at: '_V[+stress]',
  says: 'before a stressed vowel',
  count: (p, c) => 0.5 * BEFORE_VOWEL.count(p, c),
  known: (p) => p.accent,
};

/** Surroundings that consist of a list of neighbours. */
export function beside(at: string, says: string, before: readonly number[], after: readonly number[], not?: string): Where {
  return { at, says, ...(not ? { not } : {}), count: (p, c) => (before.length > 0 ? p.followed(before, [c]) : 0) + (after.length > 0 ? p.followed([c], after) : 0) };
}

// Surroundings of vowels.
export const STRESSED: Where = { at: '', says: 'under stress', accent: '+', count: (p, v) => p.stressed[v]!, known: (p) => p.accent };
export const STRESSED_OPEN: Where = {
  at: '_.',
  says: 'in stressed open syllables',
  accent: '+',
  count: (p, v) => Math.min(p.stressed[v]!, p.open[v]! + p.last[v]!),
  known: (p) => p.accent,
};
export const UNSTRESSED: Where = { at: '', says: 'without stress', accent: '-', count: (p, v) => p.weak[v]!, known: (p) => p.accent };
export const LAST_OPEN: Where = { at: '_#', says: 'at the end of a word', count: (p, v) => p.last[v]! };
export const WEAK_END: Where = {
  at: '_#',
  says: 'at the end of a word, if unstressed,',
  accent: '-',
  count: (p, v) => p.weakLast[v]!,
  known: (p) => p.accent,
};
export const WEAK_END_CLOSED: Where = {
  at: '_C0#',
  says: 'in the last syllable, if unstressed,',
  accent: '-',
  count: (p, v) => p.weakLast[v]! + 0.5 * p.weak[v]!,
  known: (p) => p.accent && p.stress.t !== 'final',
};
export const OPEN: Where = { at: '_.', says: 'in open syllables', count: (p, v) => p.open[v]! + p.last[v]! + p.hiatus[v]! };
export const CLOSED: Where = {
  at: '_C.',
  says: 'in closed syllables',
  count: (p, v) => p.followed([v], CONSONANTS) - p.open[v]!,
};
export const BEFORE_NASAL: Where = { at: '_N', says: 'before nasals', count: (p, v) => p.followed([v], NASALS) };
export const BEFORE_NASAL_CODA: Where = { at: '_N{C #}', says: 'before a nasal that closes the syllable', count: (p, v) => 0.5 * p.followed([v], NASALS) };

// ---------------------------------------------------------------------------------------------------------------
// Rules and sentences
// ---------------------------------------------------------------------------------------------------------------

const sound = (id: number): string => (id === 0 ? '0' : ipaOf(id));

/** The rule that sends each sound to its partner; '' when there are none. */
export function rule(list: readonly Pair[], where: Where = EVERYWHERE, extraNot?: string): string {
  if (list.length === 0) return '';
  const to = list.map((x) => x[1]);
  const single = to.every((t) => t === to[0]);
  const from = list.map((x) => sound(x[0]));
  const after = single ? sound(to[0]!) : to.map(sound).join(' ');
  let s: string;
  if (where.accent === '-') s = `{${from.join(' ')}}[-stress] > ${single ? after : `{${after}}`}`;
  else s = `${from.map((x) => (where.accent === '+' ? `ˈ${x}` : x)).join(' ')} > ${after}`;
  if (where.at) s += ` / ${where.at}`;
  const not = [where.not, extraNot].filter(Boolean).join(', ');
  return not ? `${s} ! ${not}` : s;
}

/**
 * The rule without the sounds that the language does not have: "before ʃ, ʒ or j" is "before j" where there is no ʃ. ''
 * when nothing is left of the surroundings.
 */
function fitted(text: string, p: Profile): string {
  const not = text.indexOf(' ! ');
  const slash = text.indexOf(' / ');
  const head = text.slice(0, slash >= 0 ? slash : not >= 0 ? not : text.length);
  const where = slash >= 0 ? places(text.slice(slash + 3, not >= 0 ? not : text.length), p) : [];
  if (slash >= 0 && where.length === 0) return '';
  const except = not >= 0 ? places(text.slice(not + 3), p) : [];
  return `${head}${slash >= 0 ? ` / ${where.join(', ')}` : ''}${except.length > 0 ? ` ! ${except.join(', ')}` : ''}`;
}

function places(text: string, p: Profile): string[] {
  const out: string[] = [];
  for (const place of text.split(', ')) {
    let possible = true;
    const own = place.replace(/\{([^{}]*)\}/g, (_, list: string) => {
      const kept = list.split(' ').filter((x) => {
        const id = segIfAny(x);
        return id === undefined || p.has(id);
      });
      if (kept.length === 0) possible = false;
      return kept.length === 1 ? kept[0]! : `{${kept.join(' ')}}`;
    });
    if (possible) out.push(own);
  }
  return out;
}

/** Vowels without their long and nasal partners, when these do the same. */
function spoken(list: readonly Pair[]): readonly Pair[] {
  return list.filter(([a, b]) => a < 0x80 || !list.some(([x, y]) => x !== a && (x & a) === x && (x & ~3) === (a & ~3) && (y & ~3) === (b & ~3)));
}

export function upper(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Between vowels p, t and k become b, d and g." */
export function sentence(list: readonly Pair[], where: Where = EVERYWHERE): string {
  const short = spoken(list);
  const changed = short.filter((x) => x[1] !== 0);
  const lost = short.flatMap((x) => (x[1] === 0 ? [x[0]] : []));
  const says: string[] = [];
  if (changed.length > 0) says.push(`${listSounds(changed.map((x) => x[0]))} ${changed.length === 1 ? 'becomes' : 'become'} ${listSounds([...new Set(changed.map((x) => x[1]))])}`);
  if (lost.length > 0) says.push(`${listSounds(lost)} ${lost.length === 1 ? 'is' : 'are'} lost`);
  return `${upper(where.says)} ${says.join(', and ')}.`;
}

export function shift(list: readonly Pair[], where: Where = EVERYWHERE): Draft {
  return { rules: [rule(list, where)], gloss: sentence(list, where) };
}

/** The same for sequences of sounds, given as they are written: mb becomes m, iː becomes ej. */
export function exchange(list: readonly (readonly [from: string, to: string])[], where: Where = EVERYWHERE): Draft {
  if (list.length === 0) return { rules: [], gloss: '' };
  const mark = where.accent === '+' ? 'ˈ' : '';
  const to = [...new Set(list.map((x) => x[1]))];
  return {
    rules: [`${list.map((x) => mark + x[0]).join(' ')} > ${list.map((x) => x[1]).join(' ')}${where.at ? ` / ${where.at}` : ''}${where.not ? ` ! ${where.not}` : ''}`],
    gloss: `${upper(`${where === EVERYWHERE ? '' : `${where.says} `}${enumerate(list.map((x) => x[0]))}`)} ${list.length === 1 ? 'becomes' : 'become'} ${enumerate(to.map(aloud))}.`,
  };
}
const aloud = (x: string): string => (/^[^aeiouyøœɛɔəæɑɒɪʊʏɨɯɤ]ː$/.test(x) ? `long ${x[0]}` : x);

// ---------------------------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------------------------

type Weight = number | ((p: Profile) => number);
const weightOf = (w: Weight, p: Profile): number => (typeof w === 'number' ? w : w(p));

/** 0 when hardly a word would change, 1 when enough words do for people to notice. */
export function reach(p: Profile, sites: number): number {
  return p.words === 0 ? 0 : ramp(sites / p.words, 0.012, 0.09);
}

export interface Row {
  id: string;
  name: string;
  family: Family;
  /** How common the change is among languages that could undergo it; 1 for an ordinary one. */
  share: number;
  seen: string;
  drift?: Drift;
  /** What becomes what, with the chance of each version. */
  maps: readonly (readonly [map: string, weight: Weight])[];
  where: readonly (readonly [where: Where, weight: Weight])[];
  /** Subsets of the row that may change alone, as lists of sounds; '' for the whole row. Without it always the whole. */
  parts?: readonly (readonly [sounds: string, weight: number])[];
  most?: number;
  rest?: number;
  /** A further factor, 0 to rule the change out. */
  when?(p: Profile): number;
  /** For vowels: their long partners go along (the default), their nasal ones too, or neither. */
  partners?: 'long' | 'all' | 'none';
  /** More rules to follow the first. */
  then?(changed: Pair[], where: Where, p: Profile): string[];
}

export function row(r: Row): Schema {
  const maps = r.maps.map(([text, w]) => ({ list: pairs(text), w }));
  const parts = (r.parts ?? [['', 1]]).map(([text, w]) => ({ only: text === '' ? null : new Set(text.split(/\s+/).map(seg)), w }));
  const bits = r.partners === 'all' ? LONG_AND_NASAL : r.partners === 'none' ? [] : [LONG_BIT];
  const sources = [...new Set(maps.flatMap((m) => m.list.map((x) => x[0])))];
  /** How many tokens of these sounds, and of the long partners that go along, stand in some surroundings. */
  const sites = (p: Profile, ids: readonly number[], where: Where): number => {
    let n = 0;
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k]!;
      if (p.count[id]! > 0) n += where.count(p, id);
      if (id >= 0x80 && bits.length > 0 && (id & LONG_BIT) === 0 && p.count[id | LONG_BIT]! > 0) n += where.count(p, id | LONG_BIT);
    }
    return n;
  };
  const known = (p: Profile): boolean => {
    for (let k = 0; k < sources.length; k++) {
      const id = sources[k]!;
      if (p.has(id) || (id >= 0x80 && p.has(id | LONG_BIT))) return true;
    }
    return false;
  };
  const possible = (p: Profile): { where: Where; w: number }[] =>
    r.where
      .map(([where, w]) => ({ where, w: where.known && !where.known(p) ? 0 : weightOf(w, p) }))
      .filter((x) => x.w > 0);
  return {
    id: r.id,
    name: r.name,
    family: r.family,
    seen: r.seen,
    drift: r.drift ?? {},
    ...(r.most === undefined ? {} : { most: r.most }),
    ...(r.rest === undefined ? {} : { rest: r.rest }),
    weight(p) {
      // This is asked of every schema whenever a language looks for a change, so it looks for the quickest no first.
      if (!known(p)) return 0;
      const factor = r.when ? r.when(p) : 1;
      if (!(factor > 0)) return 0;
      let best = 0;
      for (let k = 0; k < r.where.length && best < 1; k++) {
        const where = r.where[k]![0];
        if (!where.known || where.known(p)) if (weightOf(r.where[k]![1], p) > 0) best = Math.max(best, reach(p, sites(p, sources, where)));
      }
      return r.share * factor * best;
    },
    instances(rng, p) {
      const out: Draft[] = [];
      const seen = new Set<string>();
      const places = possible(p).map((x) => ({ ...x, w: x.w * (0.1 + reach(p, sites(p, sources, x.where))) }));
      const versions = maps.map((m) => ({ list: m.list, w: m.list.some(([a]) => p.has(a) || (a >= 0x80 && p.has(a | LONG_BIT))) ? weightOf(m.w, p) : 0 }));
      if (places.length === 0) return out;
      for (let k = 0; k < 5 && out.length < 3; k++) {
        const place = places[rng.weighted(places.map((x) => x.w))];
        const version = versions[rng.weighted(versions.map((x) => x.w))];
        const part = parts[Math.max(0, rng.weighted(parts.map((x) => x.w)))]!;
        if (!place || !version) break;
        const list = withPartners(p, version.list, bits).filter(([a]) => (part.only === null || part.only.has(a) || part.only.has(a & ~LONG_BIT)) && place.where.count(p, a) > 0);
        if (list.length === 0) continue;
        const draft = shift(list, place.where);
        if (r.then) draft.rules.push(...r.then(list, place.where, p));
        draft.rules = draft.rules.map((x) => fitted(x, p)).filter((x) => x !== '');
        if (draft.rules.length === 0) continue;
        const key = draft.rules.join(';');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(draft);
      }
      return out;
    },
  };
}

/** A schema that is not a simple row. Rules left empty, because the language has none of the sounds, are taken out. */
export function custom(s: Omit<Schema, 'drift'> & { drift?: Drift }): Schema {
  return {
    ...s,
    drift: s.drift ?? {},
    instances(rng, p) {
      const drafts = s.instances(rng, p).map((d) => ({ ...d, rules: d.rules.map((r) => fitted(r, p)).filter((r) => r !== '') }));
      return drafts.filter((d) => d.rules.length > 0);
    },
  };
}

/** Sounds written one after the other with spaces, or the feature bracket when there are too many to read. */
export function braces(ids: readonly number[]): string {
  return ids.length === 1 ? sound(ids[0]!) : `{${ids.map(sound).join(' ')}}`;
}

export const written = (ids: readonly number[]): string => ids.map(sound).join(' ');

/** Whether a language has at least `n` of these. */
export function atLeast(p: Profile, ids: readonly number[], n: number): boolean {
  let k = 0;
  for (const id of ids) if (p.has(id) && ++k >= n) return true;
  return false;
}

/** Number of distinct sounds, vowels counted with length and nasality. */
export function size(p: Profile): number {
  return p.consonants.length + p.vowels.length;
}

/** 1 for a language with few sounds, 0 for one that has its hands full. */
export function room(p: Profile): number {
  return ramp(size(p), 44, 30);
}
