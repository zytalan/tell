/**
 * What is left when everything is forgotten. Three things of a dead culture can go on living in people who do not know what
 * they are: the row of signs as children sang it in a school, the numbers of a language that was given up, the phrase with
 * which letters began. Each is worked out from the history of the peoples from whom the last speaker descends, forward in
 * time: who said it last and knew what it was, in which language, by what way it came to the last mouth, and what sound laws
 * and forgetfulness made of it. Each can be missing, and then nobody says it.
 */
import { Rng } from '../kernel/index.ts';
import type { CommId, ConceptId, SettlementId } from '../history/types.ts';
import type { SignId } from '../script/types.ts';
import { translate } from '../text/english.ts';
import { Folk } from '../text/folk.ts';
import { Formulary, Usage } from '../text/formulary.ts';
import { Lore } from '../text/lore.ts';
import { plainNames } from '../text/names.ts';
import { Page } from '../text/page.ts';
import { Builds } from '../tongue/builds.ts';
import { adapt, bare, similarity, syllableCount } from '../tongue/phon/index.ts';
import { clip, settle } from '../tongue/shape.ts';
import { FREQ, at, idOf } from '../tongue/tables.ts';
import type { Form, LectId, LexemeId } from '../tongue/types.ts';
import type { World } from '../world.ts';
import type { Relic } from './types.ts';

/** What is said in one breath: a sign, a number, a word; or a word that has grown over several of them. */
export interface Beat {
  /** Places in `Legacy.whole` that this one stands for. */
  of: number[];
  now: Form;
  /** The word that children heard in it, and since when. */
  word?: { concept: ConceptId; lexeme: LexemeId; since: number };
}

/** A beat as it was when it was said for the last time by somebody who knew what it was. */
export interface First {
  sign?: SignId;
  /** For the row: it is said with the name of the sign and not with its sound. */
  named?: boolean;
  n?: number;
  /** What the word meant; for the name of a god or a person nothing. */
  concept?: ConceptId;
  lexeme?: LexemeId;
  name?: boolean;
  /** In the language of that time and of those who said it. */
  was: Form;
}

export type Passing =
  /** They learnt it at school, or heard it from those who did. */
  | { t: 'school'; year: number; comm: CommId; lect: LectId; town: SettlementId; tradition: number; by: 'own' | 'rulers' | 'neighbours'; from: CommId }
  /** They gave up their language, and kept this. */
  | { t: 'shift'; year: number; comm: CommId; lect: LectId; from: LectId; to: CommId }
  /** Another people came to live among them and to speak like them, and brought it. */
  | { t: 'joined'; year: number; comm: CommId; lect: LectId; from: LectId; who: CommId }
  /** A part of the people went its own way. */
  | { t: 'parted'; year: number; comm: CommId; lect: LectId; mother: CommId };

export interface Change {
  /** End of the century in which it happened. */
  year: number;
  what: 'end lost' | 'line lost' | 'beat lost' | 'lines swapped' | 'beats swapped' | 'became a word';
  /** Places in `Legacy.whole`. */
  of: number[];
  concept?: ConceptId;
}

/** What it is still good for: that is why it was not forgotten. */
export type Use = 'washing' | 'hiding' | 'choosing' | 'skipping' | 'herd' | 'stitches' | 'sacks' | 'locking' | 'leaving' | 'lamp';

export interface Legacy {
  which: Relic;
  use: Use;
  /** The last year in which somebody said it who knew what it was. */
  year: number;
  /** Who said it then, and in which language. */
  comm: CommId;
  lect: LectId;
  /** The school, or the town where the letters were written; -1 for numbers. */
  town: SettlementId | -1;
  tradition: number;
  /** Everything as it was then, with the places where a line began. */
  whole: First[];
  breaks: number[];
  /** What the phrase said, in English. */
  en?: string;
  /** What is left of it, as it is said today. */
  lines: Beat[][];
  way: Passing[];
  changes: Change[];
}

