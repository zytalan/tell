/**
 * What would follow. While the player still hesitates over an equation the desk can already show what it would do: which
 * sound each sign would get, which other words could then be read and what they resemble, and what stands against it. And
 * before the winter: which words of the last speaker would settle most.
 *
 * All of it is plain arithmetic on the notebook, without any search, so that it answers while one looks.
 */
import { clamp01, dlog } from '../kernel/index.ts';
import { concept, hasConcept, TOPICS } from '../tongue/concepts/index.ts';
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { commonness } from './common.ts';
import type { Entry } from './lexis.ts';
import type { Shown } from './pictures.ts';
import type { Evidence, KnownId, MoundId, Notebook, TypeId } from './types.ts';

/** An equation before anybody has written it down. */
export interface Trial {
  /** A word of the texts, its types joined by '-'. */
  word: string;
  known?: KnownId;
  mound?: MoundId;
}

/** What one is reminded of by a word half read. */
export interface Echo {
  known?: KnownId;
  mound?: MoundId;
  /** How alike they sound, 0..1. */
  alike: number;
}

export interface Following {
  /** Sign by sign what the equation would make it say; no form where the word of today has nothing to match it, as at an ending. */
  signs: { type: TypeId; form?: Form; had?: Form; agrees?: boolean }[];
  /** Words that could then be read, by how often they occur: what each sign says, null where that is still unknown, and what it sounds like. */
  opens: { word: string; count: number; sounds: (Form | null)[]; like?: Echo }[];
  /** Words of the notebook that no longer fit, and the signs that part them. */
  breaks: { word: string; type: TypeId; had: Form; would: Form }[];
  /** In plain words, the strongest first. */
  for: string[];
  against: string[];
}

const vowel = (c: number): boolean => has(c & SEG_MASK, 'syllabic');

/** Main consonant and vowel of a stretch of sounds; 0 where there is none. */
function core(f: Form): [number, number] {
  let c = 0, v = 0;
  for (let i = 0; i < f.length; i++) {
    const id = f.charCodeAt(i) & SEG_MASK;
    if (vowel(id)) v ||= id & ~3;
    else c ||= id;
  }
  return [c, v];
}

const near = (a: number, b: number): number => (a === 0 && b === 0 ? 1 : a === 0 || b === 0 ? 0.35 : clamp01(1 - 1.6 * distance(a, b)));

/** How alike two stretches sound, 0..1. The consonant says more than the vowel, which every language bends. */
export function alikeSounds(a: Form, b: Form): number {
  const [c, v] = core(a), [d, w] = core(b);
  return c === 0 && d === 0 ? near(v, w) : 0.65 * near(c, d) + 0.35 * near(v, w);
}

/** Price of a stretch for one sign. Few sounds a sign: letters. More: syllables. */
function price(f: Form, start: number, end: number, letters: boolean): number {
  const n = end - start;
  if (n === 0) return letters ? 2.6 : 2.2;
  const v = (i: number): boolean => vowel(f.charCodeAt(i));
  if (n === 1) return letters ? 0 : v(start) ? 0.35 : 0.9;
  if (n === 2) return !v(start) && v(start + 1) ? (letters ? 1.1 : 0) : v(start) && !v(start + 1) ? (letters ? 1.6 : 0.8) : 1.5;
  if (n === 3) return !v(start) && v(start + 1) && !v(start + 2) ? (letters ? 3 : 1.1) : 2.2;
  return 9;
}

/**
 * Deals the sounds of a word out to signs, in the cheapest way. What the signs are already believed to say pulls the cuts
 * to where they agree. Signs may be left over before (one) and behind (three): beginnings and endings of the old word.
 */
