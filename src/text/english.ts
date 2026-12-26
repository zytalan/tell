/**
 * The interlingua in English, as a translator of such texts would print it: sober, idiomatic, complete. Word forms and
 * prepositions come from the concept table; this file knows how English puts them together, and the few places where the
 * dictionary's word is not the one a translator would choose.
 *
 * A sentence is built as a string in which `HOLD` marks a comma that is only wanted if something follows ("Orun, king of
 * Nemet, built" but "built by Orun, king of Nemet.").
 */
import type { NameRef } from '../history/types.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { AdjEnglish, AdvEnglish, CryEnglish, NounEnglish, Preps, Sort, VerbEnglish } from '../tongue/concepts/types.ts';
import type { Clause, ConceptId, Link, NP, Oblique, Role, SignRow, Utterance } from '../tongue/meaning.ts';

export type Names = (ref: NameRef) => string;

/** What a reader has in mind while going through one text. Make a new one for each text. */
export interface Context {
  /** Concepts already introduced: their next mention is "the". */
  mentioned: Set<ConceptId>;
  /** Whom or what "he" and "it" can stand for just now, latest last. */
  around: Being[];
  /** The whole text is told from hearsay (a legend, a list of old kings), so that "they say" would be tiresome. */
  hearsay: boolean;
  /** The sentence before was hearsay already. */
  told: boolean;
  /** What "it" stands for is a measure of something that is many in English: "forty pounds of spices ... weigh them". */
  goods?: boolean;
  /** Sentences of one author, who says of persons whether they are he or she. In an example that stands by itself nobody says. */
  text?: true;
}

export const newContext = (hearsay = false): Context => ({ mentioned: new Set(), around: [], hearsay, told: false });

type Being = 'he' | 'she' | 'it' | 'they';

const HOLD = '\u0001';

// ---------------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------------

const DEFAULT_PREP: Record<Role, string> = {
  at: 'in', to: 'to', from: 'from', through: 'through', with: 'with', along: 'with', for: 'for', against: 'against', because: 'because of', about: 'about',
  'in-time': 'in', during: 'for', like: 'like', under: 'under', over: 'over', before: 'before', behind: 'behind', between: 'between', price: 'for', as: 'as', by: 'by', without: 'without',
};

const live = { s: 'live', third: 'lives', past: 'lived', pp: 'lived', ing: 'living' };

/** Verbs for which a translator would say something else than the dictionary, or wants another preposition. */
const VERBS: Record<string, Partial<VerbEnglish>> = {
  dwell: live,
  request: { s: 'ask', third: 'asks', past: 'asked', pp: 'asked', ing: 'asking', prep: { r: '', p: 'for' } },
  become: { prep: { as: '' } },
  throw: { prep: { to: 'into' } },
  leap: { prep: { to: 'into' } },
  make: { prep: { as: '' } },
  appoint: { prep: { as: '' } },
  choose: { prep: { as: '' } },
  call: { prep: { as: '' } },
  'to-name': { prep: { as: '' } },
  answer: { prep: { r: '', p: '', to: '' } },
  accuse: { prep: { about: 'of', because: 'of' } },
  pray: { prep: { r: 'to', p: 'for', for: 'for', about: 'about' } },
  'give-birth': { prep: { r: '' } },
  'to-rebel': { prep: { against: 'against' } },
  rejoice: { prep: { because: 'at', about: 'at' } },
  weep: { prep: { about: 'for', for: 'for' } },
  complain: { prep: { about: 'about', r: 'to' } },
  fight: { prep: { against: 'against' } },
  turn: { prep: { to: 'to', as: 'into' } },
  'to-fold': { prep: { with: 'in' } },
  worry: { prep: { about: 'about', because: 'about' } },
  agree: { prep: { along: 'with', about: 'on' } },
  arrive: { prep: { to: 'at' } },
  swear: { prep: { r: 'to' } },
  fill: { prep: { with: 'with' } },
  put: { prep: { over: 'on' } },
};

const NOUNS: Record<string, Partial<NounEnglish>> = {
  herd: { s: 'flock', p: 'flocks' },
  bag: { prep: { at: 'in', to: 'into' } },
  power: { mass: true },
  harvest: { prep: { at: 'at', 'in-time': 'at' } },
  feast: { prep: { at: 'at', 'in-time': 'at' } },
  'new-moon': { prep: { at: 'at', 'in-time': 'at' } },
  battle: { prep: { at: 'in' } },
  hunt: { prep: { at: 'on' } },
  altar: { prep: { at: 'on' } },
  tablet: { prep: { at: 'on' } },
  list: { prep: { at: 'on' } },
  stela: { prep: { at: 'on' } },
  scroll: { prep: { at: 'on' } },
  shoulder: { prep: { at: 'on' } },
  face: { prep: { at: 'on' } },
  stone: { prep: { at: 'on' } },
  head: { prep: { at: 'on' } },
  back: { prep: { at: 'on' } },
  knee: { prep: { at: 'on' } },
  foot: { prep: { at: 'at' } },
  finger: { prep: { at: 'on' } },
  neck: { prep: { at: 'around' } },
  ship: { prep: { at: 'on' } },
  boat: { prep: { at: 'in' } },
  donkey: { prep: { at: 'on' } },
  horse: { prep: { at: 'on' } },
  tower: { prep: { at: 'on' } },
  street: { prep: { at: 'in' } },
  morning: { prep: { 'in-time': 'in' } },
  moment: { prep: { 'in-time': 'at' } },
  threshold: { prep: { at: 'on' } },
  loom: { prep: { at: 'on' } },
  chest: { prep: { at: 'on' } },
  thread: { prep: { at: 'on' } },
  cloth: { prep: { at: 'on' } },
};

/** Where English has another word for being so than for a thing that is so: "I am well". */
const ADJECTIVES: Record<string, Partial<AdjEnglish>> = {
  healthy: { s: 'well' },
};

const ADVERBS: Record<string, Partial<AdvEnglish>> = {
  daily: { s: 'daily' },
};

/** Verbs that take the recipient without "to" in front of the thing given: "gave me silver". */
const DOUBLE = new Set(['give', 'send', 'bring', 'pay', 'sell', 'lend', 'owe', 'show', 'teach', 'tell', 'write', 'leave']);
/** Adverbs that cling to the verb rather than close the sentence. */
const CLOSE = new Set(['here', 'there', 'up', 'down', 'inside', 'outside', 'above', 'below']);
/** Subordinate clauses that English likes to hear first. */
const FIRST: ReadonlySet<Link> = new Set<Link>(['when', 'if', 'although', 'after', 'as', 'while']);
/** Roles nobody puts an article before: "he became king". */
const OFFICE = new Set(['king', 'queen', 'governor', 'judge']);
/** "King Orun", not "the king Orun". */
const STYLE = new Set(['king', 'queen', 'prince', 'lord', 'lady']);
const CALENDAR = new Set(['year', 'month', 'day', 'season', 'age', 'time', 'reign']);
const STATES = new Set(['be', 'have', 'live', 'dwell', 'know', 'want', 'owe', 'own', 'need', 'lack', 'hate', 'to-love', 'to-fear', 'sleep', 'sit', 'stand', 'stay', 'reign', 'be-silent', 'can', 'must', 'believe', 'think', 'trust']);
/** Nouns that stand without an article unless it is a particular one: "war", "evil", "in winter", "at dawn". */
const BARE = new Set(
  'life death sickness plague fever pain profit loss war victory rebellion crime murder drought famine danger beauty honour evil joy grief hope desire truth fire poison medicine cloth dye perfume cheese spice fur metal ore tax winter summer autumn springtime dawn noon night old-age number stone grass oak pine cedar birch willow'.split(' '),
);
/** Nouns that are known without having been mentioned: "in the evening". */
const KNOWN = new Set(['morning', 'evening']);
/** Nouns that are one word but many people. */
const MANY = new Set(['people']);

