/**
 * The archive: everything that is written down while the languages of a world run, and from which every later question is
 * answered. All words, all sound laws, and for each lect the list of its innovations.
 *
 * There are some hundred thousand words and innovations, so both are kept as columns of numbers. The objects of the
 * contract (`Lexeme`, `Innovation`) are made from them on demand.
 */
import { Lru } from '../kernel/index.ts';
import type { CommId, NameRef } from '../history/types.ts';
import { POSES, idOf } from './tables.ts';
import { compile, type Rule } from './phon/index.ts';
import type { Form, Grammar, GrammarChange, Innovation, Lect, LectId, Lexeme, LexemeId, LexemeTable, Origin, SoundLaw, StressRule } from './types.ts';

// ---------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------

const ORIGINS = ['root', 'derived', 'compound', 'redup', 'loan', 'calque', 'sound', 'eponym', 'grammaticalised', 'remade'] as const;
const ORIGIN = Object.fromEntries(ORIGINS.map((t, i) => [t, i])) as Record<Origin['t'], number>;
export const LOAN = ORIGIN.loan;
export const SOUND_COINED = ORIGIN.sound;

/** What does not fit into two numbers: the pattern of a derivation, the parts of a compound, the foreign form of a loan. */
type More = string | readonly number[] | NameRef;

/** What a new word needs to say about itself. */
export interface NewWord {
  lect: LectId;
  year: number;
  form: Form;
  /** Position in `POSES` and in `CONCEPTS`. */
  pos: number;
  concept: number;
  origin: Origin;
}

export class Words implements LexemeTable {
  readonly form: Form[] = [];
  readonly lect: number[] = [];
  readonly year: number[] = [];
  readonly concept: number[] = [];
  readonly pos: number[] = [];
  readonly kind: number[] = [];
  readonly a: number[] = [];
  readonly b: number[] = [];
  readonly more = new Map<LexemeId, More>();
  /**
   * The oldest word this one is a reshaping of: *oreja* goes back to *auris* although a little ending has been put to it,
   * and Chinese *laohu*, 'old tiger', to *hu*. Other compounds and loans begin something new and are their own root.
   */
  readonly root: LexemeId[] = [];

  get length(): number {
    return this.form.length;
  }

  add(w: NewWord): LexemeId {
    const id = this.form.length;
    const o = w.origin;
    let a = -1;
    let b = -1;
    let root = id;
    switch (o.t) {
      case 'derived':
        [a, b, root] = [o.base, o.by, this.root[o.base]!];
        if (o.pattern !== '') this.more.set(id, o.pattern);
        break;
      case 'redup':
        [a, root] = [o.base, this.root[o.base]!];
        break;
      case 'grammaticalised':
        [a, root] = [o.of, this.root[o.of]!];
        break;
      case 'remade':
        [a, root] = [o.of, this.root[o.of]!];
        this.more.set(id, o.why);
        break;
      case 'compound': {
        const same = o.parts.find((p) => this.concept[p] === w.concept);
        if (same !== undefined) root = this.root[same]!;
        this.more.set(id, o.parts);
        break;
      }
      case 'loan':
        [a, b] = [o.of, o.from];
        this.more.set(id, o.form);
        break;
      case 'calque':
        [a, b] = [o.of, o.from];
        this.more.set(id, o.parts);
        break;
      case 'eponym':
        this.more.set(id, o.name);
        break;
    }
    this.push(w.form, w.lect, w.year, w.concept, w.pos, ORIGIN[o.t], a, b, root);
    return id;
  }

  push(form: Form, lect: number, year: number, concept: number, pos: number, kind: number, a: number, b: number, root: number): void {
    this.form.push(form);
    this.lect.push(lect);
    this.year.push(year);
    this.concept.push(concept);
    this.pos.push(pos);
    this.kind.push(kind);
    this.a.push(a);
    this.b.push(b);
    this.root.push(root);
  }

  /** The word that a reshaped one goes on: what it was derived, cut down or strengthened from; -1 for a new beginning. */
  source(id: LexemeId): LexemeId | -1 {
    if (this.root[id] === id) return -1;
    if (this.a[id]! >= 0) return this.a[id]!;
    return (this.more.get(id) as readonly number[]).find((p) => this.root[p] === this.root[id]) ?? -1;
  }

  origin(id: LexemeId): Origin {
    const a = this.a[id]!;
    const b = this.b[id]!;
    const more = this.more.get(id);
    const t = ORIGINS[this.kind[id]!]!;
    switch (t) {
      case 'root':
      case 'sound':
        return { t };
      case 'derived':
        return { t, base: a, by: b, pattern: (more as string | undefined) ?? '' };
      case 'compound':
        return { t, parts: [...(more as readonly number[])] };
      case 'redup':
        return { t, base: a };
      case 'loan':
        return { t, of: a, from: b, form: more as Form };
      case 'calque':
        return { t, of: a, from: b, parts: [...(more as readonly number[])] };
      case 'eponym':
        return { t, name: more as NameRef };
      case 'grammaticalised':
        return { t, of: a };
      case 'remade':
        return { t, of: a, why: more as Extract<Origin, { t: 'remade' }>['why'] };
    }
  }

