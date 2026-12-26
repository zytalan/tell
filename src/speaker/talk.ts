/**
 * How an evening is put together: lines written by hand, each with the conditions under which it is true, drawn so that none
 * comes twice, and what has been said on the evenings before.
 *
 * A line is a string. `~ ` in front of it means that one sees or hears it, `> ` that the visitor says it; everything else is
 * said by the one who speaks. Words of the language are put in with `x.w('goat')`, which leaves a mark that is turned into
 * `{0}` when the line is finished.
 */
import { hash01, Rng } from '../kernel/index.ts';
import type { ConceptId } from '../history/types.ts';
import type { Clause, Utterance } from '../tongue/meaning.ts';
import { nameCase } from '../tongue/phon/index.ts';
import { codeHas, type SegmentFeature } from '../tongue/phon/features.ts';
import type { Form } from '../tongue/types.ts';
import { digits, ordinalWord, words as inWords } from '../text/english.ts';
import type { World } from '../world.ts';
import type { Land } from './land.ts';
import type { Life, Role, Soul, Temper } from './life.ts';
import type { Numbers } from './numbers.ts';
import { english, plural, type Facts, type Own, type Said } from './own.ts';
import { relicsOf, type Legacy } from './rhymes.ts';
import type { Story } from './story.ts';
import type { Evening, Line, NameTopic, Relic, Scene, TaughtSign, Told, When } from './types.ts';

// -- Marks in a line ------------------------------------------------------------------------------------------------------

const OPEN = '\uE000';
const MID = '\uE001';
const SHUT = '\uE002';
const NEXT = '\uE003';
const MARK = /\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002/g;

/** A word, or several that make a sentence, for the voice. `concept` is empty where it is not to be written down as the word for something. */
export const mark = (concept: ConceptId, ...forms: Form[]): string => OPEN + concept + MID + forms.join(NEXT) + SHUT;

/** In front of the number of a sentence that is to be written down as one. */
const WHOLE = '\u00A7';

/** All that is said about nothing but a word, without the word itself. */
export const strip = (raw: string): string => raw.replace(MARK, '').trim();

// -- What a line may depend on ---------------------------------------------------------------------------------------------

export type Say = string | readonly string[];
export type Remark = (x: X) => Say | false | undefined | null | 0;
export type WordRemark = (x: X, f: Facts) => Say | false | undefined | null | 0;
export interface Tagged<R> {
  temper: Temper;
  say: Say | R;
}
export type Shelf<R = Remark> = readonly (Say | R | Tagged<R>)[];

interface Tag {
  (say: Say): Tagged<never>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  <R extends (...a: any[]) => Say | false | undefined | null | 0>(say: R): Tagged<R>;
}
const tag = (temper: Temper): Tag => ((say: unknown) => ({ temper, say })) as Tag;
export const dry = tag('dry');
export const gentle = tag('gentle');
export const sly = tag('sly');
export const brusque = tag('brusque');
export const cheerful = tag('cheerful');
export const formal = tag('formal');

export const index = (w: When): number => (w.year - 1) * 6 + w.evening;

/** What has been said so far. It is worked out again from the evenings there were. */
export class Memory {
  used = new Set<string>();
  lines = new Set<string>();
  words = new Map<ConceptId, When>();
  missing: { concept: ConceptId; when: When }[] = [];
  topics = new Map<string, number>();
  sentences = new Map<string, number>();
  parts = new Map<number, number>();
  names = new Map<NameTopic, number>();
  sites = new Set<string>();
  signs: TaughtSign[] = [];
  threads = new Map<string, { step: number; when: When }>();
  heard = new Set<ConceptId>();
  sits = 0;
  readings = 0;
  lessons = 0;
  /** The evening on which the school notebook was left here, and how often it has been handed back since. */
  book?: When;
  handed = 0;
  /** What stands in it. */
  jotted = new Set<ConceptId>();
  /** What each drawing was taken for, by the visitor's name for the sign; nothing where they could make nothing of it. */
  shown = new Map<string, ConceptId | null>();
  /** What is only said and has come up by itself, since when, and how often it was asked for since. */
  rhymes = new Map<Relic, { since: When; asked: number }>();
  /** Sentences that have been given. */
  phrases = 0;
  evenings: Evening[] = [];