const verbOf = (id: ConceptId): VerbEnglish => {
  const base = id === 'be' ? BE : id === 'have' ? HAVE : (concept(id).en as VerbEnglish);
  const own = VERBS[id];
  return own ? { ...base, ...own, prep: { ...base.prep, ...own.prep } } : base;
};
const nounOf = (id: ConceptId): NounEnglish => {
  const base = concept(id).en as NounEnglish;
  const own = NOUNS[id];
  return own ? { ...base, ...own, prep: { ...base.prep, ...own.prep } } : base;
};

const BE: VerbEnglish = { s: 'be', third: 'is', past: 'was', pp: 'been', ing: 'being', first: 'am', pl: 'are', pastPl: 'were' };
const HAVE: VerbEnglish = { s: 'have', third: 'has', past: 'had', pp: 'had', ing: 'having' };
const DO: VerbEnglish = { s: 'do', third: 'does', past: 'did', pp: 'done', ing: 'doing' };

// ---------------------------------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------------------------------

const ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** "1342", "12,000". */
export function digits(n: number): string {
  const s = String(n);
  if (s.length < 5) return s;
  let out = '';
  for (let i = 0; i < s.length; i++) out += (i > 0 && (s.length - i) % 3 === 0 ? ',' : '') + s[i]!;
  return out;
}

/** In prose: words for what can be said in two or three of them, digits for the rest. */
export function words(n: number): string {
  if (n < 0 || !Number.isInteger(n)) return String(n);
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
  if (n < 1000 && n % 100 === 0) return n === 100 ? 'a hundred' : `${ONES[n / 100]} hundred`;
  if (n % 1000 === 0 && n <= 100000) return n === 1000 ? 'a thousand' : `${words(n / 1000)} thousand`;
  return digits(n);
}

const IRREGULAR: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

