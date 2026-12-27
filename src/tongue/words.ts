/**
 * Where words come from: the first ones, and those that take the place of others.
 *
 * A word is seldom made of nothing. When a meaning needs a new one, a word of near meaning takes over, or one is put
 * together from what there is; only now and then somebody hits on a sound that sticks. What the tables of the dictionary
 * allow, and how usual it is, decides together with what this lect has words for.
 */
import { Rng, clamp, dexp, dlog, ramp } from '../kernel/index.ts';
import { CONCEPTS, DERIVATIONS } from './concepts/index.ts';
import { attach, pluralWord, several } from './grammar/index.ts';
import type { Living } from './living.ts';
import type { Desk, Mover } from './mover.ts';
import { coin, learn, syllableCount, type Phonotactics } from './phon/index.ts';
import { accentsOk, clip, join, settle, worn } from './shape.ts';
import { ARCHAIC, GRAMMAR, LOST, NONE, sense, type How } from './store.ts';
import { ADJ, AFFIX, FREQ, FUNC, IS_CORE, KEEP, MAKES, N, NUM, NUMERAL_ROOTS, POS, RELIC_ROADS, ROADS_IN, ROADS_OUT, SIZE, V, at, counts, isGrammar, type Make, type Road } from './tables.ts';
import type { Form, LexemeId, Origin, StressRule, Typology } from './types.ts';

/** Compounds and derivations are cut down when they are made if they have more syllables than this. */
const MONSTER = 4;

// ---------------------------------------------------------------------------------------------------------------
// Making
// ---------------------------------------------------------------------------------------------------------------

/** The order in which a language says two or three words that make one; the tables have the head last. */
export function inOrder<T>(items: readonly T[], concepts: readonly number[], typ: Typology): T[] {
  const [x, y] = items;
  if (items.length !== 2) return typ.gen === 'GN' ? [...items] : [...items].reverse();
  const [p, q] = [POS[concepts[0]!]!, POS[concepts[1]!]!];
  let asListed: boolean;
  if (p === NUM && q === NUM) {
    const [a, b] = [CONCEPTS[concepts[0]!]!.value ?? 0, CONCEPTS[concepts[1]!]!.value ?? 0];
    // Two ten is a multiple and goes like two houses, ten one is a sum.
    asListed = a < b ? typ.num === 'NumN' : typ.sums === 'big-first';
  } else if (q === V) asListed = typ.order === 'SOV' || typ.order === 'OVS';
  else if (p === ADJ) asListed = typ.adj === 'AN';
  else if (p === NUM) asListed = typ.num === 'NumN';
  else if (isGrammar(p)) asListed = typ.adp === 'pre';
  else asListed = typ.gen === 'GN';
  return asListed ? [x!, y!] : [y!, x!];
}

/** Several words said as one, with the accent of a language. */
export function fuse(stress: StressRule, forms: readonly Form[], most = MONSTER): Form {
  const whole = forms.reduce(join);
  return settle(syllableCount(whole) > most ? clip(whole, most) : whole, stress);
}

/** The form a word gets with a living affix. */
export function affixed(living: Living, stem: Form, pattern: string): Form {
  const a = living.grammar.affixes[pattern]!;
  const form = attach(living.still(), stem, a);
  const cut = syllableCount(form) > MONSTER ? clip(form, MONSTER) : form;
  return accentsOk(cut, living.stress) ? cut : settle(cut, living.stress);
}

/** What the words of a language are built like, learnt from a sample of them. */
export function buildOf(living: Living): Phonotactics {
  const sample: Form[] = [];
  const { ids, forms } = living;
  const step = Math.max(1, Math.floor(ids.length / 160));
  for (let i = 0; i < ids.length; i += step) sample.push(forms[i]!);
  return learn(sample, living.stress);
}

/** The same for a lect on its way: what was learnt is good for some time. */
export function habitsOf(m: Mover): Phonotactics {
  if (!m.habits) {
    m.learnt = m.living.year;
    m.habits = buildOf(m.living);
  }
  return m.habits;
}

