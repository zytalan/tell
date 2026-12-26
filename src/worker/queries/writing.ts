/**
 * What can be told about signs and those who wrote them: how a sign was drawn in a year, what it was read as and why,
 * which older signs it comes from, and who wrote with a script when.
 */
import type { ConceptId } from '../../history/types.ts';
import { inForce, isAlive, readingsIn } from '../../script/draft.ts';
import { beziers, outline } from '../../script/draw.ts';
import { pictogram } from '../../script/pictograms.ts';
import { renderHints } from '../../script/tools.ts';
import type { Glyph, Script, Sign, SignReading, Tool } from '../../script/types.ts';
import { usersOf, type Users } from '../../script/users.ts';
import { concept, hasConcept } from '../../tongue/concepts/index.ts';
import type { World } from '../../world.ts';
import { an } from './prose.ts';
import type { Quiet } from './query.ts';
import type { Drawn } from './rich.ts';
import { gloss } from './teller.ts';

// ---------------------------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------------------------

/** Height of the box of a sign in the units of `Drawn`: whole numbers are fine enough for a sign as large as a hand. */
const BOX = 400;

/** Path data in whole numbers, each point told from the one before: a script of three hundred signs has to stay light. */
class Trace {
  d = '';
  private x = 0;
  private y = 0;

  private step(x: number, y: number): string {
    const [dx, dy] = [Math.round(x) - this.x, Math.round(y) - this.y];
    return `${dx}${dy < 0 ? '' : ' '}${dy}`;
  }
  private be(x: number, y: number): void {
    this.x = Math.round(x);
    this.y = Math.round(y);
  }
  move(x: number, y: number): void {
    this.be(x, y);
    this.d += `M${this.x} ${this.y}`;
  }
  line(x: number, y: number): void {
    if (Math.round(x) === this.x && Math.round(y) === this.y) return;
    this.d += `l${this.step(x, y)}`;
    this.be(x, y);
  }
  curve(b: readonly number[], i: number, k: number): void {
    this.d += `c${this.step(b[i + 2]! * k, b[i + 3]! * k)} ${this.step(b[i + 4]! * k, b[i + 5]! * k)} ${this.step(b[i + 6]! * k, b[i + 7]! * k)}`;
    this.be(b[i + 6]! * k, b[i + 7]! * k);
  }
}

/** Corners of an outline that lie on the way from one neighbour to the other are left out. */
function plain(p: readonly number[]): number[] {
  const n = p.length >> 1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = out.length > 0 ? [out.at(-2)!, out.at(-1)!] : [p[(n - 1) * 2]!, p[(n - 1) * 2 + 1]!];
    const [x, y] = [p[i * 2]!, p[i * 2 + 1]!];
    const j = ((i + 1) % n) * 2;
    const [dx, dy] = [p[j]! - ax, p[j + 1]! - ay];
    const off = Math.abs((x - ax) * dy - (y - ay) * dx) / Math.max(1e-9, Math.hypot(dx, dy));
    if (off > 0.0016) out.push(x, y);
  }
  return out.length >= 6 ? out : [...p];
}