export function deal(form: Form, had: readonly (Form | undefined)[]): (Form | undefined)[] {
  const n = had.length, m = form.length;
  const letters = m < 1.35 * n;
  const W = m + 1;
  const cost = new Float64Array((n + 1) * W).fill(1e9);
  const from = new Int32Array((n + 1) * W).fill(-1);
  for (let a = 0; a <= Math.min(1, n - 1); a++) cost[a * W] = a * 1.8;
  for (let a = 0; a < n; a++)
    for (let b = 0; b <= m; b++) {
      const c = cost[a * W + b]!;
      if (c >= 1e9) continue;
      for (let k = 0; k <= 3 && b + k <= m; k++) {
        const said = had[a];
        const x = c + price(form, b, b + k, letters) + (said === undefined ? 0 : 4 * (1 - (k === 0 ? 0 : alikeSounds(form.slice(b, b + k), said))));
        const at = (a + 1) * W + b + k;
        if (x < cost[at]!) [cost[at], from[at]] = [x, b];
      }
    }
  let end = n, best = 1e9;
  // An ending is common, but the word should fill its signs as far as it can.
  for (let a = Math.max(1, n - 3); a <= n; a++) {
    const x = cost[a * W + m]! + (n - a) * 1.1;
    if (x < best) [best, end] = [x, a];
  }
  const out = new Array<Form | undefined>(n).fill(undefined);
  let b = m;
  for (let a = end; a > 0 && from[a * W + b]! >= 0; a--) {
    const f = from[a * W + b]!;
    out[a - 1] = b > f ? form.slice(f, b) : undefined;
    b = f;
  }
  return out;
}

/** How alike a word read sign by sign is to a word one knows, 0..1; unread signs pass, but count against it. */
function resembles(sounds: readonly (Form | null)[], form: Form): number {
  const cut = deal(form, sounds.map((s) => s ?? undefined));
  let sum = 0, used = 0;
  sounds.forEach((s, i) => {
    const c = cut[i];
    if (c === undefined) sum += s === null ? 0.3 : 0.15;
    else if (s === null) sum += 0.3;
    else sum += alikeSounds(s, c);
    if (c !== undefined) used += c.length;
  });
  return (sum / sounds.length) * Math.min(1, used / Math.max(1, form.length));
}

export interface Ground {
  e: Evidence;
  entries: readonly Entry[];
  /** What the pictures beside words show. */
  shown: ReadonlyMap<string, Shown>;
  /** Name of a type as the sign list has it. */
  name: (t: TypeId) => string;
  /** How a form is written for the reader. */
  say: (f: Form) => string;
}

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const nameOf = (means: string): string => means.replace(/^f:/, '').replace(/-/g, ' ');
const typesOf = (key: string): TypeId[] => key.split('-').map(Number);

/** The word an equation speaks of, as the last speaker or a notebook has it. */
const formOf = (e: Evidence, q: Trial): Form | undefined => (q.known !== undefined ? e.words[q.known]?.form : q.mound !== undefined ? e.mounds.find((m) => m.id === q.mound)?.name : undefined);