const CENTURY = 100;
/** So many beats are said in one breath. */
const BREATH = 6;
/** How often somebody listens whether it does not mean something after all. */
const LISTEN = 300;

/** Years from the first signs of a tradition to its first schools and its first private letters, by what it was for. */
const SCHOOLS = { accounts: 40, display: 90, ritual: 50, letters: 40 } as const;
const LETTERS = { accounts: 140, display: 170, ritual: 180, letters: 15 } as const;

const known = new WeakMap<object, Legacy[]>();

/** What the last speaker carries without knowing it, oldest first. The same for every speaker of a world. */
export function relicsOf(world: World): Legacy[] {
  let out = known.get(world.history);
  if (!out) known.set(world.history, (out = new Attic(world).all()));
  return out;
}

/** One stretch of the line in which children spoke as their parents did: the sound laws of one language run through it. */
interface Leg {
  from: number;
  to: number;
  lect: LectId;
}

/** A class of children somewhere, and how much of it is heard by the children of the line. */
interface Class {
  town: SettlementId;
  tradition: number;
  /** Who lives in the town, and whose language the school teaches. */
  people: CommId;
  tongue: CommId;
  heard: number;
}

class Attic {
  private readonly w: World;
  private readonly rng: Rng;
  private readonly end: number;
  private readonly now: number;
  private readonly legs: Leg[];
  private readonly builds: Builds;

  constructor(world: World) {
    this.w = world;
    this.rng = Rng.of(world.seed, 'relics');
    this.end = world.history.options.endYear;
    this.now = world.history.options.presentYear;
    const { archive, replay, annals } = world.tongues;
    this.builds = new Builds(archive, replay, annals);
    this.legs = this.stretches();
  }

  all(): Legacy[] {
    return [this.count(), this.door(), this.row()].flatMap((x) => (x ? [x] : [])).sort((a, b) => a.year - b.year);
  }

  // -- The line -----------------------------------------------------------------------------------------------------

  /** The people of the line in a year: the last one, or its mother before it was born. */
  private people(year: number): CommId {
    const { communities, last } = this.w.history;
    let c = last;
    while (communities[c]!.born > year && communities[c]!.parent >= 0) c = communities[c]!.parent;
    return c;
  }

  private lect(year: number): LectId {
    return this.w.tongues.lectOf(this.people(year), year);
  }

  private stretches(): Leg[] {
    const { replay } = this.w.tongues;
    const { communities, last } = this.w.history;
    const turns: number[] = [];
    for (let c = last, until = Infinity; c >= 0; until = communities[c]!.born, c = communities[c]!.parent)
      for (const s of communities[c]!.speech) if (s.from > communities[c]!.born && s.from < until) turns.push(s.from);
    const out: Leg[] = [];
    let from = 0;
    for (const y of [...turns.sort((a, b) => a - b), this.now + 1]) {
      const to = y - 1, next = y > this.now ? -1 : this.lect(y);
      // A dialect of what was spoken before goes on with it; only another language makes a break.
      if (next >= 0 && replay.ancestorAt(next, to) === replay.ancestorAt(this.lect(to), to)) continue;
      out.push({ from, to, lect: this.lect(Math.min(to, this.now)) });
      from = y;
    }
    return out;
  }

  /** A foreign form in the mouths of those who speak a lect in a year, as names are taken over. */
  private fit(form: Form, lect: LectId, year: number): Form {
    let out = adapt(form, this.builds.at(lect, year));
    if (syllableCount(out) > 5) out = clip(out, 5);
    out = settle(out, this.w.tongues.annals.stressAt(lect, year));
    return out === '' ? form : out;
  }

  /** What becomes of forms in the mouths of the line, from the end of one year to the end of another. */
  private carry(forms: readonly Form[], from: number, to: number): Form[] {
    const { tongues } = this.w;
    let out = [...forms];
    for (const leg of this.legs) {
      if (leg.to < from || leg.from > to) continue;
      const a = Math.max(from, leg.from), b = Math.min(to, leg.to);
      if (leg.from > from) out = out.map((f) => this.fit(f, leg.lect, leg.from));
      out = out.map((f) => (f === '' ? f : tongues.evolve(f, leg.lect, a, b)));
    }
    return out;
  }

