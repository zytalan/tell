/**
 * Writing. A trained scribe puts down what he learnt at school: words as they sounded when the spelling was fixed. Whoever
 * has not learnt a word, or whom nobody could have taught it because it is younger than the spelling, writes what he
 * hears, with the signs as they are said today. That is how later readers find out what has become of the sounds.
 */
import { clamp01, dpow, hash01, Lru, Rng, type RngKey } from '../kernel/index.ts';
import { Chronicle } from '../history/query.ts';
import type { ConceptId, History, NameRef } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { inflectForm, type Kind } from '../tongue/grammar/inflect.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Features, Form, LectId, Morph, Tongues, WordToken } from '../tongue/types.ts';
import { inForce, isAlive, kindIn, readingsIn } from './draft.ts';
import { entryOf, goodsIn, isCounted, measuresBySign, totalOf, type Way } from './goods.ts';
import { writeNumber } from './numerals.ts';
import { classOf, classOfName } from './pictures.ts';
import { isLong, isVowel, needsOf, plainForm } from './sounds.ts';
import { entriesOf, Speller, type Entry, type Piece, type Value } from './spell.ts';
import type { Counted, Reading, Scribe, Script, ScriptKind, SignId, SignToken, SpellingStandard, WriteOptions } from './types.ts';
import { become, listed, STEP, type Values } from './values.ts';

/** How somebody who has been to school for this script and this language sees the sign list. */
interface School {
  script: Script;
  kind: ScriptKind;
  lect: LectId;
  std: SpellingStandard | undefined;
  /** The year whose sounds are written, and the language as it was then. */
  soundsOf: number;
  old: Speech;
  learnt: Speller;
  words: Map<ConceptId, { sign: SignId; main: boolean }>;
  classes: Map<string, SignId>;
  vowels: Map<number, SignId>;
}

/** A word on its way into signs: what is spelled, how that lies over what is said, and where the stem is. */
interface Draught {
  old: Form;
  at: Int32Array;
  from: number;
  to: number;
  /** The signs by which it is spelled. */
  speller: Speller;
}

/** What a clerk does with a word that stands before a figure, or is part of one. */
interface Item {
  /** Whether the word is spelled out, or left for the sign to say. */
  spelled: boolean;
  /** What is put beside it, on the side where the figure stands. */
  sign?: { sign: SignId; reading: Reading };
  side?: 'before' | 'after';
  /** The figure for all the words of a number, and whether this is the place for it. */
  figure?: { n: number; here: boolean };
}

/** Words younger than the spelling are written with the signs as they were said when the word came up, to so many years. */
const ERA = 160;

/** How terse a lesson is. It is not on the scale: an account has the sign instead of the word, a lesson has both, the sign and beside it the whole word in sounds. */
const LESSON = 2;

const sound = (form: Form): Reading => ({ t: 'sound', form });

export class Writing {
  private readonly planet: Planet;
  private readonly history: History;
  private readonly tongues: Tongues;
  private readonly values: Values;
  private readonly key: RngKey;
  private readonly schools = new Map<string, School>();
  private readonly spellers = new Map<string, Speller>();
  private readonly spelled = new Lru<string, SignToken[]>(30000);
  /** The signs most easily taken for one, in a year. */
  private readonly alike: (script: Script, sign: SignId, year: number) => readonly SignId[];
  private chronicle: Chronicle | undefined;
  /** Pictures of wares in use, by script and year. */
  private readonly wares = new Map<string, Map<ConceptId, SignId>>();

  constructor(planet: Planet, history: History, tongues: Tongues, values: Values, alike: (script: Script, sign: SignId, year: number) => readonly SignId[]) {
    this.planet = planet;
    this.history = history;
    this.tongues = tongues;
    this.values = values;
    this.key = Rng.of(planet.seed, 'script').fork('taste').key;
    this.alike = alike;
  }