  get(id: LexemeId): Lexeme {
    if (id < 0 || id >= this.form.length) throw new Error(`no such lexeme: ${id}`);
    return {
      id,
      lect: this.lect[id]!,
      year: this.year[id]!,
      form: this.form[id]!,
      pos: POSES[this.pos[id]!]!,
      concept: idOf(this.concept[id]!),
      origin: this.origin(id),
      // Which gender it has follows from what it means and how it sounded; the grammar knows the rules of the language.
      cls: 0,
    };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Innovations
// ---------------------------------------------------------------------------------------------------------------

/** Kinds of entries in a log, in the order in which they take effect within a year. */
export const SOUND = 0;
export const STRESS = 1;
export const FORGET = 2;
export const SENSE = 3;
export const GRAMMAR = 4;

const HOW = ['new-word', 'shift', 'loan', 'replacement'] as const;
export type How = (typeof HOW)[number];

/** What becomes of a word that is pushed out of a meaning: it is lost, stays understood, or lives on in another meaning (>= 0). */
export const NONE = -3;
export const LOST = -2;
export const ARCHAIC = -1;

/** The entry of a new link between meaning and word. */
export const sense = (how: How, oldNow: number): number => SENSE | (HOW.indexOf(how) << 3) | ((oldNow + 3) << 6);
export const kindOf = (code: number): number => code & 7;
export const howOf = (code: number): How => HOW[(code >> 3) & 7]!;
export const oldNowOf = (code: number): number => (code >> 6) - 3;

/** Entries take five numbers: year, kind, and three that depend on the kind. */
export const STRIDE = 5;
/**
 *   SOUND    law, lect it came from or -1
 *   STRESS   number of the rule
 *   FORGET   concept
 *   SENSE    concept, new lexeme, old lexeme or -1
 *   GRAMMAR  number of the change
 */
export type Log = number[] | Int32Array;

// ---------------------------------------------------------------------------------------------------------------
// The archive
// ---------------------------------------------------------------------------------------------------------------

/** What is known about a lect apart from its innovations. */
export interface LectInfo {
  id: LectId;
  parent: LectId | -1;
  family: LectId;
  comm: CommId;
  born: number;
  died: number;
  substrate?: { lect: LectId; strength: number };
}

/** How a founder spoke before its first word is recorded. */
export interface Dawn {
  grammar: Grammar;
  stress: StressRule;
}

export class Archive {
  readonly words = new Words();
  readonly laws: SoundLaw[] = [];
  readonly stresses: StressRule[] = [];
  readonly changes: GrammarChange[] = [];
  readonly infos: LectInfo[] = [];
  readonly logs: Log[] = [];
  /** By lect id of the founders. */
  readonly dawns = new Map<LectId, Dawn>();

  private readonly compiled: (readonly Rule[])[] = [];
  private readonly stressNumbers = new Map<string, number>();

  /** The rules of a law, ready to run. */
  rules(law: number): readonly Rule[] {
    return (this.compiled[law] ??= this.laws[law]!.rules.map(compile));
  }

  addLaw(law: SoundLaw): number {
    this.laws.push(law);
    return this.laws.length - 1;
  }

  addStress(rule: StressRule): number {
    const key = `${rule.t} ${rule.fallback ?? ''}`;
    let n = this.stressNumbers.get(key);
    if (n === undefined) {
      n = this.stresses.length;
      this.stresses.push(rule);
      this.stressNumbers.set(key, n);
    }
    return n;
  }

  addChange(change: GrammarChange): number {
    this.changes.push(change);
    return this.changes.length - 1;
  }

  /** The entry at `i * STRIDE` of a log as the contract has it. */
  innovation(log: Log, i: number): Innovation {
    const o = i * STRIDE;
    const year = log[o]!;
    const code = log[o + 1]!;
    const [a, b, c] = [log[o + 2]!, log[o + 3]!, log[o + 4]!];
    switch (kindOf(code)) {
      case SOUND:
        return { year, t: 'sound', law: this.laws[a]!, from: b };
      case STRESS:
        return { year, t: 'stress', rule: this.stresses[a]! };
      case FORGET:
        return { year, t: 'forget', concept: idOf(a) };
      case GRAMMAR:
        return { year, t: 'grammar', change: this.changes[a]! };
      default: {
        const now = oldNowOf(code);
        const base = { year, t: 'sense' as const, concept: idOf(a), lexeme: b, old: c, how: howOf(code) };
        return now === NONE ? base : { ...base, oldNow: now === ARCHAIC ? 'archaic' : now === LOST ? 'lost' : idOf(now) };
      }
    }
  }
}

/** A lect as the contract shows it. Its innovations are spelled out when somebody asks for them. */
export class RecordedLect implements Lect {
  readonly id: LectId;
  readonly parent: LectId | -1;
  readonly family: LectId;
  readonly comm: CommId;
  readonly born: number;
  readonly died: number;
  readonly substrate?: { lect: LectId; strength: number };
  private readonly archive: Archive;

  constructor(archive: Archive, info: LectInfo) {
    this.archive = archive;
    this.id = info.id;
    this.parent = info.parent;
    this.family = info.family;
    this.comm = info.comm;
    this.born = info.born;
    this.died = info.died;
    if (info.substrate) this.substrate = info.substrate;
  }

  get innovations(): Innovation[] {
    return spelled(this.archive).getOrCompute(this.id, () => {
      const log = this.archive.logs[this.id]!;
      return Array.from({ length: log.length / STRIDE }, (_, i) => this.archive.innovation(log, i));
    });
  }
}

const shelves = new WeakMap<Archive, Lru<LectId, Innovation[]>>();
function spelled(archive: Archive): Lru<LectId, Innovation[]> {
  let shelf = shelves.get(archive);
  if (!shelf) shelves.set(archive, (shelf = new Lru(12)));
  return shelf;
}
