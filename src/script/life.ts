/**
 * The life of one tradition of writing: how it began, when it learnt to write sounds, how its spelling was fixed and set
 * right again when nobody could spell any more, with what and which way round it was written.
 */
import type { Rng } from '../kernel/index.ts';
import type { ConceptId, WritingTradition } from '../history/types.ts';
import { conceptId, CONCEPTS } from '../tongue/concepts/index.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Form, LectId, Tongues } from '../tongue/types.ts';
import { borrowPictures, borrowSyllables, borrowWords, Loan, reformAll, type Lender } from './borrow.ts';
import { inForce, isAlive, kindIn, readingsIn, type Draft, type Maker } from './draft.ts';
import { borrowLetters, fill, isLetters, lettersFromPictures, lettersFromSyllables, lettersInOrder, thinkUp, type Letter } from './letters.ts';
import { onClay, toolFor, withInk, type Media } from './medium.ts';
import { drawGoods, firstGoods, goodsIn, newGoods, wares, type Store } from './goods.ts';
import { classSigns, drawPictures, wishes, type Purpose, type Wish } from './pictures.ts';
import { digits, lettersAsFigures, newBundles, takenOver, tallies, totalSign } from './numerals.ts';
import { firstSounds, offers, Rebus, wants } from './rebus.ts';
import { teach } from './row.ts';
import { isVowel, needsOf } from './sounds.ts';
import { styleFor, type Style } from './style.ts';
import type { Script, ScriptKind, Sign, SpellingStandard, Tool } from './types.ts';
import type { Users } from './users.ts';
import { heard, shifted, type Value, type Values } from './values.ts';

/** What the makers of one script have to go by. */
export interface Setting {
  tradition: WritingTradition;
  /** Last year in which anybody writes with it. */
  end: number;
  /** First year in which it writes sounds. */
  sounds: number;
  media: Media;
  base: number;
  goods: ReadonlySet<ConceptId>;
  /** What bread is made of there. */
  staple: ConceptId;
  users: Users;
  /** Years in which a ruler had the writing set right, with the speech of his court. */
  decrees: { year: number; lect: LectId }[];
  parent?: Script;
  parentUsers?: Users;
}

const NAMES: readonly ConceptId[] = CONCEPTS.map((c) => c.id);

/** The manner in which people begin to write with a tool, before a script has habits of its own. */
export const firstStyle = (rng: Rng, tool: Tool): Style => styleFor(tool, rng.fork('style'));

export class Life {
  private readonly draft: Draft;
  private readonly s: Setting;
  private readonly tongues: Tongues;
  private readonly values: Values;
  private readonly rng: Rng;

  constructor(draft: Draft, setting: Setting, tongues: Tongues, values: Values) {
    this.draft = draft;
    this.s = setting;
    this.tongues = tongues;
    this.values = values;
    this.rng = draft.rng;
  }

  private maker(lect: LectId, year: number): Maker {
    return { comm: this.s.tradition.comm, lect, year, speech: this.tongues.speech(lect, year) };
  }

  private wishes(m: Maker): Wish[] {
    return wishes(m, this.s.tradition.purpose as Purpose, this.s.goods, NAMES, this.rng.fork('wishes'));
  }

  run(): Script {
    const { draft, s } = this;
    const { tradition: t } = s;
    const m = this.maker(draft.script.lect, t.year);
    if (s.parent) this.takeOver(m, s.parent);
    else this.begin(m);
    draft.settle(t.year);
    this.surfaces();
    if (kindIn(draft.script, t.year) !== 'proto') this.fix({ from: t.year, lect: m.lect, soundsOf: t.year }, true);
    this.grow();
    this.restock();
    this.schools();
    draft.script.standards.sort((a, b) => a.from - b.from || a.lect - b.lect);
    return draft.close(s.end);
  }

  // -- Beginnings -----------------------------------------------------------------------------------------------------

  /** The first pictures and figures. */
  private begin(m: Maker): void {
    const { draft, s } = this;
    const accounts = s.tradition.purpose === 'accounts';
    draft.script.numerals = tallies(draft, s.base, m.year, m.speech.grammar.typ.sums);
    if (accounts) totalSign(draft, m.year);
    drawPictures(draft, this.wishes(m), draft.script.signs.length + this.rng.fork('size').between(accounts ? 95 : 85, accounts ? 185 : 150), m.year);
    draft.setKind(m.year, 'proto');
    // Whoever has figures counts something, also in a temple.
    firstGoods(this.store(m));
  }

