/**
 * The concept tables are written as text, one row per concept, because a dictionary is read and corrected by running the
 * eye down its columns:
 *
 *   id | part of speech | English | keep freq | marks | drifts to | built from
 *
 * - part of speech: `n place`, `v motion`, `adj`, `adv`, `num`, `func`, `cry`. The second word is the sort of a noun or the
 *   frame of a verb.
 * - English: regular forms are worked out by english.ts, irregular ones spelled out: `foot/feet`, `give/gave/given`,
 *   `good/better/best`, `dead/-` (no comparison). `water~` cannot be counted, `cattle*` is always plural.
 *   In brackets the prepositions English wants, `-` for none, and the shape of a complement clause:
 *   `road [at:on]`, `wait [p:for]`, `tell/told/told [r:- comp:that]`. Defective verbs name their infinitive:
 *   `can/could/been able to [comp:bare modal inf:be_able_to]`. Adverbs give their place: `never [mid neg]`.
 * - keep freq: `.80 40`.
 * - marks: `@` has a pictogram of the same name, `@sun` borrows that of the sun; `!wheel` needs a technique or institution;
 *   `~sea ~river` is known only in such country; `+person+place` serves in names; `taboo.3`; `=12` or `=1/3` value; `the` one of its kind.
 * - drifts to: `day .7, god .2`.
 * - built from: compounds with the head last, `big man .5`, and derivations, `agent(to-hunt) .6`.
 *
 * Trailing empty columns are left out. Lines that start with # are headings.
 */
import { compare, gerund, ordinal, pastTense, plural, thirdPerson } from './english.ts';
import { COUNTRIES, FRAMES, SORTS } from './types.ts';
import type {
  AdjEnglish,
  AdvEnglish,
  Concept,
  ConceptPos,
  Country,
  DerivationId,
  Field,
  Frame,
  Need,
  NamingUse,
  NounEnglish,
  Preps,
  Sort,
  VerbEnglish,
} from './types.ts';

interface Bracket {
  words: string[];
  pairs: Record<string, string>;
}

function splitBracket(text: string): [string, Bracket] {
  const m = /^(.*?)\s*\[(.*)\]$/.exec(text);
  const b: Bracket = { words: [], pairs: {} };
  if (!m) return [text, b];
  for (const tok of m[2]!.split(/\s+/)) {
    const colon = tok.indexOf(':');
    if (colon < 0) b.words.push(tok);
    else {
      const v = tok.slice(colon + 1);
      b.pairs[tok.slice(0, colon)] = v === '-' ? '' : v.replaceAll('_', ' ');
    }
  }
  return [m[1]!, b];
}

function preps(pairs: Record<string, string>, except: string[] = []): { prep?: Preps } {
  const kept = Object.entries(pairs).filter(([k]) => !except.includes(k));
  return kept.length > 0 ? { prep: Object.fromEntries(kept) } : {};
}

function noun(text: string): NounEnglish {
  const [forms, b] = splitBracket(text);
  if (forms.endsWith('~')) return { s: forms.slice(0, -1), mass: true, ...preps(b.pairs) };
  if (forms.endsWith('*')) return { s: forms.slice(0, -1), p: forms.slice(0, -1), plural: true, ...preps(b.pairs) };
  const [s, p] = forms.split('/');
  return { s: s!, p: p ?? plural(s!), ...preps(b.pairs) };
}

export function verb(text: string): VerbEnglish {
  const [forms, b] = splitBracket(text);
  const [s, past, pp] = forms.split('/') as [string, string?, string?];
  const en: VerbEnglish = {
    s,
    third: thirdPerson(s),
    past: past ?? pastTense(s),
    pp: pp ?? past ?? pastTense(s),
    ing: gerund(s),
    ...preps(b.pairs, ['comp', 'inf']),
  };
  if (s.startsWith('be ')) {
    const rest = s.slice(2);
    Object.assign(en, { past: 'was' + rest, pp: 'been' + rest, first: 'am' + rest, pl: 'are' + rest, pastPl: 'were' + rest });
  }
  if (b.pairs['comp']) en.comp = b.pairs['comp'] as 'that' | 'to' | 'bare';
  if (b.words.includes('modal')) Object.assign(en, { modal: true, third: s });
  if (b.pairs['inf']) Object.assign(en, { inf: b.pairs['inf'], ing: gerund(b.pairs['inf']) });
  return en;
}