  /** The school at which speakers of a lect learn a script in a year. */
  school(script: Script, lect: LectId, year: number): School {
    const std = this.values.standardFor(script, lect, year);
    const keeper = inForce(script.keepers, year);
    const at = std ? std.soundsOf : year;
    const key = std ? `${script.id}/${std.lect}/${std.from}/${lect}` : `${script.id}/${keeper?.from ?? 0}/${lect}/${year}`;
    let s = this.schools.get(key);
    if (s) return s;
    const stock = std?.from ?? Math.max(keeper?.from ?? script.born, script.born);
    const kind = kindIn(script, std ? std.from : year);
    const values = std ? this.values.standard(script, std) : kind === 'proto' ? [] : listed(script, stock);
    s = {
      script, kind, lect, std, soundsOf: at,
      old: this.tongues.speech(lect, at),
      learnt: this.speller(`learnt/${key}`, () => values, script, kind, lect, at),
      words: new Map(), classes: new Map(), vowels: new Map(),
    };
    const best = new Map<ConceptId, number>();
    for (const x of script.signs) {
      if (!isAlive(x, kind === 'proto' ? year : stock)) continue;
      const now = readingsIn(x, kind === 'proto' ? year : stock);
      const most = now.reduce((n, r) => (r.reading.t === 'word' ? Math.max(n, r.weight) : n), 0);
      for (const r of now) {
        if (r.reading.t === 'class') s.classes.set(r.reading.field, x.id);
        else if (r.reading.t === 'word' && r.weight > (best.get(r.reading.concept) ?? 0)) {
          best.set(r.reading.concept, r.weight);
          s.words.set(r.reading.concept, { sign: x.id, main: r.weight === most });
        }
      }
    }
    for (const v of values) if (v.form.length === 1 && !v.mark && isVowel(v.form.charCodeAt(0)) && !s.vowels.has(v.form.charCodeAt(0))) s.vowels.set(v.form.charCodeAt(0), v.sign);
    this.schools.set(key, s);
    return s;
  }

  private speller(key: string, values: () => readonly Value[], script: Script, kind: ScriptKind, lect: LectId, year: number): Speller {
    let s = this.spellers.get(key);
    if (!s) this.spellers.set(key, (s = new Speller(entriesOf(values(), kind, needsOf(this.tongues.speech(lect, year)).sounds.consonants), script.habits, kind)));
    return s;
  }

  /** The signs as they are said in a year by those who learnt them at this school. */
  private byEar(s: School, year: number): Speller {
    if (!s.std || year <= s.soundsOf) return s.learnt;
    const { std } = s;
    const at = Math.max(s.soundsOf, Math.floor(year / STEP) * STEP);
    return this.speller(`ear/${s.script.id}/${std.lect}/${std.from}/${s.lect}/${at}`, () => this.values.now(s.script, std, s.lect, at), s.script, s.kind, s.lect, at);
  }

  // -- What is spelled --------------------------------------------------------------------------------------------------

  /** The year in which a name was given, or -1 for one that has always been there. */
  private given(ref: NameRef): number {
    const h = this.history;
    switch (ref.t) {
      case 'person':
        return h.persons[ref.id]!.name.year;
      case 'settlement':
        return h.settlements[ref.id]!.name.year;
      case 'polity':
        return h.polities[ref.id]!.name.year;
      case 'people':
        return h.communities[ref.id]!.name.year;
      case 'deity':
        return h.deities[ref.id]!.name.year;
      case 'month':
        return h.communities[ref.comm]!.calendar.monthNames[ref.id]?.year ?? -1;
      case 'small':
        return ref.seed.year;
      case 'landmark':
        return -1;
    }
  }

  private spoken(t: WordToken, speller: Speller): Draught {
    const stems = bounds(t.morphs, t.form.length);
    return { old: t.form, at: Int32Array.from({ length: t.form.length + 1 }, (_, i) => i), ...stems, speller };
  }

  /** The word as the school spells it: stem and endings as they were, and what is newer than the spelling as it came up. */
  private taught(t: WordToken, s: School, year: number): Draught {
    // Nobody has taught anybody how to spell a word that was made up a moment ago.
    if (!s.std || (t.lexeme < 0 && !t.name)) return this.spoken(t, this.byEar(s, year));
    const now = this.tongues.speech(s.lect, year);
    const born = t.name ? this.given(t.name) : now.born(t.lexeme);
    const at = Math.min(year, Math.max(s.soundsOf, born));
    const features = t.features ?? {};
    let morphs: readonly Morph[];
    if (t.lexeme >= 0 && born <= s.soundsOf) morphs = this.tongues.inflect(t.lexeme, features, s.lect, s.soundsOf).morphs;
    else {
      const stem = t.name ? this.tongues.name(t.name, s.lect, at).form : now.form(t.lexeme, at);
      morphs = inflectForm(s.old, stem, t.name ? 'n' : kindOf(s.old, t), features, '').morphs;
    }
    const endings = new Map(morphs.filter((m) => m.kind === 'affix' && m.lexeme >= 0).map((m) => [m.lexeme, m.form]));
    const stems = morphs.filter((m) => m.kind === 'stem').map((m) => m.form).join('');
    let old = '';
    let from = 0;
    let to = 0;
    for (const m of t.morphs) {
      if (m.kind === 'affix') old += endings.get(m.lexeme) ?? m.form;
      else if (to === 0) {
        from = old.length;
        old += stems;
        to = old.length;
      }
    }
    return { old, at: become(plainForm(old), plainForm(t.form)), from, to, speller: at > s.soundsOf + ERA / 2 ? this.byEar(s, Math.floor(at / ERA) * ERA) : s.learnt };
  }