  private lender(parent: Script, year: number): Lender {
    const keeper = inForce(parent.keepers, year) ?? { from: parent.born, lect: parent.lect, soundsOf: parent.born };
    const main = this.s.parentUsers!.main(year);
    const lect = main >= 0 && this.values.standardFor(parent, main, year) ? main : keeper.lect;
    const std = this.values.standardFor(parent, lect, year) ?? keeper;
    const speech = this.tongues.speech(lect, year);
    const spelled = kindIn(parent, year) !== 'proto';
    const names = new Map<number, Form>();
    for (const x of parent.signs) if (x.name && isAlive(x, year)) names.set(x.id, this.values.sameSpeech(lect, parent.lect, x.born) ? this.tongues.evolve(x.name, lect, x.born, year) : x.name);
    return { script: parent, lect, speech, values: spelled ? shifted(this.values.standard(parent, std), parent, year, speech, std.soundsOf) : [], names };
  }

  /** What these people make of their neighbours' writing. */
  private takeOver(m: Maker, parent: Script): void {
    const { draft, s, rng } = this;
    const { tradition: t } = s;
    const purpose = t.purpose as Purpose;
    const loan = new Loan(draft, m, this.lender(parent, m.year));
    const kind = kindIn(parent, m.year);
    const { shut } = loan.needs;
    const list = this.wishes(m);
    const pick = rng.fork('kind');
    const leaf = s.media.main === 'leaf' ? 0.75 : s.media.second === 'leaf' ? 0.45 : s.media.main === 'wood' || s.media.main === 'papyrus' ? 0.12 : 0.04;

    if (t.how === 'stimulated') thinkUp(loan, leaf > 0.4);
    else if (t.how === 'reformed') reformAll(loan);
    else
      switch (kind) {
        case 'proto':
          borrowPictures(loan, list);
          break;
        case 'logosyllabic': {
          const bones = parent.habits.vowels === 'none';
          const [words, syllables, letters] = { accounts: [1, 1, 0.25], display: [0.8, 0.7, 0.6], ritual: [1, 0.5, 0.2], letters: [0.5, 0.9, 0.7] }[purpose] as [number, number, number];
          const way = pick.weighted([words, bones ? 0 : syllables * (shut < 0.25 ? 1.5 : 1), letters * (bones ? 3 : 1) * (shut > 0.4 ? 1.5 : 1)]);
          if (way === 0) borrowWords(loan, list);
          else if (way === 1) borrowSyllables(loan, purpose, list);
          else lettersFromPictures(loan, list);
          break;
        }
        case 'syllabary':
          if (pick.chance(shut > 0.4 ? 0.4 : 0.12)) lettersFromSyllables(loan);
          else borrowSyllables(loan, purpose, list);
          break;
        case 'abugida':
          borrowLetters(loan, pick.chance(0.85));
          break;
        default:
          borrowLetters(loan, pick.chance(leaf));
      }
    // Whoever counts with letters counts them in the order in which he learnt them.
    loan.order();
    const theirs = this.figures(loan, parent);
    this.goods(loan, parent, theirs);
    loan.order();
  }

  /**
   * With the figures come the pictures of what is counted, also those that are of no use to anybody but a storekeeper. Who
   * has figures of his own invention draws such pictures too, having seen that others do, but out of his own head.
   */
  private goods(loan: Loan, parent: Script, theirs: boolean): void {
    const { draft, s } = this;
    const { year } = loan.m;
    const lender = theirs ? parent : undefined;
    const total = lender?.signs.find((x) => isAlive(x, year) && x.readings.some((r) => r.reading.t === 'mark' && r.reading.what === 'total'));
    if (total || draft.rng.fork('total').chance(0.4)) totalSign(draft, year, total);
    const store = { ...this.store(loan.m, lender), taken: loan.taken };
    // Those who only set their script right go on with the pictures that they have.
    if (lender && s.tradition.how === 'reformed' && goodsIn(lender, year).size > 0) drawGoods(store, [...goodsIn(lender, year).keys()].map((id) => ({ id, w: 1 })), Infinity);
    else firstGoods(store);
  }