/** Common words are short. How many syllables a new word for this meaning gets. */
function syllablesFor(rng: Rng, t: Phonotactics, concept: number): number {
  const tilt = dexp(0.34 * (1.8 - dlog(FREQ[concept]!)));
  let f = 1;
  const weights = t.lengths.slice(0, 5).map((w) => {
    f *= tilt;
    return w * f;
  });
  return 1 + Math.max(0, rng.weighted(weights));
}

export class Smith {
  private readonly desk: Desk;

  constructor(desk: Desk) {
    this.desk = desk;
  }

  /** Put a new word on record. It has no meaning yet: `mean` gives it one. */
  word(m: Mover, year: number, form: Form, concept: number, origin: Origin, pos = POS[concept]!): LexemeId {
    return this.desk.archive.words.add({ lect: m.info.id, year, form, pos, concept, origin });
  }

  /** From now on this meaning is said with this word. `oldNow` tells what becomes of the word it had. */
  mean(m: Mover, year: number, concept: number, lexeme: LexemeId, how: How, oldNow: number): void {
    const old = m.living.words[concept]!;
    this.desk.record(m, year, sense(old < 0 && how === 'replacement' ? 'new-word' : how, old < 0 ? NONE : oldNow), concept, lexeme, old);
  }

  /** Whether all parts are there to make a word in this way. */
  private can(living: Living, make: Make, avoid: LexemeId): boolean {
    const { parts } = make;
    if (make.pattern !== '') {
      const w = living.words[parts[0]!]!;
      return w >= 0 && w !== avoid && living.grammar.affixes[make.pattern] !== undefined;
    }
    for (const p of parts) if (living.words[p]! < 0) return false;
    return !(parts.length === 2 && living.words[parts[0]!] === living.words[parts[1]!] && parts[0] !== parts[1]);
  }

  private make(m: Mover, year: number, concept: number, make: Make): LexemeId {
    const L = m.living;
    const parts = make.parts.map((p) => L.words[p]!);
    if (make.pattern !== '') {
      const affix = L.grammar.affixes[make.pattern]!;
      return this.word(m, year, affixed(L, L.sound(parts[0]!), make.pattern), concept, { t: 'derived', base: parts[0]!, by: affix.morph, pattern: make.pattern });
    }
    const ordered = inOrder(parts, make.parts, L.grammar.typ);
    return this.word(m, year, fuse(L.stress, ordered.map((p) => L.sound(p))), concept, { t: 'compound', parts: ordered });
  }

  /** People do not put words together that are a mouthful already. */
  private handiness(living: Living, make: Make): number {
    let n = make.pattern === '' ? 0 : 2;
    for (const p of make.parts) n += living.soundOf(p).length;
    return ramp(n, 15, 8);
  }

  /** Something nobody can explain: a sound that seemed to fit. */
  invent(m: Mover, year: number, concept: number, rng: Rng): LexemeId {
    const t = habitsOf(m);
    const taken = { has: (f: Form): boolean => m.living.forms.includes(f) };
    return this.word(m, year, coin(rng, t, { syllables: syllablesFor(rng, t, concept), taken }), concept, { t: 'sound' });
  }

  // -------------------------------------------------------------------------------------------------------------
  // New words for old
  // -------------------------------------------------------------------------------------------------------------