export function whatFollows(g: Ground, n: Notebook, q: Trial): Following {
  const { e, entries } = g;
  const out: Following = { signs: [], opens: [], breaks: [], for: [], against: [] };
  const form = formOf(e, q);
  if (form === undefined || q.word === '') return out;
  const types = typesOf(q.word);
  const said = (t: TypeId): Form | undefined => {
    const v = n.values.get(t)?.value;
    return v?.t === 'sound' ? v.form : undefined;
  };
  const cut = deal(form, types.map(said));
  const would = new Map<TypeId, Form>();
  types.forEach((type, i) => {
    const [f, had] = [cut[i], said(type)];
    const agrees = f !== undefined && had !== undefined ? alikeSounds(f, had) >= 0.6 : undefined;
    out.signs.push({ type, ...(f === undefined ? {} : { form: f }), ...(had === undefined ? {} : { had }), ...(agrees === undefined ? {} : { agrees }) });
    if (f !== undefined && !would.has(type)) would.set(type, f);
  });

  // What speaks for it and against it.
  const same = out.signs.filter((s) => s.agrees === true), other = out.signs.filter((s) => s.agrees === false);
  if (same.length > 0) out.for.push(`${same.map((s) => g.name(s.type)).join(', ')} would say what ${same.length === 1 ? 'it says' : 'they say'} already`);
  if (other.length > 0) out.against.push(...other.map((s) => `${g.name(s.type)} is taken for ${g.say(s.had!)} so far, here it would be ${g.say(s.form!)}`));
  const twice = types.filter((t, i) => types.indexOf(t) < i && cut[i] !== undefined && would.has(t) && alikeSounds(cut[i]!, would.get(t)!) < 0.6);
  for (const t of new Set(twice)) out.against.push(`${g.name(t)} stands twice in the word and would say two different things`);
  const picture = g.shown.get(q.word);
  const means = q.known !== undefined ? e.words[q.known]!.means : undefined;
  if (picture && means !== undefined) {
    const uses = picture.beside.reduce((a, b) => a + b.n, 0);
    const p = picture.means.get(means) ?? 0;
    const top = [...picture.means].sort((a, b) => b[1] - a[1])[0];
    if (p > 0.15) out.for.push(`stands ${times(uses)} before a picture that may be: ${nameOf(means)}`);
    else if (top && top[1] > 0.3) out.against.push(`stands ${times(uses)} before a picture that looks like ${nameOf(top[0])}, not like ${nameOf(means)}`);
  }
  const here = entries.find((x) => x.key === q.word);
  if (q.mound !== undefined && here) {
    const at = here.mounds.get(q.mound) ?? 0;
    (at * 2 >= here.count ? out.for : out.against).push(at === 0 ? `never found on that mound, though ${times(here.count)} elsewhere` : `${at} of its ${here.count} uses are from that mound`);
  }
  const taken = n.equations.find((x) => x.word !== q.word && ((q.known !== undefined && x.known === q.known) || (q.mound !== undefined && x.mound === q.mound)));
  if (taken) {
    const theirs = typesOf(taken.word);
    const shared = theirs.filter((t) => types.includes(t)).length;
    if (shared * 2 < Math.min(theirs.length, types.length)) out.against.push(`the same word is already matched with ${theirs.map(g.name).join(' ')}`);
  }

  // Words that rest on signs which would now say something else.
  const equated = new Set(n.equations.filter((x) => x.word !== q.word).map((x) => x.word));
  for (const s of other) for (const x of entries) if (equated.has(x.key) && x.types.includes(s.type)) out.breaks.push({ word: x.key, type: s.type, had: s.had!, would: s.form! });
  if (out.breaks.length > 0) out.against.push(`${new Set(out.breaks.map((b) => b.word)).size} matched words would no longer fit`);

  // Words that become readable: the new sounds together with those one has.
  const fresh = new Set([...would.keys()].filter((t) => said(t) === undefined));
  const readable = entries
    .filter((x) => x.key !== q.word && x.types.some((t) => fresh.has(t)))
    .map((x) => ({ x, sounds: x.types.map((t) => would.get(t) ?? said(t) ?? null) }))
    .filter(({ sounds }) => { const k = sounds.filter((s) => s !== null).length; return k === sounds.length || (sounds.length >= 3 && k >= 2 && k * 3 >= sounds.length * 2); })
    .sort((a, b) => b.x.count * b.sounds.filter((s) => s !== null).length - a.x.count * a.sounds.filter((s) => s !== null).length || (a.x.key < b.x.key ? -1 : 1))
    .slice(0, 24);
  for (const { x, sounds } of readable) {
    let like: Echo | undefined;
    const full = sounds.reduce((a, s) => a + (s?.length ?? 2), 0);
    const consider = (f: Form, w: Omit<Echo, 'alike'>, worth: number): void => {
      if (f.length > 1.7 * full + 1 || f.length * 2.2 < full - 1) return;
      const alike = resembles(sounds, f) * worth;
      if (alike > (like?.alike ?? 0.62)) like = { ...w, alike };
    };
    const pictured = g.shown.get(x.key);
    // Two signs are like many words. Short ones are worth mentioning only where a picture says the same.
    if (x.types.length >= 3 || pictured)
      for (const w of e.words) consider(w.form, { known: w.id }, (x.types.length >= 3 ? 1 : 0.8) * (pictured ? ((pictured.means.get(w.means) ?? 0) > 0.15 ? 1.25 : 0.8) : 1));
    for (const m of e.mounds) if (m.name !== undefined && (x.mounds.get(m.id) ?? 0) * 2 >= x.count) consider(m.name, { mound: m.id }, 1);
    out.opens.push({ word: x.key, count: x.count, sounds, ...(like ? { like: { ...like, alike: clamp01(like.alike) } } : {}) });
  }
  const alike = out.opens.filter((o) => o.like);
  if (alike.length > 0) out.for.push(`${alike.length} other ${alike.length === 1 ? 'word' : 'words'} would sound like a word one knows`);
  return out;
}

