/**
 * What passes from one language to another: words, sound laws, and what remains of a speech that was given up.
 *
 * The history says who met whom, how closely, and who looked up to whom. Rulers give words for ruling, markets give goods
 * and measures, villages give the names of their plants. A foreign word comes in the form it has just then and is fitted
 * into the sounds of its new home; from then on it goes through the same laws as every other word there, so that its shape
 * tells later when it came.
 */
import { Rng, clamp, dexp, dpow, ramp } from '../kernel/index.ts';
import type { CommId } from '../history/types.ts';
import { TECHS } from '../history/types.ts';
import type { Circumstances, Link } from './circumstances.ts';
import { TRAVELLING } from './concepts/index.ts';
import type { Desk, Mover } from './mover.ts';
import { LAWS, adapt, advance, judge, proposeLaw, syllableCount, type LawOptions, type PhonState } from './phon/index.ts';
import { clip, settle } from './shape.ts';
import { LOAN } from './store.ts';
import { ADJ, FIELD, FREQ, IS_CORE, KEEP, MAKES, N, NEED, NUM, POS, PRON, FUNC, SIZE, V, counts, indexOf, known } from './tables.ts';
import type { LexemeId, SoundLaw } from './types.ts';
import { fuse, habitsOf, inOrder, type Smith } from './words.ts';

export type MoverOf = (comm: CommId, year: number) => Mover | undefined;

// ---------------------------------------------------------------------------------------------------------------
// Which words travel
// ---------------------------------------------------------------------------------------------------------------

type Weights = Partial<Record<string, number>>;

/** What masters leave with those they rule. */
const FROM_MASTERS: Weights = {
  rule: 3, law: 3, war: 2.6, writing: 3, trades: 1.6, craft: 1.5, cloth: 1.6, vessels: 1.1, house: 1, stone: 1.2, food: 0.9, trade: 1.6, faith: 1.5,
  music: 1, travel: 0.6, people: 0.6, character: 0.5, quality: 0.3, time: 0.4, disaster: 0.2, giving: 0.2, speech: 0.3, mind: 0.2, making: 0.3,
};
/** What masters pick up in the kitchens and fields of their subjects. */
const FROM_SUBJECTS: Weights = {
  plants: 3, beasts: 2.2, food: 2.2, farming: 2.6, herding: 1.2, hunting: 1, land: 1.6, water: 1, kin: 0.7, house: 0.6, vessels: 0.7, music: 0.8,
  sickness: 0.6, cry: 0.6, character: 0.3, feeling: 0.2,
};
const FROM_TRADERS: Weights = {
  trade: 3, vessels: 2.2, cloth: 2.2, stone: 1.8, food: 1.6, travel: 1.7, craft: 1.1, plants: 0.6, beasts: 0.4, herding: 0.4, music: 0.4, trades: 0.8, writing: 0.8, colour: 0.4,
};
const FROM_PRIESTS: Weights = { faith: 6, music: 1.3, time: 1, writing: 1.2, law: 0.4, mind: 0.2, character: 0.3, sickness: 0.3, cry: 0.5 };
const FROM_NEIGHBOURS: Weights = {
  plants: 1.2, beasts: 1, food: 1.2, farming: 1.1, herding: 1, hunting: 0.8, vessels: 1.1, craft: 1.1, cloth: 1.1, house: 0.9, travel: 0.8, trade: 1.1,
  trades: 1, war: 1, rule: 0.9, law: 0.7, faith: 0.8, music: 0.9, writing: 0.6, stone: 0.9, land: 0.5, water: 0.4, people: 0.4, kin: 0.25, quality: 0.35,
  character: 0.45, feeling: 0.25, mind: 0.2, speech: 0.25, giving: 0.2, motion: 0.15, making: 0.25, posture: 0.05, adverb: 0.3, cry: 0.4, function: 0.05,
  body: 0.12, life: 0.15, sickness: 0.4, disaster: 0.4, time: 0.4, sky: 0.1, fire: 0.2, space: 0.1, colour: 0.4, number: 0.05,
};
const FROM_IN_LAWS: Weights = { kin: 0.9, house: 1.1, food: 1.4, cloth: 1.4, people: 0.5, music: 0.7, faith: 0.5, vessels: 0.7, character: 0.3, trade: 0.3, plants: 0.5 };
/** What stays in the ground when a speech is given up: the names of the country and what grows there. */
const FROM_THE_ABANDONED: Weights = {
  land: 3, water: 2.2, plants: 3.4, beasts: 2.4, food: 1.6, farming: 1.2, hunting: 1, herding: 0.7, house: 0.6, vessels: 0.7, kin: 0.4, craft: 0.4, music: 0.4,
  cry: 0.5, sickness: 0.3, character: 0.3, body: 0.08,
};
/** Under the heaviest contact nothing is safe. */
const FROM_EVERYWHERE: Weights = {
  number: 1, quality: 1, motion: 1, making: 1, giving: 1, mind: 1, speech: 1, feeling: 1, kin: 1, body: 0.7, time: 1, adverb: 1.2, function: 0.7, colour: 1,
  land: 0.8, water: 0.7, sky: 0.6, life: 0.8, posture: 0.6, space: 1, fire: 0.6,
};