  // -- Words -------------------------------------------------------------------------------------------------------------

  /** The signs of a stretch of spelling, each with the sounds of today that it stands for. */
  private put(pieces: readonly Piece[], d: Draught, s: School): SignToken[] {
    const out: SignToken[] = [];
    const twice = s.script.habits.length === 'twice' && s.kind !== 'abjad';
    for (const p of pieces) {
      const span: [number, number] = [d.at[p.from]!, d.at[p.to]!];
      p.entry.signs.forEach((sign, i) => {
        const form = p.entry.signs.length === 1 ? p.entry.form : s.kind === 'abugida' ? (i === 0 ? p.entry.form[0]! : p.entry.form.slice(1)) : p.entry.form;
        out.push({ sign, reading: sound(form), word: 0, span });
      });
      const last = p.to - 1;
      const v = plainForm(d.old).charCodeAt(last);
      if (twice && !p.mute && isLong(d.old.charCodeAt(last)) && s.vowels.has(v)) out.push({ sign: s.vowels.get(v)!, reading: sound(String.fromCharCode(v)), word: 0, span: [d.at[last]!, d.at[p.to]!] });
    }
    return out;
  }

  /** Which of several signs that would do is usual for a word: a matter of custom, not of sound. */
  private custom(s: School, word: string): (e: Entry) => number {
    return (e) => 0.3 * hash01(this.key, s.script.id, word, e.signs[0]!) - 0.35 * e.weight;
  }

  private spell(t: WordToken, d: Draught, s: School, terse: number, taste: (e: Entry) => number): SignToken[] {
    const { script } = s;
    const word = t.concept !== undefined && !t.name ? s.words.get(t.concept) : undefined;
    const id = t.concept ?? '';
    const known = hasConcept(id) ? Math.sqrt(concept(id).freq) / 10 : 0;
    const out: SignToken[] = [];
    if (word && terse === LESSON) out.push({ sign: word.sign, reading: { t: 'word', concept: id }, word: 0, span: [d.at[d.from]!, d.at[d.to]!] }, ...this.put(d.speller.spell(d.old, taste), d, s));
    else if (word && terse > 0 && hash01(this.key, 'word sign', script.id, id) < 0.12 + terse * (0.72 + 0.5 * known)) {
      if (d.from > 0) out.push(...this.put(d.speller.spell(d.old.slice(0, d.from), taste), d, s));
      out.push({ sign: word.sign, reading: { t: 'word', concept: id }, word: 0, span: [d.at[d.from]!, d.at[d.to]!] });
      const helped = hash01(this.key, 'helped', script.id, id) < (word.main ? 0.12 : 0.8);
      // In an account everybody knows how the line goes on.
      const cut = terse >= 0.85 && !helped && hash01(this.key, 'cut', script.id) < 0.55;
      if (helped) {
        let from = d.to;
        while (from > d.from && !isVowel(d.old.charCodeAt(from - 1))) from--;
        from = Math.max(d.from, from - 1);
        if (from > d.from && !isVowel(d.old.charCodeAt(from - 1))) from--;
        out.push(...this.put(d.speller.spell(d.old, taste, from), d, s));
      } else if (!cut && d.to < d.old.length) out.push(...this.put(d.speller.spell(d.old, taste, d.to, true), d, s));
    } else out.push(...this.put(d.speller.spell(d.old, taste), d, s));

    const { classes } = script.habits;
    if (!classes) return out;
    let field: string | undefined;
    if (t.name) field = classOfName(t.name, t.name.t === 'person' && this.history.persons[t.name.id]!.sex === 'f', t.name.t === 'landmark' ? this.planet.landmarks[t.name.id]!.kind : undefined);
    else if (t.concept !== undefined) {
      const f = classOf(t.concept);
      if (f && (terse === LESSON || hash01(this.key, 'class', script.id, t.concept) < (word && out.some((x) => x.sign === word.sign) ? 0.08 : 0.5))) field = f;
    }
    const sign = field === undefined ? undefined : (s.classes.get(field) ?? (t.name && field === 'woman' ? s.classes.get('person') : undefined));
    if (sign === undefined) return out;
    const mark: SignToken = { sign, reading: { t: 'class', field: field! }, word: 0 };
    return classes === 'before' ? [mark, ...out] : [...out, mark];
  }