  private store(m: Maker, lender?: Script): Store {
    return { draft: this.draft, m, purpose: this.s.tradition.purpose as Purpose, trade: this.s.goods, staple: this.s.staple, ...(lender ? { lender } : {}) };
  }

  /** Every few generations somebody has to enter a ware for which there is no picture yet. */
  private restock(): void {
    const { draft, s } = this;
    // The pictures of the first clerks were gone over when they began to write sounds.
    const born = kindIn(draft.script, s.tradition.year) === 'proto' && s.sounds < s.end - 10 ? s.sounds : s.tradition.year;
    const step = 120;
    let known = wares(this.maker(draft.script.lect, born));
    for (let year = born + step; year < s.end - 40; year += step) {
      const lect = s.users.main(year);
      if (lect < 0) continue;
      const m = { comm: draft.script.comm, lect, year, speech: this.tongues.speech(lect, year) };
      newGoods(this.store(m), known);
      known = new Set([...known, ...wares(m)]);
      draft.settle(year);
    }
  }

  /** Returns whether the lenders' figures were taken over. */
  private figures(loan: Loan, parent: Script): boolean {
    const { draft, s } = this;
    const { m } = loan;
    const { sums } = m.speech.grammar.typ;
    const rng = draft.rng.fork('figures');
    if (s.tradition.how === 'stimulated' && rng.chance(0.6)) {
      draft.script.numerals = digits(draft, s.base, m.year, sums);
      return false;
    }
    if (isLetters(draft, m.year) && s.tradition.how !== 'reformed' && parent.numerals.units.every(({ sign }) => !loan.taken.has(sign)) && rng.chance(0.45)) {
      draft.script.numerals = lettersAsFigures(draft, lettersInOrder(draft, m.year), s.base, m.year, sums);
      return false;
    }
    // Letters that count for the lenders come along only with the letters.
    const heir = new Map<number, number>();
    for (const { sign } of parent.numerals.units) {
      const old = draft.get(sign);
      if (!isAlive(old, m.year)) continue;
      const lettered = readingsIn(old, m.year).some((r) => r.reading.t === 'sound');
      if (!lettered || loan.taken.has(sign)) {
        loan.silent(old, 'num');
        heir.set(sign, loan.taken.get(sign)!.id);
      }
    }
    draft.script.numerals = takenOver(parent.numerals, heir);
    if (parent.numerals.base !== s.base && parent.numerals.kind === 'additive' && rng.chance(0.5)) draft.script.numerals = newBundles(draft, draft.script.numerals, s.base, m.year);
    return true;
  }

  // -- What it is written on, with what, which way ----------------------------------------------------------------------

