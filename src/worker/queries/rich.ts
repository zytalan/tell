/**
 * Text with things in it. Sentences are put together in the worker, where the facts are; what they mention travels along
 * as a reference, so that the page can make a link of it.
 */
export type Kind = 'world' | 'people' | 'language' | 'word' | 'town' | 'state' | 'person' | 'war' | 'god' | 'event' | 'landmark' | 'script' | 'sign' | 'document';

export interface Ref {
  to: Kind;
  id: number;
  text: string;
  /** What a name says in the language it was made in: "long well". */
  means?: string;
}

/** Phonetic notation inside a sentence. */
export interface Sound {
  ipa: string;
}

export type Bit = string | Ref | Sound;
export type Rich = Bit[];

/** Facts about one thing in the order in which one would tell them. Drawn by `src/ui/observatory/sheet.tsx`. */
export interface SheetModel {
  kind: Kind;
  id: number;
  title: string;
  /** How the name was said, in phonetic notation, and what it meant. */
  said?: string;
  means?: string;
  /** The first sentence says what the thing was. */
  opening: Rich[];
  parts: Part[];
  place?: Place;
  /** From when to when it was there: shown on the ruler of years. */
  life?: [from: number, to: number];
}

/** Where on the globe something is: a unit vector and the breadth in kilometres one wants to see. */
export interface Place {
  at: [number, number, number];
  km: number;
  /** Where it happened, for things that have no mark of their own on the map. */
  marks?: [number, number, number][];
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
  | { t: 'list'; head: string; rows: { left: string; text: Rich }[]; show: number }
  /** A quantity through the years, drawn as a line, with what bent it. */
  | { t: 'curve'; head: string; from: number; step: number; values: number[]; unit: string; marks: { year: number; text: string; event?: number }[] }
  /** Who held it when: stretches of time one after the other, drawn as a ruler. */
  | { t: 'spans'; head: string; from: number; to: number; rows: { from: number; to: number; ref?: Ref; text: string }[] }
  /** Parents above, children below. */
  | { t: 'kin'; head: string; parents: Ref[]; self: string; spouses: Ref[]; children: Ref[]; siblings: number }
  /** What led to a thing and what it led to. */
  | { t: 'chain'; head: string; links: Link[] };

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

export const plainText = (text: Rich): string => text.map((b) => (typeof b === 'string' ? b : isRef(b) ? b.text : b.ipa)).join('');

export { isRef };
