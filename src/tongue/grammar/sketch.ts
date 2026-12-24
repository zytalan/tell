/**
 * A grammar in a few pages: how a sentence is put together, what the endings are and which words they once were, what is odd.
 * Everything in it is read off the language as it is; nothing is known here that a patient visitor could not find out.
 *
 * Texts are plain English; words of the language stand between asterisks, in the transcription of `scholar`.
 */
import type { ConceptId } from '../../history/types.ts';
import { DERIVATIONS, concept, hasConcept } from '../concepts/index.ts';
import type { Utterance } from '../meaning.ts';
import { c, cl, pro, s } from '../meaning.ts';
import { scholar } from '../phon/index.ts';
import type { Speech } from '../speech.ts';
import type { Exponent, Features, Form, Lexeme, LexemeId, Slot, Typology, WordToken } from '../types.ts';
import { CLASS_NAMES, classOf } from './classes.ts';
import { verbLast } from './found.ts';
import { attach, inflectAs, type Inflected, type Kind } from './inflect.ts';
import { caseWork, featureTitle } from './labels.ts';
import { habitsOf, type Env } from './lookup.ts';
import { numberWords } from './number.ts';
import { owners, paradigm, surprises, unfinished, type Paradigm, type Surprise } from './paradigm.ts';
import { realise } from './realise.ts';

export interface Cell {
  form: Form;
  morphs: Inflected['morphs'];
}

export interface SketchTable {
  caption: string;
  columns: string[];
  rows: { label: string; cells: Cell[] }[];
}

/** Where a marker comes from. */
export interface SketchOrigin {
  /** What it does. */
  title: string;
  side: 'prefix' | 'suffix';
  /** The shapes in which it is heard on common words, the most usual first; none when it can no longer be told apart. */
  shapes: Form[];
  /** The word it was, as it sounded when it was bound, and what that word meant then and, if different, in the beginning. */
  source?: { form: Form; meaning: string; before?: string };
  since: number;
}

export interface SketchExample {
  words: WordToken[];
  en: string;
}

export interface SketchSection {
  id: 'sentence' | 'nouns' | 'verbs' | 'adjectives' | 'words' | 'numbers' | 'origins' | 'odd';
  title: string;
  text: string[];
  tables: SketchTable[];
  origins: SketchOrigin[];
  examples: SketchExample[];
}

export interface Sketch {
  lect: number;
  year: number;
  sections: SketchSection[];
}

