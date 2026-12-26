/**
 * A language in a test tube: one word per concept, a sound law every seventy years or so, a few words replaced in every
 * century, and the grammar developing in earnest. It stands in for the real tongue stage wherever only the grammar is of
 * interest: tests, tuning, and the command `phrase --toy`.
 */
import { Rng } from '../../kernel/index.ts';
import type { ConceptId, NameRef } from '../../history/types.ts';
import { CONCEPTS, concept, hasConcept } from '../concepts/index.ts';
import type { Clause, NP, Utterance } from '../meaning.ts';
import {
  advance,
  coin,
  compile,
  foundPhonology,
  learn,
  pack,
  packedSpace,
  proposeLaw,
  run,
  startState,
  unpack,
  withForms,
  type Packed,
  type PhonState,
  type Phonotactics,
} from '../phon/index.ts';
import { SENTENCES } from '../sentences.ts';
import type { Speech } from '../speech.ts';
import type { Form, Grammar, GrammarChange, Lexeme, LexemeId, NameForm, Pos, SoundLaw, StressRule, Typology } from '../types.ts';
import { applyGrammarChange } from './change.ts';
import { developGrammar } from './develop.ts';
import { foundGrammar } from './found.ts';
import { chain, inflect } from './inflect.ts';

export interface ToyOptions {
  years?: number;
  /** Words besides those the sentences need. */
  words?: number;
  /** Fixes parts of the founder's grammar. */
  typ?: Partial<Typology>;
}

/** Concepts that occur in the sentences to be said, function words apart. */
function needed(us: readonly Utterance[]): Set<ConceptId> {
  const out = new Set<ConceptId>();
  const add = (id: ConceptId): void => void (hasConcept(id) && out.add(id));
  const np = (x?: NP): void => {
    if (!x) return;
    if (x.head.t === 'c' || x.head.t === 'adj') add(x.head.id);
    if (x.unit) add(x.unit);
    x.adj?.forEach(add);
    np(x.of);
    x.appos?.forEach(np);
    x.and?.forEach(np);
    if (x.rel) clause(x.rel);
  };
  const clause = (c: Clause): void => {
    add(c.v);
    for (const x of [c.a, c.s, c.p, c.r, c.causer]) np(x);
    if (c.pred) {
      if (c.pred.t === 'np') np(c.pred);
      else if (c.pred.t === 'adj') add(c.pred.id);
      else np(c.pred.at.np);
    }
    c.obl?.forEach((o) => np(o.np));
    c.adv?.forEach(add);
    c.sub?.forEach((s) => clause(s.c));
    if (c.comp) clause(c.comp);
  };
  for (const u of us) {
    if (u.t === 's') u.cs.forEach(clause);
    else if (u.t === 'cry') add(u.id);
    else if (u.t === 'item') {
      np(u.np);
      u.obl?.forEach((o) => np(o.np));
    } else if (u.t !== 'signs') np(u.np);
  }
  return out;
}

/** Function words that are often one and the same word, and with what chance. */
const SHARED: readonly [ConceptId, ConceptId, number][] = [
  ['f:adp:in-time', 'f:adp:at', 0.6],
  ['f:adp:for', 'f:adp:to', 0.3],
  ['f:adp:along', 'f:adp:with', 0.4],
  ['f:adp:as', 'f:adp:like', 0.5],
  ['f:adp:during', 'f:adp:through', 0.3],
  ['f:adp:about', 'f:adp:over', 0.3],
  ['f:adp:by', 'f:adp:with', 0.3],
  ['f:adp:because', 'f:adp:from', 0.3],
  ['f:link:that', 'f:dem:that', 0.3],
  ['f:rel', 'f:dem:that', 0.25],
  ['f:link:as', 'f:adp:like', 0.4],
  ['f:proh', 'f:neg', 0.2],
];

/** Numbers a language that counts by `base` has simple words for. */
function plainNumber(value: number, base: number): boolean {
  if (value <= base) return !(base === 60 && value > 10 && value < 60) && !(base === 20 && value > 10 && value < 20);
  return value === base || (base === 10 && (value === 100 || value === 1000)) || (base === 20 && value === 1000) || (base === 60 && value === 600);
}

interface Dated<T> {
  year: number;
  value: T;
}

const at = <T>(list: readonly Dated<T>[], year: number): T => {
  let out = list[0]!.value;
  for (const x of list) if (x.year <= year) out = x.value;
  return out;
};

