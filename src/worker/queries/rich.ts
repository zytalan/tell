/**
 * Text with things in it. Sentences are put together in the worker, where the facts are; what they mention travels along
 * as a reference, so that the page can make a link of it.
 */
export type Kind = 'world' | 'people' | 'language' | 'law' | 'word' | 'town' | 'state' | 'person' | 'war' | 'god' | 'event' | 'landmark' | 'script' | 'sign' | 'document';

export interface Ref {
  to: Kind;
  id: number;
  text: string;
  /** What a name says in the language it was made in: "long well". */
  means?: string;
  /** The word as segments (`Form`), where it stands by itself and can be listened to. */
  say?: string;
  /** A sign that stands for a whole word is called by its meaning, in small capitals as in the handbooks. */
  caps?: true;
  /** The map goes to this year with whoever follows it: for what belongs to one year, as a tablet does. */
  year?: number;
  /** The heading under which it is told, on a sheet that tells of much else before. */
  part?: string;
}

/** Phonetic notation inside a sentence. */
export interface Sound {
  ipa: string;
}

/** A form of some language that is quoted and has no page of its own: an ending, a sentence. */
export interface Cited {
  cite: string;
}

export type Bit = string | Ref | Sound | Cited;
export type Rich = Bit[];

/** Facts about one thing in the order in which one would tell them. Drawn by `src/ui/observatory/sheet.tsx`. */
export interface SheetModel {
  kind: Kind;
  id: number;
  title: string;
  /** How the name was said, in phonetic notation, and what it meant. */
  said?: string;
  means?: string;
  /** The end of the title is quoted from a language and stands in its letters. */
  cite?: string;
  /** The title is a word that can be listened to. */
  say?: string;
  /** The first sentence says what the thing was. */
  opening: Rich[];
  parts: Part[];
  place?: Place;
  /** What to outline on the map for things that have no outline of their own: the people that spoke a language. */
  outline?: number;
  /** From when to when it was there: shown on the ruler of years. */
  life?: [from: number, to: number];
}

/** Where on the globe something is: a unit vector and the breadth in kilometres one wants to see. */
export interface Place {
  at: [number, number, number];
  km: number;
  /** Where it happened, for things that have no mark of their own on the map. */
  marks?: [number, number, number][];
  /** Ways across the map: a word that went from people to people. */
  ways?: { from: [number, number, number]; to: [number, number, number] }[];
}

export interface Dated {
  year: number;
  /** The event behind the line, if there is one. */
  event?: number;
  text: Rich;
  /** 0..1, how much of a stir it made; only the greatest are shown at first. */
  weight: number;
}

