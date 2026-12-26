/**
 * The language as the one who speaks it has it: words with what one can notice about them without having studied anything,
 * and beside that, for the end of the game, what is really the case.
 */
import { concept, CONCEPTS, hasConcept, RELICS, type Concept } from '../tongue/concepts/index.ts';
import type { CommId, ConceptId, NameRef } from '../history/types.ts';
import type { Utterance } from '../tongue/meaning.ts';
import { bare, nameCase, similarity } from '../tongue/phon/index.ts';
import type { Speech } from '../tongue/speech.ts';
import { idOf } from '../tongue/tables.ts';
import type { Babel } from '../tongue/index.ts';
import type { Form, LectId, LexemeId } from '../tongue/types.ts';

export interface Entry {
  concept: ConceptId;
  lexeme: LexemeId;
  form: Form;
}

export interface Facts extends Entry {
  /** Taken from neighbours whom people still remember by name. */
  loan?: { comm: CommId; year: number };
  /** An older word for the same thing that is still understood. */
  older?: Form;
  /** Two words one can hear in it. */
  parts?: Entry[];
  /** What it meant before, and until when. */
  once?: { concept: ConceptId; year: number };
  /** The same word also says this. */
  also: ConceptId[];
  /** A word that differs from it in one sound. */
  twin?: Entry;
}

export interface Folk {
  parts: [Entry, Entry];
  /** Where the word really comes from. */
  truth: string;
}

/** A sentence said, word by word. */
/** `is`: what the word means, if a list of words could have it. */
export type Said = { form: Form; gloss: string; is?: ConceptId }[];

/** Words that make a slip of the tongue worth the trouble. */
const RUDE = new Set<ConceptId>(['louse', 'dung', 'buttocks', 'urinate', 'corpse', 'worm', 'pig', 'vomit', 'testicle', 'fool', 'foolish', 'mother-in-law', 'widow', 'belly', 'fat', 'thief', 'grave', 'rotten', 'drunk', 'dog', 'hen', 'goat', 'goose', 'fly', 'mouse', 'beggar', 'grandmother', 'husband', 'wife', 'priest', 'ghost', 'sin', 'sieve', 'onion', 'frog']);

export class Own {
  readonly lect: LectId;
  readonly year: number;
  readonly speech: Speech;
  private readonly words = new Map<ConceptId, Entry>();
  private readonly known = new Map<ConceptId, Facts>();
  private readonly folks = new Map<ConceptId, Folk | null>();
  private twins?: Map<ConceptId, Entry>;

  constructor(
    readonly tongues: Babel,
    readonly comm: CommId,
    year: number,
  ) {
    this.year = year;
    this.lect = tongues.lectOf(comm, year);
    this.speech = tongues.speech(this.lect, year);
    for (const c of CONCEPTS) {
      const lexeme = this.speech.word(c.id);
      if (lexeme >= 0) this.words.set(c.id, { concept: c.id, lexeme, form: this.speech.form(lexeme) });
    }
  }

  has(c: ConceptId): boolean {
    return this.words.has(c);
  }

  entry(c: ConceptId): Entry | undefined {
    return this.words.get(c);
  }

  form(c: ConceptId): Form {
    return this.words.get(c)?.form ?? '';
  }

  name(ref: NameRef): Form {
    return this.tongues.name(ref, this.lect, this.year).form;
  }

  called(ref: NameRef): string {
    return nameCase(this.name(ref));
  }

  /** Every word there is. */
  get all(): readonly Entry[] {
    return [...this.words.values()];
  }

  /** Whether there is a word for everything that is mentioned in something. */
  knows(said: unknown): boolean {
    if (typeof said === 'string') return said === 'be' || !hasConcept(said) || this.has(said);
    return said === null || typeof said !== 'object' || Object.values(said).every((v) => this.knows(v));
  }

  /** The sounds one makes here. */
  get sounds(): ReadonlySet<string> {
    return (this.mouth ??= new Set(this.all.flatMap((e) => [...bare(e.form)])));
  }
  private mouth?: Set<string>;

  /** The words a name was made of, if one can still hear them. */
  meaning(ref: NameRef): { concepts: ConceptId[]; clear: boolean } | undefined {
    const m = this.tongues.name(ref, this.lect, this.year).meaning;
    return m && { concepts: m.concepts, clear: m.transparent };
  }

  say(us: readonly Utterance[], salt = ''): Said[] {
    const out: Said[] = us.map(() => []);
    for (const w of this.tongues.realise([...us], this.lect, this.year, { salt })) {
      const is = w.name ? undefined : (w.concept ?? (w.func === undefined ? undefined : `f:${w.func}`));
      const known = is !== undefined && this.words.get(is)?.lexeme === w.lexeme;
      out[w.utt]!.push({ form: w.form, gloss: w.morphs.map((m) => (m.kind === 'stem' && w.name ? 'N' : m.gloss)).join('-'), ...(known ? { is } : {}) });
    }
    return out;
  }

