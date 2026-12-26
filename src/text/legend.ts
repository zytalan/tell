/**
 * What is left when nobody writes it down. Names fall away or turn into what they meant, numbers become three, seven and forty,
 * two kings become one, and the reason for the war becomes a goose. Everything that is told here goes back to something that
 * happened, and beside each such thing stands what it was and what became of it.
 */
import type { CommId, DeityId, EventId, HEvent, NameRef, NameSeed, PersonId, SettlementId, WarCause } from '../history/types.ts';
import type { Rng } from '../kernel/index.ts';
import { concept, conceptId, hasConcept } from '../tongue/concepts/index.ts';
import { phrase, translate, type Names } from './english.ts';
import type { Line } from './letters.ts';
import type { Lore } from './lore.ts';
import { Page } from './page.ts';
import type { Clause, ConceptId, NP, Utterance } from './say.ts';
import { a, at, c, did, gap, has, he, named, not, of, on, pl, rel, s, some, the, thepl, was, does } from './say.ts';
import { tale } from './tidings.ts';

export interface Motif {
  /** Index of the sentence it hangs on. */
  utt: number;
  /** What it goes back to. */
  event: EventId;
  /** What became of it, in plain English. */
  changed: string;
}

export interface Legend {
  title: string;
  utterances: Utterance[];
  motifs: Motif[];
}

/** What the chronicle gives as the reason for a war. In a story it is always something else. */
export const REASON: Record<WarCause, string> = { land: 'land', trade: 'trade', succession: 'who should sit on a throne', insult: 'an insult, though another one', rebellion: 'a rebellion', tribute: 'tribute that had not come', faith: 'a god', hunger: 'hunger', glory: 'glory' };

/** Told numbers: three, seven, forty, and then only "a thousand". */
export const worn = (n: number): number => (n <= 4 ? 3 : n <= 20 ? 7 : n <= 700 ? 40 : 1000);

/** How things are called in plain English, for the notes on what was the case. */
export interface Words {
  call(np: NP): string;
  tell(e: HEvent): string;
}

export const wordsOf = (lore: Lore, names: Names): Words => ({
  call: (np) => phrase(np, names),
  tell: (e) => translate((tale(lore, e, { rng: lore.rng.fork('tell', e.id) }) ?? []).map((x) => s(x)), names).join(' '),
});

/** Somebody who remembers, and how long it has been. */
export class Memory {
  readonly page: Page;
  readonly motifs: Motif[] = [];
  readonly lore: Lore;
  readonly words: Words;
  readonly rng: Rng;
  /** Years between what happened last and the telling. */
  readonly years: number;
  /** Whose ancestors get the good part. */
  readonly teller: CommId;

  constructor(lore: Lore, words: Words, rng: Rng, years: number, teller: CommId, page = new Page()) {
    this.lore = lore;
    this.words = words;
    this.page = page;
    this.rng = rng;
    this.years = years;
    this.teller = teller;
    this.page.hearsay = true;
  }

  say(...xs: Line[]): this {
    this.page.say(...xs);
    return this;
  }

  /** What somebody in the story says. He was there, so it is not hearsay to him. */
  quote(...xs: Line[]): this {
    for (const x of xs) {
      const u = x.t === 'clause' ? s(x) : x;
      if (u.t === 's') for (const k of u.cs) if ((k.mood ?? 'ind') === 'ind') k.evid ??= 'seen';
      this.page.say(u);
    }
    return this;
  }

  /** Marks what the last sentence goes back to. */
  from(e: HEvent | undefined, changed: string): this {
    if (e) this.motifs.push({ utt: this.page.length - 1, event: e.id, changed: changed.charAt(0).toUpperCase() + changed.slice(1) });
    return this;
  }

  call(x: NP): string {
    return this.words.call(x);
  }
  person(id: PersonId): string {
    return this.call(named(this.lore.great(id)));
  }
  town(id: SettlementId): string {
    return this.call(named({ t: 'settlement', id }));
  }
  people(id: CommId): string {
    return this.call(named({ t: 'people', id }));
  }
  /** What the chronicle has, with the year. */
  fact(e: HEvent): string {
    return `Year ${e.year}. ${this.words.tell(e)}`.trim();
  }

  done(title: string): Legend {
    this.page.finish();
    return { title, utterances: this.page.utterances, motifs: this.motifs };
  }
}

// -- What names turn into ---------------------------------------------------------------------------------------------