function adjective(text: string): AdjEnglish {
  const [forms, b] = splitBracket(text);
  const [s, more, most] = forms.split('/') as [string, string?, string?];
  const degrees = more === '-' ? undefined : more ? { more, most: most! } : compare(s);
  return { s, ...degrees, ...(b.pairs['pred'] ? { pred: b.pairs['pred'] } : {}) };
}

function adverb(text: string): AdvEnglish {
  const [s, b] = splitBracket(text);
  const at = (['start', 'mid', 'end'] as const).find((x) => b.words.includes(x)) ?? 'end';
  return b.words.includes('neg') ? { s, at, neg: true } : { s, at };
}

function weighted(text: string): [string, number][] {
  if (!text) return [];
  return text.split(',').map((part) => {
    const m = /^(.+?)\s+(\.\d+|1)$/.exec(part.trim());
    if (!m) throw new Error(`expected "id .5" but found "${part.trim()}"`);
    return [m[1]!, Number(m[2])];
  });
}

type Draft = { -readonly [K in keyof Concept]?: unknown };

function marks(text: string, id: string, c: Draft): void {
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    const rest = tok.slice(1);
    if (tok === 'the') c.unique = true;
    else if (tok[0] === '@') c.pict = rest || id;
    else if (tok[0] === '!') c.needs = rest as Need;
    else if (tok[0] === '~') {
      if (!COUNTRIES.includes(rest as Country)) throw new Error(`unknown country ~${rest}`);
      c.where = [...((c.where as Country[] | undefined) ?? []), rest as Country];
    } else if (tok[0] === '+') c.naming = rest.split('+') as NamingUse[];
    else if (tok[0] === '=') {
      const [above, below = '1'] = rest.split('/');
      c.value = Number(above) / Number(below);
    }
    else if (tok.startsWith('taboo.')) c.taboo = Number(tok.slice(5));
    else throw new Error(`unknown mark "${tok}"`);
  }
}

function parseRow(field: Field, line: string, defaults: { needs?: Need }): Concept {
  const col = line.split('|').map((x) => x.trim());
  if (col.length < 4 || col.length > 7) throw new Error(`${col.length} columns`);
  const [id, kind, english, numbers, mark = '', drift = '', build = ''] = col as [string, string, string, string, ...string[]];
  const [pos, sub] = kind.split(' ') as [ConceptPos, string?];
  const [keep, freq] = numbers.split(/\s+/).map(Number) as [number, number];
  if (!(keep > 0 && keep < 1 && freq >= 1 && freq <= 100)) throw new Error(`keep and freq: "${numbers}"`);
  const c: Draft = { id, pos, field, keep, freq, ...(defaults.needs ? { needs: defaults.needs } : {}) };
  marks(mark, id, c);
  switch (pos) {
    case 'n':
      if (!SORTS.includes(sub as Sort)) throw new Error(`unknown sort "${sub}"`);
      c.sort = sub;
      c.en = noun(english);
      break;
    case 'v':
      if (!FRAMES.includes(sub as Frame)) throw new Error(`unknown frame "${sub}"`);
      c.frame = sub;
      c.en = verb(english);
      break;
    case 'adj':
      c.en = adjective(english);
      break;
    case 'num':
      c.en = { s: english, ord: ordinal(english) };
      break;
    case 'adv':
      c.en = adverb(english);
      break;
    case 'func':
    case 'cry': {
      const [s, b] = splitBracket(english);
      c.en = { s, ...preps(b.pairs) };
      break;
    }
    default:
      throw new Error(`unknown part of speech "${pos}"`);
  }
  if (drift) c.drift = weighted(drift);
  const compounds: [string[], number][] = [];
  const derived: [DerivationId, string, number][] = [];
  for (const [recipe, w] of weighted(build)) {
    const m = /^([a-z]+)\((.+)\)$/.exec(recipe);
    if (m) derived.push([m[1] as DerivationId, m[2]!, w]);
    else compounds.push([recipe.split(/\s+/), w]);
  }
  if (compounds.length > 0) c.build = compounds;
  if (derived.length > 0) c.derive = derived;
  return c as unknown as Concept;
}

export function rows(field: Field, text: string, defaults: { needs?: Need } = {}): Concept[] {
  const out: Concept[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    try {
      out.push(parseRow(field, line, defaults));
    } catch (e) {
      throw new Error(`${field}: ${(e as Error).message} in row: ${line}`);
    }
  }
  return out;
}