  copy(): Memory {
    const m = new Memory();
    m.used = new Set(this.used);
    m.lines = new Set(this.lines);
    m.words = new Map(this.words);
    m.missing = this.missing.slice();
    m.topics = new Map(this.topics);
    m.sentences = new Map(this.sentences);
    m.parts = new Map(this.parts);
    m.names = new Map(this.names);
    m.sites = new Set(this.sites);
    m.signs = this.signs.slice();
    m.threads = new Map(this.threads);
    m.heard = new Set(this.heard);
    m.sits = this.sits;
    m.readings = this.readings;
    m.lessons = this.lessons;
    if (this.book) m.book = this.book;
    m.handed = this.handed;
    m.jotted = new Set(this.jotted);
    m.shown = new Map(this.shown);
    m.rhymes = new Map(this.rhymes);
    m.phrases = this.phrases;
    m.evenings = this.evenings.slice();
    return m;
  }
}

/** Everything a line can ask about. */
export class X {
  readonly year: number;
  readonly age: number;
  readonly f: boolean;
  readonly She: string;
  readonly she: string;
  readonly her: string;
  readonly hers: string;
  readonly Hers: string;

  constructor(
    readonly me: Life,
    readonly own: Own,
    readonly land: Land,
    readonly numbers: Numbers,
    readonly when: When,
    readonly past: Memory,
    readonly rng: Rng,
    readonly story: Story,
    readonly world: World,
  ) {
    this.year = own.year + when.year - 1;
    this.age = me.age + when.year - 1;
    this.f = me.sex === 'f';
    this.She = this.f ? 'She' : 'He';
    this.she = this.f ? 'she' : 'he';
    this.her = this.f ? 'her' : 'him';
    this.hers = this.f ? 'her' : 'his';
    this.Hers = this.f ? 'Her' : 'His';
  }

  is(t: Temper): boolean {
    return this.me.temper === t || this.me.under === t;
  }

  /** A word of the language, to stand in a line; where there is none, what one says instead. */
  w(c: ConceptId): string {
    return this.own.has(c) ? mark(c, this.own.form(c)) : this.around(c);
  }
  /** Whether there is a word for all of these. */
  has(...cs: ConceptId[]): boolean {
    return cs.every((c) => this.own.has(c));
  }
  /** Something said in the language that is not the word for anything asked about. */
  say(...forms: Form[]): string {
    return mark('', ...forms);
  }
  sentence(s: Said): string {
    return mark('', ...s.map((w) => w.form));
  }
  /** Sentences that have been put into lines, for the notebook. */
  readonly phrases: { en: string; words: Said }[] = [];
  /** Something said in the language, with what it means, which can be written down. */
  phrase(en: string, ...us: (Utterance | Clause)[]): string {
    const words = this.own.say(us.map((u): Utterance => (u.t === 'clause' ? { t: 's', cs: [u] } : u)), this.me.key).flat();
    return mark(WHOLE + (this.phrases.push({ en, words }) - 1), ...words.map((w) => w.form));
  }
  /** The same for what is not made up on the spot. */
  quote(s: { en: string; words: Said }): string {
    return mark(WHOLE + (this.phrases.push(s) - 1), ...s.words.map((w) => w.form));
  }
  /** Whether any sound of a word has this about it. */
  sounds(form: Form, feature: SegmentFeature | 'F' | 'R' | 'H' | 'L' | 'long'): boolean {
    return [...form].some((ch) => codeHas(ch.charCodeAt(0), feature as Parameters<typeof codeHas>[1]));
  }

