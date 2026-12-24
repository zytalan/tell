/**
 * Centuries of use. A sign list is worn by the hands that write it: every generation some scribe finds a shorter way to
 * make some sign, and if nobody mistakes the result for another sign his pupils learn it that way. So signs become as simple
 * as their neighbours in the list allow, frequent ones first, and all of them in the manner of one tradition.
 *
 * The state of a sign is a list of limbs, upright and undressed (see `tools.ts`); slant, tails and loops are put on when it
 * is drawn. Nothing here depends on when it is asked: the form of a sign in a given year is always the same.
 */
import { clamp, dexp, Rng, type RngKey } from '../kernel/index.ts';
import { describe, distance, nearest, type Look } from './compare.ts';
import { modify } from './derive.ts';
import { CUTS, edits, effort, type Edit } from './economy.ts';
import { chained, touches } from './settle.ts';
import { cloneLimbs, drawn, extent, limbLength, mapLimb, type Limb } from './skeleton.ts';
import { inherit, plainStyle, type Style } from './style.ts';
import { dress, readFor, regular, shaped } from './tools.ts';
import type { Glyph, Tool } from './types.ts';

export { compose, modify } from './derive.ts';
export { hand } from './hand.ts';

/** Years between one lot of pupils and the next. */
export const GENERATION = 25;
/** Years in which a sign of middling use loses two thirds of what it can lose. */
const HALF_LIFE = 320;
/**
 * Two signs of one list closer than this get confused; no change may bring them there. On a leaf everything is round, and
 * readers learn to look closer.
 */
export const APART: Readonly<Record<Tool, number>> = {
  'reed-clay': 0.34, 'point-clay': 0.34, chisel: 0.34, 'knife-wood': 0.34, pen: 0.34, brush: 0.34, 'leaf-stylus': 0.27,
};

/** What the simplest signs of a long-used script cost with each tool (see `effort`): about two strokes. */
const LEAST: Record<Tool, number> = {
  'reed-clay': 2.5, 'point-clay': 1.7, chisel: 2, 'knife-wood': 1.9, pen: 1.6, brush: 2.4, 'leaf-stylus': 1.5,
};

/** One shape of a sign, in use from a year until the next one begins. */
export interface Form {
  from: number;
  limbs: Limb[];
}

export interface Worn {
  id: number;
  born: number;
  /** Year of the last use, or Infinity. */
  died: number;
  /** 0 = hardly ever written, 1 = in every line. Below 0 = never written here, only kept apart from: it stays as it is. */
  frequency: number;
  /** Oldest first. */
  forms: Form[];
}

/** A shortcut that lies open to a sign. */
interface Option {
  edit: Edit;
  /** How often it was tried and found to lead to confusion, and the generation until which nobody tries again. */
  refused: number;
  rest: number;
}

const last = (w: Worn): Form => w.forms[w.forms.length - 1]!;

function formIn(w: Worn, year: number): Form {
  let lo = 0, hi = w.forms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (w.forms[mid]!.from <= year) lo = mid;
    else hi = mid - 1;
  }
  return w.forms[lo]!;
}

export interface ListOptions {
  tool: Tool;
  style?: Style;
  /** Year in which the tradition begins. */
  year: number;
  /** How orderly its scribes are from the start: 0 for people who have just begun to write, about 0.7 for borrowers. */
  strict?: number;
}

/** The whole past of a list as plain data. */
export interface ListData {
  key: RngKey;
  style: Style;
  begun: number;
  strict: number;
  tools: { from: number; tool: Tool }[];
  signs: Worn[];
  /** Year in which its history ends. */
  until: number;
}

/**
 * The signs of one script, worn down together.
 *
 * What happens to the list has to be told in the order of time. Asking for the glyph of a year works the list up to that
 * year, so a script that is still growing must not be asked about its future; `add` and its like refuse to go back.
 */
