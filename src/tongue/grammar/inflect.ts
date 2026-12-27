/**
 * Inflection.
 *
 * There are no paradigms in this world, only a word, the endings that were stuck on it one after the other in known years,
 * and the sound laws that have run over the whole since then. To inflect a word is to replay that. Two things are done by
 * analogy instead (analogy.ts): a word that came into the language after an ending had become bound, and a word too rare
 * to keep old oddities when the language was last levelled, take the ending as other words show it.
 */
import { dlog } from '../../kernel/index.ts';
import type { Speech } from '../speech.ts';
import type { Features, Form, Grammar, LexemeId, Morph, Slot, WordAffix } from '../types.ts';
import { STRESS_BIT } from '../phon/index.ts';
import { Pattern, continued, seam } from './analogy.ts';
import { join, meet, unstressed } from './join.ts';
import { conceptLabel, featureLabel } from './labels.ts';

/** Class of word for the purposes of inflection. Pronouns, names and numbers go with the nouns. */
export type Kind = 'n' | 'v' | 'adj';

export interface Inflected {
  form: Form;
  morphs: Morph[];
}

/** One marker on its way onto a word. */
export interface Link {
  morph: LexemeId;
  side: 'prefix' | 'suffix';
  fused: number;
  /** Years in which it lost a sound where it stood at the edge. */
  worn?: readonly number[];
  gloss: string;
}

// ---------------------------------------------------------------------------------------------------------------
// What has been worked out already
// ---------------------------------------------------------------------------------------------------------------

/** Everything worked out about a lect in one year. The same `Speech` may live on into later years; then it starts afresh. */
interface Desk {
  year: number;
  grammar: Grammar;
  chains: Map<string, readonly Link[]>;
  patterns: Map<string, Pattern>;
  words: Map<string, Form>;
  cut: Map<string, Inflected>;
  elders: Map<string, readonly LexemeId[]>;
  /** The years in which the living words of a class came up, commonest word first. */
  births: Map<Kind, Int32Array>;
  since: Map<string, number>;
}