  // The same for the whole game, and different for the next person.
  chance(id: string, p: number): boolean {
    return Rng.of('trait', this.me.key, id).chance(p);
  }
  pick<T>(id: string, list: readonly T[]): T {
    return Rng.of('trait', this.me.key, id).pick(list);
  }
  num(id: string, lo: number, hi: number): number {
    return Rng.of('trait', this.me.key, id).between(lo, hi);
  }

  soul(key: string): Soul | undefined {
    return this.me.souls.find((s) => s.key === key);
  }
  one(role: Role): Soul | undefined {
    return this.me.souls.find((s) => s.role === role);
  }
  get ma(): Soul {
    return this.soul('mother')!;
  }
  get pa(): Soul {
    return this.soul('father')!;
  }
  get nana(): Soul | undefined {
    return this.soul('grandmother');
  }
  get gramps(): Soul | undefined {
    return this.soul('grandfather');
  }
  /** Whoever of the old ones there was. */
  get old(): Soul {
    return this.nana ?? this.gramps ?? this.ma;
  }
  get young(): Soul {
    return this.soul('young')!;
  }
  get mate(): Soul | undefined {
    return this.soul('spouse');
  }
  /** The brother or sister who went away. */
  get gone(): Soul | undefined {
    return this.me.souls.find((s) => (s.role === 'brother' || s.role === 'sister') && s.left !== undefined);
  }
  /** The one who died as a child. */
  get lost(): Soul | undefined {
    return this.me.souls.find((s) => (s.role === 'brother' || s.role === 'sister') && s.died > 0 && s.died - s.born < 15);
  }
  /** A brother or sister of whom one can tell things: older, stayed, grew up. */
  get sib(): Soul | undefined {
    return this.me.souls.find((s) => (s.role === 'brother' || s.role === 'sister') && s.older && s.left === undefined && s.died - s.born > 30);
  }
  get kids(): Soul[] {
    return this.me.souls.filter((s) => (s.role === 'son' || s.role === 'daughter') && s.died < 0);
  }
  /** Children who live elsewhere, and those who live near. */
  get away(): Soul | undefined {
    return this.kids.find((s) => s.left !== undefined);
  }
  get near(): Soul | undefined {
    return this.kids.find((s) => s.left === undefined);
  }
  get last(): Soul {
    return this.me.lastTalk;
  }
  /** The beasts of the village, the one that is talked about most first. */
  get beasts(): ConceptId[] {
    const order = Rng.of('trait', this.me.key, 'beasts');
    return this.land.herd.filter((c) => c !== 'cat').map((c, i) => ({ c, at: (c === 'goat' ? 0.7 : c === 'hen' || c === 'goose' ? 0.25 : 0.4) + order.fork(c).float() + i * 1e-6 })).sort((a, b) => b.at - a.at).map((q) => q.c);
  }
  herd(...cs: ConceptId[]): boolean {
    return cs.every((c) => this.land.herd.includes(c));
  }
  wild(...cs: ConceptId[]): boolean {
    return cs.every((c) => this.land.wild.includes(c));
  }
  grows(...cs: ConceptId[]): boolean {
    return cs.every((c) => this.land.crops.includes(c));
  }
  /** What the bread or the porridge is made of. */
  get corn(): ConceptId | undefined {
    return this.land.crops.find((c) => c !== 'bean' && c !== 'onion' && c !== 'flax');
  }
  get winter(): number {
    return this.when.year;
  }
  /** Whether there is a dog in this house, and what he is called: a word one can shout. */
  get dog(): boolean {
    return this.own.has('dog') && this.chance('dog', 0.62);
  }
  get dogName(): { concept: ConceptId; called: string } {
    const can = (['shadow', 'thief', 'ash', 'salt', 'beggar', 'smoke', 'crow', 'thunder', 'lord', 'guest', 'debt'] as ConceptId[]).filter((c) => this.own.has(c) && this.own.form(c).length <= 7);
    const concept = this.pick('dog-name', can.length > 0 ? can : ['black']);
    return { concept, called: nameCase(this.own.form(concept)) };
  }
  get cat(): boolean {
    return !this.dog && this.herd('cat');
  }
  /** What has come down to them and they do not know what it is. */
  get relics(): readonly Legacy[] {
    return relicsOf(this.world);
  }
  /** What these people do with their dead. */
  get burial(): string {
    return this.own.tongues.history.communities[this.own.comm]!.customs.burial;
  }
  /** What one says for something there is no word for. */
  around(c: ConceptId): string {
    return mark('', ...this.own.say([{ t: 'item', np: { t: 'np', head: { t: 'c', id: c }, num: 'sg' } }]).flat().map((w) => w.form));
  }
  /** "my brother Tasu" the first time in a game would be too much to track: with the name wherever it is not plain who is meant. */
  my(s: Soul): string {
    return `my ${this.kin(s)} ${s.called}`;
  }
  kin(s: Soul): string {
    return s.role === 'grandchild' ? (s.sex === 'f' ? 'granddaughter' : 'grandson') : s.role;
  }
  living(s: Soul | undefined): boolean {
    return s !== undefined && (s.died < 0 || s.died >= this.year);
  }
  /** How old this person was in a year, in words. */
  at(year: number): string {
    return number(year - this.me.born);
  }
  ago(year: number): number {
    return this.year - year;
  }
  spoke(year: number): number {
    return this.numbers.speakers(year);
  }
  /** Whether something has been told, and at least so many winters ago. */
  told(thread: string, winters = 0): boolean {
    const t = this.past.threads.get(thread);
    return t !== undefined && this.when.year - t.when.year >= winters;
  }
}

