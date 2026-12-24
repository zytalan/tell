/**
 * From pictures to sounds. A name has to be written, or an ending, and somebody uses the picture of a thing for the sound of
 * its word. What each sign comes to say therefore hangs on what the thing was called in one language in one century.
 */
import type { ConceptId } from '../history/types.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { Form } from '../tongue/types.ts';
import { readingsIn, type Draft, type Maker } from './draft.ts';
import { pictogram } from './pictograms.ts';
import { pickHow, type Wish } from './pictures.ts';
import { beats, frequency, isVowel, misfit, needsOf, plainForm, shapeOf, sorted, wordFor } from './sounds.ts';
import type { Sign, SignId, SpellingHabits } from './types.ts';

/** A sign that could say a sound, because of what the thing it shows is called. */
export interface Offer {
  /** A sign in use, one that the neighbours have, or, if there is neither, something that could be drawn. */
  sign?: Sign;
  lent?: SignId;
  concept: ConceptId;
  word: Form;
  sound: Form;
  part: 'whole' | 'syllable' | 'sound';
  /** How unwillingly it is used for this: hard to draw, little known, only half its meaning. */
  price: number;
}

/** 0 for a picture of one stroke, 1 for one that takes an artist. */
export function labour(s: Sign, draft: Draft): number {
  switch (s.origin.t) {
    case 'picture': {
      const p = pictogram(concept(s.origin.concept).pict ?? s.origin.concept);
      return p ? Math.min(1, p.glyph.strokes.length / 10) : 0.7;
    }
    case 'compound':
      return Math.min(1, 0.3 + s.origin.parts.reduce((n, id) => n + labour(draft.get(id), draft), 0));
    case 'modified':
      return Math.min(1, 0.1 + labour(draft.get(s.origin.of), draft));
    case 'borrowed':
      // Generations of hands have made it easier.
      return 0.7 * labour(draft.get(s.origin.of), draft);
    default:
      return 0.4;
  }
}

/** Sounds that a word lends to its sign: all of it, its first syllable, or what is left of either without the last consonant. */
function lent(word: Form): { sound: Form; part: Offer['part']; price: number }[] {
  const b = beats(word);
  const first = b[0];
  if (!first) return [];
  const crowd = first.stray.length > 0 && b.length === 1 ? 0.25 : 0;
  const open = (first.onset > 0 ? String.fromCharCode(first.onset) : '') + String.fromCharCode(first.vowel);
  const shut = first.coda > 0 ? open + String.fromCharCode(first.coda) : '';
  const long = 0.12 * (b.length - 1);
  if (b.length === 1) return shut ? [{ sound: shut, part: 'whole', price: crowd }, { sound: open, part: 'syllable', price: 0.35 + crowd }] : [{ sound: open, part: 'whole', price: crowd }];
  return [{ sound: open, part: 'syllable', price: 0.22 + long + (shut ? 0.12 : 0) }, ...(shut ? [{ sound: shut, part: 'syllable' as const, price: 0.3 + long }] : [])];
}

/** The same where only consonants count: words of one or two of them give all, others their first. */
function skeleton(word: Form): { sound: Form; part: Offer['part']; price: number }[] {
  let bones = '';
  for (let i = 0; i < word.length; i++) if (!isVowel(word.charCodeAt(i)) && word[i] !== word[i - 1]) bones += word[i];
  if (bones === '') return [];
  if (bones.length === 1) return [{ sound: bones, part: 'whole', price: 0 }];
  const first = { sound: bones[0]!, part: 'sound' as const, price: 0.45 };
  return bones.length === 2 ? [{ sound: bones, part: 'whole', price: 0 }, first] : [first];
}

/** What a word would lend to a sign for it. `price` is what speaks against the sign itself. */
const offersFrom = (word: Form, id: ConceptId, price: number, bare: boolean, of: Pick<Offer, 'sign' | 'lent'>): Offer[] =>
  (bare ? skeleton(word) : lent(word)).map((x) => ({ ...of, concept: id, word, sound: x.sound, part: x.part, price: x.price + price }));