  /**
   * A meaning gets a new word: it had none, or the old one is worn out. Returns false if nobody can think of one; then
   * everything stays as it was.
   */
  renew(m: Mover, year: number, concept: number, rng: Rng, options: { roads?: number; coin?: number } = {}): boolean {
    const L = m.living;
    const now = L.words[concept]!;
    const grammar = isGrammar(POS[concept]!);
    const older = L.fadedOf(concept);
    // What can be done stands side by side with how likely it is. This is asked for some words of every language in every
    // generation, so nothing is wrapped up for it.
    const ways: (Road | Make | 'back' | 'coin' | 'stay')[] = [];
    const weights: number[] = [];
    const roads = options.roads ?? 1;
    for (const r of ROADS_IN[concept]!) {
      const x = L.words[r.other]!;
      if (x < 0 || x === now || (older.length > 0 && older.includes(x))) continue;
      // A word that stands for much already is not stretched further, and long words make poor tools.
      const load = L.loadOf(r.other);
      let w = (roads * 2.6 * r.weight) / (load * load);
      if (grammar && L.soundOf(r.other).length > 7) w *= 0.4;
      ways.push(r);
      weights.push(w);
    }
    for (const make of MAKES[concept]!) {
      if (!this.can(L, make, now)) continue;
      ways.push(make);
      weights.push((make.pattern === '' ? 0.6 : 1.1) * make.weight * this.handiness(L, make));
    }
    if (now >= 0 && older.length > 0) {
      ways.push('back');
      weights.push(0.04);
    }
    if (!grammar) {
      ways.push('coin');
      weights.push(options.coin ?? 0.03);
    }
    // Where nothing offers itself the old word may well stay.
    if (now >= 0) {
      ways.push('stay');
      weights.push(0.25);
    }
    const way = ways[rng.weighted(weights)];
    if (way === undefined || way === 'stay') return false;

    if (typeof way === 'object' && 'other' in way) {
      const from = way.other;
      const x = L.words[from]!;
      const taken = PERSONS.includes(concept) ? this.person(m, year, concept, from) : this.stretch(m, year, x, from, concept);
      if (taken < 0) return false;
      const { t } = this.desk.archive.words.origin(taken);
      this.mean(m, year, concept, taken, taken !== x && (t === 'compound' || (t === 'derived' && POS[from] === POS[concept])) ? 'replacement' : 'shift', this.retire(m, year, concept, rng));
      // The meaning it comes from may keep it, or need another word before long; two persons cannot well share one.
      if (taken === x && (this.apart(m, from, concept) || rng.chance(0.3))) m.gaps.push({ concept: from, due: year + rng.between(20, 180) });
      return true;
    }
    const oldNow = this.retire(m, year, concept, rng);
    if (way === 'back') this.mean(m, year, concept, older[0]!, 'shift', oldNow);
    else if (way === 'coin') this.mean(m, year, concept, this.invent(m, year, concept, rng), 'replacement', oldNow);
    else this.mean(m, year, concept, this.make(m, year, concept, way), 'replacement', oldNow);
    return true;
  }

  /** The word `x` for `from` as it serves for `to`: the same word, or its twin in another word class. */
  private stretch(m: Mover, year: number, x: LexemeId, from: number, to: number): LexemeId {
    const p = this.desk.archive.words.pos[x]!;
    const q = POS[to]!;
    if (p === q || (isGrammar(p) && isGrammar(q))) return x;
    const form = m.living.sound(x);
    if (isGrammar(q)) return this.word(m, year, settle(worn(form), m.living.stress), to, { t: 'grammaticalised', of: x });
    return this.word(m, year, form, to, { t: 'derived', base: x, by: -1, pattern: '' });
  }

  /**
   * Whether two concepts are persons that people want to tell apart. "He" and "they" may be one word, and "you" of one and
   * of many, where nothing else is told apart by number either.
   */
  apart(m: Mover, a: number, b: number): boolean {
    const [i, j] = [PERSONS.indexOf(a), PERSONS.indexOf(b)];
    return i >= 0 && j >= 0 && i !== j && !(Math.abs(i - j) === 3 && Math.min(i, j) > 0 && m.living.grammar.typ.plural === 'none');
  }