/** A sign as the tool left it. Lines of one breadth are sent as lines, everything else as the shape it covers. */
export function drawn(glyph: Glyph, tool: Tool): Drawn {
  const { nib } = renderHints(tool);
  const t = new Trace();
  const width = Math.round(glyph.width * BOX);
  if (nib.shape !== 'round') {
    for (const whole of outline(glyph, nib)) {
      const p = plain(whole);
      t.move(p[0]! * BOX, p[1]! * BOX);
      for (let i = 2; i < p.length; i += 2) t.line(p[i]! * BOX, p[i + 1]! * BOX);
      t.d += 'z';
    }
    return { width, d: t.d };
  }
  for (const s of glyph.strokes) {
    const p = s.pts;
    if (s.dot !== undefined) {
      // A dot is a small ring drawn with the same pen, which fills it.
      const r = Math.max(1, Math.round((s.dot - nib.width / 2) * BOX));
      t.move(p[0]! * BOX - r, p[1]! * BOX);
      t.d += `a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
      continue;
    }
    if (p.length < 4) continue;
    t.move(p[0]! * BOX, p[1]! * BOX);
    if (s.curve && p.length >= 6) {
      const b = beziers(s);
      for (let i = 0; i < b.length; i += 8) t.curve(b, i, BOX);
    } else for (let i = 2; i < p.length; i += 2) t.line(p[i]! * BOX, p[i + 1]! * BOX);
    if (s.closed) t.d += 'z';
  }
  return { width, d: t.d, pen: Math.round(nib.width * BOX) };
}

export const toolIn = (s: Script, year: number): Tool => inForce(s.tool, year)!.tool;

/** The last year in which a sign could be written. */
export const lastOf = (w: World, x: Sign): number => (x.died < 0 ? w.scripts.scripts[x.script]!.died : x.died) - 1;

/** The ideal form of a sign in a year: what the masters showed the children. */
export function signIn(w: World, x: Sign, year: number, tool = toolIn(w.scripts.scripts[x.script]!, year)): Drawn {
  return drawn(w.scripts.glyph(x.id, year, tool), tool);
}

/** So many years of wear are worked up in one step. */
const STEP = 60;

/**
 * Before a sign can be drawn as it was in a late year, its script has to be written again generation by generation, and
 * those it came from before it. That takes up to a second or two the first time and nothing afterwards; here it is done in
 * short steps, so that others can be answered meanwhile.
 */
export function* wearing(w: World, s: Script, year: number, tool?: Tool): Quiet<void> {
  const line = forebears(w, s);
  for (const [i, x] of line.entries()) {
    const until = Math.min(year, line[i + 1]?.born ?? year, x.died - 1);
    for (let y = x.born; y < until + STEP; y += STEP) {
      const at = Math.min(y, until);
      const sign = x.signs.find((z) => isAlive(z, at) && speaks(z, at));
      if (sign) w.scripts.glyph(sign.id, at, x === s ? tool : undefined);
      yield;
    }
  }
}

/** Movements of the hand that a sign takes. */
export const strokesOf = (w: World, x: Sign, year: number): number => w.scripts.glyph(x.id, year).strokes.length;

/** Where the hand and its tool leave their traces, for the head of a column and for sentences. */
export const TOOL: Record<Tool, { short: string; done: string }> = {
  'reed-clay': { short: 'reed on clay', done: 'pressed into clay with a cut reed' },
  'point-clay': { short: 'point on clay', done: 'scratched into clay with a point' },
  chisel: { short: 'chisel', done: 'cut in stone' },
  'knife-wood': { short: 'knife on wood', done: 'cut into wood with a knife' },
  pen: { short: 'pen', done: 'written with pen and ink' },
  brush: { short: 'brush', done: 'written with brush and ink' },
  'leaf-stylus': { short: 'palm leaf', done: 'scratched into palm leaves' },
};

// ---------------------------------------------------------------------------------------------------------------
// Readings
// ---------------------------------------------------------------------------------------------------------------

/** What a sign is read as in a year, the commonest first. */
export const readAs = (x: Sign, year: number): SignReading[] => readingsIn(x, year).slice().sort((a, b) => b.weight - a.weight);

export const wordsFor = (x: Sign, year: number): ConceptId[] => readAs(x, year).flatMap((r) => (r.reading.t === 'word' ? [r.reading.concept] : []));
export const soundsFor = (x: Sign, year: number): SignReading[] => readAs(x, year).filter((r) => r.reading.t === 'sound');

/** Signs that stand for something said, not figures and marks between words. */
export const speaks = (x: Sign, year: number): boolean => readAs(x, year).some((r) => r.reading.t !== 'num' && r.reading.t !== 'mark');

/** The things of a class, as its sign tells them. */
export const thingsOf = (field: string): string => `things to do with ${gloss(field)}`;

// ---------------------------------------------------------------------------------------------------------------
// Descent
// ---------------------------------------------------------------------------------------------------------------

/** The sign, the one it was taken over from or made out of, and so on back to the first; the oldest comes first. */
export function ancestry(w: World, x: Sign): Sign[] {
  const out = [x];
  for (;;) {
    const { origin } = out[0]!;
    if (origin.t !== 'borrowed' && origin.t !== 'modified') return out;
    out.unshift(w.scripts.sign(origin.of));
  }
}

/** The scripts a script goes back to, the oldest first, itself last. */
export function forebears(w: World, s: Script): Script[] {
  const out = [s];
  while (out[0]!.parent >= 0) out.unshift(w.scripts.scripts[out[0]!.parent]!);
  return out;
}

export const heirsOf = (w: World, s: Script): Script[] => w.scripts.scripts.filter((x) => x.parent === s.id);

/** Signs taken from this one or made out of it, each with its own after it. */
const made = new WeakMap<World, Map<number, Sign[]>>();
export function offspring(w: World, x: Sign): Sign[] {
  let of = made.get(w);
  if (!of) {
    made.set(w, (of = new Map()));
    for (const s of w.scripts.scripts)
      for (const y of s.signs) {
        const { origin } = y;
        for (const p of origin.t === 'borrowed' || origin.t === 'modified' ? [origin.of] : origin.t === 'compound' ? origin.parts : []) of.set(p, [...(of.get(p) ?? []), y]);
      }
  }
  return of.get(x.id) ?? [];
}

// ---------------------------------------------------------------------------------------------------------------
// Writers
// ---------------------------------------------------------------------------------------------------------------

const writers = new WeakMap<World, Users[]>();

/** Who wrote with a script from when to when, and how much, in years of towns. In the order in which they began. */
export function writersOf(w: World, script: number): { lect: number; from: number; to: number; years: number }[] {
  let all = writers.get(w);
  if (!all) writers.set(w, (all = usersOf(w.history, w.tongues)));
  const x = w.history.traditions[script]!;
  const over = x.ended < 0 ? w.history.options.endYear : x.ended;
  const users = all[script]!;
  return users
    .lects()
    .map((lect) => {
      const { from, to, years } = users.span(lect);
      const { born, died } = w.tongues.lects[lect]!;
      // The spans are counted in quarters of a century; nobody wrote before there was anything to write.
      return { lect, from: Math.max(from, x.year, born), to: Math.min(to, over, died < 0 ? over : died), years };
    })
    .filter((u) => u.to > u.from)
    .sort((a, b) => a.from - b.from || b.years - a.years);
}

/** The scripts in which a language was written, in the order of time. */
export function scriptsOf(w: World, lect: number): { script: number; from: number; to: number; years: number }[] {
  return w.history.traditions
    .flatMap((x) => writersOf(w, x.id).filter((u) => u.lect === lect).map(({ from, to, years }) => ({ script: x.id, from, to, years })))
    .sort((a, b) => a.from - b.from);
}

export { inForce, isAlive };

// ---------------------------------------------------------------------------------------------------------------
// The things drawn
// ---------------------------------------------------------------------------------------------------------------

/** Drawings of what somebody does or where something is: they show no thing that one could name. */
const DOINGS = new Set('around birth carry drink eat enter equal exit fall fight fold give half inside many say see split strike through turn up down'.split(' '));
const MUCH = new Set('wool tears blood bread cheese fire grass hair incense meat rain snow water wind clasped-hands raised-arms scales sea-waves shears crossroads'.split(' '));
const ONLY = new Set(['sun', 'winged-sun', 'rising-sun', 'full-moon', 'moon-crescent']);

/** Drawings whose name in the list of pictures says more than one wants to know. */
const SHORT: Record<string, string> = { 'town-in-a-ring': 'town', 'bundle-of-wool': 'wool', 'eye-with-tears': 'tears', 'potters-wheel': 'potter\u2019s-wheel', 'blood-drop': 'blood' };

/** What the first drawing of a sign shows, in a word: "hand"; undefined where a sign did not begin with a picture. */
export function shows(x: Sign): string | undefined {
  if (x.origin.t !== 'picture') return undefined;
  const c = x.origin.concept;
  const name = hasConcept(c) ? concept(c).pict : undefined;
  const drawn = name && pictogram(name) ? name : c;
  return SHORT[drawn] ?? drawn.replace(/^to-/, '');
}

/** "a picture of a hand", "a picture for “eat”". */
export function picture(x: Sign): string {
  const what = shows(x)!;
  const word = what.replace(/-/g, ' ');
  if (DOINGS.has(what)) return `a picture for \u201c${word}\u201d`;
  return `a picture of ${MUCH.has(what) ? word : ONLY.has(what) ? `the ${word}` : an(word)}`;
}
