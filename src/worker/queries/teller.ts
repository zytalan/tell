/**
 * What things are called in a sentence written about a certain year. Names are given in the form they had in their own
 * place in that century, or, for what was gone by then or not yet there, in the nearest century in which it was.
 */
import type { CommId, ConceptId, DeityId, NameRef, PersonId, PolityId, SettlementId } from '../../history/types.ts';
import { readingsIn } from '../../script/draft.ts';
import type { ScriptId, SignId } from '../../script/types.ts';
import { glossOf, type LectId, type LexemeId } from '../../tongue/index.ts';
import { ipa, nameCase, scholar } from '../../tongue/phon/index.ts';
import { indexOf } from '../../tongue/tables.ts';
import type { NameForm } from '../../tongue/types.ts';
import type { World } from '../../world.ts';
import { grouped } from './prose.ts';
import type { Ref } from './rich.ts';

const CENTURY = 100;

/** The history knows a few ideas for which the languages have no word of their own; their ids are English enough. */
export function gloss(concept: ConceptId): string {
  const i = indexOf(concept);
  return i < 0 ? concept : glossOf(i);
}

/** "long well"; undefined for names nobody could take apart when they were made. */
export const meaningOf = (n: NameForm): string | undefined => (n.meaning && n.meaning.concepts.length > 0 ? n.meaning.concepts.map(gloss).join(' ') : undefined);

/** A word is asked about as part of a language: the same one leads another life in the sister tongue. Both numbers go into one. */
const LECTS = 4096;
export const wordId = (lexeme: LexemeId, lect: LectId): number => lexeme * LECTS + lect;
export const wordOf = (id: number): { lexeme: LexemeId; lect: LectId } => ({ lexeme: Math.floor(id / LECTS), lect: id % LECTS });

/** The numbers of rulers, by history: the states already counted, and who got which. */
const counted = new WeakMap<object, { states: Set<PolityId>; of: Map<PersonId, string> }>();

