/**
 * Signs in foreign hands. Whoever takes over a script hears its sounds with his own ears, reads its word signs in his own
 * language, and leaves behind what is of no use to him.
 */
import { hash01 } from '../kernel/index.ts';
import type { ConceptId } from '../history/types.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Form, LectId } from '../tongue/types.ts';
import { aliveIn, kindIn, readingsIn, type Draft, type Maker } from './draft.ts';
import { isCounted } from './goods.ts';
import { classSigns, type Purpose, type Wish } from './pictures.ts';
import { codaHabit, heft, labour, offers, Rebus, smallHabits, wants } from './rebus.ts';
import { frequency, hear, misfit, needsOf, plainForm, wordFor, type Needs } from './sounds.ts';
import type { Reading, Script, Sign, SignId } from './types.ts';
import type { Value } from './values.ts';

/** Those who show how it is done, with what the signs say in their mouths. */
export interface Lender {
  script: Script;
  lect: LectId;
  speech: Speech;
  values: readonly Value[];
  /** What the signs are called there, where they have names. */
  names: ReadonlyMap<SignId, Form>;
}

/** Signs on their way from one script to another. */
export class Loan {
  readonly draft: Draft;
  readonly m: Maker;
  readonly lender: Lender;
  readonly needs: Needs;
  /** The new signs by the old ones. */
  readonly taken = new Map<SignId, Sign>();

  constructor(draft: Draft, m: Maker, lender: Lender) {
    this.draft = draft;
    this.m = m;
    this.lender = lender;
    this.needs = needsOf(m.speech);
  }

  get from(): Sign[] {
    return aliveIn(this.lender.script, this.m.year);
  }

  /** The sign in the new list. It is a sign of its own from here on. */
  take(id: SignId, more: Pick<Sign, 'name' | 'mark'> = {}): Sign {
    let s = this.taken.get(id);
    if (!s) this.taken.set(id, (s = this.draft.sign(this.m.year, { t: 'borrowed', of: id }, more)));
    return s;
  }

  /** Takes over a word sign for what these people have a word for; how they say it is their own affair. */
  word(s: Sign, id: ConceptId, weight: number): void {
    this.draft.read(this.take(s.id), this.m.year, { t: 'word', concept: id }, weight, { t: 'heard', as: plainForm(wordFor(this.lender.speech, id)) });
  }

  /** The words a sign stands for that these people have as well. */
  words(s: Sign): { id: ConceptId; weight: number }[] {
    return readingsIn(s, this.m.year).flatMap((r) => (r.reading.t === 'word' && this.m.speech.word(r.reading.concept) >= 0 ? [{ id: r.reading.concept, weight: r.weight }] : []));
  }

  /** Class signs and figures mean the same everywhere. */
  silent(s: Sign, what: 'class' | 'num' | 'mark'): void {
    for (const r of readingsIn(s, this.m.year)) if (r.reading.t === what) this.draft.read(this.take(s.id), this.m.year, r.reading as Reading, r.weight, r.why);
  }

  /** The children go on learning the signs in the old order, with what is new at the end. */
  order(): void {
    const { script } = this.draft;
    const old = this.lender.script.order.flatMap((id) => (this.taken.has(id) ? [this.taken.get(id)!.id] : []));
    const known = new Set(old);
    script.order = [...old, ...script.order.filter((id) => !known.has(id))];
  }
}

/** Only pictures and figures, as long as the neighbours write no sounds themselves. */
export function borrowPictures(loan: Loan, list: readonly Wish[]): void {
  const { draft, m } = loan;
  const rank = new Map(list.map((w, i) => [w.id, i]));
  const share = draft.rng.fork('share').range(0.75, 0.95);
  const known = loan.from
    .map((s) => ({ s, words: loan.words(s) }))
    .filter((x) => x.words.length > 0)
    .sort((a, b) => Math.min(...a.words.map((w) => rank.get(w.id) ?? 999)) - Math.min(...b.words.map((w) => rank.get(w.id) ?? 999)) || a.s.id - b.s.id);
  for (const { s, words } of known.slice(0, Math.round(share * known.length))) for (const w of words) loan.word(s, w.id, w.weight);
  draft.setKind(m.year, 'proto');
}

