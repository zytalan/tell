/**
 * What the signs look like. Each script has its list of drawings, worn by its own tool; where two stuffs were written on
 * for centuries there are two lists, which part ways like languages. Lists are worked up only when somebody asks, and only
 * as far as he asks.
 */
import type { Rng } from '../kernel/index.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { describe, distance, type Look } from './compare.ts';
import { inForce, isAlive } from './draft.ts';
import { isGoods, isPictured } from './goods.ts';
import { firstStyle } from './life.ts';
import { onClay, withInk } from './medium.ts';
import { pictogram } from './pictograms.ts';
import type { Glyph, Script, Sign, SignId, Stroke, Tool } from './types.ts';
import { styleFor } from './style.ts';
import { compose, modify, SignList } from './wear.ts';

const line = (...pts: number[]): Stroke => ({ pts, curve: false });
const ring = (x: number, y: number, r: number): Stroke => {
  const pts: number[] = [];
  for (const [a, b] of [[0, -1], [0.71, -0.71], [1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71]] as const) pts.push(x + a * r, y + b * r);
  return { pts, curve: true, closed: true };
};
const glyph = (width: number, ...strokes: Stroke[]): Glyph => ({ width, strokes });
const dot = (x: number, y: number, r: number): Stroke => ({ pts: [x, y], curve: false, dot: r });

/** Turned the other way: people drawn for lines that run from right to left look to the right. */
export const mirrored = (g: Glyph): Glyph => ({ width: g.width, strokes: g.strokes.map((s) => ({ ...s, pts: s.pts.map((v, i) => (i % 2 === 0 ? g.width - v : v)) })) });

/** Marks for bundles, from the plain stroke for one upwards. */
const BUNDLE: readonly Glyph[] = [
  glyph(0.5, ring(0.25, 0.5, 0.2)),
  glyph(0.6, line(0.05, 0.5, 0.55, 0.5)),
  glyph(0.6, line(0.52, 0.15, 0.08, 0.5, 0.52, 0.85)),
  glyph(0.7, ring(0.35, 0.5, 0.3), dot(0.35, 0.5, 0.06)),
  glyph(0.7, line(0.1, 0.15, 0.6, 0.85), line(0.6, 0.15, 0.1, 0.85)),
  glyph(0.7, { ...line(0.35, 0.1, 0.62, 0.5, 0.35, 0.9, 0.08, 0.5), closed: true }),
  glyph(0.7, { ...line(0.08, 0.2, 0.62, 0.2, 0.62, 0.8, 0.08, 0.8), closed: true }, line(0.35, 0.2, 0.35, 0.8)),
  glyph(0.8, ring(0.4, 0.5, 0.34), line(0.4, 0.16, 0.4, 0.84), line(0.06, 0.5, 0.74, 0.5)),
  glyph(0.8, line(0.05, 0.85, 0.4, 0.12, 0.75, 0.85), line(0.22, 0.5, 0.58, 0.5)),
];

function tally(n: number, rng: Rng, clay: boolean): Glyph {
  if (n === 1 && clay && rng.fork('one').chance(0.4)) return pictogram('cone')!.glyph;
  if (n <= 3) return glyph(0.12 + 0.22 * n, ...Array.from({ length: n }, (_, i) => line(0.17 + 0.22 * i, 0.12, 0.17 + 0.22 * i, 0.88)));
  // Each script has its own order of marks, and higher bundles come later in it.
  const order = rng.fork('bundles').shuffle(BUNDLE.slice());
  let rank = 0;
  for (let x = 4; x < n; x *= 2.2) rank++;
  return order[rank % order.length]!;
}

