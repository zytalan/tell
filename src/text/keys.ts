/**
 * What opens an unknown script, counted over a heap of documents: words beside the picture of their thing, names that
 * somebody still knows, numbers said twice, one text in two spellings, a second script with the same names. Whoever asks
 * has chosen the heap: one town, a country, what a summer has brought to light.
 *
 * It looks at what was meant, so it is for commands and for the choice of a place to dig, never for the desk.
 */
import type { History, NameRef, PersonId, SettlementId } from '../history/types.ts';
import { kindIn } from '../script/draft.ts';
import type { Way } from '../script/goods.ts';
import type { ScriptId, ScriptKind, Scripts, Sign, SignId, SignToken } from '../script/types.ts';
import type { WordToken } from '../tongue/types.ts';
import { countedIn } from './counted.ts';
import type { Doc, DocId, DocVersion, Genre } from './types.ts';

/** Names of one sort, or numbers: how often they are written, and how many different ones. */
export interface Often {
  times: number;
  different: number;
}

/** Whose name it is. Lands are rivers, hills and seas. A state that is called after a town bears the name of a town. */
export type NameSort = 'town' | 'king' | 'person' | 'god' | 'people' | 'land';
export const NAME_SORTS: readonly NameSort[] = ['town', 'king', 'person', 'god', 'people', 'land'];

export interface ScriptKeys {
  script: ScriptId;
  /** What it was in its youngest text here. */
  kind: ScriptKind;
  texts: number;
  words: number;
  /** Different signs for sounds, words and classes that are in use: so much has to be learnt. */
  signs: number;
  /** What stands before figures: the word and the picture, the picture alone, or the word alone. */
  entries: Record<Way, number>;
  /** Different things whose word can be read off the picture beside it. */
  shown: number;
  /** Numbers in contracts and treaties: all, and those that are said in words beside their figure. */
  deeds: { numbers: number; said: number };
  /** Texts that name the town in which they were written, and how it can be told: by a class sign, or beside the word for king. */
  home: { texts: number; classed: number; royal: number };
  names: Record<NameSort, Often>;
  /** Texts that say the same in two languages, whichever script the other one is in. */
  bilinguals: number;
  /** Copies by a second hand, the words that sound the same in both, and how many of those are spelled in two ways. */
  copies: { pairs: number; words: number; unlike: number };
  /** Different words written more than once, and how many of them are met in more than one spelling. */
  spellings: { words: number; unlike: number };
}

/** Two scripts of one country. */
export interface Meeting {
  scripts: [ScriptId, ScriptId];
  /** Texts that say the same in both. */
  texts: number;
  /** Different names that are met in both. */
  names: number;
  /** Signs in use here and there that go back to one sign, and how many of them begin with the same sound. */
  signs: number;
  alike: number;
}

export interface Keys {
  texts: number;
  /** Texts by genre, and how many of them show a ware, and name the town in which they were written. */
  genres: Map<Genre, { texts: number; pictured: number; home: number }>;
  /** The script with the most texts comes first. */
  scripts: ScriptKeys[];
  /** The pair that shares most names comes first. */
  meetings: Meeting[];
}

const RULERS = new Set(['king', 'queen', 'lord']);
const DEEDS = new Set<Genre>(['contract', 'treaty']);

/** What has to be known about the world to tell whose names stand in a text. */
class Names {
  private readonly history: History;
  private readonly kings: ReadonlySet<PersonId>;

  constructor(history: History) {
    this.history = history;
    this.kings = new Set(history.polities.flatMap((p) => p.reigns.map((r) => r.person)));
  }

  /** The town whose name this is, or -1. Most states are called after the town they began in, so "king of X" names it too. */
  town(ref: NameRef | undefined): SettlementId {
    if (ref?.t === 'settlement') return ref.id;
    const why = ref?.t === 'polity' ? this.history.polities[ref.id]!.name.motive : undefined;
    return why?.t === 'after' && why.generic === undefined && why.name.t === 'settlement' ? why.name.id : -1;
  }

  sort(ref: NameRef): NameSort | undefined {
    switch (ref.t) {
      case 'settlement':
        return 'town';
      case 'person':
        return this.kings.has(ref.id) ? 'king' : 'person';
      case 'deity':
        return 'god';
      case 'people':
        return 'people';
      case 'polity':
        return this.town(ref) < 0 ? 'people' : 'town';
      case 'landmark':
        return 'land';
      case 'month':
      case 'small':
        return undefined;
    }
  }

  key(ref: NameRef): string {
    const town = this.town(ref);
    return town >= 0 ? `town ${town}` : ref.t === 'month' ? `month ${ref.comm} ${ref.id}` : ref.t === 'small' ? `small ${ref.id}` : `${ref.t} ${ref.id}`;
  }
}