  facts(c: ConceptId): Facts | undefined {
    const e = this.words.get(c);
    if (!e) return undefined;
    let f = this.known.get(c);
    if (!f) this.known.set(c, (f = this.look(e)));
    return f;
  }

  private look(e: Entry): Facts {
    const { tongues, lect, year, speech } = this;
    const lx = speech.lexeme(e.lexeme);
    const out: Facts = { ...e, also: tongues.annals.meaningsAt(e.lexeme, lect, year).map(idOf).filter((m) => m !== e.concept && !m.startsWith('f:')) };
    if (lx.origin.t === 'loan') {
      const comm = tongues.lects[lx.origin.from]!.comm;
      const lost = tongues.history.silence.find((s) => s.comm === comm)?.lost ?? 0;
      // A word stays "theirs" as long as there is somebody whose it is, and for some generations after.
      if (lx.year > year - 700 || (lx.year > tongues.history.options.endYear - 400 && lost > year - 260)) out.loan = { comm, year: lx.year };
    }
    const older = speech.older(e.concept)[0];
    if (older !== undefined && older !== e.lexeme) out.older = speech.form(older);
    const whole = lx.origin.t === 'remade' ? speech.lexeme(lx.origin.of).origin : lx.origin;
    if (whole.t === 'compound' && whole.parts.length === 2) {
      const parts = whole.parts.map((p) => ({ lexeme: p, form: speech.form(p), concept: idOf(tongues.lexicon.meaning(p, lect, year)) }));
      const alive = parts.every((p) => this.words.get(p.concept)?.lexeme === p.lexeme && p.concept !== e.concept);
      if (alive && similarity(bare(parts[0]!.form + parts[1]!.form), bare(e.form)) > 0.74) out.parts = parts;
    }
    const before = this.before(e, lx.year);
    if (before) out.once = before;
    const twin = this.pairs().get(e.concept);
    if (twin) out.twin = twin;
    return out;
  }

  /** What the word meant before it meant this, going back from today. */
  private before(e: Entry, born: number): Facts['once'] {
    const { annals } = this.tongues;
    for (let y = this.year; y >= Math.max(born, this.year - 4200); y -= 25) {
      const m = annals.meaningsAt(e.lexeme, this.lect, y).map(idOf);
      if (m.length === 0 || m.includes(e.concept)) continue;
      const old = m.find((x) => RELICS[x]) ?? m[0]!;
      return old.startsWith('f:') ? undefined : { concept: old, year: y };
    }
    return undefined;
  }

  /** Words that differ in one sound alone, each with the one that is most worth confusing it with. */
  private pairs(): Map<ConceptId, Entry> {
    if (this.twins) return this.twins;
    const by = new Map<string, Entry[]>();
    for (const e of this.words.values()) {
      const c = concept(e.concept);
      if (c.pos === 'func' || c.pos === 'cry' || e.form.length < 3 || c.freq < 2) continue;
      for (let i = 0; i < e.form.length; i++) {
        const key = `${e.form.slice(0, i)}\u0000${e.form.slice(i + 1)}`;
        const list = by.get(key);
        if (list) list.push(e);
        else by.set(key, [e]);
      }
    }
    const out = new Map<ConceptId, Entry>();
    const worth = (e: Entry): number => (RUDE.has(e.concept) ? 100 : 0) + (concept(e.concept).pos === 'n' ? 30 : 0) + concept(e.concept).freq;
    for (const list of by.values())
      for (const a of list)
        for (const b of list) {
          if (a.lexeme === b.lexeme || a.form === b.form) continue;
          const old = out.get(a.concept);
          if (!old || worth(b) > worth(old)) out.set(a.concept, b);
        }
    return (this.twins = out);
  }

  /**
   * What somebody makes of a word whose origin nobody knows: two words that sound like its halves. Told in good faith, and
   * nearly always wrong.
   */
  folk(c: ConceptId): Folk | undefined {
    let x = this.folks.get(c);
    if (x === undefined) this.folks.set(c, (x = this.guess(c) ?? null));
    return x ?? undefined;
  }

  private guess(c: ConceptId): Folk | undefined {
    const e = this.words.get(c);
    if (!e || e.form.length < 4 || this.facts(c)!.parts) return undefined;
    const word = bare(e.form);
    let best: { a: Entry; b: Entry; like: number } | undefined;
    for (let cut = 2; cut <= word.length - 2; cut++) {
      const a = this.nearest(word.slice(0, cut), e.lexeme);
      const b = this.nearest(word.slice(cut), e.lexeme);
      if (!a || !b || a.e.lexeme === b.e.lexeme) continue;
      const like = Math.min(a.like, b.like);
      if (!best || like > best.like) best = { a: a.e, b: b.e, like };
    }
    if (!best || best.like < 0.8) return undefined;
    return { parts: [best.a, best.b], truth: this.truth(c) };
  }