export class SignList {
  readonly style: Style;
  readonly begun: number;
  private readonly start: number;
  private readonly tools: { from: number; tool: Tool }[];
  /** After this year nothing changes any more. */
  private until = Infinity;
  private readonly signs = new Map<number, Worn>();
  /** How the signs in use look at the moment. */
  private readonly looks = new Map<number, Look>();
  private readonly cache = new Map<string, Glyph>();
  private readonly seen = new WeakMap<Glyph, Look>();
  /** Shortcuts open to the present shape of each sign: they stay the same as long as the shape does. */
  private readonly open = new Map<number, Option[]>();
  /** Generations worked through so far. */
  private done: number;

  /** `rng` belongs to the tradition; every sign and generation takes its own fork. */
  constructor(options: ListOptions, private readonly rng: Rng) {
    this.style = options.style ?? plainStyle(options.tool);
    this.start = options.strict ?? 0;
    this.begun = options.year;
    this.tools = [{ from: options.year, tool: options.tool }];
    this.done = Math.floor(options.year / GENERATION);
  }

  /**
   * The script goes out of use, or the world ends: from now on nothing changes. Gives everything as plain data, from which
   * `load` makes a list with the same answers.
   */
  close(year: number): ListData {
    this.reach(year);
    this.until = year;
    return { key: this.rng.key, style: this.style, begun: this.begun, strict: this.start, tools: this.tools, signs: [...this.signs.values()], until: year };
  }

  /** The list that was closed, for reading only. */
  static load(data: ListData): SignList {
    const list = new SignList({ tool: data.tools[0]!.tool, style: data.style, year: data.begun, strict: data.strict }, new Rng(data.key));
    list.tools.push(...data.tools.slice(1));
    for (const w of data.signs) list.signs.set(w.id, w);
    list.until = data.until;
    list.done = Infinity;
    return list;
  }

  /** An empty list for people who take this script over: they write in its manner, with some habits of their own. */
  heir(tool: Tool, year: number, rng: Rng): SignList {
    return new SignList({ tool, style: inherit(this.style, tool, rng.fork('style')), year, strict: 0.7 * this.strict(year) }, rng);
  }

  /** The tool the script is at home with in a year. */
  tool(year: number): Tool {
    let t = this.tools[0]!.tool;
    for (const k of this.tools) if (k.from <= year) t = k.tool;
    return t;
  }

  /** How settled the habits of the script are, 0..1. */
  strict(year: number): number {
    return clamp(1 - (1 - this.start) * dexp(-(year - this.begun) / 420), 0, 1);
  }

  ids(year?: number): number[] {
    const out: number[] = [];
    for (const w of this.signs.values()) if (year === undefined || (w.born <= year && w.died > year)) out.push(w.id);
    return out.sort((a, b) => a - b);
  }

  /** Take a sign into the list: any upright drawing, which is made with the tool of the time. Work up to `year` is done first. */
  add(id: number, glyph: Glyph, year: number, frequency = 0.5): void {
    this.reach(year);
    const tool = this.tool(year);
    const limbs = shaped(readFor(glyph, tool, this.style), tool, this.style, this.strict(year));
    this.signs.set(id, { id, born: year, died: Infinity, frequency, forms: [{ from: year, limbs }] });
    this.see(id, this.look(limbs, tool, year));
  }

  /** The sign goes out of use; its neighbours no longer have to keep clear of it. */
  retire(id: number, year: number): void {
    this.reach(year);
    this.known(id).died = year;
    this.looks.delete(id);
  }

  /** From `year` on the script is mostly written with another tool. Every sign is learned anew with it. */
  setTool(tool: Tool, year: number): void {
    this.reach(year);
    this.tools.push({ from: year, tool });
    for (const id of this.ids(year)) {
      const w = this.signs.get(id)!;
      this.push(w, year, this.learned(last(w).limbs, tool, this.strict(year)), tool);
    }
  }

  /** The script is written the other way from `year` on, and its signs look the other way. */
  mirror(year: number): void {
    this.reach(year);
    const tool = this.tool(year);
    for (const id of this.ids(year)) {
      const w = this.known(id);
      this.push(w, year, regular(last(w).limbs.map((l) => mapLimb(l, (x, y) => [1 - x, y])), tool, this.style, this.strict(year)), tool);
    }
  }