  /** Before there are sounds, only things can be written, and people whose names mean something. */
  private picture(t: WordToken, s: School, year: number): SignToken[] {
    const show = (id: ConceptId): SignToken[] => (s.words.has(id) ? [{ sign: s.words.get(id)!.sign, reading: { t: 'word', concept: id }, word: 0 }] : []);
    if (!t.name) return t.concept === undefined ? [] : show(t.concept);
    const { meaning } = this.tongues.name(t.name, s.lect, year);
    return meaning?.transparent ? meaning.concepts.flatMap(show) : [];
  }

  // -- Entries --------------------------------------------------------------------------------------------------------------

  /** The pictures of wares that clerks know in a year: those in use, but where a school has its own sign for the word, that one. */
  private pictures(s: School, year: number): ReadonlyMap<ConceptId, SignId> {
    const { script, kind } = s;
    const era = Math.max(script.born, Math.floor(year / STEP) * STEP);
    const key = `${script.id}/${kind}/${s.std?.from}/${era}`;
    let m = this.wares.get(key);
    if (!m) {
      m = new Map([...goodsIn(script, era)].map(([id, x]) => [id, x.id]));
      if (kind === 'logosyllabic') for (const [id, w] of s.words) if (isCounted(id)) m.set(id, w.sign);
      this.wares.set(key, m);
    }
    return m;
  }

  /** What the clerk makes of the words beside figures, by their place in the text. */
  private entries(words: readonly WordToken[], s: School, year: number, scribe: Scribe, { counted = [], office, deed = false, terse = 0.5, lesson = false }: WriteOptions): Map<number, Item> {
    const out = new Map<number, Item>();
    if (!office || s.script.numerals.units.length === 0) return out;
    const { script, kind } = s;
    const known = this.pictures(s, year);
    const total = script.signs.find((x) => isAlive(x, year) && x.readings.some((r) => r.reading.t === 'mark' && r.reading.what === 'total'));
    const sum: Item['sign'] = total && { sign: total.id, reading: { t: 'mark', what: 'total' } };
    // Before there are sounds a sheep beside a figure is a sheep, and that is all.
    if (kind === 'proto') {
      for (const { concept: id, noun, unit, figure: [from, to], n } of counted) {
        for (let i = from; i < to; i++) out.set(i, { spelled: false, figure: { n, here: i === from } });
        for (const [word, what] of [[noun, id], [unit?.word ?? -1, unit?.concept ?? '']] as const) {
          const sign = known.get(what);
          if (sign !== undefined) out.set(word, { spelled: false, sign: { sign, reading: { t: 'goods', concept: what } } });
        }
      }
      if (sum) words.forEach((t, i) => t.func === 'total' && out.set(i, { spelled: false, sign: sum }));
      return out;
    }
    const ch = (this.chronicle ??= new Chronicle(this.planet, this.history));
    const state = ch.stateOf(office.town, year);
    // One stroke more makes a two into a three. Where a judge may have to read the deed its numbers are said in words as well.
    const sworn = deed && state >= 0 && ch.kindOf(state, year) !== 'chiefdom';
    for (const { figure: [from, to], n } of counted) for (let i = from; i < to; i++) out.set(i, { spelled: sworn, figure: { n, here: i === (sworn ? to - 1 : from) } });
    const since = kind === 'logosyllabic' ? inForce(script.kind, year)!.from : script.born;
    const begun = state < 0 ? since : (ch.state(state).writing.find((x) => x.tradition === script.tradition && x.from <= year && year < Math.max(x.to, x.from + 1))?.from ?? since);
    const way: Way = lesson ? 'both' : entryOf({ key: this.key, script, kind, year, since, state, begun: Math.max(since, begun), office, size: ch.populationOf(office.town, year), scribe });
    // Only a storehouse leaves out words: what is sworn to or sent abroad has to be read aloud. Pupils learn the ware, not the jar.
    const laconic = terse >= 0.9 || lesson;
    const put = (word: number, id: ConceptId, how: Way, beside: number): void => {
      const sign = known.get(id);
      if (sign === undefined || how === 'word') out.set(word, { spelled: true });
      else out.set(word, { spelled: how === 'both' || !laconic, sign: { sign, reading: { t: 'goods', concept: id } }, side: beside < word ? 'before' : 'after' });
    };
    for (const { concept: id, noun, unit, figure } of counted) {
      put(noun, id, way, figure[0]);
      if (unit) put(unit.word, unit.concept, laconic && (lesson || measuresBySign(this.key, script)) ? 'picture' : way, figure[0]);
    }
    const how = laconic && sum ? (lesson ? 'both' : totalOf(this.key, script, office)) : 'word';
    if (sum && how !== 'word') words.forEach((t, i) => t.func === 'total' && out.set(i, { spelled: how === 'both', sign: sum, side: 'before' }));
    return out;
  }