/** Marks at the foot of an account: a double rule, a rule with a ring, a barred ring, two rules crossed. */
const SUMS: readonly Glyph[] = [
  glyph(0.9, line(0.05, 0.4, 0.85, 0.4), line(0.05, 0.62, 0.85, 0.62)),
  glyph(0.9, line(0.05, 0.78, 0.85, 0.78), ring(0.45, 0.4, 0.24)),
  glyph(0.8, ring(0.4, 0.5, 0.32), line(0.05, 0.28, 0.75, 0.28), line(0.05, 0.72, 0.75, 0.72)),
  glyph(0.9, line(0.05, 0.3, 0.85, 0.3), line(0.3, 0.1, 0.3, 0.9), line(0.6, 0.1, 0.6, 0.9)),
];

/** A shape out of nowhere: two or three strokes such as a child would try, on a grid that keeps them in order. */
function thought(rng: Rng, small: boolean): Glyph {
  if (small) {
    const all: Glyph[] = [
      glyph(0.4, dot(0.2, 0.5, 0.07)), glyph(0.5, line(0.05, 0.5, 0.45, 0.5)), glyph(0.4, line(0.2, 0.25, 0.2, 0.75)), glyph(0.5, line(0.05, 0.7, 0.25, 0.35, 0.45, 0.7)), glyph(0.5, line(0.05, 0.35, 0.25, 0.7, 0.45, 0.35)),
      glyph(0.6, dot(0.15, 0.5, 0.07), dot(0.45, 0.5, 0.07)), glyph(0.5, ring(0.25, 0.5, 0.17)), glyph(0.5, line(0.05, 0.75, 0.45, 0.3)), glyph(0.5, line(0.05, 0.3, 0.45, 0.3, 0.45, 0.75)), glyph(0.6, { ...line(0.05, 0.5, 0.2, 0.35, 0.4, 0.62, 0.55, 0.45), curve: true }),
    ];
    return rng.pick(all);
  }
  const at = (k: number): [number, number] => [0.1 + 0.3 * (k % 3), 0.1 + 0.4 * Math.floor(k / 3)];
  const strokes: Stroke[] = [];
  for (let i = rng.pickWeighted([1, 2, 3, 4], (n) => [0, 1, 4, 3, 1][n]!)!; i > 0; i--) {
    const kind = rng.weighted([5, 3, 1.6, 1.2, 0.8]);
    const a = rng.int(9);
    let b = rng.int(9);
    if (b === a) b = (a + 4) % 9;
    const [x0, y0] = at(a);
    const [x1, y1] = at(b);
    if (kind === 0) strokes.push(line(x0, y0, x1, y1));
    else if (kind === 1) {
      const c = [...Array(9).keys()].filter((k) => k !== a && k !== b);
      strokes.push(line(x0, y0, x1, y1, ...at(rng.pick(c))));
    } else if (kind === 2) strokes.push(ring(0.4, rng.pick([0.3, 0.5, 0.7]), rng.pick([0.18, 0.24])));
    else if (kind === 3) strokes.push({ ...line(x0, y0, 0.4 + rng.range(-0.2, 0.2), 0.5 + rng.range(-0.2, 0.2), x1, y1), curve: true });
    else strokes.push(dot(rng.pick([0.25, 0.4, 0.55]), rng.pick([0.3, 0.5, 0.7]), 0.06));
  }
  return glyph(0.8, ...strokes);
}

/** How often a picture is written, compared with the signs of words: seldom. */
const PICTURED = 0.08;

interface Turn {
  year: number;
  /** What happens first in a year in which much happens. */
  rank: number;
  do(list: SignList): void;
}

/**
 * On clay the words are pressed with the edge of the reed and the pictures drawn with its point: nobody can press a cow. With
 * every other tool both are made alike.
 */
export const picturesWith = (tool: Tool): Tool => (tool === 'reed-clay' ? 'point-clay' : tool);

/** The usual signs and the pictures of the accounts, each by the first tool or by the one that came up beside it. */
type Shelf = 0 | 1 | 2 | 3;

const inTurn = (turns: Turn[]): Turn[] => turns.sort((a, b) => a.year - b.year || a.rank - b.rank);