  /** The turns of the way after a year: peoples that part, languages that are given up. */
  private turns(year: number): Passing[] {
    const { communities, last } = this.w.history;
    const out: Passing[] = [];
    for (let c = last, until = Infinity; c >= 0; until = communities[c]!.born, c = communities[c]!.parent) {
      const x = communities[c]!;
      if (x.born > year && x.parent >= 0) out.push({ t: 'parted', year: x.born, comm: c, lect: this.w.tongues.lectOf(c, x.born), mother: x.parent });
      for (const s of x.speech) if (s.t === 'shift' && s.from > Math.max(year, x.born) && s.from < until) out.push({ t: 'shift', year: s.from, comm: c, lect: this.w.tongues.lectOf(c, s.from), from: this.w.tongues.lectOf(c, s.from - 1), to: s.of ?? c });
    }
    return out.sort((a, b) => a.year - b.year);
  }

  // -- Schools ------------------------------------------------------------------------------------------------------

  /** How many children learn to write in a town, as `learning` in the texts has it, and in whose language. */
  private pupils(town: SettlementId, year: number, after: Record<keyof typeof SCHOOLS, number>): { tradition: number; tongue: CommId; n: number } | undefined {
    const { chronicle: ch, history: h } = this.w;
    const tradition = ch.writingAt(town, year);
    if (tradition < 0) return undefined;
    const t = h.traditions[tradition]!;
    if (year < t.year + after[t.purpose] * (t.parent >= 0 ? 0.35 : 1)) return undefined;
    const p = ch.stateOf(town, year);
    const seat = p >= 0 && ch.capitalOf(p, year) === town;
    const heads = ch.populationOf(town, year);
    const share = seat ? 1 : t.purpose === 'ritual' ? 0.7 : heads > 6000 ? 0.75 : heads > 2500 ? 0.3 : 0.06;
    const tongue = p >= 0 && (seat || ch.kindOf(p, year) === 'empire') ? ch.rulingPeopleOf(p, year) : ch.peopleOf(town, year);
    return { tradition, tongue, n: heads * share };
  }

  /** The schools whose pupils the children of the line play with: their own, and those of the people they live beside. */
  private classes(year: number): Class[] {
    const { chronicle: ch } = this.w;
    const own = this.people(year);
    const near = new Map<CommId, number>([[own, 1]]);
    for (const c of ch.contactsOf(own, year)) {
      const other = c.a === own ? c.b : c.a;
      near.set(other, Math.max(near.get(other) ?? 0, 0.3 * c.intensity));
    }
    const out: Class[] = [];
    for (const town of ch.townsAt(year)) {
      const share = near.get(ch.peopleOf(town, year));
      if (share === undefined) continue;
      const x = this.pupils(town, year, SCHOOLS);
      if (x) out.push({ town, tradition: x.tradition, people: ch.peopleOf(town, year), tongue: x.tongue, heard: share * x.n });
    }
    return out;
  }

  /** The last school whose row the children of the line took up: whoever has pupils beside him says it as they do. */
  private lastSchool(): (Class & { year: number }) | undefined {
    const first = Math.min(...this.w.history.traditions.map((t) => t.year), this.end);
    for (let year = Math.floor(this.end / 25) * 25; year >= first; year -= 25) {
      const all = this.classes(year);
      const heard = all.reduce((n, c) => n + c.heard, 0);
      const rng = this.rng.fork('school', year);
      // A few pupils in a village are laughed at. Two thousand in the towns of a people are what children are.
      if (heard > 0 && rng.fork('heard').float() < heard / (heard + 1200)) return { ...rng.fork('which').pickWeighted(all, (c) => c.heard)!, year };
    }
    return undefined;
  }