  write(words: readonly WordToken[], script: Script, lect: LectId, year: number, scribe: Scribe, how: WriteOptions): SignToken[] {
    const terse = how.lesson ? LESSON : (how.terse ?? 0.5);
    const s = this.school(script, lect, year);
    const entries = this.entries(words, s, year, scribe, how);
    const out: SignToken[] = [];
    const divider = this.divider(script, year);
    const green = dpow(1 - clamp01(scribe.training), 1.3);
    let ended = false;
    words.forEach((t, i) => {
      const entry = entries.get(i);
      const mine = entry ? this.entry(entry, t, s, year, scribe, terse, green) : this.token(t, s, year, scribe, terse, green);
      const last = out[out.length - 1];
      // Between a picture and its figure there is nothing to part.
      const joined = (last?.reading.t === 'goods' && mine[0]?.reading.t === 'num') || (last?.reading.t === 'num' && mine[0]?.reading.t === 'goods');
      if (divider !== undefined && last && mine.length > 0 && !ended && !joined) out.push({ sign: divider, reading: { t: 'mark', what: 'word' }, word: -1 });
      for (const x of mine) out.push({ ...x, word: i });
      ended = t.end === true || (ended && mine.length === 0);
    });
    return this.slip(out, script, year, scribe, words);
  }

  /** A word that stands before a figure, or a number. */
  private entry(e: Item, t: WordToken, s: School, year: number, scribe: Scribe, terse: number, green: number): SignToken[] {
    if (e.figure) {
      const { n, here } = e.figure;
      const figure: SignToken[] = here ? writeNumber(n, s.script.numerals).map((x) => ({ sign: x.sign, reading: { t: 'num', n: x.n }, word: 0 })) : [];
      return e.spelled ? [...this.saidNumber(t, s, year, scribe, green), ...figure] : figure;
    }
    // Beside its picture the word is spelled in full, or there would be two pictures.
    const word = e.spelled ? this.token(t, s, year, scribe, e.sign && s.kind === 'logosyllabic' ? 0 : terse, green) : [];
    if (!e.sign) return word;
    const sign: SignToken = { ...e.sign, word: 0 };
    return e.side === 'before' ? [sign, ...word] : [...word, sign];
  }

  /** A number in words. "Twenty three" said in one breath is spelled as the words it is made of. */
  private saidNumber(t: WordToken, s: School, year: number, scribe: Scribe, green: number): SignToken[] {
    if (t.lexeme >= 0) return this.spellOut({ ...t, num: undefined }, s, year, scribe, 0, green);
    let at = 0;
    return t.morphs.flatMap((m) => {
      const from = at;
      at += m.form.length;
      if (m.form === '') return [];
      const part: WordToken = { form: m.form, morphs: [m], lexeme: m.lexeme, utt: t.utt };
      return this.spellOut(part, s, year, scribe, 0, green).map((x) => (x.span ? { ...x, span: [x.span[0] + from, x.span[1] + from] as [number, number] } : x));
    });
  }

  private divider(script: Script, year: number): SignId | undefined {
    const now = inForce(script.divider, year)?.mark;
    return now === 'dot' || now === 'stroke' ? script.signs.find((x) => isAlive(x, year) && x.readings.some((r) => r.reading.t === 'mark' && r.reading.what === 'word'))?.id : undefined;
  }

  private token(t: WordToken, s: School, year: number, scribe: Scribe, terse: number, green: number): SignToken[] {
    const value = t.num ?? (t.concept !== undefined && terse > 0.3 && hasConcept(t.concept) && t.morphs.length === 1 ? concept(t.concept).value : undefined);
    if (value !== undefined && s.script.numerals.units.length > 0) {
      const figure = writeNumber(value, s.script.numerals).map(({ n, sign }): SignToken => ({ sign, reading: { t: 'num', n }, word: 0 }));
      return terse === LESSON && s.kind !== 'proto' ? [...this.saidNumber(t, s, year, scribe, green), ...figure] : figure;
    }
    if (s.kind === 'proto') return this.picture(t, s, year);
    return this.spellOut(t, s, year, scribe, terse, green);
  }