  private surfaces(): void {
    const { draft, s, rng } = this;
    const { script } = draft;
    const { tradition: t, media, parent, end } = s;
    const pick = rng.fork('tools');
    const model = parent && inForce(parent.tool, t.year)?.tool;
    const usual = (medium: Media['main'], r: Rng): Tool => {
      const old = model && [model, parent!.second && parent!.second.from <= t.year ? parent!.second.tool : model].find((x) => (medium === 'clay' ? onClay(x) : medium === 'leaf' ? x === 'leaf-stylus' : medium === 'wood' ? x === 'knife-wood' || withInk(x) : withInk(x)));
      return old && r.chance(0.85) ? old : toolFor(medium, r);
    };
    const first = usual(media.main, pick.fork('main'));
    // Whoever writes for show writes on stone, until the clerks take it up.
    const stone = t.purpose === 'display' && t.how !== 'reformed';
    script.tool = stone ? [{ from: t.year, tool: 'chisel' }, { from: t.year + pick.between(120, 220), tool: first }] : [{ from: t.year, tool: first }];
    if (first === 'point-clay' && pick.chance(0.75)) script.tool.push({ from: script.tool[script.tool.length - 1]!.from + pick.between(150, 350), tool: 'reed-clay' });
    const other = usual(media.second, pick.fork('second'));
    if (media.turn < end - 60 && !script.tool.some((x) => x.tool === other)) {
      script.second = { from: media.turn, tool: other };
      // After some centuries most of what is written is written so.
      script.tool.push({ from: Math.max(media.turn + 480, script.tool[script.tool.length - 1]!.from + 25), tool: other });
    }
    script.tool = script.tool.filter((x) => x.from < end);

    const way = rng.fork('direction');
    const { tool } = script.tool[0]!;
    const old = parent && inForce(parent.direction, t.year)?.dir;
    // A clerk copies the sheet, a trader the few letters that he needs, and he puts them down as it suits him.
    const few = isLetters(draft, t.year);
    if (old && way.chance(t.how === 'reformed' ? 0.9 : few ? 0.5 : 0.75)) script.direction = [{ from: t.year, dir: old }];
    else if (old === 'ltr' || old === 'rtl') script.direction = [{ from: t.year, dir: old === 'ltr' ? 'rtl' : 'ltr' }];
    else if (few && way.chance(0.7)) script.direction = [{ from: t.year, dir: way.chance(0.3) ? 'boustrophedon' : way.chance(0.7) ? 'rtl' : 'ltr' }];
    else if (tool === 'chisel') script.direction = [{ from: t.year, dir: 'boustrophedon' }];
    else if (tool === 'leaf-stylus' || tool === 'knife-wood') script.direction = [{ from: t.year, dir: way.chance(0.8) ? 'ltr' : 'ttb-ltr' }];
    else if (tool === 'brush') script.direction = [{ from: t.year, dir: way.chance(0.7) ? 'ttb-rtl' : 'rtl' }];
    else if (tool === 'pen') script.direction = [{ from: t.year, dir: way.chance(0.65) ? 'rtl' : 'ltr' }];
    else script.direction = [{ from: t.year, dir: parent ? (way.chance(0.7) ? 'ltr' : 'rtl') : 'ttb-rtl' }];
    // Ploughing back and forth ends when there is much to read; a tablet turned in the hand turns columns into lines.
    if (script.direction[0]!.dir === 'boustrophedon') script.direction.push({ from: t.year + way.between(200, 450), dir: way.chance(0.55) ? 'ltr' : 'rtl' });
    const style = parent ? undefined : firstStyle(rng, script.tool[script.tool.length > 1 && !stone ? 1 : 0]!.tool);
    if (style && style.turn !== 0 && script.direction[0]!.dir === 'ttb-rtl') script.direction.push({ from: t.year + style.turnAfter, dir: 'ltr' });
    script.direction = script.direction.filter((x) => x.from < end);
    this.dividers();
  }

  private dividers(): void {
    const { draft, s } = this;
    const { script } = draft;
    const { tradition: t, parent, end } = s;
    const rng = draft.rng.fork('dividers');
    const kind = kindIn(script, t.year);
    const old = parent && inForce(parent.divider, t.year)?.mark;
    const odds = { proto: [1, 0, 0, 0], logosyllabic: [0.8, 0.08, 0.12, 0], syllabary: [0.45, 0.25, 0.25, 0.05], abjad: [0.3, 0.35, 0.2, 0.15], alphabet: [0.4, 0.3, 0.1, 0.2], abugida: [0.6, 0.1, 0.25, 0.05] }[kind];
    const marks = ['none', 'dot', 'stroke', 'space'] as const;
    const first = old && rng.chance(0.6) ? old : marks[rng.weighted(odds)]!;
    script.divider = [{ from: t.year, mark: first }];
    // Readers who do not read aloud like to see where a word ends.
    const later = t.year + rng.between(400, 1100);
    if (kind !== 'proto' && kind !== 'logosyllabic' && first === 'none' && later < end - 50 && rng.chance(0.55)) script.divider.push({ from: later, mark: rng.chance(0.55) ? 'space' : 'dot' });
    for (const { from, mark } of script.divider) {
      if (mark !== 'dot' && mark !== 'stroke') continue;
      const model = parent?.signs.find((x) => isAlive(x, t.year) && x.readings.some((r) => r.reading.t === 'mark' && r.reading.what === 'word'));
      const sign = draft.sign(from, model && old === mark ? { t: 'borrowed', of: model.id } : { t: 'tally' });
      draft.read(sign, from, { t: 'mark', what: 'word' }, 1, { t: 'set' });
    }
  }

  // -- Growing older ----------------------------------------------------------------------------------------------------