const fame = (id: ConceptId): number => 0.35 * (1 - Math.sqrt(frequency(id)) / 10);

/** All that these signs could say in the language of `m`, read as words of that language. */
export function offers(signs: readonly Sign[], draft: Draft, m: Maker, bare: boolean): Offer[] {
  const out: Offer[] = [];
  for (const s of signs) {
    const words = readingsIn(s, m.year).filter((r) => r.reading.t === 'word');
    const most = words.reduce((n, r) => Math.max(n, r.weight), 0);
    for (const r of words) {
      if (r.reading.t !== 'word') continue;
      const id = r.reading.concept;
      const word = plainForm(wordFor(m.speech, id));
      if (word === '') continue;
      out.push(...offersFrom(word, id, 0.25 * labour(s, draft) + fame(id) + (r.weight < most ? 0.3 : 0), bare, s.script === draft.script.id ? { sign: s } : { lent: s.id }));
    }
  }
  return out;
}

/** What could be drawn for the sake of its sound. */
export function undrawn(draft: Draft, m: Maker, list: readonly Wish[], bare: boolean): Offer[] {
  const drawn = new Set<string>();
  for (const s of draft.alive(m.year)) if (s.origin.t === 'picture') drawn.add(concept(s.origin.concept).pict ?? '');
  return list.flatMap(({ id }) => {
    const { pict } = concept(id);
    if (!pict || drawn.has(pict) || !pictogram(pict)) return [];
    const word = plainForm(wordFor(m.speech, id));
    return word === '' ? [] : offersFrom(word, id, 0.45 + fame(id), bare, {});
  });
}

/** How a language shuts its syllables decides how its scribes get by. */
export function codaHabit(draft: Draft, shut: number): SpellingHabits['coda'] {
  const rng = draft.rng.fork('coda');
  if (shut > 0.34 ? rng.chance(0.75) : shut > 0.2 ? rng.chance(0.35) : false) return 'signs';
  return rng.chance(shut > 0.25 ? 0.65 : 0.4) ? 'borrowed-vowel' : 'left-out';
}

/** What is left open about the vowel that is written but not read, and about length. */
export function smallHabits(draft: Draft, m: Maker): Pick<SpellingHabits, 'dummy' | 'length' | 'doubled'> {
  const rng = draft.rng.fork('small habits');
  const { vowels } = needsOf(m.speech).sounds;
  const x = rng.float();
  return {
    dummy: x < 0.45 ? 'before' : x < 0.75 || vowels.length === 0 ? 'after' : rng.pick(vowels.slice(0, 3)),
    length: rng.chance(0.25) ? 'twice' : 'unmarked',
    doubled: rng.chance(0.3) ? 'twice' : 'unmarked',
  };
}

export interface Want {
  sound: Form;
  share: number;
  /** How far a word may miss the sound and still do. */
  slack: number;
}

/** The commonest sounds of a table until `cover` of all its uses are served, at most `most`. */
export function wants(table: ReadonlyMap<Form, number>, cover: number, most: number, slack: number): Want[] {
  const out: Want[] = [];
  let sum = 0;
  for (const [sound, share] of sorted(table)) {
    if (sum >= cover || out.length >= most) break;
    sum += share;
    out.push({ sound, share, slack });
  }
  return out;
}

/** How much of the work of a sign it is to say a sound of this share, beside what it does as a word. */
export const heft = (share: number): number => 0.5 + 250 * share;

/** A sound that is worth a sign of its own gets one built from the sign next to it. */
export function marked(draft: Draft, year: number, sound: Form, share: number, of: Sign, to: Form): Sign {
  const s = draft.sign(year, { t: 'modified', of: of.id, how: pickHow(draft.rng.fork('marked', sound)) }, of.name ? { name: of.name } : {});
  draft.read(s, year, { t: 'sound', form: sound }, heft(share), { t: 'near', to });
  return s;
}

export interface Stock {
  /** Things that could still be drawn. */
  spare?: readonly Offer[];
  /** Fetches a sign from the neighbours. */
  take?: (id: SignId) => Sign;
  /** No word signs help the reader, so people are less patient with signs that say two things. */
  bare?: boolean;
}