const star = (f: Form): string => `*${scholar(f)}*`;
const list = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]!}`);
const upper = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

// ---------------------------------------------------------------------------------------------------------------
// The sentence
// ---------------------------------------------------------------------------------------------------------------

const ORDER: Readonly<Record<Typology['order'], string>> = {
  SOV: 'The verb stands at the end; before it comes who acts, then what is acted on.',
  SVO: 'The verb stands in the middle, between who acts and what is acted on.',
  VSO: 'The verb opens the sentence; then comes who acts, then what is acted on.',
  VOS: 'The verb opens the sentence, and who acts is named last.',
  OVS: 'What is acted on opens the sentence, and who acts is named last.',
};

function habitsInWords(speech: Speech): string[] {
  const { typ, roleCase } = speech.grammar;
  const { marks } = habitsOf(speech);
  const out: string[] = [ORDER[typ.order]];
  const before: string[] = [];
  const after: string[] = [];
  for (const [what, first] of [
    ['the owner', typ.gen === 'GN'],
    ['adjectives', typ.adj === 'AN'],
    ['numbers', typ.num === 'NumN'],
    ['"this" and "that"', typ.dem === 'DN'],
    ['relative clauses', typ.rel === 'RelN'],
  ] as const)
    (first ? before : after).push(what);
  if (before.length === 0 || after.length === 0) out.push(`Whatever is said about a noun stands ${after.length === 0 ? 'before' : 'after'} it.`);
  else out.push(`${upper(list(before))} ${before.length === 1 && before[0] === 'the owner' ? 'stands' : 'stand'} before the noun, ${list(after)} after it.`);
  out.push(`Small words like "to" and "from" stand ${typ.adp === 'post' ? 'after' : 'before'} their noun${typ.govern !== 'bare' ? `, which is in the ${featureTitle({ case: typ.govern })}` : ''}.`);

  const acc = roleCase.P !== undefined && marks.has(`n.case=${roleCase.P}`);
  const erg = roleCase.A !== undefined && roleCase.A !== 'nom' && marks.has(`n.case=${roleCase.A}`);
  if (typ.align === 'erg-abs' || typ.align === 'split-past') {
    const when = typ.align === 'split-past' ? 'Only in telling what is past, the' : 'The';
    out.push(erg ? `${when} one who does something to something has an ending of its own; what is acted on looks like someone who merely is or goes.` : `${when} one who does something to something is marked by a small word, "by".`);
  } else if (acc) out.push('What is acted on has an ending of its own.');
  else out.push(marks.has('v.subj') ? 'Order tells who does what, and the verb helps by showing the person.' : 'Only the order tells who does what.');
  if (marks.has('v.subj')) out.push(typ.drop === 'yes' ? 'The verb shows who acts, so that the pronoun is mostly left out.' : 'The verb shows who acts, and the pronoun is said all the same.');
  if (marks.has('v.obj')) out.push('The verb also shows who is acted on.');

  if (!marks.has('n.case=gen')) {
    const how = { dependent: 'a small word beside the owner', linker: 'a small word between the two', none: 'nothing but their standing side by side', head: marks.has('n.poss') ? 'an ending on the thing owned, "king house-his"' : 'a pronoun beside the thing owned, "king his house"' };
    out.push(`What ties the owner to what is owned is ${how[typ.poss]}.`);
  }
  if (typ.have === 'at') out.push('To have something is said "at me is something".');
  if (typ.copula === 'zero') out.push('In the present nothing stands for "is".');
  if (!marks.has('v.neg')) out.push(`"Not" stands ${typ.neg === 'before' ? 'before the verb' : typ.neg === 'after' ? 'after the verb' : 'at the end of the sentence'}.`);
  out.push(typ.q === 'none' ? 'A question sounds like a statement; only the voice tells.' : `A small word at the ${typ.q === 'initial' ? 'beginning' : 'end'} makes a question.`);
  out.push(typ.ask === 'first' ? 'Question words open the sentence.' : 'Question words stand where the answer would.');
  const arts = [marks.has('n.def=def') || typ.art !== 'none' ? 'the known' : '', marks.has('n.def=indef') || typ.art === 'both' ? 'the new' : ''].filter(Boolean);
  if (arts.length > 0) out.push(`There is an article for ${list(arts)}${marks.has('n.def=def') ? ', worn down to an ending' : ''}.`);
  if (!marks.has('n.num=pl')) out.push(typ.plural === 'word' ? 'A word beside the noun tells that there are several.' : 'Whether there is one or there are several is not said.');
  else out.push(typ.counted === 'sg' ? 'After a number the noun stays as it is.' : 'After a number the noun is in the plural.');
  if (!marks.has('v.tense=past') && !marks.has('v.aspect=done') && (typ.tense === 'none' || typ.tense === 'fut')) out.push('Whether something is past is left to be understood.');
  if (typ.hearsay === 'yes' && !marks.has('v.evid=heard')) out.push('What one knows only from others is told with a small word for it.');
  return out;
}

const EXAMPLES: readonly { u: Utterance; en: string }[] = [
  { u: s(cl('see', { a: c('man', { def: true }), p: c('woman', { def: true }), tense: 'past' })), en: 'The man saw the woman.' },
  { u: s(cl('give', { a: c('king', { def: true }), p: c('silver'), r: c('messenger', { def: true }), tense: 'past' })), en: 'The king gave silver to the messenger.' },
  { u: s(cl('come', { s: pro(3, 'pl'), obl: [{ role: 'from', np: c('house', { of: c('god', { def: true }), adj: ['big'] }) }], tense: 'past' })), en: 'They came from the big house of the god.' },
  { u: s(cl('know', { a: pro(1), p: c('name', { of: pro(2) }), neg: true, tense: 'pres' })), en: 'I do not know your name.' },
];

// ---------------------------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------------------------

const table = (p: Paradigm, caption: string): SketchTable => ({ caption, columns: p.columns.map((x) => x.label), rows: p.rows.map((r) => ({ label: r.label, cells: r.cells })) });

const called = (speech: Speech, id: LexemeId): string => `${star(speech.form(id))} "${meaningOf(speech, id)}"`;

/** A meaning in English. */
const inEnglish = (id: ConceptId): string => (hasConcept(id) ? concept(id).en.s : id);

/** What a word means today, as far as it can be told from the word alone. */
function meaningOf(speech: Speech, id: LexemeId): string {
  const { concept: born } = speech.lexeme(id);
  return inEnglish(speech.word(born) === id ? born : (meanings(speech).get(id) ?? born));
}

/** Meanings of words by lexeme, for the common part of the dictionary. */
function meanings(speech: Speech): Map<LexemeId, ConceptId> {
  const key = `meanings ${speech.year}`;
  let out = speech.memo.get(key) as Map<LexemeId, ConceptId> | undefined;
  if (!out) {
    out = new Map();
    for (const id of COMMON) {
      const w = speech.word(id);
      if (w >= 0 && !out.has(w)) out.set(w, id);
    }
    speech.memo.set(key, out);
  }
  return out;
}

const NOUNS: readonly ConceptId[] = ['house', 'king', 'man', 'woman', 'eye', 'hand', 'dog', 'river', 'stone', 'water', 'field', 'god', 'name', 'day', 'tree', 'head', 'son', 'brother', 'father', 'mother', 'town', 'road', 'fire', 'sheep', 'wall', 'gate', 'mountain', 'word', 'horse', 'ship', 'blood', 'heart', 'foot', 'mouth', 'sun', 'child'];
const VERBS: readonly ConceptId[] = ['give', 'see', 'go', 'come', 'take', 'do', 'say', 'eat', 'know', 'hear', 'build', 'bring', 'die', 'write', 'send', 'open', 'sleep', 'carry', 'fall', 'hold', 'drink', 'stand', 'sit', 'make', 'speak', 'find', 'kill', 'put', 'strike', 'burn'];
const COMMON: readonly ConceptId[] = [...NOUNS, ...VERBS, 'big', 'good', 'white', 'old', 'new', 'deep', 'long', 'bad', 'high'];

/** What goes for a noun wherever it stands: its class. */
const always = (speech: Speech, id: LexemeId, kind: Kind): Features => {
  if (kind !== 'n' || !habitsOf(speech).marks.has('n.cls')) return {};
  return { cls: classOf(speech, id) };
};

interface Studied {
  id: LexemeId;
  odd: Surprise[];
}

/** Common words, those that go like most others first. */
function studied(speech: Speech, kind: Kind, ids: readonly ConceptId[]): Studied[] {
  const seen = new Set<LexemeId>();
  const out: Studied[] = [];
  for (const id of ids) {
    const w = speech.word(id);
    if (w < 0 || seen.has(w)) continue;
    seen.add(w);
    out.push({ id: w, odd: surprises(speech, w, kind, always(speech, w, kind)) });
  }
  return out;
}

/** One word that goes like the others, and the one that goes most its own way. */
function pair(all: readonly Studied[]): LexemeId[] {
  const plain = all.find((x) => x.odd.length === 0) ?? all[0];
  const odd = [...all].sort((a, b) => b.odd.length - a.odd.length)[0];
  if (!plain) return [];
  return odd && odd.odd.length > 0 && odd.id !== plain.id ? [plain.id, odd.id] : [plain.id];
}

// ---------------------------------------------------------------------------------------------------------------
// Where endings come from
// ---------------------------------------------------------------------------------------------------------------

function origin(speech: Speech, slot: Slot, e: Exponent, words: readonly LexemeId[]): SketchOrigin {
  const heard = new Map<Form, number>();
  for (const id of words) {
    const features = { ...always(speech, id, slot.pos), ...e.when };
    for (const m of inflectAs(speech, id, slot.pos, features).morphs) if (m.kind === 'affix' && m.lexeme === e.morph) heard.set(m.form, (heard.get(m.form) ?? 0) + 1);
  }
  const shapes = [...heard].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 4).map((x) => x[0]);
  const source = sourceOf(speech, speech.lexeme(e.morph), e.fused);
  return { title: featureTitle(e.when), side: slot.side, shapes, ...(source ? { source } : {}), since: e.fused };
}

function sourceOf(speech: Speech, affix: Lexeme, year: number): SketchOrigin['source'] {
  if (affix.origin.t !== 'grammaticalised') return undefined;
  const word = speech.lexeme(affix.origin.of);
  const meaning = inEnglish(affix.concept || word.concept);
  const before = inEnglish(word.origin.t === 'grammaticalised' ? speech.lexeme(word.origin.of).concept : word.concept);
  return { form: speech.form(word.id, year), meaning, ...(before !== meaning ? { before } : {}) };
}

/** An origin in one line: `-ka, -ga: accusative, once *kara* "hand", bound since 2310`. */
export function originLine(o: SketchOrigin): string {
  const shapes = o.shapes.map((f) => (o.side === 'suffix' ? `*-${scholar(f)}*` : `*${scholar(f)}-*`)).join(', ');
  const said = shapes || 'no longer heard by itself';
  const from = o.source ? `, once ${star(o.source.form)} "${o.source.meaning}"${o.source.before ? `, and before that "${o.source.before}"` : ''}` : '';
  return `${said}: ${o.title}${from}, bound since ${o.since}`;
}

// ---------------------------------------------------------------------------------------------------------------
// What is odd
// ---------------------------------------------------------------------------------------------------------------

function oddities(speech: Speech, nouns: readonly Studied[], verbs: readonly Studied[]): string[] {
  const { typ } = speech.grammar;
  const { marks } = habitsOf(speech);
  const out: string[] = [];
  for (const [all, what] of [
    [nouns, 'nouns'],
    [verbs, 'verbs'],
  ] as const) {
    const odd = all.filter((x) => x.odd.length > 0).sort((a, b) => b.odd.length - a.odd.length);
    if (odd.length === 0) continue;
    out.push(`${odd.length} of the ${all.length} most common ${what} have forms one could not guess.`);
    for (const { id, odd: forms } of odd.slice(0, 3)) {
      // The form that is farthest from what one would expect tells most.
      const f = [...forms].sort((a, b) => distance(b.form.form, b.expected) - distance(a.form.form, a.expected))[0]!;
      out.push(`${called(speech, id)}: ${f.label} ${star(f.form.form)}, where one would expect ${star(f.expected)}.`);
    }
  }
  const cases = [...new Set(speech.grammar.slots.filter((x) => x.pos === 'n').flatMap((x) => x.exponents.flatMap((e) => (e.when.case ? [e.when.case] : []))))];
  for (let i = 0; i < cases.length; i++)
    for (let j = i + 1; j < cases.length; j++) {
      const same = nouns.filter(({ id }) => inflectAs(speech, id, 'n', { case: cases[i]! }).form === inflectAs(speech, id, 'n', { case: cases[j]! }).form).length;
      if (nouns.length > 0 && same / nouns.length > 0.25) out.push(`The ${featureTitle({ case: cases[i]! })} and the ${featureTitle({ case: cases[j]! })} sound alike in ${same} of ${nouns.length} nouns.`);
    }
  if (marks.has('n.num=pl')) {
    const mute = nouns.filter(({ id }) => inflectAs(speech, id, 'n', { num: 'pl' }).form === inflectAs(speech, id, 'n', { num: 'sg' }).form);
    if (mute.length > 0 && mute.length < nouns.length) out.push(`${mute.length === 1 ? 'One noun has' : `${mute.length} nouns have`} no plural that can be heard, among them ${called(speech, mute[0]!.id)}.`);
  }
  const ov = verbLast(typ.order);
  if (ov !== (typ.adp === 'post')) out.push(ov ? 'The verb comes after its object, and yet small words of place stand before their noun, as in languages that begin with the verb.' : 'The verb comes before its object, and yet small words of place stand after their noun, as in languages that end with the verb.');
  if ((typ.gen === 'GN') !== (typ.adp === 'post')) out.push(`The owner stands ${typ.gen === 'GN' ? 'before' : 'after'} what is owned, but small words of place stand ${typ.adp === 'post' ? 'after' : 'before'} their noun; mostly the two go together.`);
  if (typ.align === 'split-past') out.push('Who acts is treated in one way in telling what is past and in another in everything else.');
  return out;
}

/** Number of sounds that have to be changed to get from one form to another. */
function distance(a: Form, b: Form): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}

// ---------------------------------------------------------------------------------------------------------------
// The whole
// ---------------------------------------------------------------------------------------------------------------

export function sketch(speech: Speech): Sketch {
  const { grammar: g } = speech;
  const { typ } = g;
  const { marks } = habitsOf(speech);
  const sections: SketchSection[] = [];
  const add = (id: SketchSection['id'], title: string, part: Partial<SketchSection>): void => {
    const all: SketchSection = { id, title, text: [], tables: [], origins: [], examples: [], ...part };
    if (all.text.length + all.tables.length + all.origins.length + all.examples.length > 0) sections.push(all);
  };
  const nounIds = NOUNS.map((x) => speech.word(x)).filter((x) => x >= 0);
  const verbIds = VERBS.map((x) => speech.word(x)).filter((x) => x >= 0);
  const nouns = studied(speech, 'n', NOUNS);
  const verbs = studied(speech, 'v', VERBS);

  add('sentence', 'The sentence', { text: habitsInWords(speech), examples: EXAMPLES.map(({ u, en }) => ({ words: realise([u], speech), en })) });

  const nounText: string[] = [];
  const nounTables: SketchTable[] = [];
  const cases = [...new Set(g.slots.flatMap((x) => (x.pos === 'n' ? x.exponents.flatMap((e) => (e.when.case ? [e.when.case] : [])) : [])))];
  if (cases.length > 0) nounText.push(`${upper(list(cases.map((x) => `the ${featureTitle({ case: x })} is for ${caseWork(x)}`)))}.`);
  if (['n.num', 'n.case', 'n.def'].some((x) => marks.has(x))) for (const id of pair(nouns)) nounTables.push(table(paradigm(speech, id, 'n', always(speech, id, 'n')), called(speech, id)));
  else nounText.push('Nouns have no endings for number or case.');
  const owned = nouns[0] ? owners(speech, nouns[0].id, always(speech, nouns[0].id, 'n')) : undefined;
  if (owned) nounTables.push(table(owned, `Owners of ${called(speech, owned.lexeme)}`));
  if (typ.classes !== '0') {
    const kinds = CLASS_NAMES[typ.classes].map((name, i) => {
      const some = nounIds.filter((id) => classOf(speech, id) === i + 1).slice(0, 3).map((id) => called(speech, id));
      return `class ${i + 1}, ${name}${some.length > 0 ? ` (${some.join(', ')})` : ''}`;
    });
    nounText.push(`Nouns fall into ${typ.classes} classes: ${kinds.join('; ')}.`);
  }
  add('nouns', 'Nouns', { text: nounText, tables: nounTables });

  const verbText: string[] = [];
  const verbTables: SketchTable[] = [];
  if ([...marks].some((x) => x.startsWith('v.'))) {
    for (const id of pair(verbs)) {
      verbTables.push(table(paradigm(speech, id, 'v'), called(speech, id)));
      const rest = unfinished(speech, id);
      if (rest.length > 0) verbTables.push({ caption: `Other forms of ${called(speech, id)}`, columns: rest.map((x) => x.label), rows: [{ label: '', cells: rest.map((x) => x.form) }] });
    }
  } else verbText.push('Verbs have no endings.');
  add('verbs', 'Verbs', { text: verbText, tables: verbTables });

  const adjective = ['big', 'good', 'white', 'old', 'new'].map((x) => speech.word(x)).find((x) => x >= 0);
  if (adjective !== undefined && (typ.agree === 'yes' || marks.has('adj.cls'))) {
    const p = paradigm(speech, adjective, 'adj');
    if (p.rows.length * p.columns.length > 1) add('adjectives', 'Adjectives', { text: ['Adjectives change with their noun.'], tables: [table(p, called(speech, adjective))] });
  }

  const patterns: string[] = [];
  for (const d of DERIVATIONS) {
    const affix = g.affixes[d.id];
    if (!affix) continue;
    const pos = d.from.find((p) => p === 'n' || p === 'v' || p === 'adj') as Kind | undefined;
    const base = pos ? (pos === 'n' ? nounIds : pos === 'v' ? verbIds : speech.living('adj'))[pos === 'n' ? 5 : 0] : undefined;
    if (base === undefined) continue;
    const src = sourceOf(speech, speech.lexeme(affix.morph), affix.fused);
    patterns.push(`${upper(d.gloss)}: ${called(speech, base)} gives ${star(attach(speech, speech.form(base), affix))}${src ? `; the ${affix.side === 'suffix' ? 'ending' : 'beginning'} was once ${star(src.form)} "${src.meaning}", and has been bound since ${affix.fused}` : ''}.`);
  }
  add('words', 'Making words', { text: patterns });

  const env = { speech, g, typ, habits: habitsOf(speech), register: 0, known: new Set<string>(), figures: false } as unknown as Env;
  const count = (n: number): string => {
    const words = numberWords(env, n);
    return `${n} is ${words.map((w) => star(w.stem ?? speech.form(w.lexeme))).join(' ')}${words.length > 1 ? ` (${words.map((w) => w.gloss).join(' ')})` : ''}`;
  };
  const base = Number(typ.base);
  add('numbers', 'Numbers', { text: [`People count in ${{ 5: 'fives', 10: 'tens', 12: 'twelves', 20: 'twenties', 60: 'sixties' }[base] ?? `groups of ${base}`}.`, `${[1, 2, 3, base, base + 3, 3 * base + 2].map(count).join('; ')}.`] });

  add('origins', 'Where the endings come from', {
    origins: g.slots.flatMap((slot) => slot.exponents.filter((e) => e.morph >= 0).map((e) => origin(speech, slot, e, slot.pos === 'v' ? verbIds : slot.pos === 'n' ? nounIds : speech.living('adj').slice(0, 20)))),
  });
  add('odd', 'What is odd', { text: oddities(speech, nouns, verbs) });
  return { lect: speech.lect, year: speech.year, sections };
}