export interface Worn {
  np: NP;
  /** What was lost on the way. */
  how: string;
}

const nobody = some('no', 'person');
const posOf = (id: ConceptId): string => (hasConcept(conceptId(id)) ? concept(id).pos : 'n');
const BEASTS = new Set(['wolf', 'eagle', 'crow', 'bear', 'lion', 'bull', 'horse', 'deer', 'dove', 'fox', 'owl', 'dog', 'goat', 'lamb', 'ox', 'mouse', 'hare', 'ant', 'bee', 'ram', 'kid']);
const MATTER = new Set(['stone', 'iron', 'fire', 'gold', 'silver', 'salt', 'clay']);
/** Two words that make a deed or a feature. */
const PAIRS: Record<string, () => Clause> = {
  'horse friend': () => did('to-love', thepl('horse'), gap()),
  'long life': () => did('die', gap(), not),
  'true word': () => did('to-lie', gap(), 'never'),
  'guard house': () => did('to-guard', gap(), the('house')),
  'wolf spear': () => did('to-hunt', gap(), pl('wolf')),
  'dawn star': () => did('be-born', gap(), on(the('dawn'))),
  'morning star': () => did('be-born', gap(), on(the('morning'))),
  'big stone': () => did('carry', gap(), a('stone', { adj: ['big'] })),
  'land lord': () => was(gap(), the('lord', { of: the('land') })),
  'house joy': () => was(gap(), the('joy', { of: the('house') })),
  'night child': () => was(gap(), a('child', { of: the('night') })),
  'winter child': () => was(gap(), a('child', { of: the('winter') })),
  'river child': () => was(gap(), a('child', { of: the('river') })),
};
const GOD_VERB = new Set(['give', 'know', 'protect', 'love', 'hear', 'call', 'choose', 'bless', 'remember']);
const GOD_NOUN = new Set(['friend', 'servant', 'gift', 'joy', 'hand', 'son']);

/** The seed that a name goes back to, through all who were called after somebody. */
function seedOf(lore: Lore, ref: NameRef): NameSeed | undefined {
  const { h } = lore;
  let r: NameRef | undefined = ref;
  for (let k = 0; k < 9 && r; k++) {
    const x: NameSeed | undefined =
      r.t === 'person' ? (h.persons[r.id]?.throneName ?? h.persons[r.id]?.name) : r.t === 'settlement' ? h.settlements[r.id]?.name : r.t === 'polity' ? h.polities[r.id]?.name : r.t === 'people' ? h.communities[r.id]?.name : r.t === 'deity' ? h.deities[r.id]?.name : r.t === 'small' ? r.seed : undefined;
    if (!x) return undefined;
    if (x.motive.t !== 'namesake' && x.motive.t !== 'inherited') return x;
    r = x.motive.of;
  }
  return undefined;
}

/** "Wolf" was his name. After a thousand years there was a king who was a wolf. */
export function wornKing(m: Memory, id: PersonId): Worn {
  const { lore } = m;
  const who = lore.h.persons[id]!;
  const K: ConceptId = who.sex === 'f' ? 'queen' : 'king';
  const him = he(who);
  const name = m.person(id);
  const seed = seedOf(lore, { t: 'person', id });
  const x = seed?.motive;
  const lost: Worn = { np: a(K, rel(does('know', nobody, of('name', gap())))), how: `${name} is forgotten as a name.` };
  if (!x) return lost;
  const meant = (np: NP): Worn => ({ np, how: `${name} was only a name. The story has taken it at its word.` });
  if (x.t === 'theophoric') {
    if (GOD_VERB.has(x.concept)) return meant(a(K, rel(has(x.concept === 'love' ? 'to-love' : conceptId(x.concept), a('god'), gap()))));
    if (GOD_NOUN.has(x.concept)) return meant(a(K, rel(was(gap(), the(conceptId(x.concept), { of: a('god') })))));
    return meant(a(K, rel(did('praise', gap(), of('god', him), 'daily'))));
  }
  if (x.t !== 'epithet' && x.t !== 'describe') return lost;
  const ids = x.concepts.map(conceptId);
  const pair = PAIRS[x.concepts.join(' ')];
  if (pair) return meant(a(K, rel(pair())));
  if (!ids.every(hasConcept)) return lost;
  const [one, two] = ids as [ConceptId, ConceptId?];
  if (two === undefined) {
    if (posOf(one) === 'adj') return one === 'first' || one === 'second' || one === 'third' || one === 'last' ? meant(a(K, rel(was(gap(), the(who.sex === 'f' ? 'daughter' : 'son', one === 'last' ? { adj: ['last'] } : { ord: one === 'first' ? 1 : one === 'second' ? 2 : 3 }))))) : meant(a(K, { adj: [one] }));
    if (posOf(one) !== 'n') return lost;
    return meant(BEASTS.has(one) ? a(K, rel(was(gap(), a(one)))) : MATTER.has(one) ? a(K, { of: c(one) }) : a(K, rel(did('have', gap(), a(one)))));
  }
  if (two === 'king') return meant(a(K, { adj: [one] }));
  if (posOf(one) === 'adj' && posOf(two) === 'n') return meant(a(K, rel(did('have', gap(), a(two, { adj: [one] })))));
  return lost;
}