export class ToyLine {
  readonly lexemes: Lexeme[] = [];
  readonly laws: Dated<SoundLaw>[] = [];
  readonly changes: Dated<GrammarChange>[] = [];
  readonly grammars: Dated<Grammar>[] = [];
  readonly flavour: string;
  private readonly stresses: Dated<StressRule>[] = [];
  private readonly senses: { year: number; concept: ConceptId; lexeme: LexemeId }[] = [];
  private readonly rng: Rng;
  private readonly seen = new Map<number, ToySpeech>();
  private readonly known = new Map<string, Form>();
  private words: Packed = packedSpace(4096);
  private spare: Packed = packedSpace(4096);

  constructor(
    readonly seed: string,
    readonly options: ToyOptions = {},
  ) {
    const rng = (this.rng = Rng.of('toy', seed));
    const phonology = foundPhonology(rng.fork('sounds'));
    this.flavour = phonology.flavour;
    const base = rng.fork('base').pickWeighted(['10', '10', '20', '5', '12', '60'] as const, (_, i) => [5, 5, 3, 1.5, 1, 1][i]!)!;
    const founder = foundGrammar(rng.fork('grammar'), base);
    const start: Grammar = { ...founder, typ: { ...founder.typ, ...options.typ } };
    this.grammars.push({ year: 0, value: start });
    this.stresses.push({ year: 0, value: phonology.stress });
    this.found(phonology, Number(start.typ.base));
    this.live(options.years ?? 3000, phonology);
  }

  private found(p: Phonotactics, base: number): void {
    const need = needed(SENTENCES.map((s) => s.u));
    const gaps = this.rng.fork('gaps');
    const more = CONCEPTS.filter((c) => c.pos !== 'func' && c.pos !== 'num' && !need.has(c.id)).sort((a, b) => b.freq - a.freq || (a.id < b.id ? -1 : 1));
    const extra = new Set(more.slice(0, this.options.words ?? 140).map((c) => c.id));
    const taken = new Set<Form>();
    const words = this.rng.fork('words');
    const shared = new Map(SHARED.filter(([a, , w]) => this.rng.fork('shared', a).chance(w)).map(([a, b]) => [a, b]));
    for (const c of CONCEPTS) {
      if (shared.has(c.id)) continue;
      if (c.pos === 'num' && !plainNumber(c.value!, base)) continue;
      if (c.pos !== 'func' && c.pos !== 'num') {
        if (!need.has(c.id) && !extra.has(c.id)) continue;
        // Some things of the sentences have no name in every language.
        if (c.freq < 9 && gaps.fork(c.id).chance(0.08)) continue;
      }
      this.coin(words, p, c.id, 0, taken);
    }
    for (const [a, b] of shared) this.senses.push({ year: 0, concept: a, lexeme: this.senses.find((s) => s.concept === b)!.lexeme });
  }

  private coin(rng: Rng, p: Phonotactics, id: ConceptId, year: number, taken: Set<Form>): Lexeme {
    const c = concept(id);
    const pos: Pos = c.pos === 'cry' ? 'adv' : c.pos === 'func' && id.startsWith('f:pro:') ? 'pron' : c.pos;
    // What is said all the time is short.
    const short = c.pos === 'func' || c.freq > 25;
    const form = coin(rng, p, { taken, kind: short ? 'func' : pos });
    taken.add(form);
    const l: Lexeme = { id: this.lexemes.length, lect: 0, year, form, pos, concept: id, origin: { t: 'root' }, cls: 0 };
    this.lexemes.push(l);
    this.senses.push({ year, concept: id, lexeme: l.id });
    return l;
  }