  /** From the first words written by their sound to the last school. */
  private grow(): void {
    const { s, rng } = this;
    const { users, end } = s;
    let start = s.tradition.year;
    if (kindIn(this.draft.script, start) === 'proto') {
      if (s.sounds >= end - 10) return;
      start = s.sounds;
      this.wakeUp(start);
    }
    const patience = (l: LectId): number => rng.fork('school', l).between(480, 1100);
    const events: { year: number; lect: LectId; why: 'arrive' | 'decree' | 'school' }[] = [];
    for (const lect of users.lects()) {
      const { from, to, years } = users.span(lect);
      if (years >= 60 && to > start) events.push({ year: Math.max(from, start), lect, why: 'arrive' });
    }
    for (const d of s.decrees) if (d.year > start) events.push({ ...d, why: 'decree' });
    events.sort((a, b) => a.year - b.year || a.lect - b.lect);
    while (events.length > 0) {
      const e = events.shift()!;
      const std = this.values.standardFor(this.draft.script, e.lect, e.year);
      const age = std ? e.year - std.soundsOf : Infinity;
      // Children of a people that can write spell as their mothers do, unless nobody understands that any more.
      if (age > (e.why === 'decree' ? 120 : e.why === 'arrive' ? 350 + rng.fork('heir', e.lect).between(0, 500) : patience(e.lect) - 1)) this.fix({ from: e.year, lect: e.lect, soundsOf: e.year }, false);
      const now = this.values.standardFor(this.draft.script, e.lect, e.year);
      const next = (now?.soundsOf ?? e.year) + patience(e.lect);
      if (e.why !== 'decree' && next > e.year && next < Math.min(end, users.span(e.lect).to) - 60) {
        const at = events.findIndex((x) => x.year > next);
        events.splice(at < 0 ? events.length : at, 0, { year: next, lect: e.lect, why: 'school' });
      }
    }
  }

  /** One generation of clerks learns from the other, until there are enough pupils for a teacher to think about how he teaches. */
  private schools(): void {
    const { draft, s, rng } = this;
    const { script } = draft;
    const start = kindIn(script, s.tradition.year) === 'proto' ? s.sounds : s.tradition.year;
    const from = start + rng.fork('teachers').between(35, 130);
    const kind = kindIn(script, from);
    if (!script.schools && from < s.end && (kind === 'syllabary' || kind === 'logosyllabic')) teach(draft, from, rng.fork('song'));
  }

  /** Somebody uses a picture for the sound of its word, and a hundred years of clerks after him. */
  private wakeUp(year: number): void {
    const { draft, s, rng } = this;
    const main = s.users.main(year);
    const own = this.tongues.lectOf(s.tradition.comm, year);
    const m = this.maker(main >= 0 && this.values.sameSpeech(main, draft.script.lect, draft.script.born) ? main : own, year);
    const list = this.wishes(m);
    firstSounds(draft, m, list);
    const accounts = s.tradition.purpose === 'accounts';
    drawPictures(draft, list, rng.fork('growth').between(accounts ? 210 : 180, accounts ? 370 : 310), year);
    classSigns(draft, year, rng.fork('classes').range(0.2, 0.75));
    draft.settle(year);
    this.fix({ from: year, lect: m.lect, soundsOf: year }, true);
  }

  /** A spelling is laid down for the speakers of a lect. If the script is mainly theirs, the signs are gone over as well. */
  private fix(std: SpellingStandard, first: boolean): void {
    const { draft, values, s } = this;
    const { script } = draft;
    const keeper = script.keepers[script.keepers.length - 1];
    if (!first && keeper) {
      const kin = values.sameSpeech(keeper.lect, std.lect, keeper.soundsOf);
      const speech = this.tongues.speech(std.lect, std.soundsOf);
      const use = s.users.use(std.lect, std.from);
      let list: Value[] | undefined;
      if (s.users.main(std.from) === std.lect) {
        if (kin) list = shifted(values.standard(script, keeper), script, std.from, speech, keeper.soundsOf);
        // A script changes hands slowly: those who only came last year still ask the old masters.
        else if (std.from > keeper.from + 100 && use > 1.5 * s.users.use(keeper.lect, std.from)) {
          const before = values.standardFor(script, std.lect, std.from);
          list = before ? shifted(values.standard(script, before), script, std.from, speech, before.soundsOf) : heard(values.now(script, keeper, keeper.lect, std.from), new Map(script.signs.flatMap((x) => (x.name ? [[x.id, x.name] as const] : []))), speech);
        }
      }
      if (list) {
        this.renew({ comm: script.comm, lect: std.lect, year: std.from, speech }, list, kin);
        script.keepers.push(std);
      }
    } else script.keepers.push(std);
    script.standards.push(std);
  }

