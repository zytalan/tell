/**
 * How grammar changes, a century at a time.
 *
 * Endings come from words that stand beside another word so often that people stop hearing two words. They go when the
 * sound laws have worn them down to nothing: nobody decides that, it is heard. So this file does two things. It listens to
 * what is left of each ending in a handful of old words, and gives up what can no longer be told apart; and it lets common
 * short words cling to their neighbours, at rates that make languages like those of our own world. In between it moves
 * habits: an order of words, an article, a pronoun that may be left out.
 */
import { clamp, dexp, type Rng } from '../../kernel/index.ts';
import type { ConceptId } from '../../history/types.ts';
import { DERIVATIONS, GRAM_PATHS } from '../concepts/index.ts';
import type { Speech } from '../speech.ts';
import type { CaseId, Exponent, Features, Form, Grammar, GrammarChange, LexemeId, Slot, Typology, WordAffix } from '../types.ts';
import { applyGrammarChange, casesOf } from './change.ts';
import { CLASS_WORDS } from './classes.ts';
import { verbLast } from './found.ts';
import { eldersOf, linkKey, replay, type Kind, type Link } from './inflect.ts';
import { unstressed, wornDown } from './join.ts';
import { bent, type Bent } from './traits.ts';

export interface GrammarContext {
  /** A stream of its own for this lect and this step. */
  rng: Rng;
  speech: Speech;
  /** Years since the last step. */
  years: number;
  /** Languages it is in close contact with, and how close, 0..1. */
  contacts: readonly { grammar: Grammar; weight: number }[];
  /** 0..1, how many of its speakers learnt it as adults: after a shift, in an empire. */
  learners: number;
}

export interface GrammarStep {
  change: GrammarChange;
  /**
   * For 'fuse' and 'affix': the form in which the word became bound. Whoever records the change makes a lexeme of it
   * (pos 'affix', origin 'grammaticalised') and puts its id in place of the -1 that stands in the change.
   */
  bound?: Form;
}

const PERSONS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'] as const;
type PersonNumber = (typeof PERSONS)[number];

// ---------------------------------------------------------------------------------------------------------------
// Where endings come from
// ---------------------------------------------------------------------------------------------------------------

/** `n case=loc` > the words that can become it. */
const ROADS: ReadonlyMap<string, readonly { from: ConceptId; weight: number }[]> = (() => {
  const out = new Map<string, { from: ConceptId; weight: number }[]>();
  for (const { from, to, weight } of GRAM_PATHS) {
    if (to.t !== 'ending') continue;
    const key = target(to.pos, to.when);
    const list = out.get(key);
    if (list) list.push({ from, weight });
    else out.set(key, [{ from, weight }]);
  }
  return out;
})();

function target(pos: Kind, when: Partial<Features>): string {
  return `${pos} ${Object.entries(when)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')}`;
}

/** Short words cling, long ones do not. */
const brevity = (form: Form): number => [1, 1, 1, 1, 0.8, 0.45, 0.2][form.length] ?? 0.06;

interface Source {
  from: ConceptId;
  id: LexemeId;
  form: Form;
}

/** The word that is most likely to have taken on a function, as a draw over the roads that lead there. */
export function sourceFor(speech: Speech, rng: Rng, pos: Kind, when: Partial<Features>, taste: (from: ConceptId) => number = () => 1): Source | undefined {
  const found: (Source & { weight: number })[] = [];
  for (const { from, weight } of ROADS.get(target(pos, when)) ?? []) {
    const id = speech.word(from);
    const t = taste(from);
    if (id < 0 || t <= 0) continue;
    const form = speech.form(id);
    found.push({ from, id, form, weight: weight * t * brevity(form) });
  }
  return rng.pickWeighted(found, (s) => s.weight);
}