/** Small numbers in words, large ones in figures. */
export const number = (n: number): string => (n <= 100 ? inWords(n) : digits(n));
export const nth = (n: number): string => ordinalWord(n);
export const he = (s: Soul): string => (s.sex === 'f' ? 'she' : 'he');
export const He = (s: Soul): string => (s.sex === 'f' ? 'She' : 'He');
export const him = (s: Soul): string => (s.sex === 'f' ? 'her' : 'him');
export const his = (s: Soul): string => (s.sex === 'f' ? 'her' : 'his');
export const His = (s: Soul): string => (s.sex === 'f' ? 'Her' : 'His');
export const Cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const nameOf = english;
export const many = plural;

// -- A scene in the making -------------------------------------------------------------------------------------------------

export interface Truth {
  line: number;
  text: string;
}

export class Telling {
  readonly lines: Line[] = [];
  readonly truth: Truth[] = [];
  readonly told: Told = { words: [], names: [], sentences: [], heard: [] };
  /** What the words of the evening were about, where they were about something. */
  topic?: string;

  constructor(
    readonly x: X,
    readonly mem: Memory,
  ) {}

  /** Whether every line of it would be new. What the visitor says may come again, a visitor is not that inventive. */
  can(say: Say): boolean {
    const keys = (typeof say === 'string' ? [say] : say).map(finish).map((l) => l.key);
    return !keys.some((k, i) => !k.startsWith('you ') && (this.mem.lines.has(k) || keys.indexOf(k) !== i));
  }

  /** Adds what is said, unless any line of it has been said before in this game. */
  put(say: Say | false | undefined | null | 0): boolean {
    if (!say || !this.can(say)) return false;
    for (const l of (typeof say === 'string' ? [say] : say).map(finish)) {
      this.mem.lines.add(l.key);
      this.lines.push(l.line);
      for (const w of l.words) this.note(w.concept, w.form);
    }
    return true;
  }

  /** A piece of the story. It may come again, that is what a story is for. */
  tell(raw: string): void {
    const l = finish(raw);
    this.mem.lines.add(l.key);
    this.lines.push(l.line);
  }

  /** A word that has been said is one that can be written down. */
  private note(concept: ConceptId, form: Form): void {
    if (concept.startsWith(WHOLE)) {
      const p = this.x.phrases[Number(concept.slice(1))]!;
      if (!this.told.sentences.some((q) => q.en === p.en)) this.told.sentences.push(p);
      return;
    }
    if (concept === '' || form === '' || form !== this.x.own.form(concept)) return;
    if (!this.told.words.some((w) => w.concept === concept)) this.told.words.push({ concept, form });
    if (!this.mem.words.has(concept)) this.mem.words.set(concept, this.x.when);
    this.mem.missing = this.mem.missing.filter((m) => m.concept !== concept);
  }