/** What a script has shown of itself so far. */
interface Sheet {
  keys: ScriptKeys;
  youngest: number;
  signs: Set<SignId>;
  /** The first sounds that signs were written for, with how often. */
  sounds: Map<SignId, Map<string, number>>;
  shown: Set<string>;
  names: Map<string, NameSort>;
  /** Spellings by word and sound. */
  spelled: Map<string, { n: number; ways: Set<string> }>;
}

const newSheet = (script: ScriptId): Sheet => ({
  keys: {
    script, kind: 'proto', texts: 0, words: 0, signs: 0, entries: { both: 0, picture: 0, word: 0 }, shown: 0, deeds: { numbers: 0, said: 0 }, home: { texts: 0, classed: 0, royal: 0 },
    names: Object.fromEntries(NAME_SORTS.map((s) => [s, { times: 0, different: 0 }])) as Record<NameSort, Often>,
    bilinguals: 0, copies: { pairs: 0, words: 0, unlike: 0 }, spellings: { words: 0, unlike: 0 },
  },
  youngest: -Infinity, signs: new Set(), sounds: new Map(), shown: new Set(), names: new Map(), spelled: new Map(),
});

const byWord = (v: DocVersion): Map<number, SignToken[]> => {
  const out = new Map<number, SignToken[]>();
  for (const l of v.lines) for (const t of l) if (t.word >= 0) out.set(t.word, [...(out.get(t.word) ?? []), t]);
  return out;
};
const isSpelled = (t: SignToken): boolean => t.reading.t === 'sound' || t.reading.t === 'word';
const isPicture = (t: SignToken): boolean => t.reading.t === 'goods';
/** The signs of a word without what stands beside it. */
const spelling = (tokens: readonly SignToken[] | undefined): string => (tokens ?? []).filter(isSpelled).map((t) => t.sign).join(' ');
const wordKey = (w: WordToken, names: Names): string => `${w.name ? names.key(w.name) : w.lexeme}/${w.form}`;

export function countKeys(docs: Iterable<Doc>, scripts: Scripts, history: History): Keys {
  const known = new Names(history);
  const sheets = new Map<ScriptId, Sheet>();
  const genres: Keys['genres'] = new Map();
  const seen = new Map<DocId, Doc>();
  const twice = new Map<string, number>();
  const pair = (a: ScriptId, b: ScriptId): string => `${Math.min(a, b)} ${Math.max(a, b)}`;

  for (const d of docs) {
    seen.set(d.plan.id, d);
    let pictured = false;
    let home = false;
    for (const v of d.versions) {
      let s = sheets.get(v.script);
      if (!s) sheets.set(v.script, (s = newSheet(v.script)));
      const has = read(s, d, v, scripts, known);
      pictured ||= has.picture;
      home ||= has.home;
      for (const o of d.versions) if (o.script > v.script) twice.set(pair(v.script, o.script), (twice.get(pair(v.script, o.script)) ?? 0) + 1);
    }
    if (d.versions.length === 0) continue;
    const g = genres.get(d.plan.genre) ?? { texts: 0, pictured: 0, home: 0 };
    genres.set(d.plan.genre, { texts: g.texts + 1, pictured: g.pictured + Number(pictured), home: g.home + Number(home) });
  }
  for (const d of seen.values()) {
    const old = d.plan.copyOf === undefined ? undefined : seen.get(d.plan.copyOf);
    if (old) for (const v of d.versions) compare(v, old.versions.find((o) => o.script === v.script), sheets.get(v.script)!.keys.copies, known);
  }

  const list = [...sheets.values()].sort((a, b) => b.keys.texts - a.keys.texts || a.keys.script - b.keys.script);
  for (const { keys, signs, shown, names, spelled } of list) {
    keys.signs = signs.size;
    keys.shown = shown.size;
    for (const sort of names.values()) keys.names[sort].different++;
    for (const { n, ways } of spelled.values()) {
      if (n < 2) continue;
      keys.spellings.words++;
      if (ways.size > 1) keys.spellings.unlike++;
    }
  }
  const meetings = list.flatMap((a, i) => list.slice(i + 1).map((b) => meet(a, b, scripts, twice.get(pair(a.keys.script, b.keys.script)) ?? 0)));
  return {
    texts: [...genres.values()].reduce((n, g) => n + g.texts, 0),
    genres, scripts: list.map((s) => s.keys),
    meetings: meetings.filter((m) => m.texts + m.names + m.signs > 0).sort((a, b) => b.names - a.names || b.texts - a.texts),
  };
}