export function ordinalWord(n: number): string {
  if (n >= 100) {
    const last = n % 10;
    return digits(n) + (n % 100 > 10 && n % 100 < 14 ? 'th' : last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th');
  }
  const w = words(n);
  const cut = w.lastIndexOf('-') + 1;
  const tail = w.slice(cut);
  return w.slice(0, cut) + (IRREGULAR[tail] ?? (tail.endsWith('y') ? `${tail.slice(0, -1)}ieth` : `${tail}th`));
}

const article = (next: string): string => (/^(?:[aeiou]|hour|honest|heir|honour)/i.test(next) && !/^(?:one|ewe|eu|uni|use)/i.test(next) ? 'an' : 'a');

// ---------------------------------------------------------------------------------------------------------------------
// Things
// ---------------------------------------------------------------------------------------------------------------------

interface Env {
  names: Names;
  ctx: Context;
  /** Accounts and headings: numbers as digits. */
  digits: boolean;
  /** What a gap stands for: only its number and kind matter to the verb. */
  gap?: { plural: boolean; person: boolean };
}

type Place = 'clause' | 'pred' | 'appos' | 'item' | 'voc';

const PRONOUN: Record<string, [string, string, string, string]> = {
  // subject, object, before a noun, alone
  '1sg': ['I', 'me', 'my', 'mine'],
  '2sg': ['you', 'you', 'your', 'yours'],
  he: ['he', 'him', 'his', 'his'],
  she: ['she', 'her', 'her', 'hers'],
  it: ['it', 'it', 'its', 'its'],
  '1pl': ['we', 'us', 'our', 'ours'],
  '2pl': ['you', 'you', 'your', 'yours'],
  they: ['they', 'them', 'their', 'theirs'],
};

const sortOf = (id: ConceptId): Sort => concept(id).sort ?? 'thing';
const ALIVE = new Set<Sort>(['man', 'woman', 'person', 'god']);

/** The pronoun that takes up a noun phrase. */
function being(x: NP): Being {
  if (x.and?.length || isPlural(x)) return 'they';
  const h = x.head;
  if (h.t === 'pro') return h.sex === 'f' ? 'she' : h.sex === 'm' ? 'he' : 'he';
  if (h.t === 'name') return h.ref.t === 'person' || h.ref.t === 'small' || h.ref.t === 'deity' ? 'he' : 'it';
  if (h.t === 'c') {
    const s = sortOf(h.id);
    return s === 'woman' || h.id === 'goddess' ? 'she' : ALIVE.has(s) ? 'he' : 'it';
  }
  return 'he';
}

function pronoun(x: NP, env: Env): [string, string, string, string] {
  const h = x.head;
  if (h.t !== 'pro') throw new Error('not a pronoun');
  if (h.p !== 3) return PRONOUN[`${h.p}${x.num ?? 'sg'}`]!;
  if (x.num === 'pl') return PRONOUN['they']!;
  if (h.sex) return PRONOUN[h.sex === 'f' ? 'she' : 'he']!;
  // Without a hint it is a thing if there is one about, and in a text whether there is one or not: authors say of persons what they are.
  const near = env.ctx.around;
  if (near.includes('it')) return PRONOUN[env.ctx.goods ? 'they' : 'it']!;
  return PRONOUN[env.ctx.text ? 'it' : near.includes('he') ? 'he' : near.includes('she') ? 'she' : 'he']!;
}
/** Whether a thing that is one in the text is taken up as many. */
const goods = (x: NP, env: Env): boolean => x.head.t === 'pro' && x.head.p === 3 && x.num !== 'pl' && !x.head.sex && !x.dem && env.ctx.goods === true && env.ctx.around.includes('it');

/** Whether the noun stands in the plural (or the verb after it does). */
export function isPlural(x: NP): boolean {
  if (x.and?.length) return true;
  const h = x.head;
  switch (h.t) {
    case 'pro':
      return x.num === 'pl' && x.count !== 1;
    case 'name':
      return h.ref.t === 'people';
    case 'n':
      return h.n !== 1;
    case 'adj':
      return x.num !== 'sg';
    case 'gap':
      return false;
    case 'c': {
      const n = x.count;
      if (x.unit) return typeof n === 'number' ? n !== 1 : n === 'many' || n === 'few' || n === 'all' || (n === undefined && x.num === 'pl');
      const en = nounOf(h.id);
      if (en.plural || MANY.has(h.id)) return true;
      if (en.mass) return false;
      if (typeof n === 'number') return n !== 1;
      if (n === 'many' || n === 'few') return true;
      if (n === 'every') return false;
      return x.num === 'pl';
    }
  }
}

const isPro = (x: NP | undefined): boolean => x !== undefined && x.head.t === 'pro' && !x.appos && !x.rel && !x.and && !x.count && !x.dem;
const isAlive = (x: NP): boolean => (x.head.t === 'c' ? ALIVE.has(sortOf(x.head.id)) : x.head.t === 'name' ? x.head.ref.t === 'person' || x.head.ref.t === 'small' || x.head.ref.t === 'deity' : x.head.t !== 'n');

/** "Karu's", "my father's": short possessors of the living kind go before the noun, all others after it. */
function saxon(of: NP): boolean {
  if (of.appos || of.rel || of.and || of.adj || of.count || of.dem) return false;
  if (of.head.t === 'name') return of.head.ref.t === 'small';
  return of.head.t === 'c' && ALIVE.has(sortOf(of.head.id)) && of.of?.head.t === 'pro' && !of.unit;
}

const genitive = (s: string): string => (s.endsWith('s') ? `${s}'` : `${s}'s`);

function list(xs: readonly string[], word = 'and'): string {
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs[xs.length - 1]}`.replaceAll(`${HOLD},`, ',');
}

const join = (...xs: (string | undefined)[]): string => xs.filter((x) => x).join(' ');

function np(x: NP, env: Env, place: Place = 'clause', subject = false): string {
  const said = [one(x, env, place, subject), ...(x.and ?? []).map((y) => one(y, env, place, subject))];
  // "Brave and I": whoever speaks puts himself last.
  if (x.and?.length && x.head.t === 'pro' && x.head.p === 1 && x.num !== 'pl') said.push(said.shift()!);
  return list(said);
}

function one(x: NP, env: Env, place: Place, subject: boolean): string {
  const h = x.head;
  switch (h.t) {
    case 'pro':
      return company(x, env, proWord(x, env, subject));
    case 'gap':
      return '';
    case 'n':
      return env.digits ? digits(h.n) : words(h.n);
    case 'name':
      return named(x, env, place);
    case 'adj': {
      const word = (concept(h.id).en as AdjEnglish).s;
      const own = x.of?.head.t === 'pro' ? pronoun(x.of, env)[2] : x.count === 'many' || x.count === 'all' ? '' : 'the';
      const q = typeof x.count === 'string' ? x.count : x.count !== undefined ? number(x.count, env) : '';
      const of = x.of && x.of.head.t !== 'pro' ? `of ${np(x.of, env)}` : '';
      // "Orun, beloved of Hadad", "Orun the wise".
      if (place === 'appos' && x.num === 'sg' && x.count === undefined) return company(x, env, join(of ? '' : own, word, of));
      return company(x, env, join(q === 'all' ? 'all the' : q, own, ...(x.adj ?? []).map(adjective), word, isPlural(x) ? '' : 'one', of));
    }
    case 'c':
      return noun(x, h.id, env, place);
  }
}

function proWord(x: NP, env: Env, subject: boolean): string {
  if (x.dem) return x.num === 'pl' ? (x.dem === 'this' ? 'these' : 'those') : x.dem;
  const forms = pronoun(x, env);
  if (x.count === 'all') return `all of ${forms[1]}`;
  if (typeof x.count === 'number') return `${number(x.count, env)} of ${forms[1]}`;
  return forms[subject || x.appos || x.rel ? 0 : 1]!;
}

const number = (n: number, env: Env): string => (env.digits ? digits(n) : words(n));
const adjective = (id: ConceptId): string => (concept(id).en as AdjEnglish).s;

function named(x: NP, env: Env, place: Place): string {
  const { ref } = x.head as { ref: NameRef };
  let word = env.names(ref);
  if (ref.t === 'month') word = env.digits || word.endsWith('-Month') ? word : `the month of ${word}`;
  if ((ref.t === 'people' || ref.t === 'landmark') && place !== 'voc') word = `the ${word}`;
  word = join(...(x.adj ?? []).map(adjective), word);
  if (x.of) word += ` of ${np(x.of, env)}`;
  return company(x, env, word);
}

/** What follows a noun, name or pronoun: appositions and a relative clause. */
function company(x: NP, env: Env, word: string): string {
  let out = word;
  const appos = x.appos ?? [];
  if (appos.length > 0) {
    const plain = appos.length === 1 && x.head.t === 'name' && simple(appos[0]!);
    if (plain) out += ` ${np(appos[0]!, env, 'appos')}`;
    else out += `, ${appos.map((a) => np(a, env, 'appos')).join(', ')}${HOLD}`;
    out = out.replaceAll(`${HOLD},`, ',');
  }
  if (x.rel) {
    // A clause about somebody known by name adds something; it does not pick him out.
    const extra = x.head.t === 'name' || (x.head.t === 'c' && x.of?.head.t === 'pro' && isAlive(x) && !isPlural(x) && x.def !== true);
    out = extra && !(x.rel.v === 'be' && x.rel.pred?.t === 'where') ? `${out.replace(new RegExp(`${HOLD}$`), '')}, ${relative(x, env)}${HOLD}` : `${out} ${relative(x, env)}`;
  }
  return out;
}

/** "Karu the merchant". */
const simple = (a: NP): boolean => (a.head.t === 'c' || (a.head.t === 'adj' && a.num === 'sg')) && !a.of && !a.adj && !a.rel && !a.count && !a.appos && !a.and && a.def !== false;

function noun(x: NP, id: ConceptId, env: Env, place: Place): string {
  const { ctx } = env;
  // "The month of Horse-Month" says it twice.
  if (id === 'month' && x.of?.head.t === 'name' && x.of.head.ref.t === 'month' && env.names(x.of.head.ref).endsWith('-Month')) return env.names(x.of.head.ref);
  // Lines of a list: "Witness: Karu", "Remainder: 20 measures of grain".
  if (place === 'item' && x.appos && x.count === undefined && (id === 'witness' || x.appos.every((a) => a.count !== undefined)))
    return `${noun({ ...x, appos: undefined }, id, env, place)}: ${list(x.appos.map((a) => np(a, env, 'item')))}`;
  const en = nounOf(id);
  const plural = isPlural(x);
  const q = x.count;
  const adj = (x.adj ?? []).map(adjective).join(' ');
  const mass = en.mass === true && !x.unit;

  // The noun itself, with its measure.
  let core: string;
  if (x.unit) {
    const u = nounOf(x.unit);
    const many = isPlural({ ...x, and: undefined });
    const stuff = en.mass || en.plural || x.unit === 'piece' || x.unit === 'acre' ? en.s : (en.p ?? en.s);
    core = `${many ? (u.p ?? u.s) : u.s} of ${join(adj, stuff)}`;
  } else {
    // One people is many persons, and still one people.
    const form = plural && (x.and === undefined || isPlural({ ...x, and: undefined })) && !(MANY.has(id) && x.num !== 'pl') ? (en.p ?? en.s) : en.s;
    core = join(adj, form);
  }

  // Possessor: before the noun or after it.
  let before = '';
  let after = '';
  const of = x.of;
  let owned = false;
  if (of) {
    if (of.head.t === 'gap') before = 'whose';
    else if (isPro(of)) {
      const forms = pronoun(of, env);
      if (x.dem || x.def === false) after = `of ${forms[3]}`;
      else before = forms[2];
    } else if (saxon(of) && place !== 'appos' && place !== 'item' && !CALENDAR.has(id) && x.def !== false && !x.dem) before = genitive(np(of, env));
    else after = `of ${np(of, env)}`;
    owned = before === '';
  }

  // "Six of them": not "their six people".
  if ((id === 'person' || id === 'cubit' || id === 'acre') && typeof x.count === 'number' && of && isPro(of) && !x.rel && !x.adj && !x.unit) return `${number(x.count, env)}${id === 'person' ? '' : ` ${core}`} of ${pronoun(of, env)[1]}`;

  // Somebody or something with a name: "the river Tamur", "my brother Karu", "King Orun".
  const calls = (a: NP): boolean => a.head.t === 'name' && !(place === 'item' && typeof x.count === 'number');
  const names = (x.appos ?? []).filter(calls);
  const rest = (x.appos ?? []).filter((a) => !calls(a));
  let calling = '';
  if (names.length === 1) {
    const ref = (names[0]!.head as { ref: NameRef }).ref;
    const bare = names[0]!;
    const name = ref.t === 'people' || ref.t === 'landmark' || ref.t === 'month' ? env.names(ref) : one({ ...bare }, env, 'appos', false);
    if (STYLE.has(id) && !of && !x.dem && !adj && q === undefined) return company({ ...x, appos: rest.length ? rest : undefined }, env, `${core[0]!.toUpperCase()}${core.slice(1)} ${name}`);
    calling = ref.t === 'settlement' || ref.t === 'polity' || ref.t === 'month' || ref.t === 'people' ? `of ${name}` : name;
  }

  // Which one?
  const known = x.def === true || concept(id).unique === true || (x.def === undefined && KNOWN.has(id) && q === undefined) || (x.def === undefined && calling !== '');
  let det = '';
  if (x.dem) det = plural ? (x.dem === 'this' ? 'these' : 'those') : x.dem;
  else if (before) det = before;
  else if (place === 'voc') det = '';
  else if (place === 'appos') det = x.def === false ? (plural || mass ? '' : 'a?') : (of && !known) || (q !== undefined && x.def !== true) ? '' : OFFICE.has(id) && of ? '' : 'the';
  else if (place === 'item') det = x.def === true ? 'the' : x.def === false && !plural && !mass ? 'a?' : '';
  else if (known) det = 'the';
  else if (x.def === false) det = plural || mass ? '' : 'a?';
  else if (owned) det = q === undefined || typeof q === 'string' ? 'the' : '';
  else if (plural || mass || en.plural) det = '';
  else if (BARE.has(id) && !adj && !x.rel && !x.unit && q === undefined && x.ord === undefined) det = '';
  else if (place === 'pred' && OFFICE.has(id)) det = '';
  else if (q === undefined && !x.unit && !x.ord && ctx.mentioned.has(id)) det = 'the';
  else det = 'a?';
  if (x.ord !== undefined && det === 'a?') det = 'the';

  let ord = '';
  if (x.ord !== undefined) {
    if (CALENDAR.has(id) && (env.digits || (id === 'year' && x.ord > 40 && !of))) return company(x, env, join(`${en.s} ${x.ord}`, after || (before ? `(${before})` : '')));
    ord = ordinalWord(x.ord);
  }

  // How many?
  let out: string;
  if (q === undefined) out = lead(det, join(ord, core));
  else if (typeof q === 'number') out = join(det === 'a?' ? '' : det, ord, id === 'side' ? words(q) : number(q, env), core);
  else {
    const fixed = det === 'a?' ? '' : det;
    switch (q) {
      case 'all':
        out = plural || mass || !fixed ? join('all', fixed, core) : id === 'land' || id === 'world' || id === 'night' || id === 'day' ? join('all', fixed, core) : join(fixed, 'whole', core);
        break;
      case 'many':
        out = join(fixed && before ? fixed : '', mass ? 'much' : 'many', core);
        break;
      case 'few':
        out = join(fixed && before ? fixed : '', mass ? 'little' : 'few', core);
        break;
      case 'every':
        out = id === 'person' && !adj ? 'everyone' : id === 'thing' && !adj ? 'everything' : join('every', core);
        break;
      case 'no':
        out = id === 'person' && !adj && !plural ? 'no one' : id === 'thing' && !adj ? 'nothing' : join('no', core);
        break;
      case 'other':
        out = fixed ? join(fixed, 'other', core) : plural || mass ? join('other', core) : `another ${core}`;
        break;
      case 'half':
        out = fixed ? join(before ? 'half of' : 'half', fixed, core) : `half ${lead(mass ? '' : 'a?', core)}`;
        break;
    }
  }
  out = join(out, calling, after);
  if (place === 'clause' || place === 'pred') if (!plural && !mass && q === undefined && !x.unit) ctx.mentioned.add(id);
  return company({ ...x, appos: rest.length ? rest : undefined }, env, out);
}

const lead = (det: string, core: string): string => (det === 'a?' ? `${article(core)} ${core}` : join(det, core));

// ---------------------------------------------------------------------------------------------------------------------
// Relative clauses
// ---------------------------------------------------------------------------------------------------------------------

const isGap = (x: NP | undefined): boolean => x?.head.t === 'gap';

function relative(x: NP, env: Env): string {
  // "Everyone who erases my name" is somebody of days to come, but English says so in the present.
  const rel: Clause = x.count === 'every' && x.rel!.tense === 'fut' ? { ...x.rel!, tense: 'pres' } : x.rel!;
  const person = isAlive(x) || (x.head.t === 'c' && sortOf(x.head.id) === 'group' && !['town', 'village'].includes(x.head.id)) || (x.head.t === 'name' && x.head.ref.t === 'people');
  const plural = isPlural({ ...x, and: undefined });
  const inner: Env = { ...env, gap: { plural, person } };
  const who = person ? 'who' : 'that';
  const subject = rel.voice === 'pass' ? rel.p : rel.voice === 'caus' ? rel.causer : (rel.a ?? rel.s);
  // "The hand under the table" rather than "the hand that is under the table".
  if (isGap(subject) && rel.v === 'be' && rel.pred?.t === 'where' && x.head.t === 'c' && !rel.neg && rel.tense !== 'past' && !rel.adv && !rel.sub) return join(oblique(rel.pred.at, rel, env), ...(rel.obl ?? []).map((o) => oblique(o, rel, env)));
  if (isGap(subject)) return clause(rel, inner, { kind: 'rel', subject: x.head.t === 'pro' && x.head.p !== 3 ? 'who' : who, agree: x.head.t === 'pro' ? x : undefined });
  const named = x.head.t === 'name';
  const object = person ? 'whom' : named ? 'which' : 'that';
  // "whose name he erased": the possessed noun comes to the front.
  for (const key of ['p', 's', 'a'] as const) {
    const part = rel[key];
    if (part && isGap(part.of)) {
      if (part === subject) return clause(rel, inner, { kind: 'rel' });
      return `${np(part, inner)} ${clause({ ...rel, [key]: undefined }, inner, { kind: 'rel' })}`;
    }
  }
  const k = (rel.obl ?? []).findIndex((o) => isGap(o.np));
  if (k >= 0) {
    const o = rel.obl![k]!;
    const without: Clause = { ...rel, obl: rel.obl!.filter((_, i) => i !== k) };
    const id = x.head.t === 'c' ? x.head.id : '';
    const place = ['place', 'time'].includes(id ? sortOf(id) : '') || x.head.t === 'name';
    if (o.role === 'at' && place) return `where ${clause(without, inner, { kind: 'rel' })}`;
    const prep = verbOf(rel.v).prep?.[o.role] ?? (id ? nounOf(id).prep?.[o.role] : undefined) ?? DEFAULT_PREP[o.role];
    return `${join(prep, person ? 'whom' : 'which')} ${clause(without, inner, { kind: 'rel' })}`;
  }
  if (isGap(rel.r)) return `${join(verbOf(rel.v).prep?.r ?? 'to', 'whom')} ${clause({ ...rel, r: undefined }, inner, { kind: 'rel' })}`;
  return `${object} ${clause(rel, inner, { kind: 'rel' })}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Clauses
// ---------------------------------------------------------------------------------------------------------------------

interface How {
  kind: 'main' | 'sub' | 'rel' | 'comp';
  /** Subject already known as a word: "who". */
  subject?: string;
  /** What the verb agrees with if that is not in the clause. */
  agree?: NP;
  /** A second verb of the same subject: leave out what was said. */
  drop?: 'subject' | 'subject-aux';
  /** Reported in the past: tenses move back. */
  back?: boolean;
  /** Purpose clause: "so that he may". */
  purpose?: 'may' | 'might';
  /** Infinitive without subject. */
  bare?: 'to' | 'bare';
  /** A sentence stands before it already, so that nothing else should. */
  led?: boolean;
}

interface Group {
  aux: string[];
  neg: boolean;
  main: string;
  /** The auxiliary is the verb itself: "you see and are silent" cannot do without it. */
  own?: boolean;
}

type Agree = { p: 1 | 2 | 3; plural: boolean };

function finite(v: VerbEnglish, past: boolean, g: Agree): string {
  if (v.first !== undefined) {
    if (past) return g.plural || g.p === 2 ? v.pastPl! : v.past;
    return g.plural || g.p === 2 ? v.pl! : g.p === 1 ? v.first : v.third;
  }
  return past ? v.past : g.p === 3 && !g.plural ? v.third : v.s;
}

/** Auxiliaries and the main verb. `c` gives tense, aspect, mood and polarity, `v` the verb in English. */
function group(c: Clause, v: VerbEnglish, g: Agree, how: How, passive: boolean, asks: boolean): Group {
  const isBe = v.s === 'be' || v.s.startsWith('be ');
  const neg = c.neg === true;
  const chain: { v: VerbEnglish; form: 'pp' | 'ing' | 'base' }[] = [];
  let main = v;
  let form: 'finite' | 'pp' | 'ing' | 'base' = 'finite';
  // From left to right each auxiliary dictates the form of its neighbour.
  const push = (w: VerbEnglish, next: 'pp' | 'ing' | 'base'): void => void chain.push({ v: w, form: next });
  let modal = '';
  let past = c.tense === 'past';
  const mood = c.mood ?? 'ind';
  const done = c.aspect === 'done';
  if (how.bare) modal = '-';
  else if (mood === 'opt') modal = 'may';
  else if (how.purpose) modal = how.purpose;
  else if (c.tense === 'fut') modal = how.back ? 'would' : 'will';
  if (how.back && c.tense !== 'fut') {
    // "said that the god was angry", "said that the river had risen"
    if (past && !STATES.has(c.v)) push(HAVE, 'pp');
    past = true;
  } else if (done && (past || c.tense === 'pres' || c.tense === undefined)) {
    push(HAVE, 'pp');
    past = how.kind === 'sub' && c.tense === 'past';
  } else if (done && modal) push(HAVE, 'pp');
  if (c.aspect === 'ongoing' && !isBe) push(BE, 'ing');
  if (passive) push(BE, 'pp');
  const habit = c.aspect === 'habitual' && past && !neg && !modal && chain.length === 0 && !asks;
  if (habit) return { aux: ['used to'], neg: false, main: main.s };

  if (main.modal) {
    // can, must: no "do", and other verbs for the tenses they lack.
    if (modal && modal !== '-') return { aux: [modal], neg, main: main.inf! };
    if (modal === '-') return { aux: [], neg, main: main.inf! };
    if (chain.length > 0) return { aux: [finite(HAVE, past, g)], neg, main: main.pp };
    if (past && main.past.includes(' ')) return neg || asks ? { aux: ['did'], neg, main: main.inf! } : { aux: [], neg, main: main.past };
    return { aux: [past ? main.past : main.s], neg, main: '' };
  }

  const aux: string[] = [];
  if (modal && modal !== '-') {
    aux.push(modal);
    form = 'base';
  } else if (modal === '-') form = 'base';
  const shape = (w: VerbEnglish): string => (form === 'finite' ? finite(w, past, g) : form === 'base' ? w.s : form === 'pp' ? w.pp : w.ing);
  for (const x of chain) {
    aux.push(shape(x.v));
    form = x.form;
  }
  if (aux.length === 0 && form === 'finite') {
    if (isBe) {
      const [first, ...others] = finite(main, past, g).split(' ');
      return { aux: [first!], neg, main: others.join(' '), own: true };
    }
    if (neg || asks) return { aux: [finite(DO, past, g)], neg, main: main.s };
  }
  return { aux, neg, main: shape(main) };
}

const agreeing = (x: NP | undefined, env: Env): Agree => {
  if (!x) return { p: 3, plural: false };
  if (x.head.t === 'gap') return { p: 3, plural: env.gap?.plural ?? false };
  if (x.and?.length) return { p: 3, plural: true };
  if (x.head.t === 'pro' && !x.count) return { p: x.dem ? 3 : x.head.p, plural: x.num === 'pl' || goods(x, env) };
  return { p: 3, plural: isPlural(x) };
};

const same = (x: NP | undefined, y: NP | undefined): boolean => x !== undefined && y !== undefined && JSON.stringify(x) === JSON.stringify(y);

function subjectOf(c: Clause): NP | undefined {
  if (c.voice === 'pass') return c.p ?? c.r ?? c.s;
  if (c.voice === 'caus') return c.causer;
  return c.a ?? c.s;
}

/** The living come to mind first when somebody says "he". */
function remember(x: NP | undefined, env: Env): void {
  if (!x || x.head.t === 'gap' || (x.head.t === 'pro' && !x.dem)) return;
  if (!x.unit && typeof x.count === 'number' && x.count !== 1) return;
  const b = x.unit ? 'it' : being(x);
  if (b === 'it') env.ctx.goods = x.unit !== undefined && x.head.t === 'c' && !nounOf(x.head.id).mass;
  const { around } = env.ctx;
  const at = around.indexOf(b);
  if (at >= 0) around.splice(at, 1);
  around.push(b);
}

/** "One evening she came" needs no preposition. */
const ONCE = new Set(['day', 'night', 'morning', 'evening']);

function oblique(o: Oblique, c: Clause, env: Env, compared = false): string {
  const id = o.np.head.t === 'c' ? o.np.head.id : undefined;
  const unit = o.np.unit;
  let prep = verbOf(c.v).prep?.[o.role];
  if (prep === undefined && id && !unit) prep = nounOf(id).prep?.[o.role];
  if (prep === undefined) prep = DEFAULT_PREP[o.role];
  if (o.role === 'like' && compared) prep = 'than';
  // "Went home", "is at home": nobody goes to a home of his own.
  if (id === 'home' && (o.role === 'at' || o.role === 'to') && !o.np.adj && !o.np.dem && !o.np.rel && (!o.np.of || (isPro(o.np.of) && o.role === 'to'))) return o.role === 'at' ? 'at home' : 'home';
  if (o.role === 'at' && id === 'home' && o.np.of) prep = 'in';
  if (o.role === 'as' && id && (OFFICE.has(id) || c.v === 'call') && !o.np.of && o.np.def === undefined && !o.np.adj) return join(prep, nounOf(id).s);
  if (o.role === 'in-time' && (id === 'night' || (id === 'day' && o.np.def)) && !o.np.of && !o.np.adj && !o.np.dem && !o.np.rel && o.np.count === undefined && o.np.ord === undefined && o.np.num !== 'pl') return id === 'night' ? 'at night' : 'by day';
  if (o.role === 'in-time' && (o.np.head.t === 'name' || (id === 'day' && o.np.num === 'pl'))) prep = 'in';
  // "Every evening", "this year", "last year" need no preposition.
  if (o.role === 'in-time' && (o.np.count === 'every' || (o.np.count === 1 && id && ONCE.has(id) && !o.np.of) || (o.np.dem === 'this' && id !== 'day') || (o.np.adj?.includes('last') && !o.np.of && !o.np.rel))) return np({ ...o.np, ...(o.np.adj?.includes('last') ? { def: undefined, num: 'pl' } : {}) }, env).replace(/^last (\w+?)s$/, 'last $1');
  if (o.role === 'by' && prep === '') prep = 'by';
  return join(prep, np(o.np, env));
}

/** Everything after the verb: what is given, to whom, where, how. */
function objects(c: Clause, env: Env, main: string): string {
  const v = verbOf(c.v);
  const split = main.indexOf(' ');
  const rPrep = v.prep?.r ?? 'to';
  const pPrep = v.prep?.p ?? '';
  const p = c.voice === 'pass' ? undefined : c.p;
  const r = c.r && !isGap(c.r) ? c.r : undefined;
  if (!p || isGap(p)) return r ? join(main, rPrep, np(r, env)) : main;
  const what = join(pPrep, np(p, env));
  const verb = split > 0 && isPro(p) && !pPrep ? `${main.slice(0, split)} ${what} ${main.slice(split + 1)}` : `${main} ${what}`;
  if (!r) return verb;
  const heavy = p.rel !== undefined || (p.and?.length ?? 0) > 1 || p.appos !== undefined;
  // Two weighty things one after the other cannot be told apart without a "to".
  const both = heavy && (r.appos !== undefined || r.rel !== undefined);
  if ((DOUBLE.has(c.v) || rPrep === '') && !isPro(p) && split < 0 && (isPro(r) || (heavy && !both) || rPrep === '')) return join(main, np(r, env), what);
  return join(verb, rPrep, np(r, env));
}

function clause(c: Clause, env: Env, how: How): string {
  const passive = c.voice === 'pass' || (!c.a && !c.s && c.p !== undefined && c.mood !== 'imp' && c.mood !== 'proh' && !how.subject && !how.drop && !how.bare && c.v !== 'be');
  let subject = passive ? (c.p ?? c.r ?? c.s) : subjectOf(c);
  let rest = c;
  const agent = c.obl?.find((o) => o.role === 'by');
  if (passive && c.a) {
    // "May the name of everyone who erases my name be erased": the doer is taken up in what suffers.
    if (c.p?.of?.head.t === 'pro' && c.p.of.head.p === 3 && !agent) subject = { ...c.p, of: c.a };
    else if (!agent) rest = { ...c, obl: [...(c.obl ?? []), { role: 'by', np: c.a }] };
  }
  const isQuestion = c.mood === 'q';
  const wants = c.ask;
  // In a story it is "The girl said:", and the "thus" is in the colon.
  const adverbs = (c.adv ?? []).filter((id) => !(id === 'thus' && c.tense === 'past' && opensSpeech(c))).map((id) => ({ id, en: { ...(concept(id).en as AdvEnglish), ...ADVERBS[id] } }));
  const starts = adverbs.filter((a) => a.en.at === 'start').map((a) => a.en.s);
  const mids = adverbs.filter((a) => a.en.at === 'mid' && a.id !== 'not-yet').map((a) => a.en.s);
  const near = adverbs.filter((a) => a.en.at === 'end' && CLOSE.has(a.id)).map((a) => a.en.s);
  const ends = adverbs.filter((a) => a.en.at === 'end' && !CLOSE.has(a.id)).map((a) => a.en.s);
  let now = rest;
  if (adverbs.some((a) => a.id === 'not-yet')) {
    now = { ...rest, neg: true };
    mids.unshift('yet');
  }

  // "Thus says Karu:"
  if (adverbs.some((a) => a.id === 'thus') && (c.v === 'say' || c.v === 'speak') && !c.comp && subject && how.kind === 'main' && !isQuestion && (c.mood ?? 'ind') === 'ind')
    return `thus ${group(now, verbOf(c.v), agreeing(subject, env), how, false, false).main} ${np(subject, env, 'clause', true)}${c.r ? ` to ${np(c.r, env)}` : ''}`;

  // Subordinate clauses that go first; pronouns after them look back to them.
  const subs = c.sub ?? [];
  const front = how.kind === 'main' && !how.drop && !how.led ? subs.find((x) => FIRST.has(x.link)) : undefined;
  let head = '';
  if (front) head = `${linked(front, c, env)}, `;
  const tailSubs = subs.filter((x) => x !== front);

  // Obliques of time go first in a plain statement.
  const obl = (now.obl ?? []).filter((o) => !isGap(o.np));
  let early = '';
  const declarative = how.kind === 'main' && !isQuestion && (c.mood ?? 'ind') === 'ind' && !front && !how.drop && !how.led;
  const times = obl.filter((o) => o.role === 'in-time');
  // A full date is too heavy to stand in front.
  const timely = declarative && (times.length === 1 || (times.length > 1 && times[0]!.np.head.t === 'c' && times[0]!.np.head.id === 'year')) ? times[0] : undefined;
  if (timely) early = oblique(timely, c, env);
  const later = obl.filter((o) => o !== timely);

  // What is asked for.
  let asked = '';
  let askedSubject = false;
  if (isQuestion && wants) {
    if (wants === 'who' || wants === 'what') {
      const open = (x: NP | undefined): boolean => x === undefined || (x.head.t === 'pro' && x.head.p === 3 && !x.dem);
      askedSubject = open(subject) && !(wants === 'what' && subject !== undefined);
      if (wants === 'what' && c.v === 'be' && !c.pred) askedSubject = false;
      asked = wants === 'who' && !askedSubject && c.v !== 'be' ? 'whom' : wants;
      if (!askedSubject) {
        const id = c.p && open(c.p) ? 'p' : c.r && open(c.r) ? 'r' : undefined;
        if (id) now = { ...now, [id]: undefined };
      } else subject = undefined;
    } else if (wants === 'how-many') {
      const key = c.p ? 'p' : c.s ? 's' : 'a';
      const x = c[key]!;
      const id = x.head.t === 'c' ? x.head.id : 'thing';
      const mass = nounOf(id).mass && !x.unit;
      asked = `how ${mass ? 'much' : 'many'} ${np({ ...x, num: 'pl', count: undefined, def: false, of: undefined }, env)}`;
      if (key === 'p') now = { ...now, p: undefined };
      else askedSubject = true;
    } else asked = wants;
  }

  // "There is no grain in the house."
  const where = c.pred && c.pred.t === 'where' ? c.pred.at : undefined;
  const vague = (x: NP | undefined): boolean =>
    x !== undefined && x.head.t === 'c' && x.def !== true && !x.of && !x.dem && !(x.def === undefined && env.ctx.mentioned.has(x.head.id) && x.count === undefined);
  const there = c.v === 'be' && vague(subject) && (where !== undefined || c.pred === undefined) && !how.subject;

  const agree = askedSubject ? (wants === 'how-many' ? { p: 3 as const, plural: !asked.startsWith('how much') } : agreeing(undefined, env)) : agreeing(how.agree ?? subject, env);
  let v = verbOf(c.v);
  let cause: NP | undefined;
  if (c.voice === 'caus') {
    cause = c.a ?? c.s;
    v = verbOf('make');
  }
  const command = c.mood === 'imp' || c.mood === 'proh';
  const asksAux = isQuestion && !askedSubject && how.kind === 'main';
  let g: Group;
  let opening = '';
  if (command) {
    const no = c.mood === 'proh' || c.neg === true;
    const third = subject && !(subject.head.t === 'pro' && subject.head.p === 2);
    if (third) opening = `let ${np(subject!, env)}${no ? ' not' : ''}`;
    g = { aux: third || !no ? [] : ['do'], neg: !third && no, main: v.modal ? v.inf! : v.s };
    subject = undefined;
  } else if (c.mood === 'opt' && subject?.head.t === 'pro' && subject.head.p === 1 && subject.num === 'pl') {
    opening = `let us${c.neg ? ' not' : ''}`;
    g = { aux: [], neg: false, main: v.s };
    subject = undefined;
  } else if (weather(c)) g = group(now, v, { p: 3, plural: false }, how, false, asksAux);
  else g = group(now, v, agree, how, passive, asksAux);

  const said = how.subject ?? (how.drop || how.bare ? '' : there ? 'there' : weather(c) ? 'it' : subject && !askedSubject ? np(subject, env, 'clause', true) : askedSubject ? asked : '');
  if (!how.drop) remember(subject, env);

  // The verb, its auxiliaries, "not" and the adverbs between them.
  const not = g.neg ? 'not' : '';
  let aux = how.drop === 'subject-aux' && !g.own ? [] : g.aux;
  let body: string;
  if (how.bare) body = join(not, how.bare === 'to' ? 'to' : '', ...mids, ...aux, g.main);
  else if (asksAux) {
    const [first = '', ...others] = aux;
    body = join(askedSubject ? '' : asked, first, said, not, ...mids, ...others, g.main);
  } else if (c.mood === 'opt' && aux[0] === 'may') body = join('may', said, not, ...mids, ...aux.slice(1), g.main);
  else {
    const [first = '', ...others] = aux;
    const verb = first === 'can' && not ? join('cannot', ...mids) : join(first, not, ...mids, ...others);
    // "Nobody knows what we did": inside another sentence the question word stands first and nothing is turned round.
    body = join(opening, askedSubject ? '' : asked, said, first ? verb : join(...mids), g.main);
  }
  if (opening && mids.length === 0) body = join(opening, g.main);

  // After the verb.
  let out: string;
  if (cause) {
    const inner = verbOf(c.v);
    out = join(body, np(cause, env), objects({ ...now, voice: undefined, a: undefined }, env, inner.s));
  } else if (c.v === 'be') {
    out = body;
    if (there) out = join(out, np(subject!, env));
    if (where) out = join(out, asked === 'where' ? '' : oblique(where, c, env));
    else if (c.pred?.t === 'adj') {
      const a = { ...(concept(c.pred.id).en as AdjEnglish), ...(ADJECTIVES[c.pred.id] ?? {}) };
      const d = c.pred.degree;
      out = join(out, d === 'more' ? (a.more ?? `more ${a.s}`) : d === 'most' ? (a.most ?? `most ${a.s}`) : d === 'very' ? `very ${a.pred ?? a.s}` : (a.pred ?? a.s));
    } else if (c.pred?.t === 'np') out = join(out, np(c.pred, env, 'pred', true));
  } else {
    // The verb's own string may have to open up for a pronoun: "burned it down".
    const at = body.lastIndexOf(g.main);
    out = g.main ? body.slice(0, at) + objects(now, env, g.main) : body;
  }
  remember(passive ? undefined : c.p, env);
  remember(c.r, env);
  const compared = c.pred?.t === 'adj' && c.pred.degree === 'more';
  out = join(out, ...near, ...later.map((o) => oblique(o, c, env, compared)), ...ends);
  if (c.comp) out = join(out, complement(c, c.comp, env));
  for (const x of tailSubs) out = `${out}${x.link === 'although' ? ',' : ''} ${linked(x, c, env)}`;

  if (how.kind === 'main' && !isQuestion && !env.ctx.hearsay && (c.evid === 'heard' || c.evid === 'guessed') && !env.ctx.told && !how.drop) out += `, ${c.evid === 'heard' ? 'they say' : 'it seems'}`;
  return `${head}${join(...starts, early, out)}`;
}

const weather = (c: Clause): boolean => !c.a && !c.s && !c.p && c.v !== 'be' && concept(c.v).frame === 'weather';

/** "When the river rose". What lies in the future stands in the present there. */
function linked(x: { link: Link; c: Clause }, main: Clause, env: Env): string {
  const { link } = x;
  if (link === 'so-that') {
    const how: How = { kind: 'sub', purpose: main.tense === 'past' ? 'might' : 'may' };
    return `so that ${clause({ ...x.c, tense: undefined, mood: undefined }, env, how)}`;
  }
  const c: Clause = x.c.tense === 'fut' && link !== 'because' && link !== 'although' && link !== 'as' ? { ...x.c, tense: 'pres' } : x.c;
  return `${link} ${clause(c, env, { kind: 'sub' })}`;
}

/** What is said, known, wanted or begun. */
function complement(c: Clause, comp: Clause, env: Env): string {
  const v = c.v === 'be' || c.v === 'have' ? undefined : verbOf(c.v);
  const who = subjectOf(c);
  const inner = subjectOf(comp);
  if (comp.mood === 'imp' || comp.mood === 'proh') return clause({ ...comp, mood: undefined, neg: comp.mood === 'proh' || comp.neg, a: undefined, s: undefined }, env, { kind: 'comp', bare: 'to' });
  const plain = v?.comp === 'to' || v?.comp === 'bare';
  if (plain) {
    // The one who is to act is named once: as the subject of both, or as the one who is ordered.
    const other = inner && !same(inner, who) && !same(inner, c.p) && !same(inner, c.r) && !(c.mood === 'imp' && inner.head.t === 'pro' && inner.head.p === 2 && inner.num !== 'pl');
    const body = clause({ ...comp, a: comp.voice === 'pass' || comp.voice === 'caus' ? comp.a : undefined, s: undefined, ...(comp.voice === 'pass' ? { p: undefined } : {}), tense: undefined }, env, { kind: 'comp', bare: v!.comp === 'to' ? 'to' : 'bare', drop: undefined });
    return join(other ? np(inner, env) : '', body);
  }
  // "If Karu says to his wife, 'You are not my wife'": the words that end a bond are words, not a report.
  if (c.v === 'say' && c.r && c.r.head.t !== 'pro' && comp.v === 'be' && inner?.head.t === 'pro' && inner.head.p === 2 && comp.pred?.t === 'np' && comp.pred.of?.head.t === 'pro' && comp.pred.of.head.p === 1) {
    const words_ = clause(comp, env, { kind: 'main' });
    return `, "${words_.charAt(0).toUpperCase()}${words_.slice(1)}"${HOLD}`;
  }
  const past = c.tense === 'past' && c.aspect !== 'done';
  if (comp.mood === 'q') return clause(comp.ask ? { ...comp } : { ...comp, mood: undefined }, env, { kind: 'comp', back: past }).replace(/^/, comp.ask ? '' : 'whether ');
  return `that ${clause(comp, env, { kind: 'comp', back: past })}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------------------------------------------------

/** Whether the second clause goes on about the first one's subject, so that it need not be named again. */
function goesOn(prev: Clause, next: Clause): boolean {
  const x = subjectOf(prev);
  const y = subjectOf(next);
  if (!x || !y) return false;
  if (same(x, y)) return true;
  if (y.head.t !== 'pro' || y.head.p !== 3 || y.dem || (x.head.t === 'pro' && x.head.p !== 3)) return false;
  if (isPlural(x) !== (y.num === 'pl')) return false;
  if (y.head.sex && x.head.t === 'c' && being(x) !== (y.head.sex === 'f' ? 'she' : 'he')) return false;
  // "Orun caught the thief and struck him" but "Orun struck the slave, and he died".
  const other = [prev.p, prev.r].some((o) => o !== undefined && o.head.t !== 'pro' && isAlive(o) && !isPlural(o));
  const object = [next.p, next.r, next.p?.of].some((o) => o?.head.t === 'pro' && o.head.p === 3);
  return !other || object;
}

/** Same tense, mood and voice: "will come and take". */
const alike = (a: Clause, b: Clause): boolean => a.tense === b.tense && a.aspect === b.aspect && (a.mood ?? 'ind') === (b.mood ?? 'ind') && !a.neg && !b.neg && (a.voice ?? 'act') === (b.voice ?? 'act') && !b.adv?.length && a.v !== 'be' && b.v !== 'be';

function sentence(u: Extract<Utterance, { t: 's' }>, env: Env): string {
  const { cs } = u;
  const word = u.join === 'or' ? 'or' : u.join === 'but' ? 'but' : 'and';
  const parts: { text: string; bound: boolean }[] = [];
  cs.forEach((c, i) => {
    const prev = cs[i - 1];
    const bound = prev !== undefined && c.mood !== 'q' && prev.mood !== 'q' && goesOn(prev, c) && !(c.sub ?? []).some((x) => FIRST.has(x.link));
    const commands = (c.mood === 'imp' || c.mood === 'proh') && prev !== undefined && prev.mood === c.mood;
    if (prev && (bound || commands) && word === 'and' && gapped(prev, c)) return void parts.push({ text: join(objects(c, env, '').trim(), ...(c.obl ?? []).map((o) => oblique(o, c, env))), bound: true });
    // "We count the fish, but we do not count the sons": a contrast wants its subject back.
    const against = bound && u.join === 'but' && prev.v === c.v;
    const how: How = bound && !commands && !against ? { kind: 'main', drop: alike(prev!, c) ? 'subject-aux' : 'subject' } : { kind: 'main' };
    if (against) return void parts.push({ text: clause(c, env, how), bound: false });
    if (bound && c.mood === 'opt') {
      if (!alike(prev!, c)) return void parts.push({ text: clause(c, env, { kind: 'main' }), bound: false });
    }
    if (u.join === 'then' && prev && !bound) parts.push({ text: `then ${clause(c, env, how)}`, bound: false });
    else parts.push({ text: clause(c, env, how), bound: bound || commands });
  });
  if (parts.length === 1) return parts[0]!.text;
  if (parts.slice(1).every((p) => p.bound)) return list(parts.map((p) => p.text), word).replaceAll(`${HOLD},`, ',');
  let out = parts[0]!.text;
  parts.slice(1).forEach((p, i) => {
    const last = i === parts.length - 2;
    const next = p.text;
    if (p.bound) out += `${last || word === 'but' ? ` ${word}` : ','} ${next}`;
    else out += `,${last || word !== 'and' ? ` ${word}` : ''} ${next}`;
  });
  return out;
}

/** "You gave an eye to the arrow and legs to the deer": the second clause can do without its verb. */
function gapped(a: Clause, b: Clause): boolean {
  const bare = (c: Clause): boolean => c.p !== undefined && !isPro(c.p) && !c.comp && !c.sub?.length && !c.adv?.length && !c.pred && (c.voice ?? 'act') === 'act';
  const roles = (c: Clause): string => (c.obl ?? []).map((o) => o.role).join();
  return a.v === b.v && bare(a) && bare(b) && alike(a, b) && (a.r === undefined) === (b.r === undefined) && (roles(a) === '' || roles(a) === roles(b));
}

const IN_TIME = (o: Oblique): boolean => o.role === 'in-time';

/** A line of an account, a heading, a date. */
function itemText(u: Extract<Utterance, { t: 'item' }>, env: Env): string {
  const obl = u.obl ?? [];
  const dates = obl.filter(IN_TIME).map((o) => np(o.np, env, 'item'));
  const others = obl.filter((o) => !IN_TIME(o));
  const holder = { t: 'clause', v: 'be' } as Clause;
  let out = u.np ? np(u.np, env, 'item') : '';
  others.forEach((o, i) => {
    const text = oblique(o, holder, env);
    const address = !u.np && i > 0;
    out = out ? `${out}${address ? ',' : ''} ${text}` : text;
  });
  if (dates.length > 0) out = out ? `${out}, ${dates.join(', ')}` : dates.join(', ');
  return out;
}

const SPEAKS = new Set(['say', 'speak', 'ask', 'answer', 'shout', 'write']);
/** Whether what is said follows as sentences of its own. */
const opensSpeech = (c: Clause): boolean => c.adv?.includes('thus') === true && SPEAKS.has(c.v) && !c.comp;

function finish(text: string, mark: string): string {
  let t = text.replaceAll(new RegExp(`${HOLD}+(?=\\s*$)`, 'g'), '').replaceAll(new RegExp(`${HOLD}+(?=[,.:;?])`, 'g'), '').replaceAll(new RegExp(`${HOLD}+`, 'g'), ',');
  t = t.replaceAll(/\s+/g, ' ').replaceAll(' ,', ',').replaceAll(/,+/g, ',').trim();
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}${mark}`;
}

/** One sentence, line or cry in English. `ctx` carries over from one to the next within a text. */
export function english(u: Utterance, names: Names, ctx: Context = newContext()): string {
  const env: Env = { names, ctx, digits: u.t === 'item' || u.t === 'sum' };
  switch (u.t) {
    case 's': {
      const text = sentence(u, env);
      ctx.told = u.cs.some((c) => c.evid === 'heard' || c.evid === 'guessed');
      // Who was spoken of a sentence ago is still at hand, who was spoken of before that is not.
      if (ctx.around.length > 2) ctx.around.splice(0, ctx.around.length - 2);
      const first = u.cs[0];
      const last = u.cs[u.cs.length - 1]!;
      return finish(text, last.mood === 'q' ? '?' : first && u.cs.length === 1 && opensSpeech(first) ? ':' : '.');
    }
    case 'item': {
      // A number by itself is there to be learnt.
      if (u.np?.head.t === 'n' && !u.obl) return finish(`${words(u.np.head.n)}: ${digits(u.np.head.n)}`, '.');
      const about = !u.np && u.obl?.length === 1 && u.obl[0]!.role === 'about';
      const text = itemText(u, about ? { ...env, digits: false } : env);
      for (const x of [...(u.obl ?? []).map((o) => o.np), u.np]) remember(x, env);
      // "Every king who erases my name," and what follows is the curse.
      const threat = u.np?.count === 'every' && u.np.rel !== undefined && !u.obl;
      return finish(text, about ? ':' : threat ? ',' : '.');
    }
    case 'sum':
      remember(u.np, env);
      return finish(`total: ${np(u.np, env, 'item')}`, '.');
    case 'voc':
      return finish(`O ${np(u.np, { ...env, digits: false }, 'voc')}`, ',');
    case 'cry': {
      const en = concept(u.id).en as CryEnglish;
      const prep: Preps | undefined = en.prep;
      return finish(u.to ? `${en.s} ${prep?.to ?? 'to'} ${np(u.to, { ...env, digits: false })}` : en.s, '.');
    }
    // Which signs they are, and whether they have names, only the script knows: the corpus puts them here.
    case 'signs':
      return `${rowName({ ...u.row, names: false })}.`;
  }
}

/** What a stretch of the row of signs is called, as long as nobody asks which signs stand in it. */
export function rowName(x: SignRow): string {
  if (x.beside !== undefined) return 'Row of signs, each with its fellow in the other script';
  if (x.times) return 'Row of signs, the first line over and over';
  return `Row of signs${x.names ? ', each with its name' : ''}${x.from > 0 ? ', from the middle' : ''}`;
}

/** A whole text, one English sentence per utterance. */
export function translate(us: readonly Utterance[], names: Names, hearsay = false): string[] {
  const ctx: Context = { ...newContext(hearsay), text: true };
  return us.map((u) => english(u, names, ctx));
}

/** A thing by itself, for titles and notes: "eleven sheep", "Karu, son of Tabal". */
export function phrase(x: NP, names: Names, place: 'item' | 'clause' = 'clause'): string {
  const text = np(x, { names, ctx: newContext(), digits: false }, place).replaceAll(new RegExp(`${HOLD}+(?=\\s*$)`, 'g'), '').replaceAll(HOLD, ',');
  return text.replaceAll(/\s+/g, ' ').trim();
}