/** One list of drawings with what has still to happen to it. */
interface Line {
  list: SignList;
  turns: Turn[];
  /** How many of the turns have been worked in. */
  done: number;
}

export class Shapes {
  private readonly rng: Rng;
  private readonly scripts: readonly Script[];
  private readonly sign: (id: SignId) => Sign;
  private readonly lines = new Map<string, Line>();
  private readonly looks = new Map<SignId, Look>();

  constructor(rng: Rng, scripts: readonly Script[], sign: (id: SignId) => Sign) {
    this.rng = rng;
    this.scripts = scripts;
    this.sign = sign;
  }

  /** Whether the signs of a script look to the right in a year. */
  private faces(s: Script, year: number): boolean {
    return inForce(s.direction, year)?.dir === 'rtl';
  }

  /** Which of the two lists of a script a tool belongs to in a year. */
  private which(s: Script, year: number, tool: Tool): 0 | 1 {
    if (!s.second || year < s.second.from) return 0;
    const kin = (a: Tool, b: Tool): boolean => a === b || (onClay(a) && onClay(b)) || (withInk(a) && withInk(b));
    return kin(tool, s.second.tool) && !kin(tool, s.tool[0]!.tool) ? 1 : 0;
  }

  /**
   * Where a sign is kept. The pictures of the storehouse have a list of their own: they are drawn, not written, and nobody
   * mixes them up with the signs of words.
   */
  private shelf(s: Script, year: number, tool: Tool, picture: boolean): Shelf {
    const which = this.which(s, year, tool);
    return picture ? (which === 0 ? 2 : 3) : which;
  }

  /** The list worked up to a year. */
  private upTo(s: Script, which: Shelf, year: number): SignList {
    const key = `${s.id}/${which}`;
    let l = this.lines.get(key);
    if (!l) this.lines.set(key, (l = which === 0 ? this.first(s) : which === 1 ? this.other(s) : this.pictures(s, which === 3)));
    while (l.done < l.turns.length && l.turns[l.done]!.year <= year) l.turns[l.done++]!.do(l.list);
    return l.list;
  }

  private first(s: Script): Line {
    const rng = this.rng.fork('list', s.id);
    const parent = s.parent >= 0 ? this.scripts[s.parent]! : undefined;
    const { tool } = s.tool[0]!;
    const tools = this.tools(s);
    const list = parent
      ? this.upTo(parent, this.which(parent, s.born, tool), s.born).heir(tool, s.born, rng)
      : new SignList({ tool, style: firstStyle(this.rng.fork('tradition', s.id), tools[1]?.tool === 'reed-clay' ? 'reed-clay' : tool), year: s.born }, rng);
    const turns = this.turns(s, s.born);
    for (const t of tools.slice(1)) turns.push({ year: t.from, rank: 1, do: (l) => l.setTool(t.tool, t.from) });
    for (const x of s.signs) {
      if (isGoods(x)) continue;
      turns.push({ year: x.born, rank: 2, do: (l) => l.add(x.id, this.beginning(s, x, l, rng.fork('sign', x.id)), x.born, x.use) });
      if (x.died >= 0) turns.push({ year: x.died, rank: 3, do: (l) => l.retire(x.id, x.died) });
    }
    return { list, turns: inTurn(turns), done: 0 };
  }

  /** Two lists of one script share the tools between them; what comes in with the second one is none of the first's business. */
  private tools(s: Script): Script['tool'] {
    return s.tool.filter((t) => t.tool !== s.second?.tool);
  }

  /** The years in which a script begins to run the other way, and its signs with it. */
  private turns(s: Script, from: number): Turn[] {
    return s.direction.slice(1).filter((d) => d.from > from && this.faces(s, d.from) !== this.faces(s, d.from - 1)).map((d) => ({ year: d.from, rank: 0, do: (l) => l.mirror(d.from) }));
  }