  /** The sign list is gone through: what each sign says now, which are superfluous, what is missing. */
  private renew(m: Maker, values: readonly Value[], kin: boolean): void {
    const { draft } = this;
    const { script } = draft;
    const kind = kindIn(script, m.year);
    const rng = draft.rng.fork('renew', m.year);
    const by = new Map<number, Value[]>();
    for (const v of values) by.set(v.sign, [...(by.get(v.sign) ?? []), v]);
    const told = new Map<Form, number>();
    for (const x of draft.alive(m.year)) {
      const old = readingsIn(x, m.year).filter((r) => r.reading.t === 'sound');
      if (old.length === 0) continue;
      const now = by.get(x.id) ?? [];
      const same = new Set(now.map((v) => v.form));
      const share = old.reduce((n, r) => Math.max(n, r.weight), 0);
      for (const r of old) if (r.reading.t === 'sound' && !same.has(r.reading.form)) r.to = m.year;
      const kept = new Set(old.filter((r) => r.to > m.year).map((r) => (r.reading.t === 'sound' ? r.reading.form : '')));
      for (const v of now) if (!kept.has(v.form)) draft.read(x, m.year, { t: 'sound', form: v.form }, Math.max(v.weight, share), kin ? { t: 'shifted', was: v.was ?? v.form } : { t: 'heard', as: v.was ?? v.form });
      for (const v of now) told.set(v.form, (told.get(v.form) ?? 0) + 1);
    }
    // Of two signs that say the same thing one is enough, if it does nothing else.
    for (const x of draft.alive(m.year).reverse()) {
      const now = readingsIn(x, m.year);
      if (now.length === 0) draft.retire(x, m.year);
      else if (now.every((r) => r.reading.t === 'sound' && told.get(r.reading.form)! > 1) && rng.fork(x.id).chance(0.6)) {
        for (const r of now) if (r.reading.t === 'sound') told.set(r.reading.form, told.get(r.reading.form)! - 1);
        draft.retire(x, m.year);
      }
    }
    this.complete(m, kind);
    draft.settle(m.year);
  }

  /** Sounds that have come up since, or that the lenders did not have. */
  private complete(m: Maker, kind: ScriptKind): void {
    const { draft } = this;
    const needs = needsOf(m.speech);
    const alive = draft.alive(m.year);
    const says = alive.flatMap((x) => readingsIn(x, m.year).flatMap((r) => (r.reading.t === 'sound' && !x.mark ? [[r.reading.form, x] as [Form, Sign]] : [])));
    if (kind === 'logosyllabic' || kind === 'syllabary') {
      const finder = new Rebus(draft, m, kind === 'logosyllabic' ? offers(alive, draft, m, draft.script.habits.vowels === 'none') : [], { bare: kind === 'syllabary' });
      for (const [form, x] of says) finder.known(form, x);
      if (draft.script.habits.vowels === 'none') for (const w of wants(new Map([...needs.single].filter(([f]) => !isVowel(f.charCodeAt(0)))), 0.99, 36, 0.12)) finder.find(w);
      else finder.all(wants(needs.open, 0.97, 110, 0.1), 60);
      return;
    }
    const letters: Letter[] = [];
    let inherent = '';
    for (const [form, sign] of says) {
      if (form.length === 2 && kind === 'abugida') inherent ||= form[1]!;
      if (form.length <= 2) letters.push({ sign, sound: form.charCodeAt(0) });
    }
    const before = letters.length;
    fill(draft, m, letters, 0.015);
    if (inherent) for (const l of letters.slice(before)) l.sign.readings[0]!.reading = { t: 'sound', form: String.fromCharCode(l.sound) + inherent };
  }
}

/** The goods of a town around a year, as things that have a name. */
export function goodsOf(speech: Speech, goods: Iterable<string>): Set<ConceptId> {
  const out = new Set<ConceptId>();
  for (const g of goods) {
    const id = conceptId(g);
    if (speech.word(id) >= 0) out.add(id);
  }
  return out;
}
