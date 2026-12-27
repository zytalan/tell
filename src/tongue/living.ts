/**
 * A lect as it is spoken at one moment: which word stands for what, how each word sounds, the grammar, the accent.
 *
 * `apply` carries out one innovation. The driver uses it while the world runs, and every later question about an earlier
 * year is answered by applying the same innovations again (replay.ts), so what is asked is always what was.
 *
 * Within a year sound laws come first, then the accent, forgotten words, new words and meanings, grammar.
 */
import { lastAtOrBefore } from '../kernel/index.ts';
import type { ConceptId, NameRef } from '../history/types.ts';
import { applyGrammarChange } from './grammar/index.ts';
import type { Ready } from './phon/index.ts';
import { applyTo, consonantsIn, formAt, unpackInto, vowelsIn, type Lexis } from './run.ts';
import { ARCHAIC, FORGET, GRAMMAR, LOST, NONE, SENSE, SOUND, STRESS, STRIDE, kindOf, oldNowOf, type Archive, type Dawn, type Log } from './store.ts';
import { Slots } from './slots.ts';
import type { Speech } from './speech.ts';
import { FREQ, POSES, SIZE, at, indexOf } from './tables.ts';
import type { Form, Grammar, GrammarChange, LectId, Lexeme, LexemeId, NameForm, Pos, StressRule } from './types.ts';

/** A word that is no longer the ordinary one for its meaning but still understood. */
interface Faded {
  concept: number;
  lexeme: LexemeId;
  until: number;
}

/** Years after which a word that has gone out of use is no longer understood: some generations, some centuries. */
const fadeTime = (lexeme: LexemeId): number => 150 + (Math.imul(lexeme + 1, 0x9e3779b1) >>> 23);

/** A grammar after a change. */
export function regrammar(grammar: Grammar, change: GrammarChange, year: number): Grammar {
  const g = applyGrammarChange(grammar, change, year);
  // Living patterns of word formation are what the lexicon builds with, so they are kept in any case.
  if (change.t !== 'affix' || g.affixes[change.pattern]?.morph === change.affix.morph) return g;
  return { ...g, affixes: { ...g.affixes, [change.pattern]: change.affix } };
}

/** All concepts, the most talked about first. */
const COMMONEST = Int32Array.from({ length: SIZE }, (_, i) => i).sort((a, b) => FREQ[b]! - FREQ[a]! || a - b);

const NOBODY: readonly LexemeId[] = [];

export type Namer = (ref: NameRef, speech: Speech) => NameForm;

export class Living implements Speech, Lexis {
  readonly archive: Archive;
  lect: LectId;
  year: number;
  grammar: Grammar;
  stress: StressRule;
  memo: Map<string, unknown>;
  namer: Namer | null = null;

  /** The ordinary word for each concept, by number; -1 where there is none. */
  readonly words: Int32Array;
  /** Every word that is said or at least understood, how it sounds, and in how many places it is used. */
  readonly ids: LexemeId[];
  readonly forms: Form[];
  /** The sounds of each word as switches, for the laws (run.ts). They go wherever the form goes. */
  readonly consonants: number[];
  readonly vowels: number[];
  private readonly uses: number[];
  private readonly slot: Slots;
  private faded: Faded[];
  private nextFade: number;

  /** Sound laws and accent rules of the whole line of descent up to now. */
  readonly lawYears: number[];
  readonly lawIds: number[];
  private readonly stressLine: { year: number; rule: StressRule }[];

  /** Goes up with every change, so that what was worked out from this state can tell whether it still holds. */
  version = 0;