  private live(years: number, p: Phonotactics): void {
    const rng = this.rng;
    const speech = new ToySpeech(this, 0);
    let state: PhonState = startState(rng.fork('state'), speech.everything(), p.stress);
    let next = rng.fork('gap', 0).between(20, 100);
    const neighbour = foundGrammar(rng.fork('neighbour'), '10');
    const near = rng.fork('near').chance(0.5) ? rng.fork('near', 'how').range(0.1, 0.8) : 0;
    const crisis = rng.fork('crisis').chance(0.35) ? rng.fork('crisis', 'when').int(years) : -1;
    for (let y = 100; y <= years; y += 100) {
      while (next <= y) {
        const law = proposeLaw(rng.fork('law', next), state, { year: next });
        if (law) {
          this.laws.push({ year: next, value: law });
          this.known.clear();
          state = advance(state, law, next);
          if (state.stress !== at(this.stresses, next)) this.stresses.push({ year: next, value: state.stress });
        }
        next += rng.fork('gap', next).between(40, 100);
      }
      speech.move(y);
      this.replace(y, state, speech);
      const learners = crisis >= 0 && y >= crisis && y < crisis + 200 ? 0.5 : 0;
      const steps = developGrammar({ rng: rng.fork('grammar', y), speech, years: 100, contacts: near > 0 ? [{ grammar: neighbour, weight: near }] : [], learners });
      let g = speech.grammar;
      for (const { change, bound } of steps) {
        const done = bound === undefined ? change : this.withAffix(change, bound, y);
        this.changes.push({ year: y, value: done });
        g = applyGrammarChange(g, done, y);
      }
      if (steps.length > 0) this.grammars.push({ year: y, value: g });
      speech.move(y);
      // The laws have to spare inflected words too, so that a few of them are always looked at.
      state = withForms(state, [...speech.everything(), ...speech.samples()]);
    }
  }

  /** Three words in a hundred are replaced in a century, the durable ones less often. */
  private replace(year: number, state: PhonState, speech: ToySpeech): void {
    const rng = this.rng.fork('replace', year);
    const gone = speech.senses().filter(([c]) => rng.chance(0.075 * (1 - concept(c).keep)));
    if (gone.length === 0) return;
    const p = learn(state.forms, state.stress);
    const taken = new Set(state.forms);
    for (const [c] of gone) this.coin(rng.fork(c), p, c, year, taken);
    speech.move(year);
  }

  private withAffix(change: GrammarChange, form: Form, year: number): GrammarChange {
    const id = this.lexemes.length;
    const from = change.t === 'fuse' || change.t === 'affix' ? change.from : -1;
    this.lexemes.push({ id, lect: 0, year, form, pos: 'affix', concept: from >= 0 ? this.lexemes[from]!.concept : '', origin: from >= 0 ? { t: 'grammaticalised', of: from } : { t: 'root' }, cls: 0 });
    if (change.t === 'fuse') return { ...change, exponent: { ...change.exponent, morph: id } };
    if (change.t === 'affix') return { ...change, affix: { ...change.affix, morph: id } };
    return change;
  }

  /** The language in a year; without one, at the end. */
  speech(year = this.options.years ?? 3000): Speech {
    let s = this.seen.get(year);
    if (!s) this.seen.set(year, (s = new ToySpeech(this, year)));
    return s;
  }

  // What ToySpeech asks for ----------------------------------------------------------------------------------------

  grammarAt = (year: number): Grammar => at(this.grammars, year);
  stressAt = (year: number): StressRule => at(this.stresses, year);

  /** Lexeme per concept in a year, and the ones it had before. */
  wordsAt(year: number): { now: Map<ConceptId, LexemeId>; old: Map<ConceptId, LexemeId[]> } {
    const now = new Map<ConceptId, LexemeId>();
    const old = new Map<ConceptId, LexemeId[]>();
    const until = new Map<LexemeId, number>();
    for (const s of this.senses) {
      if (s.year > year) continue;
      const before = now.get(s.concept);
      if (before !== undefined) {
        old.set(s.concept, [before, ...(old.get(s.concept) ?? [])]);
        until.set(before, s.year);
      }
      now.set(s.concept, s.lexeme);
    }
    // Forgotten after some centuries.
    for (const [c, l] of old) old.set(c, l.filter((id) => year - until.get(id)! <= 600));
    return { now, old };
  }

  private index(year: number): number {
    let n = 0;
    while (n < this.laws.length && this.laws[n]!.year <= year) n++;
    return n;
  }

  evolveAll(forms: readonly Form[], from: number, to: number): Form[] {
    const a = this.index(from);
    const b = this.index(to);
    if (a >= b || forms.length === 0) return forms.slice();
    if (forms.length === 1) {
      const key = `${a}:${b}:${forms[0]!}`;
      let f = this.known.get(key);
      if (f === undefined) this.known.set(key, (f = this.through(forms, a, b)[0]!));
      return [f];
    }
    return this.through(forms, a, b);
  }