export function roman(n: number): string {
  let out = '';
  for (const [value, sign] of [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const)
    while (n >= value) {
      out += sign;
      n -= value;
    }
  return out;
}

export class Teller {
  readonly world: World;
  /** The year the reader is looking at. */
  readonly year: number;

  constructor(world: World, year: number) {
    this.world = world;
    this.year = year;
  }

  /** The same teller, telling of another year. */
  in(year: number): Teller {
    return year === this.year ? this : new Teller(this.world, year);
  }

  /** The beginning of the century asked about, moved into the lifetime of a thing. */
  within(born: number, died: number, year = this.year): number {
    const { endYear } = this.world.history.options;
    const last = Math.max(born, (died < 0 ? endYear : died) - 1);
    return Math.min(last, Math.max(born, Math.floor(year / CENTURY) * CENTURY));
  }

  form(ref: NameRef, comm: CommId, year: number): NameForm {
    const t = this.world.tongues;
    return t.name(ref, t.lectOf(comm, year), year);
  }

  private ref(to: Ref['to'], id: number, n: NameForm): Ref {
    const means = meaningOf(n);
    return { to, id, text: nameCase(n.form), ...(means && n.meaning!.transparent ? { means } : {}) };
  }

  people(id: CommId, year = this.year): Ref {
    return this.ref('people', id, this.peopleForm(id, year));
  }
  peopleForm(id: CommId, year = this.year): NameForm {
    const c = this.world.history.communities[id]!;
    return this.form({ t: 'people', id }, id, this.within(c.born, c.died, year));
  }

  town(id: SettlementId, year = this.year): Ref {
    return this.ref('town', id, this.townForm(id, year));
  }
  townForm(id: SettlementId, year = this.year): NameForm {
    const s = this.world.history.settlements[id]!;
    const when = this.within(s.founded, s.abandoned, year);
    return this.form({ t: 'settlement', id }, this.world.chronicle.peopleOf(id, when), when);
  }

  state(id: PolityId, year = this.year): Ref {
    return this.ref('state', id, this.stateForm(id, year));
  }
  stateForm(id: PolityId, year = this.year): NameForm {
    const p = this.world.history.polities[id]!;
    const when = this.within(p.founded, p.ended, year);
    return this.form({ t: 'polity', id }, this.world.chronicle.rulingPeopleOf(id, when), when);
  }

  /** Rulers of one state who had the same name are counted, as historians do: the third Abahee is Abahee III. */
  person(id: PersonId): Ref {
    const r = this.ref('person', id, this.personForm(id));
    const n = this.nth(id);
    return n ? { ...r, text: `${r.text} ${n}` } : r;
  }
  private nth(id: PersonId): string | undefined {
    const { history } = this.world;
    let numbers = counted.get(history);
    if (!numbers) counted.set(history, (numbers = { states: new Set(), of: new Map() }));
    for (const r of history.persons[id]!.roles) {
      if (r.role !== 'ruler' || r.polity < 0 || numbers.states.has(r.polity)) continue;
      numbers.states.add(r.polity);
      const same = new Map<string, PersonId[]>();
      for (const { person } of history.polities[r.polity]!.reigns) {
        const name = nameCase(this.personForm(person).form);
        const list = same.get(name) ?? [];
        if (!list.includes(person)) list.push(person);
        same.set(name, list);
      }
      // Somebody who ruled two states keeps the number of the first.
      for (const list of same.values()) if (list.length > 1) list.forEach((p, i) => numbers!.of.has(p) || numbers!.of.set(p, roman(i + 1)));
    }
    return numbers.of.get(id);
  }
  /** People are remembered by the name they had when they died: a ruler by the one taken with the throne, if any. */
  personForm(id: PersonId): NameForm {
    const p = this.world.history.persons[id]!;
    const { endYear } = this.world.history.options;
    const when = Math.min(p.died < 0 ? endYear - 1 : p.died, endYear - 1);
    return this.form(p.throneName ? { t: 'small', id: `throne of ${id}`, seed: p.throneName } : { t: 'person', id }, p.comm, when);
  }

  /** A god as a people calls it; without one, those who had it first. */
  god(id: DeityId, comm = this.world.history.deities[id]!.origin): Ref {
    const c = this.world.history.communities[comm]!;
    return this.ref('god', id, this.form({ t: 'deity', id }, comm, this.within(c.born, c.died)));
  }

  /** A river or a mountain as the people beside it call it. */
  landmark(id: number, comm: CommId): Ref {
    const c = this.world.history.communities[comm]!;
    return this.ref('landmark', id, this.form({ t: 'landmark', id }, comm, this.within(c.born, c.died)));
  }

  /** A year moved into the time in which a language had speakers. */
  spoken(lect: LectId, year = this.year): number {
    const { born, died } = this.world.tongues.lects[lect]!;
    return Math.max(born, Math.min(year, died < 0 ? this.world.tongues.presentYear : died));
  }

  /** A language is called after the people that speaks it. The one a people took up after giving up its own is its later one. */
  language(lect: LectId): Ref {
    const { lects } = this.world.tongues;
    const { comm, born, died } = lects[lect]!;
    const { endYear } = this.world.history.options;
    // By the name that the people has in the same century: else both would stand in one sentence and differ by a sound law.
    const r = this.ref('language', lect, this.form({ t: 'people', id: comm }, comm, this.within(born, died < 0 ? endYear : Math.min(died, endYear))));
    const before = lects.reduce((n, l) => n + (l.comm === comm && l.id < lect ? 1 : 0), 0);
    return before === 0 ? r : { ...r, text: `${before === 1 ? 'Later' : 'Latest'} ${r.text}` };
  }

  /** A word as it was said in a language in a year, with what it meant there. `aloud`: it stands by itself and can be listened to. */
  word(lexeme: LexemeId, lect: LectId, year = this.spoken(lect), aloud = false, concept?: number): Ref {
    const { lexicon, archive } = this.world.tongues;
    const { words } = archive;
    const form = this.world.tongues.evolve(words.form[lexeme]!, lect, words.year[lexeme]!, year);
    return { to: 'word', id: wordId(lexeme, lect), text: scholar(form), means: glossOf(concept ?? lexicon.meaning(lexeme, lect, year)), ...(aloud ? { say: form } : {}) };
  }

  /** A way of writing is called after the town in which it was first used. */
  script(id: ScriptId): Ref {
    return { to: 'script', id, text: `the writing of ${this.town(this.world.history.traditions[id]!.at).text}` };
  }

  /** A sign is called by what it is read as: *ku*, WATER, 100. */
  sign(id: SignId, year = this.year): Ref {
    const { scripts } = this.world;
    const x = scripts.sign(id);
    const last = (x.died < 0 ? scripts.scripts[x.script]!.died : x.died) - 1;
    const now = readingsIn(x, Math.max(x.born, Math.min(year, last))).slice().sort((a, b) => b.weight - a.weight);
    const word = now.find((r) => r.reading.t === 'word')?.reading;
    const means = word?.t === 'word' ? gloss(word.concept) : undefined;
    const best = (now.find((r) => r.reading.t === 'sound' && r.reading.form !== '') ?? now[0])?.reading;
    switch (best?.t) {
      case 'sound':
        return { to: 'sign', id, text: best.form === '' ? 'no vowel' : scholar(best.form), ...(means ? { means } : {}) };
      case 'word':
        return { to: 'sign', id, text: gloss(best.concept), caps: true };
      case 'class':
        return { to: 'sign', id, text: gloss(best.field), caps: true };
      case 'num':
        return { to: 'sign', id, text: grouped(best.n) };
      default:
        return { to: 'sign', id, text: 'the mark between words' };
    }
  }

  /** Something that happened, in words of the caller's choice. */
  event(id: number, text: string): Ref {
    return { to: 'event', id, text };
  }

  ipa(n: NameForm): string {
    return ipa(n.form);
  }
}