/** Places keep their meaning longer than their sound: "the town of the white hill". */
export function wornTown(m: Memory, id: SettlementId, head: ConceptId = 'town'): Worn {
  const { lore } = m;
  const name = m.town(id);
  const plain = (np: NP): Worn => ({ np, how: `The town was called ${name}. The story has kept what that means and lost the name.` });
  const go = (ref: NameRef, depth: number): NP | undefined => {
    const x = seedOf(lore, ref)?.motive;
    if (!x || depth > 5) return undefined;
    if (x.t === 'describe' || x.t === 'epithet') {
      const ids = x.concepts.map(conceptId);
      if (!ids.every(hasConcept)) return undefined;
      const [one, two] = ids as [ConceptId, ConceptId?];
      if (two === undefined) return posOf(one) === 'n' ? the(one) : undefined;
      if (posOf(two) !== 'n') return undefined;
      if (posOf(one) === 'adj') return the(two, { adj: [one] });
      if (posOf(one) === 'num') return some(one === 'two' ? 2 : 3, two);
      return posOf(one) === 'n' ? the(two, { of: pl(one) }) : undefined;
    }
    if (x.t === 'transfer') return go(x.of, depth + 1);
    if (x.t === 'after') {
      if (x.name.t === 'deity') return named({ t: 'deity', id: x.name.id });
      if (x.name.t === 'person') return lore.h.persons[x.name.id]?.sex === 'f' ? a('queen') : a('king');
      return x.name.t === 'landmark' ? undefined : go(x.name, depth + 1);
    }
    return undefined;
  };
  const inner = go({ t: 'settlement', id }, 0);
  if (!inner) return { np: the(head, rel(does('know', nobody, of('name', gap())))), how: `The town was ${name}. Its name is forgotten.` };
  // After two thousand years no god has a name either.
  const x = inner.head.t === 'name' && m.years > 1200 ? a('god') : inner;
  return plain(the(head, { of: x }));
}

/** What people call a feature of the land when they have forgotten what it is called. */
export const GROUND: Partial<Record<string, ConceptId>> = { peak: 'mountain', range: 'mountain', volcano: 'mountain', river: 'river', lake: 'lake', forest: 'forest', marsh: 'marsh', valley: 'valley', plateau: 'plateau', plain: 'plain', sea: 'sea', gulf: 'sea', desert: 'desert' };

/** Who the strangers were, by what their name says: the people of the sand. */
export function wornPeople(m: Memory, id: CommId): Worn {
  const x = seedOf(m.lore, { t: 'people', id })?.motive;
  const name = m.people(id);
  // Named after the desert or the forest they came out of.
  const ground = x?.t === 'after' && x.name.t === 'landmark' ? GROUND[m.lore.planet.landmarks[x.name.id]!.kind] : undefined;
  if (ground) return { np: thepl('person', { of: the(ground) }), how: `They were ${name}, and that is what the name means.` };
  const thing = x?.t === 'describe' && x.concepts.length === 2 && conceptId(x.concepts[1]!) === 'person' ? conceptId(x.concepts[0]!) : undefined;
  if (thing && hasConcept(thing) && posOf(thing) === 'n') return { np: thepl('person', { of: BEASTS.has(thing) ? thepl(thing) : the(thing) }), how: `They were ${name}, and that is what the name means.` };
  return { np: thepl('person', { of: a('land', rel(does('know', nobody, of('name', gap())))) }), how: `They were ${name}. Nobody remembers that.` };
}

/** A god by name, as long as somebody prays to him. */
export const godly = (id: DeityId): NP => named({ t: 'deity', id });
export const there = (id: SettlementId) => at(named({ t: 'settlement', id }));