/** Finds a sign for each sound that is wanted. */
export class Rebus {
  private readonly draft: Draft;
  private readonly m: Maker;
  /** Signs by the sound they were given, and how many sounds each sign has. */
  readonly served = new Map<Form, Sign>();
  private readonly taken = new Map<Sign, number>();
  private readonly pool: readonly Offer[];
  private readonly spare: Offer[];
  private readonly take: (id: SignId) => Sign;
  /** How much these people mind if one sign says two things. */
  private readonly strict: number;

  constructor(draft: Draft, m: Maker, pool: readonly Offer[], { spare = [], take = (id) => draft.get(id), bare = false }: Stock = {}) {
    this.draft = draft;
    this.m = m;
    this.strict = draft.rng.fork('strict').range(0.15, 0.7) + (bare ? 0.3 : 0);
    this.pool = pool;
    this.spare = [...spare];
    this.take = take;
  }

  /** Tells the finder about a sound that has a sign already. */
  known(sound: Form, s: Sign): void {
    if (!this.served.has(sound)) this.served.set(sound, s);
    this.taken.set(s, (this.taken.get(s) ?? 0) + 1);
  }

  private give(s: Sign, w: Want, o: Offer): void {
    this.draft.read(s, this.m.year, { t: 'sound', form: w.sound }, heft(w.share), { t: 'rebus', concept: o.concept, word: o.word, part: o.part });
    this.known(w.sound, s);
  }

  private best(list: readonly Offer[], w: Want): Offer | undefined {
    let best: { o: Offer; cost: number } | undefined;
    for (const o of list) {
      if (o.sound.length !== w.sound.length) continue;
      const d = o.sound === w.sound ? 0 : misfit(o.sound, w.sound);
      if (d > w.slack) continue;
      const cost = o.price + 3.5 * d + (o.sign ? 0.5 * (this.taken.get(o.sign) ?? 0) : 0);
      if (cost < (best?.cost ?? 1.35)) best = { o, cost };
    }
    return best?.o;
  }

  /** A sound that comes too late to be worth a sign of its own shares one (`modest`). */
  find(w: Want, modest = false): void {
    if (this.served.has(w.sound)) return;
    if (modest) return this.near(w, false);
    const o = this.best(this.pool, w);
    const exact = o && o.sound === w.sound;
    // Somebody draws a new picture rather than bend the sound, if the sound is worth it.
    const fresh = exact || w.share < 0.004 ? undefined : this.best(this.spare, { ...w, slack: 0 });
    if (fresh) {
      const { pict } = concept(fresh.concept);
      const s = this.draft.sign(this.m.year, { t: 'picture', concept: fresh.concept });
      this.draft.read(s, this.m.year, { t: 'word', concept: fresh.concept }, Math.sqrt(frequency(fresh.concept)), { t: 'picture' });
      for (let i = this.spare.length - 1; i >= 0; i--) if (concept(this.spare[i]!.concept).pict === pict) this.spare.splice(i, 1);
      return this.give(s, w, fresh);
    }
    if (o) return this.give(o.sign ?? this.take(o.lent!), w, o);
    this.near(w, true);
  }

  /** Signs for the first `most` of these sounds; the rest, and those that found none, share with their neighbours. */
  all(list: readonly Want[], most: number): void {
    for (const w of list.slice(0, most)) this.find(w);
    for (const w of list) this.find(w, true);
  }

  /** No word has the sound: the sign for the next best is used for both, or gets a mark. */
  private near(w: Want, mark: boolean): void {
    let best: { sound: Form; d: number } | undefined;
    for (const sound of this.served.keys()) {
      const d = misfit(sound, w.sound);
      if (d < (best?.d ?? 0.3)) best = { sound, d };
    }
    if (!best) return;
    const s = this.served.get(best.sound)!;
    if (mark && w.share > 0.0025 && this.draft.rng.fork('near', w.sound).chance(this.strict + 0.15 * (this.taken.get(s)! - 1))) {
      this.known(w.sound, marked(this.draft, this.m.year, w.sound, w.share, s, best.sound));
    } else if (this.taken.get(s)! < 3) {
      this.draft.read(s, this.m.year, { t: 'sound', form: w.sound }, 0.7 * heft(w.share), { t: 'near', to: best.sound });
      this.known(w.sound, s);
    }
  }