  /**
   * A word for a person, from the word for something else. "We", "you" and "they" are mostly made of the word for one of them
   * and something that says there are several: the ending of many, or "people" or "all" beside it. Returns -1 if the result
   * would sound like the word for somebody else.
   */
  private person(m: Mover, year: number, concept: number, from: number): LexemeId {
    const L = m.living;
    const x = L.words[from]!;
    const who = PERSONS.indexOf(concept);
    const others = PERSONS.filter((p) => p !== concept && L.words[p]! >= 0).map((p) => L.sound(L.words[p]!));
    const single = PERSONS[who - 3];
    let base = -1;
    let sign = -1;
    if (single !== undefined && from === single) {
      const ending = several(L, x);
      if (ending) {
        const form = settle(worn(ending.form), L.stress);
        if (!others.includes(form)) return this.word(m, year, form, concept, { t: 'derived', base: x, by: ending.morph, pattern: 'plural' });
      } else if (who > 3 && L.grammar.typ.plural === 'none') return x;
      base = x;
      sign = at(pluralWord(L));
      if (sign === concept || L.words[sign] === x) sign = PEOPLE;
    } else if (single !== undefined && (from === ALL || (from === PEOPLE && who > 3))) {
      base = L.words[concept]! >= 0 ? L.words[concept]! : L.words[single]!;
      sign = from;
    }
    if (sign < 0) {
      const form = settle(worn(L.sound(x)), L.stress);
      // For a while one word may stand for two persons, but not by accident.
      return POS[from] !== POS[concept] && others.includes(form) ? -1 : this.stretch(m, year, x, from, concept);
    }
    if (base < 0 || L.words[sign]! < 0 || L.words[sign] === base) return -1;
    const { typ } = L.grammar;
    const parts = typ.gen === 'GN' || typ.num === 'NNum' ? [base, L.words[sign]!] : [L.words[sign]!, base];
    const form = settle(worn(fuse(L.stress, parts.map((p) => L.sound(p)), 3)), L.stress);
    return others.includes(form) ? -1 : this.word(m, year, form, concept, { t: 'compound', parts });
  }

  /**
   * What becomes of the word that a meaning gives up. It may push another word out of a neighbouring meaning, which is
   * recorded here; the answer says where it is afterwards.
   */
  retire(m: Mover, year: number, concept: number, rng: Rng): number {
    const L = m.living;
    const old = L.words[concept]!;
    if (old < 0) return NONE;
    // It has other meanings to live in.
    if (L.usesOf(old) > 1) {
      const elsewhere = ROADS_OUT[concept]!.find((r) => L.words[r.other] === old) ?? ROADS_IN[concept]!.find((r) => L.words[r.other] === old);
      return elsewhere ? elsewhere.other : LOST;
    }
    if (!isGrammar(POS[concept]!) && rng.chance(0.22)) {
      const road = rng.pickWeighted(
        ROADS_OUT[concept]!.filter((r) => L.words[r.other]! >= 0 && L.words[r.other] !== old && POS[r.other] === POS[concept] && !IS_CORE[r.other]),
        (r) => r.weight * (1 - KEEP[r.other]!),
      );
      if (road) {
        const pushed = L.words[road.other]!;
        const fate = L.usesOf(pushed) > 1 ? LOST : rng.chance(0.6) ? ARCHAIC : LOST;
        this.mean(m, year, road.other, old, 'shift', fate);
        return road.other;
      }
    }
    return rng.chance(0.62) ? ARCHAIC : LOST;
  }

  /**
   * Remedies for a word that has grown too short to be heard or sounds like another: it is said together with something
   * that makes it clear.
   */
  strengthen(m: Mover, year: number, concept: number, rng: Rng, why: 'short' | 'homophony'): boolean {
    const L = m.living;
    const old = L.words[concept]!;
    const form = L.sound(old);
    const pos = POS[concept]!;
    if (isGrammar(pos) || pos === NUM || !rng.chance(0.6)) return this.renew(m, year, concept, rng);
    const sort = CONCEPTS[concept]!.sort;
    const generic = sort ? GENERIC[sort] : undefined;
    const ways: { w: number; pattern?: string; other?: number }[] = [];
    for (const [pattern, w] of ENLARGE[pos] ?? []) if (L.grammar.affixes[pattern]) ways.push({ w, pattern });
    if (generic !== undefined && generic !== concept && L.words[generic]! >= 0 && L.words[generic] !== old) ways.push({ w: 0.5, other: generic });
    for (const r of ROADS_OUT[concept]!) if (POS[r.other] === pos && L.words[r.other]! >= 0 && L.words[r.other] !== old) ways.push({ w: 1.2 * r.weight, other: r.other });
    const way = rng.pickWeighted(ways, (x) => x.w);
    if (!way) return this.renew(m, year, concept, rng);
    let made: LexemeId;
    if (way.pattern) {
      const affix = L.grammar.affixes[way.pattern]!;
      made = this.word(m, year, affixed(L, form, way.pattern), concept, { t: 'derived', base: old, by: affix.morph, pattern: way.pattern });
    } else {
      const parts = inOrder([old, L.words[way.other!]!], [concept, way.other!], L.grammar.typ);
      made = this.word(m, year, fuse(L.stress, parts.map((p) => L.sound(p))), concept, { t: 'compound', parts });
    }
    this.mean(m, year, concept, made, 'replacement', why === 'short' ? LOST : ARCHAIC);
    return true;
  }

