/**
 * The student's eye. Laid beside the drawings of a hundred kinds of things, as somebody would make them with this reed or
 * that brush, some signs are plainly a cow's head or a jar, and most are nothing one knows. That is all the eye says: which
 * things, how sure, and how likely it is nothing. It sees the same drawings a person at the table sees, and no numbers.
 *
 * How sure it is was measured on the signs of three worlds, whose pedigrees are known (docs/notes/desk.md): the odds of a
 * likeness fall with its distance as below, and what is said with 0.7 holds seven times in ten. A second gallery of
 * pictures worn for centuries was tried and did not help: wear goes its own way in every script.
 */
import { dexp } from '../kernel/index.ts';
import { describe, distance, type Look } from '../script/compare.ts';
import { PICT_NAMES, pictogram } from '../script/pictograms.ts';
import { asMadeWith } from '../script/tools.ts';
import type { Glyph, Tool } from '../script/types.ts';
import type { Support } from '../text/types.ts';
import { CONCEPTS } from '../tongue/concepts/index.ts';

export interface Likeness {
  /** Name of the drawing: "sheep", "jar". */
  thing: string;
  /** What it may stand for, as keys of the dictionary of meanings, the commonest first. */
  means: readonly string[];
  /** 0..1. */
  sure: number;
}

export interface Sight {
  /** The likeliest first. */
  things: Likeness[];
  /** How likely it is nothing the eye knows. */
  nothing: number;
}

const ALL: readonly Tool[] = ['reed-clay', 'point-clay', 'chisel', 'knife-wood', 'pen', 'brush', 'leaf-stylus'];
const THINGS = PICT_NAMES.filter((n) => pictogram(n) !== undefined);
const PLACE = new Map<string, number>(THINGS.map((n, i) => [n, i]));

/** Odds of a likeness at a distance: one in e less for each fortieth of the way, even with "nothing" at 0.32, and never quite certain. */
const STEEP = 40;
const EVEN = 0.32;
const MOST = 6;
/** Farther than this it does not matter how far. */
const FAR = 0.6;

const galleries = new Map<Tool, { thing: number; look: Look }[]>();

/** The drawings of all things as somebody makes them with one tool. Takes a third of a second the first time. */
function gallery(tool: Tool): { thing: number; look: Look }[] {
  let g = galleries.get(tool);
  if (!g) {
    g = THINGS.flatMap((name, thing) => {
      const p = pictogram(name)!;
      return [p.glyph, ...(p.variants ?? [])].map((x) => ({ thing, look: describe(asMadeWith(x, tool)) }));
    });
    galleries.set(tool, g);
  }
  return g;
}

let meanings: string[][] | undefined;

/** What a picture may mean: the thing itself first, then what else is shown by it, things before doings. */
export function meaningsOf(thing: string): readonly string[] {
  if (!meanings) {
    const by: { id: string; mark: number }[][] = THINGS.map(() => []);
    for (const c of CONCEPTS) {
      if (c.pict === undefined) continue;
      const name = PLACE.has(c.pict) ? c.pict : THINGS.find((n) => pictogram(n) === pictogram(c.pict!));
      if (name === undefined) continue;
      by[PLACE.get(name)!]!.push({ id: c.id, mark: (c.id === name ? 1e6 : 0) + (c.pos === 'n' ? 1e3 : 0) + c.freq });
    }
    meanings = by.map((l) => l.sort((a, b) => b.mark - a.mark || (a.id < b.id ? -1 : 1)).map((x) => x.id));
  }
  return meanings[PLACE.get(thing) ?? -1] ?? [];
}

/** What a thing was written with, as far as the thing itself tells. */
export function toolsFor(support: Support): readonly Tool[] {
  switch (support) {
    case 'tablet':
    case 'cylinder':
      return ['reed-clay', 'point-clay'];
    case 'potsherd':
    case 'vessel':
      return ['point-clay', 'pen', 'brush'];
    case 'papyrus':
    case 'skin':
      return ['pen', 'brush'];
    case 'leaf':
      return ['leaf-stylus'];
    case 'wood':
      return ['knife-wood', 'brush', 'pen'];
    default:
      return ['chisel', 'point-clay'];
  }
}

const mirrored = (g: Glyph): Glyph => ({ width: g.width, strokes: g.strokes.map((s) => ({ ...s, pts: s.pts.map((v, i) => (i % 2 === 0 ? g.width - v : v)) })) });

export interface SightOptions {
  /** What it may have been made with; anything, if left out. */
  tools?: readonly Tool[];
  /** So many times likelier than for a common sign that it is nothing one knows: below 1 where pictures are to be expected. */
  nothing?: number;
  /** How much a thing is to be expected here, 1 for the ordinary. */
  expect?: (thing: string) => number;
  most?: number;
}

/** What a sign looks like. Several drawings of the same sign are looked at together: what one hand spoils another has right. */
export function looksLike(sign: Glyph | readonly Glyph[], o: SightOptions = {}): Sight {
  const glyphs = ('strokes' in sign ? [sign] : sign).filter((g) => g.strokes.length > 0);
  if (glyphs.length === 0) return { things: [], nothing: 1 };
  const looks = glyphs.map((g) => [describe(g), describe(mirrored(g))] as const);
  const far = new Float64Array(THINGS.length).fill(1);
  for (const tool of o.tools ?? ALL)
    for (const { thing, look } of gallery(tool)) {
      let sum = 0;
      for (const [a, b] of looks) sum += Math.min(distance(a, look, FAR), distance(b, look, FAR));
      far[thing] = Math.min(far[thing]!, sum / looks.length);
    }
  const odds = Array.from(far, (d, i) => dexp(Math.min(MOST, STEEP * (EVEN - d))) * (o.expect?.(THINGS[i]!) ?? 1));
  const none = o.nothing ?? 1;
  const all = none + odds.reduce((a, b) => a + b, 0);
  const things = odds
    .map((x, i) => ({ thing: THINGS[i]!, sure: x / all }))
    .sort((a, b) => b.sure - a.sure || (a.thing < b.thing ? -1 : 1))
    .slice(0, o.most ?? 5)
    .filter((x) => x.sure > 0.01)
    .map((x) => ({ ...x, means: meaningsOf(x.thing) }));
  return { things, nothing: none / all };
}