  /** The hand that grows up beside the first on another stuff: it starts from what the first looked like then. */
  private other(s: Script): Line {
    const { from, tool } = s.second!;
    const list = this.upTo(s, 0, from).heir(tool, from, this.rng.fork('other hand', s.id));
    const turns = this.turns(s, from);
    for (const x of s.signs) {
      if (isGoods(x) || (x.died >= 0 && x.died <= from)) continue;
      const born = Math.max(from, x.born);
      turns.push({ year: born, rank: 2, do: (l) => l.add(x.id, this.upTo(s, 0, born).shape(x.id, born), born, x.use) });
      if (x.died >= 0) turns.push({ year: x.died, rank: 3, do: (l) => l.retire(x.id, x.died) });
    }
    return { list, turns: inTurn(turns), done: 0 };
  }

  /** The wares as clerks draw them beside their figures: in the manner of the script, but upright, and always with the thing in mind. */
  private pictures(s: Script, second: boolean): Line {
    const rng = this.rng.fork(second ? 'other pictures' : 'pictures', s.id);
    const born = second ? s.second!.from : s.born;
    const main = this.upTo(s, second ? 1 : 0, born);
    const tools = second ? [s.second!] : this.tools(s);
    const tool = picturesWith(tools[0]!.tool);
    const own = tool === tools[0]!.tool ? main.style : { ...styleFor(tool, rng.fork('style')), width: Math.min(0.85, main.style.width), symmetry: main.style.symmetry, pace: main.style.pace };
    const list = new SignList({ tool, style: { ...own, turn: 0 }, year: born, strict: main.strict(born) }, rng);
    const turns = this.turns(s, born);
    let last = tool;
    for (const t of tools.slice(1)) {
      const next = picturesWith(t.tool);
      if (next !== last) turns.push({ year: t.from, rank: 1, do: (l) => l.setTool(next, t.from) });
      last = next;
    }
    for (const x of s.signs) {
      if (!isPictured(x, this.sign) || (x.died >= 0 && x.died <= born)) continue;
      const year = Math.max(born, x.born);
      turns.push({
        year, rank: 2,
        do: (l) => {
          // What stands for a word as well must be told apart from all that stood for words by then.
          if (!isGoods(x)) this.upTo(s, 0, year);
          const old = second ? this.upTo(s, 2, year) : undefined;
          const g = old ? old.shape(x.id, year) : this.beginning(s, x, l, rng.fork('sign', x.id), true);
          l.add(x.id, g, year, PICTURED, old ? old.thing(x.id) : (this.model(s, x) ?? g));
        },
      });
      if (x.died >= 0) turns.push({ year: x.died, rank: 3, do: (l) => l.retire(x.id, x.died) });
    }
    return { list, turns: inTurn(turns), done: 0 };
  }

  /** What a picture has to show, as those knew it from whom it was taken over. */
  private model(s: Script, x: Sign): Glyph | undefined {
    if (x.origin.t !== 'borrowed') return undefined;
    const old = this.sign(x.origin.of);
    const from = this.scripts[old.script]!;
    if (!isPictured(old, this.sign)) return undefined;
    const g = this.upTo(from, this.shelf(from, x.born, inForce(s.tool, s.born)!.tool, true), x.born).thing(old.id);
    return g && (this.faces(from, x.born) === this.faces(s, x.born) ? g : mirrored(g));
  }

