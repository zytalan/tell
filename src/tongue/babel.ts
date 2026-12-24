/**
 * The finished languages of a world, for everybody who has questions about them. Nothing here changes anything: every
 * answer is read or worked out from the archive, and remembered for a while.
 */
import { Lru, lastAtOrBefore } from '../kernel/index.ts';
import type { CommId, ConceptId, History, NameRef } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { Annals } from './annals.ts';
import * as grammar from './grammar/index.ts';
import type { Spoken } from './lects.ts';
import { Lexicon } from './lexicon.ts';
import type { Living } from './living.ts';
import type { Utterance } from './meaning.ts';
import { Names, type NameStep } from './names.ts';
import { inventoryOf, nameCase } from './phon/index.ts';
import { Replay } from './replay.ts';
import type { Speech } from './speech.ts';
import { RecordedLect, type Archive } from './store.ts';
import { CORE_INDEX, SIZE, idOf } from './tables.ts';
import type {
  EtymologyStep, Features, Form, Inventory, Lect, LectId, LectState, LexemeId, LexemeTable, Morph, NameForm, RealiseOptions, SoundLaw, Tongues, WordToken,
} from './types.ts';

/** What the grammar offers once it is there. */
interface Grammarian {
  inflect?(speech: Speech, lexeme: LexemeId, features: Features): { form: Form; morphs: Morph[] };
  realise?(us: Utterance[], speech: Speech, options?: RealiseOptions): WordToken[];
}

/** A lect in a year as the contract shows it: the maps are made when somebody looks into them. */
class View implements LectState {
  readonly lect: LectId;
  readonly year: number;
  private readonly living: Living;
  private w?: Map<ConceptId, LexemeId>;
  private o?: Map<ConceptId, LexemeId[]>;
  private f?: Map<LexemeId, Form>;
  private i?: Inventory;

  constructor(lect: LectId, year: number, living: Living) {
    this.lect = lect;
    this.year = year;
    this.living = living;
  }

  get words(): ReadonlyMap<ConceptId, LexemeId> {
    if (!this.w) {
      this.w = new Map();
      for (let c = 0; c < SIZE; c++) if (this.living.words[c]! >= 0) this.w.set(idOf(c), this.living.words[c]!);
    }
    return this.w;
  }

  get archaic(): ReadonlyMap<ConceptId, LexemeId[]> {
    if (!this.o) {
      this.o = new Map();
      for (const { concept, lexeme } of this.living.allFaded()) {
        const list = this.o.get(idOf(concept));
        if (list) list.push(lexeme);
        else this.o.set(idOf(concept), [lexeme]);
      }
    }
    return this.o;
  }

  get forms(): ReadonlyMap<LexemeId, Form> {
    return (this.f ??= new Map(this.living.ids.map((id, k) => [id, this.living.forms[k]!])));
  }

  get grammar() {
    return this.living.grammar;
  }

  get stress() {
    return this.living.stress;
  }

  get inventory(): Inventory {
    return (this.i ??= inventoryOf(this.living.forms, this.living.ids.map((id) => this.living.freq(id))));
  }
}

export class Babel implements Tongues {
  readonly lects: Lect[];
  readonly lexemes: LexemeTable;
  readonly archive: Archive;
  readonly presentYear: number;
  readonly replay: Replay;
  readonly planet: Planet;
  readonly history: History;
  readonly annals: Annals;
  /** Everything about words that goes beyond one lect and one year. */
  readonly lexicon: Lexicon;
  private readonly names: Names;
  private readonly spoken: Spoken[][];
  private readonly speeches = new Lru<number, Living>(48);
  private readonly distances = new Map<string, number>();

  constructor(planet: Planet, history: History, archive: Archive, spoken: Spoken[][], presentYear: number) {
    this.planet = planet;
    this.history = history;
    this.archive = archive;
    this.spoken = spoken;
    this.presentYear = presentYear;
    this.lects = archive.infos.map((i) => new RecordedLect(archive, i));
    this.lexemes = archive.words;
    this.replay = new Replay(archive);
    this.annals = new Annals(archive, this.replay);
    this.lexicon = new Lexicon(this);
    this.names = new Names(planet, history, archive, this.replay, this.annals, spoken);
    this.replay.namer = (ref, speech) => this.name(ref, speech.lect, speech.year);
  }