  private spellOut(t: WordToken, s: School, year: number, scribe: Scribe, terse: number, green: number): SignToken[] {
    const name = t.name ? `${t.name.t}${t.name.id}` : t.lexeme >= 0 ? `${t.lexeme}` : `=${t.form}`;
    const common = t.name ? (t.name.t === 'small' ? 0.4 : 0.7) : t.concept !== undefined && hasConcept(t.concept) ? Math.sqrt(concept(t.concept).freq) / 10 : 0.8;
    // Rare words are the first that a poor scribe has never learnt.
    const knows = hash01(this.key, 'knows', scribe.hand, name) >= green * (1.5 - common);
    const key = `${s.script.id}/${s.std ? `${s.std.lect}.${s.std.from}` : year}/${s.lect}/${name}/${t.form}/${terse}/${Math.floor(year / STEP)}`;
    let right = this.spelled.get(key);
    if (!right) this.spelled.set(key, (right = this.spell(t, this.taught(t, s, year), s, terse, this.custom(s, name))));
    if (knows) return right;
    const mine = this.spell(t, this.spoken(t, this.byEar(s, year)), s, terse, (e) => 0.3 * hash01(this.key, 'habit', scribe.hand, e.signs[0]!) - 0.35 * e.weight);
    const out: SignToken[] = [];
    let rest = right.map((x) => x.sign);
    // A sign that does not belong here is marked, and where only one is missing, the next.
    const told = (): boolean => out[out.length - 1]?.slip !== undefined;
    for (const x of mine) {
      const k = rest.indexOf(x.sign);
      out.push(k === 0 || (k > 0 && told()) ? x : { ...x, slip: 'by-ear' });
      if (k >= 0) rest = rest.slice(k + 1);
    }
    if (rest.length > 0 && out.length > 0 && !told()) out.push({ ...out.pop()!, slip: 'by-ear' });
    return out;
  }

  /** Slips of the hand: a sign for one that looks like it, one forgotten, one written twice. */
  private slip(list: SignToken[], script: Script, year: number, scribe: Scribe, words: readonly WordToken[]): SignToken[] {
    const rate = 0.0015 + 0.03 * (1 - clamp01(scribe.care)) * (1.2 - clamp01(scribe.training));
    const rng = Rng.of(this.planet.seed, 'script').fork('slips', scribe.hand, script.id, year, words.length, words.map((w) => w.form).join('|'));
    const out: SignToken[] = [];
    for (const x of list) {
      if (x.reading.t === 'num' || x.reading.t === 'mark' || x.reading.t === 'goods' || x.slip || !rng.chance(rate)) {
        out.push(x);
        continue;
      }
      const kind = rng.weighted([0.45, 0.3, 0.25]);
      if (kind === 0) {
        const other = this.alike(script, x.sign, year)[0];
        out.push(other === undefined ? x : { ...x, sign: other, slip: 'lookalike' });
      } else if (kind === 1) {
        // What is not there cannot be marked, so its neighbour in the word tells.
        const last = out[out.length - 1];
        if (last && last.word === x.word && !last.slip) out[out.length - 1] = { ...last, slip: 'left-out' };
        else out.push(x);
      } else out.push(x, { ...x, slip: 'doubled' });
    }
    return out;
  }
}

const VERBAL: readonly (keyof Features)[] = ['tense', 'aspect', 'mood', 'evid', 'voice', 'neg', 'subj', 'obj', 'nf'];

function kindOf(speech: Speech, t: WordToken): Kind {
  const pos = t.lexeme >= 0 ? speech.lexeme(t.lexeme).pos : 'n';
  if (pos === 'v' || pos === 'adj' || pos === 'n') return pos;
  return VERBAL.some((k) => t.features?.[k] !== undefined) ? 'v' : 'n';
}

/** Where the stem lies in a word, as far as the pieces tell. */
function bounds(morphs: readonly Morph[], length: number): { from: number; to: number } {
  let i = 0;
  let from = -1;
  let to = 0;
  for (const m of morphs) {
    if (m.kind === 'stem') {
      if (from < 0) from = i;
      to = i + m.form.length;
    }
    i += m.form.length;
  }
  return i === length && from >= 0 ? { from, to } : { from: 0, to: length };
}