  private through(forms: readonly Form[], a: number, b: number): Form[] {
    this.words = pack(forms, this.words);
    for (let i = a; i < b; i++)
      for (const rule of this.laws[i]!.value.rules) {
        run(compile(rule), this.words, this.spare);
        [this.words, this.spare] = [this.spare, this.words];
      }
    return unpack(this.words);
  }

  nameOf(ref: NameRef): Form {
    const key = ref.t === 'month' ? `${ref.t}${ref.id}/${ref.comm}` : `${ref.t}${ref.id}`;
    return coin(this.rng.fork('name', key), foundPhonology(this.rng.fork('sounds')), { kind: 'name' });
  }
}

class ToySpeech implements Speech {
  readonly lect = 0;
  readonly memo = new Map<string, unknown>();
  grammar!: Grammar;
  stress!: StressRule;
  private now!: Map<ConceptId, LexemeId>;
  private old!: Map<ConceptId, LexemeId[]>;
  private lists!: Map<Pos, LexemeId[]>;
  private names!: Map<string, NameForm>;
  private forms!: Map<string, Form>;

  constructor(
    private readonly line: ToyLine,
    public year: number,
  ) {
    this.move(year);
  }

  /** The same language later on, or after something has changed in it. */
  move(year: number): void {
    this.year = year;
    this.grammar = this.line.grammarAt(year);
    this.stress = this.line.stressAt(year);
    const w = this.line.wordsAt(year);
    this.now = w.now;
    this.old = w.old;
    this.lists = new Map();
    this.names = new Map();
    this.forms = new Map();
  }

  senses = (): [ConceptId, LexemeId][] => [...this.now];
  /** All words as they are now. */
  everything = (): Form[] => [...new Set(this.now.values())].map((id) => this.form(id));
  /** Some common words with endings. */
  samples(): Form[] {
    const out: Form[] = [];
    for (const [pos, features] of [
      ['n', [{ num: 'pl' }, { case: 'acc' }, { case: 'gen' }, { case: 'loc' }]],
      ['v', [{ tense: 'past' }, { subj: '1sg' }, { subj: '3pl', tense: 'past' }]],
    ] as const)
      for (const f of features) if (chain(this, pos, f).length > 0) for (const id of this.living(pos).slice(0, 6)) out.push(inflect(this, id, f).form);
    return out;
  }

  word = (c: ConceptId): LexemeId | -1 => this.now.get(c) ?? -1;
  older = (c: ConceptId): readonly LexemeId[] => this.old.get(c) ?? [];
  lexeme = (id: LexemeId): Lexeme => this.line.lexemes[id]!;
  born = (id: LexemeId): number => this.lexeme(id).year;
  freq = (id: LexemeId): number => (hasConcept(this.lexeme(id).concept) ? concept(this.lexeme(id).concept).freq : 1);
  stressAt = (year: number): StressRule => this.line.stressAt(year);

  living(pos: Pos): readonly LexemeId[] {
    let l = this.lists.get(pos);
    if (!l) {
      l = [...new Set(this.now.values())].filter((id) => this.lexeme(id).pos === pos).sort((a, b) => this.freq(b) - this.freq(a) || a - b);
      this.lists.set(pos, l);
    }
    return l;
  }

  form(id: LexemeId, year = this.year): Form {
    const key = `${id}@${year}`;
    let f = this.forms.get(key);
    if (f === undefined) {
      const l = this.lexeme(id);
      this.forms.set(key, (f = this.line.evolveAll([l.form], l.year, year)[0]!));
    }
    return f;
  }

  evolve = (form: Form, from: number, to = this.year): Form => this.line.evolveAll([form], from, to)[0]!;
  evolveAll = (forms: readonly Form[], from: number, to = this.year): Form[] => this.line.evolveAll(forms, from, to);

  name(ref: NameRef): NameForm {
    const key = JSON.stringify(ref);
    let n = this.names.get(key);
    if (!n) this.names.set(key, (n = { form: this.evolve(this.line.nameOf(ref), 0), foreign: false }));
    return n;
  }
}

const LINES = new Map<string, ToyLine>();

/** A toy language by its seed. Kept, because several questions are usually asked about the same one. */
export function toy(seed: string, options: ToyOptions = {}): ToyLine {
  const key = `${seed}|${JSON.stringify(options)}`;
  let l = LINES.get(key);
  if (!l) LINES.set(key, (l = new ToyLine(seed, options)));
  return l;
}