/** The word a language without a plural ending uses to say that there are several: always the same as long as it lives. */
export function pluralWord(speech: Speech): ConceptId {
  const ways: [ConceptId, number][] = [
    ['f:quant:many', 1],
    ['f:pro:3pl', 1],
    ['f:quant:all', 0.75],
    ['people', 0.8],
    ['crowd', 0.5],
  ];
  let best: ConceptId = 'f:quant:many';
  let most = -1;
  for (const [c, w] of ways) {
    const id = speech.word(c);
    if (id < 0) continue;
    const x = w * brevity(speech.form(id)) * dexp(0.6 * bent(speech, c === 'people' || c === 'crowd' ? 'overt' : c === 'f:pro:3pl' ? 'persons' : 'plural'));
    if (x > most) {
      most = x;
      best = c;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Listening
// ---------------------------------------------------------------------------------------------------------------

/** How many old words are listened to for an ending of words, and for one that makes words. */
const WORDS = 7;
const DERIVED = 5;

interface Tally {
  year: number;
  forms: Map<string, Form>;
  /** The words that were listened to for the endings of a class that go back to some year. */
  words: Map<string, readonly LexemeId[]>;
}

/** What an ending sounds like today on some old words. */
interface Heard {
  exponent: Exponent;
  slot: Slot;
  made: readonly Form[];
  /** Share of the words in which it can be heard at all. */
  audible: number;
  /** By how many sounds they are longer for it, on average. */
  weight: number;
}

const linksOf = (slot: Slot, e: Exponent): Link[] => [
  ...(e.under ?? []).map((u) => ({ ...u, side: slot.side, gloss: '' })),
  { morph: e.morph, fused: e.fused, side: slot.side, gloss: '', ...(e.worn ? { worn: e.worn } : {}) },
];

const share = (a: readonly Form[], b: readonly Form[]): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return a.length === 0 ? 0 : n / a.length;
};

/**
 * Old words with each of their endings, as they sound now. What was worked out a century ago is carried on through the
 * laws of this century, all in one go; only what is new is worked out from the beginning.
 */
class Ear {
  private readonly last: Tally;
  private readonly next = new Map<string, Form>();
  private readonly words = new Map<string, readonly LexemeId[]>();
  readonly heard = new Map<Kind, Heard[]>();
  readonly affixes = new Map<string, number>();

  constructor(private readonly speech: Speech) {
    const old = speech.memo.get('tally') as Tally | undefined;
    if (old && old.year <= speech.year) {
      const keys = [...old.forms.keys()];
      const forms = old.year === speech.year ? [...old.forms.values()] : speech.evolveAll([...old.forms.values()], old.year);
      this.last = { year: speech.year, forms: new Map(keys.map((k, i) => [k, forms[i]!])), words: old.words };
    } else this.last = { year: speech.year, forms: new Map(), words: new Map() };

    for (const kind of ['n', 'v', 'adj'] as const) {
      const slots = speech.grammar.slots.filter((s) => s.pos === kind);
      const out: Heard[] = [];
      for (const slot of slots) {
        const start = slot.exponents.reduce((y, e) => (e.morph < 0 ? y : Math.min(y, e.under?.[0]?.fused ?? e.fused)), Infinity);
        if (start === Infinity) continue;
        const ids = this.witnesses(kind, start, WORDS);
        const bare = ids.map((id) => speech.form(id));
        for (const exponent of slot.exponents) {
          if (exponent.morph < 0) continue;
          const made = this.with(kind, ids, linksOf(slot, exponent));
          const longer = made.reduce((n, f, i) => n + f.length - bare[i]!.length, 0) / Math.max(1, made.length);
          out.push({ exponent, slot, made, audible: share(made, bare), weight: longer });
        }
      }
      this.heard.set(kind, out);
    }
    for (const [pattern, affix] of Object.entries(speech.grammar.affixes)) {
      if (!affix) continue;
      const ids = this.witnesses('n', affix.fused, DERIVED);
      this.affixes.set(pattern, share(this.with('n', ids, [{ ...affix, gloss: '' }]), ids.map((id) => speech.form(id))));
    }
    speech.memo.set('tally', { year: speech.year, forms: this.next, words: this.words } satisfies Tally);
  }

  /** The commonest old words; those that were listened to before go on being listened to as long as they are common. */
  private witnesses(kind: Kind, start: number, many: number): readonly LexemeId[] {
    const key = `${kind}${start}/${many}`;
    let out = this.words.get(key);
    if (!out) {
      // From a somewhat longer list, so that a word is not given up as soon as another one overtakes it.
      const all = eldersOf(this.speech, kind, start, 2 * many);
      const known = (this.last.words.get(key) ?? []).filter((id) => all.includes(id));
      out = [...known, ...all.filter((id) => !known.includes(id)).slice(0, many - known.length)];
      this.words.set(key, out);
    }
    return out;
  }

  private with(kind: Kind, ids: readonly LexemeId[], links: readonly Link[]): Form[] {
    const key = linkKey(links);
    const keys = ids.map((id) => `${id}/${key}`);
    const forms = keys.map((k) => this.next.get(k) ?? this.last.forms.get(k));
    const fresh = ids.filter((_, i) => forms[i] === undefined);
    const made = fresh.length > 0 ? replay(this.speech, kind, fresh, links) : [];
    let n = 0;
    return keys.map((k, i) => {
      const f = forms[i] ?? made[n++]!;
      this.next.set(k, f);
      return f;
    });
  }

  in(kind: Kind, feature: keyof Features): Heard[] {
    return (this.heard.get(kind) ?? []).filter((h) => h.exponent.when[feature] !== undefined);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// One century
// ---------------------------------------------------------------------------------------------------------------

/** Cases in the order in which languages come to have them, and how eagerly. */
const CASES: readonly [CaseId, number][] = [
  ['gen', 4],
  ['dat', 3.4],
  ['loc', 2.6],
  ['abl', 1.4],
  ['ins', 1.3],
  ['com', 0.9],
  ['all', 0.7],
  ['voc', 0.35],
  ['nom', 0.25],
  ['abs', 0.15],
];

/** Which of two cases that sound alike lives on: the one whose work is nearer to the verb. */
const RANK: readonly CaseId[] = ['nom', 'abs', 'acc', 'erg', 'gen', 'dat', 'loc', 'ins', 'abl', 'all', 'com', 'voc'];

/** Verbs and adverbs that stand after the verb even where the verb comes before its object. */
const TRAILING = new Set<ConceptId>(['finish', 'already', 'throw', 'leave', 'put', 'up', 'go', 'say', 'f:heard', 'yesterday', 'then', 'now', 'perhaps', 'again', 'fall', 'lack']);
/** Sources that are verbs themselves and carried the endings of person before they lost their body. */
const AUXILIARIES = new Set<ConceptId>(['f:have', 'f:cop', 'want', 'go', 'come', 'must', 'become', 'finish', 'do', 'sit', 'stand', 'stay', 'lie-down', 'dwell', 'hold', 'walk', 'use', 'know', 'let', 'make', 'give']);
/** Nouns that stand to their neighbour as the thing owned to its owner: "the belly of the house". */
const RELATIONAL = new Set<ConceptId>(['hand', 'property', 'inside', 'belly', 'gut', 'place', 'house', 'back', 'side', 'face', 'friend', 'people', 'crowd', 'herd', 'heap', 'child', 'thing', 'person', 'body', 'eye']);

/** How much rarer it is for a word before its neighbour to become a prefix than for one after it to become a suffix. */
const PREFIX = 0.07;

class Century {
  readonly steps: GrammarStep[] = [];
  g: Grammar;
  /** How strongly the language holds on to endings and makes new ones. */
  readonly temper: number;
  private readonly pace: number;
  private grown = 0;
  /** How many kinds of ending may be born in one century. */
  private readonly most: number;

  constructor(
    private readonly rng: Rng,
    private readonly speech: Speech,
    private readonly ear: Ear,
    years: number,
    private readonly contacts: GrammarContext['contacts'],
    private readonly learners: number,
  ) {
    this.g = speech.grammar;
    this.pace = years / 100;
    this.temper = bent(speech, 'endings') - 2.2 * learners;
    this.most = this.temper > 1.2 ? 3 : 2;
  }

  /** Whether something with this chance per century happens in the time that has passed. */
  private happens(what: string, perCentury: number): boolean {
    return this.rng.fork(what).chance(clamp(perCentury * this.pace, 0, 0.95));
  }

  private do(change: GrammarChange, bound?: Form): void {
    this.steps.push(bound === undefined ? { change } : { change, bound });
    this.g = applyGrammarChange(this.g, change, this.speech.year);
  }

  private set<K extends keyof Typology>(key: K, value: Typology[K]): void {
    if (this.g.typ[key] !== value) this.do({ t: 'param', key, value });
  }

  private marks(pos: Kind, feature: keyof Features, value?: string | number): boolean {
    return this.g.slots.some((s) => s.pos === pos && s.exponents.some((e) => (value === undefined ? e.when[feature] !== undefined : e.when[feature] === value)));
  }

  // Losing --------------------------------------------------------------------------------------------------------

  /** Chance that an ending is given up of which so much is left. */
  private fading(audible: number): number {
    if (audible < 0.3) return 0.55;
    if (audible < 0.55) return 0.14;
    // Those who learn a language as adults leave endings out even when they hear them.
    return 0.01 * dexp(-this.temper) + 0.05 * this.learners;
  }

  /** Chance that an ending is said shorter from now on, by the number of sounds it has. */
  private slack(weight: number): number {
    return (weight > 2.4 ? 0.13 : weight > 1.4 ? 0.08 : weight > 0.6 ? 0.05 : 0) * dexp(-0.3 * this.temper) + (weight > 0.6 ? 0.05 * this.learners : 0);
  }

  wearing(): void {
    for (const kind of ['n', 'v', 'adj'] as const) {
      const rows = new Map<string, Heard[]>();
      for (const h of this.ear.heard.get(kind) ?? []) {
        const { when } = h.exponent;
        // A row of persons or classes is said in one tone of voice; other endings go their own ways.
        if (when.subj || when.obj || when.poss || when.cls !== undefined) rows.set(h.slot.id, [...(rows.get(h.slot.id) ?? []), h]);
        else if (this.happens(`wear ${kind} ${Object.entries(when).join()}`, this.slack(h.weight))) this.do({ t: 'wear', slot: h.slot.id, pos: kind, when });
      }
      for (const [slot, row] of rows) if (this.happens(`wear ${kind} ${slot}`, this.slack(row.reduce((n, h) => n + h.weight, 0) / row.length))) this.do({ t: 'wear', slot, pos: kind });
    }
  }

  erosion(): void {
    this.mergeCases();
    for (const kind of ['n', 'v', 'adj'] as const) {
      for (const h of this.ear.heard.get(kind) ?? []) {
        const { when } = h.exponent;
        if (when.subj || when.obj || when.poss || when.cls !== undefined) continue;
        const what = `lose ${kind} ${Object.entries(when).join()}`;
        if (!this.g.slots.some((s) => s.id === h.slot.id && s.pos === kind && s.exponents.some((e) => e.when === when)) || !this.happens(what, this.fading(h.audible))) continue;
        this.do({ t: 'lose', slot: h.slot.id, pos: kind, when, because: h.audible < 0.55 ? 'erosion' : this.learners > 0.25 ? 'contact' : 'disuse' });
      }
    }
    for (const [kind, feature] of [['v', 'subj'], ['v', 'obj'], ['n', 'poss']] as const) this.losePersons(kind, feature);
    this.loseClasses();
    for (const [pattern, audible] of this.ear.affixes)
      if (this.happens(`silent ${pattern}`, audible < 0.4 ? 0.5 : 0.025)) this.do({ t: 'lose', slot: `affix.${pattern}`, pos: 'n', because: audible < 0.4 ? 'erosion' : 'disuse' });
  }

  private mergeCases(): void {
    const cases = this.ear.in('n', 'case');
    const gone = new Set<Heard>();
    for (let i = 0; i < cases.length; i++) {
      for (let j = i + 1; j < cases.length; j++) {
        const a = cases[i]!;
        const b = cases[j]!;
        if (gone.has(a) || gone.has(b) || a.made.length !== b.made.length) continue;
        const apart = share(a.made, b.made);
        const [ca, cb] = [a.exponent.when.case!, b.exponent.when.case!];
        if (!this.happens(`merge ${ca} ${cb}`, apart < 0.3 ? 0.6 : apart < 0.5 ? 0.12 : 0)) continue;
        const [stays, goes] = RANK.indexOf(ca) < RANK.indexOf(cb) ? [a, b] : [b, a];
        gone.add(goes);
        this.do({ t: 'lose', slot: goes.slot.id, pos: 'n', when: goes.exponent.when, because: 'merger', into: stays.exponent.when.case! });
      }
    }
  }

  /** Endings of person stand and fall together: with one or two that differ nobody can leave out the pronoun. */
  private losePersons(kind: 'n' | 'v', feature: 'subj' | 'obj' | 'poss'): void {
    const all = this.ear.in(kind, feature);
    if (all.length === 0) return;
    const words = all[0]!.made.length;
    let kinds = 0;
    for (let w = 0; w < words; w++) kinds += new Set(all.map((h) => h.made[w])).size;
    const apart = words === 0 ? 0 : kinds / words / Math.max(3, all.length);
    if (!this.happens(`persons ${feature}`, apart < 0.36 ? 0.5 : apart < 0.5 ? 0.12 : 0.006 * dexp(-1.1 * this.temper) + 0.04 * this.learners)) return;
    for (const slot of new Set(all.map((h) => h.slot.id))) this.do({ t: 'lose', slot, pos: kind, because: apart < 0.5 ? 'erosion' : 'disuse' });
  }

  private loseClasses(): void {
    const { classes } = this.g.typ;
    if (classes === '0') return;
    const marks = [...this.ear.in('adj', 'cls')];
    if (marks.length === 0) return;
    let same = 0;
    let pairs = 0;
    for (let i = 0; i < marks.length; i++)
      for (let j = i + 1; j < marks.length; j++) {
        pairs++;
        if (share(marks[i]!.made, marks[j]!.made) < 0.35) same++;
      }
    if (pairs === 0 || !this.happens('classes merge', same / pairs > 0.3 ? 0.4 : 0.004 * dexp(-this.temper))) return;
    const fewer: Record<string, Typology['classes']> = { '5': '3', '3': '2', '2': '0' };
    for (const pos of ['adj', 'n'] as const) for (const slot of new Set(this.g.slots.filter((s) => s.pos === pos && s.exponents.some((e) => e.when.cls !== undefined)).map((s) => s.id))) this.do({ t: 'lose', slot, pos, because: 'merger' });
    this.set('classes', fewer[classes]!);
  }

  // Growing -------------------------------------------------------------------------------------------------------

  private side(pos: Kind, from: ConceptId): 'prefix' | 'suffix' {
    const { typ } = this.g;
    const after = ((): boolean => {
      if (pos === 'n') {
        if (from.startsWith('f:adp:') || from === 'f:gen' || from === 'take' || from === 'give' || from === 'leave' || from === 'go') return typ.adp === 'post';
        if (RELATIONAL.has(from)) return typ.gen === 'GN';
        if (from.startsWith('f:dem:') || from.startsWith('f:art:def') || from === 'f:pro:3sg') return typ.dem === 'ND';
        if (from === 'one' || from === 'f:art:indef') return typ.num === 'NNum';
        if (from.startsWith('f:pro:')) return typ.gen === 'NG' || from === 'f:pro:3pl';
        return typ.num === 'NNum' || typ.dem === 'ND';
      }
      if (from.startsWith('f:pro:')) return typ.weak === 'after';
      if (from === 'f:neg' || from.startsWith('f:quant')) return typ.neg !== 'before';
      if (from.startsWith('f:adp:')) return typ.adp === 'post';
      if (RELATIONAL.has(from)) return typ.gen === 'GN';
      return verbLast(typ.order) || TRAILING.has(from);
    })();
    return after ? 'suffix' : 'prefix';
  }

  /** The slot for a kind of marker, and where it opens if it is new. */
  private place(pos: Kind, name: string, side: 'prefix' | 'suffix', from: ConceptId): { slot: string; side: 'prefix' | 'suffix'; rank?: number } {
    const here = this.g.slots.filter((s) => s.pos === pos && s.side === side);
    const id = `${name}${this.g.slots.some((s) => s.pos === pos && s.id === name && s.side !== side) ? `.${side}` : ''}`;
    if (here.some((s) => s.id === id)) return { slot: id, side };
    // Number and class belong to the noun before anything is said about its place in the sentence, voice to the verb. An
    // auxiliary carried the endings of person itself, so what it leaves behind stands inside them.
    const outer = (names: readonly string[]): number | undefined => here.filter((s) => names.some((n) => s.id.startsWith(n))).sort((a, b) => a.rank - b.rank)[0]?.rank;
    let rank: number | undefined;
    if (name === 'cls' || name === 'voice') rank = 1;
    else if (name === 'num') rank = outer(['case', 'poss', 'def']);
    else if (AUXILIARIES.has(from)) rank = outer(['subj', 'obj']);
    return rank === undefined ? { slot: id, side } : { slot: id, side, rank };
  }

  /** A word becomes bound. False when it would sound like something that is there already. */
  private fuse(pos: Kind, name: string, when: Partial<Features>, source: Source): boolean {
    const side = this.side(pos, source.from);
    const at = this.place(pos, name, side, source.from);
    const { year } = this.speech;
    const slot = this.g.slots.find((s) => s.id === at.slot && s.pos === pos);
    const taken = new Set((slot?.exponents ?? []).map((e) => (e.morph < 0 ? this.recent.get(e) : unstressed(this.speech.form(e.morph)))));
    let bound: Form | undefined;
    for (let k = 0; k < 4 && bound === undefined; k++) {
      const f = wornDown(this.rng.fork('worn', name, JSON.stringify(when), k), source.form, side);
      if (f.length > 0 && !taken.has(f)) bound = f;
    }
    if (bound === undefined) return false;
    const under = source.from.startsWith('f:adp:') && pos === 'n' ? this.governed(side) : undefined;
    const exponent: Exponent = { when, morph: -1, fused: year, ...(under ? { under } : {}) };
    this.recent.set(exponent, bound);
    this.do({ t: 'fuse', ...at, pos, exponent, from: source.id }, bound);
    return true;
  }

  /** Markers of this very century, which have no lexeme yet. */
  private readonly recent = new Map<Exponent, Form>();

  /** The ending a noun has already beside an adposition, on which what becomes of the adposition is then built. */
  private governed(side: 'prefix' | 'suffix'): Exponent['under'] {
    const { govern } = this.g.typ;
    if (govern === 'bare') return undefined;
    for (const s of this.g.slots) {
      if (s.pos !== 'n' || s.side !== side) continue;
      const e = s.exponents.find((x) => x.when.case === govern);
      if (e && e.morph >= 0) return [...(e.under ?? []), { morph: e.morph, fused: e.fused, ...(e.worn ? { worn: e.worn } : {}) }];
    }
    return undefined;
  }

  /** One new marker of a kind, from the most likely word. */
  private grow(what: string, pos: Kind, name: string, when: Partial<Features>, chance: number, taste?: (from: ConceptId) => number): boolean {
    if (this.grown >= this.most || chance <= 0 || !this.happens(`grow ${what}`, chance)) return false;
    const source = sourceFor(this.speech, this.rng.fork('source', what), pos, when, taste);
    if (!source) return false;
    if (this.side(pos, source.from) === 'prefix' && !this.rng.fork('front', what).chance(pos === 'v' ? 1.6 * PREFIX : PREFIX)) return false;
    if (!this.fuse(pos, name, when, source)) return false;
    this.grown++;
    return true;
  }

  /** Inclination towards a kind of ending: more than half the general temper, the rest a taste of its own. */
  private want(what: Bent): number {
    return 0.75 * this.temper + 0.66 * bent(this.speech, what);
  }

  /** How readily new endings are taken up. */
  private get eager(): number {
    return dexp(0.45 * this.temper);
  }

  growth(): void {
    this.growCases();
    this.growNouns();
    this.growPersons();
    this.growVerbs();
    this.growClasses();
    this.growAffixes();
  }

  private growCases(): void {
    const { typ } = this.g;
    const have = casesOf(this.g);
    const size = clamp(Math.round(0.7 + 3.1 * this.want('cases')), 0, 9);
    if (have.length >= size) return;
    const missing: [CaseId, number][] = CASES.filter(([c]) => !have.includes(c) && !(c === 'all' && !have.includes('dat')) && !(c === 'com' && have.length < 3));
    const core: CaseId = typ.align === 'erg-abs' || typ.align === 'split-past' ? 'erg' : 'acc';
    if (!have.includes(core)) missing.push([core, 4.5]);
    const c = this.rng.fork('which case').pickWeighted(missing, (m) => m[1])?.[0];
    if (!c) return;
    const chance = (have.length === 0 ? 0.075 : 0.2) * this.eager;
    // Ordinary nouns and verbs have to become adpositions first; that they go all the way at once is rare.
    this.grow(`case ${c}`, 'n', 'case', { case: c }, chance, (from) => (from.startsWith('f:') ? 1 : 0.2));
  }

  private growNouns(): void {
    const { typ } = this.g;
    if (!this.marks('n', 'num', 'pl') && this.want('plural') > -0.65) {
      const word = typ.plural === 'word' ? pluralWord(this.speech) : undefined;
      this.grow('plural', 'n', 'num', { num: 'pl' }, (word ? 0.22 : 0.08) * this.eager, (from) => (from === word ? 8 : 1));
    }
    if (typ.art !== 'none' && !this.marks('n', 'def', 'def')) this.grow('def', 'n', 'def', { def: 'def' }, 0.05 * this.eager, (from) => (from === 'f:art:def' ? 4 : 1));
    if (typ.art === 'both' && !this.marks('n', 'def', 'indef')) this.grow('indef', 'n', 'def', { def: 'indef' }, 0.012, (from) => (from === 'f:art:indef' ? 4 : 1));
    if (!this.marks('n', 'poss') && this.want('owner') > 0.1) this.persons('poss', 'n', 0.05 * this.eager);
  }

  private growPersons(): void {
    if (!this.marks('v', 'subj')) {
      if (this.want('persons') > -0.6) this.persons('subj', 'v', 0.1 * this.eager);
    } else if (!this.marks('v', 'obj') && this.want('object') > 0.55) this.persons('obj', 'v', 0.04);
  }

  /** The whole row of pronouns clings at once. The third person is often nothing at all. */
  private persons(feature: 'subj' | 'obj' | 'poss', pos: 'n' | 'v', chance: number): void {
    if (this.grown >= this.most || !this.happens(`grow ${feature}`, chance)) return;
    const { typ } = this.g;
    // Pronouns acted on stand where the object stands, those of the owner where the owner stands.
    const side = feature === 'obj' ? (verbLast(typ.order) ? 'prefix' : 'suffix') : this.side(pos, 'f:pro:1sg');
    if (side === 'prefix' && !this.rng.fork('front', feature).chance(2 * PREFIX)) return;
    const { slot, rank } = this.place(pos, feature, side, 'f:pro:1sg');
    const at = rank === undefined ? { slot, side } : { slot, side, rank };
    const taken = new Set<Form>();
    const { year } = this.speech;
    for (const p of PERSONS) {
      const id = this.speech.word(`f:pro:${p}`);
      if (id < 0) continue;
      const r = this.rng.fork('person', feature, p);
      const when: Partial<Features> = { [feature]: p satisfies PersonNumber };
      if ((p === '3sg' && r.chance(feature === 'poss' ? 0.15 : 0.55)) || (p === '3pl' && r.chance(0.12))) continue;
      let bound: Form | undefined;
      for (let k = 0; k < 5 && bound === undefined; k++) {
        const f = wornDown(r.fork(k), this.speech.form(id), side);
        if (f.length > 0 && !taken.has(f)) bound = f;
      }
      if (bound === undefined) continue;
      taken.add(bound);
      this.do({ t: 'fuse', ...at, pos, exponent: { when, morph: -1, fused: year }, from: id }, bound);
    }
    this.grown++;
  }

  private growVerbs(): void {
    const { typ } = this.g;
    const wants: [name: string, when: Partial<Features>, bent: Bent, least: number, chance: number, word?: ConceptId][] = [
      ['tense', { tense: 'past' }, 'past', -0.35, typ.tense === 'past' || typ.tense === 'both' ? 0.14 : 0.06, 'f:done'],
      ['tense', { tense: 'fut' }, 'fut', 0.25, typ.tense === 'fut' || typ.tense === 'both' ? 0.1 : 0.035, 'f:fut'],
      ['tense', { tense: 'pres' }, 'tense', 0.9, 0.03],
      ['aspect', { aspect: 'done' }, 'done', 0.55, 0.04],
      ['aspect', { aspect: 'ongoing' }, 'ongoing', 0.7, 0.04],
      ['aspect', { aspect: 'habitual' }, 'habitual', 0.9, 0.04],
      ['mood', { mood: 'imp' }, 'imp', 0.8, 0.03],
      ['mood', { mood: 'opt' }, 'opt', 0.4, 0.04, 'f:opt'],
      ['evid', { evid: 'heard' }, 'evidence', 0.8, typ.hearsay === 'yes' ? 0.06 : 0.01, 'f:heard'],
      ['evid', { evid: 'guessed' }, 'evidence', 1.3, 0.02],
      ['evid', { evid: 'seen' }, 'evidence', 1.4, 0.02],
      ['voice', { voice: 'pass' }, 'pass', 0.25, typ.passive === 'yes' ? 0.06 : 0.02],
      ['voice', { voice: 'caus' }, 'caus', 0.1, 0.05],
      ['neg', { neg: 'neg' }, 'neg', 0.5, 0.05, 'f:neg'],
      ['nf', { nf: 'inf' }, 'inf', 0, 0.06],
      ['nf', { nf: 'ptcp' }, 'ptcp', typ.relMark === 'participle' ? -0.5 : 0.7, 0.06],
      ['nf', { nf: 'conv' }, 'conv', verbLast(typ.order) ? 0.2 : 1.3, 0.05],
    ];
    for (const [name, when, b, least, chance, word] of wants) {
      const [feature, value] = Object.entries(when)[0] as [keyof Features, string];
      if (this.marks('v', feature, value) || this.want(b) < least) continue;
      if (name === 'evid' && value !== 'heard' && !this.marks('v', 'evid', 'heard')) continue;
      this.grow(`${feature} ${value}`, 'v', name, when, chance * this.eager, (from) => (from === word ? 5 : from.startsWith('f:') || AUXILIARIES.has(from) ? 1 : 0.5));
    }
  }

  private growClasses(): void {
    const { typ } = this.g;
    if (typ.classes === '0') {
      // "The man-big", "the thing-big": classes begin where people keep saying what kind of thing they talk about.
      if (this.happens('classes', 0.0012 * dexp(bent(this.speech, 'classes')))) this.set('classes', this.rng.fork('how many').pick(['2', '3', '3', '5'] as const));
      return;
    }
    const words = CLASS_WORDS[typ.classes];
    const mark = (pos: 'adj' | 'n', chance: number): void => {
      if (this.marks(pos, 'cls') || this.grown >= this.most || !this.happens(`class ${pos}`, chance)) return;
      const side = typ.adj === 'AN' && this.rng.fork('class side').chance(0.6) ? 'suffix' : typ.gen === 'NG' && this.rng.fork('class side').chance(0.6) ? 'prefix' : 'suffix';
      const { year } = this.speech;
      const taken = new Set<Form>();
      const { slot, rank } = this.place(pos, 'cls', side, 'man');
      words.forEach((c, i) => {
        const id = this.speech.word(c);
        if (id < 0) return;
        for (let k = 0; k < 5; k++) {
          const bound = wornDown(this.rng.fork('class', c, k), this.speech.form(id), side);
          if (bound.length === 0 || taken.has(bound)) continue;
          taken.add(bound);
          this.do({ t: 'fuse', slot, side, ...(rank === undefined ? {} : { rank }), pos, exponent: { when: { cls: i + 1 }, morph: -1, fused: year }, from: id }, bound);
          return;
        }
      });
      this.grown++;
    };
    mark('adj', 0.1);
    if (this.want('overt') > 0.5) mark('n', 0.06);
  }

  private growAffixes(): void {
    const { typ, affixes } = this.g;
    let n = 0;
    for (const d of DERIVATIONS) {
      const old = affixes[d.id];
      if (n >= 2 || !this.happens(`affix ${d.id}`, old ? 0.004 : (0.035 * d.common) / (1.05 - d.common))) continue;
      const found: (Source & { weight: number })[] = [];
      for (const [from, weight] of d.sources) {
        const id = this.speech.word(from);
        if (id < 0) continue;
        const form = this.speech.form(id);
        found.push({ from, id, form, weight: weight * brevity(form) });
      }
      const r = this.rng.fork('affix source', d.id);
      const s = r.pickWeighted(found, (x) => x.weight);
      if (!s) continue;
      // The head of a compound stands where the thing owned stands; small words stand where they stand in the sentence.
      const after = s.from === 'f:neg' ? typ.neg !== 'before' : s.from.startsWith('f:') ? typ.adp === 'post' : typ.gen === 'GN';
      const side = after ? 'suffix' : 'prefix';
      if (side === 'prefix' && !r.chance(2 * PREFIX)) continue;
      const bound = wornDown(r.fork('worn'), s.form, side);
      if (bound.length === 0) continue;
      const affix: WordAffix = { morph: -1, side, fused: this.speech.year };
      this.do({ t: 'affix', pattern: d.id, affix, from: s.id }, bound);
      n++;
    }
  }

  // Tidying up ----------------------------------------------------------------------------------------------------

  levelling(): void {
    for (const pos of ['n', 'v', 'adj'] as const) {
      const oldest = this.g.slots.filter((s) => s.pos === pos).reduce((y, s) => s.exponents.reduce((z, e) => Math.min(z, e.fused), y), Infinity);
      const last = this.g.levellings.reduce((y, l) => (l.pos === pos ? Math.max(y, l.year) : y), -Infinity);
      const { year } = this.speech;
      if (year - oldest < 500 || year - last < 400 || !this.happens(`level ${pos}`, 0.09)) continue;
      this.do({ t: 'level', pos, keep: this.rng.fork('keep', pos).between(8, 22) });
    }
  }

  // Habits --------------------------------------------------------------------------------------------------------

  /** Pull of the neighbours towards a value: 0 to about 1. */
  private pull<K extends keyof Typology>(key: K, value: Typology[K]): number {
    let p = 0;
    for (const c of this.contacts) if (c.grammar.typ[key] === value) p += c.weight;
    return Math.min(1, p);
  }

  /** A habit moves to another value with a chance of its own, and more easily when the neighbours have it. */
  private drift<K extends keyof Typology>(key: K, value: Typology[K], chance: number, contact = 0.02): void {
    if (this.g.typ[key] === value) return;
    if (this.happens(`${key} ${value}`, chance + contact * this.pull(key, value))) this.set(key, value);
  }

  order(): void {
    const { typ } = this.g;
    const coreCase = this.g.slots.some((s) => s.pos === 'n' && s.exponents.some((e) => e.when.case === 'acc' || e.when.case === 'erg'));
    const loose = coreCase ? 0.6 : 2;
    const roads: Record<Typology['order'], [Typology['order'], number][]> = {
      SOV: [['SVO', 0.0013 * loose], ['VSO', 0.0004], ['OVS', 0.00015]],
      SVO: [['SOV', 0.002], ['VSO', 0.0012]],
      VSO: [['SVO', 0.0035], ['VOS', 0.0009], ['SOV', 0.0005]],
      VOS: [['VSO', 0.003], ['SVO', 0.003]],
      OVS: [['SOV', 0.004], ['SVO', 0.003]],
    };
    for (const [to, chance] of roads[typ.order]) {
      if (!this.happens(`order ${to}`, chance + 0.016 * this.pull('order', to))) continue;
      this.set('order', to);
      break;
    }
    // What goes with the order of verb and object follows centuries later, one habit after the other.
    const ov = verbLast(this.g.typ.order);
    const follow = <K extends keyof Typology>(key: K, with_: Typology[K], against: Typology[K], late: number): void => {
      if (this.g.typ[key] === with_) this.drift(key, against, late * 0.07, 0.006);
      else this.drift(key, with_, late, 0.012);
    };
    follow('adp', ov ? 'post' : 'pre', ov ? 'pre' : 'post', 0.011);
    follow('gen', ov ? 'GN' : 'NG', ov ? 'NG' : 'GN', 0.011);
    if (ov) this.drift('rel', 'RelN', 0.003, 0.006);
    follow('rel', ov ? this.g.typ.rel : 'NRel', ov ? (this.g.typ.rel === 'RelN' ? 'NRel' : 'RelN') : 'RelN', ov ? 0.004 : 0.02);
    if (ov ? this.g.typ.neg === 'before' : this.g.typ.neg !== 'before') this.drift('neg', ov ? 'after' : 'before', 0.004);
    if (!ov && this.g.typ.weak === 'after' && typ.order === 'SVO') this.drift('weak', 'before', 0.004);
    this.drift('ask', ov ? 'there' : 'first', 0.003);
    if (ov && this.g.typ.q === 'initial') this.drift('q', 'final', 0.005);
    if (this.g.typ.rel === 'NRel' && this.g.typ.relMark !== 'word') this.drift('relMark', 'word', 0.006);
    if (this.g.typ.rel === 'RelN' && this.g.typ.relMark === 'word') this.drift('relMark', this.marks('v', 'nf', 'ptcp') ? 'participle' : 'gap', 0.006);
    for (const [key, values] of [
      ['adj', ['AN', 'NA']],
      ['dem', ['DN', 'ND']],
      ['num', ['NumN', 'NNum']],
      ['sums', ['big-first', 'small-first']],
      ['have', ['verb', 'at']],
      ['counted', ['sg', 'pl']],
      ['and', ['between', 'last', 'each']],
    ] as const)
      for (const v of values) this.drift(key as keyof Typology, v as never, 0.0008, 0.005);
  }

  habits(): void {
    const { typ } = this.g;
    const articles = bent(this.speech, 'articles');
    const defEnding = this.marks('n', 'def', 'def');
    if (typ.art === 'none') this.drift('art', 'def', 0.007 * dexp(0.8 * articles) * (casesOf(this.g).length === 0 ? 1.5 : 0.8), 0.02);
    else {
      if (typ.art === 'def') this.drift('art', 'both', 0.02);
      if (!defEnding) this.drift('art', 'none', 0.018 * dexp(-0.8 * articles), 0.004);
    }
    if (!this.marks('n', 'num', 'pl')) {
      this.drift('plural', 'word', 0.05);
      this.drift('plural', 'none', 0.015);
    }
    // Endings that tell who acts make the pronoun superfluous; when they are gone it comes back (change.ts).
    if (this.marks('v', 'subj')) this.drift('drop', 'yes', 0.25);
    const past = this.marks('v', 'tense', 'past');
    const fut = this.marks('v', 'tense', 'fut');
    const says = typ.tense;
    if (!past && (says === 'none' || says === 'fut')) this.drift('tense', says === 'fut' ? 'both' : 'past', 0.03);
    if (!fut && (says === 'none' || says === 'past')) this.drift('tense', says === 'past' ? 'both' : 'fut', 0.03);
    if (says !== 'none') this.drift('tense', says === 'both' ? (this.rng.fork('tense word').chance(0.5) ? 'past' : 'fut') : 'none', 0.012);
    this.drift('hearsay', bent(this.speech, 'evidence') > 0.6 ? 'yes' : 'no', 0.02);
    this.drift('copula', 'verb', 0.004, 0.01);
    this.drift('copula', 'zero', 0.0025, 0.01);
    this.drift('passive', bent(this.speech, 'pass') > 0 ? 'yes' : 'no', 0.01);
    this.drift('forbid', 'yes', 0.004);
    this.drift('forbid', 'no', 0.003);
    this.drift('want', 'bare', 0.003);
    this.drift('want', 'clause', 0.002);
    const nounEndings = this.marks('n', 'case') || this.marks('n', 'num');
    if (nounEndings && this.want('agree') > 0) this.drift('agree', 'yes', 0.06);
    if (typ.agree === 'yes') this.drift('agree', 'no', 0.004 * dexp(-this.temper));
    if (typ.govern === 'bare') {
      const cases = casesOf(this.g).filter((c) => c === 'gen' || c === 'dat' || c === 'acc' || c === 'loc');
      if (cases.length > 0 && this.happens('govern', 0.05)) this.set('govern', this.rng.fork('governed').pickWeighted(cases, (c) => (c === 'gen' ? 5 : 1.5))!);
    }
    this.owners();
    this.alignment();
  }

  private owners(): void {
    const { poss } = this.g.typ;
    if (this.marks('n', 'case', 'gen')) {
      if (poss !== 'dependent') this.drift('poss', 'dependent', 0.3);
    } else if (poss === 'dependent') this.drift('poss', this.rng.fork('owner').pick(['linker', 'linker', 'none']), 0.03);
    if (this.marks('n', 'poss') && !this.marks('n', 'case', 'gen')) this.drift('poss', 'head', 0.1);
    else if (poss === 'none') this.drift('poss', 'linker', 0.012);
    else if (poss === 'linker') this.drift('poss', 'none', 0.004);
  }

  private alignment(): void {
    const { align } = this.g.typ;
    const marked = this.marks('n', 'case', 'erg');
    // "By him it was eaten" becomes "he ate it": the ergative begins in the past.
    if (align === 'nom-acc' || align === 'neutral') this.drift('align', 'split-past', this.marks('v', 'tense', 'past') || this.marks('v', 'voice', 'pass') ? 0.0025 : 0.0008, 0.004);
    if (align === 'split-past') {
      this.drift('align', 'erg-abs', 0.005, 0.004);
      if (!marked) this.drift('align', this.marks('n', 'case', 'acc') ? 'nom-acc' : 'neutral', 0.01, 0.004);
    }
    if (align === 'erg-abs' && !marked) this.drift('align', 'neutral', 0.008, 0.004);
    // The marker of the one who acts is extended to everybody who does anything: it is a nominative now, and says nothing.
    if ((align === 'erg-abs' || align === 'split-past') && marked && this.happens('extension', 0.004)) {
      const slot = this.g.slots.find((s) => s.pos === 'n' && s.exponents.some((e) => e.when.case === 'erg'))!;
      this.do({ t: 'lose', slot: slot.id, pos: 'n', when: { case: 'erg' }, because: 'disuse' });
      this.set('align', this.marks('n', 'case', 'acc') ? 'nom-acc' : 'neutral');
    }
    if (align === 'neutral' && this.marks('n', 'case', 'acc')) this.set('align', 'nom-acc');
  }
}

/** What happens to the grammar of a lect in the course of some years. Asked about once a century. */
export function developGrammar(context: GrammarContext): GrammarStep[] {
  const { rng, speech, years, contacts, learners } = context;
  if (years <= 0) return [];
  const century = new Century(rng, speech, new Ear(speech), years, contacts, learners);
  century.wearing();
  century.erosion();
  century.growth();
  century.levelling();
  century.order();
  century.habits();
  return century.steps;
}