/** A thing to ask the last speaker about: what it seems to be, the sign that shows it, the words written beside it. */
export interface Question {
  means: string;
  picture: TypeId;
  words: string[];
  uses: number;
  /** In uses of signs that would get a sound, for comparing one question with another. */
  worth: number;
  why: string;
}

/**
 * What to ask in winter. First the names of the things in the pictures, since the written word is there already and waits for
 * its sound; then the topics whose words an archive is most likely to use. Words that were told already are not asked again.
 */
export function askFor(g: Ground, n: Notebook): { things: Question[]; topics: { topic: string; title: string; worth: number; why: string }[] } {
  const { e, entries } = g;
  const speaker = e.sources.find((s) => s.kind === 'speaker')?.id;
  const told = new Set(e.words.filter((w) => w.source === speaker).map((w) => w.means));
  const valued = new Set([...n.values].filter(([, v]) => v.hand === 'ink').map(([t]) => t));
  const count = new Map(entries.map((x) => [x.key, x.count]));
  const uses = new Map<TypeId, number>();
  for (const x of entries) for (const t of x.types) uses.set(t, (uses.get(t) ?? 0) + x.count);
  const things = new Map<string, Question>();
  for (const s of g.shown.values()) {
    const picture = s.beside[0];
    if (!picture) continue;
    const n_ = s.beside.reduce((a, b) => a + b.n, 0);
    // What signs the word would explain, each by how often it is used anywhere.
    const gain = typesOf(s.key).filter((t, i, all) => all.indexOf(t) === i && !valued.has(t)).reduce((a, t) => a + dlog(1 + (uses.get(t) ?? 0)), 0);
    for (const [means, p] of s.means) {
      if (p < 0.12 || told.has(means)) continue;
      const q = things.get(means) ?? things.set(means, { means, picture: picture.type, words: [], uses: 0, worth: 0, why: '' }).get(means)!;
      q.words.push(s.key);
      q.uses += n_;
      q.worth += p * gain * Math.min(2, 0.6 + 0.2 * (count.get(s.key) ?? 1));
    }
  }
  const first = [...things.values()].sort((a, b) => b.worth - a.worth || (a.means < b.means ? -1 : 1));
  for (const q of first) {
    q.words.sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) || (a < b ? -1 : 1));
    q.why = `the sign ${g.name(q.picture)} looks like it, and ${q.words.length === 1 ? 'a word stands' : `${q.words.length} words stand`} beside it ${times(q.uses)}`;
  }
  const shows = new Map(first.map((q) => [q.means, q.worth]));
  const topics = TOPICS.map((t) => {
    // An evening brings about eleven words with something to them and the better part of the list, the commonest first.
    const next = (from: readonly string[], n: number): string[] => from.filter((c) => hasConcept(c) && !told.has(c)).sort((a, b) => concept(b).freq - concept(a).freq || (a < b ? -1 : 1)).slice(0, n);
    const words = [...next(t.concepts, 11), ...next(t.more, 24)];
    const seen = words.filter((c) => shows.has(c));
    const worth = words.reduce((a, c) => a + 400 * commonness(c), 0) + seen.reduce((a, c) => a + shows.get(c)!, 0);
    return { topic: t.id, title: t.title, worth, why: seen.length > 0 ? `${seen.map(nameOf).join(', ')} ${seen.length === 1 ? 'stands' : 'stand'} in the pictures` : words.length === 0 ? 'nothing new' : `archives often speak of ${words.slice().sort((a, b) => commonness(b) - commonness(a)).slice(0, 3).map(nameOf).join(', ')}` };
  }).sort((a, b) => b.worth - a.worth || (a.topic < b.topic ? -1 : 1));
  return { things: first.slice(0, 22), topics };
}
