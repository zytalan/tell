/**
 * Sound laws in the notation of the handbooks.
 *
 *     what changes  >  what it becomes  /  where  !  where not
 *
 * SOUNDS are written in IPA. A list on the left is matched position by position with a list on the right; a single
 * result serves for the whole list. Sounds written together are a sequence.
 *
 *     p t k > b d g / V_V          between vowels p, t, k become b, d, g
 *     e o > a                      e and o both become a
 *     aj aw > e o                  two diphthongs become two vowels
 *     s > 0 / _#                   s is lost at the end of the word: 0 (or ∅) is nothing
 *     0 > e / #_s[+stop]           e is put before s + stop at the beginning of a word
 *
 * WHERE is a picture of the surroundings, with _ for the place of the change and # for the edge of the word. Several
 * pictures are separated by commas. What follows ! must not be there.
 *
 *     k > tʃ / _i, _e ! s_         before i or e, but not after s
 *     l > w / V_{C #}              { } holds alternatives: a consonant or the end of the word
 *     a > e / _C0i                 C0: any number of consonants, also none; C1: at least one
 *     o > u / _(N)?#               ( )? : there may be a nasal
 *     r > l / _..r                 .. : anything may stand between
 *     V > V: / _.                  . is a syllable break: vowels lengthen in open syllables
 *
 * CLASSES are capital letters: V vowel, C consonant, N nasal, L liquid, G glide, R any of these three, T voiceless stop,
 * D voiced stop, P any stop, S fricative, O any stop, affricate or fricative, K velar.
 * A BRACKET names features with + and -. After a class or after braces it narrows them; by itself it means any sound that
 * has the features. On the right it changes them; if there is no such sound, the old one stays.
 *
 *     [+stop -voice] > [+voice] / V_[+sonorant]
 *     V[-stress] > 0 / C_C#        an unstressed vowel is lost
 *     {e o}[-stress] > {i u}       unstressed e and o become i and u
 *     T > S / V_V                  a class on the right does the same: voiceless stops become fricatives
 *
 * SEQUENCES AND COPIES. As soon as a class, a bracket or braces stand on the left, the left side is one sequence. A class
 * letter on the right repeats what it matched on the left, : makes it long, and numbers refer to the pieces of the
 * sequence, or to groups in parentheses if there are any (also those in the environment).
 *
 *     Vh > V: / _C                 h is lost and the vowel before it becomes long
 *     VN > V[+nasal] 0 / _{C #}    vowel and nasal melt into a nasal vowel
 *     (C)(L) > 2 1 / V_#           the two change places
 *     PP > 2 2                     the first of two stops becomes like the second
 *     C: > C                       a long consonant becomes short; V: > V a long vowel
 *     0 > 1 / (V)C_#               the vowel is echoed after the last consonant
 *
 * AGREEMENT. α (or β) stands for the same value in two places; -α for the opposite one.
 *
 *     N > [αplace] / _O[αplace]    a nasal takes the place of the consonant after it
 *
 * STEP BY STEP. A law looks at the word as it was and changes all places at once. With >> it goes through the word from
 * left to right, sees what it has already changed, and starts again until nothing changes. Harmony works like that.
 *
 *     a o u >> æ ø y / V[+front]C0_
 *     V[-stress] >> 0 / VC_CV (from the right)
 *
 * STRESS AND TONE. ˈa or V[+stress] is a vowel under stress. Tones are the features H L M R F (high, low, mid, rising,
 * falling), or tone for any of them, or the usual accents: á à ā ǎ â. A vowel that changes keeps its stress and its tone.
 * When a stressed vowel is lost, the stress moves to its neighbour. A word has one stress: giving it to a vowel takes it
 * from the other one. [+heavy] is a vowel that is long or whose syllable is closed.
 */
import { Lru } from '../../kernel/index.ts';
import type { Form, SoundLaw } from '../types.ts';
import {
  agreeTable,
  agreementValue,
  askTable,
  changeTable,
  featureNamed,
  FEATURE_NAMES,
  has,
  settable,
  type Agreement,
  type Feature,
  type Want,
} from './features.ts';
import { NotationError, ipaOf, readSound, spell } from './ipa.ts';
import { CODE_SPACE, SEGMENTS, SEG_MASK, STRESS_BIT, TONE_MASK } from './segments.ts';
import { breakBefore, heavyAt } from './syllable.ts';

// ---------------------------------------------------------------------------------------------------------------
// The rule as written
// ---------------------------------------------------------------------------------------------------------------

/** One entry of a bracket. `greek` carries a value between places instead of asking for + or -. */
interface FeatureUse {
  name: Feature | 'place' | 'height';
  on: boolean;
  greek?: 'α' | 'β';
}

/** Where in the source something stands, for messages. */
interface Span {
  at: number;
  end: number;
}

type Elem = Span &
  (
    | { t: 'sound'; code: number; stressed: boolean }
    /** A class letter, a bracket, or both. */
    | { t: 'class'; letter: string; feats: FeatureUse[] }
    /** A sound that occurs twice: a long consonant. */
    | { t: 'twin'; of: Elem }
    | { t: 'edge' }
    | { t: 'break' }
    | { t: 'any' }
    | { t: 'nothing' }
    /** Alternatives, possibly narrowed by a bracket. */
    | { t: 'braces'; alts: Elem[][]; feats: FeatureUse[] }
    | { t: 'group'; body: Elem[]; optional: boolean }
    | { t: 'many'; min: number; of: Elem }
    /** A number, on the right possibly with changes. */
    | { t: 'ref'; n: number; feats: FeatureUse[]; twice: boolean }
  );

interface Place {
  left: Elem[];
  right: Elem[];
}

type Mode = 'at once' | 'from the left' | 'from the right';

interface Written {
  /** Words of the left side; a list when `list`, else one sequence. */
  from: Elem[][];
  to: Elem[][];
  list: boolean;
  where: Place[];
  not: Place[];
  mode: Mode;
}

const CLASSES: Record<string, Want[]> = {
  V: [['syllabic', true]],
  C: [['syllabic', false]],
  N: [['syllabic', false], ['nasal', true]],
  L: [['liquid', true]],
  G: [['glide', true]],
  R: [['sonorant', true], ['syllabic', false]],
  T: [['stop', true], ['voice', false]],
  D: [['stop', true], ['voice', true]],
  P: [['stop', true]],
  S: [['fricative', true]],
  O: [['obstruent', true]],
  K: [['velar', true]],
};
const CLASS_LIST = Object.keys(CLASSES).join(' ');

/** What a class letter does on the right when nothing on the left bears it. */
const CLASS_AS_CHANGE: Record<string, Want[]> = {
  N: [['nasal', true]],
  G: [['glide', true]],
  T: [['stop', true], ['voice', false]],
  D: [['stop', true], ['voice', true]],
  P: [['stop', true]],
  S: [['fricative', true]],
  K: [['velar', true]],
};

// ---------------------------------------------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------------------------------------------

/** Closest feature name to a misspelt one, for the error message. */
function suggestion(word: string): string {
  const w = word.toLowerCase();
  const near = FEATURE_NAMES.find((n) => n.length > 2 && (n.startsWith(w) || w.startsWith(n))) ?? FEATURE_NAMES.find((n) => n.length > 3 && oneApart(n, w));
  return near ? `. Did you mean "${near}"?` : '';
}

