/**
 * The run: all lects side by side through the years, from the founders to the last speaker.
 *
 * Time goes in steps of 25 years, the length of a generation. Every lect has one moment in each step at which everything
 * that happens to it in these years takes effect; the moments of different lects lie in different years, so that whoever
 * borrows a word hears it as it is said just then. Within one year all sound laws come before all new words.
 */
import { Rng, clamp, dexp, ramp, type Report } from '../kernel/index.ts';
import type { CommId, History } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { Circumstances, type Link } from './circumstances.ts';
import { Contact } from './contact.ts';
import { developGrammar, foundGrammar } from './grammar/index.ts';
import { DAWN, lectsOf, parting, type Spoken } from './lects.ts';
import { Living } from './living.ts';
import type { Desk, Mover } from './mover.ts';
import { advance, branch, foundPhonology, startState, withForms, type PhonState } from './phon/index.ts';
import { Archive, FORGET, GRAMMAR, SOUND, STRESS, type LectInfo } from './store.ts';
import { AFFIX, BY_NEED, CORE_INDEX, FREQ, HAZARD, IS_CORE, LOCAL, NEED, NEEDS, POS, SIZE, WHERE, counts, isGrammar, known, near } from './tables.ts';
import type { Form, GrammarChange, StressRule, Typology } from './types.ts';
import { PERSONS, Smith } from './words.ts';

/** Years in a step, and first year of all. */
const STEP = 25;

/** Sound laws in a thousand years, on average. */
const LAWS_PER_YEAR = 15 / 1000;
/** Words by which a law is judged: enough that every sound is among them, few enough to be quick. */
const SAMPLE = 300;
/** The words of the sample: the basic ones, then the commonest. */
const SAMPLE_ORDER = Int32Array.from(
  Array.from({ length: SIZE }, (_, i) => i).sort((a, b) => IS_CORE[b]! - IS_CORE[a]! || FREQ[b]! - FREQ[a]! || a - b),
);

/** Years after which a sound law has no influence any more on what comes next. */
const MEMORY = 3000;

/**
 * How much of the turnover of words that the dictionary tells of happens by itself. The rest comes from contact, from
 * words worn too short, from homophones and from meanings that lose their word to others.
 */
const TURNOVER = 0.36;

const HAZARD_SUM = HAZARD.reduce((a, b) => a + b, 0);
/** Running sums, to draw concepts by their hazard. */
const HAZARD_LADDER = (() => {
  const out = new Float64Array(SIZE);
  let s = 0;
  for (let i = 0; i < SIZE; i++) out[i] = s += HAZARD[i]!;
  return out;
})();