export type Part =
  | { t: 'prose'; head?: string; text: Rich[] }
  /** Things that happened, in order. `show` of them are visible at first. */
  | { t: 'annals'; head: string; rows: Dated[]; show: number }
  /** Lines with something at their left that they are sorted by: a number, a share, a name. */
  | { t: 'list'; head: string; rows: ListRow[]; show: number; note?: Rich; /** Told one after the other, each with a title; or what lies in a mound, from the top down, beside a boring through it. */ as?: 'stories' | 'boring' }
  /** A quantity through the years, drawn as a line, with what bent it. */
  | { t: 'curve'; head: string; from: number; step: number; values: number[]; unit: string; marks: { year: number; text: string; event?: number }[] }
  /** Who held it when: stretches of time one after the other, drawn as a ruler. */
  | { t: 'spans'; head: string; from: number; to: number; rows: { from: number; to: number; ref?: Ref; text: string }[] }
  /** Parents above, children below. */
  | { t: 'kin'; head: string; parents: Ref[]; self: string; spouses: Ref[]; children: Ref[]; siblings: number }
  /** What led to a thing and what it led to. */
  | { t: 'chain'; head: string; links: Link[] }
  /** Languages as lines through time, each hanging from the one it came from. */
  | { t: 'lines'; head: string; from: number; to: number; rows: Line[]; text: Rich[] }
  /** The sounds of a language where they are made: consonants by place and manner, vowels by the place of the tongue. */
  | { t: 'sounds'; head: string; places: string[]; rows: { name: string; cells: Letter[][] }[]; vowels: (Letter & { height: number; back: number; round: boolean })[]; text: Rich[] }
  /** Sound laws in the order of time, each with a word that went through it. The last group is the language's own. */
  | { t: 'laws'; head: string; groups: { as: Ref; from: number; to: number; rows: LawRow[] }[] }
  /** The same meanings in several languages, side by side. */
  | { t: 'compare'; head: string; columns: { ref: Ref; note: string }[]; rows: { left: string; cells: (Beside | null)[] }[]; text: Rich[] }
  /** Sentences word by word. */
  | { t: 'gloss'; head: string; text: Rich[]; sentences: Sentence[] }
  /** One word taken apart, the shapes it can have, and where the endings come from. */
  | { t: 'endings'; head: string; text: Rich[]; apart?: Sentence; tables: { caption: Rich; columns: string[]; rows: { label: string; cells: string[] }[] }[]; origins: { left: string; text: Rich }[] }
  /** Ordinary words with their meanings; `all` says how to ask for the rest. */
  | { t: 'glossary'; head: string; words: Ref[]; all: { lect: number; year: number; count: number } }
  /** One word through time, from the top down: a thread for every sound. The last strand is the word itself. */
  | { t: 'path'; head: string; strands: PathStrand[]; text: Rich[] }
  /** The words of many languages under the sounds of the one they all go back to. */
  | { t: 'reflexes'; head: string; from: Ref; letters: string[]; rows: Reflex[]; show: number; text: Rich[] }
  /** The same signs at several times side by side. Where a column begins another script, it says which. */
  | { t: 'shapes'; head: string; columns: { year: number; tool: string; script?: Ref }[]; rows: { sign: Ref; first: string; glyphs: (Drawn | null)[] }[]; show: number; text: Rich[] }
  /** Signs with what they are read as. */
  | { t: 'signs'; head: string; groups: { name: string; signs: SignCell[] }[]; show: number; text: Rich[] }
  /** Figures: the signs that make them up, and a few numbers written with them. */
  | { t: 'figures'; head: string; units: { n: number; sign: Ref; glyph: Drawn }[]; samples: { n: string; glyphs: Drawn[] }[]; text: Rich[] }
  /** One sign from the first drawing to the last, with what happened to it. */
  | { t: 'strokes'; head: string; rows: SignStage[]; text: Rich[] }
  /** The thing a text is written on, to be turned under a lamp; asked for by itself, for it is large. */
  | { t: 'object'; doc: number; /** Breadth and height in millimetres. */ size: [number, number]; caption: Rich; note: string; /** Its writing goes round it. */ round: boolean }
  /** What a text says, sentence by sentence, and beside each what is not so. */
  | { t: 'says'; head: string; lines: SaidLine[]; text: Rich[] }
  /** The text as it stands on the object: line by line, word by word, sign by sign. */
  | { t: 'words'; head: string; doc: number; versions: { language: Ref; script: Ref; signs: Record<number, Drawn>; lines: TextWord[][] }[] }
  /** Texts in a list, by what they are and when they were written. */
  | { t: 'papers'; head: string; town: number; year: number; text: Rich[]; genres: { genre: string; name: string; count: number }[]; rows: Paper[] }
  /** Several things side by side, a column for each. */
  | { t: 'table'; head: string; columns: Rich[]; rows: { label: string; cells: Rich[] }[]; note?: Rich }
  /** What people wrote at the time: a few sentences out of the middle of a text, and below them whose they are. */
  | { t: 'voices'; head: string; text: Rich[]; rows: Voice[] }
  /** Signs in the order in which children learnt them, line by line, with what was said for each. */
  | { t: 'row'; head: string; text: Rich[]; lines: SungSign[][]; show: number }
  /** Something that is still said and no longer understood: every piece as it was when somebody last knew what it was, and what is left of it. */
  | { t: 'rhyme'; head: string; text: Rich[]; was: string; now: string; lines: Beat[][]; today: { words: { text: string; means?: Ref }[]; say: string[] }[]; after: Rich[] }
  /** Something that takes longer to find out: asked for by itself as soon as the sheet is there. For an object: how large such things usually are, so that room is kept for it. */
  | { t: 'later'; head: string; ask: Later; size?: [number, number] };