/** Adds one text to what is known of its script. Says whether a ware is drawn in it and whether it names its town. */
function read(s: Sheet, d: Doc, v: DocVersion, scripts: Scripts, known: Names): { picture: boolean; home: boolean } {
  const { keys } = s;
  const { plan } = d;
  const words = byWord(v);
  keys.texts++;
  if (d.versions.length > 1) keys.bilinguals++;
  keys.words += words.size;
  if (plan.year > s.youngest) {
    s.youngest = plan.year;
    keys.kind = kindIn(scripts.scripts[v.script]!, plan.year);
  }
  let pictured = false;
  for (const tokens of words.values())
    for (const t of tokens) {
      if (isPicture(t)) pictured = true;
      if (!isSpelled(t) && t.reading.t !== 'class') continue;
      s.signs.add(t.sign);
      if (t.reading.t !== 'sound' || t.reading.form === '' || t.slip) continue;
      const heard = s.sounds.get(t.sign) ?? new Map<string, number>();
      s.sounds.set(t.sign, heard.set(t.reading.form[0]!, (heard.get(t.reading.form[0]!) ?? 0) + 1));
    }

  for (const { concept, noun, unit, figure: [from, to] } of countedIn(d.utterances, v.words)) {
    if (DEEDS.has(plan.genre)) {
      const number = v.words.slice(from, to).flatMap((_, i) => words.get(from + i) ?? []);
      keys.deeds.numbers++;
      if (number.some(isSpelled) && number.some((t) => t.reading.t === 'num')) keys.deeds.said++;
    }
    for (const [word, what] of [[noun, concept], [unit?.word ?? -1, unit?.concept ?? '']] as const) {
      const tokens = words.get(word) ?? [];
      const [said, drawn] = [tokens.some(isSpelled), tokens.some(isPicture)];
      if (word === noun && (said || drawn)) keys.entries[said && drawn ? 'both' : drawn ? 'picture' : 'word']++;
      if (said && drawn) s.shown.add(what);
    }
  }

  const home = v.words.flatMap((w, i) => (known.town(w.name) === plan.at && words.has(i) ? [i] : []));
  if (home.length > 0) keys.home.texts++;
  if (home.some((i) => words.get(i)!.some((t) => t.reading.t === 'class'))) keys.home.classed++;
  if (home.some((i) => v.words.slice(Math.max(0, i - 2), i + 3).some((w) => w.utt === v.words[i]!.utt && RULERS.has(w.concept ?? '')))) keys.home.royal++;

  v.words.forEach((w, i) => {
    const as = spelling(words.get(i));
    if (as === '') return;
    const sort = w.name && known.sort(w.name);
    if (sort) {
      keys.names[sort].times++;
      s.names.set(known.key(w.name!), sort);
    }
    if (w.lexeme < 0 && !w.name) return;
    const key = wordKey(w, known);
    const met = s.spelled.get(key) ?? { n: 0, ways: new Set<string>() };
    met.n++;
    met.ways.add(as);
    s.spelled.set(key, met);
  });
  return { picture: pictured, home: home.length > 0 };
}

/** A copy beside its original, as far as they still say the words alike. */
function compare(v: DocVersion, old: DocVersion | undefined, into: ScriptKeys['copies'], known: Names): void {
  if (!old) return;
  into.pairs++;
  const [mine, theirs] = [byWord(v), byWord(old)];
  const at = (w: WordToken, n: number): string => `${w.utt} ${wordKey(w, known)} ${n}`;
  const index = (x: DocVersion): Map<string, number> => {
    const count = new Map<string, number>();
    return new Map(x.words.map((w, i) => {
      const n = count.get(at(w, 0)) ?? 0;
      count.set(at(w, 0), n + 1);
      return [at(w, n), i];
    }));
  };
  const there = index(old);
  for (const [key, i] of index(v)) {
    const j = there.get(key);
    const [a, b] = [spelling(mine.get(i)), j === undefined ? '' : spelling(theirs.get(j))];
    if (a === '' || b === '') continue;
    into.words++;
    if (a !== b) into.unlike++;
  }
}

function meet(a: Sheet, b: Sheet, scripts: Scripts, texts: number): Meeting {
  const rootOf = (id: SignId): SignId => {
    let x: Sign = scripts.sign(id);
    while (x.origin.t === 'borrowed') x = scripts.sign(x.origin.of);
    return x.id;
  };
  const says = (s: Sheet, id: SignId): string => [...(s.sounds.get(id) ?? [])].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]?.[0] ?? '';
  const roots = new Map([...a.signs].map((id) => [rootOf(id), id]));
  let signs = 0;
  let alike = 0;
  for (const id of b.signs) {
    const twin = roots.get(rootOf(id));
    if (twin === undefined || says(a, twin) === '' || says(b, id) === '') continue;
    signs++;
    if (says(a, twin) === says(b, id)) alike++;
  }
  return { scripts: [a.keys.script, b.keys.script], texts, names: [...a.names.keys()].filter((k) => b.names.has(k)).length, signs, alike };
}