/** The sounds that the neighbours' signs have in native ears, with how gladly each sign is taken for it. */
export function echoes(loan: Loan): Map<Form, { sign: Sign; as: Form; price: number }[]> {
  const { draft, lender, needs } = loan;
  const out = new Map<Form, { sign: Sign; as: Form; price: number }[]>();
  for (const v of lender.values) {
    if (v.mark || v.form === '') continue;
    const form = hear(v.form, needs.sounds);
    if (form === '') continue;
    const sign = draft.get(v.sign);
    let list = out.get(form);
    if (!list) out.set(form, (list = []));
    if (!list.some((x) => x.sign === sign)) list.push({ sign, as: v.form, price: 0.5 * labour(sign, draft) + 0.4 * (1 - v.weight) + 2 * (v.form.length === form.length ? misfit(v.form, form) : 0.2) });
  }
  for (const list of out.values()) list.sort((a, b) => a.price - b.price || a.sign.id - b.sign.id);
  return out;
}

/** Everything is taken over: words, sounds, classes. What the lenders' signs cannot say is found in one's own words. */
export function borrowWords(loan: Loan, list: readonly Wish[]): void {
  const { draft, m, needs, lender } = loan;
  const rng = draft.rng.fork('words');
  const rank = new Map(list.map((w, i) => [w.id, i]));
  const words = loan.from
    .map((s) => ({ s, words: loan.words(s) }))
    .filter((x) => x.words.length > 0)
    .sort((a, b) => (rank.get(a.words[0]!.id) ?? 999) - (rank.get(b.words[0]!.id) ?? 999) || a.s.id - b.s.id);
  for (const x of words.slice(0, Math.round(rng.range(0.62, 0.88) * words.length))) for (const w of x.words) loan.word(x.s, w.id, w.weight);
  for (const s of loan.from) loan.silent(s, 'class');

  const served: [Form, Sign][] = [];
  for (const [form, from] of echoes(loan)) {
    const share = needs.open.get(form) ?? needs.closed.get(form) ?? needs.pairs.get(form) ?? needs.single.get(form) ?? (form.length > 2 ? 0.001 : 0);
    if (share === 0) continue;
    from.slice(0, rng.chance(0.3) ? 2 : 1).forEach(({ sign, as }, i) => {
      const s = loan.take(sign.id);
      draft.read(s, m.year, { t: 'sound', form }, heft(share) * (i === 0 ? 1 : 0.4), { t: 'heard', as });
      served.push([form, s]);
    });
  }
  const { habits } = lender.script;
  const bare = habits.vowels === 'none';
  const finder = new Rebus(draft, m, offers(draft.alive(m.year), draft, m, bare));
  for (const [form, s] of served) finder.known(form, s);
  if (bare) for (const w of wants(new Map([...needs.single].filter(([f]) => needs.sounds.consonants.includes(f.charCodeAt(0)))), 0.995, 40, 0.12)) finder.find(w);
  else {
    finder.all(wants(needs.open, 0.985, 140, 0.1), rng.between(62, 80));
    if (habits.coda === 'signs') for (const w of wants(needs.closed, 0.8, rng.between(24, 40), 0.18)) finder.find(w);
  }
  draft.script.habits = { ...habits, ...(bare || rng.chance(0.6) ? {} : { ...smallHabits(draft, m), coda: habits.coda === 'signs' ? 'signs' : codaHabit(draft, Math.min(0.33, needs.shut)) }) };
  draft.setKind(m.year, 'logosyllabic');
}

/** Word signs that even people who spell everything out like to keep. For what is counted there will be pictures anyway. */
function shorthand(loan: Loan, list: readonly Wish[], most: number): void {
  let n = 0;
  for (const { id } of list) {
    if (n >= most) return;
    if (isCounted(id)) continue;
    const s = loan.from.find((x) => readingsIn(x, loan.m.year).some((r) => r.reading.t === 'word' && r.reading.concept === id));
    if (!s) continue;
    loan.word(s, id, 2 * Math.sqrt(frequency(id)));
    n++;
  }
}