  /** Work through the generations up to `year`, or to the end of the list. Returns the year reached. */
  advance(year: number): number {
    const end = Math.min(year, this.until);
    while ((this.done + 1) * GENERATION <= end) this.generation(++this.done);
    return end;
  }

  /** The sign as a good scribe of that year makes it. Another tool than the usual one gives the form for that material. */
  glyph(id: number, asked: number, tool?: Tool): Glyph {
    const year = this.advance(asked);
    const form = formIn(this.known(id), year);
    const home = this.tool(year);
    const with_ = tool ?? home;
    // Habits settle slowly: a few steps are as good as every year.
    const strict = Math.round(this.strict(year) * 10) / 10;
    const key = `${id}/${form.from}/${with_}/${strict}`;
    let g = this.cache.get(key);
    if (!g) {
      const limbs = with_ === home ? form.limbs : this.learned(form.limbs, with_, strict);
      this.cache.set(key, (g = dress(limbs, with_, this.style, strict)));
    }
    return g;
  }

  /** The bare shape of a sign, upright and without the trimmings of the tool: what to modify, combine or hand on. */
  shape(id: number, year: number): Glyph {
    return drawn(formIn(this.known(id), this.advance(year)).limbs, 1);
  }

  /** The signs in use that a tired reader or scribe of that year most easily takes for this one, the likeliest first. */
  alike(id: number, year: number, most = 5): { id: number; distance: number }[] {
    const at = this.advance(year);
    const look = (k: number): Look => {
      const g = this.glyph(k, at);
      let v = this.seen.get(g);
      if (!v) this.seen.set(g, (v = describe(g)));
      return v;
    };
    const others = this.ids(at).filter((k) => k !== id);
    return nearest(look(id), others.map(look), most).map((h) => ({ id: others[h.index]!, distance: h.distance }));
  }

  /** All shapes the sign has had. */
  forms(id: number): readonly Form[] {
    return this.known(id).forms;
  }

  /** Work up to a year in which something happens to the list. */
  private reach(year: number): void {
    if (year > this.until || Math.floor(year / GENERATION) < this.done) throw new Error(`Year ${year} of this sign list is over`);
    this.advance(year);
  }

  /** A shape taken over to another tool. What had to be pressed or cut piece by piece can be one line there. */
  private learned(limbs: readonly Limb[], tool: Tool, strict: number): Limb[] {
    return shaped(chained(limbs, 0.05), tool, this.style, strict);
  }

  private known(id: number): Worn {
    const w = this.signs.get(id);
    if (!w) throw new Error(`No sign ${id} in this list`);
    return w;
  }

  /** What readers see: the sign as it is put down, not the bare shape. */
  private look(limbs: readonly Limb[], tool: Tool, year: number): Look {
    return describe(dress(limbs, tool, this.style, this.strict(year)));
  }

  private see(id: number, look: Look): void {
    this.looks.set(id, look);
    this.open.delete(id);
  }

  private push(w: Worn, from: number, limbs: Limb[], tool: Tool): void {
    if (last(w).from >= from) last(w).limbs = limbs;
    else w.forms.push({ from, limbs });
    this.see(w.id, this.look(limbs, tool, from));
  }

  /** Whether a new shape keeps clear of all other signs, or at least comes no closer than the old one was. */
  private clear(w: Worn, next: Look, tool: Tool): boolean {
    const now = this.looks.get(w.id)!;
    const apart = APART[tool];
    for (const [id, other] of this.looks) {
      if (id === w.id) continue;
      const d = distance(next, other, apart);
      if (d < apart && d < distance(now, other, apart) + 1e-6) return false;
    }
    return true;
  }

