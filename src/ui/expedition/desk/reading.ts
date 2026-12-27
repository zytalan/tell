/**
 * What the notebook makes of the texts, and what a guess would make of them: values under signs, sounds and meanings under words,
 * the words of the lists cut up and laid under the signs. Plain arithmetic, quick enough to run while the hand moves.
 */
import { COMES_AS, isCounted } from '../../../desk/common.ts';
import { alikeSounds, deal, whatFollows, type Following, type Trial } from '../../../desk/follow.ts';
import type { Shown } from '../../../desk/pictures.ts';
import { called, english, isKind, KINDS_OF_WORDS } from '../../../desk/plain.ts';
import type { Evidence, Hand, KnownId, KnownWord, MoundId, Notebook, TextWord, TypeId, Value } from '../../../desk/types.ts';
import type { DeskView } from '../../../game/types.ts';
import { concept, CONCEPTS, hasConcept } from '../../../tongue/concepts/index.ts';
import { apply, bare, nameCase, scholar } from '../../../tongue/phon/index.ts';
import type { Form } from '../../../tongue/types.ts';
import { keyOf, times, typesOf, type Corpus, type Sum, type WordCard } from './corpus.ts';

/** The notebook as the tools of the desk want it. */
export function notebookOf(d: DeskView): Notebook {
  return {
    values: new Map(d.values.map(({ type, value, hand }) => [type, { value, hand }])),
    meanings: new Map(d.meanings.map(({ word, means, hand }) => [word, { means, hand }])),
    endings: new Map(d.endings.map(({ ending, does }) => [ending, does])),
    equations: d.equations,
    laws: d.laws,
    ...(d.pairs ? { pairs: d.pairs } : {}),
    joins: d.joins,
    facts: d.facts,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------------------------

export interface Cell {
  type: TypeId;
  value?: Value;
  hand?: Hand;
  /** It is only being tried. */
  trial?: true;
}

export interface Read {
  cells: Cell[];
  /** The sounds one has, with gaps where a sign is silent. */
  sounds: (Form | null)[];
  /** Every sign has a value. */
  complete: boolean;
  /** What it means, in English; and whether that says no more than what kind of word it is: a number, or a name. */
  means?: string;
  kind?: 'number' | 'name';
  /** The name of a mound. */
  name?: Form;
  /** In which hand it stands there that it means this, or is the name of that. */
  hand?: Hand;
  number?: number;
  /** Something in it is only being tried. */
  trial: boolean;
}

/** Sounds that are being tried, over those of the notebook. */
export type Tried = ReadonlyMap<TypeId, Form>;

export interface Believed {
  e: Evidence;
  n: Notebook;
  equated: ReadonlyMap<string, Notebook['equations'][number]>;
  tried?: Tried;
  /** The equation that is being tried. */
  trial?: Trial;
}

export const believed = (e: Evidence, n: Notebook, trial?: Trial, tried?: Tried): Believed => ({ e, n, equated: new Map(n.equations.map((q) => [q.word, q])), ...(trial ? { trial } : {}), ...(tried ? { tried } : {}) });

export function readWord(w: Pick<TextWord, 'types' | 'figure'>, b: Believed): Read {
  const { n, e } = b;
  const out: Read = { cells: [], sounds: [], complete: w.types.length > 0, trial: false };
  let number = 0;
  let figures = 0;
  let meant: string | undefined;
  for (const type of w.types) {
    const tried = b.tried?.get(type);
    const v = type < 0 ? undefined : n.values.get(type);
    if (tried !== undefined) {
      out.cells.push({ type, value: { t: 'sound', form: tried }, trial: true });
      out.sounds.push(tried);
      out.trial = true;
      continue;
    }
    out.cells.push(v ? { type, value: v.value, hand: v.hand } : { type });
    out.sounds.push(v?.value.t === 'sound' ? v.value.form : null);
    if (!v) out.complete = false;
    else if (v.value.t === 'num') [number, figures] = [number + v.value.n, figures + 1];
    else if (v.value.t === 'word') meant ??= english(v.value.means);
    else if (v.value.t === 'class') meant ??= `(${v.value.field})`;
  }
  if (figures > 0 && figures === w.types.length) {
    out.number = number;
    return out;
  }
  // What is being tried goes before what stands in the notebook.
  const key = keyOf(w.types), trying = b.trial?.word === key ? b.trial : undefined, said = trying ? undefined : n.meanings.get(key), equated = trying || said ? undefined : b.equated.get(key);
  const eq = trying ?? equated, hand = said?.hand ?? equated?.hand;
  if (said) {
    out.means = english(said.means);
    if (isKind(said.means)) out.kind = said.means === 'number' ? 'number' : 'name';
  } else if (eq?.known !== undefined && e.words[eq.known]) out.means = english(e.words[eq.known]!.means);
  else if (eq?.mound !== undefined) out.name = e.mounds.find((m) => m.id === eq.mound)?.name ?? '';
  else if (meant !== undefined) out.means = meant;
  if (hand) out.hand = hand;
  if (trying) out.trial = true;
  return out;
}

/** What stands for a word in a translation. Somebody's name is left as it sounds, as far as one can say how. */
export function translated(r: Read): string | undefined {
  if (r.number !== undefined) return String(r.number);
  if (r.name !== undefined) return nameCase(r.name);
  const sound = r.kind === 'name' ? soundOf(r) : undefined;
  return sound === undefined ? r.means : nameCase(sound);
}

/** All sounds of a word that has all of them. */
export const soundOf = (r: Read): Form | undefined => (r.complete && r.sounds.length > 0 && r.sounds.some((s) => s !== null) ? r.sounds.map((s) => s ?? '').join('') : undefined);

/** Letters under a sign. */
export function written(v: Value): string {
  switch (v.t) {
    case 'sound':
      return scholar(v.form);
    case 'word':
      return english(v.means);
    case 'class':
      return `(${v.field})`;
    case 'num':
      return String(v.n);
    case 'divider':
      return '|';
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The words of the lists under the signs
// ---------------------------------------------------------------------------------------------------------------

export interface Candidate {
  known?: KnownId;
  mound?: MoundId;
  source?: number;
  form: Form;
  means?: string;
  /** Other meanings that were told for the same word. */
  also?: string[];
  /** What each sign would get of it; nothing at an ending. */
  cut: (Form | undefined)[];
  /** For each sign: it says so already, it says something else, or it says nothing yet. */
  fits: ('same' | 'other' | 'new' | 'none')[];
  /** How well it goes with what the signs say already, 0..1, and how many of them have a say. */
  alike: number;
  of: number;
}

const SAME = 0.6;

function laid(form: Form, types: readonly TypeId[], n: Notebook): Pick<Candidate, 'cut' | 'fits' | 'alike' | 'of'> {
  const had = types.map((t) => {
    const v = n.values.get(t)?.value;
    return v?.t === 'sound' ? v.form : undefined;
  });
  const plain = bare(form);
  const cut = deal(plain, had);
  let sum = 0;
  let of = 0;
  let told = 0;
  const fits = cut.map((f, i): Candidate['fits'][number] => {
    const h = had[i];
    if (f !== undefined) told += f.length;
    if (h === undefined) return f === undefined ? 'none' : 'new';
    of++;
    const a = f === undefined ? 0 : alikeSounds(f, h);
    sum += a;
    return f === undefined ? 'none' : a >= SAME ? 'same' : 'other';
  });
  const share = of / types.length;
  const alike = of === 0 ? 0 : (sum / of) * (0.5 + 0.5 * share) * Math.min(1, told / Math.max(1, plain.length));
  return { cut, fits, alike, of };
}

/** One word of the lists, or the name of a mound, under a word of the texts. */
export function candidate(e: Evidence, n: Notebook, key: string, q: { known?: KnownId; mound?: MoundId }): Candidate | undefined {
  const w = q.known === undefined ? undefined : e.words[q.known];
  const form = w?.form ?? e.mounds.find((m) => m.id === q.mound)?.name;
  if (form === undefined || form === '') return undefined;
  return { ...q, ...(w ? { source: w.source, means: w.means } : {}), form, ...laid(form, typesOf(key), n) };
}

/** Lists in the order in which one asks them: the last speaker first. */
const bySource = (e: Evidence) => (a: Candidate, b: Candidate): number => {
  const rank = (c: Candidate): number => (c.source === undefined ? 99 : e.sources[c.source]?.kind === 'speaker' ? -1 : c.source);
  return rank(a) - rank(b) || (a.known ?? 0) - (b.known ?? 0);
};

/** It cannot be laid under so many signs: too short for most of them, or too long for all. */
export const illLaid = (c: Candidate): boolean => c.cut.filter((x) => x === undefined).length * 2 >= c.cut.length || c.cut.some((x) => x !== undefined && x.length > 3) || c.cut.reduce((a, x) => a + (x?.length ?? 0), 0) < bare(c.form).length;

/**
 * All words that were told for some meanings, cut up under the signs of this word: those of the first meaning first, but before them
 * those that agree with what the signs say already, and last those that cannot be laid under them.
 */
export function candidatesFor(e: Evidence, n: Notebook, key: string, ...means: readonly string[]): Candidate[] {
  const order = bySource(e);
  const rank = (c: Candidate): number => (illLaid(c) ? 9 : c.of === 0 ? 1 : 1 - Math.round(c.alike * 4) / 4);
  const list = e.words
    .flatMap((w) => (means.includes(w.means) ? (candidate(e, n, key, { known: w.id }) ?? []) : []))
    .sort((a, b) => rank(a) - rank(b) || means.indexOf(a.means!) - means.indexOf(b.means!) || order(a, b));
  // Who has one word for the jar and the pot has said it twice.
  const first = new Map<string, Candidate>();
  for (const c of list) {
    const k = `${c.source}/${c.form}`;
    const had = first.get(k);
    if (!had) first.set(k, c);
    else if (had.means !== c.means && !had.also?.includes(c.means!)) had.also = [...(had.also ?? []), c.means!];
  }
  return [...first.values()];
}

/** The names of mounds that can be laid under a word. */
export const candidatesOf = (e: Evidence, n: Notebook, key: string, mounds: readonly MoundId[]): Candidate[] => mounds.flatMap((mound) => candidate(e, n, key, { mound }) ?? []).filter((c) => !illLaid(c));

/**
 * Words one knows that sound like what one can read of this word. With few signs read many do, so what stands beside figures counts
 * for things that are counted, and a picture beside it for what it shows.
 */
export function soundsLike(e: Evidence, n: Notebook, w: Pick<WordCard, 'key' | 'types' | 'count' | 'beforeFigure' | 'mounds'>, shown: ReadonlyMap<string, Shown>, most = 6): Candidate[] {
  const read = w.types.filter((t) => n.values.get(t)?.value.t === 'sound').length;
  if (read === 0 || (read === 1 && w.types.length > 2)) return [];
  const counted = w.beforeFigure * 2 > w.count;
  const picture = shown.get(w.key);
  const out: { c: Candidate; worth: number }[] = [];
  const see = (c: Candidate | undefined, bonus: number): void => {
    if (!c || c.alike < 0.34 || c.fits.includes('other')) return;
    // A word much longer than its signs can carry is another word.
    if (c.cut.every((x) => x === undefined)) return;
    out.push({ c, worth: c.alike * bonus });
  };
  for (const k of e.words) {
    const hint = (picture && (picture.means.get(k.means) ?? 0) > 0.1 ? 1.4 : 1) * (counted ? (isCounted(k.means) ? 1.12 : 0.92) : 1);
    see(candidate(e, n, w.key, { known: k.id }), hint);
  }
  for (const m of e.mounds) if (m.name) see(candidate(e, n, w.key, { mound: m.id }), (w.mounds.get(m.id) ?? 0) * 2 >= w.count ? 1.15 : 0.6);
  return out.sort((a, b) => b.worth - a.worth || (a.c.known ?? 1e6) - (b.c.known ?? 1e6)).slice(0, most).map((x) => x.c);
}

// ---------------------------------------------------------------------------------------------------------------
// What follows
// ---------------------------------------------------------------------------------------------------------------

/** What a picture may stand for once one has said what it shows: a jar also for what is brought in jars. */
export const standsFor = (means: string): [string, number][] => [[means, 0.6], ...(COMES_AS[means] ?? []).map((m): [string, number] => [m, 0.2])];

/** What the pictures beside words show, as far as the player has said it or has asked the student: nobody else is asked. */
export function shownIn(c: Corpus, n: Notebook, seen: ReadonlyMap<TypeId, ReadonlyMap<string, number>>): Map<string, Shown> {
  const out = new Map<string, Shown>();
  for (const w of c.list) {
    if (w.beside.size === 0) continue;
    const beside = [...w.beside].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([type, k]) => ({ type, n: k }));
    const all = beside.reduce((a, b) => a + b.n, 0);
    const means = new Map<string, number>();
    const each = beside.map(({ type, n: k }) => {
      const v = n.values.get(type)?.value;
      const list: Iterable<[string, number]> = v?.t === 'word' ? standsFor(v.means) : (seen.get(type) ?? []);
      const own = new Map([...list].filter(([, p]) => p > 0.04));
      for (const [m, p] of own) means.set(m, (means.get(m) ?? 0) + (p * k) / all);
      return { n: k, means: own };
    });
    // What the page offers it does not hold against the word when it is taken.
    for (const [m, p] of means) means.set(m, Math.max(p, 0.16));
    if (means.size > 0) out.set(w.key, { key: w.key, beside, means, each });
  }
  return out;
}

export interface Consequence extends Following {
  /** Signs that would get a sound for the first time. */
  fresh: number;
  /** Other words of which every sign would then have a sound, and which had not before. */
  open: number;
  /** The five that would sound most like something one knows. */
  best: Following['opens'];
}

/** The other words a guess would open, and what stands against it. */
export function follow(c: Corpus, e: Evidence, n: Notebook, shown: ReadonlyMap<string, Shown>, trial: Trial, name: (t: TypeId) => string): Consequence {
  const f = whatFollows({ e, entries: c.list, shown, name, say: scholar }, n, trial);
  const had = (t: TypeId): boolean => n.values.get(t)?.value.t === 'sound';
  const gets = new Set(f.signs.flatMap((s) => (s.form !== undefined ? [s.type] : [])));
  const fresh = new Set([...gets].filter((t) => !had(t)));
  let open = 0;
  for (const w of c.list) if (w.key !== trial.word && w.types.length > 1 && w.types.some((t) => fresh.has(t)) && w.types.every((t) => gets.has(t) || had(t))) open++;
  const best = f.opens
    .filter((o) => o.like)
    .sort((a, b) => b.like!.alike * (1 + Math.min(4, b.count) / 8) - a.like!.alike * (1 + Math.min(4, a.count) / 8))
    .slice(0, 5);
  return { ...f, fresh: fresh.size, open, best };
}

/** What a set of new sounds would open, for a value typed under one sign: the same question without an equation. */
export function opened(c: Corpus, e: Evidence, n: Notebook, tried: Tried, most = 6): { word: string; count: number; sounds: (Form | null)[]; like?: Candidate }[] {
  const with_: Notebook = { ...n, values: new Map([...n.values, ...[...tried].map(([t, form]) => [t, { value: { t: 'sound', form } as Value, hand: 'pencil' as Hand }] as const)]) };
  const empty = new Map<string, Shown>();
  return c.list
    .filter((w) => w.types.length > 1 && w.types.some((t) => tried.has(t)))
    .map((w) => {
      const sounds = w.types.map((t) => { const v = with_.values.get(t)?.value; return v?.t === 'sound' ? v.form : null; });
      return { w, sounds, read: sounds.filter((s) => s !== null).length };
    })
    .filter((x) => x.read >= 2)
    .sort((a, b) => b.read / b.w.types.length - a.read / a.w.types.length || b.w.count - a.w.count)
    .slice(0, 40)
    .map(({ w, sounds }) => {
      const like = soundsLike(e, with_, w, empty, 1)[0];
      return { word: w.key, count: w.count, sounds, ...(like && like.alike > 0.62 ? { like } : {}) };
    })
    .sort((a, b) => (b.like?.alike ?? 0) - (a.like?.alike ?? 0) || b.count - a.count)
    .slice(0, most);
}

// ---------------------------------------------------------------------------------------------------------------
// Meanings
// ---------------------------------------------------------------------------------------------------------------

export interface Meaning {
  means: string;
  en: string;
  /** Lists that have a word for it. */
  lists: number;
}

let all: { means: string; en: string; low: string }[] | undefined;
/** All that a word can be said to mean, and what kinds of words there are besides: names and numbers. */
const every = (): NonNullable<typeof all> =>
  (all ??= [...CONCEPTS.map((c) => ({ means: c.id, en: c.en.s, low: c.en.s.toLowerCase() })), ...KINDS_OF_WORDS.map((means) => ({ means, en: called(means), low: called(means) }))]);

const listsWith = (words: readonly KnownWord[]): Map<string, Set<number>> => {
  const out = new Map<string, Set<number>>();
  for (const w of words) (out.get(w.means) ?? out.set(w.means, new Set()).get(w.means)!).add(w.source);
  return out;
};
const lists = new WeakMap<readonly KnownWord[], Map<string, Set<number>>>();
export function listsOf(e: Evidence): Map<string, Set<number>> {
  let m = lists.get(e.words);
  if (!m) lists.set(e.words, (m = listsWith(e.words)));
  return m;
}

/** Meanings that begin with what was typed, those that somebody has a word for first. */
export function findMeanings(e: Evidence, typed: string, most = 8): Meaning[] {
  const q = typed.trim().toLowerCase();
  if (q === '') return [];
  const told = listsOf(e);
  return every()
    .flatMap((c) => {
      const at = c.low === q ? 0 : c.low.startsWith(q) ? 1 : c.low.includes(` ${q}`) ? 2 : q.length >= 3 && c.low.includes(q) ? 3 : -1;
      return at < 0 ? [] : [{ means: c.means, en: c.en, lists: told.get(c.means)?.size ?? 0, at }];
    })
    .sort((a, b) => (a.at === 0 ? 0 : 1) - (b.at === 0 ? 0 : 1) || (a.lists > 0 ? 0 : 1) - (b.lists > 0 ? 0 : 1) || a.at - b.at || b.lists - a.lists || a.en.length - b.en.length)
    .slice(0, most)
    .map(({ at: _, ...x }) => x);
}

/** Things of the same kind that somebody has a word for: whoever finds no word for a cow asks for the ox. */
export function kindred(e: Evidence, means: string, most = 6): Meaning[] {
  if (!hasConcept(means)) return [];
  const { field, pos } = concept(means);
  const drift = new Set((concept(means).drift ?? []).map(([m]) => m));
  const told = listsOf(e);
  return CONCEPTS.filter((c) => c.id !== means && c.pos === pos && c.field === field && told.has(c.id))
    .map((c) => ({ means: c.id, en: c.en.s, lists: told.get(c.id)!.size, near: drift.has(c.id) || (c.drift ?? []).some(([m]) => m === means) ? 1 : 0, freq: c.freq }))
    .sort((a, b) => b.near - a.near || b.lists - a.lists || b.freq - a.freq)
    .slice(0, most)
    .map(({ means: m, en, lists: l }) => ({ means: m, en, lists: l }));
}

/** Why some meanings are worth trying for a word. */
export interface Reason {
  /** Completes "If it is …". */
  says: string;
  /** The picture beside it, if that is the reason. */
  picture?: TypeId;
  /** The likeliest first. */
  means: string[];
}

/** The word for a number. */
const numeral = (n: number): string | undefined => CONCEPTS.find((c) => c.value === n && c.pos === 'num')?.id;

/**
 * Reasons to try a meaning: what the picture beside the word shows, that it stands before a sum, that the figure beside it is always
 * the same, or never passes what a year has of months or a month of days.
 */
export function reasonsFor(c: Corpus, w: WordCard, shown: ReadonlyMap<string, Shown>, sums: ReadonlyMap<number, readonly Sum[]>, figure: (text: number, word: number) => number | undefined): Reason[] {
  const out: Reason[] = [];
  const s = shown.get(w.key);
  const pictured = s ? [...s.means].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m]) => m) : [];
  if (pictured.length > 0) out.push({ says: 'what the sign beside it shows', picture: s!.beside[0]!.type, means: pictured });
  let total = 0;
  const after: number[] = [];
  const near: number[] = [];
  for (const u of w.uses) {
    const t = c.texts[u.text]!;
    // "Total, 36", but also "total, sheep, 36".
    const next = [1, 2].map((k) => u.word + k).find((k) => t.words[k]?.figure);
    if (next !== undefined && sums.get(u.text)?.some((x) => x.at === next && x.off === 0)) total++;
    const n = next === u.word + 1 ? figure(u.text, next) : undefined;
    if (n !== undefined) after.push(n);
    for (const k of [u.word + 1, u.word - 1]) {
      const n = t.words[k]?.figure ? figure(u.text, k) : undefined;
      if (n !== undefined) {
        near.push(n);
        break;
      }
    }
  }
  if (total > 0) out.push({ says: `the total: the figure after it is ${total === 1 ? '' : `${times(total)} `}the sum of those before`, means: ['f:total'] });
  const same = near.length >= 3 && near.length * 3 >= w.count * 2 && new Set(near).size === 1 ? numeral(near[0]!) : undefined;
  if (same !== undefined) out.push({ says: `the number: the figure beside it is always ${near[0]}`, means: [same] });
  if (after.length >= 4 && new Set(after).size >= 3) {
    const top = Math.max(...after);
    if (top <= 13) out.push({ says: `a month: no figure after it is higher than ${top}`, means: ['month'] });
    else if (top <= 31) out.push({ says: `a day: no figure after it is higher than ${top}`, means: ['day'] });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Laws
// ---------------------------------------------------------------------------------------------------------------

/** A sound of the texts as a list would have it, by the rules that were written down for it. A rule that cannot be read changes nothing. */
export function carried(form: Form, laws: Notebook['laws'], from: number, to: number): Form {
  let f = form;
  for (const l of laws) {
    if (l.from !== from || l.to !== to) continue;
    try {
      f = apply(l.rule, f);
    } catch {
      // It is shown in red where it was written.
    }
  }
  return f;
}