/** Whether two words differ by one letter added, dropped, changed or swapped with its neighbour. */
function oneApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i);
  const y = b.slice(i);
  return (
    x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

class Parser {
  private i = 0;
  private stop: number;
  private readonly text: string;
  private readonly at: number[];

  constructor(private readonly source: string) {
    const s = spell(source);
    this.text = s.text;
    this.at = s.at;
    this.stop = this.text.length;
  }

  private fail(message: string, from = this.i, to = from + 1): never {
    const a = this.at[Math.min(from, this.at.length - 1)]!;
    const b = this.at[Math.min(to, this.at.length - 1)]!;
    throw new NotationError(message, this.source, a, b - a);
  }

  /** Ordinary words in the source: spelling has turned their g into the phonetic letter. */
  private latin(from: number, to: number): string {
    return this.text.slice(from, to).replaceAll('ɡ', 'g');
  }

  private span(from: number): Span {
    return { at: from, end: this.i };
  }

  private spaces(): boolean {
    const from = this.i;
    while (this.i < this.stop && /\s/.test(this.text[this.i]!)) this.i++;
    return this.i > from;
  }

  /** A bracket left open would swallow the arrow and everything after it, so look for one before anything else. */
  private closed(): void {
    const open: number[] = [];
    for (let i = 0; i < this.stop; i++) {
      if ('[{('.includes(this.text[i]!)) open.push(i);
      else if (']})'.includes(this.text[i]!)) open.pop();
    }
    if (open.length > 0) this.fail(`This ${this.text[open[0]!]!} is never closed`, open[0]);
  }

  /** First place of one of the characters outside all brackets, or -1. */
  private find(chars: string, from: number, to: number): number {
    let depth = 0;
    for (let i = from; i < to; i++) {
      const ch = this.text[i]!;
      if ('[{('.includes(ch)) depth++;
      else if (']})'.includes(ch)) depth--;
      else if (depth === 0 && chars.includes(ch)) return i;
    }
    return -1;
  }

  rule(): Written {
    if (this.text.trim() === '') this.fail('Write a law, for example  p t k > b d g / V_V', 0, 0);
    let mode: Mode = 'at once';
    const option = /\(\s*(from the right|from the left|right to left|left to right)\s*\)\s*$/.exec(this.latin(0, this.stop));
    if (option) {
      mode = option[1] === 'from the right' || option[1] === 'right to left' ? 'from the right' : 'from the left';
      this.stop = option.index;
    }
    this.closed();
    const arrow = this.find('>→⇒', 0, this.stop);
    if (arrow < 0) this.fail('There is no > between what changes and what it becomes', 0, this.stop);
    let after = arrow + 1;
    const second = /^\s*[>→]/.exec(this.text.slice(after, this.stop));
    if (second || this.text[arrow] === '⇒') {
      if (second) after += second[0].length;
      if (mode === 'at once') mode = 'from the left';
    } else if (option) this.fail('A direction only makes sense for laws written with >>', option.index, this.text.length);
    const slash = this.find('/', after, this.stop);
    const bang = this.find('!', after, this.stop);
    if (bang >= 0 && slash > bang) this.fail('The exceptions after ! come last', bang);
    const end = this.stop;
    const toEnd = slash >= 0 ? slash : bang >= 0 ? bang : end;
    const from = this.words(0, arrow);
    const to = this.words(after, toEnd);
    if (from.length === 0) this.fail('Nothing stands to the left of >', arrow);
    if (to.length === 0) this.fail('Nothing stands to the right of >. Write 0 if the sound is lost', arrow);
    const where = slash >= 0 ? this.places(slash + 1, bang >= 0 ? bang : end) : [];
    const not = bang >= 0 ? this.places(bang + 1, end) : [];
    const list = from.every((w) => w.every((e) => e.t === 'sound' || e.t === 'nothing' || (e.t === 'twin' && e.of.t === 'sound')));
    return { from, to, list, where, not, mode };
  }

  /** Items between two places, split at spaces outside brackets. */
  private words(from: number, to: number): Elem[][] {
    const stop = this.stop;
    this.i = from;
    this.stop = to;
    const out: Elem[][] = [];
    this.spaces();
    let word: Elem[] = [];
    while (this.i < this.stop) {
      word.push(this.elem());
      if (this.spaces() || this.i >= this.stop) {
        out.push(word);
        word = [];
      }
    }
    this.stop = stop;
    return out;
  }

  private places(from: number, to: number): Place[] {
    const out: Place[] = [];
    let a = from;
    for (;;) {
      const comma = this.find(',', a, to);
      const b = comma < 0 ? to : comma;
      if (this.text.slice(a, b).trim() === '') this.fail('An environment is missing here', Math.max(a - 1, 0), b);
      const gap = this.find('_', a, b);
      if (gap < 0) this.fail('The environment needs a _ to show where the change happens', a, b);
      const again = this.find('_', gap + 1, b);
      if (again >= 0) this.fail('There can be only one _ in an environment', again);
      out.push({ left: this.words(a, gap).flat(), right: this.words(gap + 1, b).flat() });
      if (comma < 0) return out;
      a = comma + 1;
    }
  }

  private elem(): Elem {
    const from = this.i;
    const ch = this.text[this.i]!;
    if (ch === '#') {
      this.i++;
      return { t: 'edge', ...this.span(from) };
    }
    if (ch === '.' || ch === '…') {
      while (this.i < this.stop && (this.text[this.i] === '.' || this.text[this.i] === '…')) this.i++;
      return { t: ch === '.' && this.i === from + 1 ? 'break' : 'any', ...this.span(from) };
    }
    if (ch === '0' || ch === '∅') {
      this.i++;
      return { t: 'nothing', ...this.span(from) };
    }
    if (/[1-9]/.test(ch)) {
      this.i++;
      const feats = this.text[this.i] === '[' ? this.bracket() : [];
      const twice = this.colon();
      return { t: 'ref', n: Number(ch), feats, twice, ...this.span(from) };
    }
    if (ch === '{') return this.braces();
    if (ch === '(') return this.group();
    if (ch === '[') return this.repeated({ t: 'class', letter: '', feats: this.bracket(), ...this.span(from) }, from);
    if (')]}'.includes(ch)) this.fail(`This ${ch} was never opened`);
    let stressed = false;
    if (ch === 'ˈ' || ch === "'") {
      stressed = true;
      this.i++;
    }
    const letter = this.text[this.i] ?? '';
    if (/[A-Z]/.test(letter)) {
      if (!Object.hasOwn(CLASSES, letter)) this.fail(`Unknown class "${letter}". The classes are ${CLASS_LIST}`);
      this.i++;
      const narrowed = (): FeatureUse[] => (this.i < this.stop && this.text[this.i] === '[' ? this.bracket() : []);
      const feats = narrowed();
      if (stressed) feats.push({ name: 'stress', on: true });
      if (this.colon()) {
        feats.push(...narrowed());
        if (letter === 'V') feats.push({ name: 'long', on: true });
        else return this.repeated({ t: 'twin', of: { t: 'class', letter, feats, ...this.span(from) }, ...this.span(from) }, from);
      }
      return this.repeated({ t: 'class', letter, feats, ...this.span(from) }, from);
    }
    const s = this.i < this.stop ? readSound(this.text, this.i) : undefined;
    if (!s) this.fail(`Unknown sound "${this.source.slice(this.at[this.i]!, this.at[this.i + 1])}"`, this.i);
    this.i = s.end;
    if (stressed && s.code < 0x80) this.fail('Only a vowel can bear the stress', from);
    const sound: Elem = { t: 'sound', code: s.code, stressed, ...this.span(from) };
    return s.twice ? { t: 'twin', of: sound, ...this.span(from) } : sound;
  }

  /** The 0 or 1 after a class: any number of, at least one. */
  private repeated(of: Elem, from: number): Elem {
    const ch = this.i < this.stop ? this.text[this.i]! : '';
    if (!'01₀₁'.includes(ch) || ch === '') return of;
    this.i++;
    return { t: 'many', min: ch === '0' || ch === '₀' ? 0 : 1, of, ...this.span(from) };
  }

  private colon(): boolean {
    if (this.i >= this.stop || this.text[this.i] !== 'ː') return false;
    this.i++;
    return true;
  }

  private braces(): Elem {
    const from = this.i++;
    const alts: Elem[][] = [];
    let alt: Elem[] = [];
    const flush = (): void => {
      if (alt.length > 0) alts.push(alt);
      alt = [];
    };
    for (;;) {
      const ch = this.text[this.i]!;
      if (ch === '}') break;
      if (ch === ',' || /\s/.test(ch)) {
        flush();
        this.i++;
      } else alt.push(this.elem());
    }
    flush();
    this.i++;
    if (alts.length === 0) this.fail('There is nothing between the braces', from, this.i);
    const feats = this.i < this.stop && this.text[this.i] === '[' ? this.bracket() : [];
    return this.repeated({ t: 'braces', alts, feats, ...this.span(from) }, from);
  }

  private group(): Elem {
    const from = this.i++;
    const body: Elem[] = [];
    for (;;) {
      this.spaces();
      if (this.text[this.i] === ')') break;
      body.push(this.elem());
    }
    this.i++;
    if (body.length === 0) this.fail('There is nothing between the parentheses', from, this.i);
    const optional = this.i < this.stop && this.text[this.i] === '?';
    if (optional) this.i++;
    return { t: 'group', body, optional, ...this.span(from) };
  }

  private bracket(): FeatureUse[] {
    const from = this.i++;
    const out: FeatureUse[] = [];
    for (;;) {
      while (this.i < this.stop && /[\s,]/.test(this.text[this.i]!)) this.i++;
      if (this.text[this.i] === ']') break;
      const start = this.i;
      const sign = this.text[this.i]!;
      const signed = '+-−–'.includes(sign);
      if (signed) this.i++;
      const greek = this.text[this.i] === 'α' || this.text[this.i] === 'β' ? (this.text[this.i++] as 'α' | 'β') : undefined;
      const word = /^[A-Za-z]+/.exec(this.latin(this.i, this.stop))?.[0] ?? '';
      if (word === '') this.fail('A feature is missing here', start, this.i + 1);
      this.i += word.length;
      if (!signed && !greek) this.fail(`Write + or - before "${word}"`, start, this.i);
      const name = greek && (word === 'place' || word === 'height') ? word : featureNamed(word);
      if (!name) this.fail(`Unknown feature "${word}"${suggestion(word)}`, this.i - word.length, this.i);
      out.push({ name, on: sign === '+' || !signed, ...(greek ? { greek } : {}) });
    }
    this.i++;
    if (out.length === 0) this.fail('There is nothing between the brackets', from, this.i);
    return out;
  }

  /** Later stages find more to complain about; they know only the span. */
  complain(message: string, span: Span): never {
    this.fail(message, span.at, Math.max(span.end, span.at + 1));
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Writer
// ---------------------------------------------------------------------------------------------------------------

function writeFeats(feats: readonly FeatureUse[]): string {
  return feats.length === 0 ? '' : `[${feats.map((f) => (f.greek ? (f.on ? '' : '-') + f.greek : f.on ? '+' : '-') + f.name).join(' ')}]`;
}

function writeElem(e: Elem): string {
  switch (e.t) {
    case 'sound':
      return (e.stressed ? 'ˈ' : '') + ipaOf(e.code);
    case 'class': {
      const long = e.letter === 'V' && e.feats.some((f) => f.name === 'long' && f.on && !f.greek);
      return e.letter + writeFeats(long ? e.feats.filter((f) => f.name !== 'long') : e.feats) + (long ? ':' : '');
    }
    case 'twin':
      return writeElem(e.of) + (e.of.t === 'sound' ? 'ː' : ':');
    case 'edge':
      return '#';
    case 'break':
      return '.';
    case 'any':
      return '..';
    case 'nothing':
      return '0';
    case 'braces':
      return `{${e.alts.map(writeSequence).join(' ')}}${writeFeats(e.feats)}`;
    case 'group':
      return `(${writeSequence(e.body)})${e.optional ? '?' : ''}`;
    case 'many':
      return writeElem(e.of) + e.min;
    case 'ref':
      return e.n + writeFeats(e.feats) + (e.twice ? ':' : '');
  }
}

function writeSequence(items: readonly Elem[]): string {
  let out = '';
  items.forEach((e, k) => {
    const s = writeElem(e);
    const before = items[k - 1];
    // Two sounds that would read as one when written together are kept apart.
    if (before?.t === 'sound' && e.t === 'sound' && readSound(spell(out.slice(-3) + s).text, Math.max(0, Math.min(3, out.length) - ipaOf(before.code).length))?.code !== before.code)
      out += ' ';
    out += s;
  });
  return out;
}

function writePlace(p: Place): string {
  return `${writeSequence(p.left)}_${writeSequence(p.right)}`;
}

function write(w: Written): string {
  const words = (x: Elem[][]): string => x.map(writeSequence).join(' ');
  let s = `${w.list ? words(w.from) : writeSequence(w.from.flat())} ${w.mode === 'at once' ? '>' : '>>'} ${words(w.to)}`;
  if (w.where.length > 0) s += ` / ${w.where.map(writePlace).join(', ')}`;
  if (w.not.length > 0) s += ` ! ${w.not.map(writePlace).join(', ')}`;
  if (w.mode === 'from the right') s += ' (from the right)';
  return s;
}

// ---------------------------------------------------------------------------------------------------------------
// The rule as run
// ---------------------------------------------------------------------------------------------------------------

/** A condition on one sound beyond its table. */
interface Extra {
  /** Must be (or not be) the vowel of a heavy syllable. */
  heavy?: boolean;
  /** Greek letters: 0 is α, 1 is β. */
  agree: { what: Agreement; slot: number; same: boolean }[];
  /** Numbered group this sound belongs to, or -1. A second visit to a number must find the same sound. */
  cell: number;
}

/** One sound of the stretch that changes. */
interface Part {
  tab: Uint8Array | null;
  /** For a plain sound: (code & mask) === want. */
  mask: number;
  want: number;
  extra: Extra | null;
}

/** One piece of the result. */
interface Out {
  /** Sound to write, or -1 for a copy. */
  code: number;
  /** For a copy: index of the part, or of the numbered group in the environment if `cell`. */
  of: number;
  cell: boolean;
  map: Uint16Array | null;
  agree: { what: Agreement; slot: number; same: boolean }[];
  twice: boolean;
}

interface Target {
  parts: Part[];
  outs: Out[];
  /** Part k is repeated somewhere in the result. */
  copied: boolean[];
  /** Part that is numbered group k + 1 of the left side, or -1 for groups of several sounds. */
  groups: number[];
  /** Index in `outs` of the written vowel that takes the stress when several could, or -1. */
  peak: number;
  /** One sound becomes one written sound: the common case, handled without ceremony. */
  simple: number;
}

const TAB = 0;
const MANY = 1;
const ALT = 2;
const BREAK = 3;

/** One step of an environment, read outwards from the place of change. */
interface Step {
  op: number;
  tab: Uint8Array;
  extra: Extra | null;
  min: number;
  alts: (Step | null)[];
  next: Step | null;
}

interface Env {
  left: Step | null;
  right: Step | null;
}

/** A compiled sound law. Its text is in canonical spelling. */
export interface Rule {
  readonly text: string;
  readonly mode: Mode;
  /** @internal */
  readonly targets: Target[];
  /** Targets that can begin with a segment id. @internal */
  readonly byId: (Target[] | undefined)[];
  /** 1 for the segment ids with which there are any: most sounds of a text are passed over by a look at this. @internal */
  readonly begins: Uint8Array;
  /**
   * What the sound before and the sound after the stretch have to be, whatever else is asked of the surroundings; null
   * where anything may stand. Nearly every place that is given up is given up at this look. `right` stands for stretches of
   * `span` sounds and is null when the targets differ in length. @internal
   */
  readonly left: Uint8Array | null;
  readonly right: Uint8Array | null;
  readonly span: number;
  /** Nothing is asked of the surroundings beyond `left` and `right`. @internal */
  readonly near: boolean;
  /** Puts in sounds where there were none. @internal */
  readonly insertion: boolean;
  /** @internal */
  readonly where: Env[];
  /** @internal */
  readonly not: Env[];
  /** Uses numbered groups in the environment or Greek letters. @internal */
  readonly binds: boolean;
  /** Pairs of sounds that a plain list maps onto each other, 0 for loss. Empty for other rules. */
  readonly pairs: readonly (readonly [from: number, to: number])[];
}

const NO_TABLE = new Uint8Array(0);

class Builder {
  private binds = false;
  /** Letters and spans of the elements of a sequence on the left, for copies. */
  private leftParts: { elem: Elem; part: number }[] = [];
  private groupsLeft: number[][] = [];
  private envGroups = 0;

  constructor(
    private readonly w: Written,
    private readonly parser: Parser,
  ) {}

  build(text: string): Rule {
    const { w } = this;
    const insertion = w.from.length === 1 && w.from[0]!.length === 1 && w.from[0]![0]!.t === 'nothing';
    if (insertion && w.where.length === 0) this.parser.complain('To put in a sound, say where: 0 > e / #_sC', { at: 0, end: 1 });
    let targets: Target[];
    const pairs: [number, number][] = [];
    if (insertion) {
      targets = [this.target([], w.to.flat())];
      const only = w.to.flat();
      if (only.length === 1 && only[0]!.t === 'sound') pairs.push([0, only[0]!.code & SEG_MASK]);
    } else if (w.list) {
      targets = this.listTargets(pairs);
    } else {
      targets = [this.sequenceTarget()];
    }
    const where = w.where.map((p) => this.env(p));
    // Groups of the environment can only be counted once it has been read, so check references last.
    for (const t of targets)
      for (const o of t.outs)
        if (o.cell && o.of >= this.groupsLeft.length + this.envGroups) this.parser.complain(`There is no group ${o.of + 1}`, { at: 0, end: 1 });
    const not = w.not.map((p) => this.env(p));
    const byId: (Target[] | undefined)[] = new Array<Target[] | undefined>(256).fill(undefined);
    const begins = new Uint8Array(256);
    if (!insertion)
      for (const t of targets)
        for (const id of starts(t.parts[0]!)) {
          (byId[id] ??= []).push(t);
          begins[id] = 1;
        }
    const span = targets[0]!.parts.length;
    const even = targets.every((t) => t.parts.length === span);
    // Where a list has both "a" and "ai", the longer one is tried first.
    if (!even) for (const l of byId) l?.sort((a, b) => b.parts.length - a.parts.length);
    const single = (s: Step | null): boolean => s === null || (s.op === TAB && s.extra === null && s.next === null);
    return {
      text,
      mode: w.mode,
      targets,
      byId,
      begins,
      left: beginnings(where.map((x) => x.left)),
      right: even ? beginnings(where.map((x) => x.right)) : null,
      span,
      near: even && not.length === 0 && (where.length === 0 || (where.length === 1 && single(where[0]!.left) && single(where[0]!.right))),
      insertion,
      where,
      not,
      binds: this.binds,
      pairs,
    };
  }

  // -- the left side ------------------------------------------------------------------------------------------

  private listTargets(pairs: [number, number][]): Target[] {
    const { from, to } = this.w;
    const one = to.length === 1;
    if (!one && to.length !== from.length) {
      const hint = from.length === 1 ? '. Write them together if you mean a sequence' : '';
      this.parser.complain(`${count(from.length)} on the left but ${to.length} on the right${hint}`, { at: to[0]![0]!.at, end: to[to.length - 1]!.at(-1)!.end });
    }
    return from.map((word, k) => {
      const parts: Part[] = [];
      this.leftParts = [];
      for (const e of word) {
        if (e.t === 'nothing') this.parser.complain('0 on the left stands for a place where there was nothing, and must stand alone', e);
        this.addPart(e, parts);
      }
      const out = to[one ? 0 : k]!;
      if (out.length > 1 && out.some((e) => e.t === 'nothing')) this.parser.complain('0 means that nothing is left, so it must stand alone', out.find((e) => e.t === 'nothing')!);
      const t = this.target(parts, out);
      if (word.length === 1 && word[0]!.t === 'sound' && out.length === 1 && (out[0]!.t === 'sound' || out[0]!.t === 'nothing'))
        pairs.push([word[0]!.code & SEG_MASK, out[0]!.t === 'sound' ? out[0]!.code & SEG_MASK : 0]);
      return t;
    });
  }

  private sequenceTarget(): Target {
    const parts: Part[] = [];
    this.leftParts = [];
    for (const e of this.w.from.flat()) this.addPart(e, parts);
    return this.target(parts, this.w.to.flat());
  }

  private addPart(e: Elem, parts: Part[]): void {
    const first = parts.length;
    switch (e.t) {
      case 'sound':
      case 'class':
      case 'braces':
        parts.push(this.part(e));
        this.leftParts.push({ elem: e, part: first });
        return;
      case 'twin': {
        const a = this.part(e.of);
        parts.push(a, { ...a, extra: { heavy: undefined, agree: [], cell: -2 - first } });
        this.leftParts.push({ elem: e, part: first });
        return;
      }
      case 'group':
        if (e.optional) this.parser.complain('Optional sounds can only stand in the environment', e);
        for (const x of e.body) this.addPart(x, parts);
        this.groupsLeft.push(Array.from({ length: parts.length - first }, (_, k) => first + k));
        return;
      case 'ref': {
        const g = this.groupsLeft[e.n - 1];
        if (!g || g.length !== 1) this.parser.complain(`There is no group ${e.n} before this`, e);
        parts.push({ ...parts[g[0]!]!, extra: { agree: [], cell: -2 - g[0]! } });
        this.leftParts.push({ elem: e, part: first });
        return;
      }
      case 'edge':
        this.parser.complain('The word edge # belongs after the slash', e);
        break;
      case 'many':
        this.parser.complain('An open number of sounds can only stand in the environment', e);
        break;
      case 'nothing':
        this.parser.complain('0 on the left stands for a place where there was nothing, and must stand alone', e);
        break;
      default:
        this.parser.complain('This can only stand in the environment', e);
    }
  }

  private part(e: Elem): Part {
    if (e.t === 'sound') {
      const mask = SEG_MASK | ((e.code & TONE_MASK) !== 0 ? TONE_MASK : 0) | (e.stressed ? STRESS_BIT : 0);
      return { tab: null, mask, want: e.code | (e.stressed ? STRESS_BIT : 0), extra: null };
    }
    const { tab, extra } = this.single(e);
    return { tab, mask: 0, want: 0, extra };
  }

  /** The lookup table for something that stands for exactly one sound (or the edge of the word). */
  private single(e: Elem): { tab: Uint8Array; extra: Extra | null } {
    if (e.t === 'edge') return { tab: EDGE, extra: null };
    if (e.t === 'any') return { tab: ANY, extra: null };
    if (e.t === 'sound') return { tab: soundTable(e.code, e.stressed), extra: null };
    if (e.t !== 'class' && e.t !== 'braces') this.parser.complain('This cannot stand here', e);
    const wants: Want[] = e.t === 'class' ? [...(CLASSES[e.letter] ?? [])] : [];
    const extra: Extra = { agree: [], cell: -1 };
    for (const f of e.feats) {
      if (f.greek) {
        this.binds = true;
        extra.agree.push({ what: agreementOf(f, this.parser, e), slot: f.greek === 'α' ? 0 : 1, same: f.on });
      } else if (f.name === 'heavy') extra.heavy = f.on;
      else wants.push([f.name as Want[0], f.on]);
    }
    let tab = askTable(wants);
    if (e.t === 'braces') {
      const all = e.alts.map((a) => (a.length === 1 ? this.single(a[0]!) : undefined));
      if (all.some((x) => !x || x.extra)) this.parser.complain('Here the braces can only hold single sounds', e);
      const any = union(all.map((x) => x!.tab));
      tab = wants.length > 0 ? both(any, tab) : any;
    }
    if (!tab.includes(1)) this.parser.complain('No sound has all of these features', e);
    return { tab, extra: extra.agree.length > 0 || extra.heavy !== undefined ? extra : null };
  }

  // -- the right side -----------------------------------------------------------------------------------------

  private target(parts: Part[], result: Elem[]): Target {
    const outs: Out[] = [];
    const seen: Record<string, number> = {};
    let bracesSeen = 0;
    result.forEach((e, k) => {
      const copy = (of: number, feats: FeatureUse[], twice: boolean, cell = false): void => {
        outs.push({ code: -1, of, cell, ...this.changes(feats, e), twice });
      };
      switch (e.t) {
        case 'nothing':
          return;
        case 'sound':
          outs.push({ code: e.code | (e.stressed ? STRESS_BIT : 0), of: -1, cell: false, map: null, agree: [], twice: false });
          return;
        case 'twin':
          if (e.of.t === 'sound') outs.push({ code: e.of.code, of: -1, cell: false, map: null, agree: [], twice: true });
          else if (e.of.t === 'class') this.letterCopy(e.of, seen, k, (of, feats) => copy(of, feats, true));
          return;
        case 'class':
          this.letterCopy(e, seen, k, (of, feats) => copy(of, feats, false));
          return;
        case 'ref': {
          // Numbers count the groups, those of the left side first; without any groups, the pieces of the left side.
          const outside = this.w.where.some((w) => [...w.left, ...w.right].some(isNumbered));
          if (this.groupsLeft.length > 0 || outside || parts.length === 0) {
            const g = this.groupsLeft[e.n - 1];
            if (g) for (const of of g) copy(of, e.feats, e.twice);
            else {
              this.binds = true;
              copy(e.n - 1, e.feats, e.twice, true);
            }
          } else {
            const p = this.leftParts[e.n - 1];
            if (p) copy(p.part, e.feats, e.twice);
            else this.parser.complain(`There is no piece ${e.n} on the left`, e);
          }
          return;
        }
        case 'braces': {
          if (e.feats.length > 0) this.parser.complain('Write the sounds themselves instead of a bracket after }', e);
          const onLeft = this.leftParts.filter((p) => p.elem.t === 'braces')[bracesSeen++];
          if (!onLeft || onLeft.elem.t !== 'braces' || onLeft.elem.alts.length !== e.alts.length)
            this.parser.complain('Braces on the right need braces with as many sounds on the left', e);
          outs.push({ code: -1, of: onLeft.part, cell: false, map: this.bracesMap(onLeft.elem.alts, e.alts, e), agree: [], twice: false });
          return;
        }
        default:
          this.parser.complain('This cannot stand to the right of >', e);
      }
    });
    let peak = -1;
    outs.forEach((o, k) => {
      if (o.code < 0x80 || (o.code & 0x80) === 0) return;
      const height = (x: number): number => (SEGMENTS[x & SEG_MASK] as { height: number }).height;
      if (peak < 0 || height(o.code) < height(outs[peak]!.code)) peak = k;
    });
    const copied = parts.map((_, k) => outs.some((o) => o.code < 0 && !o.cell && o.of === k));
    const plain = parts.length === 1 && parts[0]!.extra === null && outs.length === 1 && outs[0]!.code >= 0 && outs[0]!.code <= SEG_MASK && !outs[0]!.twice;
    return { parts, outs, copied, groups: this.groupsLeft.map((g) => (g.length === 1 ? g[0]! : -1)), peak, simple: plain ? outs[0]!.code : -1 };
  }

  private letterCopy(e: Elem & { t: 'class' }, seen: Record<string, number>, k: number, copy: (of: number, feats: FeatureUse[]) => void): void {
    if (e.letter === '') {
      const p = this.leftParts[Math.min(k, this.leftParts.length - 1)];
      if (!p || k >= Math.max(1, this.leftParts.length)) this.parser.complain('There is no sound on the left that this bracket could change', e);
      copy(p.part, e.feats);
      return;
    }
    const letterOf = (x: Elem): string => (x.t === 'class' ? x.letter : x.t === 'twin' && x.of.t === 'class' ? x.of.letter : '');
    const same = this.leftParts.filter((p) => letterOf(p.elem) === e.letter);
    if (same.length > 0) {
      const n = seen[e.letter] ?? 0;
      seen[e.letter] = n + 1;
      const { elem, part } = same[Math.min(n, same.length - 1)]!;
      // V: > V says that the vowel becomes short, as C: > C does for consonants.
      const shortens = elem.t === 'class' && elem.feats.some(isLong) && !e.feats.some((f) => f.name === 'long');
      copy(part, shortens ? [...e.feats, { name: 'long', on: false }] : e.feats);
      return;
    }
    const change = CLASS_AS_CHANGE[e.letter];
    const p = this.leftParts[Math.min(k, this.leftParts.length - 1)];
    if (!change || !p) this.parser.complain(`${e.letter} on the right repeats a sound, but there is no ${e.letter} on the left`, e);
    copy(p.part, [...change.map(([name, on]): FeatureUse => ({ name, on })), ...e.feats]);
  }

  private changes(feats: FeatureUse[], e: Elem): { map: Uint16Array | null; agree: Out['agree'] } {
    const wants: Want[] = [];
    const agree: Out['agree'] = [];
    for (const f of feats) {
      if (f.greek) {
        this.binds = true;
        agree.push({ what: agreementOf(f, this.parser, e), slot: f.greek === 'α' ? 0 : 1, same: f.on });
      } else if (f.name === 'place' || f.name === 'height' || !settable(f.name) || f.name === 'heavy')
        this.parser.complain(`"${f.name}" can be asked for but not given. Write the sounds themselves`, e);
      else wants.push([f.name, f.on]);
    }
    return { map: wants.length > 0 ? changeTable(wants) : null, agree };
  }

  private bracesMap(from: Elem[][], to: Elem[][], e: Elem): Uint16Array {
    const map = new Uint16Array(CODE_SPACE);
    for (let c = 0; c < CODE_SPACE; c++) map[c] = c;
    from.forEach((a, k) => {
      const x = a[0]!;
      const y = to[k]![0]!;
      if (a.length !== 1 || to[k]!.length !== 1 || x.t !== 'sound' || y.t !== 'sound') this.parser.complain('Braces on both sides can only pair single sounds', e);
      for (let marks = 0; marks < CODE_SPACE; marks += SEG_MASK + 1) map[x.code | marks] = (y.code & 0x80) !== 0 ? y.code | marks : y.code;
    });
    return map;
  }

  // -- the environment ---------------------------------------------------------------------------------------

  private env(p: Place): Env {
    // Groups are numbered from left to right through the environment, after those of the left side.
    const numbers = new Map<Elem, number>();
    for (const e of [...p.left, ...p.right]) if (isNumbered(e)) numbers.set(e, this.groupsLeft.length + numbers.size);
    this.envGroups = Math.max(this.envGroups, numbers.size);
    const outerEdge = (items: Elem[], outermost: Elem | undefined): void => {
      for (const e of items)
        if (e !== outermost && (e.t === 'edge' || (e.t === 'braces' && e.alts.some((a) => a.some((x) => x.t === 'edge')))))
          this.parser.complain('Nothing can stand beyond the word edge #', e);
    };
    outerEdge(p.left, p.left[0]);
    outerEdge(p.right, p.right[p.right.length - 1]);
    return { left: this.steps(p.left.toReversed(), null, true, numbers), right: this.steps(p.right, null, false, numbers) };
  }

  private steps(items: Elem[], next: Step | null, backwards: boolean, numbers: Map<Elem, number>): Step | null {
    let s = next;
    for (let k = items.length - 1; k >= 0; k--) s = this.step(items[k]!, s, backwards, numbers);
    return s;
  }

  private step(e: Elem, next: Step | null, backwards: boolean, numbers: Map<Elem, number>): Step | null {
    const tabStep = (tab: Uint8Array, extra: Extra | null): Step => ({ op: TAB, tab, extra, min: 0, alts: [], next });
    switch (e.t) {
      case 'break':
        return { op: BREAK, tab: NO_TABLE, extra: null, min: 0, alts: [], next };
      case 'any':
        return { op: MANY, tab: ANY, extra: null, min: 0, alts: [], next };
      case 'many': {
        const { tab, extra } = this.single(e.of);
        if (extra) this.parser.complain('This cannot be repeated', e);
        return { op: MANY, tab, extra: null, min: e.min, alts: [], next };
      }
      case 'ref':
        this.binds = true;
        if (e.n > this.groupsLeft.length + numbers.size) this.parser.complain(`There is no group ${e.n}`, e);
        return tabStep(ANY, { agree: [], cell: e.n - 1 });
      case 'twin': {
        // Two equal sounds: the second one is compared with the first through a private number.
        this.binds = true;
        const cell = 8;
        const { tab } = this.single(e.of);
        return { op: TAB, tab, extra: { agree: [], cell }, min: 0, alts: [], next: { op: TAB, tab, extra: { agree: [], cell }, min: 0, alts: [], next } };
      }
      case 'group': {
        if (e.optional) {
          const body = this.steps(backwards ? e.body.toReversed() : e.body, next, backwards, numbers);
          return { op: ALT, tab: NO_TABLE, extra: null, min: 0, alts: [body, next], next: null };
        }
        if (e.body.length !== 1) this.parser.complain('In the environment a numbered group holds one sound', e);
        const { tab, extra } = this.single(e.body[0]!);
        this.binds = true;
        return tabStep(tab, { heavy: extra?.heavy, agree: extra?.agree ?? [], cell: numbers.get(e) ?? -1 });
      }
      case 'braces': {
        const simple = e.alts.every((a) => a.length === 1 && ['edge', 'sound', 'class'].includes(a[0]!.t) && !this.special(a[0]!));
        if (simple) {
          const { tab, extra } = this.single(e);
          return tabStep(tab, extra);
        }
        if (e.feats.length > 0) this.parser.complain('Only braces with single sounds can be narrowed by a bracket', e);
        return {
          op: ALT,
          tab: NO_TABLE,
          extra: null,
          min: 0,
          alts: e.alts.map((a) => this.steps(backwards ? a.toReversed() : a, next, backwards, numbers)),
          next: null,
        };
      }
      case 'nothing':
        this.parser.complain('0 has no place in the environment', e);
        break;
      default: {
        const { tab, extra } = this.single(e);
        return tabStep(tab, extra);
      }
    }
  }

  private special(e: Elem): boolean {
    return (e.t === 'class' || e.t === 'braces') && e.feats.some((f) => f.greek !== undefined || f.name === 'heavy');
  }
}

/** The codes with which one of several chains of steps can begin; null when one of them lets anything stand there. */
function beginnings(chains: readonly (Step | null)[]): Uint8Array | null {
  const tabs: Uint8Array[] = [];
  for (const s of chains) {
    if (s === null || s.op === BREAK) return null;
    if (s.op !== ALT) tabs.push(s.tab);
    // What follows an open number of sounds, or an optional one, may come at once.
    const rest = s.op === ALT ? beginnings(s.alts) : s.op === MANY && s.min === 0 ? beginnings([s.next]) : NO_TABLE;
    if (rest === null) return null;
    if (rest !== NO_TABLE) tabs.push(rest);
  }
  return tabs.length === 0 ? null : union(tabs);
}

const isLong = (f: FeatureUse): boolean => f.name === 'long' && f.on && !f.greek;
const isNumbered = (e: Elem): boolean => e.t === 'group' && !e.optional;
const count = (n: number): string => (n === 1 ? '1 sound' : `${n} sounds`);

function agreementOf(f: FeatureUse, parser: Parser, e: Elem): Agreement {
  if (['stress', 'heavy', 'H', 'L', 'M', 'R', 'F'].includes(f.name)) parser.complain(`${f.greek} cannot carry "${f.name}"`, e);
  return f.name as Agreement;
}

/** The sounds that a part of the left side can stand for. */
function starts(p: Part): readonly number[] {
  if (p.tab === null) return SEGMENTS[p.want & SEG_MASK] ? [p.want & SEG_MASK] : [];
  let ids = soundsIn.get(p.tab);
  if (!ids) {
    ids = [];
    for (let id = 1; id < 256; id++) {
      if (!SEGMENTS[id]) continue;
      for (let marks = 0; marks < CODE_SPACE; marks += SEG_MASK + 1)
        if (p.tab[id | marks] === 1) {
          ids.push(id);
          break;
        }
    }
    soundsIn.set(p.tab, ids);
  }
  return ids;
}
/** The sounds of the lookup tables, whatever their marks. The tables are shared by all rules and never thrown away. */
const soundsIn = new Map<Uint8Array, number[]>();

const EDGE = new Uint8Array(CODE_SPACE);
EDGE[0] = 1;
const ANY = new Uint8Array(CODE_SPACE).fill(1);
ANY[0] = 0;

const tables = new Map<string, Uint8Array>();
function interned(key: string, make: () => Uint8Array): Uint8Array {
  let t = tables.get(key);
  if (!t) tables.set(key, (t = make()));
  return t;
}

function soundTable(code: number, stressed: boolean): Uint8Array {
  return interned(`${code} ${stressed}`, () => {
    const t = new Uint8Array(CODE_SPACE);
    for (let marks = 0; marks < CODE_SPACE; marks += SEG_MASK + 1) {
      if (stressed && (marks & STRESS_BIT) === 0) continue;
      if ((code & TONE_MASK) !== 0 && (marks & TONE_MASK) !== (code & TONE_MASK)) continue;
      t[(code & SEG_MASK) | marks] = 1;
    }
    return t;
  });
}

const ids = new Map<Uint8Array, number>();
const idOf = (t: Uint8Array): number => {
  let id = ids.get(t);
  if (id === undefined) ids.set(t, (id = ids.size));
  return id;
};

function union(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  return interned(`u${parts.map(idOf).sort((a, b) => a - b).join(' ')}`, () => {
    const t = new Uint8Array(CODE_SPACE);
    for (const p of parts) for (let c = 0; c < CODE_SPACE; c++) if (p[c] === 1) t[c] = 1;
    return t;
  });
}

function both(a: Uint8Array, b: Uint8Array): Uint8Array {
  return interned(`b${idOf(a)} ${idOf(b)}`, () => a.map((x, c) => x & b[c]!));
}

// ---------------------------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------------------------

/** Places of numbered sounds in the word, and values of α and β, while one place is being tried. */
const cells = new Int32Array(9);
const greek = new Int32Array(2);

function extraHolds(x: Extra, b: Uint16Array, i: number): boolean {
  if (x.heavy !== undefined && heavyAt(b, i) !== x.heavy) return false;
  for (const a of x.agree) {
    const v = agreementValue(a.what, b[i]!);
    if (v < 0) return false;
    if (greek[a.slot] === -1) greek[a.slot] = a.same ? v : 1 - v;
    else if ((greek[a.slot] === v) !== a.same) return false;
  }
  if (x.cell >= 0) {
    if (cells[x.cell] === -1) cells[x.cell] = i;
    else if ((b[cells[x.cell]!]! & SEG_MASK) !== (b[i]! & SEG_MASK)) return false;
  }
  return true;
}

/** Whether the word fits a chain of steps from place i outwards. */
function walk(step: Step | null, b: Uint16Array, i: number, dir: 1 | -1): boolean {
  let s = step;
  for (;;) {
    if (s === null) return true;
    if (s.op === TAB) {
      if (s.tab[b[i]!] === 0) return false;
      if (s.extra !== null) {
        const [a, g, c] = [greek[0]!, greek[1]!, s.extra.cell >= 0 ? cells[s.extra.cell]! : 0];
        if (extraHolds(s.extra, b, i) && walk(s.next, b, i + dir, dir)) return true;
        greek[0] = a;
        greek[1] = g;
        if (s.extra.cell >= 0) cells[s.extra.cell] = c;
        return false;
      }
      i += dir;
      s = s.next;
    } else if (s.op === MANY) {
      let n = 0;
      while (s.tab[b[i + n * dir]!] === 1) n++;
      if (s.next === null) return n >= s.min;
      for (; n >= s.min; n--) if (walk(s.next, b, i + n * dir, dir)) return true;
      return false;
    } else if (s.op === ALT) {
      for (const a of s.alts) if (walk(a, b, i, dir)) return true;
      return false;
    } else {
      if (!breakBefore(b, dir === 1 ? i : i + 1)) return false;
      s = s.next;
    }
  }
}

/** Whether the change may happen to the stretch from `i` up to (not including) `end`. */
function allowed(rule: Rule, b: Uint16Array, i: number, end: number): boolean {
  if (rule.where.length > 0) {
    let ok = false;
    for (const w of rule.where)
      if (walk(w.left, b, i - 1, -1) && walk(w.right, b, end, 1)) {
        ok = true;
        break;
      }
    if (!ok) return false;
  }
  for (const w of rule.not) if (walk(w.left, b, i - 1, -1) && walk(w.right, b, end, 1)) return false;
  return true;
}

/** The target of the rule that matches at b[i], or null. `surely`: the surroundings have been looked at and are as wanted. */
function match(rule: Rule, candidates: Target[], b: Uint16Array, i: number, surely = false): Target | null {
  next: for (const t of candidates) {
    if (rule.binds) {
      cells.fill(-1);
      greek.fill(-1);
    }
    const parts = t.parts;
    for (let k = 0; k < parts.length; k++) {
      const p = parts[k]!;
      const c = b[i + k]!;
      if (p.tab === null ? (c & p.mask) !== p.want : p.tab[c] === 0) continue next;
      if (p.extra !== null) {
        if (p.extra.cell <= -2) {
          if (((b[i - 2 - p.extra.cell]! ^ c) & SEG_MASK) !== 0) continue next;
        } else if (!extraHolds(p.extra, b, i + k)) continue next;
      }
    }
    // The environment may speak of the numbered sounds of the left side: (C)(V) > 0 / _12.
    if (rule.binds) for (let k = 0; k < t.groups.length; k++) if (t.groups[k]! >= 0) cells[k] = i + t.groups[k]!;
    if (surely || allowed(rule, b, i, i + parts.length)) return t;
  }
  return null;
}

// Where in the output of the current word a stressed vowel went missing, or a vowel was given the stress; else -1.
let lost = -1;
let gained = -1;

/** Write the result of a match at b[i] to dst[o...] and return the new end of the output. */
function emit(t: Target, b: Uint16Array, i: number, dst: Uint16Array, o: number): number {
  const parts = t.parts;
  let stress = false;
  let tone = 0;
  for (let k = 0; k < parts.length; k++) {
    const c = b[i + k]!;
    if ((c & 0x80) === 0 || t.copied[k]) continue;
    if ((c & STRESS_BIT) !== 0) stress = true;
    if (tone === 0) tone = c & TONE_MASK;
  }
  const outs = t.outs;
  for (let k = 0; k < outs.length; k++) {
    const x = outs[k]!;
    let c: number;
    if (x.code >= 0) {
      c = x.code;
      if ((c & 0x80) !== 0) {
        if ((c & TONE_MASK) === 0) c |= tone;
        if ((c & STRESS_BIT) !== 0) gained = o;
        else if (stress && k === t.peak) {
          c |= STRESS_BIT;
          stress = false;
        }
      }
    } else {
      const was = x.cell ? b[cells[x.of]!]! & ~STRESS_BIT : b[i + x.of]!;
      c = x.map === null ? was : x.map[was]!;
      for (const a of x.agree) {
        const v = greek[a.slot]!;
        if (v >= 0) c = agreeTable(a.what, a.same ? v : 1 - v)[c]!;
      }
      if ((c & STRESS_BIT) !== 0 && (was & STRESS_BIT) === 0) gained = o;
      else if ((was & STRESS_BIT) !== 0 && (c & 0x80) === 0) stress = true;
    }
    dst[o++] = c;
    if (x.twice) {
      if ((c & 0x80) !== 0) dst[o - 1] = c | 1;
      else dst[o++] = c;
    }
  }
  if (stress && lost < 0) lost = o;
  return o;
}

/** Mend the accent of the word dst[from, to) after vowels have come and gone. */
function settle(dst: Uint16Array, from: number, to: number): void {
  if (gained >= 0) {
    for (let k = from; k < to; k++) if (k !== gained) dst[k] = dst[k]! & ~STRESS_BIT;
  } else if (lost >= 0) {
    let at = -1;
    for (let k = from; k < to; k++) if ((dst[k]! & STRESS_BIT) !== 0) at = k;
    if (at < 0) {
      // A vowel right after the lost one takes over (i.a > ja), else the one before, else the next.
      if (lost < to && (dst[lost]! & 0x80) !== 0) at = lost;
      for (let k = lost - 1; at < 0 && k >= from; k--) if ((dst[k]! & 0x80) !== 0) at = k;
      for (let k = lost; at < 0 && k < to; k++) if ((dst[k]! & 0x80) !== 0) at = k;
      if (at >= 0) dst[at] = dst[at]! | STRESS_BIT;
    }
  }
  lost = -1;
  gained = -1;
}

// ---------------------------------------------------------------------------------------------------------------
// Running over many words
// ---------------------------------------------------------------------------------------------------------------

/**
 * Many words in one array, each followed by 0 and with one 0 in front. The boundary symbol of the notation is code 0, so
 * a rule can run over the whole vocabulary as if it were one long text. That is what makes a law over a lexicon cheap.
 */
export interface Packed {
  codes: Uint16Array;
  /** Used length, including the last 0. */
  length: number;
  words: number;
}

export function packedSpace(length: number): Packed {
  const codes = new Uint16Array(length);
  return { codes, length: 1, words: 0 };
}

export function pack(forms: readonly Form[], into?: Packed): Packed {
  let need = 1;
  for (const f of forms) need += f.length + 1;
  const p = into && into.codes.length >= need * 2 + 64 ? into : packedSpace(need * 3 + 256);
  const b = p.codes;
  let o = 0;
  b[o++] = 0;
  for (const f of forms) {
    for (let i = 0; i < f.length; i++) b[o++] = f.charCodeAt(i);
    b[o++] = 0;
  }
  p.length = o;
  p.words = forms.length;
  return p;
}

const CHARS: string[] = Array.from({ length: CODE_SPACE }, (_, c) => String.fromCharCode(c));

/** The word that starts at `from` (up to the next 0). */
export function formAt(b: Uint16Array, from: number): Form {
  let s = '';
  for (let i = from; b[i] !== 0; i++) s += CHARS[b[i]!]!;
  return s;
}

export function unpack(p: Packed): Form[] {
  const out: Form[] = [];
  for (let i = 1; i < p.length; ) {
    const f = formAt(p.codes, i);
    out.push(f);
    i += f.length + 1;
  }
  return out;
}

/** Words longer than this stop growing: a guard against laws that feed themselves for ever. */
const LONGEST = 120;

/**
 * The sounds of a word on one line of 32 switches for consonants and one for vowels, some sounds sharing a switch. A law
 * can only touch a word if one of the sounds with which its changes begin is switched on there; that is asked at one
 * glance, and most words and laws have nothing to do with each other.
 */
export const consonantsOf = (id: number): number => (id < 0x80 ? 1 << (id & 31) : 0);
export const vowelsOf = (id: number): number => (id < 0x80 ? 0 : 1 << ((id >> 2) & 31));

/** A law made ready: its rules, and the switches of the sounds with which one of them can begin; all of them for rules that act anywhere. */
export interface Ready {
  readonly rules: readonly Rule[];
  readonly consonants: number;
  readonly vowels: number;
}

export function ready(law: SoundLaw): Ready {
  const rules = law.rules.map(compile);
  let consonants = 0;
  let vowels = 0;
  for (const r of rules) {
    if (r.insertion || r.mode !== 'at once') return { rules, consonants: -1, vowels: -1 };
    for (let id = 1; id < 256; id++) {
      if (r.begins[id] === 0) continue;
      consonants |= consonantsOf(id);
      vowels |= vowelsOf(id);
    }
  }
  return { rules, consonants, vowels };
}

/** Whether no word has a sound with which the change could begin. Then there is no need to run the rule at all. */
export function idle(rule: Rule, p: Packed): boolean {
  if (rule.insertion || rule.mode !== 'at once') return false;
  const { begins } = rule;
  const b = p.codes;
  for (let i = 1; i < p.length; i++) if (begins[b[i]! & SEG_MASK] === 1) return false;
  return true;
}

/**
 * Apply a rule to packed words, from `src` into `dst` (which must be another array). When `tally` is given it receives, for
 * each target of the rule in order, how often it applied.
 */
export function run(rule: Rule, src: Packed, dst: Packed, tally?: Int32Array): void {
  const need = src.length * 3 + 64;
  if (dst.codes.length < need) dst.codes = new Uint16Array(need);
  if (tally) tally.fill(0);
  dst.words = src.words;
  dst.length = rule.mode !== 'at once' ? runSteps(rule, src, dst.codes, tally) : rule.insertion ? runInsertion(rule, src, dst.codes, tally) : runOnce(rule, src, dst.codes, tally);
}

function runOnce(rule: Rule, src: Packed, dst: Uint16Array, tally?: Int32Array): number {
  const b = src.codes;
  const n = src.length;
  const { begins, byId, left, right, span, near } = rule;
  let o = 1;
  let start = 1;
  dst[0] = 0;
  lost = -1;
  gained = -1;
  for (let i = 1; i < n; ) {
    const c = b[i]!;
    if (c === 0) {
      if (lost >= 0 || gained >= 0) settle(dst, start, o);
      dst[o++] = 0;
      start = o;
      i++;
      continue;
    }
    if (begins[c & SEG_MASK] === 1 && (left === null || left[b[i - 1]!] === 1) && (right === null || right[b[i + span]!] === 1)) {
      const t = match(rule, byId[c & SEG_MASK]!, b, i, near);
      if (t !== null) {
        if (tally) tally[rule.targets.indexOf(t)]!++;
        const s = t.simple;
        if (s >= 0 && (c & 0x80) === (s & 0x80)) dst[o++] = s >= 0x80 ? s | (c & ~SEG_MASK) : s;
        else o = emit(t, b, i, dst, o);
        i += t.parts.length;
        continue;
      }
    }
    dst[o++] = c;
    i++;
  }
  return o;
}

function runInsertion(rule: Rule, src: Packed, dst: Uint16Array, tally?: Int32Array): number {
  const b = src.codes;
  const n = src.length;
  const t = rule.targets[0]!;
  let o = 1;
  let start = 1;
  dst[0] = 0;
  lost = -1;
  gained = -1;
  for (let i = 1; i < n; i++) {
    const c = b[i]!;
    if (rule.binds) {
      cells.fill(-1);
      greek.fill(-1);
    }
    if ((c !== 0 || b[i - 1] !== 0) && allowed(rule, b, i, i)) {
      if (tally) tally[0]!++;
      o = emit(t, b, i, dst, o);
    }
    if (c === 0) {
      if (gained >= 0) settle(dst, start, o);
      dst[o++] = 0;
      start = o;
    } else dst[o++] = c;
  }
  return o;
}

const work = new Uint16Array(LONGEST * 2 + 16);
const piece = new Uint16Array(64);

function runSteps(rule: Rule, src: Packed, dst: Uint16Array, tally?: Int32Array): number {
  const b = src.codes;
  let o = 1;
  dst[0] = 0;
  for (let i = 1; i < src.length; i++) {
    let len = 0;
    work[0] = 0;
    while (b[i] !== 0) {
      if (len < LONGEST) work[++len] = b[i]!;
      i++;
    }
    work[len + 1] = 0;
    work[len + 2] = 0;
    len = stepThrough(rule, len, tally);
    for (let k = 1; k <= len; k++) dst[o++] = work[k]!;
    dst[o++] = 0;
  }
  return o;
}

/** Go through the word in `work` again and again until the rule finds nothing more to change. Returns its new length. */
function stepThrough(rule: Rule, len: number, tally?: Int32Array): number {
  const leftwards = rule.mode === 'from the right';
  for (let pass = 0; pass < 24; pass++) {
    let changed = false;
    let i = leftwards ? len + (rule.insertion ? 1 : 0) : 1;
    while (leftwards ? i >= 1 : i <= len + (rule.insertion ? 1 : 0)) {
      let t: Target | null = null;
      if (rule.insertion) {
        cells.fill(-1);
        greek.fill(-1);
        if (allowed(rule, work, i, i)) t = rule.targets[0]!;
      } else {
        const candidates = rule.byId[work[i]! & SEG_MASK];
        if (candidates !== undefined) t = match(rule, candidates, work, i);
      }
      if (t === null) {
        i += leftwards ? -1 : 1;
        continue;
      }
      lost = -1;
      gained = -1;
      const size = emit(t, work, i, piece, 0);
      const old = t.parts.length;
      let same = size === old && gained < 0;
      for (let k = 0; k < size && same; k++) same = piece[k] === work[i + k];
      if (!same && len + size - old <= LONGEST) {
        changed = true;
        if (tally) tally[rule.targets.indexOf(t)]!++;
        if (size !== old) work.copyWithin(i + size, i + old, len + 3);
        for (let k = 0; k < size; k++) work[i + k] = piece[k]!;
        len += size - old;
        if (lost >= 0) lost += i;
        if (gained >= 0) gained += i;
        if (lost >= 0 || gained >= 0) settle(work, 1, len + 1);
        i += leftwards ? -1 : rule.insertion ? size + 1 : size;
      } else i += leftwards ? -1 : Math.max(1, old);
    }
    if (!changed) break;
  }
  return len;
}

// ---------------------------------------------------------------------------------------------------------------
// Public face
// ---------------------------------------------------------------------------------------------------------------

const cache = new Lru<string, Rule>(4096);

/** Compile a law. Throws a `NotationError` that says what is wrong and where. */
export function compile(source: string): Rule {
  const hit = cache.get(source);
  if (hit) return hit;
  const parser = new Parser(source);
  const written = parser.rule();
  const rule = new Builder(written, parser).build(write(written));
  cache.set(source, rule);
  return rule;
}

/** What is wrong with a law as typed, or null if nothing is. */
export function check(source: string): NotationError | null {
  try {
    compile(source);
    return null;
  } catch (e) {
    if (e instanceof NotationError) return e;
    throw e;
  }
}

/** The law in canonical spelling. */
export function format(rule: Rule | string): string {
  return typeof rule === 'string' ? compile(rule).text : rule.text;
}

const one: [Packed, Packed] = [packedSpace(512), packedSpace(1536)];

/** Apply one rule to one word. */
export function apply(rule: Rule | string, form: Form): Form {
  const r = typeof rule === 'string' ? compile(rule) : rule;
  const a = pack([form], one[0]);
  run(r, a, one[1]);
  const out = formAt(one[1].codes, 1);
  return out === form ? form : out;
}

/** Apply the rules of a law in order to packed words. The two arrays are used in turn; the result is the one returned. */
export function runLaw(law: SoundLaw, words: Packed, spare: Packed): Packed {
  let a = words;
  let b = spare;
  for (const text of law.rules) {
    const rule = compile(text);
    if (idle(rule, a)) continue;
    run(rule, a, b);
    [a, b] = [b, a];
  }
  return a;
}

const batch: [Packed, Packed] = [packedSpace(4096), packedSpace(4096)];

/** Apply a law to many words. Words it does not touch come back as the same strings. */
export function applyLaw(law: SoundLaw, forms: readonly Form[]): Form[] {
  batch[0] = pack(forms, batch[0]);
  const { codes } = runLaw(law, batch[0], batch[1]);
  const out = new Array<Form>(forms.length);
  let at = 1;
  for (let k = 0; k < forms.length; k++) {
    const f = forms[k]!;
    let i = 0;
    while (i < f.length && codes[at + i] === f.charCodeAt(i)) i++;
    if (i === f.length && codes[at + i] === 0) {
      out[k] = f;
      at += i + 1;
    } else {
      const g = formAt(codes, at);
      out[k] = g;
      at += g.length + 1;
    }
  }
  return out;
}

/** An example for people who learn the notation: a law, what it says, and words before and after. */
export interface NotationExample {
  rule: string;
  says: string;
  words: [before: string, after: string][];
}

/** Shown to players beside the place where they write laws. The tests hold every line to its word. */
export const NOTATION: readonly NotationExample[] = [
  { rule: 'p t k > b d g / V_V', says: 'Between vowels p, t, k become b, d, g.', words: [['pita', 'pida'], ['kapoka', 'kaboga']] },
  { rule: 's > 0 / _#', says: 's is lost at the end of a word.', words: [['sosus', 'sosu']] },
  { rule: 'k g > tʃ dʒ / _i, _e ! s_', says: 'k and g become tʃ and dʒ before i or e, but not after s.', words: [['keski', 'tʃeski'], ['gina', 'dʒina']] },
  { rule: '0 > e / #_s[+stop]', says: 'Words that begin with s and a stop get an e in front.', words: [['skala', 'eskala'], ['sala', 'sala']] },
  { rule: 'V[-stress] > 0 / VC_CV', says: 'An unstressed vowel between single consonants is lost.', words: [['ˈkalida', 'ˈkalda']] },
  { rule: '[+stop -voice] > [+voice] / V_[+sonorant]', says: 'A voiceless stop becomes voiced after a vowel and before a vowel, nasal, liquid or glide.', words: [['patri', 'padri'], ['akta', 'akta']] },
  { rule: 'Vh > V: / _C', says: 'h is lost before a consonant and the vowel before it becomes long.', words: [['tahta', 'taːta']] },
  { rule: 'VN > V[+nasal] 0 / _{C #}', says: 'Vowel and nasal become one nasal vowel before a consonant or at the end.', words: [['tamban', 'tãbã']] },
  { rule: '(C)(L) > 2 1 / V_#', says: 'Consonant and liquid change places at the end of a word.', words: [['takr', 'tark']] },
  { rule: 'a o u > e ø y / _C0{i j}', says: 'a, o, u become e, ø, y when the next syllable has i or j.', words: [['gasti', 'gesti'], ['fulljan', 'fylljan']] },
  { rule: 'N > [αplace] / _O[αplace]', says: 'A nasal is made in the same place as the consonant after it.', words: [['inpa', 'impa'], ['amka', 'aŋka']] },
  { rule: 'a o u >> æ ø y / V[+front]C0_', says: 'Step by step: a front vowel makes all later vowels front.', words: [['kitabaku', 'kitæbækyˈ']] },
  { rule: 'V[-stress] >> 0 / VC_CV (from the right)', says: 'Step by step from the end: every second inner vowel is lost.', words: [['ˈtanalakama', 'ˈtanlakma']] },
];