  /** A long word is cut down to what people really say. */
  shorten(m: Mover, year: number, concept: number): boolean {
    const L = m.living;
    const old = L.words[concept]!;
    const form = L.sound(old);
    const n = syllableCount(form);
    if (n < 4) return false;
    const short = settle(clip(form, n - 1 - (n > 5 ? 1 : 0)), L.stress);
    if (short.length < 4 || short === form) return false;
    const made = this.word(m, year, short, concept, { t: 'remade', of: old, why: 'clipping' });
    // The short form takes over all the meanings of the long one.
    for (let c = 0; c < SIZE; c++) if (L.words[c] === old) this.mean(m, year, c, made, 'replacement', LOST);
    return true;
  }

  /**
   * Nobody has a use for the word any more. Now and then it finds another meaning before it is forgotten: a near one, or
   * what the thing has become in the stories.
   */
  forget(m: Mover, year: number, concept: number, rng: Rng, forgetCode: number): void {
    const L = m.living;
    const old = L.words[concept]!;
    if (old < 0) return;
    const relics = RELIC_ROADS.get(concept) ?? [];
    if (L.usesOf(old) === 1 && rng.chance(relics.length > 0 ? 0.55 : 0.3)) {
      const open = (r: Road): boolean => L.words[r.other]! >= 0 && L.words[r.other] !== old && POS[r.other] === POS[concept];
      const road = rng.pickWeighted([...ROADS_OUT[concept]!.filter((r) => open(r) && !IS_CORE[r.other]), ...relics.filter(open)], (r) => r.weight);
      if (road) this.mean(m, year, road.other, old, 'shift', rng.chance(0.5) && L.usesOf(L.words[road.other]!) === 1 ? ARCHAIC : LOST);
    }
    this.desk.record(m, year, forgetCode, concept);
  }

  // -------------------------------------------------------------------------------------------------------------
  // The first words
  // -------------------------------------------------------------------------------------------------------------

  /**
   * The vocabulary of a founder: roots for what is basic and lasting, and the rest made from them, so that the word for an
   * orphan can be taken apart as far back as one can see.
   */
  found(m: Mover, year: number, t: Phonotactics, rng: Rng, known: (concept: number) => boolean): void {
    const L = m.living;
    const taken = new Set<Form>();
    const root = (concept: number): void => {
      const r = rng.fork('root', concept);
      const pos = POS[concept]!;
      const form = isGrammar(pos)
        ? coin(r, t, { kind: 'func', syllables: r.chance(FREQ[concept]! > 20 ? 0.75 : 0.4) ? 1 : 2, taken })
        : coin(r, t, { syllables: syllablesFor(r, t, concept), taken });
      taken.add(form);
      this.mean(m, year, concept, this.word(m, year, form, concept, { t: 'root' }), 'new-word', NONE);
    };

    this.foundAffixes(m, year, t, rng);
    const base = L.grammar.typ.base;
    const numerals = new Set(NUMERAL_ROOTS[base]);
    const visited = new Uint8Array(SIZE);
    const visit = (concept: number): boolean => {
      if (visited[concept] === 1) return L.words[concept]! >= 0;
      visited[concept] = 1;
      if (!known(concept) || !counts(concept, base)) return false;
      const r = rng.fork('way', concept);
      if (numerals.has(concept) || r.chance(rootness(concept))) {
        root(concept);
        return true;
      }
      const ways = [
        ...MAKES[concept]!.map((make) => ({ w: make.weight, make, road: -1 })),
        ...ROADS_IN[concept]!.filter((x) => POS[x.other] === POS[concept]).map((x) => ({ w: 1.2 * x.weight, make: null, road: x.other })),
      ];
      while (ways.length > 0) {
        const k = r.weighted(ways.map((x) => x.w));
        if (k < 0) break;
        const [way] = ways.splice(k, 1);
        if (way!.make) {
          if (!way!.make.parts.every(visit) || !this.can(L, way!.make, -1) || this.handiness(L, way!.make) < 0.3) continue;
          const made = this.make(m, year, concept, way!.make);
          taken.add(this.desk.archive.words.form[made]!);
          this.mean(m, year, concept, made, 'new-word', NONE);
          return true;
        }
        if (!visit(way!.road) || L.usesOf(L.words[way!.road]!) > 1) continue;
        this.mean(m, year, concept, L.words[way!.road]!, 'new-word', NONE);
        return true;
      }
      root(concept);
      return true;
    };
    for (let c = 0; c < SIZE; c++) visit(c);
  }