  constructor(archive: Archive, lect: LectId, year: number, dawn: Dawn, from?: Living) {
    this.archive = archive;
    this.lect = lect;
    this.year = year;
    if (from) {
      this.grammar = from.grammar;
      this.stress = from.stress;
      this.memo = new Map(from.memo);
      this.namer = from.namer;
      this.words = from.words.slice();
      this.ids = from.ids.slice();
      this.forms = from.forms.slice();
      this.consonants = from.consonants.slice();
      this.vowels = from.vowels.slice();
      this.uses = from.uses.slice();
      this.slot = new Slots(from.slot);
      this.faded = from.faded.slice();
      this.fadedCount = from.fadedCount.slice();
      this.nextFade = from.nextFade;
      this.lawYears = from.lawYears.slice();
      this.lawIds = from.lawIds.slice();
      this.stressLine = from.stressLine.slice();
      this.standingMemo = new Map(from.standingMemo);
      return;
    }
    this.grammar = dawn.grammar;
    this.stress = dawn.stress;
    this.memo = new Map();
    this.words = new Int32Array(SIZE).fill(-1);
    this.ids = [];
    this.forms = [];
    this.consonants = [];
    this.vowels = [];
    this.uses = [];
    this.slot = new Slots();
    this.faded = [];
    this.fadedCount = new Uint16Array(SIZE);
    this.nextFade = Infinity;
    this.lawYears = [];
    this.lawIds = [];
    this.stressLine = [{ year, rule: dawn.stress }];
    this.standingMemo = new Map();
  }