/** A sign for each syllable, and little else: most word signs were only a burden to people who had to learn them anew. */
export function borrowSyllables(loan: Loan, purpose: Purpose, list: readonly Wish[]): void {
  const { draft, m, needs, lender } = loan;
  const rng = draft.rng.fork('syllables');
  const heard = echoes(loan);
  const old = kindIn(lender.script, m.year) === 'logosyllabic';
  const finder = new Rebus(draft, m, old ? offers(loan.from, draft, m, false).map((o) => ({ ...o, price: o.price + 0.3 })) : [], { take: (id) => loan.take(id), bare: true });
  const say = (sound: Form, share: number): boolean => {
    const x = heard.get(sound)?.[0];
    if (!x) return false;
    const s = loan.take(x.sign.id);
    draft.read(s, m.year, { t: 'sound', form: sound }, heft(share), { t: 'heard', as: x.as });
    finder.known(sound, s);
    return true;
  };
  const list_ = wants(needs.open, 0.985, 130, 0.1);
  const most = rng.between(50, 78);
  list_.slice(0, most).forEach((w) => say(w.sound, w.share));
  finder.all(list_, most);

  let coda = codaHabit(draft, needs.shut);
  const shut = wants(needs.closed, 0.8, 26, 0.15);
  if (coda === 'signs' && shut.reduce((n, w) => n + (heard.has(w.sound) ? w.share : 0), 0) < 0.25) coda = 'borrowed-vowel';
  if (coda === 'signs') for (const w of shut) say(w.sound, w.share);
  if (old) shorthand(loan, list, purpose === 'accounts' ? rng.between(6, 14) : rng.between(0, 5));
  draft.script.habits = { ...smallHabits(draft, m), coda, vowels: 'all', classes: null };
  draft.setKind(m.year, 'syllabary');
}

/**
 * The script is not passed on but set right: by a school that throws out what is double, spells as people speak now and
 * adds what was missing.
 */
export function reformAll(loan: Loan): void {
  const { draft, m, needs, lender } = loan;
  const kind = kindIn(lender.script, m.year);
  const rng = draft.rng.fork('reform');
  const spared = rng.range(0.55, 0.85);
  const said = new Map<Form, number>();
  const by = new Map<SignId, Value[]>();
  for (const v of [...lender.values].sort((a, b) => b.weight - a.weight || a.sign - b.sign)) {
    const n = said.get(v.form) ?? 0;
    if (n >= 1 && !v.mark) continue;
    said.set(v.form, n + 1);
    by.set(v.sign, [...(by.get(v.sign) ?? []), v]);
  }
  const finder = new Rebus(draft, m, []);
  for (const s of loan.from) {
    const words = loan.words(s);
    const keep = words.length > 0 && hash01(draft.rng.key, 'spared', s.id) < spared + (frequency(words[0]!.id) > 60 ? 0.3 : 0);
    const sounds = by.get(s.id) ?? [];
    if (!keep && sounds.length === 0) continue;
    const own = loan.take(s.id, { ...(s.name ? { name: lender.names.get(s.id) ?? s.name } : {}), ...(s.mark ? { mark: s.mark } : {}) });
    if (keep) for (const w of words) loan.word(s, w.id, w.weight);
    if (keep) loan.silent(s, 'class');
    for (const v of sounds) {
      draft.read(own, m.year, { t: 'sound', form: v.form }, v.weight, v.was !== undefined && v.was !== v.form ? { t: 'shifted', was: v.was } : { t: 'heard', as: v.form });
      if (v.form !== '' && !v.mark) finder.known(v.form, own);
    }
  }
  draft.script.habits = { ...lender.script.habits };
  if (kind === 'logosyllabic' || kind === 'syllabary') finder.all(wants(needs.open, 0.985, 130, 0.1), 84);
  if (kind === 'logosyllabic' && lender.script.habits.classes && ![...loan.taken.values()].some((s) => s.readings.some((r) => r.reading.t === 'class'))) classSigns(draft, m.year, 0.3);
  draft.setKind(m.year, kind);
}