/** How easily a word of its class and age is given up for a foreign one. Things travel best, small words hardly at all. */
function loose(concept: number): number {
  const pos = POS[concept]!;
  const kind = pos === N ? 1 : pos === V ? 0.4 : pos === ADJ ? 0.45 : pos === NUM ? 0.25 : pos === PRON ? 0.03 : pos === FUNC ? 0.12 : 0.5;
  return kind * dpow(1 - KEEP[concept]!, 1.3) * (IS_CORE[concept] ? 0.3 : 1) * dpow(FREQ[concept]!, 0.2);
}

/** Running sums over all concepts, to draw one by its weight. */
type Ladder = Float64Array;

function ladder(fields: Weights): Ladder {
  const out = new Float64Array(SIZE);
  let s = 0;
  for (let c = 0; c < SIZE; c++) out[c] = s += (fields[FIELD[c]!] ?? 0) * loose(c);
  return out;
}

function climb(l: Ladder, rng: Rng): number {
  const x = rng.float() * l[SIZE - 1]!;
  let lo = 0;
  let hi = SIZE - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (l[mid]! <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const MASTERS = ladder(FROM_MASTERS);
const SUBJECTS = ladder(FROM_SUBJECTS);
const TRADERS = ladder(FROM_TRADERS);
const PRIESTS = ladder(FROM_PRIESTS);
const NEIGHBOURS = ladder(FROM_NEIGHBOURS);
const IN_LAWS = ladder(FROM_IN_LAWS);
const ABANDONED = ladder(FROM_THE_ABANDONED);
const EVERYWHERE = ladder(FROM_EVERYWHERE);

/** Words that come in 25 years of full contact. */
const FLOW: Record<Link['kind'], number> = { neighbour: 1.15, trade: 2.4, rule: 4.5, colony: 2.2, faith: 2.5, marriage: 2.5 };

/** What a topic of trade or teaching is called, and what comes with it. */
const TOPIC_WORDS = new Map<string, readonly number[]>();
function wordsOfTopic(topic: string): readonly number[] {
  let list = TOPIC_WORDS.get(topic);
  if (!list) {
    list = [topic, ...(TRAVELLING[topic] ?? [])].map(indexOf).filter((c) => c >= 0);
    TOPIC_WORDS.set(topic, list);
  }
  return list;
}

/** For each concept its place among the words that come along with a technique, 0 for the first; 99 for all others. */
const TELLING = (() => {
  const out = new Uint8Array(SIZE).fill(99);
  for (const list of Object.values(TRAVELLING))
    list.forEach((id, k) => {
      const c = indexOf(id);
      if (c >= 0) out[c] = Math.min(out[c]!, k);
    });
  return out;
})();

// ---------------------------------------------------------------------------------------------------------------
// Contact
// ---------------------------------------------------------------------------------------------------------------

export class Contact {
  private readonly desk: Desk;
  private readonly smith: Smith;
  /** Year in which two lects parted. */
  private readonly parted: (a: number, b: number) => number;

  constructor(desk: Desk, smith: Smith, parted: (a: number, b: number) => number) {
    this.desk = desk;
    this.smith = smith;
    this.parted = parted;
  }

  /** The speeches a lect has most to do with, and how much, 0..1. */
  closest(m: Mover, year: number, moverOf: MoverOf, n: number): { mover: Mover; weight: number }[] {
    const sums = new Map<Mover, number>();
    for (const l of m.links) {
      const o = moverOf(l.other, year);
      if (o && o !== m) sums.set(o, (sums.get(o) ?? 0) + l.intensity * (l.kind === 'rule' ? 1.5 : l.kind === 'trade' ? 0.5 : 1));
    }
    return [...sums]
      .map(([mover, w]) => ({ mover, weight: clamp(w, 0, 1) }))
      .sort((a, b) => b.weight - a.weight || a.mover.info.id - b.mover.info.id)
      .slice(0, n);
  }

  /** Share of those who learnt the language as grown-ups. */
  learners(m: Mover, year: number, comm: CommId): number {
    let s = 0;
    for (const l of m.links) if (l.yoke === -1 && l.other !== comm) s += 0.5 * l.intensity;
    if (m.info.substrate) s += (0.35 + m.info.substrate.strength) * ramp(year - m.info.born, 220, 40);
    return clamp(s, 0, 0.8);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Sound laws
  // -------------------------------------------------------------------------------------------------------------

  /**
   * A law of the neighbours, one or two generations after it arose there. It crosses easily where people still understand
   * each other, and now and then between strangers who have long lived together.
   */
  lawFor(m: Mover, phon: PhonState, year: number, rng: Rng, moverOf: MoverOf): { law: number; from: number } | null {
    const heard: { law: number; from: number; w: number }[] = [];
    for (const l of m.links) {
      if (l.kind !== 'neighbour' && l.kind !== 'rule' && l.kind !== 'colony') continue;
      const o = moverOf(l.other, year);
      if (!o || o === m) continue;
      const apart = year - this.parted(m.info.id, o.info.id);
      const ease = ramp(apart, 950, 150) + (l.intensity > 0.45 ? 0.07 : 0);
      if (ease <= 0) continue;
      const w = l.intensity * ease * (1 + 0.6 * l.respect) * (l.kind === 'neighbour' ? 1 : 0.8);
      for (const r of o.recent) {
        const age = year - r.year;
        if (age < 15 || age > 160 || m.undergone.has(r.law)) continue;
        const seen = heard.find((h) => h.law === r.law);
        if (seen) seen.w += w;
        else heard.push({ law: r.law, from: o.info.id, w });
      }
    }
    if (heard.length === 0) return null;
    const total = heard.reduce((a, h) => a + h.w, 0);
    if (!rng.chance(1 - dexp(-SPREAD * total))) return null;
    for (let k = 0; k < 3 && heard.length > 0; k++) {
      const i = rng.weighted(heard.map((h) => h.w));
      if (i < 0) break;
      const [h] = heard.splice(i, 1);
      if (judge(phon, this.desk.archive.laws[h!.law]!).fit) return h!;
    }
    return null;
  }

  /** A law of its own. In the first generations after a change of language the old one decides what people cannot say. */
  ownLaw(m: Mover, phon: PhonState, year: number, rng: Rng, moverOf: MoverOf): SoundLaw | null {
    const near = this.closest(m, year, moverOf, 3).filter((c) => c.weight >= 0.25);
    const options: LawOptions = { year, neighbours: near.map((c) => c.mover.phon.inventory) };
    const old = m.substrate;
    if (!old) return proposeLaw(rng, phon, options);
    const before = old.phon;
    const strength = clamp(3.5 * (m.info.substrate?.strength ?? 0.1), 0.15, 0.8);
    // The accent of the old language is the last thing people lose.
    if (before.stress.t !== phon.stress.t && rng.chance(strength * 0.5)) {
      const schema = ACCENTS[before.stress.t];
      const law = schema ? proposeLaw(rng.fork('accent'), phon, { year, avoid: allBut(schema) }) : null;
      if (law) return law;
    }
    let best: SoundLaw | null = null;
    let score = -Infinity;
    for (let k = 0; k < 2; k++) {
      const law = proposeLaw(rng.fork('try', k), phon, { year, neighbours: [before.inventory, ...options.neighbours!] });
      if (!law) continue;
      const after = advance(phon, law, year).inventory;
      let s = k === 0 ? 0.5 : 0;
      for (const x of phon.inventory) if (!after.includes(x)) s += before.inventory.includes(x) ? -1 : 1.2;
      for (const x of after) if (!phon.inventory.includes(x)) s += before.inventory.includes(x) ? 0.8 : -0.8;
      if (s > score) [best, score] = [law, s];
      if (!rng.chance(strength)) break;
    }
    return best;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Words
  // -------------------------------------------------------------------------------------------------------------

  /** The words that everyday contact brings in the years of one step. */
  borrow(m: Mover, year: number, rng: Rng, moverOf: MoverOf): void {
    const base = m.living.grammar.typ.base;
    for (const l of m.links) {
      const n = rng.poisson(FLOW[l.kind] * l.intensity * clamp(1 + 1.1 * l.respect, 0.25, 2.1) * m.pace.loan * (l.yoke === -1 ? 0.35 : 1));
      if (n === 0) continue;
      const donor = moverOf(l.other, year);
      if (!donor || donor === m) continue;
      const shelf = l.yoke === 1 ? MASTERS : l.yoke === -1 ? SUBJECTS : l.kind === 'trade' ? TRADERS : l.kind === 'faith' ? PRIESTS : l.kind === 'marriage' ? IN_LAWS : NEIGHBOURS;
      const heavy = 0.35 * ramp(l.intensity, 0.45, 0.95);
      for (let k = 0; k < n; k++) {
        for (let tries = 0; tries < 3; tries++) {
          const topic = l.topics.length > 0 && rng.chance(0.4) ? wordsOfTopic(rng.pick(l.topics)) : [];
          const c = topic.length > 0 ? topic[Math.min(topic.length - 1, Math.floor(topic.length * rng.float() * rng.float()))]! : climb(rng.chance(heavy) ? EVERYWHERE : shelf, rng);
          if (!known(c, m.needs, m.country) || !counts(c, base)) continue;
          if (this.take(m, donor, year, c, rng)) break;
        }
      }
    }
  }

  /** Take over the donor's word for something. False if there is none or nothing would be gained. */
  take(m: Mover, donor: Mover, year: number, concept: number, rng: Rng): boolean {
    const { words } = this.desk.archive;
    const L = m.living;
    const D = donor.living;
    const x = D.words[concept]!;
    const now = L.words[concept]!;
    if (x < 0 || x === now) return false;
    if (now >= 0) {
      // We have it from them already, or they from us.
      if (words.kind[now] === LOAN && words.a[now] === x) return false;
      if (words.kind[x] === LOAN && words.a[x] === now) return false;
    }
    if (rng.chance(0.14) && this.calque(m, donor, year, concept, x, rng)) return true;
    const foreign = D.sound(x);
    let form = adapt(foreign, habitsOf(m));
    if (syllableCount(form) > 4) form = clip(form, 4);
    form = settle(form, L.stress);
    if (form.length < 2 || syllableCount(form) === 0) return false;
    if (now >= 0 && L.sound(now) === form) return false;
    if (L.forms.includes(form) && rng.chance(0.7)) return false;
    const lexeme = this.smith.word(m, year, form, concept, { t: 'loan', of: x, from: donor.info.id, form: foreign });
    this.smith.mean(m, year, concept, lexeme, 'loan', this.smith.retire(m, year, concept, rng));
    return true;
  }

  /** The foreign word is taken apart and built again from one's own: *skyscraper*, *gratte-ciel*, *Wolkenkratzer*. */
  private calque(m: Mover, donor: Mover, year: number, concept: number, x: LexemeId, rng: Rng): boolean {
    const { words } = this.desk.archive;
    const o = words.origin(x);
    if (o.t !== 'compound' || POS[concept] === FUNC) return false;
    const L = m.living;
    // What the parts mean there now, first of all what they mean in this word.
    const theirs = MAKES[concept]!.find((k) => k.pattern === '' && k.parts.length === o.parts.length && o.parts.every((p) => k.parts.some((c) => donor.living.words[c] === p)));
    const meanings = o.parts.map((p) => theirs?.parts.find((c) => donor.living.words[c] === p) ?? donor.living.meaningOf(p));
    if (meanings.some((c) => c < 0)) return false;
    const parts = meanings.map((c) => L.words[c]!);
    if (parts.some((p) => p < 0) || new Set(parts).size < parts.length) return false;
    // The parts stand in the order of the donor; put the head last before arranging them our way.
    const listed = donor.living.grammar.typ.gen === 'GN' ? parts.map((_, k) => k) : parts.map((_, k) => parts.length - 1 - k);
    const ordered = inOrder(listed.map((k) => parts[k]!), listed.map((k) => meanings[k]!), L.grammar.typ);
    const lexeme = this.smith.word(m, year, fuse(L.stress, ordered.map((p) => L.sound(p))), concept, { t: 'calque', of: x, from: donor.info.id, parts: ordered });
    this.smith.mean(m, year, concept, lexeme, 'replacement', this.smith.retire(m, year, concept, rng));
    return true;
  }

  /**
   * Things nobody here had a word for. What came from another people mostly brings its name along, the most telling words
   * first; the rest is named with what the language has.
   */
  arrivals(m: Mover, year: number, wanted: readonly number[], circumstances: Circumstances, rng: Rng, moverOf: MoverOf): void {
    const comm = m.info.comm;
    const order = wanted.slice().sort((a, b) => TELLING[a]! - TELLING[b]! || FREQ[b]! - FREQ[a]! || a - b);
    const near = this.closest(m, year, moverOf, 6);
    const teachers = new Set<number>();
    const later: number[] = [];
    for (const c of order) {
      const need = NEED[c]!;
      const tech = need >= 0 && need < TECHS.length;
      let donor: Mover | undefined;
      let p = 0.45;
      if (tech) {
        const teacher = circumstances.teacherOf(comm, need);
        donor = teacher >= 0 ? moverOf(teacher, year) : undefined;
        if (donor && donor.living.words[c]! < 0) donor = near.find((n) => n.mover.living.words[c]! >= 0)?.mover;
        if (teacher >= 0) teachers.add(need);
        p = teacher < 0 ? 0 : TELLING[c]! < 2 ? 0.86 : TELLING[c]! < 5 ? 0.7 : 0.48;
      } else donor = near.find((n) => n.mover.living.words[c]! >= 0)?.mover;
      if (donor && donor !== m && rng.chance(p) && this.take(m, donor, year, c, rng)) continue;
      if (!this.smith.renew(m, year, c, rng, { roads: 0.7, coin: 0.06 })) later.push(c);
    }
    // Now that its parts have names, the rest may have one too.
    for (const c of later) {
      if (this.smith.renew(m, year, c, rng, { coin: 0.3 })) continue;
      this.smith.mean(m, year, c, this.smith.invent(m, year, c, rng), 'new-word', -3);
    }
    // Words that were there before may be changed for those of the people who do it better.
    for (const need of teachers) {
      const donor = moverOf(circumstances.teacherOf(comm, need), year);
      if (!donor || donor === m) continue;
      for (const id of TRAVELLING[TECHS[need]!] ?? []) {
        const c = indexOf(id);
        if (c >= 0 && NEED[c] !== need && m.living.words[c]! >= 0 && rng.chance(0.22)) this.take(m, donor, year, c, rng);
      }
    }
  }

  /** The first children to grow up with a new language still have some words of the old one. */
  remember(m: Mover, old: Mover, year: number, rng: Rng): void {
    if (m.inherited) {
      if (year - m.info.born > 300) m.substrate = null;
      return;
    }
    m.inherited = true;
    const n = rng.poisson(12 + 130 * (m.info.substrate?.strength ?? 0.1));
    const base = m.living.grammar.typ.base;
    for (let k = 0; k < n; k++) {
      const c = climb(ABANDONED, rng);
      if (counts(c, base)) this.take(m, old, year, c, rng);
    }
  }
}

/** How strongly laws of close neighbours are taken over. */
const SPREAD = 3.2;

/** The change that brings about each kind of accent. */
const ACCENTS: Partial<Record<string, string>> = { initial: 'accent-initial', penult: 'accent-penult', final: 'accent-final', weight: 'accent-weight' };

const BUT = new Map<string, string[]>();
const allBut = (schema: string): string[] => {
  let ids = BUT.get(schema);
  if (!ids) BUT.set(schema, (ids = LAWS.map((l) => l.id).filter((id) => id !== schema)));
  return ids;
};