  /** The same speech in the mouths of a daughter people, or at the start of a replay. */
  copy(lect = this.lect, year = this.year): Living {
    return new Living(this.archive, lect, year, this, this);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Change
  // -------------------------------------------------------------------------------------------------------------

  /** Carry out one innovation, given as an entry of a log (see store.ts). */
  apply(year: number, code: number, a: number, b: number, c: number): void {
    this.year = year;
    this.version++;
    if (year >= this.nextFade) this.fade(year);
    switch (kindOf(code)) {
      case SOUND:
        this.lawYears.push(year);
        this.lawIds.push(a);
        applyTo(this, this.archive.ready(a));
        break;
      case STRESS:
        this.stress = this.archive.stresses[a]!;
        this.stressLine.push({ year, rule: this.stress });
        break;
      case FORGET:
        this.drop(this.words[a]!);
        this.words[a] = -1;
        if (this.fadedCount[a] === 0) break;
        this.fadedCount[a] = 0;
        this.faded = this.faded.filter((f) => {
          if (f.concept !== a) return true;
          this.drop(f.lexeme);
          return false;
        });
        break;
      case SENSE:
        this.link(year, a, b, c, oldNowOf(code));
        break;
      case GRAMMAR:
        this.turn(year, this.archive.changes[a]!);
        break;
    }
  }

  /** Apply the entries [from, to) of a log. */
  replay(log: Log, from: number, to: number): void {
    for (let o = from * STRIDE; o < to * STRIDE; o += STRIDE) this.apply(log[o]!, log[o + 1]!, log[o + 2]!, log[o + 3]!, log[o + 4]!);
  }

  private link(year: number, concept: number, lexeme: LexemeId, old: LexemeId, oldNow: number): void {
    this.use(lexeme, year);
    // A word that comes back into use is not archaic any more.
    const back = this.fadedCount[concept] === 0 ? -1 : this.faded.findIndex((f) => f.concept === concept && f.lexeme === lexeme);
    if (back >= 0) {
      this.faded.splice(back, 1);
      this.fadedCount[concept]!--;
      this.drop(lexeme);
    }
    this.words[concept] = lexeme;
    if (old < 0) return;
    if (oldNow === ARCHAIC) {
      // It keeps the place it had: the count of its uses does not change.
      const until = year + fadeTime(old);
      this.faded.unshift({ concept, lexeme: old, until });
      this.fadedCount[concept]!++;
      if (until < this.nextFade) this.nextFade = until;
    } else this.drop(old);
  }

  private turn(year: number, change: GrammarChange): void {
    if (change.t === 'func') {
      const concept = at(`f:${change.func}`);
      const old = this.words[concept]!;
      if (old !== change.lexeme) this.link(year, concept, change.lexeme, old, old < 0 ? NONE : ARCHAIC);
    }
    this.grammar = regrammar(this.grammar, change, year);
  }

  private use(lexeme: LexemeId, year: number): void {
    const s = this.slot.get(lexeme);
    if (s >= 0) {
      this.uses[s] = this.uses[s]! + 1;
      return;
    }
    const { form, year: born } = this.archive.words;
    this.slot.set(lexeme, this.ids.length);
    this.ids.push(lexeme);
    const f = born[lexeme] === year ? form[lexeme]! : this.evolve(form[lexeme]!, born[lexeme]!, year);
    this.forms.push(f);
    this.consonants.push(consonantsIn(f));
    this.vowels.push(vowelsIn(f));
    this.uses.push(1);
  }

  private drop(lexeme: LexemeId): void {
    if (lexeme < 0) return;
    const s = this.slot.get(lexeme);
    if (s < 0) return;
    this.uses[s] = this.uses[s]! - 1;
    if (this.uses[s]! > 0) return;
    // The last word takes the empty place.
    const last = this.ids.length - 1;
    if (s !== last) {
      this.ids[s] = this.ids[last]!;
      this.forms[s] = this.forms[last]!;
      this.consonants[s] = this.consonants[last]!;
      this.vowels[s] = this.vowels[last]!;
      this.uses[s] = this.uses[last]!;
      this.slot.set(this.ids[s]!, s);
    }
    this.ids.pop();
    this.forms.pop();
    this.consonants.pop();
    this.vowels.pop();
    this.uses.pop();
    this.slot.delete(lexeme);
  }

  /** Old words that nobody understands any more. */
  private fade(year: number): void {
    this.nextFade = Infinity;
    const stay: Faded[] = [];
    for (const f of this.faded) {
      if (f.until <= year) {
        this.fadedCount[f.concept]!--;
        this.drop(f.lexeme);
        continue;
      }
      stay.push(f);
      if (f.until < this.nextFade) this.nextFade = f.until;
    }
    this.faded = stay;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Questions by number
  // -------------------------------------------------------------------------------------------------------------

  /** How a living word sounds now; '' if it is not known any more. */
  sound(lexeme: LexemeId): Form {
    const s = this.slot.get(lexeme);
    return s < 0 ? '' : this.forms[s]!;
  }

  alive(lexeme: LexemeId): boolean {
    return this.slot.get(lexeme) >= 0;
  }

  /** In how many places a word is used, old senses included. */
  usesOf(lexeme: LexemeId): number {
    const s = this.slot.get(lexeme);
    return s < 0 ? 0 : this.uses[s]!;
  }

  /**
   * Where the ordinary word for each concept stood when it was last looked up. Words change places when others are dropped,
   * so a place is only good if the word still stands there; asking for that is much cheaper than looking the word up.
   */
  private readonly places = new Int32Array(SIZE);

  private place(concept: number): number {
    const lexeme = this.words[concept]!;
    if (lexeme < 0) return -1;
    let s = this.places[concept]!;
    if (this.ids[s] !== lexeme) this.places[concept] = s = this.slot.get(lexeme);
    return s;
  }

  /** How the ordinary word for a concept sounds; '' where there is none. */
  soundOf(concept: number): Form {
    const s = this.place(concept);
    return s < 0 ? '' : this.forms[s]!;
  }

  /** In how many places the ordinary word for a concept is used, old senses included. */
  loadOf(concept: number): number {
    const s = this.place(concept);
    return s < 0 ? 0 : this.uses[s]!;
  }

  /** The older words for a concept, youngest first. */
  fadedOf(concept: number): readonly LexemeId[] {
    return this.fadedCount[concept]! > 0 ? this.faded.filter((f) => f.concept === concept).map((f) => f.lexeme) : NOBODY;
  }

  /** How many older words each concept has: few have any, and whoever makes a word asks. Goes along with every change of `faded`. */
  private readonly fadedCount: Uint16Array;

  allFaded(): readonly { concept: number; lexeme: LexemeId }[] {
    return this.faded;
  }

  /** The commonest meaning of a word, or -1 if it is not the ordinary word for anything. */
  meaningOf(lexeme: LexemeId): number {
    const s = this.slot.get(lexeme);
    return s < 0 ? -1 : this.meanings()[s]!;
  }

  /** The commonest meaning of every living word, by its place in `ids`; -1 for words that are only understood. */
  meanings(): Int32Array {
    if (this.meant && this.meantAt === this.version) return this.meant;
    const out = this.meant && this.meant.length >= this.ids.length ? this.meant.fill(-1) : new Int32Array(this.ids.length + 200).fill(-1);
    for (let c = 0; c < SIZE; c++) {
      const s = this.place(c);
      if (s < 0) continue;
      const before = out[s]!;
      if (before < 0 || FREQ[c]! > FREQ[before]!) out[s] = c;
    }
    this.meant = out;
    this.meantAt = this.version;
    return out;
  }
  private meant: Int32Array | null = null;
  private meantAt = -1;

  // -------------------------------------------------------------------------------------------------------------
  // The seam to the grammar
  // -------------------------------------------------------------------------------------------------------------

  word(concept: ConceptId): LexemeId | -1 {
    const i = indexOf(concept);
    return i < 0 ? -1 : this.words[i]!;
  }

  older(concept: ConceptId): readonly LexemeId[] {
    const i = indexOf(concept);
    return i < 0 ? [] : this.fadedOf(i);
  }

  lexeme(id: LexemeId): Lexeme {
    return this.archive.words.get(id);
  }

  born(id: LexemeId): number {
    return this.archive.words.year[id]!;
  }

  living(pos: Pos): readonly LexemeId[] {
    return this.called().lists.get(pos) ?? [];
  }

  freq(id: LexemeId): number {
    this.called();
    return this.wasUsed(id);
  }

  /**
   * Years for which the lists of living words may lag behind. While the world runs the grammar wants to see them at every
   * other word that is made, and a few words more or less make no difference to it; whoever asks later gets them exactly.
   */
  patience = 0;
  private roll: Roll | null = null;
  /** The commonest meaning of each word when the last lists were made. */
  private readonly often = new Slots();

  /** Living words by class, commonest first. */
  private called(): Roll {
    return (this.roll = this.fresh(this.roll, this.year));
  }

  /** The lists as somebody has them who lives in some year: the ones he has if they are still good, or new ones. */
  fresh(roll: Roll | null, year: number): Roll {
    if (roll && (roll.version === this.version || year < roll.year + this.patience)) return roll;
    this.often.clear();
    const posOf = this.archive.words.pos;
    const lists = new Map<Pos, LexemeId[]>();
    for (const c of COMMONEST) {
      const id = this.words[c]!;
      if (id < 0 || this.often.get(id) >= 0) continue;
      this.often.set(id, c);
      const pos = POSES[posOf[id]!]!;
      const list = lists.get(pos);
      if (list) list.push(id);
      else lists.set(pos, [id]);
    }
    return { year, version: this.version, lists };
  }

  /** The lists that are there, good or not. */
  get lastRoll(): Roll | null {
    return this.roll;
  }

  /** How often a word was used when the last lists were made. */
  wasUsed(id: LexemeId): number {
    const c = this.often.get(id);
    return c < 0 ? 1 : FREQ[c]!;
  }

  /**
   * This speech as of its last sound law. What an affix does to a word changes only when the sounds change, so whoever makes
   * words can go on with what the grammar has worked out since then.
   */
  still(): Speech {
    const since = this.lawYears.length > 0 ? this.lawYears[this.lawYears.length - 1]! : this.stressLine[0]!.year;
    if (!this.standing || this.standing.year !== since) this.standing = new Dated(this, since, this.standingMemo);
    return this.standing;
  }
  private standing: Speech | null = null;
  private readonly standingMemo: Map<string, unknown>;

  form(id: LexemeId, when?: number): Form {
    return this.formIn(id, when, this.year);
  }

  /** The same for somebody who lives in the year `now`. */
  formIn(id: LexemeId, when: number | undefined, now: number): Form {
    if (when === undefined || when >= now) {
      const s = this.slot.get(id);
      if (s >= 0) return this.forms[s]!;
    }
    const { form, year } = this.archive.words;
    return this.evolve(form[id]!, year[id]!, when ?? now);
  }

  evolve(form: Form, from: number, to = this.year): Form {
    return formAt(this.archive, this.lawYears, this.lawIds, form, from, to);
  }

  evolveAll(forms: readonly Form[], from: number, to = this.year): Form[] {
    const out = forms.slice();
    const laws: Ready[] = [];
    for (let i = firstAfter(this.lawYears, from); i < this.lawYears.length && this.lawYears[i]! <= to; i++) laws.push(this.archive.ready(this.lawIds[i]!));
    if (laws.length > 0) unpackInto(out, laws);
    return out;
  }

  stressAt(year: number): StressRule {
    return this.stressLine[Math.max(0, lastAtOrBefore(this.stressLine, year, (s) => s.year))]!.rule;
  }

  name(ref: NameRef): NameForm {
    return this.nameFor(ref, this);
  }

  nameFor(ref: NameRef, speech: Speech): NameForm {
    if (!this.namer) throw new Error('names are given once the languages of the world have run');
    return this.namer(ref, speech);
  }
}

/** Living words by class, commonest first, and the state they were read from. */
interface Roll {
  year: number;
  version: number;
  lists: ReadonlyMap<Pos, readonly LexemeId[]>;
}

/**
 * A speech under another date: as it was in some year since which nothing has happened that matters to who asks. It goes
 * along with the speech it belongs to; only the year is its own, the grammar of that moment, and what was worked out.
 */
export class Dated implements Speech {
  readonly year: number;
  readonly grammar: Grammar;
  readonly memo: Map<string, unknown>;
  private readonly living_: Living;
  private roll: Roll | null = null;

  constructor(living: Living, year: number, memo: Map<string, unknown>) {
    this.living_ = living;
    this.year = year;
    this.grammar = living.grammar;
    this.memo = memo;
  }

  get lect(): LectId {
    return this.living_.lect;
  }

  get stress(): StressRule {
    return this.living_.stress;
  }

  word(concept: ConceptId): LexemeId | -1 {
    return this.living_.word(concept);
  }

  older(concept: ConceptId): readonly LexemeId[] {
    return this.living_.older(concept);
  }

  lexeme(id: LexemeId): Lexeme {
    return this.living_.lexeme(id);
  }

  born(id: LexemeId): number {
    return this.living_.born(id);
  }

  /** The lists of the living speech do as long as this one has none of its own. */
  private called(): Roll {
    const roll = this.living_.fresh(this.roll ?? this.living_.lastRoll, this.year);
    if (roll !== this.living_.lastRoll) this.roll = roll;
    return roll;
  }

  living(pos: Pos): readonly LexemeId[] {
    return this.called().lists.get(pos) ?? [];
  }

  freq(id: LexemeId): number {
    this.called();
    return this.living_.wasUsed(id);
  }

  form(id: LexemeId, when?: number): Form {
    return this.living_.formIn(id, when, this.year);
  }

  evolve(form: Form, from: number, to = this.year): Form {
    return this.living_.evolve(form, from, to);
  }

  evolveAll(forms: readonly Form[], from: number, to = this.year): Form[] {
    return this.living_.evolveAll(forms, from, to);
  }

  stressAt(year: number): StressRule {
    return this.living_.stressAt(year);
  }

  name(ref: NameRef): NameForm {
    return this.living_.nameFor(ref, this);
  }
}

/** Index of the first entry of an ascending list of years that is greater than `year`. */
export function firstAfter(years: ArrayLike<number>, year: number): number {
  let lo = 0;
  let hi = years.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (years[mid]! <= year) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