  // -- The row ------------------------------------------------------------------------------------------------------

  private row(): Legacy | undefined {
    const school = this.lastSchool();
    if (!school) return undefined;
    const { year, town, tradition } = school;
    const { scripts, tongues } = this.w;
    const taught = tongues.lectOf(school.tongue, year);
    const whole: First[] = [];
    const breaks: number[] = [];
    for (const line of scripts.row(tradition, taught, year)) {
      // Lines so short that two of them go into one breath are run together by whoever only sings along.
      if (breaks.length === 0 || whole.length - breaks.at(-1)! + line.length > BREATH) breaks.push(whole.length);
      for (const x of line) whole.push({ sign: x.sign, ...(scripts.sign(x.sign).name ? { named: true } : {}), was: this.sayable(x.says, taught, year) });
    }
    // Where only words are written, or a dozen sounds, there is nothing to sing.
    if (whole.length < 12) return undefined;
    const own = this.people(year);
    const lect = this.lect(year);
    const same = tongues.replay.ancestorAt(taught, year) === tongues.replay.ancestorAt(lect, year);
    const forms = whole.map((b) => (same ? b.was : this.fit(b.was, lect, year)));
    const { lines, changes } = this.handed('row', forms, breaks, year);
    const said = lines.reduce((n, l) => n + l.length, 0);
    if (said < 8) return undefined;
    const by = school.people === own ? (school.tongue === own ? 'own' : 'rulers') : 'neighbours';
    const way: Passing[] = [{ t: 'school', year, comm: own, lect, town, tradition, by, from: by === 'neighbours' ? school.people : school.tongue }, ...this.turns(year)];
    const use = this.rng.fork('row', 'use').pick(['washing', 'hiding', 'choosing', 'skipping'] as const);
    return { which: 'row', use, year, comm: school.tongue, lect: taught, town, tradition, whole, breaks, lines, way, changes };
  }

  /** A sound said for itself: a consonant takes the vowel along with which the language props up everything that cannot stand alone. */
  private sayable(form: Form, lect: LectId, year: number): Form {
    if (syllableCount(form) > 0) return settle(form, this.w.tongues.annals.stressAt(lect, year));
    return this.fit(form + String.fromCharCode(this.builds.at(lect, year).mend.vowel), lect, year);
  }

  // -- Numbers ------------------------------------------------------------------------------------------------------

  /** The numbers of a language that was given up, where the herds were counted in it and went on being counted in it. */
  private count(): Legacy | undefined {
    const { tongues, history: h } = this.w;
    type Source = { year: number; lect: LectId; comm: CommId; pull: number; step: Passing };
    const sources: Source[] = [];
    for (const s of this.turns(0)) if (s.t === 'shift') sources.push({ year: s.year, lect: s.from, comm: s.comm, pull: 0.95, step: s });
    for (const c of h.communities) {
      if (c.fate !== 'absorbed' || c.absorbedBy === undefined || c.absorbedBy !== this.people(c.died)) continue;
      const year = c.died, host = this.lect(year), lect = tongues.lectOf(c.id, year - 1);
      if (tongues.replay.ancestorAt(host, year) === tongues.replay.ancestorAt(lect, year)) continue;
      const herds = c.lifeways.filter((l) => l.from <= year).at(-1)?.way;
      sources.push({ year, lect, comm: c.id, pull: herds === 'herder' ? 0.6 : 0.3, step: { t: 'joined', year, comm: c.absorbedBy, lect: host, from: lect, who: c.id } });
    }
    // The latest that took root has driven out what was there before.
    sources.sort((a, b) => b.year - a.year || a.comm - b.comm);
    for (const s of sources) {
      const rng = this.rng.fork('count', s.year, s.comm);
      let alive = rng.fork('kept').chance(s.pull);
      for (let y = s.year + CENTURY; alive && y <= this.now; y += CENTURY) alive = !rng.fork('gone', y).chance(0.015);
      if (!alive) continue;
      const whole = this.numbers(s.lect, s.year - 1, h.communities[s.comm]!.customs.numeralBase === 20 ? 20 : 10);
      const forms = whole.map((b) => this.fit(b.was, this.lect(s.year), s.year));
      // Numbers so like one's own are not kept, they are only a way of saying one's own.
      const own = this.numbers(this.lect(s.year), s.year, whole.length);
      if (whole.length < 5 || forms.filter((f, i) => similarity(bare(f), bare(own[i]?.was ?? '')) > 0.72).length > 4) continue;
      const breaks = whole.map((_, i) => i).filter((i) => i % 5 === 0);
      const { lines, changes } = this.handed('count', forms, breaks, s.year);
      const herds = h.communities[this.people(s.year)]!.lifeways.filter((l) => l.from <= s.year).at(-1)?.way === 'herder';
      const use = rng.fork('use').pick(herds ? (['herd'] as const) : (['herd', 'herd', 'stitches', 'sacks'] as const));
      return { which: 'count', use, year: s.year, comm: s.comm, lect: s.lect, town: -1, tradition: -1, whole, breaks, lines, way: [s.step, ...this.turns(s.year)], changes };
    }
    return undefined;
  }