  private generation(g: number): void {
    const year = g * GENERATION;
    const tool = this.tool(year), strict = this.strict(year);
    const turning = this.style.turn !== 0 ? Math.floor((this.begun + this.style.turnAfter) / GENERATION) : -1;
    const alive = this.ids(year);
    // The longer the list, the more has to be kept to tell its signs apart.
    const crowd = Math.max(0, alive.length - 30) / (alive.length + 60);
    for (const id of alive) {
      const w = this.signs.get(id)!;
      if (w.born > year || w.frequency < 0) continue;
      const rng = this.rng.fork('wear', id, g);
      const when = year + rng.int(GENERATION);
      let limbs = last(w).limbs;
      if (g === turning) {
        const q = this.style.turn;
        limbs = regular(limbs.map((l) => mapLimb(l, (x, y) => [0.5 - (y - 0.5) * q, 0.5 + (x - 0.5) * q])), tool, this.style, strict);
        this.push(w, when, limbs, tool);
        continue;
      }
      const taste = this.rng.fork('sign', id).float();
      const least = LEAST[tool] * (1 + 1.3 * taste * (1.35 - 0.7 * w.frequency) + 0.9 * crowd);
      const spare = effort(limbs, tool) - least;
      const pull = 1 - dexp((-GENERATION * this.style.pace * (0.55 + 0.9 * w.frequency)) / HALF_LIFE);
      const next = spare > 0 ? this.shorten(w, limbs, tool, spare * pull, g, rng) : undefined;
      if (next) {
        this.push(w, when, next, tool);
        continue;
      }
      const other = rng.chance(0.14) ? this.standOff(w, limbs, tool, year, rng) : undefined;
      if (other) this.push(w, when, other, tool);
      else if (rng.chance(tool === 'reed-clay' ? 0.08 : 0.045)) {
        const moved = this.drift(limbs, tool, strict, rng);
        if (moved && this.clear(w, this.look(moved, tool, year), tool)) this.push(w, when, moved, tool);
      }
    }
  }

  /** One shortcut, if this generation comes upon one. */
  private shorten(w: Worn, limbs: Limb[], tool: Tool, due: number, g: number, rng: Rng): Limb[] | undefined {
    const year = g * GENERATION;
    const strict = this.strict(year);
    const luck = rng.float();
    let known = this.open.get(w.id);
    if (!known) this.open.set(w.id, (known = edits(limbs, tool, this.style).map((edit) => ({ edit, refused: 0, rest: 0 }))));
    const list = known.map((k): [number, Option] => [(k.edit.harm / k.edit.gain) * dexp(rng.gauss(0, 0.3)), k]);
    list.sort((a, b) => a[0] - b[0]);
    let tries = 0;
    for (const [, k] of list) {
      const { edit } = k;
      if (luck > due / edit.gain) return undefined;
      if (k.rest > g) continue;
      const next = regular(edit.limbs, tool, this.style, strict);
      // Dots alone are punctuation, not a sign.
      if (next.some((l) => limbLength(l) > 0.3) && this.clear(w, this.look(next, tool, year), tool)) return next;
      // What was mistaken for another sign today will be tomorrow, unless the others change.
      k.rest = g + 12 * ++k.refused;
      if (++tries === 3) return undefined;
    }
    return undefined;
  }

  /** Two signs that get mistaken for each other: the rarer one gains a mark that sets it off, if it can change at all. */
  private standOff(w: Worn, limbs: readonly Limb[], tool: Tool, year: number, rng: Rng): Limb[] | undefined {
    const now = this.looks.get(w.id)!;
    let near = APART[tool] * 0.88, rival: Worn | undefined;
    for (const [id, look] of this.looks) {
      if (id === w.id) continue;
      const d = distance(now, look, near);
      if (d >= near) continue;
      near = d;
      rival = this.signs.get(id);
    }
    if (!rival) return undefined;
    if (rival.frequency >= 0 && (w.frequency > rival.frequency || (w.frequency === rival.frequency && w.id < rival.id))) return undefined;
    const others = [...this.looks].filter(([id, v]) => id !== w.id && distance(now, v, 0.6) < 0.6).map(([, v]) => v);
    const inked = !CUTS[tool] || tool === 'brush';
    const how = inked && rng.chance(0.4) ? 'dot' : rng.chance(0.25) ? 'cut' : 'stroke';
    const marked = regular(readFor(modify(drawn(limbs, 1), how, rng, others), tool, this.style), tool, this.style, this.strict(year));
    const seen = this.look(marked, tool, year);
    let least = 1;
    for (const [id, v] of this.looks) if (id !== w.id) least = Math.min(least, distance(seen, v));
    return least > near + 0.04 ? marked : undefined;
  }