export interface ListRow {
  left: string;
  text: Rich;
  /** For a story: its title, which leads to where it is told in full. */
  title?: Ref;
  /** For what lies in a mound: its layers from the top down, with their thickness in metres and what they are made of. */
  beds?: { thick: number; soil: Soil }[];
  /** 0..1, for lists of which only what weighs most is shown at first. */
  weight?: number;
}
export type Soil = 'grass' | 'earth' | 'ash' | 'mud' | 'rubble' | 'sand' | 'ground';

export interface PathStrand {
  rows: PathRow[];
  /** Strands that run into this one. The sounds of its first row count theirs, one strand after the other. */
  joins: number[];
}

export interface PathRow {
  year: number;
  letters: Step[];
  /** Written out whole: where it begins and ends, and where it passes from one language to another. */
  full: boolean;
  /** Here it enters another language. */
  border?: Ref;
  /** The law that changed it, if that was it. */
  law?: number;
  word: string;
  say: string;
  /** What happened; `more` has room only on a wide sheet. */
  text: Rich;
  more?: Rich;
}

export interface Reflex {
  language: Ref;
  word: Ref;
  /** One cell for each sound of the old word, and one before and one behind them for what has no part in it. */
  cells: string[];
  /** The meaning, where it is another. */
  means?: string;
  how: 'own' | 'inherited' | 'borrowed';
}

/** What texts, and what is left of them, have something to say about: see `voices.ts`, `remains.ts` and `stories.ts`. */
export type Told = 'event' | 'war' | 'god' | 'person' | 'world' | 'town' | 'document';

/** Questions whose answer is more parts of a sheet. */
export type Later =
  | { query: 'grammar'; args: { lect: number; year: number } }
  | { query: 'signs'; args: { script: number; year: number } }
  | { query: 'papers'; args: { town: number; year: number } }
  | { query: 'standsIn'; args: { sign: number } }
  | { query: 'voices'; args: { about: Told; id: number } }
  | { query: 'relics'; args: { script?: number } }
  | { query: 'object' | 'wording'; args: { doc: number } }
  | { query: 'strokes'; args: { sign: number; year: number } };

export interface Voice {
  says: Rich;
  ref: Ref;
  year: number;
  /** "Clay tablet, Tufiure" */
  what: Rich;
}

export interface SungSign {
  ref: Ref;
  glyph: Drawn;
  /** Its name, where signs have names, or its sound, as it was said by then. */
  text: string;
  say: string;
}

/** One piece of a rhyme. Where several have grown together they stand side by side in `first`. */
export interface Beat {
  first: {
    /** For a sign. */
    ref?: Ref;
    glyph?: Drawn;
    /** For a number or a word: what it meant. */
    means?: string;
    text: string;
    say: string;
  }[];
  now?: { text: string; say: string };
  /** What children hear in it, and since when. */
  word?: { ref: Ref; since: number };
  /** The century by the end of which nobody said it any more. */
  lost?: number;
}

export interface SaidLine {
  text: Rich;
  /** The event it tells of. */
  event?: { id: number; year: number };
  /** What it says that is not so, or does not say, and what was the case. */
  flaws: { what: string; truth: Rich }[];
}

/** A word as somebody wrote it, with what can be said about it. */
export interface TextWord {
  signs: number[];
  /** What they were meant for, as the handbooks write it: sounds, whole words, things not read aloud, numbers. */
  read: { text: string; as: 'sound' | 'word' | 'class' | 'num' }[];
  form: string;
  say: string;
  parts: { form: string; gloss: string }[];
  /** A name, as we would write it; a link, if the chronicle knows whose it is. */
  name?: string | Ref;
  /** Where it stands on the object: from left and top, to right and bottom, in millimetres. */
  box: [number, number, number, number];
  /** The line on the object that begins with this word. */
  row?: number;
}

export interface Paper {
  ref: Ref;
  year: number;
  /** "clay tablet, a house" */
  what: string;
}

/** A sign as the tool left it, in a box 400 high: a shape to fill, or, with `pen`, a line of that breadth. */
export interface Drawn {
  width: number;
  d: string;
  pen?: number;
}

export interface SignCell {
  ref: Ref;
  glyph: Drawn;
  /** What it is read as: sounds in the letters of the handbooks, meanings, both or neither. */
  sounds: string;
  words: string;
  /** Where and when, for a sign that stands among those of other scripts. */
  note?: string;
}