  /** The first drawing of a sign in its script. */
  private beginning(s: Script, x: Sign, list: SignList, rng: Rng, picture = false): Glyph {
    const year = x.born;
    const right = this.faces(s, year);
    const drawn = (g: Glyph): Glyph => (right ? mirrored(g) : g);
    let g: Glyph;
    switch (x.origin.t) {
      case 'picture': {
        const c = x.origin.concept;
        const p = pictogram((hasConcept(c) ? concept(c).pict : undefined) ?? c) ?? pictogram(c)!;
        // What strangers have to know at sight is mostly drawn as it looks, not as a cross in a ring.
        g = drawn(isPictured(x, this.sign) && rng.fork('plain').chance(0.75) ? p.glyph : rng.pick([p.glyph, ...(p.variants ?? [])]));
        break;
      }
      case 'borrowed': {
        const old = this.sign(x.origin.of);
        const from = this.scripts[old.script]!;
        const tool = inForce(s.tool, s.born)!.tool;
        g = this.upTo(from, this.shelf(from, year, tool, picture && isPictured(old, this.sign)), year).shape(old.id, year);
        if (this.faces(from, year) !== right) g = mirrored(g);
        break;
      }
      case 'compound':
        g = compose(list.shape(x.origin.parts[0]!, year), list.shape(x.origin.parts[1]!, year));
        break;
      case 'modified': {
        const others = this.elder(s, x);
        // A ware can be shown by a marked sign for something that nobody counts: that one is written, not drawn.
        const base = this.sign(x.origin.of);
        g = modify((picture && !isPictured(base, this.sign) ? this.upTo(s, 0, year) : list).shape(base.id, year), x.origin.how, rng, others);
        break;
      }
      case 'tally': {
        const r = x.readings[0]!.reading;
        const clay = onClay(inForce(s.tool, year)!.tool);
        if (r.t === 'mark' && r.what === 'total') g = this.rng.fork('sums', s.id).pick(SUMS);
        else if (r.t === 'num') g = tally(r.n, this.rng.fork('figures', s.id), clay);
        else g = inForce(s.divider, year)!.mark === 'dot' ? glyph(0.24, dot(0.12, 0.5, 0.07)) : glyph(0.24, line(0.16, 0.28, 0.08, 0.72));
        break;
      }
      case 'invented': {
        const small = x.mark !== undefined;
        const near = this.elder(s, x, (o) => (o.mark !== undefined) === small);
        let best: { g: Glyph; d: number } | undefined;
        for (let i = 0; i < 14 && (best?.d ?? 0) < 0.45; i++) {
          const y = thought(rng.fork('try', i), small);
          const look = describe(y);
          const d = near.reduce((m, o) => Math.min(m, distance(look, o)), 1);
          if (d > (best?.d ?? -1)) best = { g: y, d };
        }
        g = best!.g;
        break;
      }
    }
    if (!picture || isGoods(x)) this.looks.set(x.id, describe(g));
    return g;
  }

  /** The first looks of the signs that were there before this one and with which it could be mixed up. */
  private elder(s: Script, x: Sign, also: (o: Sign) => boolean = () => true): Look[] {
    return s.signs.filter((o) => o.id < x.id && isGoods(o) === isGoods(x) && isAlive(o, x.born) && also(o)).flatMap((o) => (this.looks.has(o.id) ? [this.looks.get(o.id)!] : []));
  }

  /**
   * The ideal form of a period. A sign that is out of use is drawn as it was last. `picture`: as clerks draw it beside a
   * figure, where it has such a form.
   */
  glyph(x: Sign, year: number, tool?: Tool, picture = false): Glyph {
    const s = this.scripts[x.script]!;
    const y = Math.max(x.born, Math.min(year, (x.died < 0 ? s.died : x.died) - 1));
    const drawn = isGoods(x) || (picture && isPictured(x, this.sign));
    const usual = inForce(s.tool, y)!.tool;
    const with_ = tool ?? (drawn ? picturesWith(usual) : usual);
    return this.upTo(s, this.shelf(s, y, with_, drawn), y).glyph(x.id, y, with_);
  }

  /** The signs that a tired hand most easily writes for this one. */
  alike(s: Script, id: SignId, year: number): SignId[] {
    const x = this.sign(id);
    if (!isAlive(x, year) || isGoods(x)) return [];
    const which = this.which(s, year, inForce(s.tool, year)!.tool);
    return this.upTo(s, which, year).alike(id, year, 3).filter((o) => o.distance < 0.5).map((o) => o.id);
  }
}