  /** Patterns of word formation that are older than anything we can see. */
  private foundAffixes(m: Mover, year: number, t: Phonotactics, rng: Rng): void {
    const before = rng.fork('side').chance(m.living.grammar.typ.adp === 'pre' ? 0.3 : 0.08);
    const taken = new Set<Form>();
    for (const d of DERIVATIONS) {
      const r = rng.fork('affix', d.id);
      if (!r.chance(0.92 * d.common) || m.living.grammar.affixes[d.id]) continue;
      const form = coin(r, t, { kind: 'affix', taken });
      taken.add(form);
      const source = d.sources.reduce((a, b) => (b[1] > a[1] ? b : a), d.sources[0] ?? ['thing', 0]);
      const morph = this.word(m, year, settle(form, { t: 'none' }), at(source[0]), { t: 'root' }, AFFIX);
      const side = before !== r.chance(0.08) ? ('prefix' as const) : ('suffix' as const);
      this.desk.record(m, year, GRAMMAR, this.desk.archive.addChange({ t: 'affix', pattern: d.id, affix: { morph, side, fused: year }, from: -1 }));
    }
  }
}

/** How likely a founder has an unanalysable word for a meaning: lasting and common ones nearly always. */
function rootness(concept: number): number {
  if (IS_CORE[concept]) return 0.98;
  if (POS[concept] === FUNC) return FREQ[concept]! >= 20 ? 0.95 : 0.7;
  if (POS[concept] === NUM) return 0.45;
  return clamp(0.12 + 1.15 * ((KEEP[concept]! - 0.35) / 0.5) + 0.07 * dlog(FREQ[concept]!), 0.12, 0.96);
}

/** I, you, he or she; and with the same step of three we, you, they. */
export const PERSONS: readonly number[] = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'].map((p) => at(`f:pro:${p}`));
const PEOPLE = at('people');
const ALL = at('f:quant:all');

/** Little endings that make a short word longer without saying much: *auris* became *auricula* and then *oreja*. */
const ENLARGE: Partial<Record<number, [pattern: string, weight: number][]>> = {
  [N]: [
    ['diminutive', 1],
    ['augmentative', 0.5],
    ['collective', 0.25],
    ['abstract', 0.1],
  ],
  [V]: [
    ['causative', 0.2],
    ['make', 0.3],
  ],
  [ADJ]: [
    ['like', 0.6],
    ['having', 0.4],
  ],
};

/** The word that says what sort of thing is meant: Chinese *laohu*, 'old tiger', *shitou*, 'stone head'. */
const GENERIC: Partial<Record<string, number>> = {
  man: at('man'),
  woman: at('woman'),
  person: at('person'),
  animal: at('beast'),
  plant: at('tree'),
  place: at('place'),
  body: at('body'),
  thing: at('thing'),
};
