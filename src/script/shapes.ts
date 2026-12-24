/**
 * What the signs look like. Each script has its list of drawings, worn by its own tool; where two stuffs were written on
 * for centuries there are two lists, which part ways like languages. Lists are worked up only when somebody asks, and only
 * as far as he asks.
 */
import type { Rng } from '../kernel/index.ts';
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import { describe, distance, type Look } from './compare.ts';
import { inForce, isAlive } from './draft.ts';
import { firstStyle } from './life.ts';
import { onClay, withInk } from './medium.ts';
import { pictogram } from './pictograms.ts';
import type { Glyph, Script, Sign, SignId, Stroke, Tool } from './types.ts';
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

interface Turn {
  year: number;
  /** What happens first in a year in which much happens. */
  rank: number;
  do(list: SignList): void;
}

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

  /** The list worked up to a year. */
  private upTo(s: Script, which: 0 | 1, year: number): SignList {
    const key = `${s.id}/${which}`;
    let l = this.lines.get(key);
    if (!l) this.lines.set(key, (l = which === 0 ? this.first(s) : this.other(s)));
    while (l.done < l.turns.length && l.turns[l.done]!.year <= year) l.turns[l.done++]!.do(l.list);
    return l.list;
  }

  private first(s: Script): Line {
    const rng = this.rng.fork('list', s.id);
    const parent = s.parent >= 0 ? this.scripts[s.parent]! : undefined;
    const { tool } = s.tool[0]!;
    // Two lists of one script share the tools between them; what comes in with the second one is none of the first's business.
    const tools = s.tool.filter((t) => t.tool !== s.second?.tool);
    const list = parent
      ? this.upTo(parent, this.which(parent, s.born, tool), s.born).heir(tool, s.born, rng)
      : new SignList({ tool, style: firstStyle(this.rng.fork('tradition', s.id), tools[1]?.tool === 'reed-clay' ? 'reed-clay' : tool), year: s.born }, rng);
    const turns: Turn[] = [];
    for (const t of tools.slice(1)) turns.push({ year: t.from, rank: 1, do: (l) => l.setTool(t.tool, t.from) });
    for (const d of s.direction.slice(1)) if (this.faces(s, d.from) !== this.faces(s, d.from - 1)) turns.push({ year: d.from, rank: 0, do: (l) => l.mirror(d.from) });
    for (const x of s.signs) {
      turns.push({ year: x.born, rank: 2, do: (l) => l.add(x.id, this.beginning(s, x, l, rng.fork('sign', x.id)), x.born, x.use) });
      if (x.died >= 0) turns.push({ year: x.died, rank: 3, do: (l) => l.retire(x.id, x.died) });
    }
    return { list, turns: turns.sort((a, b) => a.year - b.year || a.rank - b.rank), done: 0 };
  }

  /** The hand that grows up beside the first on another stuff: it starts from what the first looked like then. */
  private other(s: Script): Line {
    const { from, tool } = s.second!;
    const list = this.upTo(s, 0, from).heir(tool, from, this.rng.fork('other hand', s.id));
    const turns: Turn[] = [];
    for (const d of s.direction.slice(1)) if (d.from > from && this.faces(s, d.from) !== this.faces(s, d.from - 1)) turns.push({ year: d.from, rank: 0, do: (l) => l.mirror(d.from) });
    for (const x of s.signs) {
      if (x.died >= 0 && x.died <= from) continue;
      const born = Math.max(from, x.born);
      turns.push({ year: born, rank: 2, do: (l) => l.add(x.id, this.upTo(s, 0, born).shape(x.id, born), born, x.use) });
      if (x.died >= 0) turns.push({ year: x.died, rank: 3, do: (l) => l.retire(x.id, x.died) });
    }
    return { list, turns: turns.sort((a, b) => a.year - b.year || a.rank - b.rank), done: 0 };
  }

  /** The first drawing of a sign in its script. */
  private beginning(s: Script, x: Sign, list: SignList, rng: Rng): Glyph {
    const year = x.born;
    const right = this.faces(s, year);
    const drawn = (g: Glyph): Glyph => (right ? mirrored(g) : g);
    let g: Glyph;
    switch (x.origin.t) {
      case 'picture': {
        const c = x.origin.concept;
        const p = pictogram((hasConcept(c) ? concept(c).pict : undefined) ?? c) ?? pictogram(c)!;
        g = drawn(rng.pick([p.glyph, ...(p.variants ?? [])]));
        break;
      }
      case 'borrowed': {
        const old = this.sign(x.origin.of);
        const from = this.scripts[old.script]!;
        const tool = inForce(s.tool, s.born)!.tool;
        g = this.upTo(from, this.which(from, year, tool), year).shape(old.id, year);
        if (this.faces(from, year) !== right) g = mirrored(g);
        break;
      }
      case 'compound':
        g = compose(list.shape(x.origin.parts[0]!, year), list.shape(x.origin.parts[1]!, year));
        break;
      case 'modified': {
        const others = s.signs.filter((o) => o.id < x.id && isAlive(o, year)).flatMap((o) => (this.looks.has(o.id) ? [this.looks.get(o.id)!] : []));
        g = modify(list.shape(x.origin.of, year), x.origin.how, rng, others);
        break;
      }
      case 'tally': {
        const r = x.readings[0]!.reading;
        const clay = onClay(inForce(s.tool, year)!.tool);
        if (r.t === 'num') g = tally(r.n, this.rng.fork('figures', s.id), clay);
        else g = inForce(s.divider, year)!.mark === 'dot' ? glyph(0.24, dot(0.12, 0.5, 0.07)) : glyph(0.24, line(0.16, 0.28, 0.08, 0.72));
        break;
      }
      case 'invented': {
        const small = x.mark !== undefined;
        const near = s.signs.filter((o) => o.id < x.id && isAlive(o, year) && (o.mark !== undefined) === small).flatMap((o) => (this.looks.has(o.id) ? [this.looks.get(o.id)!] : []));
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
    this.looks.set(x.id, describe(g));
    return g;
  }

  /** The ideal form of a period. A sign that is out of use is drawn as it was last. */
  glyph(x: Sign, year: number, tool?: Tool): Glyph {
    const s = this.scripts[x.script]!;
    const y = Math.max(x.born, Math.min(year, (x.died < 0 ? s.died : x.died) - 1));
    const with_ = tool ?? inForce(s.tool, y)!.tool;
    const which = this.which(s, y, with_);
    return this.upTo(s, which, y).glyph(x.id, y, with_);
  }

  /** The signs that a tired hand most easily writes for this one. */
  alike(s: Script, id: SignId, year: number): SignId[] {
    const x = this.sign(id);
    if (!isAlive(x, year)) return [];
    const which = this.which(s, year, inForce(s.tool, year)!.tool);
    return this.upTo(s, which, year).alike(id, year, 3).filter((o) => o.distance < 0.5).map((o) => o.id);
  }
}