  /** Words that sound like a sign that is there already are used for it as well, by those who like to show what they know. */
  echoes(most: number): void {
    const rng = this.draft.rng.fork('echoes');
    let n = 0;
    for (const o of this.pool.filter((x) => x.part === 'whole' && x.sign).sort((a, b) => a.price - b.price || a.sign!.id - b.sign!.id)) {
      if (n >= most) break;
      const s = o.sign!;
      if (this.taken.has(s) || !this.served.has(o.sound) || !rng.fork(o.concept).chance(0.4)) continue;
      this.draft.read(s, this.m.year, { t: 'sound', form: o.sound }, 1.2, { t: 'rebus', concept: o.concept, word: o.word, part: o.part });
      this.taken.set(s, 1);
      n++;
    }
  }

  /** Share of a table that words of the right shape could serve as they are, or nearly. */
  supply(table: ReadonlyMap<Form, number>, slack: number): number {
    let got = 0;
    for (const [sound, share] of table) if (this.pool.some((o) => o.sound.length === sound.length && misfit(o.sound, sound) <= slack)) got += share;
    return got;
  }
}

/** Closed syllables with their consonants on both sides, for which some lucky word is the very sign. */
function shutBeats(m: Maker): Map<Form, number> {
  const out = new Map<Form, number>();
  let sum = 0;
  for (const pos of ['n', 'v', 'adj'] as const)
    for (const id of m.speech.living(pos)) {
      const w = 3 + m.speech.freq(id);
      for (const b of beats(plainForm(m.speech.form(id)))) {
        sum += w;
        if (b.onset > 0 && b.coda > 0) {
          const k = String.fromCharCode(b.onset, b.vowel, b.coda);
          out.set(k, (out.get(k) ?? 0) + w);
        }
      }
    }
  for (const [k, w] of out) out.set(k, w / sum);
  return out;
}

/**
 * The step from a notebook of pictures to a script that can say everything: syllables in most traditions, bare consonants
 * in some whose language carries its meaning in them.
 */
export function firstSounds(draft: Draft, m: Maker, spare: readonly Wish[]): void {
  const needs = needsOf(m.speech);
  const rng = draft.rng.fork('rebus');
  const bones = rng.chance(needs.shut > 0.4 ? 0.3 : needs.shut > 0.25 ? 0.15 : 0.04);
  const finder = new Rebus(draft, m, offers(draft.alive(m.year), draft, m, bones), { spare: undrawn(draft, m, spare, bones) });
  const classes = rng.chance(0.5) ? 'before' : 'after';
  if (bones) {
    draft.script.habits = { ...smallHabits(draft, m), coda: 'signs', vowels: 'none', length: 'unmarked', classes };
    const consonants = new Map([...needs.single].filter(([f]) => !isVowel(f.charCodeAt(0))));
    for (const w of wants(consonants, 0.999, 40, 0.12)) finder.find(w);
    for (const w of wants(needs.pairs, 0.62, 52, 0)) if (finder.supply(new Map([[w.sound, 1]]), 0) > 0) finder.find(w);
  } else {
    let coda = codaHabit(draft, needs.shut);
    if (coda === 'signs' && finder.supply(needs.closed, 0.2) < 0.3) coda = rng.chance(0.6) ? 'borrowed-vowel' : 'left-out';
    draft.script.habits = { ...smallHabits(draft, m), coda, vowels: 'all', classes };
    finder.all(wants(needs.open, 0.985, 140, 0.12), rng.between(58, 76));
    if (coda === 'signs') for (const w of wants(needs.closed, 0.85, rng.between(24, 38), 0.2)) finder.find(w);
    for (const w of wants(shutBeats(m), 0.5, 60, 0)) if (finder.supply(new Map([[w.sound, 1]]), 0) > 0) finder.find(w);
  }
  finder.echoes(rng.between(6, 18));
  draft.setKind(m.year, 'logosyllabic');
}