function desk(speech: Speech): Desk {
  let d = speech.memo.get('desk') as Desk | undefined;
  if (!d || d.year !== speech.year || d.grammar !== speech.grammar) {
    d = {
      year: speech.year,
      grammar: speech.grammar,
      chains: new Map(),
      patterns: new Map(),
      words: new Map(),
      cut: new Map(),
      elders: new Map(),
      births: new Map(),
      since: new Map(),
    };
    speech.memo.set('desk', d);
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------
// Which markers
// ---------------------------------------------------------------------------------------------------------------

/** Label of an ending that stands between a noun and a marker which was bound to the two of them. */
const UNDER = 'OBL';

const KEYS = ['num', 'case', 'def', 'cls', 'poss', 'tense', 'aspect', 'mood', 'evid', 'voice', 'neg', 'subj', 'obj', 'nf'] as const;

function featureKey(f: Features): string {
  let s = '';
  for (const k of KEYS) s += `${f[k] ?? ''},`;
  return s;
}

/** The most specific exponent of a slot that agrees with the features. */
function exponentFor(slot: Slot, f: Features): Slot['exponents'][number] | undefined {
  let best: Slot['exponents'][number] | undefined;
  let most = -1;
  for (const e of slot.exponents) {
    let n = 0;
    for (const [k, v] of Object.entries(e.when)) {
      if (f[k as keyof Features] !== v) {
        n = -1;
        break;
      }
      n++;
    }
    if (n < 0 || (e.cls !== undefined && e.cls !== f.cls)) continue;
    if (e.cls !== undefined) n += 0.5;
    if (n > most) {
      most = n;
      best = e;
    }
  }
  return best;
}

/** The slots that are open to a class of words, nearest to the stem first. Adjectives that agree borrow those of their noun. */
function slotsOf(grammar: Grammar, kind: Kind): Slot[] {
  const own = grammar.slots.filter((s) => s.pos === kind).sort((a, b) => a.rank - b.rank);
  if (kind !== 'adj' || grammar.typ.agree !== 'yes') return own;
  const noun = grammar.slots.filter((s) => s.pos === 'n' && s.exponents.some((e) => e.when.num ?? e.when.case ?? e.when.def));
  return [...own, ...noun.sort((a, b) => a.rank - b.rank)];
}

/**
 * The markers a word takes, in the order in which they are put on: from the stem outwards on each side, the older side
 * first.
 */
export function chain(speech: Speech, kind: Kind, features: Features): readonly Link[] {
  const d = desk(speech);
  const key = kind + featureKey(features);
  let out = d.chains.get(key);
  if (out) return out;
  const sides: Record<'prefix' | 'suffix', Link[]> = { prefix: [], suffix: [] };
  for (const slot of slotsOf(speech.grammar, kind)) {
    const e = exponentFor(slot, features);
    if (!e || e.morph < 0) continue;
    for (const u of e.under ?? []) sides[slot.side].push({ ...u, side: slot.side, gloss: UNDER });
    sides[slot.side].push({ morph: e.morph, side: slot.side, fused: e.fused, ...(e.worn ? { worn: e.worn } : {}), gloss: featureLabel(e.when) });
  }
  const { prefix, suffix } = sides;
  const all: Link[] = [];
  while (prefix.length > 0 || suffix.length > 0)
    all.push(prefix.length > 0 && (suffix.length === 0 || prefix[0]!.fused < suffix[0]!.fused) ? prefix.shift()! : suffix.shift()!);
  out = all;
  d.chains.set(key, out);
  return out;
}

export const linkKey = (links: readonly Link[]): string => links.map((l) => `${l.morph}${l.side[0]}${l.fused}${l.worn ? `w${l.worn.join('w')}` : ''}`).join('+');

// ---------------------------------------------------------------------------------------------------------------
// Putting them on
// ---------------------------------------------------------------------------------------------------------------

type Side = 'prefix' | 'suffix';
const other = (side: Side): Side => (side === 'prefix' ? 'suffix' : 'prefix');

/**
 * Carries words from a year in which they were bare to a later one, putting on the markers on the way. A marker that is
 * worn down later on is followed together with the form that does not have it, so that it can be told what belongs to it.
 */
function derive(speech: Speech, kind: Kind, stems: readonly Form[], from: number, links: readonly Link[], to: number): Form[] {
  if (links.length === 0) return speech.evolveAll(stems, from, to);
  const n = stems.length;
  let t = from;
  let forms: Form[] = stems.slice();
  const without: Partial<Record<Side, Form[]>> = {};
  const outermost: Partial<Record<Side, Link>> = {};
  const go = (year: number): void => {
    if (year <= t) return;
    const all = speech.evolveAll([...forms, ...(without.prefix ?? []), ...(without.suffix ?? [])], t, year);
    forms = all.slice(0, n);
    if (without.prefix) without.prefix = all.slice(n, 2 * n);
    if (without.suffix) without.suffix = all.slice(all.length - n);
    t = year;
  };
  const put = (side: Side, last: Link, on: (f: Form) => Form, before?: (f: Form) => Form): void => {
    const others = other(side);
    if (without[others]) without[others] = without[others].map(on);
    if (last.worn?.some((y) => y > t && y <= to)) without[side] = before ? forms.map(before) : forms;
    else delete without[side];
    outermost[side] = last;
    forms = forms.map(on);
  };
  for (let i = 0; ; ) {
    const l = links[i];
    // Whatever stands at an edge may lose a sound before the next marker comes.
    const until = l ? Math.max(t, l.fused) : to;
    let thin: Link | undefined;
    let when = Infinity;
    for (const side of ['prefix', 'suffix'] as const) {
      const y = without[side] ? outermost[side]!.worn!.find((x) => x > t && x <= until) : undefined;
      if (y !== undefined && y < when) [when, thin] = [y, outermost[side]!];
    }
    if (thin) {
      go(when);
      forms = thinned(without[thin.side]!, forms, unstressed(speech.form(thin.morph, when)), thin.side);
      continue;
    }
    if (!l) break;
    if (l.fused >= t) {
      go(l.fused);
      const affix = speech.lexeme(l.morph).form;
      const stress = speech.stressAt(t);
      put(l.side, l, (f) => join(f, affix, l.side, stress));
      i++;
      continue;
    }
    // Bound for longer than this word, or this form of it, has existed.
    const group: Link[] = [];
    while (i < links.length && links[i]!.fused < t && links[i]!.side === l.side) group.push(links[i++]!);
    const all = pattern(speech, kind, group.map((x) => known(x, t)), t);
    const last = group[group.length - 1]!;
    const most = group.length > 1 && last.worn?.some((y) => y > t) ? pattern(speech, kind, group.slice(0, -1).map((x) => known(x, t)), t) : undefined;
    put(l.side, last, (f) => all.apply(f), most ? (f) => most.apply(f) : undefined);
  }
  go(to);
  return forms;
}

/** A marker as it was in some year, before it wore down further. */
function known(l: Link, year: number): Link {
  if (!l.worn || l.worn[l.worn.length - 1]! <= year) return l;
  const { worn, ...rest } = l;
  const until = worn.filter((y) => y <= year);
  return until.length > 0 ? { ...rest, worn: until } : rest;
}

/** Forms after the marker at their edge has lost its outermost sound. The word itself is not touched, nor an accented vowel. */
function thinned(without: readonly Form[], made: readonly Form[], affix: Form, side: Side): Form[] {
  const front = side === 'prefix';
  return made.map((f, k) => {
    const cut = seam(without[k]!, f, [affix], front);
    if (front ? cut === 0 : cut === f.length) return f;
    if ((f.charCodeAt(front ? 0 : f.length - 1) & STRESS_BIT) !== 0) return f;
    return front ? f.slice(1) : f.slice(0, -1);
  });
}

/** How many old words are asked what a marker does, and how many when it is only wanted for making a new word. */
const VOTERS = 36;
const FEW = 10;

/**
 * When the words of a list of living words came up. While a language is followed its lists last for generations, and one
 * after the other asks them for the old words in them; a list that is made anew takes its years along when it goes.
 */
const birthsIn = new WeakMap<readonly LexemeId[], Int32Array>();

function birthsOf(speech: Speech, ids: readonly LexemeId[]): Int32Array {
  let births = birthsIn.get(ids);
  if (!births) {
    births = new Int32Array(ids.length);
    for (let i = 0; i < ids.length; i++) births[i] = speech.born(ids[i]!);
    birthsIn.set(ids, births);
  }
  return births;
}

/** Common words that were there before a year: of the right class, and if they are too few, of others. */
function elders(speech: Speech, kind: Kind, before: number, many = VOTERS): readonly LexemeId[] {
  const d = desk(speech);
  const key = `${kind}${before}/${many}`;
  let out = d.elders.get(key);
  if (out) return out;
  const found: LexemeId[] = [];
  for (const pos of [kind, ...(['n', 'v', 'adj'] as const).filter((k) => k !== kind)] as const) {
    if (pos !== kind && found.length >= many / 3) break;
    const ids = speech.living(pos);
    let births = d.births.get(pos);
    if (!births) {
      births = birthsOf(speech, ids);
      // Once several markers have been looked into, the years stay as they are until the desk is cleared.
      if (d.elders.size > 1) d.births.set(pos, births);
    }
    for (let i = 0; i < ids.length && found.length < many; i++) if (births[i]! <= before) found.push(ids[i]!);
  }
  out = found;
  d.elders.set(key, out);
  return out;
}

/** Old words with and without a marker, as they are in some year. */
interface Witness {
  year: number;
  ids: readonly LexemeId[];
  bases: Form[];
  made: Form[];
}

/** What markers that have been bound for some time do to words in the year `t`. */
function pattern(speech: Speech, kind: Kind, links: readonly Link[], t: number, voters = VOTERS): Pattern {
  const d = desk(speech);
  const key = `${kind}${linkKey(links)}@${t}`;
  let out = d.patterns.get(key);
  if (out) return out;
  const start = links.reduce((y, l) => Math.min(y, l.fused), Infinity);
  const ids = elders(speech, kind, start, voters);
  const w = t === speech.year ? carried(speech, kind, links, ids, start) : witness(speech, kind, links, ids, start, t);
  const side = links[0]!.side;
  let alone = '';
  for (const l of links) {
    const f = unstressed(speech.form(l.morph, t));
    alone = side === 'suffix' ? meet(alone, f) : meet(f, alone);
  }
  out = new Pattern(
    w.ids.map((id, i) => ({ base: w.bases[i]!, made: w.made[i]!, weight: 1 + dlog(Math.max(1, speech.freq(id))) / 6 })),
    side,
    side === 'suffix' ? ['', alone] : [alone, ''],
  );
  d.patterns.set(key, out);
  return out;
}

function witness(speech: Speech, kind: Kind, links: readonly Link[], ids: readonly LexemeId[], start: number, t: number): Witness {
  const stems = ids.map((id) => speech.form(id, start));
  return { year: t, ids, bases: speech.evolveAll(stems, start, t), made: derive(speech, kind, stems, start, links, t) };
}

/**
 * The same for the present, made from what was worked out for an earlier present if there is something: a language that is
 * being followed through its history is asked again every few years, and from one time to the next little happens.
 */
function carried(speech: Speech, kind: Kind, links: readonly Link[], ids: readonly LexemeId[], start: number): Witness {
  const store = `witness ${kind}${linkKey(links)}`;
  const last = speech.memo.get(store) as Witness | undefined;
  let w: Witness;
  if (!last || last.year > speech.year) w = witness(speech, kind, links, ids, start, speech.year);
  else {
    const at = new Map(last.ids.map((id, i) => [id, i]));
    const kept = ids.filter((id) => at.has(id));
    const n = kept.length;
    const moved = speech.evolveAll([...kept.map((id) => last.bases[at.get(id)!]!), ...kept.map((id) => last.made[at.get(id)!]!)], last.year);
    const fresh = witness(speech, kind, links, ids.filter((id) => !at.has(id)), start, speech.year);
    w = { year: speech.year, ids: [...kept, ...fresh.ids], bases: [...moved.slice(0, n), ...fresh.bases], made: [...moved.slice(n), ...fresh.made] };
  }
  speech.memo.set(store, w);
  return w;
}

/**
 * The year from which a word has had the inflection it has now: the end of the century in which it came up (until then
 * people inflect it as they go), or the last time that rare words were made regular, if it was rare enough.
 */
function settled(speech: Speech, id: LexemeId, kind: Kind): number {
  const d = desk(speech);
  const key = `${kind}${id}`;
  let y = d.since.get(key);
  if (y !== undefined) return y;
  y = Math.ceil(speech.born(id) / 100) * 100;
  const freq = speech.freq(id);
  for (const l of speech.grammar.levellings) if (l.pos === kind && l.year > y && freq <= l.keep) y = l.year;
  y = Math.min(y, speech.year);
  d.since.set(key, y);
  return y;
}

// ---------------------------------------------------------------------------------------------------------------
// Taking the result apart
// ---------------------------------------------------------------------------------------------------------------

interface Piece {
  from: number;
  gloss: string;
  kind: 'stem' | 'affix';
  lexeme: LexemeId | -1;
}

/**
 * Finds the seams of an inflected word by watching it grow: the word alone, with its first marker, with the second.
 * What has been added at the edge is the marker; where nothing has been added and the word is different all the same, the
 * marker lives on inside its neighbour and shares its gloss; where nothing is different, it is gone.
 */
function seams(speech: Speech, steps: readonly Form[], links: readonly Link[], stem: Omit<Piece, 'from'>): Morph[] {
  let form = steps[0]!;
  let pieces: Piece[] = [{ from: 0, ...stem }];
  links.forEach((l, k) => {
    const next = steps[k + 1]!;
    if (next === form) return;
    const front = l.side === 'prefix';
    const cut = seam(form, next, [speech.lexeme(l.morph).form, unstressed(speech.form(l.morph))], front);
    const [from, until] = front ? [cut, next.length] : [0, cut];
    const own: Piece = { from: front ? 0 : cut, gloss: l.gloss, kind: 'affix', lexeme: l.morph };
    if (until <= from) {
      // Not a sound of the old form is left.
      pieces = [{ ...pieces[0]!, from: 0, gloss: [...pieces.map((p) => p.gloss), l.gloss].join('.') }];
      form = next;
      return;
    }
    // The older seams have to be found again in what is left of the old form.
    const to = continued(form, next.slice(from, until), front);
    const start = (x: number): number => {
      for (let i = x; i < to.length; i++) if (to[i]! >= 0) return from + to[i]!;
      return until;
    };
    const moved: Piece[] = [];
    let lead = '';
    pieces.forEach((p, i) => {
      const a = moved.length === 0 ? from : start(p.from);
      const b = i + 1 < pieces.length ? start(pieces[i + 1]!.from) : until;
      if (b > a) {
        moved.push({ ...p, from: a, gloss: lead + p.gloss });
        lead = '';
      } else if (moved.length > 0) moved[moved.length - 1]!.gloss += `.${p.gloss}`;
      // This piece has been worn away; what it says now lies in the one beside it.
      else lead += `${p.gloss}.`;
    });
    if (front) {
      if (cut > 0) moved.unshift(own);
      else moved[0]!.gloss = `${l.gloss}.${moved[0]!.gloss}`;
    } else if (cut < next.length) moved.push(own);
    else moved[moved.length - 1]!.gloss += `.${l.gloss}`;
    pieces = moved;
    form = next;
  });
  return pieces.map((p, i) => ({
    form: form.slice(p.from, i + 1 < pieces.length ? pieces[i + 1]!.from : form.length),
    kind: p.kind,
    lexeme: p.lexeme,
    ...underneath(p, pieces, links),
  }));
}

/** What is left of an ending under another is only told apart where it can be heard apart; else the two are one marker. */
function underneath(p: Piece, pieces: readonly Piece[], links: readonly Link[]): { gloss: string; lexeme?: LexemeId } {
  const parts = p.gloss.split('.');
  if (!parts.includes(UNDER)) return { gloss: p.gloss };
  const main = links.find((l, i) => l.gloss !== UNDER && links[i - 1]?.gloss === UNDER);
  if (!main || pieces.some((x) => x !== p && x.gloss.split('.').includes(main.gloss))) return p;
  const gloss = [...parts.filter((x) => x !== UNDER && x !== main.gloss), main.gloss].join('.');
  return p.kind === 'affix' ? { gloss, lexeme: main.morph } : { gloss };
}

function build(speech: Speech, kind: Kind, key: string, stemAt: (year: number) => Form, since: number, links: readonly Link[], stem: Omit<Piece, 'from'>): Inflected {
  const d = desk(speech);
  const whole = `${kind}${key}|${linkKey(links)}|${stem.gloss}`;
  const known = d.cut.get(whole);
  if (known) return known;
  const steps: Form[] = [];
  for (let n = 0; n <= links.length; n++) {
    const part = links.slice(0, n);
    const k = `${kind}${key}|${linkKey(part)}`;
    let f = d.words.get(k);
    if (f === undefined) d.words.set(k, (f = n === 0 ? stemAt(speech.year) : derive(speech, kind, [stemAt(since)], since, part, speech.year)[0]!));
    steps.push(f);
  }
  const out: Inflected = { form: steps[links.length]!, morphs: seams(speech, steps, links, stem) };
  d.cut.set(whole, out);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// For the rest of the stage
// ---------------------------------------------------------------------------------------------------------------

const VERBAL = new Set(['f:cop', 'f:have']);
const VERB_KEYS = ['tense', 'aspect', 'mood', 'evid', 'voice', 'neg', 'subj', 'obj', 'nf'] as const;

function kindOf(speech: Speech, id: LexemeId, features: Features): Kind {
  const l = speech.lexeme(id);
  if (l.pos === 'v' || l.pos === 'adj' || l.pos === 'n') return l.pos;
  return VERBAL.has(l.concept) || VERB_KEYS.some((k) => features[k] !== undefined) ? 'v' : 'n';
}

/** A word in the shape its features ask for. */
export function inflect(speech: Speech, lexeme: LexemeId, features: Features): Inflected {
  return inflectAs(speech, lexeme, kindOf(speech, lexeme, features), features);
}

/**
 * The same for a word that is used in the manner of another class, a numeral or an adjective that stands for a thing, or
 * that means something else now than when it came up.
 */
export function inflectAs(speech: Speech, lexeme: LexemeId, kind: Kind, features: Features, gloss = conceptLabel(speech.lexeme(lexeme).concept)): Inflected {
  const links = chain(speech, kind, features);
  return build(speech, kind, `${lexeme}`, (y) => speech.form(lexeme, y), settled(speech, lexeme, kind), links, { gloss, kind: 'stem', lexeme });
}

/** A form that is not in the lexicon, a name or a word made on the spot, inflected like the words it sounds like. */
export function inflectForm(speech: Speech, form: Form, kind: Kind, features: Features, gloss: string): Inflected {
  return build(speech, kind, `=${form}`, () => form, speech.year, chain(speech, kind, features), { gloss, kind: 'stem', lexeme: -1 });
}

/** The form a learner would expect: the bare word of today with what most words like it take. */
export function expected(speech: Speech, lexeme: LexemeId, kind: Kind, features: Features): Form {
  const links = chain(speech, kind, features);
  let f = speech.form(lexeme);
  for (const side of ['suffix', 'prefix'] as const) {
    const group = links.filter((l) => l.side === side);
    if (group.length > 0) f = pattern(speech, kind, group, speech.year).regular(f);
  }
  return f;
}

/** A new word made now with an affix that became bound in the year `affix.fused`. */
export function attach(speech: Speech, stem: Form, affix: WordAffix): Form {
  if (affix.fused >= speech.year) return join(stem, speech.lexeme(affix.morph).form, affix.side, speech.stress);
  return pattern(speech, 'n', [{ ...affix, gloss: '' }], speech.year, FEW).apply(stem);
}

/** A word with the ending of many, and that ending; null if the language has none, or none that can be heard on this word. */
export function several(speech: Speech, id: LexemeId): { form: Form; morph: LexemeId } | null {
  const last = chain(speech, 'n', { num: 'pl' }).at(-1);
  if (!last) return null;
  const { form } = inflectAs(speech, id, 'n', { num: 'pl' });
  return form === speech.form(id) ? null : { form, morph: last.morph };
}

/** Common words that were there before a year, the ones by which it can be heard what has become of a marker. */
export const eldersOf = elders;

/** Old words with some markers, all of which they have lived to see bound, as they are now. */
export function replay(speech: Speech, kind: Kind, ids: readonly LexemeId[], links: readonly Link[]): Form[] {
  const start = links.reduce((y, l) => Math.min(y, l.fused), Infinity);
  return derive(speech, kind, ids.map((id) => speech.form(id, start)), start, links, speech.year);
}