function drawByHazard(rng: Rng): number {
  const x = rng.float() * HAZARD_SUM;
  let lo = 0;
  let hi = SIZE - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (HAZARD_LADDER[mid]! <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** A hash table of forms for `mend`: the first word that sounds like this. Cleared before use; more words than half of it never live. */
const FIRSTS = new Int32Array(1 << 14);

/** The first of the words asked about so far that sounds like the one in place `s`; that one itself if there was none. */
function firstOf(forms: readonly Form[], s: number): number {
  const f = forms[s]!;
  let h = f.length;
  for (let i = 0; i < f.length; i++) h = Math.imul(h ^ f.charCodeAt(i), 0x01000193);
  for (let at = (h ^ (h >>> 13)) & (FIRSTS.length - 1); ; at = (at + 1) & (FIRSTS.length - 1)) {
    const first = FIRSTS[at]!;
    if (first < 0) return (FIRSTS[at] = s);
    if (forms[first] === f) return first;
  }
}

export interface Run {
  archive: Archive;
  spoken: Spoken[][];
}

export function drive(planet: Planet, history: History, presentYear: number, report: Report): Run {
  return new Drive(planet, history, presentYear, report).run();
}

class Drive implements Desk {
  readonly archive = new Archive();
  private readonly rng: Rng;
  private readonly history: History;
  private readonly circumstances: Circumstances;
  private readonly spoken: Spoken[][];
  private readonly smith: Smith;
  private readonly contact: Contact;
  private readonly movers: (Mover | undefined)[] = [];
  private readonly partings = new Map<number, number>();
  private readonly presentYear: number;
  private readonly report: Report;

  constructor(planet: Planet, history: History, presentYear: number, report: Report) {
    this.rng = Rng.of(planet.seed, 'tongues');
    this.history = history;
    this.presentYear = presentYear;
    this.report = report;
    this.circumstances = new Circumstances(planet, history);
    const { infos, spoken } = lectsOf(history, presentYear);
    this.archive.infos.push(...infos);
    this.spoken = spoken;
    this.smith = new Smith(this);
    this.contact = new Contact(this, this.smith, (a, b) => this.partedIn(a, b));
  }

  record(m: Mover, year: number, code: number, a: number, b = -1, c = -1): void {
    m.log.push(year, code, a, b, c);
    m.living.apply(year, code, a, b, c);
  }

  private partedIn(a: number, b: number): number {
    const key = a < b ? a * 4096 + b : b * 4096 + a;
    let y = this.partings.get(key);
    if (y === undefined) this.partings.set(key, (y = parting(this.archive.infos, a, b)));
    return y;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Time
  // -------------------------------------------------------------------------------------------------------------

  run(): Run {
    const { infos } = this.archive;
    const births = infos.slice().sort((a, b) => a.born - b.born || a.id - b.id);
    let next = 0;
    let alive: Mover[] = [];
    let dead: Mover[] = [];
    this.foundAll(births.filter((i) => i.parent < 0)).forEach((m) => alive.push(m));
    while (next < births.length && births[next]!.parent < 0) next++;
    for (let start = DAWN; start <= this.presentYear; start += STEP) {
      const moments: Mover[][] = Array.from({ length: STEP }, () => []);
      const schedule = (m: Mover, after: number): void => {
        const y = start + 1 + this.rng.fork('moment', m.info.id, start).int(STEP - 1);
        if (y > after && (m.info.died < 0 ? y <= this.presentYear : y <= m.info.died)) moments[y - start]!.push(m);
      };
      this.meet(alive, start);
      for (const m of alive) schedule(m, start);
      for (let k = 0; k < STEP; k++) {
        const year = start + k;
        const due = moments[k]!;
        for (const m of due) this.sounds(m, year);
        for (const m of due) this.words(m, year);
        for (; next < births.length && births[next]!.born === year; next++) {
          const m = this.beget(births[next]!, year);
          m.links = this.linksOf(m.info.comm);
          alive.push(m);
          schedule(m, year);
        }
      }
      const end = start + STEP;
      // A speech given up at the turn of a step still has to leave its traces in the one that takes its place.
      for (const m of dead) this.movers[m.info.id] = undefined;
      dead = alive.filter((m) => m.info.died >= 0 && m.info.died < end);
      dead.forEach((m) => this.lay(m));
      alive = alive.filter((m) => m.info.died < 0 || m.info.died >= end);
      if (start % 100 === 0)
        this.report({ stage: 'tongues', frac: (start - DAWN) / (this.presentYear - DAWN), note: `year ${start}`, payload: { year: start, spoken: alive.length } });
    }
    for (const m of alive) this.lay(m);
    this.report({ stage: 'tongues', frac: 1 });
    return { archive: this.archive, spoken: this.spoken };
  }

  private links = new Map<CommId, Link[]>();

  private meet(alive: readonly Mover[], year: number): void {
    this.links = this.circumstances.linksAt(year);
    for (const m of alive) m.links = this.linksOf(m.info.comm);
  }

  private linksOf(comm: CommId): readonly Link[] {
    return this.links.get(comm) ?? [];
  }

  /** Nobody speaks it any more: what is left is the record. */
  private lay(m: Mover): void {
    this.archive.logs[m.info.id] = Int32Array.from(m.log);
  }

  /** The lect that a people speaks in the step that is being run, if there is still somebody to speak it. */
  readonly moverOf = (comm: CommId, year: number): Mover | undefined => {
    const list = this.spoken[comm]!;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i]!.from > year) continue;
      const m = this.movers[list[i]!.lect];
      return m && (m.info.died < 0 || m.info.died >= year) ? m : undefined;
    }
    return undefined;
  };

  // -------------------------------------------------------------------------------------------------------------
  // Beginnings
  // -------------------------------------------------------------------------------------------------------------

  private foundAll(infos: readonly LectInfo[]): Mover[] {
    const used: string[] = [];
    return infos.map((info) => {
      const rng = this.rng.fork('founder', info.id);
      const phonology = foundPhonology(rng.fork('sounds'), { not: used });
      used.push(phonology.flavour);
      const base = String(this.history.communities[info.comm]!.customs.numeralBase) as Typology['base'];
      const dawn = { grammar: foundGrammar(rng.fork('grammar'), base), stress: phonology.stress };
      this.archive.dawns.set(info.id, dawn);
      const living = new Living(this.archive, info.id, DAWN, dawn);
      const m = this.mover(info, living, rng);
      m.country = this.circumstances.countryOf(info.comm, 0);
      this.smith.found(m, DAWN, phonology, rng.fork('words'), (c) => known(c, 0, m.country));
      m.phon = startState(rng.fork('habits'), this.sample(m), phonology.stress, DAWN);
      this.movers[info.id] = m;
      return m;
    });
  }

  private mover(info: LectInfo, living: Living, rng: Rng): Mover {
    const pace = rng.fork('pace');
    living.patience = 150;
    return {
      info,
      living,
      log: [],
      phon: null as unknown as PhonState,
      pace: {
        sound: clamp(dexp(pace.gauss(-0.04, 0.3)), 0.5, 1.8),
        word: clamp(dexp(pace.gauss(-0.02, 0.2)), 0.6, 1.6),
        loan: clamp(dexp(pace.gauss(-0.06, 0.35)), 0.4, 2),
      },
      undergone: new Set(),
      recent: [],
      heard: living.year,
      habits: null,
      learnt: 0,
      needs: 0,
      country: 0,
      missing: new Map(),
      gaps: [],
      links: [],
      lastGrammar: living.year,
      substrate: null,
      inherited: false,
    };
  }

  /** A people goes its own way, or takes over the speech of another; what it says is at first what its mother says. */
  private beget(info: LectInfo, year: number): Mover {
    const mother = this.movers[info.parent]!;
    const rng = this.rng.fork('daughter', info.id);
    const m = this.mover(info, mother.living.copy(info.id, year), rng);
    m.phon = branch(rng.fork('habits'), mother.phon);
    for (const law of mother.undergone) m.undergone.add(law);
    m.recent = mother.recent.slice();
    m.heard = mother.heard;
    m.needs = mother.needs;
    m.country = mother.country;
    for (const [k, y] of mother.missing) m.missing.set(k, y);
    m.gaps = mother.gaps.slice();
    m.lastGrammar = mother.lastGrammar;
    if (info.substrate) m.substrate = this.movers[info.substrate.lect] ?? null;
    this.movers[info.id] = m;
    return m;
  }

  // -------------------------------------------------------------------------------------------------------------
  // Sounds
  // -------------------------------------------------------------------------------------------------------------

  /** Words that show how a lect sounds, each of them once, and among them every sound it has. */
  private sample(m: Mover): Form[] {
    const L = m.living;
    const roots = this.archive.words.root;
    const out: Form[] = [];
    const seen = new Map<number, Form>();
    const heard = new Uint8Array(256);
    const take = (f: Form): void => {
      out.push(f);
      for (let i = 0; i < f.length; i++) heard[f.charCodeAt(i) & 0xff] = 1;
    };
    for (let k = 0; k < SIZE && out.length < SAMPLE; k++) {
      const w = L.words[SAMPLE_ORDER[k]!]!;
      if (w < 0) continue;
      const f = L.soundOf(SAMPLE_ORDER[k]!);
      if (seen.get(roots[w]!) === f) continue;
      seen.set(roots[w]!, f);
      take(f);
    }
    for (const f of L.forms) {
      for (let i = 0; i < f.length; i++)
        if (heard[f.charCodeAt(i) & 0xff] === 0) {
          take(f);
          break;
        }
    }
    return out;
  }

  private lawRate(m: Mover, year: number): number {
    const comm = m.info.comm;
    const calm = year < 0 ? 9999 : this.circumstances.calmOf(comm, year);
    const heads = year < 0 ? 0 : this.circumstances.headsOf(comm, year);
    return LAWS_PER_YEAR * m.pace.sound * (1 + 0.7 * ramp(calm, 350, 50)) * (1 - 0.25 * ramp(heads, 50_000, 500_000));
  }

  private sounds(m: Mover, year: number): void {
    const rng = this.rng.fork('law', m.info.id, year);
    if (!rng.chance(1 - dexp(-this.lawRate(m, year) * STEP))) return;
    // Between two looks at the whole vocabulary the sample goes through the laws by itself.
    let phon = m.phon;
    if (year - m.heard >= 200) {
      phon = withForms(phon, this.sample(m));
      m.heard = year;
    }
    if (phon.past.length > 0 && year - phon.past[phon.past.length - 1]!.year > MEMORY) phon = { ...phon, past: phon.past.filter((p) => year - p.year <= MEMORY) };
    const heard = this.contact.lawFor(m, phon, year, rng.fork('heard'), this.moverOf);
    if (heard) this.undergo(m, phon, year, heard.law, heard.from);
    else {
      const law = this.contact.ownLaw(m, phon, year, rng.fork('own'), this.moverOf);
      if (law) this.undergo(m, phon, year, this.archive.addLaw(law), -1);
      else m.phon = phon;
    }
  }

  private undergo(m: Mover, phon: PhonState, year: number, law: number, from: number): void {
    this.record(m, year, SOUND, law, from);
    m.phon = advance(phon, this.archive.laws[law]!, year);
    // What a language finds easy to say is learnt anew when its sounds are not the same any more, and now and then.
    if (m.habits && (year - m.learnt > 150 || String(phon.inventory) !== String(m.phon.inventory))) m.habits = null;
    m.undergone.add(law);
    m.recent = [{ law, year }, ...m.recent.filter((r) => year - r.year < 200)];
    const now: StressRule = m.phon.stress;
    if (now.t !== m.living.stress.t || now.fallback !== m.living.stress.fallback) this.record(m, year, STRESS, this.archive.addStress(now));
  }

  // -------------------------------------------------------------------------------------------------------------
  // Words
  // -------------------------------------------------------------------------------------------------------------

  private words(m: Mover, year: number): void {
    const { id, comm } = m.info;
    const rng = this.rng.fork('words', id, year);
    if (m.substrate) this.contact.remember(m, m.substrate, year, rng.fork('substrate'));
    this.surroundings(m, year, rng.fork('things'));
    if (m.gaps.length > 0) this.fillGaps(m, year, rng.fork('gaps'));

    const r = rng.fork('turnover');
    const n = r.poisson(HAZARD_SUM * STEP * TURNOVER * m.pace.word);
    for (let k = 0; k < n; k++) {
      const c = drawByHazard(r);
      if (m.living.words[c]! >= 0) this.smith.renew(m, year, c, r);
    }
    this.contact.borrow(m, year, rng.fork('loans'), this.moverOf);
    if ((Math.floor((year - DAWN) / STEP) + id) % 4 === 0) {
      this.mend(m, year, rng.fork('mend'));
      this.grammar(m, year, rng.fork('grammar'), comm);
    }
  }

  private fillGaps(m: Mover, year: number, rng: Rng): void {
    const due = m.gaps.filter((g) => g.due <= year);
    if (due.length === 0) return;
    m.gaps = m.gaps.filter((g) => g.due > year);
    for (const g of due) {
      const w = m.living.words[g.concept]!;
      if (w >= 0 && m.living.usesOf(w) > 1) this.smith.renew(m, year, g.concept, rng);
    }
  }

  /** New techniques, institutions and countries bring new words, and those that are gone take theirs along. */
  private surroundings(m: Mover, year: number, rng: Rng): void {
    const { comm } = m.info;
    const needs = this.circumstances.needsOf(comm, year);
    const country = this.circumstances.countryOf(comm, year);
    const base = m.living.grammar.typ.base;
    const { words } = m.living;
    if ((needs & ~m.needs) !== 0 || (country & ~m.country) !== 0) {
      const fresh: number[] = [];
      for (let k = 0; k < NEEDS.length; k++) if ((needs & ~m.needs & (1 << k)) !== 0) fresh.push(...BY_NEED[k]!);
      if ((country & ~m.country) !== 0) for (const c of LOCAL) if (NEED[c]! < 0) fresh.push(c);
      const wanted = fresh.filter((c) => words[c]! < 0 && known(c, needs, country) && counts(c, base));
      if (wanted.length > 0) this.contact.arrivals(m, year, wanted, this.circumstances, rng, this.moverOf);
    }
    // What has been gone for some generations is forgotten.
    let patient = needs;
    for (let k = 0; k < NEEDS.length; k++) {
      const bit = 1 << k;
      if ((needs & bit) !== 0) {
        m.missing.delete(k);
        continue;
      }
      if ((m.needs & bit) === 0) continue;
      const since = m.missing.get(k) ?? year;
      if (since === year) m.missing.set(k, year);
      if (year - since < 150) {
        patient |= bit;
        continue;
      }
      m.missing.delete(k);
      for (const c of BY_NEED[k]!) this.smith.forget(m, year, c, rng, FORGET);
    }
    m.needs = patient;
    let lands = country;
    const gone = m.country & ~country;
    for (let b = 0; gone >> b !== 0; b++) {
      if ((gone & (1 << b)) === 0) continue;
      const k = NEEDS.length + b;
      const since = m.missing.get(k) ?? year;
      if (since === year) m.missing.set(k, year);
      if (year - since < 300) lands |= 1 << b;
      else {
        m.missing.delete(k);
        for (const c of LOCAL) if ((WHERE[c]! & (country | lands)) === 0 && (WHERE[c]! & (1 << b)) !== 0) this.smith.forget(m, year, c, rng, FORGET);
      }
    }
    m.country = lands;
  }

  /** Words that have become too short, too long or sound like another, looked for once a century. */
  private mend(m: Mover, year: number, rng: Rng): void {
    const L = m.living;
    const meanings = L.meanings();
    const roots = this.archive.words.root;
    const { ids, forms } = L;
    FIRSTS.fill(-1);
    const ill: { concept: number; what: 'short' | 'long' | 'homophony' }[] = [];
    for (let s = 0; s < ids.length; s++) {
      const c = meanings[s]!;
      if (c < 0) continue;
      const f = forms[s]!;
      const small = isGrammar(POS[c]!);
      if (f.length <= (small ? 1 : 2) && rng.chance(small ? 0.15 : 0.18)) ill.push({ concept: c, what: 'short' });
      else if (f.length >= 11 && rng.chance(f.length > 13 ? 0.4 : 0.15)) ill.push({ concept: c, what: 'long' });
      const twin = firstOf(forms, s);
      if (twin === s || roots[ids[twin]!] === roots[ids[s]!]) continue;
      const d = meanings[twin]!;
      if (rng.chance(near(c, d) ? 0.25 : POS[c] === POS[d] ? 0.08 : 0.03)) ill.push({ concept: FREQ[c]! < FREQ[d]! ? c : d, what: 'homophony' });
    }
    this.persons(m, year, rng.fork('persons'));
    for (const { concept, what } of ill) {
      if (L.words[concept]! < 0) continue;
      if (what === 'long') {
        if (!this.smith.shorten(m, year, concept)) this.smith.renew(m, year, concept, rng);
      } else this.smith.strengthen(m, year, concept, rng, what);
    }
  }

  /**
   * Persons that have come to sound the same, by a sound law or because one took over the word of the other. One word for
   * "you" of one and of many can stay for centuries; "I" and "we", or "you" and "he", are soon told apart again.
   */
  private persons(m: Mover, year: number, rng: Rng): void {
    const L = m.living;
    for (let j = 1; j < PERSONS.length; j++) {
      for (let i = 0; i < j; i++) {
        const [a, b] = [L.words[PERSONS[i]!]!, L.words[PERSONS[j]!]!];
        if (a < 0 || b < 0 || L.sound(a) !== L.sound(b) || !this.smith.apart(m, PERSONS[i]!, PERSONS[j]!)) continue;
        if (!rng.chance(i > 0 && j === i + 3 ? 0.12 : 0.5)) continue;
        this.smith.renew(m, year, PERSONS[j]!, rng);
        break;
      }
    }
  }

  // -------------------------------------------------------------------------------------------------------------
  // Grammar
  // -------------------------------------------------------------------------------------------------------------

  private grammar(m: Mover, year: number, rng: Rng, comm: CommId): void {
    const steps = developGrammar({
      rng,
      speech: m.living,
      years: year - m.lastGrammar,
      contacts: this.contact.closest(m, year, this.moverOf, 3).map(({ mover, weight }) => ({ grammar: mover.living.grammar, weight })),
      learners: this.contact.learners(m, year, comm),
    });
    m.lastGrammar = year;
    for (const { change, bound } of steps) this.record(m, year, GRAMMAR, this.archive.addChange(bound === undefined ? change : this.bind(m, year, change, bound)));
  }

  /** The bound form becomes a word of its own on record, with the word it comes from as its origin. */
  private bind(m: Mover, year: number, change: GrammarChange, bound: Form): GrammarChange {
    if (change.t !== 'fuse' && change.t !== 'affix') return change;
    const source = change.from;
    const concept = source >= 0 ? this.archive.words.concept[source]! : CORE_INDEX[0]!;
    const morph = this.smith.word(m, year, bound, concept, source >= 0 ? { t: 'grammaticalised', of: source } : { t: 'root' }, AFFIX);
    if (change.t === 'fuse') return { ...change, exponent: { ...change.exponent, morph } };
    return { ...change, affix: { ...change.affix, morph } };
  }
}