  lectOf(comm: CommId, year: number): LectId {
    const list = this.spoken[comm]!;
    return list[Math.max(0, lastAtOrBefore(list, year, (s) => s.from))]!.lect;
  }

  /** The lect as it was in a year. Shared by all who ask: not to be changed. */
  living(lect: LectId, year: number): Living {
    return this.replay.state(lect, year);
  }

  state(lect: LectId, year: number): LectState {
    return new View(this.replay.ancestorAt(lect, year), year, this.living(lect, year));
  }

  speech(lect: LectId, year: number): Speech {
    // The state is that of the last innovation, but names may have been given since: whoever speaks knows what year it is.
    return this.speeches.getOrCompute(lect * 100_000 + year + 50_000, () => {
      const living = this.living(lect, year);
      const own = living.year === year ? living : (Object.create(living, { year: { value: year } }) as Living);
      return own;
    });
  }

  evolve(form: Form, lect: LectId, from: number, to: number): Form {
    return this.replay.evolve(form, lect, from, to);
  }

  inflect(lexeme: LexemeId, features: Features, lect: LectId, year: number): { form: Form; morphs: Morph[] } {
    const g: Grammarian = grammar;
    const speech = this.speech(lect, year);
    if (g.inflect) return g.inflect(speech, lexeme, features);
    const form = speech.form(lexeme);
    return { form, morphs: [{ form, gloss: speech.lexeme(lexeme).concept, kind: 'stem', lexeme }] };
  }

  realise(us: Utterance[], lect: LectId, year: number, options?: RealiseOptions): WordToken[] {
    const g: Grammarian = grammar;
    if (!g.realise) throw new Error('src/tongue/grammar does not say sentences yet');
    return g.realise(us, this.speech(lect, year), options);
  }

  name(ref: NameRef, lect: LectId, year: number): NameForm {
    return this.names.name(ref, lect, year);
  }

  /** How a name came to be what it is in a lect and year: made, worn by sound laws, handed on, heard from neighbours. */
  nameStory(ref: NameRef, lect: LectId, year: number): NameStep[] {
    return this.names.story(ref, lect, year);
  }

  /** What a people is called in English text: by its own name, as it was in its last years. */
  peopleName(comm: CommId): string {
    let label = this.labels.get(comm);
    if (label === undefined) {
      const { died } = this.history.communities[comm]!;
      const year = died < 0 ? this.history.options.endYear : died - 1;
      this.labels.set(comm, (label = nameCase(this.name({ t: 'people', id: comm }, this.lectOf(comm, year), year).form)));
    }
    return label;
  }
  private readonly labels = new Map<CommId, string>();

  laws(lect: LectId, from = -Infinity, to = Infinity): { year: number; lect: LectId; law: SoundLaw }[] {
    const line = this.replay.line(lect);
    const out: { year: number; lect: LectId; law: SoundLaw }[] = [];
    line.years.forEach((year, i) => {
      if (year > from && year <= to) out.push({ year, lect: line.lects[i]!, law: this.archive.laws[line.laws[i]!]! });
    });
    return out;
  }

  etymology(lexeme: LexemeId, lect: LectId, year: number): EtymologyStep[] {
    return this.lexicon.etymology(lexeme, lect, year);
  }

  /** Share of the basic meanings for which two lects have no word of one root. */
  distance(a: LectId, b: LectId, year: number): number {
    if (a === b) return 0;
    const [x, y] = a < b ? [a, b] : [b, a];
    const key = `${x} ${y} ${year}`;
    let d = this.distances.get(key);
    if (d === undefined) {
      const [p, q] = [this.living(x, year).words, this.living(y, year).words];
      const { root } = this.archive.words;
      let n = 0;
      let same = 0;
      for (const c of CORE_INDEX) {
        if (p[c]! < 0 || q[c]! < 0) continue;
        n++;
        if (root[p[c]!] === root[q[c]!]) same++;
      }
      d = n === 0 ? 1 : 1 - same / n;
      this.distances.set(key, d);
    }
    return d;
  }
}