  private numbers(lect: LectId, year: number, upTo: number): First[] {
    const { annals } = this.w.tongues;
    const out: First[] = [];
    for (const [i, id] of TENS.entries()) {
      if (i >= upTo) break;
      const lexeme = annals.wordAt(lect, at(id), year);
      if (lexeme < 0) break;
      out.push({ n: i + 1, concept: id, lexeme, was: annals.formAt(lect, at(id), year) });
    }
    return out;
  }

  // -- The door -----------------------------------------------------------------------------------------------------

  /** The greeting of old letters, said for so long when somebody goes or a door is shut that nobody asks what it says. */
  private door(): Legacy | undefined {
    const { chronicle: ch, tongues, history: h, planet } = this.w;
    const first = Math.min(...h.traditions.map((t) => t.year), this.end);
    for (let year = Math.floor(this.end / 25) * 25; year >= first; year -= 25) {
      const own = this.people(year);
      const all = ch.townsAt(year).flatMap((town) => {
        const x = ch.peopleOf(town, year) === own ? this.pupils(town, year, LETTERS) : undefined;
        return x ? [{ town, ...x }] : [];
      });
      const n = all.reduce((s, x) => s + x.n, 0);
      const rng = this.rng.fork('door', year);
      if (n <= 0 || rng.fork('said').float() >= n / (n + 1500)) continue;
      const { town, tradition, tongue } = rng.fork('which').pickWeighted(all, (x) => x.n)!;
      let alive = true;
      for (let y = year + CENTURY; alive && y <= this.now; y += CENTURY) alive = !rng.fork('gone', y).chance(0.012);
      if (!alive) return undefined;

      const lore = new Lore(planet, h);
      const page = new Page();
      new Formulary(lore, new Folk(lore), new Usage(lore), tradition, tongue, ch.stateOf(town, year), year).greet(page, [lore.patron(town), ...lore.gods(tongue, year)].filter((g, i, gs) => gs.findIndex((q) => q.deity.id === g.deity.id) === i), 'equal');
      const taught = tongues.lectOf(tongue, year);
      const whole = tongues.realise(page.utterances, taught, year, { salt: 'door' }).flatMap((w): First[] =>
        w.form === '' ? [] : [{ was: w.form, ...(w.concept !== undefined ? { concept: w.concept } : {}), ...(w.lexeme >= 0 ? { lexeme: w.lexeme } : {}), ...(w.name ? { name: true } : {}) }],
      );
      const lect = this.lect(year);
      const same = tongues.replay.ancestorAt(taught, year) === tongues.replay.ancestorAt(lect, year);
      const { lines, changes } = this.handed('door', whole.map((b) => (same ? b.was : this.fit(b.was, lect, year))), [0], year);
      if (lines.length === 0 || lines[0]!.length < 2) return undefined;
      const way: Passing[] = [{ t: 'school', year, comm: own, lect, town, tradition, by: tongue === own ? 'own' : 'rulers', from: tongue }, ...this.turns(year)];
      const use = rng.fork('use').pick(['locking', 'leaving', 'lamp'] as const);
      const en = translate(page.utterances, plainNames(planet, h)).join(' ');
      return { which: 'door', use, en, year, comm: tongue, lect: taught, town, tradition, whole, breaks: [0], lines, way, changes };
    }
    return undefined;
  }