  /** Fashion: a bar slides, an end grows or shrinks, a stroke leans over. */
  private drift(limbs: readonly Limb[], tool: Tool, strict: number, rng: Rng): Limb[] | undefined {
    const ls = cloneLimbs(limbs);
    const lines = ls.map((l, i) => ({ l, i })).filter(({ l }) => l.dot === 0 && !l.closed);
    if (lines.length === 0) return undefined;
    if (tool === 'reed-clay') {
      // Slanting wedges go out of fashion: lozenges turn into boxes, single ones stand up or lie down.
      const slanting = lines.filter(({ l }) => Math.abs(l.n[2]! - l.n[0]!) > 0.03 && Math.abs(l.n[3]! - l.n[1]!) > 0.03);
      if (slanting.length > 0 && rng.chance(0.4 + 0.5 * strict)) {
        const some = slanting.length > 2 ? slanting : [rng.pick(slanting)];
        const e = extent(some.map(({ l }) => l));
        const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
        const c = Math.SQRT1_2 * (some.length === 1 && rng.chance(0.5) ? -1 : 1);
        for (const { i } of some)
          ls[i] = mapLimb(ls[i]!, (x, y) => [cx + (x - cx) * Math.SQRT1_2 - (y - cy) * c, cy + (x - cx) * c + (y - cy) * Math.SQRT1_2]);
        return regular(ls, tool, this.style, strict);
      }
    }
    const { l, i } = rng.pick(lines);
    const met = touches(ls, 0.08).filter((t) => t.limb === i).map((t) => t.node);
    const e = l.n.length;
    const kind = rng.int(3);
    if (kind === 0 && ls.length > 1) {
      const dx = l.n[e - 2]! - l.n[0]!, dy = l.n[e - 1]! - l.n[1]!;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const s = rng.range(0.08, 0.18) * (rng.chance(0.5) ? 1 : -1);
      for (let k = 0; k < e; k += 2) {
        l.n[k] = clamp(l.n[k]! - (dy / d) * s, 0, 1.1);
        l.n[k + 1] = clamp(l.n[k + 1]! + (dx / d) * s, 0, 1);
      }
    } else if (kind === 1) {
      const node = met.includes(0) ? (e >> 1) - 1 : 0;
      if (met.includes(node) && met.length > 1) return undefined;
      const m = node === 0 ? 1 : node - 1;
      const s = 1 + rng.range(0.15, 0.4) * (limbLength(l) > 0.5 && rng.chance(0.5) ? -1 : 1);
      l.n[node * 2] = l.n[m * 2]! + (l.n[node * 2]! - l.n[m * 2]!) * s;
      l.n[node * 2 + 1] = l.n[m * 2 + 1]! + (l.n[node * 2 + 1]! - l.n[m * 2 + 1]!) * s;
    } else {
      const node = rng.chance(0.5) ? 0 : (e >> 1) - 1;
      const s = rng.range(0.1, 0.2) * (rng.chance(0.5) ? 1 : -1);
      l.n[node * 2] = l.n[node * 2]! + s;
    }
    return regular(ls, tool, this.style, strict);
  }
}

export interface Wear {
  years: number;
  tool: Tool;
  rng: Rng;
  style?: Style;
  /** 0..1, how often the sign is written. */
  frequency?: number;
  /** Signs it must not be mistaken for. They stay as they are. */
  neighbours?: readonly Glyph[];
  /** How settled the script is when the wear begins, 0..1. */
  strict?: number;
}

/** One sign after so many years of use. For whole scripts take `SignList`, where the signs make room for each other. */
export function evolve(glyph: Glyph, w: Wear): Glyph {
  const list = new SignList({ tool: w.tool, style: w.style, year: 0, strict: w.strict }, w.rng);
  list.add(0, glyph, 0, w.frequency);
  w.neighbours?.forEach((n, i) => list.add(i + 1, n, 0, -1));
  return list.shape(0, w.years);
}