  /** A word that was read out from a list and said, and no more. */
  listed(concept: ConceptId): void {
    this.note(concept, this.x.own.form(concept));
  }

  /** A word that stands on paper instead of having been said for the first time. */
  jotted(concept: ConceptId, form: Form, note: string): void {
    const w = this.told.words.find((v) => v.concept === concept);
    if (!w) this.told.words.push({ concept, form, note });
    else w.note ??= note;
    if (!this.mem.words.has(concept)) this.mem.words.set(concept, this.x.when);
    this.mem.missing = this.mem.missing.filter((m) => m.concept !== concept);
  }

  /** What was said about a word, for the margin of the notebook. */
  margin(concept: ConceptId, text: string): void {
    const w = this.told.words.find((v) => v.concept === concept);
    if (w && !w.note && text.trim() !== '') w.note = text.trim();
  }

  /** What was really the case with something said in the last line. */
  behind(text: string): void {
    this.truth.push({ line: this.lines.length - 1, text });
  }

  /** The first line of a shelf that fits, has not been used, and comes next for this person. */
  draw(id: string, shelf: Shelf): boolean {
    return this.choose(id, shelf, (r) => r(this.x), (say) => this.put(say)) !== undefined;
  }

  /** The same for whoever wants to do something with the line. `use` says whether it could be used. */
  choose<R>(id: string, shelf: Shelf<R>, ask: (r: R) => Say | false | undefined | null | 0, use: (say: Say) => boolean): Say | undefined {
    const { me } = this.x;
    const order: { i: number; at: number }[] = [];
    shelf.forEach((e, i) => {
      const t = isTagged(e) ? e.temper : undefined;
      const weight = t === undefined ? 1 : t === me.temper ? 3.2 : t === me.under ? 1.6 : 0;
      if (weight === 0 || this.mem.used.has(`${id}/${i}`)) return;
      // Everybody has an order of their own; what suits the temper tends to come first.
      order.push({ i, at: 1 - (1 - hash01(Rng.of('shelf', me.key, id).key, i)) / weight });
    });
    order.sort((a, b) => b.at - a.at || a.i - b.i);
    for (const { i } of order) {
      const e = shelf[i]!;
      const s = isTagged(e) ? e.say : e;
      const say = typeof s === 'function' ? ask(s as R) : (s as Say);
      if (!say || !use(say)) continue;
      this.mem.used.add(`${id}/${i}`);
      return say;
    }
    return undefined;
  }

  scene(): Scene {
    return { lines: this.lines, told: this.told, ...(this.truth.length > 0 ? { truth: this.truth } : {}) };
  }
}

const isTagged = <R>(e: Say | R | Tagged<R>): e is Tagged<R> => typeof e === 'object' && e !== null && 'temper' in e;

function finish(raw: string): { line: Line; key: string; words: { concept: ConceptId; form: Form }[] } {
  const who = raw.startsWith('~ ') ? 'room' : raw.startsWith('> ') ? 'you' : 'speaker';
  const said: Form[][] = [];
  const words: { concept: ConceptId; form: Form }[] = [];
  const text = (who === 'speaker' ? raw : raw.slice(2)).replace(MARK, (_, concept: string, forms: string) => {
    const list = forms.split(NEXT);
    if (list.length === 1 || concept.startsWith(WHOLE)) words.push({ concept, form: forms });
    let k = said.findIndex((s) => s.join(NEXT) === forms);
    if (k < 0) k = said.push(list) - 1;
    return `{${k}}`;
  });
  return { line: { who, text, ...(said.length > 0 ? { said } : {}) }, key: `${who} ${text} ${said.map((s) => s.join(NEXT)).join('|')}`, words };
}