  // -- From mouth to mouth ------------------------------------------------------------------------------------------

  /** Century after century: what the sound laws make of it, what is forgotten, what is said in another order, and what somebody hears in it. */
  private handed(which: Relic, forms: readonly Form[], breaks: readonly number[], year: number): { lines: Beat[][]; changes: Change[] } {
    const rng = this.rng.fork('handed', which);
    let lines: Beat[][] = breaks.map((b, i) => forms.slice(b, breaks[i + 1] ?? forms.length).map((now, k) => ({ of: [b + k], now })));
    const changes: Change[] = [];
    const note = (at: number, what: Change['what'], beats: readonly Beat[], concept?: ConceptId): void => void changes.push({ year: at, what, of: beats.flatMap((b) => b.of), ...(concept ? { concept } : {}) });
    let done = year;
    const evolve = (to: number): void => {
      if (to <= done) return;
      const next = this.carry(lines.flatMap((l) => l.map((b) => b.now)), done, to);
      let k = 0;
      lines = lines.map((l) => l.map((b) => ({ ...b, now: next[k++]! })));
      done = to;
    };
    for (let y = year + CENTURY, turn = 1; y <= this.now; y += CENTURY, turn++) {
      const r = rng.fork('century', turn);
      const n = lines.length;
      if (which === 'row') {
        // What comes last is sung least.
        if (n > 1 && r.fork('end').chance(0.018 * n)) note(y, 'end lost', lines.pop()!);
        else if (n > 3 && r.fork('middle').chance(0.035)) note(y, 'line lost', lines.splice(r.fork('where').between(1, n - 2), 1)[0]!);
        else if (n > 3 && r.fork('swap').chance(0.05)) {
          const k = r.fork('where').between(0, n - 2);
          note(y, 'lines swapped', [...lines[k]!, ...lines[k + 1]!]);
          [lines[k], lines[k + 1]] = [lines[k + 1]!, lines[k]!];
        }
        const slip = r.fork('slip');
        const at_ = slip.fork('line').int(lines.length), l = lines[at_]!;
        if (l.length > 2 && slip.chance(0.05)) {
          const k = slip.fork('where').between(0, l.length - 2);
          note(y, 'beats swapped', [l[k]!, l[k + 1]!]);
          [l[k], l[k + 1]] = [l[k + 1]!, l[k]!];
        } else if (l.length > 3 && slip.fork('lost').chance(0.05)) note(y, 'beat lost', l.splice(slip.fork('where').int(l.length), 1));
      } else {
        // A number that nobody needs is not said; a phrase wears off at the end, a word at a time.
        const all = lines.reduce((s, l) => s + l.length, 0);
        const least = which === 'count' ? 5 : 3;
        if (all > least && r.fork('end').chance(which === 'count' ? (all > 10 ? 0.12 : 0.012 * (all - 4)) : 0.02 * (all - 2))) {
          note(y, 'end lost', [lines.at(-1)!.pop()!]);
          if (lines.at(-1)!.length === 0) lines.pop();
        }
      }
      if (which !== 'count' && turn % (LISTEN / CENTURY) === 0) {
        evolve(y);
        this.misheard(lines, y, r.fork('heard'), which, (beats, concept) => note(y, 'became a word', beats, concept));
      }
    }
    evolve(this.now);
    // A beat of which the sound laws have left nothing is a breath, and not said.
    return { lines: lines.map((l) => l.filter((b) => b.now !== '')).filter((l) => l.length > 0), changes };
  }