  /** The common word that a piece of sound is most like. */
  private nearest(piece: Form, not: LexemeId): { e: Entry; like: number } | undefined {
    let best: { e: Entry; like: number } | undefined;
    for (const e of this.words.values()) {
      const c = concept(e.concept);
      if (c.pos === 'func' || c.pos === 'cry' || c.freq < 6 || e.lexeme === not || Math.abs(e.form.length - piece.length) > 1) continue;
      const like = similarity(piece, bare(e.form));
      if (!best || like > best.like) best = { e, like };
    }
    return best;
  }

  /**
   * Words of the time when the towns fell that mean nothing any more, as they would sound today. Such words outlive their
   * meaning where nobody asks for it: in songs, in counting out, in what one calls to a beast.
   */
  get fossils(): Entry[] {
    if (this.bones) return this.bones;
    const { tongues } = this;
    const year = tongues.history.options.endYear - 200;
    const lect = tongues.lectOf(this.comm, year);
    const then = tongues.speech(lect, year);
    const out: Entry[] = [];
    for (const c of CONCEPTS) {
      if (c.pos !== 'n') continue;
      const lexeme = then.word(c.id);
      if (lexeme < 0 || this.words.get(c.id)?.lexeme === lexeme || tongues.annals.meaningsAt(lexeme, this.lect, this.year).length > 0) continue;
      const form = this.speech.form(lexeme);
      if (form.length >= 3 && form.length <= 8) out.push({ concept: c.id, lexeme, form });
    }
    // What belonged to the towns comes first, the rest by how common it was.
    const town = (e: Entry): number => (RELICS[e.concept] ? 1000 : 0) + (concept(e.concept).needs ? 200 : 0) + concept(e.concept).freq;
    return (this.bones = out.sort((a, b) => town(b) - town(a) || a.lexeme - b.lexeme));
  }
  private bones?: Entry[];

  /** Numbers from one to ten for which another word has come up since, as the old one would sound today, if there are several. */
  get oldNumbers(): { concept: ConceptId; form: Form }[] | undefined {
    const { tongues } = this;
    const year = tongues.history.options.endYear - 200;
    const then = tongues.speech(tongues.lectOf(this.comm, year), year);
    const now = tongues.speech(this.lect, this.year);
    const out = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].flatMap((concept) => {
      const lexeme = then.word(concept);
      return lexeme < 0 || this.words.get(concept)?.lexeme === lexeme ? [] : [{ concept, form: now.form(lexeme) }];
    });
    return out.length >= 2 ? out : undefined;
  }

  /** Peoples of the same stock who fell silent within a lifetime or two, with words of theirs one could still understand. */
  kin(since: number): { comm: CommId; called: string; lost: number; words: { concept: ConceptId; form: Form }[] }[] {
    const { tongues } = this;
    const family = tongues.lects[this.lect]!.family;
    return tongues.history.silence
      .filter((s) => s.comm !== this.comm && s.lost > since && tongues.lects[tongues.lectOf(s.comm, s.lost)]!.family === family)
      .map((s) => {
        const there = tongues.speech(tongues.lectOf(s.comm, s.lost), s.lost);
        const words = ['water', 'bread', 'house', 'hand', 'dog', 'sun', 'mother', 'salt', 'fire', 'stone', 'moon', 'fish', 'two', 'three', 'eye', 'tooth', 'night', 'name', 'milk', 'road']
          .map((c) => ({ concept: c, form: there.word(c) < 0 ? '' : there.form(there.word(c)) }))
          .map((w) => ({ ...w, like: w.form === '' ? 0 : similarity(w.form, this.form(w.concept)) }))
          .filter((w) => w.like > 0.58 && w.form !== this.form(w.concept))
          .sort((a, b) => b.like - a.like)
          .slice(0, 4)
          .map(({ concept: c, form }) => ({ concept: c, form }));
        return { comm: s.comm, called: this.called({ t: 'people', id: s.comm }), lost: s.lost, words };
      })
      .filter((s) => s.words.length >= 2)
      .sort((a, b) => b.lost - a.lost);
  }

  /** Where a word really comes from, in one line. */
  truth(c: ConceptId): string {
    const e = this.words.get(c);
    if (!e) return 'There is no such word.';
    return this.tongues.lexicon.origin(e.lexeme, this.lect, this.year) || 'As old as anything that can be reached.';
  }
}

/** The English of a concept as it stands in a list. */
export const english = (c: ConceptId): string => (hasConcept(c) ? (concept(c).en as { s: string }).s : c);
export const plural = (c: ConceptId): string => (hasConcept(c) ? ((concept(c).en as { p?: string }).p ?? english(c)) : c);
export const pos = (c: ConceptId): Concept['pos'] => (hasConcept(c) ? concept(c).pos : 'n');