export interface SignStage {
  year: number;
  glyph: Drawn;
  tool: string;
  /** Here it enters another script. */
  border?: Ref;
  text: Rich;
}

/** One language in a drawing of a family. */
export interface Line {
  ref: Ref;
  from: number;
  to: number;
  /** Row of the language it came from, -1 when that is not in the drawing. */
  up: number;
  /** `own`: the sheet is about this one; `line`: its forebears. */
  role: 'own' | 'line' | 'kin';
  /** What became of it: `given-up` for another language, `silent`, or still `spoken`. */
  end: 'given-up' | 'silent' | 'spoken';
}

export interface Letter {
  ipa: string;
  say: string;
}

export interface LawRow {
  year: number;
  name: string;
  /** Its own sheet: which words it went over, and who took it over. */
  law?: number;
  /** What it did, in a sentence. */
  gloss: string;
  /** The language it was taken over from, if it did not begin here. */
  from?: Ref;
  example?: { before: Step[]; after: Step[]; ref: Ref };
  /** The example is not the only word it went over. */
  others?: true;
}

/** One sound of a word that has gone through a change. */
export interface Step {
  ipa: string;
  /** The mark of stress stands before it: where it was, or because the accent has moved. */
  stress?: 'kept' | 'moved';
  /** Its place in the word as it was before; -1 for a sound that came in. */
  from: number;
  /** It is not what it was. */
  fresh: boolean;
  /** The vowel that bears the stress. */
  loud?: true;
}

/** A word in a comparison. */
export interface Beside {
  /** Several where the thing is said with several words: "five one" for six. */
  refs: Ref[];
  /** Of one origin with the word in the first column. */
  kin: boolean;
  loan: boolean;
}

export interface Sentence {
  words: { parts: { form: string; gloss: string }[]; say: string }[];
  english: Rich;
}

export interface Link {
  year: number;
  event: number;
  text: Rich;
  /** Steps away from the thing itself. */
  depth: number;
}

type Piece = string | number | Bit | Rich | undefined;

const isRef = (x: Bit): x is Ref => typeof x === 'object' && 'to' in x;

function join(bits: Rich): Rich {
  const out: Rich = [];
  for (const b of bits) {
    const last = out[out.length - 1];
    if (typeof b === 'string' && typeof last === 'string') out[out.length - 1] = last + b;
    else if (b !== '') out.push(b);
  }
  return out;
}

const flat = (x: Piece): Rich => (x === undefined ? [] : typeof x === 'number' ? [String(x)] : Array.isArray(x) ? x : [x]);

/** A sentence with references in it: rich`The ${people} burned ${town}.` */
export function rich(strings: TemplateStringsArray, ...pieces: Piece[]): Rich {
  const bits: Rich = [];
  strings.forEach((s, i) => {
    if (s) bits.push(s);
    bits.push(...flat(pieces[i]));
  });
  return join(bits);
}

export const glue = (...pieces: Piece[]): Rich => join(pieces.flatMap(flat));

/** "a", "a and b", "a, b and c". */
export function listed(items: readonly Piece[], and = 'and'): Rich {
  return join(items.flatMap((x, i) => [...(i === 0 ? [] : [i === items.length - 1 ? ` ${and} ` : ', ']), ...flat(x)]));
}

/** A sentence begins with a capital, unless a name does so already. */
export function capital(text: Rich): Rich {
  const [first, ...rest] = text;
  return typeof first === 'string' ? [first.charAt(0).toUpperCase() + first.slice(1), ...rest] : text;
}

export const plainText = (text: Rich): string => text.map((b) => (typeof b === 'string' ? b : isRef(b) ? b.text : 'cite' in b ? b.cite : b.ipa)).join('');

export { isRef };

/** How many sounds stand side by side where a word with all that runs into it is broadest. */
export function breadth(strands: readonly { rows: readonly { letters: readonly unknown[] }[]; joins: readonly number[] }[], k = strands.length - 1): number {
  const s = strands[k]!;
  return Math.max(...s.rows.map((r) => r.letters.length), s.joins.reduce((n, j) => n + breadth(strands, j), 0) + 1.2 * Math.max(0, s.joins.length - 1));
}