  /** The words that children know, as they sounded in a year. */
  private readonly vocabulary = new Map<number, { concept: ConceptId; lexeme: LexemeId; form: Form; plain: Form; freq: number }[]>();

  private words(year: number): { concept: ConceptId; lexeme: LexemeId; form: Form; plain: Form; freq: number }[] {
    let out = this.vocabulary.get(year);
    if (!out) {
      const { annals } = this.w.tongues;
      const lect = this.lect(year);
      out = NURSERY.flatMap((concept) => {
        const k = at(concept), lexeme = annals.wordAt(lect, k, year);
        const form = lexeme < 0 ? '' : annals.formAt(lect, k, year);
        return form.length < 3 ? [] : [{ concept: idOf(k), lexeme, form, plain: bare(form), freq: FREQ[k]! }];
      });
      this.vocabulary.set(year, out);
    }
    return out;
  }

  /** A stretch that has come to sound like a word becomes the word, and ages with it from then on. */
  private misheard(lines: Beat[][], year: number, rng: Rng, which: Relic, note: (beats: Beat[], concept: ConceptId) => void): void {
    const words = this.words(year);
    lines.forEach((line, i) => {
      for (let k = 0; k < line.length; k++) {
        let best: { n: number; word: (typeof words)[number]; like: number } | undefined;
        // In the phrase every word stands by itself; in the row children run two or three signs together.
        for (const n of which === 'row' ? [1, 2, 3] : [1]) {
          const beats = line.slice(k, k + n);
          if (beats.length < n || beats.some((b) => b.word)) break;
          const heard = bare(beats.map((b) => b.now).join(''));
          if (heard.length < 3) continue;
          for (const word of words) {
            if (Math.abs(word.plain.length - heard.length) > 1) continue;
            const like = similarity(heard, word.plain);
            if (like >= 0.9 && (!best || like > best.like)) best = { n, word, like };
          }
        }
        if (!best) continue;
        // The better it fits and the commoner the word, the sooner somebody laughs. What has words in it already is a rhyme
        // about something, and is said with more care.
        const there = lines.flat().filter((b) => b.word).length;
        if (!rng.fork(line[k]!.of[0]!).chance((0.15 + 4 * (best.like - 0.9) + best.word.freq / 400) / (1 + there))) continue;
        const beats = line.splice(k, best.n);
        line.splice(k, 0, { of: beats.flatMap((b) => b.of), now: best.word.form, word: { concept: best.word.concept, lexeme: best.word.lexeme, since: year } });
        note(beats, best.word.concept);
      }
      lines[i] = line;
    });
  }
}

const TENS: readonly ConceptId[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** What a child has a name for before it is ten. */
const NURSERY: readonly ConceptId[] = `lion wolf bear fox jackal deer boar hare monkey cat mouse bird eagle owl crow dove goose snake scorpion frog fish worm louse fly bee ant spider butterfly tail wing feather claw horn hide egg nest
  cow bull ox calf sheep ram lamb goat kid pig horse donkey camel dog hen wool whip tree branch leaf root thorn flower fruit seed grass reed bush fig apple nut grape grain onion garlic bean bread dough porridge meat milk cheese honey oil beer cake
  mother father son daughter brother sister grandmother grandfather uncle aunt baby boy girl old-man old-woman friend stranger smith potter shepherd thief beggar king queen hair face eye ear nose mouth tooth tongue beard neck hand finger belly back buttocks leg knee foot heart bone blood
  house door window roof hearth bed bowl pot jar cup jug basket sack knife needle hammer rope stick broom lamp oven table stone sand mud hill mountain river water sea well rain snow ice wind cloud thunder sun moon star night fire smoke ash road bridge boat field garden drum flute ghost dream name song`.trim().split(/\s+/);
